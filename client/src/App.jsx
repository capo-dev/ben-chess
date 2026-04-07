import React, { useState, useCallback } from 'react';
import socket from './socket';
import RoomLobby from './components/RoomLobby';
import Board from './components/Board';
import MoveHistory from './components/MoveHistory';
import GameControls from './components/GameControls';
import GameOverModal from './components/GameOverModal';
import { useChessGame } from './hooks/useChessGame';

// ── Piece display helpers ─────────────────────────────────────────────────────

const PIECE_UNICODE = { q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
const PIECE_VALUE   = { q: 9, r: 5, b: 3, n: 3, p: 1 };

function PlayerBar({ label, color, captured, isActive }) {
  const totalValue = captured.reduce((s, p) => s + (PIECE_VALUE[p] ?? 0), 0);

  return (
    <div
      className={`flex items-center gap-2 py-1.5 px-2 rounded-lg transition-colors ${
        isActive ? 'bg-gray-700/60' : ''
      }`}
    >
      {/* Colour pip */}
      <div
        className={`w-3.5 h-3.5 rounded-full border-2 flex-shrink-0 ${
          color === 'w'
            ? 'bg-gray-100 border-gray-400'
            : 'bg-gray-800 border-gray-500'
        }`}
      />
      <span className="text-gray-200 text-sm font-semibold">{label}</span>

      {/* Captured pieces */}
      {captured.length > 0 && (
        <span className="text-gray-400 text-xs leading-none">
          {captured.map((p, i) => PIECE_UNICODE[p] ?? '').join('')}
          {totalValue > 0 && (
            <span className="ml-1 text-gray-600 text-[10px]">+{totalValue}</span>
          )}
        </span>
      )}

      {/* Turn indicator */}
      {isActive && (
        <span className="ml-auto w-2 h-2 rounded-full bg-green-400 flex-shrink-0 animate-pulse" />
      )}
    </div>
  );
}

// ── Game view ─────────────────────────────────────────────────────────────────

function GameView({ mode, roomId, playerColor, onBack }) {
  const game = useChessGame({ mode, roomId, playerColor });

  // Determine which player is on top/bottom based on board flip
  const myColor  = playerColor;
  const oppColor = myColor === 'w' ? 'b' : 'w';
  const topColor    = game.isFlipped ? myColor  : oppColor;
  const bottomColor = game.isFlipped ? oppColor : myColor;

  const playerLabel = (color) => {
    if (mode === 'local') return color === 'w' ? 'White' : 'Black';
    if (mode === 'ai')    return color === playerColor ? 'You' : 'Stockfish';
    return color === playerColor ? 'You' : 'Opponent';
  };

  const handleBack = useCallback(() => {
    if (roomId && mode !== 'local' && !game.gameOver) {
      socket.emit('leave_room', { roomId });
    }
    onBack();
  }, [roomId, mode, game.gameOver, onBack]);

  return (
    <div className="min-h-screen bg-gray-900 flex flex-col xl:flex-row items-center xl:items-start justify-center gap-4 p-4">
      {/* ── Board column ───────────────────────────────────────────────── */}
      <div className="flex flex-col w-full" style={{ maxWidth: 560 }}>
        {/* Top player */}
        <PlayerBar
          label={playerLabel(topColor)}
          color={topColor}
          captured={game.capturedPieces[bottomColor]}
          isActive={game.turn === topColor && !game.gameOver}
        />

        <Board
          fen={game.fen}
          isFlipped={game.isFlipped}
          customSquareStyles={game.customSquareStyles}
          onSquareClick={game.onSquareClick}
          onPieceDrop={game.onPieceDrop}
          onPromotionSelect={game.onPromotionSelect}
          pendingPromotion={game.pendingPromotion}
          arePiecesDraggable={game.arePiecesDraggable}
        />

        {/* Bottom player */}
        <PlayerBar
          label={playerLabel(bottomColor)}
          color={bottomColor}
          captured={game.capturedPieces[topColor]}
          isActive={game.turn === bottomColor && !game.gameOver}
        />
      </div>

      {/* ── Sidebar ────────────────────────────────────────────────────── */}
      <div className="w-full xl:w-64 flex-shrink-0 flex flex-col gap-3">
        {/* Game info badge */}
        <div className="bg-gray-800 rounded-lg px-3 py-2">
          <div className="flex items-center justify-between">
            <span className="text-gray-400 text-xs font-semibold uppercase tracking-wider">
              {mode === 'local'  ? 'Local 2-Player' :
               mode === 'ai'    ? 'vs Stockfish AI' :
                                  'Online Multiplayer'}
            </span>
            {roomId && (
              <span className="text-gray-600 text-xs font-mono">{roomId}</span>
            )}
          </div>
        </div>

        <MoveHistory history={game.history} />

        <GameControls
          mode={mode}
          gameOver={game.gameOver}
          isFlipped={game.isFlipped}
          soundEnabled={game.soundEnabled}
          drawOffered={game.drawOffered}
          drawOfferSent={game.drawOfferSent}
          isAiThinking={game.isAiThinking}
          flipBoard={game.flipBoard}
          toggleSound={game.toggleSound}
          resign={game.resign}
          offerDraw={game.offerDraw}
          respondDraw={game.respondDraw}
          newGame={game.newGame}
          onBack={handleBack}
        />
      </div>

      {/* ── Game over overlay ───────────────────────────────────────────── */}
      {game.gameOver && (
        <GameOverModal
          gameOver={game.gameOver}
          playerColor={playerColor}
          onNewGame={mode === 'local' ? game.newGame : null}
          onBack={handleBack}
        />
      )}
    </div>
  );
}

// ── Home screen ───────────────────────────────────────────────────────────────

function ModeCard({ icon, title, description, onClick }) {
  return (
    <button
      onClick={onClick}
      className="w-full p-4 bg-gray-800 hover:bg-gray-700 border border-gray-700 hover:border-gray-500 rounded-xl transition-all text-left group"
    >
      <div className="flex items-start gap-3">
        <span className="text-3xl">{icon}</span>
        <div>
          <div className="font-semibold text-gray-100 group-hover:text-white transition-colors">
            {title}
          </div>
          <div className="text-sm text-gray-500 mt-0.5">{description}</div>
        </div>
        <span className="ml-auto text-gray-600 group-hover:text-gray-400 transition-colors self-center">
          →
        </span>
      </div>
    </button>
  );
}

function HomeScreen({ onSelectMode }) {
  return (
    <div className="min-h-screen bg-gray-900 flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        {/* Logo */}
        <div className="text-center mb-10">
          <div className="text-7xl mb-3 select-none">♟</div>
          <h1 className="text-3xl font-bold text-white">Ben Chess</h1>
          <p className="text-gray-500 text-sm mt-1">Self-hosted · Open source</p>
        </div>

        {/* Mode selection */}
        <div className="space-y-3">
          <ModeCard
            icon="⚔️"
            title="Local 2-Player"
            description="Pass &amp; play on the same device"
            onClick={() => onSelectMode('local')}
          />
          <ModeCard
            icon="🌐"
            title="Online Multiplayer"
            description="Challenge a friend via room code"
            onClick={() => onSelectMode('online')}
          />
          <ModeCard
            icon="🤖"
            title="vs Stockfish AI"
            description="Play against the computer engine"
            onClick={() => onSelectMode('ai')}
          />
        </div>
      </div>
    </div>
  );
}

// ── App root ──────────────────────────────────────────────────────────────────

export default function App() {
  const [screen, setScreen]           = useState('home');   // 'home' | 'lobby' | 'game'
  const [mode, setMode]               = useState(null);
  const [roomId, setRoomId]           = useState(null);
  const [playerColor, setPlayerColor] = useState('w');

  const handleSelectMode = (selectedMode) => {
    setMode(selectedMode);
    setScreen(selectedMode === 'local' ? 'game' : 'lobby');
  };

  const handleGameStart = useCallback(({ roomId: rid, color }) => {
    setRoomId(rid);
    setPlayerColor(color);
    setScreen('game');
  }, []);

  const handleBack = useCallback(() => {
    setScreen('home');
    setMode(null);
    setRoomId(null);
    setPlayerColor('w');
  }, []);

  if (screen === 'home') return <HomeScreen onSelectMode={handleSelectMode} />;

  if (screen === 'lobby') {
    return (
      <RoomLobby mode={mode} onGameStart={handleGameStart} onBack={handleBack} />
    );
  }

  if (screen === 'game') {
    return (
      <GameView
        mode={mode}
        roomId={roomId}
        playerColor={playerColor}
        onBack={handleBack}
      />
    );
  }

  return null;
}
