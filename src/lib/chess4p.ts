export type SeatColor = 'red' | 'blue' | 'yellow' | 'green';
export type PieceType = 'K' | 'Q' | 'R' | 'B' | 'N' | 'P';
export type PieceCode = `${'r' | 'b' | 'y' | 'g'}${PieceType}`;

export const TURN_ORDER: SeatColor[] = ['red', 'blue', 'yellow', 'green'];

export const COLOR_PREFIX: Record<SeatColor, 'r' | 'b' | 'y' | 'g'> = {
  red: 'r',
  blue: 'b',
  yellow: 'y',
  green: 'g',
};

export const PREFIX_TO_COLOR: Record<string, SeatColor> = {
  r: 'red',
  b: 'blue',
  y: 'yellow',
  g: 'green',
};

export const COLOR_LABELS: Record<SeatColor, string> = {
  red: 'Rojo',
  blue: 'Azul',
  yellow: 'Amarillo',
  green: 'Verde',
};

export const PIECE_VALUES: Record<PieceType, number> = {
  P: 1,
  N: 3,
  B: 3,
  R: 5,
  Q: 9,
  K: 0,
};

export const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l', 'm', 'n'] as const;

export interface CastlingRights {
  redK: boolean;
  redQ: boolean;
  blueK: boolean;
  blueQ: boolean;
  yellowK: boolean;
  yellowQ: boolean;
  greenK: boolean;
  greenQ: boolean;
}

export interface EnPassantState {
  targetSq: string;
  pawnSq: string;
  owner: SeatColor;
}

export interface LastMoveInfo {
  from: string;
  to: string;
  color: SeatColor;
  piece: PieceCode;
  notation: string;
  capturedPiece?: string;
}

export interface ChessMove {
  from: string;
  to: string;
  piece: PieceCode;
  captured?: PieceCode;
  promotion?: PieceType;
  isCastle?: 'K' | 'Q';
  isEnPassant?: boolean;
  epCapturedSq?: string;
}

export interface BoardState {
  pieces: Record<string, PieceCode>;
  turn: SeatColor;
  castling: CastlingRights;
  enPassant: EnPassantState | null;
  eliminated: SeatColor[];
}

export function isValidSquare(col: number, row: number): boolean {
  if (col < 0 || col > 13 || row < 0 || row > 13) return false;
  if (col < 3 && row < 3) return false;
  if (col > 10 && row < 3) return false;
  if (col < 3 && row > 10) return false;
  if (col > 10 && row > 10) return false;
  return true;
}

export function coordToSquare(col: number, row: number): string {
  return `${FILES[col]}${row + 1}`;
}

export function squareToCoord(sq: string): [number, number] {
  const col = FILES.indexOf(sq[0] as (typeof FILES)[number]);
  const row = parseInt(sq.slice(1), 10) - 1;
  return [col, row];
}

export function pieceColor(piece: PieceCode): SeatColor {
  return PREFIX_TO_COLOR[piece[0]];
}

export function pieceType(piece: PieceCode): PieceType {
  return piece[1] as PieceType;
}

export function createInitialPieces(): Record<string, PieceCode> {
  const p: Record<string, PieceCode> = {};

  // Red (Bottom - South): d1..k1 and d2..k2
  const redBack: PieceType[] = ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R'];
  for (let i = 0; i < 8; i++) {
    p[coordToSquare(3 + i, 0)] = `r${redBack[i]}`;
    p[coordToSquare(3 + i, 1)] = 'rP';
  }

  // Blue (Left - West): a4..a11 and b4..b11 (a7=King, a8=Queen matching reference)
  const blueBack: PieceType[] = ['R', 'N', 'B', 'K', 'Q', 'B', 'N', 'R'];
  for (let i = 0; i < 8; i++) {
    p[coordToSquare(0, 3 + i)] = `b${blueBack[i]}`;
    p[coordToSquare(1, 3 + i)] = 'bP';
  }

  // Yellow (Top - North): d14..k14 and d13..k13 (g14=King, h14=Queen matching reference)
  const yellowBack: PieceType[] = ['R', 'N', 'B', 'K', 'Q', 'B', 'N', 'R'];
  for (let i = 0; i < 8; i++) {
    p[coordToSquare(3 + i, 13)] = `y${yellowBack[i]}`;
    p[coordToSquare(3 + i, 12)] = 'yP';
  }

  // Green (Right - East): n4..n11 and m4..m11 (n7=Queen, n8=King matching reference)
  const greenBack: PieceType[] = ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R'];
  for (let i = 0; i < 8; i++) {
    p[coordToSquare(13, 3 + i)] = `g${greenBack[i]}`;
    p[coordToSquare(12, 3 + i)] = 'gP';
  }

  return p;
}

export function createInitialCastling(): CastlingRights {
  return {
    redK: true,
    redQ: true,
    blueK: true,
    blueQ: true,
    yellowK: true,
    yellowQ: true,
    greenK: true,
    greenQ: true,
  };
}

export function createInitialBoardState(): BoardState {
  return {
    pieces: createInitialPieces(),
    turn: 'red',
    castling: createInitialCastling(),
    enPassant: null,
    eliminated: [],
  };
}

function getPawnForward(color: SeatColor): [number, number] {
  switch (color) {
    case 'red':
      return [0, 1];
    case 'blue':
      return [1, 0];
    case 'yellow':
      return [0, -1];
    case 'green':
      return [-1, 0];
  }
}

function isPawnStartSquare(color: SeatColor, col: number, row: number): boolean {
  switch (color) {
    case 'red':
      return row === 1;
    case 'blue':
      return col === 1;
    case 'yellow':
      return row === 12;
    case 'green':
      return col === 12;
  }
}

export function isPawnPromotionSquare(color: SeatColor, col: number, row: number): boolean {
  switch (color) {
    case 'red':
      return row === 7;
    case 'blue':
      return col === 7;
    case 'yellow':
      return row === 6;
    case 'green':
      return col === 6;
  }
}

function getPawnCaptureDeltas(color: SeatColor): [number, number][] {
  switch (color) {
    case 'red':
      return [[-1, 1], [1, 1]];
    case 'blue':
      return [[1, -1], [1, 1]];
    case 'yellow':
      return [[-1, -1], [1, -1]];
    case 'green':
      return [[-1, -1], [-1, 1]];
  }
}

export function isSquareAttackedBy(
  pieces: Record<string, PieceCode>,
  targetSq: string,
  attackerColor: SeatColor,
  eliminated: SeatColor[]
): boolean {
  if (eliminated.includes(attackerColor)) return false;
  const [tc, tr] = squareToCoord(targetSq);
  const ap = COLOR_PREFIX[attackerColor];

  // 1. Knight attacks
  const knightDeltas = [
    [-2, -1], [-2, 1], [-1, -2], [-1, 2],
    [1, -2], [1, 2], [2, -1], [2, 1],
  ];
  for (const [dc, dr] of knightDeltas) {
    const nc = tc + dc;
    const nr = tr + dr;
    if (isValidSquare(nc, nr)) {
      const p = pieces[coordToSquare(nc, nr)];
      if (p === `${ap}N`) return true;
    }
  }

  // 2. King attacks
  for (let dc = -1; dc <= 1; dc++) {
    for (let dr = -1; dr <= 1; dr++) {
      if (dc === 0 && dr === 0) continue;
      const nc = tc + dc;
      const nr = tr + dr;
      if (isValidSquare(nc, nr)) {
        const p = pieces[coordToSquare(nc, nr)];
        if (p === `${ap}K`) return true;
      }
    }
  }

  // 3. Pawn attacks (reverse of pawn capture delta)
  const capDeltas = getPawnCaptureDeltas(attackerColor);
  for (const [dc, dr] of capDeltas) {
    const nc = tc - dc;
    const nr = tr - dr;
    if (isValidSquare(nc, nr)) {
      const p = pieces[coordToSquare(nc, nr)];
      if (p === `${ap}P`) return true;
    }
  }

  // 4. Orthogonal sliding (Rook / Queen)
  const orthoDirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (const [dc, dr] of orthoDirs) {
    let nc = tc + dc;
    let nr = tr + dr;
    while (isValidSquare(nc, nr)) {
      const p = pieces[coordToSquare(nc, nr)];
      if (p) {
        if (p === `${ap}R` || p === `${ap}Q`) return true;
        break;
      }
      nc += dc;
      nr += dr;
    }
  }

  // 5. Diagonal sliding (Bishop / Queen)
  const diagDirs = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  for (const [dc, dr] of diagDirs) {
    let nc = tc + dc;
    let nr = tr + dr;
    while (isValidSquare(nc, nr)) {
      const p = pieces[coordToSquare(nc, nr)];
      if (p) {
        if (p === `${ap}B` || p === `${ap}Q`) return true;
        break;
      }
      nc += dc;
      nr += dr;
    }
  }

  return false;
}

export function isKingInCheck(
  pieces: Record<string, PieceCode>,
  color: SeatColor,
  eliminated: SeatColor[]
): boolean {
  if (eliminated.includes(color)) return false;
  const kingCode = `${COLOR_PREFIX[color]}K` as PieceCode;
  let kingSq: string | null = null;
  for (const [sq, p] of Object.entries(pieces)) {
    if (p === kingCode) {
      kingSq = sq;
      break;
    }
  }
  if (!kingSq) return false;

  for (const opp of TURN_ORDER) {
    if (opp === color || eliminated.includes(opp)) continue;
    if (isSquareAttackedBy(pieces, kingSq, opp, eliminated)) return true;
  }
  return false;
}

function isSquareAttackedByAnyOpponent(
  pieces: Record<string, PieceCode>,
  sq: string,
  myColor: SeatColor,
  eliminated: SeatColor[]
): boolean {
  for (const opp of TURN_ORDER) {
    if (opp === myColor || eliminated.includes(opp)) continue;
    if (isSquareAttackedBy(pieces, sq, opp, eliminated)) return true;
  }
  return false;
}

function generatePseudoMoves(state: BoardState, color: SeatColor): ChessMove[] {
  if (state.eliminated.includes(color)) return [];
  const moves: ChessMove[] = [];
  const prefix = COLOR_PREFIX[color];

  for (const [sq, piece] of Object.entries(state.pieces)) {
    if (piece[0] !== prefix) continue;
    const type = pieceType(piece);
    const [col, row] = squareToCoord(sq);

    if (type === 'P') {
      const [fc, fr] = getPawnForward(color);
      const c1 = col + fc;
      const r1 = row + fr;
      if (isValidSquare(c1, r1)) {
        const sq1 = coordToSquare(c1, r1);
        if (!state.pieces[sq1]) {
          if (isPawnPromotionSquare(color, c1, r1)) {
            for (const promo of ['Q', 'R', 'B', 'N'] as PieceType[]) {
              moves.push({ from: sq, to: sq1, piece, promotion: promo });
            }
          } else {
            moves.push({ from: sq, to: sq1, piece });
            if (isPawnStartSquare(color, col, row)) {
              const c2 = col + fc * 2;
              const r2 = row + fr * 2;
              if (isValidSquare(c2, r2)) {
                const sq2 = coordToSquare(c2, r2);
                if (!state.pieces[sq2]) {
                  moves.push({ from: sq, to: sq2, piece });
                }
              }
            }
          }
        }
      }

      // Captures & En Passant
      for (const [dc, dr] of getPawnCaptureDeltas(color)) {
        const cc = col + dc;
        const cr = row + dr;
        if (!isValidSquare(cc, cr)) continue;
        const cSq = coordToSquare(cc, cr);
        const target = state.pieces[cSq];
        if (target && pieceColor(target) !== color) {
          if (isPawnPromotionSquare(color, cc, cr)) {
            for (const promo of ['Q', 'R', 'B', 'N'] as PieceType[]) {
              moves.push({ from: sq, to: cSq, piece, captured: target, promotion: promo });
            }
          } else {
            moves.push({ from: sq, to: cSq, piece, captured: target });
          }
        } else if (
          !target &&
          state.enPassant &&
          state.enPassant.targetSq === cSq &&
          state.enPassant.owner !== color
        ) {
          const epTargetPiece = state.pieces[state.enPassant.pawnSq];
          if (epTargetPiece) {
            moves.push({
              from: sq,
              to: cSq,
              piece,
              captured: epTargetPiece,
              isEnPassant: true,
              epCapturedSq: state.enPassant.pawnSq,
            });
          }
        }
      }
    } else if (type === 'N') {
      const deltas = [
        [-2, -1], [-2, 1], [-1, -2], [-1, 2],
        [1, -2], [1, 2], [2, -1], [2, 1],
      ];
      for (const [dc, dr] of deltas) {
        const nc = col + dc;
        const nr = row + dr;
        if (!isValidSquare(nc, nr)) continue;
        const nSq = coordToSquare(nc, nr);
        const target = state.pieces[nSq];
        if (!target) {
          moves.push({ from: sq, to: nSq, piece });
        } else if (pieceColor(target) !== color) {
          moves.push({ from: sq, to: nSq, piece, captured: target });
        }
      }
    } else if (type === 'B' || type === 'R' || type === 'Q') {
      const dirs: [number, number][] = [];
      if (type === 'B' || type === 'Q') dirs.push([1, 1], [1, -1], [-1, 1], [-1, -1]);
      if (type === 'R' || type === 'Q') dirs.push([1, 0], [-1, 0], [0, 1], [0, -1]);
      for (const [dc, dr] of dirs) {
        let nc = col + dc;
        let nr = row + dr;
        while (isValidSquare(nc, nr)) {
          const nSq = coordToSquare(nc, nr);
          const target = state.pieces[nSq];
          if (!target) {
            moves.push({ from: sq, to: nSq, piece });
          } else {
            if (pieceColor(target) !== color) {
              moves.push({ from: sq, to: nSq, piece, captured: target });
            }
            break;
          }
          nc += dc;
          nr += dr;
        }
      }
    } else if (type === 'K') {
      for (let dc = -1; dc <= 1; dc++) {
        for (let dr = -1; dr <= 1; dr++) {
          if (dc === 0 && dr === 0) continue;
          const nc = col + dc;
          const nr = row + dr;
          if (!isValidSquare(nc, nr)) continue;
          const nSq = coordToSquare(nc, nr);
          const target = state.pieces[nSq];
          if (!target) {
            moves.push({ from: sq, to: nSq, piece });
          } else if (pieceColor(target) !== color) {
            moves.push({ from: sq, to: nSq, piece, captured: target });
          }
        }
      }

      // Castling checks
      if (color === 'red' && sq === 'h1') {
        if (state.castling.redK && state.pieces['k1'] === 'rR' && !state.pieces['i1'] && !state.pieces['j1']) {
          if (
            !isSquareAttackedByAnyOpponent(state.pieces, 'h1', 'red', state.eliminated) &&
            !isSquareAttackedByAnyOpponent(state.pieces, 'i1', 'red', state.eliminated) &&
            !isSquareAttackedByAnyOpponent(state.pieces, 'j1', 'red', state.eliminated)
          ) {
            moves.push({ from: 'h1', to: 'j1', piece, isCastle: 'K' });
          }
        }
        if (state.castling.redQ && state.pieces['d1'] === 'rR' && !state.pieces['g1'] && !state.pieces['f1'] && !state.pieces['e1']) {
          if (
            !isSquareAttackedByAnyOpponent(state.pieces, 'h1', 'red', state.eliminated) &&
            !isSquareAttackedByAnyOpponent(state.pieces, 'g1', 'red', state.eliminated) &&
            !isSquareAttackedByAnyOpponent(state.pieces, 'f1', 'red', state.eliminated)
          ) {
            moves.push({ from: 'h1', to: 'f1', piece, isCastle: 'Q' });
          }
        }
      } else if (color === 'blue' && sq === 'a7') {
        if (state.castling.blueK && state.pieces['a4'] === 'bR' && !state.pieces['a6'] && !state.pieces['a5']) {
          if (
            !isSquareAttackedByAnyOpponent(state.pieces, 'a7', 'blue', state.eliminated) &&
            !isSquareAttackedByAnyOpponent(state.pieces, 'a6', 'blue', state.eliminated) &&
            !isSquareAttackedByAnyOpponent(state.pieces, 'a5', 'blue', state.eliminated)
          ) {
            moves.push({ from: 'a7', to: 'a5', piece, isCastle: 'K' });
          }
        }
        if (state.castling.blueQ && state.pieces['a11'] === 'bR' && !state.pieces['a8'] && !state.pieces['a9'] && !state.pieces['a10']) {
          if (
            !isSquareAttackedByAnyOpponent(state.pieces, 'a7', 'blue', state.eliminated) &&
            !isSquareAttackedByAnyOpponent(state.pieces, 'a8', 'blue', state.eliminated) &&
            !isSquareAttackedByAnyOpponent(state.pieces, 'a9', 'blue', state.eliminated)
          ) {
            moves.push({ from: 'a7', to: 'a9', piece, isCastle: 'Q' });
          }
        }
      } else if (color === 'yellow' && sq === 'g14') {
        if (state.castling.yellowK && state.pieces['d14'] === 'yR' && !state.pieces['f14'] && !state.pieces['e14']) {
          if (
            !isSquareAttackedByAnyOpponent(state.pieces, 'g14', 'yellow', state.eliminated) &&
            !isSquareAttackedByAnyOpponent(state.pieces, 'f14', 'yellow', state.eliminated) &&
            !isSquareAttackedByAnyOpponent(state.pieces, 'e14', 'yellow', state.eliminated)
          ) {
            moves.push({ from: 'g14', to: 'e14', piece, isCastle: 'K' });
          }
        }
        if (state.castling.yellowQ && state.pieces['k14'] === 'yR' && !state.pieces['h14'] && !state.pieces['i14'] && !state.pieces['j14']) {
          if (
            !isSquareAttackedByAnyOpponent(state.pieces, 'g14', 'yellow', state.eliminated) &&
            !isSquareAttackedByAnyOpponent(state.pieces, 'h14', 'yellow', state.eliminated) &&
            !isSquareAttackedByAnyOpponent(state.pieces, 'i14', 'yellow', state.eliminated)
          ) {
            moves.push({ from: 'g14', to: 'i14', piece, isCastle: 'Q' });
          }
        }
      } else if (color === 'green' && sq === 'n8') {
        if (state.castling.greenK && state.pieces['n11'] === 'gR' && !state.pieces['n9'] && !state.pieces['n10']) {
          if (
            !isSquareAttackedByAnyOpponent(state.pieces, 'n8', 'green', state.eliminated) &&
            !isSquareAttackedByAnyOpponent(state.pieces, 'n9', 'green', state.eliminated) &&
            !isSquareAttackedByAnyOpponent(state.pieces, 'n10', 'green', state.eliminated)
          ) {
            moves.push({ from: 'n8', to: 'n10', piece, isCastle: 'K' });
          }
        }
        if (state.castling.greenQ && state.pieces['n4'] === 'gR' && !state.pieces['n7'] && !state.pieces['n6'] && !state.pieces['n5']) {
          if (
            !isSquareAttackedByAnyOpponent(state.pieces, 'n8', 'green', state.eliminated) &&
            !isSquareAttackedByAnyOpponent(state.pieces, 'n7', 'green', state.eliminated) &&
            !isSquareAttackedByAnyOpponent(state.pieces, 'n6', 'green', state.eliminated)
          ) {
            moves.push({ from: 'n8', to: 'n6', piece, isCastle: 'Q' });
          }
        }
      }
    }
  }

  return moves;
}

export function applyMoveRaw(state: BoardState, move: ChessMove): BoardState {
  const nextPieces = { ...state.pieces };
  const color = pieceColor(move.piece);
  const pType = pieceType(move.piece);

  delete nextPieces[move.from];
  if (move.isEnPassant && move.epCapturedSq) {
    delete nextPieces[move.epCapturedSq];
  }

  if (move.promotion) {
    nextPieces[move.to] = `${COLOR_PREFIX[color]}${move.promotion}`;
  } else {
    nextPieces[move.to] = move.piece;
  }

  // Handle castle rook movement
  if (move.isCastle) {
    if (color === 'red') {
      if (move.isCastle === 'K') {
        delete nextPieces['k1'];
        nextPieces['i1'] = 'rR';
      } else {
        delete nextPieces['d1'];
        nextPieces['g1'] = 'rR';
      }
    } else if (color === 'blue') {
      if (move.isCastle === 'K') {
        delete nextPieces['a4'];
        nextPieces['a6'] = 'bR';
      } else {
        delete nextPieces['a11'];
        nextPieces['a8'] = 'bR';
      }
    } else if (color === 'yellow') {
      if (move.isCastle === 'K') {
        delete nextPieces['d14'];
        nextPieces['f14'] = 'yR';
      } else {
        delete nextPieces['k14'];
        nextPieces['h14'] = 'yR';
      }
    } else if (color === 'green') {
      if (move.isCastle === 'K') {
        delete nextPieces['n11'];
        nextPieces['n9'] = 'gR';
      } else {
        delete nextPieces['n4'];
        nextPieces['n7'] = 'gR';
      }
    }
  }

  const nextCastling = { ...state.castling };
  // Update castling rights when king/rook moves or rook is captured
  if (pType === 'K') {
    if (color === 'red') { nextCastling.redK = false; nextCastling.redQ = false; }
    if (color === 'blue') { nextCastling.blueK = false; nextCastling.blueQ = false; }
    if (color === 'yellow') { nextCastling.yellowK = false; nextCastling.yellowQ = false; }
    if (color === 'green') { nextCastling.greenK = false; nextCastling.greenQ = false; }
  }
  if (move.from === 'k1' || move.to === 'k1') nextCastling.redK = false;
  if (move.from === 'd1' || move.to === 'd1') nextCastling.redQ = false;
  if (move.from === 'a4' || move.to === 'a4') nextCastling.blueK = false;
  if (move.from === 'a11' || move.to === 'a11') nextCastling.blueQ = false;
  if (move.from === 'd14' || move.to === 'd14') nextCastling.yellowK = false;
  if (move.from === 'k14' || move.to === 'k14') nextCastling.yellowQ = false;
  if (move.from === 'n11' || move.to === 'n11') nextCastling.greenK = false;
  if (move.from === 'n4' || move.to === 'n4') nextCastling.greenQ = false;

  // En passant state for double pawn push
  let nextEp: EnPassantState | null = null;
  if (pType === 'P') {
    const [fc, fr] = squareToCoord(move.from);
    const [tc, tr] = squareToCoord(move.to);
    if (Math.abs(tc - fc) === 2 || Math.abs(tr - fr) === 2) {
      const midCol = (fc + tc) / 2;
      const midRow = (fr + tr) / 2;
      nextEp = {
        targetSq: coordToSquare(midCol, midRow),
        pawnSq: move.to,
        owner: color,
      };
    }
  }

  return {
    pieces: nextPieces,
    turn: getNextActiveColor(color, state.eliminated),
    castling: nextCastling,
    enPassant: nextEp,
    eliminated: state.eliminated,
  };
}

export function getLegalMoves(state: BoardState, color: SeatColor = state.turn): ChessMove[] {
  const pseudo = generatePseudoMoves(state, color);
  return pseudo.filter((move) => {
    const after = applyMoveRaw(state, move);
    return !isKingInCheck(after.pieces, color, state.eliminated);
  });
}

export function getLegalMovesFromSquare(state: BoardState, fromSq: string, color: SeatColor = state.turn): ChessMove[] {
  return getLegalMoves(state, color).filter((m) => m.from === fromSq);
}

export function getNextActiveColor(current: SeatColor, eliminated: SeatColor[]): SeatColor {
  const idx = TURN_ORDER.indexOf(current);
  for (let offset = 1; offset <= 4; offset++) {
    const candidate = TURN_ORDER[(idx + offset) % 4];
    if (!eliminated.includes(candidate)) return candidate;
  }
  return current;
}

export function formatMoveNotation(move: ChessMove, gaveCheck: boolean, checkmatedSomeone: boolean): string {
  if (move.isCastle === 'K') return checkmatedSomeone ? 'O-O#' : gaveCheck ? 'O-O+' : 'O-O';
  if (move.isCastle === 'Q') return checkmatedSomeone ? 'O-O-O#' : gaveCheck ? 'O-O-O+' : 'O-O-O';
  const type = pieceType(move.piece);
  const piecePrefix = type === 'P' ? '' : type;
  const captureSep = move.captured ? 'x' : '-';
  const promo = move.promotion ? `=${move.promotion}` : '';
  const suffix = checkmatedSomeone ? '#' : gaveCheck ? '+' : '';
  return `${piecePrefix}${move.from}${captureSep}${move.to}${promo}${suffix}`;
}

export interface TurnResolutionResult {
  nextState: BoardState;
  pointsAwarded: Record<SeatColor, number>;
  capturedDeadPiece: boolean;
  newlyEliminated: { color: SeatColor; reason: 'checkmate' | 'stalemate' }[];
  checkedColors: SeatColor[];
  winnerColor: SeatColor | 'draw' | '';
  notation: string;
}

export function executeMoveAndResolve(state: BoardState, move: ChessMove): TurnResolutionResult {
  const mover = pieceColor(move.piece);
  const pointsAwarded: Record<SeatColor, number> = { red: 0, blue: 0, yellow: 0, green: 0 };

  let capturedDeadPiece = false;
  if (move.captured) {
    const capOwner = pieceColor(move.captured);
    if (state.eliminated.includes(capOwner)) {
      capturedDeadPiece = true;
    } else {
      pointsAwarded[mover] += PIECE_VALUES[pieceType(move.captured)];
    }
  }

  let current = applyMoveRaw(state, move);
  const newlyEliminated: { color: SeatColor; reason: 'checkmate' | 'stalemate' }[] = [];
  const checkedColors: SeatColor[] = [];

  for (const c of TURN_ORDER) {
    if (c !== mover && !current.eliminated.includes(c)) {
      if (isKingInCheck(current.pieces, c, current.eliminated)) {
        checkedColors.push(c);
      }
    }
  }

  // Cascade elimination check starting from the next player
  let safety = 0;
  while (safety < 4) {
    safety++;
    const activeCount = 4 - current.eliminated.length;
    if (activeCount <= 1) break;

    const candidate = current.turn;
    if (current.eliminated.includes(candidate)) {
      current = { ...current, turn: getNextActiveColor(candidate, current.eliminated) };
      continue;
    }

    const legal = getLegalMoves(current, candidate);
    if (legal.length === 0) {
      const inCheck = isKingInCheck(current.pieces, candidate, current.eliminated);
      const nextElim = [...current.eliminated, candidate];
      if (inCheck) {
        pointsAwarded[mover] += 20;
        newlyEliminated.push({ color: candidate, reason: 'checkmate' });
      } else {
        pointsAwarded[mover] += 10;
        newlyEliminated.push({ color: candidate, reason: 'stalemate' });
      }
      const nextTurn = getNextActiveColor(candidate, nextElim);
      current = { ...current, eliminated: nextElim, turn: nextTurn };
      if (current.enPassant && current.enPassant.owner === candidate) {
        current = { ...current, enPassant: null };
      }
    } else {
      break;
    }
  }

  // Clear en passant if it belongs to the new turn player (it survived a full round)
  if (current.enPassant && current.enPassant.owner === current.turn) {
    current = { ...current, enPassant: null };
  }

  let winnerColor: SeatColor | 'draw' | '' = '';
  const survivors = TURN_ORDER.filter((c) => !current.eliminated.includes(c));
  if (survivors.length === 1) {
    winnerColor = survivors[0];
    pointsAwarded[winnerColor] += 10;
  } else if (survivors.length === 0) {
    winnerColor = 'draw';
  }

  const checkmatedAny = newlyEliminated.some((e) => e.reason === 'checkmate');
  const notation = formatMoveNotation(move, checkedColors.length > 0, checkmatedAny);

  return {
    nextState: current,
    pointsAwarded,
    capturedDeadPiece,
    newlyEliminated,
    checkedColors,
    winnerColor,
    notation,
  };
}

export function resignColor(state: BoardState, color: SeatColor): {
  nextState: BoardState;
  winnerColor: SeatColor | 'draw' | '';
} {
  if (state.eliminated.includes(color)) {
    return { nextState: state, winnerColor: '' };
  }
  const nextElim = [...state.eliminated, color];
  const nextTurn = state.turn === color ? getNextActiveColor(color, nextElim) : state.turn;
  const survivors = TURN_ORDER.filter((c) => !nextElim.includes(c));
  const winnerColor: SeatColor | 'draw' | '' =
    survivors.length === 1 ? survivors[0] : survivors.length === 0 ? 'draw' : '';

  return {
    nextState: {
      ...state,
      eliminated: nextElim,
      turn: nextTurn,
      enPassant: state.enPassant?.owner === color ? null : state.enPassant,
    },
    winnerColor,
  };
}
