/**
 * Centralized Firebase Web SDK Client Configuration
 * -------------------------------------------------
 * NOTE: Firebase Web `apiKey` is a public project identifier required by browsers
 * for client-side Firebase SDK initialization — it is NOT a private secret.
 * Actual security relies on:
 *   1. Google Cloud Console HTTP Referrer restrictions on this API key
 *   2. Hardened Firestore & Storage Security Rules (firestore.rules / storage.rules)
 *   3. Firebase Email/Password / Google Auth (anonymous auth disabled)
 */
(function (window) {
    'use strict';

    const FIREBASE_WEB_CONFIG = Object.freeze({
        apiKey: "AIzaSyC3uCmLgNN8s0FDMIrkgxR8eH_AvJ_D3J4",
        authDomain: "gauradaha-ward1.firebaseapp.com",
        projectId: "gauradaha-ward1",
        storageBucket: "gauradaha-ward1.firebasestorage.app",
        messagingSenderId: "905617778132",
        appId: "1:905617778132:web:b8149cf37ae3f3c3b42241"
    });

    window.SIFARISH_FIREBASE_CONFIG = FIREBASE_WEB_CONFIG;
    window.getFirebaseConfig = function () {
        return { ...FIREBASE_WEB_CONFIG };
    };
})(typeof window !== 'undefined' ? window : globalThis);
