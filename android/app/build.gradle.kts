plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val appUrl = (findProperty("appUrl") as String?)?.trim().orEmpty()
require(appUrl.startsWith("https://") && !appUrl.contains("CHANGE-ME")) {
    "android/gradle.properties-এ appUrl-এ ওয়েবসাইটের আসল ঠিকানা দিন (https://...)"
}

android {
    namespace = "com.drsonet.arot"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.drsonet.arot"
        minSdk = 24
        targetSdk = 35
        versionCode = (findProperty("versionCode") as String?)?.toInt() ?: 1
        versionName = "1.0.${versionCode}"
        buildConfigField("String", "APP_URL", "\"$appUrl\"")
    }

    // Release signing comes from environment variables set by the GitHub workflow
    // (repository secrets), so the keystore never enters the repository.
    val keystore = System.getenv("ANDROID_KEYSTORE_FILE")
    signingConfigs {
        if (keystore != null) {
            create("release") {
                storeFile = file(keystore)
                storePassword = System.getenv("ANDROID_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("ANDROID_KEY_ALIAS")
                keyPassword = System.getenv("ANDROID_KEY_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            if (keystore != null) signingConfig = signingConfigs.getByName("release")
        }
    }

    buildFeatures {
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}
