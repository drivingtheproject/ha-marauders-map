/* Where the family's data is kept: SQLite (Node's built-in node:sqlite, no packages), one file data/professorhome.db.
 *
 *   docs     key → { rev, value (JSON), at }    config, activity, lists, events …   (what screens read and write)
 *   kv       key → JSON                         'secrets': tokens and sign-ins (never sent to a browser)
 *
 * The first time, data/store.json and data/secrets.json are imported and renamed *.imported (kept, not deleted).
 * Without node:sqlite (Node older than 22.5) it falls back to the old JSON files, so nothing breaks.
 * Every document stays in memory too; each save writes just that one row (WAL, so a crash never leaves half a file). */
'use strict';
const fs = require('fs'), path = require('path');

function readJSON(file, fallback) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return fallback; } }
function writeJSON(file, data) { const tmp = file + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(data)); fs.renameSync(tmp, file); }

function loadSqlite() {
  if (process.env.PH_STORAGE === 'json') return null;
  // node:sqlite prints an "experimental" warning on Node 22; keep the log clean
  const emit = process.emitWarning;
  process.emitWarning = function (w) { if (String(w && w.message || w).indexOf('SQLite') >= 0) return; return emit.apply(process, arguments); };
  try { return require('node:sqlite'); } catch (e) { return null; } finally { setTimeout(() => { process.emitWarning = emit; }, 0); }
}

module.exports = function open(DATA_DIR) {
  const STORE_FILE = path.join(DATA_DIR, 'store.json'), SECRETS_FILE = path.join(DATA_DIR, 'secrets.json');
  const DB_FILE = path.join(DATA_DIR, 'professorhome.db');
  const sqlite = loadSqlite();

  if (!sqlite) {
    // ── fallback: the JSON files, as before ──
    const store = readJSON(STORE_FILE, { docs: {} });
    let secrets = readJSON(SECRETS_FILE, {});
    console.log('Storage: JSON files (' + (process.env.PH_STORAGE === 'json' ? 'PH_STORAGE=json' : 'node:sqlite not available on Node ' + process.version) + ')');
    return {
      engine: 'json', file: STORE_FILE, docs: store.docs,
      saveDoc() { writeJSON(STORE_FILE, store); },
      saveDocs() { writeJSON(STORE_FILE, store); },
      secrets: () => secrets,
      saveSecrets() { writeJSON(SECRETS_FILE, secrets); try { fs.chmodSync(SECRETS_FILE, 0o600); } catch (e) {} },
      size() { try { return fs.statSync(STORE_FILE).size; } catch (e) { return 0; } }
    };
  }

  const fresh = !fs.existsSync(DB_FILE);
  const db = new sqlite.DatabaseSync(DB_FILE);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA busy_timeout = 3000;');
  db.exec(`CREATE TABLE IF NOT EXISTS docs (key TEXT PRIMARY KEY, rev INTEGER NOT NULL, value TEXT, at INTEGER);
           CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT, at INTEGER);`);
  try { fs.chmodSync(DB_FILE, 0o600); } catch (e) {}
  const putDoc = db.prepare('INSERT INTO docs (key, rev, value, at) VALUES (?, ?, ?, ?) ON CONFLICT(key) DO UPDATE SET rev = excluded.rev, value = excluded.value, at = excluded.at');
  const putKV = db.prepare('INSERT INTO kv (key, value, at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, at = excluded.at');
  const stamp = () => new Date().toISOString().slice(0, 10);

  // ── one-time move from the JSON files ──
  if (fresh || !db.prepare('SELECT COUNT(*) AS n FROM docs').get().n) {
    const old = readJSON(STORE_FILE, null);
    if (old && old.docs) {
      db.exec('BEGIN');
      Object.keys(old.docs).forEach(k => { const d = old.docs[k] || {}; putDoc.run(k, +d.rev || 1, JSON.stringify(d.value === undefined ? null : d.value), +d.at || Date.now()); });
      db.exec('COMMIT');
      fs.renameSync(STORE_FILE, STORE_FILE + '.imported-' + stamp());
      console.log('Storage: moved ' + Object.keys(old.docs).length + ' documents from store.json into professorhome.db');
    }
  }
  if (!db.prepare("SELECT 1 FROM kv WHERE key = 'secrets'").get()) {
    const old = readJSON(SECRETS_FILE, null);
    if (old) {
      putKV.run('secrets', JSON.stringify(old), Date.now());
      fs.renameSync(SECRETS_FILE, SECRETS_FILE + '.imported-' + stamp());
      try { fs.chmodSync(SECRETS_FILE + '.imported-' + stamp(), 0o600); } catch (e) {}
      console.log('Storage: moved secrets.json into professorhome.db');
    }
  }

  const docs = {};
  db.prepare('SELECT key, rev, value, at FROM docs').all().forEach(r => {
    let v = null; try { v = JSON.parse(r.value); } catch (e) {}
    docs[r.key] = { rev: r.rev, value: v, at: r.at };
  });
  let secrets = {};
  const sr = db.prepare("SELECT value FROM kv WHERE key = 'secrets'").get();
  if (sr) { try { secrets = JSON.parse(sr.value) || {}; } catch (e) {} }
  console.log('Storage: SQLite ' + DB_FILE + ' (' + Object.keys(docs).length + ' documents)');

  function write(k) { const d = docs[k]; putDoc.run(k, d.rev, JSON.stringify(d.value === undefined ? null : d.value), d.at || Date.now()); }
  return {
    engine: 'sqlite', file: DB_FILE, docs,
    saveDoc(k) { write(k); },
    saveDocs(keys) { db.exec('BEGIN'); try { (keys || Object.keys(docs)).forEach(write); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; } },
    secrets: () => secrets,
    saveSecrets() { putKV.run('secrets', JSON.stringify(secrets), Date.now()); },
    size() { let n = 0; [DB_FILE, DB_FILE + '-wal'].forEach(f => { try { n += fs.statSync(f).size; } catch (e) {} }); return n; },
    close() { try { db.close(); } catch (e) {} }
  };
};
