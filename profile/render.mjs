import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import subsetFont from 'subset-font';
import * as icons from 'simple-icons';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const config = JSON.parse(await readFile(resolve(root, 'profile/config.json'), 'utf8'));
let data = null;
try { data = JSON.parse(await readFile(resolve(root, 'profile/data/github.json'), 'utf8')); } catch {}
const sample = !data;
const sampleEnd = new Date();
const sampleData = {
  commits: 184, pullRequests: 12, issues: 8, stars: 27, repos: 14, followers: 42,
  contributions: 326, currentStreak: 4, longestStreak: 19,
  longestStreakStart: '2026-03-02', longestStreakEnd: '2026-03-20',
  languages: [{ name: 'TypeScript', size: 52 }, { name: 'Dart', size: 24 }, { name: 'Python', size: 16 }, { name: 'Kotlin', size: 8 }],
  days: Array.from({ length: 365 }, (_, i) => ({ date: new Date(sampleEnd.getTime() - (364 - i) * 86400000).toISOString().slice(0, 10), contributionCount: [0, 1, 2, 4, 7][(i * 17 + Math.floor(i / 8)) % 5] }))
};
const stats = data ?? sampleData;
const colors = config.colors;
const outputDir = resolve(root, 'profile/cards');
await mkdir(outputDir, { recursive: true });
const fontPath = fileURLToPath(import.meta.resolve('@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2'));
const fontBytes = await readFile(fontPath);
let activeChars = '';
const esc = (v) => String(v).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;');
const round = (x) => Math.round(x * 100) / 100;
const fmt = (n) => Number(n ?? 0).toLocaleString('en-US');
const logoFor = (name) => {
  const aliases = { 'Jetpack Compose': 'siJetpackcompose', 'Tailwind CSS': 'siTailwindcss', 'Framer Motion': 'siFramer', 'FastAPI': 'siFastapi', 'PostgreSQL': 'siPostgresql', 'Web Audio': null, 'Gemini API': 'siGoogle', 'Git': 'siGit' };
  const key = aliases[name] ?? `si${name.replace(/[^a-z0-9]/gi, '')}`;
  return icons[key] ?? null;
};
const iconSvg = (name, x, y, size, color) => {
  const icon = logoFor(name);
  if (icon) return `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><path fill="${color}" d="${icon.path}"/></svg>`;
  const paths = name.toLowerCase().includes('email') ? '<path d="M3 6h18v12H3z"/><path d="m3 7 9 7 9-7"/>' : name.toLowerCase().includes('linkedin') ? '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 10v7M8 7v.1M12 17v-7m0 3a3 3 0 0 1 6 0v4"/>' : '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18"/>';
  return `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
};

async function faceGrid(palette) {
  const source = resolve(root, config.photo);
  const { data: px, info } = await sharp(source).extract({ left: 350, top: 0, width: 700, height: 820 }).resize(40, 40, { fit: 'cover' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let cells = '';
  for (let y = 0; y < 40; y++) for (let x = 0; x < 40; x++) {
    const i = (y * info.width + x) * info.channels;
    const r = px[i], g = px[i + 1], b = px[i + 2];
    const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b);
    const saturation = Math.max(r, g, b) - Math.min(r, g, b);
    // Treat the near-black backdrop and shirt as empty, leaving the face as the pixel portrait.
    if (lum < 35 || (y > 29 && lum < 90)) continue;
    const shade = Math.min(6, Math.max(0, Math.floor((lum + saturation * 0.16) / 37)));
    const blend = (a, b, t) => Math.round(parseInt(a, 16) * (1 - t) + parseInt(b, 16) * t).toString(16).padStart(2, '0');
    const ramp = palette.map((hex) => hex.slice(1));
    const pos = (shade / 6) * (ramp.length - 1), lo = Math.floor(pos), hi = Math.min(ramp.length - 1, lo + 1), t = pos - lo;
    const fill = `#${blend(ramp[lo].slice(0, 2), ramp[hi].slice(0, 2), t)}${blend(ramp[lo].slice(2, 4), ramp[hi].slice(2, 4), t)}${blend(ramp[lo].slice(4, 6), ramp[hi].slice(4, 6), t)}`;
    cells += `<rect class="sq" x="${x * 8 + 5}" y="${y * 8 + 5}" width="6.1" height="6.1" rx="1.8" fill="${fill}" style="--i:${y * 40 + x}"/>`;
  }
  return cells;
}

function fontKey(chars) { return [...new Set(chars)].join(''); }
function baseSvg({ id, width, height, theme, title, body, chars }) {
  const c = colors[theme];
  const subset = subsetCache.get(fontKey(chars)) ?? '';
  const motion = `<style>@font-face{font-family:JB;src:url(data:font/woff2;base64,${subset}) format('woff2')}text{font-family:JB,'Courier New',monospace}.card{fill:${c.card};stroke:${c.border};stroke-width:2}.ink{fill:${c.text}}.muted{fill:${c.muted}}.sq,.tile{opacity:1;transform-box:fill-box;transform-origin:center}.sq{animation:pop 12s cubic-bezier(.2,.7,.25,1) calc((var(--i,0) * 0.00065s) + 0.1s) infinite}.tile{animation:flip 12s ease-in-out calc(var(--i,0) * .06s) infinite}@keyframes pop{0%,70%{opacity:1;transform:scale(1)}76%{opacity:.45;transform:scale(.8)}82%,87%{opacity:0;transform:scale(.2)}100%{opacity:1;transform:scale(1)}}@keyframes flip{0%,70%{opacity:1;transform:rotateY(0) scale(1)}76%{opacity:.45;transform:rotateY(45deg) scale(.9)}82%,87%{opacity:0;transform:rotateY(90deg) scale(.8)}100%{opacity:1;transform:rotateY(0) scale(1)}}@keyframes sweep{0%,12%{opacity:0;transform:translateX(-280px)}25%,54%{opacity:.55}68%,100%{opacity:0;transform:translateX(760px)}}@media(prefers-reduced-motion:reduce){.sq,.tile{animation:none!important;opacity:1!important;transform:none!important}.sweep{animation:none!important;opacity:0!important}}</style>`;
  const titleSvg = `<title>${esc(title)}</title>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="title-${id}">${titleSvg.replace('title>', `title id="title-${id}">`)}${motion}<rect class="card" x="1" y="1" width="${width - 2}" height="${height - 2}" rx="22"/>${body}</svg>`;
}

const subsetCache = new Map();
async function makeFont(chars) {
  const unique = fontKey(chars);
  if (!subsetCache.has(unique)) subsetCache.set(unique, (await subsetFont(fontBytes, unique, { targetFormat: 'woff2' })).toString('base64'));
  return subsetCache.get(unique);
}
const fullChars = `${config.name}${config.role}${config.location}${config.about.map((x) => x.message).join('')}${config.stack.join('')}${config.projects.map((p) => p.name + p.description + p.tags.join('')).join('')}${config.links.map((x) => x.label).join('')}stats languages contributions streak git push origin main Everything up-to-date total commits PRs issues stars repos followers Sample data TypeScript Python Dart Kotlin started learning shipped now`;
await makeFont(fullChars);

function rect(x, y, w, h, fill, cls = '', extra = '') { return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${Math.min(7, Math.floor(h / 3))}" fill="${fill}" class="${cls}" ${extra}/>`; }
function text(x, y, str, size = 16, cls = 'ink', extra = '') { activeChars += String(str); return `<text x="${x}" y="${y}" font-size="${size}" class="${cls}" ${extra}>${esc(str)}</text>`; }
function label(theme, x, y, str) { return text(x, y, str.toUpperCase(), 12, 'muted', 'letter-spacing="1.5"'); }
function wrapText(value, limit) { const words = value.split(' '), lines = []; let line = ''; for (const word of words) { if (`${line} ${word}`.trim().length > limit && line) { lines.push(line); line = word; } else line = `${line} ${word}`.trim(); } if (line) lines.push(line); return lines; }
function paletteSquares(theme) { return colors[theme].squares; }
function sampleTag(theme, x, y) { return sample ? text(x, y, 'SAMPLE DATA', 10, 'muted') : ''; }
function calendarCells(days, x, y, cell, gap, cols, theme, cap = 4, startIndex = 0, highlight = []) {
  const p = paletteSquares(theme); let out = '';
  days.forEach((day, index) => {
    const n = day.contributionCount ?? 0;
    const shade = highlight.includes(day.date) ? 4 : n === 0 ? 0 : Math.min(4, Math.ceil((n / cap) * 4));
    const col = Math.floor((index + startIndex) / 7), row = (index + startIndex) % 7;
    if (col < cols) out += rect(x + col * (cell + gap), y + row * (cell + gap), cell, cell, p[shade], 'sq', `style="--i:${index}"`);
  });
  return out;
}
function pixelName(name, x, y, cell, gap, theme) {
  const glyphs = { S:['01111','10000','10000','01110','00001','00001','11110'], I:['11111','00100','00100','00100','00100','00100','11111'], D:['11110','10001','10001','10001','10001','10001','11110'] };
  let out = '', cursor = 0, i = 2000; const p = paletteSquares(theme);
  for (const ch of name.toUpperCase()) {
    const matrix = glyphs[ch] ?? glyphs.I;
    matrix.forEach((line, row) => [...line].forEach((bit, col) => {
      const active = bit === '1';
      const fill = active ? p[4] : p[Math.min(1, (row * 5 + col * 3) % 2)];
      out += rect(x + (cursor + col) * (cell + gap), y + row * (cell + gap), cell, cell, fill, active ? 'sq' : 'sq', `style="--i:${i++}"`);
    }));
    cursor += 6;
  }
  return out;
}

async function buildCard(id, width, height, title, theme, chars, body) {
  activeChars = title;
  const bodyMarkup = await body(theme);
  const svgChars = activeChars;
  await makeFont(svgChars);
  const svg = baseSvg({ id, width, height, theme, title, body: bodyMarkup, chars: svgChars });
  await writeFile(resolve(outputDir, `${id}-${theme}.svg`), svg);
}

for (const theme of ['light', 'dark']) {
  const p = paletteSquares(theme);
  await buildCard('header', 1280, 420, `${config.name} — ${config.role}`, theme, fullChars, async () => {
    const face = await faceGrid(p);
    let graph = '';
    for (let i = 0; i < 182; i++) {
      const x = 540 + (i % 26) * 23, y = 48 + Math.floor(i / 26) * 23;
      const inName = x < 805 && x + 15 > 560 && y < 205 && y + 15 > 112;
      const on = ((i * 19 + Math.floor(i / 7) * 23) % 7) > 2;
      if (!inName) graph += rect(x, y, 15, 15, on ? p[1 + ((i * 13) % 4)] : p[0], 'sq', `style="--i:${i}"`);
    }
    return `<defs><linearGradient id="glow-${theme}"><stop stop-color="${p[4]}" stop-opacity="0"/><stop offset=".5" stop-color="${p[4]}" stop-opacity=".5"/><stop offset="1" stop-color="${p[4]}" stop-opacity="0"/></linearGradient></defs><rect x="44" y="34" width="352" height="352" rx="18" fill="${p[0]}"/>${face}<g>${graph}</g><rect class="sweep" x="540" y="55" width="170" height="165" fill="url(#glow-${theme})" style="animation:sweep 12s ease-in-out infinite"/>${pixelName(config.name, 570, 122, 10, 3, theme)}${wrapText(config.role, 48).map((line, i) => text(544, 235 + i * 27, line, 21)).join('')}${text(544, 295, config.location, 18, 'muted')}${label(theme, 544, 72, 'Flutter / React / AI-assisted development')}${label(theme, 544, 344, 'Kasaragod · India')}${text(1092, 388, '01 / 09', 14, 'muted')}`;
  });

  await buildCard('about', 1280, 330, 'About — recent commits', theme, fullChars, async () => {
    const msgs = config.about;
    let out = label(theme, 44, 48, 'git log --graph --oneline --decorate') + text(44, 78, '$ git log --graph --oneline --decorate -4', 14, 'muted');
    msgs.forEach((entry, i) => {
      const y = 126 + i * 47, hash = Array.from(entry.message).reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7).toString(16).padStart(7, '0').slice(-7);
      out += `<path d="M58 ${y - 10}v42" stroke="${p[3]}" stroke-width="2"/>` + text(52, y, '*', 19, 'ink') + text(82, y, hash, 16, 'muted') + text(158, y, entry.message.slice(0, 66) + (entry.message.length > 66 ? '…' : ''), 18) + text(1010, y, entry.date, 14, 'muted') + (i === 0 ? text(1110, y, '(HEAD -> main)', 14, 'ink') : '');
    });
    return out;
  });

  await buildCard('stack', 1280, 280, 'Technology stack', theme, fullChars, async () => {
    let out = label(theme, 38, 38, 'Stack · tools I build with');
    config.stack.forEach((name, i) => {
      const x = 36 + (i % 8) * 153, y = 56 + Math.floor(i / 8) * 103;
      out += `<g class="tile" style="--i:${i}">${rect(x, y, 137, 86, p[0], '', `stroke="${colors[theme].border}" stroke-width="1"`)}${iconSvg(name, x + 17, y + 15, 30, colors[theme].text)}${text(x + 10, y + 69, name, 14)}</g>`;
    });
    return out;
  });

  await buildCard('stats', 630, 330, 'GitHub statistics', theme, fullChars, async () => {
    const rows = [['COMMITS', stats.commits], ['PRS', stats.pullRequests], ['ISSUES', stats.issues], ['STARS', stats.stars], ['REPOS', stats.repos]];
    let out = label(theme, 28, 38, 'GitHub activity') + sampleTag(theme, 490, 38);
    rows.forEach(([name, value], i) => {
      const x = 36 + i * 116, n = Math.max(1, Math.ceil(Math.log10(Number(value) + 1) * 4) + (Number(value) > 0 ? 1 : 0)), h = Math.min(148, n * 22), y = 238 - h;
      out += text(x, y - 10, fmt(value), 20, 'ink') + text(x, 288, name, 14, 'muted', 'letter-spacing=".6"');
      for (let b = 0; b < n; b++) out += rect(x, y + b * 22, 67, 17, p[1 + (b % 4)], 'sq', `style="--i:${i * 8 + b}"`);
    });
    return out;
  });

  await buildCard('languages', 630, 330, 'Language breakdown', theme, fullChars, async () => {
    const langs = [...stats.languages].slice(0, 4), total = langs.reduce((s, x) => s + x.size, 0) || 1;
    const pct = langs.map((x) => Math.round((x.size / total) * 100)); if (pct.length) pct[0] += 100 - pct.reduce((s, v) => s + v, 0);
    let out = label(theme, 28, 38, 'Languages') + sampleTag(theme, 490, 38);
    const all = [];
    langs.forEach((lang, i) => { for (let j = 0; j < pct[i]; j++) all.push(i); });
    for (let i = 0; i < 100; i++) {
      const x = 30 + (i % 10) * 31, y = 62 + Math.floor(i / 10) * 25;
      out += rect(x, y, 21, 18, i < all.length ? p[1 + all[i] % 4] : p[0], 'sq', `style="--i:${i}"`);
    }
    langs.forEach((lang, i) => { const x = 30 + (i % 2) * 285, y = 331 - Math.ceil(langs.length / 2) * 24 + Math.floor(i / 2) * 24; out += `<circle cx="${x + 5}" cy="${y - 5}" r="6" fill="${p[1 + i]}"/>${text(x + 18, y, `${lang.name} · ${pct[i]}%`, 15)}`; });
    return out;
  });

  await buildCard('streak', 1280, 300, 'Contribution calendar and streak', theme, fullChars, async () => {
    const days = stats.days ?? [], startIndex = days.length ? new Date(`${days[0].date}T00:00:00Z`).getUTCDay() : 0;
    let out = label(theme, 34, 36, 'Contribution calendar · last 12 months') + sampleTag(theme, 1070, 36);
    const longestStart = stats.longestStreakStart ? new Date(`${stats.longestStreakStart}T00:00:00Z`) : null;
    const highlighted = longestStart ? Array.from({ length: stats.longestStreak }, (_, i) => new Date(longestStart.getTime() + i * 86400000).toISOString().slice(0, 10)) : [];
    out += calendarCells(days, 42, 70, 14, 2, 53, theme, 8, startIndex, highlighted);
    out += label(theme, 925, 78, 'TOTAL CONTRIBUTIONS') + text(925, 110, fmt(stats.contributions), 28);
    out += label(theme, 925, 152, 'CURRENT STREAK') + text(925, 184, `${fmt(stats.currentStreak)} days`, 24);
    out += label(theme, 925, 222, 'LONGEST STREAK') + text(925, 254, `${fmt(stats.longestStreak)} days`, 24);
    out += text(925, 278, `${stats.longestStreakStart ?? '—'} → ${stats.longestStreakEnd ?? '—'}`, 13, 'muted');
    return out;
  });

  await buildCard('projects-heading', 1280, 88, 'Selected projects', theme, fullChars, async () => `${label(theme, 34, 42, 'Selected projects')} ${text(235, 42, 'Personal builds · private repos may require access', 18, 'muted')}`);
  for (let i = 0; i < config.projects.length; i++) {
    const project = config.projects[i];
    await buildCard(`project-${i + 1}`, 630, 220, project.name, theme, fullChars, async () => {
      const descriptionLines = wrapText(project.description, 56);
      const description = descriptionLines.slice(0, 2);
      if (descriptionLines.length > 2) description[1] = `${description[1].slice(0, 54)}…`;
      let out = label(theme, 26, 33, 'PROJECT') + text(26, 65, project.name, 24) + description.map((line, row) => text(26, 98 + row * 22, line, 15, 'muted')).join('');
      out += `<circle cx="34" cy="151" r="6" fill="${p[3]}"/>${text(48, 156, project.language, 15)}`;
      project.tags.slice(0, 3).forEach((tag, j) => { const x = 26 + j * 187; out += rect(x, 169, Math.min(172, tag.length * 8 + 22), 30, p[0], '', `stroke="${colors[theme].border}" stroke-width="1"`) + text(x + 10, 190, tag, 14, 'ink'); });
      return out;
    });
  }

  for (let i = 0; i < config.links.length; i++) {
    const item = config.links[i];
    await buildCard(`link-${i + 1}`, 300, 84, `Link: ${item.label}`, theme, fullChars, async () => `${rect(8, 7, 284, 70, p[0], '', `stroke="${colors[theme].border}" stroke-width="1"`)}${iconSvg(item.icon, 36, 27, 30, colors[theme].text)}${text(84, 51, item.label, 17)}`);
  }

  await buildCard('footer', 1280, 100, 'Everything up-to-date', theme, fullChars, async () => {
    let out = text(34, 40, '$ git push origin main', 18) + text(34, 72, 'Everything up-to-date', 18, 'muted');
    for (let i = 0; i < 44; i++) out += rect(360 + i * 18, 43, 12, 12, p[(i % 4) + 1], 'sq', `style="--i:${i}"`);
    return out;
  });
}

const ids = ['header', 'about', 'stack', 'stats', 'languages', 'streak', 'projects-heading', ...config.projects.map((_, i) => `project-${i + 1}`), ...config.links.map((_, i) => `link-${i + 1}`), 'footer'];
const alt = {
  header: `${config.name}, ${config.role}, in Kasaragod, India`, about: 'Recent work shown as a git log graph', stack: `Technology stack: ${config.stack.join(', ')}`,
  stats: 'GitHub commits, pull requests, issues, stars, and repositories', languages: 'Language share shown as a 100 square grid', streak: 'GitHub contribution calendar and streak metrics',
  'projects-heading': 'Selected projects'
};
const picture = (id, description, width = '100%') => `<picture>\n  <source media="(prefers-color-scheme: dark)" srcset="profile/cards/${id}-dark.svg">\n  <img src="profile/cards/${id}-light.svg" alt="${esc(description)}" width="${width}" style="max-width:100%;height:auto">\n</picture>`;
const linkCard = (id, url, description, width) => `<a href="${esc(url)}" aria-label="${esc(description)}">\n${picture(id, description, width)}\n</a>`;
let readme = `${picture('header', alt.header)}\n\n${picture('about', alt.about)}\n\n${picture('stack', alt.stack)}\n\n${picture('stats', alt.stats, '49%')} ${picture('languages', alt.languages, '49%')}\n\n${picture('streak', alt.streak)}\n\n${picture('projects-heading', alt['projects-heading'])}\n\n`;
readme += config.projects.map((project, i) => linkCard(`project-${i + 1}`, project.url, `${project.name}: ${project.description}`, '49%')).join(' ') + '\n\n';
readme += config.links.map((item, i) => linkCard(`link-${i + 1}`, item.url, `${item.label} — ${item.url}`, '23%')).join(' ') + '\n\n';
readme += picture('footer', 'git push origin main — Everything up-to-date') + '\n';
await writeFile(resolve(root, 'README.md'), readme);
console.log(`Rendered ${ids.length * 2} SVG cards and README.md${sample ? ' (sample statistics; run npm run fetch with GITHUB_TOKEN to replace them)' : ''}.`);
