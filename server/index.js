const express = require('express');
const http = require('http');
const { WebSocketServer } = require('ws');
const path = require('path');
const fs = require('fs');

// ============================================================
// Express Setup
// ============================================================
const app = express();
const server = http.createServer(app);

app.use(express.static(path.join(__dirname, '..', 'public')));

// Logo upload API
app.post('/api/upload-logo/:team', express.raw({ type: '*/*', limit: '5mb' }), (req, res) => {
  const team = req.params.team;
  if (team !== 'home' && team !== 'away') {
    return res.status(400).json({ error: 'Invalid team' });
  }
  const ext = (req.headers['x-file-ext'] || 'png').replace(/[^a-zA-Z0-9]/g, '');
  const filename = `${team}.${ext}`;
  const filepath = path.join(__dirname, '..', 'public', 'assets', filename);
  fs.writeFileSync(filepath, req.body);
  const logoUrl = `/assets/${filename}?t=${Date.now()}`;
  state.teams[team].logo = logoUrl;
  broadcastState();
  res.json({ logo: logoUrl });
});

app.get('/control', (_req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'control', 'index.html'));
});
app.get('/overlay', (_req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'overlay', 'index.html'));
});

// ============================================================
// State
// ============================================================
const state = {
  match: {
    period: '1ST',
    time: 0,
    isRunning: false,
  },
  teams: {
    home: {
      name: 'HOME',
      score: 0,
      colorPrimary: '#0033cc',
      colorSecondary: '#ffffff',
      logo: '/assets/home.svg',
    },
    away: {
      name: 'AWAY',
      score: 0,
      colorPrimary: '#cc0000',
      colorSecondary: '#ffffff',
      logo: '/assets/away.svg',
    },
  },
  displayMode: 'MATCH',
  logoSize: {
    scorebug: 44,
    waiting: 180,
  },
};

// ============================================================
// WebSocket Server
// ============================================================
const wss = new WebSocketServer({ server });

function broadcastToAll(message) {
  const data = JSON.stringify(message);
  wss.clients.forEach((client) => {
    if (client.readyState === 1) {
      client.send(data);
    }
  });
}

function broadcastState() {
  broadcastToAll({ type: 'STATE_SYNC', payload: state });
}

wss.on('connection', (ws) => {
  console.log('[WS] Client connected');
  ws.send(JSON.stringify({ type: 'STATE_SYNC', payload: state }));

  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(raw);
      handleCommand(msg);
    } catch (e) {
      console.error('[WS] Invalid message:', e.message);
    }
  });

  ws.on('close', () => {
    console.log('[WS] Client disconnected');
  });
});

// ============================================================
// Timer
// ============================================================
let timerInterval = null;

function startTimer() {
  if (timerInterval) return;
  state.match.isRunning = true;
  timerInterval = setInterval(() => {
    state.match.time += 1;
    broadcastToAll({ type: 'TIMER_TICK', payload: { time: state.match.time } });
  }, 1000);
  broadcastState();
}

function stopTimer() {
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
  state.match.isRunning = false;
  broadcastState();
}

function resetTimer() {
  stopTimer();
  state.match.time = 0;
  broadcastState();
}

// ============================================================
// Goal Overlay
// ============================================================
let goalOverlayTimeout = null;

function handleGoalOverlay(payload) {
  if (goalOverlayTimeout) {
    clearTimeout(goalOverlayTimeout);
  }
  const teamName = state.teams[payload.team].name;
  broadcastToAll({ type: 'GOAL_OVERLAY', payload: { team: payload.team, teamName } });
  goalOverlayTimeout = setTimeout(() => {
    broadcastToAll({ type: 'GOAL_OVERLAY_HIDE', payload: {} });
    goalOverlayTimeout = null;
  }, 3000);
}

// ============================================================
// Command Handler
// ============================================================
function handleCommand(msg) {
  switch (msg.type) {
    case 'SCORE_UPDATE': {
      const { team, delta } = msg.payload;
      if (team !== 'home' && team !== 'away') return;
      const newScore = state.teams[team].score + delta;
      if (newScore < 0) return;
      state.teams[team].score = newScore;
      console.log(`[SCORE] ${team.toUpperCase()} ${delta > 0 ? '+' : ''}${delta} → ${newScore}`);
      broadcastState();
      break;
    }
    case 'TIMER_START':
      startTimer();
      break;
    case 'TIMER_STOP':
      stopTimer();
      break;
    case 'TIMER_RESET':
      resetTimer();
      break;
    case 'TIMER_SET':
      state.match.time = msg.payload.seconds;
      broadcastState();
      break;
    case 'PERIOD_SET':
      state.match.period = msg.payload.period;
      console.log(`[PERIOD] → ${msg.payload.period}`);
      broadcastState();
      break;
    case 'DISPLAY_MODE_SET':
      state.displayMode = msg.payload.mode;
      console.log(`[MODE] → ${msg.payload.mode}`);
      broadcastState();
      break;
    case 'TEAM_UPDATE': {
      const { team, ...updates } = msg.payload;
      if (team !== 'home' && team !== 'away') return;
      if (updates.name !== undefined) state.teams[team].name = updates.name;
      if (updates.colorPrimary !== undefined) state.teams[team].colorPrimary = updates.colorPrimary;
      if (updates.colorSecondary !== undefined) state.teams[team].colorSecondary = updates.colorSecondary;
      if (updates.logo !== undefined) state.teams[team].logo = updates.logo;
      console.log(`[TEAM] ${team.toUpperCase()} updated`);
      broadcastState();
      break;
    }
    case 'SHOW_GOAL_OVERLAY':
      handleGoalOverlay(msg.payload);
      break;
    case 'LOGO_SIZE_SET': {
      const { target, size } = msg.payload;
      if (target === 'scorebug' || target === 'waiting') {
        state.logoSize[target] = Math.max(20, Math.min(400, size));
      }
      broadcastState();
      break;
    }
    case 'REQUEST_STATE':
      broadcastState();
      break;
  }
}

// ============================================================
// Start Server
// ============================================================
const PORT = 3000;
server.listen(PORT, () => {
  console.log(`\n  Soccer Broadcast Overlay`);
  console.log(`  ─────────────────────────`);
  console.log(`  Control : http://localhost:${PORT}/control`);
  console.log(`  Overlay : http://localhost:${PORT}/overlay`);
  console.log(`  (OBS Browser Source → http://localhost:${PORT}/overlay)\n`);
});
