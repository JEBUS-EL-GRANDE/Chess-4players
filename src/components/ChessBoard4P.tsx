import React, { useMemo, useState } from 'react';
import {
  type BoardState,
  type ChessMove,
  FILES,
  type LastMoveInfo,
  type PieceType,
  type SeatColor,
  TURN_ORDER,
  coordToSquare,
  isKingInCheck,
  isValidSquare,
  pieceColor,
} from '../lib/chess4p';
import { ChessPieceSvg } from './ChessPieceSvg';

interface Props {
  boardState: BoardState;
  lastMove: LastMoveInfo | null;
  canInteractColor: SeatColor | null;
  rotationSteps: 0 | 1 | 2 | 3; // 0 = Red bottom, 1 = Blue bottom, 2 = Yellow bottom, 3 = Green bottom
  legalMovesForTurn: ChessMove[];
  onSelectMove: (move: ChessMove) => void;
}

function rotateCoord(viewCol: number, viewRowFromTop: number, steps: 0 | 1 | 2 | 3): [number, number] {
  // Base orientation (steps === 0): viewCol = col (0..13), row = 13 - viewRowFromTop
  const baseCol = viewCol;
  const baseRow = 13 - viewRowFromTop;

  if (steps === 0) return [baseCol, baseRow];
  if (steps === 1) {
    // Blue at bottom: rotate 90deg CCW visually -> Blue (col 0) goes to bottom (row 0)
    return [baseRow, 13 - baseCol];
  }
  if (steps === 2) {
    // Yellow at bottom: 180deg
    return [13 - baseCol, 13 - baseRow];
  }
  // Green at bottom: rotate 90deg CW visually -> Green (col 13) goes to bottom
  return [13 - baseRow, baseCol];
}

export const ChessBoard4P: React.FC<Props> = ({
  boardState,
  lastMove,
  canInteractColor,
  rotationSteps,
  legalMovesForTurn,
  onSelectMove,
}) => {
  const [selectedSq, setSelectedSq] = useState<string | null>(null);
  const [pendingPromoMoves, setPendingPromoMoves] = useState<ChessMove[] | null>(null);

  const checkedKings = useMemo(() => {
    const map = new Set<string>();
    for (const c of TURN_ORDER) {
      if (boardState.eliminated.includes(c)) continue;
      if (isKingInCheck(boardState.pieces, c, boardState.eliminated)) {
        const kingCode = `${c[0]}K`;
        for (const [sq, p] of Object.entries(boardState.pieces)) {
          if (p === kingCode) {
            map.add(sq);
            break;
          }
        }
      }
    }
    return map;
  }, [boardState.pieces, boardState.eliminated]);

  const legalTargets = useMemo(() => {
    const map = new Map<string, ChessMove[]>();
    if (!selectedSq) return map;
    for (const m of legalMovesForTurn) {
      if (m.from === selectedSq) {
        const arr = map.get(m.to) || [];
        arr.push(m);
        map.set(m.to, arr);
      }
    }
    return map;
  }, [selectedSq, legalMovesForTurn]);

  const handleSquareClick = (sq: string) => {
    if (!canInteractColor || boardState.turn !== canInteractColor) {
      setSelectedSq(null);
      return;
    }

    const targets = legalTargets.get(sq);
    if (targets && targets.length > 0) {
      if (targets.length > 1 && targets.some((t) => t.promotion)) {
        setPendingPromoMoves(targets);
      } else {
        onSelectMove(targets[0]);
        setSelectedSq(null);
      }
      return;
    }

    const piece = boardState.pieces[sq];
    if (piece && pieceColor(piece) === canInteractColor && !boardState.eliminated.includes(canInteractColor)) {
      setSelectedSq((prev) => (prev === sq ? null : sq));
    } else {
      setSelectedSq(null);
    }
  };

  const handleChoosePromotion = (promoType: PieceType) => {
    if (!pendingPromoMoves) return;
    const found = pendingPromoMoves.find((m) => m.promotion === promoType) || pendingPromoMoves[0];
    setPendingPromoMoves(null);
    setSelectedSq(null);
    onSelectMove(found);
  };

  const cells: React.ReactNode[] = [];
  for (let vr = 0; vr < 14; vr++) {
    for (let vc = 0; vc < 14; vc++) {
      const [col, row] = rotateCoord(vc, vr, rotationSteps);
      const valid = isValidSquare(col, row);
      if (!valid) {
        cells.push(
          <div
            key={`void-${vr}-${vc}`}
            className="bg-transparent pointer-events-none"
            aria-hidden="true"
          />
        );
        continue;
      }

      const sq = coordToSquare(col, row);
      const isLight = (col + row) % 2 === 0;
      const piece = boardState.pieces[sq];
      const isEliminatedPiece = piece ? boardState.eliminated.includes(pieceColor(piece)) : false;
      const isSelected = selectedSq === sq;
      const isTarget = legalTargets.has(sq);
      const isLastFrom = lastMove?.from === sq;
      const isLastTo = lastMove?.to === sq;
      const isCheckedKing = checkedKings.has(sq);
      const isOwnSelectable =
        Boolean(canInteractColor) &&
        boardState.turn === canInteractColor &&
        piece !== undefined &&
        pieceColor(piece) === canInteractColor;

      // Edge coordinate indicators matching reference image
      const showFileLabel =
        (row === 0 && col >= 3 && col <= 10) ||
        (row === 3 && (col < 3 || col > 10));
      const showRankLabel =
        (col === 0 && row >= 3 && row <= 10) ||
        (col === 3 && (row < 3 || row > 10));

      let bgClass = isLight ? 'bg-[#D9DCE1]' : 'bg-[#A6ACB6]';
      if (isLastFrom || isLastTo) {
        bgClass = isLight ? 'bg-[#E5DC9F]' : 'bg-[#C4B86F]';
      }
      if (isSelected) {
        bgClass = 'bg-[#F3CA52]';
      }
      if (isCheckedKing) {
        bgClass = 'bg-red-500/85';
      }

      cells.push(
        <button
          key={sq}
          type="button"
          onClick={() => handleSquareClick(sq)}
          aria-label={`Casilla ${sq}${piece ? ` pieza ${piece}` : ''}`}
          className={`relative aspect-square w-full h-full flex items-center justify-center p-[6%] transition-colors duration-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${bgClass} ${
            isOwnSelectable || isTarget ? 'cursor-pointer' : 'cursor-default'
          }`}
        >
          {showRankLabel && rotationSteps === 0 && (
            <span
              className={`absolute top-[2px] left-[3px] text-[9px] sm:text-[10px] font-mono-tabular leading-none font-semibold select-none pointer-events-none ${
                isLight ? 'text-slate-600' : 'text-slate-800'
              }`}
            >
              {row + 1}
            </span>
          )}
          {showFileLabel && rotationSteps === 0 && (
            <span
              className={`absolute bottom-[2px] right-[3px] text-[9px] sm:text-[10px] font-mono-tabular leading-none font-semibold select-none pointer-events-none ${
                isLight ? 'text-slate-600' : 'text-slate-800'
              }`}
            >
              {FILES[col]}
            </span>
          )}

          {piece && <ChessPieceSvg piece={piece} eliminated={isEliminatedPiece} />}

          {isTarget && !piece && (
            <span className="w-[30%] h-[30%] rounded-full bg-slate-900/45 pointer-events-none" />
          )}
          {isTarget && piece && (
            <span className="absolute inset-[5%] rounded-full border-[3px] border-slate-900/65 pointer-events-none" />
          )}
        </button>
      );
    }
  }

  const promoColor: SeatColor = canInteractColor || 'red';

  return (
    <div className="relative w-full max-w-[680px] aspect-square mx-auto select-none">
      <div className="w-full h-full grid grid-cols-14 grid-rows-14 rounded-md overflow-hidden shadow-2xl border border-slate-700/80 bg-[#121822]">
        {cells}
      </div>

      {pendingPromoMoves && (
        <div className="absolute inset-0 bg-slate-950/70 flex items-center justify-center z-20 p-4">
          <div className="bg-[#161D28] border border-slate-700 rounded-xl p-5 max-w-xs w-full shadow-2xl space-y-4">
            <h3 className="font-display text-base font-bold text-slate-100 text-center">
              Coronar peón
            </h3>
            <div className="grid grid-cols-4 gap-2">
              {(['Q', 'R', 'B', 'N'] as PieceType[]).map((pt) => (
                <button
                  key={pt}
                  type="button"
                  onClick={() => handleChoosePromotion(pt)}
                  className="aspect-square p-2 rounded-lg bg-[#1E2634] hover:bg-amber-500/20 border border-slate-700 hover:border-amber-400 transition-colors cursor-pointer"
                >
                  <ChessPieceSvg piece={`${promoColor[0] as 'r' | 'b' | 'y' | 'g'}${pt}`} />
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setPendingPromoMoves(null)}
              className="w-full py-2 text-xs font-medium text-slate-300 hover:text-white bg-slate-800/80 rounded-lg cursor-pointer"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
