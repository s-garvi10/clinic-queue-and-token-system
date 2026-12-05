import { Link } from 'react-router-dom';
import { FileQuestion, Home } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="center-page">
      <div className="auth-card notfound">
        <FileQuestion size={48} aria-hidden="true" />
        <h1>Page not found</h1>
        <p>Check the address, or head back to the start.</p>
        <Link to="/" className="btn">
          <Home size={18} aria-hidden="true" />
          Go to start
        </Link>
      </div>
    </div>
  );
}