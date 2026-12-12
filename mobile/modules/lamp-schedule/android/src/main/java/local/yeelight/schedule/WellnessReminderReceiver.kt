package local.yeelight.schedule

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import org.json.JSONArray
import java.util.Calendar

class WellnessReminderReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    when (intent.action) {
      WellnessAlarms.fireAction -> WellnessAlarms.deliver(context, intent)
      Intent.ACTION_BOOT_COMPLETED, Intent.ACTION_MY_PACKAGE_REPLACED,
      Intent.ACTION_TIME_CHANGED, Intent.ACTION_TIMEZONE_CHANGED -> WellnessAlarms.restore(context)
    }
  }
}

internal object WellnessAlarms {
  const val fireAction = "local.yeelight.schedule.WELLNESS_REMINDER"
  private const val channelId = "yeelight_wellness"
  private const val planKey = "reminders"
  private const val triggerExtra = "trigger"
  private const val maxDelayMs = 60 * 60 * 1000L
  private val timePattern = Regex("(?:[01]\\d|2[0-3]):[0-5]\\d")
  private val reminderIds = setOf("sleep-evening", "sleep-morning", "caffeine-start", "caffeine-end")

  private data class Reminder(
    val id: String,
    val title: String,
    val body: String,
    val at: Long?,
    val dailyTime: String?,
    val expiresAt: Long?,
    val maxDelayMinutes: Int?,
  ) {
    fun nextAt(now: Long): Long? {
      val time = dailyTime ?: return at?.takeIf { it > now }
      fun onDay(daysAhead: Int): Long {
        val calendar = Calendar.getInstance().apply {
          timeInMillis = now
          add(Calendar.DATE, daysAhead)
          set(Calendar.HOUR_OF_DAY, time.substringBefore(':').toInt())
          set(Calendar.MINUTE, time.substringAfter(':').toInt())
          set(Calendar.SECOND, 0)
          set(Calendar.MILLISECOND, 0)
        }
        return calendar.timeInMillis
      }
      return onDay(0).takeIf { it > now } ?: onDay(1)
    }

    fun isExpired(trigger: Long, now: Long): Boolean {
      val delayLimit = minOf(maxDelayMs, maxDelayMinutes?.times(60_000L) ?: maxDelayMs)
      return now - trigger >= delayLimit || expiresAt?.let { now >= it } == true
    }
  }

  @Synchronized
  fun replace(context: Context, plan: String) {
    val reminders = parsePlan(plan)
    val previous = savedPlan(context)
    wellnessPreferences(context).edit().putString(planKey, plan).apply()
    if (reminders.isNotEmpty()) ensureChannel(context)

    for (id in previous.keys - reminders.keys) {
      cancelReminder(context, id)
    }
    for ((id, reminder) in reminders) {
      if (previous[id] != reminder) cancelReminder(context, id)
      if (!wellnessPreferences(context).contains(triggerKey(id)) || existingAlarm(context, id) == null) {
        armNext(context, reminder)
      }
    }
  }

  @Synchronized
  fun restore(context: Context) {
    val reminders = savedPlan(context).values
    if (reminders.isNotEmpty()) ensureChannel(context)
    for (reminder in reminders) {
      cancelAlarm(context, reminder.id)
      armNext(context, reminder)
    }
  }

  @Synchronized
  fun deliver(context: Context, intent: Intent) {
    val id = intent.data?.lastPathSegment ?: return
    val reminder = savedPlan(context)[id] ?: return
    val trigger = intent.getLongExtra(triggerExtra, 0)
    val now = System.currentTimeMillis()
    if (trigger <= 0 || trigger > now ||
      wellnessPreferences(context).getLong(triggerKey(id), 0) != trigger) return

    wellnessPreferences(context).edit().remove(triggerKey(id)).apply()
    armNext(context, reminder)
    if (reminder.isExpired(trigger, now) || !notificationsAvailable(context)) return

    val launch = context.packageManager.getLaunchIntentForPackage(context.packageName)
    val builder = if (Build.VERSION.SDK_INT >= 26) {
      Notification.Builder(context, channelId)
    } else {
      @Suppress("DEPRECATION")
      Notification.Builder(context)
    }
    if (launch != null) {
      builder.setContentIntent(PendingIntent.getActivity(context, 0, launch, PendingIntent.FLAG_IMMUTABLE))
    }
    val notification = builder.setSmallIcon(R.drawable.yeelight_schedule)
      .setContentTitle(reminder.title)
      .setContentText(reminder.body)
      .setVisibility(Notification.VISIBILITY_PRIVATE)
      .setAutoCancel(true)
      .build()
    context.getSystemService(NotificationManager::class.java).notify(id, 0, notification)
  }

  fun notificationsAvailable(context: Context): Boolean {
    val manager = context.getSystemService(NotificationManager::class.java)
    return manager.areNotificationsEnabled() && (Build.VERSION.SDK_INT < 26 ||
      manager.getNotificationChannel(channelId)?.importance != NotificationManager.IMPORTANCE_NONE)
  }

  private fun ensureChannel(context: Context) {
    if (Build.VERSION.SDK_INT >= 26) {
      val channel = NotificationChannel(channelId, "Сон і кофеїн", NotificationManager.IMPORTANCE_DEFAULT)
      context.getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
    }
  }

  private fun armNext(context: Context, reminder: Reminder) {
    val at = reminder.nextAt(System.currentTimeMillis()) ?: return
    val intent = alarmIntent(context, reminder.id).putExtra(triggerExtra, at)
    val operation = PendingIntent.getBroadcast(
      context, 0, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )
    context.getSystemService(AlarmManager::class.java)
      .setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, operation)
    wellnessPreferences(context).edit().putLong(triggerKey(reminder.id), at).apply()
  }

  private fun cancelAlarm(context: Context, id: String) {
    val operation = existingAlarm(context, id)
    if (operation != null) {
      context.getSystemService(AlarmManager::class.java).cancel(operation)
      operation.cancel()
    }
    wellnessPreferences(context).edit().remove(triggerKey(id)).apply()
  }

  private fun cancelReminder(context: Context, id: String) {
    cancelAlarm(context, id)
    context.getSystemService(NotificationManager::class.java).cancel(id, 0)
  }

  private fun existingAlarm(context: Context, id: String) = PendingIntent.getBroadcast(
    context, 0, alarmIntent(context, id), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_NO_CREATE,
  )

  private fun alarmIntent(context: Context, id: String) =
    Intent(context, WellnessReminderReceiver::class.java)
      .setAction(fireAction)
      .setData(Uri.Builder().scheme("yeelight-wellness").authority("reminders").appendPath(id).build())

  private fun triggerKey(id: String) = "reminder-trigger-$id"

  private fun savedPlan(context: Context): Map<String, Reminder> =
    parsePlan(wellnessPreferences(context).getString(planKey, null) ?: "[]")

  private fun parsePlan(plan: String): Map<String, Reminder> {
    val array = JSONArray(plan)
    return (0 until array.length()).associate { index ->
      val value = array.getJSONObject(index)
      val id = value.getString("id")
      require(id in reminderIds)
      val at = value.optLong("at").takeIf { it > 0 }
      val dailyTime = value.optString("dailyTime").takeIf(timePattern::matches)
      require((at == null) != (dailyTime == null))
      id to Reminder(
        id, value.getString("title"), value.getString("body"), at, dailyTime,
        value.optLong("expiresAt").takeIf { it > 0 },
        value.optInt("maxDelayMinutes").takeIf { it > 0 },
      )
    }
  }
}
