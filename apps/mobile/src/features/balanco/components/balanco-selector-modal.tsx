import { OperationalSelectModal } from '@/src/features/shared/operational-entry/components/operational-select-modal';
import type { LocalBalanceHeader } from '@/src/features/balanco/types';
import {
  formatBalanceOptionDescription,
  formatBalanceOptionLabel,
  formatBalanceStatus,
} from '@/src/features/balanco/utils';

type BalancoSelectorModalProps = {
  visible: boolean;
  balances: readonly LocalBalanceHeader[];
  selectedBalanceId: number | null;
  onChange: (balanceId: number) => void;
  onClose: () => void;
  onConfirm: () => void;
};

export function BalancoSelectorModal({
  visible,
  balances,
  selectedBalanceId,
  onChange,
  onClose,
  onConfirm,
}: BalancoSelectorModalProps) {
  return (
    <OperationalSelectModal
      emptyMessage="Nenhum balanço em aberto encontrado para a loja atual."
      eyebrow="Balanço"
      options={balances.map((balance) => ({
        value: balance.id,
        label: formatBalanceOptionLabel(balance),
        description: `${formatBalanceOptionDescription(balance)} • ${formatBalanceStatus(balance.statusCode)}`,
        searchText: `${balance.id} ${balance.description} ${balance.stockLabel}`,
      }))}
      searchable
      searchPlaceholder="Pesquisar por número, descrição ou estoque"
      selectLabel="Balanço"
      selectPlaceholder="Selecionar balanço"
      subtitle="Escolha o balanço em aberto que receberá a coleta."
      title="Novo lançamento"
      value={selectedBalanceId}
      visible={visible}
      onChange={onChange}
      onClose={onClose}
      onConfirm={onConfirm}
    />
  );
}
