import { Stethoscope, Clock, FileText, ShieldCheck } from 'lucide-react';

const points = [
  { icon: Clock, text: 'Live queue position and wait time' },
  { icon: FileText, text: 'Digital prescriptions, always on hand' },
  { icon: ShieldCheck, text: 'Private, role-based access' },
];

export default function AuthShell({ title, subtitle, children, footer }) {
  return (
    <div className="auth-page">
      <aside className="auth-aside">
        <div className="brand brand-light">
          <Stethoscope size={28} aria-hidden="true" />
          <span>Clinic Queue</span>
        </div>
        <h2>Less waiting room, more care.</h2>
        <ul className="points">
          {points.map(({ icon: Icon, text }) => (
            <li key={text}>
              <Icon size={20} aria-hidden="true" />
              {text}
            </li>
          ))}
        </ul>
      </aside>

      <section className="auth-main">
        <div className="auth-card">
          <h1>{title}</h1>
          <p className="subtitle">{subtitle}</p>
          {children}
          <p className="auth-footer">{footer}</p>
        </div>
      </section>
    </div>
  );
}
