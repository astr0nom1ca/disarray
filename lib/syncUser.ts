import { supabase } from './supabase';

export interface SyncableUser {
  id: string;
  fullName?: string | null;
  firstName?: string | null;
  username?: string | null;
  imageUrl: string;
}

export async function syncUserToSupabase(user: SyncableUser) {
  const clerkName =
    user.username?.trim() ||
    user.firstName?.trim() ||
    user.fullName?.trim() ||
    null;

  const fallbackHandle = `Player_${Math.floor(1000 + Math.random() * 9000)}`;
  const displayName = clerkName || fallbackHandle;

  const { data: existing, error: selectError } = await supabase
    .from('profiles')
    .select('id, display_name, has_custom_name')
    .eq('id', user.id)
    .maybeSingle();

  if (selectError) {
    console.error('Failed to check profile in Supabase:', selectError.message);
    return { ok: false, profile: null };
  }

  if (existing) {
    return { ok: true, profile: existing };
  }

  const { data: created, error: insertError } = await supabase
    .from('profiles')
    .insert({
      id: user.id,
      display_name: displayName,
      avatar_url: user.imageUrl,
      has_custom_name: Boolean(clerkName),
    })
    .select('id, display_name, has_custom_name')
    .single();

  if (insertError) {
    console.error('Failed to insert profile into Supabase:', insertError.message);
    return { ok: false, profile: null };
  }

  return { ok: true, profile: created };
}