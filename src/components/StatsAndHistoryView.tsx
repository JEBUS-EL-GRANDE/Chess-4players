import React, { useState } from 'react';
import { COLOR_LABELS, type SeatColor, TURN_ORDER } from '../lib/chess4p';
import {
  type MatchRecord,
  type PlayerProfile,
  getTimestampMillis,
  updatePlayerProfile,
} from '../lib/gameService';

interface Props {
  profile: PlayerProfile | null;
  matches: MatchRecord[];
  loading: boolean;
  onSignIn: () => void;
  onProfileUpdated: (name: string, color: SeatColor) => void;
}

const COLOR_BAR: Record<SeatColor, string> = {
  red: 'bg-rose-500',
  blue: 'bg-sky-500',
  yellow: 'bg-amber-500',
  green: 'bg-emerald-500',
};

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}m ${s.toString().padStart(2, '0')}s`;
}

function formatDate(ts: unknown): string {
  const ms = getTimestampMillis(ts);
  if (!ms) return 'Reciente';
  return new Date(ms).toLocaleDateString('es-ES', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export const StatsAndHistoryView: React.FC<Props> = ({
  profile,
  matches,
  loading,
  onSignIn,
  onProfileUpdated,
}) => {
  const [editingName, setEditingName] = useState(profile?.displayName || '');
  const [editingColor, setEditingColor] = useState<SeatColor>(profile?.avatarColor || 'red');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');

  if (!profile) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10">
        <div className="bg-[#161D28] border border-slate-800 rounded-xl p-8 text-center space-y-4">
          <h1 className="font-display text-2xl font-bold text-slate-100">
            Estadísticas e Historial de Partidas
          </h1>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            Inicia sesión con Google para guardar tu progresión de Elo, victorias por color, capturas, jaques mate y registro completo de partidas.
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="px-5 py-2.5 rounded-lg bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 transition-colors cursor-pointer"
          >
            Entrar con Google
          </button>
        </div>
      </div>
    );
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = editingName.trim();
    if (clean.length < 2 || saving) return;
    setSaving(true);
    setSavedNotice('');
    try {
      await updatePlayerProfile(profile.uid, clean, editingColor);
      onProfileUpdated(clean, editingColor);
      setSavedNotice('Perfil actualizado');
    } finally {
      setSaving(false);
    }
  };

  const winRate =
    profile.gamesPlayed > 0
      ? Math.round((profile.wins / profile.gamesPlayed) * 100)
      : 0;
  const podiumRate =
    profile.gamesPlayed > 0
      ? Math.round((profile.podiums / profile.gamesPlayed) * 100)
      : 0;

  // Elo sparkline coordinates
  const history = profile.eloHistory.length > 1 ? profile.eloHistory : [profile.elo, profile.elo];
  const minElo = Math.min(...history) - 20;
  const maxElo = Math.max(...history) + 20;
  const range = Math.max(40, maxElo - minElo);
  const width = 560;
  const height = 140;
  const points = history
    .map((val, idx) => {
      const x = (idx / Math.max(1, history.length - 1)) * (width - 24) + 12;
      const y = height - 16 - ((val - minElo) / range) * (height - 32);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Header & Editable Alias */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 border-b border-slate-800 pb-6">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-100">
            {profile.displayName}
          </h1>
          <p className="text-sm text-slate-400 font-mono-tabular">
            Elo actual: {profile.elo} · Elo máximo: {profile.peakElo} · Partidas: {profile.gamesPlayed}
          </p>
        </div>

        <form onSubmit={handleSaveProfile} className="flex flex-wrap items-center gap-2.5">
          <input
            type="text"
            value={editingName}
            minLength={2}
            maxLength={32}
            onChange={(e) => setEditingName(e.target.value)}
            aria-label="Nombre de jugador"
            className="bg-[#161D28] border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
          />
          <select
            value={editingColor}
            onChange={(e) => setEditingColor(e.target.value as SeatColor)}
            aria-label="Color favorito"
            className="bg-[#161D28] border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
          >
            {TURN_ORDER.map((c) => (
              <option key={c} value={c}>
                {COLOR_LABELS[c]}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={saving || editingName.trim().length < 2}
            className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-semibold text-xs hover:bg-amber-400 transition-colors cursor-pointer disabled:opacity-50"
          >
            {saving ? 'Guardando...' : 'Guardar alias'}
          </button>
          {savedNotice && <span className="text-xs text-emerald-400">{savedNotice}</span>}
        </form>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: 'Elo Actual', value: profile.elo, sub: `Máximo ${profile.peakElo}` },
          { label: 'Victorias (1°)', value: profile.wins, sub: `${winRate}% de ${profile.gamesPlayed} partidas` },
          { label: 'Podios (1°–2°)', value: profile.podiums, sub: `${podiumRate}% consistencia` },
          { label: 'Jaques Mate / Capturas', value: `${profile.checkmates} / ${profile.captures}`, sub: `${profile.totalPoints} pts acumulados` },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-[#161D28] border border-slate-800 rounded-xl p-4 space-y-1">
            <div className="text-xs text-slate-400">{kpi.label}</div>
            <div className="text-2xl font-bold font-mono-tabular text-slate-100">{kpi.value}</div>
            <div className="text-xs text-slate-500 font-mono-tabular">{kpi.sub}</div>
          </div>
        ))}
      </div>

      {/* Elo Chart + Color Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-[#161D28] border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-100">Progresión de Elo</h2>
            <span className="text-xs text-slate-400 font-mono-tabular">Últimas {history.length} mediciones</span>
          </div>
          <div className="w-full overflow-hidden">
            <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-36">
              <line x1="12" y1={height / 2} x2={width - 12} y2={height / 2} stroke="#1E293B" strokeDasharray="4 4" />
              <polyline
                fill="none"
                stroke="#F59E0B"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={points}
              />
            </svg>
          </div>
        </div>

        <div className="bg-[#161D28] border border-slate-800 rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-100">Rendimiento por Color</h2>
          <div className="space-y-3">
            {TURN_ORDER.map((c) => {
              const g = profile.colorGames?.[c] || 0;
              const w = profile.colorWins?.[c] || 0;
              const pct = g > 0 ? Math.round((w / g) * 100) : 0;
              return (
                <div key={c} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-200 font-medium">{COLOR_LABELS[c]}</span>
                    <span className="text-slate-400 font-mono-tabular">
                      {w}/{g} victorias ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div className={`h-full ${COLOR_BAR[c]}`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Match History */}
      <div className="bg-[#161D28] border border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-100">Historial de Partidas</h2>
          <span className="text-xs text-slate-500 font-mono-tabular">{matches.length} partidas registradas</span>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-400">Cargando historial...</div>
        ) : matches.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">
            Aún no has completado partidas rankeadas en línea. Crea una sala o juega contra bots desde el lobby en línea para registrar tu historial.
          </div>
        ) : (
          <div className="divide-y divide-slate-800/80">
            {matches.map((m) => {
              const myResult = m.results.find((r) => r.id === profile.uid);
              const delta = myResult?.eloDelta ?? 0;
              return (
                <div key={m.matchId} className="p-4 sm:px-5 space-y-3 hover:bg-slate-800/30 transition-colors">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold text-slate-100">{m.title}</div>
                      <div className="text-xs text-slate-400 font-mono-tabular">
                        {formatDate(m.createdAt)} · {m.totalMoves} jugadas · {formatDuration(m.durationSeconds)}
                      </div>
                    </div>

                    {myResult && (
                      <div className="flex items-center gap-4 text-xs font-mono-tabular">
                        <span className="text-slate-200 font-semibold">
                          Puesto {myResult.placement}° ({COLOR_LABELS[myResult.color]})
                        </span>
                        <span className={delta >= 0 ? 'text-emerald-400 font-semibold' : 'text-rose-400 font-semibold'}>
                          {delta >= 0 ? `+${delta}` : delta} Elo ({myResult.eloAfter})
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    {[...m.results]
                      .sort((a, b) => a.placement - b.placement)
                      .map((r) => (
                        <div
                          key={r.color}
                          className="bg-[#0E131B] border border-slate-800/90 rounded-lg px-2.5 py-2 flex items-center justify-between gap-2"
                        >
                          <div className="truncate">
                            <span className="text-slate-400 font-mono-tabular mr-1">{r.placement}°.</span>
                            <span className="text-slate-200 font-medium">{r.name}</span>
                          </div>
                          <span className="text-slate-400 font-mono-tabular shrink-0">{r.points} pts</span>
                        </div>
                      ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
