import { ProtectedFeatureRoute } from '@/src/features/auth/components/protected-feature-route';
import { ConsumoCollectScreen } from '@/src/features/consumo/components/consumo-collect-screen';

export default function ConsumoCollectRoute() {
  return <ProtectedFeatureRoute permissionCode="stock-consumption:consultar">
    <ConsumoCollectScreen />
  </ProtectedFeatureRoute>;
}
