package expo.modules.pdtsyncworker

import android.content.Context
import androidx.work.CoroutineWorker
import androidx.work.ForegroundInfo
import androidx.work.WorkerParameters
import java.util.UUID
import kotlinx.coroutines.withTimeoutOrNull

class PdtSyncWorker(
  appContext: Context,
  workerParams: WorkerParameters,
) : CoroutineWorker(appContext, workerParams) {
  override suspend fun getForegroundInfo(): ForegroundInfo {
    val jobType = inputData.getString(PdtSyncScheduler.INPUT_JOB_TYPE) ?: "sync"
    return PdtSyncNotifications.foregroundInfo(
      applicationContext,
      jobType,
      if (jobType == "transmission") "Preparando a transmissão..." else "Preparando a sincronização...",
    )
  }

  override suspend fun doWork(): Result {
    val jobId = inputData.getString(PdtSyncScheduler.INPUT_JOB_ID) ?: return Result.failure()
    val jobType = inputData.getString(PdtSyncScheduler.INPUT_JOB_TYPE) ?: "sync"
    val executionId = UUID.randomUUID().toString()
    val completion = SyncExecutionRegistry.register(executionId)

    setForeground(getForegroundInfo())

    return try {
      applicationContext.startService(
        PdtSyncHeadlessTaskService.createIntent(applicationContext, jobType, jobId, executionId),
      )
      val result = withTimeoutOrNull(5 * 60 * 60 * 1000L) { completion.await() }
        ?: SyncExecutionResult(success = false, retry = true)
      when {
        result.success -> Result.success()
        result.retry -> Result.retry()
        else -> Result.failure()
      }
    } catch (_: Throwable) {
      Result.retry()
    } finally {
      SyncExecutionRegistry.abandon(executionId)
    }
  }
}
