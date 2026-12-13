// Screenshot states (?shot=cover|battle|ability|victory&seed=1). Each one
// stages a real mid-game position through the same state the rules use, so
// the captures are honest renders of the game, reproducible byte for byte.

import { forecast, healTargets, reachable, targetsFrom, threatTiles, unitAt } from './rules.js';
import { logLine } from './state.js';

function byName(state, short) {
  return state.units.find((u) => u.short === short);
}

function place(state, short, x, y, hp = null) {
  const u = byName(state, short);
  u.x = x;
  u.y = y;
  u.px = x;
  u.py = y;
  if (hp !== null) u.hp = hp;
  return u;
}

function selectForShot(state, unit, cursor, mode = 'move') {
  state.selected = unit;
  state.mode = mode;
  state.cursor = cursor;
  state.reach = reachable(state, unit);
  state.threat = threatTiles(state, unit, state.reach);
  state.strikeable = targetsFrom(state, unit);
  state.healable = unit.heal ? healTargets(state, unit) : [];
}

export function applyShot(state, name) {
  state.shotFreeze = true;
  if (name === 'cover') {
    state.showDeploy = true;
    state.banner = {
      title: 'THE FORD AT DUSK',
      sub: 'Rout the Ashen Company — or seize the fort gate before nightfall',
      pos: 'bottom',
    };
    state.cursor = { x: 2, y: 4 };
    logLine(state, 'Turn 1 — the wardens reach the ford as the light fails.', 'system');
    logLine(state, 'Sera: "Hold the bridge, and the east bank is ours."', 'player');
    logLine(state, 'Ghor bars the fort gate. Vex watches from the yard.', 'enemy');
    logLine(state, 'Select a warden to see their move and strike range.', 'info');
  } else if (name === 'battle') {
    state.turn = 3;
    place(state, 'Sera', 7, 4, 27);          // across the ford, sword out
    place(state, 'Rook', 6, 4, 19);
    place(state, 'Lio', 5, 3, 24);
    place(state, 'Odile', 5, 5, 22);
    place(state, 'Ansel', 4, 4, 25);
    place(state, 'Vessa', 8, 4, 14);
    place(state, 'Karg', 7, 5, 21);
    place(state, 'Dain', 8, 3, 23);
    place(state, 'Pell', 8, 6, 25);
    byName(state, 'Rook').done = true;
    byName(state, 'Lio').done = true;
    const sera = byName(state, 'Sera');
    const vessa = byName(state, 'Vessa');
    selectForShot(state, sera, { x: 8, y: 4 });
    const f = forecast(sera, vessa);
    state.forecast = { att: sera, def: vessa, ...f };
    logLine(state, 'Turn 3 — the fight for the bridge is joined.', 'system');
    logLine(state, 'Lio looses at Dain across the river: -7 HP.', 'player');
    logLine(state, 'Vessa cuts Rook on the bank: -7 HP. Rook counters: -5.', 'enemy');
    logLine(state, 'Sera holds the ford. Vessa is in sword reach.', 'player');
  } else if (name === 'ability') {
    state.turn = 4;
    place(state, 'Sera', 7, 4, 22);
    place(state, 'Rook', 7, 3, 12);
    place(state, 'Lio', 5, 4, 18);
    place(state, 'Odile', 7, 5, 20);
    place(state, 'Ansel', 6, 4, 25);
    place(state, 'Vessa', 8, 4, 9);
    place(state, 'Karg', 8, 5, 17);
    place(state, 'Dain', 9, 3, 15);
    place(state, 'Pell', 8, 6, 20);
    place(state, 'Mord', 9, 5, 32);
    byName(state, 'Sera').done = true;
    byName(state, 'Ansel').done = true;
    const odile = byName(state, 'Odile');
    const karg = byName(state, 'Karg');
    selectForShot(state, odile, { x: 8, y: 5 }, 'action');
    state.aoePreview = { x: 8, y: 5 };
    const f = forecast(odile, karg);
    state.forecast = {
      att: odile, def: karg, ...f,
      title: 'EMBER NOVA — AREA FORECAST',
      note: 'Splash: Vessa, Pell and Mord beside Karg take half.',
    };
    state.actions = [
      { id: 'attack', label: 'Ember Nova', sub: 'splash cross' },
      { id: 'wait', label: 'Wait', sub: 'end her turn' },
    ];
    logLine(state, 'Turn 4 — east bank taken, the company bunches up.', 'system');
    logLine(state, 'Ansel mends Sera: +12 HP.', 'heal');
    logLine(state, 'Pell stabs Rook from the pines: -7 HP.', 'enemy');
    logLine(state, 'Odile raises the Cinder Staff over the cluster…', 'player');
    state.floats.push(
      { x: 7, y: 4, text: '+12', color: '#7ee787', born: 500 },
      { x: 7, y: 3, text: '-7', color: '#ff9a86', born: 650 },
    );
  } else if (name === 'victory') {
    state.turn = 7;
    state.phase = 'won';
    state.seized = true;
    place(state, 'Sera', 9, 1, 19);
    place(state, 'Rook', 8, 2, 11);
    place(state, 'Lio', 7, 4, 18);
    place(state, 'Odile', 8, 4, 14);
    place(state, 'Ansel', 7, 5, 21);
    for (const foe of state.units.filter((u) => u.side === 'enemy')) {
      foe.alive = false;
      foe.hp = 0;
    }
    const sera = byName(state, 'Sera');
    sera.dmgDealt = 41; sera.kills = 3;
    byName(state, 'Odile').dmgDealt = 38;
    byName(state, 'Odile').kills = 2;
    byName(state, 'Rook').dmgDealt = 29;
    byName(state, 'Rook').kills = 1;
    byName(state, 'Lio').dmgDealt = 24;
    byName(state, 'Lio').kills = 1;
    byName(state, 'Ansel').healsDone = 34;
    state.stats = { kills: 7, damage: 146, healing: 34 };
    logLine(state, 'Sera seizes the fort gate!', 'system');
  }
  return state;
}

export { unitAt };
