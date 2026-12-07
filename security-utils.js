/**
 * security-utils.js — Shared Defense-in-Depth Security Utilities
 * Provides:
 *   1. Strict XSS HTML escaping (escapeHtml) & DOMParser allowlist sanitizer (sanitizeSafeHtml)
 *   2. URL & redirect validation (sanitizeSafeUrl, getSafeRedirect)
 *   3. Payload sanitization against control bytes & prototype pollution (sanitizePayload)
 *   4. PBKDF2-SHA512 salted key derivation (120,000 iterations) + constant-time verification
 *   5. Persistent login & API action rate limiting
 *   6. Production debug guard (APP_DEBUG = false)
 */
(function (window) {
    'use strict';

    // Turn off debug mode in production
    window.APP_DEBUG = false;

    const escapeMap = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
        '`': '&#96;'
    };

    /**
     * Escape plain text safely for HTML text and quoted attribute contexts.
     */
    function escapeHtml(value) {
        if (value === null || value === undefined) return '';
        return String(value).replace(/[&<>"'`]/g, ch => escapeMap[ch]);
    }

    /**
     * Validate a URL for img src / anchor href / iframe src safely.
     */
    function sanitizeSafeUrl(rawUrl, options) {
        const opts = options || {};
        const allowDataImage = opts.allowDataImage !== false;
        const allowRelative = opts.allowRelative !== false;
        if (typeof rawUrl !== 'string') return '';

        const trimmed = rawUrl.replace(/[\u0000-\u001F\u007F\s]+/g, '').trim();
        if (!trimmed) return '';

        // Strip leading control characters when checking protocol
        const lower = trimmed.toLowerCase();
        if (
            lower.startsWith('javascript:') ||
            lower.startsWith('vbscript:') ||
            lower.startsWith('data:text/') ||
            lower.startsWith('data:application/') ||
            lower.startsWith('data:image/svg')
        ) {
            return '';
        }

        if (allowDataImage && /^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=]+$/i.test(trimmed)) {
            return rawUrl.trim();
        }

        if (lower.startsWith('https://')) {
            return rawUrl.trim();
        }

        if (allowRelative && !lower.includes(':') && !trimmed.startsWith('//')) {
            return rawUrl.trim();
        }

        return '';
    }

    /**
     * Restrict post-login redirect targets to safe internal relative pages.
     */
    function getSafeRedirect(dest, defaultPage) {
        const fallback = defaultPage || 'index.html';
        if (!dest || typeof dest !== 'string') return fallback;
        const raw = dest.trim();
        if (!raw) return fallback;
        const lower = raw.toLowerCase();
        if (lower.includes('login.html')) return fallback;
        // Reject protocol schemes, protocol-relative URLs, backslashes, control chars
        if (
            raw.includes('://') ||
            raw.startsWith('//') ||
            raw.includes('\\') ||
            /[\u0000-\u001F\u007F]/.test(raw) ||
            /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(raw)
        ) {
            return fallback;
        }
        try {
            const parsed = new URL(raw, window.location.origin);
            if (parsed.origin !== window.location.origin) return fallback;
            // For file:// fallback where origin is 'null', ensure purely relative filename
            if (window.location.protocol === 'file:' && raw.startsWith('/')) return fallback;
        } catch (e) {
            return fallback;
        }
        return raw;
    }

    const ALLOWED_HTML_TAGS = new Set([
        'DIV', 'P', 'SPAN', 'B', 'STRONG', 'I', 'EM', 'U', 'S', 'STRIKE',
        'BR', 'HR', 'UL', 'OL', 'LI', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
        'TABLE', 'THEAD', 'TBODY', 'TFOOT', 'TR', 'TH', 'TD', 'CAPTION',
        'IMG', 'A', 'BLOCKQUOTE', 'PRE', 'CODE', 'SMALL', 'SUB', 'SUP', 'CENTER'
    ]);

    const BLOCKED_HTML_TAGS = new Set([
        'SCRIPT', 'IFRAME', 'OBJECT', 'EMBED', 'APPLET', 'BASE', 'META',
        'LINK', 'STYLE', 'SVG', 'MATH', 'FORM', 'INPUT', 'TEXTAREA', 'SELECT',
        'BUTTON', 'NOSCRIPT', 'TEMPLATE', 'PORTAL', 'AUDIO', 'VIDEO', 'SOURCE'
    ]);

    const ALLOWED_ATTRS = new Set([
        'id', 'class', 'style', 'title', 'alt', 'colspan', 'rowspan',
        'border', 'cellpadding', 'cellspacing', 'width', 'height',
        'align', 'valign', 'dir', 'lang', 'href', 'src', 'target', 'rel',
        'data-no-nepali', 'data-no-nepali-digit', 'data-no-nepali-digits'
    ]);

    function sanitizeStyleAttribute(styleText) {
        if (!styleText || typeof styleText !== 'string') return '';
        const lower = styleText.toLowerCase();
        if (
            lower.includes('expression(') ||
            lower.includes('javascript:') ||
            lower.includes('vbscript:') ||
            lower.includes('-moz-binding') ||
            lower.includes('behavior:') ||
            /url\s*\(\s*['"]?\s*(?:javascript:|data:text|https?:\/\/(?!fonts\.))/i.test(styleText)
        ) {
            return '';
        }
        return styleText;
    }

    /**
     * Strict DOMParser-based HTML sanitizer for admin/Firestore rich templates.
     */
    function sanitizeSafeHtml(html) {
        if (typeof html !== 'string' || !html.trim()) return '';
        try {
            const parser = new DOMParser();
            const doc = parser.parseFromString(html, 'text/html');

            function cleanNode(node) {
                const children = Array.from(node.childNodes || []);
                for (const child of children) {
                    if (child.nodeType === Node.COMMENT_NODE) {
                        child.remove();
                        continue;
                    }
                    if (child.nodeType !== Node.ELEMENT_NODE) continue;

                    const tag = (child.tagName || '').toUpperCase();
                    if (BLOCKED_HTML_TAGS.has(tag)) {
                        child.remove();
                        continue;
                    }
                    if (!ALLOWED_HTML_TAGS.has(tag)) {
                        // Unwrap unknown non-dangerous inline wrappers or drop if unexpected
                        cleanNode(child);
                        const frag = doc.createDocumentFragment();
                        while (child.firstChild) frag.appendChild(child.firstChild);
                        child.replaceWith(frag);
                        continue;
                    }

                    // Sanitize attributes
                    const attrs = Array.from(child.attributes || []);
                    for (const attr of attrs) {
                        const name = (attr.name || '').toLowerCase();
                        if (name.startsWith('on') || !ALLOWED_ATTRS.has(name)) {
                            child.removeAttribute(attr.name);
                            continue;
                        }
                        if (name === 'href') {
                            const safeHref = sanitizeSafeUrl(attr.value, { allowDataImage: false });
                            if (!safeHref) child.removeAttribute(attr.name);
                            else child.setAttribute('href', safeHref);
                        } else if (name === 'src') {
                            const safeSrc = sanitizeSafeUrl(attr.value, { allowDataImage: true });
                            if (!safeSrc) child.removeAttribute(attr.name);
                            else child.setAttribute('src', safeSrc);
                        } else if (name === 'style') {
                            const safeStyle = sanitizeStyleAttribute(attr.value);
                            if (!safeStyle) child.removeAttribute('style');
                            else child.setAttribute('style', safeStyle);
                        } else if (name === 'target' && attr.value === '_blank') {
                            child.setAttribute('rel', 'noopener noreferrer');
                        }
                    }

                    cleanNode(child);
                }
            }

            cleanNode(doc.body);
            return doc.body.innerHTML;
        } catch (e) {
            return escapeHtml(html);
        }
    }

    /**
     * Recursively sanitize form/API payload objects against control chars, oversized fields, and prototype pollution.
     */
    function sanitizePayload(value, options, depth) {
        const opts = options || {};
        const maxDepth = opts.maxDepth || 8;
        const maxStrLen = opts.maxStringLength || 16000;
        const curDepth = depth || 0;

        if (curDepth > maxDepth) return null;
        if (value === null || value === undefined) return value;

        if (typeof value === 'string') {
            // Strip null byte & non-whitespace ASCII control chars
            let clean = value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
            if (clean.length > maxStrLen) clean = clean.slice(0, maxStrLen);
            return clean;
        }

        if (typeof value === 'number' || typeof value === 'boolean') {
            return value;
        }

        if (Array.isArray(value)) {
            return value.slice(0, 500).map(item => sanitizePayload(item, opts, curDepth + 1));
        }

        if (typeof value === 'object') {
            // Preserve Firestore FieldValue / Timestamp objects
            if (value.constructor && value.constructor.name && ['FieldValue', 'Timestamp', 'DocumentReference'].includes(value.constructor.name)) {
                return value;
            }
            const out = {};
            for (const key of Object.keys(value)) {
                if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
                const cleanVal = sanitizePayload(value[key], opts, curDepth + 1);
                if (cleanVal !== undefined) out[key] = cleanVal;
            }
            return out;
        }

        return undefined;
    }

    /**
     * Constant-time string comparison.
     */
    function constantTimeEqual(a, b) {
        if (typeof a !== 'string' || typeof b !== 'string') return false;
        const maxLen = Math.max(a.length, b.length);
        let diff = a.length ^ b.length;
        for (let i = 0; i < maxLen; i++) {
            const ca = i < a.length ? a.charCodeAt(i) : 0;
            const cb = i < b.length ? b.charCodeAt(i) : 0;
            diff |= ca ^ cb;
        }
        return diff === 0;
    }

    /**
     * Derive salted & stretched PBKDF2-SHA512 hash (requires WebCrypto).
     */
    async function derivePBKDF2Hash(password, saltHex, iterations) {
        const iter = Math.max(100000, parseInt(iterations, 10) || 120000);
        if (!window.crypto || !window.crypto.subtle) {
            throw new Error('WebCrypto API आवश्यक छ (HTTPS वा localhost बाट खोल्नुहोस्)।');
        }
        const enc = new TextEncoder();
        let saltBytes;
        if (saltHex && typeof saltHex === 'string' && /^[0-9a-fA-F]+$/.test(saltHex)) {
            const matches = saltHex.match(/.{1,2}/g) || [];
            saltBytes = new Uint8Array(matches.map(b => parseInt(b, 16)));
        } else {
            saltBytes = new Uint8Array(32);
            window.crypto.getRandomValues(saltBytes);
        }
        const keyMaterial = await window.crypto.subtle.importKey(
            'raw',
            enc.encode(String(password)),
            { name: 'PBKDF2' },
            false,
            ['deriveBits']
        );
        const derivedBits = await window.crypto.subtle.deriveBits(
            { name: 'PBKDF2', salt: saltBytes, iterations: iter, hash: 'SHA-512' },
            keyMaterial,
            512
        );
        const hashHex = Array.from(new Uint8Array(derivedBits)).map(b => b.toString(16).padStart(2, '0')).join('');
        const saltOut = Array.from(saltBytes).map(b => b.toString(16).padStart(2, '0')).join('');
        return { hash: hashHex, salt: saltOut, iterations: iter, algo: 'PBKDF2-SHA512' };
    }

    async function sha256Hex(text) {
        if (!window.crypto || !window.crypto.subtle) {
            throw new Error('WebCrypto API आवश्यक छ।');
        }
        const buf = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(text)));
        return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
    }

    /**
     * Verify password against PBKDF2-SHA512 record (with controlled legacy SHA-256 read-only migration signal).
     */
    async function verifyStoredPassword(password, userRecord) {
        if (!password || !userRecord || typeof userRecord !== 'object') {
            return { valid: false, needsUpgrade: false };
        }
        if (userRecord.algo === 'PBKDF2-SHA512' && userRecord.salt && userRecord.passwordHash) {
            const derived = await derivePBKDF2Hash(password, userRecord.salt, userRecord.iterations || 120000);
            return {
                valid: constantTimeEqual(derived.hash, String(userRecord.passwordHash)),
                needsUpgrade: (userRecord.iterations || 0) < 120000
            };
        }
        if (userRecord.passwordHash && /^[a-f0-9]{64}$/i.test(userRecord.passwordHash)) {
            const sha = await sha256Hex(password);
            const ok = constantTimeEqual(sha, userRecord.passwordHash.toLowerCase());
            return { valid: ok, needsUpgrade: ok };
        }
        return { valid: false, needsUpgrade: false };
    }

    // ── Persistent Rate Limiter (survives page refreshes across localStorage/sessionStorage) ──
    function getRateState(key) {
        const storageKey = 'sifarish_rl_' + key;
        const now = Date.now();
        let best = { count: 0, totalFailures: 0, lockedUntil: 0, windowStart: now };
        [localStorage, sessionStorage].forEach(store => {
            try {
                const raw = store.getItem(storageKey);
                if (!raw) return;
                const parsed = JSON.parse(raw);
                if ((parsed.lockedUntil || 0) > best.lockedUntil || (parsed.totalFailures || 0) > best.totalFailures) {
                    best = {
                        count: Math.max(0, parseInt(parsed.count, 10) || 0),
                        totalFailures: Math.max(0, parseInt(parsed.totalFailures, 10) || 0),
                        lockedUntil: Math.max(0, parseInt(parsed.lockedUntil, 10) || 0),
                        windowStart: Math.max(0, parseInt(parsed.windowStart, 10) || now)
                    };
                }
            } catch (e) {}
        });
        return best;
    }

    function saveRateState(key, state) {
        const storageKey = 'sifarish_rl_' + key;
        const serialized = JSON.stringify(state);
        try { localStorage.setItem(storageKey, serialized); } catch (e) {}
        try { sessionStorage.setItem(storageKey, serialized); } catch (e) {}
    }

    function checkLoginRateLimit(scope) {
        const state = getRateState(scope || 'login');
        const now = Date.now();
        if (state.lockedUntil > now) {
            return Math.ceil((state.lockedUntil - now) / 1000);
        }
        return 0;
    }

    function recordLoginFailure(scope) {
        const key = scope || 'login';
        const state = getRateState(key);
        const now = Date.now();
        state.count += 1;
        state.totalFailures += 1;
        if (state.count >= 5) {
            const lockoutSec = state.totalFailures >= 15 ? 900 : (state.totalFailures >= 10 ? 300 : 30);
            state.lockedUntil = now + (lockoutSec * 1000);
            state.count = 0;
        }
        saveRateState(key, state);
        return checkLoginRateLimit(key);
    }

    function resetLoginRateLimit(scope) {
        const storageKey = 'sifarish_rl_' + (scope || 'login');
        try { localStorage.removeItem(storageKey); } catch (e) {}
        try { sessionStorage.removeItem(storageKey); } catch (e) {}
    }

    // ── Client Action / API Rate Limiter (sliding window) ──
    const actionBuckets = new Map();
    function checkActionRateLimit(actionName, maxRequests, windowMs) {
        const limit = maxRequests || 12;
        const win = windowMs || 60000;
        const now = Date.now();
        const timestamps = (actionBuckets.get(actionName) || []).filter(ts => now - ts < win);
        if (timestamps.length >= limit) {
            return false;
        }
        timestamps.push(now);
        actionBuckets.set(actionName, timestamps);
        return true;
    }

    window.SifarishSecurity = Object.freeze({
        escapeHtml,
        sanitizeSafeUrl,
        getSafeRedirect,
        sanitizeSafeHtml,
        sanitizePayload,
        constantTimeEqual,
        derivePBKDF2Hash,
        sha256Hex,
        verifyStoredPassword,
        checkLoginRateLimit,
        recordLoginFailure,
        resetLoginRateLimit,
        checkActionRateLimit,
        debugLog: function () {
            if (window.APP_DEBUG) console.log.apply(console, arguments);
        }
    });

    if (typeof window.escapeHtml !== 'function') {
        window.escapeHtml = escapeHtml;
    }
    window.sanitizeSafeHtml = sanitizeSafeHtml;
    window.sanitizeHTML = sanitizeSafeHtml;
    window.sanitizeInput = escapeHtml;
})(typeof window !== 'undefined' ? window : globalThis);
