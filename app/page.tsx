'use client';

import { useEffect, useState } from 'react';
import {
  SignInButton,
  Show,
  UserButton,
  useUser,
} from '@clerk/nextjs';
import { syncUserToSupabase } from '@/lib/syncUser';

export default function HomePage() {
  const { user, isLoaded } = useUser();
  const [roomCode, setRoomCode] = useState('');
  const [isSynced, setIsSynced] = useState(false);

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

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-zinc-950 p-6 text-white">
      <header className="fixed top-0 flex w-full max-w-4xl items-center justify-between p-6">
        <span className="text-xl font-black tracking-tight text-amber-400">
          SCATTERGORIES
        </span>
        <Show when="signed-in">
          <UserButton />
        </Show>
      </header>

      <Show when="signed-out">
        <div className="flex max-w-md flex-col items-center text-center">
          <h1 className="mb-3 text-4xl font-extrabold tracking-tight">
            Think Fast. Score Big.
          </h1>
          <p className="mb-8 text-zinc-400">
            Sign in to host a lobby, join friends with a room code, and track
            your career stats.
          </p>
          <SignInButton mode="modal">
            <button className="rounded-xl bg-amber-400 px-8 py-3.5 text-base font-bold text-zinc-950 transition hover:bg-amber-300">
              Sign In to Play
            </button>
          </SignInButton>
        </div>
      </Show>

      <Show when="signed-in">
        <div className="flex w-full max-w-md flex-col gap-6 rounded-2xl border border-zinc-800 bg-zinc-900 p-8 shadow-xl">
          {/* Your Create / Join Game UI goes here */}
        </div>
      </Show>
    </main>
  );
}