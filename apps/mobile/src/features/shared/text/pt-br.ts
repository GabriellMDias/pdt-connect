const ptBrIntegerFormatter = new Intl.NumberFormat('pt-BR', {
  maximumFractionDigits: 0,
});

export function formatPtBrCount(
  count: number,
  singular: string,
  plural: string,
): string {
  const label = count === 1 ? singular : plural;
  return `${ptBrIntegerFormatter.format(count)} ${label}`;
}
