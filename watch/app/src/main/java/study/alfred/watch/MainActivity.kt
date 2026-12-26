package study.alfred.watch

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.content.res.ColorStateList
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognizerIntent
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.View
import android.widget.ImageButton
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import org.json.JSONObject
import java.io.IOException
import java.util.UUID
import java.util.concurrent.Executors

/**
 * One screen. Opening Alfred (from the watch face, the tile or the app list) goes straight to listening; the words are
 * sent, and his answer appears here if you wait for it, or as a notification if you don't. Under an answer is Undo, or Yes
 * and No when he needs one. Swipe the listening away and the last answer is there again, for twelve hours.
 */
class MainActivity : ComponentActivity() {
    private val io = Executors.newSingleThreadExecutor()
    private val main = Handler(Looper.getMainLooper())
    private lateinit var title: TextView
    private lateinit var words: TextView
    private lateinit var bell: ImageButton
    private lateinit var action: TextView
    private lateinit var second: TextView
    private var current: String? = null // the sentence on screen, so an old answer never lands on a new one
    private var listening = false

    private val listen = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { r ->
        listening = false
        val said = r.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull()?.trim().orEmpty()
        if (r.resultCode == Activity.RESULT_OK && said.isNotEmpty()) send(said) else { ready(); recall() }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(build())
        ready()
        if (savedInstanceState == null) start()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        start()
    }

    override fun onDestroy() {
        main.removeCallbacksAndMessages(null)
        io.shutdown()
        super.onDestroy()
    }

    /** Listen if this watch has been paired; otherwise show how. */
    private fun start() = if (paired()) speak() else askToPair()

    private fun speak() {
        if (listening) return
        current = null
        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_PROMPT, getString(R.string.listening))
        try {
            listening = true
            listen.launch(intent)
        } catch (e: ActivityNotFoundException) {
            listening = false
            show("No dictation", "This watch has no speech recognition switched on.")
        }
    }

    private fun send(text: String) {
        val id = UUID.randomUUID().toString()
        current = id
        prefs().edit().putString("last", id).putLong("lastAt", System.currentTimeMillis()).apply()
        show("Sending", "“$text”")
        val token = Token.of(this)
        background {
            val answer = try { Study.say(token, id, text) } catch (e: IOException) { null }
            main.post {
                when {
                    answer == null || answer.code == 429 || answer.code >= 500 -> {
                        SendLater.queue(applicationContext, id, text)
                        if (current == id) show("Kept", "I'll send it as soon as I can.\n“$text”")
                    }
                    answer.code == 401 -> {
                        SendLater.queue(applicationContext, id, text) // kept, and sent once the watch is paired again
                        setPaired(false)
                        if (current == id) askToPair()
                    }
                    !answer.ok -> if (current == id) show("That didn't go", "“$text”")
                    current != id -> Unit
                    answer.body.optBoolean("woke") -> {
                        bell.performHapticFeedback(HapticFeedbackConstants.CONFIRM)
                        show("Got it", "“$text”")
                        wait(id, token, 0)
                    }
                    else -> show("Saved", "Alfred is out. It's waiting in the Study.\n“$text”")
                }
            }
        }
    }

    /** Look for his answer every few seconds for two minutes, while this screen is open. */
    private fun wait(id: String, token: String, tries: Int) {
        if (tries >= 30) return
        main.postDelayed({
            if (current != id || isFinishing) return@postDelayed
            background {
                val a = try { Study.status(token, id) } catch (e: IOException) { null }
                main.post {
                    if (current != id) return@post
                    if (a?.ok == true && a.body.optString("status") == "filed") {
                        bell.performHapticFeedback(HapticFeedbackConstants.CONFIRM)
                        answered(id, a.body)
                    } else wait(id, token, tries + 1)
                }
            }
        }, 4_000)
    }

    /** His answer, with what can be done about it: Yes and No for a change he's asking about, or Undo. */
    internal fun answered(id: String, body: JSONObject, heading: String = "Alfred") {
        current = id
        val reply = body.optString("reply")
        val ask = body.optString("ask")
        val undo = body.optInt("undo")
        when {
            ask.isNotBlank() -> show("Shall I?", listOf(reply, ask).filter { it.isNotBlank() }.joinToString("\n"),
                "Yes" to { answer(id, body, true) }, "No" to { answer(id, body, false) }, bellToo = false)
            undo > 0 -> show(heading, reply.ifBlank { "Filed. It's in the Study." },
                when (undo) { 1 -> "Undo"; 2 -> "Undo both"; else -> "Undo all $undo" } to { undo(id, body) }, bellToo = true)
            else -> show(heading, reply.ifBlank { "Filed. It's in the Study." })
        }
    }

    private fun undo(id: String, body: JSONObject) {
        show("Undoing", "One moment.", bellToo = false)
        call(id, { Study.undo(Token.of(this), id) }) { a ->
            if (a?.ok == true) { buzz(); show("Alfred", a.body.optString("said")) }
            else show("Not undone", "I couldn't reach the Study.", "Try again" to { undo(id, body) })
        }
    }

    private fun answer(id: String, body: JSONObject, yes: Boolean) {
        show(if (yes) "Right away" else "Very good", "One moment.", bellToo = false)
        val token = Token.of(this)
        call(id, { Study.answer(token, id, yes) }) { a ->
            when {
                a?.code == 409 -> show("Too late", a.body.optString("error"))
                a?.ok != true -> look(id, token) // it may have got through, so see before offering the buttons again
                !yes -> { buzz(); show("Alfred", a.body.optString("said")) }
                a.body.optBoolean("woke") -> { buzz(); show("Right away", body.optString("ask")); wait(id, token, 0) }
                else -> show("Alfred is out", "Nothing has changed. Try again in a minute.", "Try again" to { answer(id, body, true) })
            }
        }
    }

    /** How a sentence stands now, after an answer that got lost on the way. */
    private fun look(id: String, token: String): Unit = call(id, { Study.status(token, id) }) { a ->
        when {
            a?.ok != true -> show("No signal", "I can't tell if that got through.", "Look again" to { look(id, token) })
            a.body.optString("status") == "filed" -> answered(id, a.body)
            else -> { show("Right away", "He's on it."); wait(id, token, 0) }
        }
    }

    /** The last answer again, if there's still something to do about it. */
    private fun recall() {
        val id = prefs().getString("last", null) ?: return
        if (System.currentTimeMillis() - prefs().getLong("lastAt", 0) > 12 * 3_600_000L) return
        val token = Token.of(this)
        background {
            val a = try { Study.status(token, id) } catch (e: IOException) { null }
            main.post {
                if (current != null || listening || a?.ok != true) return@post
                if (a.body.optString("ask").isNotBlank() || a.body.optInt("undo") > 0) answered(id, a.body, "Last time")
            }
        }
    }

    /** Ask the Study something about the sentence on screen; the answer is dropped if the screen has moved on. */
    private fun call(id: String, ask: () -> Answer, then: (Answer?) -> Unit) = background {
        val a = try { ask() } catch (e: IOException) { null }
        main.post { if (current == id && !isFinishing) then(a) }
    }

    private fun buzz() { bell.rootView.performHapticFeedback(HapticFeedbackConstants.CONFIRM) }

    // ---------- pairing ----------

    private fun prefs() = getSharedPreferences("alfred", MODE_PRIVATE)
    private fun paired() = prefs().getBoolean("paired", false)
    private fun setPaired(yes: Boolean) = prefs().edit().putBoolean("paired", yes).apply()

    private fun askToPair() {
        current = null
        show("Pair me", "In the Study on your phone: From your watch, Pair a watch.", "Pair" to { pair(0) })
    }

    private fun pair(tries: Int) {
        val token = Token.of(this)
        if (tries == 0) show("Pairing", "One moment.", bellToo = false)
        background {
            val a = try { Study.pair(token) } catch (e: IOException) { null }
            main.post {
                when {
                    a == null -> show("No signal", "The watch can't reach the Study.", "Try again" to { pair(0) })
                    a.code == 403 && tries == 0 -> show("Not open yet", "Tap Pair a watch in the Study first.", "Try again" to { pair(0) })
                    !a.ok -> askToPair()
                    a.body.optBoolean("paired") -> { setPaired(true); bell.performHapticFeedback(HapticFeedbackConstants.CONFIRM); ready("Paired") }
                    tries >= 60 -> askToPair()
                    else -> {
                        show(Token.code(token), "Say yes in the Study if it shows the same.", bellToo = false)
                        main.postDelayed({ if (!isFinishing) pair(tries + 1) }, 3_000)
                    }
                }
            }
        }
    }

    private fun background(work: () -> Unit) { if (!io.isShutdown) io.execute(work) }

    // ---------- the screen ----------

    private fun ready(heading: String = "Alfred") = show(heading, "Tap and tell me.")

    /** The screen: a heading, some words, and up to two buttons. The bell steps aside for them unless `bellToo`. */
    internal fun show(heading: String, text: String, vararg buttons: Pair<String, () -> Unit>, bellToo: Boolean = buttons.isEmpty()) {
        title.text = heading
        words.text = text
        for ((view, b) in listOf(action to buttons.getOrNull(0), second to buttons.getOrNull(1))) {
            view.visibility = if (b == null) View.GONE else View.VISIBLE
            view.text = b?.first
            view.setOnClickListener { b?.second?.invoke() }
        }
        (action.parent as View).visibility = if (buttons.isEmpty()) View.GONE else View.VISIBLE
        (words.parent.parent as ScrollView).scrollTo(0, 0)
        bell.visibility = if (bellToo) View.VISIBLE else View.GONE
    }

    private fun dp(n: Int) = (n * resources.displayMetrics.density).toInt()

    private fun build(): View {
        val green = getColor(R.color.green)
        val cream = getColor(R.color.cream)
        val ripple = ColorStateList.valueOf(0x40FFFFFF)
        title = TextView(this).apply {
            setTextColor(cream); textSize = 18f; gravity = Gravity.CENTER; typeface = Typeface.create(Typeface.SERIF, Typeface.BOLD)
        }
        words = TextView(this).apply {
            setTextColor(getColor(R.color.muted)); textSize = 14f; gravity = Gravity.CENTER; setPadding(0, dp(4), 0, dp(10))
            accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_POLITE
        }
        bell = ImageButton(this).apply {
            setImageResource(R.drawable.ic_bell)
            scaleType = android.widget.ImageView.ScaleType.FIT_CENTER
            setPadding(dp(10), dp(10), dp(10), dp(10))
            background = RippleDrawable(ripple, GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(green) }, null)
            contentDescription = "Speak to Alfred"
            setOnClickListener { start() }
        }
        fun pill(fill: Int) = TextView(this).apply {
            setTextColor(cream); textSize = 15f; gravity = Gravity.CENTER; minHeight = dp(48); minWidth = dp(60)
            setPadding(dp(16), 0, dp(16), 0)
            background = RippleDrawable(ripple, GradientDrawable().apply { cornerRadius = dp(24).toFloat(); setColor(fill) }, null)
            isClickable = true; isFocusable = true
        }
        action = pill(green)
        second = pill(getColor(R.color.quiet))
        val wrap = LinearLayout.LayoutParams.WRAP_CONTENT
        val column = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(dp(28), dp(26), dp(28), dp(36)) // clear of a round screen's edges
            addView(title, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, wrap))
            addView(words, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, wrap))
            addView(bell, LinearLayout.LayoutParams(dp(60), dp(60)))
            addView(LinearLayout(this@MainActivity).apply {
                gravity = Gravity.CENTER
                addView(action, LinearLayout.LayoutParams(wrap, wrap))
                addView(second, LinearLayout.LayoutParams(wrap, wrap).apply { marginStart = dp(8) })
            }, LinearLayout.LayoutParams(wrap, wrap).apply { topMargin = dp(6) })
        }
        return ScrollView(this).apply {
            isFillViewport = true
            isVerticalScrollBarEnabled = false
            addView(column)
            requestFocus() // so the crown scrolls a long answer
        }
    }
}
