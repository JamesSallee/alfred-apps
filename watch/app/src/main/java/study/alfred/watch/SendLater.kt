package study.alfred.watch

import android.content.Context
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import androidx.work.workDataOf
import java.io.IOException
import java.util.concurrent.TimeUnit

/** Words said with no signal: kept on the watch and sent when there is one. The same id, so never filed twice. */
class SendLater(context: Context, params: WorkerParameters) : Worker(context, params) {
    override fun doWork(): Result {
        val id = inputData.getString("id") ?: return Result.failure()
        val text = inputData.getString("text") ?: return Result.failure()
        val answer = try {
            Study.say(Token.of(applicationContext), id, text)
        } catch (e: IOException) {
            return Result.retry()
        }
        // 401: not paired (any more). Keep trying, so pairing again sends it; anything else in the 400s won't get better.
        return when {
            answer.ok -> Result.success()
            answer.code == 401 || answer.code == 429 || answer.code >= 500 -> Result.retry()
            else -> Result.failure()
        }
    }

    companion object {
        fun queue(context: Context, id: String, text: String) {
            val work = OneTimeWorkRequestBuilder<SendLater>()
                .setInputData(workDataOf("id" to id, "text" to text))
                .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
                .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
                .build()
            WorkManager.getInstance(context).enqueueUniqueWork("say-$id", ExistingWorkPolicy.KEEP, work)
        }
    }
}
