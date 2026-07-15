package expo.modules.pdtsyncworker

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class PdtSyncWorkerModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("PdtSyncWorker")

    AsyncFunction("enqueueSync") { jobId: String ->
      val context = requireNotNull(appContext.reactContext?.applicationContext) {
        "Android application context is unavailable"
      }
      PdtSyncScheduler.enqueue(context, "sync", jobId)
    }

    AsyncFunction("enqueueJob") { jobType: String, jobId: String ->
      val context = requireNotNull(appContext.reactContext?.applicationContext) {
        "Android application context is unavailable"
      }
      require(jobType == "sync" || jobType == "transmission") {
        "Unsupported background job type"
      }
      PdtSyncScheduler.enqueue(context, jobType, jobId)
    }

    AsyncFunction("cancelSync") {
      val context = requireNotNull(appContext.reactContext?.applicationContext) {
        "Android application context is unavailable"
      }
      PdtSyncScheduler.cancel(context)
      PdtSyncNotifications.showStatus(
        context,
        "sync",
        "Sincronização cancelada. Os itens pendentes foram preservados.",
      )
    }

    AsyncFunction("cancelJob") { jobType: String, detail: String ->
      val context = requireNotNull(appContext.reactContext?.applicationContext) {
        "Android application context is unavailable"
      }
      PdtSyncScheduler.cancel(context)
      PdtSyncNotifications.showStatus(context, jobType, detail)
    }

    AsyncFunction("getSyncStatus") {
      val context = requireNotNull(appContext.reactContext?.applicationContext) {
        "Android application context is unavailable"
      }
      PdtSyncScheduler.getStatus(context)
    }

    AsyncFunction("completeExecution") {
        executionId: String,
        jobType: String,
        success: Boolean,
        retry: Boolean,
        detail: String ->
      val context = requireNotNull(appContext.reactContext?.applicationContext) {
        "Android application context is unavailable"
      }
      PdtSyncNotifications.showStatus(context, jobType, detail)
      SyncExecutionRegistry.complete(
        executionId,
        SyncExecutionResult(success = success, retry = retry),
      )
    }

    AsyncFunction("updateProgress") {
        executionId: String,
        jobType: String,
        detail: String,
        completed: Int,
        total: Int ->
      val context = requireNotNull(appContext.reactContext?.applicationContext) {
        "Android application context is unavailable"
      }
      PdtSyncNotifications.update(context, jobType, detail, completed, total)
    }
  }
}
