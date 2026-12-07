// ball.js — the ball: its physics (roll, bounce, rising shots), goal detection,
// and how it is drawn (with a shadow that shrinks as it rises, so height reads).
import { PITCH, GOAL, goalMouth } from './pitch.js';

export const BALL_R = 9;

/** A fresh ball at the centre spot, dead still. */
export function createBall() {
  return {
    x: PITCH.x + PITCH.w / 2,
    y: PITCH.y + PITCH.h / 2,
    z: 0, // height above the grass
    vx: 0,
    vy: 0,
    vz: 0,
    owner: null, // the player dribbling it, or null while it travels
    spin: 0,
    trail: [], // recent positions, for the motion streak
  };
}

function ballSpeed(ball) {
  return Math.hypot(ball.vx, ball.vy);
}

/**
 * Step the ball one frame. Returns 'goal-home' / 'goal-away' when the ball crosses
 * a goal line inside the mouth and under the bar, 'post' when it rattles the
 * woodwork, or null. `onEvent` receives gameplay events for sound and the banner.
 */
export function updateBall(ball, dt, onEvent) {
  if (ball.owner) {
    // Dribbling: the ball rides just ahead of its owner's facing direction.
    const p = ball.owner;
    const ahead = 16;
    ball.x = p.x + p.fx * ahead;
    ball.y = p.y + p.fy * ahead;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.trail.length = 0;
    return null;
  }

  const prevX = ball.x;

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;
  if (ball.z > 0) ball.vz -= 900 * dt; // gravity pulls a rising shot back down
  if (ball.z <= 0) {
    if (ball.vz < -120) {
      ball.vz = -ball.vz * 0.42; // a lively bounce off the turf
      if (onEvent) onEvent('bounce');
    } else {
      ball.z = 0;
      ball.vz = 0;
    }
  }

  // Rolling friction on the grass; a ball in the air keeps more of its pace.
  const drag = ball.z > 2 ? 0.35 : 1.35;
  const damp = Math.exp(-drag * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  if (ballSpeed(ball) < 6 && ball.z === 0) {
    ball.vx = 0;
    ball.vy = 0;
  }

  ball.spin += ballSpeed(ball) * dt * 0.06;
  ball.trail.push({ x: ball.x, y: ball.y });
  if (ball.trail.length > 7) ball.trail.shift();

  const mouth = goalMouth();
  const inMouth = ball.y > mouth.top + 2 && ball.y < mouth.bottom - 2;

  // Goal detection: crossing a goal line inside the mouth, under the bar.
  if (inMouth && ball.z < GOAL.crossbarHeight) {
    if (prevX > PITCH.x && ball.x <= PITCH.x) return 'goal-away';
    if (prevX < PITCH.x + PITCH.w && ball.x >= PITCH.x + PITCH.w) return 'goal-home';
  }

  // Posts: a ball hitting the woodwork bounces back into play.
  for (const py of [mouth.top, mouth.bottom]) {
    for (const gx of [PITCH.x, PITCH.x + PITCH.w]) {
      const dx = ball.x - gx;
      const dy = ball.y - py;
      const d = Math.hypot(dx, dy);
      if (d < BALL_R + 4 && d > 0.01) {
        const nx = dx / d;
        const ny = dy / d;
        const dot = ball.vx * nx + ball.vy * ny;
        if (dot < 0) {
          ball.vx -= 2 * dot * nx;
          ball.vy -= 2 * dot * ny;
          ball.x = gx + nx * (BALL_R + 4);
          ball.y = py + ny * (BALL_R + 4);
          if (onEvent) onEvent('post');
          return 'post';
        }
      }
    }
  }

  // Walls: the ball stays in play, bouncing off the touchlines and goal lines.
  // (Outside the mouth the goal line is a wall; inside it a goal was already scored.)
  if (!inMouth || ball.z >= GOAL.crossbarHeight) {
    if (ball.x < PITCH.x + BALL_R) {
      ball.x = PITCH.x + BALL_R;
      ball.vx = Math.abs(ball.vx) * 0.55;
    }
    if (ball.x > PITCH.x + PITCH.w - BALL_R) {
      ball.x = PITCH.x + PITCH.w - BALL_R;
      ball.vx = -Math.abs(ball.vx) * 0.55;
    }
  }
  if (ball.y < PITCH.y + BALL_R) {
    ball.y = PITCH.y + BALL_R;
    ball.vy = Math.abs(ball.vy) * 0.55;
  }
  if (ball.y > PITCH.y + PITCH.h - BALL_R) {
    ball.y = PITCH.y + PITCH.h - BALL_R;
    ball.vy = -Math.abs(ball.vy) * 0.55;
  }

  // A ball that flew over the bar and out still comes back off the wall behind.
  if (ball.x < PITCH.x - GOAL.depth) {
    ball.x = PITCH.x - GOAL.depth;
    ball.vx = Math.abs(ball.vx) * 0.4;
  }
  if (ball.x > PITCH.x + PITCH.w + GOAL.depth) {
    ball.x = PITCH.x + PITCH.w + GOAL.depth;
    ball.vx = -Math.abs(ball.vx) * 0.4;
  }
  return null;
}

/** Launch the ball from a player's foot: pass (low) or shot (rising). */
export function kickBall(ball, fromX, fromY, targetX, targetY, speed, lift) {
  const dx = targetX - fromX;
  const dy = targetY - fromY;
  const d = Math.hypot(dx, dy) || 1;
  ball.owner = null;
  ball.x = fromX + (dx / d) * 14;
  ball.y = fromY + (dy / d) * 14;
  ball.z = 0;
  ball.vx = (dx / d) * speed;
  ball.vy = (dy / d) * speed;
  ball.vz = lift;
  ball.trail.length = 0;
}

/** Draw the shadow, the motion streak, and the ball itself. */
export function drawBall(ctx, ball) {
  // Motion streak while it travels fast.
  if (!ball.owner && ball.trail.length > 2 && ballSpeed(ball) > 240) {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ball.trail[0].x, ball.trail[0].y);
    for (const p of ball.trail) ctx.lineTo(p.x, p.y);
    ctx.stroke();
  }

  // Shadow: smaller and fainter the higher the ball flies.
  const h = Math.min(ball.z, 160);
  const shadowR = BALL_R * (1 - h / 320);
  ctx.fillStyle = `rgba(0,0,0,${0.35 - h / 700})`;
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 4, shadowR, shadowR * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();

  const by = ball.y - h;
  // Classic panelled ball: white with a dark pentagon that spins.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ball.x, by, BALL_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = '#1c1c1c';
  ctx.beginPath();
  const px = ball.x + Math.cos(ball.spin) * 3.5;
  const py = by + Math.sin(ball.spin) * 3.5;
  ctx.arc(px, py, 3.2, 0, Math.PI * 2);
  ctx.fill();
  // Small panel seams so the ball reads at speed.
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.moveTo(ball.x - 6, by - 3);
  ctx.lineTo(ball.x + 6, by + 2);
  ctx.moveTo(ball.x - 2, by - 7);
  ctx.lineTo(ball.x + 3, by + 6);
  ctx.stroke();
}
