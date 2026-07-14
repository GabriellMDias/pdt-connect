import { NativeModule, requireOptionalNativeModule } from 'expo';
import type {
  NativeSyncEnqueueResult,
  NativeSyncStatus,
} from './PdtSyncWorker.types';

declare class PdtSyncWorkerModule extends NativeModule {
  enqueueSync(jobId: string): Promise<NativeSyncEnqueueResult>;
  cancelSync(): Promise<void>;
  getSyncStatus(): Promise<NativeSyncStatus>;
  completeExecution(
    executionId: string,
    success: boolean,
    retry: boolean,
    detail: string,
  ): Promise<void>;
  updateProgress(
    executionId: string,
    detail: string,
    completed: number,
    total: number,
  ): Promise<void>;
}

export default requireOptionalNativeModule<PdtSyncWorkerModule>('PdtSyncWorker');
