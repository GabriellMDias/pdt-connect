import { useLocalSearchParams } from 'expo-router';
import { useAuthStore } from '@/src/features/auth/store/use-auth-store';
import {
  buildNotaFiscalSaidaScanContextKey,
  parsePositiveIntParam,
  parseSingleParam,
} from '@/src/features/nota-fiscal-saida/utils';
import { ProductBarcodeScannerScreen } from '@/src/features/shared/products/components/product-barcode-scanner-screen';

export function NotaFiscalSaidaBarcodeScannerScreen() {
  const params = useLocalSearchParams<{
    conferenceId?: string | string[];
    storeId?: string | string[];
  }>();
  const currentStoreId = useAuthStore((state) => state.currentStoreId);
  const conferenceId = parseSingleParam(params.conferenceId).trim();
  const storeId = parsePositiveIntParam(params.storeId) ?? currentStoreId;

  return (
    <ProductBarcodeScannerScreen
      contextKey={
        storeId && conferenceId
          ? buildNotaFiscalSaidaScanContextKey(storeId, conferenceId)
          : 'nota-fiscal-saída:unknown'
      }
      description="Aponte a câmera para o código de barras do produto da Nota Fiscal."
      storeId={storeId}
      title="Ler produto da NF Saída"
    />
  );
}
