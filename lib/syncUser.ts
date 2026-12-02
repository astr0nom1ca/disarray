import { supabase } from './supabase';

export interface SyncableUser {
  id: string;
  fullName?: string | null;
  firstName?: string | null;
  username?: string | null;
  imageUrl: string;
}

export async function syncUserToSupabase(user: SyncableUser) {
  const displayName =
    user.username?.trim() ||
    user.fullName?.trim() ||
    user.firstName?.trim() ||
    'Anonymous Player';

  const { data: existing, error: selectError } = await supabase
    .from('profiles')
    .select('id')
    .eq('id', user.id)
    .maybeSingle();

  if (selectError) {
    console.error('Failed to check profile in Supabase:', selectError.message);
    return { ok: false, error: selectError };
  }

  if (existing) {
    return { ok: true, created: false };
  }

  const { error: insertError } = await supabase
    .from('profiles')
    .upsert(
      {
        id: user.id,
        display_name: displayName,
        avatar_url: user.imageUrl,
      },
      { onConflict: 'id', ignoreDuplicates: true }
    );

  if (insertError) {
    console.error('Failed to insert profile into Supabase:', insertError.message);
    return { ok: false, error: insertError };
  }

  return { ok: true, created: true };
}