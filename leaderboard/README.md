# Leaderboards: setup and maintenance

nakamigo.ai uses Google Sheets as its leaderboard database. A Google Apps Script
"web app" sits in front of each sheet and is the API the games call. It's free
and needs no server, and the scores are a spreadsheet you can open, sort and
export.

| Game | Backend | Script file | Where the URL goes |
|---|---|---|---|
| Bean Wars | Its own sheet + script | `google-apps-script/Code.gs` in the **bean-wars** repo | GitHub variable `VITE_GOOGLE_SCRIPT_URL` (falls back to the URL in `src/config.js`) |
| Cloak Hunt, Nakamigo Man | One shared "arcade" sheet + script | `leaderboard/Code.gs` in this repo | `games/arcade-config.js` in this repo |

Use one Google account for both, ideally a shared project account rather than a
personal one, so ownership can be handed over later.

---

## A. Bring the Bean Wars leaderboard back

Score saving broke because `Code.gs` used two settings it never defined
(`RATE_LIMIT_MAX_WRITES`, `RATE_LIMIT_WINDOW_SECONDS`), so every submission failed
with "Server error". The fix is in the bean-wars repo, but Google runs its own
copy of the script, so you have to paste it in and redeploy.

1. **Open the existing script.** Go to https://script.google.com and choose
   *My Projects*, or open the Bean Wars Google Sheet and choose
   *Extensions > Apps Script*. To confirm it's the right project, open
   *Deploy > Manage deployments*: the Web app URL should match the one the
   game uses (`src/config.js` or the GitHub variable).
2. **Replace the code.** Open `Code.gs`, select all, and paste in the new
   `google-apps-script/Code.gs` from the bean-wars repo. Click **Save**.
3. **Check the API key.** Click the gear icon (*Project Settings*) and find
   *Script Properties*. There must be a property named exactly **`API_KEY`**
   (not `API_SECRET_KEY`). If it's missing, add one with a long random value
   (32+ characters) and keep a copy of the value.
4. **Run a test.** In the editor, pick `testSetup` from the function dropdown
   and click **Run**. Approve the permissions prompt the first time. If you see
   "Google hasn't verified this app", choose *Advanced > Go to (project)*; it's
   your own script. The log should say the sheet was found and the key is
   configured.
5. **Redeploy without changing the URL.** Choose *Deploy > Manage deployments*,
   click the pencil (edit) on the existing Web app, and set *Version* to
   **New version**. Keep *Execute as: Me* and *Who has access: Anyone*, then
   click **Deploy**.
   - Don't use *New deployment*: that creates a new URL, which you'd then have
     to update in GitHub.
6. **Match the key in GitHub.** In the bean-wars repo, go to *Settings > Secrets
   and variables > Actions*:
   - *Secrets* tab: `VITE_BEANWARS_API_KEY` must equal the `API_KEY` value from
     step 3.
   - *Variables* tab: if `VITE_GOOGLE_SCRIPT_URL` exists, it must be the
     current `/exec` URL.
7. **Ship the site fix.** Merge the fix branch into `main`. The *Deploy to
   GitHub Pages* action rebuilds the site. The key and URL are baked in at
   build time, so if you change either later, rerun the workflow from
   *Actions > Deploy to GitHub Pages > Run workflow*.
8. **Test it.**
   - Open `<your /exec URL>?action=getScores&limit=5` in a browser. You should
     see `{"success":true,"scores":[...]}`.
   - Play a round of Bean Wars. A new row should appear in the sheet within a
     few seconds. The game-over screen says "Score recorded to leaderboard!"
     when it worked.
   - If a POST fails, *Executions* in the Apps Script sidebar shows the exact
     error.

Optional: the weekly winner email is set up by running
`createWeeklyEmailTrigger` once. The recipients come from the `RECIPIENT_EMAILS`
script property.

---

## B. Turn on the arcade leaderboard (Cloak Hunt + Nakamigo Man)

Until this is set up, these two games keep scores on each player's own device
only.

1. **Create the sheet.** Make a new Google Sheet named *Nakamigos Arcade
   Leaderboard*.
2. **Add the script.** Choose *Extensions > Apps Script*, delete the sample
   code, and paste in `leaderboard/Code.gs` from this repo. Click **Save**.
3. **Run `testSetup`** once and approve the permissions prompt. It creates the
   *Scores* tab with headers.
4. **Deploy.** Choose *Deploy > New deployment*, click the gear, and pick
   **Web app**. Set *Execute as: Me* and *Who has access: Anyone*, click
   **Deploy**, and copy the Web app URL (it ends in `/exec`).
5. **Connect the site.** Paste the URL into `games/arcade-config.js`:
   ```js
   window.NAKA_LEADERBOARD_URL = 'https://script.google.com/macros/s/AKfy.../exec';
   ```
   Commit to `main`. GitHub Pages updates nakamigo.ai in about a minute.
6. **Test it.**
   - Open `<URL>?action=getScores&game=cloakhunt` in a browser. You should see
     `{"success":true,"scores":[]}`.
   - Play Cloak Hunt. The game-over screen should say "Score posted to the
     global leaderboard!", and a row should appear in the sheet.

**Updating the script later:** paste the new code, then use *Deploy > Manage
deployments > edit > New version*, which keeps the same URL.

**Adding a new game:** add its id to `GAMES` at the top of `Code.gs` and
redeploy as a new version.

---

## What the sheet stores

Each row holds the timestamp, game, name, score, level/wave, character,
accuracy, email and wallet. Email and wallet are optional, are only used to
contact prize winners, and are never returned by the API. The API shows one row
per player: their best score.

## Limits worth knowing

- **Cheating:** any browser game can be cheated by someone determined, whatever
  database sits behind it. The scripts validate input, cap scores and
  rate-limit, which stops casual abuse. Treat prize-worthy scores as "verify
  before paying". The Bean Wars `API_KEY` ships inside the game's JavaScript, so
  it deters casual abuse but isn't a true secret.
- **Capacity:** Apps Script handles a community site's traffic comfortably. If
  the games ever reach thousands of plays a day, or need live-updating boards
  or player accounts, move to a hosted database such as Supabase (Postgres).
  The game code only needs its two fetch calls changed.
