// ==UserScript==
// @name         GPT Link Cleaner
// @namespace    local.chatgpt.link-cleaner
// @version      1.1.3
// @description  Removes UTM parameters from ChatGPT links and copied URLs, and suppresses external referrers.
// @match        https://chatgpt.com/*
// @match        https://chat.openai.com/*
// @grant        none
// @sandbox      raw
// @run-at       document-start
// @noframes
// ==/UserScript==

(function () {
    "use strict";

    const chatGPTHosts = new Set(["chatgpt.com", "chat.openai.com"]);
    if (window.top !== window || location.protocol !== "https:" || !chatGPTHosts.has(location.hostname)) return;

    const linkSelector = "a[href], area[href]";
    const linkLabelAttributes = ["title", "aria-description", "aria-label"];
    const textTypes = ["text/plain", "text/html", "text/uri-list"];
    const previewLinks = new WeakSet();

    function isUtmParameter(parameter) {
        const name = parameter.split("=", 1)[0];
        try {
            return /^utm_/i.test(decodeURIComponent(name));
        } catch {
            return /^utm_/i.test(name);
        }
    }

    function stripUtm(url) {
        const hashIndex = url.indexOf("#");
        const end = hashIndex === -1 ? url.length : hashIndex;
        const queryIndex = url.indexOf("?");
        if (queryIndex === -1 || queryIndex >= end) return url;

        // Keep the original encoding, order, and duplicates of the remaining parameters.
        const query = url.slice(queryIndex + 1, end);
        const cleaned = query.split("&").filter((parameter) => !isUtmParameter(parameter)).join("&");
        if (cleaned === query) return url;
        return url.slice(0, queryIndex) + (cleaned ? `?${cleaned}` : "") + url.slice(end);
    }

    function cleanLink(link, suppressReferrer = false) {
        const href = link.getAttribute("href");
        let url;
        try {
            url = new URL(href, document.baseURI);
        } catch {
            return false;
        }
        if (url.protocol !== "http:" && url.protocol !== "https:") return false;

        const cleaned = stripUtm(href);
        if (cleaned !== href) {
            // An empty or fragment-only href would inherit the current page's query.
            const destination = /^(?:\s*$|\s*#)/.test(cleaned) ? stripUtm(url.href) : cleaned;
            link.setAttribute("href", destination);
        }

        if (suppressReferrer && !chatGPTHosts.has(url.hostname)) {
            const rel = link.getAttribute("rel") || "";
            if (!/(?:^|\s)noreferrer(?:\s|$)/i.test(rel)) {
                link.setAttribute("rel", rel ? `${rel} noreferrer` : "noreferrer");
            }
        }
        return cleaned !== href;
    }

    function cleanLinksIn(node) {
        if (node.nodeType !== Node.ELEMENT_NODE) return;
        if (node.matches(linkSelector)) cleanPageLink(node);
        for (const link of node.querySelectorAll(linkSelector)) cleanPageLink(link);
    }

    function cleanPageLink(link) {
        cleanLink(link, true);
        if (link.textContent.includes("?")) cleanTextNodes(link);

        for (const attribute of linkLabelAttributes) {
            const label = link.getAttribute(attribute);
            if (!label) continue;
            const cleaned = cleanText(label);
            if (cleaned === label) continue;
            link.setAttribute(attribute, cleaned);
            if (cleaned === link.href) previewLinks.add(link);
            updatePreviewLabel(link, label, cleaned);
        }
    }

    function updatePreviewLabel(link, originalUrl, cleanedUrl) {
        if (!/^https?:\/\/\S+$/i.test(originalUrl)) return;
        const textNodes = document.createTreeWalker(link, NodeFilter.SHOW_TEXT);
        while (textNodes.nextNode()) {
            const node = textNodes.currentNode;
            const preview = node.data.match(/^(https?:\/\/\S+?)(\.{3}|…)$/i);
            if (!preview || !originalUrl.startsWith(preview[1])) continue;

            const limit = preview[1].length;
            node.data = cleanedUrl.length <= limit ? cleanedUrl : cleanedUrl.slice(0, limit) + preview[2];
        }
    }

    const observer = new MutationObserver((mutations) => {
        for (const mutation of mutations) {
            if (mutation.type === "attributes" && mutation.target.matches(linkSelector)) {
                cleanPageLink(mutation.target);
            }
            if (mutation.type !== "attributes") {
                const element = mutation.target.nodeType === Node.TEXT_NODE ? mutation.target.parentElement : mutation.target;
                const link = element?.closest?.(linkSelector);
                if (link) cleanPageLink(link);
            }
            for (const node of mutation.addedNodes) cleanLinksIn(node);
        }
    });
    observer.observe(document, {
        subtree: true,
        childList: true,
        characterData: true,
        attributes: true,
        attributeFilter: ["href", "rel", ...linkLabelAttributes],
    });
    if (document.documentElement) cleanLinksIn(document.documentElement);

    function cleanEventLink(event) {
        const link = event.target.closest?.(linkSelector);
        if (link) cleanPageLink(link);
    }

    for (const type of ["pointerdown", "click", "auxclick", "contextmenu"]) {
        window.addEventListener(type, cleanEventLink, true);
    }
    window.addEventListener("click", cleanEventLink);
    window.addEventListener("auxclick", cleanEventLink);

    window.addEventListener("click", (event) => {
        const button = event.target.closest?.("button");
        const dialog = button?.closest('dialog, [role="dialog"]');
        if (!dialog || !navigator.clipboard?.writeText || dialog.querySelectorAll("button").length !== 1) return;

        const link = [...dialog.querySelectorAll("a[href]")].find((anchor) => previewLinks.has(anchor));
        if (!link) return;

        // ChatGPT's preview button copies its original URL, independent of the displayed link.
        event.preventDefault();
        event.stopImmediatePropagation();
        navigator.clipboard.writeText(link.href).catch((error) => {
            console.warn("GPT Link Cleaner could not copy the preview URL.", error);
        });
    }, true);

    // Page code can click a temporary anchor before the observer has a chance to run.
    const clickAnchor = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
        if (this.hasAttribute("href")) cleanPageLink(this);
        return clickAnchor.call(this);
    };

    // A ChatGPT click handler can open a URL independently of the cleaned DOM link.
    const openWindow = window.open;
    window.open = function (url, target, features) {
        const href = url instanceof URL ? url.href : url;
        if (typeof href === "string" && href.includes("?")) {
            const destination = URL.parse(href, document.baseURI);
            if (destination && (destination.protocol === "https:" || destination.protocol === "http:") &&
                !chatGPTHosts.has(destination.hostname)) {
                const cleaned = stripUtm(destination.href);
                if (cleaned !== destination.href) {
                    return openWindow.call(this, cleaned, target, features ? `${features},noreferrer` : "noreferrer");
                }
            }
        }
        return openWindow.apply(this, arguments);
    };

    function cleanText(text) {
        return text.replace(/\bhttps?:\/\/[^\s<>"`]+/gi, (match) => {
            if (!match.includes("?")) return match;

            // Keep sentence punctuation and closing Markdown delimiters outside the URL.
            let url = match;
            while (true) {
                const last = url.at(-1);
                const opening = { ")": "(", "]": "[", "}": "{" }[last];
                const isUnmatched = opening && url.split(last).length > url.split(opening).length;
                if (!isUnmatched && !/[.,;:!?']/.test(last)) break;
                url = url.slice(0, -1);
            }
            const cleaned = stripUtm(url);
            return cleaned === url ? match : cleaned + match.slice(url.length);
        });
    }

    function cleanTextNodes(root) {
        let changed = false;
        const textNodes = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        while (textNodes.nextNode()) {
            const node = textNodes.currentNode;
            if (node.parentElement?.closest("script, style")) continue;
            const cleaned = cleanText(node.data);
            if (cleaned === node.data) continue;
            node.data = cleaned;
            changed = true;
        }
        return changed;
    }

    function cleanFragment(fragment) {
        let changed = cleanTextNodes(fragment);
        for (const link of fragment.querySelectorAll(linkSelector)) {
            if (cleanLink(link)) changed = true;
        }
        return changed;
    }

    function cleanClipboardData(type, value) {
        if (type === "text/uri-list") {
            return value.replace(/^https?:\/\/[^\r\n]+/gim, stripUtm);
        }
        if (type !== "text/html") return cleanText(value);

        const template = document.createElement("template");
        try {
            template.innerHTML = value;
        } catch {
            // Keep the HTML payload if the page's Trusted Types policy blocks parsing it.
            return value;
        }
        return cleanFragment(template.content) ? template.innerHTML : value;
    }

    window.addEventListener("copy", (event) => {
        const data = event.clipboardData;
        if (!data) return;

        if (event.defaultPrevented || data.types.length) {
            for (const type of textTypes) {
                const value = data.getData(type);
                if (!value) continue;
                const cleaned = cleanClipboardData(type, value);
                if (cleaned !== value) {
                    data.setData(type, cleaned);
                    event.preventDefault();
                }
            }
            return;
        }

        const field = event.target;
        if (typeof field.selectionStart === "number") {
            const selected = field.value.slice(field.selectionStart, field.selectionEnd);
            const cleaned = cleanText(selected);
            if (cleaned === selected) return;
            data.setData("text/plain", cleaned);
            event.preventDefault();
            return;
        }

        const selection = document.getSelection();
        if (!selection || selection.isCollapsed) return;
        const selected = selection.toString();
        const cleaned = cleanText(selected);
        const template = document.createElement("template");
        for (let index = 0; index < selection.rangeCount; index += 1) {
            template.content.append(selection.getRangeAt(index).cloneContents());
        }
        const htmlChanged = cleanFragment(template.content);
        if (cleaned === selected && !htmlChanged) return;

        data.setData("text/plain", cleaned);
        data.setData("text/html", template.innerHTML);
        event.preventDefault();
    });

    // ChatGPT's Copy buttons can write directly without dispatching a copy event.
    const clipboard = navigator.clipboard;
    if (clipboard?.writeText) {
        const writeText = clipboard.writeText.bind(clipboard);
        clipboard.writeText = (value) => writeText(typeof value === "string" ? cleanText(value) : value);
    }
    if (clipboard?.write && typeof ClipboardItem === "function") {
        const write = clipboard.write.bind(clipboard);
        clipboard.write = (items) => write(Array.from(items, (item) => {
            if (!item.types.some((type) => textTypes.includes(type))) return item;

            const content = item.types.map((type) => [type, item.getType(type).then(async (blob) => {
                if (!textTypes.includes(type)) return blob;
                const value = await blob.text();
                const cleaned = cleanClipboardData(type, value);
                return cleaned === value ? blob : new Blob([cleaned], { type });
            })]);
            return new ClipboardItem(Object.fromEntries(content), { presentationStyle: item.presentationStyle });
        }));
    }
})();
