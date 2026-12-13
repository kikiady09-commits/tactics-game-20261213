// Emberline Tactics — The Ford at Dusk.
// A complete turn-based tactics battle: five wardens, seven of the Ashen
// Company, one river ford. Move on blue, strike on red, mind the forecast,
// rout the company or seize the fort gate. Mouse and keyboard both play.

import { COLS, GATE, ROWS, inBounds, key, terrainAt } from './map.js';
import {
  applyHeal, canStrike, forecast, healTargets, living, pathTo, reachable,
  resolveAttack, targetsFrom, threatTiles, turnOrder, unitAt,
} from './rules.js';
import { planEnemy } from './ai.js';
import { createState, logLine } from './state.js';
import { applyShot } from './shots.js';
import { draw, END_TURN_RECT, MAP_X, MAP_Y, TILE } from './render.js';
import { sfx } from './audio.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 1) || 1;
const shotName = params.get('shot');

let state = createState(seed);
if (shotName) {
  applyShot(state, shotName);
} else {
  state.banner = {
    title: 'THE FORD AT DUSK',
    sub: 'Rout the Ashen Company — or seize the fort gate before nightfall',
  };
  state.bannerUntil = performance.now() + 3400;
  logLine(state, 'Turn 1 — the wardens reach the ford as the light fails.', 'system');
  logLine(state, 'Sera: "Hold the bridge, and the east bank is ours."', 'player');
  logLine(state, 'Select a warden: blue is movement, red is strike range.', 'info');
}

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');

// ---------- selection bookkeeping ----------

function refreshSelection() {
  const u = state.selected;
  state.forecast = null;
  state.aoePreview = null;
  state.pathPreview = null;
  if (!u) {
    state.reach = null;
    state.threat = null;
    state.strikeable = [];
    state.healable = [];
    state.actions = [];
    return;
  }
  state.reach = reachable(state, u);
  state.threat = threatTiles(state, u, state.reach);
  state.strikeable = targetsFrom(state, u);
  state.healable = u.heal ? healTargets(state, u) : [];

  if (state.mode === 'move') {
    const k = key(state.cursor.x, state.cursor.y);
    if (state.reach.has(k) && !(state.cursor.x === u.x && state.cursor.y === u.y)) {
      state.pathPreview = pathTo(state.reach, state.cursor.x, state.cursor.y);
      state.pathCost = state.reach.get(k).cost;
    }
  }
  const hovered = unitAt(state, state.cursor.x, state.cursor.y);
  if (hovered && hovered.side !== u.side && canStrike(u, hovered)) {
    const f = forecast(u, hovered);
    state.forecast = { att: u, def: hovered, ...f };
    if (u.aoe) {
      state.aoePreview = { x: hovered.x, y: hovered.y };
      state.forecast.title = 'EMBER NOVA — AREA FORECAST';
      state.forecast.note = 'Splash: foes beside the target take half damage.';
    }
  }
  state.actions = state.mode === 'action' ? buildActions(u) : [];
}

function buildActions(u) {
  const actions = [];
  if (state.strikeable.length) {
    actions.push({
      id: 'attack',
      label: u.aoe ? 'Ember Nova' : 'Attack',
      sub: state.strikeable.length + (state.strikeable.length === 1 ? ' foe in reach' : ' foes in reach'),
    });
  }
  if (u.heal && state.healable.length) {
    actions.push({ id: 'heal', label: 'Mend', sub: 'restore ' + u.heal + ' HP' });
  }
  if (u.x === GATE.x && u.y === GATE.y) {
    actions.push({ id: 'seize', label: 'Seize Gate', sub: 'win the battle' });
  }
  actions.push({ id: 'wait', label: 'Wait', sub: 'end this unit' });
  return actions;
}

function selectUnit(u) {
  state.selected = u;
  state.mode = 'move';
  state.origin = { x: u.x, y: u.y };
  state.cursor = { x: u.x, y: u.y };
  sfx.select();
  refreshSelection();
}

function deselect() {
  state.selected = null;
  state.mode = 'idle';
  refreshSelection();
}

// ---------- combat bookkeeping ----------

function syncStats() {
  const wardens = state.units.filter((u) => u.side === 'player');
  state.stats.kills = wardens.reduce((sum, u) => sum + u.kills, 0);
  state.stats.damage = wardens.reduce((sum, u) => sum + u.dmgDealt, 0);
  state.stats.healing = wardens.reduce((sum, u) => sum + u.healsDone, 0);
}

function showEvents(events, now) {
  for (const e of events) {
    const color = e.kind === 'heal' ? '#7ee787'
      : e.kind === 'miss' ? '#cfd4da'
      : e.kind === 'crit' ? '#ffd24e'
      : e.kind === 'fall' ? '#ff6a55' : '#ffb3a3';
    state.floats.push({ x: e.unit.x, y: e.unit.y, text: e.text, color, born: now });
    if (e.kind === 'crit') sfx.crit();
    else if (e.kind === 'hit' || e.kind === 'splash') sfx.hit();
    else if (e.kind === 'miss') sfx.miss();
    else if (e.kind === 'heal') sfx.heal();
    else if (e.kind === 'fall') sfx.fall();
  }
}

function checkEnd() {
  const captain = state.units.find((u) => u.captain);
  if (living(state, 'enemy').length === 0) {
    state.phase = 'won';
    sfx.victory();
    logLine(state, 'The Ashen Company is routed. The ford is yours!', 'system');
    return true;
  }
  if (!captain.alive) {
    state.phase = 'lost';
    state.loseReason = 'Captain Sera has fallen, and the wardens break.';
    sfx.defeat();
    logLine(state, 'Captain Sera has fallen…', 'system');
    return true;
  }
  if (living(state, 'player').length === 0) {
    state.phase = 'lost';
    sfx.defeat();
    return true;
  }
  return false;
}

function describeAttack(attacker, defender, events) {
  const first = events[0];
  const side = attacker.side === 'player' ? 'player' : 'enemy';
  if (!first || first.kind === 'miss') {
    logLine(state, `${attacker.name} strikes at ${defender.name} — and misses!`, side);
    return;
  }
  let line = `${attacker.name} hits ${defender.name} for ${first.text.replace('CRIT ', '').replace('-', '')} HP`;
  if (first.kind === 'crit') line += ' — a critical blow!';
  const splashes = events.filter((e) => e.kind === 'splash');
  if (splashes.length) line += ` Splash catches ${splashes.map((e) => e.unit.short).join(', ')}.`;
  logLine(state, line + '.', side);
  for (const e of events.filter((ev) => ev.kind === 'fall')) {
    logLine(state, `${e.unit.name} has fallen!`, e.unit.side === 'player' ? 'enemy' : 'player');
  }
  const counter = events.find((e, i) => i > 0 && (e.kind === 'hit' || e.kind === 'crit' || e.kind === 'miss') && e.unit.id === attacker.id);
  if (counter && defender.alive) {
    logLine(state, counter.kind === 'miss'
      ? `${defender.name} counters — and misses!`
      : `${defender.name} counters for ${counter.text.replace('CRIT ', '').replace('-', '')} HP.`,
    defender.side === 'player' ? 'player' : 'enemy');
  }
}

function performAttack(attacker, defender) {
  const events = resolveAttack(state, attacker, defender);
  showEvents(events, performance.now());
  describeAttack(attacker, defender, events);
  syncStats();
  return checkEnd();
}

function finishUnit(u) {
  u.done = true;
  deselect();
  if (state.phase !== 'player') return;
  const ready = living(state, 'player').filter((w) => !w.done);
  if (ready.length === 0) {
    logLine(state, 'All wardens have acted — press Space to end the turn.', 'system');
  } else {
    state.cursor = { x: ready[0].x, y: ready[0].y };
  }
}

// ---------- movement animation ----------

function animatePath(unit, path, speed, done) {
  if (!path || path.length < 2) {
    unit.px = unit.x;
    unit.py = unit.y;
    done();
    return;
  }
  state.animating = true;
  state.anim = { unit, path, seg: 1, progress: 0, speed, done };
  sfx.move();
}

function stepAnimation(dt) {
  const anim = state.anim;
  if (!anim) return;
  anim.progress += dt * anim.speed;
  while (anim.progress >= 1 && anim.seg < anim.path.length) {
    anim.progress -= 1;
    anim.seg += 1;
  }
  if (anim.seg >= anim.path.length) {
    const last = anim.path[anim.path.length - 1];
    anim.unit.px = last.x;
    anim.unit.py = last.y;
    state.anim = null;
    state.animating = false;
    anim.done();
    return;
  }
  const from = anim.path[anim.seg - 1];
  const to = anim.path[anim.seg];
  anim.unit.px = from.x + (to.x - from.x) * anim.progress;
  anim.unit.py = from.y + (to.y - from.y) * anim.progress;
}

// ---------- player actions ----------

function moveSelectedTo(x, y) {
  const u = state.selected;
  const path = pathTo(state.reach, x, y);
  u.x = x;
  u.y = y;
  state.cursor = { x, y };
  animatePath(u, path, 7, () => {
    state.mode = 'action';
    refreshSelection();
    const ground = terrainAt(u.x, u.y);
    if (ground.def > 0) logLine(state, `${u.name} takes position on ${ground.name} (+${ground.def} DEF).`, 'player');
  });
  state.pathPreview = null;
}

function attackWithSelected(defender) {
  const u = state.selected;
  const ended = performAttack(u, defender);
  if (!ended) finishUnit(u);
  else deselect();
}

function healWithSelected(ally) {
  const u = state.selected;
  const events = applyHeal(state, u, ally);
  showEvents(events, performance.now());
  logLine(state, `${u.name} mends ${ally.name}: ${events[0].text} HP.`, 'heal');
  syncStats();
  finishUnit(u);
}

function runAction(id) {
  const u = state.selected;
  if (!u || state.mode !== 'action') return;
  if (id === 'wait') {
    logLine(state, `${u.name} waits, watching the far bank.`, 'player');
    finishUnit(u);
  } else if (id === 'seize') {
    state.seized = true;
    state.phase = 'won';
    sfx.victory();
    logLine(state, `${u.name} seizes the fort gate!`, 'system');
    deselect();
  } else if (id === 'attack' && state.strikeable.length === 1) {
    attackWithSelected(state.strikeable[0]);
  } else if (id === 'heal' && state.healable.length === 1) {
    healWithSelected(state.healable[0]);
  } else if (id === 'attack') {
    state.cursor = { x: state.strikeable[0].x, y: state.strikeable[0].y };
    refreshSelection();
    logLine(state, 'Choose a bracketed foe to strike.', 'info');
  } else if (id === 'heal') {
    state.cursor = { x: state.healable[0].x, y: state.healable[0].y };
    refreshSelection();
    logLine(state, 'Choose a glowing ally to mend.', 'info');
  }
}

function clickTile(x, y) {
  if (state.phase !== 'player' || state.animating) return;
  state.cursor = { x, y };
  const clicked = unitAt(state, x, y);
  const u = state.selected;

  if (!u) {
    if (clicked && clicked.side === 'player' && !clicked.done) selectUnit(clicked);
    else refreshSelection();
    return;
  }
  if (state.mode === 'move') {
    if (clicked && clicked.side !== u.side && canStrike(u, clicked)) {
      attackWithSelected(clicked);
    } else if (clicked && clicked.id === u.id) {
      state.mode = 'action';
      refreshSelection();
    } else if (clicked && clicked.side === 'player' && !clicked.done) {
      selectUnit(clicked);
    } else if (state.reach.has(key(x, y)) && !clicked) {
      moveSelectedTo(x, y);
    } else {
      refreshSelection();
    }
    return;
  }
  if (state.mode === 'action') {
    if (clicked && clicked.side !== u.side && canStrike(u, clicked)) {
      attackWithSelected(clicked);
    } else if (clicked && u.heal && state.healable.some((a) => a.id === clicked.id)) {
      healWithSelected(clicked);
    } else if (clicked && clicked.id === u.id) {
      runAction('wait');
    } else {
      refreshSelection();
    }
  }
}

function cancelSelection() {
  const u = state.selected;
  if (!u) return;
  if (state.mode === 'action' && state.origin && (u.x !== state.origin.x || u.y !== state.origin.y)) {
    // Step back to where the unit started: the move is not spent yet.
    u.x = state.origin.x;
    u.y = state.origin.y;
    u.px = u.x;
    u.py = u.y;
    state.mode = 'move';
    state.cursor = { x: u.x, y: u.y };
    refreshSelection();
  } else {
    deselect();
  }
}

// ---------- enemy phase ----------

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function endTurn() {
  if (state.phase !== 'player' || state.animating) return;
  deselect();
  state.phase = 'enemy';
  state.banner = { title: 'ASHEN COMPANY', sub: 'The enemy moves under cover of dusk' };
  state.bannerUntil = performance.now() + 1500;
  sfx.turn();
  await wait(650);

  const actors = turnOrder(state).filter((u) => u.side === 'enemy');
  for (const foe of actors) {
    if (state.phase !== 'enemy' || !foe.alive) continue;
    const plan = planEnemy(state, foe);
    const path = pathTo(plan.reach, plan.dest.x, plan.dest.y);
    foe.x = plan.dest.x;
    foe.y = plan.dest.y;
    await new Promise((resolve) => animatePath(foe, path, 9, resolve));
    await wait(160);
    if (plan.target && plan.target.alive && canStrike(foe, plan.target)) {
      state.cursor = { x: plan.target.x, y: plan.target.y };
      const ended = performAttack(foe, plan.target);
      await wait(620);
      if (ended) return;
    } else if (path.length > 1) {
      logLine(state, `${foe.name} advances to ${terrainAt(foe.x, foe.y).name}.`, 'enemy');
      await wait(240);
    }
  }
  if (state.phase === 'enemy') startPlayerTurn();
}

function startPlayerTurn() {
  state.turn += 1;
  state.phase = 'player';
  for (const u of state.units) u.done = false;
  // Fort ground restores the wardens holding it.
  for (const u of living(state, 'player')) {
    const ground = terrainAt(u.x, u.y);
    if ((ground.id === 'fort' || ground.id === 'gate') && u.hp < u.maxHp) {
      const healed = Math.min(4, u.maxHp - u.hp);
      u.hp += healed;
      state.floats.push({ x: u.x, y: u.y, text: '+' + healed, color: '#7ee787', born: performance.now() });
      logLine(state, `${u.name} recovers ${healed} HP inside the fort.`, 'heal');
    }
  }
  state.banner = { title: 'TURN ' + state.turn, sub: 'The wardens move — rout them or take the gate' };
  state.bannerUntil = performance.now() + 1500;
  logLine(state, `— Turn ${state.turn} —`, 'system');
  sfx.turn();
  const first = living(state, 'player')[0];
  if (first) state.cursor = { x: first.x, y: first.y };
}

// ---------- input ----------

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * 1280,
    y: ((event.clientY - rect.top) / rect.height) * 480,
  };
}

function tileFromPoint(p) {
  const x = Math.floor((p.x - MAP_X) / TILE);
  const y = Math.floor((p.y - MAP_Y) / TILE);
  return inBounds(x, y) ? { x, y } : null;
}

canvas.addEventListener('mousemove', (event) => {
  if (state.shotFreeze) return;
  const tile = tileFromPoint(canvasPoint(event));
  if (tile && (tile.x !== state.cursor.x || tile.y !== state.cursor.y)) {
    state.cursor = tile;
    refreshSelection();
  }
});

canvas.addEventListener('click', (event) => {
  if (state.shotFreeze) return;
  const p = canvasPoint(event);
  if (state.phase === 'won' || state.phase === 'lost') {
    restart();
    return;
  }
  const r = END_TURN_RECT;
  if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) {
    endTurn();
    return;
  }
  for (const rect of state.actionRects || []) {
    if (p.x >= rect.x && p.x <= rect.x + rect.w && p.y >= rect.y && p.y <= rect.y + rect.h) {
      runAction(rect.id);
      return;
    }
  }
  const tile = tileFromPoint(p);
  if (tile) clickTile(tile.x, tile.y);
});

canvas.addEventListener('contextmenu', (event) => {
  event.preventDefault();
  if (!state.shotFreeze) cancelSelection();
});

function cycleUnit() {
  const ready = living(state, 'player').filter((u) => !u.done);
  if (!ready.length) return;
  const idx = state.selected ? ready.findIndex((u) => u.id === state.selected.id) : -1;
  selectUnit(ready[(idx + 1) % ready.length]);
}

function restart() {
  const fresh = createState(seed);
  state = fresh;
  state.banner = { title: 'THE FORD AT DUSK', sub: 'Rout the Ashen Company — or seize the fort gate' };
  state.bannerUntil = performance.now() + 2600;
  logLine(state, 'Turn 1 — the wardens reach the ford as the light fails.', 'system');
  logLine(state, 'Select a warden: blue is movement, red is strike range.', 'info');
}

window.addEventListener('keydown', (event) => {
  if (state.shotFreeze) return;
  const k = event.key;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'Tab'].includes(k)) event.preventDefault();
  if (k === 'r' || k === 'R') { restart(); return; }
  if (k === 'm' || k === 'M') {
    logLine(state, sfx.toggleMute() ? 'Sound off.' : 'Sound on.', 'info');
    return;
  }
  if (state.phase !== 'player' || state.animating) return;
  const moves = {
    ArrowUp: [0, -1], w: [0, -1], W: [0, -1],
    ArrowDown: [0, 1], s: [0, 1], S: [0, 1],
    ArrowLeft: [-1, 0], a: [-1, 0], A: [-1, 0],
    ArrowRight: [1, 0], d: [1, 0], D: [1, 0],
  };
  if (moves[k]) {
    const [dx, dy] = moves[k];
    state.cursor = {
      x: Math.max(0, Math.min(COLS - 1, state.cursor.x + dx)),
      y: Math.max(0, Math.min(ROWS - 1, state.cursor.y + dy)),
    };
    refreshSelection();
  } else if (k === 'Enter') {
    clickTile(state.cursor.x, state.cursor.y);
  } else if (k === 'Escape') {
    cancelSelection();
  } else if (k === 'Tab') {
    cycleUnit();
  } else if (k === ' ') {
    endTurn();
  } else if (['1', '2', '3', '4'].includes(k)) {
    const action = state.actions[Number(k) - 1];
    if (action) runAction(action.id);
  }
});

// ---------- main loop ----------

let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  if (!state.shotFreeze) {
    stepAnimation(dt);
    if (state.banner && state.bannerUntil && now > state.bannerUntil) state.banner = null;
    state.floats = state.floats.filter((f) => now - f.born < 1600);
  }
  draw(state, ctx, state.shotFreeze ? 1200 : now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
