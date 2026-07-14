package expo.modules.pdtsyncworker

import android.content.Context
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import java.util.UUID
import kotlinx.coroutines.withTimeoutOrNull

class PdtSyncWorker(
  appContext: Context,
  workerParams: WorkerParameters,
) : CoroutineWorker(appContext, workerParams) {
  override suspend fun doWork(): Result {
    val jobId = inputData.getString(PdtSyncScheduler.INPUT_JOB_ID) ?: return Result.failure()
    val executionId = UUID.randomUUID().toString()
    val completion = SyncExecutionRegistry.register(executionId)

    setForeground(
      PdtSyncNotifications.foregroundInfo(
        applicationContext,
        "Preparando a sincronizacao...",
      ),
    )

    return try {
      applicationContext.startService(
        PdtSyncHeadlessTaskService.createIntent(applicationContext, jobId, executionId),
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
