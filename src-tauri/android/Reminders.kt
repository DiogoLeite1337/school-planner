package __PACKAGE__

import android.Manifest
import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import java.net.HttpURLConnection
import java.net.URL
import java.time.ZoneId
import java.time.ZonedDateTime
import org.json.JSONArray
import org.json.JSONObject

/*
 * Notifications of School Planner on Android, with the app open or closed.
 *
 * - The page (src/app/remind-plan.js) hands over a plan: what, when, until when it still makes sense. It is kept here; one alarm waits
 *   for the next entry. After a restart of the phone, an update or a changed clock the alarm is set again (ReminderReceiver).
 * - CalendarJob looks at the WebUntis and MyIFEN calendars every few hours when there is a network, compares them with the last
 *   version (CalDiff) and tells what changed in the next days. The page gets the list too (calFound).
 * - The buttons of a notification (ReminderReceiver “sp.act”): snoozing happens here; “done” and “one day later” are kept until
 *   the page asks (acts), because only the page may change the data. Until then this file acts as if it had happened. The circles in
 *   the widget do the same (tick).
 * Everything stays in the private storage of the app; the calendar links are only used for these two requests.
 */
object Reminders {
  private const val JOB = 4711
  private const val HOUR = 3600_000L
  private val lock = Any()

  fun prefs(c: Context) = c.getSharedPreferences("sp_reminders", Context.MODE_PRIVATE)
  private fun plan(c: Context) = try { JSONObject(prefs(c).getString("plan", "{}")!!) } catch (e: Exception) { JSONObject() }
  private fun objects(a: JSONArray?): List<JSONObject> = if (a == null) emptyList() else (0 until a.length()).map { a.getJSONObject(it) }
  private fun stored(c: Context, k: String) = try { JSONArray(prefs(c).getString(k, "[]")!!) } catch (e: Exception) { JSONArray() }
  /** the plan of the page and what was added here by a button */
  private fun items(c: Context): List<JSONObject> = objects(plan(c).optJSONArray("items")) + objects(stored(c, "extra"))
  /** two weeks of lessons and due dates for the widget */
  fun widget(c: Context): JSONObject = plan(c).optJSONObject("widget") ?: JSONObject()
  fun zone(c: Context): ZoneId = try { ZoneId.of(plan(c).optString("tz")) } catch (e: Exception) { ZoneId.systemDefault() }

  // ------------------------------------------------------------------ from the page
  fun setPlan(c: Context, json: String) {
    synchronized(lock) {
      // the page knows about “one day later” now; only what was snoozed here goes on
      val keep = JSONArray(objects(stored(c, "extra")).filter { it.optString("key").startsWith("s:") && it.optLong("until") > System.currentTimeMillis() })
      prefs(c).edit().putString("plan", json).putString("extra", keep.toString()).commit()
    }
    channels(c)
    run(c)
    job(c)
    PlannerWidget.refresh(c)
  }

  fun now(c: Context, json: String) {
    channels(c)
    val o = JSONObject(json)
    show(c, o.put("key", "now:" + o.optString("title")))
  }

  // ------------------------------------------------------------------ the buttons
  fun acts(c: Context): String = synchronized(lock) {
    val s = stored(c, "acts").toString()
    if (s != "[]") prefs(c).edit().putString("acts", "[]").commit()
    s
  }

  fun pressed(c: Context, act: String, note: String, id: Int) {
    (c.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).cancel("sp", id)
    val x = JSONObject(note)
    val t = System.currentTimeMillis()
    synchronized(lock) {
      val e = prefs(c).edit()
      val extra = stored(c, "extra")
      if (act == "snooze") {
        extra.put(x.put("key", "s:$t").put("at", t + HOUR).put("until", t + 7 * HOUR))
      } else {
        e.putString("acts", stored(c, "acts").put(act).toString())
        e.putString("fired", settled(c, x.optString("open"), true))
        val hours = objects(x.optJSONArray("acts")).firstOrNull { it.optString("act") == act }?.optInt("hours") ?: 0
        if (hours > 0) extra.put(x.put("key", "d:$t").put("at", t + hours * HOUR).put("until", t + (hours + 6) * HOUR))
      }
      e.putString("extra", extra.toString()).commit()
    }
    run(c)
    MainActivity.tell("window.__spActed && window.__spActed()")
  }

  /** no second reminder about the same thing; on = false: the coming ones again */
  private fun settled(c: Context, open: String, on: Boolean): String {
    val t = System.currentTimeMillis()
    val fired = try { JSONObject(prefs(c).getString("fired", "{}")!!) } catch (e: Exception) { JSONObject() }
    items(c).filter { it.optString("open") == open && it.optJSONArray("acts") != null }.forEach {
      val key = it.optString("key")
      if (on) { if (!fired.has(key)) fired.put(key, t) } else if (it.optLong("at") > t) fired.remove(key)
    }
    return fired.toString()
  }

  /** what was tapped and the page does not know yet */
  fun waiting(c: Context): Set<String> = list(stored(c, "acts")).toSet()

  /** the circle in the widget: done; once more: not done after all (as long as the page has not asked, then “Undo” is there) */
  fun tick(c: Context, act: String, open: String) {
    if (act.isEmpty()) return
    synchronized(lock) {
      val had = list(stored(c, "acts"))
      val on = act !in had
      prefs(c).edit().putString("acts", JSONArray(if (on) had + act else had - act).toString()).putString("fired", settled(c, open, on)).putLong("ticked_at", System.currentTimeMillis()).commit()
      if (on) items(c).filter { it.optString("open") == open }.forEach { (c.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).cancel("sp", it.optString("key").hashCode()) }
    }
    run(c)
    MainActivity.tell("window.__spActed && window.__spActed()")
  }

  // ------------------------------------------------------------------ the plan
  /** shows what is due and sets the alarm for the next entry */
  fun run(c: Context) {
    synchronized(lock) {
      val p = prefs(c)
      val t = System.currentTimeMillis()
      val fired = try { JSONObject(p.getString("fired", "{}")!!) } catch (e: Exception) { JSONObject() }
      var next = Long.MAX_VALUE
      for (x in items(c)) {
        val key = x.optString("key")
        val at = x.optLong("at")
        if (key.isEmpty() || fired.has(key)) continue
        if (at > t) { if (at < next) next = at; continue }
        fired.put(key, t)
        if (t <= x.optLong("until")) show(c, x)
      }
      fired.keys().asSequence().toList().forEach { if (fired.optLong(it) < t - 40 * 24 * HOUR) fired.remove(it) }
      p.edit().putString("fired", fired.toString()).commit()
      alarm(c, next)
    }
  }

  private fun alarm(c: Context, at: Long) {
    val am = c.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    val pi = PendingIntent.getBroadcast(c, 1, Intent(c, ReminderReceiver::class.java).setAction("sp.remind"), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    if (at == Long.MAX_VALUE) { am.cancel(pi); return }
    try {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am.canScheduleExactAlarms()) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi)
      else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi)
    } catch (e: SecurityException) {
      am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi)
    }
  }

  // ------------------------------------------------------------------ showing
  private fun channels(c: Context) {
    val nm = c.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    val names = plan(c).optJSONObject("channels") ?: JSONObject()
    for (id in listOf("due", "lesson", "cal"))
      nm.createNotificationChannel(NotificationChannel("sp_$id", names.optString(id, "School Planner"), NotificationManager.IMPORTANCE_DEFAULT))
  }

  private fun show(c: Context, x: JSONObject) {
    val ch = x.optString("ch", "due")
    val title = x.optString("title")
    val body = x.optString("body")
    if (Build.VERSION.SDK_INT >= 33 && c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return
    val id = x.optString("key").hashCode()
    val icon = c.resources.getIdentifier("sp_notification", "drawable", c.packageName).takeIf { it != 0 } ?: c.applicationInfo.icon
    val n = Notification.Builder(c, "sp_$ch")
      .setSmallIcon(icon)
      .setContentTitle(title)
      .setContentText(body.lineSequence().firstOrNull() ?: "")
      .setStyle(Notification.BigTextStyle().bigText(body))
      .setCategory(if (ch == "cal") Notification.CATEGORY_EVENT else Notification.CATEGORY_REMINDER)
      .setVisibility(Notification.VISIBILITY_PRIVATE) // the lock screen shows as much as the phone's own setting allows
      .setAutoCancel(true)
      .setContentIntent(openIntent(c, x.optString("open"), id))
    objects(x.optJSONArray("acts")).take(3).forEachIndexed { i, a ->
      val press = Intent(c, ReminderReceiver::class.java).setAction("sp.act.$id.$i").putExtra("act", a.optString("act")).putExtra("note", x.toString()).putExtra("id", id)
      val pi = PendingIntent.getBroadcast(c, id + i + 1, press, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
      n.addAction(Notification.Action.Builder(null as android.graphics.drawable.Icon?, a.optString("label"), pi).build())
    }
    if (ch == "lesson") n.setTimeoutAfter(HOUR) // gone again when the lesson runs
    (c.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).notify("sp", id, n.build())
  }

  /** opens the planner at a place that the page understands (remindOpen in remind-send.js) */
  fun openIntent(c: Context, open: String, id: Int): PendingIntent {
    val tap = Intent(c, MainActivity::class.java).setAction("sp.open.$id.${open.hashCode()}").putExtra("sp_open", open).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    return PendingIntent.getActivity(c, id, tap, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  // ------------------------------------------------------------------ calendars
  private fun job(c: Context) {
    val js = c.getSystemService(Context.JOB_SCHEDULER_SERVICE) as JobScheduler
    val cals = plan(c).optJSONArray("cal")
    if (cals == null || cals.length() == 0) { js.cancel(JOB); return }
    if (js.getPendingJob(JOB) != null) return // stays as it is, otherwise every start of the app would begin the waiting time again
    js.schedule(JobInfo.Builder(JOB, ComponentName(c, CalendarJob::class.java))
      .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPeriodic(3 * HOUR, HOUR).setPersisted(true).build())
  }

  fun base(c: Context, k: String): String = prefs(c).getString("base_$k", "") ?: ""
  fun setBase(c: Context, k: String, json: String) { prefs(c).edit().putString("base_$k", json).commit() }

  /** the changes found with the app closed, once */
  fun found(c: Context): String = synchronized(lock) {
    val s = prefs(c).getString("found", "[]") ?: "[]"
    if (s != "[]") prefs(c).edit().putString("found", "[]").commit()
    s
  }

  private fun list(a: JSONArray): List<String> = (0 until a.length()).map { a.getString(it) }

  /** returns false when a calendar could not be read (tried again later by the system) */
  fun checkCalendars(c: Context): Boolean {
    val p = plan(c)
    val cals = p.optJSONArray("cal") ?: return true
    val zone = zone(c)
    val t = p.optJSONObject("text") ?: return true
    val w = CalDiff.Words(list(t.getJSONArray("days")), t.optString("gone"), t.optString("fresh"), t.optString("room"), t.optString("one"), t.optString("many"), t.optString("more"))
    var ok = true
    for (i in 0 until cals.length()) {
      val cal = cals.getJSONObject(i)
      val k = cal.getString("k")
      try {
        val sigs = CalDiff.sigs(fetch(cal.getString("url")), zone)
        if (sigs.isEmpty()) continue
        val old = base(c, k).let { if (it.isEmpty()) emptyList() else list(JSONArray(it)) }
        val here = ZonedDateTime.now(zone)
        val changes = CalDiff.diff(old, sigs, here.toLocalDate().toString(), "%02d:%02d".format(java.util.Locale.ROOT, here.hour, here.minute), cal.optInt("days", 14))
        setBase(c, k, JSONArray(sigs).toString())
        if (changes.isEmpty()) continue
        val arr = JSONArray()
        changes.forEach { arr.put(JSONObject().put("t", it.t).put("a", it.a).put("b", it.b)) }
        synchronized(lock) {
          val f = JSONArray(prefs(c).getString("found", "[]"))
          f.put(JSONObject().put("k", k).put("list", arr))
          prefs(c).edit().putString("found", f.toString()).commit()
        }
        val first = changes[0].a.ifEmpty { changes[0].b }.take(10)
        show(c, JSONObject().put("key", "cal:$k:$first:${changes.size}:${sigs.hashCode()}").put("ch", "cal").put("title", CalDiff.title(cal.optString("name"), changes.size, w)).put("body", CalDiff.body(changes, w)).put("open", "day:$first"))
      } catch (e: Exception) {
        ok = false
      }
    }
    return ok
  }

  private fun fetch(address: String): String {
    val con = URL(address.trim().replace(Regex("^webcal:", RegexOption.IGNORE_CASE), "https:")).openConnection() as HttpURLConnection
    con.connectTimeout = 20000
    con.readTimeout = 30000
    con.setRequestProperty("User-Agent", "SchoolPlanner")
    try {
      if (con.responseCode !in 200..299) throw java.io.IOException("HTTP ${con.responseCode}")
      val s = con.inputStream.use { it.readBytes() }.toString(Charsets.UTF_8)
      if (!s.contains("BEGIN:VCALENDAR", true)) throw java.io.IOException("no calendar")
      return s
    } finally {
      con.disconnect()
    }
  }
}

/** the alarm itself, and everything that would lose it (restart, update of the app, changed clock or time zone); the buttons; the clock of the widget */
class ReminderReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val done = goAsync()
    Thread {
      val c = context.applicationContext
      try {
        val act = intent.action ?: ""
        if (act.startsWith("sp.day.")) PlannerWidget.step(c, intent.getIntExtra("id", 0), intent.getIntExtra("dir", 0))
        else if (act.startsWith("sp.tick.")) {
          Reminders.tick(c, intent.getStringExtra("act") ?: "", intent.getStringExtra("open") ?: "")
          PlannerWidget.refresh(c)
        } else if (act.startsWith("sp.act.")) {
          Reminders.pressed(c, intent.getStringExtra("act") ?: "", intent.getStringExtra("note") ?: "{}", intent.getIntExtra("id", 0))
          PlannerWidget.refresh(c)
        } else {
          if (act != "sp.widget") Reminders.run(c)
          if (act != "sp.remind") PlannerWidget.refresh(c)
        }
      } catch (e: Exception) {
        android.util.Log.w("SchoolPlanner", e)
      } finally {
        done.finish()
      }
    }.start()
  }
}

class CalendarJob : JobService() {
  private var worker: Thread? = null

  override fun onStartJob(params: JobParameters): Boolean {
    worker = Thread {
      val ok = try { Reminders.checkCalendars(applicationContext) } catch (e: Exception) { true }
      try { Reminders.run(applicationContext) } catch (e: Exception) { }
      jobFinished(params, !ok)
    }.also { it.start() }
    return true
  }

  override fun onStopJob(params: JobParameters): Boolean {
    worker?.interrupt()
    return true
  }
}
