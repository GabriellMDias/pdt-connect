package expo.modules.pdtsyncworker

import android.app.job.JobInfo
import android.app.job.JobScheduler
import android.content.ComponentName
import android.content.Context
import android.os.Build
import android.os.PersistableBundle
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.OutOfQuotaPolicy
import androidx.work.WorkManager
import androidx.work.workDataOf
import java.util.concurrent.TimeUnit

internal object PdtSyncScheduler {
  const val INPUT_JOB_ID = "pdt_sync_job_id"
  const val INPUT_JOB_TYPE = "pdt_background_job_type"
  private const val UNIQUE_WORK_NAME = "pdt-connect-heavy-background-job"
  private const val UIDT_JOB_ID = 0x504454

  fun enqueue(context: Context, jobType: String, jobId: String): Map<String, Any> {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      try {
        val scheduler = context.getSystemService(Context.JOB_SCHEDULER_SERVICE) as JobScheduler
        val pending = scheduler.getPendingJob(UIDT_JOB_ID)
        if (pending == null) {
          val extras = PersistableBundle().apply {
            putString(INPUT_JOB_ID, jobId)
            putString(INPUT_JOB_TYPE, jobType)
          }
          val jobInfo = JobInfo.Builder(
            UIDT_JOB_ID,
            ComponentName(context, PdtSyncTransferJobService::class.java),
          )
            .setExtras(extras)
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
            .setBackoffCriteria(30_000L, JobInfo.BACKOFF_POLICY_EXPONENTIAL)
            .setPersisted(true)
            .setUserInitiated(true)
            .build()
          if (scheduler.schedule(jobInfo) == JobScheduler.RESULT_SUCCESS) {
            return mapOf("mechanism" to "uidt", "scheduled" to true)
          }
        }
      } catch (_: Throwable) {
        // The fallback below covers devices that reject UIDT scheduling.
      }
    }

    val request = OneTimeWorkRequestBuilder<PdtSyncWorker>()
      .setInputData(workDataOf(INPUT_JOB_ID to jobId, INPUT_JOB_TYPE to jobType))
      .setConstraints(
        Constraints.Builder()
          .setRequiredNetworkType(NetworkType.CONNECTED)
          .build(),
      )
      .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
      .setExpedited(OutOfQuotaPolicy.RUN_AS_NON_EXPEDITED_WORK_REQUEST)
      .build()
    WorkManager.getInstance(context).enqueueUniqueWork(
      UNIQUE_WORK_NAME,
      ExistingWorkPolicy.APPEND_OR_REPLACE,
      request,
    )
    return mapOf("mechanism" to "work_manager", "scheduled" to true)
  }

  fun cancel(context: Context) {
    (context.getSystemService(Context.JOB_SCHEDULER_SERVICE) as JobScheduler).cancel(UIDT_JOB_ID)
    WorkManager.getInstance(context).cancelUniqueWork(UNIQUE_WORK_NAME)
    SyncExecutionRegistry.cancelAll()
  }

  fun getStatus(context: Context): Map<String, String> {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      val scheduler = context.getSystemService(Context.JOB_SCHEDULER_SERVICE) as JobScheduler
      if (scheduler.getPendingJob(UIDT_JOB_ID) != null) {
        return mapOf("mechanism" to "uidt", "state" to "scheduled")
      }
    }
    val work = WorkManager.getInstance(context)
      .getWorkInfosForUniqueWork(UNIQUE_WORK_NAME)
      .get(2, TimeUnit.SECONDS)
      .firstOrNull()
    return if (work == null) {
      mapOf("mechanism" to "none", "state" to "idle")
    } else {
      mapOf("mechanism" to "work_manager", "state" to work.state.name.lowercase())
    }
  }
}
