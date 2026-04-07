import React, { useState, useEffect, useRef } from 'react';
import socket from '../socket';

const DIFFICULTY_LEVELS = [
  { label: 'Beginner', depth: 1,  desc: 'Makes random-ish moves' },
  { label: 'Easy',     depth: 5,  desc: 'Occasional blunders' },
  { label: 'Medium',   depth: 10, desc: 'Solid club-level play' },
  { label: 'Hard',     depth: 15, desc: 'Strong tactical play' },
  { label: 'Expert',   depth: 20, desc: 'Near-master strength' },
];

/**
 * Pre-game lobby for online multiplayer and AI modes.
 * Emits socket events and calls onGameStart({ roomId, color }) when ready.
 */
export default function RoomLobby({ mode, onGameStart, onBack }) {
  const isAi = mode === 'ai';
  const [view, setView]           = useState(isAi ? 'ai' : 'choice');
  const [difficulty, setDifficulty] = useState(DIFFICULTY_LEVELS[3]);
  const [joinInput, setJoinInput] = useState('');
  const [createdCode, setCreatedCode] = useState('');
  const [copied, setCopied]       = useState(false);
  const [error, setError]         = useState('');
  const [loading, setLoading]     = useState(false);

  // Use a ref so the game_start handler always reads the latest createdCode
  const createdCodeRef = useRef('');
  createdCodeRef.current = createdCode;

  useEffect(() => {
    const handleRoomCreated = ({ roomId, color }) => {
      if (isAi) {
        // game_start follows immediately for AI — store code but wait for it
        createdCodeRef.current = roomId;
        setCreatedCode(roomId);
      } else {
        setCreatedCode(roomId);
        createdCodeRef.current = roomId;
        setView('waiting');
        setLoading(false);
      }
    };

    const handleGameStart = (data) => {
      const rid = data.roomId || createdCodeRef.current || joinInput.trim().toUpperCase();
      const color = data.color || (data.players?.w === socket.id ? 'w' : 'b');
      onGameStart({ roomId: rid, color });
    };

    const handleError = ({ message }) => {
      setError(message);
      setLoading(false);
    };

    socket.on('room_created', handleRoomCreated);
    socket.on('game_start',   handleGameStart);
    socket.on('error',        handleError);

    return () => {
      socket.off('room_created', handleRoomCreated);
      socket.off('game_start',   handleGameStart);
      socket.off('error',        handleError);
    };
  }, [isAi, onGameStart, joinInput]);

  const handleCreateRoom = () => {
    setError('');
    setLoading(true);
    socket.emit('create_room', { mode, depth: difficulty.depth });
  };

  const handleJoinRoom = () => {
    const code = joinInput.trim().toUpperCase();
    if (!code) { setError('Please enter a room code.'); return; }
    setError('');
    setLoading(true);
    socket.emit('join_room', { roomId: code });
  };

  const handleBack = () => {
    if (view === 'waiting' && createdCodeRef.current) {
      socket.emit('leave_room', { roomId: createdCodeRef.current });
    }
    if (view === 'choice' || view === 'ai') {
      onBack();
    } else {
      setView('choice');
      setCreatedCode('');
      setJoinInput('');
      setError('');
      setLoading(false);
    }
  };

  const copyCode = () => {
    navigator.clipboard.writeText(createdCode).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  // ── AI difficulty picker ──────────────────────────────────────────────────
  if (view === 'ai') {
    return (
      <Screen title="vs Stockfish AI" onBack={onBack}>
        <p className="text-gray-400 text-sm mb-4">Select difficulty</p>
        <div className="space-y-2 mb-6">
          {DIFFICULTY_LEVELS.map((lvl) => (
            <button
              key={lvl.depth}
              onClick={() => setDifficulty(lvl)}
              className={`w-full p-3 rounded-lg text-left border transition-colors ${
                difficulty.depth === lvl.depth
                  ? 'border-blue-500 bg-blue-600/20 text-blue-300'
                  : 'border-gray-700 bg-gray-800/60 text-gray-300 hover:border-gray-600'
              }`}
            >
              <span className="font-semibold">{lvl.label}</span>
              <span className="text-xs text-gray-500 ml-2">depth {lvl.depth}</span>
              <p className="text-xs text-gray-500 mt-0.5">{lvl.desc}</p>
            </button>
          ))}
        </div>
        <PrimaryBtn onClick={handleCreateRoom} loading={loading}>
          Start Game
        </PrimaryBtn>
        {error && <ErrorMsg>{error}</ErrorMsg>}
      </Screen>
    );
  }

  // ── Choice: create or join ────────────────────────────────────────────────
  if (view === 'choice') {
    return (
      <Screen title="Online Multiplayer" onBack={onBack}>
        <p className="text-gray-400 text-sm mb-6 text-center">
          Share a room code with a friend to play together.
        </p>
        <div className="space-y-3">
          <PrimaryBtn onClick={() => { handleCreateRoom(); }}>
            Create Game
          </PrimaryBtn>
          <button
            onClick={() => setView('join')}
            className="w-full py-3 px-4 bg-gray-700 hover:bg-gray-600 text-gray-200 rounded-xl font-semibold transition-colors"
          >
            Join Game
          </button>
        </div>
        {loading && <p className="text-gray-500 text-sm text-center mt-4">Creating room…</p>}
        {error && <ErrorMsg>{error}</ErrorMsg>}
      </Screen>
    );
  }

  // ── Join: enter room code ─────────────────────────────────────────────────
  if (view === 'join') {
    return (
      <Screen title="Join a Game" onBack={handleBack}>
        <p className="text-gray-400 text-sm mb-4">Enter the 6-character room code</p>
        <input
          type="text"
          value={joinInput}
          onChange={(e) => setJoinInput(e.target.value.toUpperCase())}
          onKeyDown={(e) => e.key === 'Enter' && handleJoinRoom()}
          placeholder="e.g. AB3X7K"
          maxLength={6}
          className="w-full px-4 py-3 bg-gray-700 border border-gray-600 rounded-xl text-white text-center text-xl font-mono tracking-widest placeholder:text-gray-600 focus:outline-none focus:border-blue-500 mb-4"
          autoFocus
          spellCheck={false}
        />
        <PrimaryBtn onClick={handleJoinRoom} loading={loading}>
          Join Game
        </PrimaryBtn>
        {error && <ErrorMsg>{error}</ErrorMsg>}
      </Screen>
    );
  }

  // ── Waiting for opponent ──────────────────────────────────────────────────
  if (view === 'waiting') {
    return (
      <Screen title="Waiting for Opponent" onBack={handleBack}>
        <p className="text-gray-400 text-sm mb-2 text-center">Share this code with your friend:</p>
        <div className="flex items-center gap-2 justify-center mb-2">
          <span className="text-4xl font-mono font-bold tracking-widest text-white bg-gray-700 px-6 py-3 rounded-xl">
            {createdCode}
          </span>
          <button
            onClick={copyCode}
            className="p-2 bg-gray-700 hover:bg-gray-600 rounded-lg text-gray-300 transition-colors"
            title="Copy code"
          >
            {copied ? '✓' : '📋'}
          </button>
        </div>
        <p className="text-gray-500 text-xs text-center mb-6">
          They enter this code on the Join screen to start the game.
        </p>
        <div className="flex justify-center">
          <div className="flex gap-1.5">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="w-2 h-2 rounded-full bg-blue-500 animate-bounce"
                style={{ animationDelay: `${i * 0.15}s` }}
              />
            ))}
          </div>
        </div>
        {error && <ErrorMsg>{error}</ErrorMsg>}
      </Screen>
    );
  }

  return null;
}

// ── Helper sub-components ─────────────────────────────────────────────────────

function Screen({ title, onBack, children }) {
  return (
    <div className="min-h-screen bg-gray-900 flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="flex items-center gap-3 mb-6">
          <button
            onClick={onBack}
            className="p-2 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-400 hover:text-white transition-colors"
          >
            ←
          </button>
          <h2 className="text-xl font-bold text-white">{title}</h2>
        </div>
        {children}
      </div>
    </div>
  );
}

function PrimaryBtn({ children, onClick, loading }) {
  return (
    <button
      onClick={onClick}
      disabled={loading}
      className="w-full py-3 px-4 bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white rounded-xl font-semibold transition-colors"
    >
      {loading ? 'Loading…' : children}
    </button>
  );
}

function ErrorMsg({ children }) {
  return (
    <p className="mt-3 text-red-400 text-sm text-center bg-red-900/20 border border-red-800/40 rounded-lg py-2 px-3">
      {children}
    </p>
  );
}
