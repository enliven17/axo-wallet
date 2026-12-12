plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "app.axo.wallet"
    compileSdk = 35

    defaultConfig {
        applicationId = "app.axo.wallet"
        minSdk = 29
        targetSdk = 35
        versionCode = 8
        versionName = "0.5.1"
    }

    // One APK per ABI (phones get arm64, the emulator x86_64) plus a universal one with both
    splits {
        abi {
            isEnable = true
            reset()
            include("arm64-v8a", "x86_64")
            isUniversalApk = true
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            signingConfig = signingConfigs.getByName("debug")
        }
    }

    packaging {
        jniLibs {
            // proot and its loader are run as executables from nativeLibraryDir, so they must be extracted
            useLegacyPackaging = true
            // Only the two ABIs above, also in the universal APK (Vosk and JNA ship 32-bit and MIPS ones too)
            excludes += listOf("lib/armeabi-v7a/**", "lib/armeabi/**", "lib/x86/**", "lib/mips/**", "lib/mips64/**")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    implementation("androidx.credentials:credentials:1.5.0")
    implementation("androidx.credentials:credentials-play-services-auth:1.5.0")
    implementation("com.upokecenter:cbor:4.5.6")
    implementation("com.google.code.gson:gson:2.13.2")
    implementation("org.bouncycastle:bcprov-jdk18on:1.84")
    implementation("network.lightsail:stellar-sdk:3.1.0") { isTransitive = false }
    testImplementation("junit:junit:4.13.2")
    implementation("androidx.webkit:webkit:1.12.1")
}
// The UI is a Vite app in /web, built into assets before every Android build
val buildWeb by tasks.registering(Exec::class) {
    workingDir = rootProject.file("web")
    val npm = if (System.getProperty("os.name").startsWith("Windows")) listOf("cmd", "/c", "npm") else listOf("npm")
    commandLine(npm + listOf("run", "build"))
    inputs.dir(rootProject.file("web/src"))
    inputs.files(rootProject.file("web/index.html"), rootProject.file("web/package.json"), rootProject.file("web/public/axo.wasm"), rootProject.file("web/public/hybrid.wasm"))
    outputs.dir(file("src/main/assets/web"))
}
tasks.named("preBuild") { dependsOn(buildWeb) }

