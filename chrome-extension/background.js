// Service worker: talks to the Claude API and relays shortcuts / menu clicks.
// Plain fetch is used because an unbundled MV3 extension can't import npm packages.

const STYLES = {
  concise: "Make it short, direct and unambiguous. Keep only what matters.",
  detailed: "Add useful context, constraints, and the desired output format. Be thorough but not padded.",
  structured: "Organize it with clear sections: Role, Context, Task, Constraints, Output format."
};

const SYSTEM = `You rewrite prompts that a person is about to send to an AI assistant so they get a better answer.
Keep the person's intent, voice, language and any specific details (names, numbers, code, links).
Fix vagueness, add missing context the AI will need, and say what a good answer looks like.
Never answer the prompt yourself. Return ONLY the rewritten prompt — no preamble, no quotes, no commentary.`;

async function improve(text) {
  const { apiKey, style = "concise" } = await chrome.storage.local.get(["apiKey", "style"]);
  if (!apiKey) throw new Error("Add your Claude API key in the Polish popup first.");

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "anthropic-beta": "server-side-fallback-2026-07-01",
      "anthropic-dangerous-direct-browser-access": "true"
    },
    body: JSON.stringify({
      model: "claude-opus-5-5",
      max_tokens: 16000,
      output_config: { effort: "low" },
      fallbacks: "default",
      system: SYSTEM,
      messages: [{ role: "user", content: `Style: ${STYLES[style] || STYLES.concise}\n\n<prompt>\n${text}\n</prompt>` }]
    })
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message || `Claude API error ${res.status}`);
  if (data.stop_reason === "refusal") throw new Error("Claude declined to rewrite this prompt.");

  const out = (data.content || []).filter(b => b.type === "text").map(b => b.text).join("").trim();
  if (!out) throw new Error("Got an empty response. Try again.");
  return out;
}

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg?.type === "improve") {
    improve(msg.text).then(text => reply({ ok: true, text }), e => reply({ ok: false, error: e.message }));
    return true; // async reply
  }
});

chrome.commands.onCommand.addListener(async (command) => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id) chrome.tabs.sendMessage(tab.id, { type: command }).catch(() => {});
});

chrome.runtime.onInstalled.addListener(async () => {
  chrome.contextMenus.create({ id: "save-selection", title: "Save to Polish library", contexts: ["selection"] });
  const { prompts } = await chrome.storage.local.get("prompts");
  if (!prompts) {
    await chrome.storage.local.set({
      prompts: [
        { id: crypto.randomUUID(), title: "Explain like I'm new", text: "Explain {{topic}} to me like I'm smart but new to it. Use one concrete example and end with the 3 things I should remember." },
        { id: crypto.randomUUID(), title: "Critique my draft", text: "Act as a demanding editor. Critique the draft below for clarity, structure and tone. List the top 5 fixes in priority order, then show a revised version.\n\n{{draft}}" },
        { id: crypto.randomUUID(), title: "Summarize to bullets", text: "Summarize the following in 5 crisp bullets, then one line on what I should do next:\n\n{{text}}" }
      ]
    });
  }
});

chrome.contextMenus.onClicked.addListener(async (info) => {
  if (info.menuItemId !== "save-selection" || !info.selectionText) return;
  const { prompts = [] } = await chrome.storage.local.get("prompts");
  const text = info.selectionText.trim();
  prompts.unshift({ id: crypto.randomUUID(), title: text.slice(0, 48), text });
  await chrome.storage.local.set({ prompts });
});
