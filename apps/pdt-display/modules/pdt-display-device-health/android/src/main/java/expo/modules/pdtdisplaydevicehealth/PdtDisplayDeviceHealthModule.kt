package expo.modules.pdtdisplaydevicehealth

import android.app.ActivityManager
import android.content.Context
import android.net.Uri
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.security.MessageDigest

class PdtDisplayDeviceHealthModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("PdtDisplayDeviceHealth")

    Function("getMemoryInfo") {
      val context = requireNotNull(appContext.reactContext?.applicationContext) {
        "Android application context is unavailable"
      }
      val activityManager =
        context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
      val memoryInfo = ActivityManager.MemoryInfo()
      activityManager.getMemoryInfo(memoryInfo)

      mapOf(
        "totalMemoryBytes" to memoryInfo.totalMem.toDouble(),
        "availableMemoryBytes" to memoryInfo.availMem.toDouble(),
        "lowMemory" to memoryInfo.lowMemory,
      )
    }

    AsyncFunction("sha256File") { uri: String ->
      val context = requireNotNull(appContext.reactContext?.applicationContext) {
        "Android application context is unavailable"
      }
      val parsed = Uri.parse(uri)
      val stream = if (parsed.scheme == "content") {
        requireNotNull(context.contentResolver.openInputStream(parsed)) {
          "Unable to open content URI"
        }
      } else {
        File(requireNotNull(parsed.path) { "Invalid file URI" }).inputStream()
      }
      stream.use { input ->
        val digest = MessageDigest.getInstance("SHA-256")
        val buffer = ByteArray(DEFAULT_BUFFER_SIZE)
        while (true) {
          val count = input.read(buffer)
          if (count < 0) break
          if (count > 0) digest.update(buffer, 0, count)
        }
        digest.digest().joinToString("") { byte ->
          "%02x".format(byte.toInt() and 0xff)
        }
      }
    }
  }
}
