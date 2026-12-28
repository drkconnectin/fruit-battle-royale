(() => {
  'use strict';

  // Byte mode, level L. Only version 6 needs two interleaved blocks.
  function codewords(bytes, version) {
    const capacity = [0,19,34,55,80,108,136][version];
    const degree = [0,7,10,15,20,26,18][version];
    const data = [0x40 | (bytes.length >> 4)];
    let tail = bytes.length << 4;
    for (const b of bytes) {
      data.push((tail & 240) | (b >> 4));
      tail = b << 4;
    }
    data.push(tail & 240); // Four zero terminator bits
    for (let i = 0; data.length < capacity; i++) data.push(i % 2 ? 17 : 236);

    function multiply(a, b) {
      let p = 0;
      while (b) {
        if (b & 1) p ^= a;
        a = (a << 1) ^ (a & 128 ? 0x11d : 0);
        b >>= 1;
      }
      return p;
    }
    // Reed-Solomon generator with successive powers of 2 as roots.
    const g = [1];
    for (let i = 0, root = 1; i < degree; i++, root = multiply(root, 2)) {
      g.push(0);
      for (let j = g.length - 1; j > 0; j--) g[j] ^= multiply(g[j-1], root);
    }
    const blocks = version === 6 ? [data.slice(0,68), data.slice(68)] : [data];
    for (const block of blocks) {
      const rem = Array(degree).fill(0);
      for (const b of block) {
        const factor = rem.shift() ^ b;
        rem.push(0);
        for (let i = 0; i < degree; i++) rem[i] ^= multiply(g[i+1], factor);
      }
      block.push(...rem);
    }
    return blocks[0].flatMap((_, i) => blocks.map(block => block[i]));
  }

  function penalty(grid) {
    const n = grid.length;
    let score = 0, dark = 0;
    function line(row) {
      let run = 0, last;
      for (const bit of row) {
        run = bit === last ? run + 1 : 1;
        last = bit;
        if (run >= 5) score += run === 5 ? 3 : 1;
      }
      score += 40 * (row.join('').match(/(?=00001011101|10111010000)/g) || []).length;
    }
    grid.forEach((row, y) => {
      line(row);
      line(grid.map(r => r[y]));
      row.forEach((bit, x) => {
        dark += bit;
        if (x && y && bit === row[x-1] && bit === grid[y-1][x] && bit === grid[y-1][x-1]) score += 3;
      });
    });
    return score + 10 * Math.floor(Math.abs(20 * dark / (n*n) - 10));
  }

  function renderQRCode(container, text) {
    const bytes = new TextEncoder().encode(text);
    const version = 1 + [17,32,53,78,106,134].findIndex(max => bytes.length <= max);
    if (!version) throw new RangeError('QR capacity is 134 UTF-8 bytes');
    const words = codewords(bytes, version);
    const n = 17 + 4 * version;
    const base = Array.from({length:n}, () => Array(n).fill(null));
    for (let i = 0; i < n; i++) base[i][6] = base[6][i] = 1 - i % 2;
    function target(cx, cy, radius) {
      for (let y = -radius; y <= radius; y++) {
        for (let x = -radius; x <= radius; x++) {
          const d = Math.max(Math.abs(x), Math.abs(y));
          if (base[cy+y] && cx+x >= 0 && cx+x < n)
            base[cy+y][cx+x] = +(radius === 4 ? d !== 4 && d !== 2 : d !== 1);
        }
      }
    }
    target(3,3,4);
    target(n-4,3,4);
    target(3,n-4,4);
    if (version > 1) target(n-7,n-7,2);

    let best, minimum = Infinity;
    for (let mask = 0; mask < 8; mask++) {
      const grid = base.map(row => row.slice());
      const format = 8 | mask;
      let rem = format;
      for (let i = 0; i < 10; i++) rem = (rem << 1) ^ (rem & 512 ? 0x537 : 0);
      const bits = ((format << 10) | rem) ^ 0x5412;
      for (let i = 0; i < 15; i++) {
        const b = (bits >> i) & 1;
        if (i < 8) grid[i < 6 ? i : i+1][8] = grid[8][n-1-i] = b;
        else grid[8][i === 8 ? 7 : 14-i] = grid[n-15+i][8] = b;
      }
      grid[n-8][8] = 1;
      let k = 0, up = true;
      for (let right = n-1; right > 0; right -= 2, up = !up) {
        if (right === 6) right--;
        for (let j = 0; j < n; j++) {
          const y = up ? n-1-j : j;
          for (let x = right; x >= right-1; x--) {
            if (grid[y][x] !== null) continue;
            const p = x*y, s = x+y;
            const test = [s%2,y%2,x%3,s%3,((y>>1)+Math.floor(x/3))%2,
              p%2+p%3,(p%2+p%3)%2,(s%2+p%3)%2][mask];
            grid[y][x] = (((words[k>>3] || 0) >> (7-k%8)) & 1) ^ +(test === 0);
            k++;
          }
        }
      }
      const cost = penalty(grid);
      if (cost < minimum) { minimum = cost; best = grid; }
    }
    let path = '';
    best.forEach((row,y) => row.forEach((b,x) => {
      if (b) path += `M${x+4} ${y+4}h1v1h-1z`;
    }));
    container.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Scan to join"
      viewBox="0 0 ${n+8} ${n+8}" width="100%" style="display:block" shape-rendering="crispEdges">
      <rect width="100%" height="100%" fill="#fff"/><path fill="#000" d="${path}"/></svg>`;
  }

  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const randomId = length => Array.from(crypto.getRandomValues(new Uint8Array(length)),
    n => alphabet[n % alphabet.length]).join('');
  const roomId = code => 'fruit-royale-room-' + code;
  const clamp = (n, low = -1, high = 1) => Math.max(low, Math.min(high, Number(n) || 0));
  const colors = ['#ff3b5c', '#ffc91f', '#9b5cff', '#35d66b', '#ff7a1f', '#22d3ee'];
  const tops = ['mohawk', 'bunny', 'duck', 'leaf'];
  const sensitivity = {Gentle:16, Normal:26, Strong:42};
  const peerOptions = {config:{iceServers:[
    {urls:'stun:stun.l.google.com:19302'},
    {urls:'stun:stun1.l.google.com:19302'},
    {urls:'stun:stun.cloudflare.com:3478'}
  ]}};
  function cleanProfile(data) {
    return {
      name:typeof data?.name === 'string' ? data.name.trim().slice(0,14) : '',
      color:colors.includes(data?.color) ? data.color : '',
      top:tops.includes(data?.top) ? data.top : tops[0]
    };
  }
  function channel(code) {
    try { return new BroadcastChannel(roomId(code)); }
    catch { return null; }
  }
  function isControllerMode() {
    for (const source of [location.search, location.hash.slice(1)]) {
      const params = new URLSearchParams(source);
      if (params.has('controller'))
        return {active:true, roomCode:params.get('controller').trim().toUpperCase()};
    }
    return {active:false, roomCode:''};
  }


  // Minimal MQTT 3.1.1 over WSS relay fallback for strict/cellular NATs when WebRTC ICE stalls.
  function openRelay(subTopic, onMsg, onOpen) {
    let ws, ping, closed = false;
    const enc = new TextEncoder(), dec = new TextDecoder();
    const u16 = n => [(n >> 8) & 255, n & 255];
    const strBytes = s => { const b = enc.encode(s); return [...u16(b.length), ...b]; };
    function pack(type, payload) {
      let n = payload.length, rem = [];
      do { let d = n % 128; n = Math.floor(n / 128); if (n > 0) d |= 128; rem.push(d); } while (n > 0);
      return new Uint8Array([type, ...rem, ...payload]);
    }
    let buf = new Uint8Array(0);
    function parse(chunk) {
      const next = new Uint8Array(buf.length + chunk.length);
      next.set(buf); next.set(chunk, buf.length); buf = next;
      while (buf.length >= 2) {
        let mul = 1, val = 0, idx = 1, byte;
        do {
          if (idx >= buf.length) return;
          byte = buf[idx++]; val += (byte & 127) * mul; mul *= 128;
        } while (byte & 128);
        if (buf.length < idx + val) return;
        const head = buf[0], body = buf.subarray(idx, idx + val);
        buf = buf.subarray(idx + val);
        const ptype = head >> 4;
        if (ptype === 2) {
          ws.send(pack(0x82, [0, 1, ...strBytes(subTopic), 0]));
          onOpen?.();
        } else if (ptype === 3) {
          const tlen = (body[0] << 8) | body[1];
          const off = 2 + tlen + ((head & 6) ? 2 : 0);
          try { onMsg(JSON.parse(dec.decode(body.subarray(off)))); } catch {}
        }
      }
    }
    try {
      ws = new WebSocket('wss://broker.emqx.io:8084/mqtt', ['mqtt']);
      ws.binaryType = 'arraybuffer';
      ws.onopen = () => {
        if (closed) return ws.close();
        const cid = 'fbr-' + randomId(12);
        ws.send(pack(0x10, [...strBytes('MQTT'), 4, 2, 0, 30, ...strBytes(cid)]));
        ping = setInterval(() => { if (ws?.readyState === 1) ws.send(new Uint8Array([0xc0, 0])); }, 20000);
      };
      ws.onmessage = e => { if (!closed) parse(new Uint8Array(e.data)); };
    } catch { return null; }
    return {
      pub(topic, obj) {
        if (closed || !ws || ws.readyState !== 1) return false;
        const payload = enc.encode(JSON.stringify(obj));
        ws.send(pack(0x30, [...strBytes(topic), ...payload]));
        return true;
      },
      close() {
        closed = true; clearInterval(ping);
        try { ws?.close(); } catch {}
      }
    };
  }

  function createHost({onPlayersChange, onInput} = {}) {
    const roomCode = randomId(4);
    const local = channel(roomCode);
    const links = new Map();
    const relayIn = 'fbr/v1/' + roomCode + '/in';
    const relayOut = id => 'fbr/v1/' + roomCode + '/out/' + id;
    const relay = openRelay(relayIn, data => {
      if (destroyed || !data?.from) return;
      if (data.type === 'join' || (data.type === 'hello' && !links.has(data.from))) join(data.from, 'relay', data.profile);
      else receive(links.get(data.from), data);
    }, () => { if (host.status === 'connecting') notify('ready'); });
    let peer, retry, destroyed = false, delay = 1000;
    const host = {
      roomCode, joinUrl:location.origin + location.pathname + '?controller=' + roomCode,
      status:'connecting', players:[],
      getInput(slot) {
        const p = host.players.find(p => p.slot === slot);
        if (!p) return null;
        const {steer, throttle, boost, shoot, connected} = p;
        return {steer, throttle, boost, shoot, connected, mx:p.mx||0, my:p.my||0, ax:p.ax||0, ay:p.ay||0, power:!!p.power, start:!!p.start, jump:!!p.jump, use:!!p.use, zoom:!!p.zoom, car:!!p.car};
      },
      sendHud(slot, hud) {
        const p = host.players.find(p => p.slot === slot);
        if (p) links.get(p.peerId)?.send({type:'hud', hud});
      },
      destroy() {
        if (destroyed) return;
        destroyed = true;
        clearInterval(timer);
        clearTimeout(retry);
        for (const link of links.values()) leave(link);
        local?.close();
        relay?.close();
        peer?.destroy();
      }
    };
    function notify(status = host.status) {
      if (destroyed) return;
      host.status = status;
      onPlayersChange?.(host.players, status);
    }
    function leave(link) {
      if (links.get(link.id) !== link) return;
      links.delete(link.id);
      link.player.connected = false;
      host.players = host.players.filter(p => p !== link.player);
      link.send({type:'bye'});
      if (link.conn && link.conn !== 'relay') link.conn.close();
      notify();
    }
    function join(id, conn, profile) {
      if (destroyed) return;
      const existing = links.get(id);
      if (existing && existing.conn === conn) {
        existing.send({type:'welcome',slot:existing.player.slot});
        return;
      }
      if (existing) leave(existing);
      const isPeer = conn && conn !== 'relay';
      const send = msg => {
        if (!conn) local.postMessage({...msg,to:id});
        else if (conn === 'relay') relay?.pub(relayOut(id), msg);
        else if (conn.open) conn.send(msg);
      };
      const slot = [0,1,2,3,4,5].find(i => !host.players.some(p => p.slot === i));
      if (slot === undefined) {
        send({type:'full'});
        if (isPeer) setTimeout(() => conn.close(), 500);
        return;
      }
      const player = {slot, peerId:id, connected:true,
        steer:0, throttle:0, boost:false, shoot:false, tiltActive:false};
      applyProfile(player, profile);
      const link = {id, conn, send, player, last:Date.now()};
      links.set(id, link);
      host.players = [...host.players, player].sort((a,b) => a.slot-b.slot);
      if (isPeer) {
        conn.on('data', msg => receive(link, msg));
        conn.on('close', () => leave(link));
        conn.on('error', () => leave(link));
      }
      send({type:'welcome',slot});
      notify();
    }
    function applyProfile(player, data) {
      const profile = cleanProfile(data);
      player.name = profile.name || 'Player ' + (player.slot+1);
      player.color = profile.color || colors[player.slot];
      player.top = profile.top;
    }
    function receive(link, msg) {
      if (!link || links.get(link.id) !== link) return;
      if (msg?.type === 'bye') return leave(link);
      if (msg?.type === 'hello' || msg?.type === 'profile') {
        link.last = Date.now();
        const hello = msg.type === 'hello';
        applyProfile(link.player, hello ? msg.profile : msg);
        if (hello) link.send({type:'welcome',slot:link.player.slot});
        notify();
        return;
      }
      if (msg?.type !== 'input') return;
      link.last = Date.now();
      const p = link.player;
      Object.assign(p, {steer:clamp(msg.steer), throttle:clamp(msg.throttle,0),
        boost:!!msg.boost, shoot:!!msg.shoot, tiltActive:!!msg.tiltActive,
        mx:clamp(msg.mx), my:clamp(msg.my), ax:clamp(msg.ax), ay:clamp(msg.ay), power:!!msg.power, start:!!msg.start, jump:!!msg.jump, use:!!msg.use, zoom:!!msg.zoom, car:!!msg.car});
      onInput?.(p.slot, host.getInput(p.slot));
    }
    if (local) local.onmessage = ({data}) => {
      if (!data?.from) return;
      if (data.type === 'join') join(data.from, undefined, data.profile);
      else receive(links.get(data.from), data);
    };
    const timer = setInterval(() => {
      for (const link of links.values()) {
        const age = Date.now() - link.last;
        if (age > 6000) { leave(link); continue; }
        if (age > 1200) Object.assign(link.player,{steer:0, throttle:0, boost:false, shoot:false, mx:0, my:0, ax:0, ay:0, power:false, start:false, jump:false, use:false});
        link.send({type:'pulse'});
      }
    }, 800);

    function recover(status = 'error') {
      if (destroyed || retry) return;
      retry = setTimeout(() => {
        retry = null;
        if (peer?.disconnected && !peer.destroyed) {
          try { peer.reconnect(); } catch { recover(); }
        } else start();
      }, delay);
      delay = Math.min(15000, delay * 2);
      notify(status);
    }
    function start() {
      if (destroyed) return;
      if (!window.Peer) return notify(local ? 'ready' : 'error');
      const previous = peer;
      peer = null;
      previous?.destroy();
      try { peer = new window.Peer(roomId(roomCode), peerOptions); }
      catch { return recover(); }
      const current = peer;
      peer.on('open', () => {
        if (current !== peer || destroyed) return;
        clearTimeout(retry);
        retry = null;
        delay = 1000;
        notify('ready');
      });
      peer.on('connection', conn => {
        const accept = () => {
          if (current === peer && !destroyed) join(conn.peer, conn);
          else conn.close();
        };
        if (conn.open) accept();
        else conn.on('open', accept);
      });
      peer.on('disconnected', () => { if (current === peer) recover('connecting'); });
      peer.on('close', () => { if (current === peer) recover(); });
      peer.on('error', err => {
        if (current === peer && (!current.open || current.disconnected || err.type === 'network')) recover();
      });
    }
    queueMicrotask(start);
    return host;
  }

  // Probe the same origin first. Only one transport can accept a slot per attempt.
  function connect(code, profile, receive, failed) {
    let local = channel(code), peer, conn, relay, relayActive = false, closed = false, last = Date.now();
    const id = 'local-' + randomId(16);
    const relayIn = 'fbr/v1/' + code + '/in';
    const relayOut = 'fbr/v1/' + code + '/out/' + id;
    let helloTimer, relayTimer, welcomed = false;
    function startRelay() {
      if (closed || welcomed || relay) return;
      relay = openRelay(relayOut, msg => {
        if (closed) return;
        if (!welcomed) {
          relayActive = true;
          try { peer?.destroy(); } catch {}
          peer = null; conn = null;
        }
        message(msg);
      }, () => {
        if (closed || welcomed) return;
        const sendHello = () => { if (!closed && !welcomed) relay?.pub(relayIn, {type:'hello', from:id, profile}); };
        clearInterval(helloTimer);
        helloTimer = setInterval(sendHello, 600);
        sendHello();
      });
    }
    const watchdog = setInterval(() => {
      if (Date.now() - last >= 15000) fail();
    }, 500);
    const remote = setTimeout(() => {
      // Release any late local assignment before trying the network.
      local?.postMessage({from:id,type:'bye'});
      local?.close();
      local = null;
      relayTimer = setTimeout(startRelay, 1600);
      if (!window.Peer) return startRelay();
      try { peer = new window.Peer(undefined, peerOptions); } catch { return startRelay(); }
      peer.on('open', () => {
        if (closed || conn) return;
        conn = peer.connect(roomId(code), {reliable:true, serialization:'json'});
        if (!conn) return fail();
        conn.on('data', message);
        conn.on('error', fail);
        conn.on('close', fail);
        const hello = () => send({type:'hello', profile});
        function begin() {
          if (closed || welcomed || helloTimer) return;
          helloTimer = setInterval(hello, 600);
          hello();
        }
        if (conn.open) begin();
        else conn.on('open', begin);
      });
      peer.on('error', () => { if (!conn?.open && !relayActive) startRelay(); });
      peer.on('close', () => { if (!relayActive && !welcomed) startRelay(); });
    }, local ? 350 : 0);
    if (local) {
      local.onmessage = ({data}) => {
        if (local && data?.to === id) message(data);
      };
      local.postMessage({from:id,type:'join',profile});
    }
    function message(msg) {
      if (closed || !msg) return;
      if (msg.type === 'bye' || msg.type === 'full') return fail(msg.type);
      if (msg.type === 'welcome') {
        if (welcomed) return;
        welcomed = true;
        clearInterval(helloTimer);
        clearTimeout(remote);
      }
      // Pulses and HUD traffic cannot confirm a slot or extend the join deadline.
      if (!welcomed) return;
      last = Date.now();
      receive(msg);
    }
    function send(msg) {
      if (closed) return;
      if (local) local.postMessage({...msg,from:id});
      else if (relayActive && relay) relay.pub(relayIn, {...msg,from:id});
      else if (conn?.open) conn.send(msg);
    }
    function close() {
      if (closed) return;
      send({type:'bye'});
      closed = true;
      clearInterval(watchdog);
      clearInterval(helloTimer);
      clearTimeout(remote);
      clearTimeout(relayTimer);
      local?.close();
      relay?.close();
      peer?.destroy();
    }
    function fail(reason) {
      if (closed) return;
      close();
      failed(reason);
    }
    return {send,close};
  }

  const panel = [
    '<form class="fc-join">',
    '<strong>FRUIT <em>ROYALE</em></strong>',
    '<p class="fc-sub">Phone controller</p>',
    '<label>Room code<input maxlength="4" placeholder="ABCD" autocapitalize="characters" autocomplete="off" spellcheck="false" enterkeyhint="go"></label>',
    '<label>Name<input class="fc-name" maxlength="14" placeholder="Player" autocomplete="off" enterkeyhint="done"></label>',
    '<button type="submit">Join</button>',
    '<span role="status">Enter the code shown on the big screen</span>',
    '<a class="fc-play" href="./">Or play the game on this phone</a>',
    '</form>',
    '<div class="fc-pad" hidden>',
    '<div class="fc-top"><b class="fc-badge">P?</b><span class="fc-state">Connected</span><button type="button" class="fc-start">Start / Again</button></div>',
    '<div class="fc-sticks">',
    '<div class="fc-stick" data-stick="move"><i></i><span>MOVE</span></div>',
    '<div class="fc-stick" data-stick="aim"><i></i><span>LOOK</span></div>',
    '</div>',
    '<div class="fc-buttons"><button type="button" data-btn="jump" class="fc-jump">JUMP</button><button type="button" data-btn="use" class="fc-use">OPEN</button><button type="button" data-btn="shoot" class="fc-shoot">SHOOT</button><button type="button" data-btn="zoom" class="fc-zoom">ZOOM</button><button type="button" data-btn="car" class="fc-car">CAR</button></div>',
    '</div>'].join('');
  let unmount;
  function mountController(root, initialRoomCode = '') {
    unmount?.();
    const el = document.createElement('div');
    el.className = 'fc-root';
    el.innerHTML = panel;
    root.textContent = '';
    root.appendChild(el);
    const find = q => el.querySelector(q);
    const form = find('form'), pad = find('.fc-pad'), input = find('form input'), nameIn = find('.fc-name');
    const status = find('[role=status]');
    let link, retry, online = false;
    const st = {mx:0,my:0,ax:0,ay:0,shoot:false,power:false,start:false,jump:false,use:false,zoom:false,car:false};
    const profile = {name:''};
    function transmit() { if (online && link) link.send({type:'input', ...st, steer:st.mx, throttle:0}); }
    const ticker = setInterval(transmit, 1000/30);
    for (const stick of el.querySelectorAll('.fc-stick')) {
      const knob = stick.querySelector('i'), kind = stick.dataset.stick;
      let id = null;
      const set = (x, y) => { if (kind === 'move') { st.mx = x; st.my = y; } else { st.ax = x; st.ay = y; } knob.style.transform = 'translate(' + (x*38) + 'px,' + (y*38) + 'px)'; };
      const move = e => {
        const r = stick.getBoundingClientRect();
        let x = (e.clientX - r.left - r.width/2) / (r.width/2), y = (e.clientY - r.top - r.height/2) / (r.height/2);
        const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
        if (m < 0.12) { x = 0; y = 0; }
        set(x, y); transmit();
      };
      stick.addEventListener('pointerdown', e => { id = e.pointerId; try { stick.setPointerCapture(id); } catch {} move(e); e.preventDefault(); });
      stick.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); });
      const up = e => { if (e.pointerId === id) { id = null; set(0, 0); transmit(); } };
      stick.addEventListener('pointerup', up); stick.addEventListener('pointercancel', up);
    }
    for (const b of el.querySelectorAll('[data-btn]')) {
      const k = b.dataset.btn;
      b.addEventListener('pointerdown', e => { st[k] = true; b.classList.add('on'); transmit(); e.preventDefault(); });
      const up = () => { st[k] = false; b.classList.remove('on'); transmit(); };
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up);
    }
    const sb = find('.fc-start');
    sb.addEventListener('pointerdown', e => { st.start = true; transmit(); e.preventDefault(); });
    sb.addEventListener('pointerup', () => { st.start = false; transmit(); });
    function receive(msg) {
      if (msg.type === 'welcome') {
        online = true; form.hidden = true; pad.hidden = false;
        find('.fc-badge').textContent = 'P' + (msg.slot + 1);
        transmit();
      }
    }
    function reset() {
      clearTimeout(retry); online = false; link?.close(); link = null;
      form.hidden = false; pad.hidden = true;
    }
    function join() {
      reset();
      const code = input.value.toUpperCase().trim();
      if (code.length !== 4 || [...code].some(c => !alphabet.includes(c))) { status.textContent = 'Check the four characters on the big screen'; return; }
      profile.name = nameIn.value.trim().slice(0, 14);
      status.textContent = 'Connecting to ' + code + '…';
      link = connect(code, profile, receive, reason => {
        reset();
        if (reason === 'full') status.textContent = 'Room full';
        else { status.textContent = 'Screen unavailable · Retrying…'; retry = setTimeout(join, 3000); }
      });
    }
    input.oninput = () => { input.value = input.value.toUpperCase().replace(/[^A-Z2-9]/g, ''); };
    form.onsubmit = e => { e.preventDefault(); join(); };
    input.value = initialRoomCode || '';
    if (input.value) join();
    unmount = () => { reset(); clearInterval(ticker); el.remove(); };
    return unmount;
  }
  window.PhoneBridge = {createHost, renderQRCode, isControllerMode, mountController};
})();
