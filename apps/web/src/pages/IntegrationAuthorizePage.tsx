import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import DefaultButton from '../components/inputs/DefaultButton';
import LoginPage from './LoginPage';

export default function IntegrationAuthorizePage() {
  const { search } = useLocation();
  const { isAuthenticated, token, user } = useAuth();
  const [clientName, setClientName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [needsLogin, setNeedsLogin] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setClientName('');
    setError('');
    fetch(`/api/auth/integrations/request${search}`, { signal: controller.signal, cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) throw new Error('Solicitação de integração inválida.');
        const data = await response.json();
        setClientName(data.clientName);
      })
      .catch((reason: Error) => {
        if (reason.name !== 'AbortError') setError(reason.message);
      });
    return () => controller.abort();
  }, [search]);

  const authorize = async () => {
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/auth/integrations/authorize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(Object.fromEntries(new URLSearchParams(search))),
        cache: 'no-store',
      });
      if (response.status === 401) setNeedsLogin(true);
      if (!response.ok) throw new Error(response.status === 401
        ? 'Sessão inválida. Entre novamente no PDT Connect para continuar.'
        : 'Não foi possível autorizar a integração.');
      const data = await response.json();
      window.location.replace(data.redirectUrl);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Falha na integração.');
      setBusy(false);
    }
  };

  if (clientName && !isAuthenticated) return <LoginPage redirectTo={null} integrationName={clientName} />;

  return (
    <main className="min-h-screen bg-pilar-default-bg-light dark:bg-pilar-default-bg-dark text-white flex items-center justify-center px-4">
      <div className="w-full max-w-md bg-pilar-green rounded-xl p-8 shadow-xl space-y-4">
        <h1 className="text-xl font-bold">Entrar com PDT Connect</h1>
        {error && <p role="alert">{error}</p>}
        {!clientName && !error && <p role="status">Validando integração...</p>}
        {clientName && isAuthenticated && <>
          <p>Continuar em {clientName} como {user?.name ?? user?.email ?? 'usuário autenticado'}?</p>
          <p>O sistema receberá sua identificação, status, permissões e acessos por loja.</p>
          <DefaultButton onClick={needsLogin ? () => {
            localStorage.removeItem('accessToken');
            window.location.reload();
          } : authorize} disabled={busy} variant="secondary">
            {needsLogin ? 'Entrar novamente' : busy ? 'Autorizando...' : 'Continuar'}
          </DefaultButton>
        </>}
        <a href="/home" className="block underline">Voltar ao PDT Connect</a>
      </div>
    </main>
  );
}
