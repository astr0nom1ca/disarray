'use client';

import { Suspense, useEffect, useState, useCallback, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useUser } from '@clerk/nextjs';
import { supabase } from '@/lib/supabase';
import { leaveLobbyWithHostTransfer } from '@/lib/lobby';

interface RoomData {
  id: string;
  room_code: string;
  host_id: string;
  status: 'LOBBY' | 'PLAYING' | 'VOTING' | 'RESULTS';
  game_mode: 'scattergories' | 'competitive_listing';
  caller_mode: 'automated' | 'revolving';
  shuffle_prompts: boolean;
  current_letter: string | null;
  max_rounds: number;
}

interface RoomPlayer {
  id: string;
  room_id: string;
  profile_id: string | null;
  display_name: string;
  score: number;
  joined_at: string;
}

const SCATTERGORIES_LETTERS = 'ABCDEFGHIJKLMNOPRSTW';

function LobbyContent() {
  const params = useParams<{ code: string }>();
  const router = useRouter();
  const roomCode = (params.code || '').toUpperCase();

  const { user, isLoaded } = useUser();

  const [room, setRoom] = useState<RoomData | null>(null);
  const [players, setPlayers] = useState<RoomPlayer[]>([]);
  const [seatId, setSeatId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);
  const [isStarting, setIsStarting] = useState(false);

  const isLeavingRef = useRef(false);

  const MAX_PLAYERS = 6;
  const isHost = Boolean(isLoaded && user && room && room.host_id === user.id);

  // Fetch initial room, seat ID, and players asynchronously
  const fetchLobbyState = useCallback(async () => {
    const savedSeat =
      typeof window !== 'undefined'
        ? sessionStorage.getItem(`speedilist_seat_${roomCode}`)
        : null;

    const { data: roomData, error: roomErr } = await supabase
      .from('rooms')
      .select('*')
      .eq('room_code', roomCode)
      .maybeSingle();

    if (roomErr || !roomData) {
      setError('Lobby not found or has ended.');
      setLoading(false);
      return;
    }

    const { data: playerList } = await supabase
      .from('room_players')
      .select('*')
      .eq('room_id', roomData.id)
      .order('joined_at', { ascending: true });

    setSeatId(savedSeat);
    setRoom(roomData as RoomData);
    setPlayers((playerList as RoomPlayer[]) || []);
    setLoading(false);
  }, [roomCode]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) {
        void fetchLobbyState();
      }
    });
    return () => {
      active = false;
    };
  }, [fetchLobbyState]);

  // Subscribe to Realtime updates for Room Settings, Deletion & Player Roster
  useEffect(() => {
    if (!room?.id) return;

    const channel = supabase
      .channel(`lobby_${room.id}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'rooms',
          filter: `id=eq.${room.id}`,
        },
        (payload) => {
          setRoom(payload.new as RoomData);
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'rooms',
          filter: `id=eq.${room.id}`,
        },
        () => {
          sessionStorage.removeItem(`speedilist_seat_${roomCode}`);
          router.push('/');
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'room_players',
          filter: `room_id=eq.${room.id}`,
        },
        async () => {
          const { data: updatedPlayers } = await supabase
            .from('room_players')
            .select('*')
            .eq('room_id', room.id)
            .order('joined_at', { ascending: true });

          const list = (updatedPlayers as RoomPlayer[]) || [];
          setPlayers(list);

          const localSeat = sessionStorage.getItem(`speedilist_seat_${roomCode}`);
          if (
            localSeat &&
            !isLeavingRef.current &&
            !list.some((p) => p.id === localSeat)
          ) {
            sessionStorage.removeItem(`speedilist_seat_${roomCode}`);
            router.push('/');
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [room?.id, roomCode, router]);

  // Host Action: Update Game Mode, Rounds, or Mode-Specific Rules
  const updateRoomSetting = async (
    updates: Partial<
      Pick<
        RoomData,
        'game_mode' | 'max_rounds' | 'caller_mode' | 'shuffle_prompts'
      >
    >
  ) => {
    if (!isHost || !room) return;
    setRoom((prev) => (prev ? { ...prev, ...updates } : prev));
    await supabase.from('rooms').update(updates).eq('id', room.id);
  };

  // Host Action: Kick a Player
  const handleKickPlayer = async (playerId: string) => {
    if (!isHost) return;
    await supabase.from('room_players').delete().eq('id', playerId);
  };

  // Player / Host Action: Leave Lobby (promotes next signed-in player if host leaves)
  const handleLeaveLobby = async () => {
    isLeavingRef.current = true;
    if (room && seatId) {
      await leaveLobbyWithHostTransfer(
        room.id,
        roomCode,
        seatId,
        user?.id ?? null,
        room.host_id
      );
    }
    router.push('/');
  };

  // Host Action: Start Game
  const handleStartGame = async () => {
    if (!isHost || !room || players.length < 2) return;
    setIsStarting(true);

    const rolledLetter =
      room.game_mode === 'scattergories' && room.caller_mode === 'automated'
        ? SCATTERGORIES_LETTERS.charAt(
            Math.floor(Math.random() * SCATTERGORIES_LETTERS.length)
          )
        : null;

    const roundDurationSeconds = room.game_mode === 'scattergories' ? 120 : 60;
    const endsAt = new Date(
      Date.now() + roundDurationSeconds * 1000
    ).toISOString();

    const { error: startErr } = await supabase
      .from('rooms')
      .update({
        status: 'PLAYING',
        current_letter: rolledLetter,
        ends_at: endsAt,
      })
      .eq('id', room.id);

    if (startErr) {
      console.error('Failed to start game:', startErr.message);
      setIsStarting(false);
    }
  };

  const copyToClipboard = async (type: 'code' | 'link') => {
    const text =
      type === 'code'
        ? roomCode
        : `${window.location.origin}/?join=${roomCode}`;
    await navigator.clipboard.writeText(text);
    setCopiedType(type);
    setTimeout(() => setCopiedType(null), 2000);
  };

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-zinc-950 text-zinc-400">
        Loading lobby...
      </main>
    );
  }

  if (error || !room) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-zinc-950 p-6 text-white">
        <p className="text-lg font-semibold text-red-400">{error}</p>
        <button
          onClick={() => router.push('/')}
          className="rounded-xl bg-amber-400 px-6 py-2.5 font-bold text-zinc-950"
        >
          Back to Home
        </button>
      </main>
    );
  }

  // Active Match View Placeholder (next step to build!)
  if (room.status !== 'LOBBY') {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-zinc-950 p-6 text-white">
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-8 text-center">
          <p className="text-xs font-bold uppercase tracking-widest text-amber-400">
            {room.game_mode === 'scattergories'
              ? 'Scattergories Mode'
              : 'Competitive Listing Mode'}
          </p>
          <h1 className="mt-2 text-3xl font-black">Game Started!</h1>
          {room.current_letter && (
            <p className="mt-4 text-lg text-zinc-300">
              Starting Letter:{' '}
              <span className="font-mono text-2xl font-black text-amber-400">
                {room.current_letter}
              </span>
            </p>
          )}
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-zinc-950 px-4 py-8 text-white">
      <div className="mx-auto flex max-w-4xl flex-col gap-6">
        {/* Top Bar */}
        <header className="flex items-center justify-between">
          <span className="text-xl font-black tracking-tight text-amber-400">
            SPEEDILIST
          </span>
          <button
            onClick={handleLeaveLobby}
            className="rounded-lg border border-zinc-800 bg-zinc-900 px-3.5 py-1.5 text-xs font-semibold text-zinc-400 transition hover:border-red-500/50 hover:text-red-400"
          >
            Leave Lobby
          </button>
        </header>

        {/* Room PIN & Invite Link Banner */}
        <section className="flex flex-col items-center justify-between gap-4 rounded-2xl border border-zinc-800 bg-zinc-900 p-6 sm:flex-row">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Room PIN
            </p>
            <p className="mt-1 font-mono text-4xl font-black tracking-widest text-amber-400">
              {room.room_code}
            </p>
          </div>

          <div className="flex w-full gap-2.5 sm:w-auto">
            <button
              onClick={() => copyToClipboard('code')}
              className="flex-1 rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-2.5 text-sm font-bold text-white transition hover:border-amber-400 sm:flex-initial"
            >
              {copiedType === 'code' ? 'Copied PIN!' : 'Copy PIN'}
            </button>
            <button
              onClick={() => copyToClipboard('link')}
              className="flex-1 rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-bold text-zinc-950 transition hover:bg-amber-300 sm:flex-initial"
            >
              {copiedType === 'link' ? 'Link Copied!' : 'Copy Invite Link'}
            </button>
          </div>
        </section>

        {/* Main 2-Column Lobby Grid */}
        <div className="grid gap-6 md:grid-cols-5">
          {/* Left Column: Game Mode & Rules (3 cols) */}
          <section className="flex flex-col justify-between gap-6 rounded-2xl border border-zinc-800 bg-zinc-900 p-6 md:col-span-3">
            <div>
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-lg font-bold">Game Mode</h2>
                {!isHost && (
                  <span className="rounded-full bg-zinc-800 px-2.5 py-0.5 text-xs text-zinc-400">
                    Host Controls
                  </span>
                )}
              </div>

              <div className="grid gap-3">
                {/* Scattergories Card */}
                <button
                  type="button"
                  disabled={!isHost}
                  onClick={() =>
                    updateRoomSetting({ game_mode: 'scattergories' })
                  }
                  className={`rounded-xl border p-4 text-left transition ${
                    room.game_mode === 'scattergories'
                      ? 'border-amber-400 bg-amber-400/10'
                      : 'border-zinc-800 bg-zinc-950 hover:border-zinc-700'
                  } ${!isHost ? 'cursor-default' : ''}`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white">
                      Scattergories Mode
                    </span>
                    {room.game_mode === 'scattergories' && (
                      <span className="rounded-md bg-amber-400 px-2 py-0.5 text-xs font-extrabold text-zinc-950">
                        SELECTED
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                    Roll a letter and race the clock across categories. Score
                    points only for unique answers nobody else wrote.
                  </p>
                </button>

                {/* Competitive Listing Card */}
                <button
                  type="button"
                  disabled={!isHost}
                  onClick={() =>
                    updateRoomSetting({ game_mode: 'competitive_listing' })
                  }
                  className={`rounded-xl border p-4 text-left transition ${
                    room.game_mode === 'competitive_listing'
                      ? 'border-amber-400 bg-amber-400/10'
                      : 'border-zinc-800 bg-zinc-950 hover:border-zinc-700'
                  } ${!isHost ? 'cursor-default' : ''}`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white">
                      Competitive Listing Mode
                    </span>
                    {room.game_mode === 'competitive_listing' && (
                      <span className="rounded-md bg-amber-400 px-2 py-0.5 text-xs font-extrabold text-zinc-950">
                        SELECTED
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                    Fast warm-up sprint: list as many valid items as possible
                    for a single prompt before time runs out.
                  </p>
                </button>
              </div>


              {/* Mode-Specific Rule Control */}
              {room.game_mode === 'scattergories' ? (
                <div className="mt-5">
                  <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    Letter Caller
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={!isHost}
                      onClick={() =>
                        updateRoomSetting({ caller_mode: 'automated' })
                      }
                      className={`rounded-xl border px-3 py-2.5 text-left transition ${
                        room.caller_mode === 'automated'
                          ? 'border-amber-400 bg-amber-400/15 text-white'
                          : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700'
                      } ${!isHost ? 'cursor-default' : ''}`}
                    >
                      <p className="text-xs font-bold">Automated</p>
                      <p className="mt-0.5 text-[11px] text-zinc-400">
                        System rolls each round
                      </p>
                    </button>

                    <button
                      type="button"
                      disabled={!isHost}
                      onClick={() =>
                        updateRoomSetting({ caller_mode: 'revolving' })
                      }
                      className={`rounded-xl border px-3 py-2.5 text-left transition ${
                        room.caller_mode === 'revolving'
                          ? 'border-amber-400 bg-amber-400/15 text-white'
                          : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700'
                      } ${!isHost ? 'cursor-default' : ''}`}
                    >
                      <p className="text-xs font-bold">Revolving</p>
                      <p className="mt-0.5 text-[11px] text-zinc-400">
                        Players take turns calling
                      </p>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-5">
                  <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    Prompt Order
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={!isHost}
                      onClick={() =>
                        updateRoomSetting({ shuffle_prompts: true })
                      }
                      className={`rounded-xl border px-3 py-2.5 text-left transition ${
                        room.shuffle_prompts
                          ? 'border-amber-400 bg-amber-400/15 text-white'
                          : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700'
                      } ${!isHost ? 'cursor-default' : ''}`}
                    >
                      <p className="text-xs font-bold">Shuffled</p>
                      <p className="mt-0.5 text-[11px] text-zinc-400">
                        Randomize prompt deck
                      </p>
                    </button>

                    <button
                      type="button"
                      disabled={!isHost}
                      onClick={() =>
                        updateRoomSetting({ shuffle_prompts: false })
                      }
                      className={`rounded-xl border px-3 py-2.5 text-left transition ${
                        !room.shuffle_prompts
                          ? 'border-amber-400 bg-amber-400/15 text-white'
                          : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700'
                      } ${!isHost ? 'cursor-default' : ''}`}
                    >
                      <p className="text-xs font-bold">In Order</p>
                      <p className="mt-0.5 text-[11px] text-zinc-400">
                        Play prompts sequentially
                      </p>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Start Game CTA (Host) or Waiting Banner (Players) */}
            <div className="pt-2">
              {isHost ? (
                <button
                  type="button"
                  disabled={players.length < 2 || isStarting}
                  onClick={handleStartGame}
                  className="w-full rounded-xl bg-amber-400 py-3.5 text-base font-extrabold text-zinc-950 transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {players.length < 2
                    ? 'Waiting for at least 2 players...'
                    : isStarting
                    ? 'Starting Match...'
                    : 'Start Game'}
                </button>
              ) : (
                <div className="rounded-xl border border-zinc-800 bg-zinc-950 py-3.5 text-center text-sm font-medium text-zinc-400">
                  Waiting for the host to start the game...
                </div>
              )}
            </div>
          </section>

          {/* Right Column: Live Joining Players (2 cols) */}
          <section className="flex flex-col rounded-2xl border border-zinc-800 bg-zinc-900 p-6 md:col-span-2">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold">Players</h2>
              <span className="rounded-full bg-zinc-800 px-3 py-1 font-mono text-xs font-bold text-amber-400">
                {players.length} / {MAX_PLAYERS}
              </span>
            </div>

            <ul className="flex flex-col gap-2.5">
              {players.map((player) => {
                const isRoomHost = player.profile_id === room.host_id;
                const isGuest = !player.profile_id;
                const isYou = player.id === seatId;

                return (
                  <li
                    key={player.id}
                    className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-2.5 overflow-hidden">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-zinc-800 text-xs font-bold uppercase text-amber-400">
                        {player.display_name.slice(0, 2)}
                      </div>
                      <div className="truncate">
                        <p className="truncate text-sm font-semibold text-white">
                          {player.display_name}{' '}
                          {isYou && (
                            <span className="text-xs font-normal text-zinc-500">
                              (You)
                            </span>
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {isRoomHost && (
                        <span className="rounded bg-amber-400/20 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-400">
                          Host
                        </span>
                      )}
                      {isGuest && (
                        <span className="rounded bg-zinc-800 px-2 py-0.5 text-[10px] font-semibold uppercase text-zinc-400">
                          Guest
                        </span>
                      )}
                      {isHost && !isRoomHost && (
                        <button
                          type="button"
                          onClick={() => handleKickPlayer(player.id)}
                          title="Remove player"
                          className="rounded px-1.5 py-0.5 text-xs text-zinc-500 transition hover:bg-red-500/10 hover:text-red-400"
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      </div>
    </main>
  );
}

export default function LobbyPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-zinc-950 text-zinc-400">
          Loading lobby...
        </main>
      }
    >
      <LobbyContent />
    </Suspense>
  );
}