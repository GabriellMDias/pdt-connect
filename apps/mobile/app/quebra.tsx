import { ProtectedFeatureRoute } from '@/src/features/auth/components/protected-feature-route';
import { ConsumoScreen } from '@/src/features/consumo/components/consumo-screen';
import { STOCK_WRITE_OFFS } from '@/src/features/shared/stock-write-off/constants';

export default function QuebraRoute() {
  return (
    <ProtectedFeatureRoute permissionCode={STOCK_WRITE_OFFS.breakage.permission}>
      <ConsumoScreen writeOffRoutine="breakage" />
    </ProtectedFeatureRoute>
  );
}
