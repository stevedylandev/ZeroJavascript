const STORAGE_KEY = "allowlist";
const DYNAMIC_RULE_BASE = 1000;

function normalizeHost(host) {
    if (!host) return null;
    host = host.toLowerCase().trim();
    if (host.startsWith("www.")) host = host.slice(4);
    if (!/^[a-z0-9.-]+\.[a-z0-9.-]+$/i.test(host)) return null;
    return host;
}

function hostFromUrl(url) {
    try {
        return normalizeHost(new URL(url).hostname);
    } catch {
        return null;
    }
}

async function getAllowlist() {
    const { [STORAGE_KEY]: list } = await browser.storage.local.get(STORAGE_KEY);
    return list || {};
}

async function setAllowlist(list) {
    await browser.storage.local.set({ [STORAGE_KEY]: list });
}

function buildDynamicRules(allowlist) {
    const rules = [];
    let id = DYNAMIC_RULE_BASE;
    const hosts = Object.keys(allowlist);

    for (const host of hosts) {
        const entry = allowlist[host];
        const domains = [host];

        // Unblock scripts loaded by this site.
        const scriptCondition = {
            resourceTypes: ["script"],
            initiatorDomains: domains
        };
        if (entry.firstPartyOnly) {
            scriptCondition.requestDomains = domains;
        }
        rules.push({
            id: id++,
            priority: 100,
            action: { type: "allow" },
            condition: scriptCondition
        });

        // Skip CSP injection on main_frame/sub_frame for this site.
        rules.push({
            id: id++,
            priority: 100,
            action: { type: "allow" },
            condition: {
                resourceTypes: ["main_frame", "sub_frame"],
                requestDomains: domains
            }
        });
    }
    return rules;
}

async function reconcileRules() {
    const allowlist = await getAllowlist();
    const newRules = buildDynamicRules(allowlist);

    const existing = await browser.declarativeNetRequest.getDynamicRules();
    const removeRuleIds = existing.map(r => r.id);

    await browser.declarativeNetRequest.updateDynamicRules({
        removeRuleIds,
        addRules: newRules
    });
}

async function logDiagnostics(label) {
    try {
        const enabled = await browser.declarativeNetRequest.getEnabledRulesets();
        const dynamic = await browser.declarativeNetRequest.getDynamicRules();
        console.log(`[ZJS:${label}] enabled static rulesets:`, enabled);
        console.log(`[ZJS:${label}] dynamic rules (${dynamic.length}):`, dynamic);
    } catch (e) {
        console.log(`[ZJS:${label}] diagnostics failed:`, e);
    }
}

browser.runtime.onInstalled.addListener(async () => {
    await reconcileRules();
    await logDiagnostics("onInstalled");
});
browser.runtime.onStartup.addListener(async () => {
    await reconcileRules();
    await logDiagnostics("onStartup");
});

logDiagnostics("moduleLoad");

browser.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes[STORAGE_KEY]) {
        reconcileRules();
    }
});

browser.runtime.onMessage.addListener((msg) => {
    return handleMessage(msg);
});

async function handleMessage(msg) {
    switch (msg?.type) {
        case "getState": {
            const allowlist = await getAllowlist();
            const host = msg.host ? normalizeHost(msg.host) : null;
            return {
                allowlist,
                host,
                entry: host ? allowlist[host] || null : null
            };
        }
        case "setAllowed": {
            const host = normalizeHost(msg.host);
            if (!host) return { ok: false, error: "invalid host" };
            const allowlist = await getAllowlist();
            if (msg.allowed) {
                allowlist[host] = allowlist[host] || {
                    firstPartyOnly: false,
                    addedAt: Date.now()
                };
            } else {
                delete allowlist[host];
            }
            await setAllowlist(allowlist);
            return { ok: true, allowlist };
        }
        case "setFirstPartyOnly": {
            const host = normalizeHost(msg.host);
            if (!host) return { ok: false, error: "invalid host" };
            const allowlist = await getAllowlist();
            if (!allowlist[host]) return { ok: false, error: "not allowlisted" };
            allowlist[host].firstPartyOnly = !!msg.value;
            await setAllowlist(allowlist);
            return { ok: true, allowlist };
        }
        case "replaceAllowlist": {
            const next = msg.allowlist && typeof msg.allowlist === "object" ? msg.allowlist : {};
            const clean = {};
            for (const [k, v] of Object.entries(next)) {
                const h = normalizeHost(k);
                if (!h) continue;
                clean[h] = {
                    firstPartyOnly: !!v?.firstPartyOnly,
                    addedAt: Number(v?.addedAt) || Date.now()
                };
            }
            await setAllowlist(clean);
            return { ok: true, allowlist: clean };
        }
        case "reloadTab": {
            if (typeof msg.tabId === "number") {
                await browser.tabs.reload(msg.tabId);
            }
            return { ok: true };
        }
        default:
            return { ok: false, error: "unknown message" };
    }
}

// Exported for tests / debugging via eval in dev.
globalThis.__zjs = { reconcileRules, getAllowlist, normalizeHost, hostFromUrl };
