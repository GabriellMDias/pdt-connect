export const API = {
  USERS: "/api/users",
  STORES: "/api/stores/options",
  CATALOG: "/api/permissions",
  USER: (id: number) => `/api/permissions/${id}`,
};

export const authHeaders = (token?: string | null) => ({
  "Content-Type": "application/json",
  ...(token ? { Authorization: `Bearer ${token}` } : {}),
});

export class PermissionUserNotFound extends Error {}

export async function api<T>(input: RequestInfo, init?: RequestInit): Promise<T> {
  const res = await fetch(input, init);
  if (!res.ok) {
    if (res.status === 404) {
      const error = await res.json().catch(() => null);
      if (error?.code === "permission_user_not_found") throw new PermissionUserNotFound();
    }
    throw new Error(`HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}
