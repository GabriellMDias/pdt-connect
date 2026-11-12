import { useLocalSearchParams } from 'expo-router';
import { useAuthStore } from '@/src/features/auth/store/use-auth-store';
import { ProductBarcodeScannerScreen } from '@/src/features/shared/products/components/product-barcode-scanner-screen';
import { STOCK_WRITE_OFFS, type StockWriteOffRoutine } from '@/src/features/shared/stock-write-off/constants';

function parseSingleParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] ?? '' : value ?? '';
}

function parsePositiveInt(value: string | string[] | undefined) {
  const parsed = Number(parseSingleParam(value));
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

export function ConsumoBarcodeScannerScreen({ writeOffRoutine }: { writeOffRoutine?: StockWriteOffRoutine }) {
  const params = useLocalSearchParams<{
    storeId?: string | string[];
    reasonId?: string | string[];
  }>();

  const currentStoreId = useAuthStore((state) => state.currentStoreId);
  const storeId = writeOffRoutine ? currentStoreId : parsePositiveInt(params.storeId);
  const reasonId = parsePositiveInt(params.reasonId);
  const slug = writeOffRoutine ? STOCK_WRITE_OFFS[writeOffRoutine].slug : 'consumo';

  return (
    <ProductBarcodeScannerScreen
      contextKey={storeId && reasonId ? `${slug}:${storeId}:${reasonId}` : `${slug}:unknown`}
      storeId={storeId}
      title="Ler código de barras"
      description={writeOffRoutine
        ? `Aponte a câmera para o código de barras do produto da ${slug}.`
        : 'Aponte a câmera para o código de barras do produto do consumo.'}
    />
  );
}
