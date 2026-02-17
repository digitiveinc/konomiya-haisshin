// ============================================================
// WebSocket Connection
// ============================================================
let ws;
let currentState = null;

function connect() {
  const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  ws = new WebSocket(`${protocol}//${location.host}`);

  ws.onopen = () => {
    document.getElementById('connection-status').textContent = 'CONNECTED';
    document.getElementById('connection-status').className = 'status status--connected';
  };

  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    switch (msg.type) {
      case 'STATE_SYNC':
        currentState = msg.payload;
        renderControlState(msg.payload);
        break;
      case 'TIMER_TICK':
        if (currentState) currentState.match.time = msg.payload.time;
        updateTimerDisplay(msg.payload.time);
        break;
    }
  };

  ws.onclose = () => {
    document.getElementById('connection-status').textContent = 'DISCONNECTED';
    document.getElementById('connection-status').className = 'status status--disconnected';
    setTimeout(connect, 2000);
  };

  ws.onerror = () => {
    ws.close();
  };
}

function send(type, payload) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type, payload: payload || {} }));
  }
}

// ============================================================
// Render State
// ============================================================
function renderControlState(state) {
  // Team names
  document.getElementById('ctrl-home-name').textContent = state.teams.home.name;
  document.getElementById('ctrl-away-name').textContent = state.teams.away.name;

  // Scores
  document.getElementById('ctrl-home-score').textContent = state.teams.home.score;
  document.getElementById('ctrl-away-score').textContent = state.teams.away.score;

  // Timer
  updateTimerDisplay(state.match.time);

  // Active period
  document.querySelectorAll('.btn--period').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.period === state.match.period);
  });

  // Active display mode
  document.querySelectorAll('.btn--mode').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mode === state.displayMode);
  });

  // Team settings inputs
  document.getElementById('input-home-name').value = state.teams.home.name;
  document.getElementById('input-away-name').value = state.teams.away.name;
  document.getElementById('input-home-color').value = state.teams.home.colorPrimary;
  document.getElementById('input-away-color').value = state.teams.away.colorPrimary;

  // Logo previews
  document.getElementById('preview-home-logo').src = state.teams.home.logo;
  document.getElementById('preview-away-logo').src = state.teams.away.logo;

  // Logo sizes
  document.getElementById('size-scorebug').value = state.logoSize.scorebug;
  document.getElementById('size-scorebug-val').textContent = state.logoSize.scorebug + 'px';
  document.getElementById('size-waiting').value = state.logoSize.waiting;
  document.getElementById('size-waiting-val').textContent = state.logoSize.waiting + 'px';

  // Start/Stop button state
  document.getElementById('btn-start').disabled = state.match.isRunning;
  document.getElementById('btn-stop').disabled = !state.match.isRunning;
}

function updateTimerDisplay(totalSeconds) {
  const m = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
  const s = String(totalSeconds % 60).padStart(2, '0');
  document.getElementById('ctrl-timer').textContent = `${m}:${s}`;
}

// ============================================================
// Event Listeners
// ============================================================
document.addEventListener('DOMContentLoaded', () => {
  // Score buttons
  document.querySelectorAll('[data-team][data-delta]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const team = btn.dataset.team;
      const delta = parseInt(btn.dataset.delta, 10);

      if (delta < 0) {
        showConfirm(`${team.toUpperCase()} のスコアを減らしますか？`, () => {
          send('SCORE_UPDATE', { team, delta });
        });
      } else {
        send('SCORE_UPDATE', { team, delta });
      }
    });
  });

  // Timer
  document.getElementById('btn-start').addEventListener('click', () => send('TIMER_START'));
  document.getElementById('btn-stop').addEventListener('click', () => send('TIMER_STOP'));

  // Timer adjust
  const adjustMap = {
    'btn-time-m60': -60,
    'btn-time-m10': -10,
    'btn-time-m1': -1,
    'btn-time-p1': 1,
    'btn-time-p10': 10,
    'btn-time-p60': 60,
  };
  Object.entries(adjustMap).forEach(([id, delta]) => {
    document.getElementById(id).addEventListener('click', () => {
      if (!currentState) return;
      const newTime = Math.max(0, currentState.match.time + delta);
      send('TIMER_SET', { seconds: newTime });
    });
  });
  document.getElementById('btn-reset').addEventListener('click', () => {
    showConfirm('タイマーをリセットしますか？', () => send('TIMER_RESET'));
  });

  // Period
  document.querySelectorAll('[data-period]').forEach((btn) => {
    btn.addEventListener('click', () => {
      send('PERIOD_SET', { period: btn.dataset.period });
    });
  });

  // Display mode
  document.querySelectorAll('[data-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      send('DISPLAY_MODE_SET', { mode: btn.dataset.mode });
    });
  });

  // Goal overlay
  document.getElementById('btn-goal-home').addEventListener('click', () => {
    send('SHOW_GOAL_OVERLAY', { team: 'home' });
  });
  document.getElementById('btn-goal-away').addEventListener('click', () => {
    send('SHOW_GOAL_OVERLAY', { team: 'away' });
  });

  // Team settings
  document.getElementById('btn-apply-teams').addEventListener('click', () => {
    send('TEAM_UPDATE', {
      team: 'home',
      name: document.getElementById('input-home-name').value,
      colorPrimary: document.getElementById('input-home-color').value,
    });
    send('TEAM_UPDATE', {
      team: 'away',
      name: document.getElementById('input-away-name').value,
      colorPrimary: document.getElementById('input-away-color').value,
    });
  });

  // Logo upload
  document.getElementById('input-home-logo').addEventListener('change', (e) => {
    uploadLogo('home', e.target.files[0]);
  });
  document.getElementById('input-away-logo').addEventListener('change', (e) => {
    uploadLogo('away', e.target.files[0]);
  });

  // Logo size sliders
  document.getElementById('size-scorebug').addEventListener('input', (e) => {
    const size = parseInt(e.target.value, 10);
    document.getElementById('size-scorebug-val').textContent = size + 'px';
    send('LOGO_SIZE_SET', { target: 'scorebug', size });
  });
  document.getElementById('size-waiting').addEventListener('input', (e) => {
    const size = parseInt(e.target.value, 10);
    document.getElementById('size-waiting-val').textContent = size + 'px';
    send('LOGO_SIZE_SET', { target: 'waiting', size });
  });

  // Keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

    switch (e.key.toUpperCase()) {
      case 'H':
        send('SCORE_UPDATE', { team: 'home', delta: 1 });
        break;
      case 'A':
        send('SCORE_UPDATE', { team: 'away', delta: 1 });
        break;
      case 'S':
        send('TIMER_START');
        break;
      case 'P':
        send('TIMER_STOP');
        break;
    }
  });
});

// ============================================================
// Confirmation Dialog
// ============================================================
let confirmCallback = null;

function showConfirm(message, onConfirm) {
  const dialog = document.getElementById('confirm-dialog');
  document.getElementById('confirm-message').textContent = message;
  confirmCallback = onConfirm;
  dialog.showModal();
}

document.getElementById('confirm-yes').addEventListener('click', () => {
  if (confirmCallback) confirmCallback();
  document.getElementById('confirm-dialog').close();
  confirmCallback = null;
});

document.getElementById('confirm-no').addEventListener('click', () => {
  document.getElementById('confirm-dialog').close();
  confirmCallback = null;
});

// ============================================================
// Logo Upload
// ============================================================
async function uploadLogo(team, file) {
  if (!file) return;
  const ext = file.name.split('.').pop();
  const res = await fetch(`/api/upload-logo/${team}`, {
    method: 'POST',
    headers: { 'X-File-Ext': ext },
    body: file,
  });
  if (res.ok) {
    const data = await res.json();
    document.getElementById(`preview-${team}-logo`).src = data.logo;
  }
}

// ============================================================
// Initialize
// ============================================================
connect();
