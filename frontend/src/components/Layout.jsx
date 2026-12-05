import { Outlet } from 'react-router-dom';
import { Stethoscope, UserRound, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Layout() {
  const { user, logout } = useAuth();

  return (
    <>
      <header className="topbar">
        <div className="brand">
          <Stethoscope size={24} aria-hidden="true" />
          <span>Clinic Queue</span>
        </div>
        <div className="user">
          <span className="chip">
            <UserRound size={16} aria-hidden="true" />
            {user.name}
            <em>{user.role}</em>
          </span>
          <button className="btn btn-ghost" onClick={logout}>
            <LogOut size={16} aria-hidden="true" />
            Log out
          </button>
        </div>
      </header>
      <main>
        <Outlet />
      </main>
    </>
  );
}