import { ScreenMetadataContext, type ScreenMetadata } from "./use-screen-metadata";
export type { ScreenMetadata } from "./use-screen-metadata";

export function ScreenMetadataProvider({
  requiredPermissions,
  children,
}: ScreenMetadata & { children: React.ReactNode }) {
  return (
    <ScreenMetadataContext.Provider value={{ requiredPermissions }}>
      {children}
    </ScreenMetadataContext.Provider>
  );
}
