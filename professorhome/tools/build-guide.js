#!/usr/bin/env node
/* Builds the HTML guide from the Markdown docs (no dependencies).
 *   node professorhome/tools/build-guide.js
 * Reads README.md and docs/*.md at the repo root and writes professorhome/app/guide/*.html,
 * which the app serves at /guide (also offline on the frame). Run it again after changing the docs. */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const OUT = path.join(ROOT, 'professorhome', 'app', 'guide');
const REPO = 'https://github.com/drivingtheproject/ha-marauders-map/blob/main/';

// the guide's pages, in menu order: [source, output, menu title]
const PAGES = [
  ['README.md', 'index.html', 'Overview'],
  ['docs/setup.md', 'setup.html', 'Setup'],
  ['docs/connections.md', 'connections.html', 'Connections'],
  ['docs/map.md', 'map.html', "The Marauder's Map"],
  ['docs/floor-map-builder.md', 'floor-map-builder.html', 'Floor map builder'],
  ['docs/family.md', 'family.html', 'Family, kids and points'],
  ['docs/modules.md', 'modules.html', 'Cards'],
  ['docs/screen.md', 'screen.html', 'The screen'],
  ['docs/grown-ups-room.md', 'grown-ups-room.html', "The Grown-ups' Room"],
  ['docs/assistant.md', 'assistant.html', 'Voice assistant'],
  ['docs/troubleshooting.md', 'troubleshooting.html', 'Troubleshooting'],
  ['docs/developers.md', 'developers.html', 'Developers'],
  ['docs/ha-card.md', 'ha-card.html', 'Home Assistant card'],
];

const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const slug = s => s.toLowerCase().replace(/<[^>]+>/g, '').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-');

// a link in the Markdown → where it goes in the HTML guide
function href(u, from) {
  if (/^(https?:|mailto:|#)/.test(u)) return u;
  const [file, hash] = u.split('#');
  const abs = path.normalize(path.join(path.dirname(from), file)).replace(/\\/g, '/');
  const page = PAGES.find(p => p[0] === abs);
  if (page) return page[1] + (hash ? '#' + hash : '');
  return REPO + abs + (hash ? '#' + hash : '');
}

function inline(s, from) {
  const codes = [];
  s = s.replace(/`([^`]+)`/g, (m, c) => { codes.push('<code>' + esc(c) + '</code>'); return '\u0000' + (codes.length - 1) + '\u0000'; });
  s = esc(s);
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, t, u) => '<a href="' + href(u.replace(/&amp;/g, '&'), from) + '"' + (/^https?:/.test(href(u, from)) ? ' target="_blank" rel="noopener"' : '') + '>' + t + '</a>');
  s = s.replace(/&lt;(https?:\/\/[^&\s]+)&gt;/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[^\w*])\*([^*\s][^*]*?)\*(?!\w)/g, '$1<em>$2</em>');
  s = s.replace(/&lt;(\/?(?:details|summary|br)\s*\/?)&gt;/g, '<$1>');
  return s.replace(/\u0000(\d+)\u0000/g, (m, i) => codes[+i]);
}

function render(md, from) {
  const lines = md.replace(/\r/g, '').split('\n'), out = [], toc = [];
  let i = 0;
  const isTableSep = l => /^\s*\|?\s*:?-{2,}/.test(l) && l.includes('|');
  while (i < lines.length) {
    let l = lines[i];
    if (/^\s*```/.test(l)) {                                   // code block
      const lang = l.trim().slice(3); const buf = []; i++;
      while (i < lines.length && !/^\s*```/.test(lines[i])) buf.push(lines[i++]);
      i++; out.push('<pre' + (lang ? ' data-lang="' + esc(lang) + '"' : '') + '><code>' + esc(buf.join('\n').replace(/^ {0,3}/gm, m => m)) + '</code></pre>'); continue;
    }
    if (/^\s*$/.test(l)) { i++; continue; }
    let h = l.match(/^(#{1,4})\s+(.*)$/);
    if (h) {
      const lv = h[1].length, txt = inline(h[2], from), id = slug(h[2]);
      if (lv === 2 || lv === 3) toc.push([lv, id, txt.replace(/<[^>]+>/g, '')]);
      out.push('<h' + lv + ' id="' + id + '">' + txt + (lv > 1 ? ' <a class="anchor" href="#' + id + '">#</a>' : '') + '</h' + lv + '>'); i++; continue;
    }
    if (/^\s*<\/?(details|summary)/.test(l)) { out.push(l.replace(/<summary>(.*)<\/summary>/, (m, t) => '<summary>' + inline(t, from) + '</summary>')); i++; continue; }
    if (l.includes('|') && i + 1 < lines.length && isTableSep(lines[i + 1])) {   // table
      const cells = r => r.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => inline(c.trim(), from));
      const head = cells(l); i += 2; const rows = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) rows.push(cells(lines[i++]));
      out.push('<div class="tbl"><table><thead><tr>' + head.map(c => '<th>' + c + '</th>').join('') + '</tr></thead><tbody>' +
        rows.map(r => '<tr>' + r.map(c => '<td>' + c + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>'); continue;
    }
    if (/^>\s?/.test(l)) {                                      // quote
      const buf = []; while (i < lines.length && /^>\s?/.test(lines[i])) buf.push(lines[i++].replace(/^>\s?/, ''));
      out.push('<blockquote>' + inline(buf.join(' '), from) + '</blockquote>'); continue;
    }
    if (/^\s*([-*]|\d+\.)\s+/.test(l)) {                        // lists (nested by indent)
      const stack = []; let html = '';
      const open = (ind, ol) => { stack.push([ind, ol]); html += ol ? '<ol>' : '<ul>'; };
      const close = () => { const t = stack.pop(); html += '</li>' + (t[1] ? '</ol>' : '</ul>'); };
      let first = true;
      while (i < lines.length) {
        const m = lines[i].match(/^(\s*)([-*]|\d+\.)\s+(.*)$/);
        if (!m) {
          if (/^\s*$/.test(lines[i]) && i + 1 < lines.length && (/^\s+\S/.test(lines[i + 1]) || /^\s*([-*]|\d+\.)\s+/.test(lines[i + 1]))) { i++; continue; }
          if (/^\s+\S/.test(lines[i]) && !/^\s*```/.test(lines[i])) { html += ' ' + inline(lines[i].trim(), from); i++; continue; }
          if (/^\s+```/.test(lines[i])) {                         // code inside a list item
            const buf = []; const ind = lines[i].match(/^\s*/)[0].length; i++;
            while (i < lines.length && !/^\s*```/.test(lines[i])) buf.push(lines[i++].slice(ind));
            i++; html += '<pre><code>' + esc(buf.join('\n')) + '</code></pre>'; continue;
          }
          break;
        }
        const ind = m[1].length, ol = /\d/.test(m[2]);
        if (first || ind > stack[stack.length - 1][0]) { open(ind, ol); first = false; }
        else {
          while (stack.length && ind < stack[stack.length - 1][0]) close();
          html += '</li>';
        }
        html += '<li>' + inline(m[3], from); i++;
        while (i < lines.length && /^\s*$/.test(lines[i]) && i + 1 < lines.length && (/^\s*([-*]|\d+\.)\s+/.test(lines[i + 1]) || /^\s+\S/.test(lines[i + 1]))) i++;
      }
      while (stack.length) close();
      out.push(html); continue;
    }
    const buf = [];                                             // paragraph
    while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|\s*```|>|\s*([-*]|\d+\.)\s)/.test(lines[i]) &&
      !(lines[i].includes('|') && i + 1 < lines.length && isTableSep(lines[i + 1]))) buf.push(lines[i++].trim());
    out.push('<p>' + inline(buf.join(' '), from) + '</p>');
  }
  return { html: out.join('\n'), toc };
}

const CSS = `
:root{--ink:#2b1a0e;--paper:#f6ecd6;--card:#fffaf0;--edge:#d9c49a;--accent:#8d2a24;--soft:#6b5a45;--code:#efe2c4}
*{box-sizing:border-box}html{scroll-behavior:smooth}
body{margin:0;font:17px/1.6 Georgia,"Iowan Old Style","Palatino Linotype",serif;color:var(--ink);background:var(--paper)}
a{color:var(--accent)}a:hover{text-decoration-thickness:2px}
.wrap{display:grid;grid-template-columns:270px minmax(0,1fr);min-height:100vh}
nav{position:sticky;top:0;height:100vh;overflow:auto;padding:22px 16px;background:#efe0bf;border-right:1px solid var(--edge)}
nav .brand{font-size:1.35em;font-weight:bold;font-style:italic;margin:0 6px 4px;color:var(--ink);text-decoration:none;display:block}
nav .ver{margin:0 6px 16px;color:var(--soft);font-size:.85em}
nav a.pg{display:block;padding:7px 10px;border-radius:8px;color:var(--ink);text-decoration:none}
nav a.pg:hover{background:rgba(141,42,36,.08)}nav a.pg.on{background:var(--accent);color:#fff}
nav .toc{margin:4px 0 10px 14px;padding-left:10px;border-left:2px solid var(--edge)}
nav .toc a{display:block;font-size:.88em;padding:3px 4px;color:var(--soft);text-decoration:none}nav .toc a:hover{color:var(--accent)}
nav .toc a.l3{padding-left:14px}
nav .back{display:block;margin:18px 6px 0;font-size:.9em}
main{padding:34px clamp(18px,5vw,64px) 80px;max-width:980px}
h1{font-size:2.1em;margin:.2em 0 .5em;font-style:italic}h2{font-size:1.45em;margin:1.8em 0 .5em;padding-bottom:.2em;border-bottom:1px solid var(--edge)}
h3{font-size:1.15em;margin:1.4em 0 .4em}h1,h2,h3{line-height:1.25}
.anchor{opacity:0;text-decoration:none;font-size:.7em;margin-left:.2em}h2:hover .anchor,h3:hover .anchor{opacity:.5}
code{font:.86em/1.4 ui-monospace,Menlo,Consolas,monospace;background:var(--code);padding:.1em .35em;border-radius:4px}
pre{background:#2b1a0e;color:#f6ecd6;padding:14px 16px;border-radius:10px;overflow:auto}pre code{background:none;padding:0;color:inherit}
.tbl{overflow-x:auto;margin:1em 0}table{border-collapse:collapse;width:100%;background:var(--card);border-radius:10px;overflow:hidden;box-shadow:0 1px 3px rgba(60,40,10,.12)}
th,td{padding:8px 12px;text-align:left;vertical-align:top;border-bottom:1px solid #eadcbb}th{background:#ead8b0;font-weight:bold}
tr:last-child td{border-bottom:0}
blockquote{margin:1em 0;padding:12px 16px;background:var(--card);border-left:4px solid var(--accent);border-radius:6px}
details{background:var(--card);padding:10px 14px;border-radius:8px;margin:1em 0}summary{cursor:pointer;font-weight:bold}
.pager{display:flex;justify-content:space-between;gap:12px;margin-top:50px;padding-top:18px;border-top:1px solid var(--edge)}
.pager a{display:block;padding:10px 14px;background:var(--card);border-radius:10px;text-decoration:none;box-shadow:0 1px 3px rgba(60,40,10,.12)}
.menu-btn{display:none}
@media (max-width:820px){.wrap{display:block}nav{position:fixed;inset:0 auto 0 0;width:82vw;max-width:320px;z-index:5;transform:translateX(-105%);transition:transform .2s;box-shadow:0 0 30px rgba(0,0,0,.3)}
 body.open nav{transform:none}.menu-btn{display:block;position:sticky;top:0;z-index:4;width:100%;text-align:left;padding:12px 16px;border:0;background:#efe0bf;font:inherit;font-weight:bold;border-bottom:1px solid var(--edge)}
 main{padding-top:16px}}
@media print{nav,.menu-btn,.pager{display:none}.wrap{display:block}main{max-width:none}}
`;

function page(p, idx, body, toc, version) {
  const nav = PAGES.map((q, j) => '<a class="pg' + (j === idx ? ' on' : '') + '" href="' + q[1] + '">' + esc(q[2]) + '</a>' +
    (j === idx && toc.length ? '<div class="toc">' + toc.map(t => '<a class="l' + t[0] + '" href="#' + t[1] + '">' + esc(t[2]) + '</a>').join('') + '</div>' : '')).join('');
  const prev = PAGES[idx - 1], next = PAGES[idx + 1];
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(p[2])} · ProfessorHome guide</title><link rel="stylesheet" href="guide.css"></head>
<body><div class="wrap">
<button class="menu-btn" onclick="document.body.classList.toggle('open')">☰ ProfessorHome guide · ${esc(p[2])}</button>
<nav onclick="if(event.target.tagName==='A')document.body.classList.remove('open')"><a class="brand" href="index.html">ProfessorHome</a><div class="ver">Guide · version ${esc(version)}</div>${nav}
<a class="back" href="../">← Back to the app</a></nav>
<main>
${body}
<div class="pager">${prev ? '<a href="' + prev[1] + '">← ' + esc(prev[2]) + '</a>' : '<span></span>'}${next ? '<a href="' + next[1] + '">' + esc(next[2]) + ' →</a>' : '<span></span>'}</div>
</main></div></body></html>
`;
}

const version = (fs.readFileSync(path.join(ROOT, 'professorhome/app/core/app.js'), 'utf8').match(/PH\.VERSION = '([^']+)'/) || [])[1] || '';
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'guide.css'), CSS.trim() + '\n');
PAGES.forEach((p, idx) => {
  const r = render(fs.readFileSync(path.join(ROOT, p[0]), 'utf8'), p[0]);
  fs.writeFileSync(path.join(OUT, p[1]), page(p, idx, r.html, r.toc, version));
});
console.log('Guide: ' + PAGES.length + ' pages in ' + path.relative(ROOT, OUT) + '/');
