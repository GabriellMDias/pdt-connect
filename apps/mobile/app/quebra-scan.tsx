import { ProtectedFeatureRoute } from '@/src/features/auth/components/protected-feature-route';
import { ConsumoBarcodeScannerScreen } from '@/src/features/consumo/components/consumo-barcode-scanner-screen';
import { STOCK_WRITE_OFFS } from '@/src/features/shared/stock-write-off/constants';

export default function QuebraScanRoute() {
  return (
    <ProtectedFeatureRoute permissionCode={STOCK_WRITE_OFFS.breakage.permission}>
      <ConsumoBarcodeScannerScreen writeOffRoutine="breakage" />
    </ProtectedFeatureRoute>
  );
}
