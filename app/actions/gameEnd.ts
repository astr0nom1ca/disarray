// app/actions/gameEnd.ts
import { createClient } from '@supabase/supabase-js';

// Server-side Supabase client (using service role key or authenticated user context)
const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function finalizeGameStats(finalStandings: { profileId: string; rank: number }[]) {
  const totalPlayers = finalStandings.length;

  for (const player of finalStandings) {
    const isWin = player.rank === 1;

    // Call the Postgres function for each player
    const { error } = await supabaseAdmin.rpc('record_player_game_stats', {
      p_profile_id: player.profileId,
      p_finishing_position: player.rank,
      p_is_win: isWin,
    });

    if (error) {
      console.error(`Failed to update stats for user ${player.profileId}:`, error);
    }
  }
}