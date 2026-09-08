export const MEBIBYTE = 1024 * 1024;

export type StoragePolicy = Readonly<{
  minimumReserveRatio: number;
  allocationSafetyMarginRatio: number;
}>;

export const DEFAULT_STORAGE_POLICY: StoragePolicy = Object.freeze({
  minimumReserveRatio: 0.15,
  allocationSafetyMarginRatio: 0.05,
});

export type StorageCapacityInput = {
  totalBytes: number | null;
  availableBytes: number | null;
  appStorageBytes: number | null;
  temporaryBytes: number | null;
};

export type StorageCapacity = {
  totalBytes: number;
  availableBytes: number;
  appStorageBytes: number;
  temporaryBytes: number;
  minimumReserveBytes: number;
  usableBytes: number;
};

export type StorageAllocationFailure =
  | "INSUFFICIENT_SPACE"
  | "INVALID_BYTES_REQUIRED"
  | "STORAGE_UNAVAILABLE";

export type StorageAllocationDecision = {
  allowed: boolean;
  reason: StorageAllocationFailure | null;
  bytesRequired: number;
  safetyMarginBytes: number;
  requiredWithSafetyMarginBytes: number;
  capacity: StorageCapacity | null;
};

function isValidByteCount(value: number | null): value is number {
  return (
    value !== null &&
    Number.isSafeInteger(value) &&
    Number.isFinite(value) &&
    value >= 0
  );
}

function isValidPolicy(policy: StoragePolicy): boolean {
  return (
    Number.isFinite(policy.minimumReserveRatio) &&
    policy.minimumReserveRatio >= 0 &&
    policy.minimumReserveRatio < 1 &&
    Number.isFinite(policy.allocationSafetyMarginRatio) &&
    policy.allocationSafetyMarginRatio >= 0 &&
    policy.allocationSafetyMarginRatio < 1
  );
}

export function calculateStorageCapacity(
  input: StorageCapacityInput,
  policy: StoragePolicy = DEFAULT_STORAGE_POLICY,
): StorageCapacity | null {
  if (
    !isValidPolicy(policy) ||
    !isValidByteCount(input.totalBytes) ||
    input.totalBytes === 0 ||
    !isValidByteCount(input.availableBytes) ||
    !isValidByteCount(input.appStorageBytes) ||
    !isValidByteCount(input.temporaryBytes) ||
    input.availableBytes > input.totalBytes ||
    input.appStorageBytes > input.totalBytes ||
    input.temporaryBytes > input.appStorageBytes
  ) {
    return null;
  }

  const minimumReserveBytes = Math.ceil(
    input.totalBytes * policy.minimumReserveRatio,
  );

  return {
    totalBytes: input.totalBytes,
    availableBytes: input.availableBytes,
    appStorageBytes: input.appStorageBytes,
    temporaryBytes: input.temporaryBytes,
    minimumReserveBytes,
    usableBytes: Math.max(0, input.availableBytes - minimumReserveBytes),
  };
}

export function evaluateStorageAllocation(
  input: StorageCapacityInput,
  bytesRequired: number,
  policy: StoragePolicy = DEFAULT_STORAGE_POLICY,
): StorageAllocationDecision {
  if (!isValidByteCount(bytesRequired) || bytesRequired === 0) {
    return {
      allowed: false,
      reason: "INVALID_BYTES_REQUIRED",
      bytesRequired,
      safetyMarginBytes: 0,
      requiredWithSafetyMarginBytes: 0,
      capacity: null,
    };
  }

  const capacity = calculateStorageCapacity(input, policy);
  if (!capacity) {
    return {
      allowed: false,
      reason: "STORAGE_UNAVAILABLE",
      bytesRequired,
      safetyMarginBytes: 0,
      requiredWithSafetyMarginBytes: bytesRequired,
      capacity: null,
    };
  }

  const safetyMarginBytes = Math.ceil(
    bytesRequired * policy.allocationSafetyMarginRatio,
  );
  const requiredWithSafetyMarginBytes = bytesRequired + safetyMarginBytes;
  if (!Number.isSafeInteger(requiredWithSafetyMarginBytes)) {
    return {
      allowed: false,
      reason: "INVALID_BYTES_REQUIRED",
      bytesRequired,
      safetyMarginBytes: 0,
      requiredWithSafetyMarginBytes: 0,
      capacity: null,
    };
  }
  const allowed = requiredWithSafetyMarginBytes <= capacity.usableBytes;

  return {
    allowed,
    reason: allowed ? null : "INSUFFICIENT_SPACE",
    bytesRequired,
    safetyMarginBytes,
    requiredWithSafetyMarginBytes,
    capacity,
  };
}
