const status = document.querySelector("#copy-status");

function fallbackCopy(command) {
  const selection = window.getSelection();
  if (!selection) throw new Error("Clipboard unavailable");
  const range = document.createRange();
  range.selectNodeContents(command);
  selection.removeAllRanges();
  selection.addRange(range);
  if (!document.execCommand("copy")) throw new Error("Clipboard unavailable");
  selection.removeAllRanges();
}

const analyticsScript = document.querySelector('meta[name="wrapped-analytics"]')?.content;
const canonical = document.querySelector('link[rel="canonical"]');
if (
  analyticsScript &&
  canonical &&
  location.origin === new URL(canonical.href).origin &&
  navigator.doNotTrack !== "1" &&
  window.doNotTrack !== "1" &&
  navigator.globalPrivacyControl !== true
) {
  const queue = (...args) => (queue.q ??= []).push(args);
  queue.init = (options) => {
    queue.o = options;
  };
  window.plausible = queue;
  queue.init({ outboundLinks: false, fileDownloads: false, formSubmissions: false });
  const script = document.createElement("script");
  script.async = true;
  script.src = analyticsScript;
  document.head.append(script);
}

for (const button of document.querySelectorAll("[data-copy]")) {
  const command = button.parentElement.querySelector("code");
  let reset;
  button.addEventListener("click", async () => {
    const text = command.textContent.trim();
    try {
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        fallbackCopy(command);
      }
      button.textContent = "COPIED";
      button.setAttribute("data-copied", "");
      status.textContent = "Command copied to clipboard.";
      if (button.dataset.copy !== "tester") {
        window.plausible?.("copy_command", { props: { location: button.dataset.copy } });
      }
    } catch {
      button.removeAttribute("data-copied");
      status.textContent = "Copy unavailable. Select and copy the command manually.";
      button.textContent = "SELECTED";
    }
    clearTimeout(reset);
    reset = setTimeout(() => {
      button.textContent = "COPY";
      button.removeAttribute("data-copied");
      status.textContent = "";
    }, 2000);
  });
}
