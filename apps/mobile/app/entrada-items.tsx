import { ProtectedFeatureRoute } from '@/src/features/auth/components/protected-feature-route';
import { NotaFiscalEntradaItemsScreen } from '@/src/features/nota-fiscal-entrada/components/nota-fiscal-entrada-items-screen';

export default function EntradaItemsRoute() {
  return (
    <ProtectedFeatureRoute>
      <NotaFiscalEntradaItemsScreen />
    </ProtectedFeatureRoute>
  );
}
