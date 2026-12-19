'use client';
import { useState, useEffect, useRef } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { motion, MotionConfig } from 'motion/react';
import dynamic from 'next/dynamic';
import {
  LayoutDashboard,
  ScanLine,
  ImageUp,
  ChartPie,
  History,
  BookOpen,
  Sparkles,
  Heart,
  ChartNoAxesCombined,
  UserRound,
  Settings,
  PanelLeft,
  LogOut,
  Bell,
  Menu,
  ChevronUp,
  ChevronDown,
  X,
  CalendarDays,
} from 'lucide-react';
import { Auth } from './auth';
import { Avatar, Brand, Modal, Splash } from './ui';
import { forget, request, renew, type User, type SavedScan } from './api';
const Scanner = dynamic(() => import('./scanner'));
const Details = dynamic(() => import('./scan-results'));
const Tracking = dynamic(() => import('./tracking'));
const Account = dynamic(() => import('./account'));
const sections = {
  dashboard: ['Dashboard', LayoutDashboard],
  scan: ['Scan Food', ScanLine],
  upload: ['Upload Image', ImageUp],
  analysis: ['Food Analysis', ChartPie],
  history: ['Scan History', History],
  diary: ['Food Diary', BookOpen],
  swap: ['AI Recommendations', Sparkles],
  favourites: ['Favourites', Heart],
  progress: ['Progress', ChartNoAxesCombined],
  profile: ['Profile', UserRound],
  settings: ['Settings', Settings],
} as const;
export type Tab = keyof typeof sections;
export type Navigate = (next: Tab, scan?: SavedScan) => void;
const keys = Object.keys(sections) as Tab[];
const guestTabs: Tab[] = ['scan', 'upload', 'analysis', 'swap'];
export default function Page() {
  const [client] = useState(() => new QueryClient());
  const [ready, setReady] = useState(false),
    [user, setUser] = useState<User | null>(null),
    [guest, setGuest] = useState(false),
    [onboard, setOnboard] = useState(false);
  useEffect(() => {
    let alive = true;
    const clear = () => {
      client.clear();
      setUser(null);
      setGuest(false);
      setOnboard(false);
      localStorage.removeItem('scanbite-session');
    };
    window.addEventListener('signed-out', clear);
    const restore = localStorage.getItem('scanbite-session')
      ? renew().catch(() => null)
      : Promise.resolve(null);
    void Promise.all([restore, new Promise((resolve) => setTimeout(resolve, 650))]).then(([u]) => {
      if (alive) {
        setUser(u);
        setReady(true);
      }
    });
    return () => {
      alive = false;
      window.removeEventListener('signed-out', clear);
    };
  }, [client]);
  useEffect(() => {
    document.documentElement.dataset.theme = user?.preferences.theme || 'system';
  }, [user]);
  if (!ready) return <Splash />;
  return (
    <QueryClientProvider client={client}>
      <MotionConfig reducedMotion="user">
        {!user && !guest ? (
          <Auth
            guest={() => setGuest(true)}
            onLogin={(u, fresh) => {
              localStorage.setItem('scanbite-session', '1');
              setUser(u);
              setOnboard(fresh);
            }}
          />
        ) : (
          <Workspace
            user={user}
            update={setUser}
            onboard={onboard}
            finish={() => setOnboard(false)}
          />
        )}
      </MotionConfig>
    </QueryClientProvider>
  );
}
function Workspace({
  user,
  update,
  onboard,
  finish,
}: {
  user: User | null;
  update: (u: User) => void;
  onboard: boolean;
  finish: () => void;
}) {
  const [view, setView] = useState<Tab>('scan'),
    [current, select] = useState<SavedScan>(),
    [edit, setEdit] = useState<SavedScan>(),
    [revision, bump] = useState(0);
  const [fold, toggle] = useState(false),
    [drawer, show] = useState(false),
    [notices, notify] = useState(false),
    [offline, disconnect] = useState(false),
    [error, setError] = useState('');
  const start = useRef<number | null>(null);
  useEffect(() => {
    const update = () => disconnect(!navigator.onLine);
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  const go: Navigate = (next, item) => {
    if (item && next !== 'scan') select(item);
    if (next === 'scan' || next === 'upload') {
      setEdit(item);
      bump((n) => n + 1);
    }
    setView(next);
    show(false);
    notify(false);
    window.scrollTo(0, 0);
  };
  async function logout() {
    try {
      if (user) await request('/auth/logout', {}, 'POST', false);
      forget();
    } catch {
      setError('Could not sign out on the server. Reconnect and retry.');
    }
  }
  if (onboard && user)
    return (
      <main className="setup">
        <Brand />
        <Account user={user} update={update} mode="onboard" done={finish} />
      </main>
    );
  function link(key: Tab) {
    const [label, Icon] = sections[key];
    return (
      <button
        key={key}
        title={label}
        aria-label={label}
        aria-current={view === key ? 'page' : undefined}
        onClick={() => go(key)}
      >
        <Icon />
        <span>{label}</span>
      </button>
    );
  }
  const heading =
    view === 'scan'
      ? edit
        ? 'Edit label'
        : 'Scan a label'
      : view === 'dashboard'
        ? 'Hi, ' + user?.fullName.split(' ')[0]
        : sections[view][0];
  const hour = new Date().getHours();
  const dashboard = view === 'dashboard';
  const scanning = view === 'scan' || view === 'upload';
  return (
    <div className={'shell ' + (fold ? 'fold ' : '') + (drawer ? 'show' : '')}>
      {drawer && (
        <button aria-label="Dismiss navigation" className="scrim" onClick={() => show(false)} />
      )}
      <aside>
        <div className="between">
          <Brand />
          <button
            className="icon desktop"
            aria-label="Toggle sidebar"
            onClick={() => toggle(!fold)}
          >
            <PanelLeft />
          </button>
          <button aria-label="Close menu" className="icon mobile" onClick={() => show(false)}>
            <X />
          </button>
        </div>
        <nav>{keys.filter((k) => user || guestTabs.includes(k)).map(link)}</nav>
        <button className="exit" onClick={logout} title={user ? 'Log out' : 'Log in'}>
          <LogOut />
          <span>{user ? 'Log out' : 'Log in'}</span>
        </button>
      </aside>
      <main className="workspace">
        <div className="mobile top between">
          <button className="icon" aria-label="Open menu" onClick={() => show(true)}>
            <Menu />
          </button>
          <Brand />
          <button aria-label="Open profile" onClick={() => (user ? go('profile') : forget())}>
            <Avatar user={user} />
          </button>
        </div>
        <header className="between page-heading">
          <div>
            {dashboard && <p>Good {hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening'}</p>}
            <h1>{heading}</h1>
          </div>
          <div className="row">
            <span className="row desktop date">
              <CalendarDays />
              {new Date().toLocaleDateString('en-GB', {
                weekday: 'short',
                day: 'numeric',
                month: 'long',
              })}
            </span>
            {user ? (
              <>
                <button className="icon" aria-label="Notifications" onClick={() => notify(true)}>
                  <Bell />
                </button>
                <button className="desktop" aria-label="My profile" onClick={() => go('profile')}>
                  <Avatar user={user} />
                </button>
              </>
            ) : (
              <button className="outline" onClick={() => forget()}>
                Log in
              </button>
            )}
          </div>
        </header>
        {notices && (
          <Modal title="Notifications" onClose={() => notify(false)}>
            {user?.preferences.notifications === false ? (
              'Notifications are off.'
            ) : user?.emailVerified ? (
              'You’re all caught up.'
            ) : (
              <button className="outline" onClick={() => go('settings')}>
                Verify your email in Settings
              </button>
            )}
          </Modal>
        )}
        {(offline || error) && (
          <p className="error" role="alert">
            {offline ? 'Offline. Reconnect to sync your changes.' : error}
          </p>
        )}
        <motion.div
          key={view + revision}
          initial={{ opacity: 0, y: dashboard ? 42 : 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', damping: 28, stiffness: 260 }}
        >
          {dashboard && (
            <button
              className="mobile handle"
              onClick={() => go('scan')}
              onTouchStart={(e) => (start.current = e.touches[0].clientY)}
              onTouchEnd={(e) => {
                if (start.current !== null && e.changedTouches[0].clientY - start.current > 40)
                  go('scan');
              }}
            >
              <ChevronDown />
              Back to scanner
            </button>
          )}
          {scanning ? (
            <Scanner user={user} upload={view === 'upload'} edit={edit} go={go} />
          ) : view === 'analysis' || view === 'swap' ? (
            <Details
              user={user}
              item={current}
              update={select}
              go={go}
              swapsOnly={view === 'swap'}
            />
          ) : user && (view === 'profile' || view === 'settings') ? (
            <Account user={user} update={update} mode={view} done={() => go('scan')} />
          ) : (
            user && (
              <Tracking user={user} view={view} go={go} clearSelection={() => select(undefined)} />
            )
          )}
        </motion.div>
        {view === 'scan' && user && (
          <button
            className="mobile handle"
            onTouchStart={(e) => (start.current = e.touches[0].clientY)}
            onTouchEnd={(e) => {
              if (start.current !== null && start.current - e.changedTouches[0].clientY > 40)
                go('dashboard');
            }}
            onClick={() => go('dashboard')}
          >
            <ChevronUp />
            Swipe up for dashboard
          </button>
        )}
      </main>
      {user && (
        <nav className="mobile bottom">
          {link('dashboard')}
          {link('scan')}
          {link('profile')}
        </nav>
      )}
    </div>
  );
}
