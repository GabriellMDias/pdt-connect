import { ProtectedFeatureRoute } from '@/src/features/auth/components/protected-feature-route';
import { ConsumoScreen } from '@/src/features/consumo/components/consumo-screen';

export default function ConsumoRoute() {
  return <ProtectedFeatureRoute permissionCode="stock-consumption:consultar">
    <ConsumoScreen />
  </ProtectedFeatureRoute>;
}
