import { useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Menu } from 'lucide-react';
import Sidebar from './components/Sidebar';
import ConnectionBanner from './components/ConnectionBanner';
import Toasts from './components/Toasts';
import ErrorBoundary from './components/ErrorBoundary';
import Dashboard from './pages/Dashboard';
import Tracker from './pages/Tracker';
import History from './pages/History';
import Presets from './pages/Presets';
import Notifications from './pages/Notifications';
import Firmware from './pages/Firmware';
import Support from './pages/Support';
import Settings from './pages/Settings';
import { useDevice } from './context/DeviceContext';
import { StatusDot } from './components/StatusPill';

const TITLES = {
  '/': 'Dashboard',
  '/tracker': 'Tracker',
  '/history': 'History',
  '/presets': 'Presets',
  '/notifications': 'Notification',
  '/firmware': 'Firmware & OTA',
  '/support': 'Support',
  '/settings': 'Setting',
};

export default function App() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const { unread } = useDevice();

  useEffect(() => {
    setOpen(false);
    window.scrollTo(0, 0);
    document.title = `${TITLES[pathname] || 'Dashboard'} · Solar Tracker`;
  }, [pathname]);

  useEffect(() => {
    document.title = `${unread ? `(${unread}) ` : ''}${TITLES[pathname] || 'Dashboard'} · Solar Tracker`;
  }, [unread, pathname]);

  return (
    <div className="app">
      <Sidebar open={open} />
      <div className={`scrim ${open ? 'show' : ''}`} onClick={() => setOpen(false)} />
      <div style={{ minWidth: 0 }}>
        <header className="topbar">
          <button className="icon-btn" aria-label="Buka menu" onClick={() => setOpen(true)}>
            <Menu style={{ width: 20, height: 20, color: '#111' }} />
          </button>
          <strong>{TITLES[pathname] || 'Dashboard'}</strong>
          <StatusDot />
        </header>
        <main className="main">
          <ConnectionBanner />
          <ErrorBoundary key={pathname}>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/tracker" element={<Tracker />} />
            <Route path="/history" element={<History />} />
            <Route path="/presets" element={<Presets />} />
            <Route path="/notifications" element={<Notifications />} />
            <Route path="/firmware" element={<Firmware />} />
            <Route path="/support" element={<Support />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          </ErrorBoundary>
        </main>
      </div>
      <Toasts />
    </div>
  );
}
