import React, { useEffect, useRef } from 'react';

/**
 * Scrollable move history displayed as a two-column table (White | Black).
 * Auto-scrolls to the latest move.
 */
export default function MoveHistory({ history }) {
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [history.length]);

  // Pair moves into rows: [[white, black?], ...]
  const pairs = [];
  for (let i = 0; i < history.length; i += 2) {
    pairs.push([history[i], history[i + 1]]);
  }

  return (
    <div className="bg-gray-800 rounded-lg p-3 flex flex-col min-h-0">
      <h3 className="text-gray-400 text-xs font-semibold uppercase tracking-wider mb-2 flex-shrink-0">
        Moves
      </h3>
      <div className="overflow-y-auto flex-1" style={{ maxHeight: 220 }}>
        {pairs.length === 0 ? (
          <p className="text-gray-600 text-sm text-center py-6 italic">No moves yet</p>
        ) : (
          <table className="w-full text-sm border-collapse">
            <tbody>
              {pairs.map(([white, black], i) => (
                <tr
                  key={i}
                  className={i % 2 === 0 ? 'bg-gray-800' : 'bg-gray-750'}
                >
                  <td className="text-gray-500 pr-2 py-0.5 pl-1 w-7 text-right select-none">
                    {i + 1}.
                  </td>
                  <td className="text-gray-100 pr-3 py-0.5 font-mono w-24">
                    {white?.san ?? ''}
                  </td>
                  <td className="text-gray-300 py-0.5 font-mono">
                    {black?.san ?? ''}
                  </td>
                </tr>
              ))}
              <tr>
                <td ref={bottomRef} />
              </tr>
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
