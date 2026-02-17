// ============================================================
// WebSocket Connection (auto-reconnect)
// ============================================================
let ws;
let reconnectTimer;

function connect() {
  const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  ws = new WebSocket(`${protocol}//${location.host}`);

  ws.onopen = () => {
    console.log('[Overlay] Connected');
    if (reconnectTimer) {
      clearInterval(reconnectTimer);
      reconnectTimer = null;
    }
  };

  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    switch (msg.type) {
      case 'STATE_SYNC':
        renderState(msg.payload);
        break;
      case 'TIMER_TICK':
        updateTime(msg.payload.time);
        break;
      case 'GOAL_OVERLAY':
        showGoalOverlay(msg.payload);
        break;
      case 'GOAL_OVERLAY_HIDE':
        hideGoalOverlay();
        break;
    }
  };

  ws.onclose = () => {
    console.log('[Overlay] Disconnected, reconnecting...');
    if (!reconnectTimer) {
      reconnectTimer = setInterval(connect, 2000);
    }
  };

  ws.onerror = () => {
    ws.close();
  };
}

// ============================================================
// State Rendering
// ============================================================
let previousState = null;

function renderState(state) {
  const scorebug = document.getElementById('scorebug');

  // Team colors via CSS custom properties
  scorebug.style.setProperty('--home-color', state.teams.home.colorPrimary);
  scorebug.style.setProperty('--home-text', state.teams.home.colorSecondary);
  scorebug.style.setProperty('--away-color', state.teams.away.colorPrimary);
  scorebug.style.setProperty('--away-text', state.teams.away.colorSecondary);

  // Team names
  document.getElementById('home-name').textContent = state.teams.home.name;
  document.getElementById('away-name').textContent = state.teams.away.name;

  // Scores (with animation on change)
  updateScore('home', state.teams.home.score);
  updateScore('away', state.teams.away.score);

  // Logos
  document.getElementById('home-logo').src = state.teams.home.logo;
  document.getElementById('away-logo').src = state.teams.away.logo;

  // Logo sizes via CSS custom properties
  document.documentElement.style.setProperty('--logo-scorebug', state.logoSize.scorebug + 'px');
  document.documentElement.style.setProperty('--logo-waiting', state.logoSize.waiting + 'px');

  // Period & time
  document.getElementById('period').textContent = state.match.period;
  updateTime(state.match.time);

  // Display mode
  handleDisplayMode(state);

  // Scorebug visibility
  if (state.displayMode === 'WAITING') {
    scorebug.classList.add('hidden');
  } else {
    scorebug.classList.remove('hidden');
  }

  previousState = JSON.parse(JSON.stringify(state));
}

function updateScore(team, newScore) {
  const el = document.getElementById(`${team}-score`);
  const oldScore = parseInt(el.textContent, 10);
  el.textContent = newScore;
  if (previousState && oldScore !== newScore) {
    el.classList.remove('score-changed');
    void el.offsetWidth; // force reflow to restart animation
    el.classList.add('score-changed');
  }
}

function updateTime(totalSeconds) {
  const m = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
  const s = String(totalSeconds % 60).padStart(2, '0');
  document.getElementById('time').textContent = `${m}:${s}`;
}

// ============================================================
// Display Mode
// ============================================================
function handleDisplayMode(state) {
  document.querySelectorAll('.mode-overlay').forEach((el) => {
    el.classList.add('hidden');
  });

  switch (state.displayMode) {
    case 'WAITING':
      document.getElementById('waiting-overlay').classList.remove('hidden');
      document.getElementById('waiting-home-name').textContent = state.teams.home.name;
      document.getElementById('waiting-away-name').textContent = state.teams.away.name;
      document.getElementById('waiting-home-logo').src = state.teams.home.logo;
      document.getElementById('waiting-away-logo').src = state.teams.away.logo;
      break;
    case 'HALFTIME':
      document.getElementById('halftime-overlay').classList.remove('hidden');
      break;
    case 'FULLTIME':
      document.getElementById('fulltime-overlay').classList.remove('hidden');
      document.getElementById('fulltime-home-name').textContent = state.teams.home.name;
      document.getElementById('fulltime-away-name').textContent = state.teams.away.name;
      document.getElementById('fulltime-home-score').textContent = state.teams.home.score;
      document.getElementById('fulltime-away-score').textContent = state.teams.away.score;
      break;
  }
}

// ============================================================
// Goal Overlay
// ============================================================
function showGoalOverlay(data) {
  const overlay = document.getElementById('goal-overlay');
  document.getElementById('goal-team').textContent = data.teamName || data.team;
  overlay.classList.remove('hidden');
  overlay.classList.add('show');
}

function hideGoalOverlay() {
  const overlay = document.getElementById('goal-overlay');
  overlay.classList.remove('show');
  overlay.classList.add('hidden');
}

// ============================================================
// Initialize
// ============================================================
connect();
