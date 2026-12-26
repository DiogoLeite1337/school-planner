pluginManagement { repositories { System.getenv("MAVEN_MIRROR")?.let { maven { url = uri(it) } }; google(); mavenCentral(); gradlePluginPortal() } }
dependencyResolutionManagement { repositories { System.getenv("MAVEN_MIRROR")?.let { maven { url = uri(it) } }; google(); mavenCentral() } }
rootProject.name = "robo"
