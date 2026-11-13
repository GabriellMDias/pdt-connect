import { createContext, useContext } from "react";

export type ScreenMetadata = {
  requiredPermissions: string[];
};

export const ScreenMetadataContext = createContext<ScreenMetadata>({
  requiredPermissions: [],
});

export function useScreenMetadata() {
  return useContext(ScreenMetadataContext);
}
