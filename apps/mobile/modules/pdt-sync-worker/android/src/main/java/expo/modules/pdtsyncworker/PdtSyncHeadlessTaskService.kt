package expo.modules.pdtsyncworker

import android.content.Intent
import com.facebook.react.HeadlessJsTaskService
import com.facebook.react.bridge.Arguments
import com.facebook.react.jstasks.HeadlessJsTaskConfig

class PdtSyncHeadlessTaskService : HeadlessJsTaskService() {
  override fun getTaskConfig(intent: Intent?): HeadlessJsTaskConfig? {
    val jobId = intent?.getStringExtra(EXTRA_JOB_ID) ?: return null
    val executionId = intent.getStringExtra(EXTRA_EXECUTION_ID) ?: return null
    val data = Arguments.createMap().apply {
      putString("jobId", jobId)
      putString("executionId", executionId)
    }
    return HeadlessJsTaskConfig(
      TASK_NAME,
      data,
      5 * 60 * 60 * 1000L,
      true,
    )
  }

  companion object {
    const val TASK_NAME = "PdtConnectImmediateSync"
    const val EXTRA_JOB_ID = "pdt_sync_job_id"
    const val EXTRA_EXECUTION_ID = "pdt_sync_execution_id"

    fun createIntent(context: android.content.Context, jobId: String, executionId: String): Intent {
      return Intent(context, PdtSyncHeadlessTaskService::class.java).apply {
        putExtra(EXTRA_JOB_ID, jobId)
        putExtra(EXTRA_EXECUTION_ID, executionId)
      }
    }
  }
}
