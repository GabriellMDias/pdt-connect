export function storageBytes(value: string | null | undefined) {
  if (value == null || !/^\d+$/.test(value)) return 'Indisponível';
  const bytes = BigInt(value);
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB'];
  let unit = 0; let divisor = 1n;
  while (unit < units.length - 1 && bytes >= divisor * 1024n) { divisor *= 1024n; unit++; }
  const scaled = bytes * 100n / divisor;
  return `${scaled / 100n}${unit ? ',' + (scaled % 100n).toString().padStart(2, '0') : ''} ${units[unit]}`;
}
