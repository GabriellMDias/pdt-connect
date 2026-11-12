export function todayWriteOffDate(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}

export function parseWriteOffDate(value: string): string | null {
  const parts = /^(\d{2})\/(\d{2})\/([1-9]\d{3})$/.exec(value.trim());
  if (!parts) return null;
  const iso = `${parts[3]}-${parts[2]}-${parts[1]}`;
  const date = new Date(`${iso}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === iso ? iso : null;
}

export function formatWriteOffDateInput(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 8);
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join('/');
}

export function currentWriteOffMovementDate(date: Date = new Date()): string {
  return parseWriteOffDate(todayWriteOffDate(date))!;
}
