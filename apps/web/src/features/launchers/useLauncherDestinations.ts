import { useCallback, useEffect, useMemo, useState } from "react";
import {
  launcherMenuTargets,
  type LauncherMenuSection,
} from "../report-builder/launcher-menu";
import {
  LAUNCHER_MENU_SECTIONS_CHANGED,
  menuSectionsApi,
} from "./menu-sections-api";

export function useLauncherDestinations(token?: string | null) {
  const [sections, setSections] = useState<LauncherMenuSection[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const reload = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      try {
        const next = await menuSectionsApi.list(token, signal);
        if (!signal?.aborted) {
          setSections(next);
          setError("");
        }
      } catch (cause) {
        if (!signal?.aborted)
          setError(
            cause instanceof Error
              ? cause.message
              : "Falha ao carregar destinos.",
          );
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [token],
  );
  useEffect(() => {
    const controller = new AbortController();
    void reload(controller.signal);
    const refresh = () => void reload(controller.signal);
    window.addEventListener(LAUNCHER_MENU_SECTIONS_CHANGED, refresh);
    return () => {
      controller.abort();
      window.removeEventListener(LAUNCHER_MENU_SECTIONS_CHANGED, refresh);
    };
  }, [reload]);
  const targets = useMemo(() => launcherMenuTargets(sections), [sections]);
  return { sections, targets, loading, error, reload };
}
