import { ProtectedFeatureRoute } from '@/src/features/auth/components/protected-feature-route';
import { ConsumoCollectScreen } from '@/src/features/consumo/components/consumo-collect-screen';
import { STOCK_WRITE_OFFS } from '@/src/features/shared/stock-write-off/constants';

export default function PerdaCollectRoute() {
  return (
    <ProtectedFeatureRoute permissionCode={STOCK_WRITE_OFFS.loss.permission}>
      <ConsumoCollectScreen writeOffRoutine="loss" />
    </ProtectedFeatureRoute>
  );
}
