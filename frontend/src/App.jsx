import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import { homeFor } from './utils/roles';
import Login from './pages/Login';
import Register from './pages/Register';
import Patient from './pages/Patient';
import Reception from './pages/Reception';
import Doctor from './pages/Doctor';
import Admin from './pages/Admin';
import NotFound from './pages/NotFound';

function Start() {
  const { user } = useAuth();
  return <Navigate to={user ? homeFor[user.role] : '/login'} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Start />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />

      <Route element={<ProtectedRoute roles={['patient']} />}>
        <Route path="/patient" element={<Patient />} />
      </Route>
      <Route element={<ProtectedRoute roles={['receptionist']} />}>
        <Route path="/reception" element={<Reception />} />
      </Route>
      <Route element={<ProtectedRoute roles={['doctor']} />}>
        <Route path="/doctor" element={<Doctor />} />
      </Route>
      <Route element={<ProtectedRoute roles={['admin']} />}>
        <Route path="/admin" element={<Admin />} />
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
