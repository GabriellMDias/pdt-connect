import type { ReactNode } from 'react';
import { Redirect } from 'expo-router';
import { hasLocalPermission } from '@/src/features/auth/permissions/permission-access';
import { useAuthStore } from '@/src/features/auth/store/use-auth-store';

export function ProtectedFeatureRoute(props: {
  children: ReactNode;
  permissionCode?: string;
}) {
  const status = useAuthStore((state) => state.status);
  const readiness = useAuthStore((state) => state.appReadinessStatus);
  const userId = useAuthStore((state) => state.currentUser?.id ?? -1);
  const storeId = useAuthStore((state) => state.currentStoreId);
  const scopes = useAuthStore((state) => state.permissionScopes);

  if (status !== 'authenticated') return <Redirect href="/" />;
  if (readiness === 'loading') return null;
  if (
    props.permissionCode &&
    !hasLocalPermission({
      userId,
      storeId,
      scopes,
      permissionCode: props.permissionCode,
    })
  ) {
    return <Redirect href="/home" />;
  }
  return props.children;
}
