import { useEffect, useMemo, useRef, useState } from 'react';
import Layout from '../../components/Layout';
import { useAuth } from '../../hooks/useAuth';
import {
  authorizeIaMns,
  getIaMnsHost,
  IaMnsLoginRequiredError,
  type IaMnsHost,
} from '../../services/iaMns';

/**
 * Hospeda o frontend oficial do IA-MNS (superfície /embed/pdt) e responde ao seu
 * pedido de identidade (ponte v1) com um código de uso único do PDT. A tela não
 * reimplementa nada do IA-MNS: conversas, permissões e regras ficam no IA-MNS.
 */
/** Tema atual do PDT Connect: a classe `dark` no elemento raiz. */
const currentTheme = () =>
  document.documentElement.classList.contains('dark') ? 'dark' : 'light';

export default function IaMnsPage() {
  const { token } = useAuth();
  const frame = useRef<HTMLIFrameElement>(null);
  const [host, setHost] = useState<IaMnsHost | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    let active = true;
    setError(null);
    getIaMnsHost(token).then(
      (config) => active && setHost(config),
      (reason: unknown) =>
        active &&
        setError(reason instanceof Error ? reason.message : 'Não foi possível abrir o IA-MNS.'),
    );
    return () => {
      active = false;
    };
  }, [token]);

  useEffect(() => {
    if (!host || !token) return;
    // Responde somente ao próprio iframe, na origem configurada do IA-MNS.
    const onMessage = (event: MessageEvent) => {
      const target = frame.current?.contentWindow;
      if (!target || event.origin !== host.origin || event.source !== target) return;
      const data = event.data as Record<string, unknown> | null;
      if (
        !data ||
        data.v !== 1 ||
        data.type !== 'ia-mns:auth-request' ||
        data.provider !== 'pdt' ||
        typeof data.requestId !== 'string' ||
        typeof data.state !== 'string' ||
        typeof data.code_challenge !== 'string'
      )
        return;
      const requestId = data.requestId;
      authorizeIaMns(token, host, { state: data.state, codeChallenge: data.code_challenge }).then(
        (proof) =>
          target.postMessage({ v: 1, type: 'ia-mns:auth-response', requestId, ...proof }, host.origin),
        (reason: unknown) =>
          target.postMessage(
            {
              v: 1,
              type: 'ia-mns:auth-error',
              requestId,
              error: reason instanceof IaMnsLoginRequiredError ? 'pdt_login_required' : 'host_error',
            },
            host.origin,
          ),
      );
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [host, token]);

  // O IA-MNS segue o tema do PDT: o valor inicial vai no endereço do iframe e
  // cada troca é enviada por mensagem, somente para a origem do IA-MNS.
  const embedUrl = useMemo(() => {
    if (!host) return null;
    const url = new URL(host.embedUrl);
    url.searchParams.set('theme', currentTheme());
    return url.href;
  }, [host]);

  useEffect(() => {
    if (!host) return;
    const send = () =>
      frame.current?.contentWindow?.postMessage(
        { v: 1, type: 'ia-mns:host-theme', theme: currentTheme() },
        host.origin,
      );
    const observer = new MutationObserver(send);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    const iframe = frame.current;
    iframe?.addEventListener('load', send);
    return () => {
      observer.disconnect();
      iframe?.removeEventListener('load', send);
    };
  }, [host, embedUrl]);

  return (
    <Layout title="IA-MNS">
      {error ? (
        <p role="alert" className="p-4 text-sm text-red-700 dark:text-red-300">
          {error}
        </p>
      ) : host && embedUrl ? (
        <iframe
          ref={frame}
          title="IA-MNS"
          src={embedUrl}
          referrerPolicy="no-referrer"
          className="block h-full min-h-[480px] w-full rounded-xl border-0 bg-white"
        />
      ) : (
        <p role="status" className="p-4 text-sm text-neutral-600 dark:text-neutral-300">
          Abrindo o IA-MNS...
        </p>
      )}
    </Layout>
  );
}
