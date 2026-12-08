package local.yeelight.schedule

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Intent
import android.os.Build
import com.facebook.react.HeadlessJsTaskService
import com.facebook.react.bridge.Arguments
import com.facebook.react.jstasks.HeadlessJsTaskConfig
import java.util.UUID

class LampScheduleService : HeadlessJsTaskService() {
  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val preferences = schedulePreferences(this)
    if (intent?.action == stopAction) {
      preferences.edit().remove("runId").apply()
      stopSelf()
      return START_NOT_STICKY
    }
    if (runId != null) return START_STICKY
    val id = if (intent != null) UUID.randomUUID().toString()
      else preferences.getString("runId", null)
    if (id == null) {
      stopSelf()
      return START_NOT_STICKY
    }

    startForeground(notificationId, scheduleNotification())
    preferences.edit().putString("runId", id).apply()
    report = null
    runId = id
    val data = Arguments.createMap()
    data.putString("runId", id)
    startTask(HeadlessJsTaskConfig(taskName, data, 0, true))
    return START_STICKY
  }

  override fun onDestroy() {
    runId = null
    report = null
    stopForeground(STOP_FOREGROUND_REMOVE)
    super.onDestroy()
  }

  private fun scheduleNotification(): Notification {
    val manager = getSystemService(NotificationManager::class.java)
    val stopIntent = Intent(this, LampScheduleService::class.java).setAction(stopAction)
    val stop = PendingIntent.getService(this, 1, stopIntent, PendingIntent.FLAG_IMMUTABLE)
    @Suppress("DEPRECATION")
    val builder = if (Build.VERSION.SDK_INT >= 26) {
      manager.createNotificationChannel(
        NotificationChannel(channelId, "Розклад Yeelight", NotificationManager.IMPORTANCE_LOW)
      )
      Notification.Builder(this, channelId)
    } else {
      Notification.Builder(this)
    }
    val notification = builder
      .setSmallIcon(R.drawable.yeelight_schedule)
      .setContentTitle("Розклад Yeelight активний")
      .setContentText("Телефон керує лампою через локальну мережу")
      .setOngoing(true)
      .addAction(Notification.Action.Builder(null, "Зупинити", stop).build())

    packageManager.getLaunchIntentForPackage(packageName)?.let { launch ->
      notification.setContentIntent(PendingIntent.getActivity(
        this, 2, launch, PendingIntent.FLAG_IMMUTABLE
      ))
    }
    return notification.build()
  }

  companion object {
    const val taskName = "YeelightDailySchedule"
    private const val notificationId = 54
    private const val channelId = "yeelight-schedule"
    private const val stopAction = "local.yeelight.schedule.STOP"

    @Volatile var runId: String? = null
      private set
    @Volatile var report: String? = null
  }
}
