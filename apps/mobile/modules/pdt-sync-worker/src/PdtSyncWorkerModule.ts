import { NativeModule, requireOptionalNativeModule } from 'expo';
import type {
  NativeSyncEnqueueResult,
  NativeSyncStatus,
} from './PdtSyncWorker.types';

declare class PdtSyncWorkerModule extends NativeModule {
  enqueueSync(jobId: string): Promise<NativeSyncEnqueueResult>;
  enqueueJob(
    jobType: 'sync' | 'transmission',
    jobId: string,
  ): Promise<NativeSyncEnqueueResult>;
  cancelSync(): Promise<void>;
  cancelJob(
    jobType: 'sync' | 'transmission',
    detail: string,
  ): Promise<void>;
  getSyncStatus(): Promise<NativeSyncStatus>;
  completeExecution(
    executionId: string,
    jobType: 'sync' | 'transmission',
    success: boolean,
    retry: boolean,
    detail: string,
  ): Promise<void>;
  updateProgress(
    executionId: string,
    jobType: 'sync' | 'transmission',
    detail: string,
    completed: number,
    total: number,
  ): Promise<void>;
}

export default requireOptionalNativeModule<PdtSyncWorkerModule>('PdtSyncWorker');
