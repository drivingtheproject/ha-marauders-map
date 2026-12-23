#!/usr/bin/env node
/* Makes app/games/world.json, the map of the World Map game (Game zone).
 * The result is committed; run this again only to change the detail:
 *   mkdir /tmp/wm && cd /tmp/wm && npm i world-atlas@2 topojson-client@3 topojson-simplify@3
 *   NODE_PATH=/tmp/wm/node_modules node professorhome/tools/world-map.js
 * Data: Natural Earth 1:50m countries (public domain), packaged by world-atlas (ISC).
 *
 * Out: { q: 50, countries: [{ id, n: name, c: continent, k: colour 0-5, r: [ring, ...] }] }
 *   ring = [lon, lat, dlon, dlat, ...] in 1/q degrees, each point as the step from the one before.
 *   A ring can carry its own continent: rc = { ring index: continent } (France has land in South America). */
'use strict';
const fs = require('fs'), path = require('path');
const topojson = require('topojson-client'), simplify = require('topojson-simplify');
const topo = require('world-atlas/countries-50m.json');
const Q = 50, OUT = path.join(__dirname, '..', 'app', 'games', 'world.json');

// continent of each country, by its name in Natural Earth
const CONT = {
  AF: "Zimbabwe|Zambia|Uganda|Tunisia|Togo|Tanzania|eSwatini|S. Sudan|Sudan|South Africa|Somalia|Somaliland|Sierra Leone|Seychelles|Senegal|São Tomé and Principe|Rwanda|Nigeria|Niger|Namibia|Mozambique|Morocco|W. Sahara|Mauritius|Mauritania|Mali|Malawi|Madagascar|Libya|Liberia|Lesotho|Kenya|Guinea-Bissau|Guinea|Ghana|Gambia|Gabon|Ethiopia|Eritrea|Eq. Guinea|Egypt|Djibouti|Côte d'Ivoire|Dem. Rep. Congo|Congo|Comoros|Chad|Central African Rep.|Cabo Verde|Cameroon|Burundi|Burkina Faso|Botswana|Benin|Angola|Algeria|Saint Helena",
  AS: "Yemen|Vietnam|Uzbekistan|Br. Indian Ocean Ter.|United Arab Emirates|Turkmenistan|Turkey|Timor-Leste|Thailand|Tajikistan|Taiwan|Syria|Sri Lanka|South Korea|Singapore|Saudi Arabia|Qatar|Philippines|Pakistan|Oman|North Korea|Nepal|Mongolia|Maldives|Malaysia|Lebanon|Laos|Kyrgyzstan|Kuwait|Kazakhstan|Jordan|Japan|Israel|Palestine|Iraq|Iran|Indonesia|India|Georgia|N. Cyprus|Cyprus|China|Macao|Hong Kong|Cambodia|Myanmar|Brunei|Bhutan|Bangladesh|Bahrain|Azerbaijan|Armenia|Afghanistan|Siachen Glacier",
  EU: "Vatican|Jersey|Guernsey|Isle of Man|United Kingdom|Ukraine|Switzerland|Sweden|Spain|Slovakia|Slovenia|Serbia|San Marino|Russia|Romania|Portugal|Poland|Norway|Netherlands|Montenegro|Moldova|Monaco|Malta|Macedonia|Luxembourg|Lithuania|Liechtenstein|Latvia|Kosovo|Italy|Ireland|Iceland|Hungary|Greece|Germany|France|Åland|Finland|Estonia|Faeroe Is.|Denmark|Czechia|Croatia|Bulgaria|Bosnia and Herz.|Belgium|Belarus|Austria|Andorra|Albania",
  NA: "U.S. Virgin Is.|Puerto Rico|United States of America|Anguilla|Cayman Is.|Bermuda|British Virgin Is.|Turks and Caicos Is.|Montserrat|Trinidad and Tobago|St. Vin. and Gren.|Saint Lucia|St. Kitts and Nevis|Panama|Aruba|Curaçao|Nicaragua|Mexico|Jamaica|Honduras|Haiti|Guatemala|Grenada|St. Pierre and Miquelon|St-Martin|St-Barthélemy|El Salvador|Dominican Rep.|Dominica|Greenland|Cuba|Costa Rica|Canada|Belize|Barbados|Bahamas|Antigua and Barb.|Sint Maarten",
  SA: "Venezuela|Uruguay|Falkland Is.|Suriname|Peru|Paraguay|Guyana|Ecuador|Colombia|Chile|Brazil|Bolivia|Argentina",
  OC: "Vanuatu|Micronesia|Marshall Is.|N. Mariana Is.|Guam|American Samoa|Pitcairn Is.|Tonga|Solomon Is.|Samoa|Papua New Guinea|Palau|New Zealand|Niue|Cook Is.|Nauru|Kiribati|Wallis and Futuna Is.|Fr. Polynesia|New Caledonia|Fiji|Australia|Indian Ocean Ter.|Norfolk Island|Ashmore and Cartier Is.",
  AN: "Antarctica|S. Geo. and the Is.|Fr. S. Antarctic Lands|Heard I. and McDonald Is."
};
const contOf = {};
Object.keys(CONT).forEach(c => CONT[c].split('|').forEach(n => { contOf[n] = c; }));

// a colour for each country that its neighbours don't have
const geoms = topo.objects.countries.geometries, near = topojson.neighbors(geoms), colour = [];
geoms.map((_, i) => i).sort((a, b) => near[b].length - near[a].length).forEach(i => {
  const used = near[i].map(j => colour[j]);
  const free = [0, 1, 2, 3, 4, 5].filter(k => !used.includes(k));
  colour[i] = free[i % Math.min(free.length, 4)];
});

const area = r => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]); return Math.abs(a / 2); };
// rings that cross the date line (Chukotka, Fiji) are cut there: one piece on each side of the map
function cut(ring) {
  const u = [ring[0].slice()];
  for (let i = 1; i < ring.length; i++) {
    let d = ring[i][0] - ring[i - 1][0];
    if (d > 180) d -= 360; else if (d < -180) d += 360;
    u.push([u[i - 1][0] + d, ring[i][1]]);
  }
  if (Math.abs(u[u.length - 1][0] - u[0][0]) > 1) return [ring];       // goes all the way round (Antarctica)
  const xs = u.map(p => p[0]), lo = Math.min(...xs), hi = Math.max(...xs), at = lo < -180.001 ? -180 : 180;
  if (lo >= -180.001 && hi <= 180.001) return [u];
  const half = keepLow => {
    const out = [], ok = p => keepLow ? p[0] <= at : p[0] >= at;
    for (let i = 0; i < u.length - 1; i++) {
      const a = u[i], b = u[i + 1];
      if (ok(a)) out.push(a);
      if (ok(a) !== ok(b) && a[0] !== at && b[0] !== at) out.push([at, a[1] + (b[1] - a[1]) * (at - a[0]) / (b[0] - a[0])]);
    }
    if (out.length) out.push(out[0]);
    const shift = at === 180 ? (keepLow ? 0 : -360) : (keepLow ? 360 : 0);
    return out.map(p => [p[0] + shift, p[1]]);
  };
  return [half(true), half(false)].filter(r => r.length >= 4);
}
const raw = topojson.feature(topo, topo.objects.countries).features;
const slim = simplify.simplify(simplify.presimplify(topo), 0.012);
const countries = topojson.feature(slim, slim.objects.countries).features.map((f, i) => {
  const name = f.properties.name, c = contOf[name];
  if (!c) throw new Error('No continent for ' + name);
  const flat = g => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).reduce((a, p) => a.concat(p), []).reduce((a, r) => a.concat(cut(r)), []);
  let rings = flat(f.geometry).filter(r => r.length >= 4 && area(r) > 0.02);
  // a tiny country keeps its biggest island, in full detail
  if (!rings.length) rings = [flat(raw[i].geometry).sort((a, b) => area(b) - area(a))[0]];
  rings.sort((a, b) => area(b) - area(a));
  const out = { id: +f.id || 0, n: name, c, k: colour[i], r: [] };
  rings.forEach((r, ri) => {
    const d = []; let px = 0, py = 0;
    r.slice(0, -1).forEach((p, k) => {
      const x = Math.round(p[0] * Q), y = Math.round(p[1] * Q);
      if (k && x === px && y === py) return;
      d.push(x - px, y - py); px = x; py = y;
    });
    out.r.push(d);
    if (name === 'France' && r[0][0] < -30) (out.rc = out.rc || {})[ri] = r[0][1] < 8 ? 'SA' : 'NA';
  });
  return out;
});
fs.writeFileSync(OUT, JSON.stringify({ q: Q, countries }));
console.log(countries.length + ' countries, ' + countries.reduce((n, c) => n + c.r.reduce((m, r) => m + r.length / 2, 0), 0) + ' points, ' + Math.round(fs.statSync(OUT).size / 1024) + ' KB');
