import { MovementListItem } from '@/src/features/shared/stock-movement/components/movement-list-item';
import type { LocalConsumoEntry } from '@/src/features/consumo/types';
import type { LocalStockWriteOffEntry } from '@/src/features/shared/stock-write-off/data/stock-write-off-db';
import { STOCK_WRITE_OFFS, type StockWriteOffRoutine } from '@/src/features/shared/stock-write-off/constants';

type ConsumoListItemProps = {
  entry: LocalConsumoEntry | LocalStockWriteOffEntry;
  writeOffRoutine?: StockWriteOffRoutine;
  onRemove: (entry: LocalConsumoEntry) => void;
};

export function ConsumoListItem({ entry, onRemove, writeOffRoutine }: ConsumoListItemProps) {
  if (writeOffRoutine) {
    return <MovementListItem
      entry={entry}
      reasonLabel={`Motivo de ${STOCK_WRITE_OFFS[writeOffRoutine].slug}`}
      deleteTitle="Excluir coleta"
      onRemove={onRemove}
    />;
  }
  return <MovementListItem entry={entry} reasonLabel="Tipo Consumo" onRemove={onRemove} />;
}
