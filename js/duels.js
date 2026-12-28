// Opponent challenges: poker, rapid chess and falling blocks. Created by docbeatz.
import { Chess } from '../vendor/chess.js';
import { getTerrainHeight } from './world.js';
import { newPoker, pokerOptions, pokerAction, pokerBotAction, newChess, chooseChessMove, bestHand, SUITS, STREETS, rankLabel } from './duel-rules.js';
import { newBlocks, blockAction, updateBlocks, cellsOf, ghostY, BW, BH, BLOCK_COLORS } from './blocks.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
const TITLES = { poker: '🃏 Poker Challenge', chess: '♟ Rapid Chess Challenge', blocks: '🧱 Block Puzzle Challenge' };
const GLYPHS = { k:'♚', q:'♛', r:'♜', b:'♝', n:'♞', p:'♟' };
const clock = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

// Update existing elements in place so clicks and touch input are not lost
// when clocks or game boards refresh.
function morph(parent, next) {
  const oldChildren = Array.from(parent.childNodes);
  const newChildren = Array.from(next.childNodes);
  for (let i = 0; i < newChildren.length; i++) {
    const a = oldChildren[i], b = newChildren[i];
    if (!a) { parent.appendChild(b); continue; }
    if (a.nodeType !== b.nodeType || a.nodeName !== b.nodeName) {
      parent.replaceChild(b, a);
      continue;
    }
    if (a.nodeType === 3) {
      if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue;
      continue;
    }
    if (a.nodeType === 1) {
      for (const attr of Array.from(a.attributes)) {
        if (!b.hasAttribute(attr.name)) a.removeAttribute(attr.name);
      }
      for (const attr of Array.from(b.attributes)) {
        if (a.getAttribute(attr.name) !== attr.value) a.setAttribute(attr.name, attr.value);
      }
      morph(a, b);
    }
  }
  for (let i = newChildren.length; i < oldChildren.length; i++) oldChildren[i].remove();
}

export class Duels {
  constructor(game) {
    this.g = game;
    this.list = [];
    this.menus = new Map();
    this.panels = new Map();
    this.seq = 0;
    this.guestViews = null;
    this.layer = document.createElement('div');
    this.layer.id = 'duel-layer';
    document.body.appendChild(this.layer);
    this.syncT = 0;
  }

  clear() {
    for (const f of this.g.fighters) f.duel = null;
    this.list = [];
    this.menus.clear();
    this.guestViews = null;
    this.layer.innerHTML = '';
    this.panels.clear();
  }

  localPlayers() {
    const g = this.g;
    if (g.onlineRole === 'guest') {
      const me = g.fighters.find(f => f.id === g.guestFighterId);
      return me ? [me] : [];
    }
    return g.humans;
  }

  find(id) { return this.g.fighters.find(f => f.id === id); }

  dispatch(f, action) {
    const g = this.g;
    if (!f) return;
    if (g.onlineRole === 'guest') {
      g.online?.send({ type: 'duel', to: 'host', action });
      if (action.type === 'close') this.menus.delete(f.id);
      this.render(true);
      return;
    }
    this.act(f, action);
    this.render(true);
  }

  open(f) {
    const g = this.g;
    if (!f || !f.alive || g.state !== 'playing') return;
    if (f.dropping) { g.showBanner(f, 'Land first, then challenge an opponent!', 1.8); return; }
    if (this.menus.has(f.id)) { this.menus.delete(f.id); this.render(true); return; }
    if (f.duel) return;
    if (document.pointerLockElement) { try { document.exitPointerLock(); } catch {} }
    const opponents = g.fighters.filter(o => o !== f && o.alive && !o.duel)
      .sort((a, b) => Math.hypot(a.x - f.x, a.z - f.z) - Math.hypot(b.x - f.x, b.z - f.z));
    if (!opponents.length) { g.showBanner(f, 'No opponent is available for a challenge.', 1.8); return; }
    this.menus.set(f.id, { target: opponents[0].id });
    g.keys.clear(); g.mouseDown = false;
    this.render(true);
  }

  act(f, a) {
    const g = this.g;
    if (!a || g.state !== 'playing') return;
    if (a.type === 'challenge') {
      const o = this.find(a.target);
      if (!['poker','chess','blocks'].includes(a.kind)) return;
      if (!f.alive || f.dropping || f.duel || !o || o === f || !o.alive || o.duel) {
        g.showBanner(f, 'That opponent cannot play right now.', 2); return;
      }
      if (o.dropping) {
        o.dropping = false;
        o.y = getTerrainHeight(o.x, o.z);
        o.vy = 0;
      }
      const d = { id: ++this.seq, kind: a.kind, players: [f, o], status: 'pending', age: 0, ai: 0, turnTime: 0, version: 0, selected: [null, null], promotion: ['q','q'] };
      this.list.push(d);
      f.duel = d; o.duel = d;
      this.menus.delete(f.id); this.menus.delete(o.id);
      if (!o.isHuman) this.begin(d);
      else g.showBanner(o, f.name + ' sent you a challenge!', 2.5);
      d.version++;
      return;
    }
    const d = f.duel;
    if (!d) return;
    const i = d.players.indexOf(f);
    if (a.type === 'accept' && d.status === 'pending' && i === 1) { this.begin(d); return; }
    if (a.type === 'decline' && d.status === 'pending') { this.end(d); return; }
    if (a.type === 'close' && d.status === 'result') { this.end(d); return; }
    if (d.status !== 'active') return;

    if (a.type === 'resign') { this.resolve(d, 1 - i, f.name + ' gave up.'); return; }

    if (d.kind === 'poker' && a.type === 'poker') {
      if (pokerAction(d.poker, i, a.move, d.players.map(p => p.name))) {
        d.turnTime = 0; d.ai = 0;
        this.afterPoker(d);
      }
    } else if (d.kind === 'chess') {
      const color = i === 0 ? 'w' : 'b';
      const c = d.chess.chess;
      if (a.type === 'promotion' && ['q','r','b','n'].includes(a.piece)) d.promotion[i] = a.piece;
      if (a.type === 'square' && c.turn() === color && typeof a.square === 'string') {
        const sq = a.square;
        const sel = d.selected[i];
        const legal = sel ? c.moves({ square: sel, verbose: true }).find(m => m.to === sq) : null;
        if (legal) {
          this.moveChess(d, { from: sel, to: sq, promotion: d.promotion[i] });
        } else {
          const p = /^[a-h][1-8]$/.test(sq) ? c.get(sq) : null;
          d.selected[i] = p && p.color === color && sel !== sq ? sq : null;
        }
      }
    } else if (d.kind === 'blocks' && a.type === 'block') {
      blockAction(d.blocks, i, a.move);
      this.afterBlocks(d);
    }
    d.version++;
  }

  begin(d) {
    const g = this.g;
    d.status = 'active';
    d.age = 0;
    if (d.kind === 'poker') d.poker = newPoker();
    if (d.kind === 'chess') d.chess = newChess();
    if (d.kind === 'blocks') d.blocks = newBlocks();
    for (const p of d.players) {
      if (p.car) p.car.speed = 0;
      if (p.dropping) {
        p.dropping = false;
      }
    }
    g.keys.clear(); g.mouseDown = false;
    if (document.pointerLockElement) { try { document.exitPointerLock(); } catch {} }
    d.version++;
  }

  afterPoker(d) {
    const p = d.poker;
    if (p.winner === -2) d.poker = newPoker(p.reason);
    else if (p.winner >= 0) this.resolve(d, p.winner, p.reason);
  }

  moveChess(d, m) {
    const c = d.chess.chess;
    try {
      const moved = c.move({ from: m.from, to: m.to, promotion: m.promotion || 'q' });
      if (!moved) return;
      d.chess.last = { from: moved.from, to: moved.to, san: moved.san };
    } catch { return; }
    d.selected = [null, null];
    d.ai = 0;
    if (c.isCheckmate()) {
      const loser = c.turn() === 'w' ? 0 : 1;
      this.resolve(d, 1 - loser, 'Checkmate!');
    } else if (c.isDraw() || c.isStalemate()) {
      d.chess = newChess();
      d.note = 'Draw. A new rapid chess game has started.';
    }
    d.version++;
  }

  afterBlocks(d) {
    const b = d.blocks;
    if (b.winner === -2) { d.blocks = newBlocks(); d.note = 'Tie. Starting a new block game.'; }
    else if (b.winner >= 0) this.resolve(d, b.winner, b.reason);
  }

  resolve(d, winner, reason) {
    if (d.status !== 'active') return;
    const g = this.g;
    d.status = 'result';
    d.winner = winner;
    d.reason = reason;
    d.resultTime = 0;
    const w = d.players[winner], l = d.players[1 - winner];
    // Release protection only for the actual elimination.
    for (const p of d.players) p.duel = null;
    if (l.alive) {
      l.shield = 0;
      const label = d.kind === 'poker' ? 'Poker' : d.kind === 'chess' ? 'Rapid Chess' : 'Block Puzzle';
      g.spawnBurst(l.x, l.y + 1.4, l.z, 0xf9a8d4, 24);
      g.spawnBurst(l.x, l.y + 1.4, l.z, 0x67e8f9, 24);
      g.applyDamage(l, 10000, w, { name: label, elimVerb: 'beat' }, false);
      if (l.car) { l.car.driver = null; l.car = null; }
    }
    // Keep the result visible; players are no longer locked out of combat protection.
    for (const p of d.players) p.duel = d;
    const roam = g.mode === 'roam' && l.isHuman && l.alive;
    d.outcome = l.name + (roam ? ' popped into confetti and returned to Gummy Plaza!' : ' popped into confetti and is out of the match!');
    g.showBanner(w, '🎉 ' + d.outcome, 3);
    d.version++;
    if (g.state !== 'playing') {
      // The match summary takes over; show the duel result there as well.
      const stats = document.getElementById('sum-stats');
      if (stats) {
        const note = document.createElement('div');
        note.className = 'duel-summary';
        note.textContent = reason + ' ' + d.outcome;
        stats.prepend(note);
      }
    }
  }

  end(d) {
    for (const p of d.players) if (p.duel === d) p.duel = null;
    this.list = this.list.filter(x => x !== d);
    this.g.keys.clear();
    this.g.mouseDown = false;
  }

  update(dt) {
    const g = this.g;
    if (g.onlineRole !== 'guest') {
      for (const d of [...this.list]) {
        d.age += dt;
        if (d.status === 'result') {
          d.resultTime += dt;
          if (d.resultTime > 3.2) this.end(d);
          continue;
        }
        if (d.players.some(p => !p.alive)) { this.end(d); continue; }
        if (d.status === 'pending') {
          if (d.age > 25) this.end(d);
          continue;
        }
        if (d.kind === 'poker') {
          const p = d.poker, i = p.turn;
          d.turnTime += dt;
          if (!d.players[i].isHuman) {
            d.ai += dt;
            if (d.ai > 0.75) {
              pokerAction(p, i, pokerBotAction(p, i), d.players.map(x => x.name));
              d.ai = 0; d.turnTime = 0; d.version++;
              this.afterPoker(d);
            }
          } else if (d.turnTime > 40) {
            pokerAction(p, i, 'call', d.players.map(x => x.name));
            d.turnTime = 0; d.version++;
            this.afterPoker(d);
          }
        } else if (d.kind === 'chess') {
          const ch = d.chess, i = ch.chess.turn() === 'w' ? 0 : 1;
          ch.clocks[i] -= dt;
          if (ch.clocks[i] <= 0) {
            ch.clocks[i] = 0;
            this.resolve(d, 1 - i, d.players[i].name + ' ran out of time.');
          } else if (!d.players[i].isHuman) {
            d.ai += dt;
            if (d.ai > 0.55) {
              const m = chooseChessMove(ch.chess);
              if (m) this.moveChess(d, m);
            }
          }
        } else if (d.kind === 'blocks') {
          updateBlocks(d.blocks, dt, i => !d.players[i].isHuman);
          this.afterBlocks(d);
        }
      }
      if (g.onlineRole === 'host') {
        this.syncT -= dt;
        if (this.syncT <= 0) {
          this.syncT = 0.2;
          for (const [gid, guest] of g.onlineGuests) {
            const f = this.find(guest.fighterId);
            if (!f) continue;
            const view = f.duel ? this.view(f.duel, f) : null;
            const key = JSON.stringify(view);
            if (guest.duelKey !== key) {
              guest.duelKey = key;
              g.online.send({ type: 'duelView', to: gid, view });
            }
          }
        }
      }
    }
    this.render(false);
  }

  receiveGuest(m) {
    this.guestViews = m.view || null;
    this.render(true);
  }

  view(d, f) {
    const i = d.players.indexOf(f), j = 1 - i;
    const v = {
      id: d.id, kind: d.kind, status: d.status, i,
      names: d.players.map(p => p.name), note: d.note || '',
      winner: d.winner, reason: d.reason, outcome: d.outcome
    };
    if (d.kind === 'poker' && d.poker) {
      const p = d.poker;
      v.poker = {
        hand: p.hands[i], other: d.status === 'result' && p.result ? p.hands[j] : p.hands[j].map(() => null),
        board: p.board, street: p.street, turn: p.turn, pot: p.pot, stacks: p.stacks,
        options: pokerOptions(p), log: p.log.slice(-3), result: p.result,
        handName: p.board.length >= 3 ? bestHand([...p.hands[i], ...p.board]).name :
          (p.hands[i][0].r === p.hands[i][1].r ? 'One Pair' : 'Two hole cards')
      };
    }
    if (d.kind === 'chess' && d.chess) {
      const c = d.chess.chess;
      const sel = d.selected[i];
      v.chess = {
        fen: c.fen(), turn: c.turn(), clocks: d.chess.clocks.map(x => Math.ceil(x)),
        selected: sel, targets: sel ? c.moves({ square: sel, verbose: true }).map(m => m.to) : [],
        last: d.chess.last, check: c.isCheck(), promotion: d.promotion[i],
        history: c.history().slice(-6)
      };
    }
    if (d.kind === 'blocks' && d.blocks) {
      v.blocks = {
        elapsed: Math.floor(d.blocks.elapsed), goal: d.blocks.goal,
        boards: d.blocks.boards.map(b => ({
          grid: b.grid.map(r => r.join('')).join(''),
          piece: b.piece, ghost: b.piece ? ghostY(b) : 0,
          lines: b.lines, score: b.score, next: b.next
        }))
      };
    }
    return v;
  }

  card(c) {
    if (!c) return '<span class="pcard back" aria-label="Hidden card">🍬</span>';
    return '<span class="pcard ' + (c.s === 1 || c.s === 2 ? 'red' : '') + '"><b>' + rankLabel(c.r) + '</b><i>' + SUITS[c.s] + '</i></span>';
  }

  button(label, action, cls = '', disabled = false) {
    return '<button type="button" class="duel-btn ' + cls + '" data-action="' + esc(JSON.stringify(action)) + '"' + (disabled ? ' disabled' : '') + '>' + label + '</button>';
  }

  menuHTML(f, menu) {
    const g = this.g;
    const opponents = g.fighters.filter(o => o !== f && o.alive && !o.duel)
      .sort((a, b) => Math.hypot(a.x - f.x, a.z - f.z) - Math.hypot(b.x - f.x, b.z - f.z));
    if (!opponents.some(o => o.id === menu.target) && opponents[0]) menu.target = opponents[0].id;
    return '<div class="duel-head"><h2>🎯 Challenge an Opponent</h2>' + this.button('✕', { type:'closeMenu' }, 'close') + '</div>' +
      '<p>' + esc(f.name) + ', choose an opponent and a game. The loser pops into confetti!</p>' +
      '<label class="duel-select">Opponent <select class="duel-opponent">' +
      opponents.map(o => '<option value="' + esc(o.id) + '"' + (o.id === menu.target ? ' selected' : '') + '>' + esc(o.name) + ' · ' + Math.round(Math.hypot(o.x-f.x,o.z-f.z)) + ' m</option>').join('') +
      '</select></label><div class="challenge-choices">' +
      this.button('🃏<b>Poker</b><small>One hand of Texas Hold’em<br>Play chips only</small>', { type:'challenge', kind:'poker' }, 'choice') +
      this.button('♟<b>Rapid Chess</b><small>3 minutes each<br>Full chess rules</small>', { type:'challenge', kind:'chess' }, 'choice') +
      this.button('🧱<b>Block Puzzle</b><small>Clear 5 lines to win<br>Send extra rows to your rival</small>', { type:'challenge', kind:'blocks' }, 'choice') +
      '</div>';
  }

  html(v) {
    const i = v.i, j = 1 - i;
    let h = '<div class="duel-head"><h2>' + TITLES[v.kind] + '</h2></div>';
    if (v.status === 'pending') {
      if (i === 1) h += '<p><b>' + esc(v.names[j]) + '</b> challenges you! The loser pops into confetti.</p><div class="duel-actions">' +
        this.button('Accept', {type:'accept'}, 'primary') + this.button('Decline', {type:'decline'}) + '</div>';
      else h += '<p>Waiting for <b>' + esc(v.names[j]) + '</b> to accept…</p><div class="duel-actions">' + this.button('Cancel challenge', {type:'decline'}) + '</div>';
      return h;
    }
    const active = v.status === 'active';
    if (v.kind === 'poker') {
      const p = v.poker, mine = active && p.turn === i;
      h += '<div class="poker-table"><div class="poker-side"><div class="poker-label">' + esc(v.names[j]) + ' · ' + p.stacks[j] + ' chips</div><div class="cards">' + p.other.map(c => this.card(c)).join('') + '</div></div>' +
        '<div class="poker-middle"><div class="poker-label">' + STREETS[p.street] + ' · Pot ' + p.pot + ' play chips</div><div class="cards community">' +
        (p.board.length ? p.board.map(c => this.card(c)).join('') : '<span class="poker-empty">Community cards appear after the first round</span>') + '</div></div>' +
        '<div class="poker-side"><div class="poker-label">' + esc(v.names[i]) + ' (you) · ' + p.stacks[i] + ' chips · ' + esc(p.handName) + '</div><div class="cards">' + p.hand.map(c => this.card(c)).join('') + '</div></div></div>' +
        '<div class="duel-log">' + esc(p.log.join(' ')) + '</div>';
      if (active) h += '<div class="duel-status">' + (mine ? 'Your turn' : esc(v.names[p.turn]) + ' is thinking…') + '</div><div class="duel-actions">' +
        this.button(p.options.call ? 'Call ' + p.options.call : 'Check', {type:'poker',move:'call'}, 'primary', !mine) +
        this.button((p.options.call ? 'Raise ' : 'Bet ') + p.options.raise, {type:'poker',move:'raise'}, '', !mine || !p.options.canRaise) +
        this.button('Fold', {type:'poker',move:'fold'}, 'danger', !mine) + '</div>';
    } else if (v.kind === 'chess') {
      const ch = v.chess;
      const c = new Chess(ch.fen);
      const color = i === 0 ? 'w' : 'b';
      const mine = active && ch.turn === color;
      h += '<div class="chess-clocks">' + [i,j].map(k => '<div class="' + ((ch.turn === (k === 0 ? 'w' : 'b')) ? 'active' : '') + '">' +
        (k === 0 ? '♔ ' : '♚ ') + esc(v.names[k]) + ' <b>' + clock(ch.clocks[k]) + '</b></div>').join('') + '</div><div class="chessboard">';
      for (let row = 0; row < 8; row++) for (let col = 0; col < 8; col++) {
        const file = i === 0 ? col : 7 - col;
        const rank = i === 0 ? 8 - row : row + 1;
        const sq = String.fromCharCode(97 + file) + rank;
        const p = c.get(sq);
        let cls = 'sq ' + ((file + rank) % 2 ? 'dark' : 'light');
        if (ch.selected === sq) cls += ' selected';
        if (ch.targets.includes(sq)) cls += ' target';
        if (ch.last && (ch.last.from === sq || ch.last.to === sq)) cls += ' last';
        h += '<button type="button" class="' + cls + '" data-square="' + sq + '" aria-label="' + sq + (p ? ' ' + (p.color === 'w' ? 'white ' : 'black ') + p.type : '') + '" data-action="' +
          esc(JSON.stringify({type:'square',square:sq})) + '"' + (active ? '' : ' disabled') + '>' +
          (p ? '<span class="piece ' + p.color + '">' + GLYPHS[p.type] + '︎</span>' : '') +
          (col === 0 ? '<small class="rank">' + rank + '</small>' : '') + (row === 7 ? '<small class="file">' + sq[0] + '</small>' : '') + '</button>';
      }
      h += '</div><div class="chess-foot"><span>' + (active ? (ch.check ? '<b>Check! </b>' : '') + (mine ? 'Your turn — select a piece, then a highlighted square.' : esc(v.names[j]) + ' is thinking…') : '') +
        '</span><label>Promote to <select class="duel-promotion">' + [['q','Queen'],['r','Rook'],['b','Bishop'],['n','Knight']].map(([k,n]) => '<option value="' + k + '"' + (ch.promotion === k ? ' selected' : '') + '>' + n + '</option>').join('') + '</select></label></div>';
      if (ch.history.length) h += '<div class="duel-log">Moves: ' + esc(ch.history.join(' · ')) + '</div>';
    } else if (v.kind === 'blocks') {
      const b = v.blocks;
      h += '<div class="duel-status">First to clear ' + b.goal + ' lines wins · ' + clock(120 - b.elapsed) + ' left</div><div class="blocks-wrap">';
      for (const k of [i,j]) {
        const bd = b.boards[k];
        h += '<div class="block-side ' + (k === i ? 'mine' : 'rival') + '"><div class="poker-label">' + esc(v.names[k]) + '</div><div class="block-score">' + bd.lines + ' lines · ' + bd.score + ' pts</div><div class="block-grid">';
        const cells = bd.grid.split('').map(Number);
        const activeCells = new Set(bd.piece ? cellsOf(bd.piece).map(([x,y]) => y * BW + x) : []);
        const ghost = new Set(bd.piece ? cellsOf({...bd.piece, y:bd.ghost}).map(([x,y]) => y * BW + x) : []);
        for (let n = 0; n < BW * BH; n++) {
          let color = cells[n] ? BLOCK_COLORS[cells[n]] : '';
          if (activeCells.has(n)) color = BLOCK_COLORS[bd.piece.type];
          h += '<i class="' + (color ? 'filled' : ghost.has(n) ? 'ghost' : '') + '"' + (color ? ' style="background:' + color + '"' : '') + '></i>';
        }
        h += '</div></div>';
      }
      h += '<div class="block-controls">';
      if (active) {
        h += this.button('↻ Rotate', {type:'block',move:'rotate'}, 'primary') +
          '<div class="block-lr">' + this.button('←', {type:'block',move:'left'}) + this.button('→', {type:'block',move:'right'}) + '</div>' +
          this.button('↓ Down', {type:'block',move:'down'}) + this.button('⤓ Drop', {type:'block',move:'drop'}) +
          '<small>' + (this.g.humans[1] && this.g.humans[1].id === this.currentId ? 'Arrows move · ↑ rotate<br>Enter drop' : 'A/D move · W rotate<br>S down · Space drop') + '</small>';
      }
      h += '</div></div>';
    }
    if (v.note) h += '<div class="duel-log">' + esc(v.note) + '</div>';
    if (active) h += '<div class="duel-bottom">' + this.button('Give up', {type:'resign'}, 'small') + '<span>Loser pops into confetti · No real money</span></div>';
    else h += '<div class="duel-result"><b>' + (v.winner === i ? '🎉 You won!' : '💥 ' + esc(v.names[v.winner]) + ' won!') + '</b><div>' + esc(v.reason) + '</div><div>' + esc(v.outcome) + '</div>' +
      this.button('Back to the island', {type:'close'}, 'primary') + '</div>';
    return h;
  }

  render(force = false) {
    const g = this.g;
    const seen = new Set();
    if (g.state === 'playing') {
      for (const f of this.localPlayers()) {
        let contentKey = '', v = null;
        const menu = this.menus.get(f.id);
        if (g.onlineRole === 'guest') v = this.guestViews;
        else if (f.duel) v = this.view(f.duel, f);
        if (!v && !menu) continue;
        seen.add(f.id);
        let panel = this.panels.get(f.id);
        if (!panel) {
          panel = document.createElement('div');
          panel.className = 'duel-panel';
          panel.dataset.player = f.id;
          this.layer.appendChild(panel);
          this.panels.set(f.id, panel);
          panel.addEventListener('click', e => {
            e.stopPropagation();
            const b = e.target.closest('[data-action]');
            if (!b || b.disabled) return;
            const player = this.find(panel.dataset.player);
            const a = JSON.parse(b.dataset.action);
            if (a.type === 'closeMenu') { this.menus.delete(player.id); this.render(true); return; }
            if (a.type === 'challenge') a.target = this.menus.get(player.id)?.target;
            b.blur();
            this.dispatch(player, a);
          });
          panel.addEventListener('change', e => {
            const player = this.find(panel.dataset.player);
            if (e.target.matches('.duel-opponent')) {
              const m = this.menus.get(player.id); if (m) m.target = e.target.value;
            }
            if (e.target.matches('.duel-promotion')) this.dispatch(player, {type:'promotion',piece:e.target.value});
          });
          for (const type of ['pointerdown','mousedown','touchstart']) panel.addEventListener(type, e => e.stopPropagation(), {passive:true});
        }
        const rect = g.onlineRole === 'guest' ? null : f.hud?.root.getBoundingClientRect();
        if (rect) {
          panel.style.left = rect.left + 'px'; panel.style.top = rect.top + 'px';
          panel.style.width = rect.width + 'px'; panel.style.height = rect.height + 'px';
        } else {
          Object.assign(panel.style, {left:'0px',top:'0px',width:'100%',height:'100%'});
        }
        panel.classList.toggle('compact', !!rect && (rect.width < 650 || rect.height < 500));
        this.currentId = f.id;
        contentKey = v ? JSON.stringify(v) : 'menu:' + f.id;
        if (force && menu && !v) {
          // Preserve an open menu unless it has not been drawn.
        }
        if (panel._key !== contentKey) {
          const html = '<div class="duel-card kind-' + (v ? v.kind : 'menu') + '">' + (v ? this.html(v) : this.menuHTML(f, menu)) + '</div>';
          const template = document.createElement('template');
          template.innerHTML = html;
          morph(panel, template.content);
          panel._key = contentKey;
        }
      }
    }
    for (const [id, panel] of this.panels) {
      if (!seen.has(id)) { panel.remove(); this.panels.delete(id); }
    }
  }

  blocked(f) {
    if (!f) return false;
    if (this.g.onlineRole === 'guest') return !!(this.guestViews || this.menus.has(f.id));
    return !!(f.duel || this.menus.has(f.id));
  }

  key(e) {
    const g = this.g;
    if (g.state !== 'playing') return false;
    if (e.target && (e.target.matches?.('input, textarea, select'))) return false;
    const players = this.localPlayers();
    const p1 = players[0];
    const p2 = g.onlineRole === 'guest' ? null : g.humans[1];
    let f = null;
    const p2Keys = ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Enter','ShiftRight','KeyN','KeyM','KeyK','KeyO','KeyL','Semicolon','Backslash','Slash','Quote','BracketRight','Comma','Period'];
    if (p2 && p2Keys.includes(e.code)) f = p2;
    else f = p1;
    if (!f) return false;

    if (e.type === 'keydown' && !e.repeat) {
      if (e.code === 'KeyT' && p1) { this.open(p1); return true; }
      if (e.code === 'Backslash' && p2) { this.open(p2); return true; }
    }
    if (!this.blocked(f)) return false;
    if (e.type === 'keyup') { g.keys.delete(e.code); return true; }
    if (e.code === 'Escape') {
      if (this.menus.has(f.id)) { this.menus.delete(f.id); this.render(true); }
      return true;
    }
    const v = g.onlineRole === 'guest' ? this.guestViews : f.duel ? this.view(f.duel, f) : null;
    if (v && v.kind === 'blocks' && v.status === 'active') {
      const map = f === p2
        ? {ArrowLeft:'left',ArrowRight:'right',ArrowUp:'rotate',ArrowDown:'down',Enter:'drop'}
        : {KeyA:'left',KeyD:'right',KeyW:'rotate',KeyS:'down',Space:'drop'};
      // Solo players may also use arrow keys.
      if (f !== p2 && !p2) Object.assign(map, {ArrowLeft:'left',ArrowRight:'right',ArrowUp:'rotate',ArrowDown:'down'});
      const move = map[e.code];
      if (move && (!e.repeat || move !== 'drop' && move !== 'rotate')) this.dispatch(f, {type:'block',move});
    }
    return true;
  }
}
