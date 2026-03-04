// ============================================================
// BackendMain.js — All-in-one backend for X-Gym
// Handles: Firebase Auth, Realtime Database, Role Routing, Cart,
//          Client Features, Trainer Features, UI Utilities
// ============================================================

// ============================================================
// SECTION 1: FIREBASE CONFIGURATION
// ============================================================

const firebaseConfig = {
  apiKey: "",
  authDomain: "",
  databaseURL: "",
  projectId: "",
  storageBucket: "",
  messagingSenderId: "",
  appId: "",
};

firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db   = firebase.database();

// ============================================================
// SECTION 2: UTILITY FUNCTIONS
// ============================================================

/**
 * Generate a random 8-character alphanumeric share code.
 */
function generateShareCode() {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let code = "";
  for (let i = 0; i < 8; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

/**
 * Format a timestamp (ISO string or epoch ms) into a readable string.
 * @param {string|number} timestamp
 * @returns {string}
 */
function formatDate(timestamp) {
  if (!timestamp) return "";
  const d = new Date(timestamp);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-GB", {
    day: "2-digit", month: "short", year: "numeric"
  });
}

/**
 * Display a toast notification at the bottom of the screen.
 * @param {string} message
 * @param {"success"|"error"|"info"} type
 */
function showToast(message, type = "info") {
  let container = document.getElementById("xgym-toast-container");
  if (!container) {
    container = document.createElement("div");
    container.id = "xgym-toast-container";
    container.style.cssText = `
      position: fixed; bottom: 30px; right: 30px;
      display: flex; flex-direction: column; gap: 10px;
      z-index: 9999; pointer-events: none;
    `;
    document.body.appendChild(container);
  }

  const colors = {
    success: "rgba(0,200,80,0.9)",
    error:   "rgba(220,30,30,0.9)",
    info:    "rgba(255,80,0,0.85)"
  };

  const toast = document.createElement("div");
  toast.textContent = message;
  toast.style.cssText = `
    background: ${colors[type] || colors.info};
    color: #fff;
    padding: 14px 22px;
    border-radius: 10px;
    font-family: 'Poppins', sans-serif;
    font-size: 0.95rem;
    box-shadow: 0 4px 20px rgba(0,0,0,0.4);
    backdrop-filter: blur(8px);
    opacity: 0;
    transform: translateY(20px);
    transition: opacity 0.3s ease, transform 0.3s ease;
    pointer-events: none;
  `;
  container.appendChild(toast);

  // Animate in
  requestAnimationFrame(() => {
    toast.style.opacity = "1";
    toast.style.transform = "translateY(0)";
  });

  // Auto-remove after 3 seconds
  setTimeout(() => {
    toast.style.opacity = "0";
    toast.style.transform = "translateY(20px)";
    setTimeout(() => toast.remove(), 350);
  }, 3000);
}


/**
 * Show a modal dialog with custom HTML content and an optional confirm callback.
 * @param {string} title
 * @param {string} contentHTML
 * @param {Function|null} onConfirm
 */
function showModal(title, contentHTML, onConfirm = null) {
  // Remove any existing modal
  const existing = document.getElementById("xgym-modal");
  if (existing) existing.remove();

  const overlay = document.createElement("div");
  overlay.id = "xgym-modal";
  overlay.style.cssText = `
    position: fixed; inset: 0;
    background: rgba(0,0,0,0.7);
    backdrop-filter: blur(6px);
    z-index: 10000;
    display: flex; align-items: center; justify-content: center;
  `;

  const box = document.createElement("div");
  box.style.cssText = `
    background: rgba(20,20,20,0.95);
    border: 1px solid rgba(255,255,255,0.1);
    border-radius: 16px;
    padding: 36px 40px;
    max-width: 500px;
    width: 90%;
    color: #fff;
    font-family: 'Poppins', sans-serif;
    box-shadow: 0 0 40px rgba(255,0,60,0.3);
  `;

  const titleEl = document.createElement("h2");
  titleEl.textContent = title;
  titleEl.style.cssText = "margin: 0 0 18px; font-size: 1.5rem; color: #ff4d4d;";

  const body = document.createElement("div");
  body.innerHTML = contentHTML;
  body.style.marginBottom = "24px";

  const btnRow = document.createElement("div");
  btnRow.style.cssText = "display: flex; gap: 12px; justify-content: flex-end;";

  const closeBtn = document.createElement("button");
  closeBtn.textContent = "Close";
  closeBtn.style.cssText = `
    padding: 10px 22px; border: none; border-radius: 8px;
    background: rgba(255,255,255,0.1); color: #fff; cursor: pointer;
    font-family: 'Poppins', sans-serif;
  `;
  closeBtn.addEventListener("click", () => overlay.remove());

  btnRow.appendChild(closeBtn);

  if (onConfirm) {
    const confirmBtn = document.createElement("button");
    confirmBtn.textContent = "Confirm";
    confirmBtn.style.cssText = `
      padding: 10px 22px; border: none; border-radius: 8px;
      background: linear-gradient(90deg, #ff0033, #ff5500);
      color: #fff; cursor: pointer; font-family: 'Poppins', sans-serif;
    `;
    confirmBtn.addEventListener("click", () => {
      onConfirm();
      overlay.remove();
    });
    btnRow.appendChild(confirmBtn);
  }

  box.appendChild(titleEl);
  box.appendChild(body);
  box.appendChild(btnRow);
  overlay.appendChild(box);
  overlay.addEventListener("click", (e) => { if (e.target === overlay) overlay.remove(); });
  document.body.appendChild(overlay);
}

// ============================================================
// SECTION 3: FIREBASE AUTH FUNCTIONS
// ============================================================

// Flag: true while a login or register redirect is in progress.
// Prevents onAuthStateChanged from racing and interfering.
let _authActionInProgress = false;

/**
 * Helper: force-navigate to a page. Tries every method available.
 */
function _forceRedirect(target) {
  console.log("[X-Gym] Redirecting to:", target);
  try { window.location.assign(target); } catch(e) {}
  try { window.location.href = target; } catch(e) {}
  setTimeout(function() {
    try { window.location.replace(target); } catch(e) {}
  }, 300);
  setTimeout(function() {
    window.open(target, "_self");
  }, 800);
}

/**
 * Register a new user with email/password and save their profile to RTDB.
 * @param {string} email
 * @param {string} password
 * @param {string} name
 * @param {"client"|"trainer"} role
 */
async function registerUser(email, password, name, role) {
  _authActionInProgress = true;
  console.log("[X-Gym] registerUser called for:", email, role);
  const cred = await auth.createUserWithEmailAndPassword(email, password);
  console.log("[X-Gym] Auth user created:", cred.user.uid);
  const uid  = cred.user.uid;
  const shareCode = generateShareCode();

  // Write profile to Realtime Database (fire-and-forget to not block redirect)
  db.ref("users/" + uid).set({
    name: name,
    email: email,
    role: role,
    shareCode: shareCode,
    createdAt: Date.now()
  }).then(function() {
    console.log("[X-Gym] RTDB profile written successfully");
  }).catch(function(err) {
    console.error("[X-Gym] RTDB profile write failed:", err);
  });

  return { user: cred.user, role: role };
}

/**
 * Sign in an existing user. Returns the user credential.
 * @param {string} email
 * @param {string} password
 */
async function loginUser(email, password) {
  _authActionInProgress = true;
  console.log("[X-Gym] loginUser called for:", email);
  const cred = await auth.signInWithEmailAndPassword(email, password);
  console.log("[X-Gym] Login successful, uid:", cred.user.uid);
  return cred;
}

/**
 * Sign out the current user and redirect to the index page.
 */
async function logoutUser() {
  await auth.signOut();
  window.location.href = "XgymIndex.xxxx.html";
}

/**
 * Listen for auth state changes.
 * @param {Function} callback  Called with (user|null)
 */
function onAuthChange(callback) {
  auth.onAuthStateChanged(callback);
}

/**
 * Return the currently signed-in Firebase user (or null).
 */
function getCurrentUser() {
  return auth.currentUser;
}

/**
 * Fetch a user's profile from RTDB.
 * @param {string} uid
 * @returns {Object|null}
 */
async function getUserProfile(uid) {
  const snap = await db.ref("users/" + uid).once("value");
  if (!snap.exists()) return null;
  return { id: uid, ...snap.val() };
}

// ============================================================
// SECTION 4: CART (localStorage-based)
// ============================================================

const CART_KEY = "xgym_cart";

/** Return the current cart array. */
function getCart() {
  return JSON.parse(localStorage.getItem(CART_KEY) || "[]");
}

/** Persist the cart array. */
function _saveCart(cart) {
  localStorage.setItem(CART_KEY, JSON.stringify(cart));
}

/**
 * Add an item to the cart.
 * @param {{ id: string, name: string, price: number }} item
 */
function addToCart(item) {
  const cart = getCart();
  const existing = cart.find(c => c.id === item.id);
  if (existing) {
    existing.qty = (existing.qty || 1) + 1;
  } else {
    cart.push({ ...item, qty: 1 });
  }
  _saveCart(cart);
  _updateCartBadge();
}

/**
 * Remove an item from the cart by id.
 * @param {string} itemId
 */
function removeFromCart(itemId) {
  _saveCart(getCart().filter(c => c.id !== itemId));
  _updateCartBadge();
}

/** Clear all items from the cart. */
function clearCart() {
  _saveCart([]);
  _updateCartBadge();
}

/** Update sidebar cart badge count. */
function _updateCartBadge() {
  const badge = document.getElementById("cart-badge");
  if (!badge) return;
  const count = getCart().reduce((sum, c) => sum + (c.qty || 1), 0);
  badge.textContent = count;
  badge.style.display = count > 0 ? "inline-block" : "none";
}

// ============================================================
// SECTION 5: CLIENT DASHBOARD FEATURES
// ============================================================

/** Fetch all trainers from RTDB. */
async function getAvailableTrainers() {
  const snap = await db.ref("users").orderByChild("role").equalTo("trainer").once("value");
  if (!snap.exists()) return [];
  const result = [];
  snap.forEach(child => {
    result.push({ id: child.key, ...child.val() });
  });
  return result;
}

/**
 * Hire a trainer by creating a client_trainer link.
 * @param {string} clientId
 * @param {string} trainerId
 */
async function hireTrainer(clientId, trainerId) {
  const newRef = db.ref("client_trainer").push();
  await newRef.set({
    clientId: clientId,
    trainerId: trainerId,
    status: "active",
    createdAt: Date.now()
  });
}

/**
 * Get hired trainer IDs for a client.
 * @param {string} clientId
 * @returns {string[]}
 */
async function _getHiredTrainerIds(clientId) {
  const snap = await db.ref("client_trainer").orderByChild("clientId").equalTo(clientId).once("value");
  if (!snap.exists()) return [];
  const ids = [];
  snap.forEach(child => {
    const data = child.val();
    if (data.status === "active") ids.push(data.trainerId);
  });
  return ids;
}

/**
 * Fetch workouts assigned to a client.
 * @param {string} clientId
 */
async function getClientWorkouts(clientId) {
  const snap = await db.ref("workouts").orderByChild("clientId").equalTo(clientId).once("value");
  if (!snap.exists()) return [];
  const result = [];
  snap.forEach(child => {
    result.push({ id: child.key, ...child.val() });
  });
  return result;
}

/**
 * Log a progress entry for a client.
 * @param {string} clientId
 * @param {Object} data
 */
async function logProgress(clientId, data) {
  const newRef = db.ref("progress").push();
  await newRef.set({
    clientId: clientId,
    ...data,
    createdAt: Date.now()
  });
}

/**
 * Fetch progress entries for a client, sorted by date ascending.
 * @param {string} clientId
 */
async function getProgress(clientId) {
  const snap = await db.ref("progress").orderByChild("clientId").equalTo(clientId).once("value");
  if (!snap.exists()) return [];
  const result = [];
  snap.forEach(child => {
    result.push({ id: child.key, ...child.val() });
  });
  // Sort by createdAt ascending
  result.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  return result;
}

/**
 * Log a meal entry for a client.
 * @param {string} clientId
 * @param {Object} data
 */
async function logMeal(clientId, data) {
  const newRef = db.ref("meals").push();
  await newRef.set({
    clientId: clientId,
    ...data,
    createdAt: Date.now()
  });
}

/**
 * Fetch meal entries for a client.
 * @param {string} clientId
 */
async function getMeals(clientId) {
  const snap = await db.ref("meals").orderByChild("clientId").equalTo(clientId).once("value");
  if (!snap.exists()) return [];
  const result = [];
  snap.forEach(child => {
    result.push({ id: child.key, ...child.val() });
  });
  // Sort by createdAt descending
  result.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  return result;
}

/**
 * Fetch membership info for a user.
 * @param {string} userId
 */
async function getMembership(userId) {
  const snap = await db.ref("memberships").orderByChild("clientId").equalTo(userId).limitToFirst(1).once("value");
  if (!snap.exists()) return null;
  let result = null;
  snap.forEach(child => {
    result = { id: child.key, ...child.val() };
  });
  return result;
}

// ============================================================
// SECTION 6: TRAINER DASHBOARD FEATURES
// ============================================================

/**
 * Find a user by share code and role.
 * @param {string} shareCode
 * @param {string} role
 * @returns {Object|null} { id, ...profile }
 */
async function _findUserByShareCode(shareCode, role) {
  const snap = await db.ref("users").orderByChild("shareCode").equalTo(shareCode).once("value");
  if (!snap.exists()) return null;
  let found = null;
  snap.forEach(child => {
    const data = child.val();
    if (data.role === role) {
      found = { id: child.key, ...data };
    }
  });
  return found;
}

/**
 * Trainer adds a client using the client's share code.
 * @param {string} trainerUid
 * @param {string} clientShareCode
 */
async function addClientByShareCode(trainerUid, clientShareCode) {
  const client = await _findUserByShareCode(clientShareCode, "client");
  if (!client) throw new Error("No client found with that share code.");

  // Check if already linked
  const snap = await db.ref("trainer_clients").orderByChild("trainerId").equalTo(trainerUid).once("value");
  if (snap.exists()) {
    let alreadyLinked = false;
    snap.forEach(child => {
      if (child.val().clientId === client.id) alreadyLinked = true;
    });
    if (alreadyLinked) throw new Error("Client is already in your list.");
  }

  await db.ref("trainer_clients").push().set({
    trainerId: trainerUid,
    clientId: client.id,
    createdAt: Date.now()
  });

  return client;
}

/**
 * Fetch all clients linked to a trainer, with their profiles.
 * @param {string} trainerId
 */
async function getTrainerClients(trainerId) {
  const snap = await db.ref("trainer_clients").orderByChild("trainerId").equalTo(trainerId).once("value");
  if (!snap.exists()) return [];
  const profilePromises = [];
  snap.forEach(child => {
    profilePromises.push(getUserProfile(child.val().clientId));
  });
  const profiles = await Promise.all(profilePromises);
  return profiles.filter(Boolean);
}

/** Alias — fetch progress for a specific client (trainer view). */
async function getClientProgress(clientId) {
  return getProgress(clientId);
}

/** Alias — fetch meals for a specific client (trainer view). */
async function getClientMeals(clientId) {
  return getMeals(clientId);
}

/**
 * Create a workout plan for a client.
 * @param {string} trainerId
 * @param {string} clientId
 * @param {Object} workout
 */
async function createWorkout(trainerId, clientId, workout) {
  await db.ref("workouts").push().set({
    trainerId: trainerId,
    clientId: clientId,
    ...workout,
    createdAt: Date.now()
  });
}

/**
 * Create a meal plan for a client.
 * @param {string} trainerId
 * @param {string} clientId
 * @param {Object} plan
 */
async function createMealPlan(trainerId, clientId, plan) {
  await db.ref("meal_plans").push().set({
    trainerId: trainerId,
    clientId: clientId,
    ...plan,
    createdAt: Date.now()
  });
}

// ============================================================
// SECTION 7: PAGE DETECTION & INITIALIZATION
// ============================================================

/**
 * Detect the current page based on the URL filename.
 * @returns {"index"|"client"|"trainer"|"unknown"}
 */
function detectPage() {
  const path = window.location.pathname.toLowerCase();
  if (path.includes("xgymindex"))      return "index";
  if (path.includes("dashboardclient")) return "client";
  if (path.includes("trainerdashboard")) return "trainer";
  return "unknown";
}

// --------------------------------------------------------
// Panel navigation helper (client & trainer dashboards)
// --------------------------------------------------------
function initPanelNav() {
  const navItems = document.querySelectorAll(".nav-item[data-panel]");
  navItems.forEach(item => {
    item.addEventListener("click", () => {
      const panelId = item.getAttribute("data-panel");
      document.querySelectorAll(".xgym-panel").forEach(p => {
        p.style.display = "none";
      });
      const grid = document.querySelector(".grid");
      if (grid) grid.style.display = "none";
      const panel = document.getElementById(panelId);
      if (panel) panel.style.display = "block";
    });
  });

  // "Dashboard" button hides all panels, shows the main card grid
  const dashBtn = document.getElementById("nav-dashboard");
  if (dashBtn) {
    dashBtn.addEventListener("click", () => {
      document.querySelectorAll(".xgym-panel").forEach(p => {
        p.style.display = "none";
      });
      const grid = document.querySelector(".grid");
      if (grid) grid.style.display = "";
    });
  }
}

// --------------------------------------------------------
// Index page initialisation
// --------------------------------------------------------
function initIndexPage() {
  // Wire up auth forms immediately so Login/Register links work
  // even before Firebase reports auth state
  _initAuthForms();

  onAuthChange(async (user) => {
    // If a login/register action is already handling the redirect, don't interfere
    if (_authActionInProgress) return;

    if (user) {
      // Already logged in (e.g. returning user) — redirect to dashboard
      let profile = null;
      for (let attempt = 0; attempt < 5; attempt++) {
        try {
          profile = await getUserProfile(user.uid);
          if (profile) break;
        } catch (e) { /* retry */ }
        await new Promise(r => setTimeout(r, 700));
      }
      if (profile && profile.role === "trainer") {
        window.location.href = "trainerdashboard.xx.html";
      } else if (profile) {
        window.location.href = "DashboardClient.xxx.html";
      }
      return;
    }
  });
}

function _initAuthForms() {
  const overlay       = document.getElementById("auth-overlay");
  const loginForm     = document.getElementById("login-form");
  const registerForm  = document.getElementById("register-form");
  const authError     = document.getElementById("auth-error");

  const showLoginBtn    = document.getElementById("show-login-btn");
  const showRegisterBtn = document.getElementById("show-register-btn");

  const loginEmailEl    = document.getElementById("login-email");
  const loginPasswordEl = document.getElementById("login-password");
  const loginBtn        = document.getElementById("login-btn");

  const regNameEl     = document.getElementById("register-name");
  const regEmailEl    = document.getElementById("register-email");
  const regPasswordEl = document.getElementById("register-password");
  const regRoleEl     = document.getElementById("register-role");
  const registerBtn   = document.getElementById("register-btn");

  // Helper to show a specific form
  function showForm(which) {
    if (!overlay) return;
    overlay.style.display = "flex";
    loginForm.style.display    = which === "login"    ? "block" : "none";
    registerForm.style.display = which === "register" ? "block" : "none";
    if (authError) authError.textContent = "";
  }

  // Auth-menu links open overlay
  document.querySelectorAll(".auth-link").forEach(link => {
    link.addEventListener("click", (e) => {
      e.preventDefault();
      const isLogin = link.textContent.trim().toLowerCase() === "login";
      showForm(isLogin ? "login" : "register");
    });
  });

  // CTA button opens login
  const ctaBtn = document.getElementById("cta");
  if (ctaBtn) {
    ctaBtn.addEventListener("click", () => showForm("login"));
  }

  if (showLoginBtn)    showLoginBtn.addEventListener("click",    () => showForm("login"));
  if (showRegisterBtn) showRegisterBtn.addEventListener("click", () => showForm("register"));

  // Close overlay when clicking outside the form box
  if (overlay) {
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) overlay.style.display = "none";
    });
  }

  // Login submit
  if (loginBtn) {
    loginBtn.addEventListener("click", async () => {
      if (authError) authError.textContent = "";
      const emailVal    = loginEmailEl.value.trim();
      const passwordVal = loginPasswordEl.value.trim();

      if (!emailVal || !passwordVal) {
        if (authError) authError.textContent = "Please enter email and password.";
        return;
      }

      try {
        loginBtn.disabled = true;
        loginBtn.textContent = "Logging in…";
        const cred = await loginUser(emailVal, passwordVal);
        console.log("[X-Gym] Login done, fetching profile…");
        // Try to get profile for role-based redirect
        let target = "DashboardClient.xxx.html";
        try {
          const profile = await getUserProfile(cred.user.uid);
          if (profile && profile.role === "trainer") {
            target = "trainerdashboard.xx.html";
          }
        } catch (profileErr) {
          console.warn("[X-Gym] Could not fetch profile, defaulting to client dashboard", profileErr);
        }
        console.log("[X-Gym] Redirecting after login to:", target);
        _forceRedirect(target);
      } catch (err) {
        _authActionInProgress = false;
        console.error("[X-Gym] Login error:", err);
        if (authError) authError.textContent = err.message;
        showToast(err.message, "error");
        loginBtn.disabled = false;
        loginBtn.textContent = "Login";
      }
    });
  }

  // Register submit
  if (registerBtn) {
    registerBtn.addEventListener("click", async () => {
      if (authError) authError.textContent = "";
      const emailVal    = regEmailEl.value.trim();
      const passwordVal = regPasswordEl.value.trim();
      const nameVal     = regNameEl.value.trim();
      const selectedRole = regRoleEl.value;

      if (!emailVal || !passwordVal || !nameVal) {
        if (authError) authError.textContent = "Please fill in all fields.";
        return;
      }

      try {
        registerBtn.disabled = true;
        registerBtn.textContent = "Registering…";
        await registerUser(emailVal, passwordVal, nameVal, selectedRole);
        console.log("[X-Gym] Register done, redirecting…");
        // Redirect IMMEDIATELY based on the role they selected
        const target = selectedRole === "trainer"
          ? "trainerdashboard.xx.html"
          : "DashboardClient.xxx.html";
        _forceRedirect(target);
      } catch (err) {
        _authActionInProgress = false;
        console.error("[X-Gym] Register error:", err);
        if (authError) authError.textContent = err.message;
        showToast(err.message, "error");
        registerBtn.disabled = false;
        registerBtn.textContent = "Register";
      }
    });
  }
}

// --------------------------------------------------------
// Client dashboard initialisation
// --------------------------------------------------------
function initClientPage() {
  onAuthChange(async (user) => {
    if (!user) {
      window.location.href = "XgymIndex.xxxx.html";
      return;
    }

    // Retry profile fetch in case user just registered and
    // RTDB write hasn't fully propagated yet
    let profile = null;
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        profile = await getUserProfile(user.uid);
        if (profile) break;
      } catch (e) { /* retry */ }
      await new Promise(r => setTimeout(r, 600));
    }

    if (!profile || profile.role !== "client") {
      window.location.href = "XgymIndex.xxxx.html";
      return;
    }

    // Populate greeting
    const greeting = document.getElementById("client-greeting");
    if (greeting) greeting.textContent = `Hello, ${profile.name}`;

    // Logout button
    const logoutBtn = document.getElementById("logout-btn");
    if (logoutBtn) logoutBtn.addEventListener("click", logoutUser);

    // Panel navigation
    initPanelNav();
    _updateCartBadge();

    // Card clicks
    _bindCardToPanel("card-cart",       "panel-cart");
    _bindCardToPanel("card-workouts",   "panel-workouts");
    _bindCardToPanel("card-membership", "panel-membership");
    _bindCardToPanel("card-progress",   "panel-progress");
    _bindCardToPanel("card-store",      "panel-trainers");
    _bindCardToPanel("card-settings",   "panel-settings");

    // Load panels content
    _loadClientTrainersPanel(user.uid);
    _loadClientWorkoutsPanel(user.uid);
    _loadClientProgressPanel(user.uid, profile.shareCode);
    _loadClientMealsPanel(user.uid);
    _loadClientMembershipPanel(user.uid);
    _loadCartPanel();
  });
}

function _bindCardToPanel(cardId, panelId) {
  const card  = document.getElementById(cardId);
  const panel = document.getElementById(panelId);
  if (!card || !panel) return;
  card.addEventListener("click", () => {
    document.querySelectorAll(".xgym-panel").forEach(p => p.style.display = "none");
    panel.style.display = "block";
    panel.scrollIntoView({ behavior: "smooth" });
  });
}

async function _loadClientTrainersPanel(clientId) {
  const panel = document.getElementById("panel-trainers");
  if (!panel) return;

  panel.innerHTML = "<h2 style='color:#ff4d4d'>Available Trainers</h2>";

  try {
    const trainers = await getAvailableTrainers();
    if (trainers.length === 0) {
      panel.innerHTML += "<p>No trainers available yet.</p>";
      return;
    }

    // Check if already hired
    const hiredIds = await _getHiredTrainerIds(clientId);

    trainers.forEach(trainer => {
      const card = document.createElement("div");
      card.className = "card";
      card.style.marginBottom = "16px";
      const hired = hiredIds.includes(trainer.id);
      card.innerHTML = `
        <h3>${trainer.name}</h3>
        <p>${trainer.email}</p>
        <p>Share Code: <strong>${trainer.shareCode || "—"}</strong></p>
        <button
          class="btn-hire"
          data-tid="${trainer.id}"
          style="margin-top:10px;padding:8px 18px;border:none;border-radius:8px;
                 background:${hired ? "rgba(255,255,255,0.15)" : "linear-gradient(90deg,#ff0033,#ff5500)"};
                 color:#fff;cursor:${hired ? "default" : "pointer"};font-family:Poppins,sans-serif;"
          ${hired ? "disabled" : ""}>
          ${hired ? "Hired" : "Hire Trainer"}
        </button>
      `;
      panel.appendChild(card);
    });

    // Hire button events
    panel.querySelectorAll(".btn-hire:not([disabled])").forEach(btn => {
      btn.addEventListener("click", async () => {
        try {
          await hireTrainer(clientId, btn.dataset.tid);
          showToast("Trainer hired successfully!", "success");
          _loadClientTrainersPanel(clientId);
        } catch (e) {
          showToast(e.message, "error");
        }
      });
    });
  } catch (e) {
    panel.innerHTML += `<p style="color:#ff4d4d">${e.message}</p>`;
  }
}

async function _loadClientWorkoutsPanel(clientId) {
  const panel = document.getElementById("panel-workouts");
  if (!panel) return;

  panel.innerHTML = "<h2 style='color:#ff4d4d'>My Workout Plans</h2>";

  try {
    const workouts = await getClientWorkouts(clientId);
    if (workouts.length === 0) {
      panel.innerHTML += "<p>No workout plans assigned yet.</p>";
      return;
    }
    workouts.forEach(w => {
      const card = document.createElement("div");
      card.className = "card";
      card.style.marginBottom = "16px";
      const exHtml = (w.exercises || []).map(ex =>
        `<li>${ex.name} — ${ex.sets}×${ex.reps}${ex.notes ? " ("+ex.notes+")" : ""}</li>`
      ).join("");
      card.innerHTML = `
        <h3>${w.day || "Workout"}</h3>
        <ul style="padding-left:18px;opacity:0.85">${exHtml || "<li>No exercises listed.</li>"}</ul>
        <p style="font-size:0.8rem;opacity:0.5">${formatDate(w.createdAt)}</p>
      `;
      panel.appendChild(card);
    });
  } catch (e) {
    panel.innerHTML += `<p style="color:#ff4d4d">${e.message}</p>`;
  }
}

async function _loadClientProgressPanel(clientId, shareCode) {
  const panel = document.getElementById("panel-progress");
  if (!panel) return;

  panel.innerHTML = `
    <h2 style="color:#ff4d4d">Progress Tracker</h2>
    ${shareCode ? `<p style="opacity:0.6">Your share code: <strong style="color:#ff4d4d">${shareCode}</strong></p>` : ""}
    <div class="card" style="margin-bottom:20px">
      <h3>Log Progress</h3>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:12px">
        <input id="prog-weight" type="number" placeholder="Weight (kg)"
          style="padding:10px;border-radius:8px;border:1px solid rgba(255,255,255,0.15);
                 background:rgba(255,255,255,0.05);color:#fff;font-family:Poppins,sans-serif">
        <input id="prog-bench" type="number" placeholder="Bench Press (kg)"
          style="padding:10px;border-radius:8px;border:1px solid rgba(255,255,255,0.15);
                 background:rgba(255,255,255,0.05);color:#fff;font-family:Poppins,sans-serif">
        <input id="prog-squat" type="number" placeholder="Squat (kg)"
          style="padding:10px;border-radius:8px;border:1px solid rgba(255,255,255,0.15);
                 background:rgba(255,255,255,0.05);color:#fff;font-family:Poppins,sans-serif">
        <input id="prog-deadlift" type="number" placeholder="Deadlift (kg)"
          style="padding:10px;border-radius:8px;border:1px solid rgba(255,255,255,0.15);
                 background:rgba(255,255,255,0.05);color:#fff;font-family:Poppins,sans-serif">
      </div>
      <button id="log-progress-btn"
        style="margin-top:14px;padding:10px 24px;border:none;border-radius:8px;
               background:linear-gradient(90deg,#ff0033,#ff5500);color:#fff;
               cursor:pointer;font-family:Poppins,sans-serif">
        Log Progress
      </button>
    </div>
    <div id="progress-list"></div>
  `;

  document.getElementById("log-progress-btn").addEventListener("click", async () => {
    try {
      await logProgress(clientId, {
        weight:    parseFloat(document.getElementById("prog-weight").value)    || 0,
        benchPress:parseFloat(document.getElementById("prog-bench").value)     || 0,
        squat:     parseFloat(document.getElementById("prog-squat").value)     || 0,
        deadlift:  parseFloat(document.getElementById("prog-deadlift").value)  || 0,
        date:      new Date().toISOString()
      });
      showToast("Progress logged!", "success");
      _refreshProgressList(clientId);
    } catch (e) {
      showToast(e.message, "error");
    }
  });

  _refreshProgressList(clientId);
}

async function _refreshProgressList(clientId) {
  const list = document.getElementById("progress-list");
  if (!list) return;
  try {
    const entries = await getProgress(clientId);
    if (entries.length === 0) {
      list.innerHTML = "<p>No progress logged yet.</p>";
      return;
    }
    list.innerHTML = entries.map(e => `
      <div class="card" style="margin-bottom:12px;font-size:0.9rem">
        <strong>${formatDate(e.createdAt)}</strong><br>
        Weight: ${e.weight}kg &nbsp;|&nbsp;
        Bench: ${e.benchPress}kg &nbsp;|&nbsp;
        Squat: ${e.squat}kg &nbsp;|&nbsp;
        Deadlift: ${e.deadlift}kg
      </div>
    `).join("");
  } catch (e) {
    list.innerHTML = `<p style="color:#ff4d4d">${e.message}</p>`;
  }
}

async function _loadClientMealsPanel(clientId) {
  const panel = document.getElementById("panel-meals");
  if (!panel) return;

  panel.innerHTML = `
    <h2 style="color:#ff4d4d">Meal / Food Intake Tracker</h2>
    <div class="card" style="margin-bottom:20px">
      <h3>Log Meal</h3>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:12px">
        <input id="meal-name" type="text" placeholder="Meal name"
          style="padding:10px;border-radius:8px;border:1px solid rgba(255,255,255,0.15);
                 background:rgba(255,255,255,0.05);color:#fff;font-family:Poppins,sans-serif;grid-column:span 2">
        <input id="meal-calories" type="number" placeholder="Calories"
          style="padding:10px;border-radius:8px;border:1px solid rgba(255,255,255,0.15);
                 background:rgba(255,255,255,0.05);color:#fff;font-family:Poppins,sans-serif">
        <input id="meal-protein" type="number" placeholder="Protein (g)"
          style="padding:10px;border-radius:8px;border:1px solid rgba(255,255,255,0.15);
                 background:rgba(255,255,255,0.05);color:#fff;font-family:Poppins,sans-serif">
        <input id="meal-carbs" type="number" placeholder="Carbs (g)"
          style="padding:10px;border-radius:8px;border:1px solid rgba(255,255,255,0.15);
                 background:rgba(255,255,255,0.05);color:#fff;font-family:Poppins,sans-serif">
        <input id="meal-fats" type="number" placeholder="Fats (g)"
          style="padding:10px;border-radius:8px;border:1px solid rgba(255,255,255,0.15);
                 background:rgba(255,255,255,0.05);color:#fff;font-family:Poppins,sans-serif">
      </div>
      <button id="log-meal-btn"
        style="margin-top:14px;padding:10px 24px;border:none;border-radius:8px;
               background:linear-gradient(90deg,#ff0033,#ff5500);color:#fff;
               cursor:pointer;font-family:Poppins,sans-serif">
        Log Meal
      </button>
    </div>
    <div id="meal-list"></div>
  `;

  document.getElementById("log-meal-btn").addEventListener("click", async () => {
    try {
      await logMeal(clientId, {
        mealName: document.getElementById("meal-name").value.trim(),
        calories: parseFloat(document.getElementById("meal-calories").value) || 0,
        protein:  parseFloat(document.getElementById("meal-protein").value)  || 0,
        carbs:    parseFloat(document.getElementById("meal-carbs").value)    || 0,
        fats:     parseFloat(document.getElementById("meal-fats").value)     || 0,
        date: new Date().toISOString()
      });
      showToast("Meal logged!", "success");
      _refreshMealList(clientId);
    } catch (e) {
      showToast(e.message, "error");
    }
  });

  _refreshMealList(clientId);
}

async function _refreshMealList(clientId) {
  const list = document.getElementById("meal-list");
  if (!list) return;
  try {
    const entries = await getMeals(clientId);
    if (entries.length === 0) {
      list.innerHTML = "<p>No meals logged yet.</p>";
      return;
    }
    list.innerHTML = entries.map(m => `
      <div class="card" style="margin-bottom:12px;font-size:0.9rem">
        <strong>${m.mealName}</strong> — ${formatDate(m.createdAt)}<br>
        Calories: ${m.calories} &nbsp;|&nbsp;
        Protein: ${m.protein}g &nbsp;|&nbsp;
        Carbs: ${m.carbs}g &nbsp;|&nbsp;
        Fats: ${m.fats}g
      </div>
    `).join("");
  } catch (e) {
    list.innerHTML = `<p style="color:#ff4d4d">${e.message}</p>`;
  }
}

async function _loadClientMembershipPanel(clientId) {
  const panel = document.getElementById("panel-membership");
  if (!panel) return;

  panel.innerHTML = "<h2 style='color:#ff4d4d'>Membership Status</h2>";

  try {
    const membership = await getMembership(clientId);
    if (!membership) {
      panel.innerHTML += "<p>No active membership found. Please visit the front desk or store.</p>";
      return;
    }
    panel.innerHTML += `
      <div class="card">
        <h3>${membership.type || "Standard"}</h3>
        <p>Status: <strong style="color:${membership.status === "active" ? "#00c850" : "#ff4d4d"}">${membership.status || "Unknown"}</strong></p>
        <p>Expiry: ${formatDate(membership.expiresAt)}</p>
      </div>
    `;
  } catch (e) {
    panel.innerHTML += `<p style="color:#ff4d4d">${e.message}</p>`;
  }
}

function _loadCartPanel() {
  const panel = document.getElementById("panel-cart");
  if (!panel) return;

  function render() {
    const cart = getCart();
    panel.innerHTML = `
      <h2 style="color:#ff4d4d">My Cart</h2>
      ${cart.length === 0
        ? "<p>Your cart is empty.</p>"
        : cart.map(item => `
            <div class="card" style="margin-bottom:12px;display:flex;align-items:center;justify-content:space-between">
              <span>${item.name} × ${item.qty}</span>
              <span>£${(item.price * item.qty).toFixed(2)}</span>
              <button data-id="${item.id}" class="remove-cart-btn"
                style="padding:6px 14px;border:none;border-radius:6px;
                       background:rgba(255,0,60,0.6);color:#fff;cursor:pointer">
                Remove
              </button>
            </div>
          `).join("")
      }
      ${cart.length > 0 ? `
        <p style="text-align:right;font-size:1.1rem">
          Total: £${cart.reduce((s,i) => s + i.price*i.qty, 0).toFixed(2)}
        </p>
        <button id="clear-cart-btn"
          style="padding:10px 24px;border:none;border-radius:8px;
                 background:rgba(255,255,255,0.1);color:#fff;cursor:pointer">
          Clear Cart
        </button>
      ` : ""}
    `;
    panel.querySelectorAll(".remove-cart-btn").forEach(btn => {
      btn.addEventListener("click", () => { removeFromCart(btn.dataset.id); render(); });
    });
    const clearBtn = document.getElementById("clear-cart-btn");
    if (clearBtn) clearBtn.addEventListener("click", () => { clearCart(); render(); });
  }

  render();
}

// --------------------------------------------------------
// Trainer dashboard initialisation
// --------------------------------------------------------
function initTrainerPage() {
  onAuthChange(async (user) => {
    if (!user) {
      window.location.href = "XgymIndex.xxxx.html";
      return;
    }

    // Retry profile fetch in case user just registered and
    // RTDB write hasn't fully propagated yet
    let profile = null;
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        profile = await getUserProfile(user.uid);
        if (profile) break;
      } catch (e) { /* retry */ }
      await new Promise(r => setTimeout(r, 600));
    }

    if (!profile || profile.role !== "trainer") {
      window.location.href = "XgymIndex.xxxx.html";
      return;
    }

    // Populate greeting
    const greeting = document.getElementById("trainer-greeting");
    if (greeting) greeting.textContent = `Hello, ${profile.name}`;

    // Logout button
    const logoutBtn = document.getElementById("logout-btn");
    if (logoutBtn) logoutBtn.addEventListener("click", logoutUser);

    // Panel navigation
    initPanelNav();
    _updateCartBadge();

    // Card clicks
    _bindCardToPanel("card-cart",           "panel-cart");
    _bindCardToPanel("card-workout-builder","panel-workout-builder");
    _bindCardToPanel("card-membership",     "panel-membership");
    _bindCardToPanel("card-client-progress","panel-clients");
    _bindCardToPanel("card-store",          "panel-share-code");
    _bindCardToPanel("card-settings",       "panel-settings");

    // Load panels
    _loadTrainerShareCodePanel(profile.shareCode);
    _loadTrainerClientsPanel(user.uid);
    _loadTrainerWorkoutBuilderPanel(user.uid);
    _loadTrainerMealPlannerPanel(user.uid);
    _loadCartPanel();
    _loadTrainerMembershipPanel(user.uid);
  });
}

function _loadTrainerShareCodePanel(shareCode) {
  const panel = document.getElementById("panel-share-code");
  if (!panel) return;
  panel.innerHTML = `
    <h2 style="color:#ff4d4d">Your Share Code</h2>
    <div class="card">
      <p>Give this code to clients so they can find you:</p>
      <div style="font-size:2rem;font-weight:900;letter-spacing:6px;color:#ff4d4d;margin:14px 0">
        ${shareCode || "N/A"}
      </div>
    </div>
  `;
}

async function _loadTrainerClientsPanel(trainerUid) {
  const panel = document.getElementById("panel-clients");
  if (!panel) return;

  panel.innerHTML = `
    <h2 style="color:#ff4d4d">My Clients</h2>
    <div class="card" style="margin-bottom:20px">
      <h3>Add Client by Share Code</h3>
      <div style="display:flex;gap:12px;margin-top:12px">
        <input id="client-share-code-input" type="text" placeholder="Client share code"
          style="flex:1;padding:10px;border-radius:8px;border:1px solid rgba(255,255,255,0.15);
                 background:rgba(255,255,255,0.05);color:#fff;font-family:Poppins,sans-serif">
        <button id="add-client-btn"
          style="padding:10px 22px;border:none;border-radius:8px;
                 background:linear-gradient(90deg,#ff0033,#ff5500);color:#fff;
                 cursor:pointer;font-family:Poppins,sans-serif">
          Add
        </button>
      </div>
    </div>
    <div id="client-list"></div>
  `;

  document.getElementById("add-client-btn").addEventListener("click", async () => {
    const code = document.getElementById("client-share-code-input").value.trim();
    if (!code) { showToast("Enter a share code.", "error"); return; }
    try {
      const client = await addClientByShareCode(trainerUid, code);
      showToast(`${client.name} added!`, "success");
      document.getElementById("client-share-code-input").value = "";
      _refreshClientList(trainerUid);
    } catch (e) {
      showToast(e.message, "error");
    }
  });

  _refreshClientList(trainerUid);
}

async function _refreshClientList(trainerUid) {
  const list = document.getElementById("client-list");
  if (!list) return;
  try {
    const clients = await getTrainerClients(trainerUid);
    if (clients.length === 0) {
      list.innerHTML = "<p>No clients yet. Add one using their share code.</p>";
      return;
    }
    list.innerHTML = "";
    clients.forEach(client => {
      const card = document.createElement("div");
      card.className = "card";
      card.style.marginBottom = "14px";
      card.innerHTML = `
        <h3>${client.name}</h3>
        <p>${client.email}</p>
        <p style="font-size:0.85rem;opacity:0.6">Share Code: ${client.shareCode || "—"}</p>
        <button class="view-client-btn" data-cid="${client.id}" data-cname="${client.name}"
          style="margin-top:10px;padding:8px 18px;border:none;border-radius:8px;
                 background:linear-gradient(90deg,#ff0033,#ff5500);color:#fff;
                 cursor:pointer;font-family:Poppins,sans-serif">
          View Details
        </button>
      `;
      list.appendChild(card);
    });

    list.querySelectorAll(".view-client-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        _loadClientDetailPanel(btn.dataset.cid, btn.dataset.cname);
        document.querySelectorAll(".xgym-panel").forEach(p => p.style.display = "none");
        const detail = document.getElementById("panel-client-detail");
        if (detail) { detail.style.display = "block"; detail.scrollIntoView({ behavior: "smooth" }); }
      });
    });
  } catch (e) {
    list.innerHTML = `<p style="color:#ff4d4d">${e.message}</p>`;
  }
}

async function _loadClientDetailPanel(clientId, clientName) {
  const panel = document.getElementById("panel-client-detail");
  if (!panel) return;

  panel.innerHTML = `<h2 style="color:#ff4d4d">${clientName}'s Details</h2>
    <p style="opacity:0.6">Loading…</p>`;

  try {
    const [progressEntries, meals] = await Promise.all([
      getClientProgress(clientId),
      getClientMeals(clientId)
    ]);

    const progressHtml = progressEntries.length === 0
      ? "<p>No progress logged.</p>"
      : progressEntries.map(e => `
          <div class="card" style="margin-bottom:10px;font-size:0.9rem">
            <strong>${formatDate(e.createdAt)}</strong><br>
            Weight: ${e.weight}kg | Bench: ${e.benchPress}kg |
            Squat: ${e.squat}kg | Deadlift: ${e.deadlift}kg
          </div>`).join("");

    const mealsHtml = meals.length === 0
      ? "<p>No meals logged.</p>"
      : meals.map(m => `
          <div class="card" style="margin-bottom:10px;font-size:0.9rem">
            <strong>${m.mealName}</strong> — ${formatDate(m.createdAt)}<br>
            Cal: ${m.calories} | Protein: ${m.protein}g | Carbs: ${m.carbs}g | Fats: ${m.fats}g
          </div>`).join("");

    panel.innerHTML = `
      <h2 style="color:#ff4d4d">${clientName}'s Details</h2>
      <h3 style="margin-top:20px">Progress</h3>${progressHtml}
      <h3 style="margin-top:20px">Meal Log</h3>${mealsHtml}
    `;
  } catch (e) {
    panel.innerHTML += `<p style="color:#ff4d4d">${e.message}</p>`;
  }
}

async function _loadTrainerWorkoutBuilderPanel(trainerUid) {
  const panel = document.getElementById("panel-workout-builder");
  if (!panel) return;

  panel.innerHTML = `
    <h2 style="color:#ff4d4d">Workout Builder</h2>
    <div class="card">
      <h3>Create Workout for Client</h3>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:12px">
        <input id="wb-client-code" type="text" placeholder="Client share code"
          style="padding:10px;border-radius:8px;border:1px solid rgba(255,255,255,0.15);
                 background:rgba(255,255,255,0.05);color:#fff;font-family:Poppins,sans-serif">
        <input id="wb-day" type="text" placeholder="Day (e.g. Monday)"
          style="padding:10px;border-radius:8px;border:1px solid rgba(255,255,255,0.15);
                 background:rgba(255,255,255,0.05);color:#fff;font-family:Poppins,sans-serif">
      </div>
      <div id="wb-exercises" style="margin-top:16px"></div>
      <button id="wb-add-exercise"
        style="margin-top:10px;padding:8px 18px;border:none;border-radius:8px;
               background:rgba(255,255,255,0.1);color:#fff;cursor:pointer;font-family:Poppins,sans-serif">
        + Add Exercise
      </button>
      <br><br>
      <button id="wb-save"
        style="padding:10px 24px;border:none;border-radius:8px;
               background:linear-gradient(90deg,#ff0033,#ff5500);color:#fff;
               cursor:pointer;font-family:Poppins,sans-serif">
        Save Workout
      </button>
    </div>
  `;

  let exerciseCount = 0;

  document.getElementById("wb-add-exercise").addEventListener("click", () => {
    exerciseCount++;
    const row = document.createElement("div");
    row.style.cssText = "display:grid;grid-template-columns:2fr 1fr 1fr 2fr;gap:10px;margin-bottom:10px";
    row.innerHTML = `
      <input class="wb-ex-name" type="text" placeholder="Exercise name"
        style="padding:8px;border-radius:8px;border:1px solid rgba(255,255,255,0.15);
               background:rgba(255,255,255,0.05);color:#fff;font-family:Poppins,sans-serif">
      <input class="wb-ex-sets" type="number" placeholder="Sets"
        style="padding:8px;border-radius:8px;border:1px solid rgba(255,255,255,0.15);
               background:rgba(255,255,255,0.05);color:#fff;font-family:Poppins,sans-serif">
      <input class="wb-ex-reps" type="number" placeholder="Reps"
        style="padding:8px;border-radius:8px;border:1px solid rgba(255,255,255,0.15);
               background:rgba(255,255,255,0.05);color:#fff;font-family:Poppins,sans-serif">
      <input class="wb-ex-notes" type="text" placeholder="Notes (optional)"
        style="padding:8px;border-radius:8px;border:1px solid rgba(255,255,255,0.15);
               background:rgba(255,255,255,0.05);color:#fff;font-family:Poppins,sans-serif">
    `;
    document.getElementById("wb-exercises").appendChild(row);
  });

  document.getElementById("wb-save").addEventListener("click", async () => {
    const clientCode = document.getElementById("wb-client-code").value.trim();
    const day        = document.getElementById("wb-day").value.trim();
    if (!clientCode || !day) { showToast("Enter client share code and day.", "error"); return; }

    const exercises = [];
    document.querySelectorAll("#wb-exercises > div").forEach(row => {
      exercises.push({
        name:  row.querySelector(".wb-ex-name").value.trim(),
        sets:  parseInt(row.querySelector(".wb-ex-sets").value) || 0,
        reps:  parseInt(row.querySelector(".wb-ex-reps").value) || 0,
        notes: row.querySelector(".wb-ex-notes").value.trim()
      });
    });

    if (exercises.length === 0) { showToast("Add at least one exercise.", "error"); return; }

    try {
      // Resolve client by share code
      const client = await _findUserByShareCode(clientCode, "client");
      if (!client) { showToast("Client not found.", "error"); return; }
      const clientId = client.id;

      await createWorkout(trainerUid, clientId, { day, exercises });
      showToast("Workout saved!", "success");
    } catch (e) {
      showToast(e.message, "error");
    }
  });
}

async function _loadTrainerMealPlannerPanel(trainerUid) {
  const panel = document.getElementById("panel-meal-planner");
  if (!panel) return;

  panel.innerHTML = `
    <h2 style="color:#ff4d4d">Meal Planner</h2>
    <div class="card">
      <h3>Create Meal Plan for Client</h3>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:12px">
        <input id="mp-client-code" type="text" placeholder="Client share code"
          style="padding:10px;border-radius:8px;border:1px solid rgba(255,255,255,0.15);
                 background:rgba(255,255,255,0.05);color:#fff;font-family:Poppins,sans-serif">
        <input id="mp-day" type="text" placeholder="Day (e.g. Monday)"
          style="padding:10px;border-radius:8px;border:1px solid rgba(255,255,255,0.15);
                 background:rgba(255,255,255,0.05);color:#fff;font-family:Poppins,sans-serif">
      </div>
      <div id="mp-meals" style="margin-top:16px"></div>
      <button id="mp-add-meal"
        style="margin-top:10px;padding:8px 18px;border:none;border-radius:8px;
               background:rgba(255,255,255,0.1);color:#fff;cursor:pointer;font-family:Poppins,sans-serif">
        + Add Meal
      </button>
      <br><br>
      <button id="mp-save"
        style="padding:10px 24px;border:none;border-radius:8px;
               background:linear-gradient(90deg,#ff0033,#ff5500);color:#fff;
               cursor:pointer;font-family:Poppins,sans-serif">
        Save Meal Plan
      </button>
    </div>
  `;

  document.getElementById("mp-add-meal").addEventListener("click", () => {
    const row = document.createElement("div");
    row.style.cssText = "display:grid;grid-template-columns:2fr 1fr 1fr 1fr 1fr 1fr;gap:8px;margin-bottom:10px";
    row.innerHTML = `
      <input class="mp-m-name" type="text" placeholder="Meal name"
        style="padding:8px;border-radius:8px;border:1px solid rgba(255,255,255,0.15);
               background:rgba(255,255,255,0.05);color:#fff;font-family:Poppins,sans-serif">
      <input class="mp-m-cal" type="number" placeholder="Cal"
        style="padding:8px;border-radius:8px;border:1px solid rgba(255,255,255,0.15);
               background:rgba(255,255,255,0.05);color:#fff;font-family:Poppins,sans-serif">
      <input class="mp-m-protein" type="number" placeholder="Protein"
        style="padding:8px;border-radius:8px;border:1px solid rgba(255,255,255,0.15);
               background:rgba(255,255,255,0.05);color:#fff;font-family:Poppins,sans-serif">
      <input class="mp-m-carbs" type="number" placeholder="Carbs"
        style="padding:8px;border-radius:8px;border:1px solid rgba(255,255,255,0.15);
               background:rgba(255,255,255,0.05);color:#fff;font-family:Poppins,sans-serif">
      <input class="mp-m-fats" type="number" placeholder="Fats"
        style="padding:8px;border-radius:8px;border:1px solid rgba(255,255,255,0.15);
               background:rgba(255,255,255,0.05);color:#fff;font-family:Poppins,sans-serif">
      <input class="mp-m-time" type="text" placeholder="Time (e.g. 8am)"
        style="padding:8px;border-radius:8px;border:1px solid rgba(255,255,255,0.15);
               background:rgba(255,255,255,0.05);color:#fff;font-family:Poppins,sans-serif">
    `;
    document.getElementById("mp-meals").appendChild(row);
  });

  document.getElementById("mp-save").addEventListener("click", async () => {
    const clientCode = document.getElementById("mp-client-code").value.trim();
    const day        = document.getElementById("mp-day").value.trim();
    if (!clientCode || !day) { showToast("Enter client share code and day.", "error"); return; }

    const meals = [];
    document.querySelectorAll("#mp-meals > div").forEach(row => {
      meals.push({
        name:    row.querySelector(".mp-m-name").value.trim(),
        calories:parseFloat(row.querySelector(".mp-m-cal").value)     || 0,
        protein: parseFloat(row.querySelector(".mp-m-protein").value) || 0,
        carbs:   parseFloat(row.querySelector(".mp-m-carbs").value)   || 0,
        fats:    parseFloat(row.querySelector(".mp-m-fats").value)    || 0,
        time:    row.querySelector(".mp-m-time").value.trim()
      });
    });

    if (meals.length === 0) { showToast("Add at least one meal.", "error"); return; }

    try {
      const client = await _findUserByShareCode(clientCode, "client");
      if (!client) { showToast("Client not found.", "error"); return; }
      const clientId = client.id;

      await createMealPlan(trainerUid, clientId, { day, meals });
      showToast("Meal plan saved!", "success");
    } catch (e) {
      showToast(e.message, "error");
    }
  });
}

async function _loadTrainerMembershipPanel(trainerUid) {
  const panel = document.getElementById("panel-membership");
  if (!panel) return;

  panel.innerHTML = "<h2 style='color:#ff4d4d'>Membership Status</h2>";

  try {
    const membership = await getMembership(trainerUid);
    if (!membership) {
      panel.innerHTML += "<p>No active membership found. Please contact the front desk.</p>";
      return;
    }
    panel.innerHTML += `
      <div class="card">
        <h3>${membership.type || "Standard"}</h3>
        <p>Status: <strong style="color:${membership.status === "active" ? "#00c850" : "#ff4d4d"}">${membership.status || "Unknown"}</strong></p>
        <p>Expiry: ${formatDate(membership.expiresAt)}</p>
      </div>
    `;
  } catch (e) {
    panel.innerHTML += `<p style="color:#ff4d4d">${e.message}</p>`;
  }
}

// ============================================================
// SECTION 8: BOOTSTRAP — Run correct init based on current page
// ============================================================
(function bootstrap() {
  const page = detectPage();
  if (page === "index")   initIndexPage();
  if (page === "client")  initClientPage();
  if (page === "trainer") initTrainerPage();
})();