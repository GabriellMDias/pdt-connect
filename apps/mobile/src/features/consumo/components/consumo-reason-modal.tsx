import type { LocalConsumptionReason } from '@/src/features/consumo/types';
import { MovementReasonModal } from '@/src/features/shared/stock-movement/components/movement-reason-modal';
import { STOCK_WRITE_OFFS, type StockWriteOffRoutine } from '@/src/features/shared/stock-write-off/constants';

type ConsumoReasonModalProps = {
  writeOffRoutine?: StockWriteOffRoutine;
  visible: boolean;
  reasons: readonly LocalConsumptionReason[];
  selectedReasonId: number | null;
  onSelectReason: (reasonId: number) => void;
  onClose: () => void;
  onConfirm: () => void;
};

export function ConsumoReasonModal({
  writeOffRoutine,
  visible,
  reasons,
  selectedReasonId,
  onSelectReason,
  onClose,
  onConfirm,
}: ConsumoReasonModalProps) {
  const writeOff = writeOffRoutine ? STOCK_WRITE_OFFS[writeOffRoutine] : null;
  const reason = writeOff ? `motivo de ${writeOff.slug}` : 'tipo de consumo';
  return (
    <MovementReasonModal
      eyebrow={writeOff?.label ?? 'Consumo'}
      emptyMessage={`Execute a sincronização global antes de lançar ${writeOff?.slug ?? 'consumo'}.`}
      reasons={reasons}
      selectLabel={writeOff ? `Motivo de ${writeOff.slug}` : 'Tipo de consumo'}
      selectPlaceholder={`Selecionar ${reason}`}
      selectedReasonId={selectedReasonId}
      subtitle={`Escolha o ${reason} antes de iniciar o lançamento.`}
      title={writeOff ? 'Selecionar motivo' : 'Selecionar tipo'}
      visible={visible}
      onClose={onClose}
      onConfirm={onConfirm}
      onSelectReason={onSelectReason}
    />
  );
}
