package expo.modules.pdtsyncworker

import android.app.job.JobParameters
import android.app.job.JobService
import android.os.Build
import java.util.UUID
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

class PdtSyncTransferJobService : JobService() {
  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
  private var activeExecutionId: String? = null
  private var activeJob: Job? = null

  override fun onStartJob(params: JobParameters): Boolean {
    val jobId = params.extras.getString(PdtSyncScheduler.INPUT_JOB_ID)
      ?: return false
    val jobType = params.extras.getString(PdtSyncScheduler.INPUT_JOB_TYPE) ?: "sync"
    val executionId = UUID.randomUUID().toString()
    activeExecutionId = executionId
    val completion = SyncExecutionRegistry.register(executionId)

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      setNotification(
        params,
        PdtSyncNotifications.NOTIFICATION_ID,
        PdtSyncNotifications.build(
          this,
          jobType,
          if (jobType == "transmission") "Preparando a transmissão..." else "Preparando a sincronização...",
        ),
        JOB_END_NOTIFICATION_POLICY_REMOVE,
      )
    }

    activeJob = scope.launch {
      try {
        startService(
          PdtSyncHeadlessTaskService.createIntent(
            this@PdtSyncTransferJobService,
            jobType,
            jobId,
            executionId,
          ),
        )
        val result = completion.await()
        jobFinished(params, result.retry)
      } catch (_: Throwable) {
        jobFinished(params, true)
      } finally {
        SyncExecutionRegistry.abandon(executionId)
        activeExecutionId = null
      }
    }
    return true
  }

  override fun onStopJob(params: JobParameters): Boolean {
    activeJob?.cancel()
    activeExecutionId?.let(SyncExecutionRegistry::abandon)
    activeExecutionId = null
    return true
  }

  override fun onDestroy() {
    scope.cancel()
    super.onDestroy()
  }
}
