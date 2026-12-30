package __PACKAGE__

import android.Manifest
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ShortcutInfo
import android.content.pm.ShortcutManager
import android.graphics.Color
import android.graphics.drawable.Icon
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.print.PrintAttributes
import android.print.PrintManager
import android.provider.DocumentsContract
import android.provider.OpenableColumns
import android.provider.Settings
import android.view.View
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.MimeTypeMap
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.lang.ref.WeakReference

/*
 * School Planner — Android window (copied over the generated MainActivity by scripts/android_setup.py).
 *
 * 1. Window: the page fills the whole display, behind the status bar, the camera hole and the navigation bar. The WebView
 *    does not tell the page how big these are, so their sizes (in screen pixels) go to window.__spInsets and
 *    SPAndroid.insets(); the page keeps its buttons and texts out of them. Only the keyboard makes the page smaller.
 *    The page reports its background colour (SPAndroid.setBars), which also decides between dark and light system icons.
 * 2. Sync folder (Syncthing): the planner reads and writes the folder with the same Rust file commands as on a
 *    computer. Android only allows that with “All files access” (Android 11+) or the storage permission (older
 *    Android). storageState / requestStorage handle the permission, pickFolder opens the system folder picker and
 *    turns the chosen folder into its real path (/storage/emulated/0/…), which Syncthing-Fork syncs as well.
 * 3. Printing: a WebView has no window.print(). print(name) prints the page itself, printHtml(html, name) a separate document
 *    (print views). Both open Android's own print screen, where “Save as PDF” is one of the printers.
 * 4. Notifications: Reminders.kt. A tap on one opens this window; the page asks with remindOpened() where to go.
 * 5. Share → School Planner (Teams, camera, files): the files are copied to the private cache at once, because the permission to
 *    read them ends with this window. The page asks with shared(), reads them and deletes them with sharedDone().
 * 6. keepOn(on): the screen does not go dark during a lesson in teach mode. shortcuts(json): what appears when the app icon is held.
 * Answers to the page go through window.__spAndroidReply(id, value).
 */
class MainActivity : TauriActivity() {
  private var barColor = Color.parseColor("#F6F6F7")
  private var web: WebView? = null
  private var pickId: String? = null
  private var permId: String? = null
  private var printView: WebView? = null // kept until the next print, the print screen draws from it
  @Volatile private var openFrom = "" // where the tapped notification leads
  @Volatile private var sharedJson = "" // what another app has shared
  @Volatile private var insetsJson = "{\"top\":0,\"right\":0,\"bottom\":0,\"left\":0}"

  private val pickTree = registerForActivityResult(ActivityResultContracts.OpenDocumentTree()) { uri: Uri? ->
    val id = pickId ?: return@registerForActivityResult
    pickId = null
    val out = JSONObject()
    if (uri == null) {
      out.put("cancelled", true)
    } else {
      val path = treeUriToPath(uri)
      if (path == null) out.put("error", "not-local").put("uri", uri.toString()) else out.put("path", path)
    }
    reply(id, out.toString())
  }

  private val allFilesSettings = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { _ ->
    val id = permId ?: return@registerForActivityResult
    permId = null
    reply(id, storageState())
  }

  private val legacyPermission = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { _ ->
    val id = permId ?: return@registerForActivityResult
    permId = null
    reply(id, storageState())
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    // the colour of the last time: no white window before the page is drawn
    barColor = getPreferences(MODE_PRIVATE).getInt("bar", barColor)
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
    current = WeakReference(this)
    if (savedInstanceState == null) {
      takeOpen(intent)
      takeShare(intent)
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      val lp = window.attributes
      lp.layoutInDisplayCutoutMode =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
        else WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
      window.attributes = lp
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) window.isNavigationBarContrastEnforced = false
    val content = findViewById<View>(android.R.id.content)
    content.setBackgroundColor(barColor)
    ViewCompat.setOnApplyWindowInsetsListener(content) { v, insets ->
      val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
      val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
      val keyboard = ime.bottom > bars.bottom
      v.setPadding(0, 0, 0, if (keyboard) ime.bottom else 0)
      insetsJson = JSONObject()
        .put("top", bars.top)
        .put("right", bars.right)
        .put("bottom", if (keyboard) 0 else bars.bottom)
        .put("left", bars.left)
        .toString()
      web?.let { w -> w.post { w.evaluateJavascript("window.__spInsets && window.__spInsets($insetsJson)", null) } }
      WindowInsetsCompat.CONSUMED
    }
  }

  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    web = webView
    webView.isVerticalScrollBarEnabled = false
    webView.isHorizontalScrollBarEnabled = false
    webView.setBackgroundColor(barColor)
    webView.addJavascriptInterface(PlannerBridge(this), "SPAndroid")
  }

  /* back from the “All files access” page without a result (some phones): answer anyway */
  override fun onResume() {
    super.onResume()
    val id = permId ?: return
    if (hasStorage()) {
      permId = null
      reply(id, storageState())
    }
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    takeOpen(intent)
    takeShare(intent)
    web?.let { w -> w.post { w.evaluateJavascript("window.__spOpened && window.__spOpened()", null) } }
  }

  private fun takeOpen(i: Intent?) {
    val o = i?.getStringExtra("sp_open") ?: return
    // opened again from the list of recent apps: the old notification is not meant
    if (i.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY == 0) openFrom = o
    i.removeExtra("sp_open")
  }

  fun opened(): String {
    val o = openFrom
    openFrom = ""
    return o
  }

  // ------------------------------------------------------------------ share
  private val sharedDir get() = File(cacheDir, "shared")

  @Suppress("DEPRECATION")
  private fun takeShare(i: Intent?) {
    if (i == null || (i.action != Intent.ACTION_SEND && i.action != Intent.ACTION_SEND_MULTIPLE)) return
    if (i.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0) return
    val uris = ArrayList<Uri>()
    if (i.action == Intent.ACTION_SEND) (i.getParcelableExtra<android.os.Parcelable>(Intent.EXTRA_STREAM) as? Uri)?.let { uris.add(it) }
    else i.getParcelableArrayListExtra<android.os.Parcelable>(Intent.EXTRA_STREAM)?.forEach { (it as? Uri)?.let { u -> uris.add(u) } }
    if (uris.isEmpty()) i.clipData?.let { c -> for (k in 0 until c.itemCount) c.getItemAt(k).uri?.let { uris.add(it) } }
    val text = listOfNotNull(i.getStringExtra(Intent.EXTRA_SUBJECT), i.getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString()).filter { it.isNotBlank() }.distinct().joinToString("\n")
    i.action = Intent.ACTION_MAIN // turned or started again: not a second time
    Thread {
      sharedDir.deleteRecursively()
      var failed = 0
      val paths = JSONArray()
      uris.take(50).forEachIndexed { k, u ->
        // only what other apps offer on purpose, never a path into our own storage
        val path = if (u.scheme == "content" && u.authority?.startsWith(packageName) != true) copyShared(u, File(sharedDir, "$k")) else null
        if (path == null) failed++ else paths.put(path)
      }
      if (paths.length() == 0 && text.isEmpty() && failed == 0) return@Thread
      sharedJson = JSONObject().put("files", paths).put("text", text).put("failed", failed).toString()
      tell("window.__spOpened && window.__spOpened()")
    }.start()
  }

  private fun copyShared(u: Uri, dir: File): String? {
    try {
      var name = ""
      contentResolver.query(u, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { if (it.moveToFirst()) name = it.getString(0) ?: "" }
      name = name.ifBlank { u.lastPathSegment ?: "" }.replace(Regex("[\\\\/:*?\"<>|\\u0000-\\u001f]"), "_").trim().trimStart('.').takeLast(120).ifBlank { "file" }
      if (!name.contains('.')) MimeTypeMap.getSingleton().getExtensionFromMimeType(contentResolver.getType(u))?.let { name += ".$it" }
      dir.mkdirs()
      val f = File(dir, name)
      var left = 300L * 1024 * 1024
      val buf = ByteArray(64 * 1024)
      (contentResolver.openInputStream(u) ?: return null).use { input ->
        f.outputStream().use { out ->
          while (true) {
            val n = input.read(buf)
            if (n < 0) break
            left -= n
            if (left < 0) { f.delete(); return null }
            out.write(buf, 0, n)
          }
        }
      }
      return f.absolutePath
    } catch (e: Exception) {
      android.util.Log.w("SchoolPlanner", e)
      return null
    }
  }

  fun shared(): String {
    val s = sharedJson
    sharedJson = ""
    return s
  }

  fun sharedDone() {
    Thread { sharedDir.deleteRecursively() }.start()
  }

  companion object {
    private var current = WeakReference<MainActivity>(null)
    /** a word to the page, if the window is there */
    fun tell(js: String) {
      val w = current.get()?.web ?: return
      w.post { w.evaluateJavascript(js, null) }
    }
  }

  fun insets(): String = insetsJson

  fun keepOn(on: Boolean) {
    runOnUiThread {
      if (on) window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    }
  }

  /** [{open, label, icon}]: a tap opens the same places as a notification (Reminders.openIntent) */
  fun shortcuts(json: String) {
    val m = getSystemService(ShortcutManager::class.java) ?: return
    val a = JSONArray(json)
    m.dynamicShortcuts = (0 until minOf(a.length(), 4, m.maxShortcutCountPerActivity)).map { i ->
      val x = a.getJSONObject(i)
      val open = x.getString("open")
      val icon = resources.getIdentifier("sp_s_" + x.optString("icon"), "drawable", packageName)
      val b = ShortcutInfo.Builder(this, open).setShortLabel(x.getString("label")).setRank(i)
        .setIntent(Intent(this, MainActivity::class.java).setAction("sp.open.$open").putExtra("sp_open", open).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP))
      if (icon != 0) b.setIcon(Icon.createWithResource(this, icon))
      b.build()
    }
  }

  fun applyBars(color: String, dark: Boolean) {
    runOnUiThread {
      try {
        barColor = Color.parseColor(color)
        getPreferences(MODE_PRIVATE).edit().putInt("bar", barColor).apply()
        findViewById<View>(android.R.id.content).setBackgroundColor(barColor)
        web?.setBackgroundColor(barColor)
        val ctl = WindowCompat.getInsetsController(window, window.decorView)
        ctl.isAppearanceLightStatusBars = !dark
        ctl.isAppearanceLightNavigationBars = !dark
      } catch (e: Exception) {
      }
    }
  }

  // ------------------------------------------------------------------ printing
  private fun startPrint(view: WebView, name: String) {
    try {
      val manager = getSystemService(PRINT_SERVICE) as PrintManager
      val a4 = PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build()
      manager.print(name, view.createPrintDocumentAdapter(name), a4)
    } catch (e: Exception) {
      web?.evaluateJavascript("window.__spPrintFailed && window.__spPrintFailed(${JSONObject.quote(e.toString())})", null)
    }
  }

  fun printPage(name: String) {
    runOnUiThread { web?.let { startPrint(it, name) } }
  }

  fun printHtml(html: String, name: String) {
    runOnUiThread {
      val view = WebView(this)
      printView = view
      var started = false
      view.webViewClient = object : WebViewClient() {
        override fun onPageFinished(v: WebView, url: String?) {
          if (started) return
          started = true
          // the fonts inside the document need a moment
          v.postDelayed({ startPrint(v, name) }, 400)
        }
      }
      view.loadDataWithBaseURL(null, html, "text/html", "UTF-8", null)
    }
  }

  // ------------------------------------------------------------------ storage
  fun hasStorage(): Boolean =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) Environment.isExternalStorageManager()
    else ContextCompat.checkSelfPermission(this, Manifest.permission.WRITE_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED

  fun storageState(): String = JSONObject()
    .put("granted", hasStorage())
    .put("sdk", Build.VERSION.SDK_INT)
    .put("allFiles", Build.VERSION.SDK_INT >= Build.VERSION_CODES.R)
    .put("root", Environment.getExternalStorageDirectory().absolutePath)
    .toString()

  fun requestStorage(id: String) {
    runOnUiThread {
      if (hasStorage()) {
        reply(id, storageState())
        return@runOnUiThread
      }
      permId = id
      try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
          try {
            allFilesSettings.launch(Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION, Uri.parse("package:$packageName")))
          } catch (e: ActivityNotFoundException) {
            allFilesSettings.launch(Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION))
          }
        } else {
          legacyPermission.launch(arrayOf(Manifest.permission.READ_EXTERNAL_STORAGE, Manifest.permission.WRITE_EXTERNAL_STORAGE))
        }
      } catch (e: Exception) {
        permId = null
        reply(id, JSONObject(storageState()).put("error", e.toString()).toString())
      }
    }
  }

  fun pickFolder(id: String) {
    runOnUiThread {
      pickId = id
      try {
        pickTree.launch(null)
      } catch (e: Exception) {
        pickId = null
        reply(id, JSONObject().put("error", e.toString()).toString())
      }
    }
  }

  /* content://com.android.externalstorage.documents/tree/primary%3ASchoolPlanner → /storage/emulated/0/SchoolPlanner
     (SD card: 1A2B-3C4D:Folder → /storage/1A2B-3C4D/Folder). Other providers (Drive, Downloads app…) have no path. */
  private fun treeUriToPath(uri: Uri): String? {
    return try {
      val docId = DocumentsContract.getTreeDocumentId(uri)
      when (uri.authority) {
        "com.android.externalstorage.documents" -> {
          val volume = docId.substringBefore(':')
          val rel = docId.substringAfter(':', "").trim('/')
          val base = if (volume.equals("primary", ignoreCase = true)) Environment.getExternalStorageDirectory().absolutePath else "/storage/$volume"
          if (rel.isEmpty()) base else "$base/$rel"
        }
        "com.android.providers.downloads.documents" ->
          if (docId.startsWith("raw:")) docId.removePrefix("raw:")
          else if (docId == "downloads") Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS).absolutePath
          else null
        else -> null
      }?.let { File(it).absolutePath }
    } catch (e: Exception) {
      null
    }
  }

  private fun reply(id: String, json: String) {
    val w = web ?: return
    val js = "window.__spAndroidReply && window.__spAndroidReply(${JSONObject.quote(id)}, $json)"
    w.post { w.evaluateJavascript(js, null) }
  }
}

class PlannerBridge(private val activity: MainActivity) {
  @JavascriptInterface
  fun setBars(color: String, dark: Boolean) {
    activity.applyBars(color, dark)
  }

  @JavascriptInterface
  fun insets(): String = activity.insets()

  @JavascriptInterface
  fun remindPlan(json: String) = quiet { Reminders.setPlan(activity.applicationContext, json) }

  @JavascriptInterface
  fun remindNow(json: String) = quiet { Reminders.now(activity.applicationContext, json) }

  @JavascriptInterface
  fun remindOpened(): String = activity.opened()

  @JavascriptInterface
  fun remindActs(): String = Reminders.acts(activity.applicationContext)

  @JavascriptInterface
  fun shared(): String = activity.shared()

  @JavascriptInterface
  fun sharedDone() = activity.sharedDone()

  @JavascriptInterface
  fun calBase(k: String): String = Reminders.base(activity.applicationContext, k)

  @JavascriptInterface
  fun calBaseSet(k: String, json: String) = quiet { Reminders.setBase(activity.applicationContext, k, json) }

  @JavascriptInterface
  fun calFound(): String = Reminders.found(activity.applicationContext)

  /** the home screen asks whether to add the widget; false = it cannot do that by itself */
  @JavascriptInterface
  fun widgetAdd(): Boolean = try { PlannerWidget.offer(activity) } catch (e: Exception) { false }

  @JavascriptInterface
  fun keepOn(on: Boolean) = activity.keepOn(on)

  @JavascriptInterface
  fun shortcuts(json: String) = quiet { activity.shortcuts(json) }

  /* a problem with a reminder never stops the page */
  private fun quiet(f: () -> Unit) {
    try { f() } catch (e: Exception) { android.util.Log.w("SchoolPlanner", e) }
  }

  @JavascriptInterface
  fun print(name: String) {
    activity.printPage(name)
  }

  @JavascriptInterface
  fun printHtml(html: String, name: String) {
    activity.printHtml(html, name)
  }

  @JavascriptInterface
  fun storageState(): String = activity.storageState()

  @JavascriptInterface
  fun requestStorage(id: String) {
    activity.requestStorage(id)
  }

  @JavascriptInterface
  fun pickFolder(id: String) {
    activity.pickFolder(id)
  }
}
