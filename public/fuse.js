// The links from an advanced quiz to the basic quizzes it builds on, drawn as lines of powder from a
// playing card to a firework each. The line of the next basic to learn is lit; a finished one is burnt out.
// A still picture, all our own drawing. An advanced quiz names its basics in site.js:
//   basics: [{ id: 'docker', name: 'Docker' }, …]   two to six of them; `pass` if it is not 16
// The drawing is made from fixed numbers, so it is the same each time. No style attributes: the
// security header blocks them, so what needs CSS is in style.css under "Fuse".
import { escapeHtml } from './logic.js';

// Where a quiz keeps its best scores (app.js).
export const scoreKey = (id) => (id === 'yaml' ? 'yaml-quiz' : `yaml-quiz/${id}`);
export const passMark = (basic) => basic.pass ?? 16;

const CREAM = '#fbf7ec', BLACK = '#17150f', GOLD = '#d9b45a', IVORY = '#f3ecdc';
const FONT = 'font-family="system-ui, -apple-system, \'Segoe UI\', Roboto, sans-serif"';
const SPADE = 'M0-46C18-28 46-10 46 14C46 29 35 37 24 37C15 37 8 33 4 27C5 36 9 43 16 48L-16 48C-9 43-5 36-4 27C-8 33-15 37-24 37C-35 37-46 29-46 14C-46-10-18-28 0-46Z';

const f = (n) => Math.round(n * 10) / 10;
const random = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const line = (points) => points.map(([x, y]) => `${f(x)} ${f(y)}`).join('L');

// Many round grains as a few paths: one for each size, each grain a stroke of no length.
function grains() {
  const sizes = new Map();
  return {
    add(x, y, r) { const w = r < 0.7 ? 1.1 : r < 1.2 ? 1.9 : 3; sizes.set(w, `${sizes.get(w) ?? ''}M${f(x)} ${f(y)}h.01`); },
    paths: (color, opacity = 1) => [...sizes].map(([w, d]) => `<path d="${d}" stroke="${color}" stroke-width="${w}" stroke-linecap="round" opacity="${opacity}" fill="none"/>`).join(''),
  };
}

// A lumpy ridge of powder from (x0, y0) to (x1, y1), h0 thick at the card and h1 at the far end.
// `clear`: a name is shown above the far end, so no loose crumbs there.
function powder(p, rnd, x0, y0, x1, y1, h0, h1, clear) {
  const n = Math.round((x1 - x0) / 4.5);
  const pts = [];
  let thin = 0, lump = 0, e1 = 0, e2 = 0, m = 0;
  for (let i = 0; i <= n; i++) {
    const u = i / n, x = x0 + (x1 - x0) * u;
    lump = lump * 0.92 + (rnd() - 0.5) * 0.25;
    if (rnd() < 0.024 && u > 0.1 && u < 0.85) thin = 1;
    thin *= 0.76;
    e1 = e1 * 0.55 + (rnd() - 0.5) * 0.5; e2 = e2 * 0.55 + (rnd() - 0.5) * 0.5; m = m * 0.93 + (rnd() - 0.5) * 0.6;
    const cut = x - x0 < 13; // where the card cut it off: blunt, and along the card's edge
    const end = Math.min(1, (1 - u) * 9 + 0.3);
    const h = cut ? h0 * (1.08 + rnd() * 0.15)
      : (h0 + (h1 - h0) * u) * Math.max(0.62, Math.min(1.38, 1 + lump * 1.05 + (rnd() - 0.5) * 0.12)) * (1 - thin * 0.42) * end;
    const y = y0 + (y1 - y0) * u + m;
    const t = y - h * (0.5 + e1 * (cut ? 0.15 : 0.45)), b = y + h * (0.5 + e2 * (cut ? 0.15 : 0.45));
    pts.push({ h, t, b, tx: x + (cut ? (t - y) * 0.14 : 0), bx: x + (cut ? (b - y) * 0.14 : 0), x });
  }
  const shape = (top, bottom) => `M${line(pts.map((q) => [q.tx, top(q)]))}L${line([...pts].reverse().map((q) => [q.bx, bottom(q)]))}Z`;
  const edge = grains(), dark = grains(), light = grains();
  for (const q of pts) {
    for (let j = 0; j < 4; j++) { const side = rnd() < 0.5 ? -1 : 1, r = rnd() * rnd(); edge.add(q.x + rnd() * 4, (side < 0 ? q.t : q.b) + side * (r * 3.5 - 0.6), 0.3 + rnd() * 0.8); }
    (rnd() < 0.62 ? dark : light).add(q.x + rnd() * 4, q.t + q.h * (0.25 + rnd() * 0.7), 0.35 + rnd() * 0.75);
    if (rnd() < 0.07) {
      const side = rnd() < 0.5 ? -1 : 1, off = q.h * 0.5 + 3 + rnd() * 6;
      edge.add(q.x, q.b - q.h / 2 + (clear && q.x > x1 - 200 ? 1 : side) * off, 0.6 + rnd() * 1.1);
    }
  }
  for (let i = 0; i < 7; i++) { const dy = (rnd() - 0.5) * h0 * 1.5; edge.add(x0 + dy * 0.14 - 1 - rnd() * rnd() * 7, y0 + dy, 0.4 + rnd() * 0.9); }
  for (let i = 0; i < 30; i++) { // the far end scatters
    const r = rnd() ** 1.9, spread = (rnd() + rnd() + rnd() - 1.5) * (h1 + r * 9);
    edge.add(x1 - 9 + r * 22 + (rnd() - 0.5) * 3, y1 + Math.max(spread * 0.8, clear ? -6 : -99), (0.35 + rnd() * rnd() * 1.7) * (1 - r * 0.55));
  }
  return `<path d="${shape((q) => q.t + 2.5, (q) => q.b + 2.5)}" fill="#2a0208" opacity=".42" filter="url(#${p}blur)"/>`
    + `<path d="${shape((q) => q.t, (q) => q.b)}" fill="url(#${p}powder)"/>`
    + `<path d="${shape((q) => q.t + q.h * 0.2, (q) => q.t + q.h * 0.44)}" fill="#fffdf6" filter="url(#${p}crest)"/>`
    + dark.paths('#b9a888', 0.65) + light.paths('#fff', 0.65) + edge.paths(IVORY);
}

// What is left of a burnt line: a thin, broken, sooty smear and a few flecks of ash.
function soot(rnd, x0, y0, x1, y1, w) {
  const yAt = (x) => y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  let d = '';
  for (let x = x0; x < x1;) {
    const end = Math.min(x1, x + 50 + rnd() * rnd() * 330);
    const top = [], bottom = [];
    for (let v = x; v <= end; v += 5) {
      const edge = Math.min(1, (v - x) / 10 + 0.25, (end - v) / 10 + 0.25), h = w * (0.6 + rnd() * 0.75) * edge, m = yAt(v) + (rnd() - 0.5) * 1.5;
      top.push([v, m - h / 2]); bottom.unshift([v, m + h / 2]);
    }
    if (top.length > 1) d += `M${line(top)}L${line(bottom)}Z`;
    x = end + 1.5 + rnd() * rnd() * 9;
  }
  const ash = grains(), black = grains();
  for (let x = x0; x < x1; x += 9) (rnd() < 0.5 ? ash : black).add(x + rnd() * 8, yAt(x) + (rnd() - 0.5) * w * 3.2, 0.4 + rnd() * rnd() * 1.3);
  return `<path d="${d}" fill="#26110e" opacity=".72"/>${ash.paths('#b8aca0', 0.75)}${black.paths('#241410', 0.75)}`;
}

// The fireworks, each inside a box of 100 by 100 around 0,0: black, ivory, brass and one accent.
const nose = (p, x, y, turn, accent) => `<g transform="translate(${x} ${y}) rotate(${turn})"><rect x="-9" width="18" height="34" rx="2" fill="${IVORY}"/><rect x="-9" y="9" width="18" height="8" fill="${accent}"/><rect x="4" width="5" height="34" fill="#000" opacity=".16"/><path d="M-12 1L0-22L12 1Q0 6-12 1Z" fill="url(#${p}brass)"/></g>`;
const plank = (y, color) => `<rect x="-42" y="${y}" width="72" height="14" fill="${color}" stroke="#4a2a10"/><path d="M-36 ${y + 7}q18-2 36 0t22 0" stroke="#6b4018" stroke-width=".8" fill="none" opacity=".7"/><path d="M-38 ${y + 7}h.01M26 ${y + 7}h.01" stroke="#3a2008" stroke-width="3.2" stroke-linecap="round"/>`;
const rocket = (p, spent, accent) => (spent
  ? `<g transform="translate(2 -4) rotate(60)"><path d="M0 0V52" stroke="#d9a95c" stroke-width="5" stroke-linecap="round"/><path d="M-10 18V-8L-5-2L-1-12L4-3L10-10V18Z" fill="#8a867c" stroke="${GOLD}" stroke-width="1.5"/></g>`
  : `<g transform="translate(2 -4) rotate(60)"><path d="M0 16V52" stroke="#d9a95c" stroke-width="5" stroke-linecap="round"/><rect x="-10" y="-28" width="20" height="46" rx="2" fill="${BLACK}" stroke="${GOLD}" stroke-width="1.5"/><rect x="-10" y="-14" width="20" height="8" fill="${accent}"/><rect x="-10" y="2" width="20" height="4" fill="${IVORY}"/><path d="M-12-27L0-50L12-27Q0-22-12-27Z" fill="url(#${p}brass)"/><path d="M-10 8L-18 22L-10 18ZM10 8L18 22L10 18Z" fill="url(#${p}brass)"/></g>`);
const fireworks = {
  // an open crate of rockets
  docker: (p, spent) => `<path d="M-42-4L-28-16H46L30-4Z" fill="#241204"/>${spent ? '' : nose(p, -22, -14, -12, '#1d4f91') + nose(p, 0, -26, 2, '#1d4f91') + nose(p, 22, -6, 16, '#1d4f91')}${plank(-4, '#d6a566')}${plank(12, '#c18c4e')}${plank(28, '#d09c5c')}<path d="M30-4L46-16V30L30 42Z" fill="#8a5c2c" stroke="#4a2a10"/><path d="M30 11L46-1M30 27L46 15" stroke="#4a2a10"/>`,
  // a rack of seven tubes
  k8s: (p) => `${[0, 1, 2, 3, 4, 5, 6].map((i) => { const x = -42 + i * 14, y = Math.abs(i - 3) * 3 - 22; return `<rect x="${x - 6}" y="${y}" width="12" height="${40 - y}" rx="2" fill="${IVORY}"/><rect x="${x + 1}" y="${y}" width="5" height="${40 - y}" fill="#000" opacity=".16"/><rect x="${x - 6}" y="${y + 8}" width="12" height="7" fill="#1f7a4d"/><ellipse cx="${x}" cy="${y}" rx="6" ry="3" fill="${BLACK}" stroke="${GOLD}" stroke-width="1.5"/>`; }).join('')}<path d="M-50 12H50L46 34H-46Z" fill="${BLACK}" stroke="url(#${p}brass)" stroke-width="3"/><path d="M-36 34L-42 46M36 34L42 46" stroke="${GOLD}" stroke-width="5" stroke-linecap="round"/><circle cy="23" r="4" fill="url(#${p}brass)"/>`,
  // a Catherine wheel with eight handles, like a ship's wheel
  helm: (p) => `${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<g transform="rotate(${i * 45 + 8})"><path d="M0-6V-36" stroke="#e3b955" stroke-width="5"/><path d="M-3.5-36C-6-40-5-48 0-48S6-40 3.5-36Z" fill="url(#${p}brass)"/></g>`).join('')}<circle r="31" fill="none" stroke="${BLACK}" stroke-width="5"/><circle r="31" fill="none" stroke="${GOLD}" stroke-width="1.5"/><circle r="9" fill="url(#${p}brass)"/><circle r="4" fill="#c8141f"/>`,
  // a rocket with an address on its tag
  ip: (p, spent) => `${rocket(p, spent, '#ffd12e')}<path d="M-26 10Q-34 14-30 24" stroke="${IVORY}" stroke-width="1.5" fill="none"/><g transform="translate(6 32) rotate(-6)"><path d="M-46 0L-36-14H42V14H-36Z" fill="${IVORY}" stroke="#8d7f62"/><circle cx="-36" r="3" fill="#6b5c3c"/><text x="5" y="6" font-size="17.5" font-weight="700" text-anchor="middle" fill="${BLACK}" font-family="Georgia, serif">10.0.0.1</text></g>`,
};
// A basic without a firework of its own gets a rocket.
const anyRocket = (p, spent) => rocket(p, spent, '#1d4f91');

function spark(x, y, r) {
  let rays = '';
  for (let i = 0; i < 10; i++) {
    const a = i * 0.628 + 0.2, l = i % 2 ? r * 0.55 : r;
    rays += `<path d="M${f(x)} ${f(y)}L${f(x + Math.cos(a) * l)} ${f(y + Math.sin(a) * l)}" stroke="${i % 2 ? '#fff' : '#ffd12e'}" stroke-width="2.6" stroke-linecap="round"/>`;
  }
  return `${rays}<circle cx="${f(x)}" cy="${f(y)}" r="${f(r * 0.28)}" fill="#fff"/>`;
}

// An ace of spades, the lowest card and the highest: the index in two corners, one large spade that
// is a bomb with a lit fuse, and BASICS on a banner, where a deck prints its maker. Drawn 140 by 196
// and scaled to fit.
const ACE = 'M-1.6 0H1.6L7.4 22.4L9.2 23V24H1.2V23L3.8 22.4L2.2 16.4H-3.4L-5 22.4L-3 23V24H-8.8V23L-6.8 22.4ZM-.8 6.4L-2.8 14.4H1.7Z';
const stroke = (d, color, width) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const mirrored = (marks) => `${marks}<g transform="scale(-1 1)">${marks}</g>`;
// The spark at the end of the fuse on the card, darker than the lit line's so that it shows on ivory.
const cardSpark = () => [0, 45, 90, 135, 180, 225, 270, 315].map((a, i) => `<path d="M0 0V-${i % 2 ? 6 : 10}" transform="rotate(${a})" stroke="${i % 2 ? BLACK : '#e09a12'}" stroke-width="2.6" stroke-linecap="round"/>`).join('') + '<circle r="3" fill="#ffd12e"/>';
function bomb() {
  const fuse = stroke('M0-45C0-56 10-61 17-55C22-50 18-45 14-48', BLACK, 3.4) + `<g transform="translate(25 -58)">${cardSpark()}</g>` + stroke('M17-55L21-57', BLACK, 3.4);
  return `<g transform="translate(0 -4) scale(.86)"><path d="${SPADE}" fill="${BLACK}"/>${stroke('M-32 16C-33 1-24-9-13-20', CREAM, 5.5)}`
    + mirrored(stroke('M22 16C28 12 34 17 32 23C30 28 24 27 26 23', CREAM, 2.4))
    + `<path d="M-9-30L-5-40H5L9-30Q0-26-9-30Z" fill="${GOLD}"/><g transform="translate(0 -45) scale(1.34) translate(0 45)">${fuse}</g></g>`;
}
const banner = (say) => mirrored(`<path d="M29 46L42 49L36 55L42 62L29 61Z" fill="${CREAM}" stroke="${BLACK}" stroke-width="1.8" stroke-linejoin="round"/>`)
  + `<path d="M-34 37Q0 32 34 37V61Q0 56-34 61Z" fill="${CREAM}" stroke="${BLACK}" stroke-width="1.9" stroke-linejoin="round"/>`
  + `<text x="1" y="50.5" text-anchor="middle" font-size="11.5" font-weight="800" letter-spacing="2" fill="${BLACK}" ${FONT}>${escapeHtml(say('BASICS'))}</text>`;
function card(p, cx, cy, w, say) {
  const index = `<g transform="translate(-55 -90)"><path d="${ACE}" fill="${BLACK}" fill-rule="evenodd"/><path d="${SPADE}" transform="translate(0 34) scale(0.15)" fill="${BLACK}"/></g>`;
  const face = `${index}<g transform="rotate(180)">${index}</g>${bomb()}${banner(say)}`;
  return `<g aria-hidden="true" transform="translate(${f(cx)} ${f(cy)}) rotate(-8) scale(${Math.round((w / 140) * 1000) / 1000})" filter="url(#${p}lift)"><rect x="-70" y="-98" width="140" height="196" rx="10" fill="${CREAM}" stroke="#c9bd9c" stroke-width="1.2"/>${face}</g>`;
}

function defs(p) {
  const gradient = (id, stops, to) => `<linearGradient id="${p}${id}" x1="0" y1="0" ${to}>${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient>`;
  const blur = (id, n) => `<filter id="${p}${id}" x="-10%" y="-60%" width="120%" height="220%"><feGaussianBlur stdDeviation="${n}"/></filter>`;
  const shadow = (dy, n, o) => `<feDropShadow dx="0" dy="${dy}" stdDeviation="${n}" flood-color="#1e0006" flood-opacity="${o}"/>`;
  // A spent firework is charred, with a little of its brass left.
  const charred = '<feColorMatrix type="saturate" values=".5"/><feComponentTransfer><feFuncR type="linear" slope=".68"/><feFuncG type="linear" slope=".66"/><feFuncB type="linear" slope=".64"/></feComponentTransfer>';
  const box = 'x="-40%" y="-40%" width="180%" height="180%"';
  return `<defs>${gradient('brass', [[0, '#fbe7a8'], [0.45, '#d2a441'], [1, '#7d5716']], 'x2="1" y2="1"')}${gradient('powder', [[0, '#fffaf0'], [0.5, '#f7f1e1'], [1, '#cbbd9f']], 'x2="0" y2="1"')}`
    + `<radialGradient id="${p}glow"><stop offset="0" stop-color="#fff3b0" stop-opacity=".75"/><stop offset=".5" stop-color="#ffb52e" stop-opacity=".3"/><stop offset="1" stop-color="#ff8a00" stop-opacity="0"/></radialGradient>`
    + `${blur('blur', 2.2)}${blur('crest', 1)}<filter id="${p}lift" ${box}>${shadow(6, 4, 0.5)}</filter><filter id="${p}spent" ${box}>${charred}${shadow(4, 3, 0.45)}</filter></defs>`;
}

// One drawing: wide for a column beside the text, narrow for a phone, where the names always show.
function drawing(basics, done, narrow, say) {
  const p = narrow ? 'fn-' : 'fw-';
  const n = basics.length;
  const width = narrow ? 360 : 472, gap = narrow ? 46 : 42, size = narrow ? 42 : 34;
  // On a phone the longest name ends exactly on the page's right margin, whatever the font.
  const longest = Math.max(...basics.map((b) => b.name.length));
  const nameWidth = longest * 8.5;
  const ox = narrow ? width - nameWidth - size / 2 - 6 : width - size / 2 - 2;
  const cardHeight = narrow ? Math.max(150, (n - 1) * gap + 12) : Math.max(140, Math.min(200, (n - 1) * gap + 20));
  const height = Math.max((n - 1) * gap + (narrow ? 66 : 36), cardHeight + 16);
  const top = (height - (n - 1) * gap) / 2;
  const cardWidth = cardHeight / 1.4, turn = (-8 * Math.PI) / 180, cy = height / 2;
  // The tilted card's leftmost corner stays just inside the drawing, so it sits on the page's margin.
  const cx = (cardWidth / 2) * Math.cos(turn) - (cardHeight / 2) * Math.sin(turn);
  // x of the card's right edge at height y
  const edge = (y) => cx + (cardWidth / 2) * Math.cos(turn) - ((y - cy - (cardWidth / 2) * Math.sin(turn)) / Math.cos(turn)) * Math.sin(turn);
  const heavy = narrow ? [10, 9, 11, 9] : [10.5, 9, 11, 9], from = narrow ? [-2, 1, -1, 2] : [-3, 1.5, -1.5, 3];
  const next = basics.find((b) => !done.includes(b.id));
  let lines = '', over = '';
  basics.forEach((basic, k) => {
    const y = top + k * gap, y0 = y + from[k % 4];
    const x0 = edge(y0) + 11, x1 = ox - size / 2 - (narrow ? 6 : 8);
    const rnd = random(1009 + k * 7919);
    const spent = done.includes(basic.id), lit = basic === next;
    // How far along the line has burnt.
    const burnt = spent ? 1 : lit ? 0.15 : 0;
    const x = x0 + (x1 - x0) * burnt, yx = y0 + (y - y0) * burnt;
    let trail = '', rest = '';
    if (burnt > 0) trail = soot(random(31 + k * 101), x0, y0, x, yx, heavy[k % 4] / 3);
    if (burnt < 1) rest = powder(p, rnd, x0, y0, x1, y, heavy[k % 4], heavy[k % 4] * 0.55, !narrow);
    if (lit) rest = `<clipPath id="${p}cut${k}"><rect x="${f(x)}" y="${f(y - gap / 2)}" width="${f(width - x)}" height="${gap}"/></clipPath><g clip-path="url(#${p}cut${k})">${rest}</g>`;
    const name = escapeHtml(basic.name);
    const label = narrow
      ? `<text x="${f(ox + size / 2 + 6)}" y="${f(y + 4)}" font-size="11.5" letter-spacing=".8" font-weight="700" fill="${CREAM}"${basic.name.length === longest ? ` textLength="${nameWidth}" lengthAdjust="spacingAndGlyphs"` : ''} ${FONT}>${name.toUpperCase()}</text>`
      : `<text class="fuse-name" x="${ox - size / 2 - 10}" y="${f(y - 14)}" text-anchor="end" font-size="14" font-weight="800" letter-spacing="3" fill="#ffe8b0" ${FONT}>${name.toUpperCase()}</text>`;
    const firework = (fireworks[basic.id] ?? anyRocket)(p, spent);
    const spoken = spent ? say('{0} quiz, finished', name) : lit ? say('{0} quiz, not finished, the next one to learn', name) : say('{0} quiz, not finished', name);
    lines += `<a href="/${basic.id}/" aria-label="${spoken}"><rect class="fuse-ring" x="${f(x0 - 12)}" y="${f(y - gap / 2 + 1)}" width="${f((narrow ? width : ox + size / 2 + 4) - x0 + 12)}" height="${gap - 2}" rx="8"/>`
      + `${trail}${rest}<g transform="translate(${ox} ${f(y)}) scale(${size / 100})"><g filter="url(#${p}${spent ? 'spent' : 'lift'})">${firework}</g></g>${label}</a>`;
    if (spent) over += `<path d="M${ox - 4} ${f(y - 15)}c-7-5 6-8 0-9" fill="none" stroke="#e8e2d4" stroke-width="1.8" stroke-linecap="round" opacity=".55"/>`;
    if (lit) over += `<ellipse cx="${f(x)}" cy="${f(yx)}" rx="${30}" ry="${20}" fill="url(#${p}glow)"/>${spark(x, yx, 13)}`;
  });
  return `<svg class="fuse-${narrow ? 'narrow' : 'wide'}" viewBox="0 0 ${width} ${f(height)}" width="${width}" height="${f(height)}">${defs(p)}${lines}${card(p, cx, cy, cardWidth, say)}<g aria-hidden="true" pointer-events="none">${over}</g></svg>`;
}

// `done` lists the ids of the basics whose final test has been passed.
const english = (text, ...values) => text.replace(/\{(\d)\}/g, (all, n) => values[n] ?? all);
export const fuseHtml = (basics, done = [], say = english) => `<nav class="fuse" aria-label="${escapeHtml(say('Basics to learn first'))}">${drawing(basics, done, false, say)}${drawing(basics, done, true, say)}</nav>`;
