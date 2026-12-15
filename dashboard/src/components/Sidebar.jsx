import { NavLink } from 'react-router-dom';
import {
  LayoutGrid,
  Crosshair,
  CalendarClock,
  BookMarked,
  Bell,
  Download,
  CircleHelp,
  Settings as SettingsIcon,
} from 'lucide-react';
import { useDevice } from '../context/DeviceContext';
import { connectionLabel } from './StatusPill';

const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutGrid, end: true },
  { to: '/tracker', label: 'Tracker', icon: Crosshair },
  { to: '/history', label: 'History', icon: CalendarClock },
  { to: '/presets', label: 'Presets', icon: BookMarked },
  { to: '/notifications', label: 'Notification', icon: Bell, badge: true },
  { to: '/firmware', label: 'Firmware / OTA', icon: Download },
  { to: '/support', label: 'Support', icon: CircleHelp },
  { to: '/settings', label: 'Setting', icon: SettingsIcon },
];

function initials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'ST';
  return (parts[0][0] + (parts[1]?.[0] || parts[0][1] || '')).toUpperCase();
}

export default function Sidebar({ open }) {
  const dev = useDevice();
  const { settings, unread } = dev;
  const c = connectionLabel(dev);

  return (
    <aside className={`sidebar ${open ? 'open' : ''}`}>
      <div className="profile">
        <div className="avatar" aria-hidden="true">
          {initials(settings.userName)}
        </div>
        <div style={{ minWidth: 0 }}>
          <small>Welcome back</small>
          <strong title={settings.userName}>{settings.userName}</strong>
        </div>
      </div>

      <nav className="nav">
        {NAV.map(({ to, label, icon: Icon, end, badge }) => (
          <NavLink key={to} to={to} end={end} className={({ isActive }) => (isActive ? 'active' : '')}>
            <Icon />
            <span>{label}</span>
            {badge && unread > 0 && <span className="badge">{unread > 99 ? '99+' : unread}</span>}
          </NavLink>
        ))}
      </nav>

      <div className="sidebar-foot">
        <div className="conn-chip">
          <span className={`dot ${c.tone} ${c.pulse ? 'pulse' : ''}`} />
          <div style={{ minWidth: 0 }}>
            <b>{c.device}</b>
            {c.broker}
          </div>
        </div>
      </div>
    </aside>
  );
}
