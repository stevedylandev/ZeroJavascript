const hostEl = document.getElementById("host");
const allowToggle = document.getElementById("allow-toggle");
const tpRow = document.getElementById("tp-row");
const tpToggle = document.getElementById("tp-toggle");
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
    const allowed = !!entry;
    const thirdParty = allowed && !entry.firstPartyOnly;
    allowToggle.checked = allowed;
    tpRow.hidden = !allowed;
    tpToggle.checked = thirdParty;
    updateHint(allowed, thirdParty);
}

function updateHint(allowed, thirdParty) {
    if (!allowed) {
        hintEl.textContent = "JavaScript blocked on this site.";
    } else if (thirdParty) {
        hintEl.textContent = "All scripts run on this site.";
    } else {
        hintEl.textContent = "Only scripts from this domain run.";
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
    tpRow.hidden = !allowed;
    tpToggle.checked = false;
    updateHint(allowed, false);
    await reloadTab();
});

tpToggle.addEventListener("change", async () => {
    if (!currentHost) return;
    const thirdParty = tpToggle.checked;
    await browser.runtime.sendMessage({
        type: "setFirstPartyOnly",
        host: currentHost,
        value: !thirdParty
    });
    updateHint(true, thirdParty);
    await reloadTab();
});

optionsBtn.addEventListener("click", () => {
    browser.runtime.openOptionsPage();
    window.close();
});

init();
