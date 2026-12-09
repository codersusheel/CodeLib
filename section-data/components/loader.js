
/* =========================================
   HAPROVEN COMPONENT LOADER
   HTML + CSS + JS | Reusable Sections
========================================= */

(() => {

    "use strict";

    const BASE = "/section-data/";

    const cssLoaded = new Set();
    const jsLoaded = new Map();
    const componentTasks = new WeakMap();

    /* COMPONENT NAME VALIDATION */
    function validName(name) {
        return /^[a-zA-Z0-9_-]+$/.test(name);
    }

    /* LOAD CSS ONCE */
    function loadCSS(name, styles) {

        styles.forEach(style => {

            const css = style.textContent.trim();
            if (!css) return;

            const key = name + ":" + css;

            if (cssLoaded.has(key)) return;

            const tag = document.createElement("style");

            tag.dataset.sectionStyle = name;
            tag.textContent = css;

            document.head.appendChild(tag);

            cssLoaded.add(key);

        });

    }

    /* LOAD EXTERNAL JS ONCE */
    function loadJS(src, sectionURL) {

        const url = new URL(src, sectionURL).href;

        if (jsLoaded.has(url)) {
            return jsLoaded.get(url);
        }

        const task = new Promise((resolve, reject) => {

            const script = document.createElement("script");

            script.src = url;
            script.onload = resolve;

            script.onerror = () => {
                jsLoaded.delete(url);
                reject(new Error("JS load failed: " + url));
            };

            document.body.appendChild(script);

        });

        jsLoaded.set(url, task);

        return task;

    }

    /* EXECUTE INLINE JS */
    function runInlineJS(element, scripts) {

        scripts.forEach(oldScript => {

            const script = document.createElement("script");

            script.__componentRoot = element;

            script.textContent = `
                (function(root) {
                    ${oldScript.textContent}
                })(document.currentScript.__componentRoot);
            `;

            document.body.appendChild(script);
            script.remove();

        });

    }

    /* LOAD COMPONENT */
    async function loadComponent(element) {

        if (element.dataset.loaded === "true") {
            return element;
        }

        if (componentTasks.has(element)) {
            return componentTasks.get(element);
        }

        const task = (async () => {

            const name = element.getAttribute("section-data");

            if (!validName(name)) {
                throw new Error("Invalid section name: " + name);
            }

            try {

                /* SECTION FILE URL */
                const sectionURL = new URL(
                    BASE + name + ".html",
                    location.origin
                ).href;

                /* FETCH HTML */
                const response = await fetch(sectionURL);

                if (!response.ok) {
                    throw new Error(name + ".html not found");
                }

                const html = await response.text();

                /* PARSE HTML */
                const doc = new DOMParser().parseFromString(
                    html,
                    "text/html"
                );

                /* EXTRACT CSS + JS */
                const styles = [...doc.querySelectorAll("style")];
                const scripts = [...doc.querySelectorAll("script")];

                styles.forEach(style => style.remove());
                scripts.forEach(script => script.remove());

                /* INSERT HTML */
                element.innerHTML = doc.body.innerHTML;

                /* LOAD CSS */
                loadCSS(name, styles);

                /* LOAD NESTED SECTIONS */
                const nested = [
                    ...element.querySelectorAll("[section-data]")
                ];

                await Promise.all(
                    nested.map(loadComponent)
                );

                /* EXTERNAL JS */
                for (const script of scripts) {

                    if (script.src) {
                        await loadJS(script.getAttribute("src"), sectionURL);
                    }

                }

                /* INLINE JS */
                runInlineJS(
                    element,
                    scripts.filter(script => !script.src)
                );

                element.dataset.loaded = "true";

                console.log("Section loaded:", name);

                return element;

            } catch (error) {

                console.error("Section error:", name, error);

                element.innerHTML = `
                    <div class="component-error">
                        Unable to load ${name} section.
                    </div>
                `;

                throw error;

            }

        })();

        componentTasks.set(element, task);

        return task;

    }

    /* FIND ALL SECTIONS */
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

    /* PUBLIC API */
    window.HaprovenLoader = {

        init,

        load: loadComponent,

        reload(element) {
            element.dataset.loaded = "false";
            componentTasks.delete(element);
            return loadComponent(element);
        }

    };

    /* AUTO START */
    if (document.readyState === "loading") {

        document.addEventListener("DOMContentLoaded", () => init());

    } else {

        init();

    }

})();






// /* 

// <div section-data="header"></div>

// <div section-data="footer"></div>

// Esh me js me bar bar add karna nahi parta and ex. header.html
//  jish me html+css+js ak sath add kar do and all 
//  ak link me kishi bhi page me add kar sakte ho

// */

























// /* ============================================================
//    HAPROVEN COMPONENT LOADER — V2.0
//    HTML + CSS + JS | Reusable Dynamic Sections

//    FEATURES
//    01. Dynamic HTML Loading
//    02. CSS Loading Once
//    03. External JS Loading Once
//    04. Inline JS Execution
//    05. Nested Components
//    06. Component Root Access
//    07. Loading Events
//    08. Error Handling
//    09. Reload Support
//    10. Public API

//    USAGE:
//    <div section-data="header"></div>
//    <div section-data="footer"></div>
// ============================================================ */

// (() => {

//     "use strict";

//     /* PREVENT DUPLICATE INITIALIZATION */
//     if (window.HaprovenLoader?.version === "2.0") {
//         window.HaprovenLoader.init();
//         return;
//     }

//     /* CONFIG */
//     const CONFIG = {
//         base: "/section-data/",
//         timeout: 20000,
//         debug: true
//     };

//     /* CACHE */
//     const cssLoaded = new Set();
//     const jsLoaded = new Map();
//     const componentTasks = new WeakMap();

//     /* LOGGER */
//     function log(...args) {
//         if (CONFIG.debug) {
//             console.log("[Haproven Loader]", ...args);
//         }
//     }

//     function reportError(...args) {
//         console.error("[Haproven Loader]", ...args);
//     }

//     /* VALIDATE COMPONENT NAME */
//     function validName(name) {
//         return typeof name === "string" &&
//             /^[a-zA-Z0-9_-]+$/.test(name);
//     }

//     /* CREATE EVENT */
//     function emit(eventName, detail = {}) {
//         window.dispatchEvent(
//             new CustomEvent(eventName, { detail })
//         );
//     }

//     /* GET SECTION URL */
//     function getSectionURL(name) {
//         return new URL(
//             CONFIG.base + name + ".html",
//             location.origin
//         ).href;
//     }

//     /* LOAD CSS ONCE */
//     function loadCSS(name, styles, sectionURL) {

//         styles.forEach(style => {

//             const css = style.textContent.trim();

//             if (!css) return;

//             const key = name + ":" + css;

//             if (cssLoaded.has(key)) return;

//             const tag = document.createElement("style");

//             tag.dataset.sectionStyle = name;
//             tag.textContent = css;

//             document.head.appendChild(tag);

//             cssLoaded.add(key);

//         });

//     }

//     /* LOAD EXTERNAL JS ONCE */
//     function loadJS(src, sectionURL, attributes = {}) {

//         const url = new URL(src, sectionURL).href;

//         if (jsLoaded.has(url)) {
//             return jsLoaded.get(url);
//         }

//         const task = new Promise((resolve, reject) => {

//             const script = document.createElement("script");

//             script.src = url;

//             if (attributes.type) {
//                 script.type = attributes.type;
//             }

//             if (attributes.integrity) {
//                 script.integrity = attributes.integrity;
//             }

//             if (attributes.crossorigin) {
//                 script.crossOrigin = attributes.crossorigin;
//             }

//             if (attributes.referrerpolicy) {
//                 script.referrerPolicy = attributes.referrerpolicy;
//             }

//             if (attributes.nomodule) {
//                 script.noModule = true;
//             }

//             if (attributes.defer) {
//                 script.defer = true;
//             }

//             if (attributes.async === false) {
//                 script.async = false;
//             }

//             script.onload = () => {
//                 log("External JS loaded:", url);
//                 resolve(script);
//             };

//             script.onerror = () => {
//                 jsLoaded.delete(url);
//                 reject(new Error("JS load failed: " + url));
//             };

//             document.head.appendChild(script);

//         });

//         jsLoaded.set(url, task);

//         return task;

//     }

//     /* EXECUTE INLINE JS */
//     function runInlineJS(element, scripts, name) {

//         scripts.forEach(oldScript => {

//             const type = oldScript.getAttribute("type");

//             /* Ignore non-executable script types */
//             if (
//                 type &&
//                 ![
//                     "text/javascript",
//                     "application/javascript",
//                     "text/ecmascript",
//                     "application/ecmascript"
//                 ].includes(type)
//             ) {
//                 return;
//             }

//             const script = document.createElement("script");

//             script.__componentRoot = element;
//             script.dataset.componentName = name;

//             const source = oldScript.textContent;

//             script.textContent = `
//                 (function(root, sectionName) {
//                     "use strict";

//                     ${source}

//                 })(document.currentScript.__componentRoot,
//                    document.currentScript.dataset.componentName);
//             `;

//             document.body.appendChild(script);
//             script.remove();

//         });

//     }

//     /* FETCH SECTION HTML */
//     async function fetchHTML(url) {

//         const controller = new AbortController();

//         const timeout = setTimeout(
//             () => controller.abort(),
//             CONFIG.timeout
//         );

//         try {

//             const response = await fetch(url, {
//                 signal: controller.signal,
//                 cache: "no-cache"
//             });

//             if (!response.ok) {
//                 throw new Error(
//                     `HTTP ${response.status}: ${url}`
//                 );
//             }

//             return await response.text();

//         } finally {
//             clearTimeout(timeout);
//         }

//     }

//     /* LOAD COMPONENT */
//     async function loadComponent(element) {

//         if (!(element instanceof Element)) {
//             throw new Error("Invalid component element");
//         }

//         if (element.dataset.loaded === "true") {
//             return element;
//         }

//         if (componentTasks.has(element)) {
//             return componentTasks.get(element);
//         }

//         const task = (async () => {

//             const name = element.getAttribute("section-data");

//             if (!validName(name)) {
//                 throw new Error("Invalid section name: " + name);
//             }

//             emit("sectionLoading", {
//                 name,
//                 container: element
//             });

//             try {

//                 /* SECTION URL */
//                 const sectionURL = getSectionURL(name);

//                 /* FETCH HTML */
//                 const html = await fetchHTML(sectionURL);

//                 /* PARSE HTML */
//                 const doc = new DOMParser().parseFromString(
//                     html,
//                     "text/html"
//                 );

//                 /* EXTRACT STYLES AND SCRIPTS */
//                 const styles = [...doc.querySelectorAll("style")];
//                 const scripts = [...doc.querySelectorAll("script")];

//                 /* SAVE SCRIPT DETAILS */
//                 const scriptDetails = scripts.map(script => ({
//                     src: script.getAttribute("src"),
//                     text: script.textContent,
//                     type: script.getAttribute("type"),
//                     integrity: script.getAttribute("integrity"),
//                     crossorigin: script.getAttribute("crossorigin"),
//                     referrerpolicy: script.getAttribute("referrerpolicy"),
//                     async: script.hasAttribute("async"),
//                     defer: script.hasAttribute("defer"),
//                     nomodule: script.hasAttribute("nomodule")
//                 }));

//                 /* REMOVE CSS AND JS FROM HTML */
//                 styles.forEach(style => style.remove());
//                 scripts.forEach(script => script.remove());

//                 /* INSERT HTML */
//                 element.replaceChildren(
//                     ...Array.from(doc.body.childNodes)
//                 );

//                 /* LOAD CSS */
//                 loadCSS(name, styles, sectionURL);

//                 /* LOAD NESTED COMPONENTS */
//                 const nested = [
//                     ...element.querySelectorAll("[section-data]")
//                 ];

//                 await Promise.all(
//                     nested.map(child => loadComponent(child))
//                 );

//                 /* LOAD EXTERNAL JS */
//                 for (const script of scriptDetails) {

//                     if (!script.src) continue;

//                     await loadJS(
//                         script.src,
//                         sectionURL,
//                         script
//                     );

//                 }

//                 /* EXECUTE INLINE JS */
//                 const inlineScripts = scriptDetails
//                     .filter(script => !script.src)
//                     .map(script => {
//                         const element = document.createElement("script");
//                         element.textContent = script.text;
//                         if (script.type) {
//                             element.setAttribute("type", script.type);
//                         }
//                         return element;
//                     });

//                 runInlineJS(element, inlineScripts, name);

//                 /* MARK AS LOADED */
//                 element.dataset.loaded = "true";

//                 log("Section loaded:", name);

//                 /* COMPONENT EVENT */
//                 emit("sectionLoaded", {
//                     name,
//                     container: element
//                 });

//                 return element;

//             } catch (error) {

//                 element.dataset.loaded = "false";

//                 reportError("Section error:", name, error);

//                 element.innerHTML = `
//                     <div class="component-error">
//                         Unable to load ${name} section.
//                     </div>
//                 `;

//                 throw error;

//             }

//         })();

//         componentTasks.set(element, task);

//         try {
//             return await task;
//         } catch (error) {
//             componentTasks.delete(element);
//             throw error;
//         }

//     }

//     /* FIND AND LOAD ALL COMPONENTS */
//     async function init(container = document) {

//         const elements = [];

//         if (container instanceof Element &&
//             container.matches("[section-data]")) {
//             elements.push(container);
//         }

//         if (container.querySelectorAll) {
//             elements.push(
//                 ...container.querySelectorAll("[section-data]")
//             );
//         }

//         const results = await Promise.allSettled(
//             elements.map(element => loadComponent(element))
//         );

//         return results;

//     }

//     /* RELOAD COMPONENT */
//     async function reload(element) {

//         if (!(element instanceof Element)) {
//             throw new Error("Reload requires a valid element");
//         }

//         element.dataset.loaded = "false";
//         componentTasks.delete(element);

//         return loadComponent(element);

//     }

//     /* PUBLIC API */
//     window.HaprovenLoader = {

//         version: "2.0",

//         config: CONFIG,

//         init,

//         load: loadComponent,

//         reload,

//         loadCSS,

//         loadJS,

//         report() {
//             return {
//                 version: "2.0",
//                 components: document.querySelectorAll(
//                     "[section-data]"
//                 ).length,
//                 loaded: document.querySelectorAll(
//                     '[section-data][data-loaded="true"]'
//                 ).length,
//                 css: cssLoaded.size,
//                 javascript: jsLoaded.size
//             };
//         }

//     };

//     /* AUTO START */
//     async function start() {

//         await init();

//         emit("websiteLoaded", {
//             components: document.querySelectorAll(
//                 '[section-data][data-loaded="true"]'
//             )
//         });

//         log("Loader initialized", window.HaprovenLoader.report());

//     }

//     if (document.readyState === "loading") {

//         document.addEventListener(
//             "DOMContentLoaded",
//             start,
//             { once: true }
//         );

//     } else {

//         start();

//     }

// })();
