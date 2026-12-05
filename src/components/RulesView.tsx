import React from 'react';
import { BOT_DEFINITIONS } from '../lib/bot4p';

export const RulesView: React.FC = () => {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="border-b border-slate-800 pb-5 space-y-1">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-100">
          Reglas de Cuatro Coronas (Ajedrez 4 Jugadores)
        </h1>
        <p className="text-sm text-slate-400">
          Tablero en cruz de 160 casillas (14×14 sin las 4 esquinas) · Turnos en sentido horario.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <section className="bg-[#161D28] border border-slate-800 rounded-xl p-5 space-y-3">
          <h2 className="font-display text-lg font-bold text-amber-400">1. Orden y Movimiento</h2>
          <ul className="space-y-2 text-sm text-slate-300 leading-relaxed">
            <li>El orden de turnos es horario: Rojo (Sur) → Azul (Oeste) → Amarillo (Norte) → Verde (Este).</li>
            <li>Todas las piezas mueven igual que en el ajedrez clásico dentro de las 160 casillas válidas.</li>
            <li>Cada peón avanza hacia el centro del tablero (fila 8 relativa) para coronar como Dama, Torre, Alfil o Caballo.</li>
            <li>El enroque corto y largo está disponible mientras el Rey y la Torre no se hayan movido y las casillas de paso estén libres de ataque.</li>
          </ul>
        </section>

        <section className="bg-[#161D28] border border-slate-800 rounded-xl p-5 space-y-3">
          <h2 className="font-display text-lg font-bold text-amber-400">2. Eliminación y Puntos</h2>
          <ul className="space-y-2 text-sm text-slate-300 leading-relaxed">
            <li>Capturar piezas activas otorga puntos: Peón (1), Caballo (3), Alfil (3), Torre (5), Dama (9).</li>
            <li>Dar jaque mate a un rival suma +20 puntos y lo elimina; sus piezas restantes pasan a estado gris inactivo (valen 0 pts).</li>
            <li>Provocar ahogado suma +10 puntos; el último jugador en pie gana la partida (+10 pts extra).</li>
            <li>El sistema Elo comienza en 1500 para todos los usuarios y bots, calculado por enfrentamiento pareado contra los otros 3 asientos.</li>
          </ul>
        </section>
      </div>

      <section className="bg-[#161D28] border border-slate-800 rounded-xl p-5 space-y-4">
        <h2 className="font-display text-lg font-bold text-slate-100">Niveles de Bots Configurados (Elo inicial 1500)</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {Object.values(BOT_DEFINITIONS).map((bot) => (
            <div key={bot.botId} className="bg-[#0E131B] border border-slate-800 rounded-lg p-4 space-y-1">
              <div className="text-sm font-semibold text-slate-100">{bot.displayName}</div>
              <div className="text-xs text-amber-400 font-medium">{bot.levelLabel}</div>
              <p className="text-xs text-slate-400 leading-relaxed pt-1">{bot.description}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
