// Public page only. Never import this into the wallet WebView.
(() => {
  const entry = document.currentScript;
  const site = entry.dataset.site;
  const host = entry.dataset.host;
  const dialog = document.querySelector("#privacy");
  const settings = document.querySelector("#privacy-settings");
  const status = dialog.querySelector("output");
  const token = document.querySelector(
    'meta[name="stellarcope-verify"]',
  )?.content;
  const configured = Boolean(
    site &&
    host &&
    token &&
    location.hostname === host &&
    location.protocol === "https:" &&
    ["/", "/index.html", "/axo-wallet/", "/axo-wallet/index.html"].includes(
      location.pathname,
    ),
  );
  const blocked =
    navigator.doNotTrack === "1" || navigator.globalPrivacyControl === true;
  const pref = "axo.web.analytics.v1";
  let choice = "";
  try {
    choice = localStorage.getItem(pref) || "";
  } catch {}
  const allowed = () => configured && !blocked && choice === "allow";
  const remember = (value) => {
    document.querySelector("#analytics-choice").hidden = true;
    choice = value;
    try {
      localStorage.setItem(pref, value);
    } catch {}
  };
  settings.onclick = () => dialog.showModal();
  const allow = dialog.querySelector("#allow");
  const decline = dialog.querySelector("#decline");
  function update() {
    status.textContent = !configured
      ? "Analytics is inactive on this domain."
      : blocked
        ? "Your browser privacy setting disables analytics."
        : allowed()
          ? "Analytics is enabled."
          : "Analytics is off.";
    allow.hidden = !configured || blocked || allowed();
    decline.hidden = !configured || blocked;
    decline.textContent = allowed() ? "Turn off analytics" : "Keep off";
  }
  function start() {
    if (!allowed() || document.querySelector("script[data-tracker]")) return;
    const script = document.createElement("script");
    script.src = "https://stellarcope.xyz/t/1.0.2/a.js";
    script.integrity =
      "sha384-a6E1KvHs5MF5YtTvvw+LHKka9TZy97t254dpEKf1pC9dsOJwgUPHOlyD8Bfgndlv";
    script.crossOrigin = "anonymous";
    script.referrerPolicy = "no-referrer";
    script.async = true;
    script.dataset.site = site;
    script.dataset.tracker = "stellarcope";
    script.onerror = () => {
      status.textContent = "The analytics script could not be loaded.";
    };
    document.head.appendChild(script);
  }
  const track = (event, properties = {}) => {
    if (allowed()) window.stellarcope?.track(event, properties);
  };
  // Only constants leave the page. No link URLs, DOM text or form values.
  for (const [selector, event, placement] of [
    [".hero a.button", "apk_download_click", "hero"],
    ["#get a.button", "apk_download_click", "footer"],
    ["nav .github", "repository_click", "navigation"],
    ['footer a[href$="/releases"]', "releases_click", "footer"],
    ['.steps a[href="#connect"]', "tour_select", "connect"],
    ['.steps a[href="#review"]', "tour_select", "review"],
    ['.steps a[href="#verify"]', "tour_select", "verify"],
  ]) {
    document
      .querySelector(selector)
      ?.addEventListener("click", () => track(event, { placement }));
  }
  allow.onclick = () => {
    remember("allow");
    dialog.close();
    update();
    start();
  };
  decline.onclick = () => {
    const reload = allowed();
    remember("deny");
    dialog.close();
    update();
    if (reload) location.reload();
  };
  update();
  start();
  if (configured && !blocked && !choice) {
    const prompt = document.querySelector("#analytics-choice");
    prompt.hidden = false;
    prompt.querySelector("button").onclick = () => {
      prompt.hidden = true;
      dialog.showModal();
    };
    prompt.querySelector("button:last-child").onclick = () => {
      prompt.hidden = true;
      remember("deny");
    };
  }
})();
