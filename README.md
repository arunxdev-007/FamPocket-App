# FamPocket

A family expense tracker for Android and the web. Record a purchase once, see how it affects your balance, and track progress toward shared savings goals.

[Open FamPocket](https://fampocket.onrender.com/login) · [Android download](https://fampocket.onrender.com/about.html) · [Privacy](https://fampocket.onrender.com/privacy.html)

## What you can do

- Track cash and bank spending by month and category.
- Create a family group, invite people and manage access by role.
- Compare spending, set budgets and contribute to savings goals.
- Record supported changes offline and sync them when the connection returns.
- Export reports and review spending insights.
- On Android 1.3 and later, check for new releases on launch or from Settings → About FamPocket. Choose **Update now** to download the APK or **Later** to snooze the prompt for a day. Android requires installation approval.

## Run locally

Use Node.js 26 and npm. From the source directory in PowerShell, run

```powershell
npm ci
$env:JWT_SECRET = node -p "require('node:crypto').randomBytes(48).toString('hex')"
npm run dev
```

Open the URL printed by Vite. Local development uses Express and SQLite. Use a persistent private secret for long-lived sessions. The hosted version uses Google sign-in, Express and PostgreSQL on Supabase. Use your own database and OAuth credentials when deploying a fork.

## Android releases

Use JDK 21 and Android SDK 36. Set VITE_API_URL and VITE_PUBLIC_WEB_URL to your own HTTPS server origin and VITE_GOOGLE_ONLY to true for Google-only builds. Run npm run build and npx cap sync android. Build with Gradle in android/. Keep signing secrets outside the repository. Only the original signing key can update an existing sideloaded installation.

For each release, increment versionCode and versionName in android/app/build.gradle. Place FamPocket-Release.apk and FamPocket-Release.apk.sha256 in a sibling directory named android-1.3 (use the current version). Run npm run release:web to package the matching public web build and android-update.json. Publish the archive to your deployment environment. Source commits here do not publish production changes.

## Project layout

React and Vite power the UI in src/. Capacitor hosts it on Android. The local API is in server/ and the hosted API is in server-pg/. Database migrations live in supabase/migrations/. Run npm test for the core checks.

FamPocket is a personal project by [Arun Kumar](https://github.com/arunxdev-007). This is a public beta. Keep backups of important data.
