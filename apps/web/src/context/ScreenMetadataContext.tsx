import { createContext, useContext } from "react";

export type ScreenMetadata = {
  requiredPermissions: string[];
};

const ScreenMetadataContext = createContext<ScreenMetadata>({
  requiredPermissions: [],
});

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

export function useScreenMetadata() {
  return useContext(ScreenMetadataContext);
}
