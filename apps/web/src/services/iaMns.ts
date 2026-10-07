import { api, authHeaders } from './api';

export type IaMnsHost = {
  origin: string;
  embedUrl: string;
  clientId: string;
  redirectUri: string;
};

export type IaMnsAuthorization = { code: string; state: string; iss: string };

export class IaMnsLoginRequiredError extends Error {}

export function getIaMnsHost(token: string): Promise<IaMnsHost> {
  return api<IaMnsHost>('/api/ia-mns/host', {
    headers: authHeaders(token),
    cache: 'no-store',
  });
}

/**
 * Pede ao PDT um código de uso único para o fluxo pendente do IA-MNS, com o JWT
 * da sessão atual e o cliente/callback fixos da configuração (nunca valores vindos
 * do IA-MNS). Somente code, state e iss voltam para o IA-MNS.
 */
export async function authorizeIaMns(
  token: string,
  host: IaMnsHost,
  request: { state: string; codeChallenge: string },
): Promise<IaMnsAuthorization> {
  const response = await fetch('/api/auth/integrations/authorize', {
    method: 'POST',
    headers: authHeaders(token),
    cache: 'no-store',
    body: JSON.stringify({
      client_id: host.clientId,
      redirect_uri: host.redirectUri,
      state: request.state,
      code_challenge: request.codeChallenge,
      code_challenge_method: 'S256',
    }),
  });
  if (response.status === 401) throw new IaMnsLoginRequiredError();
  if (!response.ok) throw new Error('Não foi possível autorizar o IA-MNS.');
  const { redirectUrl } = (await response.json()) as { redirectUrl?: unknown };
  if (typeof redirectUrl !== 'string' || !redirectUrl.startsWith(`${host.redirectUri}?`)) {
    throw new Error('Resposta de autorização inesperada.');
  }
  const query = new URL(redirectUrl).searchParams;
  const code = query.get('code');
  const state = query.get('state');
  const iss = query.get('iss');
  if (!code || state !== request.state || !iss) {
    throw new Error('Resposta de autorização inesperada.');
  }
  return { code, state, iss };
}
