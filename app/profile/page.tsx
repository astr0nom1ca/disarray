'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useUser, UserButton } from '@clerk/nextjs';
import { supabase } from '@/lib/supabase';

interface ProfileRecord {
  id: string;
  display_name: string;
  avatar_url: string | null;
  games_played: number;
  games_won: number;
  average_finishing_position: number;
}

export default function ProfilePage() {
  const { user, isLoaded, isSignedIn } = useUser();

  const [profile, setProfile] = useState<ProfileRecord | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoaded) return;
    if (!isSignedIn || !user) {
      setLoading(false);
      return;
    }

    supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (data) {
          setProfile(data as ProfileRecord);
          setDisplayName(data.display_name);
        }
        setLoading(false);
      });
  }, [isLoaded, isSignedIn, user]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || displayName.trim().length < 2) return;

    setSaving(true);
    setStatusMsg(null);

    const { error } = await supabase
      .from('profiles')
      .update({
        display_name: displayName.trim(),
        has_custom_name: true,
      })
      .eq('id', user.id);

    setSaving(false);

    if (error) {
      setStatusMsg(`Error: ${error.message}`);
    } else {
      setProfile((prev) =>
        prev ? { ...prev, display_name: displayName.trim() } : prev
      );
      setStatusMsg('Profile updated!');
      setTimeout(() => setStatusMsg(null), 2500);
    }
  };

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-zinc-950 text-zinc-400">
        Loading profile...
      </main>
    );
  }

  if (!isSignedIn || !profile) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-zinc-950 p-6 text-white">
        <p className="text-zinc-400">Sign in to view your player profile.</p>
        <Link
          href="/"
          className="rounded-xl bg-amber-400 px-6 py-2.5 font-bold text-zinc-950"
        >
          Back to Home
        </Link>
      </main>
    );
  }

  const winRate =
    profile.games_played > 0
      ? Math.round((profile.games_won / profile.games_played) * 100)
      : 0;

  return (
    <main className="min-h-screen bg-zinc-950 px-4 py-8 text-white">
      <div className="mx-auto flex max-w-2xl flex-col gap-6">
        {/* Top Bar */}
        <header className="flex items-center justify-between">
          <Link
            href="/"
            className="text-xl font-black tracking-tight text-amber-400"
          >
            SPEEDILIST
          </Link>
          <div className="flex items-center gap-4">
            <Link
              href="/"
              className="text-xs font-semibold text-zinc-400 transition hover:text-white"
            >
              ← Back to Lobby
            </Link>
            <UserButton />
          </div>
        </header>

        {/* Identity Card */}
        <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-6">
          <h1 className="text-xl font-extrabold">Player Profile</h1>
          <p className="mt-1 text-xs text-zinc-400">
            Customize your in-game handle shown when hosting or joining rooms.
          </p>

          <form onSubmit={handleSaveProfile} className="mt-5 flex flex-col gap-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Display Name
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={20}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-2.5 text-sm font-semibold text-white focus:border-amber-400 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={saving || displayName.trim().length < 2}
                  className="rounded-xl bg-amber-400 px-6 py-2.5 text-sm font-extrabold text-zinc-950 transition hover:bg-amber-300 disabled:opacity-40"
                >
                  {saving ? 'Saving...' : 'Save'}
                </button>
              </div>
              {statusMsg && (
                <p className="mt-2 text-xs font-medium text-amber-400">
                  {statusMsg}
                </p>
              )}
            </div>
          </form>
        </section>

        {/* Career Stats Grid */}
        <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-6">
          <h2 className="text-lg font-bold">Career Stats</h2>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4">
              <p className="text-xs text-zinc-400">Games Played</p>
              <p className="mt-1 font-mono text-2xl font-black text-white">
                {profile.games_played}
              </p>
            </div>
            <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4">
              <p className="text-xs text-zinc-400">Wins</p>
              <p className="mt-1 font-mono text-2xl font-black text-amber-400">
                {profile.games_won}
              </p>
            </div>
            <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4">
              <p className="text-xs text-zinc-400">Win Rate</p>
              <p className="mt-1 font-mono text-2xl font-black text-white">
                {winRate}%
              </p>
            </div>
            <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4">
              <p className="text-xs text-zinc-400">Avg. Finish</p>
              <p className="mt-1 font-mono text-2xl font-black text-white">
                {profile.games_played > 0
                  ? `#${profile.average_finishing_position}`
                  : '—'}
              </p>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}