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
import java.io.IOException
import java.util.UUID
import java.util.concurrent.Executors

/**
 * One screen. Opening Alfred (from the watch face, the tile or the app list) goes straight to listening; the words are
 * sent, and his answer appears here if you wait for it, or as a notification if you don't.
 */
class MainActivity : ComponentActivity() {
    private val io = Executors.newSingleThreadExecutor()
    private val main = Handler(Looper.getMainLooper())
    private lateinit var title: TextView
    private lateinit var words: TextView
    private lateinit var bell: ImageButton
    private lateinit var action: TextView
    private var current: String? = null // the sentence on screen, so an old answer never lands on a new one
    private var listening = false

    private val listen = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { r ->
        listening = false
        val said = r.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull()?.trim().orEmpty()
        if (r.resultCode == Activity.RESULT_OK && said.isNotEmpty()) send(said) else ready()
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
                        show("Alfred", a.body.optString("reply").ifBlank { "Filed. It's in the Study." })
                    } else wait(id, token, tries + 1)
                }
            }
        }, 4_000)
    }

    // ---------- pairing ----------

    private fun prefs() = getSharedPreferences("alfred", MODE_PRIVATE)
    private fun paired() = prefs().getBoolean("paired", false)
    private fun setPaired(yes: Boolean) = prefs().edit().putBoolean("paired", yes).apply()

    private fun askToPair() {
        current = null
        show("Pair me", "In the Study on your phone: From your watch, Pair a watch.", "Pair") { pair(0) }
    }

    private fun pair(tries: Int) {
        val token = Token.of(this)
        if (tries == 0) show("Pairing", "One moment.", bellToo = false)
        background {
            val a = try { Study.pair(token) } catch (e: IOException) { null }
            main.post {
                when {
                    a == null -> show("No signal", "The watch can't reach the Study.", "Try again") { pair(0) }
                    a.code == 403 && tries == 0 -> show("Not open yet", "Tap Pair a watch in the Study first.", "Try again") { pair(0) }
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

    internal fun show(heading: String, text: String, button: String? = null, bellToo: Boolean = button == null, onButton: (() -> Unit)? = null) {
        title.text = heading
        words.text = text
        action.visibility = if (button == null) View.GONE else View.VISIBLE
        action.text = button
        action.setOnClickListener { onButton?.invoke() }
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
        action = TextView(this).apply {
            setTextColor(cream); textSize = 15f; gravity = Gravity.CENTER; minHeight = dp(48)
            setPadding(dp(22), 0, dp(22), 0)
            background = RippleDrawable(ripple, GradientDrawable().apply { cornerRadius = dp(24).toFloat(); setColor(green) }, null)
            isClickable = true; isFocusable = true
        }
        val wrap = LinearLayout.LayoutParams.WRAP_CONTENT
        val column = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(dp(28), dp(26), dp(28), dp(36)) // clear of a round screen's edges
            addView(title, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, wrap))
            addView(words, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, wrap))
            addView(bell, LinearLayout.LayoutParams(dp(60), dp(60)))
            addView(action, LinearLayout.LayoutParams(wrap, wrap))
        }
        return ScrollView(this).apply {
            isFillViewport = true
            isVerticalScrollBarEnabled = false
            addView(column)
            requestFocus() // so the crown scrolls a long answer
        }
    }
}
