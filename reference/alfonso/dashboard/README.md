# Web dashboard — Stage 5, first increment

**Status:** the student reported successful Firebase uploads and completed Stage 4. This increment adds reader sign-in and the latest measurement. Live dashboard authentication and data checks remain for the student. History charts, low-water alerts, and hosting are later increments.

## Configure the reader account

1. In **Firebase Console > Authentication > Users > Add user**, create a second Email/Password account for the dashboard. Use a different account from the ESP32.
2. Copy its **UID**. In [database.rules.json](../firebase/database.rules.json), replace `REPLACE_WITH_VIEWER_UID` with it, then paste the complete file into **Realtime Database > Rules > Publish**.
3. Device write permissions are retained. The new account can read only the configured device subtree; it has no write grant. Other accounts and unsigned visitors cannot read it.

The browser signs in with the reader email/password entered in the form. No password belongs in these source files. The dashboard rejects the ESP32 account to keep daily viewing separate from device access.

## Configure the Web app

In **Project settings > General > Your apps**, register a Web app with `</>` if needed. Copy its configuration into [firebase-config.js](firebase-config.js), keeping the exported variable:

```javascript
export const firebaseConfig = {
  apiKey: "YOUR_WEB_API_KEY",
  authDomain: "YOUR_PROJECT.firebaseapp.com",
  databaseURL: "YOUR_REALTIME_DATABASE_ROOT_HTTPS_URL",
  projectId: "YOUR_PROJECT_ID",
  appId: "YOUR_WEB_APP_ID",
};
```

Use the same Firebase project as the ESP32. If the Web configuration omits `databaseURL`, copy the URL from Realtime Database's Data tab. `deviceUid` is already set from the existing rules; it identifies whose tank the page reads, not the reader's account.

This browser configuration is public and can be committed. Firebase rules protect database access. User passwords and service-account keys must not be added. [Firebase configuration documentation](https://firebase.google.com/docs/projects/learn-more#config-files-objects).

## Run locally

From the repository root in PowerShell:

```powershell
python -m http.server 8000 --bind 127.0.0.1 --directory dashboard
```

Keep the terminal running, then open [http://localhost:8000](http://localhost:8000). Use **Ctrl+C** to stop the server. If Windows cannot find Python, try `py` in place of `python`. Use HTTP rather than opening `index.html` directly, because the page imports JavaScript modules.

Sign in using the **reader account**. If an `auth/unauthorized-domain` error appears, check **Authentication > Settings > Authorized domains** and add `localhost` for development.

## How the files work

| File | Responsibility |
| --- | --- |
| `index.html` | Login form, current indicators, and measurement details. |
| `styles.css` | Responsive layout, colors, and status styles. |
| `firebase-config.js` | Public project configuration and device UID. |
| `app.js` | Load Firebase modules, manage the session, listen for data, and update the page. |
| `readings.mjs` | Validate numeric fields and classify measurement freshness. |

The official Firebase SDK is imported from its CDN at pinned version **13.4.0**. Only App, Authentication, and Realtime Database modules are loaded; there is no npm install or frontend build step. An internet connection is required to load the SDK and contact Firebase. [CDN setup](https://firebase.google.com/docs/web/alt-setup).

`signInWithEmailAndPassword()` establishes the session, and `onAuthStateChanged()` attaches or removes listeners. Firebase manages token renewal. The session uses browser-session persistence. `onValue()` listens at `devices/<deviceUid>/latest`; it receives the initial snapshot and subsequent changes without polling or downloading the complete history. [Authentication](https://firebase.google.com/docs/auth/web/password-auth), [realtime reads](https://firebase.google.com/docs/database/web/read-and-write).

## Reading states

- Valid readings show liters, volume percentage, filtered distance, height percentage, and measurement/reception times in the computer's time zone.
- Missing, malformed, and denied data display a message and dashes rather than a fabricated empty tank.
- Readings older than **60 seconds** are labeled outdated. Age is checked every second, using both measurement and reception timestamps.
- `.info/serverTimeOffset` estimates Firebase time for age checks. `.info/connected` describes this browser's connection to Firebase, not the ESP32's Wi-Fi connection.
- If the browser loses Firebase access, retained values are explicitly labeled as the last received measurement. Signing out clears the page and removes listeners.

## Manual checks

```text
[ ] Reader sign-in displays the latest liters and volume percentage.
[ ] A new ESP32 upload updates the page without a reload.
[ ] With the ESP32 off and browser online, the reading becomes outdated after 60 seconds.
[ ] Sign-out clears the readings and returns to the login form.
[ ] In the Firebase Rules Playground, the reader UID is denied a write to latest.
```

The Node tests use synthetic records to check validity and freshness; they are not physical measurements or server rule tests:

```powershell
node --test tests/dashboard_readings_test.mjs
```
