package axo

import android.content.SharedPreferences
import org.json.JSONObject

/** A running sign-in that may need input from the user. */
interface LoginSession {
    fun submit(code: String) {}
    fun cancel()
}

/** One AI agent CLI the launcher can install, sign in to and drive headless. */
interface Provider {
    val id: String
    val name: String
    val maker: String

    /** Shell script run in the guest to install the CLI. */
    val installScript: String

    /** Installs into the guest, reporting progress (0-100, or null when unknown) and a status line. Returns the exit code. */
    fun install(linux: Linux, onStep: (progress: Int?, line: String) -> Unit): Int = linux.sh(installScript) { onStep(null, it) }

    fun isInstalled(linux: Linux): Boolean
    fun isConnected(linux: Linux, prefs: SharedPreferences): Boolean

    /** Writes the MCP config and standing instructions where the CLI looks for them. */
    

    /** Command for one turn; the prompt is also written to stdin for CLIs that read it there. */
    fun command(session: String?, prompt: String): List<String>
    fun env(prefs: SharedPreferences): Map<String, String> = emptyMap()
    val promptOnStdin: Boolean get() = true

    /** One output line -> UI events (see StreamParser for the shapes). */
    fun parse(line: String): List<JSONObject>

    fun login(linux: Linux, prefs: SharedPreferences, emit: (JSONObject) -> Unit, openUrl: (String) -> Unit): LoginSession
    fun signOut(linux: Linux, prefs: SharedPreferences)

    fun json(linux: Linux, prefs: SharedPreferences): JSONObject = JSONObject()
        .put("id", id).put("name", name).put("maker", maker)
        .put("installed", isInstalled(linux))
        .put("connected", isInstalled(linux) && isConnected(linux, prefs))
}

