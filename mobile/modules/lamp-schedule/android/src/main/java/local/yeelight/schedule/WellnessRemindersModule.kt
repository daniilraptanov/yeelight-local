package local.yeelight.schedule

import android.content.Context
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

internal fun wellnessPreferences(context: Context) =
  context.getSharedPreferences("yeelight_wellness", Context.MODE_PRIVATE)

class WellnessRemindersModule : Module() {
  private val context: Context
    get() = requireNotNull(appContext.reactContext).applicationContext

  override fun definition() = ModuleDefinition {
    Name("WellnessReminders")

    Function("readCaffeineSettings") {
      wellnessPreferences(context).getString("caffeine", null)
    }

    Function("writeCaffeineSettings") { settings: String ->
      wellnessPreferences(context).edit().putString("caffeine", settings).apply()
    }

    Function("replaceReminders") { plan: String -> WellnessAlarms.replace(context, plan) }
    Function("notificationsAvailable") { WellnessAlarms.notificationsAvailable(context) }
  }
}
