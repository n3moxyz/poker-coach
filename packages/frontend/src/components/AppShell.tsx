import { ReactNode, useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { UserButton } from '@clerk/clerk-react';
import { Home, BookOpen, Trophy, Medal, Spade, History, Grid3x3, Ellipsis, X, Flame } from 'lucide-react';
import { cn, formatXp, getLevelProgress } from '@/lib/utils';
import { useProgress } from '@/hooks/useApi';
import { Brand } from './Brand';

const destinations = [
  { path: '/', icon: Home, label: 'Dashboard', short: 'Home' },
  { path: '/modules', icon: BookOpen, label: 'Modules', short: 'Learn' },
  { path: '/play', icon: Spade, label: 'Play', short: 'Play' },
  { path: '/ranges', icon: Grid3x3, label: 'Ranges', short: 'Ranges' },
  { path: '/play/history', icon: History, label: 'History' },
  { path: '/achievements', icon: Trophy, label: 'Achievements' },
  { path: '/leaderboard', icon: Medal, label: 'Leaderboard' },
];

export default function AppShell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const { data } = useProgress();
  const menu = useRef<HTMLDialogElement>(null);
  const main = useRef<HTMLElement>(null);
  const active = /^\/(practice|modules)\//.test(pathname) ? '/modules' : pathname;
  const secondary = destinations.slice(4);
  const stats = data?.stats;
  useEffect(() => {
    menu.current?.close();
    window.scrollTo({ top: 0, behavior: 'instant' });
    main.current?.focus({ preventScroll: true });
  }, [pathname]);

  function navLink(item: typeof destinations[number], compact = false) {
    return (
      <Link key={item.path} to={item.path} aria-label={compact ? item.short : item.label}
        aria-current={item.path === active ? 'page' : undefined}
        className={cn('nav-link', compact && 'nav-compact')}
        onClick={() => menu.current?.close()}>
        <item.icon size={20} aria-hidden />
        {compact ? item.short : item.label}
      </Link>
    );
  }

  return (
    <div className="min-h-dvh lg:pl-56">
      <a href="#content" className="sr-only focus:not-sr-only focus:fixed top-2 left-2 z-50 bg-background">Skip to content</a>
      <header className="app-rail">
        <Link to="/" className="inline-flex items-center min-h-11 lg:px-3" aria-label="Poker Coach home"><Brand /></Link>
        <nav aria-label="Main" className="hidden lg:grid gap-1 mt-10">
          {destinations.slice(0,4).map(item => navLink(item))}
          <hr className="my-4 mx-3" />
          {secondary.map(item => navLink(item))}
        </nav>
        <div className="flex items-center gap-3 whitespace-nowrap lg:grid lg:mt-auto lg:pt-10 lg:px-3">
          {stats && <div className="hidden min-[390px]:block whitespace-nowrap text-sm tabular-nums">
            <div className="flex justify-between gap-2 font-semibold">
              <span className="hidden lg:inline">Level {stats.level}</span>
              <span className="text-gold">{formatXp(stats.totalXp)} XP</span>
            </div>
            <div className="hidden whitespace-normal lg:block">
              <div className="progress-bar my-2">
                <div className="h-full bg-gold" style={{width:getLevelProgress(stats.totalXp, stats.level) + '%'}} />
              </div>
              <p className="text-muted-foreground">{formatXp(stats.xpToNextLevel)} XP to level {stats.level + 1}</p>
              {data && data.streak.current > 0 && <span className="mt-3 flex items-center gap-2"><Flame size={16} className="text-gold" />{data.streak.current} day streak</span>}
            </div>
          </div>}
          <div className="flex items-center gap-3 lg:border-t lg:pt-5">
            <UserButton appearance={{elements:{avatarBox:'w-10 h-10',userButtonTrigger:'min-w-11 min-h-11'}}} />
          </div>
        </div>
      </header>
      <main id="content" tabIndex={-1} ref={main} className="app-main">{children}</main>
      <nav aria-label="Mobile" className="mobile-bar">
        {destinations.slice(0,4).map(item => navLink(item, true))}
        <button type="button" className="nav-link nav-compact" aria-haspopup="dialog"
          aria-current={secondary.some(item => item.path === active) ? 'true' : undefined}
          onClick={() => menu.current?.showModal()}><Ellipsis size={20} />More</button>
      </nav>
      <dialog ref={menu} aria-label="More destinations" className="nav-sheet"
        onKeyDown={event => event.stopPropagation()}
        onClick={event => { if (event.target === menu.current) menu.current?.close(); }}>
        <div className="p-4 pb-safe">
          <div className="flex items-center justify-between pl-3 mb-2">
            <h2 className="text-lg font-semibold">More</h2>
            <button onClick={() => menu.current?.close()} className="btn-ghost" aria-label="Close menu"><X size={20} /></button>
          </div>
          <nav className="grid gap-1 mb-4">{secondary.map(item => navLink(item))}</nav>
        </div>
      </dialog>
    </div>
  );
}
