import { ProtectedFeatureRoute } from '@/src/features/auth/components/protected-feature-route';
import { NotaFiscalSaidaItemsScreen } from '@/src/features/nota-fiscal-saida/components/nota-fiscal-saida-items-screen';

export default function SaidaItemsRoute() {
  return (
    <ProtectedFeatureRoute>
      <NotaFiscalSaidaItemsScreen />
    </ProtectedFeatureRoute>
  );
}
