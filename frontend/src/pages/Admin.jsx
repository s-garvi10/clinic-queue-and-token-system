import { useCallback, useEffect, useState } from 'react';
import { Activity, LayoutDashboard, RefreshCw, Users } from 'lucide-react';
import { api } from '../api/client';
import PageHeader from '../components/PageHeader';

const EMPTY = { clinic: null, summary: null, trends: [], workload: [] };

export default function Admin() {
  const [overview, setOverview] = useState(EMPTY);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setError('');
    setLoading(true);
    try {
      const dateKey = new Date().toISOString().slice(0, 10);
      const [clinic, summary, trends, workload] = await Promise.all([
        api.get('/clinic', { auth: false }),
        api.get(`/analytics/summary?dateKey=${dateKey}`),
        api.get('/analytics/daily-trends'),
        api.get('/analytics/doctor-workload'),
      ]);
      setOverview({ clinic, summary, trends, workload });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const { clinic, summary, trends, workload } = overview;

  return (
    <div className="stack">
      <PageHeader icon={LayoutDashboard} title="Clinic overview">
        Queue activity, daily trends, and doctor workload.
      </PageHeader>

      {error && <p className="banner banner-error" role="alert">{error}</p>}

      <section className="card">
        <div className="card-head">
          <h2><Activity size={20} /> {clinic?.name || 'Clinic analytics'}</h2>
          <button className="btn btn-ghost" onClick={load} disabled={loading}>
            <RefreshCw size={16} /> {loading ? 'Loading…' : 'Refresh'}
          </button>
        </div>
        {clinic && (
          <p className="meta">
            {clinic.department} · {clinic.code} · Daily capacity {clinic.maxDailyTokens}
          </p>
        )}
        {summary && (
          <>
            <ul className="list">
              <li className="item">
                <strong>Tokens today</strong><span>{summary.totalTokens}</span>
              </li>
              <li className="item">
                <strong>Average wait</strong><span>{summary.avgWaitMinutes} min</span>
              </li>
              <li className="item">
                <strong>Average consultation</strong><span>{summary.avgConsultationMinutes} min</span>
              </li>
            </ul>
            <h2>Token status</h2>
            <ul className="list">
              {Object.entries(summary.byStatus).map(([status, count]) => (
                <li className="item" key={status}>
                  <span>{status.replace('-', ' ')}</span><strong>{count}</strong>
                </li>
              ))}
            </ul>
          </>
        )}
        {!loading && !error && !summary && <p className="empty">No analytics are available.</p>}
      </section>

      <section className="card">
        <h2><Activity size={20} /> Daily trends</h2>
        {trends.length === 0 && <p className="empty">No trend data available.</p>}
        <ul className="list">
          {trends.slice(0, 7).map((day) => (
            <li className="item" key={day.dateKey}>
              <span>{day.dateKey}</span>
              <span>{day.total} total · {day.completed} completed · {day.cancelled} cancelled</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="card">
        <h2><Users size={20} /> Doctor workload</h2>
        {workload.length === 0 && <p className="empty">No assigned doctor workload yet.</p>}
        <ul className="list">
          {workload.map((doctor) => (
            <li className="item" key={doctor.doctorId}>
              <div>
                <strong>{doctor.name}</strong>
                <div className="meta">{doctor.specialization || 'General'}</div>
              </div>
              <span>{doctor.totalTokens} tokens · {doctor.completedTokens} completed</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
