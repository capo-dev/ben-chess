import React, { useEffect, useRef, useState } from 'react';
import { Chessboard } from 'react-chessboard';

/**
 * Chess board wrapper around react-chessboard.
 * Handles responsive sizing via a ResizeObserver on the container.
 */
export default function Board({
  fen,
  isFlipped,
  customSquareStyles,
  onSquareClick,
  onPieceDrop,
  onPromotionSelect,
  pendingPromotion,
  arePiecesDraggable,
}) {
  const containerRef = useRef(null);
  const [boardWidth, setBoardWidth] = useState(560);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const observer = new ResizeObserver((entries) => {
      const { width } = entries[0].contentRect;
      setBoardWidth(Math.max(Math.min(width, 560), 200));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={containerRef} className="w-full" style={{ maxWidth: 560 }}>
      <Chessboard
        position={fen}
        boardWidth={boardWidth}
        boardOrientation={isFlipped ? 'black' : 'white'}
        onPieceDrop={onPieceDrop}
        onSquareClick={onSquareClick}
        customSquareStyles={customSquareStyles}
        animationDuration={150}
        arePiecesDraggable={arePiecesDraggable}
        /* Promotion dialog */
        onPromotionPieceSelect={onPromotionSelect}
        promotionToSquare={pendingPromotion?.to ?? null}
        showPromotionDialog={!!pendingPromotion}
        /* Board colours — classic wood style */
        customDarkSquareStyle={{ backgroundColor: '#b58863' }}
        customLightSquareStyle={{ backgroundColor: '#f0d9b5' }}
        customBoardStyle={{
          borderRadius: '4px',
          boxShadow: '0 8px 32px rgba(0,0,0,0.6)',
        }}
      />
    </div>
  );
}
