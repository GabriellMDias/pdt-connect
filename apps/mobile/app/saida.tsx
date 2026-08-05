import { ProtectedFeatureRoute } from '@/src/features/auth/components/protected-feature-route';
import { NotaFiscalSaidaScreen } from '@/src/features/nota-fiscal-saida/components/nota-fiscal-saida-screen';

export default function SaidaRoute() {
  return (
    <ProtectedFeatureRoute>
      <NotaFiscalSaidaScreen />
    </ProtectedFeatureRoute>
  );
}
