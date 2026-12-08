// All balance constants live here. Tune these after playtests; nothing else needs to change.
const CONFIG = {
  version: '0.2.0',
  tile: 40, cols: 32, rows: 18,
  // Movement (pixels / second)
  gravity: 2200,
  maxFall: 1000,
  moveSpeed: 250,
  accelGround: 3200,
  accelAir: 2000,
  jumpVel: 700,          // apex ~111px = 2.8 tiles: 2-tile ledges OK, 3-tile ledges need help
  jumpCut: 0.45,         // releasing jump early multiplies upward speed by this
  coyoteTime: 0.09,
  jumpBuffer: 0.12,
  playerW: 28, playerH: 36,
  // Builder (P1)
  builder: {
    widthTiles: 3,       // platform width
    thickness: 14,
    lifetime: 7,         // seconds a platform lasts
    blinkAt: 1.5,        // starts blinking this many seconds before vanishing
    maxActive: 3,        // placing a 4th removes the oldest
    cooldown: 0.25,
    snap: 20,            // platforms snap DOWN to this grid so steps are always climbable
    nudges: [0, 20, -20, 40, -40, 60, -60]
  },
  // Breaker (P2)
  breaker: {
    smashCooldown: 0.28,
    reach: 40,           // how far in front the smash reaches
    pushSpeedMult: 0.6   // walking speed while pushing a crate
  },
  crateSize: 38,
  respawnDelay: 0.6,
  doorHold: 0.2,         // both players inside the door for this long = room clear
  // Scoring: 1 star = clear, 2 = under silver time, 3 = under gold time (per room, in levels.js)
  starPoints: 100,
  ranks: [ [0,'Strangers'], [4,'Roommates'], [9,'Partners'], [15,'Dream Team'], [22,'Power Couple'], [30,'Perfect Sync'], [45,'Mirror Masters'], [60,'Legends'] ],
  analyticsCap: 3000,
  storageKey: 'splitpowers.v1'
};
