import { ProtectedFeatureRoute } from '@/src/features/auth/components/protected-feature-route';
import { NotaFiscalSaidaBarcodeScannerScreen } from '@/src/features/nota-fiscal-saida/components/nota-fiscal-saida-barcode-scanner-screen';

export default function SaidaScanRoute() {
  return (
    <ProtectedFeatureRoute>
      <NotaFiscalSaidaBarcodeScannerScreen />
    </ProtectedFeatureRoute>
  );
}
