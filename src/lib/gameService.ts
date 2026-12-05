import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { BOT_DEFINITIONS, type BotLevel } from './bot4p';
import {
  type CastlingRights,
  type EnPassantState,
  type LastMoveInfo,
  type PieceCode,
  type SeatColor,
  TURN_ORDER,
  createInitialCastling,
  createInitialPieces,
} from './chess4p';
import { DEFAULT_ELO, calculateFourPlayerElo } from './elo';
import { OperationType, db, handleFirestoreError } from './firebase';

export interface PlayerProfile {
  uid: string;
  displayName: string;
  avatarColor: SeatColor;
  elo: number;
  peakElo: number;
  eloHistory: number[];
  gamesPlayed: number;
  wins: number;
  podiums: number;
  thirdPlaces: number;
  fourthPlaces: number;
  totalPoints: number;
  captures: number;
  checkmates: number;
  colorWins: Record<SeatColor, number>;
  colorGames: Record<SeatColor, number>;
  isPublicProfile: boolean;
  lastMatchId: string;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface BotProfile {
  botId: string;
  displayName: string;
  level: BotLevel;
  elo: number;
  peakElo: number;
  gamesPlayed: number;
  wins: number;
  podiums: number;
  captures: number;
  checkmates: number;
  isBot: boolean;
  lastMatchId: string;
  updatedAt?: Timestamp | unknown;
}

export interface SeatInfo {
  type: 'empty' | 'human' | 'bot';
  uid: string;
  botId: string;
  botLevel: BotLevel | '';
  name: string;
  elo: number;
  alive: boolean;
  points: number;
  captures: number;
  checkmates: number;
  eliminationOrder: number; // 0 if alive, 1 = first out (4th), 2 = second out (3rd), 3 = third out (2nd)
}

export interface GameRoom {
  roomId: string;
  title: string;
  visibility: 'public' | 'private';
  status: 'waiting' | 'playing' | 'finished';
  hostUid: string;
  memberUids: string[];
  seats: Record<SeatColor, SeatInfo>;
  pieces: Record<string, PieceCode>;
  turn: SeatColor;
  moveCount: number;
  castling: CastlingRights;
  enPassant: EnPassantState | null;
  lastMove: LastMoveInfo | null;
  recentMoves: string[];
  eliminated: SeatColor[];
  winnerColor: SeatColor | 'draw' | '';
  matchRecorded: boolean;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface RoomMessage {
  messageId: string;
  roomId: string;
  senderUid: string;
  senderName: string;
  senderColor: SeatColor | 'spectator';
  text: string;
  createdAt?: Timestamp | unknown;
}

export interface MatchSeatResult {
  color: SeatColor;
  type: 'human' | 'bot';
  id: string;
  name: string;
  placement: number;
  points: number;
  captures: number;
  checkmates: number;
  eloBefore: number;
  eloAfter: number;
  eloDelta: number;
}

export interface MatchRecord {
  matchId: string;
  roomId: string;
  title: string;
  hostUid: string;
  participantUids: string[];
  winnerColor: SeatColor | 'draw';
  totalMoves: number;
  durationSeconds: number;
  isPublic: boolean;
  results: MatchSeatResult[];
  createdAt?: Timestamp | unknown;
}

function emptySeat(): SeatInfo {
  return {
    type: 'empty',
    uid: '',
    botId: '',
    botLevel: '',
    name: 'Disponible',
    elo: DEFAULT_ELO,
    alive: true,
    points: 0,
    captures: 0,
    checkmates: 0,
    eliminationOrder: 0,
  };
}

function sanitizeDisplayName(raw: string | null | undefined): string {
  const clean = (raw || 'Jugador').trim().replace(/\s+/g, ' ');
  if (clean.length < 2) return 'Jugador';
  return clean.slice(0, 32);
}

export function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export async function ensureUserProfile(user: User): Promise<PlayerProfile> {
  const uid = user.uid;
  const playerPath = `players/${uid}`;
  const privatePath = `users_private/${uid}`;

  try {
    const playerRef = doc(db, 'players', uid);
    const snap = await getDoc(playerRef);
    if (snap.exists()) {
      const privRef = doc(db, 'users_private', uid);
      const privSnap = await getDoc(privRef);
      if (!privSnap.exists() && user.email) {
        await setDoc(privRef, {
          uid,
          email: user.email.slice(0, 254),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      return snap.data() as PlayerProfile;
    }

    const newProfile: Omit<PlayerProfile, 'createdAt' | 'updatedAt'> & {
      createdAt: ReturnType<typeof serverTimestamp>;
      updatedAt: ReturnType<typeof serverTimestamp>;
    } = {
      uid,
      displayName: sanitizeDisplayName(user.displayName || user.email?.split('@')[0]),
      avatarColor: 'red',
      elo: DEFAULT_ELO,
      peakElo: DEFAULT_ELO,
      eloHistory: [DEFAULT_ELO],
      gamesPlayed: 0,
      wins: 0,
      podiums: 0,
      thirdPlaces: 0,
      fourthPlaces: 0,
      totalPoints: 0,
      captures: 0,
      checkmates: 0,
      colorWins: { red: 0, blue: 0, yellow: 0, green: 0 },
      colorGames: { red: 0, blue: 0, yellow: 0, green: 0 },
      isPublicProfile: true,
      lastMatchId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    const batch = writeBatch(db);
    batch.set(playerRef, newProfile);
    if (user.email) {
      batch.set(doc(db, 'users_private', uid), {
        uid,
        email: user.email.slice(0, 254),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();

    const createdSnap = await getDoc(playerRef);
    return createdSnap.data() as PlayerProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${playerPath} / ${privatePath}`);
  }
}

export async function updatePlayerProfile(
  uid: string,
  displayName: string,
  avatarColor: SeatColor
): Promise<void> {
  const path = `players/${uid}`;
  const cleanName = sanitizeDisplayName(displayName);
  try {
    await updateDoc(doc(db, 'players', uid), {
      displayName: cleanName,
      avatarColor,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function ensureBotProfiles(): Promise<Record<BotLevel, BotProfile>> {
  const result = {} as Record<BotLevel, BotProfile>;
  const levels: BotLevel[] = ['novato', 'tactico', 'maestro', 'gran_maestro'];

  for (const level of levels) {
    const def = BOT_DEFINITIONS[level];
    const path = `bots/${def.botId}`;
    try {
      const ref = doc(db, 'bots', def.botId);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        result[level] = snap.data() as BotProfile;
      } else {
        const botPayload = {
          botId: def.botId,
          displayName: def.displayName.slice(0, 40),
          level: def.level,
          elo: DEFAULT_ELO,
          peakElo: DEFAULT_ELO,
          gamesPlayed: 0,
          wins: 0,
          podiums: 0,
          captures: 0,
          checkmates: 0,
          isBot: true,
          lastMatchId: '',
          updatedAt: serverTimestamp(),
        };
        await setDoc(ref, botPayload);
        result[level] = {
          ...botPayload,
          updatedAt: undefined,
        };
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }
  return result;
}

export async function fetchLeaderboard(): Promise<{
  players: PlayerProfile[];
  bots: BotProfile[];
}> {
  try {
    const playersQ = query(
      collection(db, 'players'),
      where('isPublicProfile', '==', true),
      limit(100)
    );
    const botsQ = query(
      collection(db, 'bots'),
      where('isBot', '==', true),
      limit(20)
    );
    const [playersSnap, botsSnap] = await Promise.all([getDocs(playersQ), getDocs(botsQ)]);
    const players = playersSnap.docs
      .map((d) => d.data() as PlayerProfile)
      .sort((a, b) => b.elo - a.elo);
    const bots = botsSnap.docs
      .map((d) => d.data() as BotProfile)
      .sort((a, b) => b.elo - a.elo);
    return { players, bots };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'players / bots');
  }
}

export function getTimestampMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'object' && ts !== null && 'toMillis' in ts && typeof (ts as Timestamp).toMillis === 'function') {
    return (ts as Timestamp).toMillis();
  }
  if (typeof ts === 'object' && ts !== null && 'seconds' in ts) {
    return Number((ts as { seconds: number }).seconds) * 1000;
  }
  return 0;
}

export async function fetchPublicRooms(): Promise<GameRoom[]> {
  try {
    const q = query(
      collection(db, 'rooms'),
      where('visibility', '==', 'public'),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as GameRoom)
      .sort((a, b) => getTimestampMillis(b.updatedAt) - getTimestampMillis(a.updatedAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'rooms');
  }
}

export async function fetchPlayerMatches(uid: string): Promise<MatchRecord[]> {
  try {
    const q = query(
      collection(db, 'matches'),
      where('participantUids', 'array-contains', uid),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as MatchRecord)
      .sort((a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'matches');
  }
}

export async function fetchRecentPublicMatches(): Promise<MatchRecord[]> {
  try {
    const q = query(
      collection(db, 'matches'),
      where('isPublic', '==', true),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as MatchRecord)
      .sort((a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'matches');
  }
}

export async function createGameRoom(params: {
  host: PlayerProfile;
  title: string;
  visibility: 'public' | 'private';
  fillWithBots: boolean;
  defaultBotLevel: BotLevel;
  botsMap: Record<BotLevel, BotProfile>;
}): Promise<string> {
  const roomId = generateRoomCode();
  const path = `rooms/${roomId}`;
  const cleanTitle = (params.title || `Sala de ${params.host.displayName}`).trim().slice(0, 60) || 'Mesa 4 Coronas';

  const makeBotSeat = (level: BotLevel): SeatInfo => {
    const bot = params.botsMap[level];
    return {
      type: 'bot',
      uid: '',
      botId: bot.botId,
      botLevel: level,
      name: bot.displayName,
      elo: bot.elo,
      alive: true,
      points: 0,
      captures: 0,
      checkmates: 0,
      eliminationOrder: 0,
    };
  };

  const seats: Record<SeatColor, SeatInfo> = {
    red: {
      type: 'human',
      uid: params.host.uid,
      botId: '',
      botLevel: '',
      name: params.host.displayName,
      elo: params.host.elo,
      alive: true,
      points: 0,
      captures: 0,
      checkmates: 0,
      eliminationOrder: 0,
    },
    blue: params.fillWithBots ? makeBotSeat(params.defaultBotLevel) : emptySeat(),
    yellow: params.fillWithBots ? makeBotSeat(params.defaultBotLevel) : emptySeat(),
    green: params.fillWithBots ? makeBotSeat(params.defaultBotLevel) : emptySeat(),
  };

  const roomDoc = {
    roomId,
    title: cleanTitle.length >= 2 ? cleanTitle : 'Mesa 4 Coronas',
    visibility: params.visibility,
    status: 'waiting',
    hostUid: params.host.uid,
    memberUids: [params.host.uid],
    seats,
    pieces: createInitialPieces(),
    turn: 'red',
    moveCount: 0,
    castling: createInitialCastling(),
    enPassant: null,
    lastMove: null,
    recentMoves: [],
    eliminated: [],
    winnerColor: '',
    matchRecorded: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'rooms', roomId), roomDoc);
    return roomId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function getRoomById(roomId: string): Promise<GameRoom | null> {
  const cleanId = roomId.trim().toUpperCase();
  if (!/^[a-zA-Z0-9_\-]+$/.test(cleanId)) return null;
  const path = `rooms/${cleanId}`;
  try {
    const snap = await getDoc(doc(db, 'rooms', cleanId));
    return snap.exists() ? (snap.data() as GameRoom) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function joinRoomSeat(
  room: GameRoom,
  player: PlayerProfile,
  preferredColor?: SeatColor
): Promise<GameRoom> {
  const path = `rooms/${room.roomId}`;
  if (room.memberUids.includes(player.uid)) return room;

  let targetColor: SeatColor | null = null;
  if (preferredColor && room.seats[preferredColor].type === 'empty') {
    targetColor = preferredColor;
  } else {
    for (const c of TURN_ORDER) {
      if (room.seats[c].type === 'empty') {
        targetColor = c;
        break;
      }
    }
  }

  if (!targetColor) {
    throw new Error('La sala no tiene asientos libres. Pide al anfitrión liberar un asiento de bot.');
  }

  const nextSeats = {
    ...room.seats,
    [targetColor]: {
      type: 'human' as const,
      uid: player.uid,
      botId: '',
      botLevel: '' as const,
      name: player.displayName,
      elo: player.elo,
      alive: true,
      points: 0,
      captures: 0,
      checkmates: 0,
      eliminationOrder: 0,
    },
  };

  const nextMembers = [...room.memberUids, player.uid];
  try {
    await updateDoc(doc(db, 'rooms', room.roomId), {
      seats: nextSeats,
      memberUids: nextMembers,
      updatedAt: serverTimestamp(),
    });
    return { ...room, seats: nextSeats, memberUids: nextMembers };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function leaveWaitingRoom(room: GameRoom, uid: string): Promise<void> {
  const path = `rooms/${room.roomId}`;
  try {
    if (room.hostUid === uid && room.status === 'waiting') {
      await deleteDoc(doc(db, 'rooms', room.roomId));
      return;
    }

    const nextSeats = { ...room.seats };
    for (const c of TURN_ORDER) {
      if (nextSeats[c].type === 'human' && nextSeats[c].uid === uid) {
        nextSeats[c] = emptySeat();
      }
    }
    const nextMembers = room.memberUids.filter((m) => m !== uid);
    if (nextMembers.length === 0) return;

    await updateDoc(doc(db, 'rooms', room.roomId), {
      seats: nextSeats,
      memberUids: nextMembers,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateWaitingSeatBot(
  room: GameRoom,
  color: SeatColor,
  bot: BotProfile | null
): Promise<void> {
  const path = `rooms/${room.roomId}`;
  const currentSeat = room.seats[color];
  if (currentSeat.type === 'human') return;

  const nextSeats = {
    ...room.seats,
    [color]: bot
      ? {
          type: 'bot' as const,
          uid: '',
          botId: bot.botId,
          botLevel: bot.level,
          name: bot.displayName,
          elo: bot.elo,
          alive: true,
          points: 0,
          captures: 0,
          checkmates: 0,
          eliminationOrder: 0,
        }
      : emptySeat(),
  };

  try {
    await updateDoc(doc(db, 'rooms', room.roomId), {
      seats: nextSeats,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fillEmptySeatsAndStart(
  room: GameRoom,
  defaultLevel: BotLevel,
  botsMap: Record<BotLevel, BotProfile>,
  startImmediately: boolean
): Promise<void> {
  const path = `rooms/${room.roomId}`;
  const nextSeats = { ...room.seats };
  const bot = botsMap[defaultLevel];

  for (const c of TURN_ORDER) {
    if (nextSeats[c].type === 'empty') {
      nextSeats[c] = {
        type: 'bot',
        uid: '',
        botId: bot.botId,
        botLevel: bot.level,
        name: bot.displayName,
        elo: bot.elo,
        alive: true,
        points: 0,
        captures: 0,
        checkmates: 0,
        eliminationOrder: 0,
      };
    }
  }

  try {
    await updateDoc(doc(db, 'rooms', room.roomId), {
      seats: nextSeats,
      status: startImmediately ? 'playing' : 'waiting',
      turn: 'red',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function sendRoomMessage(
  roomId: string,
  senderUid: string,
  senderName: string,
  senderColor: SeatColor | 'spectator',
  text: string
): Promise<void> {
  const trimmed = text.trim().slice(0, 300);
  if (!trimmed) return;
  const messageId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `rooms/${roomId}/messages/${messageId}`;
  try {
    await setDoc(doc(db, 'rooms', roomId, 'messages', messageId), {
      messageId,
      roomId,
      senderUid,
      senderName: senderName.slice(0, 32),
      senderColor,
      text: trimmed,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function computePlacements(seats: Record<SeatColor, SeatInfo>): Record<SeatColor, number> {
  // Alive (1st) -> higher eliminationOrder (survived longer) -> higher points
  const sorted = [...TURN_ORDER].sort((a, b) => {
    const sa = seats[a];
    const sb = seats[b];
    if (sa.alive !== sb.alive) return sa.alive ? -1 : 1;
    if (sa.eliminationOrder !== sb.eliminationOrder) return sb.eliminationOrder - sa.eliminationOrder;
    return sb.points - sa.points;
  });

  const placements = {} as Record<SeatColor, number>;
  sorted.forEach((c, idx) => {
    placements[c] = idx + 1;
  });
  return placements;
}

export async function commitRoomProgress(params: {
  room: GameRoom;
  pieces: Record<string, PieceCode>;
  turn: SeatColor;
  moveCount: number;
  castling: CastlingRights;
  enPassant: EnPassantState | null;
  lastMove: LastMoveInfo | null;
  recentMoves: string[];
  eliminated: SeatColor[];
  seats: Record<SeatColor, SeatInfo>;
  winnerColor: SeatColor | 'draw' | '';
  durationSeconds: number;
}): Promise<void> {
  const { room } = params;
  const roomPath = `rooms/${room.roomId}`;

  if (!params.winnerColor) {
    try {
      await updateDoc(doc(db, 'rooms', room.roomId), {
        pieces: params.pieces,
        turn: params.turn,
        moveCount: params.moveCount,
        castling: params.castling,
        enPassant: params.enPassant,
        lastMove: params.lastMove,
        recentMoves: params.recentMoves.slice(-40),
        eliminated: params.eliminated,
        seats: params.seats,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, roomPath);
    }
    return;
  }

  // Finalize match atomically with MatchRecord + Elo updates
  const placements = computePlacements(params.seats);
  const eloInputs = TURN_ORDER.map((c) => ({
    id: c,
    elo: params.seats[c].elo || DEFAULT_ELO,
    placement: placements[c],
  }));
  const eloResults = calculateFourPlayerElo(eloInputs);

  const matchResults: MatchSeatResult[] = TURN_ORDER.map((c) => {
    const s = params.seats[c];
    const er = eloResults[c];
    return {
      color: c,
      type: s.type === 'human' ? 'human' : 'bot',
      id: s.type === 'human' ? s.uid : s.botId,
      name: s.name,
      placement: placements[c],
      points: s.points,
      captures: s.captures,
      checkmates: s.checkmates,
      eloBefore: er.eloBefore,
      eloAfter: er.eloAfter,
      eloDelta: er.eloDelta,
    };
  });

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'matches', room.roomId), {
      matchId: room.roomId,
      roomId: room.roomId,
      title: room.title,
      hostUid: room.hostUid,
      participantUids: room.memberUids,
      winnerColor: params.winnerColor,
      totalMoves: params.moveCount,
      durationSeconds: Math.max(0, Math.min(86400, Math.round(params.durationSeconds))),
      isPublic: true,
      results: matchResults,
      createdAt: serverTimestamp(),
    });

    batch.update(doc(db, 'rooms', room.roomId), {
      pieces: params.pieces,
      turn: params.turn,
      moveCount: params.moveCount,
      castling: params.castling,
      enPassant: params.enPassant,
      lastMove: params.lastMove,
      recentMoves: params.recentMoves.slice(-40),
      eliminated: params.eliminated,
      seats: params.seats,
      status: 'finished',
      winnerColor: params.winnerColor,
      matchRecorded: true,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `matches/${room.roomId}`);
  }

  // Apply Elo & detailed stat updates to human players and unique bots
  const updatedBots = new Set<string>();

  for (const res of matchResults) {
    if (res.type === 'human' && res.id) {
      const pPath = `players/${res.id}`;
      try {
        const pRef = doc(db, 'players', res.id);
        const pSnap = await getDoc(pRef);
        if (!pSnap.exists()) continue;
        const pData = pSnap.data() as PlayerProfile;
        if (pData.lastMatchId === room.roomId) continue;

        const nextElo = Math.max(100, Math.min(4000, pData.elo + res.eloDelta));
        const nextPeak = Math.max(pData.peakElo, nextElo);
        const nextHistory = [...(pData.eloHistory || [pData.elo]), nextElo].slice(-30);
        const nextColorWins = { ...pData.colorWins };
        const nextColorGames = { ...pData.colorGames };
        nextColorGames[res.color] = (nextColorGames[res.color] || 0) + 1;
        if (res.placement === 1) {
          nextColorWins[res.color] = (nextColorWins[res.color] || 0) + 1;
        }

        await updateDoc(pRef, {
          elo: nextElo,
          peakElo: nextPeak,
          eloHistory: nextHistory,
          gamesPlayed: pData.gamesPlayed + 1,
          wins: pData.wins + (res.placement === 1 ? 1 : 0),
          podiums: pData.podiums + (res.placement <= 2 ? 1 : 0),
          thirdPlaces: pData.thirdPlaces + (res.placement === 3 ? 1 : 0),
          fourthPlaces: pData.fourthPlaces + (res.placement === 4 ? 1 : 0),
          totalPoints: pData.totalPoints + res.points,
          captures: pData.captures + res.captures,
          checkmates: pData.checkmates + res.checkmates,
          colorWins: nextColorWins,
          colorGames: nextColorGames,
          lastMatchId: room.roomId,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, pPath);
      }
    } else if (res.type === 'bot' && res.id && !updatedBots.has(res.id)) {
      updatedBots.add(res.id);
      const bPath = `bots/${res.id}`;
      try {
        const bRef = doc(db, 'bots', res.id);
        const bSnap = await getDoc(bRef);
        if (!bSnap.exists()) continue;
        const bData = bSnap.data() as BotProfile;
        if (bData.lastMatchId === room.roomId) continue;

        const sameBotSeats = matchResults.filter((r) => r.type === 'bot' && r.id === res.id);
        const avgDelta = Math.round(
          sameBotSeats.reduce((acc, s) => acc + s.eloDelta, 0) / sameBotSeats.length
        );
        const bestPlace = Math.min(...sameBotSeats.map((s) => s.placement));
        const sumCaptures = sameBotSeats.reduce((acc, s) => acc + s.captures, 0);
        const sumMates = sameBotSeats.reduce((acc, s) => acc + s.checkmates, 0);

        const nextElo = Math.max(100, Math.min(4000, bData.elo + avgDelta));
        await updateDoc(bRef, {
          elo: nextElo,
          peakElo: Math.max(bData.peakElo, nextElo),
          gamesPlayed: bData.gamesPlayed + 1,
          wins: bData.wins + (bestPlace === 1 ? 1 : 0),
          podiums: bData.podiums + (bestPlace <= 2 ? 1 : 0),
          captures: bData.captures + sumCaptures,
          checkmates: bData.checkmates + sumMates,
          lastMatchId: room.roomId,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, bPath);
      }
    }
  }
}
