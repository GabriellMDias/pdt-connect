export function redactSensitive(value: string): string {
  return value
    .replace(/(password|senha)\s*[=:]\s*[^\s,;]+/gi, "$1=[REDACTED]")
    .replace(/(postgres(?:ql)?:\/\/[^:\s/]+:)[^@\s]+@/gi, "$1[REDACTED]@");
}

export function technicalErrorMessage(error: unknown): string {
  return redactSensitive(error instanceof Error ? error.message : String(error));
}

export function technicalErrorStack(error: unknown): string | undefined {
  return error instanceof Error ? redactSensitive(error.stack ?? "") : undefined;
}
