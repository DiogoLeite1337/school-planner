package lu.test

/* The Kotlin files of the app in a simulated Android (Robolectric): buttons of notifications, sharing, widget. Started by tests/native/android_app.py */
import android.app.*
import android.appwidget.*
import android.content.*
import android.graphics.*
import android.net.Uri
import android.view.*
import android.widget.*
import androidx.test.core.app.ApplicationProvider
import org.json.*
import org.junit.Assert.*
import org.junit.*
import org.junit.runner.RunWith
import org.robolectric.*
import org.robolectric.annotation.*
import java.io.File

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class PhoneTest {
  private val c: Context get() = ApplicationProvider.getApplicationContext()
  private val nm get() = c.getSystemService(NotificationManager::class.java)
  private fun item(key: String, dt: Long, open: String, acts: String) = JSONObject("""{"key":"$key","at":${System.currentTimeMillis() + dt},"until":${System.currentTimeMillis() + dt + 3600000},"ch":"due","title":"T $key","body":"b","open":"$open","acts":$acts}""")
  private val acts = """[{"act":"done:task:a","label":"Done"},{"act":"later:task:a:2026-01-02","label":"Tomorrow","hours":24},{"act":"snooze","label":"In 1 hour"}]"""
  private fun plan(vararg x: JSONObject, widget: JSONObject = JSONObject()) = JSONObject().put("items", JSONArray(x.toList())).put("cal", JSONArray()).put("tz", "Europe/Luxembourg").put("widget", widget).put("channels", JSONObject()).toString()
  @Before fun allow() { Shadows.shadowOf(c as Application).grantPermissions("android.permission.POST_NOTIFICATIONS") }

  private fun press(n: Notification, i: Int) { val it = Shadows.shadowOf(n.actions[i].actionIntent).savedIntent; Reminders.pressed(c, it.getStringExtra("act")!!, it.getStringExtra("note")!!, it.getIntExtra("id", 0)) }

  @Test fun buttons() {
    Reminders.setPlan(c, plan(item("m", -1000, "ref:task:a", acts), item("e", 7200000, "ref:task:a", acts), item("other", 7200000, "ref:task:b", "[]")))
    assertEquals(1, nm.activeNotifications.size)
    val n = nm.activeNotifications[0].notification
    assertEquals(listOf("Done", "Tomorrow", "In 1 hour"), n.actions.map { it.title.toString() })
    press(n, 2)
    assertEquals("gone after a button", 0, nm.activeNotifications.size)
    assertEquals("[]", Reminders.acts(c))
    val extra = JSONArray(Reminders.prefs(c).getString("extra", "[]")); assertEquals(1, extra.length()); assertTrue(extra.getJSONObject(0).getLong("at") > System.currentTimeMillis() + 3500000)
    // the page sends its plan again: the snoozed one stays
    Reminders.setPlan(c, plan()); assertEquals(1, JSONArray(Reminders.prefs(c).getString("extra", "[]")).length())
    press(n, 0)
    assertEquals("""["done:task:a"]""", Reminders.acts(c)); assertEquals("[]", Reminders.acts(c))
  }
  @Test fun doneTellsNothingMore() {
    Reminders.setPlan(c, plan(item("m", -1000, "ref:task:a", acts), item("e", 60000, "ref:task:a", acts)))
    press(nm.activeNotifications[0].notification, 0)
    val fired = JSONObject(Reminders.prefs(c).getString("fired", "{}")); assertTrue(fired.has("e"))
    Reminders.setPlan(c, plan(item("m2", -1000, "ref:task:x", acts)))
    press(nm.activeNotifications[0].notification, 1)
    val extra = JSONArray(Reminders.prefs(c).getString("extra", "[]")).getJSONObject(0)
    assertTrue(extra.getString("key").startsWith("d:")); assertEquals(24.0, (extra.getLong("at") - System.currentTimeMillis()) / 3600000.0, 0.01)
    Reminders.setPlan(c, plan()); assertEquals("the page knows it now", 0, JSONArray(Reminders.prefs(c).getString("extra", "[]")).length())
  }
  @Test fun receiver() {
    Reminders.setPlan(c, plan(item("m", -1000, "ref:task:a", acts)))
    val it = Shadows.shadowOf(nm.activeNotifications[0].notification.actions[0].actionIntent).savedIntent
    assertEquals(ReminderReceiver::class.java.name, it.component!!.className)
  }
  private fun share(i: Intent): String { val a = Robolectric.buildActivity(MainActivity::class.java, i).create().get(); var s = ""; for (k in 0..50) { s = a.shared(); if (s.isNotEmpty()) break; Thread.sleep(40) }; return s }
  @Test fun shareFiles() {
    val u = Uri.parse("content://teams.files/42/doc"); Shadows.shadowOf(c.contentResolver).registerInputStream(u, "hello".byteInputStream())
    val o = JSONObject(share(Intent(Intent.ACTION_SEND).setType("*/*").putExtra(Intent.EXTRA_STREAM, u).putExtra(Intent.EXTRA_TEXT, "note")))
    assertEquals("note", o.getString("text")); assertEquals(0, o.getInt("failed")); assertEquals("hello", File(o.getJSONArray("files").getString(0)).readText())
  }
  @Test fun shareNeverOurOwnFiles() {
    val secret = File(c.filesDir, "secret.txt").apply { writeText("x") }
    val o = JSONObject(share(Intent(Intent.ACTION_SEND_MULTIPLE).setType("*/*").putParcelableArrayListExtra(Intent.EXTRA_STREAM, arrayListOf(Uri.fromFile(secret), Uri.parse("content://${c.packageName}.fileprovider/x")))))
    assertEquals(0, o.getJSONArray("files").length()); assertEquals(2, o.getInt("failed"))
  }
  @Test fun normalStartSharesNothing() { assertEquals("", Robolectric.buildActivity(MainActivity::class.java, Intent(Intent.ACTION_MAIN)).create().get().shared()) }

  // ------------------------------------------------------------------ widget
  /* a zone in which it is ten something now: the lessons of the day never cross midnight */
  private val zone = java.time.ZoneOffset.ofHours(java.time.ZonedDateTime.now(java.time.ZoneOffset.UTC).hour.let { h -> if (10 - h < -12) 34 - h else 10 - h })
  private val here get() = java.time.ZonedDateTime.now(zone)
  private fun clock(min: Long) = here.plusMinutes(min).let { "%02d:%02d".format(it.hour, it.minute) }
  private fun lesson(s: String, e: String, n: String, r: String, t: String, col: String) = JSONObject().put("s", s).put("e", e).put("n", n).put("r", r).put("t", t).put("c", col).put("o", "lesson:$n").put("k", if (n.startsWith("Klassen")) 0 else 1)
  private fun due(t: String, id: String, plus: Long = 0, tick: Boolean = true) = JSONObject().put("t", t).put("late", plus < 0).put("w", "${here.toLocalDate().plusDays(plus)}").put("d", if (tick) "done:task:$id" else "").put("o", "ref:task:$id")
  private val words = """{"today":"Heute","tomorrow":"Morgen","days":["Mo","Di","Mi","Do","Fr","Sa","So"],"due":"Zu erledigen","free":"Keine Stunden","none":"nicht geplant","more":"+{n} weitere","left":"noch {n}","soon":"in {n}","add":"Neue Aufgabe","teach":"Unterrichten","back":"Voriger Tag","next":"Nächster Tag","tick":"Erledigt","untick":"Nicht erledigt"}"""
  /** first = minutes from now to the beginning of the first lesson */
  private fun data(first: Long? = -20, look: String = "{}"): String {
    val d = here.toLocalDate()
    val lessons = JSONObject().put("${d.plusDays(1)}", JSONArray(listOf(lesson("08:00", "08:50", "5G9", "C12", "Tabellen", "#7c3aed"), lesson("14:30", "15:20", "1TPEL", "", "", "#18181b"))))
    if (first != null) lessons.put("$d", JSONArray(listOf(lesson(clock(first), clock(first + 50), "3GIX", "B204", "3.2 La boucle while", "#2563eb"), lesson("14:00", "14:50", "5G8 · Gr. 2", "A101", "Scratch: Schleifen", "#ea580c"), lesson("15:00", "15:50", "6C8", "A7", "Netzwerke", "#16a34a"), lesson("16:00", "17:30", "Klassenkonferenz 5G8", "", "", "#ea580c"))))
    val w = JSONObject().put("lessons", lessons).put("text", JSONObject(words)).put("look", JSONObject(look)).put("free", JSONObject())
      .put("due", JSONObject().put("$d", JSONArray(listOf(due("Kopien drucken", "a", -2), due("Test 2 an den Tutor schicken", "b"))))
        .put("${d.plusDays(1)}", JSONArray(listOf(due("Test: Schleifen · 5G8", "c", 1, false)))).put("${d.plusDays(2)}", JSONArray(listOf(due("Elternabend vorbereiten", "d", 2)))))
    return JSONObject(plan(widget = w)).put("tz", "$zone").toString()
  }
  private fun walk(v: View, f: (View) -> Unit) { if (v.visibility == View.VISIBLE) { f(v); if (v is ViewGroup) for (i in 0 until v.childCount) walk(v.getChildAt(i), f) } }
  private fun texts(v: View): List<String> { val out = mutableListOf<String>(); walk(v) { if (it is TextView && it.text.isNotEmpty()) out.add(it.text.toString()) }; return out }
  private fun View.find(name: String): View = findViewById(c.resources.getIdentifier("sp_w_$name", "id", c.packageName))
  private fun View.names(name: String): List<View> { val id = c.resources.getIdentifier("sp_w_$name", "id", c.packageName); val out = mutableListOf<View>(); walk(this) { if (it.id == id) out.add(it) }; return out }
  private fun place(v: View, w: Int, h: Int): View { val d = c.resources.displayMetrics.density; val (x, y) = (w * d).toInt() to (h * d).toInt(); v.measure(View.MeasureSpec.makeMeasureSpec(x, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(y, View.MeasureSpec.EXACTLY)); v.layout(0, 0, x, y); return v }
  private fun picture(v: View, name: String) { val b = Bitmap.createBitmap(v.width, v.height, Bitmap.Config.ARGB_8888); v.draw(Canvas(b)); File(System.getProperty("shots")!!, "$name.png").outputStream().use { b.compress(Bitmap.CompressFormat.PNG, 100, it) } }
  private val manager get() = AppWidgetManager.getInstance(c)
  private fun add() = Shadows.shadowOf(manager).createWidget(PlannerWidget::class.java, R.layout.sp_widget)
  private fun widget(w: Int, h: Int, id: Int = add()): View {
    manager.updateAppWidgetOptions(id, android.os.Bundle().apply { putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, w); putInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, h) })
    PlannerWidget.refresh(c)
    return place(Shadows.shadowOf(manager).getViewFor(id), w, h)
  }
  /* every sent tap arrives where the manifest sends it; here by hand, because the receiver works in a thread of its own */
  private fun tap(v: View) {
    val before = Shadows.shadowOf(c as Application).broadcastIntents.size
    assertTrue(v.performClick())
    val it = Shadows.shadowOf(c as Application).broadcastIntents.drop(before).single()
    if (it.action!!.startsWith("sp.day.")) PlannerWidget.step(c, it.getIntExtra("id", 0), it.getIntExtra("dir", 0))
    else { Reminders.tick(c, it.getStringExtra("act")!!, it.getStringExtra("open")!!); PlannerWidget.refresh(c) }
  }

  private fun opens(v: View): String? { assertTrue(v.performClick()); return Shadows.shadowOf(c as Application).nextStartedActivity.getStringExtra("sp_open") }

  @Test @Config(qualifiers = "xxhdpi") fun widgetTeach() {
    Reminders.setPlan(c, data()); val now = widget(360, 220)
    assertEquals(View.VISIBLE, now.find("teach").visibility); assertEquals("teach:3GIX", opens(now.find("teach"))); assertEquals("lesson:3GIX", opens(now.find("card"))); picture(now, "w-teach")
    assertEquals("no room in a narrow one", View.GONE, widget(200, 220).find("teach").visibility)
    Reminders.setPlan(c, data(25)); assertEquals("too early", View.GONE, widget(360, 220).find("teach").visibility)
    Reminders.setPlan(c, data(15)); assertEquals(View.VISIBLE, widget(360, 220).find("teach").visibility)
    Reminders.setPlan(c, data(null)); assertEquals("tomorrow", View.GONE, widget(360, 220).find("teach").visibility)
  }
  @Test fun widgetTickedMakesRoom() {
    Reminders.setPlan(c, data(null)); val id = add()
    fun tasks() = widget(360, 230, id).names("task").map { (it as TextView).text.toString() }
    val before = tasks(); assertEquals("Kopien drucken", before[0]); assertTrue(before.size < 4)
    tap(widget(360, 230, id).names("tick")[0]); assertEquals("stays for a moment", before, tasks())
    Reminders.prefs(c).edit().putLong("ticked_at", System.currentTimeMillis() - 61000).commit()
    val after = tasks(); assertEquals("then the next one comes up", "Test 2 an den Tutor schicken", after[0]); assertFalse(after.contains("Kopien drucken"))
  }
  @Test fun iconShortcuts() {
    val a = Robolectric.buildActivity(MainActivity::class.java, Intent(Intent.ACTION_MAIN)).create().get()
    a.shortcuts("""[{"open":"new:task","label":"New task","icon":"add"},{"open":"teach:now","label":"Teach now","icon":"play"},{"open":"go:timetable","label":"Timetable","icon":"day"},{"open":"go:grades","label":"Gradebook","icon":"marks"}]""")
    val l = c.getSystemService(android.content.pm.ShortcutManager::class.java).dynamicShortcuts.sortedBy { it.rank }
    assertEquals(listOf("New task", "Teach now", "Timetable", "Gradebook"), l.map { it.shortLabel.toString() }); assertEquals("teach:now", l[1].intent!!.getStringExtra("sp_open"))
    assertEquals("a cold start leads there too", "teach:now", Robolectric.buildActivity(MainActivity::class.java, l[1].intent!!).create().get().opened())
    val b = Bitmap.createBitmap(4 * 216, 432, Bitmap.Config.ARGB_8888); val cv = Canvas(b); cv.drawColor(Color.GRAY)
    listOf("add", "play", "day", "marks").forEachIndexed { i, n -> c.getDrawable(c.resources.getIdentifier("sp_s_$n", "drawable", c.packageName))!!.apply { setBounds(i * 216, 0, i * 216 + 210, 210) }.draw(cv) }
    c.getDrawable(c.resources.getIdentifier("sp_icon_mono", "drawable", c.packageName))!!.apply { setBounds(0, 216, 216, 432) }.draw(cv)
    File(System.getProperty("shots")!!, "s-icons.png").outputStream().use { b.compress(Bitmap.CompressFormat.PNG, 100, it) }
  }
  @Test fun screenStaysOn() {
    val a = Robolectric.buildActivity(MainActivity::class.java, Intent(Intent.ACTION_MAIN)).create().get(); val flag = WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
    a.keepOn(true); assertTrue(a.window.attributes.flags and flag != 0); a.keepOn(false); assertEquals(0, a.window.attributes.flags and flag)
  }

  @Test @Config(qualifiers = "xxhdpi") fun widgetNow() {
    Reminders.setPlan(c, data())
    val v = widget(360, 400); val t = texts(v); println(t)
    assertEquals("Heute", t[0]); assertTrue(t.contains("3GIX · B204")); assertTrue(t.contains("3.2 La boucle while")); assertTrue(t.contains("5G8 · Gr. 2 · A101")); assertTrue(t.contains("Kopien drucken"))
    val left = v.find("count") as Chronometer
    assertTrue(left.isCountDown); assertTrue("${left.text}", left.text.matches(Regex("noch (30|29):\\d\\d")))
    val bar = v.find("bar") as ProgressBar; assertEquals(View.VISIBLE, bar.visibility); assertEquals(50, bar.max); assertEquals(20, bar.progress)
    picture(v, "w-now")
  }
  @Test @Config(qualifiers = "xxhdpi") fun widgetTimes() {
    Reminders.setPlan(c, data(25)); val soon = widget(360, 220)
    assertTrue((soon.find("count") as TextView).text.toString().startsWith("in 2")); assertEquals(View.GONE, soon.find("bar").visibility); picture(soon, "w-soon")
    assertTrue("little room: the day comes first, the rest as numbers", texts(soon).containsAll(listOf("14:00", "+1 weitere")) && (soon.find("sub") as TextView).text.startsWith("Zu erledigen: 4"))
    Reminders.setPlan(c, data(150)); val later = widget(360, 220); assertEquals("a countdown only in the last hour", View.GONE, later.find("count").visibility)
    Reminders.setPlan(c, data(-50 * 4)); assertEquals("over: the next one", "5G8 · Gr. 2 · A101", (widget(360, 220).find("name") as TextView).text.toString())
    Reminders.setPlan(c, data(null)); val tomorrow = widget(360, 300); assertEquals("Morgen", texts(tomorrow)[0]); assertTrue(texts(tomorrow).contains("5G9 · C12")); picture(tomorrow, "w-tomorrow")
  }
  @Test @Config(qualifiers = "xxhdpi") fun widgetTick() {
    val a = JSONObject(data()); a.put("items", JSONArray(listOf(item("e", 60000, "ref:task:a", acts)))); Reminders.setPlan(c, a.toString())
    val id = add(); val before = widget(360, 460, id); val tasks = before.names("tick").size
    tap(before.names("tick")[0])
    assertEquals("done:task:a", Reminders.waiting(c).single()); assertTrue("no reminder about it", JSONObject(Reminders.prefs(c).getString("fired", "{}")!!).has("e"))
    val v = widget(360, 460, id); val row = v.names("task").first { (it as TextView).text == "Kopien drucken" } as TextView
    assertTrue(row.paintFlags and Paint.STRIKE_THRU_TEXT_FLAG != 0); assertEquals(tasks, v.names("tick").size); picture(v, "w-ticked")
    tap(v.names("tick")[0])
    assertEquals("once more: not done", emptySet<String>(), Reminders.waiting(c)); assertFalse(JSONObject(Reminders.prefs(c).getString("fired", "{}")!!).has("e"))
    tap(widget(360, 460, id).names("tick")[0]); assertEquals("""["done:task:a"]""", Reminders.acts(c)); assertEquals("[]", Reminders.acts(c))
    assertFalse("a test cannot be ticked off", v.names("tick").last { !it.hasOnClickListeners() }.hasOnClickListeners())
  }
  @Test @Config(qualifiers = "xxhdpi") fun widgetDays() {
    Reminders.setPlan(c, data()); val id = add(); val other = add()
    assertEquals(View.INVISIBLE, widget(360, 300, id).find("back").visibility)
    tap(widget(360, 300, id).find("next")); val v = widget(360, 300, id)
    assertEquals("Morgen", texts(v)[0]); assertTrue(texts(v).contains("5G9 · C12")); assertFalse("only what is due then", texts(v).contains("Kopien drucken")); assertEquals("the other widget stays", "Heute", texts(widget(360, 300, other))[0]); picture(v, "w-day")
    tap(v.find("next")); val last = widget(360, 300, id); assertTrue(texts(last).contains("Elternabend vorbereiten")); assertTrue(texts(last).contains("Keine Stunden")); assertEquals(View.INVISIBLE, last.find("next").visibility); picture(last, "w-free")
    assertEquals("the day opens in the timetable", "day:${here.toLocalDate().plusDays(2)}", opens(last.find("title")))
    tap(last.find("back")); tap(widget(360, 300, id).find("back")); assertEquals("Heute", texts(widget(360, 300, id))[0]); assertEquals("go:today", opens(widget(360, 300, id).find("title")))
    tap(widget(360, 300, id).find("next")); Reminders.prefs(c).edit().putString("day_$id", "${here.toLocalDate().plusDays(1)}|1").commit(); assertEquals("back by itself", "Heute", texts(widget(360, 300, id))[0])
  }
  private val violet = """{"dark":true,"accent":["#7c3aed","#7c3aed"],"link":["#6d33d0","#bd9cf6"]}"""
  @Test @Config(qualifiers = "night-xxhdpi") fun widgetNight() { Reminders.setPlan(c, data()); picture(widget(360, 400), "w-night") }
  @Test @Config(qualifiers = "xxhdpi") fun widgetForcedDark() { Reminders.setPlan(c, data(look = violet)); val v = widget(360, 400); picture(v, "w-dark"); assertEquals(Color.parseColor("#F4F4F5"), (v.find("name") as TextView).currentTextColor) }
  @Test @Config(sdk = [28], qualifiers = "night-xxhdpi") fun widgetOldAndroid() { Reminders.setPlan(c, data()); val v = widget(360, 400); picture(v, "w-old"); assertEquals(Color.parseColor("#F4F4F5"), (v.find("name") as TextView).currentTextColor) }
  @Test fun widgetEmpty() { Reminders.setPlan(c, plan()); assertEquals("School Planner", texts(widget(300, 200))[0]) }
  @Test fun widgetSizes() { // Android 12: one drawing for each size
    Reminders.setPlan(c, data()); val id = add()
    manager.updateAppWidgetOptions(id, android.os.Bundle().apply { putParcelableArrayList(AppWidgetManager.OPTION_APPWIDGET_SIZES, arrayListOf(android.util.SizeF(360f, 200f), android.util.SizeF(640f, 90f))) })
    PlannerWidget.refresh(c); assertTrue(texts(Shadows.shadowOf(manager).getViewFor(id)).contains("3GIX · B204"))
  }
  /* nothing cut off, in any size and with large text */
  private fun fits() {
    var bad = ""; val scale = c.resources.configuration.fontScale
    for (first in listOf(-20L, 25L, null)) { Reminders.setPlan(c, data(first)); val id = add()
      for (w in listOf(110, 160, 230, 300, 360, 420, 640)) for (h in 56..620 step 12) { val v = widget(w, h, id)
        walk(v) { x -> val p = x.parent as? View; if (p != null && p !== v && p.isShown && (x.bottom > p.height || (x is TextView && x.layout != null && x.layout.height > x.height))) bad += "$scale ${w}x$h ${c.resources.getResourceEntryName(if (x.id > 0) x.id else p.id)} ${x.bottom}>${p.height}\n" }
        if (w == 360 && scale == 1f && first == -20L && h in listOf(56, 92, 128, 176)) picture(v, "w-h$h"); if (w == 160 && scale == 1f && first == -20L && h == 176) picture(v, "w-narrow") } }
    assertEquals("", bad.take(1500))
  }
  @Test @Config(qualifiers = "xxhdpi") fun widgetFits() = fits()
  @Test @Config(qualifiers = "xxhdpi", fontScale = 1.3f) fun widgetFitsLarge() = fits()
  @Test @Config(qualifiers = "xxhdpi", fontScale = 1.5f) fun widgetFitsLarger() { fits(); Reminders.setPlan(c, data()); picture(widget(360, 400), "w-large") }
}
