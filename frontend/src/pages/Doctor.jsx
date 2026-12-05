import { useState } from 'react';
import { Stethoscope, ClipboardPen, Send, AlertCircle, CheckCircle2 } from 'lucide-react';
import { api } from '../api/client';
import PageHeader from '../components/PageHeader';
import QueuePanel from '../components/QueuePanel';

const EMPTY = {
  diagnosis: '', name: '', dosage: '', frequency: '', durationDays: 5, instructions: '', notes: '',
};

export default function Doctor() {
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const onChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      await api.post('/prescriptions', {
        tokenId: selected._id,
        diagnosis: form.diagnosis,
        notes: form.notes || undefined,
        medicines: [{
          name: form.name,
          dosage: form.dosage,
          frequency: form.frequency,
          durationDays: Number(form.durationDays),
          instructions: form.instructions || undefined,
        }],
      });
      setMsg({ type: 'ok', text: `Prescription issued for token #${selected.tokenNumber}.` });
      setForm(EMPTY);
      setSelected(null);
      setRefreshKey((k) => k + 1);
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stack">
      <PageHeader icon={Stethoscope} title="Your queue">
        Call the next patient, start the consultation, then write the prescription.
      </PageHeader>

      <QueuePanel onPrescribe={setSelected} refreshKey={refreshKey} />

      {msg && (
        <p className={`banner ${msg.type === 'ok' ? 'banner-ok' : 'banner-error'}`} role="status">
          {msg.type === 'ok' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
          {msg.text}
        </p>
      )}

      {selected && (
        <section className="card">
          <h2><ClipboardPen size={20} /> Prescription for #{selected.tokenNumber} {selected.patient?.name}</h2>
          <form onSubmit={submit}>
            <div className="field">
              <label htmlFor="diagnosis">Diagnosis</label>
              <input id="diagnosis" name="diagnosis" value={form.diagnosis} onChange={onChange} required />
            </div>
            <div className="grid-2">
              <div className="field">
                <label htmlFor="name">Medicine</label>
                <input id="name" name="name" value={form.name} onChange={onChange} required />
              </div>
              <div className="field">
                <label htmlFor="dosage">Dosage</label>
                <input id="dosage" name="dosage" value={form.dosage} onChange={onChange} placeholder="500mg" required />
              </div>
              <div className="field">
                <label htmlFor="frequency">Frequency</label>
                <input id="frequency" name="frequency" value={form.frequency} onChange={onChange} placeholder="Twice daily" required />
              </div>
              <div className="field">
                <label htmlFor="durationDays">Duration (days)</label>
                <input id="durationDays" name="durationDays" type="number" min="1" value={form.durationDays} onChange={onChange} required />
              </div>
            </div>
            <div className="field">
              <label htmlFor="instructions">Instructions</label>
              <input id="instructions" name="instructions" value={form.instructions} onChange={onChange} placeholder="After meals" />
            </div>
            <div className="field">
              <label htmlFor="notes">Notes</label>
              <input id="notes" name="notes" value={form.notes} onChange={onChange} />
            </div>
            <div className="actions end">
              <button type="button" className="btn btn-ghost" onClick={() => setSelected(null)}>Close</button>
              <button type="submit" className="btn" disabled={busy}>
                <Send size={18} /> {busy ? 'Saving…' : 'Issue prescription'}
              </button>
            </div>
          </form>
        </section>
      )}
    </div>
  );
}