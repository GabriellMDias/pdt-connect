export type DisplayStorageErrorCode =
  | "INSUFFICIENT_SPACE"
  | "STORAGE_UNAVAILABLE"
  | "INVALID_ALLOCATION_REQUEST"
  | "INVALID_TEMPORARY_FILE"
  | "STORAGE_READ_ERROR"
  | "STORAGE_WRITE_ERROR";

export type DisplayStorageDiagnosticError = {
  code: DisplayStorageErrorCode;
  message: string;
  occurredAt: string;
};

let lastStorageDiagnosticError: DisplayStorageDiagnosticError | null = null;

export class DisplayStorageError extends Error {
  readonly code: DisplayStorageErrorCode;
  readonly occurredAt: string;
  readonly cause?: unknown;

  constructor(
    code: DisplayStorageErrorCode,
    message: string,
    options?: { cause?: unknown; occurredAt?: string },
  ) {
    super(message);
    this.name = "DisplayStorageError";
    this.code = code;
    this.cause = options?.cause;
    this.occurredAt = options?.occurredAt ?? new Date().toISOString();
  }

  toDiagnostic(): DisplayStorageDiagnosticError {
    return {
      code: this.code,
      message: this.message.slice(0, 500),
      occurredAt: this.occurredAt,
    };
  }
}

export function recordStorageError(
  error: DisplayStorageError,
): DisplayStorageDiagnosticError {
  lastStorageDiagnosticError = error.toDiagnostic();
  return lastStorageDiagnosticError;
}

export function getLastStorageDiagnosticError(): DisplayStorageDiagnosticError | null {
  return lastStorageDiagnosticError;
}

export function clearLastStorageDiagnosticError(): void {
  lastStorageDiagnosticError = null;
}
