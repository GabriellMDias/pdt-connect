import { ConsumoBarcodeScannerScreen } from '@/src/features/consumo/components/consumo-barcode-scanner-screen';
import { ProtectedFeatureRoute } from '@/src/features/auth/components/protected-feature-route';

export default function ConsumoScanRoute() {
  return <ProtectedFeatureRoute permissionCode="stock-consumption:consultar">
    <ConsumoBarcodeScannerScreen />
  </ProtectedFeatureRoute>;
}
