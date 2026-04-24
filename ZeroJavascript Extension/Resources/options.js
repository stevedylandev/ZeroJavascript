const listEl = document.getElementById("host-list");
const emptyEl = document.getElementById("empty");
const noMatchEl = document.getElementById("no-match");
const searchInput = document.getElementById("search-input");
const addForm = document.getElementById("add-form");
const addInput = document.getElementById("add-input");
const addError = document.getElementById("add-error");
const exportBtn = document.getElementById("export-btn");
const importBtn = document.getElementById("import-btn");
const importFile = document.getElementById("import-file");
const clearBtn = document.getElementById("clear-btn");

function normalizeHost(raw) {
    if (!raw) return null;
    let host = raw.toLowerCase().trim();
    host = host.replace(/^https?:\/\//, "");
    host = host.replace(/\/.*$/, "");
    if (host.startsWith("www.")) host = host.slice(4);
    if (!/^[a-z0-9.-]+\.[a-z0-9.-]+$/i.test(host)) return null;
    return host;
}

async function getAllowlist() {
    const res = await browser.runtime.sendMessage({ type: "getState" });
    return res.allowlist || {};
}

async function setAllowed(host, allowed) {
    await browser.runtime.sendMessage({ type: "setAllowed", host, allowed });
}

async function setFirstPartyOnly(host, value) {
    await browser.runtime.sendMessage({ type: "setFirstPartyOnly", host, value });
}

async function replaceAllowlist(allowlist) {
    await browser.runtime.sendMessage({ type: "replaceAllowlist", allowlist });
}

let currentAllowlist = {};

function render(allowlist) {
    currentAllowlist = allowlist;
    listEl.innerHTML = "";
    const all = Object.keys(allowlist).sort();
    const q = searchInput.value.trim().toLowerCase();
    const hosts = q ? all.filter(h => h.includes(q)) : all;
    emptyEl.hidden = all.length > 0;
    noMatchEl.hidden = !(all.length > 0 && hosts.length === 0);

    for (const host of hosts) {
        const entry = allowlist[host];
        const li = document.createElement("li");

        const name = document.createElement("span");
        name.className = "host-name";
        name.textContent = host;

        const fpCell = document.createElement("label");
        fpCell.className = "fp-cell";
        const fpLabel = document.createElement("span");
        fpLabel.className = "fp-label";
        fpLabel.textContent = "Allow third-party";
        const fp = document.createElement("input");
        fp.type = "checkbox";
        fp.checked = !entry.firstPartyOnly;
        fp.addEventListener("change", async () => {
            await setFirstPartyOnly(host, !fp.checked);
        });
        fpCell.append(fpLabel, fp);

        const actionCell = document.createElement("span");
        const remove = document.createElement("button");
        remove.className = "remove-btn danger";
        remove.textContent = "Remove";
        remove.addEventListener("click", async () => {
            await setAllowed(host, false);
            await refresh();
        });
        actionCell.appendChild(remove);

        li.append(name, fpCell, actionCell);
        listEl.appendChild(li);
    }
}

async function refresh() {
    render(await getAllowlist());
}

addForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    addError.textContent = "";
    const host = normalizeHost(addInput.value);
    if (!host) {
        addError.textContent = "Enter a valid hostname (e.g. example.com).";
        return;
    }
    await setAllowed(host, true);
    addInput.value = "";
    await refresh();
});

exportBtn.addEventListener("click", async () => {
    const allowlist = await getAllowlist();
    const json = JSON.stringify(allowlist, null, 2);
    const filename = "zerojavascript-allowlist.json";

    // iOS: Web Share with a File works; blob downloads do not.
    try {
        const file = new File([json], filename, { type: "application/json" });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
            await navigator.share({ files: [file], title: filename });
            return;
        }
    } catch (err) {
        if (err?.name === "AbortError") return;
    }

    // Desktop: standard download link.
    try {
        const blob = new Blob([json], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        return;
    } catch {}

    // Last resort: clipboard.
    try {
        await navigator.clipboard.writeText(json);
        alert("Allowlist copied to clipboard.");
    } catch {
        prompt("Copy your allowlist:", json);
    }
});

importBtn.addEventListener("click", () => importFile.click());

importFile.addEventListener("change", async () => {
    const file = importFile.files?.[0];
    if (!file) return;
    try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
            throw new Error("Invalid file");
        }
        await replaceAllowlist(parsed);
        await refresh();
    } catch (err) {
        alert("Import failed: " + err.message);
    } finally {
        importFile.value = "";
    }
});

clearBtn.addEventListener("click", async () => {
    if (!confirm("Remove all allowlisted sites?")) return;
    await replaceAllowlist({});
    await refresh();
});

searchInput.addEventListener("input", () => render(currentAllowlist));

browser.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes.allowlist) refresh();
});

refresh();
