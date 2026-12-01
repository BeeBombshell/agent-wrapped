export const installCommand = "npx @beebombshell/agent-wrapped";
export const testerRelease = "0.1.0";
export const testerCommand = `${installCommand}@${testerRelease} --year 2026 --choose-sources`;

export const archetypes = [
  ["night-owl", "Night Owl", "Hits their stride after everyone else has signed off."],
  ["speedrunner", "Speedrunner", "Short prompts, quick decisions, and a deploy before lunch."],
  ["skeptic", "Skeptic", "Reads every diff and always has a follow-up question."],
  ["architect", "Architect", "Starts with a plan and thinks through the change before touching code."],
  ["surgeon", "Surgeon", "Finds the smallest change that fixes the problem."],
  ["delegator", "Delegator", "Gives the agent a clear brief and room to run."],
  ["streaker", "Streaker", "Keeps showing up, one session at a time."],
  ["diplomat", "Diplomat", "Says please and thank you, even to a machine."],
  ["detective", "Detective", "Follows stack traces and reads the clues before editing."],
  ["refactorer", "Refactorer", "Leaves less code behind than they found."],
  ["vibe-coder", "Vibe Coder", "Starts with a big idea and finds the details along the way."],
  ["yak-shaver", "Yak Shaver", "Finds seven side quests on the way to one small fix."],
  ["hatchling", "Hatchling", "Just getting started with coding agents."],
];

export const site = {
  // TODO: Set SITE_URL on the production build once the public domain is known.
  url: process.env.SITE_URL ?? "",
  npm: "https://www.npmjs.com/package/@beebombshell/agent-wrapped",
  github: "https://github.com/BeeBombshell/agent-wrapped",
  // TODO: Set SITE_X_URL once the project's official account is known.
  x: process.env.SITE_X_URL ?? "",
  // The exact Plausible script URL from the site installation snippet.
  plausibleScript: process.env.SITE_PLAUSIBLE_SCRIPT ?? "",
};
