import { ProtectedFeatureRoute } from '@/src/features/auth/components/protected-feature-route';
import { NotaFiscalEntradaBarcodeScannerScreen } from '@/src/features/nota-fiscal-entrada/components/nota-fiscal-entrada-barcode-scanner-screen';

export default function EntradaScanRoute() {
  return (
    <ProtectedFeatureRoute>
      <NotaFiscalEntradaBarcodeScannerScreen />
    </ProtectedFeatureRoute>
  );
}
