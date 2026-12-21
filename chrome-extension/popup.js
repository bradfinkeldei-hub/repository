const $ = id => document.getElementById(id);

function tab(name) {
  document.querySelectorAll("nav button").forEach(b => b.classList.toggle("on", b.dataset.tab === name));
  document.querySelectorAll("section").forEach(s => s.classList.toggle("on", s.id === name));
}
document.querySelectorAll("nav button").forEach(b => b.onclick = () => tab(b.dataset.tab));

async function getPrompts() { return (await chrome.storage.local.get("prompts")).prompts || []; }

async function render() {
  const term = $("q").value.toLowerCase();
  const prompts = (await getPrompts()).filter(p => (p.title + " " + p.text).toLowerCase().includes(term));
  const list = $("list");
  list.innerHTML = prompts.length ? "" : '<div class="empty">No prompts yet — add one under “New prompt”.</div>';
  for (const p of prompts) {
    const row = document.createElement("div");
    row.className = "item";
    row.innerHTML = '<div><div class="t"></div><div class="p"></div></div><button class="x" title="Delete">✕</button>';
    row.querySelector(".t").textContent = p.title;
    row.querySelector(".p").textContent = p.text;
    row.querySelector("div").onclick = () => edit(p);
    row.querySelector(".x").onclick = async () => {
      await chrome.storage.local.set({ prompts: (await getPrompts()).filter(x => x.id !== p.id) });
      render();
    };
    list.appendChild(row);
  }
}

function edit(p) {
  $("editId").value = p?.id || "";
  $("title").value = p?.title || "";
  $("text").value = p?.text || "";
  tab("new");
}

$("saveP").onclick = async () => {
  const text = $("text").value.trim();
  if (!text) return $("text").focus();
  const title = $("title").value.trim() || text.split("\n")[0].slice(0, 48);
  const prompts = await getPrompts();
  const id = $("editId").value;
  const i = prompts.findIndex(p => p.id === id);
  if (i >= 0) prompts[i] = { id, title, text };
  else prompts.unshift({ id: crypto.randomUUID(), title, text });
  await chrome.storage.local.set({ prompts });
  edit(null);
  tab("lib");
  render();
};
$("cancel").onclick = () => edit(null);
$("q").oninput = render;

$("saveS").onclick = async () => {
  await chrome.storage.local.set({ apiKey: $("key").value.trim(), style: $("style").value });
  $("savedMsg").textContent = "Saved ✓";
  setTimeout(() => $("savedMsg").textContent = "", 1800);
};

(async () => {
  const { apiKey = "", style = "concise" } = await chrome.storage.local.get(["apiKey", "style"]);
  $("key").value = apiKey;
  $("style").value = style;
  if (!apiKey) tab("set");
  render();
})();
