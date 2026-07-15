package expo.modules.pdtsyncworker

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.work.ForegroundInfo

internal object PdtSyncNotifications {
  const val NOTIFICATION_ID = 260714
  private const val STATUS_NOTIFICATION_ID = 260715
  private const val CHANNEL_ID = "pdt_connect_sync"

  private fun manager(context: Context): NotificationManager =
    context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

  private fun ensureChannel(context: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val channel = NotificationChannel(
      CHANNEL_ID,
      "Operações em segundo plano",
      NotificationManager.IMPORTANCE_LOW,
    ).apply {
      description = "Progresso de sincronizações e transmissões do PDT Connect"
      setShowBadge(false)
    }
    manager(context).createNotificationChannel(channel)
  }

  fun build(
    context: Context,
    jobType: String,
    detail: String,
    completed: Int = 0,
    total: Int = 0,
  ): Notification {
    ensureChannel(context)
    manager(context).cancel(STATUS_NOTIFICATION_ID)
    val launchIntent = context.packageManager.getLaunchIntentForPackage(context.packageName)
      ?: Intent()
    val contentIntent = PendingIntent.getActivity(
      context,
      0,
      launchIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
    return NotificationCompat.Builder(context, CHANNEL_ID)
      .setContentTitle(
        if (jobType == "transmission") "Transmitindo lançamentos" else "Sincronizando dados",
      )
      .setContentText(detail)
      .setSmallIcon(android.R.drawable.stat_notify_sync)
      .setContentIntent(contentIntent)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setCategory(NotificationCompat.CATEGORY_PROGRESS)
      .setProgress(total.coerceAtLeast(0), completed.coerceAtLeast(0), total <= 0)
      .build()
  }

  fun update(context: Context, jobType: String, detail: String, completed: Int, total: Int) {
    manager(context).notify(
      NOTIFICATION_ID,
      build(context, jobType, detail, completed, total),
    )
  }

  fun showStatus(context: Context, jobType: String, detail: String) {
    ensureChannel(context)
    val launchIntent = context.packageManager.getLaunchIntentForPackage(context.packageName)
      ?: Intent()
    val contentIntent = PendingIntent.getActivity(
      context,
      0,
      launchIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
    val notification = NotificationCompat.Builder(context, CHANNEL_ID)
      .setContentTitle(
        if (jobType == "transmission") "Transmissão de lançamentos" else "Sincronização de dados",
      )
      .setContentText(detail)
      .setSmallIcon(android.R.drawable.stat_notify_sync)
      .setContentIntent(contentIntent)
      .setOngoing(false)
      .setAutoCancel(true)
      .setOnlyAlertOnce(true)
      .build()
    manager(context).notify(STATUS_NOTIFICATION_ID, notification)
  }

  fun foregroundInfo(context: Context, jobType: String, detail: String): ForegroundInfo {
    val serviceType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
    } else {
      0
    }
    return ForegroundInfo(
      NOTIFICATION_ID,
      build(context, jobType, detail),
      serviceType,
    )
  }
}
