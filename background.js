// The background of every page: card suits in flight, our own drawing. build.js writes it to
// dist/bg/, one picture per screen shape and theme. The same numbers give the same picture.

// Suits in a 100×100 box centred on 0,0.
export const suits = {
  spade: 'M0-46C18-28 46-10 46 14C46 29 35 37 24 37C15 37 8 33 4 27C5 36 9 43 16 48L-16 48C-9 43-5 36-4 27C-8 33-15 37-24 37C-35 37-46 29-46 14C-46-10-18-28 0-46Z',
  heart: 'M0 42C-18 26-46 8-46-16C-46-32-34-42-22-42C-12-42-4-36 0-27C4-36 12-42 22-42C34-42 46-32 46-16C46 8 18 26 0 42Z',
  club: 'M0-46A21 21 0 0 1 17-13A21 21 0 1 1 6 25C7 35 10 42 16 48L-16 48C-10 42-7 35-6 25A21 21 0 1 1-17-13A21 21 0 0 1 0-46Z',
  diamond: 'M0-48C10-28 22-13 36 0C22 13 10 28 0 48C-10 28-22 13-36 0C-22-13-10-28 0-48Z',
};
const names = Object.keys(suits);

export const shapes = { wide: [1440, 900], tall: [820, 1180], phone: [390, 844] };
const amounts = {
  wide: { right: 26, left: 8, bottom: 20, faint: 20 },
  tall: { right: 16, left: 6, bottom: 14, faint: 14 },
  phone: { right: 7, left: 2, bottom: 5, faint: 6 },
};

export function background(shape, theme) {
  const [w, h] = shapes[shape];
  const n = amounts[shape];
  const phone = shape === 'phone';
  const dark = theme === 'dark';
  const red = dark ? '#e0473c' : '#c8141f';
  const ink = dark ? '#f6f2e6' : '#17150f';
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const bias = () => rnd() * rnd();
  let out = '';
  const put = (name, x, y, size, turn, opacity) => {
    const fill = name === 'heart' || name === 'diamond' ? red : ink;
    out += `<use href="#${name}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${turn.toFixed(0)}) scale(${(size / 100).toFixed(3)})" fill="${fill}" opacity="${opacity.toFixed(2)}"/>`;
  };
  // the paths of thrown cards
  for (const [y0, y1, y2] of [[0.95, 0.25, 0.05], [1.05, 0.55, 0.3]]) {
    out += `<path d="M-20 ${h * y0}Q${w * 0.55} ${h * y1} ${w + 20} ${h * y2}" fill="none" stroke="${red}" stroke-width="1.2" opacity=".2"/>`;
  }
  // two big ones, half off the screen
  put('spade', w * 0.985, h * 0.2, phone ? 150 : 330, 18, dark ? 0.16 : 0.11);
  put('heart', w * 0.005, h * 0.86, phone ? 140 : 300, -20, dark ? 0.3 : 0.2);
  // the others down both sides and along the bottom, spaced so that they do not pile up
  const placed = [];
  const scatter = (count, at, size, opacity) => {
    for (let i = 0, tries = 0; i < count && tries < count * 60; tries++) {
      const [x, y] = at();
      const s = size();
      if (placed.some(([px, py, ps]) => Math.hypot(px - x, py - y) < (ps + s) * 0.62)) continue;
      placed.push([x, y, s]);
      put(names[i % 4], x, y, s, rnd() * 80 - 40, opacity());
      i++;
    }
  };
  const between = (min, max) => () => min + bias() * (max - min);
  const fade = () => 0.22 + rnd() * 0.55;
  scatter(n.right, () => [w - bias() * (phone ? 55 : 330), rnd() * h], between(phone ? 10 : 16, phone ? 34 : 66), fade);
  scatter(n.left, () => [bias() * (phone ? 24 : 120), rnd() * h], between(phone ? 9 : 14, phone ? 24 : 54), fade);
  scatter(n.bottom, () => [rnd() * w, h - bias() * (phone ? 120 : 240)], between(phone ? 10 : 14, phone ? 30 : 58), fade);
  // small faint ones anywhere, light enough to read through
  scatter(n.faint, () => [rnd() * w, rnd() * h], between(phone ? 8 : 12, phone ? 16 : 28), () => 0.09 + rnd() * 0.06);
  const defs = names.map((name) => `<path id="${name}" d="${suits[name]}"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs>${defs}</defs>${out}</svg>\n`;
}
