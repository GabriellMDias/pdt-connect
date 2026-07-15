import { useEffect } from 'react';
import type { TransmissionRoutineCode } from '@/src/database/types';

type Listener = (routineCode: TransmissionRoutineCode) => void;
const listeners = new Set<Listener>();

export function notifyTransmissionDataChanged(
  routineCode: TransmissionRoutineCode,
): void {
  for (const listener of listeners) listener(routineCode);
}

export function useTransmissionDataRefresh(
  routineCode: TransmissionRoutineCode,
  refresh: () => void | Promise<void>,
): void {
  useEffect(() => {
    const listener: Listener = (changedRoutine) => {
      if (changedRoutine === routineCode) void refresh();
    };
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, [refresh, routineCode]);
}
