// Floating "Polish" pill on any text box: Improve the prompt, or insert a saved one.
(() => {
  if (window.__polishLoaded) return;
  window.__polishLoaded = true;

  const host = document.createElement("div");
  host.style.cssText = "all:initial;position:fixed;z-index:2147483647;top:0;left:0;";
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `
  <style>
    :host{all:initial}
    *{box-sizing:border-box;font-family:-apple-system,BlinkMacSystemFont,"Inter","Segoe UI",sans-serif}
    .pill{position:fixed;display:none;align-items:center;gap:2px;padding:3px;border-radius:999px;
      background:rgba(22,20,32,.92);backdrop-filter:blur(12px);border:1px solid rgba(232,200,130,.25);
      box-shadow:0 8px 24px rgba(0,0,0,.28);transition:opacity .15s}
    .pill.show{display:flex}
    button{all:unset;cursor:pointer;color:#f3ecdf;font-size:12px;font-weight:500;letter-spacing:.01em;
      padding:5px 10px;border-radius:999px;display:flex;align-items:center;gap:5px;white-space:nowrap}
    button:hover{background:rgba(232,200,130,.14)}
    .spark{color:#e8c882}
    .spin{width:11px;height:11px;border:1.5px solid rgba(232,200,130,.3);border-top-color:#e8c882;border-radius:50%;animation:r .7s linear infinite}
    @keyframes r{to{transform:rotate(360deg)}}
    .panel{position:fixed;display:none;width:320px;max-height:380px;flex-direction:column;border-radius:14px;overflow:hidden;
      background:#16141f;border:1px solid rgba(232,200,130,.2);box-shadow:0 18px 48px rgba(0,0,0,.4);color:#f3ecdf}
    .panel.show{display:flex}
    .search{all:unset;padding:12px 14px;font-size:13px;border-bottom:1px solid rgba(255,255,255,.07);color:#f3ecdf}
    .list{overflow:auto;flex:1}
    .item{padding:10px 14px;cursor:pointer;border-bottom:1px solid rgba(255,255,255,.04)}
    .item:hover,.item.sel{background:rgba(232,200,130,.1)}
    .t{font-size:13px;font-weight:600}
    .p{font-size:11.5px;color:#a9a3b6;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .foot{display:flex;justify-content:space-between;padding:6px;border-top:1px solid rgba(255,255,255,.07)}
    .foot button{font-size:11.5px;color:#e8c882}
    .empty{padding:20px 14px;font-size:12px;color:#a9a3b6;text-align:center}
    .toast{position:fixed;display:none;align-items:center;gap:10px;padding:8px 8px 8px 14px;border-radius:10px;font-size:12.5px;
      background:#16141f;color:#f3ecdf;border:1px solid rgba(232,200,130,.25);box-shadow:0 10px 30px rgba(0,0,0,.35)}
    .toast.show{display:flex}
    .toast.err{border-color:rgba(255,120,120,.4)}
    .toast button{color:#e8c882;font-size:12px}
  </style>
  <div class="pill" id="pill">
    <button id="imp"><span class="spark">✦</span><span id="impL">Improve</span></button>
    <button id="lib">Prompts</button>
  </div>
  <div class="panel" id="panel">
    <input class="search" id="q" placeholder="Search prompts…" />
    <div class="list" id="list"></div>
    <div class="foot"><button id="save">+ Save current text</button><button id="close">Esc</button></div>
  </div>
  <div class="toast" id="toast"><span id="msg"></span><button id="undo">Undo</button></div>`;
  document.documentElement.appendChild(host);

  const $ = id => root.getElementById(id);
  const pill = $("pill"), panel = $("panel"), list = $("list"), q = $("q"), toast = $("toast");
  let target = null, busy = false, undoText = null, sel = 0, items = [], toastTimer;

  // ---------- text box helpers ----------
  const isEditable = el => el && (el.tagName === "TEXTAREA" || (el.isContentEditable && !el.closest("[contenteditable=false]")));
  const editableRoot = el => { while (el?.parentElement?.isContentEditable) el = el.parentElement; return el; };
  const getText = el => el.tagName === "TEXTAREA" ? el.value : el.innerText.replace(/\n$/, "");

  function setText(el, text) {
    el.focus();
    if (el.tagName === "TEXTAREA") {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set;
      setter.call(el, text);
      el.dispatchEvent(new Event("input", { bubbles: true }));
      return;
    }
    const r = document.createRange();
    r.selectNodeContents(el);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    if (!document.execCommand("insertText", false, text)) {
      el.textContent = text;
      el.dispatchEvent(new InputEvent("input", { bubbles: true }));
    }
  }

  // ---------- positioning ----------
  function place() {
    if (!target || !document.contains(target)) return hideAll();
    const r = target.getBoundingClientRect();
    if (r.width < 160 || r.height < 24 || r.bottom < 0 || r.top > innerHeight) return pill.classList.remove("show");
    pill.classList.add("show");
    const pw = pill.offsetWidth || 170;
    pill.style.left = Math.max(8, Math.min(r.right - pw - 8, innerWidth - pw - 8)) + "px";
    pill.style.top = Math.max(8, r.top - 36) + "px";
    const pr = pill.getBoundingClientRect();
    panel.style.left = Math.max(8, Math.min(pr.right - 320, innerWidth - 328)) + "px";
    const below = pr.bottom + 6, above = pr.top - 386;
    panel.style.top = (above > 8 ? above : below) + "px";
  }
  const hideAll = () => { pill.classList.remove("show"); panel.classList.remove("show"); };

  document.addEventListener("focusin", e => {
    const el = e.composedPath()[0];
    if (host.contains(el) || el === host) return;
    if (isEditable(el)) { target = editableRoot(el); place(); }
  }, true);
  document.addEventListener("mousedown", e => {
    if (e.composedPath().includes(host)) return;
    panel.classList.remove("show");
    const el = e.composedPath()[0];
    if (!isEditable(el) && !(el instanceof Element && el.closest?.("[contenteditable]"))) setTimeout(() => { if (!isEditable(document.activeElement)) pill.classList.remove("show"); }, 0);
  }, true);
  addEventListener("scroll", place, true);
  addEventListener("resize", place);

  // ---------- improve ----------
  async function doImprove() {
    if (!target || busy) return;
    const text = getText(target).trim();
    if (!text) return showToast("Type a prompt first.", true);
    busy = true;
    $("imp").firstElementChild.outerHTML = '<span class="spin"></span>';
    $("impL").textContent = "Improving…";
    try {
      const res = await chrome.runtime.sendMessage({ type: "improve", text });
      if (!res?.ok) throw new Error(res?.error || "Something went wrong.");
      undoText = getText(target);
      setText(target, res.text);
      showToast("Prompt improved", false, true);
    } catch (e) {
      showToast(e.message, true);
    } finally {
      busy = false;
      $("imp").firstElementChild.outerHTML = '<span class="spark">✦</span>';
      $("impL").textContent = "Improve";
    }
  }

  function showToast(msg, err = false, canUndo = false) {
    $("msg").textContent = msg;
    toast.classList.toggle("err", err);
    $("undo").style.display = canUndo ? "" : "none";
    const pr = pill.getBoundingClientRect();
    toast.style.left = Math.max(8, Math.min(pr.left, innerWidth - 300)) + "px";
    toast.style.top = Math.max(8, pr.top - 44) + "px";
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), canUndo ? 6000 : 3500);
  }
  $("undo").onclick = () => { if (target && undoText != null) setText(target, undoText); undoText = null; toast.classList.remove("show"); };

  // ---------- library ----------
  async function render() {
    const { prompts = [] } = await chrome.storage.local.get("prompts");
    const term = q.value.toLowerCase();
    items = prompts.filter(p => (p.title + " " + p.text).toLowerCase().includes(term));
    sel = Math.min(sel, Math.max(0, items.length - 1));
    list.innerHTML = items.length ? "" : `<div class="empty">${prompts.length ? "No matches." : "No saved prompts yet."}</div>`;
    items.forEach((p, i) => {
      const d = document.createElement("div");
      d.className = "item" + (i === sel ? " sel" : "");
      d.innerHTML = `<div class="t"></div><div class="p"></div>`;
      d.querySelector(".t").textContent = p.title;
      d.querySelector(".p").textContent = p.text;
      d.onmousedown = e => { e.preventDefault(); insert(p); };
      list.appendChild(d);
    });
  }

  function insert(p) {
    if (!target) return;
    const cur = getText(target).trim();
    setText(target, cur ? cur + "\n\n" + p.text : p.text);
    panel.classList.remove("show");
  }

  async function openLibrary() {
    if (!target) { const a = document.activeElement; if (isEditable(a)) target = editableRoot(a); }
    if (!target) return;
    place();
    q.value = ""; sel = 0;
    await render();
    panel.classList.add("show");
    q.focus();
  }

  q.addEventListener("input", () => { sel = 0; render(); });
  q.addEventListener("keydown", e => {
    if (e.key === "ArrowDown") { sel = Math.min(sel + 1, items.length - 1); render(); e.preventDefault(); }
    else if (e.key === "ArrowUp") { sel = Math.max(sel - 1, 0); render(); e.preventDefault(); }
    else if (e.key === "Enter" && items[sel]) { e.preventDefault(); insert(items[sel]); }
    else if (e.key === "Escape") { panel.classList.remove("show"); target?.focus(); }
    e.stopPropagation();
  });

  $("save").onclick = async () => {
    const text = target && getText(target).trim();
    if (!text) return showToast("Nothing to save — the box is empty.", true);
    const { prompts = [] } = await chrome.storage.local.get("prompts");
    prompts.unshift({ id: crypto.randomUUID(), title: text.split("\n")[0].slice(0, 48), text });
    await chrome.storage.local.set({ prompts });
    render();
    showToast("Saved to your library");
  };
  $("close").onclick = () => panel.classList.remove("show");
  $("imp").onmousedown = e => { e.preventDefault(); doImprove(); };
  $("lib").onmousedown = e => { e.preventDefault(); panel.classList.contains("show") ? panel.classList.remove("show") : openLibrary(); };

  chrome.runtime.onMessage.addListener(msg => {
    if (!target) { const a = document.activeElement; if (isEditable(a)) target = editableRoot(a); }
    if (msg?.type === "improve") { place(); doImprove(); }
    if (msg?.type === "library") openLibrary();
  });
})();
