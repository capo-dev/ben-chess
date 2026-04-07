/**
 * StockfishWorker — wraps the Stockfish chess engine as a UCI child process.
 *
 * Resolution order:
 *  1. stockfish npm package (stockfish/src/stockfish.js via Node.js)
 *  2. System `stockfish` binary (installed via apt-get in Docker, or locally)
 */
const { spawn } = require('child_process');

function resolveEngineCmdArgs() {
  // Attempt 1: npm package shipped JS file
  try {
    const sfPath = require.resolve('stockfish/src/stockfish.js');
    return { cmd: process.execPath, args: [sfPath] };
  } catch (_) {}

  // Attempt 2: top-level module entry
  try {
    const sfPath = require.resolve('stockfish');
    return { cmd: process.execPath, args: [sfPath] };
  } catch (_) {}

  // Fallback: system binary (installed in Docker via apt-get install stockfish)
  return { cmd: 'stockfish', args: [] };
}

class StockfishWorker {
  constructor(depth = 15) {
    this.depth = parseInt(depth, 10) || 15;
    this.callbacks = []; // queue of pending getBestMove callbacks
    this.buffer = '';
    this.proc = null;
    this._init();
  }

  _init() {
    const { cmd, args } = resolveEngineCmdArgs();

    this.proc = spawn(cmd, args, { stdio: ['pipe', 'pipe', 'pipe'] });

    this.proc.stdout.on('data', (chunk) => {
      this.buffer += chunk.toString();
      const lines = this.buffer.split('\n');
      this.buffer = lines.pop(); // keep incomplete line
      lines.forEach((line) => this._handleLine(line.trim()));
    });

    this.proc.stderr.on('data', () => {}); // suppress NNUE info noise

    this.proc.on('error', (err) => {
      console.error('[Stockfish] Process error:', err.message);
      // Drain pending callbacks with an error
      while (this.callbacks.length) {
        this.callbacks.shift()(new Error('Stockfish unavailable'), null);
      }
    });

    this._send('uci');
    this._send('isready');
  }

  _handleLine(line) {
    if (!line) return;
    if (line.startsWith('bestmove') && this.callbacks.length > 0) {
      const parts = line.split(/\s+/);
      const move = parts[1]; // e.g. "e2e4" or "(none)"
      const cb = this.callbacks.shift();
      if (move && move !== '(none)') {
        cb(null, move);
      } else {
        cb(new Error('No valid move returned by engine'), null);
      }
    }
  }

  _send(cmd) {
    try {
      if (this.proc?.stdin.writable) {
        this.proc.stdin.write(cmd + '\n');
      }
    } catch (err) {
      console.error('[Stockfish] Send error:', err.message);
    }
  }

  /**
   * @param {string} fen - FEN position string
   * @param {number|null} depth - search depth (null = use instance default)
   * @param {Function} callback - callback(err, moveUci) e.g. moveUci = "e2e4"
   */
  getBestMove(fen, depth, callback) {
    const d = depth || this.depth;
    this.callbacks.push(callback);
    this._send('ucinewgame');
    this._send(`position fen ${fen}`);
    this._send(`go depth ${d}`);
  }

  setDepth(depth) {
    this.depth = parseInt(depth, 10) || 15;
  }

  destroy() {
    this._send('quit');
    // Give the process a moment to exit cleanly before killing
    setTimeout(() => {
      try { this.proc?.kill(); } catch (_) {}
    }, 1000);
  }
}

module.exports = StockfishWorker;
