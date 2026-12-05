import { useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Mail, Lock, LogIn, CheckCircle2, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { homeFor } from '../utils/roles';
import AuthShell from '../components/AuthShell';
import Field from '../components/Field';

const EMPTY = { email: '', password: '' };

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const emailRef = useRef(null);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const onChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const onSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const user = await login(form.email, form.password);
      setForm(EMPTY);
      navigate(homeFor[user.role], { replace: true });
    } catch (err) {
      setError(err.message);
      setForm(EMPTY);
      setBusy(false);
      emailRef.current?.focus();
    }
  };

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Log in to manage your queue and prescriptions."
      footer={<>New patient? <Link to="/register">Create an account</Link></>}
    >
      {location.state?.registered && (
        <p className="banner banner-ok" role="status">
          <CheckCircle2 size={18} aria-hidden="true" />
          Account created. Log in to book a token.
        </p>
      )}
      <form onSubmit={onSubmit}>
        <Field
          id="email" label="Email" icon={Mail} type="email" ref={emailRef}
          value={form.email} onChange={onChange}
          autoComplete="email" required
        />
        <Field
          id="password" label="Password" icon={Lock} type="password"
          value={form.password} onChange={onChange}
          autoComplete="current-password" required
        />
        {error && (
          <p className="banner banner-error" role="alert">
            <AlertCircle size={18} aria-hidden="true" />
            {error}
          </p>
        )}
        <button type="submit" className="btn btn-block" disabled={busy}>
          <LogIn size={18} aria-hidden="true" />
          {busy ? 'Logging in…' : 'Log in'}
        </button>
      </form>
    </AuthShell>
  );
}