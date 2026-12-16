import { db } from "./firebase-config.js";
import {
  collection,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  orderBy,
  query
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { appState } from "./app.js";
import { compressImageFile, escapeHtml } from "./utils.js";

let currentLayout = "grid"; // Default Grid View
let uploadedIconBase64 = "";

export async function initServicesModule() {
  await loadServices();
  bindServiceUIEvents();
}

export async function loadServices() {
  const q = query(collection(db, "services"), orderBy("name"));
  const snap = await getDocs(q);
  appState.services = snap.docs.map((d) => ({ id: d.id, ...d.data() }));

  renderUserServices();
  populateServicesDatalist();
  if (appState.isAdmin) renderAdminServicesTable();
}

function populateServicesDatalist() {
  const dl = document.getElementById("services-datalist");
  dl.innerHTML = appState.services
    .filter((s) => s.status === "Active")
    .map((s) => `<option value="${escapeHtml(s.name)}"></option>`)
    .join("");
}

function renderUserServices() {
  const container = document.getElementById("user-services-container");
  const searchTerm = document.getElementById("service-search").value.toLowerCase();
  const catFilter = document.getElementById("service-category-filter").value;

  const filtered = appState.services.filter((s) => {
    if (s.status !== "Active") return false;
    const matchCat = catFilter === "ALL" || s.category === catFilter;
    const matchText =
      s.name.toLowerCase().includes(searchTerm) ||
      (s.category || "").toLowerCase().includes(searchTerm);
    return matchCat && matchText;
  });

  container.className = `services-${currentLayout}`;

  if (!filtered.length) {
    container.innerHTML = `<div class="card muted">No matching active services found.</div>`;
    return;
  }

  container.innerHTML = filtered
    .map((s) => {
      const iconHtml = s.iconBase64
        ? `<img src="${s.iconBase64}" alt="${escapeHtml(s.name)}" />`
        : `<div class="srv-fallback">${escapeHtml(s.name.charAt(0).toUpperCase())}</div>`;

      if (currentLayout === "list") {
        return `
          <a href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer" class="service-card">
            <div class="srv-left">
              ${iconHtml}
              <div>
                <h4>${escapeHtml(s.name)}</h4>
                <small class="muted">${escapeHtml(s.url)}</small>
              </div>
            </div>
            <span class="cat-pill">${escapeHtml(s.category || "General")}</span>
          </a>`;
      }

      return `
        <a href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer" class="service-card">
          ${iconHtml}
          <div>
            <h4>${escapeHtml(s.name)}</h4>
            <span class="cat-pill">${escapeHtml(s.category || "General")}</span>
          </div>
        </a>`;
    })
    .join("");
}

function renderAdminServicesTable() {
  const tbody = document.getElementById("admin-services-tbody");
  document.getElementById("service-count-label").textContent =
    `Showing ${appState.services.length} services`;

  tbody.innerHTML = appState.services
    .map((s, idx) => {
      const iconHtml = s.iconBase64
        ? `<img src="${s.iconBase64}" style="width:30px;height:30px;object-fit:contain;border-radius:6px;" />`
        : `<span class="srv-fallback" style="width:30px;height:30px;font-size:0.85rem;display:inline-grid;">${escapeHtml(s.name.charAt(0))}</span>`;

      const badgeClass = s.status === "Active" ? "badge-active" : "badge-inactive";

      return `
        <tr>
          <td>${idx + 1}</td>
          <td>
            <div style="display:flex;align-items:center;gap:10px;">
              ${iconHtml}
              <strong>${escapeHtml(s.name)}</strong>
            </div>
          </td>
          <td>
            <a href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer" style="color:var(--primary);text-decoration:none;">
              ${escapeHtml(s.url)} <i class="fa-solid fa-arrow-up-right-from-square" style="font-size:0.75rem;"></i>
            </a>
          </td>
          <td><span class="badge ${badgeClass}">${escapeHtml(s.status)}</span></td>
          <td>
            <button class="btn btn-primary btn-sm edit-srv-btn" data-id="${s.id}" title="Edit">
              <i class="fa-solid fa-pen"></i>
            </button>
            <button class="btn btn-danger btn-sm del-srv-btn" data-id="${s.id}" title="Delete">
              <i class="fa-solid fa-trash"></i>
            </button>
          </td>
        </tr>`;
    })
    .join("");

  tbody.querySelectorAll(".edit-srv-btn").forEach((btn) => {
    btn.addEventListener("click", () => startEditService(btn.dataset.id));
  });
  tbody.querySelectorAll(".del-srv-btn").forEach((btn) => {
    btn.addEventListener("click", () => removeService(btn.dataset.id));
  });
}

function startEditService(id) {
  const srv = appState.services.find((s) => s.id === id);
  if (!srv) return;
  document.getElementById("service-form-title").textContent = "Edit Service";
  document.getElementById("edit-service-id").value = srv.id;
  document.getElementById("srv-name").value = srv.name;
  document.getElementById("srv-url").value = srv.url;
  document.getElementById("srv-category").value = srv.category || "General";
  document.getElementById("srv-status").value = srv.status || "Active";
  uploadedIconBase64 = srv.iconBase64 || "";

  const preview = document.getElementById("srv-icon-preview");
  if (uploadedIconBase64) {
    preview.src = uploadedIconBase64;
    preview.classList.remove("hidden");
  } else {
    preview.classList.add("hidden");
  }
}

function resetServiceForm() {
  document.getElementById("service-form-title").textContent = "Add New Service";
  document.getElementById("service-form").reset();
  document.getElementById("edit-service-id").value = "";
  uploadedIconBase64 = "";
  document.getElementById("srv-icon-preview").classList.add("hidden");
}

async function removeService(id) {
  if (!confirm("Delete this service link?")) return;
  await deleteDoc(doc(db, "services", id));
  await loadServices();
}

let eventsBound = false;
function bindServiceUIEvents() {
  if (eventsBound) return;
  eventsBound = true;

  document.getElementById("service-search").addEventListener("input", renderUserServices);
  document.getElementById("service-category-filter").addEventListener("change", renderUserServices);

  document.querySelectorAll(".view-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".view-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      currentLayout = btn.dataset.layout;
      renderUserServices();
    });
  });

  document.getElementById("reset-service-form-btn").addEventListener("click", resetServiceForm);

  document.getElementById("srv-icon-file").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    uploadedIconBase64 = await compressImageFile(file, 64, 64, 0.85, "image/png");
    const preview = document.getElementById("srv-icon-preview");
    preview.src = uploadedIconBase64;
    preview.classList.remove("hidden");
  });

  document.getElementById("service-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const editId = document.getElementById("edit-service-id").value;
    const payload = {
      name: document.getElementById("srv-name").value.trim(),
      url: document.getElementById("srv-url").value.trim(),
      category: document.getElementById("srv-category").value,
      status: document.getElementById("srv-status").value,
      iconBase64: uploadedIconBase64,
      updatedAt: new Date().toISOString()
    };

    if (editId) {
      await updateDoc(doc(db, "services", editId), payload);
    } else {
      await addDoc(collection(db, "services"), payload);
    }

    resetServiceForm();
    await loadServices();
  });
}