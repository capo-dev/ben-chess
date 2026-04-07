# Ben Chess

A self-hosted, real-time chess web application with three game modes, deployable via Docker.

## Modes

| Mode | Description |
|------|-------------|
| **Local 2-Player** | Pass-and-play on the same browser tab |
| **Online Multiplayer** | Two players in separate browsers via 6-character room codes |
| **vs Stockfish AI** | Server-side Stockfish engine at five selectable difficulty levels |

## Features

- Full legal-move enforcement (chess.js, server-authoritative for network modes)
- Click-to-move and drag-and-drop
- Last-move highlighting, legal-move dots, king-in-check glow
- Promotion dialog (queen / rook / bishop / knight)
- Captured pieces display with material count
- Move history panel (algebraic notation)
- Board flip, sound toggle
- Resign and draw-offer buttons in multiplayer/AI modes
- Procedural Web Audio sounds (move, capture, check, game end)
- Responsive dark-themed UI (works on mobile)
- Stockfish runs as a server-side child process — never in the browser

---

## Local Development

### Prerequisites

- Node.js 20+
- `stockfish` binary on your PATH (for AI mode)
  - **Debian/Ubuntu:** `sudo apt install stockfish`
  - **macOS (Homebrew):** `brew install stockfish`
  - **Windows:** download from [stockfishchess.org](https://stockfishchess.org/download/) and add to PATH

### Start the server

```bash
cd server
npm install
cp ../.env.example ../.env   # edit if needed
node src/index.js
```

### Start the client (dev server with HMR)

```bash
cd client
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173).

The Vite dev server proxies `/socket.io/` to `localhost:3001` automatically, so no extra config is needed.

---

## Docker Compose Deployment

### 1. Clone and configure

```bash
git clone <your-repo-url> chess
cd chess
cp .env.example .env
```

Edit `.env` if you want to change Stockfish depth or restrict CORS origins.

### 2. Build and start

```bash
docker compose up -d --build
```

This starts three containers:

| Container | Role | Internal port |
|-----------|------|--------------|
| `client`  | React SPA served by nginx | 80 |
| `server`  | Node.js + Socket.io + Stockfish | 3001 |
| `nginx`   | Reverse proxy | **8090** (exposed to host) |

### 3. Test locally

Visit [http://localhost:8090](http://localhost:8090).

### 4. Stop

```bash
docker compose down
```

---

## Exposing via Nginx Proxy Manager

After `docker compose up`, port **8090** on your host is the single entry point for the entire app (HTML, WebSocket, API).

### Steps in Nginx Proxy Manager

1. **Proxy Hosts → Add Proxy Host**
2. **Domain Names:** `chess.yourdomain.com`
3. **Scheme:** `http`
4. **Forward Hostname / IP:** your server's LAN IP or `host.docker.internal`
5. **Forward Port:** `8090`
6. **Websockets Support:** ✅ enable (critical for Socket.io)
7. **SSL:** request a Let's Encrypt certificate on the SSL tab

> **Important:** The "Websockets Support" toggle sets the `Upgrade` and `Connection` proxy headers required by Socket.io. Without it, multiplayer and AI modes will not work.

---

## Proxmox LXC Deployment

### 1. Create an LXC container

In the Proxmox UI create an unprivileged LXC container (Debian 12 recommended, 2 CPU cores, 2 GB RAM minimum for Stockfish).

### 2. Install Docker inside the container

```bash
apt update && apt install -y ca-certificates curl gnupg
install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/debian/gpg | gpg --dearmor -o /etc/apt/keyrings/docker.gpg
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] \
  https://download.docker.com/linux/debian bookworm stable" \
  > /etc/apt/sources.list.d/docker.list
apt update && apt install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin
systemctl enable --now docker
```

### 3. Clone and deploy

```bash
apt install -y git
git clone <your-repo-url> /opt/chess
cd /opt/chess
cp .env.example .env
docker compose up -d --build
```

### 4. Auto-start on boot

Docker Compose containers start automatically because `restart: unless-stopped` is set. Docker itself is enabled via systemd above.

### 5. Point Nginx Proxy Manager

Add a proxy host pointing to `<LXC-IP>:8090` as described in the section above.

---

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3001` | Port the Node.js server listens on (internal) |
| `CLIENT_URL` | `http://localhost:5173` | Comma-separated allowed CORS origin(s) |
| `STOCKFISH_DEPTH` | `15` | Default Stockfish search depth (1–30) |

---

## Adjusting Stockfish Difficulty

### Via `.env` (applies to all newly created AI games)

```
STOCKFISH_DEPTH=10   # casual
STOCKFISH_DEPTH=15   # default / hard
STOCKFISH_DEPTH=20   # expert
```

Restart the server (`docker compose restart server`) after changing.

### Via the in-app UI

When selecting "vs Stockfish AI" you can pick from five preset levels:

| Level | Depth | Notes |
|-------|-------|-------|
| Beginner | 1 | Near-random moves |
| Easy | 5 | Occasional blunders |
| Medium | 10 | Solid club play |
| Hard | 15 | Strong tactical |
| Expert | 20 | Near-master |

The depth chosen in the UI overrides the server default for that game session.

---

## Project Structure

```
chess/
├── client/                  # React + Vite frontend
│   ├── src/
│   │   ├── components/
│   │   │   ├── Board.jsx         # react-chessboard wrapper
│   │   │   ├── GameControls.jsx  # flip, sound, resign, draw buttons
│   │   │   ├── GameOverModal.jsx # result overlay
│   │   │   ├── MoveHistory.jsx   # scrollable SAN move list
│   │   │   └── RoomLobby.jsx     # room create/join + AI difficulty picker
│   │   ├── hooks/
│   │   │   └── useChessGame.js   # central game state + socket glue
│   │   ├── utils/
│   │   │   └── sounds.js         # Web Audio API procedural sounds
│   │   ├── App.jsx               # top-level routing (home / lobby / game)
│   │   └── socket.js             # singleton Socket.io client
│   ├── Dockerfile
│   ├── nginx.conf                # SPA nginx config (inside client container)
│   └── vite.config.js
├── server/                  # Node.js + Express + Socket.io backend
│   ├── src/
│   │   ├── index.js              # socket event handlers, game loop
│   │   ├── roomManager.js        # in-memory room store
│   │   └── stockfishWorker.js    # UCI child-process wrapper
│   └── Dockerfile
├── docker-compose.yml
├── nginx.conf               # Reverse-proxy config (host-facing nginx container)
├── .env.example
└── README.md
```

---

## Socket.io Event Reference

### Client → Server

| Event | Payload | Description |
|-------|---------|-------------|
| `create_room` | `{ mode, depth? }` | Create a new room (`mode`: `'multiplayer'` or `'ai'`) |
| `join_room` | `{ roomId }` | Join an existing multiplayer room |
| `make_move` | `{ roomId, from, to, promotion? }` | Submit a move |
| `resign` | `{ roomId }` | Forfeit the game |
| `offer_draw` | `{ roomId }` | Propose a draw |
| `respond_draw` | `{ roomId, accept }` | Accept or decline draw |
| `leave_room` | `{ roomId }` | Clean exit (navigating away) |

### Server → Client

| Event | Payload | Description |
|-------|---------|-------------|
| `room_created` | `{ roomId, color }` | Room successfully created |
| `game_start` | `{ roomId, fen, color?, players?, mode }` | Both players present — game begins |
| `move_made` | `{ fen, history, lastMove, turn, move }` | A move was applied |
| `game_over` | `{ winner, reason }` | Game ended (`winner`: `'w'`, `'b'`, or `null` for draw) |
| `draw_offered` | `{ from }` | Opponent offered a draw |
| `draw_offer_sent` | — | Server confirmed your draw offer was relayed |
| `draw_declined` | — | Opponent declined your draw offer |
| `error` | `{ message }` | Something went wrong |
