#!/usr/bin/env node
/* Forgot a parent PIN? Removes one person's PIN so they can set a new one.
 *   node server/reset-pin.js "Sam"            (on the Synology: Container Manager → professorhome → Terminal → Create → sh,
 *                                              then: node /opt/professorhome/server/reset-pin.js "Sam")
 * Restart the container afterwards: the running server keeps its own copy in memory. */
'use strict';
const path = require('path');
const name = (process.argv[2] || '').trim().toLowerCase();
if (!name) { console.log('Usage: node reset-pin.js "<name>"'); process.exit(1); }
const DB = require('./db')(path.resolve(process.env.DATA_DIR || path.join(__dirname, '..', 'data')));
const cfg = DB.docs.config;
const m = cfg && cfg.value && (cfg.value.members || []).find(x => String(x.name || '').toLowerCase() === name || String(x.nick || '').toLowerCase() === name);
if (!m) { console.log('Nobody called "' + process.argv[2] + '". People: ' + ((cfg && cfg.value && cfg.value.members) || []).map(x => x.name).join(', ')); process.exit(1); }
delete m.pin;
cfg.rev += 1; cfg.at = Date.now();
DB.saveDoc('config');
if (DB.close) DB.close();
console.log('Removed ' + m.name + '’s PIN. Restart the container, then set a new PIN in 🔑 → 👪 People.');
