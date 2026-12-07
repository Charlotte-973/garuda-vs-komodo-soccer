// main.js — the entry point: builds the match, runs the loop, turns gameplay
// events into sounds, and hosts the ?shot= staging and ?selftest= hooks.
import { CANVAS_W, CANVAS_H, PITCH } from './pitch.js';
import { createMatch, updateMatch, registerGoal, applyShot } from './match.js';
import { updatePlayers } from './players.js';
import { updateBall } from './ball.js';
import { createCrowd, render } from './render.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);

const state = createMatch();
const crowd = createCrowd();
const sounds = new SoundBank();
const input = new Input(canvas, () => sounds.unlock());
let paused = false;

// Stage a fixed moment for screenshots (?shot=kickoff|action|goal|fulltime).
const shot = params.get('shot');
if (shot) applyShot(state, shot);

// Drain gameplay events into sounds, once each.
function handleEvents() {
  for (const ev of state.events) {
    if (ev.type === 'kick') sounds.kick(ev.power ?? 0.6);
    else if (ev.type === 'whistle') sounds.whistle(ev.blasts ?? 1);
    else if (ev.type === 'cheer') sounds.cheer();
    else if (ev.type === 'goal') sounds.cheer();
    else if (ev.type === 'post') sounds.kick(0.4);
    else if (ev.type === 'groan') sounds.groan();
  }
  state.events.length = 0;
}

function step(dt) {
  // Restart and mute are available in every phase.
  if (input.consumeKey('KeyR')) {
    const fresh = createMatch();
    Object.assign(state, fresh);
    if (shot) applyShot(state, shot);
    sounds.click();
  }
  if (input.consumeKey('KeyM')) {
    state.muted = sounds.toggleMute();
  }
  if (input.consumeKey('KeyP')) {
    paused = !paused;
  }
  if (paused) return;

  updateMatch(state, dt);
  if (state.phase === 'play' || state.phase === 'goal') {
    updatePlayers(state, input, dt);
    const result = updateBall(state.ball, dt, (kind) => {
      if (kind === 'post') state.events.push({ type: 'post' });
    });
    if (result === 'goal-home') registerGoal(state, 0);
    else if (result === 'goal-away') registerGoal(state, 1);
  }
  sounds.setCrowd(state.crowd);
  handleEvents();
  input.endFrame();
}

let last = performance.now();
let time = 0;
function frame(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
  last = now;
  time += dt;
  step(dt);
  render(ctx, state, crowd, time);
  requestAnimationFrame(frame);
}

// Exposed for debugging and for the self-test below.
window.__game = { state, step, input, sounds };

/**
 * ?selftest=1 — drives the real game code through a scripted sequence and
 * reports the result in the document title and in #selftest, so a headless
 * run can verify the game loads, moves, scores and ends. No test code runs
 * in normal play.
 */
function runSelfTest() {
  const out = document.getElementById('selftest');
  const results = [];
  const check = (name, ok, detail = '') => {
    results.push({ name, ok, detail });
  };
  try {
    // 1. The match boots: 10 players, ball on the centre spot, clock running.
    check('boot', state.players.length === 10 && state.ball.owner !== null,
      `${state.players.length} players, owner=${state.ball.owner ? state.ball.owner.name : 'none'}`);
    check('clock', state.clock === 120, `clock=${state.clock}`);

    // 2. The countdown ticks into play.
    for (let i = 0; i < 200; i++) step(1 / 60);
    check('countdown-to-play', state.phase === 'play', `phase=${state.phase}`);

    // 3. The controlled player moves when a direction is held.
    const p = state.players[state.controlled];
    const x0 = p.x;
    const y0 = p.y;
    input.test = { right: true, down: false, left: false, up: false, sprint: false };
    for (let i = 0; i < 45; i++) step(1 / 60);
    input.test = null;
    check('player-moves', Math.hypot(p.x - x0, p.y - y0) > 40,
      `moved ${Math.hypot(p.x - x0, p.y - y0).toFixed(0)}px`);

    // 4. A shot from close range can score: place the carrier, shoot at the
    // top corner (away from the keeper), and let physics do the rest.
    const carrier = state.players[state.controlled];
    state.ball.owner = carrier;
    carrier.x = 1080;
    carrier.y = 300;
    carrier.fx = 1;
    carrier.fy = 0;
    carrier.shootCd = 0;
    const scoreBefore = state.score[0] + state.score[1];
    state.ball.owner = null;
    state.ball.x = carrier.x + 14;
    state.ball.y = carrier.y;
    state.ball.z = 0;
    state.ball.vx = 880;
    state.ball.vy = -60;
    state.ball.vz = 120;
    let scored = false;
    for (let i = 0; i < 240; i++) {
      step(1 / 60);
      if (state.score[0] + state.score[1] > scoreBefore) {
        scored = true;
        break;
      }
    }
    check('goal-can-score', scored, `phase=${state.phase} score=${state.score.join('-')}`);

    // 5. The celebration ends in a fresh kickoff (wait out the 2.8 s window).
    let waited = 0;
    while (state.phase === 'goal' && waited < 400) {
      step(1 / 60);
      waited++;
    }
    check('kickoff-after-goal', state.phase === 'countdown' || state.phase === 'play',
      `phase=${state.phase} after ${waited} steps`);

    // 6. The clock runs out and the match ends. Freeze the ball first so no
    // late goal can interrupt the final half-second.
    state.ball.owner = null;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.vz = 0;
    state.ball.x = PITCH.x + PITCH.w / 2;
    state.ball.y = PITCH.y + PITCH.h / 2;
    state.phase = 'play';
    state.clock = 0.5;
    for (let i = 0; i < 120; i++) step(1 / 60);
    check('match-ends', state.phase === 'fulltime', `phase=${state.phase}`);
  } catch (err) {
    results.push({ name: 'exception', ok: false, detail: String(err && err.message || err) });
  }
  const passed = results.every((r) => r.ok);
  const text = results.map((r) => `${r.ok ? 'PASS' : 'FAIL'} ${r.name} ${r.detail}`).join(' | ');
  document.title = `SELFTEST ${passed ? 'PASS' : 'FAIL'} — ${text}`;
  if (out) out.textContent = JSON.stringify({ passed, results }, null, 2);
  window.__selftest = { passed, results };
}

if (params.get('selftest') === '1') {
  // Let one frame render first so the canvas is painted, then test.
  requestAnimationFrame(() => setTimeout(runSelfTest, 50));
}

requestAnimationFrame(frame);
