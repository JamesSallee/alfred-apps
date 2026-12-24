package study.alfred.watch

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Path
import android.view.View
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
        activity.show("Alfred", "Bagel logged for breakfast. Milk's on the Weekly shop.")
        shoot(activity, "answer")
        activity.show("BA7 816", "Say yes in the Study if it shows the same.", bellToo = false)
        shoot(activity, "code")
    }

    /** A picture of the round screen, kept with the build so a change can be looked at. */
    private fun shoot(activity: MainActivity, name: String) {
        shadowOf(android.os.Looper.getMainLooper()).idle()
        val view: View = activity.findViewById(android.R.id.content)
        val size = (192 * activity.resources.displayMetrics.density).toInt()
        val exact = View.MeasureSpec.makeMeasureSpec(size, View.MeasureSpec.EXACTLY)
        view.measure(exact, exact)
        view.layout(0, 0, size, size)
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
