import { db } from "./firebase-config.js";
import {
  collection,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  query,
  where,
  orderBy
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { appState } from "./app.js";
import { compressImageFile, escapeHtml, todayISO, formatCurrency } from "./utils.js";
import { refreshReports } from "./reports.js";

let customerPhotoBase64 = "";

export async function initCustomersModule() {
  await loadCustomers();
  bindCustomerEvents();
}

export async function loadCustomers() {
  const custRef = collection(db, "customers");
  const q = appState.isAdmin
    ? query(custRef, orderBy("createdAt", "desc"))
    : query(custRef, where("operatorUid", "==", appState.user.uid), orderBy("createdAt", "desc"));

  const snap = await getDocs(q);
  appState.customers = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  renderCustomersTable();
  refreshReports();
}

function renderCustomersTable() {
  const tbody = document.getElementById("customers-tbody");
  const term = document.getElementById("customer-search").value.toLowerCase();
  const balFilter = document.getElementById("customer-balance-filter").value;
  const dateFilter = document.getElementById("customer-date-filter").value;

  const filtered = appState.customers.filter((c) => {
    const matchText =
      c.customerName.toLowerCase().includes(term) ||
      c.phone.includes(term) ||
      c.fatherName.toLowerCase().includes(term) ||
      c.whatApplied.toLowerCase().includes(term);

    const matchBal =
      balFilter === "ALL" ||
      (balFilter === "DUE" && Number(c.balanceDue) > 0) ||
      (balFilter === "PAID" && Number(c.balanceDue) <= 0);

    const matchDate = !dateFilter || c.whenApplied === dateFilter;

    return matchText && matchBal && matchDate;
  });

  if (!filtered.length) {
    tbody.innerHTML = `<tr><td colspan="9" class="text-center muted" style="padding:24px;">No customer records found.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered
    .map((c) => {
      const photoHtml = c.photoBase64
        ? `<img src="${c.photoBase64}" class="cust-thumb" alt="Photo" />`
        : `<div class="cust-thumb" style="display:grid;place-items:center;background:#e2e8f0;font-weight:700;">${escapeHtml(c.customerName.charAt(0))}</div>`;

      const bal = Number(c.balanceDue || 0);
      const balBadge =
        bal > 0
          ? `<span class="badge badge-due">${formatCurrency(bal)}</span>`
          : `<span class="badge badge-paid">Paid</span>`;

      const adminCol = appState.isAdmin ? `<td><small>${escapeHtml(c.operatorName || "-")}</small></td>` : "";

      return `
        <tr>
          <td>${photoHtml}</td>
          <td>
            <strong>${escapeHtml(c.customerName)}</strong><br>
            <small class="muted">S/o, D/o: ${escapeHtml(c.fatherName)}</small>
          </td>
          <td>
            <div><i class="fa-solid fa-phone" style="font-size:0.75rem;"></i> ${escapeHtml(c.phone)}</div>
            <small class="muted">${escapeHtml(c.address)}</small>
          </td>
          <td>
            <strong>${escapeHtml(c.whatApplied)}</strong><br>
            <small class="muted"><i class="fa-regular fa-calendar"></i> ${escapeHtml(c.whenApplied)}</small>
          </td>
          <td>${formatCurrency(c.totalFee)}</td>
          <td style="color:var(--success);font-weight:600;">${formatCurrency(c.amountPaid)}</td>
          <td>${balBadge}</td>
          ${adminCol}
          <td>
            <button class="btn btn-primary btn-sm edit-cust-btn" data-id="${c.id}" title="Edit / Collect Balance">
              <i class="fa-solid fa-pen"></i>
            </button>
            <button class="btn btn-danger btn-sm del-cust-btn" data-id="${c.id}" title="Delete">
              <i class="fa-solid fa-trash"></i>
            </button>
          </td>
        </tr>`;
    })
    .join("");

  tbody.querySelectorAll(".edit-cust-btn").forEach((btn) => {
    btn.addEventListener("click", () => openEditCustomerModal(btn.dataset.id));
  });
  tbody.querySelectorAll(".del-cust-btn").forEach((btn) => {
    btn.addEventListener("click", () => deleteCustomerRecord(btn.dataset.id));
  });
}

function updateBalanceField() {
  const total = Number(document.getElementById("cust-total").value || 0);
  const paid = Number(document.getElementById("cust-paid").value || 0);
  document.getElementById("cust-balance").value = Math.max(0, total - paid);
}

function openNewCustomerModal() {
  document.getElementById("customer-modal-title").textContent = "New Customer Application";
  document.getElementById("customer-form").reset();
  document.getElementById("edit-customer-id").value = "";
  document.getElementById("cust-date").value = todayISO();
  customerPhotoBase64 = "";
  document.getElementById("cust-photo-preview").classList.add("hidden");
  updateBalanceField();
  document.getElementById("customer-modal").classList.remove("hidden");
}

function openEditCustomerModal(id) {
  const c = appState.customers.find((item) => item.id === id);
  if (!c) return;
  document.getElementById("customer-modal-title").textContent = "Edit Customer / Update Payment";
  document.getElementById("edit-customer-id").value = c.id;
  document.getElementById("cust-name").value = c.customerName;
  document.getElementById("cust-phone").value = c.phone;
  document.getElementById("cust-father").value = c.fatherName;
  document.getElementById("cust-date").value = c.whenApplied;
  document.getElementById("cust-address").value = c.address;
  document.getElementById("cust-service").value = c.whatApplied;
  document.getElementById("cust-total").value = c.totalFee;
  document.getElementById("cust-paid").value = c.amountPaid;
  updateBalanceField();

  customerPhotoBase64 = c.photoBase64 || "";
  const prev = document.getElementById("cust-photo-preview");
  if (customerPhotoBase64) {
    prev.src = customerPhotoBase64;
    prev.classList.remove("hidden");
  } else {
    prev.classList.add("hidden");
  }

  document.getElementById("customer-modal").classList.remove("hidden");
}

async function deleteCustomerRecord(id) {
  if (!confirm("Delete this customer record permanently?")) return;
  await deleteDoc(doc(db, "customers", id));
  await loadCustomers();
}

let custEventsBound = false;
function bindCustomerEvents() {
  if (custEventsBound) return;
  custEventsBound = true;

  document.getElementById("open-customer-modal-btn").addEventListener("click", openNewCustomerModal);
  document.getElementById("close-customer-modal").addEventListener("click", () => {
    document.getElementById("customer-modal").classList.add("hidden");
  });
  document.getElementById("cancel-customer-modal").addEventListener("click", () => {
    document.getElementById("customer-modal").classList.add("hidden");
  });

  document.getElementById("cust-total").addEventListener("input", updateBalanceField);
  document.getElementById("cust-paid").addEventListener("input", updateBalanceField);

  document.getElementById("customer-search").addEventListener("input", renderCustomersTable);
  document.getElementById("customer-balance-filter").addEventListener("change", renderCustomersTable);
  document.getElementById("customer-date-filter").addEventListener("change", renderCustomersTable);
  document.getElementById("reset-customer-filters").addEventListener("click", () => {
    document.getElementById("customer-search").value = "";
    document.getElementById("customer-balance-filter").value = "ALL";
    document.getElementById("customer-date-filter").value = "";
    renderCustomersTable();
  });

  document.getElementById("cust-photo").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    customerPhotoBase64 = await compressImageFile(file, 150, 180, 0.72, "image/jpeg");
    const prev = document.getElementById("cust-photo-preview");
    prev.src = customerPhotoBase64;
    prev.classList.remove("hidden");
  });

  document.getElementById("customer-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const editId = document.getElementById("edit-customer-id").value;
    const whenApplied = document.getElementById("cust-date").value;
    const totalFee = Number(document.getElementById("cust-total").value || 0);
    const amountPaid = Number(document.getElementById("cust-paid").value || 0);
    const balanceDue = Math.max(0, totalFee - amountPaid);

    const payload = {
      photoBase64: customerPhotoBase64,
      customerName: document.getElementById("cust-name").value.trim(),
      phone: document.getElementById("cust-phone").value.trim(),
      fatherName: document.getElementById("cust-father").value.trim(),
      address: document.getElementById("cust-address").value.trim(),
      whenApplied,
      appliedMonth: whenApplied.slice(0, 7),
      appliedYear: whenApplied.slice(0, 4),
      whatApplied: document.getElementById("cust-service").value.trim(),
      totalFee,
      amountPaid,
      balanceDue
    };

    if (editId) {
      await updateDoc(doc(db, "customers", editId), payload);
    } else {
      await addDoc(collection(db, "customers"), {
        ...payload,
        operatorUid: appState.user.uid,
        operatorName: appState.profile.name,
        createdAt: Date.now()
      });
    }

    document.getElementById("customer-modal").classList.add("hidden");
    await loadCustomers();
  });
}