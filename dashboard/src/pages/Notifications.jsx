import { useState } from 'react';
import { Bell, CheckCheck, CheckCircle2, Info, Trash2, TriangleAlert, X, XCircle } from 'lucide-react';
import { useDevice } from '../context/DeviceContext';
import { fmtDateTime, fmtTime, timeAgo } from '../lib/format';

const ICON = { success: CheckCircle2, warn: TriangleAlert, error: XCircle, info: Info };

export default function Notifications() {
  const { notifications, markAllRead, markRead, removeNotification, clearNotifications, logs, unread } = useDevice();
  const [tab, setTab] = useState('notif');
  const [filter, setFilter] = useState('all');

  const list = notifications.filter((n) => filter === 'all' || (filter === 'unread' ? !n.read : n.level === filter));

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">Notification</h1>
          <p className="page-sub">Status perangkat, alert sensor, OTA, dan log dari ESP32.</p>
        </div>
        <div className="tabs" style={{ padding: 3 }}>
          <button className={tab === 'notif' ? 'active' : ''} style={{ fontSize: 12, padding: '6px 14px' }} onClick={() => setTab('notif')}>
            Notifikasi {unread > 0 && `(${unread})`}
          </button>
          <button className={tab === 'log' ? 'active' : ''} style={{ fontSize: 12, padding: '6px 14px' }} onClick={() => setTab('log')}>
            Device log
          </button>
        </div>
      </div>

      {tab === 'notif' ? (
        <div className="card">
          <div className="card-head" style={{ flexWrap: 'wrap' }}>
            <div className="tabs">
              {[
                ['all', 'Semua'],
                ['unread', 'Belum dibaca'],
                ['warn', 'Peringatan'],
                ['error', 'Error'],
                ['success', 'Sukses'],
              ].map(([k, l]) => (
                <button key={k} className={filter === k ? 'active' : ''} onClick={() => setFilter(k)}>
                  {l}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button className="btn sm light" onClick={markAllRead} disabled={!unread}>
                <CheckCheck /> Tandai dibaca
              </button>
              <button
                className="btn sm light"
                disabled={!notifications.length}
                onClick={() => window.confirm('Hapus semua notifikasi?') && clearNotifications()}
              >
                <Trash2 /> Hapus semua
              </button>
            </div>
          </div>
          {list.length === 0 ? (
            <div className="empty">
              <Bell />
              <div>Tidak ada notifikasi.</div>
            </div>
          ) : (
            list.map((n) => {
              const Icon = ICON[n.level] || Info;
              return (
                <div key={n.id} className={`notif ${n.read ? '' : 'unread'}`} onClick={() => !n.read && markRead(n.id)}>
                  <span className={`ic ${n.level}`}>
                    <Icon />
                  </span>
                  <div className="body">
                    <b>{n.title}</b>
                    {n.msg && <p>{n.msg}</p>}
                  </div>
                  <div className="meta">
                    <div title={fmtDateTime(n.ts)}>{timeAgo(n.ts)}</div>
                    <button
                      className="icon-btn"
                      style={{ marginLeft: 'auto', marginTop: 4 }}
                      aria-label="Hapus notifikasi"
                      onClick={(e) => {
                        e.stopPropagation();
                        removeNotification(n.id);
                      }}
                    >
                      <X />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        <div className="card">
          <div className="card-head">
            <h3 className="card-title">Log perangkat (sesi ini)</h3>
            <span className="tag">{logs.length} baris</span>
          </div>
          {logs.length === 0 ? (
            <div className="empty">Belum ada log dari perangkat.</div>
          ) : (
            logs.map((l) => (
              <div className="log-line" key={l.id}>
                <time>{fmtTime(l.ts)}</time>
                <span className={`lv ${l.lvl}`}>{l.lvl}</span>
                <span style={{ wordBreak: 'break-word' }}>{l.msg}</span>
              </div>
            ))
          )}
        </div>
      )}
    </>
  );
}
