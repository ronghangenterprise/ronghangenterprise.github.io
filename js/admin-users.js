import { db } from "./firebase-config.js";
import {
  collection,
  getDocs,
  updateDoc,
  doc
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { appState } from "./app.js";
import { escapeHtml } from "./utils.js";

let usersEventsBound = false;

function formatJoinedDate(createdAt) {
  if (!createdAt) return "-";
  if (typeof createdAt === "string") {
    return createdAt.slice(0, 10);
  }
  if (typeof createdAt === "number") {
    return new Date(createdAt).toISOString().slice(0, 10);
  }
  if (typeof createdAt.toDate === "function") {
    return createdAt.toDate().toISOString().slice(0, 10);
  }
  return "-";
}

export async function initAdminUsersModule() {
  bindUsersEvents();
  await loadAllUsers();
}

function bindUsersEvents() {
  if (usersEventsBound) return;
  usersEventsBound = true;

  const sectionHeader = document.querySelector("#view-manage-users .section-header-row");
  if (sectionHeader && !document.getElementById("refresh-users-btn")) {
    const btn = document.createElement("button");
    btn.id = "refresh-users-btn";
    btn.type = "button";
    btn.className = "btn btn-outline";
    btn.innerHTML = `<i class="fa-solid fa-rotate"></i> Refresh Users`;
    btn.addEventListener("click", loadAllUsers);
    sectionHeader.appendChild(btn);
  }
}

export async function loadAllUsers() {
  const tbody = document.getElementById("admin-users-tbody");
  if (!tbody) return;

  tbody.innerHTML = `<tr><td colspan="6" class="text-center muted" style="padding:20px;">Loading users...</td></tr>`;

  try {
    const snap = await getDocs(collection(db, "users"));
    appState.users = snap.docs.map((d) => ({ id: d.id, ...d.data() }));

    const filterSelect = document.getElementById("report-operator-filter");
    if (filterSelect) {
      filterSelect.innerHTML =
        `<option value="ALL">All Operators (Shop Total)</option>` +
        appState.users
          .map((u) => `<option value="${u.id}">${escapeHtml(u.name || u.email)} (${escapeHtml(u.email || "")})</option>`)
          .join("");
    }

    renderUsersTable();
  } catch (err) {
    console.error("Failed to load users:", err);
    tbody.innerHTML = `
      <tr>
        <td colspan="6" class="text-center" style="padding:20px;color:var(--danger);">
          Could not load users: ${escapeHtml(err.message || "Error loading users")}.
        </td>
      </tr>`;
  }
}

function renderUsersTable() {
  const tbody = document.getElementById("admin-users-tbody");
  if (!tbody) return;

  if (!appState.users.length) {
    tbody.innerHTML = `<tr><td colspan="6" class="text-center muted" style="padding:20px;">No users found in Firestore.</td></tr>`;
    return;
  }

  tbody.innerHTML = appState.users
    .map((u) => {
      const statusVal = u.status || "pending";
      const statusBadge =
        statusVal === "active"
          ? `<span class="badge badge-active">Active</span>`
          : `<span class="badge badge-inactive">${escapeHtml(statusVal)}</span>`;

      const isSelf = appState.user && u.id === appState.user.uid;
      const joinedStr = formatJoinedDate(u.createdAt);

      return `
        <tr>
          <td><strong>${escapeHtml(u.name || "-")}</strong></td>
          <td>${escapeHtml(u.email || "-")}</td>
          <td>
            <select class="form-select user-role-select" data-id="${u.id}" ${isSelf ? "disabled" : ""}>
              <option value="user" ${u.role === "user" ? "selected" : ""}>Operator (User)</option>
              <option value="admin" ${u.role === "admin" ? "selected" : ""}>Admin</option>
            </select>
          </td>
          <td>${statusBadge}</td>
          <td><small class="muted">${escapeHtml(joinedStr)}</small></td>
          <td>
            ${
              !isSelf
                ? `<button type="button" class="btn btn-sm ${statusVal === "active" ? "btn-danger" : "btn-success"} toggle-status-btn" data-id="${u.id}" data-status="${escapeHtml(statusVal)}">
                    ${statusVal === "active" ? "Suspend" : "Approve / Activate"}
                  </button>`
                : `<span class="muted">Current Admin</span>`
            }
          </td>
        </tr>`;
    })
    .join("");

  tbody.querySelectorAll(".user-role-select").forEach((sel) => {
    sel.addEventListener("change", async () => {
      try {
        await updateDoc(doc(db, "users", sel.dataset.id), { role: sel.value });
        await loadAllUsers();
      } catch (err) {
        alert("Role update failed: " + err.message);
      }
    });
  });

  tbody.querySelectorAll(".toggle-status-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      try {
        const nextStatus = btn.dataset.status === "active" ? "suspended" : "active";
        await updateDoc(doc(db, "users", btn.dataset.id), { status: nextStatus });
        await loadAllUsers();
      } catch (err) {
        alert("Status update failed: " + err.message);
      }
    });
  });
}
