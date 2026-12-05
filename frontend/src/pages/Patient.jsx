import { useCallback, useEffect, useState } from 'react';
import {
  Ticket, Send, RefreshCw, XCircle, Timer, Pill, FileText,
  AlertCircle, CheckCircle2, Siren,
} from 'lucide-react';
import { api } from '../api/client';
import PageHeader from '../components/PageHeader';
import StatusBadge from '../components/StatusBadge';

const EMPTY = { priority: 'normal', reason: '' };

export default function Patient() {
  const [form, setForm] = useState(EMPTY);
  const [tokens, setTokens] = useState([]);
  const [prescriptions, setPrescriptions] = useState([]);
  const [positions, setPositions] = useState({});
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [t, p] = await Promise.all([
        api.get('/tokens/my'),
        api.get('/prescriptions/my'),
      ]);
      setTokens(t);
      setPrescriptions(p);
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const onChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const book = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const token = await api.post('/tokens', form);
      setForm(EMPTY);
      setMsg({ type: 'ok', text: `Token #${token.tokenNumber} booked.` });
      await load();
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const checkPosition = async (id) => {
    try {
      const data = await api.get(`/tokens/${id}/position`);
      setPositions((p) => ({ ...p, [id]: data }));
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    }
  };

  const cancel = async (id) => {
    try {
      await api.patch(`/tokens/${id}/cancel`);
      setMsg({ type: 'ok', text: 'Token cancelled.' });
      await load();
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    }
  };

  return (
    <div className="stack">
      <PageHeader icon={Ticket} title="Book a token">
        Book your place in today's queue. Your position and wait time are available once you have a token.
      </PageHeader>

      {msg && (
        <p className={`banner ${msg.type === 'ok' ? 'banner-ok' : 'banner-error'}`} role="status">
          {msg.type === 'ok' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
          {msg.text}
        </p>
      )}

      <section className="card">
        <h2><Ticket size={20} /> New token</h2>
        <form onSubmit={book} className="form-row">
          <div className="field">
            <label htmlFor="priority">Priority</label>
            <select id="priority" name="priority" value={form.priority} onChange={onChange}>
              <option value="normal">Normal</option>
              <option value="urgent">Urgent</option>
            </select>
          </div>
          <div className="field grow">
            <label htmlFor="reason">Reason for visit</label>
            <input
              id="reason" name="reason" value={form.reason} onChange={onChange}
              placeholder="e.g. Routine checkup" maxLength={300}
            />
          </div>
          <button type="submit" className="btn" disabled={busy}>
            <Send size={18} /> {busy ? 'Booking…' : 'Book token'}
          </button>
        </form>
      </section>

      <section className="card">
        <div className="card-head">
          <h2><Timer size={20} /> My tokens</h2>
          <button className="btn btn-ghost" onClick={load}><RefreshCw size={16} /> Refresh</button>
        </div>
        {tokens.length === 0 && <p className="empty">No tokens yet.</p>}
        <ul className="list">
          {tokens.map((t) => {
            const pos = positions[t._id];
            return (
              <li key={t._id} className="item">
                <div>
                  <strong>Token #{t.tokenNumber}</strong>{' '}
                  <StatusBadge status={t.status} />
                  {t.priority === 'urgent' && (
                    <span className="badge badge-urgent"><Siren size={12} /> urgent</span>
                  )}
                  <div className="meta">{t.dateKey}{t.reason ? ` · ${t.reason}` : ''}</div>
                  {pos && t.status === 'waiting' && (
                    <div className="meta strong">
                      Position {pos.positionInQueue} · {pos.patientsAhead} ahead · about {pos.estimatedWaitMinutes} min
                    </div>
                  )}
                </div>
                <div className="actions">
                  {t.status === 'waiting' && (
                    <button className="btn btn-ghost" onClick={() => checkPosition(t._id)}>
                      <Timer size={16} /> Position
                    </button>
                  )}
                  {['waiting', 'called'].includes(t.status) && (
                    <button className="btn btn-danger" onClick={() => cancel(t._id)}>
                      <XCircle size={16} /> Cancel
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="card">
        <h2><Pill size={20} /> My prescriptions</h2>
        {prescriptions.length === 0 && <p className="empty">No prescriptions yet.</p>}
        <ul className="list">
          {prescriptions.map((p) => (
            <li key={p._id} className="item col">
              <div>
                <strong><FileText size={16} /> {p.diagnosis}</strong>
                <span className="meta"> · Dr. {p.doctor?.name} · {new Date(p.createdAt).toLocaleDateString()}</span>
              </div>
              <ul className="meds">
                {p.medicines.map((m, i) => (
                  <li key={i}>
                    {m.name}, {m.dosage}, {m.frequency}, {m.durationDays} days
                    {m.instructions ? ` (${m.instructions})` : ''}
                  </li>
                ))}
              </ul>
              {p.notes && <div className="meta">{p.notes}</div>}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}