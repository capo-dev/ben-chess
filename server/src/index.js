require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const { rooms, createRoom, getRoom, deleteRoom } = require('./roomManager');

const app = express();
const server = http.createServer(app);

const PORT = parseInt(process.env.PORT, 10) || 3001;
const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173';
const STOCKFISH_DEPTH = parseInt(process.env.STOCKFISH_DEPTH, 10) || 15;

const io = new Server(server, {
  cors: {
    origin: CLIENT_URL.split(',').map((u) => u.trim()),
    methods: ['GET', 'POST'],
    credentials: true,
  },
});

app.get('/health', (_req, res) => res.json({ status: 'ok', rooms: rooms.size }));

// ── Helpers ────────────────────────────────────────────────────────────────

function getGameOverInfo(chess) {
  if (chess.isCheckmate()) {
    // The side that just moved wins; turn() now points to the LOSING side
    return { winner: chess.turn() === 'w' ? 'b' : 'w', reason: 'checkmate' };
  }
  if (chess.isStalemate())           return { winner: null, reason: 'stalemate' };
  if (chess.isInsufficientMaterial()) return { winner: null, reason: 'insufficient_material' };
  if (chess.isThreefoldRepetition()) return { winner: null, reason: 'threefold_repetition' };
  if (chess.isDraw())                return { winner: null, reason: 'fifty_move_rule' };
  return null;
}

function buildMovePayload(chess, move) {
  return {
    fen: chess.fen(),
    history: chess.history({ verbose: true }),
    lastMove: { from: move.from, to: move.to },
    turn: chess.turn(),
    move: {
      san: move.san,
      from: move.from,
      to: move.to,
      piece: move.piece,
      captured: move.captured || null,
      flags: move.flags,
    },
  };
}

function cleanupRoom(roomId, socket) {
  const room = getRoom(roomId);
  if (!room) return;

  const playerColor = room.playerColors[socket.id];
  if (playerColor && room.status === 'playing') {
    const winner = playerColor === 'w' ? 'b' : 'w';
    room.status = 'ended';
    io.to(roomId).emit('game_over', { winner, reason: 'disconnect' });
  }

  room.players = room.players.filter((p) => p !== socket.id);
  delete room.playerColors[socket.id];
  socket.leave(roomId);

  if (room.players.length === 0) {
    setTimeout(() => deleteRoom(roomId), 10_000);
  }
}

// ── AI move handler (called after player's move is broadcast) ──────────────

function triggerAiMove(room, roomId) {
  const { chess, stockfish } = room;
  if (!stockfish || chess.turn() !== 'b' || chess.isGameOver()) return;

  stockfish.getBestMove(chess.fen(), null, (err, uciMove) => {
    if (err || !uciMove) {
      console.error('[AI] Stockfish error:', err?.message);
      return;
    }

    const from = uciMove.slice(0, 2);
    const to   = uciMove.slice(2, 4);
    const promo = uciMove.length > 4 ? uciMove[4] : undefined;

    let aiMove;
    try {
      aiMove = chess.move({ from, to, promotion: promo || 'q' });
    } catch (e) {
      console.error('[AI] Invalid engine move:', uciMove, e.message);
      return;
    }
    if (!aiMove) return;

    io.to(roomId).emit('move_made', buildMovePayload(chess, aiMove));

    const over = getGameOverInfo(chess);
    if (over) {
      room.status = 'ended';
      io.to(roomId).emit('game_over', over);
    }
  });
}

// ── Socket.io ──────────────────────────────────────────────────────────────

io.on('connection', (socket) => {
  console.log('[socket] connect:', socket.id);

  // ── create_room ──────────────────────────────────────────────────────────
  socket.on('create_room', ({ mode, depth } = {}) => {
    const sfDepth = parseInt(depth, 10) || STOCKFISH_DEPTH;
    const room = createRoom(mode === 'ai' ? 'ai' : 'multiplayer', sfDepth);

    room.players.push(socket.id);
    room.playerColors[socket.id] = 'w';
    socket.join(room.id);

    socket.emit('room_created', { roomId: room.id, color: 'w' });

    if (room.mode === 'ai') {
      room.status = 'playing';
      socket.emit('game_start', {
        roomId: room.id,
        fen: room.chess.fen(),
        color: 'w',
        mode: 'ai',
      });
    }
  });

  // ── join_room ────────────────────────────────────────────────────────────
  socket.on('join_room', ({ roomId } = {}) => {
    const room = getRoom(roomId);

    if (!room) {
      socket.emit('error', { message: 'Room not found. Check the code and try again.' });
      return;
    }
    if (room.status !== 'waiting' || room.players.length >= 2) {
      socket.emit('error', { message: 'This room is full or the game has already started.' });
      return;
    }

    room.players.push(socket.id);
    room.playerColors[socket.id] = 'b';
    room.status = 'playing';
    socket.join(room.id);

    io.to(room.id).emit('game_start', {
      roomId: room.id,
      fen: room.chess.fen(),
      players: { w: room.players[0], b: socket.id },
      mode: 'multiplayer',
    });
  });

  // ── make_move ────────────────────────────────────────────────────────────
  socket.on('make_move', ({ roomId, from, to, promotion } = {}) => {
    const room = getRoom(roomId);
    if (!room || room.status !== 'playing') {
      socket.emit('error', { message: 'No active game found.' });
      return;
    }

    const playerColor = room.playerColors[socket.id];
    if (!playerColor) {
      socket.emit('error', { message: 'You are not a player in this room.' });
      return;
    }
    if (room.chess.turn() !== playerColor) {
      socket.emit('error', { message: 'It is not your turn.' });
      return;
    }

    let move;
    try {
      move = room.chess.move({ from, to, promotion: promotion || 'q' });
    } catch (_) {
      socket.emit('error', { message: 'Illegal move.' });
      return;
    }
    if (!move) {
      socket.emit('error', { message: 'Illegal move.' });
      return;
    }

    io.to(room.id).emit('move_made', buildMovePayload(room.chess, move));

    const over = getGameOverInfo(room.chess);
    if (over) {
      room.status = 'ended';
      io.to(room.id).emit('game_over', over);
      return;
    }

    if (room.mode === 'ai') {
      triggerAiMove(room, room.id);
    }
  });

  // ── resign ───────────────────────────────────────────────────────────────
  socket.on('resign', ({ roomId } = {}) => {
    const room = getRoom(roomId);
    if (!room || room.status !== 'playing') return;

    const playerColor = room.playerColors[socket.id];
    if (!playerColor) return;

    room.status = 'ended';
    io.to(room.id).emit('game_over', {
      winner: playerColor === 'w' ? 'b' : 'w',
      reason: 'resign',
    });
  });

  // ── offer_draw ───────────────────────────────────────────────────────────
  socket.on('offer_draw', ({ roomId } = {}) => {
    const room = getRoom(roomId);
    if (!room || room.status !== 'playing' || room.mode === 'ai') return;

    const playerColor = room.playerColors[socket.id];
    if (!playerColor) return;

    room.drawOffer = socket.id;
    socket.emit('draw_offer_sent');

    const opponentId = room.players.find((p) => p !== socket.id);
    if (opponentId) {
      io.to(opponentId).emit('draw_offered', { from: playerColor });
    }
  });

  // ── respond_draw ─────────────────────────────────────────────────────────
  socket.on('respond_draw', ({ roomId, accept } = {}) => {
    const room = getRoom(roomId);
    if (!room || room.status !== 'playing' || !room.drawOffer) return;

    room.drawOffer = null;

    if (accept) {
      room.status = 'ended';
      io.to(room.id).emit('game_over', { winner: null, reason: 'draw_agreement' });
    } else {
      io.to(room.id).emit('draw_declined');
    }
  });

  // ── leave_room (explicit navigation away) ────────────────────────────────
  socket.on('leave_room', ({ roomId } = {}) => {
    cleanupRoom(roomId, socket);
  });

  // ── disconnect ───────────────────────────────────────────────────────────
  socket.on('disconnect', () => {
    console.log('[socket] disconnect:', socket.id);
    for (const [roomId, room] of rooms) {
      if (room.players.includes(socket.id)) {
        cleanupRoom(roomId, socket);
      }
    }
  });
});

server.listen(PORT, () => {
  console.log(`Chess server listening on :${PORT}`);
});
