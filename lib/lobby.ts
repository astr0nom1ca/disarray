import { supabase } from './supabase';

// Excludes confusing characters (0, O, 1, I) for easy reading over voice/chat
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRoomCode(length = 6): string {
  let code = '';
  for (let i = 0; i < length; i++) {
    code += CODE_CHARS.charAt(Math.floor(Math.random() * CODE_CHARS.length));
  }
  return code;
}

export interface PlayerIdentity {
  profileId: string | null; // Clerk user ID or null for guests
  displayName: string;
}

/**
 * Creates a new room in Supabase and seats the host in `room_players`.
 */
export async function createLobby(host: {
  profileId: string;
  displayName: string;
}) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const roomCode = generateRoomCode(6);

    const { data: room, error: roomError } = await supabase
      .from('rooms')
      .insert({
        room_code: roomCode,
        host_id: host.profileId,
        status: 'LOBBY',
        game_mode: 'scattergories',
        caller_mode: 'automated',
        shuffle_prompts: true,
        max_rounds: 3,
      })
      .select()
      .single();

    if (roomError) {
      if (roomError.code === '23505') continue;
      throw new Error(roomError.message);
    }

    const { data: seat, error: seatError } = await supabase
      .from('room_players')
      .insert({
        room_id: room.id,
        profile_id: host.profileId,
        display_name: host.displayName,
        is_caller: true,
      })
      .select()
      .single();

    if (seatError) throw new Error(seatError.message);

    if (typeof window !== 'undefined') {
      sessionStorage.setItem(`speedilist_seat_${roomCode}`, seat.id);
    }

    return { roomCode: room.room_code, seatId: seat.id };
  }

  throw new Error('Could not generate a unique room code. Please try again.');
}

/**
 * Joins an existing room by 6-character code, reusing an existing seat if present.
 */
export async function joinLobby(
  rawCode: string,
  player: PlayerIdentity,
  maxPlayers = 6
) {
  const roomCode = rawCode.trim().toUpperCase();

  // 1. Find the room
  const { data: room, error: roomError } = await supabase
    .from('rooms')
    .select('id, room_code, status')
    .eq('room_code', roomCode)
    .maybeSingle();

  if (roomError) throw new Error(roomError.message);
  if (!room) throw new Error('Room not found. Check the PIN and try again.');
  if (room.status !== 'LOBBY') {
    throw new Error('This game has already started.');
  }

  // 2. Check if this browser tab already has a seat in this room
  if (typeof window !== 'undefined') {
    const existingSeatId = sessionStorage.getItem(`speedilist_seat_${roomCode}`);
    if (existingSeatId) {
      const { data: existingSeat } = await supabase
        .from('room_players')
        .select('id')
        .eq('id', existingSeatId)
        .eq('room_id', room.id)
        .maybeSingle();

      if (existingSeat) {
        return { roomCode, seatId: existingSeat.id };
      }
    }
  }

  // 3. Check if signed-in user is already seated in this room
  if (player.profileId) {
    const { data: userSeat } = await supabase
      .from('room_players')
      .select('id')
      .eq('room_id', room.id)
      .eq('profile_id', player.profileId)
      .maybeSingle();

    if (userSeat) {
      if (typeof window !== 'undefined') {
        sessionStorage.setItem(`speedilist_seat_${roomCode}`, userSeat.id);
      }
      return { roomCode, seatId: userSeat.id };
    }
  }

  // 4. Enforce room capacity cap (default 6 for Free tier)
  const { count, error: countError } = await supabase
    .from('room_players')
    .select('*', { count: 'exact', head: true })
    .eq('room_id', room.id);

  if (countError) throw new Error(countError.message);
  if ((count ?? 0) >= maxPlayers) {
    throw new Error(`This lobby is full (${maxPlayers}/${maxPlayers} players).`);
  }

  // 5. Insert new seat
  const { data: newSeat, error: insertError } = await supabase
    .from('room_players')
    .insert({
      room_id: room.id,
      profile_id: player.profileId,
      display_name: player.displayName,
    })
    .select()
    .single();

  if (insertError) throw new Error(insertError.message);

  if (typeof window !== 'undefined') {
    sessionStorage.setItem(`speedilist_seat_${roomCode}`, newSeat.id);
  }

  return { roomCode, seatId: newSeat.id };
}

/**
 * Removes a leaving player and auto-promotes the next signed-in player if the host left.
 */
export async function leaveLobbyWithHostTransfer(
  roomId: string,
  roomCode: string,
  seatId: string,
  currentUserId: string | null,
  currentHostId: string
) {
  await supabase.from('room_players').delete().eq('id', seatId);

  if (typeof window !== 'undefined') {
    sessionStorage.removeItem(`speedilist_seat_${roomCode}`);
  }

  if (currentUserId && currentUserId === currentHostId) {
    const { data: remainingSignedIn } = await supabase
      .from('room_players')
      .select('profile_id')
      .eq('room_id', roomId)
      .not('profile_id', 'is', null)
      .order('joined_at', { ascending: true })
      .limit(1)
      .maybeSingle();

    if (remainingSignedIn?.profile_id) {
      await supabase
        .from('rooms')
        .update({ host_id: remainingSignedIn.profile_id })
        .eq('id', roomId);
    } else {
      await supabase.from('rooms').delete().eq('id', roomId);
    }
  }
}