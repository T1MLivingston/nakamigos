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

Score saving broke because `Code.gs` used two settings it never defined, so
every submission failed with "Server error". The live script also can't be found
in the "Bean Wars Leaderboard" Apps Script project (it has never been deployed),
so the simplest fix is a fresh deployment. The new script needs **no API key**.

1. **Open the script project.** Open the Bean Wars Google Sheet (the one with
   the *Leaderboard* tab) and choose *Extensions > Apps Script*. Opening it from
   the sheet matters: the script writes to the sheet it is attached to.
2. **Replace the code.** Open `Code.gs`, select all, and paste in
   `google-apps-script/Code.gs` from the bean-wars repo. Click **Save**.
3. **Run `testSetup`.** Pick it in the function dropdown and click **Run**.
   Approve the permissions prompt the first time. If you see "Google hasn't
   verified this app", choose *Advanced > Go to (project)*; it's your own
   script. It also adds a **Hidden** column to the sheet (see *Moderation*).
4. **Deploy.** Choose *Deploy > New deployment*, click the gear, pick
   **Web app**, set *Execute as: Me* and *Who has access: Anyone*, click
   **Deploy**, and copy the Web app URL (it ends in `/exec`).
5. **Point the game at it.** In the bean-wars repo, go to *Settings > Secrets
   and variables > Actions > Variables* and set `VITE_GOOGLE_SCRIPT_URL` to the
   new URL. (The `VITE_BEANWARS_API_KEY` secret is no longer used; you can
   delete it.)
6. **Ship it.** Merge the fix branch into `main`. The *Deploy to GitHub Pages*
   action rebuilds the game with the new URL. If you change the URL later,
   rerun *Actions > Deploy to GitHub Pages > Run workflow*.
7. **Test it.**
   - Open `<your /exec URL>?action=getScores&limit=5` in a browser. You should
     see `{"success":true,"scores":[...]}`.
   - Play a round. A new row should appear in the sheet, and the game-over
     screen says "Score recorded to leaderboard!".
   - If something fails, *Executions* in the Apps Script sidebar shows why.

Later code updates: paste the new code, then *Deploy > Manage deployments >
edit (pencil) > Version: New version > Deploy*. That keeps the same URL.

Optional: run `createWeeklyEmailTrigger` once for the Monday winner email
(recipients come from the `RECIPIENT_EMAILS` script property).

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

Each row holds the timestamp, name, score, level/wave, character, email, wallet,
a **Hidden** column and the server-measured run time. Email and wallet are
optional, are only used to contact prize winners, and are never returned by the
API. The arcade API shows one row per player: their best score.

## How spam and fake scores are stopped

Both scripts work the same way:

- **Run tickets.** When a game starts, it asks the server for a ticket. A score
  is only accepted with a valid ticket, and a ticket can't be reused (Nakamigo
  Man's allows one post per cleared level). Scripts that just post fake scores
  at the URL are rejected.
- **Server-side timing.** The server notes when it issued the ticket, so it
  knows how long the run really lasted. Scores that are impossible in that time
  are rejected (Bean Wars: over 450 points/sec; real players top out near 215.
  Cloak Hunt: a model of perfect play. Nakamigo Man: 1,500 points/sec).
- **Flood limits.** Site-wide caps on runs started and scores posted per minute,
  plus a per-name limit, so a bot can't bury the board.
- **Clean names.** Only letters, numbers, spaces and `. _ -`; obvious slurs and
  swear words (including l33t spellings) are refused.
- **Moderation.** Type `x` in a row's **Hidden** column and it disappears from
  the leaderboard (and the Bean Wars weekly email) within about 30 seconds.
  Rejected attempts show in *Executions* logs as "Rejected implausible score".

**What this can't stop:** a skilled cheater can still play a real run with a
modified copy of the game and post a believable score. No browser game can
fully prevent that. So: **check top scores before paying any prize.** Look at
the run time column, and ask the winner for a screen recording or a rematch
if a score looks off. If bots ever become a real problem, the next step is
adding Cloudflare Turnstile (a free, invisible CAPTCHA) to the start of a run.

## Capacity

Apps Script handles a community site's traffic comfortably. If the games ever
reach thousands of plays a day, or need live-updating boards or player
accounts, move to a hosted database such as Supabase (Postgres). The games
only need their fetch calls changed.
