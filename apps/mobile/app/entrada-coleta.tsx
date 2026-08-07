import { ProtectedFeatureRoute } from '@/src/features/auth/components/protected-feature-route';
import { NotaFiscalEntradaCollectScreen } from '@/src/features/nota-fiscal-entrada/components/nota-fiscal-entrada-collect-screen';

export default function EntradaColetaRoute() {
  return (
    <ProtectedFeatureRoute>
      <NotaFiscalEntradaCollectScreen />
    </ProtectedFeatureRoute>
  );
}
