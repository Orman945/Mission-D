// Headless solver harness: runs the real engine in node with scripted inputs.
const fs = require('fs'); const D = __dirname + '/../js/';
global.window = {}; global.location = { search: '' }; global.localStorage = { getItem: () => null, setItem: () => { } };
const src = ['config.js', 'levels.js', 'audio.js', 'game.js'].map(f => fs.readFileSync(D + f, 'utf8')).join('\n') +
  '\nconst Analytics={log(){}}; const Save={data:{}}; module.exports={Room,Input,KEYS,LEVELS,CONFIG};';
const M = new module.constructor(); M._compile(src, 'engine.js'); const { Room, Input, KEYS, LEVELS, CONFIG } = M.exports;
const DT = 1 / 120;
function make(i) {
  const room = new Room(i, () => { }); let t = 0;
  const S = {
    room, B: room.builder, K: room.breaker,
    tick(n = 1) { for (let k = 0; k < n; k++) { room.update(DT); Input.pressed = {}; t += DT; } },
    hold(codes, secs) { codes.forEach(c => Input.down[c] = true); S.tick(Math.round(secs / DT)); codes.forEach(c => Input.down[c] = false); },
    press(code) { Input.pressed[code] = true; Input.down[code] = true; S.tick(1); Input.down[code] = false; },
    k(pl) { return KEYS[pl.kind]; },
    cx(pl) { return pl.x + pl.w / 2; },
    walk(pl, x, tmax = 6) { const k = S.k(pl); for (let n = 0; n < tmax / DT; n++) { const d = x - S.cx(pl); if (Math.abs(d) < 3) break; Input.down[k.right] = d > 0; Input.down[k.left] = d < 0; S.tick(); } Input.down[k.right] = Input.down[k.left] = false; S.tick(20); },
    // jump, optional horizontal dir, place platform when risen `rise` px (builder)
    jump(pl, { dir = 0, hold = 0.35, buildAt = null, buildWhenFalling = false, buildAtLevel = false } = {}) {
      const k = S.k(pl); const y0 = pl.y; Input.pressed[k.jump] = true; Input.down[k.jump] = true;
      if (dir) Input.down[dir > 0 ? k.right : k.left] = true;
      let built = false;
      for (let n = 0; n < 2 / DT; n++) {
        S.tick(); if (n * DT > hold) Input.down[k.jump] = false;
        if (buildAt != null && !built && y0 - pl.y >= buildAt) { S.press(k.power); built = true; }
        if (buildWhenFalling && !built && pl.vy > 0 && n > 5) { S.press(k.power); built = true; }
        if (buildAtLevel && !built && pl.vy > 0 && pl.y >= y0 - 4) { S.press(k.power); built = true; }
        if (n > 5 && pl.grounded) break;
      }
      Input.down[k.jump] = Input.down[k.right] = Input.down[k.left] = false; S.tick(10);
    },
    // walk off the edge in dir and drop a platform right away (level bridge)
    walkOffBuild(pl, dir = 1) { const k = S.k(pl); Input.down[dir > 0 ? k.right : k.left] = true;
      for (let n = 0; n < 4 / DT; n++) { S.tick(); if (!pl.grounded) break; }
      Input.down[dir > 0 ? k.right : k.left] = false; S.press(k.power); pl.vx = 0; S.tick(20); },
    crate(i = 0) { const c = S.room.crates[i]; return c ? `crate${i}(${c.x | 0},${c.y | 0})` : ''; },
    smash(pl) { S.press(S.k(pl).power); S.tick(40); },
    face(pl, dir) { const k = S.k(pl); Input.down[dir > 0 ? k.right : k.left] = true; S.tick(1); Input.down[dir > 0 ? k.right : k.left] = false; pl.vx = 0; S.tick(5); },
    wait(s) { S.tick(Math.round(s / DT)); },
    log(m = '') { console.log(`  [${t.toFixed(2)}s] ${m} B(${S.cx(S.B) | 0},${(S.B.y + S.B.h) | 0}${S.B.alive ? '' : ' DEAD'}) K(${S.cx(S.K) | 0},${(S.K.y + S.K.h) | 0}${S.K.alive ? '' : ' DEAD'}) charges ${room.charges} deaths ${JSON.stringify(room.stats.deaths)} cleared ${room.cleared}`); },
    get t() { return t; }
  };
  return S;
}
module.exports = { make, LEVELS, CONFIG, Input, KEYS };
