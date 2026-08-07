import { ProtectedFeatureRoute } from '@/src/features/auth/components/protected-feature-route';
import { NotaFiscalEntradaScreen } from '@/src/features/nota-fiscal-entrada/components/nota-fiscal-entrada-screen';

export default function EntradaRoute() {
  return (
    <ProtectedFeatureRoute>
      <NotaFiscalEntradaScreen />
    </ProtectedFeatureRoute>
  );
}
