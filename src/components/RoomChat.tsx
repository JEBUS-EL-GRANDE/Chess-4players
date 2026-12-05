import React, { useEffect, useRef, useState } from 'react';
import { Send } from 'lucide-react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { COLOR_LABELS, type SeatColor } from '../lib/chess4p';
import { OperationType, db, handleFirestoreError } from '../lib/firebase';
import { type RoomMessage, getTimestampMillis, sendRoomMessage } from '../lib/gameService';

interface Props {
  mode: 'online' | 'local';
  roomId: string | null;
  authReady: boolean;
  userUid: string | null;
  userName: string;
  userColor: SeatColor | 'spectator';
  localLogs: { id: string; sender: string; color: SeatColor | 'system'; text: string }[];
  onAddLocalChat?: (text: string) => void;
}

const COLOR_TEXT: Record<SeatColor | 'spectator' | 'system', string> = {
  red: 'text-rose-400',
  blue: 'text-sky-400',
  yellow: 'text-amber-400',
  green: 'text-emerald-400',
  spectator: 'text-slate-400',
  system: 'text-slate-400',
};

export const RoomChat: React.FC<Props> = ({
  mode,
  roomId,
  authReady,
  userUid,
  userName,
  userColor,
  localLogs,
  onAddLocalChat,
}) => {
  const [messages, setMessages] = useState<RoomMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (mode !== 'online' || !roomId || !authReady || !userUid) {
      setMessages([]);
      return;
    }

    const path = `rooms/${roomId}/messages`;
    const q = query(
      collection(db, 'rooms', roomId, 'messages'),
      where('roomId', '==', roomId),
      limit(80)
    );

    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as RoomMessage)
          .sort((a, b) => getTimestampMillis(a.createdAt) - getTimestampMillis(b.createdAt));
        setMessages(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );

    return unsubscribe;
  }, [mode, roomId, authReady, userUid]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages.length, localLogs.length]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean || sending) return;

    if (mode === 'local') {
      onAddLocalChat?.(clean);
      setDraft('');
      return;
    }

    if (!roomId || !userUid) return;
    setSending(true);
    try {
      await sendRoomMessage(roomId, userUid, userName, userColor, clean);
      setDraft('');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex flex-col h-72 bg-[#161D28] border border-slate-800 rounded-xl overflow-hidden">
      <div className="px-4 py-2.5 border-b border-slate-800 flex items-center justify-between">
        <h3 className="text-xs font-semibold text-slate-200">
          {mode === 'online' ? 'Chat de sala' : 'Chat y bitácora local'}
        </h3>
        <span className="text-xs text-slate-500">
          {mode === 'online' ? `${messages.length} mensajes` : 'Modo práctica'}
        </span>
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-3 space-y-2.5 text-sm">
        {mode === 'online' ? (
          messages.length === 0 ? (
            <p className="text-xs text-slate-500">
              Aún no hay mensajes en esta sala. Escribe para coordinar con tus amigos.
            </p>
          ) : (
            messages.map((m) => (
              <div key={m.messageId} className="leading-snug break-words">
                <span className={`font-semibold text-xs ${COLOR_TEXT[m.senderColor]}`}>
                  {m.senderName}
                  {m.senderColor !== 'spectator' ? ` (${COLOR_LABELS[m.senderColor]})` : ''}:
                </span>{' '}
                <span className="text-slate-200 text-xs">{m.text}</span>
              </div>
            ))
          )
        ) : (
          localLogs.map((l) => (
            <div key={l.id} className="leading-snug break-words">
              <span className={`font-semibold text-xs ${COLOR_TEXT[l.color]}`}>
                {l.sender}:
              </span>{' '}
              <span className="text-slate-300 text-xs">{l.text}</span>
            </div>
          ))
        )}
      </div>

      <form onSubmit={handleSubmit} className="p-2.5 border-t border-slate-800 flex items-center gap-2">
        <input
          type="text"
          value={draft}
          maxLength={300}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={mode === 'online' && !userUid ? 'Inicia sesión para escribir...' : 'Escribe un mensaje...'}
          disabled={mode === 'online' && !userUid}
          className="flex-1 bg-[#0E131B] border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500 disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={!draft.trim() || sending || (mode === 'online' && !userUid)}
          aria-label="Enviar mensaje"
          className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-semibold text-xs hover:bg-amber-400 transition-colors disabled:opacity-40 cursor-pointer flex items-center gap-1.5 shrink-0"
        >
          <Send className="w-3.5 h-3.5" />
          Enviar
        </button>
      </form>
    </div>
  );
};
