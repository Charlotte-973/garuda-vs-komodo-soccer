// match.js — the match itself: kickoff countdown, the clock, goals, the
// full-time whistle, and the staged states used for screenshots.
import { PITCH, MATCH_LENGTH, pitchCentre } from './pitch.js';
import { createBall } from './ball.js';
import { createTeams, resetPositions, TEAMS } from './players.js';

export const PHASES = ['countdown', 'play', 'goal', 'fulltime'];

/** A brand-new match: 0-0, two minutes on the clock, ball on the centre spot. */
export function createMatch() {
  const players = createTeams();
  const state = {
    phase: 'countdown',
    phaseT: 0,
    clock: MATCH_LENGTH,
    score: [0, 0],
    players,
    ball: createBall(),
    controlled: 4, // Garuda's forward starts on the ball at kickoff
    crowd: 0.25, // a low murmur before kickoff
    banner: '',
    bannerSub: '',
    lastScorer: -1,
    scorerName: '',
    events: [], // consumed by main.js for sound effects
    muted: false,
    shotMode: null,
    goalFlash: 0,
  };
  setupKickoff(state, 0);
  return state;
}

/** Put everyone back on their spots for a kickoff; `team` takes the ball. */
export function setupKickoff(state, team) {
  resetPositions(state.players);
  state.ball = createBall();
  const c = pitchCentre();
  if (team === 0) {
    state.ball.owner = state.players[4]; // Garuda's forward
  } else {
    state.ball.owner = state.players[9]; // Komodo's forward
  }
  state.ball.x = c.x;
  state.ball.y = c.y;
  state.controlled = team === 0 ? 4 : 9;
  state.phase = 'countdown';
  state.phaseT = 0;
  state.banner = '';
  state.bannerSub = '';
}

function goalBanner(state, team) {
  const scorer = state.scorerName || TEAMS[team].players[4].name;
  state.banner = 'GOOOAL!';
  state.bannerSub = `${scorer} scores for ${TEAMS[team].name}!`;
}

/** Step the match clock and phase machine one frame. */
export function updateMatch(state, dt) {
  state.phaseT += dt;
  state.goalFlash = Math.max(0, state.goalFlash - dt * 2);

  if (state.phase === 'countdown') {
    // 3-2-1, whistle, play. The number shown is 3 minus whole seconds elapsed.
    if (state.phaseT >= 3) {
      state.phase = 'play';
      state.phaseT = 0;
      state.events.push({ type: 'whistle', blasts: 1 });
    }
    return;
  }

  if (state.phase === 'play') {
    state.clock -= dt;
    state.crowd += (0.3 - state.crowd) * dt * 0.2;
    if (state.clock <= 0) {
      state.clock = 0;
      state.phase = 'fulltime';
      state.phaseT = 0;
      state.ball.owner = null;
      state.events.push({ type: 'whistle', blasts: 3 });
      state.events.push({ type: 'fulltime' });
    }
    return;
  }

  if (state.phase === 'goal') {
    state.crowd += (1 - state.crowd) * dt * 1.5;
    // After the celebration, kick off again to the team that conceded.
    if (state.phaseT >= 2.8) {
      setupKickoff(state, 1 - state.lastScorer);
    }
    return;
  }

  if (state.phase === 'fulltime') {
    state.crowd += (0.35 - state.crowd) * dt * 0.3;
  }
}

/** A goal has been scored by `team`: update the score and celebrate. */
export function registerGoal(state, team) {
  state.score[team] += 1;
  state.lastScorer = team;
  const scorer = state.ball.owner;
  state.scorerName = scorer ? scorer.name : TEAMS[team].players[4].name;
  state.phase = 'goal';
  state.phaseT = 0;
  state.crowd = 1;
  state.goalFlash = 1;
  state.ball.owner = null;
  goalBanner(state, team);
  state.events.push({ type: 'cheer' });
  state.events.push({ type: 'goal', team });
}

/** "1:24" style clock text from seconds remaining. */
export function clockText(clock) {
  const s = Math.max(0, Math.ceil(clock));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

/** The result line for the full-time screen. */
export function resultText(state) {
  const [a, b] = state.score;
  if (a === b) return 'It ends all square!';
  const winner = a > b ? TEAMS[0].name : TEAMS[1].name;
  return `${winner} win it ${a} - ${b}!`;
}

/** The countdown number currently shown (3, 2 or 1). */
export function countdownNumber(state) {
  return Math.max(1, 3 - Math.floor(state.phaseT));
}

/**
 * Stage a fixed moment for a screenshot. These are real states of the same
 * match object — the loop keeps running from them — set up deterministically
 * so the screenshots are readable at a glance.
 */
export function applyShot(state, shot) {
  state.shotMode = shot;
  const c = pitchCentre();
  if (shot === 'kickoff') {
    setupKickoff(state, 0);
    state.phaseT = 0.4; // countdown shows 3
    state.crowd = 0.35;
    return;
  }
  if (shot === 'action') {
    setupKickoff(state, 0);
    state.phase = 'play';
    state.phaseT = 0;
    state.clock = 84; // 1:24 gone... 1:24 left
    state.score = [1, 0];
    // A pass travelling across the pitch: Garuda's midfielder has just played
    // it forward to the winger, Komodo's defence scrambling back.
    const fw = state.players[4];
    const mf = state.players[3];
    fw.x = PITCH.x + PITCH.w * 0.72;
    fw.y = PITCH.y + PITCH.h * 0.3;
    mf.x = PITCH.x + PITCH.w * 0.52;
    mf.y = PITCH.y + PITCH.h * 0.55;
    mf.fx = 1;
    mf.fy = -0.3;
    state.players[8].x = PITCH.x + PITCH.w * 0.6; // Komodo MF pressing
    state.players[8].y = PITCH.y + PITCH.h * 0.62;
    state.players[9].x = PITCH.x + PITCH.w * 0.8;
    state.players[9].y = PITCH.y + PITCH.h * 0.42;
    state.ball.owner = null;
    state.ball.x = PITCH.x + PITCH.w * 0.6;
    state.ball.y = PITCH.y + PITCH.h * 0.42;
    state.ball.z = 26; // the pass is in the air
    state.ball.vx = 520;
    state.ball.vy = -140;
    state.ball.vz = 60;
    state.controlled = 4;
    state.crowd = 0.55;
    return;
  }
  if (shot === 'goal') {
    setupKickoff(state, 0);
    state.phase = 'goal';
    state.phaseT = 0.6;
    state.clock = 47;
    state.score = [2, 1];
    state.lastScorer = 0;
    state.scorerName = 'Fajar';
    state.banner = 'GOOOAL!';
    state.bannerSub = 'Fajar scores for Garuda FC!';
    state.crowd = 1;
    state.goalFlash = 0.8;
    // The ball is in the back of the net; the scorer runs to the corner.
    state.ball.owner = null;
    state.ball.x = PITCH.x + PITCH.w + 14;
    state.ball.y = c.y + 10;
    state.ball.z = 0;
    state.ball.vx = 0;
    state.ball.vy = 0;
    const fw = state.players[4];
    fw.x = PITCH.x + PITCH.w * 0.82;
    fw.y = PITCH.y + PITCH.h * 0.2;
    fw.fx = 1;
    fw.fy = -0.5;
    state.players[9].x = PITCH.x + PITCH.w * 0.9;
    state.players[9].y = PITCH.y + PITCH.h * 0.65;
    state.controlled = 4;
    return;
  }
  if (shot === 'fulltime') {
    setupKickoff(state, 0);
    state.phase = 'fulltime';
    state.phaseT = 0;
    state.clock = 0;
    state.score = [3, 2];
    state.ball.owner = null;
    state.ball.x = c.x + 120;
    state.ball.y = c.y - 60;
    state.crowd = 0.5;
    return;
  }
}
