import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="auth">
      <h1>Page not found</h1>
      <p>
        Check the address, or <Link to="/">go back to the start</Link>.
      </p>
    </div>
  );
}
