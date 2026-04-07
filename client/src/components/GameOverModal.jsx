import React from 'react';

const REASON_TEXT = {
  checkmate:             'by checkmate',
  stalemate:             'by stalemate',
  insufficient_material: 'by insufficient material',
  threefold_repetition:  'by threefold repetition',
  fifty_move_rule:       'by 50-move rule',
  draw_agreement:        'by mutual agreement',
  resign:                'by resignation',
  disconnect:            'opponent disconnected',
};

/**
 * Full-screen overlay shown when the game ends.
 */
export default function GameOverModal({ gameOver, playerColor, onNewGame, onBack }) {
  if (!gameOver) return null;

  const { winner, reason } = gameOver;

  let headline, headlineColor;
  if (winner === null) {
    headline = 'Draw!';
    headlineColor = 'text-yellow-400';
  } else if (winner === playerColor) {
    headline = 'You Win! 🎉';
    headlineColor = 'text-green-400';
  } else {
    headline = 'You Lose';
    headlineColor = 'text-red-400';
  }

  const sub = REASON_TEXT[reason] ?? reason ?? '';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm animate-fade-in">
      <div className="bg-gray-800 border border-gray-700 rounded-2xl shadow-2xl p-8 max-w-sm w-full mx-4 text-center">
        <div className="text-6xl mb-3">
          {winner === null ? '🤝' : winner === playerColor ? '♔' : '♚'}
        </div>
        <h2 className={`text-3xl font-bold mb-1 ${headlineColor}`}>{headline}</h2>
        <p className="text-gray-400 text-sm mb-6 capitalize">{sub}</p>

        <div className="flex gap-3 justify-center">
          {onNewGame && (
            <button
              onClick={onNewGame}
              className="px-6 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-semibold transition-colors"
            >
              Play Again
            </button>
          )}
          <button
            onClick={onBack}
            className="px-6 py-2.5 bg-gray-700 hover:bg-gray-600 text-gray-200 rounded-xl transition-colors"
          >
            Main Menu
          </button>
        </div>
      </div>
    </div>
  );
}
