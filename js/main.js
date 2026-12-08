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

// ---------- Scoring, Star Road, Daily ----------
const STAR_ROAD = [
  { at: 3, id: 'daily', icon: '📅', name: 'Daily Challenge', desc: 'A new twist every day. Win it for bonus stars.' },
  { at: 7, id: 'door6', icon: '🚪', name: 'Room 6 opens', desc: 'Double Delivery' },
  { at: 10, id: 'trail', icon: '💨', name: 'Speed trails', desc: 'You leave a trail when you run' },
  { at: 13, id: 'door8', icon: '🚪', name: 'Room 8 opens', desc: 'Weight Watchers' },
  { at: 16, id: 'shades', icon: '😎', name: 'Cool shades', desc: 'For both heroes' },
  { at: 18, id: 'door10', icon: '🔥', name: 'The Gauntlet opens', desc: 'The hardest room' },
  { at: 22, id: 'gold', icon: '✨', name: 'Golden glow', desc: 'Your heroes shine' },
  { at: 26, id: 'crown', icon: '👑', name: 'Crowns', desc: 'Royalty of co-op' },
  { at: 30, id: 'mirror', icon: '🪞', name: 'Mirror World', desc: 'Swap roles! 10 flipped rooms, 30 new stars' }
];
const DAILY_MODS = [
  { id: 'mirror', name: 'Mirror Day', desc: 'The room is flipped left to right', opts: { mirror: true } },
  { id: 'swap', name: 'Seat Swap', desc: 'P1 plays the Breaker, P2 plays the Builder', opts: { swap: true } },
  { id: 'moon', name: 'Moon Day', desc: 'Low gravity: floaty jumps', opts: { gravityMult: 0.8 } },
  { id: 'speed', name: 'Speed Run', desc: 'Beat the ★★ time to win the medal', opts: {}, needSilver: true },
  { id: 'chaos', name: 'Total Chaos', desc: 'Flipped room AND swapped seats', opts: { mirror: true, swap: true } }
];
function starsFor(def, time) { return time <= def.gold ? 3 : time <= def.silver ? 2 : 1; }
function fmt(t) { if (t == null) return '--'; const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s.toFixed(1).padStart(4, '0')}`; }
function worldTotals(rooms) {
  let stars = 0, score = 0, cleared = 0;
  LEVELS.forEach((d, i) => { const r = rooms[i]; if (r) { stars += r.stars; cleared++; score += r.stars * CONFIG.starPoints + Math.max(0, Math.round((d.silver - r.best) * 10)); } });
  return { stars, score, cleared };
}
function teamTotals(team) {
  team.mirror = team.mirror || {}; team.daily = team.daily || { last: '', streak: 0, medals: 0, bonus: 0 };
  const n = worldTotals(team.rooms), m = worldTotals(team.mirror);
  const bonus = team.daily.bonus || 0;
  return { roomStars: n.stars, mirrorStars: m.stars, bonus, stars: n.stars + m.stars + bonus, score: n.score + m.score + bonus * CONFIG.starPoints, cleared: n.cleared };
}
function rankFor(stars) { let t = CONFIG.ranks[0][1]; for (const [n, name] of CONFIG.ranks) if (stars >= n) t = name; return t; }
function hasReward(team, id) { const r = STAR_ROAD.find(r => r.id === id); return DEBUG || teamTotals(team).stars >= r.at; }
function nextReward(stars) { return STAR_ROAD.find(r => r.at > stars); }
function cosmeticsFor(team) { return { trail: hasReward(team, 'trail'), shades: hasReward(team, 'shades'), gold: hasReward(team, 'gold'), crown: hasReward(team, 'crown') }; }
function roomLock(team, i, world) {
  const rooms = world === 'mirror' ? team.mirror : team.rooms;
  if (DEBUG) return null;
  if (i > 0 && !rooms[i - 1]) return 'Clear room ' + i + ' first';
  const need = world === 'mirror' ? 0 : (LEVELS[i].starsNeeded || 0);
  if (need && teamTotals(team).stars < need) return `Needs ${need}★`;
  return null;
}
function nextGoal(team) {
  const tt = teamTotals(team);
  for (let i = 0; i < LEVELS.length; i++) if (!team.rooms[i]) { const lock = roomLock(team, i); return lock && lock.startsWith('Needs') ? { i: -1, text: `Collect ${LEVELS[i].starsNeeded}★ to open room ${i + 1} (you have ${tt.stars}★). Replay rooms for more stars!` } : { i, text: `Clear room ${i + 1}: ${LEVELS[i].name}` }; }
  for (let i = 0; i < LEVELS.length; i++) { const r = team.rooms[i]; if (r.stars < 3) return { i, text: `Get ${r.stars + 1}★ in room ${i + 1} (beat ${fmt(r.stars === 1 ? LEVELS[i].silver : LEVELS[i].gold)})` }; }
  return { i: 0, text: 'All 30 room stars! Conquer Mirror World.' };
}
function dayKey(d = new Date()) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
function hashStr(s) { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
function dailyFor(team, date = new Date()) {
  const key = dayKey(date), h = hashStr('split-powers-' + key);
  const mod = DAILY_MODS[h % DAILY_MODS.length];
  const today = key === dayKey();
  if (today && team.daily.today && team.daily.today.key === key) return { key, mod, room: team.daily.today.room };
  const pool = LEVELS.map((_, i) => i).filter(i => team.rooms[i]);
  const room = pool.length ? pool[(h >>> 8) % pool.length] : 0;
  if (today && pool.length) { team.daily.today = { key, room }; Save.write(); }
  return { key, mod, room };
}
function msToMidnight() { const n = new Date(), m = new Date(n); m.setHours(24, 0, 0, 0); return m - n; }
function fmtDur(ms) { const h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60; return `${h}h ${m}m`; }
function dailyDone(team) { return (team.daily && team.daily.last) === dayKey(); }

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
    Game.room = null; Game.paused = false;
    const team = Save.team(), tt = teamTotals(team), world = Game.world || 'normal';
    $('#lv-team').textContent = team.name;
    $('#lv-rank').textContent = rankFor(tt.stars);
    $('#lv-stars').textContent = `${tt.stars}★`;
    $('#lv-stars-sub').textContent = `${tt.roomStars} rooms${tt.mirrorStars ? ' · ' + tt.mirrorStars + ' mirror' : ''}${tt.bonus ? ' · ' + tt.bonus + ' daily' : ''}`;
    $('#lv-score').textContent = tt.score.toLocaleString();
    $('#lv-streak').textContent = team.daily.streak ? `🔥 ${team.daily.streak}` : '-';
    // star road
    const road = $('#road'); road.innerHTML = '';
    const maxAt = STAR_ROAD[STAR_ROAD.length - 1].at;
    road.insertAdjacentHTML('beforeend', `<div class="road-fill" style="width:${Math.min(100, tt.stars / maxAt * 100)}%"></div>`);
    STAR_ROAD.forEach(r => {
      const got = tt.stars >= r.at;
      road.insertAdjacentHTML('beforeend', `<div class="node ${got ? 'got' : ''}" style="left:${r.at / maxAt * 100}%" title="${esc(r.name)}: ${esc(r.desc)}"><span>${r.icon}</span><b>${r.at}★</b></div>`);
    });
    const nr = nextReward(tt.stars);
    $('#road-next').innerHTML = nr ? `Next reward: <b>${nr.icon} ${esc(nr.name)}</b> at ${nr.at}★ · ${nr.at - tt.stars} to go` : '🏆 Every reward unlocked. Legends!';
    // daily
    const dc = $('#daily');
    if (!hasReward(team, 'daily')) dc.innerHTML = `<span class="dim">📅 Daily Challenge unlocks at 3★</span>`;
    else {
      const d = dailyFor(team);
      if (dailyDone(team)) {
        const tm = dailyFor(team, new Date(Date.now() + msToMidnight() + 60000));
        dc.innerHTML = `✅ Today's medal won! <span class="dim">Tomorrow: <b>${tm.mod.name}</b> · new challenge in ${fmtDur(msToMidnight())}</span>`;
      } else {
        dc.innerHTML = `📅 <b>Today: ${d.mod.name}</b> in room ${d.room + 1} <span class="dim">(${esc(d.mod.desc)}) · win +${team.daily.streak >= 2 ? 2 : 1}★</span> <button id="daily-go" class="small-btn">Play (D)</button>`;
        $('#daily-go').onclick = () => Game.startDaily();
      }
    }
    // tabs
    const mirrorOpen = hasReward(team, 'mirror');
    $('#tab-normal').classList.toggle('on', world === 'normal');
    $('#tab-mirror').classList.toggle('on', world === 'mirror');
    $('#tab-mirror').textContent = mirrorOpen ? `🪞 Mirror World (${tt.mirrorStars}/30★)` : '🪞 Mirror World · 30★';
    $('#tab-mirror').disabled = !mirrorOpen;
    const goal = world === 'mirror' ? { i: LEVELS.findIndex((_, i) => !team.mirror[i]), text: 'Mirror World: roles swapped, rooms flipped.' } : nextGoal(team);
    $('#lv-goal').textContent = goal.text;
    const rooms = world === 'mirror' ? team.mirror : team.rooms;
    const grid = $('#level-grid'); grid.innerHTML = '';
    LEVELS.forEach((d, i) => {
      const r = rooms[i], lock = roomLock(team, i, world);
      const b = document.createElement('button'); b.className = 'lv' + (lock ? ' locked' : '') + (goal.i === i ? ' goal' : '') + (world === 'mirror' ? ' mirror' : '');
      b.innerHTML = `<div class="lv-n">${i + 1}</div><div class="lv-name">${esc(d.name)}</div><div class="lv-stars">${[0, 1, 2].map(k => `<span class="${r && r.stars > k ? 'on' : ''}">★</span>`).join('')}</div><div class="lv-best">${lock ? '🔒 ' + lock : r ? fmt(r.best) : 'new'}</div>`;
      if (!lock) b.onclick = () => { SFX.click(); Game.start(i, world === 'mirror' ? { world: 'mirror' } : {}); };
      grid.appendChild(b);
    });
    // Hall of teams
    const hall = $('#hall'); hall.innerHTML = '';
    Object.values(Save.data.teams).map(t => ({ t, tt: teamTotals(t) })).sort((a, b) => b.tt.score - a.tt.score).slice(0, 5).forEach(({ t, tt }, k) => {
      const li = document.createElement('li'); if (t.name === team.name) li.className = 'me';
      li.innerHTML = `<span>${k + 1}. ${esc(t.name)}</span><span>${tt.stars}★ · ${tt.score.toLocaleString()}</span>`; hall.appendChild(li);
    });
    $('#mute-btn').textContent = SFX.muted ? '🔇 Sound off' : '🔊 Sound on';
    this.show('levels');
  },
  clear(room, result) {
    const d = room.def, team = Save.team(), tt = teamTotals(team);
    const daily = room.opts.daily;
    $('#cl-title').textContent = daily ? (result.medal ? '📅 Daily medal won!' : result.already ? 'Daily cleared again!' : 'So close! Beat the ★★ time') : (room.opts.world === 'mirror' ? '🪞 ' : '') + (room.index === LEVELS.length - 1 ? 'You beat The Gauntlet!' : `Room ${room.index + 1} cleared!`);
    $('#cl-time').textContent = fmt(room.time);
    $('#cl-best').textContent = daily ? (result.medal ? `+${result.bonus}★ bonus · streak 🔥 ${team.daily.streak}` : '') : result.newBest ? 'New team best!' : `Team best ${fmt(result.best)}`;
    $('#cl-targets').innerHTML = `★★ under ${fmt(d.silver)} · ★★★ under ${fmt(d.gold)}`;
    const st = $('#cl-stars'); st.innerHTML = [0, 1, 2].map(() => '<span>★</span>').join(''); st.classList.toggle('hidden', !!daily);
    [...st.children].forEach((s, k) => { if (k < result.stars) setTimeout(() => { s.classList.add('on'); SFX.star(k); }, 350 + k * 300); });
    const deaths = room.stats.deaths.builder + room.stats.deaths.breaker;
    $('#cl-stats').textContent = `Blocks used ${room.stats.platforms} · Walls smashed ${room.stats.smashes} · Oops ${deaths}`;
    // star road progress
    const before = result.starsBefore, after = tt.stars, nr = nextReward(before);
    const prevAt = [...STAR_ROAD].reverse().find(r => r.at <= before);
    const lo = prevAt ? prevAt.at : 0, hi = nr ? nr.at : after;
    $('#cl-road-label').innerHTML = nr ? `${nr.icon} <b>${esc(nr.name)}</b> at ${nr.at}★` : '🏆 All rewards unlocked';
    const bar = $('#cl-road-fill'); bar.style.transition = 'none'; bar.style.width = `${hi > lo ? (before - lo) / (hi - lo) * 100 : 100}%`;
    $('#cl-road-num').textContent = `${before}★`;
    setTimeout(() => { bar.style.transition = 'width 1s ease-out'; bar.style.width = `${hi > lo ? Math.min(1, (after - lo) / (hi - lo)) * 100 : 100}%`; $('#cl-road-num').textContent = `${after}★${after > before ? `  (+${after - before})` : ''}`; }, 1300);
    const unlockedNow = STAR_ROAD.filter(r => r.at > before && r.at <= after);
    const un = $('#cl-unlock');
    un.innerHTML = unlockedNow.map(r => `<div class="unlock">${r.icon} UNLOCKED: <b>${esc(r.name)}</b> <span>${esc(r.desc)}</span></div>`).join('');
    if (unlockedNow.length) setTimeout(() => { SFX.win(); }, 2300);
    // come-back hook
    const back = $('#cl-back');
    if (hasReward(team, 'daily')) {
      if (dailyDone(team)) { const tm = dailyFor(team, new Date(Date.now() + msToMidnight() + 60000)); back.innerHTML = `Tomorrow's Daily: <b>${tm.mod.name}</b> · unlocks in ${fmtDur(msToMidnight())}. Keep your 🔥 ${team.daily.streak}-day streak!`; }
      else { const dd = dailyFor(team); back.innerHTML = `📅 Today's Daily is waiting: <b>${dd.mod.name}</b> in room ${dd.room + 1} (+1★)`; }
    } else back.innerHTML = `Collect 3★ to unlock the Daily Challenge.`;
    $('#cl-total').textContent = `Team ${team.name}: ${tt.stars}★ · ${rankFor(tt.stars)} · Score ${tt.score.toLocaleString()}`;
    const hasNext = !daily && room.index < LEVELS.length - 1 && !roomLock(team, room.index + 1, room.opts.world);
    $('#cl-next').classList.toggle('hidden', !hasNext);
    $('#cl-retry').textContent = daily ? 'Retry (R)' : result.stars === 3 ? 'Beat your time (R)' : `Go for ${result.stars + 1}★ (R)`;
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
    $('#tab-normal').onclick = () => { this.world = 'normal'; UI.levels(); };
    $('#tab-mirror').onclick = () => { this.world = 'mirror'; UI.levels(); };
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
  // opts: { world: 'mirror' } or { daily: true }
  start(i, opts) {
    if (opts === undefined) opts = this.room ? this.room.opts.launch || {} : {};
    if (i >= LEVELS.length) { UI.levels(); return; }
    const team = Save.team();
    const ro = { launch: opts, world: opts.world || 'normal', daily: !!opts.daily, cosmetics: cosmeticsFor(team) };
    if (opts.world === 'mirror') Object.assign(ro, { mirror: true, swap: true });
    if (opts.daily) { const d = dailyFor(team); Object.assign(ro, d.mod.opts, { mod: d.mod }); i = d.room; }
    this.room = new Room(i, room => this.onClear(room), ro);
    this.paused = false; this.restarts = this.restarts && this.lastRoom === i ? this.restarts : 0; this.lastRoom = i;
    Analytics.log('room_start', { room: i + 1, world: ro.world, daily: ro.daily ? ro.mod.id : null });
    UI.hideAll(); this.screen = 'play';
  },
  startDaily() { SFX.click(); this.start(0, { daily: true }); },
  restart(reason) {
    if (!this.room) return;
    const r = this.room;
    Analytics.log('room_restart', { room: r.index + 1, world: r.opts.world, reason, t: +r.time.toFixed(2), deaths: r.stats.deaths, platforms: r.stats.platforms, smashes: r.stats.smashes, charges_left: r.charges });
    this.restarts = (this.restarts || 0) + 1;
    this.start(r.index, r.opts.launch);
  },
  quit() {
    if (this.room && !this.room.cleared) Analytics.log('room_quit', { room: this.room.index + 1, world: this.room.opts.world, t: +this.room.time.toFixed(2), deaths: this.room.stats.deaths });
    this.room = null; this.paused = false;
  },
  resume() { this.paused = false; UI.hideAll(); this.screen = 'play'; },
  onClear(room) {
    const team = Save.team(), i = room.index;
    const starsBefore = teamTotals(team).stars;
    const stars = starsFor(room.def, room.time);
    let result = { stars, starsBefore };
    if (room.opts.daily) {
      const ok = !room.opts.mod.needSilver || room.time <= room.def.silver;
      const already = dailyDone(team);
      if (ok && !already) {
        const yesterday = dayKey(new Date(Date.now() - 86400000));
        team.daily.streak = team.daily.last === yesterday ? team.daily.streak + 1 : 1;
        const bonus = team.daily.streak >= 3 ? 2 : 1;
        team.daily.last = dayKey(); team.daily.medals++; team.daily.bonus += bonus;
        result.medal = true; result.bonus = bonus;
      }
      result.already = already;
      Analytics.log('daily_clear', { room: i + 1, mod: room.opts.mod.id, t: +room.time.toFixed(2), ok, medal: !!result.medal, streak: team.daily.streak, deaths: room.stats.deaths });
    } else {
      const rooms = room.opts.world === 'mirror' ? team.mirror : team.rooms, prev = rooms[i];
      const best = prev ? Math.min(prev.best, room.time) : room.time;
      result.newBest = !prev || room.time < prev.best; result.best = best;
      rooms[i] = { stars: Math.max(stars, prev ? prev.stars : 0), best, clears: (prev ? prev.clears : 0) + 1 };
      Analytics.log('room_clear', { room: i + 1, world: room.opts.world, t: +room.time.toFixed(2), stars, newBest: result.newBest, deaths: room.stats.deaths, platforms: room.stats.platforms, smashes: room.stats.smashes, fizzles: room.stats.fizzles, charges_left: room.charges, restarts: this.restarts || 0 });
    }
    team.lastPlayed = Date.now(); Save.write();
    this.restarts = 0;
    setTimeout(() => { if (this.room === room) UI.clear(room, result); }, 700);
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
      if (c('Enter') && !$('#cl-next').classList.contains('hidden')) this.start(this.room.index + 1);
      else if (c('KeyR')) this.start(this.room.index);
      else if (c('Escape')) UI.levels();
    } else if (this.screen === 'howto') { if (c('Enter')) $('#howto-ok').click(); }
    else if (this.screen === 'levels') {
      if (c('Enter')) { const g = nextGoal(Save.team()); if (g.i >= 0 && this.world !== 'mirror') this.start(g.i, {}); }
      else if (c('KeyD') && $('#daily-go')) this.startDaily();
    }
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
    ctx.fillText(`${r.opts.daily ? '📅 ' + r.opts.mod.name + ' · ' : r.opts.world === 'mirror' ? '🪞 ' : ''}${r.index + 1} · ${d.name}`, 14, 20);
    ctx.textAlign = 'center'; ctx.font = 'bold 22px ui-monospace, monospace';
    const s = starsFor(d, r.time);
    ctx.fillStyle = s === 3 ? '#ffd60a' : s === 2 ? '#e0e0e0' : '#ff9f9f';
    ctx.fillText(r.started ? fmt(r.time) : 'Move to start', VW / 2, 20);
    ctx.font = '13px system-ui, sans-serif'; ctx.fillStyle = '#aab';
    ctx.fillText(`★★★ ${fmt(d.gold)}   ★★ ${fmt(d.silver)}`, VW / 2 + 200, 20);
    ctx.textAlign = 'right'; ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillStyle = '#5ee7ff'; ctx.fillText(d.charges ? `${r.builder.label} blocks: ${r.charges}` : 'No blocks', VW - 180, 20);
    ctx.fillStyle = '#aab'; ctx.fillText(`R retry · Esc pause`, VW - 14, 20);
    // hint
    let hints = [].concat(d.hint || []);
    if (r.opts.daily) hints = [r.opts.mod.desc + (r.opts.swap ? ' (P1 = WASD, P2 = arrows)' : '')];
    else if (r.opts.world === 'mirror' && r.index === 0) hints = ['Mirror World: P1 (WASD) is now the BREAKER, P2 (arrows) is the BUILDER'];
    if (hints.length && r.hintAlpha > 0.02) {
      ctx.globalAlpha = Math.min(1, r.hintAlpha * 1.5);
      ctx.font = '600 17px system-ui, sans-serif'; ctx.textAlign = 'center';
      const w = Math.max(...hints.map(h => ctx.measureText(h).width)) + 40, hh = 14 + hints.length * 24;
      ctx.fillStyle = 'rgba(10,10,25,0.8)'; roundRect(ctx, VW / 2 - w / 2, 50, w, hh, 10); ctx.fill();
      ctx.fillStyle = '#fff'; hints.forEach((h, k) => ctx.fillText(h, VW / 2, 69 + k * 24));
      ctx.globalAlpha = 1;
    }
    // waiting at the door
    if (r.door && !r.cleared && (r.builder.inDoor !== r.breaker.inDoor)) {
      const who = r.builder.inDoor ? r.breaker.label : r.builder.label;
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
