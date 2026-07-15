import { RuptureBarcodeScannerScreen } from '@/src/features/rupture/components/rupture-barcode-scanner-screen';
import { ProtectedFeatureRoute } from '@/src/features/auth/components/protected-feature-route';

export default function RuptureScanRoute() {
  return <ProtectedFeatureRoute permissionCode="ruptura:atualizar-prateleira">
    <RuptureBarcodeScannerScreen />
  </ProtectedFeatureRoute>;
}
