const STORE_KEY = "edge-console-notes";
const THEME_KEY = "edge-console-theme";

function show(id, value) {
  const el = document.getElementById(id);
  if (el) el.textContent = typeof value === "string" ? value : JSON.stringify(value, null, 2);
}

async function getJson(url) {
  const res = await fetch(url, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`${url} returned ${res.status}`);
  return res.json();
}

async function refreshStatus() {
  try {
    const [health, build] = await Promise.all([getJson("/api/health"), getJson("/api/build")]);
    show("stat-health", health.ok ? "正常" : "异常");
    show("stat-time", health.timestamp);
    show("stat-colo", health.colo);
    show("stat-env", health.environment);
    show("stat-branch", build.branch);
    show("stat-commit", build.commit);
    show("side-env", `${health.environment} · ${health.colo}`);
    show("out-health", health);
    show("out-build", build);
    show("out-deploy", build);
  } catch (err) {
    show("stat-health", "不可用");
    show("side-env", "接口不可用");
    show("out-health", { error: String(err) });
    show("out-build", { error: String(err) });
    show("out-deploy", { error: String(err) });
  }
}

function loadNotes() {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY) || "null") || [
      { title: "欢迎使用 Edge Console", body: "这里的任意内容都保存在浏览器本地，可以直接新增或删除。" },
      { title: "部署链路", body: "GitHub 仓库 → Workers Builds 构建 dist/ → 静态资源与 Worker 同版本发布。" },
    ];
  } catch {
    return [];
  }
}

function saveNotes(notes) {
  localStorage.setItem(STORE_KEY, JSON.stringify(notes));
}

function renderNotes() {
  const notes = loadNotes();
  const list = document.getElementById("note-list");
  list.innerHTML = "";
  notes.forEach((note, index) => {
    const card = document.createElement("article");
    card.className = "note";
    const top = document.createElement("div");
    top.className = "note-top";
    const title = document.createElement("strong");
    title.textContent = note.title;
    const del = document.createElement("button");
    del.type = "button";
    del.textContent = "删除";
    del.addEventListener("click", () => {
      const next = loadNotes();
      next.splice(index, 1);
      saveNotes(next);
      renderNotes();
    });
    top.append(title, del);
    const body = document.createElement("p");
    body.textContent = note.body;
    card.append(top, body);
    list.append(card);
  });
}

document.querySelectorAll(".nav-item").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".nav-item").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    const view = btn.dataset.view;
    document.querySelectorAll(".view").forEach((v) => v.classList.add("hidden"));
    document.getElementById(`view-${view}`).classList.remove("hidden");
    const titles = { overview: "概览", content: "内容板", api: "API 调试", deploy: "部署信息" };
    document.getElementById("view-title").textContent = titles[view];
  });
});

document.getElementById("btn-refresh").addEventListener("click", refreshStatus);
document.getElementById("btn-health").addEventListener("click", () => getJson("/api/health").then((d) => show("out-health", d)).catch((e) => show("out-health", { error: String(e) })));
document.getElementById("btn-build").addEventListener("click", () => getJson("/api/build").then((d) => show("out-build", d)).catch((e) => show("out-build", { error: String(e) })));

document.getElementById("form-echo").addEventListener("submit", async (event) => {
  event.preventDefault();
  show("out-echo", "请求中…");
  try {
    const payload = JSON.parse(document.getElementById("echo-input").value);
    const res = await fetch("/api/echo", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    show("out-echo", await res.json());
  } catch (err) {
    show("out-echo", { error: String(err) });
  }
});

document.getElementById("form-note").addEventListener("submit", (event) => {
  event.preventDefault();
  const titleEl = document.getElementById("note-title");
  const bodyEl = document.getElementById("note-body");
  const notes = loadNotes();
  notes.unshift({ title: titleEl.value.trim(), body: bodyEl.value.trim() });
  saveNotes(notes);
  titleEl.value = "";
  bodyEl.value = "";
  renderNotes();
});

document.getElementById("btn-theme").addEventListener("click", () => {
  const next = document.body.dataset.theme === "dark" ? "light" : "dark";
  document.body.dataset.theme = next;
  localStorage.setItem(THEME_KEY, next);
});

document.body.dataset.theme = localStorage.getItem(THEME_KEY) || "light";
renderNotes();
refreshStatus();
