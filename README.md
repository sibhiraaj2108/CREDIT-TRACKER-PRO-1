<<<<<<< HEAD
# Credit Tracker — B.Tech AI & DS (Regulation 2024)

A private, single-user credit tracker (169 credits) built with Vite, vanilla JavaScript (ES modules), plain CSS custom properties, Firebase Auth (Google only), and Cloud Firestore with persistent local cache. No GPA, CGPA, grades, or grade points anywhere.

## 1. Install
1. Install Node.js 18+ if you haven't already.
2. In this project folder, run:
   ```powershell
   npm install
   ```
3. Copy `.env.example` to `.env.local` and fill in your Firebase project values and `VITE_ALLOWED_EMAIL`.
4. Edit `firestore.rules` and replace `replace-with-your-email@gmail.com` with your exact Google email in lowercase.

## 2. Run locally
```powershell
npm run dev
```
Open the URL printed by Vite, sign in with your allowed Google account, and click **Choose credits-data.json** once to import your private data into Firestore.

## 3. Test & security check
Run unit tests for `src/calc.js`:
```powershell
npm test
```
Check dependency vulnerabilities:
```powershell
npm audit
```
Build for production and inspect bundle sizes:
```powershell
npm run build
npm run preview
```
Confirm `credits-data.json`, `.env.local`, and any `credits-backup-*.json` files are **never** inside `dist/` or tracked by Git (`git status`).

## 4. Deploy to Firebase Hosting
1. Install Firebase CLI (once):
   ```powershell
   npm install -g firebase-tools
   ```
2. Log in and select your project:
   ```powershell
   firebase login
   firebase use --add
   ```
3. Build and deploy both Hosting and Firestore security rules:
   ```powershell
   npm run build
   firebase deploy --only hosting,firestore:rules
   ```

## 5. Update the app
1. Make your code changes and test with `npm test`.
2. Rebuild and redeploy:
   ```powershell
   npm run build
   firebase deploy --only hosting,firestore:rules
   ```
3. Open the installed app/site — when the service worker finds the update, a **"New version available — Refresh"** toast appears.

## 6. Backup & Restore
1. Click **Backup** in the app header.
2. Click **Export backup (JSON)** to download a full copy of your categories and courses.
3. Store the backup safely outside Git (backups matching `credits-backup-*.json` are ignored by `.gitignore`).
4. To restore, open **Backup**, click **Choose backup JSON**, verify the preview counts, and click **Confirm restore**.
=======
# CREDIT-TRACKER-PRO-1
>>>>>>> 5cf16b5117fca1cef87e7fea6416bd5d3180ca15
