import { ProtectedFeatureRoute } from '@/src/features/auth/components/protected-feature-route';
import { RuptureScreen } from '@/src/features/rupture/components/rupture-screen';

export default function RuptureRoute() {
  return <ProtectedFeatureRoute permissionCode="ruptura:atualizar-prateleira">
    <RuptureScreen />
  </ProtectedFeatureRoute>;
}
