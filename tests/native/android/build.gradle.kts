plugins { id("com.android.library") version "9.5.2" }
android { namespace = "lu.test"; compileSdk = 36; defaultConfig { minSdk = 26 }
  testOptions { unitTests.isIncludeAndroidResources = true } 
  compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 } }
dependencies { implementation("androidx.activity:activity-ktx:1.10.1"); implementation("androidx.core:core-ktx:1.15.0"); testImplementation("junit:junit:4.13.2"); testImplementation("org.robolectric:robolectric:4.16"); testImplementation("androidx.test:core:1.6.1") }
tasks.withType<Test> { System.getenv("MAVEN_MIRROR")?.let { systemProperty("robolectric.dependency.repo.url", it); systemProperty("robolectric.dependency.repo.id", "mirror") }; systemProperty("shots", rootDir.path); testLogging { showStandardStreams = true; exceptionFormat = org.gradle.api.tasks.testing.logging.TestExceptionFormat.FULL }; maxHeapSize = "2g" }
