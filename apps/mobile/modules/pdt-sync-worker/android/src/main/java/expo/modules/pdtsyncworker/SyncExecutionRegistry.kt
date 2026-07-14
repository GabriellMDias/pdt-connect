package expo.modules.pdtsyncworker

import java.util.concurrent.ConcurrentHashMap
import kotlinx.coroutines.CompletableDeferred

internal data class SyncExecutionResult(
  val success: Boolean,
  val retry: Boolean,
)

internal object SyncExecutionRegistry {
  private val executions = ConcurrentHashMap<String, CompletableDeferred<SyncExecutionResult>>()

  fun register(executionId: String): CompletableDeferred<SyncExecutionResult> {
    return executions.getOrPut(executionId) { CompletableDeferred() }
  }

  fun complete(executionId: String, result: SyncExecutionResult): Boolean {
    val execution = executions.remove(executionId) ?: return false
    return execution.complete(result)
  }

  fun abandon(executionId: String) {
    executions.remove(executionId)?.cancel()
  }

  fun cancelAll() {
    val current = executions.values.toList()
    executions.clear()
    current.forEach { it.cancel() }
  }
}
