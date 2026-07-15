import { ProtectedFeatureRoute } from '@/src/features/auth/components/protected-feature-route';
import { RuptureCollectScreen } from '@/src/features/rupture/components/rupture-collect-screen';

export default function RuptureCollectRoute() {
  return <ProtectedFeatureRoute permissionCode="ruptura:atualizar-prateleira">
    <RuptureCollectScreen />
  </ProtectedFeatureRoute>;
}
