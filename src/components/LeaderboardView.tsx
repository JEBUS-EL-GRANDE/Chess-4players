import React, { useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { BOT_DEFINITIONS } from '../lib/bot4p';
import type { BotProfile, PlayerProfile } from '../lib/gameService';

interface Props {
  players: PlayerProfile[];
  bots: BotProfile[];
  currentUid: string | null;
  loading: boolean;
  isSignedIn: boolean;
  onRefresh: () => void;
  onSignIn: () => void;
}

type FilterTab = 'all' | 'humans' | 'bots';

export const LeaderboardView: React.FC<Props> = ({
  players,
  bots,
  currentUid,
  loading,
  isSignedIn,
  onRefresh,
  onSignIn,
}) => {
  const [filter, setFilter] = useState<FilterTab>('all');

  const rows = useMemo(() => {
    const humanRows = players.map((p) => ({
      id: p.uid,
      name: p.displayName,
      kind: 'Jugador' as const,
      sublabel: p.uid === currentUid ? 'Tú' : 'Cuenta verificada',
      elo: p.elo,
      peakElo: p.peakElo,
      gamesPlayed: p.gamesPlayed,
      wins: p.wins,
      podiums: p.podiums,
      captures: p.captures,
      isSelf: p.uid === currentUid,
    }));

    const botRows = bots.map((b) => ({
      id: b.botId,
      name: b.displayName,
      kind: 'Bot IA' as const,
      sublabel: BOT_DEFINITIONS[b.level]?.levelLabel || b.level,
      elo: b.elo,
      peakElo: b.peakElo,
      gamesPlayed: b.gamesPlayed,
      wins: b.wins,
      podiums: b.podiums,
      captures: b.captures,
      isSelf: false,
    }));

    const merged =
      filter === 'humans' ? humanRows : filter === 'bots' ? botRows : [...humanRows, ...botRows];

    return merged.sort((a, b) => b.elo - a.elo || b.wins - a.wins);
  }, [players, bots, filter, currentUid]);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-800 pb-5">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-100">
            Ranking Global Elo
          </h1>
          <p className="text-sm text-slate-400">
            Todos los jugadores y bots comienzan en 1500 Elo · Actualización automática tras cada partida.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#161D28] border border-slate-800 rounded-lg">
            {([
              ['all', 'Todos'],
              ['humans', 'Jugadores'],
              ['bots', 'Bots'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filter === key
                    ? 'bg-amber-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {isSignedIn && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="px-3 py-2 rounded-lg bg-[#161D28] border border-slate-800 text-xs font-medium text-slate-200 hover:border-slate-600 transition-colors cursor-pointer flex items-center gap-1.5 shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Actualizar
            </button>
          )}
        </div>
      </div>

      {!isSignedIn ? (
        <div className="bg-[#161D28] border border-slate-800 rounded-xl p-8 text-center space-y-4">
          <h2 className="font-display text-lg font-bold text-slate-100">
            Inicia sesión para consultar el ranking en tiempo real
          </h2>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            Conecta tu cuenta de Google para crear tu perfil con 1500 Elo iniciales, ver la tabla global y competir contra amigos y bots.
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="px-5 py-2.5 rounded-lg bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 transition-colors cursor-pointer"
          >
            Entrar con Google
          </button>
        </div>
      ) : (
        <div className="bg-[#161D28] border border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-xs text-slate-400">
                  <th className="py-3.5 px-4 font-medium">#</th>
                  <th className="py-3.5 px-4 font-medium">Participante</th>
                  <th className="py-3.5 px-4 font-medium">Categoría</th>
                  <th className="py-3.5 px-4 font-medium text-right">Elo</th>
                  <th className="py-3.5 px-4 font-medium text-right">Máximo</th>
                  <th className="py-3.5 px-4 font-medium text-right">Partidas</th>
                  <th className="py-3.5 px-4 font-medium text-right">Victorias</th>
                  <th className="py-3.5 px-4 font-medium text-right">% Victoria</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80 text-sm">
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-slate-400 text-sm">
                      {loading ? 'Cargando clasificación...' : 'Aún no hay registros en esta categoría.'}
                    </td>
                  </tr>
                ) : (
                  rows.map((row, idx) => {
                    const winRate =
                      row.gamesPlayed > 0
                        ? `${Math.round((row.wins / row.gamesPlayed) * 100)}%`
                        : '—';
                    return (
                      <tr
                        key={row.id}
                        className={`${
                          row.isSelf ? 'bg-amber-500/10' : 'hover:bg-slate-800/40'
                        } transition-colors`}
                      >
                        <td className="py-3 px-4 font-mono-tabular text-slate-400">
                          {idx + 1}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-100">{row.name}</div>
                          <div className="text-xs text-slate-500">{row.sublabel}</div>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-300">
                          {row.kind}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular font-semibold text-amber-400">
                          {row.elo}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular text-slate-300">
                          {row.peakElo}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular text-slate-300">
                          {row.gamesPlayed}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular text-slate-300">
                          {row.wins}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular text-slate-300">
                          {winRate}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
