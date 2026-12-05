import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { User, Mail, Phone, Lock, UserPlus, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import AuthShell from '../components/AuthShell';
import Field from '../components/Field';

const EMPTY = { name: '', email: '', phone: '', password: '' };

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const nameRef = useRef(null);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const onChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const onSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await register(form);
      setForm(EMPTY);
      navigate('/login', { state: { registered: true } });
    } catch (err) {
      setError(err);
      setForm(EMPTY);
      setBusy(false);
      nameRef.current?.focus();
    }
  };

  return (
    <AuthShell
      title="Create your account"
      subtitle="Book tokens and track your place in the queue."
      footer={<>Already registered? <Link to="/login">Log in</Link></>}
    >
      <form onSubmit={onSubmit}>
        <Field id="name" label="Full name" icon={User} ref={nameRef}
          value={form.name} onChange={onChange} autoComplete="name" required />
        <Field id="email" label="Email" icon={Mail} type="email"
          value={form.email} onChange={onChange} autoComplete="email" required />
        <Field id="phone" label="Phone (10 digits)" icon={Phone} inputMode="numeric"
          value={form.phone} onChange={onChange} autoComplete="tel" required />
        <Field id="password" label="Password (at least 8 characters)" icon={Lock} type="password"
          value={form.password} onChange={onChange} autoComplete="new-password" required />

        {error && (
          <div className="banner banner-error" role="alert">
            <AlertCircle size={18} aria-hidden="true" />
            <div>
              <p>{error.message}</p>
              {error.errors && (
                <ul>
                  {error.errors.map((msg) => <li key={msg}>{msg}</li>)}
                </ul>
              )}
            </div>
          </div>
        )}
        <button type="submit" className="btn btn-block" disabled={busy}>
          <UserPlus size={18} aria-hidden="true" />
          {busy ? 'Creating account…' : 'Create account'}
        </button>
      </form>
    </AuthShell>
  );
}