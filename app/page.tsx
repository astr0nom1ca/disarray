'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  SignInButton,
  SignUpButton,
  Show,
  UserButton,
  useClerk,
  useUser,
} from '@clerk/nextjs';
import { syncUserToSupabase } from '@/lib/syncUser';
import { createLobby, joinLobby } from '@/lib/lobby';

function LobbyEntryContent() {
  const { user, isLoaded, isSignedIn } = useUser();
  const { openSignIn } = useClerk();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [roomCode, setRoomCode] = useState('');
  const [guestName, setGuestName] = useState('');
  const [isSynced, setIsSynced] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Pre-fill PIN if opened via invite link (?join=ABCDEF)
  useEffect(() => {
    const inviteCode = searchParams.get('join');
    if (inviteCode) {
      setRoomCode(inviteCode.trim().toUpperCase().slice(0, 6));
    }
  }, [searchParams]);

  // Sync Clerk user to Supabase profiles table
  useEffect(() => {
    if (isLoaded && user && !isSynced) {
      syncUserToSupabase({
        id: user.id,
        fullName: user.fullName,
        firstName: user.firstName,
        username: user.username,
        imageUrl: user.imageUrl,
      }).then(() => setIsSynced(true));
    }
  }, [isLoaded, user, isSynced]);

  const handleCreateLobby = async () => {
    setError(null);

    if (!isSignedIn || !user) {
      openSignIn();
      return;
    }

    try {
      setIsSubmitting(true);
      const displayName =
        user.username || user.firstName || user.fullName || 'Host';
      const { roomCode: newCode } = await createLobby({
        profileId: user.id,
        displayName,
      });
      router.push(`/room/${newCode}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create lobby.');
      setIsSubmitting(false);
    }
  };

  const handleJoinLobby = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanCode = roomCode.trim().toUpperCase();
    if (cleanCode.length < 6) return;

    try {
      setIsSubmitting(true);
      const identity =
        isSignedIn && user
          ? {
              profileId: user.id,
              displayName:
                user.username || user.firstName || user.fullName || 'Player',
            }
          : {
              profileId: null,
              displayName: guestName.trim() || 'Guest Player',
            };

      const { roomCode: joinedCode } = await joinLobby(cleanCode, identity);
      router.push(`/room/${joinedCode}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to join lobby.');
      setIsSubmitting(false);
    }
  };

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-zinc-950 p-6 text-white">
      {/* Top Bar */}
      <header className="fixed top-0 flex w-full max-w-4xl items-center justify-between p-6">
        <span className="text-xl font-black tracking-tight text-amber-400">
          SPEEDILIST
        </span>

        <div>
          <Show when="signed-out">
            <SignInButton mode="modal">
              <button className="rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-2 text-sm font-semibold text-zinc-200 transition hover:border-amber-400 hover:text-white">
                Sign In
              </button>
            </SignInButton>
          </Show>

          <Show when="signed-in">
            <UserButton />
          </Show>
        </div>
      </header>

      {/* Main Lobby Card */}
      <div className="flex w-full max-w-md flex-col items-center">
        <div className="mb-6 text-center">
          <h1 className="text-4xl font-extrabold tracking-tight">
            Think Fast. Score Big.
          </h1>
          <p className="mt-2 text-sm text-zinc-400">
            Join a friend&apos;s room as a guest with a PIN, or sign in to host
            your own lobby.
          </p>
        </div>

        <div className="flex w-full flex-col gap-5 rounded-2xl border border-zinc-800 bg-zinc-900 p-8 shadow-xl">
          {error && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-center text-xs font-medium text-red-400">
              {error}
            </div>
          )}

          {/* Guest Nickname Input */}
          <Show when="signed-out">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Guest Nickname (For Joining)
              </label>
              <input
                type="text"
                maxLength={20}
                placeholder="Enter a nickname..."
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-amber-400 focus:outline-none"
              />
            </div>
          </Show>

          {/* Signed-in Status */}
          <Show when="signed-in">
            <div className="text-center">
              <p className="text-sm text-zinc-400">
                Signed in as{' '}
                <span className="font-bold text-white">
                  {user?.username || user?.firstName || 'Player'}
                </span>
              </p>
            </div>
          </Show>

          {/* Primary Action: Create a Lobby */}
          <button
            type="button"
            disabled={isSubmitting}
            onClick={handleCreateLobby}
            className="w-full rounded-xl bg-amber-400 py-3.5 text-base font-bold text-zinc-950 transition hover:bg-amber-300 disabled:opacity-50"
          >
            {isSignedIn ? 'Create a Lobby' : 'Sign In to Create a Lobby'}
          </button>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-zinc-800" />
            <span className="mx-3 text-xs uppercase text-zinc-500">
              or join with pin
            </span>
            <div className="flex-grow border-t border-zinc-800" />
          </div>

          {/* Join Action */}
          <form onSubmit={handleJoinLobby} className="flex gap-2">
            <input
              type="text"
              maxLength={6}
              placeholder="ROOM PIN"
              value={roomCode}
              onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-3 text-center font-mono text-lg font-bold uppercase tracking-widest text-white placeholder:text-zinc-600 focus:border-amber-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={roomCode.trim().length < 6 || isSubmitting}
              className="rounded-xl bg-zinc-800 px-6 py-3 font-bold text-white transition hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Join
            </button>
          </form>
        </div>

        {/* Sign-Up Informer Under the Box */}
        <Show when="signed-out">
          <div className="mt-5 text-center text-xs leading-relaxed text-zinc-400">
            <p>
              Guests can join any lobby immediately, or{' '}
              <SignUpButton mode="modal">
                <button
                  type="button"
                  className="font-semibold text-amber-400 underline-offset-2 hover:underline"
                >
                  sign up
                </button>
              </SignUpButton>{' '}
              to track your career stats, customize your profile, and host
              lobbies.
            </p>
          </div>
        </Show>
      </div>
    </main>
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-zinc-950 text-zinc-400">
          Loading...
        </main>
      }
    >
      <LobbyEntryContent />
    </Suspense>
  );
}