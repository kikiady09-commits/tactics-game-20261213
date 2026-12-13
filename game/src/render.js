// All drawing for Emberline Tactics: dusk battlefield, hand-drawn unit
// figures, range overlays, turn-order bar, unit card, forecast and log.
// One 1280x480 canvas; the map is 12x9 tiles of 46px on the left.

import { COLS, ROWS, key, terrainAt, terrainChar } from './map.js';
import { CLASSES } from './units.js';
import { turnOrder, unitAt } from './rules.js';
import { clamp, tileHash } from './rng.js';

export const W = 1280;
export const H = 480;
export const MAP_X = 14;
export const MAP_Y = 52;
export const TILE = 46;
export const END_TURN_RECT = { x: 1128, y: 6, w: 138, h: 30 };

const PANEL_X = 578;
const PANEL_W = 688;
const INK = '#f3e9d2';
const MUTED = '#b8a888';
const GOLD = '#e8b64c';
const PLAYER_BLUE = '#57b6ff';
const ENEMY_RED = '#ff6a55';

export function tileCenter(x, y) {
  return { cx: MAP_X + x * TILE + TILE / 2, cy: MAP_Y + y * TILE + TILE / 2 };
}

function panel(ctx, x, y, w, h, fill = 'rgba(30,24,48,0.94)') {
  ctx.fillStyle = fill;
  ctx.strokeStyle = 'rgba(201,162,39,0.55)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(243,233,210,0.10)';
  ctx.beginPath();
  ctx.roundRect(x + 3, y + 3, w - 6, h - 6, 6);
  ctx.stroke();
}

function text(ctx, str, x, y, font, color = INK, align = 'left') {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function hpBar(ctx, x, y, w, h, unit) {
  const pct = clamp(unit.hp / unit.maxHp, 0, 1);
  ctx.fillStyle = 'rgba(10,8,18,0.85)';
  ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = pct > 0.5 ? '#62c370' : pct > 0.25 ? '#e8b64c' : '#e04e39';
  ctx.fillRect(x, y, w * pct, h);
}

export function draw(state, ctx, t) {
  drawBackdrop(ctx);
  drawHeader(state, ctx, t);
  drawMap(state, ctx, t);
  panel(ctx, PANEL_X, MAP_Y, PANEL_W, ROWS * TILE);
  drawTurnOrder(state, ctx, t);
  drawUnitCard(state, ctx);
  drawForecastBox(state, ctx);
  drawActionRow(state, ctx);
  drawLog(state, ctx);
  text(ctx, 'Arrows/WASD cursor · Enter select · Tab next unit · Esc cancel · Space end turn · M mute · R restart',
    PANEL_X + 14, MAP_Y + ROWS * TILE - 14, '11px system-ui, sans-serif', MUTED);
  if (state.banner) drawBanner(state, ctx);
  drawFloats(state, ctx, t);
  if (state.phase === 'won' || state.phase === 'lost') drawEndOverlay(state, ctx);
}

function drawBackdrop(ctx) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#191331');
  g.addColorStop(0.55, '#33204a');
  g.addColorStop(1, '#5c2e2a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // Early stars and a low ember sun on the right.
  for (let i = 0; i < 70; i++) {
    const x = tileHash(i, 7, 3) * W;
    const y = tileHash(i, 11, 5) * 150;
    ctx.fillStyle = `rgba(255,240,200,${0.25 + tileHash(i, 3, 9) * 0.5})`;
    ctx.fillRect(x, y, 1.6, 1.6);
  }
  const sun = ctx.createRadialGradient(1210, 30, 4, 1210, 30, 130);
  sun.addColorStop(0, 'rgba(255,166,88,0.55)');
  sun.addColorStop(1, 'rgba(255,166,88,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(1060, 0, 220, 180);
}

function drawHeader(state, ctx, t) {
  text(ctx, 'EMBERLINE TACTICS', 16, 17, '700 21px Georgia, serif', GOLD);
  text(ctx, 'The Ford at Dusk', 16, 36, 'italic 12px Georgia, serif', MUTED);
  const enemies = state.units.filter((u) => u.alive && u.side === 'enemy').length;
  const wardens = state.units.filter((u) => u.alive && u.side === 'player').length;
  text(ctx, 'Objective: rout the Ashen Company — or seize the fort gate',
    292, 15, '600 14px system-ui, sans-serif', INK);
  text(ctx, `Wardens ${wardens}/5 standing · Ashen Company ${enemies}/7 remaining · Captain Sera must survive`,
    292, 34, '12px system-ui, sans-serif', MUTED);
  const phaseLabel = state.phase === 'player' ? 'YOUR MOVE'
    : state.phase === 'enemy' ? 'ENEMY TURN'
    : state.phase === 'won' ? 'VICTORY' : 'DEFEAT';
  text(ctx, `TURN ${state.turn}`, 1010, 15, '700 16px Georgia, serif', INK, 'center');
  text(ctx, phaseLabel, 1010, 34, '700 11px system-ui, sans-serif',
    state.phase === 'enemy' ? ENEMY_RED : PLAYER_BLUE, 'center');
  const r = END_TURN_RECT;
  const active = state.phase === 'player' && !state.animating;
  const pulse = active ? 0.12 + 0.08 * Math.sin(t / 280) : 0;
  ctx.fillStyle = active ? `rgba(232,182,76,${0.22 + pulse})` : 'rgba(90,80,110,0.35)';
  ctx.strokeStyle = active ? GOLD : 'rgba(184,168,136,0.4)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(r.x, r.y, r.w, r.h, 7);
  ctx.fill();
  ctx.stroke();
  text(ctx, 'END TURN  ▸', r.x + r.w / 2, r.y + r.h / 2 + 1, '700 14px system-ui, sans-serif',
    active ? '#ffe9b8' : MUTED, 'center');
}

// ---------- map ----------

function drawMap(state, ctx, t) {
  // Stone frame around the field.
  ctx.fillStyle = '#241c38';
  ctx.strokeStyle = 'rgba(201,162,39,0.6)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(MAP_X - 5, MAP_Y - 5, COLS * TILE + 10, ROWS * TILE + 10, 9);
  ctx.fill();
  ctx.stroke();

  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) drawTile(ctx, x, y, t);
  }
  // Dusk light raking in from the east.
  const dusk = ctx.createLinearGradient(MAP_X, 0, MAP_X + COLS * TILE, 0);
  dusk.addColorStop(0, 'rgba(40,30,90,0.20)');
  dusk.addColorStop(0.7, 'rgba(255,140,60,0.05)');
  dusk.addColorStop(1, 'rgba(255,120,50,0.20)');
  ctx.fillStyle = dusk;
  ctx.fillRect(MAP_X, MAP_Y, COLS * TILE, ROWS * TILE);

  if (state.showDeploy) {
    ctx.fillStyle = 'rgba(87,182,255,0.13)';
    ctx.fillRect(MAP_X, MAP_Y, TILE * 4, ROWS * TILE);
    ctx.fillStyle = 'rgba(255,106,85,0.13)';
    ctx.fillRect(MAP_X + TILE * 7, MAP_Y, TILE * 5, ROWS * TILE);
    text(ctx, 'EMBERLINE WARDENS', MAP_X + 8, MAP_Y + 12, '700 11px system-ui, sans-serif', '#bfe3ff');
    text(ctx, 'ASHEN COMPANY', MAP_X + COLS * TILE - 8, MAP_Y + ROWS * TILE - 12,
      '700 11px system-ui, sans-serif', '#ffc4b8', 'right');
  }

  drawOverlays(state, ctx, t);

  const sorted = state.units.filter((u) => u.alive).slice().sort((a, b) => a.py - b.py);
  for (const u of sorted) drawUnit(state, ctx, u, t);

  // Cursor brackets.
  if (state.phase === 'player') {
    const { cx, cy } = tileCenter(state.cursor.x, state.cursor.y);
    const s = TILE / 2 - 2 + Math.sin(t / 220) * 1.5;
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 2.5;
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      ctx.beginPath();
      ctx.moveTo(cx + sx * s, cy + sy * s - sy * 11);
      ctx.lineTo(cx + sx * s, cy + sy * s);
      ctx.lineTo(cx + sx * s - sx * 11, cy + sy * s);
      ctx.stroke();
    }
  }
}

function drawTile(ctx, x, y, t) {
  const px = MAP_X + x * TILE;
  const py = MAP_Y + y * TILE;
  const ch = terrainChar(x, y);
  const vary = tileHash(x, y, 1);
  const base = {
    '.': `rgb(${74 + vary * 14},${104 + vary * 16},${52 + vary * 10})`,
    '=': `rgb(${150 + vary * 18},${120 + vary * 14},${80 + vary * 10})`,
    'F': `rgb(${44 + vary * 10},${74 + vary * 12},${40 + vary * 8})`,
    'H': `rgb(${104 + vary * 14},${112 + vary * 12},${62 + vary * 10})`,
    'R': '#2b5f8a',
    'B': '#8a7a63',
    'C': `rgb(${116 + vary * 12},${108 + vary * 10},${96 + vary * 8})`,
    'G': '#7d7466',
  }[ch];
  ctx.fillStyle = base;
  ctx.fillRect(px, py, TILE, TILE);

  // Ground texture: speckles and grass blades, stable per tile.
  for (let i = 0; i < 9; i++) {
    const sx = px + 4 + tileHash(x, y, 10 + i) * (TILE - 8);
    const sy = py + 4 + tileHash(x, y, 30 + i) * (TILE - 8);
    if (ch === 'R') {
      ctx.strokeStyle = 'rgba(190,230,255,0.5)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(sx, sy, 4 + tileHash(x, y, 50 + i) * 4, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    } else if (ch === 'C' || ch === 'G' || ch === 'B') {
      ctx.fillStyle = 'rgba(40,34,28,0.25)';
      ctx.fillRect(sx, sy, 3, 2);
    } else {
      ctx.strokeStyle = ch === 'F' ? 'rgba(20,44,24,0.7)' : 'rgba(46,74,34,0.65)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - 2, sy - 5);
      ctx.moveTo(sx + 2, sy);
      ctx.lineTo(sx + 3, sy - 6);
      ctx.stroke();
    }
  }

  if (ch === 'F') {
    drawPine(ctx, px + 12, py + 36, 1.15);
    drawPine(ctx, px + 33, py + 40, 1.4);
    drawPine(ctx, px + 23, py + 28, 0.95);
  } else if (ch === 'H') {
    ctx.strokeStyle = 'rgba(70,80,44,0.8)';
    ctx.lineWidth = 2;
    for (const r of [8, 14, 20]) {
      ctx.beginPath();
      ctx.arc(px + TILE / 2, py + TILE + 6, r + 8, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }
    ctx.fillStyle = '#8d8d84';
    ctx.beginPath();
    ctx.moveTo(px + 30, py + 34);
    ctx.lineTo(px + 38, py + 24);
    ctx.lineTo(px + 43, py + 34);
    ctx.closePath();
    ctx.fill();
    text(ctx, '▲', px + 12, py + 12, '11px system-ui, sans-serif', 'rgba(255,240,200,0.75)', 'center');
  } else if (ch === 'R') {
    const g = ctx.createLinearGradient(px, py, px + TILE, py);
    g.addColorStop(0, 'rgba(20,60,110,0.55)');
    g.addColorStop(0.5, 'rgba(120,190,240,0.20)');
    g.addColorStop(1, 'rgba(20,60,110,0.55)');
    ctx.fillStyle = g;
    ctx.fillRect(px, py, TILE, TILE);
    // Banks.
    ctx.fillStyle = 'rgba(190,170,120,0.8)';
    ctx.fillRect(px, py, 3, TILE);
    ctx.fillRect(px + TILE - 3, py, 3, TILE);
  } else if (ch === 'B') {
    ctx.fillStyle = '#6e5a40';
    for (let i = 0; i < 5; i++) ctx.fillRect(px + 2, py + 3 + i * 9, TILE - 4, 6);
    ctx.fillStyle = '#54432e';
    ctx.fillRect(px + 1, py + 2, TILE - 2, 4);
    ctx.fillRect(px + 1, py + TILE - 6, TILE - 2, 4);
    ctx.fillStyle = '#3d2f1f';
    for (const bx of [5, TILE - 9]) {
      ctx.fillRect(px + bx, py, 4, 8);
      ctx.fillRect(px + bx, py + TILE - 8, 4, 8);
    }
  } else if (ch === '=') {
    ctx.strokeStyle = 'rgba(110,86,54,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px, py + 14); ctx.lineTo(px + TILE, py + 14);
    ctx.moveTo(px, py + TILE - 14); ctx.lineTo(px + TILE, py + TILE - 14);
    ctx.stroke();
  } else if (ch === 'C' || ch === 'G') {
    ctx.strokeStyle = 'rgba(52,46,40,0.55)';
    ctx.lineWidth = 1.2;
    for (let i = 1; i < 3; i++) {
      ctx.beginPath(); ctx.moveTo(px, py + i * 15); ctx.lineTo(px + TILE, py + i * 15); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(px + i * 15, py); ctx.lineTo(px + i * 15, py + TILE); ctx.stroke();
    }
    if (ch === 'G') {
      // Gate arch, portcullis and two torch flames.
      ctx.fillStyle = '#5c5347';
      ctx.fillRect(px + 3, py + 4, 8, TILE - 4);
      ctx.fillRect(px + TILE - 11, py + 4, 8, TILE - 4);
      ctx.fillRect(px + 3, py + 2, TILE - 6, 9);
      ctx.fillStyle = '#3a332b';
      for (let i = 0; i < 4; i++) ctx.fillRect(px + 15 + i * 5, py + 11, 2.4, TILE - 14);
      for (const fx of [px + 7, px + TILE - 7]) {
        const fg = ctx.createRadialGradient(fx, py + 8, 1, fx, py + 8, 11);
        fg.addColorStop(0, 'rgba(255,190,90,0.95)');
        fg.addColorStop(1, 'rgba(255,120,40,0)');
        ctx.fillStyle = fg;
        ctx.beginPath(); ctx.arc(fx, py + 8, 11, 0, Math.PI * 2); ctx.fill();
      }
      text(ctx, '⚑', px + TILE / 2, py - 2, '15px system-ui, sans-serif', GOLD, 'center');
    } else {
      ctx.fillStyle = 'rgba(224,78,57,0.85)';
      ctx.beginPath();
      ctx.moveTo(px + TILE - 8, py + 3);
      ctx.lineTo(px + TILE - 8, py + 15);
      ctx.lineTo(px + TILE - 17, py + 9);
      ctx.closePath();
      ctx.fill();
    }
  }

  ctx.strokeStyle = 'rgba(16,12,28,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}

function drawPine(ctx, cx, baseY, s) {
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(cx + 3, baseY + 2, 11 * s, 3.5 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#4a3220';
  ctx.fillRect(cx - 1.6 * s, baseY - 6 * s, 3.2 * s, 6 * s);
  const tiers = [[13, 0], [10, 9], [7, 17]];
  for (const [w, lift] of tiers) {
    ctx.fillStyle = lift === 17 ? '#3d6b3a' : lift === 9 ? '#2f5730' : '#24452a';
    ctx.beginPath();
    ctx.moveTo(cx - w * s, baseY - lift * s);
    ctx.lineTo(cx + w * s, baseY - lift * s);
    ctx.lineTo(cx, baseY - (lift + 13) * s);
    ctx.closePath();
    ctx.fill();
  }
}

function drawOverlays(state, ctx, t) {
  const sel = state.selected;
  if (!sel || state.phase !== 'player') return;
  // Threat (red) under movement (blue).
  if (state.threat && state.mode === 'move') {
    for (const k of state.threat) {
      if (state.reach && state.reach.has(k)) continue;
      const [x, y] = k.split(',').map(Number);
      ctx.fillStyle = 'rgba(255,70,55,0.24)';
      ctx.fillRect(MAP_X + x * TILE + 1, MAP_Y + y * TILE + 1, TILE - 2, TILE - 2);
      ctx.strokeStyle = 'rgba(255,110,90,0.55)';
      ctx.strokeRect(MAP_X + x * TILE + 2.5, MAP_Y + y * TILE + 2.5, TILE - 5, TILE - 5);
    }
  }
  if (state.reach && state.mode === 'move') {
    for (const k of state.reach.keys()) {
      const [x, y] = k.split(',').map(Number);
      if (x === sel.x && y === sel.y) continue;
      ctx.fillStyle = 'rgba(70,150,255,0.42)';
      ctx.fillRect(MAP_X + x * TILE + 1, MAP_Y + y * TILE + 1, TILE - 2, TILE - 2);
      ctx.strokeStyle = 'rgba(160,210,255,0.8)';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(MAP_X + x * TILE + 2.5, MAP_Y + y * TILE + 2.5, TILE - 5, TILE - 5);
    }
    // Path preview to the cursor tile, with its movement cost.
    if (state.pathPreview && state.pathPreview.length > 1) {
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 3;
      ctx.setLineDash([1, 7]);
      ctx.lineCap = 'round';
      ctx.beginPath();
      state.pathPreview.forEach((p, i) => {
        const { cx, cy } = tileCenter(p.x, p.y);
        if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
      });
      ctx.stroke();
      ctx.setLineDash([]);
      const dest = state.pathPreview[state.pathPreview.length - 1];
      const { cx, cy } = tileCenter(dest.x, dest.y);
      ctx.fillStyle = 'rgba(20,14,34,0.9)';
      ctx.beginPath(); ctx.arc(cx + 14, cy - 14, 9, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = GOLD; ctx.lineWidth = 1.2; ctx.stroke();
      text(ctx, String(state.pathCost), cx + 14, cy - 13, '700 11px system-ui, sans-serif', GOLD, 'center');
    }
  }
  // Enemies strikeable right now get pulsing brackets.
  const pulse = 2 + Math.sin(t / 160) * 1.6;
  for (const foe of state.strikeable || []) {
    const { cx, cy } = tileCenter(foe.x, foe.y);
    const s = TILE / 2 - 1 + pulse;
    ctx.strokeStyle = ENEMY_RED;
    ctx.lineWidth = 2.6;
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      ctx.beginPath();
      ctx.moveTo(cx + sx * s, cy + sy * s - sy * 10);
      ctx.lineTo(cx + sx * s, cy + sy * s);
      ctx.lineTo(cx + sx * s - sx * 10, cy + sy * s);
      ctx.stroke();
    }
  }
  // Area-weapon splash preview: orange cross around the aim tile.
  if (state.aoePreview) {
    const { x, y } = state.aoePreview;
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const tx = x + dx;
      const ty = y + dy;
      if (tx < 0 || tx >= COLS || ty < 0 || ty >= ROWS) continue;
      ctx.fillStyle = dx === 0 && dy === 0 ? 'rgba(255,140,40,0.55)' : 'rgba(255,140,40,0.38)';
      ctx.fillRect(MAP_X + tx * TILE + 1, MAP_Y + ty * TILE + 1, TILE - 2, TILE - 2);
      ctx.strokeStyle = 'rgba(255,190,90,0.95)';
      ctx.lineWidth = 1.8;
      ctx.strokeRect(MAP_X + tx * TILE + 2.5, MAP_Y + ty * TILE + 2.5, TILE - 5, TILE - 5);
      const { cx, cy } = tileCenter(tx, ty);
      text(ctx, '✦', cx, cy + 15, '13px system-ui, sans-serif', 'rgba(255,220,150,0.95)', 'center');
    }
  }
  // Healable allies glow green in action mode.
  for (const ally of state.healable || []) {
    const { cx, cy } = tileCenter(ally.x, ally.y);
    ctx.strokeStyle = '#7ee787';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(cx, cy + 4, 19 + Math.sin(t / 200) * 1.5, 0, Math.PI * 2);
    ctx.stroke();
    text(ctx, '+', cx + 15, cy - 13, '700 16px system-ui, sans-serif', '#7ee787', 'center');
  }
}

// ---------- unit figures ----------

function drawUnit(state, ctx, u, t) {
  const cx = MAP_X + u.px * TILE + TILE / 2;
  const cy = MAP_Y + u.py * TILE + TILE / 2;
  const bob = state.shotFreeze ? 0 : Math.sin(t / 420 + u.id * 1.7) * 1.1;
  // Team ring at the feet.
  ctx.strokeStyle = u.side === 'player' ? 'rgba(87,182,255,0.95)' : 'rgba(255,106,85,0.95)';
  ctx.lineWidth = state.selected && state.selected.id === u.id ? 3.4 : 2.2;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 17, 16, 6, 0, 0, Math.PI * 2);
  ctx.stroke();
  if (state.selected && state.selected.id === u.id) {
    ctx.strokeStyle = 'rgba(232,182,76,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 17, 19 + Math.sin(t / 180) * 1.6, 7.4, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  drawFigure(ctx, u, cx, cy + bob, 1);
  if (u.done && u.side === 'player' && state.phase === 'player') {
    ctx.fillStyle = 'rgba(24,20,40,0.45)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 2, 17, 21, 0, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, '✓', cx + 14, cy - 14, '700 13px system-ui, sans-serif', '#bfe3ff', 'center');
  }
  // HP bar and number above the head.
  hpBar(ctx, cx - 17, cy - 27, 34, 5, u);
  text(ctx, String(u.hp), cx + 21, cy - 24, '700 10px system-ui, sans-serif',
    u.hp <= u.maxHp * 0.3 ? '#ff9a86' : INK, 'left');
  // Class badge.
  ctx.fillStyle = u.side === 'player' ? '#1d4e79' : '#6e2a22';
  ctx.strokeStyle = 'rgba(243,233,210,0.8)';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(cx - 16, cy + 15, 7.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  text(ctx, CLASSES[u.cls].glyph, cx - 16, cy + 15.5, '700 10px system-ui, sans-serif', INK, 'center');
  if (u.captain) text(ctx, '★', cx + 15, cy + 14, '13px system-ui, sans-serif', GOLD, 'center');
  if (u.boss) text(ctx, '☠', cx + 15, cy + 14, '12px system-ui, sans-serif', '#ffb3a3', 'center');
}

// A little painted figure: cloak, headgear and weapon per class. `s` scales
// it for the unit-card portrait.
export function drawFigure(ctx, u, cx, cy, s) {
  const c = CLASSES[u.cls];
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(1, 18, 13, 4.4, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cloak body with a darker hem.
  const body = ctx.createLinearGradient(0, -8, 0, 18);
  body.addColorStop(0, c.cloak);
  body.addColorStop(1, shade(c.cloak, -42));
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-6, -7);
  ctx.quadraticCurveTo(-12, 6, -11, 17);
  ctx.quadraticCurveTo(0, 20, 11, 17);
  ctx.quadraticCurveTo(12, 6, 6, -7);
  ctx.quadraticCurveTo(0, -10, -6, -7);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.4)';
  ctx.lineWidth = 1;
  ctx.stroke();
  // Chest trim and belt.
  ctx.strokeStyle = c.trim;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-5, -6); ctx.lineTo(0, 2); ctx.lineTo(5, -6);
  ctx.stroke();
  ctx.fillStyle = '#3a2a1c';
  ctx.fillRect(-8, 8, 16, 3);
  ctx.fillStyle = c.trim;
  ctx.fillRect(-2, 8.4, 4, 2.2);
  // Shield arm for the heavies.
  if (u.cls === 'knight' || u.cls === 'warden' || u.cls === 'brute') {
    ctx.fillStyle = u.side === 'player' ? '#33567e' : '#4c3a34';
    ctx.strokeStyle = c.trim;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-15, -4);
    ctx.lineTo(-7, -4);
    ctx.lineTo(-7, 8);
    ctx.quadraticCurveTo(-11, 13, -15, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    text(ctx, u.side === 'player' ? '✦' : '✚', -11, 3, '9px system-ui, sans-serif', c.trim, 'center');
  }
  drawWeapon(ctx, u, c);
  // Head.
  ctx.fillStyle = c.skin;
  ctx.beginPath();
  ctx.arc(0, -13, 6.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 0.8;
  ctx.stroke();
  // Eyes.
  ctx.fillStyle = '#241a12';
  ctx.fillRect(-3.4, -13.6, 1.7, 1.7);
  ctx.fillRect(1.8, -13.6, 1.7, 1.7);
  drawHeadgear(ctx, u, c);
  ctx.restore();
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp((n >> 16) + amt, 0, 255);
  const g = clamp(((n >> 8) & 0xff) + amt, 0, 255);
  const b = clamp((n & 0xff) + amt, 0, 255);
  return `rgb(${r},${g},${b})`;
}

function drawHeadgear(ctx, u, c) {
  switch (u.cls) {
    case 'knight': // silver helm, gold plume
      ctx.fillStyle = '#b9c4cf';
      ctx.beginPath(); ctx.arc(0, -14.5, 6.8, Math.PI, 0); ctx.fill();
      ctx.fillRect(-6.8, -15, 13.6, 2.6);
      ctx.fillStyle = c.trim;
      ctx.beginPath();
      ctx.moveTo(0, -21); ctx.quadraticCurveTo(8, -24, 10, -17); ctx.quadraticCurveTo(4, -18, 0, -18);
      ctx.fill();
      break;
    case 'warden': // horned helm
      ctx.fillStyle = '#3c3c46';
      ctx.beginPath(); ctx.arc(0, -14.5, 7, Math.PI, 0); ctx.fill();
      ctx.fillRect(-7, -15, 14, 3);
      ctx.strokeStyle = '#d8cfb8';
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(-6, -18); ctx.quadraticCurveTo(-12, -20, -13, -25); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(6, -18); ctx.quadraticCurveTo(12, -20, 13, -25); ctx.stroke();
      break;
    case 'mage': // tall pointed hat
      ctx.fillStyle = shade(c.cloak, -18);
      ctx.beginPath();
      ctx.moveTo(-8, -16); ctx.lineTo(8, -16); ctx.lineTo(2, -34); ctx.closePath();
      ctx.fill();
      ctx.fillStyle = c.trim;
      ctx.fillRect(-8, -17.4, 16, 2.6);
      text(ctx, '✦', 0, -24, '9px system-ui, sans-serif', '#ffe9b8', 'center');
      break;
    case 'hexer': // pale veil
      ctx.fillStyle = 'rgba(220,228,220,0.92)';
      ctx.beginPath();
      ctx.moveTo(-7, -19); ctx.quadraticCurveTo(0, -24, 7, -19);
      ctx.lineTo(8, -4); ctx.quadraticCurveTo(0, -8, -8, -4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#241a12';
      ctx.fillRect(-3.4, -13.6, 1.7, 1.7);
      ctx.fillRect(1.8, -13.6, 1.7, 1.7);
      break;
    case 'cleric': // white hood, gold circlet
      ctx.fillStyle = '#f0e7d2';
      ctx.beginPath(); ctx.arc(0, -13.5, 7.4, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
      ctx.fillRect(-7.4, -14, 3, 9);
      ctx.fillRect(4.4, -14, 3, 9);
      ctx.strokeStyle = c.trim;
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(0, -14.5, 6.6, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
      break;
    case 'archer':
    case 'scout':
    case 'raider': // hood
      ctx.fillStyle = shade(c.cloak, -24);
      ctx.beginPath(); ctx.arc(0, -13.5, 7.4, Math.PI * 0.9, Math.PI * 2.1); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-7, -13); ctx.lineTo(-9, -2); ctx.lineTo(-4.5, -6); ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(7, -13); ctx.lineTo(9, -2); ctx.lineTo(4.5, -6); ctx.closePath(); ctx.fill();
      break;
    case 'brute': // bald, beard, headband
      ctx.fillStyle = c.hair;
      ctx.beginPath(); ctx.arc(0, -9.5, 5.6, 0.15 * Math.PI, 0.85 * Math.PI); ctx.fill();
      ctx.fillStyle = c.trim;
      ctx.fillRect(-6.6, -17.5, 13.2, 2.6);
      break;
    default: // crossbow cap
      ctx.fillStyle = shade(c.cloak, -20);
      ctx.beginPath(); ctx.arc(0, -15, 6.8, Math.PI, 0); ctx.fill();
      ctx.fillRect(-6.8, -15.6, 15, 2.2);
  }
}

function drawWeapon(ctx, u, c) {
  ctx.lineCap = 'round';
  switch (u.cls) {
    case 'knight': { // raised sword
      ctx.strokeStyle = '#dfe7ee'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(11, 4); ctx.lineTo(19, -14); ctx.stroke();
      ctx.strokeStyle = c.trim; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(8, 1); ctx.lineTo(14, 6); ctx.stroke();
      ctx.strokeStyle = '#4a3220';
      ctx.beginPath(); ctx.moveTo(11, 4); ctx.lineTo(8.5, 9); ctx.stroke();
      break;
    }
    case 'archer': { // bow and nocked arrow
      ctx.strokeStyle = '#6e4a26'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.arc(10, -2, 13, -1.15, 1.15); ctx.stroke();
      ctx.strokeStyle = 'rgba(240,235,220,0.85)'; ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(10 + 13 * Math.cos(-1.15), -2 + 13 * Math.sin(-1.15));
      ctx.lineTo(10 + 13 * Math.cos(1.15), -2 + 13 * Math.sin(1.15));
      ctx.stroke();
      ctx.strokeStyle = '#d8cfb8'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(4, -2); ctx.lineTo(21, -2); ctx.stroke();
      ctx.fillStyle = '#dfe7ee';
      ctx.beginPath(); ctx.moveTo(21, -4); ctx.lineTo(25, -2); ctx.lineTo(21, 0); ctx.fill();
      break;
    }
    case 'mage':
    case 'hexer': { // staff with glowing orb
      ctx.strokeStyle = '#4a3220'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(12, 14); ctx.lineTo(14, -16); ctx.stroke();
      const orb = ctx.createRadialGradient(14, -19, 1, 14, -19, 9);
      const glow = u.cls === 'mage' ? '255,150,60' : '120,240,190';
      orb.addColorStop(0, `rgba(${glow},1)`);
      orb.addColorStop(0.45, `rgba(${glow},0.75)`);
      orb.addColorStop(1, `rgba(${glow},0)`);
      ctx.fillStyle = orb;
      ctx.beginPath(); ctx.arc(14, -19, 9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff3d6';
      ctx.beginPath(); ctx.arc(14, -19, 3.2, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'cleric': { // sun mace
      ctx.strokeStyle = '#6e4a26'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(10, 8); ctx.lineTo(16, -6); ctx.stroke();
      ctx.fillStyle = c.trim;
      ctx.beginPath(); ctx.arc(17, -9, 5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = c.trim; ctx.lineWidth = 1.8;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(17 + Math.cos(a) * 5, -9 + Math.sin(a) * 5);
        ctx.lineTo(17 + Math.cos(a) * 8, -9 + Math.sin(a) * 8);
        ctx.stroke();
      }
      break;
    }
    case 'scout':
    case 'raider': { // twin daggers
      ctx.strokeStyle = '#dfe7ee'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(10, 2); ctx.lineTo(17, -7); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-10, 2); ctx.lineTo(-17, -6); ctx.stroke();
      ctx.strokeStyle = '#4a3220';
      ctx.beginPath(); ctx.moveTo(10, 2); ctx.lineTo(8, 7); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-10, 2); ctx.lineTo(-8, 7); ctx.stroke();
      break;
    }
    case 'brute': { // notched axe
      ctx.strokeStyle = '#5a3d22'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(10, 10); ctx.lineTo(15, -10); ctx.stroke();
      ctx.fillStyle = '#aeb9c2';
      ctx.beginPath();
      ctx.moveTo(15, -13); ctx.quadraticCurveTo(24, -10, 23, -1);
      ctx.quadraticCurveTo(18, -4, 15, -3);
      ctx.closePath(); ctx.fill();
      break;
    }
    case 'warden': { // tower maul
      ctx.strokeStyle = '#4a3220'; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.moveTo(10, 12); ctx.lineTo(16, -8); ctx.stroke();
      ctx.fillStyle = '#5c5c66';
      ctx.strokeStyle = c.trim; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.roundRect(10, -17, 13, 10, 2); ctx.fill(); ctx.stroke();
      break;
    }
    default: { // crossbow
      ctx.strokeStyle = '#6e4a26'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(20, 0); ctx.stroke();
      ctx.beginPath(); ctx.arc(20, 0, 8, -1.2, 1.2); ctx.stroke();
      ctx.strokeStyle = 'rgba(240,235,220,0.8)'; ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(20 + 8 * Math.cos(-1.2), 8 * Math.sin(-1.2));
      ctx.lineTo(20 + 8 * Math.cos(1.2), 8 * Math.sin(1.2));
      ctx.stroke();
    }
  }
}

// ---------- right panel ----------

function drawTurnOrder(state, ctx, t) {
  const x0 = PANEL_X + 14;
  text(ctx, 'TURN ORDER', x0, MAP_Y + 14, '700 11px system-ui, sans-serif', GOLD);
  text(ctx, 'fastest acts first in each phase', x0 + 92, MAP_Y + 14, '11px system-ui, sans-serif', MUTED);
  const order = turnOrder(state);
  const nextUp = order.find((u) => u.side === state.phase && !u.done);
  const chipW = 53;
  order.forEach((u, i) => {
    const x = x0 + i * (chipW + 2.4);
    const y = MAP_Y + 24;
    const isNext = nextUp && u.id === nextUp.id;
    const isSel = state.selected && state.selected.id === u.id;
    ctx.fillStyle = u.done && u.side === state.phase ? 'rgba(70,64,92,0.55)'
      : u.side === 'player' ? 'rgba(29,78,121,0.75)' : 'rgba(110,42,34,0.75)';
    ctx.strokeStyle = isSel ? GOLD : isNext ? 'rgba(255,240,200,0.9)' : 'rgba(243,233,210,0.22)';
    ctx.lineWidth = isSel || isNext ? 2 : 1;
    ctx.beginPath();
    ctx.roundRect(x, y, chipW, 44, 6);
    ctx.fill();
    ctx.stroke();
    if (isNext && !state.shotFreeze) {
      text(ctx, '▼', x + chipW / 2, y - 4 + Math.sin(t / 200) * 1.4, '10px system-ui, sans-serif', GOLD, 'center');
    }
    text(ctx, CLASSES[u.cls].glyph, x + 9, y + 13, '700 12px Georgia, serif', GOLD, 'center');
    text(ctx, u.short, x + 34, y + 13, '600 10px system-ui, sans-serif', INK, 'center');
    text(ctx, 'SPD ' + u.spd, x + chipW / 2, y + 26, '9.5px system-ui, sans-serif', MUTED, 'center');
    hpBar(ctx, x + 5, y + 34, chipW - 10, 4.5, u);
    if (u.done && u.side === state.phase) {
      text(ctx, '✓', x + chipW - 8, y + 10, '700 11px system-ui, sans-serif', '#bfe3ff', 'center');
    }
  });
}

function focusUnit(state) {
  const under = unitAt(state, state.cursor.x, state.cursor.y);
  return state.selected || under || state.units.find((u) => u.captain && u.alive) || state.units[0];
}

function drawUnitCard(state, ctx) {
  const u = focusUnit(state);
  const x = PANEL_X + 14;
  const y = MAP_Y + 78;
  const w = 332;
  const h = 152;
  panel(ctx, x, y, w, h, u.side === 'player' ? 'rgba(24,38,66,0.92)' : 'rgba(58,28,30,0.92)');
  // Portrait.
  ctx.fillStyle = 'rgba(10,8,20,0.55)';
  ctx.strokeStyle = 'rgba(201,162,39,0.5)';
  ctx.beginPath();
  ctx.roundRect(x + 10, y + 10, 74, 96, 7);
  ctx.fill();
  ctx.stroke();
  const sky = ctx.createLinearGradient(0, y + 10, 0, y + 106);
  sky.addColorStop(0, 'rgba(70,50,110,0.8)');
  sky.addColorStop(1, 'rgba(190,90,50,0.55)');
  ctx.fillStyle = sky;
  ctx.beginPath();
  ctx.roundRect(x + 11, y + 11, 72, 94, 6);
  ctx.fill();
  drawFigure(ctx, u, x + 47, y + 62, 1.55);
  text(ctx, u.name + (u.captain ? ' ★' : u.boss ? ' ☠' : ''), x + 94, y + 20,
    '700 17px Georgia, serif', INK);
  text(ctx, CLASSES[u.cls].title + ' · ' + (u.side === 'player' ? 'Emberline Wardens' : 'Ashen Company'),
    x + 94, y + 39, '11.5px system-ui, sans-serif', MUTED);
  text(ctx, `HP ${u.hp}/${u.maxHp}`, x + 94, y + 57, '700 12px system-ui, sans-serif', INK);
  hpBar(ctx, x + 152, y + 53, 150, 8, u);
  const stats = [
    ['MOV', u.move], ['ATK', u.atk], ['DEF', u.def],
    ['SPD', u.spd], ['CRIT', u.crit + '%'], ['RNG', u.range[0] === u.range[1] ? u.range[0] : u.range[0] + '–' + u.range[1]],
  ];
  stats.forEach(([label, value], i) => {
    const sx = x + 94 + (i % 3) * 76;
    const sy = y + 78 + Math.floor(i / 3) * 24;
    text(ctx, label, sx, sy, '700 10px system-ui, sans-serif', GOLD);
    text(ctx, String(value), sx + 40, sy, '700 14px system-ui, sans-serif', INK);
  });
  text(ctx, '⚔ ' + CLASSES[u.cls].weapon, x + 12, y + 122, '600 12px system-ui, sans-serif', '#ffe9b8');
  wrapText(ctx, CLASSES[u.cls].ability, x + 12, y + 139, w - 24, 12.5, '11.5px system-ui, sans-serif', MUTED);
  const ground = terrainAt(u.x, u.y);
  text(ctx, `On ${ground.name}${ground.def ? ' +' + ground.def + ' DEF' : ''}`, x + w - 12, y + 122, '11px system-ui, sans-serif', MUTED, 'right');
}

function wrapText(ctx, str, x, y, maxW, lineH, font, color) {
  ctx.font = font;
  const words = str.split(' ');
  let line = '';
  let ly = y;
  for (const word of words) {
    if (ctx.measureText(line + word).width > maxW && line) {
      text(ctx, line.trim(), x, ly, font, color);
      line = '';
      ly += lineH;
    }
    line += word + ' ';
  }
  if (line.trim()) text(ctx, line.trim(), x, ly, font, color);
  return ly;
}

function drawForecastBox(state, ctx) {
  const x = PANEL_X + 358;
  const y = MAP_Y + 78;
  const w = 316;
  const h = 152;
  const f = state.forecast;
  if (!f) {
    panel(ctx, x, y, w, h);
    text(ctx, 'THE FORD AT DUSK', x + 14, y + 20, '700 13px Georgia, serif', GOLD);
    const lines = [
      'Blue tiles: where the selected warden can move.',
      'Red tiles: where they can strike this turn.',
      'Pinewood +2 DEF · hills +1 ATK · fort +3 DEF.',
      'The river can only be crossed at the stone ford.',
      'Bows cannot shoot point-blank. Mages splash.',
      'Ansel mends allies. Rook crits. Sera must live.',
    ];
    lines.forEach((line, i) => {
      text(ctx, '•  ' + line, x + 14, y + 44 + i * 17, '12px system-ui, sans-serif', INK);
    });
    return;
  }
  panel(ctx, x, y, w, h, 'rgba(62,36,30,0.94)');
  text(ctx, f.title || 'COMBAT FORECAST', x + 14, y + 18, '700 12px system-ui, sans-serif', GOLD);
  const { att, def, mine, counter } = f;
  // Attacker column vs defender column.
  drawFigure(ctx, att, x + 44, y + 62, 1.05);
  drawFigure(ctx, def, x + w - 44, y + 62, 1.05);
  text(ctx, att.short, x + 44, y + 94, '700 12px system-ui, sans-serif', '#bfe3ff', 'center');
  text(ctx, def.short, x + w - 44, y + 94, '700 12px system-ui, sans-serif', '#ffc4b8', 'center');
  hpBar(ctx, x + 20, y + 104, 48, 5, att);
  hpBar(ctx, x + w - 68, y + 104, 48, 5, def);
  text(ctx, `${att.hp} HP`, x + 44, y + 118, '10.5px system-ui, sans-serif', MUTED, 'center');
  text(ctx, `${def.hp} HP`, x + w - 44, y + 118, '10.5px system-ui, sans-serif', MUTED, 'center');
  text(ctx, 'VS', x + w / 2, y + 52, '700 15px Georgia, serif', GOLD, 'center');
  const rows = [
    ['DMG', mine.dmg, counter ? counter.dmg : '—'],
    ['HIT', mine.hit + '%', counter ? counter.hit + '%' : '—'],
    ['CRIT', mine.crit + '%', counter ? counter.crit + '%' : '—'],
  ];
  rows.forEach(([label, a, b], i) => {
    const ry = y + 76 + i * 19;
    text(ctx, String(a), x + w / 2 - 34, ry, '700 14px system-ui, sans-serif', '#bfe3ff', 'center');
    text(ctx, label, x + w / 2, ry, '700 10px system-ui, sans-serif', MUTED, 'center');
    text(ctx, String(b), x + w / 2 + 34, ry, '700 14px system-ui, sans-serif', '#ffc4b8', 'center');
  });
  const verdict = f.note || (mine.dmg >= def.hp
    ? `${def.short} falls if the blow lands!`
    : counter ? 'They will counterattack if they stand.' : 'No counterattack possible.');
  text(ctx, verdict, x + w / 2, y + h - 14, 'italic 11.5px Georgia, serif', '#ffe9b8', 'center');
}

function drawActionRow(state, ctx) {
  const x = PANEL_X + 14;
  const y = MAP_Y + 240;
  state.actionRects = [];
  if (state.actions && state.actions.length) {
    let bx = x;
    state.actions.forEach((action, i) => {
      const w = 118;
      const rect = { x: bx, y, w, h: 36, id: action.id };
      state.actionRects.push(rect);
      ctx.fillStyle = action.id === 'attack' ? 'rgba(150,52,40,0.9)'
        : action.id === 'heal' ? 'rgba(38,110,62,0.9)'
        : action.id === 'seize' ? 'rgba(160,116,30,0.95)' : 'rgba(52,46,80,0.92)';
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(bx, y, w, 36, 7);
      ctx.fill();
      ctx.stroke();
      text(ctx, `${i + 1}  ${action.label}`, bx + w / 2, y + 13, '700 13.5px system-ui, sans-serif', INK, 'center');
      text(ctx, action.sub || '', bx + w / 2, y + 27, '10px system-ui, sans-serif', 'rgba(243,233,210,0.8)', 'center');
      bx += w + 10;
    });
    text(ctx, 'Esc: step back', bx + 4, y + 18, '11px system-ui, sans-serif', MUTED);
  } else {
    const hint = state.phase === 'enemy' ? 'The Ashen Company moves…'
      : state.selected ? `${state.selected.name}: click a blue tile to move, a bracketed foe to strike.`
      : 'Select a warden — click them, or Tab through the turn order.';
    text(ctx, hint, x, y + 16, 'italic 13px Georgia, serif', '#ffe9b8');
  }
}

function drawLog(state, ctx) {
  const x = PANEL_X + 14;
  const y = MAP_Y + 288;
  const w = PANEL_W - 28;
  const h = 92;
  panel(ctx, x, y, w, h, 'rgba(18,14,32,0.92)');
  text(ctx, 'BATTLE LOG', x + 12, y + 13, '700 10.5px system-ui, sans-serif', GOLD);
  const lines = state.log.slice(-5);
  lines.forEach((entry, i) => {
    const color = entry.kind === 'player' ? '#bfe3ff'
      : entry.kind === 'enemy' ? '#ffc4b8'
      : entry.kind === 'heal' ? '#a9e8b4'
      : entry.kind === 'system' ? GOLD : INK;
    text(ctx, entry.text, x + 12, y + 31 + i * 14.5, '12px system-ui, sans-serif', color);
  });
}

function drawBanner(state, ctx) {
  const w = 470;
  const x = MAP_X + (COLS * TILE - w) / 2;
  const y = state.banner.pos === 'bottom' ? MAP_Y + ROWS * TILE - 74 : MAP_Y + 16;
  ctx.fillStyle = 'rgba(18,12,34,0.88)';
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(x, y, w, 58, 9);
  ctx.fill();
  ctx.stroke();
  text(ctx, state.banner.title, x + w / 2, y + 21, '700 19px Georgia, serif', GOLD, 'center');
  text(ctx, state.banner.sub, x + w / 2, y + 42, '12.5px system-ui, sans-serif', INK, 'center');
}

function drawFloats(state, ctx, t) {
  for (const f of state.floats) {
    const age = t - f.born;
    if (age < 0 || age > 1500) continue;
    const { cx, cy } = tileCenter(f.x, f.y);
    const rise = (age / 1500) * 30;
    const alpha = age < 1100 ? 1 : 1 - (age - 1100) / 400;
    ctx.font = '800 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = `rgba(10,8,18,${0.75 * alpha})`;
    ctx.fillText(f.text, cx + 1.5, cy - 34 - rise + 1.5);
    ctx.fillStyle = f.color;
    ctx.globalAlpha = alpha;
    ctx.fillText(f.text, cx, cy - 34 - rise);
    ctx.globalAlpha = 1;
  }
}

function drawEndOverlay(state, ctx) {
  const won = state.phase === 'won';
  ctx.fillStyle = 'rgba(12,8,24,0.72)';
  ctx.fillRect(0, 0, W, H);
  const w = 560;
  const h = 330;
  const x = (W - w) / 2;
  const y = (H - h) / 2;
  panel(ctx, x, y, w, h, won ? 'rgba(34,30,58,0.97)' : 'rgba(48,24,30,0.97)');
  text(ctx, won ? '⚑  VICTORY AT THE FORD' : 'THE FORD IS LOST', W / 2 - 26, y + 44,
    '700 30px Georgia, serif', won ? GOLD : ENEMY_RED, 'center');
  text(ctx, won
    ? (state.seized ? 'The gate is yours and the road east lies open.' : 'The Ashen Company breaks and flees into the pines.')
    : state.loseReason || 'The wardens fall back across the river.',
  W / 2, y + 76, 'italic 14px Georgia, serif', INK, 'center');
  const standing = state.units.filter((u) => u.alive && u.side === 'player');
  const mvp = state.units.filter((u) => u.side === 'player')
    .slice().sort((a, b) => b.dmgDealt + b.healsDone - (a.dmgDealt + a.healsDone))[0];
  const rows = [
    ['Turns taken', state.turn],
    ['Wardens standing', standing.length + ' / 5'],
    ['Ashen Company routed', state.stats.kills + ' / 7'],
    ['Damage dealt', state.stats.damage],
    ['Healing done', state.stats.healing],
    ['MVP', mvp ? `${mvp.name} (${mvp.dmgDealt} dmg, ${mvp.kills} falls)` : '—'],
  ];
  rows.forEach(([label, value], i) => {
    const ry = y + 106 + i * 25;
    text(ctx, label, x + 90, ry, '13px system-ui, sans-serif', MUTED);
    text(ctx, String(value), x + w - 90, ry, '700 15px system-ui, sans-serif', INK, 'right');
    ctx.strokeStyle = 'rgba(243,233,210,0.12)';
    ctx.beginPath();
    ctx.moveTo(x + 90, ry + 13);
    ctx.lineTo(x + w - 90, ry + 13);
    ctx.stroke();
  });
  if (won) {
    const grade = state.turn <= 6 && standing.length === 5 ? 'S'
      : state.turn <= 8 && standing.length >= 4 ? 'A'
      : standing.length >= 3 ? 'B' : 'C';
    ctx.fillStyle = 'rgba(232,182,76,0.18)';
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x + w - 66, y + 52, 30, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    text(ctx, grade, x + w - 66, y + 53, '700 30px Georgia, serif', GOLD, 'center');
  }
  // Survivors parade along the bottom of the panel.
  standing.forEach((u, i) => {
    drawFigure(ctx, u, x + w / 2 + (i - (standing.length - 1) / 2) * 64, y + h - 48, 1.0);
  });
  text(ctx, 'Press R or click to play again', W / 2, y + h - 16, '600 12.5px system-ui, sans-serif', MUTED, 'center');
}
