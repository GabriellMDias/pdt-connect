import { useEffect, useState } from "react";

import {
  DisplayApiError,
  getDisplayConfiguration,
  getPairingStatus,
  requestPairing,
  sendHeartbeat,
} from "./display-api";
import {
  clearDisplayLinkState,
  clearPendingPairingSession,
  getLinkedDisplayCredential,
  getOrCreateDeviceIdentifier,
  getPendingPairingSession,
  getStoredDisplayConfiguration,
  saveDisplayConfiguration,
  saveLinkedDisplayCredential,
  savePendingPairingSession,
} from "./display-storage";
import {
  collectDisplayTelemetry,
  recordRelevantDisplayError,
} from "./display-telemetry";
import {
  clearContentSynchronization,
  synchronizeDisplayContent,
} from "../content/content-sync";
import type {
  DisplayConnectionState,
  LinkedDisplayCredential,
  PendingPairingSession,
  StoredDisplayConfiguration,
} from "./types";

const PAIRING_POLL_INTERVAL_MS = 3_000;
const CONNECTION_RETRY_INTERVAL_MS = 5_000;
const HEARTBEAT_INTERVAL_MS = 60_000;
const HEARTBEAT_RETRY_INTERVAL_MS = 30_000;
const CONFIGURATION_SYNC_INTERVAL_MS = 30_000;
const CONFIGURATION_RETRY_INTERVAL_MS = 10_000;
const CONTENT_SYNC_INTERVAL_MS = 60_000;
const CONTENT_RETRY_INTERVAL_MS = 15_000;

function isExpired(session: PendingPairingSession): boolean {
  return Date.parse(session.expiresAt) <= Date.now();
}

function isInvalidPairingSession(error: unknown): boolean {
  return (
    error instanceof DisplayApiError && [401, 404, 410].includes(error.status)
  );
}

export function useDisplayConnection(): DisplayConnectionState {
  const [state, setState] = useState<DisplayConnectionState>({
    kind: "starting",
    message: "Verificando vínculo do dispositivo...",
  });
  const [flowRevision, setFlowRevision] = useState(0);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const wait = (milliseconds: number) =>
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, milliseconds);
      });

    async function runPairingFlow(deviceIdentifier: string) {
      let session = await getPendingPairingSession();
      if (session?.deviceIdentifier !== deviceIdentifier) {
        await clearPendingPairingSession();
        session = null;
      }

      while (active) {
        if (!session) {
          setState({
            kind: "connecting",
            offline: false,
            message: "Solicitando código de vinculação...",
          });
          try {
            session = await requestPairing(deviceIdentifier);
            await savePendingPairingSession(session);
          } catch (error) {
            if (
              error instanceof DisplayApiError &&
              error.code === "display_already_linked"
            ) {
              setState({
                kind: "attention",
                message:
                  "Este dispositivo já está vinculado, mas a credencial local não está disponível. Limpe os dados do aplicativo para iniciar um novo vínculo.",
              });
              return;
            }
            setState({
              kind: "connecting",
              offline: true,
              message: "Sem conexão. Tentando solicitar um código novamente...",
            });
            await wait(CONNECTION_RETRY_INTERVAL_MS);
            continue;
          }
        }

        const sessionToCheck = session;
        setState(
          isExpired(sessionToCheck)
            ? {
                kind: "connecting",
                offline: false,
                message: "Verificando o código expirado antes de renová-lo...",
              }
            : {
                kind: "pairing",
                session: sessionToCheck,
                offline: false,
                message: "Aguardando confirmação no PDT Connect...",
              },
        );

        try {
          const status = await getPairingStatus(sessionToCheck);
          if (!active) return;

          if (status.linked) {
            const credential: LinkedDisplayCredential = {
              displayId: status.displayId,
              deviceIdentifier: status.deviceIdentifier,
              deviceToken: status.deviceToken,
              name: status.name,
              linkedAt: status.linkedAt,
            };
            await saveLinkedDisplayCredential(credential);
            await clearPendingPairingSession();
            if (active) {
              setState({
                kind: "linked",
                credential,
                connection: "checking",
                configuration: null,
                configurationSync: "checking",
              });
            }
            return;
          }

          if (status.status === "EXPIRED") {
            await clearPendingPairingSession();
            session = null;
            continue;
          }

          setState({
            kind: "pairing",
            session: sessionToCheck,
            offline: false,
            message: "Aguardando confirmação no PDT Connect...",
          });
          await wait(PAIRING_POLL_INTERVAL_MS);
        } catch (error) {
          if (!active) return;
          if (isInvalidPairingSession(error)) {
            await clearPendingPairingSession();
            session = null;
            continue;
          }

          if (isExpired(sessionToCheck)) {
            setState({
              kind: "connecting",
              offline: true,
              message:
                "Sem conexão. Confirmaremos o código expirado assim que a API voltar.",
            });
          } else {
            setState({
              kind: "pairing",
              session: sessionToCheck,
              offline: true,
              message: "Conexão indisponível. Tentando novamente...",
            });
          }
          await wait(CONNECTION_RETRY_INTERVAL_MS);
        }
      }
    }

    async function bootstrap() {
      while (active) {
        try {
          const storedConfiguration = await getStoredDisplayConfiguration();
          const credential = await getLinkedDisplayCredential();
          if (!active) return;
          if (credential) {
            const configuration =
              storedConfiguration?.displayId === credential.displayId
                ? storedConfiguration
                : null;
            setState({
              kind: "linked",
              credential,
              connection: "checking",
              configuration,
              configurationSync: "checking",
            });
            return;
          }

          const deviceIdentifier = await getOrCreateDeviceIdentifier();
          if (!active) return;
          await runPairingFlow(deviceIdentifier);
          return;
        } catch {
          if (!active) return;
          setState({
            kind: "connecting",
            offline: true,
            message: "Tentando recuperar os dados locais do Display...",
          });
          await wait(CONNECTION_RETRY_INTERVAL_MS);
        }
      }
    }

    void bootstrap();

    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, [flowRevision]);

  useEffect(() => {
    if (state.kind !== "linked") return;

    let active = true;
    let heartbeatTimer: ReturnType<typeof setTimeout> | null = null;
    let configurationTimer: ReturnType<typeof setTimeout> | null = null;
    let contentTimer: ReturnType<typeof setTimeout> | null = null;
    let invalidationTimer: ReturnType<typeof setTimeout> | null = null;
    let invalidating = false;
    let configurationWrite: Promise<void> | null = null;
    let contentSynchronization: Promise<unknown> | null = null;
    let lastValidConfiguration = state.configuration;
    const credential = state.credential;

    async function invalidateCredential(): Promise<void> {
      if (invalidating) return;
      invalidating = true;
      while (active) {
        try {
          if (configurationWrite) {
            await configurationWrite.catch(() => undefined);
          }
          if (contentSynchronization) {
            await contentSynchronization.catch(() => undefined);
          }
          await clearContentSynchronization();
          await clearDisplayLinkState();
          if (active) {
            setState({
              kind: "starting",
              message: "Display desvinculado. Solicitando um novo código...",
            });
            setFlowRevision((current) => current + 1);
          }
          return;
        } catch {
          if (!active) return;
          setState((current) =>
            current.kind === "linked"
              ? {
                  ...current,
                  connection: "offline",
                  configurationSync: current.configuration
                    ? "cached"
                    : "unavailable",
                }
              : current,
          );
          await new Promise<void>((resolve) => {
            invalidationTimer = setTimeout(
              resolve,
              CONNECTION_RETRY_INTERVAL_MS,
            );
          });
        }
      }
    }

    async function heartbeatLoop() {
      while (active) {
        try {
          const telemetry = await collectDisplayTelemetry(
            lastValidConfiguration?.synchronizedAt ?? null,
            credential.displayId,
          );
          await sendHeartbeat(credential, telemetry);
          if (!active) return;
          setState((current) =>
            current.kind === "linked" &&
            current.credential.displayId === credential.displayId
              ? { ...current, connection: "online" }
              : current,
          );
          await new Promise<void>((resolve) => {
            heartbeatTimer = setTimeout(resolve, HEARTBEAT_INTERVAL_MS);
          });
        } catch (error) {
          if (!active) return;
          if (error instanceof DisplayApiError && error.status === 401) {
            await invalidateCredential();
            return;
          }

          await recordRelevantDisplayError("heartbeat", error);

          setState((current) =>
            current.kind === "linked" &&
            current.credential.displayId === credential.displayId
              ? { ...current, connection: "offline" }
              : current,
          );
          await new Promise<void>((resolve) => {
            heartbeatTimer = setTimeout(resolve, HEARTBEAT_RETRY_INTERVAL_MS);
          });
        }
      }
    }

    async function configurationLoop() {
      while (active) {
        try {
          const response = await getDisplayConfiguration(credential);
          if (!active) return;

          if (
            lastValidConfiguration &&
            response.configurationRevision <
              lastValidConfiguration.configurationRevision
          ) {
            throw new DisplayApiError(
              "A API retornou uma revisão de configuração anterior à armazenada.",
              0,
              "stale_display_configuration",
            );
          }

          const synchronizedAt = new Date().toISOString();
          const hasChangedPayload =
            !!lastValidConfiguration &&
            response.configurationRevision ===
              lastValidConfiguration.configurationRevision &&
            (response.name !== lastValidConfiguration.name ||
              JSON.stringify(response.configuration) !==
                JSON.stringify(lastValidConfiguration.configuration));
          const hasNewSnapshot =
            !lastValidConfiguration ||
            response.configurationRevision >
              lastValidConfiguration.configurationRevision ||
            hasChangedPayload;
          const synchronizedConfiguration: StoredDisplayConfiguration =
            hasNewSnapshot
              ? { ...response, synchronizedAt }
              : { ...lastValidConfiguration!, synchronizedAt };
          if (hasNewSnapshot) {
            if (invalidating) return;
            const write = saveDisplayConfiguration(synchronizedConfiguration);
            configurationWrite = write;
            try {
              await write;
            } finally {
              if (configurationWrite === write) configurationWrite = null;
            }
          }
          if (!active) return;
          lastValidConfiguration = synchronizedConfiguration;
          setState((current) =>
            current.kind === "linked" &&
            current.credential.deviceToken === credential.deviceToken
              ? {
                  ...current,
                  connection: "online",
                  configuration: synchronizedConfiguration,
                  configurationSync: "synced",
                }
              : current,
          );

          await new Promise<void>((resolve) => {
            configurationTimer = setTimeout(
              resolve,
              CONFIGURATION_SYNC_INTERVAL_MS,
            );
          });
        } catch (error) {
          if (!active) return;
          if (error instanceof DisplayApiError && error.status === 401) {
            await invalidateCredential();
            return;
          }

          await recordRelevantDisplayError("configuration", error);

          const connectivityFailure =
            error instanceof DisplayApiError &&
            (error.status >= 500 ||
              error.code === "network_unavailable" ||
              error.code === "request_timeout");
          setState((current) =>
            current.kind === "linked" &&
            current.credential.deviceToken === credential.deviceToken
              ? {
                  ...current,
                  connection: connectivityFailure
                    ? "offline"
                    : current.connection,
                  configuration: lastValidConfiguration,
                  configurationSync: lastValidConfiguration
                    ? "cached"
                    : "unavailable",
                }
              : current,
          );

          await new Promise<void>((resolve) => {
            configurationTimer = setTimeout(
              resolve,
              CONFIGURATION_RETRY_INTERVAL_MS,
            );
          });
        }
      }
    }

    async function contentLoop() {
      while (active) {
        if (invalidating) return;
        try {
          const synchronization = synchronizeDisplayContent(credential);
          contentSynchronization = synchronization;
          try {
            await synchronization;
          } finally {
            if (contentSynchronization === synchronization) {
              contentSynchronization = null;
            }
          }
          if (!active) return;
          await new Promise<void>((resolve) => {
            contentTimer = setTimeout(resolve, CONTENT_SYNC_INTERVAL_MS);
          });
        } catch (error) {
          if (!active) return;
          if (error instanceof DisplayApiError && error.status === 401) {
            await invalidateCredential();
            return;
          }
          await recordRelevantDisplayError("content", error);
          await new Promise<void>((resolve) => {
            contentTimer = setTimeout(resolve, CONTENT_RETRY_INTERVAL_MS);
          });
        }
      }
    }

    void heartbeatLoop();
    void configurationLoop();
    void contentLoop();

    return () => {
      active = false;
      if (heartbeatTimer) clearTimeout(heartbeatTimer);
      if (configurationTimer) clearTimeout(configurationTimer);
      if (contentTimer) clearTimeout(contentTimer);
      if (invalidationTimer) clearTimeout(invalidationTimer);
    };
  }, [state.kind === "linked" ? state.credential.deviceToken : null]);

  return state;
}
