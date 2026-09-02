type TransmissionLogLevel = 'info' | 'warn' | 'error';

type TransmissionLogContext = Record<
  string,
  string | number | boolean | null | readonly string[] | undefined
>;

function normalizeError(error: unknown): Record<string, string | number | null> {
  if (!error || typeof error !== 'object') {
    return {
      errorName: 'UnknownError',
      errorMessage: typeof error === 'string' ? error : String(error),
      errorCode: null,
      httpStatus: null,
    };
  }
  const candidate = error as {
    name?: unknown;
    message?: unknown;
    code?: unknown;
    response?: { status?: unknown };
  };
  return {
    errorName: typeof candidate.name === 'string' ? candidate.name : 'Error',
    errorMessage:
      typeof candidate.message === 'string'
        ? candidate.message
        : 'Falha sem mensagem serializável.',
    errorCode:
      typeof candidate.code === 'string' || typeof candidate.code === 'number'
        ? String(candidate.code)
        : null,
    httpStatus:
      typeof candidate.response?.status === 'number'
        ? candidate.response.status
        : null,
  };
}

export function logTransmissionEvent(
  level: TransmissionLogLevel,
  event: string,
  context: TransmissionLogContext = {},
  error?: unknown,
): void {
  const entry = {
    timestamp: new Date().toISOString(),
    event,
    ...context,
    ...(error === undefined ? {} : normalizeError(error)),
  };
  const message = `[mobile-transmission] ${JSON.stringify(entry)}`;
  if (level === 'error') {
    console.error(message);
  } else if (level === 'warn') {
    console.warn(message);
  } else {
    console.info(message);
  }
}
