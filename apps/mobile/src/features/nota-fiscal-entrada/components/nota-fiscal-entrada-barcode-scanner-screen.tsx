import { useLocalSearchParams } from 'expo-router';
import { useAuthStore } from '@/src/features/auth/store/use-auth-store';
import {
  buildNotaFiscalEntradaScanContextKey,
  parsePositiveIncomingInvoiceParam,
  parseSingleIncomingInvoiceParam,
} from '@/src/features/nota-fiscal-entrada/utils';
import { ProductBarcodeScannerScreen } from '@/src/features/shared/products/components/product-barcode-scanner-screen';

export function NotaFiscalEntradaBarcodeScannerScreen() {
  const params = useLocalSearchParams<{
    conferenceId?: string | string[];
    storeId?: string | string[];
  }>();
  const currentStoreId = useAuthStore((state) => state.currentStoreId);
  const conferenceId = parseSingleIncomingInvoiceParam(
    params.conferenceId,
  ).trim();
  const storeId =
    parsePositiveIncomingInvoiceParam(params.storeId) ?? currentStoreId;

  return (
    <ProductBarcodeScannerScreen
      contextKey={
        storeId && conferenceId
          ? buildNotaFiscalEntradaScanContextKey(storeId, conferenceId)
          : 'nota-fiscal-entrada:unknown'
      }
      description="Aponte a câmera para o código de barras do produto da Nota Fiscal."
      storeId={storeId}
      title="Ler produto da NF Entrada"
    />
  );
}
