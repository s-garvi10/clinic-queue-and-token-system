import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, PhoneCall, Play, CheckCheck, UserX, XCircle, ClipboardPen, AlertCircle, CheckCircle2, Siren } from 'lucide-react';
import { api } from '../api/client';
import StatusBadge from './StatusBadge';

export default function QueuePanel({ onPrescribe, refreshKey }) {
  const [queue, setQueue] = useState([]);
  const [msg, setMsg] = useState(null);

  const load = useCallback(async () => {
    try {
      setQueue(await api.get('/tokens/queue'));
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    }
  }, []);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  const run = async (fn, okText) => {
    setMsg(null);
    try {
      await fn();
      if (okText) setMsg({ type: 'ok', text: okText });
      await load();
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    }
  };

  const setStatus = (id, status) =>
    run(() => api.patch(`/tokens/${id}/status`, { status }), `Token updated to ${status}.`);

  return (
    <section className="card">
      <div className="card-head">
        <h2>Live queue</h2>
        <div className="actions">
          <button className="btn btn-ghost" onClick={load}><RefreshCw size={16} /> Refresh</button>
          <button className="btn" onClick={() => run(() => api.post('/tokens/call-next', {}), 'Next patient called.')}>
            <PhoneCall size={16} /> Call next
          </button>
        </div>
      </div>

      {msg && (
        <p className={`banner ${msg.type === 'ok' ? 'banner-ok' : 'banner-error'}`} role="status">
          {msg.type === 'ok' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
          {msg.text}
        </p>
      )}

      {queue.length === 0 && <p className="empty">The queue is empty.</p>}
      <ul className="list">
        {queue.map((t) => (
          <li key={t._id} className="item">
            <div>
              <strong>#{t.tokenNumber} {t.patient?.name}</strong>{' '}
              <StatusBadge status={t.status} />
              {t.priority === 'urgent' && <span className="badge badge-urgent"><Siren size={12} /> urgent</span>}
              <div className="meta">{t.patient?.phone}{t.reason ? ` · ${t.reason}` : ''}</div>
            </div>
            <div className="actions">
              {t.status === 'called' && (
                <>
                  <button className="btn" onClick={() => setStatus(t._id, 'in-consultation')}><Play size={16} /> Start</button>
                  <button className="btn btn-ghost" onClick={() => setStatus(t._id, 'no-show')}><UserX size={16} /> No-show</button>
                </>
              )}
              {t.status === 'in-consultation' && (
                <>
                  {onPrescribe && (
                    <button className="btn" onClick={() => onPrescribe(t)}><ClipboardPen size={16} /> Prescribe</button>
                  )}
                  <button className="btn btn-ghost" onClick={() => setStatus(t._id, 'completed')}><CheckCheck size={16} /> Complete</button>
                </>
              )}
              {['waiting', 'called', 'in-consultation'].includes(t.status) && (
                <button className="btn btn-danger" onClick={() => setStatus(t._id, 'cancelled')}><XCircle size={16} /> Cancel</button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}