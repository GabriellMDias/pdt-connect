import type { TransmissionRoutineCode } from '@/src/database/types';

export type TransmissionRoutineDefinition = {
  code: TransmissionRoutineCode;
  label: string;
  eventTypePrefix: string;
};

const ROUTINES_BY_EVENT_NAMESPACE: Readonly<
  Record<string, TransmissionRoutineDefinition>
> = {
  rupture: {
    code: 'rupture',
    label: 'Perdas e quebras',
    eventTypePrefix: 'rupture.',
  },
  exchange: {
    code: 'exchange',
    label: 'Trocas',
    eventTypePrefix: 'exchange.',
  },
  consumption: {
    code: 'consumption',
    label: 'Consumos',
    eventTypePrefix: 'consumption.',
  },
  breakage: {
    code: 'breakage',
    label: 'Quebra',
    eventTypePrefix: 'breakage.',
  },
  loss: {
    code: 'loss',
    label: 'Perda',
    eventTypePrefix: 'loss.',
  },
  production: {
    code: 'production',
    label: 'Produção',
    eventTypePrefix: 'production.',
  },
  balance: {
    code: 'balance',
    label: 'Balanço',
    eventTypePrefix: 'balance.',
  },
  outgoing_invoice: {
    code: 'outgoing_invoice',
    label: 'Conferência de NF Saída',
    eventTypePrefix: 'outgoing_invoice.',
  },
  incoming_invoice: {
    code: 'incoming_invoice',
    label: 'Conferência de NF Entrada',
    eventTypePrefix: 'incoming_invoice.',
  },
};

export function resolveTransmissionRoutine(
  eventTypeOrPrefix: string | null | undefined,
): TransmissionRoutineDefinition | null {
  const namespace = eventTypeOrPrefix?.split('.')[0]?.trim() ?? '';
  return ROUTINES_BY_EVENT_NAMESPACE[namespace] ?? null;
}
