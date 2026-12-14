/**
 * Nakamigos Arcade Leaderboard (Google Apps Script)
 *
 * One Google Sheet + one Web App URL serves the leaderboard for every game on
 * nakamigo.ai that uses /games/arcade-config.js (Cloak Hunt, Nakamigo Man).
 * Bean Wars keeps its own separate script and sheet.
 *
 * Setup: see leaderboard/README.md in the nakamigos repo.
 *
 * API
 *   GET  ?action=getScores&game=cloakhunt&period=all|week|day&limit=25
 *        -> { success: true, scores: [{ name, score, level, character, timestamp }] }
 *        One row per player (their best score), highest first.
 *   POST body (send as Content-Type text/plain to avoid a CORS preflight):
 *        { action: 'addScore', game, name, score, level, character, accuracy, email, wallet }
 *        -> { success: true }
 *
 * Emails and wallets are stored in the sheet (for prize payouts) but are
 * never returned by the API.
 */

var SHEET_NAME = 'Scores';
var HEADERS = ['Timestamp', 'Game', 'Name', 'Score', 'Level', 'Character', 'Accuracy', 'Email', 'Wallet'];

// Games allowed to write, with a sanity cap on score.
var GAMES = {
  cloakhunt:   { maxScore: 5000000 },
  nakamigoman: { maxScore: 5000000 }
};

var MAX_NAME_LENGTH = 20;
var RATE_LIMIT_MAX_WRITES = 6;       // per player name per game...
var RATE_LIMIT_WINDOW_SECONDS = 60;  // ...per minute
var SCORES_CACHE_TTL_SECONDS = 30;

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  try {
    var p = (e && e.parameter) || {};
    var action = p.action || 'getScores';
    if (action !== 'getScores') return json({ error: 'Unknown action' });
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
    try {
      data = JSON.parse(e.postData.contents);
    } catch (parseErr) {
      return json({ error: 'Invalid JSON' });
    }
    if (data.action !== 'addScore') return json({ error: 'Unknown action' });

    var game = String(data.game || '');
    if (!GAMES[game]) return json({ error: 'Unknown game' });

    var name = cleanText(data.name, MAX_NAME_LENGTH) || 'Anon';
    var score = Math.floor(Number(data.score));
    if (!isFinite(score) || score < 0 || score > GAMES[game].maxScore) {
      return json({ error: 'Invalid score' });
    }
    if (!checkRateLimit(game, name)) return json({ error: 'Too many requests' });

    var level = Math.max(0, Math.min(Math.floor(Number(data.level)) || 0, 9999));
    var accuracy = Number(data.accuracy);
    accuracy = isFinite(accuracy) ? Math.max(0, Math.min(Math.round(accuracy), 100)) : '';
    var email = String(data.email || '').trim().toLowerCase().slice(0, 100);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) email = '';
    var wallet = String(data.wallet || '').trim().slice(0, 100);
    if (!/^0x[a-fA-F0-9]{40}$/.test(wallet) && !/^[a-zA-Z0-9-]+\.eth$/.test(wallet)) wallet = '';

    var lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      getSheet().appendRow([
        new Date().toISOString(), game, name, score, level,
        cleanText(data.character, 40), accuracy, email, wallet
      ]);
    } finally {
      lock.releaseLock();
    }
    CacheService.getScriptCache().remove('rows');
    return json({ success: true });
  } catch (err) {
    Logger.log('doPost error: ' + err);
    return json({ error: 'Server error' });
  }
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

function checkRateLimit(game, name) {
  var cache = CacheService.getScriptCache();
  var key = 'rl_' + game + '_' + name.toLowerCase();
  var count = parseInt(cache.get(key), 10) || 0;
  if (count >= RATE_LIMIT_MAX_WRITES) return false;
  cache.put(key, String(count + 1), RATE_LIMIT_WINDOW_SECONDS);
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

/** All rows as [timestamp, game, name, score, level, character] (no email/wallet), cached briefly. */
function readRows() {
  var cache = CacheService.getScriptCache();
  var cached = cache.get('rows');
  if (cached) {
    try { return JSON.parse(cached); } catch (e) { /* re-read */ }
  }
  var sheet = getSheet();
  var last = sheet.getLastRow();
  var rows = last <= 1 ? [] : sheet.getRange(2, 1, last - 1, 6).getValues().map(function(r) {
    var ts = r[0] instanceof Date ? r[0].toISOString() : String(r[0]);
    return [ts, String(r[1]), String(r[2]), Number(r[3]) || 0, Number(r[4]) || 0, String(r[5] || '')];
  });
  var payload = JSON.stringify(rows);
  if (payload.length < 90000) cache.put('rows', payload, SCORES_CACHE_TTL_SECONDS);
  return rows;
}

function getScores(game, period, limit) {
  var cutoff = 0;
  if (period === 'day') cutoff = Date.now() - 24 * 3600 * 1000;
  if (period === 'week') cutoff = Date.now() - 7 * 24 * 3600 * 1000;

  var best = {};
  readRows().forEach(function(r) {
    if (r[1] !== game) return;
    if (cutoff && new Date(r[0]).getTime() < cutoff) return;
    var key = r[2].toLowerCase();
    if (!best[key] || r[3] > best[key].score) {
      best[key] = { name: r[2], score: r[3], level: r[4], character: r[5], timestamp: r[0] };
    }
  });
  return Object.keys(best).map(function(k) { return best[k]; })
    .sort(function(a, b) { return b.score - a.score; })
    .slice(0, limit);
}

/** Run once from the editor: creates the sheet tab and checks everything works. */
function testSetup() {
  var sheet = getSheet();
  Logger.log('Sheet ready: ' + sheet.getName() + ' (' + (sheet.getLastRow() - 1) + ' scores)');
  Logger.log('Games: ' + Object.keys(GAMES).join(', '));
}
