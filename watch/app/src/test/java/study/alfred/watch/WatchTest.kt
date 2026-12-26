package study.alfred.watch

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Path
import android.view.View
import android.view.ViewGroup
import android.widget.ScrollView
import android.widget.TextView
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34], qualifiers = "w192dp-h192dp-round-watch-xhdpi")
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class WatchTest {
    private val context: Context get() = RuntimeEnvironment.getApplication()

    @Test fun `the token is made once, long, and its code matches the Study's`() {
        val a = Token.of(context)
        assertEquals(64, a.length)
        assertEquals(a, Token.of(context))
        // SHA-256 of "abc" starts ba7816, and js/heard.js pairCode shows a hash as its first six characters.
        assertEquals("BA7 816", Token.code("abc"))
    }

    @Test fun `an unpaired watch explains itself and never listens`() {
        val activity = Robolectric.buildActivity(MainActivity::class.java).setup().get()
        assertNull(shadowOf(activity).nextStartedActivityForResult)
        shoot(activity, "pair")
    }

    @Test fun `a paired watch goes straight to listening`() {
        context.getSharedPreferences("alfred", Context.MODE_PRIVATE).edit().putBoolean("paired", true).commit()
        val activity = Robolectric.buildActivity(MainActivity::class.java).setup().get()
        val started = shadowOf(activity).nextStartedActivityForResult
        assertEquals("android.speech.action.RECOGNIZE_SPEECH", started.intent.action)
        shoot(activity, "ready")
        activity.show("Got it", "“I had a bagel with cream cheese for breakfast and I need to buy more milk”")
        shoot(activity, "got-it")
        activity.answered("s1", JSONObject("""{"status":"filed","reply":"Bagel logged for breakfast. Milk's on the Weekly shop.","undo":2}"""))
        assertEquals(listOf("Undo both"), buttons(activity))
        shoot(activity, "answer")
        shoot(activity, "answer-foot", toFoot = true)
        activity.answered("s1", JSONObject("""{"status":"filed","reply":"Milk's on the Weekly shop.","undo":1}"""))
        assertEquals(listOf("Undo"), buttons(activity))
        activity.answered("s1", JSONObject("""{"status":"filed","reply":"Nothing on tonight.","undo":0}"""))
        assertEquals(emptyList<String>(), buttons(activity))
        // A change to the calendar shows exactly what would move, and offers nothing but Yes and No.
        activity.answered("s1", JSONObject("""{"status":"filed","reply":"","undo":0,"ask":"Move Workout tomorrow from 12:15 to 5:00 pm."}"""))
        assertEquals(listOf("Yes", "No"), buttons(activity))
        shoot(activity, "ask")
        activity.answered("s1", JSONObject("""{"status":"filed","reply":"Bagel logged for breakfast.","undo":1,"ask":"Move Workout tomorrow from 12:15 to 5:00 pm, and Piano to 8:00 pm."}"""))
        shoot(activity, "ask-long-foot", toFoot = true)
        activity.show("BA7 816", "Say yes in the Study if it shows the same.", bellToo = false)
        shoot(activity, "code")
    }

    private fun buttons(activity: MainActivity): List<String> {
        fun walk(v: View): List<String> = when {
            v.visibility != View.VISIBLE -> emptyList()
            v is ViewGroup -> (0 until v.childCount).flatMap { walk(v.getChildAt(it)) }
            v is TextView && v.isClickable && !v.text.isNullOrEmpty() -> listOf(v.text.toString())
            else -> emptyList()
        }
        return walk(activity.findViewById(android.R.id.content))
    }

    /** A picture of the round screen, kept with the build so a change can be looked at. */
    private fun shoot(activity: MainActivity, name: String, toFoot: Boolean = false) {
        shadowOf(android.os.Looper.getMainLooper()).idle()
        val view: View = activity.findViewById(android.R.id.content)
        val size = (192 * activity.resources.displayMetrics.density).toInt()
        val exact = View.MeasureSpec.makeMeasureSpec(size, View.MeasureSpec.EXACTLY)
        view.measure(exact, exact)
        view.layout(0, 0, size, size)
        val scroll = (view as ViewGroup).getChildAt(0) as ScrollView
        scroll.scrollTo(0, if (toFoot) scroll.getChildAt(0).height else 0)
        val bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        Canvas(bitmap).apply {
            clipPath(Path().apply { addCircle(size / 2f, size / 2f, size / 2f, Path.Direction.CW) })
            drawColor(Color.BLACK)
            view.draw(this)
        }
        val file = File("build/screens/$name.png").apply { parentFile!!.mkdirs() }
        file.outputStream().use { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }
        assertTrue(file.length() > 0)
    }
}
