// Growing snake: eats every contribution dot and grows by one cell per dot.
// When the animation loops, the dots come back and the snake is small again.
const fs = require('fs');

const USER = process.env.GITHUB_USER || 'Ayesha-Ramzan';
const TOKEN = process.env.GITHUB_TOKEN;
const OUT_DIR = './dist';

const CELL = 16;      // distance between cells
const DOT = 12;       // size of one square
const START_LENGTH = 3;
const STEP_MS = 60;   // time for one move
const PAUSE_STEPS = 25; // empty grid pause before the loop restarts

const PALETTES = {
  light: {
    file: 'github-contribution-grid-snake.svg',
    empty: '#ffffff',
    dots: ['#ffffff', '#40c463', '#30a14e', '#216e39', '#0e4429'],
    border: '#1b1f230a',
    snake: 'purple',
    head: '#5a005a',
    bar: '#216e39',
  },
  dark: {
    file: 'github-contribution-grid-snake-dark.svg',
    empty: '#ffffff',
    dots: ['#ffffff', '#01311f', '#034525', '#0f6d31', '#00c647'],
    border: '#1b1f230a',
    snake: 'purple',
    head: '#c060c0',
    bar: '#00c647',
  },
};

const LEVELS = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };

async function fetchGrid() {
  const query = `query($login: String!) {
    user(login: $login) {
      contributionsCollection { contributionCalendar { weeks { contributionDays { contributionLevel weekday } } } }
    }
  }`;
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `bearer ${TOKEN}`, 'Content-Type': 'application/json', 'User-Agent': 'growing-snake' },
    body: JSON.stringify({ query, variables: { login: USER } }),
  });
  const json = await res.json();
  if (!res.ok || json.errors) throw new Error(JSON.stringify(json.errors || json));
  const weeks = json.data.user.contributionsCollection.contributionCalendar.weeks;
  // grid[x][y] = level (0-4), or null when that day does not exist (partial first/last week)
  return weeks.map((w) => {
    const col = Array(7).fill(null);
    for (const d of w.contributionDays) col[d.weekday] = LEVELS[d.contributionLevel] ?? 0;
    return col;
  });
}

// Zig-zag through every column (down, up, down...). The path never crosses itself,
// so a long snake following it can never overlap its own body.
function buildPath(width) {
  const path = [];
  for (let x = 0; x < width; x++) {
    for (let i = 0; i < 7; i++) path.push({ x, y: x % 2 === 0 ? i : 6 - i });
  }
  return path;
}

function plan(grid) {
  const path = buildPath(grid.length);
  const N = path.length;
  const isDot = path.map(({ x, y }) => (grid[x][y] || 0) > 0);

  // length[t] = snake length after the head moved onto path[t]
  const length = [];
  let len = START_LENGTH;
  let t = 0;
  const eatTimes = [];
  // keep moving until the tail has left the grid
  while (true) {
    if (t < N && isDot[t]) { len++; eatTimes.push(t); }
    length[t] = len;
    if (t - len + 1 > N - 1) break;
    t++;
  }
  const lastStep = t;

  // when does the tail leave cell k? first t where t - length[t] + 1 > k
  const leave = new Array(N);
  let k = 0;
  for (let s = 0; s <= lastStep && k < N; s++) {
    while (k < N && s - length[s] + 1 > k) { leave[k] = s; k++; }
  }
  for (; k < N; k++) leave[k] = lastStep;

  return { path, N, isDot, leave, eatTimes, total: lastStep + 1 + PAUSE_STEPS };
}

const pct = (step, total) => `${((step / total) * 100).toFixed(3)}%`;

function render(grid, p, pal) {
  const width = grid.length * CELL;
  const height = 7 * CELL;
  const barY = height + 16;
  const svgW = width + 16;
  const svgH = barY + 10;
  const duration = p.total * STEP_MS;

  let css = `.c{shape-rendering:geometricPrecision;stroke-width:1px;stroke:${pal.border};animation:none ${duration}ms step-end infinite}`;
  let rects = '';

  p.path.forEach(({ x, y }, k) => {
    const level = grid[x][y];
    const exists = level !== null;
    const start = exists ? pal.dots[level] : 'transparent';
    const after = exists ? pal.empty : 'transparent';
    const a = `a${k}`;
    css += `@keyframes ${a}{0%{fill:${start}}${pct(k, p.total)}{fill:${pal.head}}` +
      `${pct(k + 1, p.total)}{fill:${pal.snake}}${pct(p.leave[k], p.total)}{fill:${after}}100%{fill:${after}}}` +
      `.${a}{fill:${start};animation-name:${a}}`;
    rects += `<rect class="c ${a}" x="${x * CELL + 2}" y="${y * CELL + 2}" width="${DOT}" height="${DOT}" rx="2" ry="2"/>`;
  });

  // progress bar: grows each time a dot is eaten
  const totalDots = p.eatTimes.length || 1;
  let bar = `@keyframes bar{0%{width:0px}`;
  p.eatTimes.forEach((t, i) => { bar += `${pct(t, p.total)}{width:${(((i + 1) / totalDots) * width).toFixed(1)}px}`; });
  bar += `${pct(p.total - PAUSE_STEPS, p.total)}{width:0px}100%{width:0px}}`;
  css += bar + `.b{fill:${pal.bar};animation:bar ${duration}ms step-end infinite}`;

  return `<svg viewBox="-8 -8 ${svgW} ${svgH}" width="${svgW}" height="${svgH}" xmlns="http://www.w3.org/2000/svg">` +
    `<desc>Growing snake for ${USER}</desc><style>${css}</style>${rects}` +
    `<rect class="b" x="2" y="${barY}" height="10" width="0" rx="2"/></svg>`;
}

async function main() {
  if (!TOKEN) throw new Error('GITHUB_TOKEN is missing');
  const grid = await fetchGrid();
  const p = plan(grid);
  fs.mkdirSync(OUT_DIR, { recursive: true });
  for (const pal of Object.values(PALETTES)) {
    fs.writeFileSync(`${OUT_DIR}/${pal.file}`, render(grid, p, pal));
  }
  console.log(`dots: ${p.eatTimes.length}, final length: ${START_LENGTH + p.eatTimes.length}, loop: ${(p.total * STEP_MS / 1000).toFixed(1)}s`);
}

main().catch((err) => { console.error('Error generating snake:', err); process.exit(1); });
