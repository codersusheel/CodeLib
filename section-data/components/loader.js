
/* HAPROVEN COMPONENT LOADER — V5.0 */

(() => {
    "use strict";

    const BASE = "/section-data/";
    const KEY = "haproven_sections_v5";

    const js = new Map();
    const css = new Set();
    const tasks = new WeakMap();

    const getCache = () => {
        try {
            return JSON.parse(sessionStorage.getItem(KEY) || "{}");
        } catch {
            return {};
        }
    };

    const saveCache = (name, html) => {
        try {
            const data = getCache();
            data[name] = html;
            sessionStorage.setItem(KEY, JSON.stringify(data));
        } catch {}
    };

    const valid = name => /^[\w-]+$/.test(name || "");

    async function fetchHTML(url, fresh = false) {
        const response = await fetch(url, {
            cache: fresh ? "no-cache" : "default"
        });

        if (!response.ok) throw new Error(response.status);
        return response.text();
    }

    function loadCSS(doc, name, url) {
        doc.querySelectorAll('link[rel~="stylesheet"]').forEach(old => {
            const href = new URL(old.getAttribute("href"), url).href;
            const key = href + "|" + (old.media || "");

            if (css.has(key)) {
                old.remove();
                return;
            }

            const link = document.createElement("link");
            link.rel = "stylesheet";
            link.href = href;
            if (old.media) link.media = old.media;

            document.head.appendChild(link);
            css.add(key);
            old.remove();
        });

        doc.querySelectorAll("style").forEach(old => {
            const key = name + "|" + old.textContent;

            if (!css.has(key)) {
                const style = document.createElement("style");
                style.dataset.sectionStyle = name;
                style.textContent = old.textContent;
                document.head.appendChild(style);
                css.add(key);
            }

            old.remove();
        });
    }

    function loadJS(old, url) {
        const src = old.getAttribute("src");
        const type = old.getAttribute("type") || "";
        const isModule = type === "module";

        if (src) {
            const href = new URL(src, url).href;
            const key = href + "|" + type;

            if (js.has(key)) return js.get(key);

            const task = new Promise((resolve, reject) => {
                const script = document.createElement("script");

                script.src = href;
                if (type) script.type = type;

                ["integrity", "crossorigin", "referrerpolicy"].forEach(attr => {
                    if (old.hasAttribute(attr)) {
                        script.setAttribute(attr, old.getAttribute(attr));
                    }
                });

                script.onload = resolve;
                script.onerror = () => {
                    js.delete(key);
                    reject(new Error("Script failed: " + href));
                };

                document.head.appendChild(script);
            });

            js.set(key, task);
            return task;
        }

        const script = document.createElement("script");

        if (type) script.type = type;

        if (old.hasAttribute("nomodule")) script.noModule = true;

        script.textContent = old.textContent;

        document.head.appendChild(script);
        script.remove();

        return Promise.resolve();
    }

    async function render(element, name, html, url) {
        const doc = new DOMParser().parseFromString(html, "text/html");

        const scripts = [...doc.querySelectorAll("script")];

        loadCSS(doc, name, url);

        const content = doc.body.innerHTML;

        if (element.innerHTML !== content) {
            element.innerHTML = content;
        }

        const nested = [...element.querySelectorAll("[section-data]")];

        await Promise.allSettled(nested.map(load));

        for (const script of scripts) {
            await loadJS(script, url);
        }

        element.dataset.loaded = "true";

        element.dispatchEvent(new CustomEvent("haproven:component-loaded", {
            bubbles: true,
            detail: { name, element }
        }));

        return element;
    }

    async function refresh(name, url) {
        try {
            const latest = await fetchHTML(url, true);
            const cached = getCache()[name];

            if (latest !== cached) saveCache(name, latest);
        } catch {}
    }

    async function load(element) {
        if (!element || !element.isConnected) return element;
        if (element.dataset.loaded === "true") return element;

        if (tasks.has(element)) return tasks.get(element);

        const task = (async () => {
            const name = element.getAttribute("section-data");

            if (!valid(name)) throw new Error("Invalid section: " + name);

            const url = new URL(BASE + name + ".html", location.origin).href;
            const cached = getCache()[name];

            try {
                if (cached) {
                    await render(element, name, cached, url);
                    refresh(name, url);
                } else {
                    const html = await fetchHTML(url);
                    saveCache(name, html);
                    await render(element, name, html, url);
                }
            } catch (error) {
                console.error("[Haproven]", name, error);
                element.dataset.loaded = "false";
            }

            return element;
        })();

        tasks.set(element, task);

        try {
            return await task;
        } finally {
            if (element.dataset.loaded !== "true") tasks.delete(element);
        }
    }

    function init(container = document) {
        const elements = [];

        if (container.matches?.("[section-data]")) elements.push(container);

        elements.push(...container.querySelectorAll("[section-data]"));

        return Promise.allSettled(elements.map(load));
    }

    window.HaprovenLoader = {
        init,
        load,
        reload(element) {
            if (!element) return Promise.resolve(null);
            element.dataset.loaded = "false";
            tasks.delete(element);
            return load(element);
        },
        clearCache() {
            sessionStorage.removeItem(KEY);
        }
    };

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", () => init(), { once: true });
    } else {
        init();
    }

})();
