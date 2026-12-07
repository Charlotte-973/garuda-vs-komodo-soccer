// pitch.js — the field itself: dimensions, markings, goals, and how to draw them.
// Everything here is drawn with canvas paths; no images, no network.
export const CANVAS_W = 1280;
export const CANVAS_H = 720;

// The playing field, in canvas pixels. The stands live in the margin around it.
export const PITCH = {
  x: 96,
  y: 96,
  w: 1088,
  h: 528,
  line: '#f4f7ee',
  grassA: '#3d9b4f',
  grassB: '#379147',
  surround: '#2c6e3a',
  stand: '#1d4d29',
};

export const GOAL = {
  halfHeight: 72, // half the goal mouth, in pixels
  depth: 26, // how deep the net sticks out past the line
  post: 5,
  crossbarHeight: 46, // ball height (z) under which a goal counts
};

export const MATCH_LENGTH = 120; // seconds of match clock

/** Centre of the pitch. */
export function pitchCentre() {
  return { x: PITCH.x + PITCH.w / 2, y: PITCH.y + PITCH.h / 2 };
}

/** The goal line a team attacks: team 0 attacks right, team 1 attacks left. */
export function attackGoalX(team) {
  return team === 0 ? PITCH.x + PITCH.w : PITCH.x;
}

/** The goal mouth (top and bottom post y) for the goal at the given x. */
export function goalMouth() {
  const cy = PITCH.y + PITCH.h / 2;
  return { top: cy - GOAL.halfHeight, bottom: cy + GOAL.halfHeight, cy };
}

/** True when (x, y) is inside the playing field. */
export function insidePitch(x, y) {
  return x >= PITCH.x && x <= PITCH.x + PITCH.w && y >= PITCH.y && y <= PITCH.y + PITCH.h;
}

/** Clamp a point to the field, leaving room for a body radius. */
export function clampToPitch(x, y, r) {
  return {
    x: Math.max(PITCH.x + r, Math.min(PITCH.x + PITCH.w - r, x)),
    y: Math.max(PITCH.y + r, Math.min(PITCH.y + PITCH.h - r, y)),
  };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawGoal(ctx, side) {
  // side: -1 = left goal, +1 = right goal. The net is drawn outside the line.
  const { top, bottom } = goalMouth();
  const gx = side < 0 ? PITCH.x : PITCH.x + PITCH.w;
  const nx = side < 0 ? gx - GOAL.depth : gx;
  const nw = GOAL.depth;
  // Net box.
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(Math.min(nx, gx), top, nw, bottom - top);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const yy = top + ((bottom - top) / 4) * i;
    ctx.beginPath();
    ctx.moveTo(nx, yy);
    ctx.lineTo(gx, yy);
    ctx.stroke();
  }
  for (let i = 0; i <= 2; i++) {
    const xx = nx + (nw / 2) * i;
    ctx.beginPath();
    ctx.moveTo(xx, top);
    ctx.lineTo(xx, bottom);
    ctx.stroke();
  }
  // Posts and crossbar.
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(gx - GOAL.post / 2, top - GOAL.post / 2, GOAL.post, GOAL.post);
  ctx.fillRect(gx - GOAL.post / 2, bottom - GOAL.post / 2, GOAL.post, GOAL.post);
  ctx.fillRect(gx - GOAL.post / 2, top, GOAL.post, bottom - top);
}

/** Draw the stands, grass stripes, lines, boxes and goals. */
export function drawPitch(ctx) {
  // Surround + stands.
  ctx.fillStyle = PITCH.stand;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.fillStyle = PITCH.surround;
  roundRect(ctx, PITCH.x - 34, PITCH.y - 34, PITCH.w + 68, PITCH.h + 68, 18);
  ctx.fill();

  // Grass stripes.
  const stripes = 12;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? PITCH.grassA : PITCH.grassB;
    ctx.fillRect(PITCH.x + (PITCH.w / stripes) * i, PITCH.y, PITCH.w / stripes + 1, PITCH.h);
  }

  const { x, y, w, h } = PITCH;
  const cx = x + w / 2;
  const cy = y + h / 2;

  ctx.strokeStyle = PITCH.line;
  ctx.fillStyle = PITCH.line;
  ctx.lineWidth = 3;

  // Outer boundary.
  ctx.strokeRect(x, y, w, h);
  // Halfway line and centre circle + spot.
  ctx.beginPath();
  ctx.moveTo(cx, y);
  ctx.lineTo(cx, y + h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 4, 0, Math.PI * 2);
  ctx.fill();

  // Penalty boxes, six-yard boxes and penalty spots, both ends.
  for (const side of [-1, 1]) {
    const bx = side < 0 ? x : x + w;
    const dir = side < 0 ? 1 : -1;
    ctx.strokeRect(Math.min(bx, bx + dir * 168), cy - 132, 168, 264);
    ctx.strokeRect(Math.min(bx, bx + dir * 66), cy - 78, 66, 156);
    ctx.beginPath();
    ctx.arc(bx + dir * 118, cy, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty arc.
    ctx.beginPath();
    ctx.arc(bx + dir * 118, cy, 62, side < 0 ? -0.93 : Math.PI - 0.93, side < 0 ? 0.93 : Math.PI + 0.93);
    ctx.stroke();
    // Corner arcs (quarter-circles inside the pitch).
    const corners = [
      { cx: x, cy: y, a0: 0, a1: Math.PI / 2 },
      { cx: x + w, cy: y, a0: Math.PI / 2, a1: Math.PI },
      { cx: x + w, cy: y + h, a0: Math.PI, a1: Math.PI * 1.5 },
      { cx: x, cy: y + h, a0: Math.PI * 1.5, a1: Math.PI * 2 },
    ];
    for (const c of corners) {
      ctx.beginPath();
      ctx.arc(c.cx, c.cy, 16, c.a0, c.a1);
      ctx.stroke();
    }
  }

  drawGoal(ctx, -1);
  drawGoal(ctx, 1);
}
