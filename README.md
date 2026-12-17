# Strength Log

Your 12-week strength program as an installable web app (PWA).
Log weight and reps per set, review history, works offline, no account, no server.

Files: index.html, style.css, app.js, data.js (your program), sw.js, manifest.webmanifest, icons/

## Put it on GitHub Pages (free)
1. Sign in at github.com and click New repository. Name it `strength-log`, set it to Public, click Create.
2. On the empty repo page click "uploading an existing file", then drag in ALL the files and the `icons` folder from the unzipped folder. Click Commit changes.
3. Go to Settings > Pages. Under Build and deployment, set Source to "Deploy from a branch", Branch `main`, folder `/ (root)`, then Save.
4. After about a minute your app is at https://YOUR-USERNAME.github.io/strength-log/

## Install on iPhone
1. Open that link in Safari (not inside another app).
2. Tap Share, then Add to Home Screen, then Add.
3. Open it from the new icon. It works offline after the first load.

## Updating later
Replace changed files in the repo. If you change app.js, style.css or data.js, also bump `CACHE` in sw.js (strength-log-v1 to v2) so phones pick up the update.
