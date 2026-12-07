/**
 * auth.js — Hardened Sifarish System Authentication Guard, RBAC & Utilities
 * --------------------------------------------------------------------------
 * Security controls:
 *  - CSPRNG session token generation & bounded expiration (12h default / 7d max)
 *  - Strict RBAC: no localStorage self-escalation; wada1..9 locked to ward_staff
 *  - Fail-closed pre-render gate on privileged admin routes (admin.html, recycle-bin.html)
 *    verified asynchronously against non-anonymous Firebase Auth + Firestore role
 *  - Strict DOMParser-based XSS sanitization (sanitizeInput / sanitizeHTML)
 */

(function () {
    const faviconUrl = 'assets/emblem_of_nepal.svg';
    let link = document.querySelector("link[rel~='icon']");
    if (!link) {
        link = document.createElement('link');
        link.rel = 'icon';
        link.type = 'image/svg+xml';
        link.href = faviconUrl;
        document.head.appendChild(link);
    }
})();

window.APP_DEBUG = false;

const AUTH_CONFIG = {
    SESSION_KEY: 'sifarish_session',
    ADMIN_KEY: 'sifarish_admin',
    AUTH_KEY: 'sifarish_auth',
    REDIRECT_KEY: 'sifarish_redirect',
    DEFAULT_EXPIRY_HOURS: 12,
    REMEMBER_EXPIRY_HOURS: 168, // 7 days max
    TOKEN_PREFIX: 'sif_'
};

function generateSecureTokenId() {
    if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
        const bytes = new Uint8Array(16);
        window.crypto.getRandomValues(bytes);
        const hex = Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('');
        return AUTH_CONFIG.TOKEN_PREFIX + hex;
    }
    throw new Error('Secure WebCrypto CSPRNG unavailable.');
}

function generateSessionToken(rememberMe, isAdmin, role, boundUid, boundWard) {
    const expiry = rememberMe ? AUTH_CONFIG.REMEMBER_EXPIRY_HOURS : AUTH_CONFIG.DEFAULT_EXPIRY_HOURS;
    const now = Date.now();
    const expiresAt = now + (expiry * 60 * 60 * 1000);
    return {
        token: generateSecureTokenId(),
        createdAt: now,
        expiresAt: expiresAt,
        rememberMe: !!rememberMe,
        isAdmin: !!isAdmin,
        role: role || (isAdmin ? 'super_admin' : 'ward_staff'),
        uid: boundUid || '',
        ward: String(boundWard || '1')
    };
}

function createSession(isAdmin, rememberMe, role, uid, ward) {
    const user = (localStorage.getItem('sifarish_user') || '').trim().toLowerCase();
    // Strict RBAC guard: ward operator accounts can NEVER hold admin role
    const isWardOperator = /^wada[1-9]$|^ward[1-9]$/.test(user) || user === 'wada1' || user === 'wada3';
    if (isWardOperator) {
        isAdmin = false;
        role = 'ward_staff';
    }
    const effectiveRole = isAdmin ? (role === 'super_admin' ? 'super_admin' : 'ward_admin') : 'ward_staff';
    const session = generateSessionToken(
        rememberMe || false,
        !!isAdmin && effectiveRole === 'super_admin',
        effectiveRole,
        uid || '',
        ward || localStorage.getItem('sifarish_ward') || '1'
    );
    localStorage.setItem(AUTH_CONFIG.SESSION_KEY, JSON.stringify(session));
    localStorage.setItem(AUTH_CONFIG.AUTH_KEY, 'true');
    localStorage.setItem(AUTH_CONFIG.ADMIN_KEY, session.isAdmin ? 'true' : 'false');
    localStorage.setItem('sifarish_role', session.role);
}

function enforceWardOperatorLock() {
    try {
        const user = (localStorage.getItem('sifarish_user') || '').trim().toLowerCase();
        const wardMatch = user.match(/^(?:wada|ward)([1-9])$/);
        if (wardMatch) {
            localStorage.setItem(AUTH_CONFIG.ADMIN_KEY, 'false');
            localStorage.setItem('sifarish_role', 'ward_staff');
            localStorage.setItem('sifarish_ward', wardMatch[1]);
            return true;
        }
        return false;
    } catch (e) {
        return false;
    }
}

function isSessionValid() {
    try {
        enforceWardOperatorLock();
        if (localStorage.getItem(AUTH_CONFIG.AUTH_KEY) !== 'true') {
            return false;
        }
        const sessionStr = localStorage.getItem(AUTH_CONFIG.SESSION_KEY);
        if (!sessionStr) {
            return false;
        }
        const session = JSON.parse(sessionStr);
        if (!session || typeof session !== 'object') return false;
        if (!session.token || typeof session.token !== 'string' || !session.token.startsWith(AUTH_CONFIG.TOKEN_PREFIX)) {
            return false;
        }
        if (!session.expiresAt || typeof session.expiresAt !== 'number' || Date.now() > session.expiresAt) {
            clearSession();
            return false;
        }
        const user = (localStorage.getItem('sifarish_user') || '').trim();
        if (!user) return false;
        return true;
    } catch (e) {
        return false;
    }
}

function isAdminSession() {
    try {
        if (!isSessionValid()) return false;
        const user = (localStorage.getItem('sifarish_user') || '').trim().toLowerCase();
        const role = (localStorage.getItem('sifarish_role') || '').trim().toLowerCase();

        // Strict RBAC guard: ordinary ward accounts can NEVER hold admin permissions
        if (user === 'wada1' || user === 'wada3' || /^wada[1-9]$|^ward[1-9]$/.test(user) || role === 'ward_staff' || !user) {
            if (localStorage.getItem(AUTH_CONFIG.ADMIN_KEY) === 'true') {
                localStorage.setItem(AUTH_CONFIG.ADMIN_KEY, 'false');
            }
            return false;
        }

        const sessionStr = localStorage.getItem(AUTH_CONFIG.SESSION_KEY);
        if (!sessionStr) return false;
        const session = JSON.parse(sessionStr);
        if (!session || (session.expiresAt && Date.now() > session.expiresAt)) {
            return false;
        }

        return (
            session.isAdmin === true &&
            session.role === 'super_admin' &&
            role === 'super_admin' &&
            localStorage.getItem(AUTH_CONFIG.ADMIN_KEY) === 'true'
        );
    } catch (e) {
        return false;
    }
}

/**
 * Asynchronous server-verified Firebase Auth + Firestore role check for admin routes.
 * Prevents localStorage tampering from accessing privileged admin pages.
 */
window.verifyAdminAccessAsync = function () {
    return new Promise((resolve) => {
        if (!isAdminSession()) {
            resolve({ ok: false, reason: 'no-valid-session' });
            return;
        }
        if (typeof firebase === 'undefined' || !firebase.auth) {
            resolve({ ok: false, reason: 'firebase-unavailable' });
            return;
        }

        let settled = false;
        const timer = setTimeout(() => {
            if (!settled) {
                settled = true;
                resolve({ ok: false, reason: 'auth-timeout' });
            }
        }, 7000);

        const unsub = firebase.auth().onAuthStateChanged(async (user) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            try { unsub(); } catch (e) {}

            if (!user || user.isAnonymous) {
                clearSession();
                resolve({ ok: false, reason: 'unauthenticated-or-anonymous' });
                return;
            }

            try {
                const tokenResult = await user.getIdTokenResult();
                const claims = (tokenResult && tokenResult.claims) || {};
                const verifiedEmail = String(user.email || '').toLowerCase();
                if (claims.admin === true || claims.role === 'super_admin' || (verifiedEmail === 'adhikarishrital@gmail.com' && user.emailVerified)) {
                    resolve({ ok: true, user });
                    return;
                }

                if (firebase.firestore) {
                    const userDoc = await firebase.firestore().collection('ward_users').doc(user.uid).get();
                    if (userDoc.exists && userDoc.data().role === 'super_admin') {
                        resolve({ ok: true, user });
                        return;
                    }
                }
                localStorage.setItem(AUTH_CONFIG.ADMIN_KEY, 'false');
                resolve({ ok: false, reason: 'insufficient-role' });
            } catch (err) {
                resolve({ ok: false, reason: 'verification-error' });
            }
        });
    });
};

// Universal Nepali / English digit conversion
window.toNepaliDigit = function (num) {
    if (num === null || num === undefined) return '';
    const nepaliDigits = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];
    return String(num).replace(/[0-9]/g, d => nepaliDigits[d]);
};

window.toEnglishDigit = function (num) {
    if (num === null || num === undefined) return '';
    const nepaliDigits = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];
    return String(num).replace(/[०-९]/g, d => {
        const idx = nepaliDigits.indexOf(d);
        return idx !== -1 ? String(idx) : d;
    });
};

// Universal Sifarish letter digit converter (transforms ASCII 0-9 into Nepali digits ०-९ in preview and print)
window.convertSifarishDigitsToNepali = function () {
    const toNep = typeof window.toNepaliDigit === 'function' ? window.toNepaliDigit : (x => x);
    const containers = document.querySelectorAll('.a4-page, #printArea, #printPage1, #printPage2, .preview-panel .document, .print-container, #printDocument');
    if (!containers || containers.length === 0) return;

    containers.forEach(container => {
        const walker = document.createTreeWalker(
            container,
            NodeFilter.SHOW_TEXT,
            {
                acceptNode: function (node) {
                    const parent = node.parentElement;
                    if (!parent) return NodeFilter.FILTER_REJECT;
                    const tag = parent.tagName;
                    if (tag === 'SCRIPT' || tag === 'STYLE') return NodeFilter.FILTER_REJECT;
                    if (parent.closest('.no-nepali-digits, .no-convert, .english-text, .email-t, .email-title, [data-no-nepali="true"]') || (node.nodeValue && node.nodeValue.includes('@'))) return NodeFilter.FILTER_REJECT;
                    const id = parent.id || '';
                    if (id.endsWith('EN') || id.endsWith('EN_tbl') || id.includes('DOB_AD') || id.endsWith('_AD')) return NodeFilter.FILTER_REJECT;
                    if (/[0-9]/.test(node.nodeValue)) {
                        return NodeFilter.FILTER_ACCEPT;
                    }
                    return NodeFilter.FILTER_SKIP;
                }
            },
            false
        );

        const nodesToUpdate = [];
        while (walker.nextNode()) {
            nodesToUpdate.push(walker.currentNode);
        }

        nodesToUpdate.forEach(node => {
            node.nodeValue = toNep(node.nodeValue);
        });
    });
};

// Backward compatibility alias
window.convertCitElementsToNepali = function () {
    if (typeof window.convertSifarishDigitsToNepali === 'function') {
        window.convertSifarishDigitsToNepali();
    }
};

// Universal Sifarish Input Auto-Conversion (English 0-9 -> Nepali ०-९)
(function setupUniversalSifarishDigitConverter() {
    function isEligibleInput(el) {
        if (!el) return false;
        const tag = el.tagName;
        if (tag !== 'INPUT' && tag !== 'TEXTAREA') return false;

        if (tag === 'INPUT') {
            const type = (el.type || 'text').toLowerCase();
            if (type === 'password' || type === 'email' || type === 'number' ||
                type === 'file' || type === 'checkbox' || type === 'radio' ||
                type === 'range' || type === 'button' || type === 'submit' ||
                type === 'reset' || type === 'color' || type === 'hidden') {
                return false;
            }
        }

        const id = el.id || '';
        const cls = el.className || '';
        if (cls.includes('no-nepali-digits') || cls.includes('no-convert') || cls.includes('english-input') || cls.includes('english-text')) return false;
        if (id.endsWith('EN') || id.endsWith('_AD') || id.includes('DOB_AD')) return false;
        if (el.dataset && (el.dataset.noNepaliDigit === 'true' || el.dataset.noNepaliDigits === 'true')) return false;

        const path = (window.location.pathname || '').toLowerCase();
        if (path.includes('login.html')) return false;
        if (path.includes('calculator.html') || path.includes('malpot-calculator.html') || path.includes('jaribana-hisab.html')) return false;

        if (path.includes('admin.html')) {
            const lowerId = id.toLowerCase();
            const lowerName = (el.name || '').toLowerCase();
            if (lowerId.includes('pass') || lowerId.includes('pwd') || lowerId.includes('user') || lowerId.includes('key') || lowerId.includes('token') || lowerId.includes('secret') || lowerId.includes('email') ||
                lowerName.includes('pass') || lowerName.includes('pwd') || lowerName.includes('user') || lowerName.includes('key') || lowerName.includes('token') || lowerName.includes('email')) {
                return false;
            }
        }

        return true;
    }

    function handleDigitInput(el) {
        if (!isEligibleInput(el)) return;
        const val = el.value;
        if (val && /[0-9]/.test(val)) {
            const start = el.selectionStart;
            const end = el.selectionEnd;
            el.value = window.toNepaliDigit(val);
            if (start !== null && end !== null && typeof el.setSelectionRange === 'function') {
                try {
                    el.setSelectionRange(start, end);
                } catch (e) {}
            }
            if (typeof updateDoc === 'function') {
                try { updateDoc(); } catch (e) {}
            }
            if (typeof window.convertSifarishDigitsToNepali === 'function') {
                try { window.convertSifarishDigitsToNepali(); } catch (e) {}
            }
        }
    }

    function convertAllExistingInputs() {
        try {
            const inputs = document.querySelectorAll('.input-panel input, .input-panel textarea, form input, form textarea, table input, .kitta-row-block input');
            inputs.forEach(inp => {
                if (isEligibleInput(inp) && inp.value && /[0-9]/.test(inp.value)) {
                    inp.value = window.toNepaliDigit(inp.value);
                }
            });
            if (typeof updateDoc === 'function') {
                try { updateDoc(); } catch (e) {}
            }
            if (typeof window.convertSifarishDigitsToNepali === 'function') {
                try { window.convertSifarishDigitsToNepali(); } catch (e) {}
            }
        } catch (e) {}
    }

    let isConvertingObserver = false;
    function setupLetterObserver() {
        const containers = document.querySelectorAll('.a4-page, #printArea, #printPage1, #printPage2');
        if (!containers || containers.length === 0) return;

        const observer = new MutationObserver((mutations) => {
            if (isConvertingObserver) return;
            let needsConversion = false;
            for (const m of mutations) {
                if (m.type === 'characterData' && /[0-9]/.test(m.target.nodeValue)) {
                    needsConversion = true;
                    break;
                } else if (m.type === 'childList') {
                    for (const node of m.addedNodes) {
                        if (node.nodeType === Node.TEXT_NODE && /[0-9]/.test(node.nodeValue)) {
                            needsConversion = true;
                            break;
                        } else if (node.nodeType === Node.ELEMENT_NODE && /[0-9]/.test(node.textContent)) {
                            needsConversion = true;
                            break;
                        }
                    }
                    if (needsConversion) break;
                }
            }
            if (needsConversion) {
                isConvertingObserver = true;
                try {
                    window.convertSifarishDigitsToNepali();
                } finally {
                    isConvertingObserver = false;
                }
            }
        });

        containers.forEach(c => {
            try {
                observer.observe(c, { childList: true, subtree: true, characterData: true });
            } catch (e) {}
        });
    }

    document.addEventListener('input', e => handleDigitInput(e.target), true);
    document.addEventListener('paste', e => setTimeout(() => handleDigitInput(e.target), 10), true);
    document.addEventListener('blur', e => handleDigitInput(e.target), true);
    document.addEventListener('change', e => handleDigitInput(e.target), true);

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            convertAllExistingInputs();
            setupLetterObserver();
        });
    } else {
        setTimeout(() => {
            convertAllExistingInputs();
            setupLetterObserver();
        }, 50);
    }

    window.addEventListener('load', () => {
        convertAllExistingInputs();
        setupLetterObserver();
    });

    window.addEventListener('beforeprint', () => {
        if (typeof window.convertSifarishDigitsToNepali === 'function') {
            try { window.convertSifarishDigitsToNepali(); } catch (e) {}
        }
    });

    if (typeof window.print === 'function') {
        const nativePrint = window.print;
        window.print = function () {
            try { window.convertSifarishDigitsToNepali(); } catch (e) {}
            return nativePrint.apply(this, arguments);
        };
    }
})();

function clearSession() {
    localStorage.removeItem(AUTH_CONFIG.SESSION_KEY);
    localStorage.removeItem(AUTH_CONFIG.AUTH_KEY);
    localStorage.removeItem(AUTH_CONFIG.ADMIN_KEY);
    localStorage.removeItem(AUTH_CONFIG.REDIRECT_KEY);
    localStorage.removeItem('sifarish_role');
    localStorage.removeItem('sifarish_user');
    sessionStorage.removeItem(AUTH_CONFIG.SESSION_KEY);
}

function sanitizeInput(input) {
    if (window.SifarishSecurity && typeof window.SifarishSecurity.escapeHtml === 'function') {
        return window.SifarishSecurity.escapeHtml(input);
    }
    if (input === null || input === undefined) return '';
    return String(input)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;')
        .replace(/`/g, '&#96;');
}
window.escapeHtml = window.escapeHtml || sanitizeInput;

function sanitizeHTML(html) {
    if (window.SifarishSecurity && typeof window.SifarishSecurity.sanitizeSafeHtml === 'function') {
        return window.SifarishSecurity.sanitizeSafeHtml(html);
    }
    if (typeof html !== 'string' || !html.trim()) return '';
    try {
        const doc = new DOMParser().parseFromString(html, 'text/html');
        doc.querySelectorAll('script,iframe,object,embed,applet,base,meta,link,style,svg,math,form,noscript,template,portal').forEach(el => el.remove());
        doc.querySelectorAll('*').forEach(el => {
            Array.from(el.attributes).forEach(attr => {
                const n = attr.name.toLowerCase();
                if (n.startsWith('on') || n === 'srcdoc' || n === 'formaction') {
                    el.removeAttribute(attr.name);
                } else if ((n === 'href' || n === 'src') && /^\s*(javascript|vbscript|data:text|data:application|data:image\/svg)/i.test(attr.value)) {
                    el.removeAttribute(attr.name);
                }
            });
        });
        return doc.body.innerHTML;
    } catch (e) {
        return sanitizeInput(html);
    }
}
window.sanitizeHTML = sanitizeHTML;
window.sanitizeSafeHtml = sanitizeHTML;

// ===== AUTH GUARD =====
(function () {
    'use strict';

    const currentPath = (window.location.pathname || '').toLowerCase();
    if (currentPath.includes('login.html')) {
        return;
    }

    const hasValidSession = isSessionValid();

    if (!hasValidSession) {
        const relTarget = (window.location.pathname.split('/').pop() || 'index.html') + (window.location.search || '');
        localStorage.setItem(AUTH_CONFIG.REDIRECT_KEY, relTarget);
        window.location.replace('login.html');
        return;
    }

    if (currentPath.includes('admin.html') || currentPath.includes('recycle-bin.html')) {
        if (!isAdminSession()) {
            alert('⚠️ प्रशासक व्यवस्थापन पृष्ठमा प्रवेश गर्न आधिकारिक प्रशासक अनुमति आवश्यक छ।');
            window.location.replace('index.html');
            return;
        }
        // Anti-FOUC security gate: keep privileged UI hidden until async Firebase role verification succeeds
        document.documentElement.setAttribute('data-admin-verifying', 'true');
        const hideStyle = document.createElement('style');
        hideStyle.id = 'adminFailClosedGateStyle';
        hideStyle.textContent = 'html[data-admin-verifying="true"] body { visibility: hidden !important; opacity: 0 !important; pointer-events: none !important; }';
        (document.head || document.documentElement).appendChild(hideStyle);

        window.addEventListener('DOMContentLoaded', async () => {
            const check = await window.verifyAdminAccessAsync();
            if (!check.ok) {
                clearSession();
                localStorage.setItem(AUTH_CONFIG.REDIRECT_KEY, currentPath.split('/').pop() || 'index.html');
                window.location.replace('login.html');
                return;
            }
            document.documentElement.removeAttribute('data-admin-verifying');
            const st = document.getElementById('adminFailClosedGateStyle');
            if (st) st.remove();
            window.dispatchEvent(new CustomEvent('adminVerified'));
        });
    }
})();

function logout() {
    if (typeof firebase !== 'undefined' && firebase.auth) {
        try { firebase.auth().signOut(); } catch (e) {}
    }
    clearSession();
    window.location.replace('login.html');
}

// ===== RECYCLE BIN & SOFT DELETE HELPERS =====
window.softDeleteRecord = async function (collectionName, docId, summaryData) {
    if (!collectionName || !docId) return false;
    const db = firebase.firestore();
    const now = Date.now();
    const user = localStorage.getItem('sifarish_user') || 'वडा कर्मचारी';

    await db.collection(collectionName).doc(docId).update({
        isDeleted: true,
        deletedAtMillis: now,
        deletedAt: firebase.firestore.FieldValue.serverTimestamp(),
        deletedBy: user
    });

    try {
        const logId = `${collectionName}_${docId}`;
        await db.collection('deleted_records_log').doc(logId).set({
            collectionName: collectionName,
            originalDocId: docId,
            deletedAtMillis: now,
            deletedAt: firebase.firestore.FieldValue.serverTimestamp(),
            deletedBy: user,
            summary: summaryData || {},
            expiresAtMillis: now + (100 * 24 * 60 * 60 * 1000),
            status: 'in_bin'
        });
    } catch (e) {}
    return true;
};

window.restoreRecord = async function (collectionName, docId) {
    if (!collectionName || !docId || !isAdminSession()) return false;
    const db = firebase.firestore();

    await db.collection(collectionName).doc(docId).update({
        isDeleted: false,
        restoredAtMillis: Date.now(),
        restoredAt: firebase.firestore.FieldValue.serverTimestamp()
    });

    try {
        const logId = `${collectionName}_${docId}`;
        await db.collection('deleted_records_log').doc(logId).delete();
    } catch (e) {}
    return true;
};

window.purgeExpiredDeletedRecords = async function () {
    if (typeof firebase === 'undefined' || !isAdminSession()) return 0;
    const db = firebase.firestore();
    const hundredDaysAgo = Date.now() - (100 * 24 * 60 * 60 * 1000);

    try {
        const snap = await db.collection('deleted_records_log')
            .where('deletedAtMillis', '<', hundredDaysAgo)
            .limit(50)
            .get();

        if (snap.empty) return 0;
        for (const doc of snap.docs) {
            const data = doc.data();
            if (data.collectionName && data.originalDocId) {
                await db.collection(data.collectionName).doc(data.originalDocId).delete().catch(() => {});
            }
            await doc.ref.delete().catch(() => {});
        }
        return snap.size;
    } catch (e) {
        return 0;
    }
};

// Unregister any broken service worker that intercepts clicks
if ('serviceWorker' in navigator) {
    navigator.serviceWorker.getRegistrations().then(function (registrations) {
        for (let registration of registrations) {
            registration.unregister();
        }
    }).catch(function () {});
}
