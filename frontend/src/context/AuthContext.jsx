import { createContext, useContext, useEffect, useState } from 'react';
import { api, getSession, setSession, clearSession } from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => getSession()?.user || null);

  useEffect(() => {
    const onExpired = () => setUser(null);
    window.addEventListener('session-expired', onExpired);
    return () => window.removeEventListener('session-expired', onExpired);
  }, []);

  const login = async (email, password) => {
    const data = await api.post('/auth/login', { email, password }, { auth: false });
    setSession(data);
    setUser(data.user);
    return data.user;
  };

  const register = (form) => api.post('/auth/register', form, { auth: false });

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      clearSession();
    }
    clearSession();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
