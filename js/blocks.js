// Original falling-block duel rules. Created by docbeatz.
export const BW = 10;
export const BH = 16;
export const BLOCK_COLORS = ['', '#38bdf8', '#facc15', '#c084fc', '#4ade80', '#fb7185', '#fb923c', '#60a5fa'];

const SHAPES = [
  null,
  [[0,1],[1,1],[2,1],[3,1]],
  [[1,0],[2,0],[1,1],[2,1]],
  [[1,0],[0,1],[1,1],[2,1]],
  [[1,0],[2,0],[0,1],[1,1]],
  [[0,0],[1,0],[1,1],[2,1]],
  [[0,0],[0,1],[1,1],[2,1]],
  [[2,0],[0,1],[1,1],[2,1]]
];

export function cellsOf(p) { return p.cells.map(([x, y]) => [x + p.x, y + p.y]); }

export function fits(b, p) {
  return cellsOf(p).every(([x, y]) => x >= 0 && x < BW && y < BH && (y < 0 || !b.grid[y][x]));
}

function nextType(b) {
  if (!b.bag.length) {
    b.bag = [1,2,3,4,5,6,7];
    for (let i = b.bag.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [b.bag[i], b.bag[j]] = [b.bag[j], b.bag[i]];
    }
  }
  return b.bag.pop();
}

function spawn(b) {
  const type = b.next || nextType(b);
  b.next = nextType(b);
  b.piece = { type, cells: SHAPES[type].map(c => c.slice()), x: 3, y: 0 };
  b.fall = 0;
  if (!fits(b, b.piece)) b.topped = true;
}

export function newBlocks() {
  const make = () => {
    const b = { grid: Array.from({ length: BH }, () => Array(BW).fill(0)), bag: [], next: 0, piece: null, fall: 0, lines: 0, score: 0, topped: false, pending: 0, ai: 0, plan: null, locked: 0 };
    spawn(b);
    return b;
  };
  return { boards: [make(), make()], elapsed: 0, goal: 5, winner: -1, reason: '' };
}

function addGarbage(b, n) {
  for (let k = 0; k < n; k++) {
    if (b.grid[0].some(Boolean)) { b.topped = true; return; }
    b.grid.shift();
    const hole = Math.floor(Math.random() * BW);
    b.grid.push(Array.from({ length: BW }, (_, x) => x === hole ? 0 : 7));
  }
}

function lock(g, i) {
  const b = g.boards[i];
  for (const [x, y] of cellsOf(b.piece)) {
    if (y < 0) { b.topped = true; continue; }
    b.grid[y][x] = b.piece.type;
  }
  const remaining = b.grid.filter(row => row.some(v => !v));
  const cleared = BH - remaining.length;
  while (remaining.length < BH) remaining.unshift(Array(BW).fill(0));
  b.grid = remaining;
  b.lines += cleared;
  b.score += [0, 100, 300, 500, 800][cleared] || 0;
  b.locked++;
  if (cleared > 0) {
    const other = g.boards[1 - i];
    other.pending += cleared >= 3 ? 2 : cleared >= 2 ? 1 : (b.lines % 2 === 1 ? 1 : 0);
  }
  if (b.pending > 0 && !b.topped) {
    addGarbage(b, Math.min(3, b.pending));
    b.pending = 0;
  }
  b.plan = null;
  if (!b.topped) spawn(b);
}

export function ghostY(b) {
  const p = { ...b.piece };
  while (fits(b, { ...p, y: p.y + 1 })) p.y++;
  return p.y;
}

export function blockAction(g, i, action) {
  if (g.winner !== -1) return false;
  const b = g.boards[i];
  if (!b || b.topped) return false;
  const p = b.piece;
  if (action === 'left' || action === 'right') {
    const q = { ...p, x: p.x + (action === 'left' ? -1 : 1) };
    if (fits(b, q)) b.piece = q;
    return true;
  }
  if (action === 'rotate') {
    const cells = p.cells.map(([x, y]) => [3 - y, x]);
    for (const [dx, dy] of [[0,0],[-1,0],[1,0],[-2,0],[2,0],[0,-1]]) {
      const q = { ...p, cells, x: p.x + dx, y: p.y + dy };
      if (fits(b, q)) { b.piece = q; break; }
    }
    return true;
  }
  if (action === 'down') {
    const q = { ...p, y: p.y + 1 };
    if (fits(b, q)) b.piece = q; else lock(g, i);
    return true;
  }
  if (action === 'drop') {
    const y = ghostY(b);
    b.score += (y - p.y) * 2;
    p.y = y;
    lock(g, i);
    return true;
  }
  return false;
}

function boardScore(grid) {
  let heights = [], holes = 0, cleared = 0;
  const remaining = [];
  for (const row of grid) {
    if (row.every(Boolean)) cleared++; else remaining.push(row);
  }
  while (remaining.length < BH) remaining.unshift(Array(BW).fill(0));
  for (let x = 0; x < BW; x++) {
    let top = BH;
    for (let y = 0; y < BH; y++) if (remaining[y][x]) { top = y; break; }
    heights.push(BH - top);
    for (let y = top + 1; y < BH; y++) if (!remaining[y][x]) holes++;
  }
  let bump = 0;
  for (let x = 1; x < BW; x++) bump += Math.abs(heights[x] - heights[x - 1]);
  return cleared * 18 - holes * 12 - bump * 1.4 - heights.reduce((a, c) => a + c, 0) * 0.65 - Math.max(...heights) * 0.8;
}

function planFor(b) {
  let best = null;
  let p = { ...b.piece };
  for (let r = 0; r < 4; r++) {
    for (let x = -3; x < BW; x++) {
      const q = { ...p, x, y: 0 };
      if (!fits(b, q)) continue;
      const y = ghostY({ ...b, piece: q });
      const grid = b.grid.map(row => row.slice());
      let valid = true;
      for (const [cx, cy] of cellsOf({ ...q, y })) {
        if (cy < 0) valid = false; else grid[cy][cx] = q.type;
      }
      if (!valid) continue;
      const score = boardScore(grid) + Math.random() * 3;
      if (!best || score > best.score) best = { score, x, r };
    }
    p = { ...p, cells: p.cells.map(([x, y]) => [3 - y, x]) };
  }
  return best || { x: b.piece.x, r: 0 };
}

export function updateBlocks(g, dt, isBot) {
  if (g.winner !== -1) return;
  g.elapsed += dt;
  for (let i = 0; i < 2; i++) {
    const b = g.boards[i];
    if (b.topped) continue;
    b.fall += dt;
    const interval = Math.max(0.32, 0.8 - g.elapsed * 0.004);
    if (b.fall >= interval) {
      b.fall = 0;
      blockAction(g, i, 'down');
    }
    if (isBot(i) && !b.topped) {
      b.ai += dt;
      if (b.ai >= 0.24) {
        b.ai = 0;
        if (!b.plan) b.plan = planFor(b);
        const plan = b.plan;
        if (plan.r > 0) { blockAction(g, i, 'rotate'); plan.r--; }
        else if (b.piece.x < plan.x) {
          const before = b.piece.x; blockAction(g, i, 'right');
          if (b.piece.x === before) blockAction(g, i, 'drop');
        } else if (b.piece.x > plan.x) {
          const before = b.piece.x; blockAction(g, i, 'left');
          if (b.piece.x === before) blockAction(g, i, 'drop');
        } else blockAction(g, i, 'drop');
      }
    }
  }
  const [a, b] = g.boards;
  if (a.topped || b.topped) {
    if (a.topped && b.topped) {
      g.winner = a.score === b.score ? -2 : a.score > b.score ? 0 : 1;
    } else g.winner = a.topped ? 1 : 0;
    g.reason = 'A block stack reached the top.';
  } else if (a.lines >= g.goal || b.lines >= g.goal) {
    g.winner = a.lines === b.lines ? (a.score === b.score ? -2 : a.score > b.score ? 0 : 1) : a.lines > b.lines ? 0 : 1;
    g.reason = 'Cleared ' + Math.max(a.lines, b.lines) + ' lines.';
  } else if (g.elapsed >= 120) {
    if (a.lines !== b.lines || a.score !== b.score) {
      g.winner = a.lines !== b.lines ? (a.lines > b.lines ? 0 : 1) : (a.score > b.score ? 0 : 1);
      g.reason = 'Time is up. The higher block score wins.';
    } else {
      g.winner = -2;
      g.reason = 'Tied block game. Starting again.';
    }
  }
}
