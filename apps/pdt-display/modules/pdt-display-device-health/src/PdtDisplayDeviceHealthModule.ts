import { NativeModule, requireOptionalNativeModule } from "expo";

export type NativeMemoryInfo = {
  totalMemoryBytes: number;
  availableMemoryBytes: number;
  lowMemory: boolean;
};

declare class PdtDisplayDeviceHealthModule extends NativeModule {
  getMemoryInfo(): NativeMemoryInfo;
  sha256File(uri: string): Promise<string>;
}

export default requireOptionalNativeModule<PdtDisplayDeviceHealthModule>(
  "PdtDisplayDeviceHealth",
);
