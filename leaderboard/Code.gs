/** @OnlyCurrentDoc */
/**
 * Nakamigos Arcade Leaderboard (Google Apps Script)
 *
 * One Google Sheet + one Web App URL serves the leaderboard for the arcade
 * games on nakamigo.ai (Cloak Hunt, Nakamigo Man). Bean Wars keeps its own
 * script and sheet, hardened the same way.
 *
 * Setup: see leaderboard/README.md in the nakamigos repo. No secrets or script
 * properties are needed.
 *
 * ANTI-SPAM / ANTI-CHEAT (no browser game can be made cheat-proof, so the aim
 * is to make abuse hard, cap its impact, and make cleanup trivial):
 *   1. Run tickets: a game must call startRun when play begins. A score is
 *      only accepted with a valid, unexpired ticket for that game, and each
 *      ticket can be used a limited number of times (once for most games).
 *   2. Plausibility: the server times every run itself and rejects scores
 *      (and levels/waves) that are impossible in that much play time.
 *   3. Flood limits: caps on new tickets and new scores per minute for the
 *      whole site, plus a per-player-name limit.
 *   4. Names: letters, numbers, spaces and . _ - only; offensive words blocked.
 *   5. Moderation: put anything in a row's "Hidden" column to remove it from
 *      the leaderboard (takes effect within ~30 seconds).
 *   Emails and wallets are stored for prize payouts but never returned.
 *
 * API (send POST bodies as Content-Type text/plain to avoid a CORS preflight)
 *   POST { action: 'startRun', game }                    -> { success, token }
 *   POST { action: 'addScore', game, token, name, score, level,
 *          character, accuracy, email, wallet }          -> { success }
 *   GET  ?action=getScores&game=cloakhunt&period=all|week|day&limit=25
 *        -> { success, scores: [{ name, score, level, character, timestamp }] }
 *        One row per player (their best score), highest first.
 */

var SHEET_NAME = 'Scores';
var HEADERS = ['Timestamp', 'Game', 'Name', 'Score', 'Level', 'Character', 'Accuracy', 'Email', 'Wallet', 'Hidden', 'RunSeconds'];

// Per-game rules.
//   uses:     how many scores one run ticket can submit
//   maxScore: (seconds) -> highest believable score after that much play
//   maxLevel: (seconds) -> highest believable level/wave after that much play
var GAMES = {
  cloakhunt: {
    uses: 1,
    maxScore: function(s) { return cloakHuntBound(s).score; },
    maxLevel: function(s) { return cloakHuntBound(s).wave; }
  },
  nakamigoman: {
    uses: 12, // it posts after each cleared level and again at game over
    maxScore: function(s) { return Math.round(1500 * s + 6000); },
    maxLevel: function(s) { return 2 + Math.floor(s / 5); }
  }
};

var MAX_NAME_LENGTH = 20;
var MIN_RUN_SECONDS = 3;
var RUN_TTL_SECONDS = 21600;          // tickets expire after 6 hours (CacheService max)
var MAX_STARTS_PER_MINUTE = 120;      // whole site
var MAX_WRITES_PER_MINUTE = 40;       // whole site
var MAX_WRITES_PER_NAME_PER_MINUTE = 4;
var SCORES_CACHE_TTL_SECONDS = 30;
var BLOCKED_WORDS = ['fuck', 'shit', 'cunt', 'nigg', 'fag', 'retard', 'whore', 'slut', 'rape', 'nazi', 'hitler', 'kike', 'chink'];

// ---------------------------------------------------------------------------
// Entry points
// ---------------------------------------------------------------------------

function doGet(e) {
  try {
    var p = (e && e.parameter) || {};
    if ((p.action || 'getScores') !== 'getScores') return json({ error: 'Unknown action' });
    var game = String(p.game || '');
    if (!GAMES[game]) return json({ error: 'Unknown game' });
    var limit = Math.max(1, Math.min(parseInt(p.limit, 10) || 25, 100));
    return json({ success: true, scores: getScores(game, normalizePeriod(p.period), limit) });
  } catch (err) {
    Logger.log('doGet error: ' + err);
    return json({ error: 'Server error' });
  }
}

function doPost(e) {
  try {
    var data;
    try { data = JSON.parse(e.postData.contents); } catch (parseErr) { return json({ error: 'Invalid JSON' }); }
    var game = String(data.game || '');
    if (!GAMES[game]) return json({ error: 'Unknown game' });
    if (data.action === 'startRun') return startRun(game);
    if (data.action === 'addScore') return addScore(game, data);
    return json({ error: 'Unknown action' });
  } catch (err) {
    Logger.log('doPost error: ' + err);
    return json({ error: 'Server error' });
  }
}

// ---------------------------------------------------------------------------
// Runs and scores
// ---------------------------------------------------------------------------

function startRun(game) {
  if (!bumpCounter('starts', MAX_STARTS_PER_MINUTE, 60)) return json({ error: 'Busy, try again shortly' });
  var token = Utilities.getUuid().replace(/-/g, '');
  CacheService.getScriptCache().put('run_' + token, JSON.stringify({ g: game, t: Date.now(), n: 0 }), RUN_TTL_SECONDS);
  return json({ success: true, token: token });
}

function addScore(game, data) {
  var rules = GAMES[game];
  var cache = CacheService.getScriptCache();
  var token = String(data.token || '').replace(/[^a-f0-9]/gi, '').slice(0, 64);
  if (!token) return json({ error: 'Missing run ticket' });

  var name = cleanName(data.name);
  if (!name) return json({ error: 'Name not allowed' });

  var score = Math.floor(Number(data.score));
  var level = Math.max(0, Math.floor(Number(data.level)) || 0);
  if (!isFinite(score) || score < 0) return json({ error: 'Invalid score' });

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var raw = cache.get('run_' + token);
    if (!raw) return json({ error: 'Run ticket expired or already used' });
    var run = JSON.parse(raw);
    if (run.g !== game) return json({ error: 'Run ticket is for another game' });
    if (run.n >= rules.uses) return json({ error: 'Run ticket already used' });

    var seconds = (Date.now() - run.t) / 1000;
    if (seconds < MIN_RUN_SECONDS) return json({ error: 'Run too short' });
    if (score > rules.maxScore(seconds) || level > rules.maxLevel(seconds)) {
      Logger.log('Rejected implausible score: ' + game + ' ' + name + ' ' + score + ' lvl ' + level + ' in ' + Math.round(seconds) + 's');
      return json({ error: 'Score not plausible' });
    }
    if (!bumpCounter('writes', MAX_WRITES_PER_MINUTE, 60)) return json({ error: 'Busy, try again shortly' });
    if (!bumpCounter('name_' + game + '_' + name.toLowerCase(), MAX_WRITES_PER_NAME_PER_MINUTE, 60)) return json({ error: 'Too many requests' });

    run.n++;
    if (run.n >= rules.uses) cache.remove('run_' + token);
    else cache.put('run_' + token, JSON.stringify(run), RUN_TTL_SECONDS);

    var accuracy = Number(data.accuracy);
    accuracy = isFinite(accuracy) ? Math.max(0, Math.min(Math.round(accuracy), 100)) : '';
    var email = String(data.email || '').trim().toLowerCase().slice(0, 100);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) email = '';
    var wallet = String(data.wallet || '').trim().slice(0, 100);
    if (!/^0x[a-fA-F0-9]{40}$/.test(wallet) && !/^[a-zA-Z0-9-]+\.eth$/.test(wallet)) wallet = '';

    getSheet().appendRow([
      new Date().toISOString(), game, name, score, level,
      cleanText(data.character, 40), accuracy, email, wallet, '', Math.round(seconds)
    ]);
    cache.remove('rows');
  } finally {
    lock.releaseLock();
  }
  return json({ success: true });
}

function getScores(game, period, limit) {
  var cutoff = 0;
  if (period === 'day') cutoff = Date.now() - 24 * 3600 * 1000;
  if (period === 'week') cutoff = Date.now() - 7 * 24 * 3600 * 1000;
  var best = {};
  readRows().forEach(function(r) {
    if (r.game !== game || r.hidden) return;
    if (cutoff && new Date(r.timestamp).getTime() < cutoff) return;
    var key = r.name.toLowerCase();
    if (!best[key] || r.score > best[key].score) best[key] = r;
  });
  return Object.keys(best).map(function(k) {
    var r = best[k];
    return { name: r.name, score: r.score, level: r.level, character: r.character, timestamp: r.timestamp };
  }).sort(function(a, b) { return b.score - a.score; }).slice(0, limit);
}

// ---------------------------------------------------------------------------
// Plausibility model for Cloak Hunt
// Mirrors the game's rules assuming perfect play (every target hit, max combo,
// every bonus target present, fastest possible waves), plus a safety margin.
// ---------------------------------------------------------------------------

function cloakHuntBound(seconds) {
  var t = 0, score = 0;
  for (var w = 1; w <= 500; w++) {
    var n = Math.min(2 + Math.floor((w - 1) / 2), 9);
    var wf = 1 + (w - 1) * 0.1;
    var pts = n * 100 * wf * 3 + 1500 * wf + 500 * w;
    // banner 1.7s + first spawn 0.3s + spawn gaps + shortest break 1.0s
    var waveTime = 1.7 + 0.3 + (n - 1) * Math.max(0.45, 1.1 - w * 0.05) + 1.0;
    if (t + waveTime > seconds + 2) {
      // allow the wave in progress too
      return { score: Math.round((score + pts) * 1.15 + 500), wave: w + 1 };
    }
    t += waveTime;
    score += pts;
  }
  return { score: Math.round(score * 1.15), wave: 501 };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function normalizePeriod(p) {
  p = String(p || 'all').toLowerCase();
  if (p === 'day' || p === 'daily' || p === 'today') return 'day';
  if (p === 'week' || p === 'weekly') return 'week';
  return 'all';
}

function cleanText(value, maxLength) {
  return String(value == null ? '' : value).replace(/[<>"'&\u0000-\u001f]/g, '').trim().slice(0, maxLength);
}

/** Returns a safe display name, 'Anon' for blank, or '' if the name is not allowed. */
function cleanName(value) {
  var name = String(value == null ? '' : value).replace(/[^A-Za-z0-9 ._\-]/g, '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME_LENGTH);
  if (!name) return 'Anon';
  var squashed = name.toLowerCase()
    .replace(/0/g, 'o').replace(/1/g, 'i').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5/g, 's')
    .replace(/[^a-z]/g, '');
  for (var i = 0; i < BLOCKED_WORDS.length; i++) {
    if (squashed.indexOf(BLOCKED_WORDS[i]) >= 0) return '';
  }
  return name;
}

/** Fixed-window counter in CacheService. Returns false once the limit is reached. */
function bumpCounter(name, limit, windowSeconds) {
  var cache = CacheService.getScriptCache();
  var key = 'c_' + name + '_' + Math.floor(Date.now() / (windowSeconds * 1000));
  var count = parseInt(cache.get(key), 10) || 0;
  if (count >= limit) return false;
  cache.put(key, String(count + 1), windowSeconds * 2);
  return true;
}

function getSheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

/** Rows without email/wallet, cached briefly. */
function readRows() {
  var cache = CacheService.getScriptCache();
  var cached = cache.get('rows');
  if (cached) {
    try { return JSON.parse(cached); } catch (e) { /* re-read */ }
  }
  var sheet = getSheet();
  var last = sheet.getLastRow();
  var rows = last <= 1 ? [] : sheet.getRange(2, 1, last - 1, 10).getValues().map(function(r) {
    return {
      timestamp: r[0] instanceof Date ? r[0].toISOString() : String(r[0]),
      game: String(r[1]),
      name: String(r[2]),
      score: Number(r[3]) || 0,
      level: Number(r[4]) || 0,
      character: String(r[5] || ''),
      hidden: String(r[9] || '').trim() !== ''
    };
  });
  var payload = JSON.stringify(rows);
  if (payload.length < 90000) cache.put('rows', payload, SCORES_CACHE_TTL_SECONDS);
  return rows;
}

/** Run once from the editor: creates the sheet tab and checks everything works. */
function testSetup() {
  var sheet = getSheet();
  Logger.log('Sheet ready: ' + sheet.getName() + ' (' + (sheet.getLastRow() - 1) + ' scores)');
  Logger.log('Games: ' + Object.keys(GAMES).join(', '));
  Logger.log('Cloak Hunt cap after 60s: ' + GAMES.cloakhunt.maxScore(60) + ' points, wave ' + GAMES.cloakhunt.maxLevel(60));
}

// ---------------------------------------------------------------------------
// Privacy tools (see nakamigo.ai/privacy)
// ---------------------------------------------------------------------------

var CONTACT_RETENTION_DAYS = 90; // emails/wallets are erased after this many days

/** Finds a column by header name (case/space-insensitive). Returns 1-based index or 0. */
function privacyCol_(headers, names) {
  for (var i = 0; i < headers.length; i++) {
    var h = String(headers[i] || '').toLowerCase().replace(/[\s_]+/g, '');
    if (names.indexOf(h) >= 0) return i + 1;
  }
  return 0;
}

/**
 * Blanks email and wallet on rows older than CONTACT_RETENTION_DAYS.
 * Runs daily once you've run installPrivacyTrigger(); you can also run it by hand.
 */
function purgeOldContactInfo() {
  var sheet = getSheet();
  var last = sheet.getLastRow();
  if (last <= 1) return;
  var width = sheet.getLastColumn();
  var headers = sheet.getRange(1, 1, 1, width).getValues()[0];
  var cTime = privacyCol_(headers, ['timestamp']);
  var cols = [privacyCol_(headers, ['email', 'playeremail', 'emailhash']), privacyCol_(headers, ['wallet', 'walletaddress'])]
    .filter(function(c) { return c > 0; });
  if (!cTime || !cols.length) return;
  var cutoff = Date.now() - CONTACT_RETENTION_DAYS * 864e5;
  var times = sheet.getRange(2, cTime, last - 1, 1).getValues();
  var cleared = 0;
  cols.forEach(function(c) {
    var range = sheet.getRange(2, c, last - 1, 1);
    var vals = range.getValues();
    var changed = false;
    for (var r = 0; r < vals.length; r++) {
      var t = new Date(times[r][0]).getTime();
      if (vals[r][0] !== '' && t && t < cutoff) { vals[r][0] = ''; changed = true; cleared++; }
    }
    if (changed) range.setValues(vals);
  });
  Logger.log('Cleared ' + cleared + ' email/wallet value(s) older than ' + CONTACT_RETENTION_DAYS + ' days.');
}

/** Run once: schedules purgeOldContactInfo every day around 3am. */
function installPrivacyTrigger() {
  ScriptApp.getProjectTriggers().forEach(function(t) {
    if (t.getHandlerFunction() === 'purgeOldContactInfo') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('purgeOldContactInfo').timeBased().everyDays(1).atHour(3).create();
  Logger.log('Daily privacy clean-up scheduled.');
}

/**
 * Handles a deletion request. Edit the two values below, then Run.
 * Deletes every row whose player name OR email OR wallet matches (case-insensitive).
 * Leave a value as '' to ignore it.
 */
function deletePlayerData() {
  var NAME = '';           // e.g. 'BeanKing'
  var EMAIL_OR_WALLET = ''; // e.g. 'someone@example.com' or '0xabc...'
  deletePlayerRows_(NAME, EMAIL_OR_WALLET);
}

function deletePlayerRows_(name, contact) {
  name = String(name || '').trim().toLowerCase();
  contact = String(contact || '').trim().toLowerCase();
  if (!name && !contact) { Logger.log('Set NAME and/or EMAIL_OR_WALLET first.'); return 0; }
  var sheet = getSheet();
  var last = sheet.getLastRow();
  if (last <= 1) return 0;
  var data = sheet.getRange(1, 1, last, sheet.getLastColumn()).getValues();
  var cName = privacyCol_(data[0], ['name', 'playername']);
  var cEmail = privacyCol_(data[0], ['email', 'playeremail', 'emailhash']);
  var cWallet = privacyCol_(data[0], ['wallet', 'walletaddress']);
  var removed = 0;
  for (var r = data.length - 1; r >= 1; r--) {
    var row = data[r];
    var hit = (name && cName && String(row[cName - 1]).trim().toLowerCase() === name) ||
              (contact && cEmail && String(row[cEmail - 1]).trim().toLowerCase() === contact) ||
              (contact && cWallet && String(row[cWallet - 1]).trim().toLowerCase() === contact);
    if (hit) { sheet.deleteRow(r + 1); removed++; }
  }
  CacheService.getScriptCache().removeAll(['rows', 'allScores']);
  Logger.log('Deleted ' + removed + ' row(s). Also check File > Version history if you need it gone from old versions.');
  return removed;
}
