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
      PdtSyncScheduler.enqueue(context, jobId)
    }

    AsyncFunction("cancelSync") {
      val context = requireNotNull(appContext.reactContext?.applicationContext) {
        "Android application context is unavailable"
      }
      PdtSyncScheduler.cancel(context)
    }

    AsyncFunction("getSyncStatus") {
      val context = requireNotNull(appContext.reactContext?.applicationContext) {
        "Android application context is unavailable"
      }
      PdtSyncScheduler.getStatus(context)
    }

    AsyncFunction("completeExecution") {
        executionId: String,
        success: Boolean,
        retry: Boolean,
        detail: String ->
      val context = requireNotNull(appContext.reactContext?.applicationContext) {
        "Android application context is unavailable"
      }
      PdtSyncNotifications.showStatus(context, detail)
      SyncExecutionRegistry.complete(
        executionId,
        SyncExecutionResult(success = success, retry = retry),
      )
    }

    AsyncFunction("updateProgress") {
        executionId: String,
        detail: String,
        completed: Int,
        total: Int ->
      val context = requireNotNull(appContext.reactContext?.applicationContext) {
        "Android application context is unavailable"
      }
      PdtSyncNotifications.update(context, detail, completed, total)
    }
  }
}
