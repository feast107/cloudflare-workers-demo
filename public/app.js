function show(id, value) {
  document.getElementById(id).textContent =
    typeof value === "string" ? value : JSON.stringify(value, null, 2);
}

async function getJson(url, outputId) {
  show(outputId, "请求中…");
  try {
    const res = await fetch(url, { headers: { Accept: "application/json" } });
    show(outputId, await res.json());
  } catch (err) {
    show(outputId, { error: String(err) });
  }
}

document.getElementById("btn-health").addEventListener("click", () => {
  getJson("/api/health", "out-health");
});

document.getElementById("btn-build").addEventListener("click", () => {
  getJson("/api/build", "out-build");
});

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

getJson("/api/health", "out-health");
getJson("/api/build", "out-build");
