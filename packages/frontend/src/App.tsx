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
    <div className="signin-bg min-h-screen flex flex-col items-center px-4 pt-[12vh] sm:pt-[18vh]">
      {/* Radial glow behind form */}
      <div className="pointer-events-none fixed inset-0 flex items-start justify-center pt-[20vh]">
        <div className="w-[480px] h-[480px] rounded-full bg-gold/[0.04] blur-[100px]" />
      </div>

      <div className="relative z-10 mb-6 text-center">
        <h1 className="text-5xl font-display font-bold text-white mb-3 tracking-tight">
          <span className="text-gold">Poker</span> Coach
        </h1>
        <p className="text-lg text-[#b0b8c1]">
          Master Texas Hold'em with gamified lessons
        </p>
      </div>

      <div className="relative z-10 w-full max-w-[420px]">
        <SignIn
          appearance={{
            elements: {
              rootBox: 'mx-auto',
              card: 'bg-background-secondary border border-border shadow-xl !rounded-2xl overflow-hidden',
              headerTitle: 'text-white',
              headerSubtitle: 'text-muted-foreground',
              socialButtonsBlockButton:
                'bg-background-tertiary border-border hover:bg-felt text-white',
              formFieldLabel: 'text-[#9ca3af] text-xs uppercase tracking-wider font-medium',
              formFieldInput:
                'bg-background-tertiary border-border text-white !rounded-xl focus:border-gold/50 focus:ring-1 focus:ring-gold/30',
              formButtonPrimary:
                'bg-gradient-to-b from-gold to-gold-dark text-black font-semibold !rounded-xl shadow-md shadow-gold/20 hover:from-gold-light hover:to-gold hover:shadow-lg hover:shadow-gold/30 !text-sm',
              footerActionLink: 'text-gold hover:text-gold-light',
              footer: 'bg-transparent border-t-0 !pt-2',
              footerAction: '!border-t-0',
              identityPreviewText: 'text-white',
              identityPreviewEditButton: 'text-gold',
              dividerLine: 'bg-border',
              dividerText: 'text-muted-foreground',
            },
          }}
          routing="hash"
        />
      </div>
    </div>
  );
}

function PlayerSession() {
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
