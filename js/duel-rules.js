// Playable poker and chess rules. Play chips only; no money. Created by docbeatz.
import { Chess } from '../vendor/chess.js';

export const SUITS = ['♠', '♥', '♦', '♣'];
export const RANK_NAMES = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
export const HAND_NAMES = ['High Card', 'One Pair', 'Two Pair', 'Three of a Kind', 'Straight', 'Flush', 'Full House', 'Four of a Kind', 'Straight Flush'];

export function rankLabel(r) { return RANK_NAMES[r] || String(r); }

function score5(cards) {
  const ranks = cards.map(c => c.r).sort((a, b) => b - a);
  const counts = new Map();
  for (const r of ranks) counts.set(r, (counts.get(r) || 0) + 1);
  const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const flush = cards.every(c => c.s === cards[0].s);
  let straight = 0;
  if (counts.size === 5) {
    if (ranks[0] - ranks[4] === 4) straight = ranks[0];
    else if (ranks.join(',') === '14,5,4,3,2') straight = 5;
  }
  let cat = 0, tie = ranks;
  if (straight && flush) { cat = 8; tie = [straight]; }
  else if (groups[0][1] === 4) { cat = 7; tie = groups.map(g => g[0]); }
  else if (groups[0][1] === 3 && groups[1][1] === 2) { cat = 6; tie = groups.map(g => g[0]); }
  else if (flush) cat = 5;
  else if (straight) { cat = 4; tie = [straight]; }
  else if (groups[0][1] === 3) { cat = 3; tie = groups.map(g => g[0]); }
  else if (groups[0][1] === 2 && groups[1][1] === 2) { cat = 2; tie = groups.map(g => g[0]); }
  else if (groups[0][1] === 2) { cat = 1; tie = groups.map(g => g[0]); }
  return [cat, ...tie];
}

export function compareScores(a, b) {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] || 0) - (b[i] || 0);
    if (d) return d;
  }
  return 0;
}

export function bestHand(cards) {
  let best = null, bestCards = [];
  const n = cards.length;
  if (n < 5) return { score: [0], name: 'Two hole cards', cards: [] };
  const rec = (start, chosen) => {
    if (chosen.length === 5) {
      const s = score5(chosen);
      if (!best || compareScores(s, best) > 0) { best = s; bestCards = chosen.slice(); }
      return;
    }
    for (let i = start; i < n; i++) { chosen.push(cards[i]); rec(i + 1, chosen); chosen.pop(); }
  };
  rec(0, []);
  return { score: best, name: best[0] === 8 && best[1] === 14 ? 'Royal Flush' : HAND_NAMES[best[0]], cards: bestCards };
}

function shuffledDeck() {
  const d = [];
  for (let s = 0; s < 4; s++) for (let r = 2; r <= 14; r++) d.push({ r, s });
  for (let i = d.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [d[i], d[j]] = [d[j], d[i]];
  }
  return d;
}

export function newPoker(note = '') {
  const deck = shuffledDeck();
  const hands = [[deck.pop(), deck.pop()], [deck.pop(), deck.pop()]];
  return {
    deck, hands, board: [], street: 0, turn: 0,
    stacks: [95, 95], bets: [5, 5], pot: 10,
    raises: 0, log: note ? [note] : ['Each player antes 5 play chips. No real money.'],
    winner: -1, reason: '', result: null
  };
}

export const STREETS = ['Pre-flop', 'Flop', 'Turn', 'River'];

export function pokerOptions(p) {
  const i = p.turn, j = 1 - i;
  const call = Math.max(0, p.bets[j] - p.bets[i]);
  const canRaise = p.raises < 3 && p.stacks[i] > call && p.stacks[j] > 0;
  return { call, canRaise, raise: Math.min(10, Math.max(0, p.stacks[i] - call)) };
}

function put(p, i, amount) {
  const a = Math.min(p.stacks[i], amount);
  p.stacks[i] -= a; p.bets[i] += a; p.pot += a;
  return a;
}

export function pokerAction(p, i, action, names = ['Player 1', 'Player 2']) {
  if (p.winner !== -1 || p.turn !== i) return false;
  const o = pokerOptions(p);
  if (action === 'fold') {
    p.log.push(names[i] + ' folds.');
    p.winner = 1 - i;
    p.reason = names[i] + ' folded.';
    return true;
  }
  if (action === 'call') {
    put(p, i, o.call);
    p.log.push(names[i] + (o.call ? ' calls ' + o.call + '.' : ' checks.'));
  } else if (action === 'raise') {
    if (!o.canRaise) return false;
    put(p, i, o.call + o.raise);
    p.raises++;
    p.log.push(names[i] + (o.call ? ' raises by ' : ' bets ') + o.raise + '.');
    p.turn = 1 - i;
    return true;
  } else return false;

  // A check by the first player of a street passes the action to the other player.
  // The second player closing an equal bet ends the street.
  if (p.acted === i || p.acted === undefined && false) {
    // handled below
  }
  const firstAction = !p.opened;
  if (firstAction && o.call === 0) {
    p.opened = true;
    p.turn = 1 - i;
    return true;
  }
  nextStreet(p, names);
  return true;
}

function nextStreet(p, names) {
  p.bets = [0, 0];
  p.raises = 0;
  p.opened = false;
  if (p.street < 3) {
    p.street++;
    const n = p.street === 1 ? 3 : 1;
    for (let k = 0; k < n; k++) p.board.push(p.deck.pop());
    p.turn = 1;
    return;
  }
  const a = bestHand([...p.hands[0], ...p.board]);
  const b = bestHand([...p.hands[1], ...p.board]);
  p.result = [{ name: a.name }, { name: b.name }];
  const c = compareScores(a.score, b.score);
  if (c === 0) {
    p.winner = -2;
    p.reason = 'Tie: both have ' + a.name + '. Dealing a new hand.';
  } else {
    p.winner = c > 0 ? 0 : 1;
    const w = p.winner;
    p.reason = names[w] + ' wins with ' + p.result[w].name + ' against ' + p.result[1 - w].name + '.';
  }
}

export function pokerBotAction(p, i) {
  const o = pokerOptions(p);
  let strength;
  if (p.board.length >= 3) {
    const h = bestHand([...p.hands[i], ...p.board]);
    strength = h.score[0] === 0 ? 0.18 + h.score[1] / 100 : Math.min(1, 0.48 + h.score[0] * 0.16);
    // A pair shared on the board is less impressive.
    if (p.board.length === 5) {
      const board = bestHand(p.board);
      if (compareScores(h.score, board.score) === 0) strength = 0.3;
    }
  } else {
    const [a, b] = p.hands[i];
    strength = a.r === b.r ? 0.75 : (Math.max(a.r, b.r) / 28 + Math.min(a.r, b.r) / 40 + (a.s === b.s ? 0.08 : 0));
  }
  const roll = Math.random();
  if (o.canRaise && ((strength > 0.62 && roll < 0.55) || roll < 0.08)) return 'raise';
  if (o.call > 0 && strength < 0.3 && roll < 0.22) return 'fold';
  return 'call';
}

// ---------------------------------------------------------------- chess
export const PIECE_VALUES = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };

export function newChess() {
  return { chess: new Chess(), clocks: [180, 180], last: null, promotion: 'q' };
}

function evaluate(chess) {
  let score = 0;
  for (const row of chess.board()) {
    for (const p of row) {
      if (!p) continue;
      const f = p.square.charCodeAt(0) - 97, r = Number(p.square[1]) - 1;
      const center = 3.5 - (Math.abs(3.5 - f) + Math.abs(3.5 - r)) / 2;
      let v = PIECE_VALUES[p.type];
      if (p.type === 'p') v += (p.color === 'w' ? r : 7 - r) * 7 + center * 3;
      else if (p.type === 'n' || p.type === 'b') v += center * 9;
      else if (p.type === 'q') v += center * 2;
      score += p.color === 'w' ? v : -v;
    }
  }
  return score;
}

export function chooseChessMove(chess) {
  const moves = chess.moves({ verbose: true });
  if (!moves.length) return null;
  const sign = chess.turn() === 'w' ? 1 : -1;
  const scored = [];
  for (const m of moves) {
    chess.move(m);
    let s;
    if (chess.isCheckmate()) s = 100000;
    else if (chess.isDraw()) s = -40;
    else s = sign * evaluate(chess) + (chess.isCheck() ? 18 : 0) + Math.random() * 28;
    chess.undo();
    scored.push({ m, s });
  }
  scored.sort((a, b) => b.s - a.s);
  // Look at the opponent's best reply for the most promising moves.
  let best = scored[0].m, bestScore = -Infinity;
  for (const item of scored.slice(0, 8)) {
    chess.move(item.m);
    let s = item.s;
    if (!chess.isGameOver()) {
      let worst = Infinity;
      const replies = chess.moves({ verbose: true });
      for (const r of replies) {
        if (!r.captured && !r.san.includes('+') && !r.promotion) continue;
        chess.move(r);
        const v = chess.isCheckmate() ? -100000 : sign * evaluate(chess);
        chess.undo();
        if (v < worst) worst = v;
      }
      if (worst < s) s = worst + (item.s - worst) * 0.15;
    }
    chess.undo();
    if (s > bestScore) { bestScore = s; best = item.m; }
  }
  return best;
}
