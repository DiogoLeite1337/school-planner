#!/usr/bin/env python3
"""Adjust the Android project that `tauri android init` generates (src-tauri/gen/android, not in git).

Run after `npx tauri android init --ci` (the release workflow does). It
  1. adds the camera permission — the QR scanner runs inside the planner page and needs it — and the storage
     permissions for the sync folder (Syncthing): “All files access” on Android 11+, read/write storage before;
  2. replaces MainActivity.kt with src-tauri/android/MainActivity.kt — the page fills the whole display and
     is told the size of the status bar, camera hole and navigation bar; the keyboard makes it smaller;
  3. adds the notifications (Reminders.kt, CalDiff.kt): receiver, calendar job, permissions and a one-colour icon;
     the widget (PlannerWidget.kt, res/); “Share → School Planner” for files and texts of other apps;
  4. switches off the copy of the data in the Google account (Auto Backup);
  5. keeps the JavaScript bridge in release builds (R8 would rename it otherwise).
Safe to run twice. Exits with an error if something it expects is missing, so a broken build is caught early.
"""
import pathlib, re, sys

root = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else '.').resolve()
gen = root / 'src-tauri' / 'gen' / 'android'
app = gen / 'app'
manifest = app / 'src' / 'main' / 'AndroidManifest.xml'
if not manifest.exists():
    sys.exit(f'android_setup: {manifest} not found — run `npx tauri android init` first')

# 1. manifest: camera permission (optional hardware, so phones without a camera can still install it)
m = manifest.read_text(encoding='utf-8')
add = []
if 'android.permission.CAMERA' not in m:
    add.append('    <uses-permission android:name="android.permission.CAMERA" />')
if 'android.hardware.camera' not in m:
    add.append('    <uses-feature android:name="android.hardware.camera.any" android:required="false" />')
# sync folder: the planner reads/writes the Syncthing folder (e.g. /storage/emulated/0/SchoolPlanner) by its path
if 'android.permission.MANAGE_EXTERNAL_STORAGE' not in m:
    add.append('    <uses-permission android:name="android.permission.MANAGE_EXTERNAL_STORAGE" tools:ignore="ScopedStorage" />')
if 'android.permission.WRITE_EXTERNAL_STORAGE' not in m:
    add.append('    <uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="29" />')
if 'android.permission.READ_EXTERNAL_STORAGE' not in m:
    add.append('    <uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="32" />')
if add:
    m = m.replace('    <application', '\n'.join(add) + '\n\n    <application', 1)
if 'xmlns:tools=' not in m:
    m = re.sub(r'<manifest\b', '<manifest xmlns:tools="http://schemas.android.com/tools"', m, count=1)
# Android 10 still needs the legacy flag to use storage paths
if 'requestLegacyExternalStorage' not in m:
    m = re.sub(r'(<application\b)', r'\1\n        android:requestLegacyExternalStorage="true"', m, count=1)
# Android copies the data of an app into the Google account by itself unless told not to: names and marks of students stay on the phone
if 'android:allowBackup' in m:
    m = re.sub(r'android:allowBackup="\w+"', 'android:allowBackup="false"', m)
else:
    m = re.sub(r'(<application\b)', r'\1\n        android:allowBackup="false"', m, count=1)
# the keyboard resizes the window (the insets listener in MainActivity does the rest)
if 'windowSoftInputMode' not in m:
    m = re.sub(r'(<activity\b)', r'\1\n            android:windowSoftInputMode="adjustResize"', m, count=1)
# the short buzz of swipes and long presses (navigator.vibrate asks for the permission)
# notifications: network state (the calendar job waits for a network), exact times (calendar app; Android 12 asks for the older permission) and again after a restart; the receiver and the calendar job
for p, extra in (('VIBRATE', ''), ('ACCESS_NETWORK_STATE', ''), ('POST_NOTIFICATIONS', ''), ('RECEIVE_BOOT_COMPLETED', ''), ('SCHEDULE_EXACT_ALARM', ' android:maxSdkVersion="32"'), ('USE_EXACT_ALARM', '')):
    if f'android.permission.{p}"' not in m:
        m = re.sub(r'(<application\b)', f'<uses-permission android:name="android.permission.{p}"{extra} />\n    \\1', m, count=1)
if '.ReminderReceiver' not in m:
    m = m.replace('</application>', '''    <receiver android:name=".ReminderReceiver" android:exported="false">
            <intent-filter>
                <action android:name="android.intent.action.BOOT_COMPLETED" />
                <action android:name="android.intent.action.MY_PACKAGE_REPLACED" />
                <action android:name="android.intent.action.TIME_SET" />
                <action android:name="android.intent.action.TIMEZONE_CHANGED" />
            </intent-filter>
        </receiver>
        <service android:name=".CalendarJob" android:permission="android.permission.BIND_JOB_SERVICE" android:exported="false" />
    </application>''', 1)
# widget on the home screen
if '.PlannerWidget' not in m:
    m = m.replace('</application>', '''    <receiver android:name=".PlannerWidget" android:exported="false" android:label="School Planner">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
            </intent-filter>
            <meta-data android:name="android.appwidget.provider" android:resource="@xml/sp_widget_info" />
        </receiver>
    </application>''', 1)
# in the “Share” list of other apps
if 'android.intent.action.SEND"' not in m:
    share = ''.join(f'''
            <intent-filter>
                <action android:name="android.intent.action.{a}" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:mimeType="*/*" />
            </intent-filter>''' for a in ('SEND', 'SEND_MULTIPLE'))
    m, n = re.subn(r'(<activity\b[^>]*android:name="\.MainActivity".*?)(\s*</activity>)', lambda x: x[1] + share + x[2], m, count=1, flags=re.S)
    if n != 1:
        sys.exit('android_setup: MainActivity not found in the manifest')
manifest.write_text(m, encoding='utf-8')
for need in ('android.permission.CAMERA', 'allowBackup="false"', 'adjustResize', 'MANAGE_EXTERNAL_STORAGE', 'WRITE_EXTERNAL_STORAGE', 'requestLegacyExternalStorage', 'xmlns:tools=', 'USE_EXACT_ALARM', 'permission.VIBRATE', '.ReminderReceiver', '.CalendarJob', '.PlannerWidget', 'action.SEND"', 'action.SEND_MULTIPLE"'):
    assert need in m, f'manifest patch failed: {need}'

# 2. MainActivity
acts = list((app / 'src' / 'main' / 'java').rglob('MainActivity.kt'))
if len(acts) != 1:
    sys.exit(f'android_setup: expected one MainActivity.kt, found {len(acts)}')
act = acts[0]
pkg = re.search(r'^package\s+([\w.]+)', act.read_text(encoding='utf-8'), re.M)
if not pkg:
    sys.exit('android_setup: no package line in MainActivity.kt')
tpl = (root / 'src-tauri' / 'android' / 'MainActivity.kt').read_text(encoding='utf-8')
act.write_text(tpl.replace('__PACKAGE__', pkg.group(1)), encoding='utf-8')
for name in ('Reminders.kt', 'CalDiff.kt', 'PlannerWidget.kt'):
    (act.parent / name).write_text((root / 'src-tauri' / 'android' / name).read_text(encoding='utf-8').replace('__PACKAGE__', pkg.group(1)), encoding='utf-8')
res = root / 'src-tauri' / 'android' / 'res'
for f in sorted(res.rglob('*.xml')):
    to = app / 'src' / 'main' / 'res' / f.relative_to(res)
    to.parent.mkdir(parents=True, exist_ok=True)
    to.write_text(f.read_text(encoding='utf-8'), encoding='utf-8')

# the icon in one colour, for phones that draw all icons in their own colours (Android 13 and later)
icons = list((app / 'src' / 'main' / 'res').glob('mipmap-anydpi-v26/ic_launcher*.xml'))
if not icons:
    sys.exit('android_setup: no adaptive icon — run `npx tauri icon` first')
for f in icons:
    x = f.read_text(encoding='utf-8')
    if '<monochrome' not in x:
        f.write_text(x.replace('</adaptive-icon>', '  <monochrome android:drawable="@drawable/sp_icon_mono"/>\n</adaptive-icon>'), encoding='utf-8')

# 3. R8: keep @JavascriptInterface methods and the bridge class
pro = app / 'proguard-rules.pro'
rules = pro.read_text(encoding='utf-8') if pro.exists() else ''
if 'PlannerBridge' not in rules:
    rules += f'''
# School Planner: page ↔ Android bridge (window.SPAndroid)
-keepclassmembers class * {{
    @android.webkit.JavascriptInterface <methods>;
}}
-keep class {pkg.group(1)}.PlannerBridge {{ *; }}
-keep class {pkg.group(1)}.ReminderReceiver {{ *; }}
-keep class {pkg.group(1)}.CalendarJob {{ *; }}
-keep class {pkg.group(1)}.PlannerWidget {{ *; }}
'''
    pro.write_text(rules, encoding='utf-8')

print(f'android_setup: permissions, notifications, widget, share, MainActivity ({pkg.group(1)}) and bridge rules in place')
