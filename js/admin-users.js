import { db } from "./firebase-config.js";
import { collection, getDocs, updateDoc, doc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { appState } from "./app.js";
import { escapeHtml } from "./utils.js";

export async function initAdminUsersModule() {
  await loadAllUsers();
}

async function loadAllUsers() {
  const snap = await getDocs(collection(db, "users"));
  appState.users = snap.docs.map((d) => ({ id: d.id, ...d.data() }));

  // Populate Admin operator filter dropdown inside Reports
  const filterSelect = document.getElementById("report-operator-filter");
  filterSelect.innerHTML =
    `<option value="ALL">All Operators (Shop Total)</option>` +
    appState.users
      .map((u) => `<option value="${u.id}">${escapeHtml(u.name)} (${escapeHtml(u.email)})</option>`)
      .join("");

  renderUsersTable();
}

function renderUsersTable() {
  const tbody = document.getElementById("admin-users-tbody");
  tbody.innerHTML = appState.users
    .map((u) => {
      const statusBadge =
        u.status === "active"
          ? `<span class="badge badge-active">Active</span>`
          : `<span class="badge badge-inactive">${escapeHtml(u.status || "pending")}</span>`;

      const isSelf = u.id === appState.user.uid;

      return `
        <tr>
          <td><strong>${escapeHtml(u.name)}</strong></td>
          <td>${escapeHtml(u.email)}</td>
          <td>
            <select class="form-select user-role-select" data-id="${u.id}" ${isSelf ? "disabled" : ""}>
              <option value="user" ${u.role === "user" ? "selected" : ""}>Operator (User)</option>
              <option value="admin" ${u.role === "admin" ? "selected" : ""}>Admin</option>
            </select>
          </td>
          <td>${statusBadge}</td>
          <td><small class="muted">${(u.createdAt || "").slice(0, 10)}</small></td>
          <td>
            ${
              !isSelf
                ? `<button class="btn btn-sm ${u.status === "active" ? "btn-danger" : "btn-success"} toggle-status-btn" data-id="${u.id}" data-status="${u.status}">
                    ${u.status === "active" ? "Suspend" : "Approve / Activate"}
                  </button>`
                : `<span class="muted">Current Admin</span>`
            }
          </td>
        </tr>`;
    })
    .join("");

  tbody.querySelectorAll(".user-role-select").forEach((sel) => {
    sel.addEventListener("change", async () => {
      await updateDoc(doc(db, "users", sel.dataset.id), { role: sel.value });
      await loadAllUsers();
    });
  });

  tbody.querySelectorAll(".toggle-status-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const nextStatus = btn.dataset.status === "active" ? "suspended" : "active";
      await updateDoc(doc(db, "users", btn.dataset.id), { status: nextStatus });
      await loadAllUsers();
    });
  });
}