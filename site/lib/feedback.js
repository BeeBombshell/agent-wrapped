const maxBytes = 32_768;
const outcomes = ["passed", "failed", "skipped"];
const sourceLabels = new Map([
  ["codex", "Codex CLI"],
  ["claude", "Claude Code"],
  ["cursor", "Cursor desktop"],
  ["opencode", "OpenCode"],
  ["copilot", "GitHub Copilot"],
  ["antigravity-cli", "Antigravity CLI"],
  ["antigravity-ide", "Antigravity via T3 Code"],
  ["antigravity-standalone-ide", "Standalone Antigravity IDE"],
]);
const choiceOptions = {
  run: outcomes,
  select: outcomes,
  preview: outcomes,
  coverage: outcomes,
  export: outcomes,
  consent: ["", "yes", "partly", "no", "skipped"],
  archetype: ["", "felt-right", "funny", "both", "neither", "no-card"],
  plausibility: ["", "yes", "partly", "no", "unsure"],
  intrusive: ["", "yes", "no", "unsure"],
};

class FeedbackError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const headers = {
  "Cache-Control": "no-store",
  "Content-Type": "text/html; charset=utf-8",
  "Content-Security-Policy": "default-src 'none'; base-uri 'none'; frame-ancestors 'none'",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Content-Type-Options": "nosniff",
};

function errorPage(status, message) {
  return new Response(
    `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Agent Wrapped feedback</title><main><h1>Feedback could not be sent</h1><p>${message}</p><p>Use your browser’s Back button to return to your answers.</p><p><a href="/test/#feedback">Open the feedback form</a></p></main></html>`,
    { status, headers },
  );
}

async function readForm(request) {
  if (request.headers.get("content-type")?.split(";")[0] !== "application/x-www-form-urlencoded") {
    throw new FeedbackError(415, "Use the tester form to send text answers.");
  }
  if (!request.body || Number(request.headers.get("content-length") ?? 0) > maxBytes) {
    throw new FeedbackError(413, "Shorten your answers and try again.");
  }

  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let length = 0;
  let body = "";
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      length += chunk.value.byteLength;
      if (length > maxBytes) {
        await reader.cancel();
        throw new FeedbackError(413, "Shorten your answers and try again.");
      }
      body += decoder.decode(chunk.value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
  return new URLSearchParams(body + decoder.decode());
}

function parseAnswers(form) {
  const text = (key, limit) => {
    const value = (form.get(key) ?? "").trim();
    if (value.length > limit) throw new FeedbackError(400, "One of your answers is too long.");
    return value;
  };
  const release = text("release", 32);
  const environment = text("environment", 160);
  if (!environment || !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(release)) {
    throw new FeedbackError(
      400,
      "Please enter your operating system and browser in the tester form.",
    );
  }

  const sources = [...new Set(form.getAll("source"))];
  if (sources.some((source) => !sourceLabels.has(source))) {
    throw new FeedbackError(400, "Please use the source options shown in the tester form.");
  }
  const choices = {};
  for (const [key, options] of Object.entries(choiceOptions)) {
    const value = form.get(key) ?? "";
    if (!options.includes(value)) {
      throw new FeedbackError(400, "Please pick one of the options shown in the tester form.");
    }
    choices[key] = value;
  }
  return {
    release,
    environment,
    node: text("node", 32),
    sources,
    ...choices,
    notes: text("notes", 2000),
    contact: text("contact", 160),
  };
}

function thankYou() {
  return new Response(null, {
    status: 303,
    headers: { "Cache-Control": "no-store", Location: "/test/thanks/" },
  });
}

function discordText(value) {
  return value.replace(/[\\`*_~|\[\]()<>#]/g, "\\$&") || "Not provided";
}

function discordSection(name, rows) {
  const value = rows.map(([label, answer]) => `**${label}** · ${discordText(answer)}`).join("\n");
  return { name, value };
}

const checklistStatus = { passed: "🟢 Passed", failed: "🔴 Failed", skipped: "⚪ Skipped" };
const archetypeLabels = { "felt-right": "Felt right", funny: "Made me laugh", "no-card": "Didn’t reach the card" };

async function notifyDiscord(webhookUrl, submittedAt, answers) {
  if (!webhookUrl) return;

  try {
    const url = new URL(webhookUrl);
    url.searchParams.set("wait", "true");
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        allowed_mentions: { parse: [] },
        embeds: [
          {
            title: "New Agent Wrapped tester feedback",
            color: 0x4a5de8,
            timestamp: submittedAt,
            fields: [
              discordSection("Setup", [
                ["Release", answers.release],
                ["Operating system and browser", answers.environment],
                ["Node.js version", answers.node],
                ["Sources tried", answers.sources.map((source) => sourceLabels.get(source)).join(", ")],
              ]),
              discordSection("Checklist", [
                ["Run the command", checklistStatus[answers.run]],
                ["Find and select sources", checklistStatus[answers.select]],
                ["Load the card", checklistStatus[answers.preview]],
                ["Verify included sources", checklistStatus[answers.coverage]],
                ["Download and open the PNG", checklistStatus[answers.export]],
              ]),
              discordSection("Reactions", [
                ["Consent clarity", answers.consent],
                ["Archetype reaction", archetypeLabels[answers.archetype] ?? answers.archetype],
                ["Stats plausibility", answers.plausibility],
                ["Felt intrusive", answers.intrusive],
              ]),
              { name: "Contact handle or email", value: discordText(answers.contact) },
            ],
          },
          { title: "Notes", description: discordText(answers.notes), color: 0xffd9c2 },
        ],
      }),
      redirect: "error",
      signal: AbortSignal.timeout(2000),
    });
    if (!response.ok) {
      console.warn(`Discord feedback notification failed (HTTP ${response.status}).`);
    }
    await response.body?.cancel();
  } catch {
    console.warn("Discord feedback notification failed.");
  }
}

export async function handleFeedback(request, saveFeedback, webhookUrl) {
  if (request.method !== "POST") {
    return new Response(null, { status: 405, headers: { ...headers, Allow: "POST" } });
  }
  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return errorPage(403, "Open the tester form on this site and submit again.");
  }

  try {
    const form = await readForm(request);
    if (form.get("website")) return thankYou();

    const answers = parseAnswers(form);
    if (!saveFeedback) {
      return errorPage(503, "The feedback database has not been configured for this deployment.");
    }

    const submittedAt = new Date().toISOString();
    await saveFeedback(submittedAt, JSON.stringify(answers));
    await notifyDiscord(webhookUrl, submittedAt, answers);
    return thankYou();
  } catch (error) {
    if (error instanceof FeedbackError) return errorPage(error.status, error.message);
    return errorPage(503, "Feedback storage is unavailable. Please try again later.");
  }
}
