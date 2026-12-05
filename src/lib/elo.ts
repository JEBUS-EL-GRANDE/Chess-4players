export interface EloParticipantInput {
  id: string;
  elo: number;
  placement: number; // 1 = 1st, 2 = 2nd, 3 = 3rd, 4 = 4th
}

export interface EloDeltaResult {
  id: string;
  eloBefore: number;
  eloAfter: number;
  eloDelta: number;
}

export const DEFAULT_ELO = 1500;

/**
 * Computes pairwise 4-player Elo updates with K=24, clamped safely within [-75, +75].
 */
export function calculateFourPlayerElo(participants: EloParticipantInput[]): Record<string, EloDeltaResult> {
  const K = 24;
  const results: Record<string, EloDeltaResult> = {};

  for (const p of participants) {
    let totalDelta = 0;
    for (const opp of participants) {
      if (opp.id === p.id) continue;
      const expected = 1 / (1 + Math.pow(10, (opp.elo - p.elo) / 400));
      let actual = 0.5;
      if (p.placement < opp.placement) actual = 1;
      else if (p.placement > opp.placement) actual = 0;

      totalDelta += (K / 3) * (actual - expected) * 1.4;
    }

    const clampedDelta = Math.max(-75, Math.min(75, Math.round(totalDelta)));
    const nextElo = Math.max(100, Math.min(4000, p.elo + clampedDelta));

    results[p.id] = {
      id: p.id,
      eloBefore: p.elo,
      eloAfter: nextElo,
      eloDelta: nextElo - p.elo,
    };
  }

  return results;
}
