






    /* ============================================================
       HAPROVEN ASIDE SYSTEM — V2.2
       MAIN ASIDE + PAGE SIDEBAR
       Single Script • Dynamic Loader Compatible

       ORDER:
       01. Page-specific navigation (page-sidebar.json)
       02. Main navigation (side-link.json)
    ============================================================ */

    (() => {
        "use strict";

        /* ========================================================
           01. PREVENT DUPLICATE INITIALIZATION
        ======================================================== */

        if (window.HaprovenAside?.version === "2.2") {
            window.HaprovenAside.init();
            window.HaprovenPageSidebar?.init();
            return;
        }

        /* ========================================================
           02. MAIN ASIDE CONFIGURATION
        ======================================================== */

        const CONFIG = {
            sources: {
                navigation: [
                    "/assets/json/side-link.json"
                ],
                pageSidebar: [
                    "/assets/json/page-sidebar.json"
                ],
                hub: [
                    "/external/json/hub-menu.json"
                ]
            },

            selectors: {
                aside: "#aside",
                liveText: "#live-text",
                currentPage: "#liv-open-page",
                navigation: "#laptop-sidebar",
                social: "#aside .haproven-sosal-links"
            },

            maxMenuDepth: 8,
            debug: true
        };

        const state = {
            aside: null,
            controller: null,
            renderVersion: 0,

            data: {
                navigation: null,
                pageSidebar: null,
                hub: null
            },

            requests: {
                navigation: null,
                pageSidebar: null,
                hub: null
            },

            requestVersions: {
                navigation: 0,
                pageSidebar: 0,
                hub: 0
            }
        };

        /* ========================================================
           03. COMMON HELPERS
        ======================================================== */

        function log(feature, message, error = null) {
            if (!CONFIG.debug) return;

            const prefix = "[Haproven Aside / " + feature + "]";

            if (error) {
                console.error(prefix, message, error);
            } else {
                console.info(prefix, message);
            }
        }

        function find(selector, root = document) {
            return root?.querySelector?.(selector) || null;
        }

        function findAll(selector, root = document) {
            return Array.from(
                root?.querySelectorAll?.(selector) || []
            );
        }

        function cleanText(value, fallback = "") {
            if (typeof value !== "string") return fallback;
            return value.trim() || fallback;
        }

        function safeURL(value) {
            if (typeof value !== "string" || !value.trim()) {
                return null;
            }

            if (value.trim() === "#") return "#";

            try {
                const url = new URL(value.trim(), location.href);

                if (!["http:", "https:"].includes(url.protocol)) {
                    return null;
                }

                return url.href;
            } catch {
                return null;
            }
        }

        function setLink(anchor, value) {
            const url = safeURL(value);

            if (!url) return false;

            anchor.href = url;

            if (url !== "#") {
                const target = new URL(url);

                if (target.origin !== location.origin) {
                    anchor.target = "_blank";
                    anchor.rel = "noopener noreferrer";
                }
            }

            return true;
        }

        function createIcon(name, fallback = "fa-solid fa-link") {
            const element = document.createElement("i");
            const value = cleanText(name, fallback);

            if (value.includes(" ") || value.startsWith("ri-")) {
                element.className = value;
            } else if (value.startsWith("fa-")) {
                element.className = "fa-solid " + value;
            } else {
                element.className = value;
            }

            element.setAttribute("aria-hidden", "true");
            return element;
        }

        function normalizePath(path) {
            let result = String(path || "/")
                .split("?")[0]
                .split("#")[0]
                .replace(/\/index\.html$/i, "/")
                .replace(/\/+/g, "/");

            if (!result.startsWith("/")) {
                result = "/" + result;
            }

            if (result.length > 1) {
                result = result.replace(/\/+$/, "");
            }

            return result || "/";
        }

        function isActiveURL(value) {
            const href = safeURL(value);

            if (!href || href === "#") return false;

            try {
                const url = new URL(href);

                if (url.origin !== location.origin) return false;

                if (
                    normalizePath(url.pathname) !==
                    normalizePath(location.pathname)
                ) {
                    return false;
                }

                return !url.hash || url.hash === location.hash;
            } catch {
                return false;
            }
        }

        /* ========================================================
           04. CENTRAL JSON FETCHER
        ======================================================== */

        async function fetchJSON(sources, validator) {
            let lastError = null;

            for (const source of sources) {
                try {
                    const response = await fetch(source, {
                        cache: "no-cache",
                        headers: {
                            Accept: "application/json"
                        }
                    });

                    if (!response.ok) {
                        throw new Error("HTTP " + response.status);
                    }

                    const data = await response.json();

                    if (!validator(data)) {
                        throw new Error("Invalid JSON structure");
                    }

                    return data;

                } catch (error) {
                    lastError = error;
                    log("JSON", "Unable to load " + source, error);
                }
            }

            throw lastError || new Error("No valid JSON source");
        }

        function getData(type, force = false) {
            const sources = CONFIG.sources[type];

            if (!sources) {
                return Promise.reject(
                    new Error("Unknown data source: " + type)
                );
            }

            if (!force && state.data[type]) {
                return Promise.resolve(state.data[type]);
            }

            if (!force && state.requests[type]) {
                return state.requests[type];
            }

            const validators = {
                navigation: data =>
                    Array.isArray(data?.navigation_system),

                pageSidebar: data =>
                    data !== null &&
                    typeof data === "object" &&
                    !Array.isArray(data),

                hub: data =>
                    data !== null &&
                    typeof data === "object" &&
                    !Array.isArray(data) &&
                    (
                        Array.isArray(data.social_links) ||
                        typeof data.liveText === "string" ||
                        Array.isArray(data["hub-menu"])
                    )
            };

            const version = ++state.requestVersions[type];

            const request = fetchJSON(
                sources,
                validators[type]
            ).then(data => {
                if (state.requestVersions[type] === version) {
                    state.data[type] = data;
                }

                return data;

            }).finally(() => {
                if (state.requests[type] === request) {
                    state.requests[type] = null;
                }
            });

            state.requests[type] = request;

            return request;
        }

        /* ========================================================
           05. MAIN ASIDE — LIVE STATUS
        ======================================================== */

        async function loadLiveText() {
            const element = find(CONFIG.selectors.liveText);
            if (!element) return;

            try {
                const data = await getData("hub");

                if (!element.isConnected) return;

                if (
                    typeof data.liveText === "string" &&
                    data.liveText.trim()
                ) {
                    element.textContent = data.liveText.trim();
                    return;
                }

                if (
                    data.liveText &&
                    typeof data.liveText === "object"
                ) {
                    const value = cleanText(
                        data.liveText.text ||
                        data.liveText.message ||
                        data.liveText.status
                    );

                    if (value) element.textContent = value;
                }

            } catch (error) {
                log("Live Status", "Existing HTML retained", error);
            }
        }

        /* ========================================================
           06. CURRENT PAGE DETECTION
        ======================================================== */

        function getCurrentPageInfo() {
            const activeLink = find(
                "#laptop-sidebar a.active:not(.submenu-toggle), " +
                "#header-links a.active:not(.dropdown-toggle), " +
                "#mobile-sidebar a.active:not(.dropdown-toggle)"
            );

            if (activeLink) {
                const span = find("span", activeLink);

                const name = cleanText(
                    span?.textContent || activeLink.textContent
                );

                if (name) {
                    const pageIcon = find("i", activeLink);

                    return {
                        name,
                        icon: pageIcon?.className ||
                            "fa-solid fa-file-lines",
                        source: "navigation"
                    };
                }
            }

            const heading = find("main h1, .main h1");

            if (heading) {
                const name = cleanText(heading.textContent);

                if (name) {
                    return {
                        name,
                        icon: "fa-solid fa-file-lines",
                        source: "heading"
                    };
                }
            }

            const title = cleanText(
                document.title.split("|")[0].split("—")[0]
            );

            if (title) {
                return {
                    name: title,
                    icon: "fa-solid fa-file-lines",
                    source: "document-title"
                };
            }

            const path = normalizePath(location.pathname);

            if (path === "/") {
                return {
                    name: "Home",
                    icon: "fa-solid fa-house",
                    source: "url"
                };
            }

            const segment = path.split("/").filter(Boolean).pop();

            let name = "Current Page";

            if (segment) {
                try {
                    name = decodeURIComponent(segment)
                        .replace(/[-_]+/g, " ")
                        .replace(/\b\w/g, letter => letter.toUpperCase());
                } catch {
                    name = segment;
                }
            }

            return {
                name,
                icon: "fa-solid fa-file-lines",
                source: "url"
            };
        }

        function loadCurrentPage() {
            const container = find(CONFIG.selectors.currentPage);
            if (!container) return;

            const page = getCurrentPageInfo();
            if (!page.name) return;

            const pageIcon = createIcon(
                page.icon,
                "fa-solid fa-file-lines"
            );

            const label = document.createElement("span");
            label.className = "current-page-name";
            label.textContent = page.name;

            container.replaceChildren(pageIcon, label);
            container.title = "Current Page: " + page.name;
            container.dataset.pageSource = page.source;
        }

        /* ========================================================
           07. NAVIGATION ITEM CREATOR
        ======================================================== */

        function createNavLink(item, hasChildren = false) {
            if (!item || typeof item !== "object") return null;

            const anchor = document.createElement("a");

            const href =
                item.url ||
                item.href ||
                (hasChildren ? "#" : null);

            if (!setLink(anchor, href)) return null;

            if (item.icon) {
                anchor.appendChild(createIcon(item.icon));
            }

            const label = document.createElement("span");

            label.textContent =
                item.name ||
                item.title ||
                item.label ||
                "Untitled";

            anchor.appendChild(label);

            if (isActiveURL(href)) {
                anchor.classList.add("active");
                anchor.setAttribute("aria-current", "page");
            }

            return anchor;
        }

        function createNavItem(item, depth = 0) {
            if (!item || typeof item !== "object") return null;
            if (depth >= CONFIG.maxMenuDepth) return null;

            const children =
                Array.isArray(item.dropdown_items)
                    ? item.dropdown_items
                    : Array.isArray(item.children)
                        ? item.children
                        : Array.isArray(item.items)
                            ? item.items
                            : [];

            const hasChildren = children.length > 0;

            const li = document.createElement("li");
            li.className = "nav-item";

            const anchor = createNavLink(item, hasChildren);
            if (!anchor) return null;

            li.appendChild(anchor);

            if (hasChildren) {
                const submenu = document.createElement("ul");
                submenu.className = "submenu";

                children.forEach(child => {
                    const childElement = createNavItem(
                        child,
                        depth + 1
                    );

                    if (childElement) {
                        submenu.appendChild(childElement);
                    }
                });

                if (submenu.children.length) {
                    li.classList.add("has-submenu");

                    anchor.classList.add("submenu-toggle");
                    anchor.setAttribute("aria-expanded", "false");

                    anchor.appendChild(
                        createIcon("fa-solid fa-chevron-down")
                    );

                    li.appendChild(submenu);

                    if (submenu.querySelector("a.active")) {
                        li.classList.add("active-parent", "open");
                        anchor.setAttribute("aria-expanded", "true");
                    }
                }
            }

            return li;
        }

        /* ========================================================
           08. MAIN NAVIGATION
        ======================================================== */

        function buildMainNavigation(data) {
            const fragment = document.createDocumentFragment();

            if (!Array.isArray(data?.navigation_system)) {
                return fragment;
            }

            data.navigation_system.forEach(category => {
                const items = Array.isArray(category?.items)
                    ? category.items
                    : [];

                items.forEach(item => {
                    const placements = Array.isArray(item.placements)
                        ? item.placements
                        : [];

                    if (!placements.includes("sidebar_laptop")) return;

                    const element = createNavItem(item);

                    if (element) fragment.appendChild(element);
                });
            });

            return fragment;
        }

        /* ========================================================
           09. PAGE-SPECIFIC NAVIGATION DATA
        ======================================================== */

        function extractItems(value) {
            if (Array.isArray(value)) return value;

            if (!value || typeof value !== "object") return [];

            if (Array.isArray(value.items)) return value.items;
            if (Array.isArray(value.links)) return value.links;
            if (Array.isArray(value.navigation)) return value.navigation;

            return [];
        }

        function getPageSpecificItems(data) {
            if (!data || typeof data !== "object") return [];

            const current = normalizePath(location.pathname);

            const pages =
                data.pages ||
                data.routes ||
                data.paths ||
                {};

            let match = null;
            let longest = -1;

            if (pages && typeof pages === "object") {
                Object.entries(pages).forEach(([path, value]) => {
                    const target = normalizePath(path);

                    const matches =
                        current === target ||
                        (
                            target !== "/" &&
                            current.startsWith(target + "/")
                        );

                    if (matches && target.length > longest) {
                        match = value;
                        longest = target.length;
                    }
                });
            }

            const defaults = extractItems(
                data.default ||
                data.default_navigation ||
                data.global
            );

            return [
                ...defaults,
                ...extractItems(match)
            ];
        }

        function buildPageNavigation(data) {
            const fragment = document.createDocumentFragment();

            getPageSpecificItems(data).forEach(item => {
                const element = createNavItem(item);

                if (element) fragment.appendChild(element);
            });

            return fragment;
        }

        /* ========================================================
           10. RENDER MAIN SIDEBAR
           PAGE LINKS FIRST, MAIN LINKS AFTER
        ======================================================== */

        async function loadSidebarNavigation() {
            const container = find(CONFIG.selectors.navigation);
            if (!container) return;

            const version = ++state.renderVersion;

            try {
                const [pageData, mainData] = await Promise.all([
                    getData("pageSidebar"),
                    getData("navigation")
                ]);

                // FIRST: Current page related links
                const pageFragment = buildPageNavigation(pageData);

                // SECOND: General website navigation
                const mainFragment = buildMainNavigation(mainData);

                // Combine in correct order
                const fragment = document.createDocumentFragment();

                fragment.appendChild(pageFragment);
                fragment.appendChild(mainFragment);

                if (version !== state.renderVersion) return;

                if (
                    !container.isConnected ||
                    container !== find(CONFIG.selectors.navigation)
                ) return;

                if (fragment.childNodes.length) {
                    container.replaceChildren(fragment);

                    refreshActiveNavigation();
                    loadCurrentPage();
                }

            } catch (error) {
                log(
                    "Sidebar Navigation",
                    "Keeping existing HTML",
                    error
                );
            }
        }

        /* ========================================================
           11. SOCIAL MEDIA ICONS
        ======================================================== */

        async function loadSocialLinks() {
            const containers = findAll(CONFIG.selectors.social);
            if (!containers.length) return;

            try {
                const data = await getData("hub");

                if (!Array.isArray(data.social_links)) return;

                containers.forEach(container => {
                    const fragment = document.createDocumentFragment();

                    const isList =
                        container.tagName.toLowerCase() === "ul";

                    data.social_links.forEach(item => {
                        if (
                            !item ||
                            item.is_active === false ||
                            !item.platform ||
                            !item.url ||
                            !item.icon
                        ) return;

                        const href = safeURL(item.url);
                        if (!href || href === "#") return;

                        const anchor = document.createElement("a");

                        anchor.href = href;
                        anchor.target = "_blank";
                        anchor.rel = "noopener noreferrer";
                        anchor.className = "social-link-item";
                        anchor.title = item.platform;
                        anchor.setAttribute("aria-label", item.platform);

                        const socialIcon = createIcon(item.icon);

                        if (item.color) {
                            socialIcon.style.color = item.color;

                            anchor.style.setProperty(
                                "--icon-color",
                                item.color
                            );
                        }

                        anchor.appendChild(socialIcon);

                        if (isList) {
                            const li = document.createElement("li");
                            li.appendChild(anchor);
                            fragment.appendChild(li);
                        } else {
                            fragment.appendChild(anchor);
                        }
                    });

                    if (fragment.childNodes.length) {
                        container.replaceChildren(fragment);
                    }
                });

            } catch (error) {
                log("Social Icons", "Keeping existing HTML", error);
            }
        }

        /* ========================================================
           12. ACTIVE NAVIGATION
        ======================================================== */

        function refreshActiveNavigation() {
            const container = find(CONFIG.selectors.navigation);
            if (!container) return;

            findAll("a[href]", container).forEach(anchor => {
                const active = isActiveURL(
                    anchor.getAttribute("href")
                );

                anchor.classList.toggle("active", active);

                if (active) {
                    anchor.setAttribute("aria-current", "page");
                } else {
                    anchor.removeAttribute("aria-current");
                }
            });

            findAll(".has-submenu", container).forEach(item => {
                const hasActive = Boolean(
                    item.querySelector("a.active")
                );

                item.classList.toggle("active-parent", hasActive);
                item.classList.toggle("open", hasActive);

                const toggle = item.querySelector(
                    ":scope > .submenu-toggle"
                );

                toggle?.setAttribute(
                    "aria-expanded",
                    String(hasActive)
                );
            });
        }

        /* ========================================================
           13. MAIN ASIDE EVENTS
        ======================================================== */

        function bindAsideEvents(aside) {
            state.controller?.abort();

            const controller = new AbortController();
            state.controller = controller;

            aside.addEventListener("click", event => {
                const toggle = event.target.closest(".submenu-toggle");

                if (!toggle || !aside.contains(toggle)) return;

                const item = toggle.closest(".has-submenu");
                if (!item) return;

                const submenu = item.querySelector(
                    ":scope > .submenu"
                );

                if (!submenu) return;

                event.preventDefault();

                const open = !item.classList.contains("open");

                item.classList.toggle("open", open);

                toggle.setAttribute(
                    "aria-expanded",
                    String(open)
                );

            }, {
                signal: controller.signal
            });
        }

        /* ========================================================
           14. INITIALIZE MAIN ASIDE
        ======================================================== */

        function initAside() {
            const aside = find(CONFIG.selectors.aside);
            if (!aside) return false;

            if (state.aside !== aside) {
                state.aside = aside;
                bindAsideEvents(aside);
            }

            loadLiveText();
            loadCurrentPage();
            loadSidebarNavigation();
            loadSocialLinks();

            return true;
        }

        /* ========================================================
           15. MAIN ASIDE RELOAD
        ======================================================== */

        async function reloadAside(type = "all") {
            const validTypes = [
                "all",
                "navigation",
                "pageSidebar",
                "hub"
            ];

            if (!validTypes.includes(type)) {
                log("Reload", "Unknown type: " + type);
                return [];
            }

            const types = type === "all"
                ? ["navigation", "pageSidebar", "hub"]
                : [type];

            types.forEach(name => {
                state.data[name] = null;
                state.requests[name] = null;
            });

            const results = await Promise.allSettled(
                types.map(name => getData(name, true))
            );

            if (
                type === "all" ||
                type === "navigation" ||
                type === "pageSidebar"
            ) {
                await loadSidebarNavigation();
            }

            if (type === "all" || type === "hub") {
                await Promise.allSettled([
                    loadLiveText(),
                    loadSocialLinks()
                ]);
            }

            loadCurrentPage();

            return results;
        }

        /* ========================================================
           16. MAIN ASIDE REPORT
        ======================================================== */

        function reportAside() {
            return {
                version: "2.2",
                asideFound: Boolean(find(CONFIG.selectors.aside)),
                currentURL: location.href,

                loaded: {
                    navigation: Boolean(state.data.navigation),
                    pageSidebar: Boolean(state.data.pageSidebar),
                    hub: Boolean(state.data.hub)
                },

                elements: {
                    liveText: Boolean(find(CONFIG.selectors.liveText)),
                    currentPage: Boolean(find(CONFIG.selectors.currentPage)),
                    navigation: Boolean(find(CONFIG.selectors.navigation)),
                    social: Boolean(find(CONFIG.selectors.social))
                },

                currentPage: getCurrentPageInfo()
            };
        }

        /* ========================================================
           17. PAGE SIDEBAR CONFIGURATION
        ======================================================== */

        const PAGE_CFG = {
            navId: "page_sidebar_laptop",
            listId: "page-laptop-sidebar",
            jsonURL: "/assets/json/page-sidebar.json",
            cacheKey: "haproven_page_sidebar_v3",
            maxDepth: 8
        };

        const pageState = {
            currentList: null,
            currentNav: null,
            savedData: null,
            observer: null,
            loading: false,
            controller: null
        };

        /* ========================================================
           18. PAGE SIDEBAR DATA HELPERS
        ======================================================== */

        function pageExtractItems(value) {
            if (Array.isArray(value)) return value;

            if (!value || typeof value !== "object") return [];

            for (const key of ["navigation", "items", "links"]) {
                if (Array.isArray(value[key])) return value[key];
            }

            return [];
        }

        function pageGetItems(data) {
            if (!data || typeof data !== "object") return [];

            const defaults = pageExtractItems(
                data.default ||
                data.default_navigation ||
                data.global
            );

            const pages =
                data.pages ||
                data.routes ||
                data.paths ||
                {};

            const current = normalizePath(location.pathname);

            let matched = null;
            let longest = -1;

            Object.entries(pages).forEach(([path, value]) => {
                const target = normalizePath(path);

                const matches =
                    current === target ||
                    (
                        target !== "/" &&
                        current.startsWith(target + "/")
                    );

                if (matches && target.length > longest) {
                    matched = value;
                    longest = target.length;
                }
            });

            return [
                ...defaults,
                ...pageExtractItems(matched)
            ];
        }

        function pageIsActive(href) {
            if (!href || href === "#") return false;

            try {
                const target = new URL(href, location.href);

                if (target.origin !== location.origin) return false;

                if (
                    normalizePath(target.pathname) !==
                    normalizePath(location.pathname)
                ) return false;

                if (target.search && target.search !== location.search) {
                    return false;
                }

                if (target.hash) {
                    return target.hash === location.hash;
                }

                return true;

            } catch {
                return false;
            }
        }

        function pageMakeIcon(value) {
            return createIcon(value || "fa-solid fa-link");
        }

        /* ========================================================
           19. PAGE SIDEBAR ITEM CREATOR
        ======================================================== */

        function pageCreateItem(item, depth = 0) {
            if (
                !item ||
                typeof item !== "object" ||
                depth >= PAGE_CFG.maxDepth
            ) {
                return null;
            }

            const children =
                Array.isArray(item.children)
                    ? item.children
                    : Array.isArray(item.items)
                        ? item.items
                        : Array.isArray(item.dropdown_items)
                            ? item.dropdown_items
                            : [];

            const hasChildren = children.length > 0;

            const li = document.createElement("li");
            li.className = "page-nav-item";

            const link = document.createElement("a");

            const rawHref = item.href || item.url || "#";
            const href = safeURL(rawHref);

            if (href) {
                link.href = href;
            } else {
                link.removeAttribute("href");
            }

            link.appendChild(pageMakeIcon(item.icon));

            const title = document.createElement("span");

            title.textContent =
                item.title ||
                item.name ||
                item.label ||
                "Untitled";

            link.appendChild(title);

            if (item.disabled === true) {
                link.removeAttribute("href");
                link.classList.add("page-link-disabled");
                link.setAttribute("aria-disabled", "true");

            } else if (pageIsActive(href)) {
                link.classList.add("active");
                link.setAttribute("aria-current", "page");
                li.classList.add("page-item-active");
            }

            if (href && href !== "#") {
                const url = new URL(href);

                if (url.origin !== location.origin) {
                    link.target = "_blank";
                    link.rel = "noopener noreferrer";
                }
            }

            li.appendChild(link);

            if (hasChildren) {
                const submenu = document.createElement("ul");
                submenu.className = "page-submenu";

                children.forEach(child => {
                    const childItem = pageCreateItem(
                        child,
                        depth + 1
                    );

                    if (childItem) submenu.appendChild(childItem);
                });

                if (submenu.children.length) {
                    li.classList.add("page-has-submenu");

                    if (submenu.querySelector(".page-item-active")) {
                        li.classList.add(
                            "page-item-active",
                            "page-submenu-open"
                        );
                    }

                    if (href === "#" && item.disabled !== true) {
                        link.classList.add("page-submenu-toggle");

                        link.setAttribute(
                            "aria-expanded",
                            String(
                                li.classList.contains("page-submenu-open")
                            )
                        );
                    }

                    li.appendChild(submenu);
                }
            }

            return li;
        }

        /* ========================================================
           20. PAGE SIDEBAR MESSAGE
        ======================================================== */

        function pageShowMessage(message, isLoading = false) {
            const list = pageState.currentList;

            if (!list?.isConnected) return;

            const li = document.createElement("li");

            li.className = isLoading
                ? "page-sidebar-loading"
                : "page-sidebar-error";

            if (isLoading) {
                li.appendChild(
                    pageMakeIcon("fas fa-spinner fa-spin")
                );
            }

            const span = document.createElement("span");
            span.textContent = message;

            li.appendChild(span);
            list.replaceChildren(li);
        }

        /* ========================================================
           21. PAGE SIDEBAR RENDER
        ======================================================== */

        function pageRender(data) {
            const list = pageState.currentList;

            if (!list?.isConnected || !data) return;

            const items = pageGetItems(data);
            const fragment = document.createDocumentFragment();

            items.forEach(item => {
                const element = pageCreateItem(item);

                if (element) fragment.appendChild(element);
            });

            if (fragment.childNodes.length) {
                list.replaceChildren(fragment);
            } else {
                pageShowMessage("No navigation for this page.");
            }
        }

        /* ========================================================
           22. PAGE SIDEBAR CACHE
        ======================================================== */

        function pageReadCache() {
            try {
                const cached = JSON.parse(
                    localStorage.getItem(PAGE_CFG.cacheKey)
                );

                return cached?.data || null;

            } catch {
                return null;
            }
        }

        function pageSaveCache(data) {
            try {
                localStorage.setItem(
                    PAGE_CFG.cacheKey,
                    JSON.stringify({
                        data,
                        savedAt: Date.now()
                    })
                );
            } catch (error) {
                log("Page Sidebar", "Cache save unavailable", error);
            }
        }

        /* ========================================================
           23. PAGE SIDEBAR JSON LOADER
        ======================================================== */

        async function pageLoadJSON(force = false) {
            if (pageState.loading) return;

            pageState.loading = true;

            if (!force) {
                const cached = pageReadCache();

                if (cached) {
                    pageState.savedData = cached;
                    pageRender(cached);
                } else {
                    pageShowMessage("Loading...", true);
                }
            }

            try {
                const url = new URL(
                    PAGE_CFG.jsonURL,
                    location.origin
                );

                url.searchParams.set("_", Date.now().toString());

                const response = await fetch(url.href, {
                    cache: "no-store",
                    headers: {
                        Accept: "application/json"
                    }
                });

                if (!response.ok) {
                    throw new Error("HTTP " + response.status);
                }

                const data = await response.json();

                if (
                    !data ||
                    typeof data !== "object" ||
                    Array.isArray(data)
                ) {
                    throw new Error("Invalid JSON");
                }

                pageState.savedData = data;
                pageSaveCache(data);
                pageRender(data);

            } catch (error) {
                log("Page Sidebar", "JSON loading failed", error);

                if (!pageState.savedData) {
                    pageShowMessage(
                        "Navigation could not be loaded."
                    );
                }

            } finally {
                pageState.loading = false;
            }
        }

        /* ========================================================
           24. PAGE SIDEBAR SUBMENU EVENTS
        ======================================================== */

        function pageHandleClick(event) {
            const toggle = event.target.closest(
                ".page-submenu-toggle"
            );

            if (
                !toggle ||
                !pageState.currentNav?.contains(toggle)
            ) return;

            const item = toggle.closest(".page-has-submenu");
            if (!item) return;

            event.preventDefault();

            const open = !item.classList.contains(
                "page-submenu-open"
            );

            item.classList.toggle("page-submenu-open", open);

            toggle.setAttribute(
                "aria-expanded",
                String(open)
            );
        }

        /* ========================================================
           25. PAGE SIDEBAR INITIALIZE
        ======================================================== */

        function initPageSidebar() {
            const nav = document.getElementById(PAGE_CFG.navId);
            if (!nav) return false;

            const list = nav.querySelector("#" + PAGE_CFG.listId);
            if (!list) return false;

            if (
                pageState.currentNav === nav &&
                pageState.currentList === list
            ) {
                return true;
            }

            pageState.controller?.abort();

            pageState.controller = new AbortController();

            pageState.currentNav = nav;
            pageState.currentList = list;

            nav.addEventListener(
                "click",
                pageHandleClick,
                { signal: pageState.controller.signal }
            );

            if (pageState.savedData) {
                pageRender(pageState.savedData);
            }

            pageLoadJSON();

            return true;
        }

        /* ========================================================
           26. PAGE SIDEBAR OBSERVER
        ======================================================== */

        function startPageObserver() {
            initPageSidebar();

            if (pageState.observer) return;

            pageState.observer = new MutationObserver(() => {
                if (
                    !pageState.currentNav?.isConnected ||
                    !pageState.currentList?.isConnected
                ) {
                    initPageSidebar();
                }
            });

            pageState.observer.observe(document.documentElement, {
                childList: true,
                subtree: true
            });
        }

        /* ========================================================
           27. PAGE SIDEBAR RELOAD
        ======================================================== */

        async function reloadPageSidebar() {
            pageState.savedData = null;
            pageState.loading = false;
            pageLoadJSON(true);
        }

        /* ========================================================
           28. PUBLIC API — MAIN ASIDE
        ======================================================== */

        const API = {
            version: "2.2",
            config: CONFIG,

            init: initAside,
            reload: reloadAside,
            report: reportAside,

            liveText: loadLiveText,
            currentPage: loadCurrentPage,
            navigation: loadSidebarNavigation,
            social: loadSocialLinks,
            refreshActive: refreshActiveNavigation,

            getCurrentPageInfo
        };

        window.HaprovenAside = API;

        /* BACKWARD COMPATIBILITY */

        window.initAside = initAside;
        window.loadAsideNavigation = loadSidebarNavigation;
        window.loadAsideSocialLinks = loadSocialLinks;
        window.loadAsideLiveText = loadLiveText;
        window.loadCurrentPage = loadCurrentPage;

        /* ========================================================
           29. PUBLIC API — PAGE SIDEBAR
        ======================================================== */

        window.HaprovenPageSidebar = {
            version: "3.1",

            init: initPageSidebar,
            reload: reloadPageSidebar,
            render: pageRender,

            report() {
                return {
                    version: "3.1",
                    navFound: Boolean(
                        document.getElementById(PAGE_CFG.navId)
                    ),
                    listFound: Boolean(
                        document.getElementById(PAGE_CFG.listId)
                    ),
                    dataLoaded: Boolean(pageState.savedData),
                    loading: pageState.loading
                };
            }
        };

        /* ========================================================
           30. DYNAMIC COMPONENT LOADER EVENTS
        ======================================================== */

        window.addEventListener("sectionLoaded", event => {
            const name = event.detail?.name;

            if (name === "aside") {
                initAside();
                initPageSidebar();
                return;
            }

            if (name === "page-sidebar") {
                initPageSidebar();
                return;
            }

            if (
                name === "main" ||
                name === "content" ||
                name === "page" ||
                name === "header"
            ) {
                loadCurrentPage();
                refreshActiveNavigation();

                if (pageState.savedData) {
                    pageRender(pageState.savedData);
                }
            }

            initAside();
            initPageSidebar();
        });

        window.addEventListener("websiteLoaded", () => {
            initAside();
            initPageSidebar();
            loadCurrentPage();
        });

        /* ========================================================
           31. URL CHANGE EVENTS
        ======================================================== */

        function handlePageChange() {
            refreshActiveNavigation();
            loadCurrentPage();

            if (pageState.savedData) {
                pageRender(pageState.savedData);
            }

            loadSidebarNavigation();
        }

        window.addEventListener("hashchange", handlePageChange);
        window.addEventListener("popstate", handlePageChange);

        /* ========================================================
           32. START
        ======================================================== */

        function start() {
            initAside();
            startPageObserver();
        }

        if (document.readyState === "loading") {
            document.addEventListener(
                "DOMContentLoaded",
                start,
                { once: true }
            );
        } else {
            start();
        }

    })();









/* ============================================================
   HAPROVEN SOCIAL LINKS — V1.0
   JSON Based • Dynamic HTML Compatible

   JSON:
   https://raw.githubusercontent.com/codersusheel/haprobase/main/external/json/hub-menu.json

   HTML:
   .haproven-sosal-links
============================================================ */

(() => {
    "use strict";

    const CONFIG = {
        jsonURL:
            "https://raw.githubusercontent.com/codersusheel/haprobase/main/external/json/hub-menu.json",

        selector: ".haproven-sosal-links",

        debug: true
    };

    let request = null;

    function log(message, error = null) {
        if (!CONFIG.debug) return;

        if (error) {
            console.error("[Haproven Social]", message, error);
        } else {
            console.info("[Haproven Social]", message);
        }
    }

    function getContainers() {
        return Array.from(
            document.querySelectorAll(CONFIG.selector)
        );
    }

    function createSocialLink(item) {
        if (
            !item ||
            item.is_active === false ||
            !item.platform ||
            !item.url ||
            !item.icon
        ) {
            return null;
        }

        let url;

        try {
            url = new URL(item.url);

            if (!["http:", "https:"].includes(url.protocol)) {
                return null;
            }
        } catch {
            return null;
        }

        const li = document.createElement("li");

        const anchor = document.createElement("a");

        anchor.href = url.href;
        anchor.target = "_blank";
        anchor.rel = "noopener noreferrer";

        anchor.className = "social-link-item";
        anchor.title = item.platform;
        anchor.setAttribute("aria-label", item.platform);

        const icon = document.createElement("i");

        icon.className = item.icon;
        icon.setAttribute("aria-hidden", "true");

        anchor.appendChild(icon);
        li.appendChild(anchor);

        return li;
    }

    function renderSocialLinks(data) {
        if (!Array.isArray(data?.social_links)) {
            throw new Error("social_links array not found");
        }

        const containers = getContainers();

        if (!containers.length) {
            log("Social containers not found.");
            return;
        }

        const fragment = document.createDocumentFragment();

        data.social_links.forEach(item => {
            const element = createSocialLink(item);

            if (element) {
                fragment.appendChild(element);
            }
        });

        containers.forEach(container => {
            container.replaceChildren(fragment.cloneNode(true));
        });

        log("Social links loaded successfully.");
    }

    async function loadSocialLinks(force = false) {
        if (request && !force) {
            return request;
        }

        request = (async () => {
            try {
                const response = await fetch(CONFIG.jsonURL, {
                    cache: force ? "no-store" : "default",
                    headers: {
                        Accept: "application/json"
                    }
                });

                if (!response.ok) {
                    throw new Error("HTTP " + response.status);
                }

                const data = await response.json();

                renderSocialLinks(data);

                return data;

            } catch (error) {
                log("Unable to load social links.", error);
                return null;

            } finally {
                request = null;
            }
        })();

        return request;
    }

    const API = {
        version: "1.0",
        init: () => loadSocialLinks(),
        reload: () => loadSocialLinks(true)
    };

    window.HaprovenSocial = API;

    // Initial load
    function start() {
        loadSocialLinks();
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", start, {
            once: true
        });
    } else {
        start();
    }

    // Dynamic Component Loader support
    window.addEventListener("sectionLoaded", event => {
        if (event.detail?.name === "aside") {
            loadSocialLinks();
        }
    });

    window.addEventListener("websiteLoaded", () => {
        loadSocialLinks();
    });

})();



