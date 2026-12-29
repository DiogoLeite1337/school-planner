package __PACKAGE__

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.res.ColorStateList
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.Paint
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.util.SizeF
import android.view.View
import android.widget.RemoteViews
import java.time.Duration
import java.time.LocalDate
import java.time.ZonedDateTime
import org.json.JSONObject

/*
 * The widget on the home screen: the lesson that runs or comes next with the time left, the rest of the day, what is due.
 * The page hands over two weeks with the plan of the notifications (src/app/widget-data.js); this file only draws, in the colours of
 * the planner. It draws again when a lesson begins or ends, every 5 minutes of a lesson, at midnight, after a restart and whenever the
 * planner sends something new; the phone is never woken up for it.
 * Taps: lesson or task = opens it · triangle = teach mode · circle = done (Reminders.tick) · day = that day in the timetable ·
 * arrows = another day for 10 minutes · plus = new task.
 */
class PlannerWidget : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) = refresh(context)
  override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, options: Bundle) = refresh(context)
  override fun onDeleted(context: Context, ids: IntArray) {
    val e = Reminders.prefs(context).edit()
    ids.forEach { e.remove("day_$it") }
    e.apply()
  }

  companion object {
    /* heights in dp, as in the layouts */
    private const val HEADER = 38
    private const val ROW = 34
    private const val HEAD = 26
    private const val LOOK_AROUND = 10 * 60_000L // how long another day stays
    private const val SOON = 60L // minutes before a lesson in which the time counts down
    private const val TEACH = 20L // minutes before a lesson in which teach mode can be started
    private const val SETTLE = 60_000L // a line that was ticked stays where it is for a moment, then the open ones move up

    fun refresh(c: Context) {
      val m = AppWidgetManager.getInstance(c) ?: return
      val ids = m.getAppWidgetIds(ComponentName(c, PlannerWidget::class.java))
      if (ids.isEmpty()) return
      val x = Drawing(c, Reminders.widget(c), ZonedDateTime.now(Reminders.zone(c)))
      for (id in ids) m.updateAppWidget(id, sized(m.getAppWidgetOptions(id)) { w, h -> x.draw(id, w, h) })
      next(c, x, ids)
    }

    fun offer(c: Context): Boolean {
      val m = AppWidgetManager.getInstance(c) ?: return false
      return m.isRequestPinAppWidgetSupported && m.requestPinAppWidget(ComponentName(c, PlannerWidget::class.java), null, null)
    }

    /** one drawing for every size that the home screen may show (upright, sideways, folded) */
    private fun sized(o: Bundle, draw: (Int, Int) -> RemoteViews): RemoteViews {
      if (Build.VERSION.SDK_INT >= 31) {
        @Suppress("DEPRECATION")
        val sizes = o.getParcelableArrayList<SizeF>(AppWidgetManager.OPTION_APPWIDGET_SIZES)
        if (!sizes.isNullOrEmpty()) return RemoteViews(sizes.distinct().take(8).associateWith { draw(it.width.toInt(), it.height.toInt()) })
      }
      fun size(k: String, other: Int) = o.getInt(k, 0).takeIf { it > 0 } ?: other
      val upright = draw(size(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 320), size(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 180))
      val w = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH, 0)
      val h = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 0)
      return if (w > 0 && h > 0) RemoteViews(draw(w, h), upright) else upright
    }

    /** the arrows */
    fun step(c: Context, id: Int, dir: Int) {
      val x = Drawing(c, Reminders.widget(c), ZonedDateTime.now(Reminders.zone(c)))
      val days = x.days
      val at = days.indexOf(x.shown(id))
      val to = days.getOrNull(at + dir) ?: return
      val e = Reminders.prefs(c).edit()
      if (to == x.usual) e.remove("day_$id") else e.putString("day_$id", "$to|${System.currentTimeMillis() + LOOK_AROUND}")
      e.commit()
      refresh(c)
    }

    /** until when another day is shown, and which */
    private fun chosen(c: Context, id: Int): Pair<LocalDate, Long>? = try {
      Reminders.prefs(c).getString("day_$id", null)?.split('|')?.let { LocalDate.parse(it[0]) to it[1].toLong() }?.takeIf { it.second > System.currentTimeMillis() }
    } catch (e: Exception) {
      null
    }

    /** how long the ticked lines still keep their place */
    private fun settleIn(c: Context): Long = (Reminders.prefs(c).getLong("ticked_at", 0L) + SETTLE - System.currentTimeMillis()).takeIf { it in 1..SETTLE } ?: 0L

    private fun clock(z: ZonedDateTime) = "%02d:%02d".format(java.util.Locale.ROOT, z.hour, z.minute)

    private fun at(day: LocalDate, time: String, z: ZonedDateTime): ZonedDateTime? = try {
      day.atTime(time.take(2).toInt(), time.takeLast(2).toInt()).atZone(z.zone)
    } catch (e: Exception) {
      null
    }

    /** draws again at the next moment that changes the picture */
    private fun next(c: Context, x: Drawing, ids: IntArray) {
      val here = x.here
      val times = mutableListOf(x.today.plusDays(1).atStartOfDay(here.zone))
      for (l in x.lessons(x.today)) {
        val s = at(x.today, l.optString("s"), here) ?: continue
        val e = at(x.today, l.optString("e"), here) ?: continue
        times += listOf(s.minusMinutes(SOON), s.minusMinutes(TEACH), s, e)
        if (s <= here && here < e) times += here.plusMinutes(5) // the bar
      }
      ids.forEach { id -> chosen(c, id)?.let { times += here.plus(Duration.ofMillis(it.second - System.currentTimeMillis())) } }
      val settle = settleIn(c)
      if (settle > 0) times += here.plus(Duration.ofMillis(settle))
      val wait = times.filter { it > here }.minOf { Duration.between(here, it).toMillis() } + 1000
      val pi = PendingIntent.getBroadcast(c, 2, Intent(c, ReminderReceiver::class.java).setAction("sp.widget"), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
      val am = c.getSystemService(Context.ALARM_SERVICE) as AlarmManager
      val then = System.currentTimeMillis() + wait
      try {
        if (Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms()) am.setExact(AlarmManager.RTC, then, pi) else am.set(AlarmManager.RTC, then, pi)
      } catch (e: SecurityException) {
        am.set(AlarmManager.RTC, then, pi)
      }
    }
  }

  /** the data at one moment, and how it is drawn */
  private class Drawing(val c: Context, val data: JSONObject, val here: ZonedDateTime) {
    val today: LocalDate = here.toLocalDate()
    private val now = clock(here)
    private val text = data.optJSONObject("text") ?: JSONObject()
    private val look = data.optJSONObject("look") ?: JSONObject()
    private val ticked = Reminders.waiting(c)
    private val settling = settleIn(c) > 0
    private val scale = maxOf(1f, c.resources.configuration.fontScale)

    // ---------------------------------------------------------------- data
    private fun list(kind: String, day: LocalDate): List<JSONObject> {
      val a = data.optJSONObject(kind)?.optJSONArray(day.toString()) ?: return emptyList()
      return (0 until a.length()).map { a.getJSONObject(it) }
    }

    fun lessons(day: LocalDate) = list("lessons", day)
    private fun ahead(day: LocalDate) = lessons(day).filter { day != today || it.optString("e", "24:00") > now }
    private fun free(day: LocalDate) = data.optJSONObject("free")?.optString(day.toString()) ?: ""

    /** today until the last lesson is over, then the next day with lessons */
    val usual: LocalDate = (0..14L).map { today.plusDays(it) }.firstOrNull { ahead(it).isNotEmpty() } ?: today
    /** where the arrows lead: days with something in them */
    val days: List<LocalDate> = (0..14L).map { today.plusDays(it) }.filter { it == today || lessons(it).isNotEmpty() || list("due", it).isNotEmpty() }
    fun shown(id: Int): LocalDate = chosen(c, id)?.first?.takeIf { it in days } ?: usual

    /** by itself the widget shows what is due in the next days, on a day chosen with the arrows only what is due then */
    private fun due(day: LocalDate, own: Boolean): List<JSONObject> {
      val all = if (own) list("due", day) else (0..maxOf(3L, Duration.between(today.atStartOfDay(), day.atStartOfDay()).toDays())).flatMap { list("due", today.plusDays(it)) }
      return if (settling) all else all.sortedBy { it.optString("d") in ticked }
    }

    private fun date(d: LocalDate) = "${text.optJSONArray("days")?.optString(d.dayOfWeek.value - 1) ?: ""} ${"%02d.%02d.".format(java.util.Locale.ROOT, d.dayOfMonth, d.monthValue)}".trim()
    private fun dayName(d: LocalDate) = when (d) {
      today -> text.optString("today")
      today.plusDays(1) -> text.optString("tomorrow")
      else -> date(d)
    }

    // ---------------------------------------------------------------- colours
    private val forced: Boolean? = look.opt("dark") as? Boolean
    private val night = forced ?: ((c.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES)
    private fun pair(k: String, light: String, dark: String): Pair<Int, Int> {
      val a = look.optJSONArray(k)
      return hex(a?.optString(0), light) to hex(a?.optString(1), dark)
    }
    private fun hex(s: String?, other: String) = try { Color.parseColor(s) } catch (e: Exception) { Color.parseColor(other) }
    private val bg = pair("bg", "#F1F2F5", "#1B1D20")
    private val card = pair("card", "#FFFFFF", "#2A2C31")
    private val accent = pair("accent", "#0F766E", "#0F766E")
    private val onAccent = pair("on", "#FFFFFF", "#FFFFFF")
    private val link = pair("link", "#0D6861", "#87BAB6")
    private val ink = Color.parseColor("#18181B") to Color.parseColor("#F4F4F5")
    private val faint = Color.parseColor("#5B606A") to Color.parseColor("#A9ADB5")
    private val late = Color.parseColor("#B91C1C") to Color.parseColor("#FB8A8A")

    /** the colour of a class; a very dark one is lighter on a dark ground */
    private fun ofClass(s: String): Pair<Int, Int> {
      val a = hex(s, "#475569")
      return a to if (Color.luminance(a) < 0.12f) Color.rgb((Color.red(a) + 255) / 2, (Color.green(a) + 255) / 2, (Color.blue(a) + 255) / 2) else a
    }

    /* since Android 12 both colours go along and the phone chooses, also when it turns dark later */
    private fun RemoteViews.paint(v: Int, p: Pair<Int, Int>, how: String = "setTextColor") {
      if (Build.VERSION.SDK_INT >= 31 && forced == null) setColorInt(v, how, p.first, p.second) else setInt(v, how, if (night) p.second else p.first)
    }
    private fun RemoteViews.tint(v: Int, p: Pair<Int, Int>) = paint(v, p, "setColorFilter")
    private fun RemoteViews.write(v: Int, s: String, p: Pair<Int, Int>) {
      setTextViewText(v, s)
      paint(v, p)
    }
    private fun RemoteViews.show(v: Int, on: Boolean) = setViewVisibility(v, if (on) View.VISIBLE else View.GONE)

    // ---------------------------------------------------------------- drawing
    private fun res(type: String, name: String): Int = c.resources.getIdentifier(name, type, c.packageName)
    private fun id(name: String) = res("id", "sp_w_$name")
    private fun part(name: String) = RemoteViews(c.packageName, res("layout", name))
    private fun px(dp: Int) = (dp * c.resources.displayMetrics.density).toInt()
    private fun open(where: String) = Reminders.openIntent(c, where, 9000)
    private fun call(action: String, fill: Intent.() -> Unit): PendingIntent =
      PendingIntent.getBroadcast(c, 3, Intent(c, ReminderReceiver::class.java).setAction(action).apply(fill), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    private fun nameOf(l: JSONObject) = listOf(l.optString("n"), l.optString("r")).filter { it.isNotEmpty() }.joinToString(" · ")

    fun draw(widget: Int, w: Int, h: Int): RemoteViews {
      val v = part("sp_widget")
      val day = shown(widget)
      val own = day != usual
      val lessons = if (own) lessons(day).filter { day != today || it.optString("e", "24:00") > now } else ahead(day)
      val first = lessons.firstOrNull()
      val due = due(day, own)
      val header = h >= 128
      val edge = if (header) 12 else 6

      v.tint(id("bg"), bg)
      v.setViewPadding(id("body"), px(edge), px(if (header) 8 else 6), px(edge), px(if (header) 8 else 6))
      v.setOnClickPendingIntent(id("root"), open("go:today"))

      /* the card with the first lesson: name always, then times, then topic, as far as there is room */
      val topic = first?.optString("t")?.ifEmpty { if (first.optInt("q") == 1) text.optString("none") else "" } ?: ""
      var room = h - (if (header) 16 + HEADER else 12) - 18 - (24 * scale).toInt()
      val times = first != null && room >= 17 * scale
      if (times) room -= (17 * scale).toInt()
      val withTopic = topic.isNotEmpty() && room >= 18 * scale
      if (withTopic) room -= (18 * scale).toInt()
      card(v, first, day, if (withTopic) topic else "", times, header, w)

      /* the lines below: at least half of them for what is due, when there is enough of both; with one line the day comes first */
      val rest = lessons.drop(1)
      room -= 4
      val both = (room - HEAD) / ROW
      var forDue = 0
      var forLessons = minOf(rest.size, maxOf(0, room / ROW))
      if (due.isNotEmpty() && both > (if (rest.isEmpty()) 0 else 1)) {
        forDue = minOf(due.size, maxOf(both - rest.size, (both + 1) / 2))
        forLessons = minOf(rest.size, both - forDue)
      }
      val box = id("rows")
      v.removeAllViews(box)
      rest.take(forLessons).forEachIndexed { i, l -> v.addView(box, lesson(l, if (i == forLessons - 1) rest.size - forLessons else 0, w)) }
      if (forDue > 0) {
        val head = part("sp_widget_head")
        val more = due.drop(forDue).count { it.optString("d") !in ticked }
        head.write(id("head"), text.optString("due") + if (more > 0) " · " + text.optString("more").replace("{n}", "$more") else "", link)
        head.setOnClickPendingIntent(id("head"), open("go:tasks"))
        v.addView(box, head)
        due.take(forDue).forEach { v.addView(box, task(it, day)) }
      }

      v.show(id("header"), header)
      if (header) header(v, widget, day, own, w, if (forDue == 0) due.count { it.optString("d") !in ticked } else 0)
      return v
    }

    private fun header(v: RemoteViews, widget: Int, day: LocalDate, own: Boolean, w: Int, open: Int) {
      v.write(id("day"), dayName(day).ifEmpty { "School Planner" }, ink)
      val near = day <= today.plusDays(1)
      val sub = listOf(if (open > 0) "${text.optString("due")}: $open" else "", if (near) date(day) else if (!own) free(today) else "").filter { it.isNotEmpty() }
      v.write(id("sub"), sub.joinToString(" · "), faint)
      v.show(id("sub"), w >= 200)
      v.setOnClickPendingIntent(id("title"), open(if (day == today) "go:today" else "day:$day"))
      val at = days.indexOf(day)
      for ((name, dir) in listOf("back" to -1, "next" to 1)) {
        val there = days.getOrNull(at + dir) != null
        v.setViewVisibility(id(name), if (w < 230) View.GONE else if (there) View.VISIBLE else View.INVISIBLE)
        v.tint(id(name), faint)
        v.setContentDescription(id(name), text.optString(name))
        v.setOnClickPendingIntent(id(name), call("sp.day.$widget.$dir") { putExtra("id", widget).putExtra("dir", dir) })
      }
      v.tint(id("add_bg"), accent)
      v.tint(id("add_plus"), onAccent)
      v.setContentDescription(id("add"), text.optString("add"))
      v.setOnClickPendingIntent(id("add"), open("new:task"))
    }

    private fun card(v: RemoteViews, l: JSONObject?, day: LocalDate, topic: String, times: Boolean, header: Boolean, w: Int) {
      v.tint(id("card_bg"), card)
      v.show(id("card_bar"), l != null)
      v.show(id("topic"), topic.isNotEmpty())
      v.show(id("times"), times)
      if (l == null) {
        v.write(id("name"), free(day).ifEmpty { text.optString("free").ifEmpty { "School Planner" } }, faint)
        v.show(id("count"), false)
        v.show(id("when"), false)
        v.show(id("teach"), false)
        v.setOnClickPendingIntent(id("card"), open("go:today"))
        return
      }
      val color = ofClass(l.optString("c"))
      v.tint(id("card_bar"), color)
      v.write(id("name"), nameOf(l), ink)
      v.write(id("topic"), topic, faint)
      v.setOnClickPendingIntent(id("card"), open(l.optString("o")))
      val s = if (day == today) at(day, l.optString("s"), here) else null
      val e = if (day == today) at(day, l.optString("e"), here) else null
      val runs = s != null && e != null && s <= here
      val soon = s != null && !runs && Duration.between(here, s).toMinutes() < SOON
      /* during a lesson and shortly before it: straight into teach mode */
      val teach = l.optInt("k") == 1 && times && w >= 260 && s != null && (runs || Duration.between(here, s).toMinutes() < TEACH)
      v.show(id("teach"), teach)
      if (teach) {
        v.tint(id("teach_bg"), accent)
        v.tint(id("teach_play"), onAccent)
        v.setContentDescription(id("teach"), text.optString("teach"))
        v.setOnClickPendingIntent(id("teach"), open("teach:" + l.optString("o").removePrefix("lesson:")))
      }
      /* the time left counts down by itself; in a narrow widget the room of the class is worth more */
      v.show(id("count"), (runs || soon) && (w >= 200 || !times))
      if (runs || soon) {
        val left = Duration.between(here, if (runs) e else s).toMillis()
        val words = text.optString(if (runs) "left" else "soon").ifEmpty { "{n}" }.replace("%", "%%").replace("{n}", "%s")
        v.setChronometer(id("count"), SystemClock.elapsedRealtime() + left, if (w < 200) "%s" else words, true)
        v.setChronometerCountDown(id("count"), true)
        v.paint(id("count"), link)
      }
      /* no room for the line with the times: the beginning stands at the right */
      val before = if (header || day == today) "" else dayName(day) + " "
      v.show(id("when"), !times && !runs && !soon)
      v.write(id("when"), before + l.optString("s"), link)
      v.write(id("time"), before + "${l.optString("s")} – ${l.optString("e")}", faint)
      v.show(id("bar"), runs)
      if (runs) {
        val all = Duration.between(s, e).toMinutes().toInt().coerceAtLeast(1)
        v.setProgressBar(id("bar"), all, Duration.between(s, here).toMinutes().toInt(), false)
        if (Build.VERSION.SDK_INT >= 31) {
          val a = if (forced == null) color else if (night) color.second to color.second else color.first to color.first
          v.setColorStateList(id("bar"), "setProgressTintList", ColorStateList.valueOf(a.first), ColorStateList.valueOf(a.second))
        }
      }
    }

    private fun lesson(l: JSONObject, more: Int, w: Int): RemoteViews {
      val r = part("sp_widget_lesson")
      r.tint(id("row_bar"), ofClass(l.optString("c")))
      r.write(id("row_time"), l.optString("s"), faint)
      r.write(id("row_name"), nameOf(l), ink)
      r.write(id("row_topic"), if (w < 260) "" else l.optString("t"), faint)
      r.write(id("row_more"), text.optString("more").replace("{n}", "$more"), link)
      r.show(id("row_more"), more > 0)
      r.setOnClickPendingIntent(id("row"), open(l.optString("o")))
      return r
    }

    private fun task(x: JSONObject, day: LocalDate): RemoteViews {
      val r = part("sp_widget_task")
      val act = x.optString("d")
      val done = act.isNotEmpty() && act in ticked
      val over = x.optBoolean("late")
      r.setImageViewResource(id("tick_icon"), res("drawable", if (act.isEmpty()) "sp_w_dot" else if (done) "sp_w_done" else "sp_w_open"))
      r.tint(id("tick_icon"), if (done || act.isEmpty()) link else if (over) late else faint)
      if (act.isNotEmpty()) {
        r.setContentDescription(id("tick"), text.optString(if (done) "untick" else "tick") + ": " + x.optString("t"))
        r.setOnClickPendingIntent(id("tick"), call("sp.tick.$act") { putExtra("act", act).putExtra("open", x.optString("o")) })
      }
      r.write(id("task"), x.optString("t"), if (done) faint else ink)
      r.setInt(id("task"), "setPaintFlags", Paint.ANTI_ALIAS_FLAG or if (done) Paint.STRIKE_THRU_TEXT_FLAG else 0)
      /* another day than the one at the top, or the day that has passed */
      val d = try { LocalDate.parse(x.optString("w")) } catch (e: Exception) { day }
      r.write(id("task_day"), if (d == today || (d == day && shownAlone(day))) "" else dayName(d), if (over) late else faint)
      r.setOnClickPendingIntent(id("row"), open(x.optString("o")))
      return r
    }

    private fun shownAlone(day: LocalDate) = day != usual
  }
}
