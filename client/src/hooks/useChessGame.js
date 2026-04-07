import { useState, useEffect, useCallback, useRef } from 'react';
import { Chess } from 'chess.js';
import socket from '../socket';
import { sounds } from '../utils/sounds';

/**
 * Central game hook.
 *
 * For local mode: chess.js manages everything client-side.
 * For online/ai: chess.js mirrors server state; server is authoritative.
 *
 * Returns all state + action callbacks needed by the UI.
 */
export function useChessGame({ mode, roomId, playerColor }) {
  // ── Local chess.js instance (authoritative in local mode; mirror in server modes) ──
  const chessRef = useRef(new Chess());

  // ── Reactive state ────────────────────────────────────────────────────────
  const [fen, setFen]                         = useState(chessRef.current.fen());
  const [history, setHistory]                 = useState([]);
  const [capturedPieces, setCapturedPieces]   = useState({ w: [], b: [] });
  const [lastMove, setLastMove]               = useState(null);
  const [selectedSquare, setSelectedSquare]   = useState(null);
  const [legalMoves, setLegalMoves]           = useState([]);   // verbose move objects from selected sq
  const [pendingPromotion, setPendingPromotion] = useState(null); // { from, to }
  const [isFlipped, setIsFlipped]             = useState(false);
  const [soundEnabled, setSoundEnabled]       = useState(true);
  const [gameOver, setGameOver]               = useState(null);  // { winner, reason }
  const [drawOffered, setDrawOffered]         = useState(false); // opponent offered
  const [drawOfferSent, setDrawOfferSent]     = useState(false); // we offered

  // Keep a stable ref to soundEnabled so sound callbacks don't become stale
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  // ── Captured-piece calculation ────────────────────────────────────────────
  const calcCaptured = useCallback((chess) => {
    const start = { w: { p: 8, n: 2, b: 2, r: 2, q: 1 }, b: { p: 8, n: 2, b: 2, r: 2, q: 1 } };
    const cur   = { w: { p: 0, n: 0, b: 0, r: 0, q: 0 }, b: { p: 0, n: 0, b: 0, r: 0, q: 0 } };

    chess.board().flat().filter(Boolean).forEach(({ color, type }) => {
      if (cur[color]?.[type] !== undefined) cur[color][type]++;
    });

    const captured = { w: [], b: [] };
    for (const piece of ['q', 'r', 'b', 'n', 'p']) {
      for (let i = 0; i < start.b[piece] - cur.b[piece]; i++) captured.w.push(piece);
      for (let i = 0; i < start.w[piece] - cur.w[piece]; i++) captured.b.push(piece);
    }
    setCapturedPieces(captured);
  }, []);

  // ── Sound helper ──────────────────────────────────────────────────────────
  const playSound = useCallback((move, inCheck) => {
    if (!soundEnabledRef.current) return;
    if (inCheck)          sounds.check();
    else if (move?.captured) sounds.capture();
    else                  sounds.move();
  }, []);

  // ── Apply a move result to local state ───────────────────────────────────
  const applyState = useCallback((chess, move) => {
    setFen(chess.fen());
    setHistory(chess.history({ verbose: true }));
    setLastMove(move ? { from: move.from, to: move.to } : null);
    setSelectedSquare(null);
    setLegalMoves([]);
    calcCaptured(chess);
    if (move) playSound(move, chess.inCheck());
  }, [calcCaptured, playSound]);

  // ── LOCAL mode: make a move ───────────────────────────────────────────────
  const makeLocalMove = useCallback((from, to, promotion) => {
    if (gameOver) return false;
    const chess = chessRef.current;
    let move;
    try {
      move = chess.move({ from, to, promotion: promotion || 'q' });
    } catch (_) {
      return false;
    }
    if (!move) return false;

    applyState(chess, move);

    if (chess.isGameOver()) {
      let winner = null, reason = 'draw';
      if (chess.isCheckmate()) {
        // The side that just moved wins
        winner = move.color;
        reason = 'checkmate';
      } else if (chess.isStalemate())               reason = 'stalemate';
      else if (chess.isThreefoldRepetition())       reason = 'threefold_repetition';
      else if (chess.isInsufficientMaterial())      reason = 'insufficient_material';
      else                                          reason = 'fifty_move_rule';

      setGameOver({ winner, reason });
      if (soundEnabledRef.current) sounds.gameEnd();
    }
    return true;
  }, [gameOver, applyState]);

  // ── SERVER modes: send move via socket ────────────────────────────────────
  const makeServerMove = useCallback((from, to, promotion) => {
    if (!roomId || gameOver) return;
    socket.emit('make_move', { roomId, from, to, promotion });
  }, [roomId, gameOver]);

  // ── Unified move dispatcher ───────────────────────────────────────────────
  const makeMove = useCallback((from, to, promotion) => {
    if (mode === 'local') return makeLocalMove(from, to, promotion);
    makeServerMove(from, to, promotion);
    return true;
  }, [mode, makeLocalMove, makeServerMove]);

  // ── Square click handler (click-to-move) ──────────────────────────────────
  const onSquareClick = useCallback((square) => {
    if (gameOver) return;
    const chess = chessRef.current;
    const turn  = chess.turn();

    // Server modes: only move on your turn
    if (mode !== 'local' && turn !== playerColor) return;

    // If a square is already selected, try to complete the move
    if (selectedSquare) {
      const isLegal = legalMoves.some((m) => m.to === square);

      if (isLegal) {
        const piece = chess.get(selectedSquare);
        const rank  = square[1];
        const isPromo = piece?.type === 'p' &&
          ((piece.color === 'w' && rank === '8') || (piece.color === 'b' && rank === '1'));

        if (isPromo) {
          setPendingPromotion({ from: selectedSquare, to: square });
          setSelectedSquare(null);
          setLegalMoves([]);
        } else {
          makeMove(selectedSquare, square);
          // State updates (setSelectedSquare etc.) are inside makeMove/applyState
        }
        return;
      }

      // Clicked same square or an invalid target → deselect
      setSelectedSquare(null);
      setLegalMoves([]);
    }

    // Try to select a piece
    const piece = chess.get(square);
    if (!piece || piece.color !== turn) return;
    if (mode !== 'local' && piece.color !== playerColor) return;

    setSelectedSquare(square);
    setLegalMoves(chess.moves({ square, verbose: true }));
  }, [gameOver, mode, playerColor, selectedSquare, legalMoves, makeMove]);

  // ── Drag-and-drop handler ─────────────────────────────────────────────────
  const onPieceDrop = useCallback((sourceSquare, targetSquare, piece) => {
    if (gameOver) return false;
    const turn = chessRef.current.turn();
    if (mode !== 'local' && turn !== playerColor)           return false;
    if (mode !== 'local' && piece[0].toLowerCase() !== playerColor) return false;

    const pieceType  = piece[1]?.toLowerCase();
    const targetRank = targetSquare[1];
    const isPromo    = pieceType === 'p' &&
      ((piece[0] === 'w' && targetRank === '8') || (piece[0] === 'b' && targetRank === '1'));

    if (isPromo) {
      setPendingPromotion({ from: sourceSquare, to: targetSquare });
      setSelectedSquare(null);
      setLegalMoves([]);
      return false; // Don't snap the piece yet; wait for promotion selection
    }

    setSelectedSquare(null);
    setLegalMoves([]);
    return makeMove(sourceSquare, targetSquare) !== false;
  }, [gameOver, mode, playerColor, makeMove]);

  // ── Promotion piece selected ──────────────────────────────────────────────
  const onPromotionSelect = useCallback((piece) => {
    if (!pendingPromotion) return false;
    if (!piece) { setPendingPromotion(null); return false; }

    const promotion = piece[1]?.toLowerCase() ?? 'q'; // 'q' | 'r' | 'b' | 'n'
    const { from, to } = pendingPromotion;
    setPendingPromotion(null);
    return makeMove(from, to, promotion) !== false;
  }, [pendingPromotion, makeMove]);

  // ── Socket event handlers (online / ai modes) ─────────────────────────────
  useEffect(() => {
    if (mode === 'local') return;

    const onMoveMade = (data) => {
      const { fen: newFen, history: newHistory, lastMove: lm, move } = data;
      const chess = chessRef.current;
      chess.load(newFen);
      setFen(newFen);
      setHistory(newHistory ?? []);
      setLastMove(lm ?? null);
      setSelectedSquare(null);
      setLegalMoves([]);
      calcCaptured(chess);
      if (move) playSound(move, chess.inCheck());
    };

    const onGameOver = (data) => {
      setGameOver(data);
      if (soundEnabledRef.current) sounds.gameEnd();
    };

    const onDrawOffered  = () => setDrawOffered(true);
    const onDrawDeclined = () => setDrawOfferSent(false);
    const onDrawSent     = () => {}; // confirmation — state already set optimistically

    socket.on('move_made',     onMoveMade);
    socket.on('game_over',     onGameOver);
    socket.on('draw_offered',  onDrawOffered);
    socket.on('draw_declined', onDrawDeclined);
    socket.on('draw_offer_sent', onDrawSent);

    return () => {
      socket.off('move_made',     onMoveMade);
      socket.off('game_over',     onGameOver);
      socket.off('draw_offered',  onDrawOffered);
      socket.off('draw_declined', onDrawDeclined);
      socket.off('draw_offer_sent', onDrawSent);
    };
  }, [mode, calcCaptured, playSound]);

  // ── Game actions ──────────────────────────────────────────────────────────
  const flipBoard   = useCallback(() => setIsFlipped((f) => !f), []);
  const toggleSound = useCallback(() => setSoundEnabled((s) => !s), []);

  const resign = useCallback(() => {
    if (!roomId || gameOver) return;
    socket.emit('resign', { roomId });
  }, [roomId, gameOver]);

  const offerDraw = useCallback(() => {
    if (!roomId || gameOver || drawOfferSent) return;
    setDrawOfferSent(true);
    socket.emit('offer_draw', { roomId });
  }, [roomId, gameOver, drawOfferSent]);

  const respondDraw = useCallback((accept) => {
    if (!roomId || !drawOffered) return;
    setDrawOffered(false);
    socket.emit('respond_draw', { roomId, accept });
  }, [roomId, drawOffered]);

  const newGame = useCallback(() => {
    if (mode !== 'local') return;
    const chess = new Chess();
    chessRef.current = chess;
    setFen(chess.fen());
    setHistory([]);
    setCapturedPieces({ w: [], b: [] });
    setLastMove(null);
    setSelectedSquare(null);
    setLegalMoves([]);
    setGameOver(null);
    setDrawOffered(false);
    setDrawOfferSent(false);
    setPendingPromotion(null);
  }, [mode]);

  // ── Square highlight styles ───────────────────────────────────────────────
  const customSquareStyles = {};

  // Last move highlight
  if (lastMove) {
    const highlight = { backgroundColor: 'rgba(255, 255, 0, 0.28)' };
    customSquareStyles[lastMove.from] = highlight;
    customSquareStyles[lastMove.to]   = highlight;
  }

  // Selected square
  if (selectedSquare) {
    customSquareStyles[selectedSquare] = { backgroundColor: 'rgba(255, 255, 0, 0.52)' };
    // Legal move dots
    for (const m of legalMoves) {
      customSquareStyles[m.to] = m.captured
        ? {
            background: 'radial-gradient(circle, rgba(255,50,50,.35) 60%, transparent 60%)',
          }
        : {
            background: 'radial-gradient(circle, rgba(0,0,0,.2) 27%, transparent 27%)',
            borderRadius: '50%',
          };
    }
  }

  // King-in-check highlight
  const chess = chessRef.current;
  if (chess.inCheck()) {
    const turn = chess.turn();
    // chess.js v1 board() cells have a `.square` property (e.g. "e1")
    for (const row of chess.board()) {
      for (const sq of row) {
        if (sq && sq.type === 'k' && sq.color === turn && sq.square) {
          customSquareStyles[sq.square] = {
            backgroundColor: 'rgba(220, 38, 38, 0.45)',
            boxShadow: 'inset 0 0 0 2px rgba(220,38,38,0.8)',
          };
          break;
        }
      }
    }
  }

  // ── Derived flags ─────────────────────────────────────────────────────────
  const turn          = chess.turn();
  const isAiThinking  = mode === 'ai' && !gameOver && turn !== playerColor;
  const canDrag       = !gameOver && (mode === 'local' || (turn === playerColor && !isAiThinking));

  return {
    // State
    fen,
    history,
    capturedPieces,
    lastMove,
    turn,
    isFlipped,
    soundEnabled,
    gameOver,
    drawOffered,
    drawOfferSent,
    pendingPromotion,
    customSquareStyles,
    isAiThinking,
    arePiecesDraggable: canDrag,
    // Actions
    onSquareClick,
    onPieceDrop,
    onPromotionSelect,
    flipBoard,
    toggleSound,
    resign,
    offerDraw,
    respondDraw,
    newGame,
  };
}
