import { firebaseConfig, deviceUid } from "./firebase-config.js";
import { isValidReading, readingFreshness } from "./readings.mjs";

const element = (id) => document.getElementById(id);
const loginPanel = element("login-panel");
const dashboard = element("dashboard");
const signInButton = element("sign-in");
const signOutButton = element("sign-out");
const loginMessage = element("login-message");
const setupMessage = element("setup-message");
const readingStatus = element("reading-status");
const connectionStatus = element("connection-status");
const dateFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "medium",
});

let latest = null;
let receivedSnapshot = false;
let readError = "";
let connected = false;
let serverTimeOffset = 0;
let subscriptions = [];

function showNotice(message, state = "") {
  readingStatus.textContent = message;
  readingStatus.dataset.state = state;
}

function clearReadings() {
  for (const id of ["liters", "fill-percent", "measured-at", "received-at",
                    "distance", "height-percent"]) {
    element(id).textContent = "—";
  }
  element("fill-progress").hidden = true;
  element("reading-quality").textContent = "Waiting for data";
}

function renderReadings() {
  connectionStatus.textContent = connected ? "Firebase connected" : "Firebase disconnected";
  connectionStatus.dataset.state = connected ? "connected" : "disconnected";
  if (readError) {
    clearReadings();
    showNotice(readError, "error");
    return;
  }
  if (!receivedSnapshot) {
    clearReadings();
    showNotice(connected ? "Waiting for a reading…" : "Connecting to Firebase…");
    return;
  }
  if (latest === null) {
    clearReadings();
    showNotice("No measurement stored yet. Keep the ESP32 connected and wait for an upload.");
    return;
  }
  if (!isValidReading(latest)) {
    clearReadings();
    showNotice("The stored measurement is invalid. Check the latest record in Firebase.", "error");
    return;
  }

  element("liters").textContent = latest.liters.toFixed(3);
  element("fill-percent").textContent = latest.fillPercent.toFixed(1);
  element("fill-progress").value = latest.fillPercent;
  element("fill-progress").hidden = false;
  element("measured-at").textContent = dateFormat.format(latest.measuredAt);
  element("received-at").textContent = dateFormat.format(latest.receivedAt);
  element("distance").textContent = latest.distanceCm.toFixed(2) + " cm";
  element("height-percent").textContent = latest.levelPercent.toFixed(1) + "%";
  element("reading-quality").textContent = latest.endpointClamped
    ? "Calibration boundary clamped" : "Within calibration references";

  const freshness = readingFreshness(latest, Date.now() + serverTimeOffset);
  if (freshness === "clock-error") {
    showNotice("Measurement time is ahead of the current time. Check clock synchronization.", "error");
  } else if (!connected) {
    showNotice("Firebase connection lost. Showing the last received measurement.", "warning");
  } else if (freshness === "stale") {
    showNotice("Outdated reading: no recent measurement for over 60 seconds. Check the ESP32 and its hotspot.", "warning");
  } else {
    showNotice("Recent reading. Updates appear automatically when the ESP32 uploads.", "fresh");
  }
}

function stopListening() {
  subscriptions.forEach((unsubscribe) => unsubscribe());
  subscriptions = [];
  latest = null;
  receivedSnapshot = false;
  readError = "";
  connected = false;
  serverTimeOffset = 0;
  clearReadings();
}

function signInError(code) {
  switch (code) {
    case "auth/invalid-credential":
    case "auth/invalid-login-credentials":
    case "auth/wrong-password":
    case "auth/user-not-found":
    case "auth/invalid-email":
      return "Check your dashboard email and password.";
    case "auth/too-many-requests":
      return "Too many sign-in attempts. Wait a moment and try again.";
    case "auth/network-request-failed":
      return "Unable to reach Firebase. Check your internet connection.";
    case "auth/user-disabled":
      return "This account is disabled. Check Firebase Authentication.";
    default:
      return "Unable to sign in. Check the Firebase configuration and Email/Password provider.";
  }
}

async function start() {
  const required = ["apiKey", "authDomain", "databaseURL", "projectId", "appId"];
  if (required.some((key) => !firebaseConfig[key]?.trim()) || !/^[\w-]+$/.test(deviceUid)) {
    setupMessage.hidden = false;
    setupMessage.textContent = "Setup required: complete firebase-config.js with your Firebase Web app configuration. Follow dashboard/README.md.";
    signInButton.textContent = "Configuration required";
    return;
  }

  // Load only the three official Firebase modules needed by this page.
  // Keep one pinned version across all imports.
  const [appSdk, authSdk, databaseSdk] = await Promise.all([
    import("https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js"),
    import("https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js"),
    import("https://www.gstatic.com/firebasejs/13.4.0/firebase-database.js"),
  ]);
  const app = appSdk.initializeApp(firebaseConfig);
  const auth = authSdk.getAuth(app);
  const database = databaseSdk.getDatabase(app);
  // Firebase manages the token. Passwords are never stored in application code.
  await authSdk.setPersistence(auth, authSdk.browserSessionPersistence);
  signInButton.disabled = false;
  signInButton.textContent = "Sign in";

  authSdk.onAuthStateChanged(auth, (user) => {
    stopListening();
    loginPanel.hidden = Boolean(user);
    dashboard.hidden = !user;
    signOutButton.hidden = !user;
    if (!user) return;
    if (user.uid === deviceUid) {
      loginMessage.textContent = "Use the dashboard reader account instead of the ESP32 account.";
      authSdk.signOut(auth).catch(() => {
        readError = "Unable to sign out the device account. Use Sign out and try your reader account.";
        renderReadings();
      });
      return;
    }
    renderReadings();

    subscriptions.push(databaseSdk.onValue(
      databaseSdk.ref(database, ".info/connected"),
      (snapshot) => {
        connected = snapshot.val() === true;
        renderReadings();
      },
    ));
    subscriptions.push(databaseSdk.onValue(
      databaseSdk.ref(database, ".info/serverTimeOffset"),
      (snapshot) => {
        serverTimeOffset = Number.isFinite(snapshot.val()) ? snapshot.val() : 0;
        renderReadings();
      },
    ));
    // Subscribe to latest only; do not download the growing history tree.
    subscriptions.push(databaseSdk.onValue(
      databaseSdk.ref(database, "devices/" + deviceUid + "/latest"),
      (snapshot) => {
        receivedSnapshot = true;
        latest = snapshot.val();
        readError = "";
        renderReadings();
      },
      () => {
        latest = null;
        readError = "Read denied or session expired. Check the reader UID in the published database rules, then sign out and sign in.";
        renderReadings();
      },
    ));
  }, () => {
    stopListening();
    loginPanel.hidden = false;
    dashboard.hidden = true;
    loginMessage.textContent = "Unable to restore your session. Reload and sign in again.";
  });

  element("login-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    signInButton.disabled = true;
    signInButton.textContent = "Signing in…";
    loginMessage.textContent = "";
    const password = element("password").value;
    element("password").value = "";
    try {
      await authSdk.signInWithEmailAndPassword(auth, element("email").value.trim(), password);
    } catch (error) {
      loginMessage.textContent = signInError(error.code);
    } finally {
      signInButton.disabled = false;
      signInButton.textContent = "Sign in";
    }
  });
  signOutButton.addEventListener("click", async () => {
    signOutButton.disabled = true;
    try {
      await authSdk.signOut(auth);
    } catch {
      showNotice("Unable to sign out. Check your connection and try again.", "error");
    } finally {
      signOutButton.disabled = false;
    }
  });
  // Check age even when Firebase has no new values to send.
  setInterval(() => {
    if (auth.currentUser) renderReadings();
  }, 1000);
}

start().catch(() => {
  setupMessage.hidden = false;
  setupMessage.textContent = "Unable to initialize Firebase. Check firebase-config.js, your internet connection, and access to www.gstatic.com.";
  signInButton.disabled = true;
  signInButton.textContent = "Dashboard unavailable";
});
