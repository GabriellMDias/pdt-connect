export function buildBarcodeLookupCandidates(value: string): string[] {
  const original = value.trim();
  if (!original) return [];

  const withoutLeadingZeros = /^\d+$/.test(original)
    ? original.replace(/^0+(?=\d)/, '')
    : original;

  return original === withoutLeadingZeros
    ? [original]
    : [original, withoutLeadingZeros];
}
