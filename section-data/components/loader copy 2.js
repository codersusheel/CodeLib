
/* =========================================
   HAPROVEN COMPONENT LOADER — V4.0

   HTML + CSS + JS
   Instant Restore • Smart Cache
   External CSS • Inline CSS
   External JS • Inline JS • Modules
   Nested Components • Error Recovery
========================================= */

(() => {

    "use strict";

    const BASE = "/section-data/";
    const CACHE_KEY = "haproven_sections_v4";

    const htmlCache = new Map();
    const cssLoaded = new Map();
    const jsLoaded = new Map();
    const componentTasks = new WeakMap();

    let scriptId = 0;

    const CONFIG = {
        cache: true,
        sessionCache: true,
        backgroundRefresh: true,
        debug: false
    };

    /* =====================================
       LOGGER
    ===================================== */

    function log(...args) {
        if (CONFIG.debug) {
            console.log("[Haproven Loader]", ...args);
        }
    }

    /* =====================================
       VALIDATION
    ===================================== */

    function validName(name) {
        return /^[a-zA-Z0-9_-]+$/.test(name || "");
    }

    /* =====================================
       SESSION CACHE
    ===================================== */

    function getCache() {
        try {
            return JSON.parse(
                sessionStorage.getItem(CACHE_KEY) || "{}"
            );
        } catch {
            return {};
        }
    }

    function saveCache(name, html) {

        if (!CONFIG.sessionCache) return;

        try {
            const cache = getCache();
            cache[name] = html;

            sessionStorage.setItem(
                CACHE_KEY,
                JSON.stringify(cache)
            );

        } catch (error) {
            log("Cache unavailable:", error);
        }
    }

    /* =====================================
       FETCH HTML
    ===================================== */

    async function fetchHTML(name, url) {

        if (htmlCache.has(name)) {
            return htmlCache.get(name);
        }

        const task = fetch(url, {
            cache: "default"
        }).then(response => {

            if (!response.ok) {
                throw new Error("HTTP " + response.status);
            }

            return response.text();

        });

        if (CONFIG.cache) {
            htmlCache.set(name, task);
        }

        try {
            return await task;
        } catch (error) {
            htmlCache.delete(name);
            throw error;
        }
    }

    /* =====================================
       LOAD EXTERNAL CSS
    ===================================== */

    function loadCSSLink(link, sectionURL) {

        const href = link.getAttribute("href");

        if (!href) return Promise.resolve();

        const url = new URL(href, sectionURL).href;
        const media = link.getAttribute("media") || "all";

        const key = url + "|" + media;

        if (cssLoaded.has(key)) {
            return cssLoaded.get(key);
        }

        const task = new Promise((resolve, reject) => {

            const tag = document.createElement("link");

            tag.rel = "stylesheet";
            tag.href = url;

            if (link.hasAttribute("media")) {
                tag.media = link.media;
            }

            if (link.integrity) {
                tag.integrity = link.integrity;
            }

            if (link.crossOrigin) {
                tag.crossOrigin = link.crossOrigin;
            }

            if (link.referrerPolicy) {
                tag.referrerPolicy = link.referrerPolicy;
            }

            tag.onload = () => resolve(tag);

            tag.onerror = () => {
                cssLoaded.delete(key);
                tag.remove();

                reject(new Error("CSS failed: " + url));
            };

            document.head.appendChild(tag);

        });

        cssLoaded.set(key, task);

        return task;
    }

    /* =====================================
       LOAD INLINE CSS
    ===================================== */

    function loadInlineCSS(name, styles) {

        styles.forEach(style => {

            const css = style.textContent.trim();

            if (!css) return;

            const key = name + ":" + css;

            if (cssLoaded.has(key)) return;

            const tag = document.createElement("style");

            tag.dataset.sectionStyle = name;
            tag.textContent = css;

            if (style.media) {
                tag.media = style.media;
            }

            document.head.appendChild(tag);

            cssLoaded.set(key, Promise.resolve(tag));

        });
    }

    /* =====================================
       LOAD ALL CSS
    ===================================== */

    async function loadAllCSS(name, doc, sectionURL) {

        const styles = [
            ...doc.querySelectorAll("style")
        ];

        const links = [
            ...doc.querySelectorAll('link[rel~="stylesheet"]')
        ];

        loadInlineCSS(name, styles);

        await Promise.all(
            links.map(link =>
                loadCSSLink(link, sectionURL)
            )
        );

    }

    /* =====================================
       LOAD EXTERNAL JS
    ===================================== */

    function loadJS(oldScript, sectionURL) {

        const src = oldScript.getAttribute("src");

        const url = new URL(src, sectionURL).href;

        const type = oldScript.getAttribute("type") || "";

        const key = url + "|" + type;

        if (jsLoaded.has(key)) {
            return jsLoaded.get(key);
        }

        const task = new Promise((resolve, reject) => {

            const script = document.createElement("script");

            script.src = url;
            script.async = false;

            if (type) {
                script.type = type;
            }

            if (oldScript.integrity) {
                script.integrity = oldScript.integrity;
            }

            if (oldScript.crossOrigin) {
                script.crossOrigin = oldScript.crossOrigin;
            }

            if (oldScript.referrerPolicy) {
                script.referrerPolicy = oldScript.referrerPolicy;
            }

            script.onload = () => resolve(url);

            script.onerror = () => {
                jsLoaded.delete(key);
                script.remove();

                reject(new Error("JS failed: " + url));
            };

            document.head.appendChild(script);

        });

        jsLoaded.set(key, task);

        return task;
    }

    /* =====================================
       EXECUTE INLINE JS
    ===================================== */

    function runInlineJS(root, scripts) {

        const tasks = scripts.map(oldScript => {

            const type = (
                oldScript.getAttribute("type") || ""
            ).trim();

            const isModule = type === "module";

            const script = document.createElement("script");

            if (type) {
                script.type = type;
            }

            /* COPY SCRIPT ATTRIBUTES */
            if (oldScript.noModule) {
                script.noModule = true;
            }

            if (isModule) {

                /* MODULE ROOT ACCESS */
                const id = "root_" + (++scriptId);

                window.__HAPROVEN_ROOTS__ ??= {};
                window.__HAPROVEN_ROOTS__[id] = root;

                script.textContent = `
                    const root = window.__HAPROVEN_ROOTS__[${JSON.stringify(id)}];
                    ${oldScript.textContent}
                `;

                return new Promise((resolve, reject) => {

                    script.onload = () => {
                        delete window.__HAPROVEN_ROOTS__[id];
                        resolve();
                    };

                    script.onerror = () => {
                        delete window.__HAPROVEN_ROOTS__[id];
                        reject(new Error("Inline module failed"));
                    };

                    document.body.appendChild(script);

                });

            }

            /* CLASSIC INLINE JS */
            script.__haprovenRoot = root;

            script.textContent = `
                (function(root) {
                    "use strict";
                    ${oldScript.textContent}
                })(document.currentScript.__haprovenRoot);
            `;

            document.body.appendChild(script);
            script.remove();

            return Promise.resolve();

        });

        return tasks.reduce(
            (promise, task) => promise.then(() => task),
            Promise.resolve()
        );
    }

    /* =====================================
       CHECK EXECUTABLE SCRIPTS
    ===================================== */

    function isExecutableScript(script) {

        const type = (
            script.getAttribute("type") || ""
        ).trim().toLowerCase();

        return (
            !type ||
            type === "module" ||
            type === "text/javascript" ||
            type === "application/javascript" ||
            type === "text/ecmascript" ||
            type === "application/ecmascript"
        );
    }

    /* =====================================
       PROCESS COMPONENT
    ===================================== */

    async function renderComponent(element, name, html) {

        const doc = new DOMParser().parseFromString(
            html,
            "text/html"
        );

        const sectionURL = new URL(
            BASE + name + ".html",
            location.origin
        ).href;

        /* COLLECT ASSETS */
        const allScripts = [
            ...doc.querySelectorAll("script")
        ];

        const scripts = allScripts.filter(
            isExecutableScript
        );

        /* KEEP NON-JS SCRIPT DATA IN HTML */
        scripts.forEach(script => script.remove());

        /* LOAD CSS BEFORE SHOWING COMPONENT */
        await loadAllCSS(name, doc, sectionURL);

        /* INSERT HTML */
        const content = doc.body.innerHTML;

        if (element.innerHTML !== content) {
            element.innerHTML = content;
        }

        /* FIND NESTED COMPONENTS */
        const nested = [
            ...element.querySelectorAll("[section-data]")
        ];

        /* NESTED COMPONENTS FIRST */
        await Promise.all(
            nested.map(loadComponent)
        );

        /* EXECUTE SCRIPTS IN ORIGINAL ORDER */
        for (const script of scripts) {

            if (script.src) {
                await loadJS(script, sectionURL);
            } else {
                await runInlineJS(element, [script]);
            }

        }

        /* COMPONENT READY EVENT */
        element.dataset.loaded = "true";

        element.dispatchEvent(
            new CustomEvent("haproven:component-loaded", {
                bubbles: true,
                detail: {
                    name,
                    root: element
                }
            })
        );

        log("Component ready:", name);

        return element;
    }

    /* =====================================
       LOAD COMPONENT
    ===================================== */

    async function loadComponent(element) {

        if (!element || !element.isConnected) {
            return element;
        }

        if (element.dataset.loaded === "true") {
            return element;
        }

        if (componentTasks.has(element)) {
            return componentTasks.get(element);
        }

        const task = (async () => {

            const name = element.getAttribute("section-data");

            if (!validName(name)) {
                throw new Error("Invalid section: " + name);
            }

            const url = new URL(
                BASE + name + ".html",
                location.origin
            ).href;

            try {

                /* INSTANT CACHE RESTORE */
                const stored = CONFIG.sessionCache
                    ? getCache()[name]
                    : null;

                if (stored) {

                    await renderComponent(
                        element,
                        name,
                        stored
                    );

                    /* BACKGROUND UPDATE */
                    if (CONFIG.backgroundRefresh) {
                        refreshComponent(name, url);
                    }

                    return element;
                }

                /* FIRST LOAD */
                const html = await fetchHTML(name, url);

                saveCache(name, html);

                await renderComponent(
                    element,
                    name,
                    html
                );

                return element;

            } catch (error) {

                console.error(
                    "[Haproven Loader]",
                    name,
                    error
                );

                if (!element.innerHTML.trim()) {
                    element.innerHTML = `
                        <div class="component-error">
                            Unable to load ${name} section.
                        </div>
                    `;
                }

                element.dataset.loaded = "false";

                throw error;
            }

        })();

        componentTasks.set(element, task);

        try {
            return await task;
        } catch (error) {
            componentTasks.delete(element);
            throw error;
        }
    }

    /* =====================================
       BACKGROUND CACHE UPDATE
    ===================================== */

    async function refreshComponent(name, url) {

        try {

            const response = await fetch(url, {
                cache: "no-cache"
            });

            if (!response.ok) return;

            const latest = await response.text();

            const cached = getCache()[name];

            if (latest !== cached) {
                saveCache(name, latest);
                htmlCache.delete(name);

                log("Background cache updated:", name);
            }

        } catch (error) {
            log("Background refresh failed:", name);
        }
    }

    /* =====================================
       INITIALIZE
    ===================================== */

    async function init(container = document) {

        const elements = [];

        if (container.matches?.("[section-data]")) {
            elements.push(container);
        }

        elements.push(
            ...container.querySelectorAll("[section-data]")
        );

        await Promise.allSettled(
            elements.map(loadComponent)
        );
    }

    /* =====================================
       PUBLIC API
    ===================================== */

    window.HaprovenLoader = {

        init,

        load: loadComponent,

        reload(element) {

            if (!element) {
                return Promise.resolve(null);
            }

            element.dataset.loaded = "false";
            componentTasks.delete(element);

            return loadComponent(element);
        },

        clearCache() {

            htmlCache.clear();
            cssLoaded.clear();
            jsLoaded.clear();

            sessionStorage.removeItem(CACHE_KEY);
        },

        config: CONFIG
    };

    /* =====================================
       AUTO START
    ===================================== */

    if (document.readyState === "loading") {

        document.addEventListener(
            "DOMContentLoaded",
            () => init(),
            { once: true }
        );

    } else {

        init();
    }

})();
