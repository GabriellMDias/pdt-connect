export const SECRET_MASK = "********";

// Proteção visual também para códigos antigos. A API decide quais valores
// podem sair do servidor e nunca depende desta heurística.
export function isSensitiveParameter(code: string) {
  return /(password|senha|secret|token|api[_.-]?key|access[_.-]?key)/i.test(code);
}

export function isSecretPlaceholder(value: unknown) {
  return typeof value === "string" && value.trim() === SECRET_MASK;
}
