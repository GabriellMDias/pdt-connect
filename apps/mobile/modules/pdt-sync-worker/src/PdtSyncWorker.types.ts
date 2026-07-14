export type NativeSyncMechanism = 'uidt' | 'work_manager';

export type NativeSyncEnqueueResult = {
  mechanism: NativeSyncMechanism;
  scheduled: boolean;
};

export type NativeSyncStatus = {
  mechanism: NativeSyncMechanism | 'none';
  state: string;
};
