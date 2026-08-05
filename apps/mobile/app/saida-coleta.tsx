import { ProtectedFeatureRoute } from '@/src/features/auth/components/protected-feature-route';
import { NotaFiscalSaidaCollectScreen } from '@/src/features/nota-fiscal-saida/components/nota-fiscal-saida-collect-screen';

export default function SaidaColetaRoute() {
  return (
    <ProtectedFeatureRoute>
      <NotaFiscalSaidaCollectScreen />
    </ProtectedFeatureRoute>
  );
}
