import { neon } from "@neondatabase/serverless";
import { handleFeedback } from "../lib/feedback.js";

export default {
  fetch(request) {
    const databaseUrl = process.env.DATABASE_URL;
    return handleFeedback(
      request,
      databaseUrl && (async (submittedAt, answers) => {
        const sql = neon(databaseUrl);
        await sql`INSERT INTO tester_feedback (submitted_at, answers) VALUES (${submittedAt}, ${answers})`;
      }),
      process.env.DISCORD_FEEDBACK_WEBHOOK_URL,
    );
  },
};
