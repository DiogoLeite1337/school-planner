package __PACKAGE__

import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneId
import java.time.ZoneOffset

/*
 * Two versions of a calendar (WebUntis, MyIFEN) compared: what is cancelled, moved or new in the next days.
 * The same rules as calSigs / calDiff / calLine in src/calendars.js, line by line; tests/caldiff.py compares both.
 * No Android classes in here, so it can be tried on a computer.
 */
object CalDiff {
  class Change(val t: String, val a: String, val b: String)

  class Words(
    val days: List<String>, val gone: String, val fresh: String, val room: String,
    val one: String, val many: String, val more: String,
  )

  /** each event as “date|start|end|name|room”, in school time */
  fun sigs(text: String, zone: ZoneId): List<String> {
    val out = java.util.TreeSet<String>()
    val blocks = text.replace(Regex("\r?\n[ \t]"), "").split(Regex("BEGIN:VEVENT", RegexOption.IGNORE_CASE)).drop(1)
    for (raw in blocks) {
      val lines = raw.split(Regex("END:VEVENT", RegexOption.IGNORE_CASE))[0].split('\n').map { it.trim() }
      fun prop(n: String): String? = lines.firstOrNull { it.startsWith("$n:", true) || it.startsWith("$n;", true) }
      fun value(n: String): String {
        val l = prop(n) ?: return ""
        var quoted = false
        for (i in l.indices) {
          if (l[i] == '"') quoted = !quoted
          if (l[i] == ':' && !quoted) return l.substring(i + 1).trim()
        }
        return ""
      }
      val a = time(prop("DTSTART"), zone) ?: continue
      if (value("STATUS").contains("CANCELLED", true)) continue
      val z = time(prop("DTEND"), zone)
      out.add(listOf(a.first, a.second, z?.second ?: "", unesc(value("SUMMARY")), unesc(value("LOCATION"))).joinToString("|") { clean(it) })
    }
    return out.toList()
  }

  private fun unesc(s: String) = s.replace(Regex("\\\\n", RegexOption.IGNORE_CASE), "\n").replace(Regex("\\\\([,;\\\\])"), "$1")
  private fun clean(s: String) = s.replace(Regex("[|\\s\\u00a0\\ufeff]+"), " ").trim()

  private fun time(line: String?, zone: ZoneId): Pair<String, String>? {
    if (line == null) return null
    val c = line.lastIndexOf(':')
    if (c < 0) return null
    val params = line.substring(0, c)
    val v = line.substring(c + 1).trim()
    val m = Regex("^(\\d{4})(\\d{2})(\\d{2})(?:T(\\d{2})(\\d{2}))?").find(v) ?: return null
    val (y, mo, d, h, mi) = m.destructured
    if (h.isEmpty() || params.contains("VALUE=DATE", true) && !params.contains("VALUE=DATE-TIME", true)) return Pair("$y-$mo-$d", "")
    val wall = try { LocalDateTime.of(y.toInt(), mo.toInt(), d.toInt(), h.toInt(), mi.toInt()) } catch (e: Exception) { return null }
    val tzid = Regex("TZID=\"?([^\";:]+)", RegexOption.IGNORE_CASE).find(params)?.groupValues?.get(1)
    val from: ZoneId? = if (v.endsWith("Z", true)) ZoneOffset.UTC else try { tzid?.let { ZoneId.of(it) } } catch (e: Exception) { null }
    val t = if (from == null || from == zone) wall else wall.atZone(from).withZoneSameInstant(zone).toLocalDateTime()
    return Pair(t.toLocalDate().toString(), "%02d:%02d".format(java.util.Locale.ROOT, t.hour, t.minute))
  }

  fun diff(old: List<String>, now: List<String>, today: String, time: String, days: Int): List<Change> {
    if (old.isEmpty() || now.isEmpty()) return emptyList()
    val lastOld = old.max().take(10)
    val lim = minOf(LocalDate.parse(today).plusDays(days.toLong()).toString(), lastOld)
    fun near(x: String): Boolean {
      val p = x.split('|')
      return p[0] <= lim && (p[0] > today || (p[0] == today && (p[2].isEmpty() || p[2] > time)))
    }
    val a = old.toHashSet()
    val b = now.toHashSet()
    val fresh = now.filter { it !in a && near(it) }.toMutableList()
    fun take(f: (List<String>) -> Boolean): String {
      val i = fresh.indexOfFirst { f(it.split('|')) }
      return if (i < 0) "" else fresh.removeAt(i)
    }
    val out = mutableListOf<Change>()
    for (g in old.filter { it !in b && near(it) }) {
      val p = g.split('|')
      val to = take { it[0] == p[0] && it[3] == p[3] && it[1] == p[1] }
        .ifEmpty { take { it[0] == p[0] && it[3] == p[3] } }
        .ifEmpty { take { it[0] == p[0] && it[1] == p[1] } }
      out.add(Change(if (to.isEmpty()) "gone" else "moved", g, to))
    }
    fresh.forEach { out.add(Change("new", "", it)) }
    return out.sortedBy { it.a.ifEmpty { it.b } }
  }

  fun line(x: Change, w: Words): String {
    val p = x.a.ifEmpty { x.b }.split('|')
    val d = p[0]
    val head = "${w.days[LocalDate.parse(d).dayOfWeek.value - 1]} ${d.substring(8)}.${d.substring(5, 7)} ${if (p[1].isEmpty()) "" else p[1] + " "}${p[3]}"
    if (x.t == "gone") return "$head: ${w.gone}"
    if (x.t == "new") return "$head: ${w.fresh}${if (p[4].isEmpty()) "" else " · " + p[4]}"
    val q = x.b.split('|')
    val out = mutableListOf<String>()
    if (p[3] != q[3]) out.add(q[3])
    if (p[1] != q[1] || p[2] != q[2]) out.add(q[1] + (if (q[2].isEmpty()) "" else "–" + q[2]))
    if (p[4] != q[4]) out.add("${w.room} ${q[4].ifEmpty { "—" }}")
    return "$head → ${out.joinToString(", ")}"
  }

  fun title(name: String, n: Int, w: Words) = (if (n == 1) w.one else w.many).replace("{c}", name).replace("{n}", n.toString())
  fun body(list: List<Change>, w: Words): String {
    val l = list.map { line(it, w) }
    return l.take(5).joinToString("\n") + (if (l.size > 5) "\n" + w.more.replace("{n}", (l.size - 5).toString()) else "")
  }
}
