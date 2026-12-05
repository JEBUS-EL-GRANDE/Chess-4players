import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { Flag, RotateCw, Volume2, VolumeX } from 'lucide-react';
import { BOT_DEFINITIONS, type BotLevel, chooseBotMove } from '../lib/bot4p';
import {
  type BoardState,
  COLOR_LABELS,
  type ChessMove,
  type LastMoveInfo,
  type SeatColor,
  TURN_ORDER,
  createInitialBoardState,
  executeMoveAndResolve,
  getLegalMoves,
  isKingInCheck,
  resignColor,
} from '../lib/chess4p';
import { DEFAULT_ELO } from '../lib/elo';
import {
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  testConnection,
} from '../lib/firebase';
import {
  type BotProfile,
  type GameRoom,
  type MatchRecord,
  type PlayerProfile,
  type SeatInfo,
  commitRoomProgress,
  computePlacements,
  ensureBotProfiles,
  ensureUserProfile,
  fetchLeaderboard,
  fetchPlayerMatches,
  fetchPublicRooms,
  getRoomById,
  joinRoomSeat,
} from '../lib/gameService';
import { playSound } from '../lib/sound';
import { ChessBoard4P } from './ChessBoard4P';
import { ErrorBoundary } from './ErrorBoundary';
import { LeaderboardView } from './LeaderboardView';
import { OnlineLobbyView } from './OnlineLobbyView';
import { RoomChat } from './RoomChat';
import { RulesView } from './RulesView';
import { StatsAndHistoryView } from './StatsAndHistoryView';

type NavTab = 'arena' | 'lobby' | 'ranking' | 'stats' | 'rules';

interface LocalMatchState {
  board: BoardState;
  lastMove: LastMoveInfo | null;
  moveCount: number;
  recentMoves: string[];
  seats: Record<SeatColor, SeatInfo>;
  winnerColor: SeatColor | 'draw' | '';
  startedAtMs: number;
}

const SEAT_CARD_RING: Record<SeatColor, string> = {
  red: 'border-rose-500/60',
  blue: 'border-sky-500/60',
  yellow: 'border-amber-500/60',
  green: 'border-emerald-500/60',
};

const SEAT_DOT: Record<SeatColor, string> = {
  red: 'bg-rose-500',
  blue: 'bg-sky-500',
  yellow: 'bg-amber-400',
  green: 'bg-emerald-500',
};

function createLocalMatch(botLevels: Record<'blue' | 'yellow' | 'green', BotLevel>, playerName: string, playerElo: number): LocalMatchState {
  const mkBotSeat = (level: BotLevel): SeatInfo => ({
    type: 'bot',
    uid: '',
    botId: BOT_DEFINITIONS[level].botId,
    botLevel: level,
    name: BOT_DEFINITIONS[level].displayName,
    elo: DEFAULT_ELO,
    alive: true,
    points: 0,
    captures: 0,
    checkmates: 0,
    eliminationOrder: 0,
  });

  return {
    board: createInitialBoardState(),
    lastMove: null,
    moveCount: 0,
    recentMoves: [],
    seats: {
      red: {
        type: 'human',
        uid: 'local_human',
        botId: '',
        botLevel: '',
        name: playerName,
        elo: playerElo,
        alive: true,
        points: 0,
        captures: 0,
        checkmates: 0,
        eliminationOrder: 0,
      },
      blue: mkBotSeat(botLevels.blue),
      yellow: mkBotSeat(botLevels.yellow),
      green: mkBotSeat(botLevels.green),
    },
    winnerColor: '',
    startedAtMs: Date.now(),
  };
}

const ArenaShell: React.FC = () => {
  const [activeTab, setActiveTab] = useState<NavTab>('arena');
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [botsMap, setBotsMap] = useState<Record<BotLevel, BotProfile> | null>(null);
  const [authError, setAuthError] = useState('');

  // Online Room state
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [onlineRoom, setOnlineRoom] = useState<GameRoom | null>(null);
  const [publicRooms, setPublicRooms] = useState<GameRoom[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(false);

  // Leaderboard & Stats
  const [leaderboard, setLeaderboard] = useState<{ players: PlayerProfile[]; bots: BotProfile[] }>({
    players: [],
    bots: [],
  });
  const [loadingLeaderboard, setLoadingLeaderboard] = useState(false);
  const [playerMatches, setPlayerMatches] = useState<MatchRecord[]>([]);
  const [loadingMatches, setLoadingMatches] = useState(false);

  // Local practice state
  const [localBotLevels, setLocalBotLevels] = useState<Record<'blue' | 'yellow' | 'green', BotLevel>>({
    blue: 'tactico',
    yellow: 'maestro',
    green: 'novato',
  });
  const [localMatch, setLocalMatch] = useState<LocalMatchState>(() =>
    createLocalMatch({ blue: 'tactico', yellow: 'maestro', green: 'novato' }, 'Tú (Práctica)', DEFAULT_ELO)
  );
  const [localLogs, setLocalLogs] = useState<
    { id: string; sender: string; color: SeatColor | 'system'; text: string }[]
  >([
    {
      id: 'init',
      sender: 'Árbitro',
      color: 'system',
      text: 'Partida rápida lista. Juegas con Rojo; mueve cualquier pieza para iniciar.',
    },
  ]);

  // UI preferences
  const [muted, setMuted] = useState(false);
  const [rotationSteps, setRotationSteps] = useState<0 | 1 | 2 | 3>(0);
  const roomStartTimeRef = useRef<number>(Date.now());
  const botCommitLockRef = useRef<string>('');

  // Startup connection check & Auth listener
  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        try {
          const [prof, bots] = await Promise.all([
            ensureUserProfile(user),
            ensureBotProfiles(),
          ]);
          setProfile(prof);
          setBotsMap(bots);
          setLocalMatch((prev) => ({
            ...prev,
            seats: {
              ...prev.seats,
              red: { ...prev.seats.red, name: prof.displayName, elo: prof.elo },
            },
          }));
        } catch (err) {
          setAuthError(err instanceof Error ? err.message : 'Error cargando perfil.');
        }
      } else {
        setProfile(null);
        setActiveRoomId(null);
        setOnlineRoom(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Auto-join room from URL query ?room=CODE once authenticated
  useEffect(() => {
    if (!authReady || !profile) return;
    const params = new URLSearchParams(window.location.search);
    const code = params.get('room');
    if (code && !activeRoomId) {
      getRoomById(code)
        .then(async (room) => {
          if (!room) return;
          if (!room.memberUids.includes(profile.uid) && room.status === 'waiting') {
            await joinRoomSeat(room, profile);
          }
          setActiveRoomId(room.roomId);
          setActiveTab(room.status === 'waiting' ? 'lobby' : 'arena');
        })
        .catch(() => {});
    }
  }, [authReady, profile, activeRoomId]);

  // Real-time room subscription (only when authReady && user && activeRoomId)
  useEffect(() => {
    if (!authReady || !firebaseUser || !activeRoomId) {
      setOnlineRoom(null);
      return;
    }

    const path = `rooms/${activeRoomId}`;
    const unsubscribe = onSnapshot(
      doc(db, 'rooms', activeRoomId),
      (snap) => {
        if (!snap.exists()) {
          setOnlineRoom(null);
          setActiveRoomId(null);
          return;
        }
        const data = snap.data() as GameRoom;
        setOnlineRoom((prev) => {
          if (prev?.status === 'waiting' && data.status === 'playing') {
            roomStartTimeRef.current = Date.now();
            setActiveTab('arena');
          }
          if (prev && prev.moveCount < data.moveCount) {
            if (data.lastMove?.capturedPiece) playSound('capture', muted);
            else playSound('move', muted);
            if (data.status === 'finished') playSound('victory', muted);
          }
          return data;
        });
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, path);
      }
    );

    return unsubscribe;
  }, [authReady, firebaseUser, activeRoomId, muted]);

  const loadLobbyData = useCallback(async () => {
    if (!firebaseUser) return;
    setLoadingRooms(true);
    try {
      const rooms = await fetchPublicRooms();
      setPublicRooms(rooms);
    } finally {
      setLoadingRooms(false);
    }
  }, [firebaseUser]);

  const loadLeaderboardData = useCallback(async () => {
    if (!firebaseUser) return;
    setLoadingLeaderboard(true);
    try {
      const res = await fetchLeaderboard();
      setLeaderboard(res);
    } finally {
      setLoadingLeaderboard(false);
    }
  }, [firebaseUser]);

  const loadMatchesData = useCallback(async () => {
    if (!firebaseUser) return;
    setLoadingMatches(true);
    try {
      const [mList, freshProf] = await Promise.all([
        fetchPlayerMatches(firebaseUser.uid),
        ensureUserProfile(firebaseUser),
      ]);
      setPlayerMatches(mList);
      setProfile(freshProf);
    } finally {
      setLoadingMatches(false);
    }
  }, [firebaseUser]);

  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    if (activeTab === 'lobby') loadLobbyData();
    if (activeTab === 'ranking') loadLeaderboardData();
    if (activeTab === 'stats') loadMatchesData();
  }, [activeTab, authReady, firebaseUser, loadLobbyData, loadLeaderboardData, loadMatchesData]);

  // Refresh profile after an online room finishes
  useEffect(() => {
    if (onlineRoom?.status === 'finished' && firebaseUser) {
      const timer = setTimeout(() => {
        ensureUserProfile(firebaseUser).then(setProfile).catch(() => {});
      }, 900);
      return () => clearTimeout(timer);
    }
  }, [onlineRoom?.status, firebaseUser]);

  const handleSignIn = async () => {
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'No se pudo iniciar sesión.');
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setActiveTab('arena');
  };

  // --- Move execution for LOCAL mode ---
  const applyLocalMove = useCallback(
    (move: ChessMove) => {
      setLocalMatch((prev) => {
        if (prev.winnerColor) return prev;
        const mover = prev.board.turn;
        const res = executeMoveAndResolve(prev.board, move);
        const nextSeats = { ...prev.seats };

        for (const c of TURN_ORDER) {
          if (res.pointsAwarded[c] > 0) {
            nextSeats[c] = {
              ...nextSeats[c],
              points: nextSeats[c].points + res.pointsAwarded[c],
            };
          }
        }
        if (move.captured && !res.capturedDeadPiece) {
          nextSeats[mover] = { ...nextSeats[mover], captures: nextSeats[mover].captures + 1 };
        }

        let elimOrder = prev.board.eliminated.length;
        for (const el of res.newlyEliminated) {
          elimOrder += 1;
          nextSeats[el.color] = {
            ...nextSeats[el.color],
            alive: false,
            eliminationOrder: elimOrder,
          };
          if (el.reason === 'checkmate') {
            nextSeats[mover] = { ...nextSeats[mover], checkmates: nextSeats[mover].checkmates + 1 };
          }
        }

        if (res.winnerColor) playSound('victory', muted);
        else if (res.checkedColors.length > 0) playSound('check', muted);
        else if (move.captured) playSound('capture', muted);
        else playSound('move', muted);

        const moveEntry = `${COLOR_LABELS[mover]}: ${res.notation}`;
        return {
          ...prev,
          board: res.nextState,
          lastMove: {
            from: move.from,
            to: move.to,
            color: mover,
            piece: move.piece,
            notation: res.notation,
            capturedPiece: move.captured,
          },
          moveCount: prev.moveCount + 1,
          recentMoves: [...prev.recentMoves, moveEntry].slice(-40),
          seats: nextSeats,
          winnerColor: res.winnerColor,
        };
      });
    },
    [muted]
  );

  // Trigger Local Bot Turn
  useEffect(() => {
    if (onlineRoom && onlineRoom.status === 'playing') return;
    if (localMatch.winnerColor) return;
    const turn = localMatch.board.turn;
    const seat = localMatch.seats[turn];
    if (seat.type !== 'bot' || !seat.botLevel) return;

    const timer = setTimeout(() => {
      const botMove = chooseBotMove(localMatch.board, seat.botLevel as BotLevel);
      if (botMove) {
        applyLocalMove(botMove);
      }
    }, 520);

    return () => clearTimeout(timer);
  }, [onlineRoom, localMatch, applyLocalMove]);

  // --- Move execution for ONLINE mode ---
  const applyOnlineMove = useCallback(
    async (room: GameRoom, move: ChessMove) => {
      if (room.status !== 'playing') return;
      const boardState: BoardState = {
        pieces: room.pieces,
        turn: room.turn,
        castling: room.castling,
        enPassant: room.enPassant,
        eliminated: room.eliminated,
      };
      const mover = room.turn;
      const res = executeMoveAndResolve(boardState, move);
      const nextSeats = { ...room.seats };

      for (const c of TURN_ORDER) {
        if (res.pointsAwarded[c] > 0) {
          nextSeats[c] = {
            ...nextSeats[c],
            points: nextSeats[c].points + res.pointsAwarded[c],
          };
        }
      }
      if (move.captured && !res.capturedDeadPiece) {
        nextSeats[mover] = { ...nextSeats[mover], captures: nextSeats[mover].captures + 1 };
      }

      let elimOrder = room.eliminated.length;
      for (const el of res.newlyEliminated) {
        elimOrder += 1;
        nextSeats[el.color] = {
          ...nextSeats[el.color],
          alive: false,
          eliminationOrder: elimOrder,
        };
        if (el.reason === 'checkmate') {
          nextSeats[mover] = { ...nextSeats[mover], checkmates: nextSeats[mover].checkmates + 1 };
        }
      }

      const moveEntry = `${COLOR_LABELS[mover]}: ${res.notation}`;
      const durationSec = Math.max(1, Math.round((Date.now() - roomStartTimeRef.current) / 1000));

      await commitRoomProgress({
        room,
        pieces: res.nextState.pieces,
        turn: res.nextState.turn,
        moveCount: room.moveCount + 1,
        castling: res.nextState.castling,
        enPassant: res.nextState.enPassant,
        lastMove: {
          from: move.from,
          to: move.to,
          color: mover,
          piece: move.piece,
          notation: res.notation,
          capturedPiece: move.captured || '',
        },
        recentMoves: [...room.recentMoves, moveEntry].slice(-40),
        eliminated: res.nextState.eliminated,
        seats: nextSeats,
        winnerColor: res.winnerColor,
        durationSeconds: durationSec,
      });
    },
    []
  );

  // Host drives Bot turns in ONLINE rooms
  useEffect(() => {
    if (!onlineRoom || onlineRoom.status !== 'playing' || !firebaseUser) return;
    const isDriver = onlineRoom.hostUid === firebaseUser.uid || onlineRoom.memberUids[0] === firebaseUser.uid;
    if (!isDriver) return;

    const currentSeat = onlineRoom.seats[onlineRoom.turn];
    if (currentSeat.type !== 'bot' || !currentSeat.botLevel) return;

    const lockKey = `${onlineRoom.roomId}_${onlineRoom.moveCount}_${onlineRoom.turn}`;
    if (botCommitLockRef.current === lockKey) return;

    const timer = setTimeout(async () => {
      botCommitLockRef.current = lockKey;
      const boardState: BoardState = {
        pieces: onlineRoom.pieces,
        turn: onlineRoom.turn,
        castling: onlineRoom.castling,
        enPassant: onlineRoom.enPassant,
        eliminated: onlineRoom.eliminated,
      };
      const botMove = chooseBotMove(boardState, currentSeat.botLevel as BotLevel);
      if (botMove) {
        await applyOnlineMove(onlineRoom, botMove);
      }
    }, 550);

    return () => clearTimeout(timer);
  }, [onlineRoom, firebaseUser, applyOnlineMove]);

  const isPlayingOnline = Boolean(onlineRoom && (onlineRoom.status === 'playing' || onlineRoom.status === 'finished'));

  const activeBoard: BoardState = useMemo(() => {
    if (isPlayingOnline && onlineRoom) {
      return {
        pieces: onlineRoom.pieces,
        turn: onlineRoom.turn,
        castling: onlineRoom.castling,
        enPassant: onlineRoom.enPassant,
        eliminated: onlineRoom.eliminated,
      };
    }
    return localMatch.board;
  }, [isPlayingOnline, onlineRoom, localMatch.board]);

  const activeSeats = isPlayingOnline && onlineRoom ? onlineRoom.seats : localMatch.seats;
  const activeWinner = isPlayingOnline && onlineRoom ? onlineRoom.winnerColor : localMatch.winnerColor;
  const activeMovesList = isPlayingOnline && onlineRoom ? onlineRoom.recentMoves : localMatch.recentMoves;
  const activeLastMove = isPlayingOnline && onlineRoom ? onlineRoom.lastMove : localMatch.lastMove;

  const mySeatColor: SeatColor | null = useMemo(() => {
    if (isPlayingOnline && onlineRoom && firebaseUser) {
      return TURN_ORDER.find((c) => onlineRoom.seats[c].uid === firebaseUser.uid) || null;
    }
    return 'red';
  }, [isPlayingOnline, onlineRoom, firebaseUser]);

  const legalMovesForTurn = useMemo(() => {
    if (activeWinner) return [];
    if (!mySeatColor || activeBoard.turn !== mySeatColor) return [];
    return getLegalMoves(activeBoard, activeBoard.turn);
  }, [activeBoard, activeWinner, mySeatColor]);

  const handleSelectMove = (move: ChessMove) => {
    if (isPlayingOnline && onlineRoom) {
      applyOnlineMove(onlineRoom, move);
    } else {
      applyLocalMove(move);
    }
  };

  const handleResign = async () => {
    if (!mySeatColor || activeWinner) return;
    if (isPlayingOnline && onlineRoom) {
      const boardState: BoardState = {
        pieces: onlineRoom.pieces,
        turn: onlineRoom.turn,
        castling: onlineRoom.castling,
        enPassant: onlineRoom.enPassant,
        eliminated: onlineRoom.eliminated,
      };
      const res = resignColor(boardState, mySeatColor);
      const nextSeats = {
        ...onlineRoom.seats,
        [mySeatColor]: {
          ...onlineRoom.seats[mySeatColor],
          alive: false,
          eliminationOrder: onlineRoom.eliminated.length + 1,
        },
      };
      const durationSec = Math.max(1, Math.round((Date.now() - roomStartTimeRef.current) / 1000));
      await commitRoomProgress({
        room: onlineRoom,
        pieces: res.nextState.pieces,
        turn: res.nextState.turn,
        moveCount: onlineRoom.moveCount + 1,
        castling: res.nextState.castling,
        enPassant: res.nextState.enPassant,
        lastMove: onlineRoom.lastMove,
        recentMoves: [...onlineRoom.recentMoves, `${COLOR_LABELS[mySeatColor]}: se rinde`].slice(-40),
        eliminated: res.nextState.eliminated,
        seats: nextSeats,
        winnerColor: res.winnerColor,
        durationSeconds: durationSec,
      });
    } else {
      setLocalMatch((prev) => {
        if (prev.winnerColor) return prev;
        const res = resignColor(prev.board, mySeatColor);
        const nextSeats = {
          ...prev.seats,
          [mySeatColor]: {
            ...prev.seats[mySeatColor],
            alive: false,
            eliminationOrder: prev.board.eliminated.length + 1,
          },
        };
        return {
          ...prev,
          board: res.nextState,
          seats: nextSeats,
          winnerColor: res.winnerColor,
          recentMoves: [...prev.recentMoves, `${COLOR_LABELS[mySeatColor]}: se rinde`].slice(-40),
        };
      });
    }
  };

  const handleRestartLocal = (nextLevels = localBotLevels) => {
    setOnlineRoom(null);
    setActiveRoomId(null);
    setLocalMatch(
      createLocalMatch(
        nextLevels,
        profile?.displayName || 'Tú (Práctica)',
        profile?.elo || DEFAULT_ELO
      )
    );
    setLocalLogs([
      {
        id: `restart_${Date.now()}`,
        sender: 'Árbitro',
        color: 'system',
        text: 'Nueva partida rápida iniciada. Turno de Rojo.',
      },
    ]);
  };

  const placements = useMemo(() => {
    if (!activeWinner) return null;
    return computePlacements(activeSeats);
  }, [activeWinner, activeSeats]);

  return (
    <div className="min-h-screen flex flex-col bg-[#0E131B] text-slate-100">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="border-b border-slate-800/90 bg-[#121822]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <a
            href="#arena"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('arena');
            }}
            className="font-display text-lg sm:text-xl font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0"
          >
            Cuatro Coronas
          </a>

          {/* Zone 2: Concise single-line navigation links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-400">
            {([
              ['arena', 'Arena'],
              ['lobby', 'Salas Online'],
              ['ranking', 'Ranking'],
              ['stats', 'Estadísticas'],
              ['rules', 'Reglas'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                  activeTab === key
                    ? 'text-slate-100 border-amber-500'
                    : 'border-transparent hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center shrink-0">
            {profile ? (
              <button
                type="button"
                onClick={() => setActiveTab('stats')}
                className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-semibold text-xs hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer font-mono-tabular"
              >
                {profile.displayName} · {profile.elo}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSignIn}
                className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-semibold text-xs hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Entrar con Google
              </button>
            )}
          </div>
        </div>

        {/* Mobile navigation strip */}
        <div className="md:hidden flex items-center gap-4 px-4 py-2 border-t border-slate-800/80 overflow-x-auto text-xs font-medium text-slate-400">
          {([
            ['arena', 'Arena'],
            ['lobby', 'Salas'],
            ['ranking', 'Ranking'],
            ['stats', 'Perfil'],
            ['rules', 'Reglas'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setActiveTab(key)}
              className={`whitespace-nowrap shrink-0 py-1 cursor-pointer ${
                activeTab === key ? 'text-amber-400 font-semibold' : 'text-slate-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      {authError && (
        <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 pt-3">
          <div className="bg-rose-500/10 border border-rose-500/40 rounded-lg px-4 py-2.5 text-xs text-rose-200 flex items-center justify-between">
            <span>{authError}</span>
            <button type="button" onClick={() => setAuthError('')} className="underline ml-4 cursor-pointer">
              Cerrar
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1">
        {activeTab === 'arena' && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* Left / Center: 4 Seats Bar + 14x14 Cross Chessboard */}
            <div className="xl:col-span-8 space-y-4">
              {/* Seat Status Row */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {TURN_ORDER.map((c) => {
                  const seat = activeSeats[c];
                  const isTurn = !activeWinner && activeBoard.turn === c;
                  const inCheck = !activeBoard.eliminated.includes(c) && isKingInCheck(activeBoard.pieces, c, activeBoard.eliminated);
                  return (
                    <div
                      key={c}
                      className={`bg-[#161D28] border rounded-xl px-3.5 py-2.5 transition-colors ${
                        isTurn ? SEAT_CARD_RING[c] : 'border-slate-800'
                      } ${!seat.alive ? 'opacity-55' : ''}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${SEAT_DOT[c]}`} />
                          <span className="text-xs font-semibold text-slate-100 truncate">
                            {seat.name}
                          </span>
                        </div>
                        <span className="text-xs font-mono-tabular text-amber-400 shrink-0">
                          {seat.points} pts
                        </span>
                      </div>
                      <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400 font-mono-tabular">
                        <span>{COLOR_LABELS[c]} · {seat.elo}</span>
                        <span>
                          {!seat.alive
                            ? 'Eliminado'
                            : inCheck
                            ? 'Jaque'
                            : isTurn
                            ? 'Su turno'
                            : 'En espera'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Board Frame + End-of-Match Overlay */}
              <div className="relative">
                <ChessBoard4P
                  boardState={activeBoard}
                  lastMove={activeLastMove}
                  canInteractColor={mySeatColor}
                  rotationSteps={rotationSteps}
                  legalMovesForTurn={legalMovesForTurn}
                  onSelectMove={handleSelectMove}
                />

                {activeWinner && placements && (
                  <div className="mt-4 bg-[#161D28] border border-amber-500/50 rounded-xl p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2 className="font-display text-xl font-bold text-amber-400">
                          {activeWinner === 'draw'
                            ? 'Partida finalizada en tablas'
                            : `Victoria para ${activeSeats[activeWinner].name} (${COLOR_LABELS[activeWinner]})`}
                        </h2>
                        <p className="text-xs text-slate-400">
                          {isPlayingOnline
                            ? 'Resultado guardado en tu historial y Elo actualizado en Firestore.'
                            : 'Partida rápida finalizada.'}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        {isPlayingOnline ? (
                          <button
                            type="button"
                            onClick={() => {
                              setActiveRoomId(null);
                              setOnlineRoom(null);
                              setActiveTab('lobby');
                            }}
                            className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-semibold text-xs hover:bg-amber-400 transition-colors cursor-pointer"
                          >
                            Volver a Salas
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleRestartLocal()}
                            className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-semibold text-xs hover:bg-amber-400 transition-colors cursor-pointer"
                          >
                            Jugar de Nuevo
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                      {[...TURN_ORDER]
                        .sort((a, b) => placements[a] - placements[b])
                        .map((c) => (
                          <div key={c} className="bg-[#0E131B] border border-slate-800 rounded-lg p-3 space-y-0.5">
                            <div className="font-semibold text-slate-200">
                              {placements[c]}°. {activeSeats[c].name}
                            </div>
                            <div className="text-slate-400 font-mono-tabular">
                              {COLOR_LABELS[c]} · {activeSeats[c].points} pts · {activeSeats[c].captures} cap
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Right Sidebar: Controls, Bot Config / Room Info, Moves & Integrated Chat */}
            <aside className="xl:col-span-4 space-y-4">
              {/* Arena Toolbar */}
              <div className="bg-[#161D28] border border-slate-800 rounded-xl p-4 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs text-amber-400 font-medium">
                      {isPlayingOnline && onlineRoom
                        ? `Sala Online · ${onlineRoom.roomId}`
                        : 'Mesa de Práctica vs Bots'}
                    </div>
                    <h2 className="text-sm font-semibold text-slate-100">
                      {isPlayingOnline && onlineRoom ? onlineRoom.title : 'Partida Local (4 Jugadores)'}
                    </h2>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setRotationSteps((s) => ((s + 1) % 4) as 0 | 1 | 2 | 3)}
                      title="Rotar tablero 90°"
                      aria-label="Rotar tablero"
                      className="p-2 rounded-lg bg-[#0E131B] border border-slate-800 text-slate-300 hover:text-white cursor-pointer"
                    >
                      <RotateCw className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setMuted((m) => !m)}
                      title={muted ? 'Activar sonido' : 'Silenciar sonido'}
                      aria-label="Alternar sonido"
                      className="p-2 rounded-lg bg-[#0E131B] border border-slate-800 text-slate-300 hover:text-white cursor-pointer"
                    >
                      {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Local Bot Difficulty Configuration */}
                {!isPlayingOnline && (
                  <div className="space-y-2.5 pt-2 border-t border-slate-800">
                    <div className="text-xs text-slate-400">Configurar nivel de Bots (Elo base 1500)</div>
                    <div className="grid grid-cols-3 gap-2">
                      {(['blue', 'yellow', 'green'] as const).map((c) => (
                        <div key={c} className="space-y-1">
                          <span className="text-[11px] text-slate-400 block">{COLOR_LABELS[c]}</span>
                          <select
                            value={localBotLevels[c]}
                            onChange={(e) => {
                              const next = { ...localBotLevels, [c]: e.target.value as BotLevel };
                              setLocalBotLevels(next);
                              handleRestartLocal(next);
                            }}
                            aria-label={`Nivel bot ${COLOR_LABELS[c]}`}
                            className="w-full bg-[#0E131B] border border-slate-800 rounded-lg px-2 py-1.5 text-xs text-slate-200"
                          >
                            <option value="novato">Novato</option>
                            <option value="tactico">Táctico</option>
                            <option value="maestro">Maestro</option>
                            <option value="gran_maestro">G. Maestro</option>
                          </select>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {!activeWinner && mySeatColor && !activeBoard.eliminated.includes(mySeatColor) && (
                    <button
                      type="button"
                      onClick={handleResign}
                      className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-rose-500/20 hover:text-rose-200 text-xs font-medium text-slate-300 transition-colors cursor-pointer flex items-center gap-1.5"
                    >
                      <Flag className="w-3.5 h-3.5" />
                      Rendirse
                    </button>
                  )}

                  {!isPlayingOnline ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleRestartLocal()}
                        className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 transition-colors cursor-pointer"
                      >
                        Reiniciar Mesa
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('lobby')}
                        className="ml-auto px-3.5 py-2 rounded-lg bg-amber-500 text-slate-950 font-semibold text-xs hover:bg-amber-400 transition-colors cursor-pointer"
                      >
                        Jugar Online
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveRoomId(null);
                        setOnlineRoom(null);
                      }}
                      className="ml-auto px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 cursor-pointer"
                    >
                      Volver a Práctica
                    </button>
                  )}
                </div>
              </div>

              {/* Integrated Chat */}
              <RoomChat
                mode={isPlayingOnline ? 'online' : 'local'}
                roomId={onlineRoom?.roomId || null}
                authReady={authReady}
                userUid={firebaseUser?.uid || null}
                userName={profile?.displayName || 'Tú'}
                userColor={mySeatColor || 'spectator'}
                localLogs={localLogs}
                onAddLocalChat={(text) =>
                  setLocalLogs((prev) => [
                    ...prev.slice(-60),
                    {
                      id: `msg_${Date.now()}`,
                      sender: profile?.displayName || 'Tú',
                      color: 'red',
                      text,
                    },
                  ])
                }
              />

              {/* Move Notation List */}
              <div className="bg-[#161D28] border border-slate-800 rounded-xl overflow-hidden">
                <div className="px-4 py-2.5 border-b border-slate-800 flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-slate-200">Registro de Jugadas</h3>
                  <span className="text-xs text-slate-500 font-mono-tabular">
                    {isPlayingOnline && onlineRoom ? onlineRoom.moveCount : localMatch.moveCount} jugadas
                  </span>
                </div>
                <div className="max-h-44 overflow-y-auto p-3 grid grid-cols-2 gap-1.5 text-xs font-mono-tabular">
                  {activeMovesList.length === 0 ? (
                    <span className="col-span-2 text-slate-500 font-sans">
                      Sin movimientos todavía.
                    </span>
                  ) : (
                    activeMovesList.map((m, idx) => (
                      <div key={`${idx}-${m}`} className="text-slate-300 bg-[#0E131B] px-2 py-1 rounded">
                        <span className="text-slate-500 mr-1.5">{idx + 1}.</span>
                        {m}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </aside>
          </div>
        )}

        {activeTab === 'lobby' && (
          <OnlineLobbyView
            profile={profile}
            botsMap={botsMap}
            publicRooms={publicRooms}
            activeRoom={onlineRoom}
            loadingRooms={loadingRooms}
            onRefreshRooms={loadLobbyData}
            onEnterRoom={(id) => {
              setActiveRoomId(id);
            }}
            onExitRoom={() => {
              setActiveRoomId(null);
              setOnlineRoom(null);
              loadLobbyData();
            }}
            onSignIn={handleSignIn}
          />
        )}

        {activeTab === 'ranking' && (
          <LeaderboardView
            players={leaderboard.players}
            bots={leaderboard.bots}
            currentUid={firebaseUser?.uid || null}
            loading={loadingLeaderboard}
            isSignedIn={Boolean(firebaseUser)}
            onRefresh={loadLeaderboardData}
            onSignIn={handleSignIn}
          />
        )}

        {activeTab === 'stats' && (
          <div className="space-y-4">
            {profile && (
              <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-4 flex justify-end">
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="text-xs text-slate-400 hover:text-rose-400 underline cursor-pointer"
                >
                  Cerrar sesión
                </button>
              </div>
            )}
            <StatsAndHistoryView
              profile={profile}
              matches={playerMatches}
              loading={loadingMatches}
              onSignIn={handleSignIn}
              onProfileUpdated={(name, color) => {
                setProfile((prev) => (prev ? { ...prev, displayName: name, avatarColor: color } : prev));
              }}
            />
          </div>
        )}

        {activeTab === 'rules' && <RulesView />}
      </main>
    </div>
  );
};

export const ChessArenaApp: React.FC = () => (
  <ErrorBoundary>
    <ArenaShell />
  </ErrorBoundary>
);
