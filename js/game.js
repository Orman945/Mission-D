// Split Powers: core engine (physics, powers, rooms, rendering).
'use strict';
const T = CONFIG.tile, VW = CONFIG.cols * T, VH = CONFIG.rows * T;
const SOLID_CH = { '#': 1, 'X': 1 };
const DEBUG = /[?&]debug=1/.test(location.search);

function overlap(a, b) { return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y; }
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

// ---------- Input ----------
const Input = {
  down: {}, pressed: {},
  init() {
    window.addEventListener('keydown', e => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (e.target && e.target.tagName === 'INPUT') return;
      if (!this.down[e.code]) this.pressed[e.code] = true;
      this.down[e.code] = true;
      SFX.init();
    });
    window.addEventListener('keyup', e => { this.down[e.code] = false; });
    window.addEventListener('blur', () => { this.down = {}; });
  },
  consume(code) { const p = this.pressed[code]; this.pressed[code] = false; return !!p; },
  endFrame() { this.pressed = {}; }
};
const KEYS = {
  builder: { left: 'KeyA', right: 'KeyD', jump: 'KeyW', power: 'KeyS' },
  breaker: { left: 'ArrowLeft', right: 'ArrowRight', jump: 'ArrowUp', power: 'ArrowDown' }
};

// ---------- Room ----------
class Room {
  constructor(index, onClear, opts = {}) {
    this.index = index;
    this.def = LEVELS[index];
    this.onClear = onClear;
    this.opts = opts;
    this.grav = CONFIG.gravity * (opts.gravityMult || 1);
    this.life = this.def.lifetime || CONFIG.builder.lifetime;
    this.grid = this.def.map.map(r => (opts.mirror ? r.split('').reverse() : r.split('')));
    this.crates = []; this.platforms = []; this.particles = []; this.texts = [];
    this.pads = []; this.gates = []; this.spikes = []; this.door = null;
    this.spawns = {};
    for (let r = 0; r < CONFIG.rows; r++) for (let c = 0; c < CONFIG.cols; c++) {
      const ch = this.grid[r][c];
      if (ch === 'C') { this.crates.push(new Crate(c * T + 1, r * T)); this.grid[r][c] = '.'; }
      else if (ch === '1' || ch === '2') { this.spawns[ch] = { x: c * T + (T - CONFIG.playerW) / 2, y: r * T + T - CONFIG.playerH }; this.grid[r][c] = '.'; }
      else if (ch === 'p' || ch === 'q') { this.pads.push({ c, r, ch, on: false, x: c * T, y: r * T + T - 8, w: T, h: 8 }); this.grid[r][c] = '.'; }
      else if (ch === 'g' || ch === 'h') { this.gates.push({ c, r, ch, open: false, anim: 0 }); }
      else if (ch === '^') { this.spikes.push({ c, r }); }
      else if (ch === 'D') { this.door = { c, r, x: c * T - 8, y: (r - 1) * T, w: T + 16, h: 2 * T }; this.grid[r][c] = '.'; }
    }
    this.channels = { p: false, q: false };
    this.builder = new Player('builder', this.spawns['1'], opts.swap);
    this.breaker = new Player('breaker', this.spawns['2'], opts.swap);
    this.cos = opts.cosmetics || {};
    this.players = [this.builder, this.breaker];
    this.charges = this.def.charges;
    this.time = 0; this.started = false; this.cleared = false;
    this.doorTimer = 0; this.shake = 0;
    this.stats = { deaths: { builder: 0, breaker: 0 }, platforms: 0, smashes: 0, pushes: 0, fizzles: 0 };
    this.hintAlpha = 1;
  }
  tileAt(c, r) {
    if (c < 0 || c >= CONFIG.cols || r < 0) return '#';
    if (r >= CONFIG.rows) return '.';
    return this.grid[r][c];
  }
  isSolidTile(c, r, who) {
    const ch = this.tileAt(c, r);
    if (SOLID_CH[ch]) return true;
    if (ch === 'b') return who !== 'builder';
    if (ch === 'k') return who !== 'breaker';
    if (ch === 'g' || ch === 'h') { const g = this.gates.find(g => g.c === c && g.r === r); return g && !g.open; }
    return false;
  }
  // Solid rectangles touching an area (tiles + closed gates)
  tileRects(x, y, w, h, who) {
    const out = [];
    const c0 = Math.floor(x / T), c1 = Math.floor((x + w - 0.001) / T), r0 = Math.floor(y / T), r1 = Math.floor((y + h - 0.001) / T);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (this.isSolidTile(c, r, who)) out.push({ x: c * T, y: r * T, w: T, h: T });
    return out;
  }
  rectFree(rect, ignore) {
    if (this.tileRects(rect.x, rect.y, rect.w, rect.h, 'crate').length) return false;
    for (const c of this.crates) if (c !== ignore && overlap(rect, c)) return false;
    return true;
  }
  addParticles(x, y, n, color, spread = 200, up = 150) {
    for (let i = 0; i < n; i++) this.particles.push({ x, y, vx: (Math.random() - 0.5) * spread, vy: -Math.random() * up - 30, life: 0.5 + Math.random() * 0.4, t: 0, color, s: 3 + Math.random() * 4 });
  }
  floatText(x, y, text, color = '#fff') { this.texts.push({ x, y, text, color, t: 0 }); }

  update(dt) {
    if (!this.started) {
      for (const k of Object.values(KEYS)) for (const code of Object.values(k)) if (Input.down[code]) this.started = true;
    }
    if (this.started && !this.cleared) this.time += dt;
    if (this.started) this.hintAlpha = Math.max(0.0, this.hintAlpha - dt * 0.05);

    // pads -> channels -> gates
    const bodies = [...this.players.filter(p => p.alive), ...this.crates];
    const prev = { ...this.channels };
    this.channels = { p: false, q: false };
    for (const pad of this.pads) {
      const was = pad.on;
      pad.on = bodies.some(b => b.x + b.w > pad.x + 6 && b.x < pad.x + pad.w - 6 && b.y + b.h >= pad.y && b.y + b.h <= pad.y + pad.h + 2 && b.y < pad.y + pad.h);
      if (pad.on !== was) SFX.pad(pad.on);
      if (pad.on) this.channels[pad.ch] = true;
    }
    for (const g of this.gates) {
      const want = g.ch === 'g' ? this.channels.p : this.channels.q;
      if (want && !g.open) g.open = true;
      else if (!want && g.open) {
        const cell = { x: g.c * T, y: g.r * T, w: T, h: T };
        if (!bodies.some(b => overlap(b, cell))) g.open = false;
      }
      g.anim = clamp(g.anim + (g.open ? dt : -dt) * 6, 0, 1);
    }
    for (const ch of ['p', 'q']) if (prev[ch] !== this.channels[ch] && this.gates.some(g => (g.ch === 'g') === (ch === 'p'))) SFX.gate(this.channels[ch]);

    // platforms
    for (const p of this.platforms) p.t += dt;
    const expired = this.platforms.filter(p => p.t >= this.life);
    if (expired.length) { expired.forEach(p => this.addParticles(p.x + p.w / 2, p.y, 8, '#5ee7ff', 120, 40)); SFX.vanish(); }
    this.platforms = this.platforms.filter(p => p.t < this.life);

    for (const pl of this.players) pl.update(dt, this);
    for (const c of this.crates) c.update(dt, this);

    // particles & texts
    for (const p of this.particles) { p.t += dt; p.vy += 900 * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
    this.particles = this.particles.filter(p => p.t < p.life);
    for (const t of this.texts) t.t += dt;
    this.texts = this.texts.filter(t => t.t < 1.2);
    this.shake = Math.max(0, this.shake - dt * 30);

    // door
    if (!this.cleared && this.door) {
      const inside = this.players.filter(p => p.alive && overlap({ x: p.x + p.w / 2 - 1, y: p.y + p.h / 2, w: 2, h: 2 }, this.door));
      for (const p of this.players) { const now = inside.includes(p); if (now && !p.inDoor) SFX.door(); p.inDoor = now; }
      if (inside.length === 2) { this.doorTimer += dt; if (this.doorTimer >= CONFIG.doorHold) { this.cleared = true; SFX.win(); this.onClear(this); } }
      else this.doorTimer = 0;
    }
  }

  // ---------- Rendering ----------
  draw(ctx, now) {
    ctx.save();
    if (this.shake > 0) ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
    // background
    const bg = ctx.createLinearGradient(0, 0, 0, VH);
    bg.addColorStop(0, '#1b1f3b'); bg.addColorStop(1, '#2d1b3d');
    ctx.fillStyle = bg; ctx.fillRect(-20, -20, VW + 40, VH + 40);
    ctx.strokeStyle = 'rgba(255,255,255,0.035)'; ctx.lineWidth = 1;
    for (let c = 0; c <= CONFIG.cols; c++) { ctx.beginPath(); ctx.moveTo(c * T, 0); ctx.lineTo(c * T, VH); ctx.stroke(); }
    for (let r = 0; r <= CONFIG.rows; r++) { ctx.beginPath(); ctx.moveTo(0, r * T); ctx.lineTo(VW, r * T); ctx.stroke(); }

    // door
    if (this.door) this.drawDoor(ctx, now);
    // tiles
    for (let r = 0; r < CONFIG.rows; r++) for (let c = 0; c < CONFIG.cols; c++) {
      const ch = this.grid[r][c], x = c * T, y = r * T;
      if (ch === '#') this.drawWall(ctx, c, r);
      else if (ch === 'X') this.drawCracked(ctx, x, y, c, r);
      else if (ch === '^') this.drawSpike(ctx, x, y);
      else if (ch === 'b' || ch === 'k') this.drawField(ctx, x, y, ch, now);
    }
    for (const g of this.gates) this.drawGate(ctx, g, now);
    for (const pad of this.pads) this.drawPad(ctx, pad);
    for (const p of this.platforms) this.drawPlatform(ctx, p, now);
    for (const c of this.crates) c.draw(ctx);
    for (const pl of this.players) pl.draw(ctx, now, this);
    for (const p of this.particles) { ctx.globalAlpha = 1 - p.t / p.life; ctx.fillStyle = p.color; ctx.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s); }
    ctx.globalAlpha = 1;
    ctx.font = 'bold 18px system-ui, sans-serif'; ctx.textAlign = 'center';
    for (const t of this.texts) { ctx.globalAlpha = 1 - t.t / 1.2; ctx.fillStyle = t.color; ctx.fillText(t.text, t.x, t.y - t.t * 40); }
    ctx.globalAlpha = 1;
    if (DEBUG) { ctx.fillStyle = '#fff'; ctx.font = '12px monospace'; ctx.textAlign = 'left'; ctx.fillText(`B ${this.builder.x | 0},${this.builder.y | 0} K ${this.breaker.x | 0},${this.breaker.y | 0}`, 8, VH - 8); }
    ctx.restore();
  }
  drawWall(ctx, c, r) {
    const x = c * T, y = r * T;
    ctx.fillStyle = '#3a3f6b'; ctx.fillRect(x, y, T, T);
    const open = (cc, rr) => !SOLID_CH[this.tileAt(cc, rr)] && this.tileAt(cc, rr) !== '#';
    if (r > 0 && open(c, r - 1)) { ctx.fillStyle = '#6c74c9'; ctx.fillRect(x, y, T, 5); }
    ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(x + T - 2, y, 2, T); ctx.fillRect(x, y + T - 2, T, 2);
  }
  drawCracked(ctx, x, y, c, r) {
    ctx.fillStyle = '#8a5a3c'; ctx.fillRect(x + 1, y + 1, T - 2, T - 2);
    ctx.fillStyle = '#a8724c'; ctx.fillRect(x + 1, y + 1, T - 2, 5);
    ctx.strokeStyle = '#3b2212'; ctx.lineWidth = 2; ctx.beginPath();
    const s = (c * 7 + r * 13) % 3;
    ctx.moveTo(x + 8 + s * 4, y + 4); ctx.lineTo(x + 18, y + 18); ctx.lineTo(x + 12 + s * 3, y + 34);
    ctx.moveTo(x + 18, y + 18); ctx.lineTo(x + 32, y + 24 - s * 3);
    ctx.stroke();
  }
  drawField(ctx, x, y, ch, now) {
    const col = ch === 'b' ? '94,231,255' : '255,159,28';
    ctx.fillStyle = `rgba(${col},0.16)`; ctx.fillRect(x, y, T, T);
    ctx.strokeStyle = `rgba(${col},0.7)`; ctx.lineWidth = 2;
    const o = (now * 30) % 10;
    for (let i = -T; i < T; i += 10) { ctx.beginPath(); ctx.moveTo(x + Math.max(0, i + o), y + Math.max(0, -(i + o))); ctx.lineTo(x + Math.min(T, i + o + T), y + Math.min(T, T - (i + o))); ctx.stroke(); }
    ctx.fillStyle = `rgba(${col},0.9)`; ctx.fillRect(x + T / 2 - 1, y, 2, T);
  }
  drawSpike(ctx, x, y) {
    ctx.fillStyle = '#e8e8f0';
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(x + i * 10, y + T); ctx.lineTo(x + i * 10 + 5, y + T * 0.45); ctx.lineTo(x + i * 10 + 10, y + T); ctx.fill(); }
    ctx.fillStyle = '#ff4d6d'; ctx.fillRect(x, y + T - 4, T, 4);
  }
  drawGate(ctx, g, now) {
    const x = g.c * T, y = g.r * T, col = g.ch === 'g' ? '255,214,10' : '186,104,255';
    if (g.anim >= 1) { ctx.fillStyle = `rgba(${col},0.12)`; ctx.fillRect(x + 16, y, 8, T); return; }
    ctx.fillStyle = `rgba(${col},${0.25 * (1 - g.anim)})`; ctx.fillRect(x + 4, y, T - 8, T);
    ctx.strokeStyle = `rgba(${col},${1 - g.anim})`; ctx.lineWidth = 3;
    for (let i = 0; i < 3; i++) { const bx = x + 9 + i * 11; ctx.beginPath(); ctx.moveTo(bx, y); ctx.lineTo(bx, y + T); ctx.stroke(); }
    ctx.fillStyle = `rgba(255,255,255,${0.3 + 0.2 * Math.sin(now * 6 + g.r)})`; ctx.fillRect(x + 4, y + ((now * 60 + g.r * 13) % T), T - 8, 2);
  }
  drawPad(ctx, pad) {
    const col = pad.ch === 'p' ? '#ffd60a' : '#ba68ff';
    ctx.fillStyle = '#222'; ctx.fillRect(pad.x + 2, pad.y + 2, pad.w - 4, 6);
    ctx.fillStyle = col; ctx.globalAlpha = pad.on ? 1 : 0.6;
    ctx.fillRect(pad.x + 4, pad.y + (pad.on ? 4 : 0), pad.w - 8, pad.on ? 4 : 6);
    if (pad.on) { ctx.globalAlpha = 0.25; ctx.fillRect(pad.x, pad.y - 30, pad.w, 30); }
    ctx.globalAlpha = 1;
  }
  drawPlatform(ctx, p, now) {
    const left = this.life - p.t;
    if (left < CONFIG.builder.blinkAt && Math.floor(now * 10) % 2 === 0) ctx.globalAlpha = 0.35;
    ctx.fillStyle = '#5ee7ff'; ctx.fillRect(p.x, p.y, p.w, p.h);
    ctx.fillStyle = '#c8f7ff'; ctx.fillRect(p.x, p.y, p.w, 4);
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(p.x, p.y + p.h - 3, p.w * (left / this.life), 3);
    ctx.globalAlpha = 1;
  }
  drawDoor(ctx, now) {
    const d = this.door, x = d.c * T, y = (d.r - 1) * T;
    ctx.fillStyle = '#12142a'; ctx.fillRect(x, y, T, 2 * T);
    const glow = 0.5 + 0.3 * Math.sin(now * 3);
    ctx.strokeStyle = `rgba(120,255,180,${glow})`; ctx.lineWidth = 4; ctx.strokeRect(x + 2, y + 2, T - 4, 2 * T - 2);
    // two slots light up for each player inside
    ctx.fillStyle = this.builder.inDoor ? '#5ee7ff' : '#333'; ctx.beginPath(); ctx.arc(x + 12, y - 10, 6, 0, 7); ctx.fill();
    ctx.fillStyle = this.breaker.inDoor ? '#ff9f1c' : '#333'; ctx.beginPath(); ctx.arc(x + 28, y - 10, 6, 0, 7); ctx.fill();
  }
}

// ---------- Bodies ----------
// Shared axis-separated mover. opts.oneWay: rects you can land on from above only. opts.solids: extra full-solid rects.
function moveBody(room, b, dx, dy, solids, oneWay, inset = 0) {
  const who = b.kind || 'crate';
  b.hitWall = 0; const wasGround = b.grounded; b.grounded = false; b.hitCeil = false;
  // X
  if (dx) {
    b.x += dx;
    const box = { x: b.x, y: b.y, w: b.w, h: b.h };
    const rs = room.tileRects(box.x, box.y, box.w, box.h, who).concat(solids.filter(s => overlap(box, s)));
    for (const r of rs) {
      if (!overlap({ x: b.x, y: b.y, w: b.w, h: b.h }, r)) continue;
      if (dx > 0) { b.x = r.x - b.w; b.hitWall = 1; } else { b.x = r.x + r.w; b.hitWall = -1; }
    }
  }
  // Y
  const prevBottom = b.y + b.h;
  b.y += dy;
  const vbox = { x: b.x + inset, y: b.y, w: b.w - inset * 2, h: b.h };
  const rs = room.tileRects(vbox.x, vbox.y, vbox.w, vbox.h, who).concat(solids.filter(s => overlap(vbox, s)));
  for (const r of rs) {
    if (!overlap({ x: b.x + inset, y: b.y, w: b.w - inset * 2, h: b.h }, r)) continue;
    if (dy >= 0 && prevBottom <= r.y + 1) { b.y = r.y - b.h; b.grounded = true; }
    else if (dy < 0) { b.y = r.y + r.h; b.hitCeil = true; }
    else if (dy >= 0) { b.y = r.y - b.h; b.grounded = true; }
  }
  if (dy >= 0) for (const r of oneWay) {
    if (b.x + inset < r.x + r.w && b.x + b.w - inset > r.x && prevBottom <= r.y + 1 && b.y + b.h >= r.y) { b.y = r.y - b.h; b.grounded = true; }
  }
  b.justLanded = b.grounded && !wasGround;
}

class Crate {
  constructor(x, y) { this.x = x; this.y = y; this.w = CONFIG.crateSize; this.h = T; this.vy = 0; this.grounded = true; }
  tryPush(room, dx, pusher) {
    const ox = this.x;
    const others = room.crates.filter(c => c !== this);
    const target = { x: this.x + dx, y: this.y, w: this.w, h: this.h };
    // the other player standing in the way blocks the crate
    if (room.players.some(p => p !== pusher && p.alive && overlap(target, { x: p.x, y: p.y + 4, w: p.w, h: p.h - 8 }))) return 0;
    if (room.tileRects(target.x, target.y, target.w, target.h, 'crate').length) {
      // small ledge (a platform placed a bit low)? step up onto it
      if (this.grounded) for (let up = 4; up <= 20; up += 4) {
        const t2 = { x: target.x, y: target.y - up, w: this.w, h: this.h };
        if (!room.tileRects(t2.x, t2.y, t2.w, t2.h, 'crate').length && !others.some(o => overlap(t2, o))) { this.x = t2.x; this.y = t2.y; return this.x - ox; }
      }
      // slide flush against the wall
      moveBody(room, this, dx, 0, others, []);
      this.grounded = true;
    } else if (others.some(o => overlap(target, o))) return 0;
    else this.x += dx;
    return this.x - ox;
  }
  update(dt, room) {
    this.vy = Math.min(this.vy + room.grav * dt, CONFIG.maxFall);
    const others = room.crates.filter(c => c !== this);
    const oneWay = room.platforms.concat(room.players.filter(p => p.alive).map(p => ({ x: p.x, y: p.y, w: p.w, h: p.h })));
    const wasGround = this.grounded;
    moveBody(room, this, 0, this.vy * dt, others, oneWay, 8);
    if (this.grounded) { if (!wasGround && this.vy > 300) { SFX.land(); room.addParticles(this.x + this.w / 2, this.y + this.h, 6, '#c08552', 120, 60); } this.vy = 0; }
    else {
      // snap into the grid column when falling so crates drop cleanly into 1-wide pits
      const col = Math.round((this.x - 1) / T), tx = col * T + 1;
      if (tx !== this.x && room.rectFree({ x: tx, y: this.y, w: this.w, h: this.h }, this)) this.x += clamp(tx - this.x, -6, 6);
    }
    if (this.y > VH + 100) this.y = VH + 100;
  }
  draw(ctx) {
    const { x, y, w, h } = this;
    ctx.fillStyle = '#b5793f'; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#6b4220'; ctx.lineWidth = 3; ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
    ctx.beginPath(); ctx.moveTo(x + 3, y + 3); ctx.lineTo(x + w - 3, y + h - 3); ctx.moveTo(x + w - 3, y + 3); ctx.lineTo(x + 3, y + h - 3); ctx.stroke();
  }
}

class Player {
  constructor(kind, spawn, swap) {
    this.kind = kind; this.spawn = spawn; this.keys = KEYS[swap ? (kind === 'builder' ? 'breaker' : 'builder') : kind];
    this.label = this.keys === KEYS.builder ? 'P1' : 'P2';
    this.w = CONFIG.playerW; this.h = CONFIG.playerH;
    this.color = kind === 'builder' ? '#5ee7ff' : '#ff9f1c';
    this.reset();
  }
  reset() {
    this.x = this.spawn.x; this.y = this.spawn.y; this.vx = 0; this.vy = 0; this.lastGroundY = this.y + this.h;
    this.facing = this.kind === 'builder' ? 1 : 1; this.grounded = false; this.alive = true; this.deadT = 0;
    this.coyote = 0; this.buffer = 0; this.cool = 0; this.pushing = false; this.pendingBuild = false; this.squash = 0; this.punchT = 0; this.inDoor = false;
  }
  partner(room) { return this === room.builder ? room.breaker : room.builder; }
  die(room, cause) {
    if (!this.alive) return;
    this.alive = false; this.deadT = 0;
    room.stats.deaths[this.kind]++;
    room.addParticles(this.x + this.w / 2, this.y + this.h / 2, 24, this.color, 400, 300);
    room.shake = 8; SFX.death();
    Analytics.log('death', { room: room.index + 1, who: this.kind, cause, x: Math.round(this.x), y: Math.round(this.y), t: +room.time.toFixed(2) });
  }
  update(dt, room) {
    if (!this.alive) {
      this.deadT += dt;
      if (this.deadT >= CONFIG.respawnDelay) { this.reset(); room.addParticles(this.x + this.w / 2, this.y + this.h / 2, 12, this.color, 150, 100); }
      return;
    }
    const k = this.keys, ctl = !room.cleared;
    const dir = ctl ? (Input.down[k.right] ? 1 : 0) - (Input.down[k.left] ? 1 : 0) : 0;
    if (dir) this.facing = dir;
    let maxV = CONFIG.moveSpeed * (this.pushing ? CONFIG.breaker.pushSpeedMult : 1);
    const acc = this.grounded ? CONFIG.accelGround : CONFIG.accelAir;
    const target = dir * maxV;
    if (this.vx < target) this.vx = Math.min(target, this.vx + acc * dt);
    else if (this.vx > target) this.vx = Math.max(target, this.vx - acc * dt);

    // jump
    this.coyote = this.grounded ? CONFIG.coyoteTime : this.coyote - dt;
    if (ctl && Input.consume(k.jump)) this.buffer = CONFIG.jumpBuffer; else this.buffer -= dt;
    if (this.buffer > 0 && this.coyote > 0) { this.vy = -CONFIG.jumpVel; this.coyote = 0; this.buffer = 0; this.squash = -0.25; SFX.jump(this.kind === 'builder'); }
    if (!Input.down[k.jump] && this.vy < 0) this.vy *= Math.pow(CONFIG.jumpCut, dt * 20);
    this.vy = Math.min(this.vy + room.grav * dt, CONFIG.maxFall);

    // power
    this.cool -= dt; this.punchT = Math.max(0, this.punchT - dt);
    if (ctl && Input.consume(k.power)) {
      if (this.kind === 'builder') { if (this.cool > 0 && !this.grounded) this.pendingBuild = true; else if (this.cool <= 0) this.build(room); }
      else if (this.cool <= 0) this.smash(room);
    }

    if (this.pendingBuild) { if (this.grounded || !this.alive) this.pendingBuild = false; else if (this.vy >= 0 && this.cool <= 0) this.build(room, true); }
    // movement & collision
    const other = this.partner(room);
    const oneWay = room.platforms.slice();
    if (other.alive) oneWay.push({ x: other.x, y: other.y, w: other.w, h: other.h });
    const dx = this.vx * dt;
    this.pushing = false;
    if (this.kind === 'breaker' && dx !== 0) {
      // push crates that we're about to walk into (same vertical band)
      const probe = { x: this.x + dx, y: this.y + 2, w: this.w, h: this.h - 4 };
      for (const c of room.crates) {
        if (!overlap(probe, c)) continue;
        if (c.y >= this.y + this.h - 6) continue; // standing on it
        const need = dx > 0 ? (this.x + this.w + dx) - c.x : (this.x + dx) - (c.x + c.w);
        const moved = c.tryPush(room, need, this);
        if (moved !== 0) { this.pushing = true; room.stats.pushes++; if (Math.random() < 0.15) SFX.push(); }
      }
    }
    moveBody(room, this, dx, this.vy * dt, room.crates, oneWay);
    if (this.hitWall) this.vx = 0;
    if (this.grounded) { if (this.justLanded && this.vy > 200) { this.squash = 0.25; SFX.land(); } this.vy = 0; this.lastGroundY = this.y + this.h; }
    if (this.hitCeil) this.vy = 0;
    this.squash *= Math.pow(0.001, dt);

    // hazards
    for (const s of room.spikes) {
      if (overlap(this, { x: s.c * T + 4, y: s.r * T + T * 0.45, w: T - 8, h: T * 0.55 })) { this.die(room, 'spikes'); return; }
    }
    if (this.y > VH + 20) { this.die(room, 'fall'); return; }
  }
  build(room, force) {
    const B = CONFIG.builder;
    if (this.grounded) { room.floatText(this.x + this.w / 2, this.y - 6, 'Jump first!', '#5ee7ff'); SFX.fizzle(); room.stats.fizzles++; this.cool = 0.15; return; }
    // pressed while still rising: place it at the top of the jump
    if (this.vy < 0 && !force) { this.pendingBuild = true; return; }
    this.pendingBuild = false;
    if (room.charges <= 0) { room.floatText(this.x + this.w / 2, this.y - 6, 'No blocks left (R = retry)', '#ff6b6b'); SFX.fizzle(); room.stats.fizzles++; this.cool = 0.3; return; }
    const pw = B.widthTiles * T, feet = this.y + this.h;
    // just walked off a ledge (or dropping back to it)? build level with the ground you left
    let top = (feet > this.lastGroundY && feet - this.lastGroundY <= 24) ? this.lastGroundY : Math.ceil(feet / B.snap) * B.snap;
    const cx = Math.round((this.x + this.w / 2) / B.snap) * B.snap;
    const other = this.partner(room);
    let placed = null;
    for (const n of B.nudges) {
      const r = { x: cx - pw / 2 + n, y: top, w: pw, h: B.thickness };
      if (r.x < 0 || r.x + r.w > VW) continue;
      if (!room.rectFree(r)) continue;
      if (other.alive && overlap(r, other)) continue;
      if (room.platforms.some(p => overlap(r, p))) continue;
      if (this.x + this.w <= r.x || this.x >= r.x + r.w) continue; // must stay under the builder
      placed = r; break;
    }
    if (!placed) { room.floatText(this.x + this.w / 2, this.y - 6, 'No room!', '#ff6b6b'); SFX.fizzle(); room.stats.fizzles++; this.cool = 0.15; return; }
    placed.t = 0;
    room.platforms.push(placed);
    if (room.platforms.length > B.maxActive) room.platforms.shift();
    room.charges--; room.stats.platforms++;
    this.y = Math.min(this.y, placed.y - this.h); if (this.vy > 0) this.vy = 0;
    this.cool = B.cooldown;
    room.addParticles(placed.x + placed.w / 2, placed.y, 10, '#5ee7ff', 220, 60);
    SFX.place();
  }
  smash(room) {
    const Bk = CONFIG.breaker;
    this.cool = Bk.smashCooldown; this.punchT = 0.18;
    const fx = this.facing > 0 ? this.x + this.w : this.x - Bk.reach;
    const box = { x: fx, y: this.y - T * 0.6, w: Bk.reach, h: this.h + T * 0.6 - 4 };
    const hits = [];
    const c0 = Math.floor(box.x / T), c1 = Math.floor((box.x + box.w - 0.01) / T), r0 = Math.floor(box.y / T), r1 = Math.floor((box.y + box.h - 0.01) / T);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (room.tileAt(c, r) === 'X') hits.push([c, r]);
    if (!hits.length && this.grounded) {
      const r = Math.floor((this.y + this.h + 1) / T);
      for (const xx of [this.x + 1, this.x + this.w / 2, this.x + this.w - 1]) { const c = Math.floor(xx / T); if (room.tileAt(c, r) === 'X' && !hits.some(h => h[0] === c && h[1] === r)) hits.push([c, r]); }
    }
    if (!hits.length) { SFX.whiff(); return; }
    for (const [c, r] of hits) {
      room.grid[r][c] = '.';
      room.addParticles(c * T + T / 2, r * T + T / 2, 14, '#a8724c', 380, 260);
    }
    room.stats.smashes += hits.length; room.shake = 10; SFX.smash();
  }
  draw(ctx, now, room) {
    if (!this.alive) return;
    const sq = this.squash, w = this.w * (1 + sq * 0.6), h = this.h * (1 - sq * 0.6);
    const x = this.x + this.w / 2 - w / 2, y = this.y + this.h - h;
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(this.x + this.w / 2, this.y + this.h + 1, this.w / 2, 3, 0, 0, 7); ctx.fill();
    ctx.fillStyle = this.color;
    roundRect(ctx, x, y, w, h, 8); ctx.fill();
    // face
    const ex = x + w / 2 + this.facing * 5;
    ctx.fillStyle = '#fff'; ctx.fillRect(ex - 8, y + 10, 6, 8); ctx.fillRect(ex + 2, y + 10, 6, 8);
    ctx.fillStyle = '#111'; ctx.fillRect(ex - 6 + this.facing * 2, y + 12, 3, 5); ctx.fillRect(ex + 4 + this.facing * 2, y + 12, 3, 5);
    if (this.kind === 'builder') {
      // hard hat
      ctx.fillStyle = '#ffd60a'; ctx.beginPath(); ctx.ellipse(x + w / 2, y + 3, w / 2 + 3, 7, 0, Math.PI, 0); ctx.fill(); ctx.fillRect(x - 3, y + 2, w + 6, 3);
    } else {
      // headband + big fist
      ctx.fillStyle = '#d62828'; ctx.fillRect(x, y + 5, w, 4);
      const px = this.punchT > 0 ? 14 : 4;
      ctx.fillStyle = '#ffbf69'; ctx.beginPath(); ctx.arc(x + w / 2 + this.facing * (w / 2 + px - 4), y + h * 0.62, 8, 0, 7); ctx.fill();
      ctx.strokeStyle = '#7a4a12'; ctx.lineWidth = 2; ctx.stroke();
    }
    const cos = room.cos;
    if (cos.shades) { ctx.fillStyle = '#111'; ctx.fillRect(ex - 10, y + 10, 20, 6); ctx.fillRect(ex - 10, y + 10, 20, 2); }
    if (cos.gold) { ctx.strokeStyle = `rgba(255,214,10,${0.6 + 0.4 * Math.sin(now * 5)})`; ctx.lineWidth = 2; roundRect(ctx, x - 1, y - 1, w + 2, h + 2, 9); ctx.stroke(); }
    if (cos.crown) {
      const cy = y - (this.kind === 'builder' ? 8 : 2), cx = x + w / 2;
      ctx.fillStyle = '#ffd60a'; ctx.beginPath(); ctx.moveTo(cx - 9, cy); ctx.lineTo(cx - 9, cy - 8); ctx.lineTo(cx - 4, cy - 4); ctx.lineTo(cx, cy - 10); ctx.lineTo(cx + 4, cy - 4); ctx.lineTo(cx + 9, cy - 8); ctx.lineTo(cx + 9, cy); ctx.fill();
    }
    if (cos.trail && Math.abs(this.vx) > 60 && Math.random() < 0.5) room.particles.push({ x: this.x + this.w / 2 - this.facing * 12, y: this.y + this.h - 6 - Math.random() * 20, vx: 0, vy: 0, life: 0.35, t: 0, color: cos.gold ? '#ffd60a' : this.color, s: 4 });
    // label
    ctx.font = 'bold 11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = this.color;
    ctx.fillText(this.label, this.x + this.w / 2, y - (cos.crown ? 22 : this.kind === 'builder' ? 10 : 4));
  }
}
function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
