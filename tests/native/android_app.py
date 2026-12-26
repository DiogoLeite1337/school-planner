"""Runs tests/native/android/PhoneTest.kt: the Kotlin files of the app in a simulated Android.
Needs ANDROID_HOME, Java 17+ and Gradle (GRADLE=path); MAVEN_MIRROR=url if Maven Central is slow. Pictures of the widget: tests/out/android/."""
import os, pathlib, shutil, subprocess, sys

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent.parent
to = ROOT / 'tests' / 'out' / 'android'
shutil.rmtree(to / 'src', ignore_errors=True)
main, test = to / 'src/main', to / 'src/test/java/lu/test'
code = main / 'java/lu/test'
code.mkdir(parents=True)
test.mkdir(parents=True)
for f in (ROOT / 'src-tauri/android').glob('*.kt'):
    (code / f.name).write_text(f.read_text(encoding='utf-8').replace('__PACKAGE__', 'lu.test'), encoding='utf-8')
(code / 'Tauri.kt').write_text('package lu.test\nopen class TauriActivity : androidx.activity.ComponentActivity() { open fun onWebViewCreate(webView: android.webkit.WebView) {} }\n')
shutil.copytree(ROOT / 'src-tauri/android/res', main / 'res')
shutil.copy(HERE / 'android/AndroidManifest.xml', main)
shutil.copy(HERE / 'android/PhoneTest.kt', test)
for f in ('build.gradle.kts', 'settings.gradle.kts'):
    shutil.copy(HERE / 'android' / f, to)
(to / 'gradle.properties').write_text('android.useAndroidX=true\norg.gradle.jvmargs=-Xmx1500m\n')
sys.exit(subprocess.run([os.environ.get('GRADLE', 'gradle'), 'testDebugUnitTest', '--rerun', '--console=plain', '-q'], cwd=to).returncode)
