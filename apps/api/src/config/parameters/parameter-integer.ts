// Number sozinho pode arredondar uma fração para um inteiro seguro ou até zero.
// Mantenha a sintaxe numérica legada, mas confira os dígitos descartados ao
// deslocar a vírgula pelo expoente, sem expandir potências fornecidas pelo cliente.
export function parseParameterInteger(raw: string): number | null {
  const text = raw.trim();
  const value = Number(text);
  if (!Number.isSafeInteger(value)) return null;
  if (/^0[xob]/i.test(text)) return value;

  const [coefficient, exponent = "0"] = text.split(/[eE]/);
  const [whole, fraction = ""] = coefficient.split(".");
  const places = fraction.length - Number(exponent);
  if (places > 0 && /[1-9]/.test((whole + fraction).slice(-places))) return null;
  return value;
}
