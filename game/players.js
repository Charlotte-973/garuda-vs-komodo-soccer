// players.js — the two teams: their kits, formations, movement, stamina,
// passing and shooting, and the simple AI that presses, supports and shoots.
import { PITCH, clampToPitch, attackGoalX, goalMouth, pitchCentre } from './pitch.js';
import { kickBall, BALL_R } from './ball.js';

export const TEAMS = [
  {
    name: 'Garuda FC',
    short: 'GAR',
    shirt: '#d92038',
    shorts: '#ffffff',
    trim: '#ffd23e',
    skin: ['#f2c79b', '#e8b07f', '#d99a63', '#c98a52', '#f2c79b'],
    players: [
      { num: 1, name: 'Bima', role: 'GK' },
      { num: 2, name: 'Arka', role: 'DF' },
      { num: 4, name: 'Raka', role: 'DF' },
      { num: 7, name: 'Dimas', role: 'MF' },
      { num: 9, name: 'Fajar', role: 'FW' },
    ],
  },
  {
    name: 'Komodo United',
    short: 'KOM',
    shirt: '#0a7a3d',
    shorts: '#10231a',
    trim: '#ffffff',
    skin: ['#e8b07f', '#f2c79b', '#d99a63', '#f2c79b', '#c98a52'],
    players: [
      { num: 1, name: 'Saka', role: 'GK' },
      { num: 3, name: 'Gatot', role: 'DF' },
      { num: 5, name: 'Yuda', role: 'DF' },
      { num: 8, name: 'Bagas', role: 'MF' },
      { num: 10, name: 'Eko', role: 'FW' },
    ],
  },
];

const PLAYER_R = 15;
const WALK_SPEED = 250;
const SPRINT_SPEED = 335;
const STAMINA_DRAIN = 26;
const STAMINA_REGEN = 14;

/** Formation spots for one team, as fractions across the pitch (attacking right). */
function formationSpots(team) {
  // GK, DF, DF, MF, FW — x fractions from the team's own goal.
  const spots = [
    { fx: 0.06, fy: 0.5 },
    { fx: 0.26, fy: 0.24 },
    { fx: 0.26, fy: 0.76 },
    { fx: 0.48, fy: 0.5 },
    { fx: 0.68, fy: 0.5 },
  ];
  return spots.map((s) => {
    const x = team === 0
      ? PITCH.x + PITCH.w * s.fx
      : PITCH.x + PITCH.w * (1 - s.fx);
    return { x, y: PITCH.y + PITCH.h * s.fy };
  });
}

/** Build both teams: 5 players a side, with home spots and full stamina. */
export function createTeams() {
  const players = [];
  TEAMS.forEach((team, teamIdx) => {
    const spots = formationSpots(teamIdx);
    team.players.forEach((def, i) => {
      players.push({
        id: players.length,
        team: teamIdx,
        role: def.role,
        num: def.num,
        name: def.name,
        x: spots[i].x,
        y: spots[i].y,
        homeX: spots[i].x,
        homeY: spots[i].y,
        vx: 0,
        vy: 0,
        fx: teamIdx === 0 ? 1 : -1, // facing the goal they attack
        fy: 0,
        stamina: 100,
        sprinting: false,
        tackleCd: 0,
        shootCd: 1 + Math.random() * 2,
        passCd: 0,
        kickAnim: 0, // frames left of the leg-swing pose
      });
    });
  });
  return players;
}

/** Move every player back to their formation spot. */
export function resetPositions(players) {
  for (const p of players) {
    p.x = p.homeX;
    p.y = p.homeY;
    p.vx = 0;
    p.vy = 0;
    p.fx = p.team === 0 ? 1 : -1;
    p.fy = 0;
    p.stamina = 100;
    p.tackleCd = 0;
    p.shootCd = 1;
    p.passCd = 0;
    p.kickAnim = 0;
  }
}

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** The outfield player of `team` nearest the ball. */
export function nearestToBall(players, team, ball) {
  let best = null;
  let bestD = Infinity;
  for (const p of players) {
    if (p.team !== team || p.role === 'GK') continue;
    const d = dist(p, ball);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

/** The goalkeeper of `team`. */
export function goalkeeper(players, team) {
  return players.find((p) => p.team === team && p.role === 'GK');
}

/** Pick the teammate best placed for a pass in direction (dx, dy). */
export function bestPassTarget(players, passer, dx, dy) {
  let best = null;
  let bestScore = -Infinity;
  for (const p of players) {
    if (p.team !== passer.team || p === passer) continue;
    const px = p.x - passer.x;
    const py = p.y - passer.y;
    const d = Math.hypot(px, py);
    if (d < 30 || d > 620) continue;
    const align = (px * dx + py * dy) / (d * (Math.hypot(dx, dy) || 1));
    const forward = p.team === 0 ? px : -px; // reward moving the attack forward
    const score = align * 2 + forward / 300 - d / 900;
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return best;
}

/** Pass the ball from `passer` toward the best teammate in (dx, dy). */
export function doPass(state, passer, dx, dy) {
  if (passer.passCd > 0 || state.ball.owner !== passer) return false;
  const target = bestPassTarget(state.players, passer, dx, dy);
  if (!target) return false;
  const lead = 26; // pass ahead of the receiver's run
  kickBall(
    state.ball,
    passer.x,
    passer.y,
    target.x + target.vx * 0.18 + lead * Math.sign(dx || 1) * 0.3,
    target.y + target.vy * 0.18,
    540,
    0,
  );
  passer.kickAnim = 8;
  passer.passCd = 0.5;
  state.events.push({ type: 'kick', power: 0.55 });
  return true;
}

/** Shoot at the goal `shooter` attacks; `aimY` steers the shot, `power` 0..1. */
export function doShoot(state, shooter, aimY, power = 0.8) {
  if (shooter.shootCd > 0 || state.ball.owner !== shooter) return false;
  const gx = attackGoalX(shooter.team);
  const mouth = goalMouth();
  const targetY = aimY !== undefined
    ? Math.max(mouth.top + 12, Math.min(mouth.bottom - 12, aimY))
    : mouth.cy + (Math.random() - 0.5) * (mouth.bottom - mouth.top - 40);
  const speed = 640 + power * 300;
  const lift = 90 + power * 190; // a real shot rises off the grass
  kickBall(state.ball, shooter.x, shooter.y, gx, targetY, speed, lift);
  shooter.kickAnim = 10;
  shooter.shootCd = 1.1;
  state.events.push({ type: 'kick', power });
  return true;
}

/** Move a player toward (tx, ty) at up to `speed`, with smooth acceleration. */
function steerPlayer(p, tx, ty, speed, dt) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) {
    p.vx *= Math.exp(-8 * dt);
    p.vy *= Math.exp(-8 * dt);
    return;
  }
  const want = Math.min(speed, d * 6);
  const ax = (dx / d) * want - p.vx;
  const ay = (dy / d) * want - p.vy;
  p.vx += ax * Math.min(1, 10 * dt);
  p.vy += ay * Math.min(1, 10 * dt);
  const moving = Math.hypot(p.vx, p.vy);
  if (moving > 30) {
    p.fx = p.vx / moving;
    p.fy = p.vy / moving;
  }
}

/** The AI for one player: press, support, dribble, pass or shoot. */
function aiThink(state, p, dt) {
  const ball = state.ball;
  const myGoalX = attackGoalX(1 - p.team);
  const theirGoalX = attackGoalX(p.team);
  const iHaveIt = ball.owner === p;
  const mateHasIt = ball.owner && ball.owner.team === p.team;
  const foeHasIt = ball.owner && ball.owner.team !== p.team;
  const centre = pitchCentre();

  let tx = p.homeX;
  let ty = p.homeY;
  let speed = WALK_SPEED;
  let sprint = false;

  if (p.role === 'GK') {
    // Hold the line between the posts, tracking the ball; rush out for a close ball.
    const mouth = goalMouth();
    const gx = myGoalX;
    const lineX = p.team === 0 ? PITCH.x + 26 : PITCH.x + PITCH.w - 26;
    const ballSpeed = Math.hypot(ball.vx, ball.vy);
    // A fast ball beats reactions: the keeper shades toward the centre and
    // moves slowly, so a well-placed shot into the corner can score.
    const fastBall = ballSpeed > 450;
    const trackY = fastBall
      ? (ball.y + (PITCH.y + PITCH.h / 2)) / 2
      : ball.y;
    const ballY = Math.max(mouth.top + 10, Math.min(mouth.bottom - 10, trackY));
    tx = lineX;
    ty = ballY;
    if (fastBall) speed = 200;
    const ballClose = Math.abs(ball.x - gx) < 260 && ball.z < 60;
    if (ballClose && !ball.owner) {
      tx = ball.x;
      ty = ball.y;
      speed = SPRINT_SPEED;
      sprint = true;
    }
    if (foeHasIt && Math.abs(ball.x - gx) < 300) {
      tx = lineX + (p.team === 0 ? 14 : -14);
      ty = ballY;
    }
  } else if (iHaveIt) {
    // Dribble at the goal; shoot when close, pass when pressed.
    const dx = theirGoalX - p.x;
    const dy = (PITCH.y + PITCH.h / 2) - p.y;
    const dGoal = Math.hypot(dx, dy);
    const nearestFoe = nearestToBall(state.players, 1 - p.team, p);
    const pressed = nearestFoe && dist(nearestFoe, p) < 70;
    p.shootCd -= dt;
    if (dGoal < 330 && p.shootCd <= 0) {
      doShoot(state, p, undefined, 0.75 + Math.random() * 0.25);
      return;
    }
    if (pressed && p.passCd <= 0 && Math.random() < 0.5) {
      doPass(state, p, dx, dy);
      return;
    }
    tx = p.x + (dx / dGoal) * 90;
    ty = p.y + (dy / dGoal) * 90;
    // Cut inside rather than running straight down the wing.
    if (Math.abs(ty - (PITCH.y + PITCH.h / 2)) > 150) ty += ((PITCH.y + PITCH.h / 2) - ty) * 0.2;
    speed = dGoal < 200 ? SPRINT_SPEED : WALK_SPEED * 1.08;
    sprint = dGoal < 260;
  } else if (mateHasIt) {
    // Support: push up into space, staying goal-side of the ball.
    const carrier = ball.owner;
    const shift = carrier.x - centre.x;
    const dir = p.team === 0 ? 1 : -1;
    tx = p.homeX + shift * 0.55 + dir * 40;
    ty = p.homeY + (carrier.y - centre.y) * 0.35;
    // The winger ahead of the carrier makes the run.
    if (p.role === 'FW') {
      tx = p.homeX + shift * 0.7 + dir * 110;
      ty = p.homeY + (carrier.y - centre.y) * 0.4;
    }
  } else if (foeHasIt) {
    // Nearest two press the carrier; the rest drop goal-side.
    const carrier = ball.owner;
    const closest = nearestToBall(state.players, p.team, carrier);
    const second = state.players
      .filter((q) => q.team === p.team && q.role !== 'GK' && q !== closest)
      .sort((a, b) => dist(a, carrier) - dist(b, carrier))[0];
    if (p === closest || p === second) {
      tx = carrier.x + (p === second ? (p.team === 0 ? -26 : 26) : 0);
      ty = carrier.y + (p === second ? 30 : 0);
      speed = SPRINT_SPEED;
      sprint = true;
    } else {
      tx = p.homeX + (carrier.x - centre.x) * 0.35;
      ty = p.homeY + (carrier.y - centre.y) * 0.3;
    }
  } else {
    // Loose ball: the nearest player chases it, the rest hold shape.
    const closest = nearestToBall(state.players, p.team, ball);
    if (p === closest) {
      tx = ball.x;
      ty = ball.y;
      speed = SPRINT_SPEED;
      sprint = true;
    } else {
      tx = p.homeX + (ball.x - centre.x) * 0.3;
      ty = p.homeY + (ball.y - centre.y) * 0.3;
    }
  }

  const clamped = clampToPitch(tx, ty, PLAYER_R);
  steerPlayer(p, clamped.x, clamped.y, speed, dt);
  p.sprinting = sprint && p.stamina > 5;
}

/** Tackle: an opponent close to the carrier can win the ball, on a cooldown. */
function tryTackles(state, dt) {
  const ball = state.ball;
  if (!ball.owner) return;
  const carrier = ball.owner;
  for (const p of state.players) {
    p.tackleCd -= dt;
    if (p.team === carrier.team || p.tackleCd > 0) continue;
    if (dist(p, carrier) < PLAYER_R + BALL_R + 4 && ball.z < 14) {
      // A standing tackle wins it clean about half the time.
      if (Math.random() < 0.55) {
        ball.owner = p;
        p.kickAnim = 6;
        state.events.push({ type: 'tackle' });
        if (carrier.team === 0 || p.team === 0) state.controlled = p.id;
      }
      p.tackleCd = 0.9;
    }
  }
}

/** A loose ball is trapped by the first player who reaches it. */
function tryTrap(state) {
  const ball = state.ball;
  if (ball.owner || ball.z > 16) return;
  for (const p of state.players) {
    if (Math.hypot(p.x - ball.x, p.y - ball.y) < PLAYER_R + BALL_R - 2) {
      const speed = Math.hypot(ball.vx, ball.vy);
      // A keeper can smother a hard shot only if he is right on it; a shot
      // travelling over 780 px/s whistles past anyone but a point-blank body.
      const limit = p.role === 'GK' ? 780 : 620;
      if (speed < limit || dist(p, ball) < 10) {
        ball.owner = p;
        ball.vx = 0;
        ball.vy = 0;
        ball.vz = 0;
        if (p.team === 0) state.controlled = p.id;
        state.events.push({ type: 'trap' });
        return;
      }
    }
  }
}

/**
 * Step every player one frame. `input` drives the controlled player; everyone
 * else thinks for themselves. `state.controlled` is the home player on the ball.
 */
export function updatePlayers(state, input, dt) {
  const ball = state.ball;
  for (const p of state.players) {
    p.passCd -= dt;
    p.shootCd -= dt;
    if (p.kickAnim > 0) p.kickAnim -= 1;

    const controlled = p.id === state.controlled && p.team === 0 && state.phase === 'play';
    if (controlled) {
      const move = input.moveVector();
      const wantSprint = input.sprint && p.stamina > 5;
      const speed = wantSprint ? SPRINT_SPEED : WALK_SPEED;
      p.sprinting = wantSprint && (move.x !== 0 || move.y !== 0);
      if (move.x !== 0 || move.y !== 0) {
        const len = Math.hypot(move.x, move.y);
        steerPlayer(p, p.x + (move.x / len) * 60, p.y + (move.y / len) * 60, speed, dt);
      } else {
        p.vx *= Math.exp(-8 * dt);
        p.vy *= Math.exp(-8 * dt);
      }
      // Space passes, X (or Shift+Space) shoots, click shoots toward the cursor.
      if (ball.owner === p) {
        if (input.consume('pass')) {
          const dx = move.x !== 0 || move.y !== 0 ? move.x : p.fx;
          const dy = move.x !== 0 || move.y !== 0 ? move.y : p.fy;
          doPass(state, p, dx, dy);
        } else if (input.consume('shoot')) {
          doShoot(state, p, undefined, 0.85);
        } else if (input.consumeClick()) {
          doShoot(state, p, input.mouseCanvasY, 0.9);
        }
      } else if (input.consumeClick()) {
        // Clicking without the ball: the controlled player bursts toward the click.
        p.vx += (input.mouseCanvasX - p.x) * 0.6;
        p.vy += (input.mouseCanvasY - p.y) * 0.6;
      }
    } else if (state.phase === 'play') {
      aiThink(state, p, dt);
    } else {
      p.vx *= Math.exp(-8 * dt);
      p.vy *= Math.exp(-8 * dt);
    }

    // Stamina: sprinting drains it, everything else lets it recover.
    if (p.sprinting) p.stamina = Math.max(0, p.stamina - STAMINA_DRAIN * dt);
    else p.stamina = Math.min(100, p.stamina + STAMINA_REGEN * dt);

    p.x += p.vx * dt;
    p.y += p.vy * dt;
    const c = clampToPitch(p.x, p.y, PLAYER_R);
    p.x = c.x;
    p.y = c.y;
  }

  // When the home team has the ball, control its carrier; when loose, the
  // nearest home outfield player. The keeper is never player-controlled.
  if (state.phase === 'play') {
    if (ball.owner && ball.owner.team === 0) state.controlled = ball.owner.id;
    else if (!ball.owner) {
      const near = nearestToBall(state.players, 0, ball);
      if (near) state.controlled = near.id;
    }
  }

  tryTackles(state, dt);
  tryTrap(state);
}

/** Draw one player: shadow, kit, number, direction tick and stamina bar. */
export function drawPlayer(ctx, p, isControlled) {
  const team = TEAMS[p.team];
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 12, 13, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Controlled-player ring + arrow.
  if (isControlled) {
    ctx.strokeStyle = '#ffd23e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_R + 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - PLAYER_R - 16);
    ctx.lineTo(p.x - 6, p.y - PLAYER_R - 26);
    ctx.lineTo(p.x + 6, p.y - PLAYER_R - 26);
    ctx.closePath();
    ctx.fill();
  }

  // Body: shirt circle with trim ring, shorts, head.
  const kick = p.kickAnim > 0 ? 3 : 0;
  ctx.fillStyle = team.shorts;
  ctx.beginPath();
  ctx.arc(p.x, p.y + 9 + kick, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = team.shirt;
  ctx.beginPath();
  ctx.arc(p.x, p.y, PLAYER_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(p.x, p.y, PLAYER_R - 1.5, 0, Math.PI * 2);
  ctx.stroke();
  // Head.
  ctx.fillStyle = team.skin[p.id % team.skin.length];
  ctx.beginPath();
  ctx.arc(p.x + p.fx * 2, p.y - PLAYER_R - 2, 8.5, 0, Math.PI * 2);
  ctx.fill();
  // Hair cap.
  ctx.fillStyle = p.team === 0 ? '#1d1d24' : '#241a12';
  ctx.beginPath();
  ctx.arc(p.x + p.fx * 2, p.y - PLAYER_R - 4, 8.5, Math.PI, Math.PI * 2);
  ctx.fill();
  // Shirt number.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.num), p.x, p.y + 0.5);

  // Stamina bar under the controlled player (and any exhausted one).
  if (isControlled || p.stamina < 30) {
    const w = 30;
    const pct = Math.max(0, p.stamina) / 100;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(p.x - w / 2, p.y + PLAYER_R + 8, w, 5);
    ctx.fillStyle = pct > 0.4 ? '#7ee081' : '#ffb020';
    ctx.fillRect(p.x - w / 2 + 1, p.y + PLAYER_R + 9, (w - 2) * pct, 3);
  }
}

/** Draw every player, keepers last so they sit above the goal line. */
export function drawPlayers(ctx, players, controlledId) {
  const sorted = [...players].sort((a, b) => a.y - b.y);
  for (const p of sorted) drawPlayer(ctx, p, p.id === controlledId);
}
