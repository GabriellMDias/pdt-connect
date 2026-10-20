import React from 'react';
import DefaultButton from '../../../../components/inputs/DefaultButton';
import { jobsApi } from '../jobs/api';
import type { StorageUsage } from '../jobs/types';

const labels: Record<string, string> = { sped: 'SPEDs', 'display-media': 'Imagens e vídeos', 'product-images': 'Imagens de produtos', 'mobile-releases': 'APKs Mobile', 'display-releases': 'APKs Display', 'extra-uploads': 'Outros uploads' };
export function storageBytes(value: string | null | undefined) {
  if (value == null || !/^\d+$/.test(value)) return 'Indisponível';
  const bytes = BigInt(value);
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB'];
  let unit = 0; let divisor = 1n;
  while (unit < units.length - 1 && bytes >= divisor * 1024n) { divisor *= 1024n; unit++; }
  const scaled = bytes * 100n / divisor;
  return `${scaled / 100n}${unit ? ',' + (scaled % 100n).toString().padStart(2, '0') : ''} ${units[unit]}`;
}

export default function StorageUsagePanel({ token }: { token?: string | null }) {
  const [usage, setUsage] = React.useState<StorageUsage | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState(false);
  const load = React.useCallback(async () => {
    setLoading(true); setError(false);
    try { setUsage(await jobsApi.storageUsage(token)); }
    catch { setError(true); }
    finally { setLoading(false); }
  }, [token]);
  React.useEffect(() => { void load(); }, [load]);
  return <section aria-label="Espaço ocupado" className="space-y-3 rounded-xl border border-neutral-200 p-4 dark:border-neutral-700">
    <div className="flex items-center justify-between gap-3"><h3 className="font-semibold">Espaço ocupado e planejamento do backup</h3><DefaultButton onClick={() => void load()} disabled={loading}>{loading ? 'Calculando...' : 'Atualizar espaço'}</DefaultButton></div>
    {error ? <p role="alert" className="text-sm text-amber-700 dark:text-amber-300">Não foi possível atualizar a medição de espaço. Tente novamente.</p> : null}
    {usage ? <>
      <p className="text-xs">{usage.mode === 'centralized' ? 'Armazenamento centralizado' : 'Armazenamento legado — migração pendente'} · Medido em {new Date(usage.measuredAt).toLocaleString('pt-BR')} · Cache de até {usage.cacheSeconds} segundos.</p>
      {!usage.complete ? <p role="status" className="text-sm text-amber-700 dark:text-amber-300">Medição parcial: algum componente está indisponível. Valores desconhecidos não são considerados zero.</p> : null}
      <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
        {usage.domains.map((domain) => <div key={domain.name}><dt>{labels[domain.name] || domain.name}</dt><dd className="font-medium">{storageBytes(domain.bytes)}{domain.files !== null ? ` · ${domain.files} arquivo(s)` : ''}</dd></div>)}
        <div><dt>Banco principal (tamanho físico)</dt><dd className="font-medium">{storageBytes(usage.databaseBytes)}</dd></div>
        <div><dt>Arquivos adicionais do servidor</dt><dd className="font-medium">{storageBytes(usage.additionalFilesBytes)}</dd></div>
        <div><dt>Temporários</dt><dd className="font-medium">{storageBytes(usage.temporaryBytes)}</dd></div>
        <div><dt>Backups e preparo locais</dt><dd className="font-medium">{storageBytes(usage.localBackupArtifactsBytes)}</dd></div>
        <div><dt>Total ocupado de referência</dt><dd className="font-semibold">{storageBytes(usage.totalOccupiedReferenceBytes)}</dd></div>
        <div><dt>Referência para o próximo backup</dt><dd className="font-semibold">{storageBytes(usage.backup.referenceBytes)}</dd></div>
      </dl>
      <p className="text-xs text-neutral-500 dark:text-neutral-400">{usage.backup.note} A medição ocorre com o sistema em uso e pode variar.</p>
    </> : <p className="text-sm">{loading ? 'Medindo arquivos e banco...' : 'Medição ainda indisponível.'}</p>}
  </section>;
}
