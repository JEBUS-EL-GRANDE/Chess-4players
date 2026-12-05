import React, { useState } from 'react';
import { Bot, Copy, Plus, RefreshCw, Users } from 'lucide-react';
import { BOT_DEFINITIONS, type BotLevel } from '../lib/bot4p';
import { COLOR_LABELS, type SeatColor, TURN_ORDER } from '../lib/chess4p';
import {
  type BotProfile,
  type GameRoom,
  type PlayerProfile,
  createGameRoom,
  fillEmptySeatsAndStart,
  getRoomById,
  joinRoomSeat,
  leaveWaitingRoom,
  updateWaitingSeatBot,
} from '../lib/gameService';
import { RoomChat } from './RoomChat';

interface Props {
  profile: PlayerProfile | null;
  botsMap: Record<BotLevel, BotProfile> | null;
  publicRooms: GameRoom[];
  activeRoom: GameRoom | null;
  loadingRooms: boolean;
  onRefreshRooms: () => void;
  onEnterRoom: (roomId: string) => void;
  onExitRoom: () => void;
  onSignIn: () => void;
}

const SEAT_BADGE: Record<SeatColor, string> = {
  red: 'border-rose-500/40 bg-rose-500/10 text-rose-300',
  blue: 'border-sky-500/40 bg-sky-500/10 text-sky-300',
  yellow: 'border-amber-500/40 bg-amber-500/10 text-amber-300',
  green: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
};

export const OnlineLobbyView: React.FC<Props> = ({
  profile,
  botsMap,
  publicRooms,
  activeRoom,
  loadingRooms,
  onRefreshRooms,
  onEnterRoom,
  onExitRoom,
  onSignIn,
}) => {
  const [roomTitle, setRoomTitle] = useState('');
  const [visibility, setVisibility] = useState<'public' | 'private'>('public');
  const [fillBotsOnCreate, setFillBotsOnCreate] = useState(false);
  const [defaultBotLevel, setDefaultBotLevel] = useState<BotLevel>('tactico');
  const [joinCode, setJoinCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [copied, setCopied] = useState(false);

  if (!profile) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10">
        <div className="bg-[#161D28] border border-slate-800 rounded-xl p-8 text-center space-y-4">
          <h1 className="font-display text-2xl font-bold text-slate-100">
            Salas Multijugador en Tiempo Real
          </h1>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            Inicia sesión con Google para crear salas públicas o privadas, invitar a tus amigos con un código, rellenar asientos libres con bots y chatear en directo.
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

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!botsMap || busy) return;
    setBusy(true);
    setFeedback('');
    try {
      const roomId = await createGameRoom({
        host: profile,
        title: roomTitle.trim() || `Mesa de ${profile.displayName}`,
        visibility,
        fillWithBots: fillBotsOnCreate,
        defaultBotLevel,
        botsMap,
      });
      onEnterRoom(roomId);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'No se pudo crear la sala.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = joinCode.trim().toUpperCase();
    if (!code || busy) return;
    setBusy(true);
    setFeedback('');
    try {
      const room = await getRoomById(code);
      if (!room) {
        setFeedback('No se encontró ninguna sala con ese código.');
        return;
      }
      if (!room.memberUids.includes(profile.uid)) {
        if (room.status !== 'waiting') {
          setFeedback('Esa partida ya comenzó o finalizó.');
          return;
        }
        await joinRoomSeat(room, profile);
      }
      onEnterRoom(room.roomId);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'No se pudo entrar a la sala.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinPublicRoom = async (room: GameRoom) => {
    if (busy) return;
    setBusy(true);
    setFeedback('');
    try {
      if (!room.memberUids.includes(profile.uid)) {
        await joinRoomSeat(room, profile);
      }
      onEnterRoom(room.roomId);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'No se pudo unir a la sala.');
    } finally {
      setBusy(false);
    }
  };

  const copyInviteLink = async (roomId: string) => {
    const url = new URL(window.location.href);
    url.searchParams.set('room', roomId);
    try {
      await navigator.clipboard.writeText(url.toString());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setFeedback(`Código de sala: ${roomId}`);
    }
  };

  // Waiting Room View when user is inside a 'waiting' room
  if (activeRoom && activeRoom.status === 'waiting') {
    const isHost = activeRoom.hostUid === profile.uid;
    const myColor =
      TURN_ORDER.find((c) => activeRoom.seats[c].uid === profile.uid) || 'spectator';

    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-5">
          <div className="space-y-1">
            <div className="text-xs text-amber-400 font-mono-tabular">
              Código de sala: {activeRoom.roomId} · {activeRoom.visibility === 'public' ? 'Pública' : 'Privada'}
            </div>
            <h1 className="font-display text-2xl font-bold text-slate-100">
              {activeRoom.title}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => copyInviteLink(activeRoom.roomId)}
              className="px-3.5 py-2 rounded-lg bg-[#161D28] border border-slate-700 text-xs font-medium text-slate-200 hover:border-amber-500 transition-colors cursor-pointer flex items-center gap-1.5"
            >
              <Copy className="w-3.5 h-3.5" />
              {copied ? 'Enlace copiado' : 'Copiar invitación'}
            </button>

            <button
              type="button"
              onClick={async () => {
                await leaveWaitingRoom(activeRoom, profile.uid);
                onExitRoom();
              }}
              className="px-3.5 py-2 rounded-lg bg-slate-800 text-xs font-medium text-slate-300 hover:text-white transition-colors cursor-pointer"
            >
              {isHost ? 'Cerrar sala' : 'Salir de sala'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* 4 Seats Setup */}
          <div className="lg:col-span-2 bg-[#161D28] border border-slate-800 rounded-xl p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-slate-100">
                Asientos de la Mesa (4 Jugadores)
              </h2>
              {isHost && botsMap && (
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={defaultBotLevel}
                    onChange={(e) => setDefaultBotLevel(e.target.value as BotLevel)}
                    aria-label="Nivel de bots para rellenar"
                    className="bg-[#0E131B] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200"
                  >
                    {Object.values(BOT_DEFINITIONS).map((b) => (
                      <option key={b.level} value={b.level}>
                        {b.levelLabel}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => fillEmptySeatsAndStart(activeRoom, defaultBotLevel, botsMap, false)}
                    className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-100 transition-colors cursor-pointer flex items-center gap-1.5"
                  >
                    <Bot className="w-3.5 h-3.5 text-amber-400" />
                    Rellenar vacíos con Bots
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {TURN_ORDER.map((c) => {
                const seat = activeRoom.seats[c];
                return (
                  <div
                    key={c}
                    className={`border rounded-xl p-4 space-y-3 ${SEAT_BADGE[c]}`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wide">
                        {COLOR_LABELS[c]}
                      </span>
                      <span className="text-xs font-mono-tabular opacity-85">
                        Elo {seat.elo}
                      </span>
                    </div>

                    <div className="text-sm font-bold text-slate-100 truncate">
                      {seat.type === 'empty' ? 'Asiento libre para amigo' : seat.name}
                    </div>

                    {isHost && seat.type !== 'human' && botsMap ? (
                      <select
                        value={seat.type === 'bot' ? seat.botLevel : 'empty'}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val === 'empty') {
                            updateWaitingSeatBot(activeRoom, c, null);
                          } else {
                            updateWaitingSeatBot(activeRoom, c, botsMap[val as BotLevel]);
                          }
                        }}
                        className="w-full bg-[#0E131B] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200"
                      >
                        <option value="empty">Libre (esperar amigo)</option>
                        {Object.values(BOT_DEFINITIONS).map((b) => (
                          <option key={b.level} value={b.level}>
                            {b.displayName} · {b.levelLabel}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className="text-xs text-slate-400">
                        {seat.type === 'human'
                          ? seat.uid === activeRoom.hostUid
                            ? 'Anfitrión'
                            : 'Jugador conectado'
                          : seat.type === 'bot'
                          ? BOT_DEFINITIONS[seat.botLevel as BotLevel]?.levelLabel || 'Bot IA'
                          : 'Esperando jugador...'}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {isHost && botsMap ? (
              <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800">
                <p className="text-xs text-slate-400">
                  Si quedan asientos vacíos al iniciar, se rellenarán automáticamente con bots ({BOT_DEFINITIONS[defaultBotLevel].levelLabel}).
                </p>
                <button
                  type="button"
                  onClick={() => fillEmptySeatsAndStart(activeRoom, defaultBotLevel, botsMap, true)}
                  className="px-5 py-2.5 rounded-lg bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 transition-colors cursor-pointer"
                >
                  Iniciar Partida
                </button>
              </div>
            ) : (
              <div className="pt-2 text-xs text-slate-400 border-t border-slate-800">
                Esperando a que el anfitrión inicie la partida...
              </div>
            )}
          </div>

          {/* Room Chat */}
          <div className="space-y-4">
            <RoomChat
              mode="online"
              roomId={activeRoom.roomId}
              authReady={true}
              userUid={profile.uid}
              userName={profile.displayName}
              userColor={myColor}
              localLogs={[]}
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-800 pb-5">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-100">
            Salas Multijugador en Línea
          </h1>
          <p className="text-sm text-slate-400">
            Crea una mesa para tus amigos, comparte el código de sala y rellena los puestos faltantes con bots.
          </p>
        </div>

        <button
          type="button"
          onClick={onRefreshRooms}
          disabled={loadingRooms}
          className="px-3.5 py-2 rounded-lg bg-[#161D28] border border-slate-800 text-xs font-medium text-slate-200 hover:border-slate-600 transition-colors cursor-pointer flex items-center gap-1.5 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingRooms ? 'animate-spin' : ''}`} />
          Actualizar salas
        </button>
      </div>

      {feedback && (
        <div className="bg-rose-500/10 border border-rose-500/40 text-rose-200 text-xs px-4 py-3 rounded-lg">
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Create Room + Join by Code */}
        <div className="space-y-6">
          <form
            onSubmit={handleCreateRoom}
            className="bg-[#161D28] border border-slate-800 rounded-xl p-5 space-y-4"
          >
            <h2 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
              <Plus className="w-4 h-4 text-amber-400" />
              Crear nueva sala
            </h2>

            <div className="space-y-1.5">
              <label className="text-xs text-slate-400 block">Nombre de la mesa</label>
              <input
                type="text"
                value={roomTitle}
                maxLength={60}
                onChange={(e) => setRoomTitle(e.target.value)}
                placeholder={`Mesa de ${profile.displayName}`}
                className="w-full bg-[#0E131B] border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs text-slate-400 block">Visibilidad</label>
                <select
                  value={visibility}
                  onChange={(e) => setVisibility(e.target.value as 'public' | 'private')}
                  className="w-full bg-[#0E131B] border border-slate-800 rounded-lg px-2.5 py-2 text-xs text-slate-100"
                >
                  <option value="public">Pública (Lobby)</option>
                  <option value="private">Privada (Código)</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs text-slate-400 block">Nivel bots</label>
                <select
                  value={defaultBotLevel}
                  onChange={(e) => setDefaultBotLevel(e.target.value as BotLevel)}
                  className="w-full bg-[#0E131B] border border-slate-800 rounded-lg px-2.5 py-2 text-xs text-slate-100"
                >
                  <option value="novato">Novato</option>
                  <option value="tactico">Táctico</option>
                  <option value="maestro">Maestro</option>
                  <option value="gran_maestro">Gran Maestro</option>
                </select>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={fillBotsOnCreate}
                onChange={(e) => setFillBotsOnCreate(e.target.checked)}
                className="rounded border-slate-700 bg-[#0E131B] accent-amber-500"
              />
              Rellenar inmediatamente los otros 3 asientos con bots
            </label>

            <button
              type="submit"
              disabled={busy || !botsMap}
              className="w-full py-2.5 rounded-lg bg-amber-500 text-slate-950 font-semibold text-xs hover:bg-amber-400 transition-colors cursor-pointer disabled:opacity-50"
            >
              {busy ? 'Creando sala...' : 'Crear Sala'}
            </button>
          </form>

          <form
            onSubmit={handleJoinByCode}
            className="bg-[#161D28] border border-slate-800 rounded-xl p-5 space-y-3"
          >
            <h2 className="text-sm font-semibold text-slate-100">Unirse con código</h2>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={joinCode}
                maxLength={12}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="Ej. CR4P9K"
                className="flex-1 bg-[#0E131B] border border-slate-800 rounded-lg px-3 py-2 text-xs font-mono-tabular text-slate-100 uppercase focus:outline-none focus:border-amber-500"
              />
              <button
                type="submit"
                disabled={busy || !joinCode.trim()}
                className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-100 transition-colors cursor-pointer disabled:opacity-40"
              >
                Entrar
              </button>
            </div>
          </form>
        </div>

        {/* Public Rooms List */}
        <div className="lg:col-span-2 bg-[#161D28] border border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
              <Users className="w-4 h-4 text-amber-400" />
              Salas Públicas Activas
            </h2>
            <span className="text-xs text-slate-500 font-mono-tabular">
              {publicRooms.length} disponibles
            </span>
          </div>

          {publicRooms.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-400">
              {loadingRooms
                ? 'Buscando salas activas...'
                : 'No hay salas públicas abiertas ahora mismo. Crea una para invitar amigos o rellenar con bots.'}
            </div>
          ) : (
            <div className="divide-y divide-slate-800/80">
              {publicRooms.map((room) => {
                const openSeats = TURN_ORDER.filter((c) => room.seats[c].type === 'empty').length;
                const isMember = room.memberUids.includes(profile.uid);
                return (
                  <div
                    key={room.roomId}
                    className="p-4 sm:px-5 flex flex-wrap items-center justify-between gap-4 hover:bg-slate-800/30 transition-colors"
                  >
                    <div className="space-y-1">
                      <div className="text-sm font-semibold text-slate-100">
                        {room.title}
                      </div>
                      <div className="text-xs text-slate-400 font-mono-tabular">
                        Código {room.roomId} · {room.status === 'waiting' ? `${openSeats} asientos libres` : room.status === 'playing' ? 'En juego' : 'Finalizada'} · {room.memberUids.length} humanos
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {(room.status === 'waiting' && (openSeats > 0 || isMember)) || isMember ? (
                        <button
                          type="button"
                          onClick={() => handleJoinPublicRoom(room)}
                          disabled={busy}
                          className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-semibold text-xs hover:bg-amber-400 transition-colors cursor-pointer"
                        >
                          {isMember ? 'Volver a la mesa' : 'Unirse'}
                        </button>
                      ) : (
                        <span className="text-xs text-slate-500">Completa</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
