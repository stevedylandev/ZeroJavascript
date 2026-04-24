const hostEl = document.getElementById("host");
const allowToggle = document.getElementById("allow-toggle");
const fpRow = document.getElementById("fp-row");
const fpToggle = document.getElementById("fp-toggle");
const hintEl = document.getElementById("hint");
const optionsBtn = document.getElementById("options-btn");

let currentTab = null;
let currentHost = null;

function normalizeHost(host) {
    if (!host) return null;
    host = host.toLowerCase();
    if (host.startsWith("www.")) host = host.slice(4);
    return host;
}

async function init() {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    currentTab = tab;
    let host = null;
    try {
        if (tab?.url) host = normalizeHost(new URL(tab.url).hostname);
    } catch {}
    currentHost = host;

    if (!host) {
        hostEl.textContent = "(no site)";
        allowToggle.disabled = true;
        hintEl.textContent = "Open a web page to manage JavaScript.";
        return;
    }

    hostEl.textContent = host;
    const state = await browser.runtime.sendMessage({ type: "getState", host });
    const entry = state.entry;
    allowToggle.checked = !!entry;
    fpRow.hidden = !entry;
    fpToggle.checked = !!entry?.firstPartyOnly;
    updateHint(!!entry, !!entry?.firstPartyOnly);
}

function updateHint(allowed, firstPartyOnly) {
    if (!allowed) {
        hintEl.textContent = "JavaScript blocked on this site.";
    } else if (firstPartyOnly) {
        hintEl.textContent = "Only scripts from this domain run.";
    } else {
        hintEl.textContent = "All scripts run on this site.";
    }
}

async function reloadTab() {
    if (currentTab?.id != null) {
        await browser.runtime.sendMessage({ type: "reloadTab", tabId: currentTab.id });
    }
}

allowToggle.addEventListener("change", async () => {
    if (!currentHost) return;
    const allowed = allowToggle.checked;
    await browser.runtime.sendMessage({
        type: "setAllowed",
        host: currentHost,
        allowed
    });
    fpRow.hidden = !allowed;
    if (!allowed) fpToggle.checked = false;
    updateHint(allowed, fpToggle.checked);
    await reloadTab();
});

fpToggle.addEventListener("change", async () => {
    if (!currentHost) return;
    await browser.runtime.sendMessage({
        type: "setFirstPartyOnly",
        host: currentHost,
        value: fpToggle.checked
    });
    updateHint(true, fpToggle.checked);
    await reloadTab();
});

optionsBtn.addEventListener("click", () => {
    browser.runtime.openOptionsPage();
    window.close();
});

init();
