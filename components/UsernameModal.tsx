'use client';

import { useState } from 'react';
import { supabase } from '@/lib/supabase';

interface UsernameModalProps {
  userId: string;
  initialName: string;
  onSaved: (newName: string) => void;
  onClose: () => void;
}

export function UsernameModal({
  userId,
  initialName,
  onSaved,
  onClose,
}: UsernameModalProps) {
  const [name, setName] = useState(
    initialName.startsWith('Player_') ? '' : initialName
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();

    if (trimmed.length < 2 || trimmed.length > 20) {
      setError('Display name must be between 2 and 20 characters.');
      return;
    }

    setSaving(true);
    setError(null);

    const { error: updateError } = await supabase
      .from('profiles')
      .update({
        display_name: trimmed,
        has_custom_name: true,
      })
      .eq('id', userId);

    setSaving(false);

    if (updateError) {
      setError(updateError.message);
      return;
    }

    onSaved(trimmed);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-sm rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl">
        <span className="rounded-md bg-amber-400/15 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-400">
          Welcome to Speedilist
        </span>
        <h2 className="mt-3 text-xl font-extrabold text-white">
          Choose Your Player Name
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-zinc-400">
          This is how friends will see you in lobbies and on leaderboards. You
          can change it anytime in your profile.
        </p>

        <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-4">
          <div>
            <input
              type="text"
              maxLength={20}
              autoFocus
              placeholder="e.g., LagosLegend"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-3 text-sm font-semibold text-white placeholder:text-zinc-600 focus:border-amber-400 focus:outline-none"
            />
            {error && <p className="mt-1.5 text-xs text-red-400">{error}</p>}
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 py-2.5 text-xs font-semibold text-zinc-400 transition hover:text-white"
            >
              Skip for now
            </button>
            <button
              type="submit"
              disabled={saving || name.trim().length < 2}
              className="flex-1 rounded-xl bg-amber-400 py-2.5 text-xs font-extrabold text-zinc-950 transition hover:bg-amber-300 disabled:opacity-40"
            >
              {saving ? 'Saving...' : 'Save Name'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}