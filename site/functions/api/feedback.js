import { handleFeedback } from "../../lib/feedback.js";

export function onRequest({ request, env }) {
  const db = env.FEEDBACK_DB;
  return handleFeedback(
    request,
    db && (async (submittedAt, answers) => {
      const result = await db
        .prepare("INSERT INTO tester_feedback (submitted_at, answers) VALUES (?, ?)")
        .bind(submittedAt, answers)
        .run();
      if (!result.success) throw new Error("Feedback insert failed");
    }),
    env.DISCORD_FEEDBACK_WEBHOOK_URL,
  );
}
