// O rascunho continua textual durante toda a edição. A API normaliza o INT.
export function numericParameterText(type: "INT" | "DECIMAL", value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim().replace(",", ".");
  if (type === "DECIMAL") {
    return /^-?\d+(?:\.\d+)?$/.test(text) ? text : null;
  }

  // A conversão binária pode esconder uma fração. Verifique também a posição
  // do último dígito não nulo em relação ao ponto e ao expoente.
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(text) ||
      !Number.isSafeInteger(Number(text))) return null;
  const [coefficient, exponent = "0"] = text.split(/[eE]/);
  const [whole, fraction = ""] = coefficient.split(".");
  const places = fraction.length - Number(exponent);
  if (places > 0 && /[1-9]/.test((whole + fraction).slice(-places))) return null;
  return text;
}
