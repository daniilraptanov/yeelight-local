package local.yeelight.schedule

import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

internal fun schedulePreferences(context: Context) =
  context.getSharedPreferences("yeelight_schedule", Context.MODE_PRIVATE)

class LampScheduleModule : Module() {
  private val context: Context
    get() = requireNotNull(appContext.reactContext).applicationContext

  override fun definition() = ModuleDefinition {
    Name("LampSchedule")

    Function("readSettings") {
      schedulePreferences(context).getString("settings", null)
    }

    Function("writeSettings") { settings: String ->
      schedulePreferences(context).edit().putString("settings", settings).apply()
    }

    Function("readSleepData") {
      schedulePreferences(context).getString("sleep", null)
    }

    Function("writeSleepData") { data: String? ->
      schedulePreferences(context).edit().putString("sleep", data).apply()
    }

    Function("readRunId") { LampScheduleService.runId }

    Function("readReport") { LampScheduleService.report }

    Function("writeReport") { runId: String, report: String ->
      if (LampScheduleService.runId == runId) {
        LampScheduleService.report = report
      }
    }

    AsyncFunction("start") {
      val intent = Intent(context, LampScheduleService::class.java)
      if (Build.VERSION.SDK_INT >= 26) context.startForegroundService(intent)
      else context.startService(intent)
    }

    AsyncFunction("stop") {
      schedulePreferences(context).edit().remove("runId").apply()
      context.stopService(Intent(context, LampScheduleService::class.java))
    }

    Function("needsLocalNetworkPermission") {
      Build.VERSION.SDK_INT >= 37 && context.applicationInfo.targetSdkVersion >= 37
    }

    Function("isIgnoringBatteryOptimizations") {
      val power = context.getSystemService(PowerManager::class.java)
      power.isIgnoringBatteryOptimizations(context.packageName)
    }

    AsyncFunction("openBatterySettings") {
      context.startActivity(
        Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      )
    }
  }
}
