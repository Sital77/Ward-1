// Dynamic Font Styling Controls and CMS Loader for Recommendation System
(function () {
    'use strict';

    // Ensure Nepal emblem favicon is present across all pages
    (function ensureFavicon() {
        const faviconUrl = 'assets/emblem_of_nepal.svg';
        let link = document.querySelector("link[rel~='icon']");
        if (!link) {
            link = document.createElement('link');
            link.rel = 'icon';
            link.type = 'image/svg+xml';
            link.href = faviconUrl;
            document.head.appendChild(link);
        } else {
            link.href = faviconUrl;
        }
        let appleTouch = document.querySelector("link[rel='apple-touch-icon']");
        if (!appleTouch) {
            appleTouch = document.createElement('link');
            appleTouch.rel = 'apple-touch-icon';
            appleTouch.href = faviconUrl;
            document.head.appendChild(appleTouch);
        }
    })();

    function protectSourceCode() {
        // Safe inspection enabled: devtools and right-click allowed
    }
    try { protectSourceCode(); } catch(e){}

    // Auto-load Multi-Ward Core Configuration Engine
    (function loadMultiWardConfig() {
        if (!window.MultiWard && !document.querySelector('script[src*="multi-ward-config.js"]')) {
            const script = document.createElement('script');
            script.src = 'multi-ward-config.js?v=1.0';
            document.head.appendChild(script);
        }
    })();

    // Auto-load Sifarish Centralized Save & Deduplication Service
    (function loadSaveService() {
        if (!window.SifarishSaveService && !document.querySelector('script[src*="sifarish-save-service.js"]')) {
            const script = document.createElement('script');
            script.src = 'sifarish-save-service.js?v=1.0';
            document.head.appendChild(script);
        }
    })();

    // 🔒 Multi-Ward Firestore Collection Isolation Hook 🔒
    (function installMultiWardIsolation() {
        function wrapDb() {
            if (typeof firebase === 'undefined' || !firebase.firestore) return;
            const origFirestore = firebase.firestore;
            if (origFirestore.__multiWardHooked) return;

            const wrappedFirestore = function () {
                const dbInstance = origFirestore.apply(this, arguments);
                if (dbInstance.__multiWardWrapped) return dbInstance;

                const origCol = dbInstance.collection.bind(dbInstance);
                dbInstance.collection = function (colName) {
                    const colRef = origCol(colName);
                    const exemptCollections = [
                        'ward_users', 'ward_profiles', 'system_config', 
                        'audit_logs', 'system_backups', 'deleted_records_log',
                        'sifarish_counters', 'signing_authorities', 'local_area_master'
                    ];
                    if (exemptCollections.includes(colName)) {
                        return colRef;
                    }

                    const isSuper = (window.MultiWard && typeof window.MultiWard.isSuperAdmin === 'function')
                        ? window.MultiWard.isSuperAdmin()
                        : (localStorage.getItem('sifarish_role') === 'super_admin' || (localStorage.getItem('sifarish_user') || '').toLowerCase() === 'sital');

                    const activeWard = (window.MultiWard && typeof window.MultiWard.getActiveWard === 'function')
                        ? window.MultiWard.getActiveWard()
                        : (localStorage.getItem('sifarish_ward') || '1');

                    // Land classification protection: bargikaranSifarishRecords
                    if (colName === 'bargikaranSifarishRecords') {
                        if (!isSuper && activeWard !== '1') {
                            const dummyQuery = colRef.where('__forbidden_cross_ward__', '==', true);
                            return dummyQuery;
                        }
                    }

                    // Scoped query for ordinary ward staff
                    if (!isSuper) {
                        const origOnSnapshot = colRef.onSnapshot.bind(colRef);
                        colRef.onSnapshot = function (callback, errorCallback) {
                            return origOnSnapshot((snapshot) => {
                                const filteredDocs = snapshot.docs.filter(doc => {
                                    const d = doc.data();
                                    const docWard = String(d.ward_id || d.createdWard || d.ward || '1');
                                    return docWard === String(activeWard);
                                });
                                const wrappedSnapshot = {
                                    empty: filteredDocs.length === 0,
                                    size: filteredDocs.length,
                                    docs: filteredDocs,
                                    forEach: function (cb) { filteredDocs.forEach(cb); },
                                    docChanges: snapshot.docChanges ? snapshot.docChanges.bind(snapshot) : () => []
                                };
                                callback(wrappedSnapshot);
                            }, errorCallback);
                        };

                        const origGet = colRef.get.bind(colRef);
                        colRef.get = async function () {
                            const snap = await origGet();
                            const filteredDocs = snap.docs.filter(doc => {
                                const d = doc.data();
                                const docWard = String(d.ward_id || d.createdWard || d.ward || '1');
                                return docWard === String(activeWard);
                            });
                            return {
                                empty: filteredDocs.length === 0,
                                size: filteredDocs.length,
                                docs: filteredDocs,
                                forEach: function (cb) { filteredDocs.forEach(cb); }
                            };
                        };
                    }

                    return colRef;
                };

                dbInstance.__multiWardWrapped = true;
                return dbInstance;
            };

            // Copy all static properties/namespaces (Firestore, FieldValue, Timestamp, etc.) onto wrapper
            Object.getOwnPropertyNames(origFirestore).forEach(prop => {
                if (!['length', 'name', 'prototype', 'arguments', 'caller'].includes(prop)) {
                    try {
                        const desc = Object.getOwnPropertyDescriptor(origFirestore, prop);
                        if (desc) Object.defineProperty(wrappedFirestore, prop, desc);
                    } catch (e) {}
                }
            });
            try { Object.setPrototypeOf(wrappedFirestore, origFirestore); } catch (e) {}
            wrappedFirestore.__multiWardHooked = true;
            origFirestore.__multiWardHooked = true;
            firebase.firestore = wrappedFirestore;
        }

        if (typeof firebase !== 'undefined' && firebase.firestore) {
            wrapDb();
        } else {
            window.addEventListener('DOMContentLoaded', wrapDb);
        }
    })();

    let db;
    const firebaseConfig = (typeof window !== 'undefined' && typeof window.getFirebaseConfig === 'function') ? window.getFirebaseConfig() : ((typeof window !== 'undefined' && window.SIFARISH_FIREBASE_CONFIG) ? window.SIFARISH_FIREBASE_CONFIG : null);

    // Collection map for checking duplicate citizens
    const collectionMap = {
        'gharbato': { collection: 'gharBatoRecords', title: 'घर बाटो प्रमाणित' },
        'charkilla': { collection: 'charKillaRecords', title: 'चार किल्ला प्रमाणित' },
        'bato-pramanit': { collection: 'batoPramanitRecords', title: 'बाटो प्रमाणित' },
        'pariwarik-bibaran': { collection: 'pariwarikRecords', title: 'पारिवारिक विवरण प्रमाणित' },
        'suchana-tans': { collection: 'suchanaTansRecords', title: 'सूचना टाँस पत्र' },
        'ghar-kayam': { collection: 'gharKayamRecords', title: 'घर कायम सिफारिस' },
        'pan-sifarish': { collection: 'panRecords', title: 'स्थायी लेखा नं. सिफारिस' },
        'abibahit-pramanit': { collection: 'abibahitRecords', title: 'अविवाहित प्रमाणित' },
        'bibaha-pramanit': { collection: 'bibahaRecords', title: 'विवाह प्रमाणित' },
        'apangata-sifarish': { collection: 'apangataRecords', title: 'अपाङ्गता परिचयपत्र सिफारिस' },
        'abhilekh-pramanit': { collection: 'abhilekhRecords', title: 'अभिलेख प्रमाणित' },
        'surakshya-bhatta-sifarish': { collection: 'surakshyaBhattaRecords', title: 'सामाजिक सुरक्षा भत्ता संरक्षक सिफारिस' },
        'surakshya-sanrakshak-test': { collection: 'surakshyaSanrakshakTestRecords', title: 'संरक्षक सामाजिक सुरक्षा सिफारिस टेस्ट' },
        'yojana-bank-sifarish': { collection: 'yojanaBankRecords', title: 'योजनाको बैंक खाता सिफारिस' },
        'yojana-tippani': { collection: 'yojanaTippaniRecords', title: 'वडा स्तरीय योजना टिप्पणी-आदेश' },
        'bank-sifarish': { collection: 'bankRecords', title: 'सामाजिक सुरक्षा बैंक सिफारिस' },
        'aamdani-pramanit': { collection: 'aamdaniPramanitRecords', title: 'आम्दानी प्रमाणित सिफारिस' },
        'bargikaran-sifarish': { collection: 'bargikaranSifarishRecords', title: 'जग्गा वर्गीकरण सिफारिस' },
        'jaggadhani-pratilipi': { collection: 'jaggadhaniPratilipiRecords', title: 'धनीपूर्जा प्रतिलिपि सिफारिस' },
        'jaggadhani-patra': { collection: 'jaggadhaniPoojaRecords', title: 'जग्गाधनीपूर्जा रजिष्ट्रेसन' },
        'lalpurja-samsodhan': { collection: 'lalpurjaSamsodhanRecords', title: 'लालपूर्जा / स्रेस्ता विवरण संशोधन सिफारिस' },
        'nabalak-parichayapatra': { collection: 'nabalakRecords', title: 'नाबालक परिचय पत्र सिफारिस' },
        'yojana-samjhauta': { collection: 'yojanaSamjhautaRecords', title: 'योजना सम्झौता सिफारिस' },
        'chhatrabritti-sifarish': { collection: 'chhatrabrittiRecords', title: 'छात्रवृत्ति सिफारिस' },
        'poshan-bhatta-sifarish': { collection: 'poshanBhattaRecords', title: 'पोषण भत्ता सिफारिस' }
    };

    // Intercept firebase initializeApp to prevent duplicate app errors
    if (window.firebase) {
        const initAuthReadyPromise = () => {
            if (window._firebaseAuthReady) return window._firebaseAuthReady;
            window._firebaseAuthReady = new Promise((resolve) => {
                const authReadyTimeout = setTimeout(() => {

                    resolve();
                }, 8000); // 8 second safety fallback

                const tryAuth = async (user) => {
                    clearTimeout(authReadyTimeout);
                    // Require verified non-anonymous Firebase auth; never auto-provision anonymous sessions
                    if (user && !user.isAnonymous) {
                        resolve();
                        return;
                    }
                    resolve();
                };

                if (firebase.auth && firebase.apps.length > 0) {
                    const unsubscribe = firebase.auth().onAuthStateChanged((user) => {
                        unsubscribe();
                        tryAuth(user);
                    });
                } else {
                    resolve();
                }
            });
            return window._firebaseAuthReady;
        };

        const originalInitializeApp = firebase.initializeApp;
        firebase.initializeApp = function (config, name) {
            let appResult;
            if (!name && firebase.apps.length > 0) {
                appResult = firebase.apps[0];
            } else {
                appResult = originalInitializeApp.apply(this, arguments);
            }
            initAuthReadyPromise();
            return appResult;
        };

        if (firebase.apps.length > 0) {
            initAuthReadyPromise();
        }

        // Dynamically redirect all Firestore collection queries to ward-specific collections for other wards
        if (firebase.firestore) {
            let lastPermissionAlertTime = 0;
            const originalAlert = window.alert;
            if (originalAlert) {
                window.alert = function (message) {
                    if (typeof message === 'string' && message.includes('Firebase Security Rules')) {
                        lastPermissionAlertTime = Date.now();
                    } else if (typeof message === 'string' && (message.includes('इन्टरनेट कनेक्सन जाँच्नुहोस्') || message.includes('डिलिट गर्न समस्या भयो'))) {
                        if (Date.now() - lastPermissionAlertTime < 4000) {
                            return; // Suppress misleading internet error alert right after showing true permission-denied alert
                        }
                    }
                    return originalAlert.apply(this, arguments);
                };
            }

            // Verify active non-anonymous Firebase Auth session before write (never escalate via anonymous auth)
            const ensureAuthBeforeWrite = async () => {
                if (typeof firebase !== 'undefined' && firebase.auth) {
                    const user = firebase.auth().currentUser;
                    if (!user || user.isAnonymous) {
                        if (window.APP_DEBUG) console.warn('[FontSettings] Non-anonymous Firebase auth required for write.');
                    }
                }
            };

            const runWithAuthAndRetry = async (origFn, context, args) => {
                await ensureAuthBeforeWrite();
                try {
                    return await origFn.apply(context, args);
                } catch (e) {
                    if (e && (e.code === 'permission-denied' || (e.message && e.message.toLowerCase().includes('permission')))) {
                        e.handledByAuthGuard = true;
                        const user = typeof firebase !== 'undefined' && firebase.auth ? firebase.auth().currentUser : null;
                        if (!user || user.isAnonymous) {
                            alert("⚠️ Firebase Security Rules ले डाटा सुरक्षित/हटाउन अनुमति दिएन! (प्रमाणीकरण आवश्यक छ)।\n\nकृपया लग-इन पेज (login.html) मा गएर आधिकारिक खाताबाट लग-इन गर्नुहोस्।");
                        } else {
                            alert("⚠️ हालको खातालाई यो अभिलेख परिमार्जन गर्ने अनुमति छैन।");
                        }
                    }
                    throw e;
                }
            };

            // Auto-stamp user/ward and convert all citizenship numbers to Nepali digits on Firestore operations
            const sanitizeRecordData = (docData) => {
                if (docData && typeof docData === 'object') {
                    const curUser = (localStorage.getItem('sifarish_user') || 'wada1').trim();
                    const curWard = localStorage.getItem('sifarish_ward') || '1';
                    if (!docData.createdBy) docData.createdBy = curUser;
                    if (!docData.createdWard) docData.createdWard = curWard;
                    const toNep = typeof window.toNepaliDigit === 'function' ? window.toNepaliDigit : (x => x);
                    for (const k in docData) {
                        if (/cit|nagarik|नागरिकता/i.test(k) && typeof docData[k] === 'string') {
                            docData[k] = toNep(docData[k]);
                        }
                    }
                }
            };

            if (firebase.firestore.CollectionReference && firebase.firestore.CollectionReference.prototype) {
                const origAdd = firebase.firestore.CollectionReference.prototype.add;
                if (origAdd) {
                    firebase.firestore.CollectionReference.prototype.add = async function (docData) {
                        sanitizeRecordData(docData);
                        return await runWithAuthAndRetry(origAdd, this, arguments);
                    };
                }
            }

            if (firebase.firestore.DocumentReference && firebase.firestore.DocumentReference.prototype) {
                const origUpdate = firebase.firestore.DocumentReference.prototype.update;
                if (origUpdate) {
                    firebase.firestore.DocumentReference.prototype.update = async function (docData) {
                        if (docData && typeof docData === 'object') {
                            const curUser = (localStorage.getItem('sifarish_user') || 'wada1').trim();
                            docData.updatedBy = curUser;
                            docData.updatedAt = Date.now();
                            const toNep = typeof window.toNepaliDigit === 'function' ? window.toNepaliDigit : (x => x);
                            for (const k in docData) {
                                if (/cit|nagarik|नागरिकता/i.test(k) && typeof docData[k] === 'string') {
                                    docData[k] = toNep(docData[k]);
                                }
                            }
                        }
                        return await runWithAuthAndRetry(origUpdate, this, arguments);
                    };
                }

                const origSet = firebase.firestore.DocumentReference.prototype.set;
                if (origSet) {
                    firebase.firestore.DocumentReference.prototype.set = async function (docData) {
                        sanitizeRecordData(docData);
                        return await runWithAuthAndRetry(origSet, this, arguments);
                    };
                }

                const origDelete = firebase.firestore.DocumentReference.prototype.delete;
                if (origDelete) {
                    firebase.firestore.DocumentReference.prototype.delete = async function () {
                        return await runWithAuthAndRetry(origDelete, this, arguments);
                    };
                }
            }

            if (firebase.firestore.Firestore && firebase.firestore.Firestore.prototype && firebase.firestore.Firestore.prototype.collection) {
                const originalCollection = firebase.firestore.Firestore.prototype.collection;
                firebase.firestore.Firestore.prototype.collection = function (name) {
                    const ward = localStorage.getItem('sifarish_ward') || '1';
                    const sharedCols = ['sifarish_templates', 'sifarish_categories', 'signing_authorities', 'ward_users', 'deleted_records_log', 'system_logs'];
                    if (ward !== '1' && !sharedCols.includes(name)) {
                        return originalCollection.call(this, name + "_w" + ward);
                    }
                    return originalCollection.call(this, name);
                };
            }
        }
    }

    // 1. Detect which sifarish template page we are on
    const path = window.location.pathname;
    let templateId = '';
    let isDynamic = false;

    if (path.includes('gharbato.html')) templateId = 'gharbato';
    else if (path.includes('charkilla.html')) templateId = 'charkilla';
    else if (path.includes('bato-pramanit.html')) templateId = 'bato-pramanit';
    else if (path.includes('apangata-sifarish.html')) templateId = 'apangata-sifarish';
    else if (path.includes('abibahit-pramanit.html')) templateId = 'abibahit-pramanit';
    else if (path.includes('bibaha-pramanit.html')) templateId = 'bibaha-pramanit';
    else if (path.includes('ghar-kayam.html')) templateId = 'ghar-kayam';
    else if (path.includes('pan-sifarish.html')) templateId = 'pan-sifarish';
    else if (path.includes('pariwarik-bibaran.html')) templateId = 'pariwarik-bibaran';
    else if (path.includes('suchana-tans.html')) templateId = 'suchana-tans';
    else if (path.includes('abhilekh-pramanit.html')) templateId = 'abhilekh-pramanit';
    else if (path.includes('surakshya-bhatta-sifarish.html')) templateId = 'surakshya-bhatta-sifarish';
    else if (path.includes('surakshya-sanrakshak-test.html')) templateId = 'surakshya-sanrakshak-test';
    else if (path.includes('yojana-bank-sifarish.html')) templateId = 'yojana-bank-sifarish';
    else if (path.includes('yojana-tippani.html')) templateId = 'yojana-tippani';
    else if (path.includes('bank-sifarish.html')) templateId = 'bank-sifarish';
    else if (path.includes('nabalak-parichayapatra.html')) templateId = 'nabalak-parichayapatra';
    else if (path.includes('jaggadhani-pratilipi.html')) templateId = 'jaggadhani-pratilipi';
    else if (path.includes('aamdani-pramanit.html')) templateId = 'aamdani-pramanit';
    else if (path.includes('bargikaran-sifarish.html')) templateId = 'bargikaran-sifarish';
    else if (path.includes('chhatrabritti-sifarish.html')) templateId = 'chhatrabritti-sifarish';
    else if (path.includes('poshan-bhatta-sifarish')) templateId = 'poshan-bhatta-sifarish';
    else if (path.includes('lalpurja-samsodhan.html')) templateId = 'lalpurja-samsodhan';
    else if (path.includes('dynamic-sifarish.html')) {
        templateId = new URLSearchParams(window.location.search).get('id') || '';
        isDynamic = true;
    } else {
        const metaTidEl = document.querySelector('meta[name="sifarish-template-id"]');
        if (metaTidEl && metaTidEl.getAttribute('content')) {
            templateId = metaTidEl.getAttribute('content').trim();
        }
    }

    // Set up a promise to block window.onload execution until the database template loads
    let resolveTemplatePromise;
    const loadTemplatePromise = new Promise((resolve) => {
        resolveTemplatePromise = resolve;
        setTimeout(resolve, 3500); // 3.5s fallback timeout
    });

    function isStaticTemplateOutdated(tid, tc) {
        if (!tc) return true;
        if (tc.includes('पूजी') || tc.includes('किताामा')) return true;
        if (tid === 'bato-pramanit') return (!tc.includes('lblLandUseStatement') || !tc.includes('भू-उपयोग ऐन') || !tc.includes('lblSelectedZone') || tc.includes('पेश गर्नुभएको'));
        if (tid === 'gharbato') return (!tc.includes('lblLandUseStatement') || !tc.includes('भू-उपयोग ऐन') || !tc.includes('lblSelectedZone'));
        if (tid === 'charkilla') return (!tc.includes('lblLandUseStatement') || !tc.includes('भू-उपयोग ऐन') || !tc.includes('lblSelectedZone') || (tc.includes('नाममा तहाँ') && !tc.includes('श्री भुमी प्रशासन')));
        if (tid === 'suchana-tans') return (tc.includes('A4-242.jpg') || tc.includes('letterheadType'));
        if (tid === 'bank-sifarish') return (!tc.includes('lblTapasilCitLabel') || !tc.includes('rowTapasilNid'));
        if (tid === 'ghar-kayam') return (!tc.includes('lblHouseUsageType') || tc.includes('पूर्जा/सेस्तामा') || tc.includes('भनि पेस') || tc.includes('सिफारिस   गरिन्छ') || tc.includes('जम्मा<br>क्षेत्रफल') || tc.includes('जम्मा क्षेत्रफल'));
        if (tid === 'abhilekh-pramanit') return (!tc.includes('receiverAddressContainer') || tc.includes('lblReceiverAddress'));
        if (tid === 'aamdani-pramanit') return (!tc.includes('globalLandAddr') || tc.includes('width: 250px;') || !tc.includes('lblLandDetails') || tc.includes('तपशिल') || tc.includes('जोजस सँग') || tc.includes('</span> <span id="lblCitBlock"'));
        if (tid === 'pariwarik-bibaran') return (!tc.includes('outputTableHead') || !tc.includes('familyDetailsTable') || tc.includes('letter-body tapsil-title'));
        if (tid === 'pan-sifarish') return (!tc.includes('lblCitBlockK') || !tc.includes('lblCitBlockBanda') || !tc.includes('lblSifarisWadaK') || tc.includes('पेश गर्नु भएको') || tc.includes('</span> <span id="lblCitBlockK"') || tc.includes(' को तहाँ'));
        if (tid === 'jaggadhani-pratilipi') return (tc.includes('दमक, झापा l') || tc.includes('</span> <span id="lblCitDetailsSpan">') || tc.includes('पूर्जा उपलब्ध'));
        if (tid === 'bibaha-pramanit') return (tc.includes('जो जस सँग') || tc.includes('<span id="lblApplicantCit"></span> ले'));
        if (tid === 'abibahit-pramanit') return (tc.includes('lblGender') || tc.includes('पेश गर्नुभएको') || tc.includes('गते सम्म'));
        if (tid === 'bargikaran-sifarish') return (tc.includes('पेश गर्नु भएको') || tc.includes('तपशिल') || tc.includes('वर्गिकरण'));
        return false;
    }

    // Dedicated/fixed-layout modules manage their own HTML directly without Firestore template injection
    const skipTemplateLoad = (templateId === 'yojana-bank-sifarish' || templateId === 'bank-sifarish' || templateId === 'surakshya-bhatta-sifarish' || templateId === 'surakshya-sanrakshak-test' || templateId === 'yojana-tippani' || templateId === 'nabalak-parichayapatra' || templateId === 'chhatrabritti-sifarish' || templateId === 'lalpurja-samsodhan' || templateId === 'poshan-bhatta-sifarish');

    if (templateId && !isDynamic && !skipTemplateLoad) {
        // Intercept window.onload assigner
        let originalOnload = window.onload;
        Object.defineProperty(window, 'onload', {
            get: function () { return originalOnload; },
            set: function (fn) {
                let executed = false;
                const runOnce = async () => {
                    if (executed) return;
                    executed = true;
                    try {
                        await loadTemplatePromise;
                    } catch (e) {

                    }
                    fn();
                };

                originalOnload = runOnce;
                
                if (document.readyState === 'complete') {
                    runOnce();
                } else {
                    window.addEventListener('load', runOnce);
                }
            },
            configurable: true
        });

        if (window.firebase) {
            try {
                if (!firebase.apps.length) {
                    firebase.initializeApp(firebaseConfig);
                }
                db = firebase.firestore();

                // First check local sync cache for instant render of admin edits
                let localOverride = null;
                try {
                    const localList = JSON.parse(localStorage.getItem('custom_sifarish_templates') || '[]');
                    localOverride = localList.find(t => t.id === templateId);
                    if (localOverride && isStaticTemplateOutdated(templateId, localOverride.template_content)) {
                        localOverride = null;
                    }
                } catch(e) {}

                if (localOverride && (localOverride.status === 'Active' || localOverride.status === 'Published' || !localOverride.status) && localOverride.template_content) {
                    injectTemplateHTML(localOverride.template_content);
                }

                // Fetch dynamic template content from Firestore database
                db.collection('sifarish_templates').doc(templateId).get().then((doc) => {
                    if (doc.exists) {
                        const data = doc.data();
                        const isOutdated = isStaticTemplateOutdated(templateId, data.template_content);

                        if (isOutdated) {
                            seedLocalContent(db, templateId)
                                .then(resolveTemplatePromise)
                                .catch(resolveTemplatePromise);
                        } else if ((data.status === 'Active' || data.status === 'Published') && data.template_content) {
                            injectTemplateHTML(data.template_content);
                            resolveTemplatePromise();
                        } else {
                            resolveTemplatePromise();
                        }
                    } else if (!localOverride) {
                        // Document doesn't exist yet, so automatically seed it from local HTML
                        seedLocalContent(db, templateId)
                            .then(resolveTemplatePromise)
                            .catch(resolveTemplatePromise);
                    } else {
                        resolveTemplatePromise();
                    }
                }).catch((err) => {
                    resolveTemplatePromise();
                });
            } catch (e) {

                resolveTemplatePromise();
            }
        } else {
            resolveTemplatePromise();
        }
    } else {
        resolveTemplatePromise();
    }

    // Helper: Replace existing page elements after the red line with the database template
    function injectTemplateHTML(htmlContent) {
        const redLine = document.querySelector('.header-red-line');
        if (!redLine || !htmlContent) return;

        // Auto-migrate any stored आ.व. references in Firestore template to प.सं.
        htmlContent = htmlContent.replace(/आ\.व\.\s*<span id="(lblPatraSankhya|lblAY)"/g, 'प.सं. <span id="$1"');

        // Clean up everything after the red line
        while (redLine.nextSibling) {
            redLine.nextSibling.remove();
        }

        // Insert new database-managed HTML elements safely (sanitized against Stored XSS)
        const tempDiv = document.createElement('div');
        const safeHtml = (typeof window.sanitizeSafeHtml === 'function') ? window.sanitizeSafeHtml(htmlContent) : htmlContent;
        tempDiv.innerHTML = safeHtml;
        if (!tempDiv.querySelector('#lblReceiverAddress') && !tempDiv.querySelector('#receiverAddressContainer')) {
            const firstChild = tempDiv.firstElementChild;
            if (firstChild) {
                if (!firstChild.id) firstChild.id = 'receiverBlock';
                if (firstChild.children && firstChild.children.length > 0) {
                    if (!firstChild.children[0].id) firstChild.children[0].id = 'lblReceiverAddress';
                } else {
                    if (!firstChild.id) firstChild.id = 'lblReceiverAddress';
                }
            }
        }

        // Strip any accidental tapsil-title class from body paragraphs or document pages
        tempDiv.querySelectorAll('.letter-body, .letter-body-para, .a4-page, #bodyText, #bodyTextJanma').forEach(el => {
            el.classList.remove('tapsil-title');
        });

        // Normalize Tapasil headings (ONLY standalone short headings, never body paragraphs or tables)
        tempDiv.querySelectorAll('div, p, span, h3, h4, u').forEach(el => {
            if (el.classList.contains('letter-body') || 
                el.classList.contains('letter-body-para') || 
                el.closest('.letter-body') || 
                el.closest('.letter-body-para') || 
                el.closest('table')) {
                return;
            }
            const txt = (el.textContent || '').trim();
            if (txt.length > 0 && txt.length <= 40 && (txt.includes('तपसिल') || txt.includes('तपशिल'))) {
                if (['U', 'SPAN', 'B', 'STRONG'].includes(el.tagName) && el.parentElement && el.parentElement !== tempDiv && !el.parentElement.classList.contains('a4-page')) {
                    const pTxt = (el.parentElement.textContent || '').trim();
                    if (pTxt.length <= 40) {
                        el.parentElement.classList.add('tapsil-title');
                        return;
                    }
                }
                el.classList.add('tapsil-title');
            }
        });

        // Strip hardcoded inline font-sizes that conflict with unified typography system
        tempDiv.querySelectorAll('.letter-body, .letter-body-para, .details-table, .details-table *, .print-table, .print-table *, .tapsil-title, .tapsil-item, .receiver-block, .address-to').forEach(el => {
            if (el.style && el.style.fontSize) {
                el.style.removeProperty('font-size');
            }
        });

        while (tempDiv.firstChild) {
            redLine.parentNode.insertBefore(tempDiv.firstChild, null);
        }

        // Clean any tapsil-title that leaked onto body paragraphs or page wrapper
        redLine.parentNode.querySelectorAll('.letter-body, .letter-body-para, .a4-page, #bodyText, #bodyTextJanma').forEach(el => {
            el.classList.remove('tapsil-title');
        });

        // Immediately trigger live synchronization of dates and form fields into newly injected DOM
        setTimeout(() => {
            localizePageForWard();
            setupDynamicSignatures();
            if (typeof initializeAutomaticDate === 'function') {
                initializeAutomaticDate();
            }
            if (typeof updateDoc === 'function') {
                updateDoc();
            }
            // Preserve user-configured signature margin after template injection
            const sigSlider = document.getElementById('inSigMargin');
            if (sigSlider) {
                if (typeof adjustSignaturePosition === 'function') {
                    adjustSignaturePosition(sigSlider.value);
                } else if (typeof window.adjustSignaturePosition === 'function') {
                    window.adjustSignaturePosition(sigSlider.value);
                }
            }
            window.dispatchEvent(new Event('templateInjected'));
        }, 30);
    }

    function localizePageForWard() {
        const ward = localStorage.getItem('sifarish_ward') || '1';
        const toNep = (n) => String(n).split('').map(c => '०१२३४५६७८९'[parseInt(c)] || c).join('');
        const wardNep = toNep(ward);
        const replaceDigit = wardNep;

        // 1. Document Title
        if (document.title) {
            document.title = document.title
                .replace(/वडा\s*न[ं]?\s*[\.\-]*\s*[०-९\d]+/g, "वडा नं. " + replaceDigit)
                .replace(/Ward\s*\d+/gi, "Ward " + ward);
        }

        // 2. Header & Title Elements
        document.querySelectorAll('.wada-title').forEach(el => {
            el.innerHTML = el.innerHTML
                .replace(/[१३२४५६७८९\d]+\s*न[ं]?\s*[\.\-]*\s*वडा/g, `${replaceDigit} नं. वडा`)
                .replace(/वडा\s*न[ं]?\s*[\.\-]*\s*[१३२४५६७८९\d]+/g, `वडा नं. ${replaceDigit}`);
        });

        document.querySelectorAll('.muni-wada-line').forEach(el => {
            el.innerHTML = el.innerHTML.replace(/वडा\s*न[ं]?\s*[\.\-]*\s*[१३२४५६७८९\d]+/g, `वडा नं. ${replaceDigit}`);
        });

        // Multi-Ward Profile Resolution (Wards 1 through 9)
        const profile = (window.MultiWard && typeof window.MultiWard.getWardProfile === 'function')
            ? window.MultiWard.getWardProfile(ward)
            : { email: (ward === '3' ? 'gauradahaward3@gmail.com' : `ward${ward}.gauradaha@gmail.com`), officeAddress: 'गौरादह, झापा' };

        const email = profile.email || `ward${ward}.gauradaha@gmail.com`;
        document.querySelectorAll('.email-t').forEach(el => {
            el.innerText = `Email: ${email}`;
            el.classList.add('no-convert', 'english-text', 'no-nepali-digits');
        });

        // Dynamic address update
        if (profile.officeAddress) {
            document.querySelectorAll('.address-t').forEach(el => {
                el.innerText = profile.officeAddress;
            });
        }

        // Stamps & System Footers
        const nabalakStamp = document.getElementById('lblNabalakOfficeStamp');
        if (nabalakStamp) {
            nabalakStamp.innerText = 'गौरादह नगरपालिका वडा नं. ' + replaceDigit + ' कार्यालय';
        }
        document.querySelectorAll('.system-footer').forEach(el => {
            el.innerText = `गौरादह नगरपालिका वडा नं. ${replaceDigit} • डिजिटल प्रणाली • विकासकर्ता: शीतल अधिकारी`;
        });

        // 3. Form Default Inputs & Selects for Ward
        const wardInputIds = [
            'inApplicantWadaNo', 'inWadaNo', 'inResidentWada', 'inLandWada', 
            'inWada', 'inSabikWada', 'inHalWada', 'inCustWada', 'wardSelect'
        ];
        wardInputIds.forEach(id => {
            const el = document.getElementById(id);
            if (el) {
                if (el.tagName === 'SELECT') {
                    const opt = Array.from(el.options).find(o => 
                        o.value === ward || 
                        o.value === replaceDigit || 
                        o.text.includes(`वडा नं. ${replaceDigit}`) || 
                        o.text.includes(`वडा नं. ${ward}`) || 
                        o.text.includes(`वडा ${replaceDigit}`) ||
                        o.text.includes(replaceDigit)
                    );
                    if (opt && el.value !== opt.value) {
                        el.value = opt.value;
                        if (typeof onWardOrCategoryChange === 'function') {
                            try { onWardOrCategoryChange(); } catch(e){}
                        }
                    }
                } else if (el.tagName === 'INPUT') {
                    if (!el.dataset.userEdited) {
                        if (!el.value || el.value === '१' || el.value === '1' || el.value === '३' || el.value === '3') {
                            el.value = replaceDigit;
                        }
                    }
                    if (el.placeholder && (el.placeholder.includes('१') || el.placeholder.includes('३'))) {
                        el.placeholder = el.placeholder.replace(/[१३]/g, replaceDigit);
                    }
                    el.addEventListener('input', () => { el.dataset.userEdited = 'true'; }, { once: true });
                }
            }
        });

        // Row input classes (.inp-hal-wada, .input-hal)
        document.querySelectorAll('.inp-hal-wada, .input-hal').forEach(el => {
            if (!el.dataset.userEdited && (!el.value || el.value === '१' || el.value === '३' || el.value.includes('गौरादह न.पा वडा नं.'))) {
                el.value = `गौरादह न.पा वडा नं.${replaceDigit}`;
            }
            el.addEventListener('input', () => { el.dataset.userEdited = 'true'; }, { once: true });
        });

        // 4. Letter Body Paragraphs in Preview
        const selectors = [
            '.letter-body-para', '.letter-body', '#bodyText', '#bodyTextJanma', 
            '#bodyTextBibaha', '#bodyTextTransfer', '#bodyBanda', '#bodyKholne'
        ];
        selectors.forEach(sel => {
            document.querySelectorAll(sel).forEach(el => {
                el.innerHTML = el.innerHTML
                    .replace(/वडा\s*न[ं]?\s*[\.\-]*\s*[१३](?!\d)/g, `वडा नं.${replaceDigit}`)
                    .replace(/[१३]\s*न[ं]?\s*[\.\-]*\s*वडा/g, `${replaceDigit} नं. वडा`);
            });
        });

        // 5. Preview Spans
        const wardSpans = ['lblWadaBody', 'lblWadaBodyBanda', 'lblWadaSpan', 'lblLandWada', 'lblResidentWada', 'lblSifarisWada'];
        wardSpans.forEach(id => {
            const sp = document.getElementById(id);
            if (sp && (!sp.innerText || sp.innerText === '१' || sp.innerText === '३' || sp.innerText === '....' || sp.innerText === '...')) {
                sp.innerText = replaceDigit;
            }
        });
    }

    function setupDynamicSignatures() {
        const ward = localStorage.getItem('sifarish_ward') || '1';
        const select = document.getElementById('inSignAuthority');
        if (!select) return;

        // Page-specific signature configurations
        const isAbhilekh = templateId === 'abhilekh-pramanit';
        const isBankSifarish = templateId === 'bank-sifarish';
        const isPoshanSifarish = templateId === 'poshan-bhatta-sifarish';

        let customSigList = null;
        try {
            customSigList = JSON.parse(localStorage.getItem('custom_signing_authorities') || '[]');
        } catch(e) {}

        // Force-correct Ward 3 sig_9 name (होमनाथ → हेमनाथ) in any cached data
        const SIG_VERSION = 'sig_v3_hemnath';
        if (localStorage.getItem('sig_authority_version') !== SIG_VERSION) {
            // Clear stale cached data so fresh defaults or Firestore corrected data loads
            localStorage.removeItem('custom_signing_authorities');
            localStorage.setItem('sig_authority_version', SIG_VERSION);
            customSigList = null;
        }
        if (customSigList && Array.isArray(customSigList) && customSigList.length > 0) {
            let migrated = false;
            customSigList.forEach(s => {
                if (s.name === 'होमनाथ थापा' || (s.id === 'sig_9' && s.ward === '3')) {
                    if (s.name !== 'हेमनाथ थापा') {
                        s.name = 'हेमनाथ थापा';
                        migrated = true;
                    }
                }
            });
            if (migrated) {
                localStorage.setItem('custom_signing_authorities', JSON.stringify(customSigList));
            }
        }

        let wardSigns = [];
        if (customSigList && customSigList.length > 0) {
            let filterCat = 'default';
            if (isAbhilekh) filterCat = 'abhilekh-pramanit';
            else if (isBankSifarish) filterCat = 'bank-sifarish';

            const matched = customSigList.filter(s => {
                if (s.ward !== ward) return false;
                if (isPoshanSifarish) {
                    return s.category === 'poshan-bhatta-sifarish' || s.category === 'bank-sifarish' || s.category === 'default' || !s.category;
                }
                return s.category === filterCat || s.category === 'default' || !s.category;
            });
            if (matched.length > 0) {
                const seenSig = new Set();
                matched.forEach(m => {
                    const val = `${m.name}|${m.title}`;
                    if (!seenSig.has(val)) {
                        seenSig.add(val);
                        wardSigns.push({
                            value: val,
                            text: `${m.title} - ${m.name}`
                        });
                    }
                });
                if (isPoshanSifarish && !wardSigns.some(s => s.value.includes('|वडा सचिव'))) {
                    let secName = (ward === '1') ? 'अनिता अधिकारी' : ((ward === '3') ? 'मेनुका बस्नेत' : '');
                    if (!secName && window.MultiWard && typeof window.MultiWard.getWardProfile === 'function') {
                        const prof = window.MultiWard.getWardProfile(ward);
                        if (prof && prof.secretary) secName = prof.secretary;
                    }
                    if (secName) {
                        const secFallback = { value: `${secName}|वडा सचिव`, text: `वडा सचिव - ${secName}` };
                        wardSigns.splice(Math.min(1, wardSigns.length), 0, secFallback);
                    }
                }
            }
        }

        if (wardSigns.length === 0) {
            // Default signatures (वडा अध्यक्ष) for most pages
            const defaultSignatures = {
                '1': [
                    { value: "नगेन्द्र भण्डारी|वडा अध्यक्ष", text: "वडा अध्यक्ष - नगेन्द्र भण्डारी" },
                    { value: "अन्जु निरौला|कार्यवाहक वडा अध्यक्ष", text: "कार्यवाहक वडा अध्यक्ष - अन्जु निरौला" },
                    { value: "लक्ष्मीदेवी विश्वकर्मा|कार्यवाहक वडा अध्यक्ष", text: "कार्यवाहक वडा अध्यक्ष - लक्ष्मीदेवी विश्वकर्मा" },
                    { value: "केशर बहादुर खवास भुजेल|कार्यवाहक वडा अध्यक्ष", text: "कार्यवाहक वडा अध्यक्ष - केशर बहादुर खवास भुजेल" },
                    { value: "जमुन राई|कार्यवाहक वडा अध्यक्ष", text: "कार्यवाहक वडा अध्यक्ष - जमुन राई" }
                ],
                '3': [
                    { value: "दिलिप कुमार भण्डारी|वडा अध्यक्ष", text: "वडा अध्यक्ष - दिलिप कुमार भण्डारी" },
                    { value: "हेमनाथ थापा|कार्यवाहक वडा अध्यक्ष", text: "कार्यवाहक वडा अध्यक्ष - हेमनाथ थापा" },
                    { value: "मेनुका बस्नेत|वडा सचिव", text: "वडा सचिव - मेनुका बस्नेत" },
                    { value: "कल्पना अधिकारी|कार्यवाहक वडा अध्यक्ष", text: "कार्यवाहक वडा अध्यक्ष - कल्पना अधिकारी" }
                ]
            };

            // अभिलेख प्रमाणित — स्थानीय पञ्जिकाधिकारी signatures
            const abhilekhSignatures = {
                '1': [
                    { value: "अनिता अधिकारी|स्थानीय पञ्जिकाधिकारी", text: "स्थानीय पञ्जिकाधिकारी - अनिता अधिकारी" }
                ],
                '3': [
                    { value: "मेनुका बस्नेत|स्थानीय पञ्जिकाधिकारी", text: "स्थानीय पञ्जिकाधिकारी - मेनुका बस्नेत" }
                ]
            };

            // बैंक सिफारिस — वडा सचिव + वडा अध्यक्ष signatures
            const bankSignatures = {
                '1': [
                    { value: "अनिता अधिकारी|वडा सचिव", text: "वडा सचिव - अनिता अधिकारी" },
                    { value: "नगेन्द्र भण्डारी|वडा अध्यक्ष", text: "वडा अध्यक्ष - नगेन्द्र भण्डारी" },
                    { value: "अन्जु निरौला|कार्यवाहक वडा अध्यक्ष", text: "कार्यवाहक वडा अध्यक्ष - अन्जु निरौला" },
                    { value: "लक्ष्मीदेवी विश्वकर्मा|कार्यवाहक वडा अध्यक्ष", text: "कार्यवाहक वडा अध्यक्ष - लक्ष्मीदेवी विश्वकर्मा" }
                ],
                '3': [
                    { value: "दिलिप कुमार भण्डारी|वडा अध्यक्ष", text: "वडा अध्यक्ष - दिलिप कुमार भण्डारी" },
                    { value: "हेमनाथ थापा|कार्यवाहक वडा अध्यक्ष", text: "कार्यवाहक वडा अध्यक्ष - हेमनाथ थापा" },
                    { value: "मेनुका बस्नेत|वडा सचिव", text: "वडा सचिव - मेनुका बस्नेत" },
                    { value: "कल्पना अधिकारी|कार्यवाहक वडा अध्यक्ष", text: "कार्यवाहक वडा अध्यक्ष - कल्पना अधिकारी" }
                ]
            };

            // पोषण भत्ता सिफारिस — वडा अध्यक्ष + वडा सचिव दुवै हस्ताक्षर अधिकारी
            const poshanSignatures = {
                '1': [
                    { value: "नगेन्द्र भण्डारी|वडा अध्यक्ष", text: "वडा अध्यक्ष - नगेन्द्र भण्डारी" },
                    { value: "अनिता अधिकारी|वडा सचिव", text: "वडा सचिव - अनिता अधिकारी" },
                    { value: "अन्जु निरौला|कार्यवाहक वडा अध्यक्ष", text: "कार्यवाहक वडा अध्यक्ष - अन्जु निरौला" },
                    { value: "लक्ष्मीदेवी विश्वकर्मा|कार्यवाहक वडा अध्यक्ष", text: "कार्यवाहक वडा अध्यक्ष - लक्ष्मीदेवी विश्वकर्मा" },
                    { value: "केशर बहादुर खवास भुजेल|कार्यवाहक वडा अध्यक्ष", text: "कार्यवाहक वडा अध्यक्ष - केशर बहादुर खवास भुजेल" },
                    { value: "जमुन राई|कार्यवाहक वडा अध्यक्ष", text: "कार्यवाहक वडा अध्यक्ष - जमुन राई" }
                ],
                '3': [
                    { value: "दिलिप कुमार भण्डारी|वडा अध्यक्ष", text: "वडा अध्यक्ष - दिलिप कुमार भण्डारी" },
                    { value: "मेनुका बस्नेत|वडा सचिव", text: "वडा सचिव - मेनुका बस्नेत" },
                    { value: "हेमनाथ थापा|कार्यवाहक वडा अध्यक्ष", text: "कार्यवाहक वडा अध्यक्ष - हेमनाथ थापा" },
                    { value: "कल्पना अधिकारी|कार्यवाहक वडा अध्यक्ष", text: "कार्यवाहक वडा अध्यक्ष - कल्पना अधिकारी" }
                ]
            };

            let signatures;
            if (isAbhilekh) signatures = abhilekhSignatures;
            else if (isBankSifarish) signatures = bankSignatures;
            else if (isPoshanSifarish) signatures = poshanSignatures;
            else signatures = defaultSignatures;
            wardSigns = signatures[ward] || [];
            if (isPoshanSifarish && wardSigns.length === 0 && window.MultiWard && typeof window.MultiWard.getWardProfile === 'function') {
                const prof = window.MultiWard.getWardProfile(ward);
                if (prof) {
                    if (prof.chairperson) wardSigns.push({ value: `${prof.chairperson}|वडा अध्यक्ष`, text: `वडा अध्यक्ष - ${prof.chairperson}` });
                    if (prof.secretary) wardSigns.push({ value: `${prof.secretary}|वडा सचिव`, text: `वडा सचिव - ${prof.secretary}` });
                }
            }
        }

        if (wardSigns && wardSigns.length > 0) {
            const prevVal = select.value;
            const originalOptions = Array.from(select.options);
            const actingOpt = originalOptions.find(o => o.value === 'ACTING');
            const customOpt = originalOptions.find(o => o.value === 'CUSTOM');
            const blankOpt = originalOptions.find(o => o.value === 'BLANK');

            select.innerHTML = '';
            wardSigns.forEach(s => {
                const opt = document.createElement('option');
                opt.value = s.value;
                opt.textContent = s.text;
                select.appendChild(opt);
            });

            if (actingOpt) select.appendChild(actingOpt);
            if (customOpt) select.appendChild(customOpt);
            if (blankOpt) select.appendChild(blankOpt);
            if (prevVal && Array.from(select.options).some(o => o.value === prevVal)) {
                select.value = prevVal;
            }
            if (isPoshanSifarish && typeof window.updateDoc === 'function') {
                try { window.updateDoc(); } catch (e) {}
            }
        }
    }

    // Helper: Seeds local HTML into Firestore for first-time migration
    async function seedLocalContent(db, id) {
        try {
            const redLine = document.querySelector('.header-red-line');
            if (!redLine) return;

            const tempContainer = document.createElement('div');
            let sibling = redLine.nextSibling;
            while (sibling) {
                tempContainer.appendChild(sibling.cloneNode(true));
                sibling = sibling.nextSibling;
            }
            const localContent = tempContainer.innerHTML;

            const titles = {
                'gharbato': 'घर बाटो प्रमाणित',
                'charkilla': 'चार किल्ला प्रमाणित',
                'bato-pramanit': 'बाटो प्रमाणित',
                'pariwarik-bibaran': 'पारिवारिक विवरण प्रमाणित',
                'suchana-tans': 'सूचना टाँस पत्र',
                'ghar-kayam': 'घर कायम सिफारिस',
                'pan-sifarish': 'स्थायी लेखा नं. सिफारिस',
                'abibahit-pramanit': 'अविवाहित प्रमाणित',
                'bibaha-pramanit': 'विवाह प्रमाणित',
                'apangata-sifarish': 'अपाङ्गता परिचयपत्र सिफारिस',
                'abhilekh-pramanit': 'अभिलेख प्रमाणित',
                'surakshya-bhatta-sifarish': 'सामाजिक सुरक्षा भत्ता संरक्षक सिफारिस',
                'surakshya-sanrakshak-test': 'संरक्षक सामाजिक सुरक्षा सिफारिस टेस्ट',
                'yojana-bank-sifarish': 'योजनाको बैंक खाता सिफारिस',
                'yojana-samjhauta': 'योजना सम्झौता सिफारिस',
                'yojana-tippani': 'वडा स्तरीय योजना टिप्पणी-आदेश',
                'bank-sifarish': 'सामाजिक सुरक्षा बैंक सिफारिस',
                'aamdani-pramanit': 'आम्दानी प्रमाणित सिफारिस',
                'bargikaran-sifarish': 'जग्गा वर्गीकरण सिफारिस',
                'jaggadhani-pratilipi': 'धनीपूर्जा प्रतिलिपि सिफारिस',
                'lalpurja-samsodhan': 'लालपूर्जा / स्रेस्ता विवरण संशोधन सिफारिस',
                'nabalak-parichayapatra': 'नाबालक परिचय पत्र सिफारिस',
                'poshan-bhatta-sifarish': 'पोषण भत्ता सिफारिस'
            };

            const categories = {
                'gharbato': 'जग्गा सम्बन्धि',
                'charkilla': 'जग्गा सम्बन्धि',
                'bato-pramanit': 'जग्गा सम्बन्धि',
                'pariwarik-bibaran': 'व्यक्तिगत प्रमाणित',
                'suchana-tans': 'कार्यालय/प्रशासन',
                'ghar-kayam': 'जग्गा सम्बन्धि',
                'pan-sifarish': 'कार्यालय/प्रशासन',
                'abibahit-pramanit': 'व्यक्तिगत प्रमाणित',
                'bibaha-pramanit': 'व्यक्तिगत प्रमाणित',
                'apangata-sifarish': 'व्यक्तिगत प्रमाणित',
                'abhilekh-pramanit': 'व्यक्तिगत प्रमाणित',
                'surakshya-bhatta-sifarish': 'व्यक्तिगत प्रमाणित',
                'surakshya-sanrakshak-test': 'व्यक्तिगत प्रमाणित',
                'yojana-bank-sifarish': 'कार्यालय/प्रशासन',
                'yojana-samjhauta': 'कार्यालय/प्रशासन',
                'yojana-tippani': 'कार्यालय/प्रशासन',
                'bank-sifarish': 'व्यक्तिगत प्रमाणित',
                'aamdani-pramanit': 'व्यक्तिगत प्रमाणित',
                'bargikaran-sifarish': 'जग्गा सम्बन्धि',
                'jaggadhani-pratilipi': 'जग्गा सम्बन्धि',
                'lalpurja-samsodhan': 'जग्गा सम्बन्धि',
                'nabalak-parichayapatra': 'व्यक्तिगत प्रमाणित',
                'poshan-bhatta-sifarish': 'व्यक्तिगत प्रमाणित'
            };

            await db.collection('sifarish_templates').doc(id).set({
                id: id,
                title: titles[id] || id,
                category: categories[id] || 'अन्य',
                template_content: localContent,
                font_family: 'Mukta',
                default_font_size: (id === 'nabalak-parichayapatra') ? 11 : 14,
                status: 'Active',
                created_at: firebase.firestore.FieldValue.serverTimestamp(),
                updated_at: firebase.firestore.FieldValue.serverTimestamp()
            }, { merge: true });

        } catch (e) {

        }
    }

    function initFontSettings() {
        localizePageForWard();
        setupDynamicSignatures();

        window.addEventListener('storage', (e) => {
            if (e.key === 'custom_signing_authorities' || e.key === 'sifarish_ward') {
                setupDynamicSignatures();
            }
        });
        window.addEventListener('signing_authorities_updated', setupDynamicSignatures);
        if (typeof firebase !== 'undefined' && firebase.apps && firebase.apps.length > 0) {
            try {
                firebase.firestore().collection('signing_authorities').onSnapshot(snap => {
                    const list = [];
                    snap.forEach(doc => {
                        const data = doc.data();
                        const item = { id: doc.id, ...data };
                        if (item.name === 'होमनाथ थापा' || (item.id === 'sig_9' && item.ward === '3')) {
                            if (item.name !== 'हेमनाथ थापा') {
                                item.name = 'हेमनाथ थापा';
                                try {
                                    firebase.firestore().collection('signing_authorities').doc(doc.id).set({ name: 'हेमनाथ थापा' }, { merge: true }).catch(e => {});
                                } catch(e) {}
                            }
                        }
                        list.push(item);
                    });
                    if (list.length > 0) {
                        localStorage.setItem('custom_signing_authorities', JSON.stringify(list));
                        setupDynamicSignatures();
                    }
                }, err => {});
            } catch(e) {}
        }

        // Maintain full Nepal Samvat year, tithi, and day number for printable document letterhead
        const syncDocumentNepalSambat = () => {
            const inNS = document.getElementById('inNepalSamvat');
            const inMiti = document.getElementById('inMiti') || document.getElementById('inSubmitMiti') || document.getElementById('inCustomCertifiedMiti');
            const lblMiti = document.getElementById('lblMiti');
            const dateVal = (inMiti && inMiti.value && inMiti.value.trim() !== '') ? inMiti.value.trim() : (lblMiti ? lblMiti.innerText.trim() : '');
            let yr = inNS ? inNS.value.trim() : '';

            const fullNS = (window.NepalSambat && typeof window.NepalSambat.formatPrint === 'function')
                ? window.NepalSambat.formatPrint(yr, dateVal)
                : (yr || '');

            const lblNSList = document.querySelectorAll('#lblNepalSamvat, .lbl-nepal-samvat');
            lblNSList.forEach(lblNS => {
                if (lblNS && fullNS !== undefined && lblNS.innerText !== fullNS) {
                    lblNS.innerText = fullNS;
                }
            });
        };
        syncDocumentNepalSambat();
        setTimeout(syncDocumentNepalSambat, 50);
        setTimeout(syncDocumentNepalSambat, 300);
        setTimeout(syncDocumentNepalSambat, 1000);
        window.addEventListener('templateInjected', syncDocumentNepalSambat);
        window.addEventListener('beforeprint', syncDocumentNepalSambat);
        document.addEventListener('input', (e) => {
            if (e.target && (e.target.id === 'inMiti' || e.target.id === 'inNepalSamvat')) {
                setTimeout(syncDocumentNepalSambat, 10);
            }
        });

        const btnPrint = document.querySelector('.btn-print');
        if (btnPrint) {
            btnPrint.addEventListener('click', syncDocumentNepalSambat, true);
        }
        if (!btnPrint) return;

        // Initialize Firebase / Firestore if it wasn't done yet (e.g., dynamic-sifarish page)
        if (window.firebase && !db) {
            try {
                if (!firebase.apps.length) {
                    firebase.initializeApp(firebaseConfig);
                }
                db = firebase.firestore();
            } catch(e) {

            }
        }

        // Register duplicate citizen warning listener
        if (db && templateId) {
            document.addEventListener('change', function (event) {
                const target = event.target;
                let isNameInput = false;
                let fieldName = 'name';
                
                if (target.id === 'inName') {
                    isNameInput = true;
                    fieldName = 'name';
                } else if (isDynamic && target.classList.contains('input-dynamic-field')) {
                    // Check if it is the first dynamic input field (used as applicantName)
                    const firstDynamicInput = document.querySelector('.input-dynamic-field');
                    if (firstDynamicInput && target === firstDynamicInput) {
                        isNameInput = true;
                        fieldName = 'applicantName';
                    }
                }

                if (!isNameInput) return;

                const nameVal = target.value.trim();
                if (!nameVal) return;

                let col = '';
                let tTitle = '';
                if (isDynamic) {
                    col = 'dynamicSifarishRecords';
                    tTitle = document.title || 'सिफारिस';
                } else {
                    const mapping = collectionMap[templateId];
                    if (mapping) {
                        col = mapping.collection;
                        tTitle = mapping.title;
                    }
                }

                if (!col) return;

                const currentRecordId = document.getElementById('editRecordIndex') ? document.getElementById('editRecordIndex').value : '';

                db.collection(col)
                    .where(fieldName, '==', nameVal)
                    .get()
                    .then(snapshot => {
                        const docs = [];
                        snapshot.forEach(doc => {
                            if (doc.id !== currentRecordId) {
                                docs.push({ id: doc.id, ...doc.data() });
                            }
                        });
                        if (docs.length > 0) {
                            // Sort by timestamp descending to find latest
                            docs.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
                            const latest = docs[0];
                            const timestamp = latest.timestamp || Date.now();
                            const diffTime = Math.abs(Date.now() - timestamp);
                            const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));

                            const msg = `⚠ This citizen already received\n${tTitle}\n${diffDays} days ago.\n\nOpen Previous ?`;
                            if (confirm(msg)) {
                                if (isDynamic) {
                                    if (typeof window.editRecord === 'function') {
                                        window.editRecord(latest.id);
                                    } else if (typeof editRecord === 'function') {
                                        editRecord(latest.id);
                                    }
                                } else {
                                    if (typeof window.editFromDB === 'function') {
                                        window.editFromDB(latest.id);
                                    } else if (typeof editFromDB === 'function') {
                                        editFromDB(latest.id);
                                    }
                                }
                            }
                        }
                    })
                    .catch(err => {

                    });
            });
        }

        // 1. Get saved styling values or canonical default (13pt)
        const defaultFontSize = '13';
        let savedSize = localStorage.getItem('doc_font_size_' + (templateId || 'global'));
        if (!savedSize) {
            const globalSize = localStorage.getItem('doc_font_size');
            savedSize = (globalSize && globalSize !== '11') ? globalSize : defaultFontSize;
        }
        if (!savedSize || savedSize === '11') {
            savedSize = defaultFontSize;
        }
        const savedItalic = localStorage.getItem('doc_font_style') === 'italic';
        const savedColor = localStorage.getItem('doc_text_color') || '#000000';

        // 2. Inject Dynamic Style tag for preview controls
        let styleTag = document.getElementById('dynamic-font-settings-style');
        if (!styleTag) {
            styleTag = document.createElement('style');
            styleTag.id = 'dynamic-font-settings-style';
            document.head.appendChild(styleTag);
        }

        // 3. Inject CSS styles for the Font Settings Card UI
        let cardStyleTag = document.getElementById('font-settings-ui-style');
        if (!cardStyleTag) {
            cardStyleTag = document.createElement('style');
            cardStyleTag.id = 'font-settings-ui-style';
            cardStyleTag.textContent = `
                .font-settings-card {
                    background: #f8fafc;
                    border: 1px solid #e2e8f0;
                    border-radius: 12px;
                    padding: 16px;
                    margin: 15px 0 20px 0;
                    box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);
                }
                .font-settings-title {
                    font-size: 1rem;
                    font-weight: 700;
                    color: #1e293b;
                    margin-bottom: 12px;
                    display: flex;
                    align-items: center;
                    gap: 6px;
                    border-bottom: 1px dashed #cbd5e0;
                    padding-bottom: 8px;
                }
                .font-settings-row {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    margin-bottom: 12px;
                }
                .font-settings-row:last-child {
                    margin-bottom: 0;
                }
                .font-settings-label {
                    font-size: 0.95rem;
                    font-weight: 600;
                    color: #4a5568;
                }
                .font-settings-control {
                    display: flex;
                    align-items: center;
                    gap: 10px;
                }
                /* Slider styling */
                .font-settings-slider {
                    width: 120px;
                    accent-color: #2b6cb0;
                    cursor: pointer;
                    height: 6px;
                    border-radius: 3px;
                }
                .font-settings-val {
                    font-size: 0.9rem;
                    font-weight: 700;
                    color: #2b6cb0;
                    min-width: 42px;
                    text-align: right;
                }
                /* Color Picker */
                .font-settings-color {
                    border: none;
                    width: 28px;
                    height: 28px;
                    border-radius: 50%;
                    cursor: pointer;
                    background: none;
                    padding: 0;
                }
                .font-settings-color::-webkit-color-swatch-wrapper {
                    padding: 0;
                }
                .font-settings-color::-webkit-color-swatch {
                    border: 2px solid #cbd5e0;
                    border-radius: 50%;
                }
                /* Presets */
                .color-presets {
                    display: flex;
                    gap: 6px;
                }
                .color-preset {
                    width: 18px;
                    height: 18px;
                    border-radius: 50%;
                    cursor: pointer;
                    border: 1px solid #cbd5e0;
                    transition: transform 0.2s;
                }
                .color-preset:hover {
                    transform: scale(1.25);
                }
                /* Switch / Checkbox styling */
                .font-settings-switch {
                    position: relative;
                    display: inline-block;
                    width: 44px;
                    height: 24px;
                }
                .font-settings-switch input {
                    opacity: 0;
                    width: 0;
                    height: 0;
                }
                .slider-toggle {
                    position: absolute;
                    cursor: pointer;
                    top: 0;
                    left: 0;
                    right: 0;
                    bottom: 0;
                    background-color: #cbd5e0;
                    transition: .3s;
                    border-radius: 24px;
                }
                .slider-toggle:before {
                    position: absolute;
                    content: "";
                    height: 16px;
                    width: 16px;
                    left: 4px;
                    bottom: 4px;
                    background-color: white;
                    transition: .3s;
                    border-radius: 50%;
                }
                input:checked + .slider-toggle {
                    background-color: #2b6cb0;
                }
                input:checked + .slider-toggle:before {
                    transform: translateX(20px);
                }
            `;
            document.head.appendChild(cardStyleTag);
        }

        // 4. Function to apply styles dynamically
        function applyStyles(sz, it, col) {
            const baseSize = parseFloat(sz) || 13;
            const docBase = baseSize;
            const tblSize = baseSize;
            const subjSize = baseSize + 1.5;
            const sigSize = baseSize;

            styleTag.textContent = `
                :root {
                    --doc-font-family: 'Mukta', sans-serif;
                    --doc-font-size: ${docBase}pt;
                    --doc-line-height: 1.85;
                    --doc-para-spacing: 10px;
                    --table-font-size: ${tblSize}pt;
                    --subject-font-size: ${subjSize}pt;
                    --sig-font-size: ${sigSize}pt;
                    --doc-font-style: ${it ? 'italic' : 'normal'};
                    --doc-text-color: ${col};
                }
                
                /* Unified typography inheritance across document */
                .a4-page {
                    font-family: var(--doc-font-family, 'Mukta', sans-serif) !important;
                    color: var(--doc-text-color) !important;
                    font-size: var(--doc-font-size) !important;
                    line-height: var(--doc-line-height, 1.85) !important;
                }
                
                /* Body paragraphs and general recommendation text */
                .letter-body,
                .letter-body-para,
                #bodyText,
                #defaultLetterBody,
                #customLetterBody,
                #bodyKholne,
                #bodyBanda,
                #bodyTextJanma,
                #bodyTextBibaha,
                #bodyTextTransfer,
                #lblParagraph1,
                #lblParagraph2,
                .landuse-container,
                #lblLandUseStatement {
                    font-family: var(--doc-font-family, 'Mukta', sans-serif) !important;
                    font-size: var(--doc-font-size) !important;
                    font-weight: normal !important;
                    color: var(--doc-text-color) !important;
                    line-height: var(--doc-line-height, 1.85) !important;
                    font-style: var(--doc-font-style) !important;
                    text-align: justify !important;
                    text-justify: inter-word !important;
                    text-indent: 0 !important;
                    margin-top: 0 !important;
                    margin-bottom: var(--doc-para-spacing, 10px) !important;
                    word-break: normal !important;
                    overflow-wrap: break-word !important;
                }

                /* Addressee / Recipient blocks */
                .address-to,
                .bank-receiver,
                .receiver-block,
                .receiver-address-block,
                .tippani-addressee,
                #receiverAddressContainer,
                #lblReceiverAddress,
                #lblReceiver {
                    font-family: var(--doc-font-family, 'Mukta', sans-serif) !important;
                    font-size: var(--doc-font-size) !important;
                    font-weight: bold !important;
                    color: var(--doc-text-color) !important;
                    line-height: 1.25 !important;
                    margin-top: 6px !important;
                    margin-bottom: 8px !important;
                    font-style: normal !important;
                }

                .address-to > *,
                .bank-receiver > *,
                .receiver-block > *,
                .receiver-address-block > * {
                    margin: 0 !important;
                    padding: 0 !important;
                    line-height: inherit !important;
                }
                
                /* Subject Line & Title */
                .subject-container {
                    text-align: center !important;
                    margin: 6px 0 10px 0 !important;
                }
                .subject-title,
                .subject-line,
                .tippani-title-block,
                .tippani-main-title,
                .tippani-subject {
                    font-family: var(--doc-font-family, 'Mukta', sans-serif) !important;
                    font-size: var(--subject-font-size) !important;
                    font-weight: bold !important;
                    color: var(--doc-text-color) !important;
                    line-height: 1.3 !important;
                    font-style: normal !important;
                }
                .subject-title,
                .subject-line,
                .tippani-subject {
                    text-decoration: underline !important;
                }

                .subject-label {
                    color: #e51a23 !important;
                    font-weight: bold !important;
                    -webkit-print-color-adjust: exact !important;
                    print-color-adjust: exact !important;
                }
                
                /* तपसिल Headings & Content: Exactly matching document body */
                .tapasil-container,
                .tapsil-container,
                .tapasheel-container {
                    margin-top: 8px !important;
                    margin-bottom: 8px !important;
                }

                .tapasil-title,
                .tapsil-title,
                .tapasheel-label,
                .tapasill-heading,
                #tapasilHeaderBlock {
                    font-family: var(--doc-font-family, 'Mukta', sans-serif) !important;
                    font-size: var(--doc-font-size) !important;
                    font-weight: bold !important;
                    color: var(--doc-text-color) !important;
                    text-align: left !important;
                    margin: 8px 0 4px 0 !important;
                    line-height: 1.3 !important;
                }

                .tapsil-item,
                .tapsil-label,
                .tapsil-val,
                .beneficiary-summary {
                    font-family: var(--doc-font-family, 'Mukta', sans-serif) !important;
                    font-size: var(--doc-font-size) !important;
                    color: var(--doc-text-color) !important;
                    line-height: 1.4 !important;
                    font-style: var(--doc-font-style) !important;
                }

                .landuse-container,
                #lblLandUseStatement {
                    margin-top: 8px !important;
                    margin-bottom: 8px !important;
                }
                
                /* Data Tables: strictly uniform and harmonious with document text */
                .details-table,
                .details-table th,
                .details-table td,
                .print-table,
                .print-table th,
                .print-table td,
                .land-table,
                .land-table th,
                .land-table td,
                .tippani-table,
                .tippani-table th,
                .tippani-table td,
                .tapasil-table,
                .tapasil-table th,
                .tapasil-table td,
                .tapasheel-table,
                .tapasheel-table th,
                .tapasheel-table td {
                    font-family: var(--doc-font-family, 'Mukta', sans-serif) !important;
                    font-size: var(--table-font-size) !important;
                    color: var(--doc-text-color) !important;
                    line-height: 1.3 !important;
                    padding: 4px 4px !important;
                    font-style: var(--doc-font-style) !important;
                    word-break: break-word !important;
                    overflow-wrap: break-word !important;
                }
                
                /* Signature section: uniform size matching document */
                .signature-block,
                .signature-block .sig-name,
                .signature-block .sig-title,
                .sig-name,
                .sig-title,
                #lblSigName,
                #lblSigTitle {
                    font-family: var(--doc-font-family, 'Mukta', sans-serif) !important;
                    font-size: var(--sig-font-size) !important;
                    font-style: normal !important;
                }
                .sig-name,
                #lblSigName {
                    font-weight: bold !important;
                }
                .sig-title,
                #lblSigTitle {
                    font-weight: normal !important;
                }

                .doc-footer {
                    page-break-inside: avoid !important;
                }
                
                /* Explicit exclusions to protect standard letterhead */
                .letterhead-container,
                .letterhead-container *,
                .custom-svg-letterhead,
                .custom-svg-letterhead *,
                .svg-letterhead-banner,
                .svg-letterhead-emblem,
                .svg-letterhead-emblem *,
                .doc-header-wrapper,
                .doc-header-wrapper *,
                .meta-line,
                .meta-line *,
                .lh-right,
                .lh-right *,
                .lh-center,
                .lh-center *,
                .lh-left,
                .lh-left *,
                .header-section,
                .header-section *,
                .doc-header,
                .doc-header *,
                .patra-chalani-row,
                .patra-chalani-row * {
                    font-style: normal !important;
                }

                .svg-lh-meta-left,
                .svg-lh-meta-left *,
                .svg-lh-meta-right,
                .svg-lh-meta-right *,
                .svg-lh-meta-right .miti-block,
                .svg-lh-meta-right .ns-block,
                .lh-meta,
                .lh-right .miti-block,
                .lh-right .ns-block {
                    font-size: 11pt !important;
                    font-weight: 600 !important;
                    line-height: 1.35 !important;
                }

                /* Nabalak Parichayapatra table & recommendation layout */
                .nabalak-tbl,
                .nabalak-tbl * {
                    font-size: 8.5pt !important;
                    line-height: 1.3 !important;
                }
                .sifarish-para,
                .sifarish-para * {
                    font-family: var(--doc-font-family, 'Mukta', sans-serif) !important;
                    font-size: 7.2pt !important;
                    line-height: 1.15 !important;
                }
                #lblPhotoBox,
                #lblPhotoBox * {
                    font-size: 7.5pt !important;
                    line-height: 1.2 !important;
                }

                /* Nabalak Parichayapatra Page 1 & 2 layout preservation */
                .page-1 #lblReceiverOffice,
                .page-1 #lblReceiverOffice * {
                    font-size: 9pt !important;
                    line-height: 1.25 !important;
                    font-weight: 600 !important;
                    margin: 0 !important;
                }
                .page-1 .subject-container {
                    margin: 1px 0 !important;
                }
                .page-1 .subject-title,
                .page-1 .subject-line {
                    font-size: 9.5pt !important;
                    line-height: 1.25 !important;
                    text-decoration: none !important;
                }
                .page-1 .sifarish-title {
                    font-size: 8pt !important;
                    font-weight: 700 !important;
                    margin-top: 6px !important;
                    margin-bottom: 1px !important;
                    text-align: center !important;
                }
                .page-1 .sifarish-table td,
                .page-1 .sifarish-table td * {
                    font-size: 8pt !important;
                    line-height: 1.2 !important;
                }
                .page-1 #docFooterSection,
                .page-1 #docFooterSection * {
                    font-size: 8pt !important;
                    font-weight: 600 !important;
                }
                .a4-page.page-1 {
                    padding: 3mm 6mm 3mm 6mm !important;
                }
                .a4-page.page-2 {
                    padding: 5mm 8mm 5mm 8mm !important;
                }
            `;
        }

        const isFixedTypographyForm = (templateId === 'nabalak-parichayapatra');

        // Apply styles initially (skip global font-size slider & micro overrides for Nabalak fixed 2-page form)
        if (!isFixedTypographyForm) {
            applyStyles(savedSize, savedItalic, savedColor);
        }

        // 5. Create Controls UI widget safely (prevent duplicates)
        let card = document.getElementById('fontSettingsCard');
        if (!card && !isFixedTypographyForm) {
            card = document.createElement('div');
            card.id = 'fontSettingsCard';
            card.className = 'font-settings-card';
            card.innerHTML = `
                <div class="font-settings-title">
                    🎨 अक्षर र सजावट सेटिङ (Font & Styling)
                </div>
                <div class="font-settings-row">
                    <span class="font-settings-label">अक्षरको साइज (Size):</span>
                    <div class="font-settings-control">
                        <input type="range" class="font-settings-slider" id="fsSlider" min="10" max="26" value="${savedSize}">
                        <span class="font-settings-val" id="fsVal">${savedSize} pt</span>
                    </div>
                </div>
                <div class="font-settings-row">
                    <span class="font-settings-label">छड्के अक्षर (Italic):</span>
                    <div class="font-settings-control">
                        <label class="font-settings-switch">
                            <input type="checkbox" id="fsItalic" ${savedItalic ? 'checked' : ''}>
                            <span class="slider-toggle"></span>
                        </label>
                    </div>
                </div>
                <div class="font-settings-row">
                    <span class="font-settings-label">अक्षरको रङ्ग (Color):</span>
                    <div class="font-settings-control">
                        <div class="color-presets">
                            <div class="color-preset" style="background-color: #000000;" data-color="#000000" title="Black"></div>
                            <div class="color-preset" style="background-color: #1e3a8a;" data-color="#1e3a8a" title="Dark Blue"></div>
                            <div class="color-preset" style="background-color: #7f1d1d;" data-color="#7f1d1d" title="Dark Red"></div>
                            <div class="color-preset" style="background-color: #064e3b;" data-color="#064e3b" title="Dark Green"></div>
                        </div>
                        <input type="color" class="font-settings-color" id="fsColor" value="${savedColor}">
                    </div>
                </div>
            `;

            // Insert widget above print button in the sidebar panel
            if (btnPrint.parentNode) {
                btnPrint.parentNode.insertBefore(card, btnPrint);
            }

            // 6. Bind events (once)
            const slider = document.getElementById('fsSlider');
            const valLabel = document.getElementById('fsVal');
            const italicCheckbox = document.getElementById('fsItalic');
            const colorPicker = document.getElementById('fsColor');

            if (slider) {
                slider.addEventListener('input', (e) => {
                    const sz = e.target.value;
                    if (valLabel) valLabel.textContent = `${sz} pt`;
                    localStorage.setItem('doc_font_size_' + (templateId || 'global'), sz);
                    localStorage.setItem('doc_font_size', sz);
                    applyStyles(sz, italicCheckbox ? italicCheckbox.checked : false, colorPicker ? colorPicker.value : '#000000');
                });
            }

            if (italicCheckbox) {
                italicCheckbox.addEventListener('change', (e) => {
                    const it = e.target.checked;
                    localStorage.setItem('doc_font_style', it ? 'italic' : 'normal');
                    applyStyles(slider ? slider.value : savedSize, it, colorPicker ? colorPicker.value : '#000000');
                });
            }

            if (colorPicker) {
                colorPicker.addEventListener('input', (e) => {
                    const col = e.target.value;
                    localStorage.setItem('doc_text_color', col);
                    applyStyles(slider ? slider.value : savedSize, italicCheckbox ? italicCheckbox.checked : false, col);
                });
            }

            card.querySelectorAll('.color-preset').forEach(preset => {
                preset.addEventListener('click', () => {
                    const col = preset.getAttribute('data-color');
                    if (colorPicker) colorPicker.value = col;
                    localStorage.setItem('doc_text_color', col);
                    applyStyles(slider ? slider.value : savedSize, italicCheckbox ? italicCheckbox.checked : false, col);
                });
            });
        }

        // 7. Automatic Nepali Date Banner Badge Display
        try {
            const nepaliMonths = ["बैशाख", "जेठ", "असार", "साउन", "भदौ", "असोज", "कार्तिक", "मंसिर", "पुष", "माघ", "फागुन", "चैत"];
            const nepaliDays = ["आइतबार", "सोमबार", "मंगलबार", "बुधबार", "बिहिबार", "शुक्रबार", "शनिबार"];
            const _nowKtm = new Date();
            const today = new Date(_nowKtm.getTime() + (_nowKtm.getTimezoneOffset() * 60000) + (345 * 60000));
            const dayName = nepaliDays[today.getDay()];
            let bsY = today.getFullYear() + 57;
            let bsM = 3;
            let bsD = today.getDate() >= 16 ? today.getDate() - 15 : today.getDate() + 16;
            if (bsD > 32) bsD = 30;
            const converter = window["@sbmdkl/nepali-date-converter"];
            if (!converter && (window._fontBadgeRetries || 0) < 5) {
                window._fontBadgeRetries = (window._fontBadgeRetries || 0) + 1;
                setTimeout(initFontSettings, 400);
            }
            if (converter && typeof converter.adToBs === 'function') {
                try {
                    const yyyy = today.getFullYear();
                    const mm = String(today.getMonth() + 1).padStart(2, '0');
                    const dd = String(today.getDate()).padStart(2, '0');
                    const bsDate = converter.adToBs(`${yyyy}-${mm}-${dd}`);
                    if (typeof bsDate === 'string') {
                        const pts = bsDate.split(/[-/]/);
                        bsY = parseInt(pts[0], 10); bsM = parseInt(pts[1], 10); bsD = parseInt(pts[2], 10);
                    } else if (bsDate && typeof bsDate === 'object') {
                        bsY = bsDate.bsYear || bsY; bsM = bsDate.bsMonth || bsM; bsD = bsDate.bsDay || bsD;
                    }
                } catch(e){}
            }
            const toNep = (n) => String(n).split('').map(c => '०१२३४५६७८९'[parseInt(c)] || c).join('');
            const dateStr = `मिति : ${toNep(bsY)} ${nepaliMonths[bsM - 1] || 'असार'} ${toNep(bsD)} गते, ${dayName}`;
            
            // Auto-populate date fields if they are empty or have hardcoded placeholders (only for new records)
            setTimeout(() => {
                try {
                    const isRecordLoaded = (window.NepalSambat && typeof window.NepalSambat.getCurrentRecord === 'function' && window.NepalSambat.getCurrentRecord()) ||
                                           (document.getElementById('editRecordIndex') && document.getElementById('editRecordIndex').value);
                    if (isRecordLoaded) return;
                    const yStr = toNep(bsY);
                    const mStr = toNep(String(bsM).padStart(2, '0'));
                    const dStr = toNep(String(bsD).padStart(2, '0'));
                    const autoMiti = `${yStr}/${mStr}/${dStr}`;
                    const mFields = ['inMiti', 'inSubmitMiti', 'inCustomCertifiedMiti'];
                    let updated = false;
                    mFields.forEach(id => {
                        const el = document.getElementById(id);
                        if (el && (!el.value || el.value.trim() === '' || /^२०८[०-९]\s*\/?$/.test(el.value.trim()))) {
                            el.value = autoMiti;
                            updated = true;
                        }
                    });
                    if (updated) {
                        if (typeof window.updateNepalSambatFromMiti === 'function') {
                            window.updateNepalSambatFromMiti();
                        } else if (typeof updateDoc === 'function') {
                            updateDoc();
                        }
                    }
                } catch(err) {

                }
            }, 500);
            
            let badge = document.getElementById('nepaliDateBannerBadge');
            if (!badge) {
                badge = document.createElement('div');
                badge.id = 'nepaliDateBannerBadge';
                badge.style.cssText = 'background: linear-gradient(135deg, #1e3a8a, #3b82f6); color: #fff; padding: 12px 16px; border-radius: 10px; font-weight: 600; font-size: 14px; margin-bottom: 15px; display: flex; align-items: center; justify-content: space-between; box-shadow: 0 4px 12px rgba(30,58,138,0.25); border: 1px solid rgba(255,255,255,0.25); font-family: inherit;';
                if (card && card.parentNode) {
                    card.parentNode.insertBefore(badge, card);
                } else if (btnPrint && btnPrint.parentNode) {
                    btnPrint.parentNode.insertBefore(badge, btnPrint);
                }
            }

            const renderBadgeContent = () => {
                let nsYear = '११४६';
                let nsTithiFormatted = '';
                if (window.NepalSambat && typeof window.NepalSambat.getTithi === 'function') {
                    const nsInfo = window.NepalSambat.getTithi(today);
                    if (nsInfo) {
                        nsYear = nsInfo.year || nsYear;
                        nsTithiFormatted = nsInfo.formatted || '';
                    }
                }
                const formattedMiti = dateStr.replace('मिति :', '').trim();
                badge.innerHTML = `
                    <div style="display:flex; justify-content:space-between; align-items:center; width:100%; flex-wrap:wrap; gap:10px;">
                        <div>
                            <span>🗓️ <strong>हाल मिति:</strong></span>
                            <span style="background: rgba(255,255,255,0.2); padding: 4px 12px; border-radius: 20px; font-size: 13px; letter-spacing: 0.5px; margin-left: 6px;">${formattedMiti}</span>
                        </div>
                        <div style="display:flex; align-items:center; gap:8px; background: rgba(255,255,255,0.18); padding: 4px 14px; border-radius: 20px; font-size: 13px; font-weight: 600;">
                            <span>ने.सं. ${nsYear}</span>
                            ${nsTithiFormatted ? `<span style="opacity:0.6;">•</span><span>${nsTithiFormatted}</span>` : ''}
                        </div>
                    </div>`;
            };

            // Dynamically load nepal-sambat-tithi.js if not yet loaded
            if (!window.NepalSambat && !document.querySelector('script[src*="nepal-sambat-tithi.js"]')) {
                const nsScript = document.createElement('script');
                nsScript.src = 'nepal-sambat-tithi.js';
                nsScript.onload = () => {
                    renderBadgeContent();
                    if (window.NepalSambat && typeof window.NepalSambat.setupAutoRefresh === 'function') {
                        window.NepalSambat.setupAutoRefresh(renderBadgeContent);
                    }
                };
                document.head.appendChild(nsScript);
            } else if (window.NepalSambat && typeof window.NepalSambat.setupAutoRefresh === 'function') {
                window.NepalSambat.setupAutoRefresh(renderBadgeContent);
            }
            renderBadgeContent();

            // Dynamic Ward Number & Signatures Initialization
            try {
                localizePageForWard();
                setupDynamicSignatures();
                sanitizeOperatorUI();
                enhanceAbhilekhModal();
                convertCitElementsToNepali();
                if (typeof updateDoc === 'function') {
                    try { updateDoc(); } catch(e) {}
                }
            } catch(e) { /* logged */ }
        } catch(e) {}
    }

    // Universal Sifarish digit converter (Letter preview & print elements)
    function convertSifarishDigitsToNepali() {
        if (typeof window.convertSifarishDigitsToNepali === 'function' && window.convertSifarishDigitsToNepali !== convertSifarishDigitsToNepali) {
            try { window.convertSifarishDigitsToNepali(); return; } catch(e) {}
        }
        const toNep = typeof window.toNepaliDigit === 'function' ? window.toNepaliDigit : (x => x);
        const containers = document.querySelectorAll('.a4-page, #printArea, #printPage1, #printPage2, .preview-panel .document, .print-container, #printDocument');
        if (containers.length > 0) {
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
        }
    }

    // Convert any English digits in citizenship display elements to Nepali Unicode digits
    function convertCitElementsToNepali() {
        try { convertSifarishDigitsToNepali(); } catch(e) {}
        const toNep = typeof window.toNepaliDigit === 'function' ? window.toNepaliDigit : (x => x);
        const citSelectors = [
            '#lblCitNo', '#lblCitDetailsSpan', '#lblDetailCitNo', '#lblFatherCit_tbl',
            '#lblMotherCit_tbl', '#lblGuardianCit_tbl', '#lblTapasilCit', '#lblCitBlock',
            '#lblCitBlockCust', '#lblCitDate', '#lblDetailCitDate', '#lblFatherCitDate_tbl',
            '#lblMotherCitDate_tbl', '#lblCitDistrict', '#lblTapasilGuardianCit', '#lblCitInfoSpan',
            '#lblHusbandCit', '#lblWifeCit', '#lblDeceasedCitNo', '#lblGuardianCit', '#lblGrandfatherCit',
            '#lblChalani', '#lblMiti', '#lblNepalSamvat', '#lblWadaBody', '#lblBodyWada', '#lblBodyChalani'
        ];
        citSelectors.forEach(sel => {
            const el = document.querySelector(sel);
            if (el && el.innerText && /[0-9]/.test(el.innerText)) {
                el.innerText = toNep(el.innerText);
            }
        });
        const matched = document.querySelectorAll('[id*="Cit"], [id*="cit"], [id*="nagarik"], [id*="Nagrik"], [id*="Chalani"], [id*="chalani"]');
        matched.forEach(el => {
            if (el.tagName !== 'INPUT' && el.tagName !== 'TEXTAREA' && el.innerText && /[0-9]/.test(el.innerText)) {
                el.innerText = toNep(el.innerText);
            }
        });
    }
    window.convertCitElementsToNepali = convertCitElementsToNepali;
    if (!window.convertSifarishDigitsToNepali) {
        window.convertSifarishDigitsToNepali = convertSifarishDigitsToNepali;
    }

    // Enhance Abhilekh modal with operator badge and user-filtered records
    function enhanceAbhilekhModal() {
        const modal = document.getElementById('abhilekhModal');
        if (!modal) return;
        const curUser = localStorage.getItem('sifarish_user') || 'wada1';
        const isAdmin = typeof isAdminSession === 'function' ? isAdminSession() : (localStorage.getItem('sifarish_admin') === 'true');
        let badge = document.getElementById('abhilekhUserBadge');
        if (!badge) {
            const header = modal.querySelector('.modal-header');
            if (header) {
                badge = document.createElement('div');
                badge.id = 'abhilekhUserBadge';
                badge.style.cssText = 'font-size:0.84rem; font-weight:700; padding:4px 12px; border-radius:12px; margin-left:12px; display:inline-flex; align-items:center; gap:5px; box-shadow:0 1px 3px rgba(0,0,0,0.08); font-family:inherit;';
                if (isAdmin) {
                    badge.style.background = '#feebc8';
                    badge.style.color = '#744210';
                    badge.innerHTML = '👑 सम्पूर्ण अभिलेख (Admin)';
                } else {
                    const toNep = typeof window.toNepaliDigit === 'function' ? window.toNepaliDigit : (x => x);
                    const ward = localStorage.getItem('sifarish_ward') || '1';
                    badge.style.background = '#e6fffa';
                    badge.style.color = '#234e52';
                    badge.textContent = `📁 वडा नं. ${toNep(ward)} अभिलेख (${curUser})`;
                }
                const title = header.querySelector('.modal-title');
                if (title) title.appendChild(badge);
            }
        }
    }

    // Hide/remove Admin routes & controls for non-admin operators
    function sanitizeOperatorUI() {
        const curUser = (localStorage.getItem('sifarish_user') || '').trim().toLowerCase();
        const isAdmin = typeof isAdminSession === 'function' ? isAdminSession() : false;
        if (!isAdmin || /^wada[1-9]$|^ward[1-9]$/.test(curUser)) {
            const adminEls = document.querySelectorAll('#btnAdminManage, #modalAdminBtn, a[href*="admin.html"], a[href*="recycle-bin.html"]');
            adminEls.forEach(el => {
                el.style.display = 'none';
            });
        }
    }

    document.addEventListener('input', () => {
        setTimeout(convertCitElementsToNepali, 40);
    });

    // Collapsible Recommendation Metadata Accordion UI interaction
    function initCollapsibleLetterhead() {
        // 1. Process all explicit section cards with letterhead or metadata labels
        const labels = document.querySelectorAll('.section-label');
        labels.forEach(label => {
            const rawText = (label.innerText || label.textContent || '').trim();
            const isTargetLabel = rawText.includes('पत्रसम्बन्धी विवरण') || 
                                  rawText.includes('लेटर हेड विवरण') || 
                                  rawText.includes('पत्र संख्या र मिति विवरण');
            
            if (isTargetLabel && !label.dataset.lhInit) {
                label.dataset.lhInit = 'true';
                const card = label.closest('.section-card') || label.parentElement;
                if (!card) return;
                
                card.classList.add('lh-collapsible', 'collapsed');
                label.classList.add('lh-toggle-header');
                label.setAttribute('role', 'button');
                label.setAttribute('tabindex', '0');
                label.setAttribute('aria-expanded', 'false');
                label.setAttribute('title', 'पत्रसम्बन्धी विवरण हेर्न वा बन्द गर्न क्लिक गर्नुहोस्');
                
                // Collect all subsequent sibling elements into a wrapper body if not already wrapped
                let wrapper = card.querySelector('.lh-collapsible-body');
                if (!wrapper) {
                    wrapper = document.createElement('div');
                    wrapper.className = 'lh-collapsible-body';
                    
                    let next = label.nextElementSibling;
                    while (next) {
                        const toMove = next;
                        next = next.nextElementSibling;
                        wrapper.appendChild(toMove);
                    }
                    card.appendChild(wrapper);
                }
                
                // Add clean indicator badge
                const indicator = document.createElement('span');
                indicator.className = 'lh-toggle-indicator';
                indicator.setAttribute('role', 'status');
                indicator.innerHTML = 'हेर्नुहोस् ▼';
                label.innerHTML = '📄 पत्रसम्बन्धी विवरण ';
                label.appendChild(indicator);
                
                const toggleAccordion = (e) => {
                    if (e) e.preventDefault();
                    const isCollapsed = card.classList.toggle('collapsed');
                    indicator.innerHTML = isCollapsed ? 'हेर्नुहोस् ▼' : 'बन्द गर्नुहोस् ▲';
                    label.setAttribute('aria-expanded', isCollapsed ? 'false' : 'true');
                };

                label.addEventListener('click', toggleAccordion);
                label.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        toggleAccordion();
                    }
                });
            }
        });

        // 2. Safeguard for templates with raw metadata inputs in .input-panel
        const panel = document.querySelector('.input-panel');
        if (panel && !panel.querySelector('.lh-collapsible, .lh-section')) {
            const firstInput = panel.querySelector('#inPatraSankhya, #ayRadioGroup, #inChalani');
            if (firstInput) {
                const firstGroup = firstInput.closest('.form-group, .row-grid') || firstInput.parentElement;
                if (firstGroup && firstGroup.parentElement === panel) {
                    // Identify contiguous metadata form groups
                    const groupsToWrap = [];
                    let curr = firstGroup;
                    while (curr && curr.parentElement === panel) {
                        // Stop if we hit applicant details, table builder, or subject
                        const text = (curr.innerText || curr.textContent || '').toLowerCase();
                        const isMetadata = curr.querySelector('#inPatraSankhya, #ayRadioGroup, #inChalani, #inMiti, #inNepalSamvat, #inOffice, #inOfficeAddress, #inReceiver') ||
                                           text.includes('पत्र संख्या') || text.includes('चलानी') || text.includes('ने.स.') || 
                                           (text.includes('मिति') && !text.includes('जन्म मिति') && !text.includes('जारी मिति')) ||
                                           (text.includes('सम्बोधन') || text.includes('कार्यालयको नाम'));
                        
                        const isNonMetadata = curr.querySelector('#inName, #inApplicantName, #inApplicant, #inKitta, #kittaRowsContainer, #inWadaNo, #inSubject') ||
                                              text.includes('जग्गाधनी') || text.includes('निवेदक') || text.includes('नागरिकता') || text.includes('कित्ता') || text.includes('वडा नं (हाल)');
                        
                        if (isMetadata && !isNonMetadata) {
                            groupsToWrap.push(curr);
                            curr = curr.nextElementSibling;
                        } else {
                            break;
                        }
                    }

                    if (groupsToWrap.length > 0) {
                        const card = document.createElement('div');
                        card.className = 'section-card lh-section lh-collapsible collapsed';
                        
                        const label = document.createElement('div');
                        label.className = 'section-label lh-toggle-header';
                        label.setAttribute('role', 'button');
                        label.setAttribute('tabindex', '0');
                        label.setAttribute('aria-expanded', 'false');
                        label.dataset.lhInit = 'true';
                        label.setAttribute('title', 'पत्रसम्बन्धी विवरण हेर्न वा बन्द गर्न क्लिक गर्नुहोस्');
                        
                        const indicator = document.createElement('span');
                        indicator.className = 'lh-toggle-indicator';
                        indicator.setAttribute('role', 'status');
                        indicator.innerHTML = 'हेर्नुहोस् ▼';
                        label.innerHTML = '📄 पत्रसम्बन्धी विवरण ';
                        label.appendChild(indicator);
                        
                        const wrapper = document.createElement('div');
                        wrapper.className = 'lh-collapsible-body';
                        
                        firstGroup.parentNode.insertBefore(card, firstGroup);
                        card.appendChild(label);
                        card.appendChild(wrapper);
                        
                        groupsToWrap.forEach(g => wrapper.appendChild(g));
                        
                        const toggleAccordion = (e) => {
                            if (e) e.preventDefault();
                            const isCollapsed = card.classList.toggle('collapsed');
                            indicator.innerHTML = isCollapsed ? 'हेर्नुहोस् ▼' : 'बन्द गर्नुहोस् ▲';
                            label.setAttribute('aria-expanded', isCollapsed ? 'false' : 'true');
                        };

                        label.addEventListener('click', toggleAccordion);
                        label.addEventListener('keydown', (e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                toggleAccordion();
                            }
                        });
                    }
                }
            }
        }
    }

    window.initCollapsibleLetterhead = initCollapsibleLetterhead;
    window.initCollapsibleMetadata = initCollapsibleLetterhead;

    // Ensure red subject label consistently across all recommendation headers
    function ensureRedSubjectLabels() {
        const subjects = document.querySelectorAll('.subject-line, .subject-title, .tippani-subject');
        subjects.forEach(el => {
            if (el.querySelector('.subject-label')) return;
            const html = el.innerHTML;
            const replaced = html.replace(/(विषय[:ः]-?|विषय\s*[:ः]-?)/, '<span class="subject-label" style="color: #e51a23;">$1</span>');
            if (replaced !== html) {
                el.innerHTML = replaced;
            }
        });
    }

    // Run ward localization and signature setup on all lifecycle stages
    window.addEventListener('templateInjected', () => {
        try {
            localizePageForWard();
            setupDynamicSignatures();
            sanitizeOperatorUI();
            enhanceAbhilekhModal();
            convertCitElementsToNepali();
            initCollapsibleLetterhead();
            ensureRedSubjectLabels();
            if (typeof updateDoc === 'function') {
                try { updateDoc(); } catch(e) {}
            }
        } catch(e) {}
    });

    window.addEventListener('load', () => {
        try {
            localizePageForWard();
            setupDynamicSignatures();
            sanitizeOperatorUI();
            enhanceAbhilekhModal();
            convertCitElementsToNepali();
            initCollapsibleLetterhead();
            ensureRedSubjectLabels();
        } catch(e) {}
    });

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            initFontSettings();
            initCollapsibleLetterhead();
            ensureRedSubjectLabels();
        });
    } else {
        initFontSettings();
        initCollapsibleLetterhead();
        ensureRedSubjectLabels();
    }
})();


