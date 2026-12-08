const { make, LEVELS } = require('./sim.js');
const T = 40, col = c => c * T + 20;
const lp = S => S.room.platforms[S.room.platforms.length - 1];
const { KEYS } = require('./sim.js');
// builder runs right (jumping the dip at col 22) while breaker pushes the crate right behind
function run(S) { const { B, K, room } = S; const I = S.room && require('./sim.js').Input;
  const kb = KEYS.builder, kk = KEYS.breaker; I.down[kb.right] = true; I.down[kk.right] = true; let jumped = false;
  for (let n = 0; n < 12 / (1 / 120); n++) { S.tick(); if (!jumped && S.cx(B) > col(21)) { I.pressed[kb.jump] = true; I.down[kb.jump] = true; jumped = true; }
    if (S.cx(B) > col(25)) I.down[kb.right] = false; if (room.crates[0].x > 870) I.down[kk.right] = false; if (!I.down[kb.right] && !I.down[kk.right]) break; }
  I.down[kb.jump] = I.down[kb.right] = I.down[kk.right] = false; S.tick(30); }
function par(S, bGo, kGo) { const I = require('./sim.js').Input; const kb = KEYS.builder, kk = KEYS.breaker;
  for (let n = 0; n < 12 * 120; n++) { I.down[kb.right] = bGo(); I.down[kk.right] = kGo(); if (!I.down[kb.right] && !I.down[kk.right]) break; S.tick(); }
  I.down[kb.right] = I.down[kk.right] = false; S.tick(30); }
const sol = {
  1(S) { const { B, K } = S;
    S.walk(B, col(7)); S.walk(K, col(6)); S.jump(B, { dir: 1, hold: 0.3 }); S.jump(K, { dir: 1, hold: 0.3 }); S.log('step');
    S.walk(B, col(16)); S.walk(K, col(16)); S.jump(B, { buildAt: 10 }); S.log('block ' + JSON.stringify(lp(S))); S.jump(K, {}); S.log('K up');
    S.jump(B, { dir: 1 }); S.jump(K, { dir: 1 }); S.walk(B, col(28)); S.walk(K, col(28)); },
  2(S) { const { B, K } = S;
    S.walk(K, col(6)); S.face(K, 1); S.smash(K); S.log('smash'); S.walk(K, col(14)); S.log(S.crate()); console.log('  gate', S.room.gates[0].open);
    S.walk(K, col(28)); S.walk(B, col(22)); S.jump(B, { dir: 1 }); S.log('B over k'); S.walk(B, col(28)); },
  3(S) { const { B, K } = S;
    S.walk(K, 842 - 14); S.log(S.crate()); S.walk(B, col(20)); S.jump(B, { dir: 1, hold: 0.25 }); S.walk(B, 861); S.log('B on crate');
    S.jump(B, { buildAt: 10 }); S.log('block ' + JSON.stringify(lp(S)));
    S.jump(K, { dir: 1, hold: 0.25 }); S.log('K on crate'); S.walk(K, 845); S.jump(K, {}); S.log('K on block');
    S.jump(B, { dir: 1 }); S.jump(K, { dir: 1 }); S.walk(B, col(28)); S.walk(K, col(28)); },
  4(S) { const { B, K } = S;
    S.walk(B, col(4)); S.jump(B, { buildAt: 10 }); S.jump(B, { buildAt: 10 }); S.walk(B, col(8)); S.log('B up');
    S.walk(K, col(8)); S.face(K, 1); S.smash(K); S.walk(K, col(16)); S.log(S.crate()); console.log('  h', S.room.gates.find(g => g.ch === 'h').open);
    S.walk(B, col(15)); S.log('B on p'); S.walk(K, col(29)); S.walk(B, col(29)); },
  5(S) { const { B, K } = S;
    S.walk(K, 281 - 15); S.walk(B, col(6)); S.jump(B, { dir: 1, hold: 0.3 }); S.walk(B, col(10));
    S.walkOffBuild(B); S.log('p1 ' + JSON.stringify(lp(S))); S.walk(B, lp(S).x + lp(S).w - 16); S.walkOffBuild(B); S.log('p2 ' + JSON.stringify(lp(S)));
    run(S); S.log(S.crate());  console.log('  gate', S.room.gates[0].open); S.walk(K, col(29)); S.walk(B, col(29)); },
  6(S) { const { B, K } = S;
    S.walk(K, col(7)); S.log(S.crate(0));
    S.walk(B, col(15)); S.walk(K, col(15));
    for (let i = 0; i < 3; i++) { S.jump(B, { buildAt: 10 }); S.jump(K, {}); S.log('step'); }
    S.walk(K, 680 - 14 - 2); S.face(K, 1); S.smash(K); S.log('smash'); S.walk(K, col(18)); S.jump(K, { dir: 1, hold: 0.35 }); S.log('behind?');
    S.walk(K, col(15)); S.wait(1); S.log(S.crate(0)); S.wait(5); S.log(S.crate(0)); S.walk(B, col(14)); S.walk(B, col(29)); S.walk(K, col(29)); },
  7(S) { const { B, K } = S;
    S.walk(K, 520 + 38 + 14); S.log(S.crate()); S.jump(K, { dir: -1, hold: 0.2 }); S.log('K crate'); S.jump(K, { dir: -1, hold: 0.25 }); S.log('K P1'); S.jump(K, { dir: -1, hold: 0.3 }); S.log('K P2');
    S.walk(K, 322 + 14); S.face(K, -1); S.smash(K); S.log('freed'); S.walk(B, col(10));
    S.walk(B, col(19)); S.walk(K, col(18)); S.walkOffBuild(B); S.walk(B, lp(S).x + lp(S).w - 16); S.walkOffBuild(B); S.log('bridge');
    S.walk(B, lp(S).x + lp(S).w - 16); S.jump(B, { dir: 1 }); S.walk(K, lp(S).x + lp(S).w - 16); S.jump(K, { dir: 1 }); S.walk(B, col(29)); S.walk(K, col(29)); },
  8(S) { const { B, K } = S;
    S.walk(B, col(8)); S.walk(K, 281 - 15); S.log(S.crate()); S.jump(B, { dir: -1, hold: 0.3 }); S.walk(B, col(6)); S.log('B pad'); S.walk(K, col(14)); S.log(S.crate()); console.log('  gates', S.room.gates.map(g => g.open));
    S.walk(K, col(11)); S.walk(B, col(22)); S.walk(K, col(22)); S.log('both right');
    S.jump(B, { buildAt: 10 }); S.jump(K, {}); S.jump(B, { dir: 1 }); S.jump(K, { dir: 1 }); S.walk(B, col(28)); S.walk(K, col(28)); },
  9(S) { const { B, K } = S;
    S.walk(B, col(5)); S.walk(K, col(4)); S.walkOffBuild(B); S.walk(B, lp(S).x + lp(S).w - 16); S.walkOffBuild(B); S.walk(B, lp(S).x + lp(S).w - 16); S.jump(B, { dir: 1 }); S.log('B island');
    S.walk(K, 480 - 16); S.jump(K, { dir: 1 }); S.log('K island'); S.walk(K, 680 - 14 - 2); S.face(K, 1); S.smash(K); S.log('smash');
    S.walk(B, col(16)); S.walkOffBuild(B); S.walk(B, lp(S).x + lp(S).w - 16); S.walkOffBuild(B); S.walk(B, lp(S).x + lp(S).w - 30); S.log('B p2');
    S.walk(K, lp(S).x + 20); S.log('K follow'); S.jump(B, { buildAt: 10 }); S.log('B up ' + JSON.stringify(lp(S))); S.walk(K, lp(S).x + 40); S.jump(K, {}); S.walk(B, lp(S).x + lp(S).w - 16); S.jump(B, { dir: 1 }); S.walk(K, lp(S).x + lp(S).w - 16); S.jump(K, { dir: 1 }); S.log('ledge');
    S.walk(B, col(28)); S.walk(K, col(28)); },
  10(S) { const { B, K } = S;
    S.walk(K, col(7)); S.face(K, 1); S.smash(K); S.log('smash'); S.walk(K, col(3)); S.walk(B, col(4)); S.jump(B, { dir: 1, hold: 0.3 }); S.walk(B, col(9));
    S.walkOffBuild(B); S.walk(B, lp(S).x + lp(S).w - 16); S.walkOffBuild(B); S.log('bridge'); par(S, () => S.cx(S.B) < col(21), () => S.room.crates[0].x < 801); S.log(S.crate());
    S.jump(B, { dir: -1, hold: 0.3 }); S.walk(B, col(19)); S.log('B on pad'); S.walk(K, 1002 - 15, 8); S.log(S.crate() + ' through gate?'); S.walk(K, col(23)); S.walk(B, col(24)); S.log('swap');
    S.jump(B, { dir: 1, hold: 0.2 }); S.walk(B, 1002 + 19); S.log('B crate'); S.jump(B, { buildAt: 10 }); S.log('block ' + JSON.stringify(lp(S)));
    S.walk(K, col(24)); S.jump(K, { dir: 1, hold: 0.2 }); S.walk(K, 1005); S.jump(K, {}); S.log('K block'); S.jump(B, { dir: 1 }); S.jump(K, { dir: 1 }); S.walk(B, col(28)); S.walk(K, col(28)); }
};
const only = process.argv[2] ? [+process.argv[2]] : Object.keys(sol).map(Number);
const quiet = process.argv[3] === 'q';
for (const i of only) { const S = make(i - 1); if (quiet) S.log = () => { }; console.log(`Room ${i} ${LEVELS[i - 1].name}`); try { sol[i](S); } catch (e) { console.log(e.message); } S.wait(0.5); S.log('END'); console.log(S.room.cleared ? `  ✅ CLEARED ${S.t.toFixed(1)}s deaths ${JSON.stringify(S.room.stats.deaths)} blocks left ${S.room.charges}` : '  ❌ not cleared'); }
