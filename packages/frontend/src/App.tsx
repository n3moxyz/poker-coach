import React, { Suspense, useEffect, useRef } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import {
  SignedIn,
  SignedOut,
  SignIn,
  useAuth,
  useUser,
} from '@clerk/clerk-react';
import { useSyncUser } from '@/hooks/useApi';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useGameStore } from '@/stores/gameStore';
import { Brand, CardFan } from '@/components/Brand';
import AppShell from '@/components/AppShell';
import Dashboard from '@/pages/Dashboard';
import ModuleList from '@/pages/ModuleList';
import ModuleDetail from '@/pages/ModuleDetail';
import Achievements from '@/pages/Achievements';
import Leaderboard from '@/pages/Leaderboard';
import PlacementTest from '@/pages/PlacementTest';

const PlayVsAI = React.lazy(() => import('@/pages/PlayVsAI'));
const PracticeSession = React.lazy(() => import('@/pages/PracticeSession'));
import GameHistory from '@/pages/GameHistory';
import RangeMatrix from '@/pages/RangeMatrix';

function AuthenticatedApp() {
  const { isSignedIn, isLoaded } = useAuth();
  const { user } = useUser();
  const location = useLocation();
  const syncUser = useSyncUser();
  const started = useRef(false);
  useEffect(() => {
    if (isLoaded && isSignedIn && user && !started.current) {
      started.current = true;
      syncUser.mutate();
    }
  }, [isLoaded, isSignedIn, user, syncUser.mutate]);

  if (syncUser.isError) {
    return (
      <main className="min-h-screen grid place-content-center text-center px-5">
        <h1 className="font-display text-2xl mb-3">We couldn’t load your progress</h1>
        <p className="text-muted-foreground mb-5">Check your connection and try again.</p>
        <button className="btn-primary" onClick={() => syncUser.mutate()}>Retry</button>
      </main>
    );
  }
  if (!syncUser.data) {
    return <div role="status" className="min-h-screen grid place-content-center text-gold">Loading your progress…</div>;
  }
  const shouldShowPlacementTest = syncUser.data.needsPlacementTest;

  // Redirect to placement test if needed (unless already there)
  if (shouldShowPlacementTest && location.pathname !== '/placement-test') {
    return <Navigate to="/placement-test" replace />;
  }

  // Placement test page renders without AppShell
  if (location.pathname === '/placement-test') {
    return (
      <Routes>
        <Route path="/placement-test" element={<PlacementTest />} />
      </Routes>
    );
  }

  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/modules" element={<ModuleList />} />
        <Route path="/modules/:slug" element={<ModuleDetail />} />
        <Route path="/practice/:slug" element={<Suspense fallback={<div className="flex items-center justify-center min-h-screen"><div className="w-8 h-8 border-2 border-gold border-t-transparent rounded-full animate-spin" /></div>}><PracticeSession key={location.key} playerId={syncUser.data.user.id} /></Suspense>} />
        <Route path="/achievements" element={<Achievements />} />
        <Route path="/play" element={<Suspense fallback={<div className="flex items-center justify-center min-h-screen"><div className="w-8 h-8 border-2 border-gold border-t-transparent rounded-full animate-spin" /></div>}><PlayVsAI /></Suspense>} />
        <Route path="/play/history" element={<GameHistory />} />
        <Route path="/ranges" element={<RangeMatrix />} />
        <Route path="/leaderboard" element={<Leaderboard />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  );
}

function SignInPage() {
  return (
    <main className="min-h-dvh max-w-5xl mx-auto grid items-center justify-items-center md:grid-cols-2 gap-5 sm:gap-10 px-4 py-5 sm:py-8 content-center">
      <section className="text-center md:text-left">
        <Brand />
        <CardFan className="hidden md:block w-56 my-7" />
        <h1 className="page-title mt-4">Learn Texas Hold’em</h1>
        <p className="page-subtitle max-w-sm">Compare hands, practice against the computer and review your decisions.</p>
      </section>
      <div className="min-w-0 w-full max-w-[400px]">
        <SignIn
          appearance={{
            variables: {
              colorBackground: '#111820', colorInputBackground: '#19252b',
              colorText: '#f4f7f6', colorInputText: '#f4f7f6',
              colorTextSecondary: '#b0bdbb', colorPrimary: '#f5c518',
              colorTextOnPrimaryBackground: '#0a0e12', colorDanger: '#fda4af',
              colorNeutral: '#e2ebe6', fontFamily: 'inherit', borderRadius: '0.65rem',
            },
            elements: {
              rootBox: 'mx-auto w-full', cardBox: 'w-full border border-border',
              socialButtonsBlockButton: 'bg-slate-50 hover:bg-white text-background min-h-11',
              socialButtonsBlockButtonText: 'text-background',
              formFieldInput: 'min-h-11 placeholder:text-slate-400',
              formButtonPrimary: 'min-h-11 font-semibold',
              footerAction: 'items-center', footerActionLink: 'inline-flex items-center text-gold hover:text-gold-light',
            },
          }}
          routing="hash"
        />
        <div className="mt-3 text-center text-sm text-muted-foreground">
          <p>Signed-in players can see your profile name and photo on the leaderboard.</p>
          <a href="/privacy.html" className="inline-flex items-center min-h-11 text-gold underline underline-offset-4">Privacy policy</a>
        </div>
      </div>
    </main>
  );
}

function PlayerSession() {
  useEffect(() => () => useGameStore.getState().resetGame(), []);
  const [client] = React.useState(() => new QueryClient({
    defaultOptions: { queries: { staleTime: 300000, retry: 1 } },
  }));
  return <QueryClientProvider client={client}><AuthenticatedApp /></QueryClientProvider>;
}

export default function App() {
  const { userId } = useAuth();
  return (
    <>
      <SignedOut>
        <SignInPage />
      </SignedOut>
      <SignedIn>
        <PlayerSession key={userId} />
      </SignedIn>
    </>
  );
}
