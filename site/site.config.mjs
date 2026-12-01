export const installCommand = "npx @beebombshell/agent-wrapped";
export const testerRelease = "0.1.0";
export const testerCommand = `${installCommand}@${testerRelease} --year 2026 --choose-sources`;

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
