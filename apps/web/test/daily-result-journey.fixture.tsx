import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { ToastContainer } from 'react-toastify';
import { AuthProvider } from '../src/context/AuthProvider';
import { useAuth } from '../src/hooks/useAuth';
import ResultadoDiarioPage from '../src/pages/administrativo/resultado-diario/ResultadoDiarioPage';

declare const JOURNEY_LOGIN: { reader: string; operator: string; password: string };

export function Entry() {
  const { isAuthenticated, loginUser } = useAuth();
  const [error, setError] = useState('');

  async function signIn(role: 'reader' | 'operator') {
    try {
      await loginUser(JOURNEY_LOGIN[role], JOURNEY_LOGIN.password);
    } catch (error) {
      setError(error instanceof Error ? error.message : String(error));
    }
  }

  if (isAuthenticated) return <><ResultadoDiarioPage /><ToastContainer /></>;
  return (
    <main>
      <button type="button" onClick={() => void signIn('reader')}>Entrar como leitor</button>
      <button type="button" onClick={() => void signIn('operator')}>Entrar como operador</button>
      {error && <p role="alert">{error}</p>}
    </main>
  );
}

createRoot(document.getElementById('root')!).render(
  <BrowserRouter><AuthProvider><Entry /></AuthProvider></BrowserRouter>,
);
