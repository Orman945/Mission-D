// Split Powers: screens, saves, scoring, analytics, game loop.
'use strict';

// ---------- Save ----------
const Save = {
  data: null,
  load() {
    try { this.data = JSON.parse(localStorage.getItem(CONFIG.storageKey)) || null; } catch (e) { this.data = null; }
    if (!this.data) this.data = { teams: {}, current: null, muted: false, seenHowTo: false };
    SFX.setMuted(!!this.data.muted);
  },
  write() { try { localStorage.setItem(CONFIG.storageKey, JSON.stringify(this.data)); } catch (e) { } },
  team() { return this.data.teams[this.data.current]; },
  ensureTeam(name) {
    if (!this.data.teams[name]) this.data.teams[name] = { name, rooms: {}, created: Date.now(), sessions: 0, lastPlayed: 0 };
    this.data.current = name; this.write();
    return this.data.teams[name];
  }
};

// ---------- Analytics (playtest log, stays on this computer) ----------
const Analytics = {
  key: CONFIG.storageKey + '.log',
  log(type, data = {}) {
    let arr; try { arr = JSON.parse(localStorage.getItem(this.key)) || []; } catch (e) { arr = []; }
    arr.push({ type, ts: new Date().toISOString(), team: Save.data && Save.data.current, v: CONFIG.version, ...data });
    if (arr.length > CONFIG.analyticsCap) arr = arr.slice(-CONFIG.analyticsCap);
    try { localStorage.setItem(this.key, JSON.stringify(arr)); } catch (e) { }
  },
  export() {
    const blob = new Blob([JSON.stringify({ game: 'Split Powers', version: CONFIG.version, exported: new Date().toISOString(), save: Save.data, events: JSON.parse(localStorage.getItem(this.key) || '[]') }, null, 1)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `split-powers-log-${Date.now()}.json`; a.click();
  }
};

// ---------- Scoring ----------
function starsFor(def, time) { return time <= def.gold ? 3 : time <= def.silver ? 2 : 1; }
function fmt(t) { if (t == null) return '--'; const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s.toFixed(1).padStart(4, '0')}`; }
function teamTotals(team) {
  let stars = 0, score = 0, cleared = 0, time = 0;
  LEVELS.forEach((d, i) => { const r = team.rooms[i]; if (r) { stars += r.stars; cleared++; time += r.best; score += r.stars * CONFIG.starPoints + Math.max(0, Math.round((d.silver - r.best) * 10)); } });
  return { stars, score, cleared, time };
}
function rankFor(stars) { let t = CONFIG.ranks[0][1]; for (const [n, name] of CONFIG.ranks) if (stars >= n) t = name; return t; }
function unlocked(team, i) { return DEBUG || i === 0 || !!team.rooms[i - 1]; }
function nextGoal(team) {
  for (let i = 0; i < LEVELS.length; i++) if (!team.rooms[i]) return { i, text: `Clear room ${i + 1}: ${LEVELS[i].name}` };
  for (let i = 0; i < LEVELS.length; i++) { const r = team.rooms[i]; if (r.stars < 3) return { i, text: `Get ${r.stars + 1}★ in room ${i + 1} (beat ${fmt(r.stars === 1 ? LEVELS[i].silver : LEVELS[i].gold)})` }; }
  return { i: 0, text: 'Perfect Sync! Shave your best times.' };
}

// ---------- Screens ----------
const $ = s => document.querySelector(s);
const UI = {
  show(id) { document.querySelectorAll('.screen').forEach(e => e.classList.toggle('hidden', e.id !== id)); Game.screen = id; },
  hideAll() { document.querySelectorAll('.screen').forEach(e => e.classList.add('hidden')); },
  teams() {
    const list = $('#team-list'); list.innerHTML = '';
    const teams = Object.values(Save.data.teams).sort((a, b) => b.lastPlayed - a.lastPlayed);
    teams.forEach(t => {
      const tt = teamTotals(t);
      const b = document.createElement('button'); b.className = 'team-btn';
      b.innerHTML = `<b>${esc(t.name)}</b><span>${tt.stars}★ · ${rankFor(tt.stars)}</span>`;
      b.onclick = () => { SFX.click(); Game.pickTeam(t.name); };
      list.appendChild(b);
    });
    $('#team-list-wrap').classList.toggle('hidden', !teams.length);
    this.show('teams'); setTimeout(() => $('#team-name').focus(), 50);
  },
  levels() {
    const team = Save.team(), tt = teamTotals(team);
    $('#lv-team').textContent = team.name;
    $('#lv-rank').textContent = rankFor(tt.stars);
    $('#lv-stars').textContent = `${tt.stars} / ${LEVELS.length * 3}★`;
    $('#lv-score').textContent = tt.score.toLocaleString();
    const goal = nextGoal(team); $('#lv-goal').textContent = goal.text;
    const grid = $('#level-grid'); grid.innerHTML = '';
    LEVELS.forEach((d, i) => {
      const r = team.rooms[i], open = unlocked(team, i);
      const b = document.createElement('button'); b.className = 'lv' + (open ? '' : ' locked') + (goal.i === i ? ' goal' : '');
      b.innerHTML = `<div class="lv-n">${i + 1}</div><div class="lv-name">${open ? esc(d.name) : '🔒'}</div><div class="lv-stars">${[0, 1, 2].map(k => `<span class="${r && r.stars > k ? 'on' : ''}">★</span>`).join('')}</div><div class="lv-best">${r ? fmt(r.best) : open ? 'new' : ''}</div>`;
      if (open) b.onclick = () => { SFX.click(); Game.start(i); };
      grid.appendChild(b);
    });
    // Hall of teams
    const hall = $('#hall'); hall.innerHTML = '';
    Object.values(Save.data.teams).map(t => ({ t, tt: teamTotals(t) })).sort((a, b) => b.tt.score - a.tt.score).slice(0, 6).forEach(({ t, tt }, k) => {
      const li = document.createElement('li'); if (t.name === team.name) li.className = 'me';
      li.innerHTML = `<span>${k + 1}. ${esc(t.name)}</span><span>${tt.stars}★ · ${tt.score.toLocaleString()}</span>`; hall.appendChild(li);
    });
    $('#mute-btn').textContent = SFX.muted ? '🔇 Sound off' : '🔊 Sound on';
    this.show('levels');
  },
  clear(room, result) {
    const d = room.def;
    $('#cl-title').textContent = room.index === LEVELS.length - 1 ? 'You beat the Grand Finale!' : `Room ${room.index + 1} cleared!`;
    $('#cl-time').textContent = fmt(room.time);
    $('#cl-best').textContent = result.newBest ? 'New team best!' : `Team best ${fmt(result.best)}`;
    $('#cl-targets').innerHTML = `★★ under ${fmt(d.silver)} · ★★★ under ${fmt(d.gold)}`;
    const st = $('#cl-stars'); st.innerHTML = [0, 1, 2].map(() => '<span>★</span>').join('');
    [...st.children].forEach((s, k) => { if (k < result.stars) setTimeout(() => { s.classList.add('on'); SFX.star(k); }, 350 + k * 300); });
    const deaths = room.stats.deaths.builder + room.stats.deaths.breaker;
    $('#cl-stats').textContent = `Blocks used ${room.stats.platforms} · Walls smashed ${room.stats.smashes} · Oops ${deaths}`;
    const tt = teamTotals(Save.team());
    $('#cl-total').textContent = `Team: ${tt.stars}★ · ${rankFor(tt.stars)} · Score ${tt.score.toLocaleString()}`;
    $('#cl-next').classList.toggle('hidden', room.index >= LEVELS.length - 1);
    $('#cl-retry').textContent = result.stars === 3 ? 'Beat your time (R)' : `Go for ${result.stars + 1}★ (R)`;
    this.show('clear');
  },
  howto(back) { this.howBack = back; this.show('howto'); }
};
function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

// ---------- Game ----------
const Game = {
  screen: 'title', room: null, paused: false,
  init() {
    Save.load(); Input.init();
    this.canvas = $('#game'); this.ctx = this.canvas.getContext('2d');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = VW * dpr; this.canvas.height = VH * dpr; this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.fit(); window.addEventListener('resize', () => this.fit());
    // buttons
    $('#play-btn').onclick = () => { SFX.init(); SFX.click(); UI.teams(); };
    $('#team-form').onsubmit = e => { e.preventDefault(); const n = $('#team-name').value.trim().slice(0, 18); if (n) { SFX.init(); this.pickTeam(n); } };
    $('#switch-team').onclick = () => UI.teams();
    $('#howto-btn').onclick = () => UI.howto('levels');
    $('#howto-ok').onclick = () => { Save.data.seenHowTo = true; Save.write(); if (UI.howBack === 'play') this.resume(); else UI.levels(); };
    $('#export-btn').onclick = () => Analytics.export();
    $('#mute-btn').onclick = () => { Save.data.muted = !SFX.muted; SFX.setMuted(Save.data.muted); Save.write(); UI.levels(); };
    $('#cl-next').onclick = () => this.start(this.room.index + 1);
    $('#cl-retry').onclick = () => this.start(this.room.index);
    $('#cl-levels').onclick = () => UI.levels();
    $('#pa-resume').onclick = () => this.resume();
    $('#pa-restart').onclick = () => this.restart('pause_menu');
    $('#pa-levels').onclick = () => { this.quit(); UI.levels(); };
    UI.show('title');
    Analytics.log('session_start', { ua: navigator.userAgent.slice(0, 120), w: innerWidth, h: innerHeight });
    let last = performance.now(), acc = 0; const STEP = 1 / 120;
    const loop = now => {
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      this.handleKeys();
      if (this.room && this.screen === 'play' && !this.paused) {
        acc += dt;
        while (acc >= STEP) { this.room.update(STEP); acc -= STEP; Input.pressed = {}; }
      } else acc = 0;
      this.draw(now / 1000);
      if (!(this.room && this.screen === 'play' && !this.paused)) Input.endFrame();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  },
  fit() {
    const s = Math.min(innerWidth / VW, innerHeight / VH);
    $('#stage').style.transform = `translate(-50%,-50%) scale(${s})`;
    $('#too-small').classList.toggle('hidden', innerWidth >= 900);
  },
  pickTeam(name) {
    const t = Save.ensureTeam(name); t.sessions++; t.lastPlayed = Date.now(); Save.write();
    Analytics.log('team_pick', { sessions: t.sessions });
    if (!Save.data.seenHowTo) UI.howto('levels'); else UI.levels();
  },
  start(i) {
    if (i >= LEVELS.length) { UI.levels(); return; }
    this.room = new Room(i, room => this.onClear(room));
    this.paused = false; this.restarts = this.restarts && this.lastRoom === i ? this.restarts : 0; this.lastRoom = i;
    Analytics.log('room_start', { room: i + 1 });
    UI.hideAll(); this.screen = 'play';
  },
  restart(reason) {
    if (!this.room) return;
    const r = this.room;
    Analytics.log('room_restart', { room: r.index + 1, reason, t: +r.time.toFixed(2), deaths: r.stats.deaths, platforms: r.stats.platforms, smashes: r.stats.smashes, charges_left: r.charges });
    this.restarts = (this.restarts || 0) + 1;
    this.start(r.index);
  },
  quit() {
    if (this.room && !this.room.cleared) Analytics.log('room_quit', { room: this.room.index + 1, t: +this.room.time.toFixed(2), deaths: this.room.stats.deaths });
    this.room = null; this.paused = false;
  },
  resume() { this.paused = false; UI.hideAll(); this.screen = 'play'; },
  onClear(room) {
    const team = Save.team(), i = room.index, prev = team.rooms[i];
    const stars = starsFor(room.def, room.time);
    const best = prev ? Math.min(prev.best, room.time) : room.time;
    const newBest = !prev || room.time < prev.best;
    team.rooms[i] = { stars: Math.max(stars, prev ? prev.stars : 0), best, clears: (prev ? prev.clears : 0) + 1 };
    team.lastPlayed = Date.now(); Save.write();
    Analytics.log('room_clear', { room: i + 1, t: +room.time.toFixed(2), stars, newBest, deaths: room.stats.deaths, platforms: room.stats.platforms, smashes: room.stats.smashes, fizzles: room.stats.fizzles, charges_left: room.charges, restarts: this.restarts || 0 });
    this.restarts = 0;
    setTimeout(() => { if (this.room === room) UI.clear(room, { stars, best, newBest }); }, 700);
  },
  handleKeys() {
    const c = k => Input.consume(k);
    if (this.screen === 'title') { if (c('Enter') || c('Space')) { SFX.click(); UI.teams(); } }
    else if (this.screen === 'play' && this.room) {
      if (c('Escape') || c('KeyP')) { this.paused = true; UI.show('pause'); }
      else if (c('KeyR')) this.restart('key_r');
      else if (c('KeyM')) { Save.data.muted = !SFX.muted; SFX.setMuted(Save.data.muted); Save.write(); }
      else if (DEBUG && c('KeyN') && !this.room.cleared) { this.room.cleared = true; this.onClear(this.room); }
    } else if (this.screen === 'pause') {
      if (c('Escape') || c('KeyP')) this.resume(); else if (c('KeyR')) this.restart('key_r');
    } else if (this.screen === 'clear') {
      if (c('Enter') && this.room.index < LEVELS.length - 1) this.start(this.room.index + 1);
      else if (c('KeyR')) this.start(this.room.index);
      else if (c('Escape')) UI.levels();
    } else if (this.screen === 'howto') { if (c('Enter')) $('#howto-ok').click(); }
    else if (this.screen === 'levels') { if (c('Enter')) { const g = nextGoal(Save.team()); this.start(g.i); } }
  },
  draw(now) {
    const ctx = this.ctx;
    if (!this.room) { this.drawAttract(ctx, now); return; }
    this.room.draw(ctx, now);
    this.drawHUD(ctx, now);
  },
  drawHUD(ctx, now) {
    const r = this.room, d = r.def;
    ctx.save();
    ctx.fillStyle = 'rgba(10,10,25,0.72)'; ctx.fillRect(0, 0, VW, 40);
    ctx.textBaseline = 'middle'; ctx.font = 'bold 18px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#fff';
    ctx.fillText(`${r.index + 1} · ${d.name}`, 14, 20);
    ctx.textAlign = 'center'; ctx.font = 'bold 22px ui-monospace, monospace';
    const s = starsFor(d, r.time);
    ctx.fillStyle = s === 3 ? '#ffd60a' : s === 2 ? '#e0e0e0' : '#ff9f9f';
    ctx.fillText(r.started ? fmt(r.time) : 'Move to start', VW / 2, 20);
    ctx.font = '13px system-ui, sans-serif'; ctx.fillStyle = '#aab';
    ctx.fillText(`★★★ ${fmt(d.gold)}   ★★ ${fmt(d.silver)}`, VW / 2 + 200, 20);
    ctx.textAlign = 'right'; ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillStyle = '#5ee7ff'; ctx.fillText(d.charges ? `P1 blocks: ${r.charges}` : 'P1 blocks: -', VW - 180, 20);
    ctx.fillStyle = '#aab'; ctx.fillText(`R retry · Esc pause`, VW - 14, 20);
    // hint
    if (d.hint && r.hintAlpha > 0.02) {
      ctx.globalAlpha = Math.min(1, r.hintAlpha * 1.5);
      ctx.font = '600 18px system-ui, sans-serif'; ctx.textAlign = 'center';
      const w = ctx.measureText(d.hint).width + 40;
      ctx.fillStyle = 'rgba(10,10,25,0.75)'; roundRect(ctx, VW / 2 - w / 2, 52, w, 36, 10); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillText(d.hint, VW / 2, 71);
      ctx.globalAlpha = 1;
    }
    // waiting at the door
    if (r.door && !r.cleared && (r.builder.inDoor !== r.breaker.inDoor)) {
      const who = r.builder.inDoor ? 'P2' : 'P1';
      ctx.font = 'bold 16px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#78ffb4';
      ctx.fillText(`Waiting for ${who}...`, r.door.c * T + T / 2, (r.door.r - 1) * T - 26);
    }
    if (this.paused) { ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fillRect(0, 0, VW, VH); }
    ctx.restore();
  },
  drawAttract(ctx, now) {
    const bg = ctx.createLinearGradient(0, 0, VW, VH); bg.addColorStop(0, '#1b1f3b'); bg.addColorStop(1, '#3d1b3b');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, VW, VH);
    for (let i = 0; i < 40; i++) {
      const x = (i * 137 + now * 20 * (i % 3 + 1)) % VW, y = (i * 89) % VH;
      ctx.fillStyle = i % 2 ? 'rgba(94,231,255,0.15)' : 'rgba(255,159,28,0.15)'; ctx.fillRect(x, y, 6, 6);
    }
  }
};
window.addEventListener('load', () => Game.init());
