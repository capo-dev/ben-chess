const { Chess } = require('chess.js');
const StockfishWorker = require('./stockfishWorker');

/** @type {Map<string, Room>} */
const rooms = new Map();

const CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // omit ambiguous chars (O/0, I/1)

function generateRoomCode() {
  let code;
  do {
    code = Array.from({ length: 6 }, () => CHARS[Math.floor(Math.random() * CHARS.length)]).join('');
  } while (rooms.has(code));
  return code;
}

/**
 * @param {'multiplayer'|'ai'} mode
 * @param {number} stockfishDepth
 * @returns {Room}
 */
function createRoom(mode, stockfishDepth = 15) {
  const id = generateRoomCode();
  const room = {
    id,
    mode,
    chess: new Chess(),
    players: [],          // [socketId, ...]
    playerColors: {},     // socketId -> 'w' | 'b'
    drawOffer: null,      // socketId who offered draw
    stockfish: mode === 'ai' ? new StockfishWorker(stockfishDepth) : null,
    status: 'waiting',    // 'waiting' | 'playing' | 'ended'
    createdAt: Date.now(),
  };
  rooms.set(id, room);
  return room;
}

function getRoom(roomId) {
  if (!roomId) return null;
  return rooms.get(roomId.toUpperCase().trim()) || null;
}

function deleteRoom(roomId) {
  const room = rooms.get(roomId);
  if (!room) return;
  room.stockfish?.destroy();
  rooms.delete(roomId);
}

// Periodically clean up stale rooms (older than 24 h with no active game)
setInterval(() => {
  const cutoff = Date.now() - 24 * 60 * 60 * 1000;
  for (const [id, room] of rooms) {
    if (room.createdAt < cutoff) deleteRoom(id);
  }
}, 30 * 60 * 1000);

module.exports = { rooms, createRoom, getRoom, deleteRoom };
