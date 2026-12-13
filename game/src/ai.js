// Ashen Company tactics. Each enemy looks at every square it can reach:
// if it can strike a warden it picks the blow that kills, else the heaviest
// damage on the frailest target, preferring cover. Otherwise it advances on
// the nearest warden. The gate warden never leaves his post.

import { key, parseKey, terrainAt } from './map.js';
import { living, reachable, strikeNumbers, targetsFrom } from './rules.js';
import { manhattan } from './rng.js';

export function planEnemy(state, unit) {
  const reach = reachable(state, unit);
  const wardens = living(state, 'player');
  let best = null;

  const consider = (dest, target, score) => {
    if (!best || score > best.score) best = { dest, target, score, reach };
  };

  for (const k of reach.keys()) {
    const dest = parseKey(k);
    if (unit.holdsPost && (dest.x !== unit.x || dest.y !== unit.y)) continue;
    const cover = terrainAt(dest.x, dest.y).def * 2 + terrainAt(dest.x, dest.y).avoid / 10;
    // Strike options from this square.
    const probe = { ...unit, x: dest.x, y: dest.y };
    for (const target of targetsFrom(state, unit, dest.x, dest.y)) {
      const n = strikeNumbers(probe, target);
      const expected = (n.dmg * n.hit) / 100;
      let score = 1000 + expected * 10 + cover;
      if (n.dmg >= target.hp) score += 600;              // finish them
      if (target.captain) score += 40;                  // the captain is the prize
      score += (target.maxHp - target.hp) * 1.5;         // wounded prey first
      if (unit.aoe) score += splashValue(state, unit, target) * 8;
      consider(dest, target, score);
    }
    // Advance options: close on the nearest warden, hug cover on the way.
    let nearest = Infinity;
    for (const w of wardens) nearest = Math.min(nearest, manhattan(dest.x, dest.y, w.x, w.y));
    const advance = 500 - nearest * 40 + cover * 3 - reach.get(k).cost;
    consider(dest, null, advance);
  }

  if (!best) best = { dest: { x: unit.x, y: unit.y }, target: null, score: 0, reach };
  best.pathKey = key(best.dest.x, best.dest.y);
  return best;
}

function splashValue(state, unit, target) {
  let total = 0;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const u = state.units.find(
      (v) => v.alive && v.side !== unit.side && v.x === target.x + dx && v.y === target.y + dy,
    );
    if (u) total += 6;
  }
  return total;
}
