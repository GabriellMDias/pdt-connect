import type { AxiosRequestConfig } from "axios";
import {
  loadDeviceNamePreference,
  saveDeviceNamePreference,
} from "@/src/features/device-auth/services/device-metadata.service";
import {
  deviceRequest,
  hasUsableDeviceCredential,
} from "@/src/features/device-auth/services/device-credential.service";
import {
  synchronizePendingDeviceName,
  type DeviceNameSyncResult,
} from "@/src/features/device-auth/services/device-name-policy";

type UpdateDeviceNameResponse = {
  name: string;
  updatedAt: string;
  changed: boolean;
};

export async function syncPendingDeviceNameBestEffort(
  signal?: AxiosRequestConfig["signal"],
): Promise<DeviceNameSyncResult> {
  return synchronizePendingDeviceName({
    load: loadDeviceNamePreference,
    save: saveDeviceNamePreference,
    updateRemote: async (name) => {
      if (!(await hasUsableDeviceCredential())) {
        throw new Error("device_credential_unavailable");
      }
      return deviceRequest<UpdateDeviceNameResponse>({
        method: "PATCH",
        url: "/mobile/devices/me",
        data: { name },
        signal,
      });
    },
    now: () => new Date().toISOString(),
  });
}
