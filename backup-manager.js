/**
 * backup-manager.js — Automated 5-Day Full Backup & Google Drive Integration Engine
 * Hardened:
 *   - Admin-only access control check before reading municipal backups
 *   - Action rate-limiting on manual backup triggers
 *   - Strict HTTPS Apps Script webhook URL validation (SSRF/exfiltration prevention)
 *   - Debug-gated logging (APP_DEBUG)
 */
(function () {
    'use strict';

    const BACKUP_INTERVAL_DAYS = 5;
    const BACKUP_INTERVAL_MS = BACKUP_INTERVAL_DAYS * 24 * 60 * 60 * 1000;
    const LAST_BACKUP_KEY = 'ward1_last_auto_backup_timestamp';
    const GDRIVE_WEBHOOK_KEY = 'ward1_gdrive_webhook_url';
    const GDRIVE_SECRET_KEY = 'ward1_gdrive_webhook_secret';
    const APPS_SCRIPT_URL_RE = /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/;

    const ALL_COLLECTIONS = [
        'yojanaBankRecords',
        'yojanaSamjhautaRecords',
        'yojanaTippaniRecords',
        'charKillaRecords',
        'gharBatoRecords',
        'suchanaTansRecords',
        'panRecords',
        'batoPramanitRecords',
        'gharKayamRecords',
        'pariwarikRecords',
        'nabalakRecords',
        'jaggadhaniPratilipiRecords',
        'jaggadhaniPoojaRecords',
        'lalpurjaSamsodhanRecords',
        'bargikaranSifarishRecords',
        'bibahaRecords',
        'aamdaniRecords',
        'abhilekhRecords',
        'abibahitRecords',
        'apangataRecords',
        'surakshyaBhattaRecords',
        'surakshyaSanrakshakTestRecords',
        'arkoBibahaRecords',
        'bankRecords',
        'chhatrabrittiRecords',
        'poshanBhattaRecords'
    ];

    function debugLog() {
        if (window.APP_DEBUG && typeof console !== 'undefined') {
            console.log.apply(console, arguments);
        }
    }

    function isAuthorizedBackupUser() {
        if (typeof window.isAdminSession === 'function' && window.isAdminSession()) {
            return true;
        }
        if (window.MultiWard && typeof window.MultiWard.isSuperAdmin === 'function') {
            return window.MultiWard.isSuperAdmin();
        }
        return false;
    }

    function isValidAppsScriptUrl(url) {
        return typeof url === 'string' && APPS_SCRIPT_URL_RE.test(url.trim());
    }

    async function runFullBackup(isManual = false) {
        if (!isAuthorizedBackupUser()) {
            if (isManual) {
                alert('⚠️ पूर्ण प्रणाली ब्याकअप लिन प्रशासक (Admin) अनुमति आवश्यक छ।');
            }
            return null;
        }

        if (isManual && window.SifarishSecurity && !window.SifarishSecurity.checkActionRateLimit('manual_backup', 3, 60000)) {
            alert('⚠️ धेरै छिटो ब्याकअप प्रयास गरियो। कृपया १ मिनेट पछि पुनः प्रयास गर्नुहोस्।');
            return null;
        }

        if (typeof firebase === 'undefined' || !firebase.firestore || (firebase.auth && (!firebase.auth().currentUser || firebase.auth().currentUser.isAnonymous))) {
            debugLog('[BackupManager] Authenticated non-anonymous Firebase session required.');
            return null;
        }

        const db = firebase.firestore();
        const now = new Date();
        const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

        debugLog(`[BackupManager] Starting ${isManual ? 'MANUAL' : 'AUTOMATED'} backup...`);

        const backupBundle = {
            metadata: {
                system: 'Gauradaha Municipality Ward No. 1 Sifarish CMS',
                ward: '1',
                backupDate: dateStr,
                backupTimestamp: Date.now(),
                isManual: !!isManual,
                version: '2.6'
            },
            collections: {},
            totalRecords: 0
        };

        try {
            for (const colName of ALL_COLLECTIONS) {
                try {
                    const snap = await db.collection(colName).get();
                    backupBundle.collections[colName] = [];
                    snap.forEach(doc => {
                        backupBundle.collections[colName].push({
                            id: doc.id,
                            ...doc.data()
                        });
                    });
                    backupBundle.totalRecords += snap.size;
                } catch (colErr) {
                    backupBundle.collections[colName] = [];
                }
            }

            try {
                const backupDocId = `backup_${dateStr}_${Date.now()}`;
                await db.collection('system_backups').doc(backupDocId).set({
                    ...backupBundle.metadata,
                    totalRecords: backupBundle.totalRecords,
                    collectionNames: Object.keys(backupBundle.collections),
                    createdAt: firebase.firestore.FieldValue.serverTimestamp()
                });
            } catch (fsErr) {}

            let fileName = `Ward1_Sifarish_Backup_${dateStr}.json`;
            if (isManual) {
                const jsonBlob = new Blob([JSON.stringify(backupBundle, null, 2)], { type: 'application/json' });
                const downloadUrl = URL.createObjectURL(jsonBlob);
                const a = document.createElement('a');
                a.href = downloadUrl;
                a.download = fileName;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(downloadUrl);
            }

            const webhookUrl = (localStorage.getItem(GDRIVE_WEBHOOK_KEY) || '').trim();
            if (webhookUrl) {
                if (!isValidAppsScriptUrl(webhookUrl)) {
                    debugLog('[BackupManager] Blocked non-Apps-Script webhook URL.');
                } else {
                    try {
                        const authToken = (sessionStorage.getItem(GDRIVE_SECRET_KEY) || '').trim();
                        await fetch(webhookUrl, {
                            method: 'POST',
                            mode: 'no-cors',
                            headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
                            body: JSON.stringify({
                                authToken: authToken,
                                backupBundle: backupBundle
                            })
                        });
                    } catch (gErr) {}
                }
            }

            localStorage.setItem(LAST_BACKUP_KEY, String(Date.now()));
            debugLog(`[BackupManager] Completed backup. Records: ${backupBundle.totalRecords}`);

            if (isManual) {
                alert(`✅ ब्याकअप सम्पन्न भयो!\nकुल संकलित रेकर्डहरू: ${backupBundle.totalRecords}\nफाइल: ${fileName}`);
            }

            return backupBundle;
        } catch (err) {
            if (isManual) {
                alert('ब्याकअप प्रक्रियामा त्रुटि देखियो। कृपया पुनः प्रयास गर्नुहोस्।');
            }
            return null;
        }
    }

    function checkAndTriggerAutoBackup() {
        if (!isAuthorizedBackupUser()) return;
        const lastBackupStr = localStorage.getItem(LAST_BACKUP_KEY);
        const lastBackup = lastBackupStr ? parseInt(lastBackupStr, 10) : 0;
        const now = Date.now();

        if (now - lastBackup >= BACKUP_INTERVAL_MS) {
            setTimeout(() => {
                runFullBackup(false);
            }, 3000);
        }
    }

    window.runFullBackup = runFullBackup;
    window.getBackupStatus = function () {
        const lastBackupStr = localStorage.getItem(LAST_BACKUP_KEY);
        const lastBackup = lastBackupStr ? parseInt(lastBackupStr, 10) : 0;
        const webhookUrl = (localStorage.getItem(GDRIVE_WEBHOOK_KEY) || '').trim();
        return {
            lastBackupTimestamp: lastBackup,
            lastBackupDate: lastBackup ? new Date(lastBackup).toLocaleString() : 'पहिलो पटक बाँकी',
            daysSinceLast: lastBackup ? Math.floor((Date.now() - lastBackup) / (1000 * 60 * 60 * 24)) : null,
            webhookConfigured: isValidAppsScriptUrl(webhookUrl)
        };
    };

    window.addEventListener('DOMContentLoaded', () => {
        setTimeout(checkAndTriggerAutoBackup, 2500);
    });
})();
