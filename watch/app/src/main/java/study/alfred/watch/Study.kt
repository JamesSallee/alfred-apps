package study.alfred.watch

import android.content.Context
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.security.SecureRandom

/** The watch's own token: made here on first use, kept in this app's private storage, and sent only to the Study. */
object Token {
    private const val KEY = "token"

    fun of(context: Context): String {
        val prefs = context.getSharedPreferences("alfred", Context.MODE_PRIVATE)
        prefs.getString(KEY, null)?.let { return it }
        val bytes = ByteArray(32).also { SecureRandom().nextBytes(it) }
        return bytes.hex().also { prefs.edit().putString(KEY, it).commit() }
    }

    /** The six characters shown while pairing: the start of the token's SHA-256, as js/heard.js pairCode draws it. */
    fun code(token: String): String {
        val hash = MessageDigest.getInstance("SHA-256").digest(token.toByteArray()).hex()
        return "${hash.substring(0, 3)} ${hash.substring(3, 6)}".uppercase()
    }

    private fun ByteArray.hex() = joinToString("") { "%02x".format(it.toInt() and 0xff) }
}

/** What the Study answered. `code` is the HTTP status. */
class Answer(val code: Int, val body: JSONObject) {
    val ok get() = code in 200..299
}

/** Calls to supabase/functions/alfred-heard. Blocking: never on the main thread. Throws IOException with no signal. */
object Study {
    private const val URL_ = "https://llirhlpsfylhbvogjutj.supabase.co/functions/v1/alfred-heard"

    fun post(token: String, body: JSONObject): Answer {
        val c = URL(URL_).openConnection() as HttpURLConnection
        try {
            c.requestMethod = "POST"
            c.connectTimeout = 10_000
            c.readTimeout = 30_000 // it wakes Alfred before it answers
            c.instanceFollowRedirects = false
            c.doOutput = true
            c.setRequestProperty("Content-Type", "application/json")
            c.setRequestProperty("Authorization", "Bearer $token")
            c.outputStream.use { it.write(body.toString().toByteArray()) }
            val code = c.responseCode
            val text = (if (code < 400) c.inputStream else c.errorStream)?.bufferedReader()?.use { it.readText() }.orEmpty()
            return Answer(code, runCatching { JSONObject(text) }.getOrDefault(JSONObject()))
        } finally {
            c.disconnect()
        }
    }

    fun pair(token: String) = post(token, JSONObject().put("action", "pair"))
    fun say(token: String, id: String, text: String) = post(token, JSONObject().put("action", "say").put("id", id).put("text", text))
    fun undo(token: String, id: String) = post(token, JSONObject().put("action", "undo").put("id", id))
    fun answer(token: String, id: String, yes: Boolean) = post(token, JSONObject().put("action", "answer").put("id", id).put("yes", yes))
    fun status(token: String, id: String) = post(token, JSONObject().put("action", "status").put("id", id))
}
