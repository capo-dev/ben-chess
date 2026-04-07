import React from 'react';

/**
 * Sidebar control panel: board flip, sound toggle, resign, draw offer, new game.
 */
export default function GameControls({
  mode,
  gameOver,
  isFlipped,
  soundEnabled,
  drawOffered,
  drawOfferSent,
  isAiThinking,
  flipBoard,
  toggleSound,
  resign,
  offerDraw,
  respondDraw,
  newGame,
  onBack,
}) {
  const isOnline = mode === 'online';
  const isAi = mode === 'ai';
  const gameActive = !gameOver;

  return (
    <div className="bg-gray-800 rounded-lg p-3 space-y-2">
      {/* AI thinking indicator */}
      {isAiThinking && gameActive && (
        <div className="flex items-center gap-2 py-1 px-2 bg-amber-900/40 rounded text-amber-400 text-sm animate-pulse-slow">
          <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4l3-3-3-3v4a8 8 0 100 16v-4l-3 3 3 3v-4a8 8 0 01-8-8z" />
          </svg>
          Stockfish is thinking…
        </div>
      )}

      {/* Draw offer received */}
      {drawOffered && gameActive && (
        <div className="bg-gray-700 rounded-lg p-3 space-y-2">
          <p className="text-gray-200 text-sm font-medium">Opponent offered a draw</p>
          <div className="flex gap-2">
            <button
              onClick={() => respondDraw(true)}
              className="flex-1 py-1.5 text-sm bg-green-700 hover:bg-green-600 text-white rounded transition-colors font-medium"
            >
              Accept
            </button>
            <button
              onClick={() => respondDraw(false)}
              className="flex-1 py-1.5 text-sm bg-red-700 hover:bg-red-600 text-white rounded transition-colors font-medium"
            >
              Decline
            </button>
          </div>
        </div>
      )}

      {/* Utility buttons row */}
      <div className="flex gap-2">
        <Btn onClick={flipBoard} title="Flip Board">
          ↕ Flip
        </Btn>
        <Btn onClick={toggleSound} title={soundEnabled ? 'Mute sounds' : 'Enable sounds'}>
          {soundEnabled ? '🔊' : '🔇'}
        </Btn>
      </div>

      {/* Game-action buttons */}
      {gameActive && (
        <div className="flex flex-wrap gap-2">
          {/* Local: New Game */}
          {mode === 'local' && (
            <Btn onClick={newGame} variant="primary" className="flex-1">
              New Game
            </Btn>
          )}

          {/* Online: Draw offer */}
          {isOnline && !drawOfferSent && !drawOffered && (
            <Btn onClick={offerDraw} variant="warning" className="flex-1">
              ½ Draw
            </Btn>
          )}
          {isOnline && drawOfferSent && (
            <Btn disabled variant="muted" className="flex-1">
              Draw Offered…
            </Btn>
          )}

          {/* Online & AI: Resign */}
          {(isOnline || isAi) && (
            <Btn
              onClick={() => {
                if (window.confirm('Resign this game?')) resign();
              }}
              variant="danger"
              className="flex-1"
            >
              Resign
            </Btn>
          )}
        </div>
      )}

      {/* Back to menu */}
      <button
        onClick={onBack}
        className="w-full py-2 px-3 text-sm text-gray-400 hover:text-gray-200 bg-gray-700/50 hover:bg-gray-700 rounded-lg transition-colors"
      >
        ← Menu
      </button>
    </div>
  );
}

function Btn({ children, onClick, variant, disabled, className = '', title }) {
  const base =
    'flex-1 min-w-[70px] py-2 px-3 rounded-lg text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed';
  const variants = {
    primary: 'bg-blue-600 hover:bg-blue-500 text-white',
    danger:  'bg-red-700 hover:bg-red-600 text-white',
    warning: 'bg-yellow-600 hover:bg-yellow-500 text-white',
    muted:   'bg-gray-700 text-gray-500 cursor-not-allowed',
    default: 'bg-gray-700 hover:bg-gray-600 text-gray-200',
  };

  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`${base} ${variants[variant ?? 'default']} ${className}`}
    >
      {children}
    </button>
  );
}
