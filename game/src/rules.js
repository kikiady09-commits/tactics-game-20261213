// Battle rules: movement ranges, weapon ranges, damage forecasts, combat
// resolution with counterattacks and splash, and healing.

import { COLS, ROWS, inBounds, key, parseKey, terrainAt, terrainChar } from './map.js';
import { clamp, manhattan } from './rng.js';

export function unitAt(state, x, y) {
  return state.units.find((u) => u.alive && u.x === x && u.y === y) || null;
}

export function living(state, side) {
  return state.units.filter((u) => u.alive && u.side === side);
}

// Dijkstra over terrain costs. Allies can be passed through but not stopped
// on; enemies block the way entirely. Returns Map key -> {cost, prev}.
export function reachable(state, unit) {
  const dist = new Map();
  const start = key(unit.x, unit.y);
  dist.set(start, { cost: 0, prev: null });
  const frontier = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    const curKey = key(cur.x, cur.y);
    if (dist.get(curKey).cost < cur.cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const step = terrainAt(nx, ny).cost;
      if (!isFinite(step)) continue;
      const occupant = unitAt(state, nx, ny);
      if (occupant && occupant.side !== unit.side) continue;
      const cost = cur.cost + step;
      if (cost > unit.move) continue;
      const k = key(nx, ny);
      if (!dist.has(k) || cost < dist.get(k).cost) {
        dist.set(k, { cost, prev: curKey });
        frontier.push({ x: nx, y: ny, cost });
      }
    }
  }
  // Tiles occupied by allies are pass-through only, never a destination.
  for (const k of [...dist.keys()]) {
    if (k === start) continue;
    const { x, y } = parseKey(k);
    if (unitAt(state, x, y)) dist.delete(k);
  }
  return dist;
}

export function pathTo(reach, x, y) {
  const path = [];
  let k = key(x, y);
  while (k) {
    path.push(parseKey(k));
    const node = reach.get(k);
    k = node ? node.prev : null;
  }
  return path.reverse();
}

// Every tile a weapon can strike from a given square (a ring for bows).
export function attackTilesFrom(unit, x, y) {
  const tiles = [];
  const [lo, hi] = unit.range;
  for (let ty = y - hi; ty <= y + hi; ty++) {
    for (let tx = x - hi; tx <= x + hi; tx++) {
      if (!inBounds(tx, ty)) continue;
      const d = manhattan(x, y, tx, ty);
      if (d >= lo && d <= hi) tiles.push({ x: tx, y: ty });
    }
  }
  return tiles;
}

// Union of strike tiles from every square the unit could move to: the red
// overlay that answers "where can this unit hurt someone this turn?"
export function threatTiles(state, unit, reach) {
  const set = new Set();
  for (const k of reach.keys()) {
    const { x, y } = parseKey(k);
    for (const t of attackTilesFrom(unit, x, y)) set.add(key(t.x, t.y));
  }
  return set;
}

export function targetsFrom(state, unit, x = unit.x, y = unit.y) {
  return attackTilesFrom(unit, x, y)
    .map((t) => unitAt(state, t.x, t.y))
    .filter((u) => u && u.side !== unit.side);
}

export function canStrike(attacker, defender) {
  const d = manhattan(attacker.x, attacker.y, defender.x, defender.y);
  return d >= attacker.range[0] && d <= attacker.range[1];
}

function heightBonus(unit) {
  return terrainChar(unit.x, unit.y) === 'H' ? 1 : 0;
}

// One strike's numbers, before any dice. Magic ignores terrain defence;
// forest and fort soak physical blows and spoil aim.
export function strikeNumbers(attacker, defender, isCounter = false) {
  const ground = terrainAt(defender.x, defender.y);
  const soak = attacker.magic ? 0 : ground.def;
  let dmg = attacker.atk + heightBonus(attacker) - defender.def - soak;
  if (isCounter && defender.cls === 'knight') dmg -= 2; // Sera's Bulwark
  dmg = Math.max(1, dmg);
  let hit = 92 - ground.avoid + (attacker.spd - defender.spd) * 2;
  if (attacker.cls === 'archer' && 'FH'.includes(terrainChar(attacker.x, attacker.y))) hit += 10;
  hit = clamp(hit, 35, 100);
  return { dmg, hit, crit: attacker.crit };
}

// The forecast panel: what you deal, what comes back if they still stand.
export function forecast(attacker, defender) {
  const mine = strikeNumbers(attacker, defender);
  const counter = canStrike(defender, attacker)
    ? strikeNumbers(defender, attacker, true)
    : null;
  return { mine, counter, lethal: mine.dmg >= defender.hp };
}

function rollStrike(state, attacker, defender, isCounter, events) {
  const n = strikeNumbers(attacker, defender, isCounter);
  if (state.rng() * 100 >= n.hit) {
    events.push({ kind: 'miss', unit: defender, text: 'MISS' });
    return 0;
  }
  const crit = state.rng() * 100 < n.crit;
  const dmg = crit ? Math.ceil(n.dmg * 1.5) : n.dmg;
  defender.hp = Math.max(0, defender.hp - dmg);
  attacker.dmgDealt += dmg;
  events.push({ kind: crit ? 'crit' : 'hit', unit: defender, text: (crit ? 'CRIT ' : '') + '-' + dmg });
  if (defender.hp <= 0 && defender.alive) {
    defender.alive = false;
    attacker.kills += 1;
    events.push({ kind: 'fall', unit: defender, text: 'FALLEN' });
  }
  return dmg;
}

// Full exchange: attacker strikes, splash catches neighbours of the target
// for area weapons, then a living defender in range counterattacks.
export function resolveAttack(state, attacker, defender) {
  const events = [];
  const dealt = rollStrike(state, attacker, defender, false, events);
  if (attacker.aoe && dealt > 0) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const bystander = unitAt(state, defender.x + dx, defender.y + dy);
      if (bystander && bystander.side !== attacker.side) {
        const splash = Math.max(1, Math.floor(dealt / 2));
        bystander.hp = Math.max(0, bystander.hp - splash);
        attacker.dmgDealt += splash;
        events.push({ kind: 'splash', unit: bystander, text: '-' + splash });
        if (bystander.hp <= 0 && bystander.alive) {
          bystander.alive = false;
          attacker.kills += 1;
          events.push({ kind: 'fall', unit: bystander, text: 'FALLEN' });
        }
      }
    }
  }
  if (defender.alive && canStrike(defender, attacker)) {
    rollStrike(state, defender, attacker, true, events);
  }
  return events;
}

export function healTargets(state, cleric) {
  const out = [];
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const u = unitAt(state, x, y);
      if (!u || u.side !== cleric.side || u.id === cleric.id) continue;
      if (manhattan(cleric.x, cleric.y, x, y) <= 2 && u.hp < u.maxHp) out.push(u);
    }
  }
  return out;
}

export function applyHeal(state, cleric, ally) {
  const amount = Math.min(cleric.heal, ally.maxHp - ally.hp);
  ally.hp += amount;
  cleric.healsDone += amount;
  return [{ kind: 'heal', unit: ally, text: '+' + amount }];
}

// Turn order: fastest first, both armies interleaved, as the bar shows it.
export function turnOrder(state) {
  return state.units
    .filter((u) => u.alive)
    .slice()
    .sort((a, b) => b.spd - a.spd || a.id - b.id);
}
