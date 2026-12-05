import {
  type BoardState,
  type ChessMove,
  type PieceCode,
  type SeatColor,
  TURN_ORDER,
  applyMoveRaw,
  getLegalMoves,
  isKingInCheck,
  isSquareAttackedBy,
  pieceColor,
  pieceType,
  squareToCoord,
} from './chess4p';

export type BotLevel = 'novato' | 'tactico' | 'maestro' | 'gran_maestro';

export interface BotDefinition {
  botId: string;
  displayName: string;
  level: BotLevel;
  levelLabel: string;
  description: string;
}

export const BOT_DEFINITIONS: Record<BotLevel, BotDefinition> = {
  novato: {
    botId: 'bot_novato',
    displayName: 'Evaristo (Bot)',
    level: 'novato',
    levelLabel: 'Nivel 1 · Novato',
    description: 'Juega rápido con movimientos básicos y errores ocasionales.',
  },
  tactico: {
    botId: 'bot_tactico',
    displayName: 'Valeria (Bot)',
    level: 'tactico',
    levelLabel: 'Nivel 2 · Táctico',
    description: 'Calcula capturas directas, intercambios y control del centro.',
  },
  maestro: {
    botId: 'bot_maestro',
    displayName: 'Magnus IV (Bot)',
    level: 'maestro',
    levelLabel: 'Nivel 3 · Maestro',
    description: 'Anticipa amenazas de los 3 rivales con búsqueda táctica.',
  },
  gran_maestro: {
    botId: 'bot_gran_maestro',
    displayName: 'DeepCross (Bot)',
    level: 'gran_maestro',
    levelLabel: 'Nivel 4 · Gran Maestro',
    description: 'Evaluación profunda multi-jugador, ataques dobles y jaques mate.',
  },
};

const EVAL_VALUES: Record<string, number> = {
  P: 100,
  N: 310,
  B: 330,
  R: 510,
  Q: 920,
  K: 0,
};

function centerBonus(col: number, row: number): number {
  const dc = Math.abs(col - 6.5);
  const dr = Math.abs(row - 6.5);
  const dist = dc + dr;
  return Math.max(0, 14 - dist * 1.8);
}

function evaluateBoardForColor(state: BoardState, myColor: SeatColor): number {
  if (state.eliminated.includes(myColor)) return -99999;

  let myMaterial = 0;
  let oppMaterial = 0;
  let positional = 0;
  let kingSafetyPenalty = 0;

  for (const [sq, piece] of Object.entries(state.pieces)) {
    const owner = pieceColor(piece);
    if (state.eliminated.includes(owner)) continue;
    const type = pieceType(piece);
    const val = EVAL_VALUES[type] || 0;
    const [c, r] = squareToCoord(sq);

    if (owner === myColor) {
      myMaterial += val;
      if (type !== 'K') {
        positional += centerBonus(c, r) * (type === 'P' ? 1.4 : 1.0);
      } else {
        // Prefer king closer to edge early on
        positional -= centerBonus(c, r) * 0.8;
      }

      // Check if piece is hanging under attack by any opponent
      if (type !== 'K') {
        for (const opp of TURN_ORDER) {
          if (opp === myColor || state.eliminated.includes(opp)) continue;
          if (isSquareAttackedBy(state.pieces, sq, opp, state.eliminated)) {
            kingSafetyPenalty += val * 0.28;
            break;
          }
        }
      }
    } else {
      oppMaterial += val;
    }
  }

  let checkBonus = 0;
  for (const opp of TURN_ORDER) {
    if (opp === myColor || state.eliminated.includes(opp)) continue;
    if (isKingInCheck(state.pieces, opp, state.eliminated)) {
      checkBonus += 45;
    }
  }

  return myMaterial - oppMaterial * 0.34 + positional - kingSafetyPenalty + checkBonus;
}

function movePriorityScore(state: BoardState, move: ChessMove): number {
  let score = 0;
  if (move.captured) {
    const owner = pieceColor(move.captured);
    if (!state.eliminated.includes(owner)) {
      score += (EVAL_VALUES[pieceType(move.captured)] || 0) * 10 - (EVAL_VALUES[pieceType(move.piece)] || 0);
    }
  }
  if (move.promotion) score += 800;
  if (move.isCastle) score += 60;
  const [tc, tr] = squareToCoord(move.to);
  score += centerBonus(tc, tr);
  return score;
}

export function chooseBotMove(state: BoardState, level: BotLevel): ChessMove | null {
  const color = state.turn;
  const legalMoves = getLegalMoves(state, color);
  if (legalMoves.length === 0) return null;

  // Prefer Queen promotion for bots
  const filteredMoves = legalMoves.filter((m) => !m.promotion || m.promotion === 'Q');
  const candidates = filteredMoves.length > 0 ? filteredMoves : legalMoves;

  if (level === 'novato') {
    const scored = candidates.map((m) => {
      const capBonus = m.captured && !state.eliminated.includes(pieceColor(m.captured))
        ? (EVAL_VALUES[pieceType(m.captured)] || 0) * 0.4
        : 0;
      return { move: m, score: capBonus + Math.random() * 140 };
    });
    scored.sort((a, b) => b.score - a.score);
    const pool = scored.slice(0, Math.min(4, scored.length));
    return pool[Math.floor(Math.random() * pool.length)].move;
  }

  if (level === 'tactico') {
    let best = candidates[0];
    let bestScore = -Infinity;
    for (const m of candidates) {
      const next = applyMoveRaw(state, m);
      let s = evaluateBoardForColor(next, color) + Math.random() * 16;
      if (m.captured && !state.eliminated.includes(pieceColor(m.captured))) {
        s += (EVAL_VALUES[pieceType(m.captured)] || 0) * 0.35;
      }
      if (s > bestScore) {
        bestScore = s;
        best = m;
      }
    }
    return best;
  }

  // Maestro & Gran Maestro: ordered search with opponent reply simulation
  const ordered = [...candidates].sort((a, b) => movePriorityScore(state, b) - movePriorityScore(state, a));
  const topWidth = level === 'gran_maestro' ? 18 : 11;
  const searchList = ordered.slice(0, Math.min(topWidth, ordered.length));
  const startTime = performance.now();
  const timeBudgetMs = level === 'gran_maestro' ? 320 : 160;

  let bestMove = searchList[0];
  let bestVal = -Infinity;

  for (const myMove of searchList) {
    if (performance.now() - startTime > timeBudgetMs) break;
    const afterMyMove = applyMoveRaw(state, myMove);

    // Check immediate checkmate on next opponent!
    const nextOpp = afterMyMove.turn;
    const oppMoves = getLegalMoves(afterMyMove, nextOpp);
    if (oppMoves.length === 0 && isKingInCheck(afterMyMove.pieces, nextOpp, afterMyMove.eliminated)) {
      return myMove; // Immediate checkmate!
    }

    // Evaluate worst-case reply from next active opponent's top tactical moves
    const orderedOpp = oppMoves
      .filter((m) => !m.promotion || m.promotion === 'Q')
      .sort((a, b) => movePriorityScore(afterMyMove, b) - movePriorityScore(afterMyMove, a))
      .slice(0, level === 'gran_maestro' ? 7 : 4);

    let worstReplyScore = evaluateBoardForColor(afterMyMove, color);

    if (orderedOpp.length > 0) {
      worstReplyScore = Infinity;
      for (const oppMove of orderedOpp) {
        const afterOpp = applyMoveRaw(afterMyMove, oppMove);
        let score = evaluateBoardForColor(afterOpp, color);

        // For Gran Maestro, check if our move is recaptured or allows a second opponent capture
        if (level === 'gran_maestro') {
          const secondOpp = afterOpp.turn;
          if (secondOpp !== color) {
            const secondMoves = getLegalMoves(afterOpp, secondOpp)
              .filter((m) => m.to === myMove.to || (m.captured && pieceColor(m.captured) === color))
              .sort((a, b) => movePriorityScore(afterOpp, b) - movePriorityScore(afterOpp, a))
              .slice(0, 2);
            for (const sm of secondMoves) {
              const afterSecond = applyMoveRaw(afterOpp, sm);
              score = Math.min(score, evaluateBoardForColor(afterSecond, color));
            }
          }
        }

        if (score < worstReplyScore) worstReplyScore = score;
      }
    }

    // Slight jitter for Maestro so games stay varied
    const finalScore = worstReplyScore + (level === 'maestro' ? Math.random() * 6 : Math.random() * 2);
    if (finalScore > bestVal) {
      bestVal = finalScore;
      bestMove = myMove;
    }
  }

  return bestMove;
}
