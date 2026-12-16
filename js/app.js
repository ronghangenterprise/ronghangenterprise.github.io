import { auth, db } from "./firebase-config.js";
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { doc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

import { initServicesModule } from "./services.js";
import { initCustomersModule } from "./customers.js";
import { initReportsModule } from "./reports.js";
import { initAdminUsersModule } from "./admin-users.js";

export const appState = {
  user: null,
  profile: null,
  isAdmin: false,
  services: [],
  customers: [],
  users: []
};

let authMode = "login";

// Auth Tabs
const tabLogin = document.getElementById("tab-login");
const tabRegister = document.getElementById("tab-register");
const nameGroup = document.getElementById("register-name-group");
const authSubmitBtn = document.getElementById("auth-submit-btn");
const authError = document.getElementById("auth-error");

tabLogin.addEventListener("click", () => {
  authMode = "login";
  tabLogin.classList.add("active");
  tabRegister.classList.remove("active");
  nameGroup.classList.add("hidden");
  authSubmitBtn.textContent = "Sign In";
  authError.classList.add("hidden");
});

tabRegister.addEventListener("click", () => {
  authMode = "register";
  tabRegister.classList.add("active");
  tabLogin.classList.remove("active");
  nameGroup.classList.remove("hidden");
  authSubmitBtn.textContent = "Create Operator Account";
  authError.classList.add("hidden");
});

// Login / Register Submit
document.getElementById("auth-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  authError.classList.add("hidden");
  const email = document.getElementById("auth-email").value.trim();
  const password = document.getElementById("auth-password").value;
  const fullName = document.getElementById("auth-name").value.trim();

  try {
    if (authMode === "login") {
      await signInWithEmailAndPassword(auth, email, password);
    } else {
      if (!fullName) throw new Error("Please enter your full name.");
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      await setDoc(doc(db, "users", cred.user.uid), {
        name: fullName,
        email,
        role: "user",
        status: "pending", // Admin approves in Users Admin Portal
        createdAt: new Date().toISOString()
      });
    }
  } catch (err) {
    authError.textContent = err.message.replace("Firebase: ", "");
    authError.classList.remove("hidden");
  }
});

// Logout handlers
document.getElementById("logout-btn").addEventListener("click", () => signOut(auth));
document.getElementById("pending-logout-btn").addEventListener("click", () => signOut(auth));

// Sidebar navigation
const navItems = document.querySelectorAll(".nav-item[data-view]");
const viewSections = document.querySelectorAll(".view-section");
const pageHeading = document.getElementById("page-heading");

navItems.forEach((btn) => {
  btn.addEventListener("click", () => {
    const target = btn.dataset.view;
    navItems.forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    viewSections.forEach((sec) => sec.classList.toggle("hidden", sec.id !== `view-${target}`));
    pageHeading.textContent = btn.querySelector("span").textContent;
  });
});

document.getElementById("sidebar-toggle").addEventListener("click", () => {
  document.getElementById("sidebar").classList.toggle("collapsed");
});

// Monitor Firebase Auth State
onAuthStateChanged(auth, async (user) => {
  const authScreen = document.getElementById("auth-screen");
  const pendingScreen = document.getElementById("pending-screen");
  const appShell = document.getElementById("app-shell");

  if (!user) {
    appState.user = null;
    appState.profile = null;
    authScreen.classList.remove("hidden");
    pendingScreen.classList.add("hidden");
    appShell.classList.add("hidden");
    return;
  }

  appState.user = user;
  const userRef = doc(db, "users", user.uid);
  const snap = await getDoc(userRef);

  if (!snap.exists()) {
    // Fallback profile if created directly in Firebase Auth Console
    const fallback = {
      name: user.email.split("@")[0],
      email: user.email,
      role: "user",
      status: "pending",
      createdAt: new Date().toISOString()
    };
    await setDoc(userRef, fallback);
    appState.profile = fallback;
  } else {
    appState.profile = snap.data();
  }

  if (appState.profile.status !== "active") {
    authScreen.classList.add("hidden");
    pendingScreen.classList.remove("hidden");
    appShell.classList.add("hidden");
    return;
  }

  // Active user -> Load Dashboard
  appState.isAdmin = appState.profile.role === "admin";
  authScreen.classList.add("hidden");
  pendingScreen.classList.add("hidden");
  appShell.classList.remove("hidden");

  document.getElementById("user-display-name").textContent = appState.profile.name;
  document.getElementById("user-avatar").textContent = appState.profile.name.charAt(0).toUpperCase();
  document.getElementById("role-badge").textContent = appState.isAdmin ? "Admin" : "Operator";

  document.querySelectorAll(".admin-only").forEach((el) => {
    el.classList.toggle("hidden", !appState.isAdmin);
  });
  document.querySelectorAll(".admin-col").forEach((el) => {
    el.classList.toggle("hidden", !appState.isAdmin);
  });

  // Boot Modules
  await initServicesModule();
  await initCustomersModule();
  initReportsModule();
  if (appState.isAdmin) {
    await initAdminUsersModule();
  }
});