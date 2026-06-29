import { useMemo } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { protectedRoutes } from '../../routes/protectedRoutes';
import { filterRoutesByPermissions } from './filterRoutesByPermissions';

export function useVisibleMenuRoutes() {
  const { permissions, userId } = useAuth();

  return useMemo(() => {
    const userPermissions = Array.isArray(permissions) ? permissions : [];
    return filterRoutesByPermissions(protectedRoutes, userPermissions, userId);
  }, [permissions, userId]);
}
