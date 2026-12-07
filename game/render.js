// render.js — everything the eye sees: the crowd in the stands, the scoreboard,
// the goal banner, the countdown, and the full-time screen. The pitch itself
// lives in pitch.js; the players and ball draw themselves.
import { CANVAS_W, CANVAS_H, PITCH, goalMouth } from './pitch.js';
import { drawPitch } from './pitch.js';
import { drawPlayers, TEAMS } from './players.js';
import { drawBall } from './ball.js';
import { clockText, countdownNumber, resultText } from './match.js';

/** Build the crowd once: a dot per seat, with a colour and a bounce phase. */
export function createCrowd(seed = 7) {
  let s = seed;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  const palette = ['#ffd23e', '#ff6b6b', '#7ec8ff', '#ffffff', '#ff9ff3', '#7ee081', '#ffa94d'];
  const crowd = [];
  const band = 34; // the stands sit in the margin around the pitch
  const addRow = (x0, y0, x1, y1, n) => {
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      crowd.push({
        x: x0 + (x1 - x0) * t + (rnd() - 0.5) * 6,
        y: y0 + (y1 - y0) * t + (rnd() - 0.5) * 6,
        color: palette[Math.floor(rnd() * palette.length)],
        phase: rnd() * Math.PI * 2,
        size: 2.5 + rnd() * 2.5,
      });
    }
  };
  // Top and bottom stands, plus the two ends.
  addRow(PITCH.x - band, PITCH.y - band + 8, PITCH.x + PITCH.w + band, PITCH.y - band + 8, 150);
  addRow(PITCH.x - band, PITCH.y + PITCH.h + band - 8, PITCH.x + PITCH.w + band, PITCH.y + PITCH.h + band - 8, 150);
  addRow(PITCH.x - band + 8, PITCH.y, PITCH.x - band + 8, PITCH.y + PITCH.h, 60);
  addRow(PITCH.x + PITCH.w + band - 8, PITCH.y, PITCH.x + PITCH.w + band - 8, PITCH.y + PITCH.h, 60);
  return crowd;
}

/** The crowd bounces higher the more excited it is (a goal = a full jump). */
function drawCrowd(ctx, crowd, time, excitement) {
  for (const fan of crowd) {
    const bounce = Math.abs(Math.sin(time * 7 + fan.phase)) * excitement * 9;
    ctx.fillStyle = fan.color;
    ctx.beginPath();
    ctx.arc(fan.x, fan.y - bounce, fan.size, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawScoreboard(ctx, state) {
  const w = 460;
  const h = 66;
  const x = (CANVAS_W - w) / 2;
  const y = 10;
  ctx.fillStyle = 'rgba(10, 20, 14, 0.88)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 21px sans-serif';
  ctx.fillStyle = '#ff5a6e';
  ctx.fillText(TEAMS[0].short, x + 78, y + 20);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${state.score[0]}  -  ${state.score[1]}`, x + w / 2, y + 20);
  ctx.fillStyle = '#5fd68a';
  ctx.fillText(TEAMS[1].short, x + w - 78, y + 20);

  // Clock on its own line, under the score.
  ctx.font = 'bold 18px monospace';
  ctx.fillStyle = '#ffd23e';
  ctx.fillText(clockText(state.clock), x + w / 2, y + 48);
}

/** Big centre banner for goals, countdown and full time. */
function drawCentreBanner(ctx, state) {
  if (state.phase === 'countdown') {
    const n = countdownNumber(state);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 120px sans-serif';
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillText(String(n), CANVAS_W / 2 + 4, CANVAS_H / 2 + 4);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(n), CANVAS_W / 2, CANVAS_H / 2);
    ctx.font = 'bold 26px sans-serif';
    ctx.fillStyle = '#ffd23e';
    ctx.fillText('KICK-OFF', CANVAS_W / 2, CANVAS_H / 2 + 84);
    return;
  }
  if (state.phase === 'goal') {
    const pop = 1 + Math.sin(Math.min(state.phaseT * 6, Math.PI)) * 0.12;
    ctx.save();
    ctx.translate(CANVAS_W / 2, CANVAS_H / 2 - 40);
    ctx.scale(pop, pop);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 84px sans-serif';
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillText(state.banner, 4, 4);
    ctx.fillStyle = '#ffd23e';
    ctx.fillText(state.banner, 0, 0);
    ctx.restore();
    ctx.font = 'bold 28px sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(state.bannerSub, CANVAS_W / 2, CANVAS_H / 2 + 42);
    return;
  }
  if (state.phase === 'fulltime') {
    ctx.fillStyle = 'rgba(8, 18, 12, 0.72)';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 64px sans-serif';
    ctx.fillStyle = '#ffd23e';
    ctx.fillText('FULL TIME', CANVAS_W / 2, CANVAS_H / 2 - 96);
    ctx.font = 'bold 34px sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${TEAMS[0].name}  ${state.score[0]} - ${state.score[1]}  ${TEAMS[1].name}`, CANVAS_W / 2, CANVAS_H / 2 - 28);
    ctx.font = '24px sans-serif';
    ctx.fillStyle = '#cfe8d4';
    ctx.fillText(resultText(state), CANVAS_W / 2, CANVAS_H / 2 + 22);
    ctx.font = 'bold 22px sans-serif';
    ctx.fillStyle = '#ffd23e';
    ctx.fillText('Press R to play again', CANVAS_W / 2, CANVAS_H / 2 + 84);
  }
}

function drawHintBar(ctx, state) {
  const hints = state.phase === 'fulltime'
    ? 'R — play again'
    : 'WASD / Arrows — move    Shift — sprint    Space — pass    X — shoot    Click — shoot at cursor    M — mute';
  ctx.font = '15px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText(hints, CANVAS_W / 2, CANVAS_H - 16);
  // Mute state, bottom-right.
  if (state.muted) {
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffb020';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText('MUTED', CANVAS_W - 18, CANVAS_H - 16);
  }
}

function drawGoalFlash(ctx, state) {
  if (state.goalFlash <= 0) return;
  ctx.fillStyle = `rgba(255,210,62,${state.goalFlash * 0.12})`;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
}

/** One full frame: crowd, pitch, players, ball, scoreboard, banners. */
export function render(ctx, state, crowd, time) {
  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
  drawCrowd(ctx, crowd, time, state.crowd);
  drawPitch(ctx);
  drawPlayers(ctx, state.players, state.phase === 'play' ? state.controlled : -1);
  drawBall(ctx, state.ball);
  drawGoalFlash(ctx, state);
  drawScoreboard(ctx, state);
  drawCentreBanner(ctx, state);
  drawHintBar(ctx, state);
  void goalMouth;
}
