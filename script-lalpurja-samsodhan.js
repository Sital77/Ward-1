// ══════════════════════════════════════════════════════
//  script-lalpurja-samsodhan.js
//  लालपूर्जा / स्रेस्ता विवरण संशोधन तथा अद्यावधिक सिफारिस
//  Collection: lalpurjaSamsodhanRecords
// ══════════════════════════════════════════════════════

const firebaseConfig = (typeof window !== 'undefined' && typeof window.getFirebaseConfig === 'function') ? window.getFirebaseConfig() : ((typeof window !== 'undefined' && window.SIFARISH_FIREBASE_CONFIG) ? window.SIFARISH_FIREBASE_CONFIG : null);

if (typeof firebase !== 'undefined' && !firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
}
const db = (typeof firebase !== 'undefined' && firebase.firestore) ? firebase.firestore() : null;
window.db = db;

let globalDatabase = [];
window.globalDatabase = globalDatabase;
let pendingDeepLinkId = '';

// ── Issue Type Config Map ──────────────────────────────
const ISSUE_CONFIGS = {
    cit_no_diff: {
        label: 'नागरिकता नम्बर फरक परेको',
        mode: 'pair',
        hasRelation: false,
        wrongLabel: 'पुर्जामा उल्लेख गलत ना.प्र.नं.:',
        wrongPlaceholder: 'उदा: ०४-०१-७५-१२३५',
        correctLabel: 'नागरिकता अनुसार सही ना.प्र.नं.:',
        correctPlaceholder: 'उदा: ०४-०१-७५-१२३४',
        buildClause: (w, c) =>
            `जग्गाधनी दर्ता प्रमाणपुर्जामा नागरिकता नं. ${w} उल्लेख भएकोमा निजको नागरिकता प्रमाणपत्र अनुसार वास्तविक नागरिकता नं. ${c} कायम भई दुवै विवरण एकै व्यक्तिको भएको`
    },
    cit_date_dist_diff: {
        label: 'नागरिकता जारी मिति / जिल्ला फरक परेको',
        mode: 'pair',
        hasRelation: false,
        wrongLabel: 'पुर्जामा उल्लेख गलत मिति/जिल्ला:',
        wrongPlaceholder: 'उदा: २०७५/०४/१३, मोरङ',
        correctLabel: 'नागरिकता अनुसार सही मिति/जिल्ला:',
        correctPlaceholder: 'उदा: २०७५/०४/१२, झापा',
        buildClause: (w, c) =>
            `जग्गाधनी दर्ता प्रमाणपुर्जामा नागरिकता जारी मिति/जिल्ला ${w} उल्लेख भएकोमा निजको नागरिकता प्रमाणपत्र अनुसार वास्तविक जारी मिति/जिल्ला ${c} कायम भएको`
    },
    name_correction: {
        label: 'नाम / थर संशोधन',
        mode: 'pair',
        hasRelation: false,
        wrongLabel: 'पुर्जामा उल्लेख गलत नाम/थर:',
        wrongPlaceholder: 'उदा: राम बहादुर काकी',
        correctLabel: 'नागरिकता अनुसार सही नाम/थर:',
        correctPlaceholder: 'उदा: राम बहादुर कार्की',
        buildClause: (w, c) =>
            `जग्गाधनी दर्ता प्रमाणपुर्जामा नाम/थर ${w} उल्लेख भएकोमा निजको नागरिकता प्रमाणपत्र अनुसार वास्तविक नाम/थर ${c} कायम भई दुवै नाम एकै व्यक्तिको भएको`
    },
    family_name_diff: {
        label: 'बुवा / पति / बाजेको नाम फरक परेको',
        mode: 'pair',
        hasRelation: true,
        wrongLabel: 'पुर्जामा उल्लेख गलत नाम:',
        wrongPlaceholder: 'उदा: हरी बहादुर',
        correctLabel: 'नागरिकता / प्रमाणपत्र अनुसार सही नाम:',
        correctPlaceholder: 'उदा: हरि बहादुर कार्की',
        buildClause: (w, c, rel) =>
            `जग्गाधनी दर्ता प्रमाणपुर्जामा ${rel} को नाम ${w} उल्लेख भएकोमा वास्तविक विवरण ${c} कायम भएको`
    },
    address_update: {
        label: 'ठेगाना / वडा अद्यावधिक',
        mode: 'pair',
        hasRelation: false,
        wrongLabel: 'पुर्जाको पुरानो ठेगाना:',
        wrongPlaceholder: 'उदा: साविक गौरादह गा.वि.स. वडा नं. ३',
        correctLabel: 'हालको सही ठेगाना:',
        correctPlaceholder: 'उदा: गौरादह नगरपालिका वडा नं. १, झापा',
        buildClause: (w, c) =>
            `जग्गाधनी दर्ता प्रमाणपुर्जामा जग्गाधनीको ठेगाना ${w} उल्लेख भएकोमा हाल स्थायी बसोबास ठेगाना ${c} कायम भई अद्यावधिक गर्नुपर्ने`
    },
    old_to_new_photo: {
        label: 'पुरानो पुर्जा खिची नयाँ पुर्जा (फोटो टाँस / अद्यावधिक)',
        mode: 'none',
        hasRelation: false,
        buildClause: () =>
            'हाल कायम रहेको पुरानो जग्गाधनी दर्ता प्रमाणपुर्जा खिची तहाँ कार्यालयको प्रचलित प्रणाली अनुसार विवरण अद्यावधिक गरी फोटो टाँस सहितको नयाँ प्रमाणपुर्जा लिनुपर्ने'
    },
    custom: {
        label: 'अन्य (Custom व्यहोरा)',
        mode: 'custom',
        hasRelation: false,
        buildClause: (_w, _c, _rel, customText) =>
            customText || '................................................................'
    }
};

// ── Shared Utilities ───────────────────────────────────
function escapeHtml(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function toNepaliDigit(num) {
    if (num === null || num === undefined) return '';
    const nd = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];
    return String(num).replace(/[0-9]/g, d => nd[parseInt(d, 10)] || d);
}
window.toNepaliDigit = toNepaliDigit;

function getSelectedAY() {
    const radios = document.querySelectorAll('input[name="ayRadio"]');
    for (const r of radios) {
        if (r.checked) return r.value;
    }
    return '२०८३/०८४';
}
window.getSelectedAY = getSelectedAY;

function getActiveWardSafe() {
    if (window.MultiWard && typeof window.MultiWard.getActiveWard === 'function') {
        return String(window.MultiWard.getActiveWard());
    }
    return (localStorage.getItem('sifarish_ward') || '1').trim();
}

function formatAreaDisplay(rawArea) {
    const cleaned = (rawArea || '').trim();
    if (!cleaned) return '........ वर्ग मिटर';
    const nep = toNepaliDigit(cleaned);
    if (/(?:व\.?\s*मि\.?|वर्ग\s*मिटर|विघा|बिघा|कठ्ठा|कट्ठा|धुर|रोपनी|आना|sq)/i.test(cleaned)) {
        return nep;
    }
    return `${nep} वर्ग मिटर`;
}

// ── Dynamic Toggle Handlers ────────────────────────────
function onIssueTypeChange() {
    const issueKey = document.getElementById('inIssueType')?.value || 'cit_no_diff';
    const cfg = ISSUE_CONFIGS[issueKey] || ISSUE_CONFIGS.cit_no_diff;

    const relBox = document.getElementById('relationSubBox');
    const pairBox = document.getElementById('wrongCorrectBox');
    const customBox = document.getElementById('customClauseBox');
    const lblWrong = document.getElementById('lblWrongVal');
    const lblCorrect = document.getElementById('lblCorrectVal');
    const inpWrong = document.getElementById('inWrongValue');
    const inpCorrect = document.getElementById('inCorrectValue');

    if (relBox) relBox.style.display = cfg.hasRelation ? 'block' : 'none';
    if (pairBox) pairBox.style.display = (cfg.mode === 'pair') ? 'block' : 'none';
    if (customBox) customBox.style.display = (cfg.mode === 'custom') ? 'block' : 'none';

    if (cfg.mode === 'pair') {
        if (lblWrong) lblWrong.innerText = cfg.wrongLabel;
        if (lblCorrect) lblCorrect.innerText = cfg.correctLabel;
        if (inpWrong) inpWrong.placeholder = cfg.wrongPlaceholder;
        if (inpCorrect) inpCorrect.placeholder = cfg.correctPlaceholder;
    }

    updateDoc();
}
window.onIssueTypeChange = onIssueTypeChange;

function toggleFamilyLabel() {
    const sel = document.getElementById('inFamilyRelLabel')?.value || 'हजुरबुवा को नाम';
    const lbl = document.getElementById('lblFamilyRelInput');
    const inp = document.getElementById('inFamilyRelName');
    if (lbl) lbl.innerText = `${sel}:`;
    if (inp) {
        inp.placeholder = sel.startsWith('पति') ? 'उदा: श्याम कार्की' : 'उदा: कुल बहादुर कार्की';
    }
}
window.toggleFamilyLabel = toggleFamilyLabel;

function togglePhotoBoxVisibility() {
    const chk = document.getElementById('chkShowPhotoBox');
    const box = document.getElementById('lsPhotoBox');
    if (box) box.style.display = (chk && chk.checked) ? 'flex' : 'none';
}
window.togglePhotoBoxVisibility = togglePhotoBoxVisibility;

function toggleCustomSign() {
    const val = document.getElementById('inSignAuthority')?.value || '';
    const actingBox = document.getElementById('actingSignBox');
    const customBox = document.getElementById('customSignBox');
    if (actingBox) actingBox.style.display = (val === 'ACTING') ? 'block' : 'none';
    if (customBox) customBox.style.display = (val === 'CUSTOM') ? 'grid' : 'none';
}
window.toggleCustomSign = toggleCustomSign;

function adjustSignaturePosition(value) {
    const mv = document.getElementById('marginVal');
    if (mv) mv.innerText = `${toNepaliDigit(value)} px`;
    const footer = document.getElementById('docFooterSection');
    if (footer) footer.style.marginTop = `${value}px`;
}
window.adjustSignaturePosition = adjustSignaturePosition;

function toggleModal(show) {
    const modal = document.getElementById('abhilekhModal');
    if (!modal) return;
    modal.style.display = show ? 'flex' : 'none';
    if (show) renderDatabaseTable();
}
window.toggleModal = toggleModal;

// ── Live Preview Computation ───────────────────────────
function buildLetterParts() {
    const activeWardNep = toNepaliDigit(getActiveWardSafe());
    const ay = getSelectedAY();
    const chalaniRaw = document.getElementById('inChalani')?.value.trim() || '';
    const mitiRaw = document.getElementById('inMiti')?.value.trim() || '';
    const nsRaw = document.getElementById('inNepalSamvat')?.value.trim() || '';

    const ownerRaw = document.getElementById('inOwnerName')?.value.trim() || '';
    const appWardRaw = document.getElementById('inApplicantWard')?.value.trim() || activeWardNep;
    const citNoRaw = document.getElementById('inCitNo')?.value.trim() || '';
    const citDateRaw = document.getElementById('inCitDate')?.value.trim() || '';
    const citDistRaw = document.getElementById('inCitDistrict')?.value.trim() || 'झापा';

    const landWardRaw = document.getElementById('inLandWard')?.value.trim() || activeWardNep;
    const sabikRaw = document.getElementById('inSabikAddr')?.value.trim() || '';
    const sheetRaw = document.getElementById('inSheetNo')?.value.trim() || '';
    const kittaRaw = document.getElementById('inKittaNo')?.value.trim() || '';
    const areaRaw = document.getElementById('inArea')?.value.trim() || '';

    const fatherRaw = document.getElementById('inFatherName')?.value.trim() || '';
    const familyRelLabel = document.getElementById('inFamilyRelLabel')?.value || 'हजुरबुवा को नाम';
    const familyRelNameRaw = document.getElementById('inFamilyRelName')?.value.trim() || '';

    const issueType = document.getElementById('inIssueType')?.value || 'cit_no_diff';
    const cfg = ISSUE_CONFIGS[issueType] || ISSUE_CONFIGS.cit_no_diff;
    const issueRelType = document.getElementById('inIssueRelType')?.value || 'बुवा';
    const wrongRaw = document.getElementById('inWrongValue')?.value.trim() || '';
    const correctRaw = document.getElementById('inCorrectValue')?.value.trim() || '';
    const customClauseRaw = document.getElementById('inCustomClause')?.value.trim() || '';

    const appWardNep = toNepaliDigit(appWardRaw) || activeWardNep;
    const landWardNep = toNepaliDigit(landWardRaw) || activeWardNep;
    const ownerDisplay = ownerRaw || '....................';
    const citNoNep = toNepaliDigit(citNoRaw);
    const citDateNep = toNepaliDigit(citDateRaw);
    const kittaDisplay = kittaRaw ? toNepaliDigit(kittaRaw) : '........';
    const areaDisplay = formatAreaDisplay(areaRaw);

    const wrongDisplay = wrongRaw ? toNepaliDigit(wrongRaw) : '................';
    const correctDisplay = correctRaw ? toNepaliDigit(correctRaw) : '................';
    const customDisplay = customClauseRaw ? toNepaliDigit(customClauseRaw) : '';

    const issueClause = cfg.buildClause(wrongDisplay, correctDisplay, issueRelType, customDisplay);

    let sabikClean = sabikRaw ? toNepaliDigit(sabikRaw).replace(/^साविक\s+/, '').trim() : '';
    const sabikHtmlSegment = sabikClean ? `साविक <span style="font-weight:bold;">${escapeHtml(sabikClean)}</span> ` : '';
    const sheetHtmlSegment = sheetRaw ? `सिट नं. <span style="font-weight:bold;">${escapeHtml(toNepaliDigit(sheetRaw))}</span>, ` : '';

    let citBodyHtml = '';
    if (citNoNep || citDateNep) {
        const citParts = [];
        if (citNoNep) citParts.push(`ना.प्र.नं. <span style="font-weight:bold;">${escapeHtml(citNoNep)}</span>`);
        if (citDateNep) citParts.push(`जारी मिति: <span style="font-weight:bold;">${escapeHtml(citDateNep)}</span>`);
        if (citDistRaw) citParts.push(`जिल्ला: ${escapeHtml(citDistRaw)}`);
        citBodyHtml = ` (${citParts.join(', ')})`;
    }

    const closingHtml = (issueType === 'old_to_new_photo')
        ? `भएको हुँदा तहाँ कार्यालयको स्रेस्ता/प्रमाणपुर्जामा विवरण अद्यावधिक गरी नियमानुसार फोटो टाँस सहितको नयाँ जग्गाधनी दर्ता प्रमाणपुर्जा उपलब्ध गराइदिनुहुन सिफारिस साथ सादर अनुरोध छ ।`
        : `देखिएको हुँदा सोही बमोजिम तहाँ कार्यालयको स्रेस्ता/प्रमाणपुर्जामा विवरण अद्यावधिक गरी नियमानुसार फोटो टाँस सहितको नयाँ जग्गाधनी दर्ता प्रमाणपुर्जा उपलब्ध गराइदिनुहुन सिफारिस साथ सादर अनुरोध छ ।`;

    const bodyHtml =
        `उपरोक्त सम्बन्धमा झापा जिल्ला, गौरादह नगरपालिका वडा नं. ${escapeHtml(appWardNep)} मा स्थायी बसोबास गर्ने ` +
        `<span style="font-weight:bold;">${escapeHtml(ownerDisplay)}</span>${citBodyHtml}ले यस वडा कार्यालयमा पेस गर्नुभएको ` +
        `माग निवेदन तथा संलग्न प्रमाण कागजातहरूको आधारमा बुझ्दा निजको नाममा ${sabikHtmlSegment}हाल गौरादह नगरपालिका वडा नं. ` +
        `${escapeHtml(landWardNep)} मा दर्ता कायम रहेको ${sheetHtmlSegment}कित्ता नं. ` +
        `<span style="font-weight:bold;">${escapeHtml(kittaDisplay)}</span> को क्षेत्रफल ` +
        `<span style="font-weight:bold;">${escapeHtml(areaDisplay)}</span> भएको जग्गाको हकमा ` +
        `<span style="font-weight:600;">${escapeHtml(issueClause)}</span> ${closingHtml}`;

    let citTapasilText = citNoNep || '................';
    if (citDateNep || citDistRaw) {
        const meta = [];
        if (citDateNep) meta.push(`जारी मिति: ${citDateNep}`);
        if (citDistRaw && (citNoNep || citDateNep)) meta.push(`जिल्ला: ${citDistRaw}`);
        if (meta.length > 0) citTapasilText += ` (${meta.join(', ')})`;
    }

    return {
        ay,
        chalaniNep: chalaniRaw ? toNepaliDigit(chalaniRaw) : '',
        mitiNep: mitiRaw ? toNepaliDigit(mitiRaw) : '................',
        nsStr: (window.NepalSambat && typeof window.NepalSambat.formatPrint === 'function')
            ? window.NepalSambat.formatPrint(nsRaw, mitiRaw)
            : (nsRaw || '११४७'),
        bodyHtml,
        tapasilRows: [
            { label: 'जग्गाधनीको नाम', value: ownerDisplay },
            { label: 'स्थायी ठेगाना', value: `गौरादह नगरपालिका वडा नं. ${appWardNep}, झापा` },
            { label: 'ना.प्र.नं.', value: citTapasilText },
            { label: 'बुवाको नाम', value: fatherRaw || '................' },
            { label: familyRelLabel, value: familyRelNameRaw || '................' }
        ],
        issueLabel: cfg.label,
        kittaDisplay,
        sheetDisplay: sheetRaw ? toNepaliDigit(sheetRaw) : '-'
    };
}

function updateDoc() {
    const data = buildLetterParts();

    const lblPatra = document.getElementById('lblPatraSankhya');
    if (lblPatra) lblPatra.innerHTML = `<span id="lblAY">${escapeHtml(data.ay)}</span>`;
    const lblChal = document.getElementById('lblChalani');
    if (lblChal) lblChal.innerText = data.chalaniNep;
    const lblMiti = document.getElementById('lblMiti');
    if (lblMiti) lblMiti.innerText = data.mitiNep;
    const lblNS = document.getElementById('lblNepalSamvat');
    if (lblNS) lblNS.innerText = data.nsStr || '११४७';

    const bodyEl = document.getElementById('lblLetterBody');
    if (bodyEl) bodyEl.innerHTML = data.bodyHtml;

    const tapasilEl = document.getElementById('tapasilDetailsBlock');
    if (tapasilEl) {
        tapasilEl.innerHTML = data.tapasilRows.map(row => `
            <div class="detail-line">
                <span class="detail-label">${escapeHtml(row.label)}</span>
                <span class="detail-sep">:</span>
                <span class="detail-val">${escapeHtml(row.value)}</span>
            </div>
        `).join('');
    }

    // Signatory block
    const signSelect = document.getElementById('inSignAuthority')?.value || 'नगेन्द्र भण्डारी|वडा अध्यक्ष';
    let sigName = '';
    let sigTitle = '';
    const lblSigName = document.getElementById('lblSigName');
    const lblSigTitle = document.getElementById('lblSigTitle');

    if (signSelect === 'BLANK') {
        if (lblSigName) lblSigName.style.borderTop = 'none';
    } else {
        if (lblSigName) lblSigName.style.borderTop = '1.5px dashed #000';
        if (signSelect === 'ACTING') {
            sigName = document.getElementById('inActingSignName')?.value.trim() || '....................';
            sigTitle = 'कार्यवाहक वडा अध्यक्ष';
        } else if (signSelect === 'CUSTOM') {
            sigName = document.getElementById('inCustomSignName')?.value.trim() || '....................';
            sigTitle = document.getElementById('inCustomSignTitle')?.value.trim() || '....................';
        } else {
            const parts = signSelect.split('|');
            sigName = parts[0] || '';
            sigTitle = parts[1] || '';
        }
    }
    if (lblSigName) lblSigName.innerText = sigName;
    if (lblSigTitle) lblSigTitle.innerText = sigTitle;

    if (window.MultiWard && typeof window.MultiWard.applyLetterheadToDocument === 'function') {
        window.MultiWard.applyLetterheadToDocument(document);
    }
}
window.updateDoc = updateDoc;

// ── Save, Print, Copy & Clear Actions ──────────────────
function collectFormPayload() {
    const activeWard = getActiveWardSafe();
    const ownerName = document.getElementById('inOwnerName')?.value.trim() || '';
    const issueType = document.getElementById('inIssueType')?.value || 'cit_no_diff';
    const cfg = ISSUE_CONFIGS[issueType] || ISSUE_CONFIGS.cit_no_diff;

    return {
        ay: getSelectedAY(),
        chalani: document.getElementById('inChalani')?.value.trim() || '-',
        miti: document.getElementById('inMiti')?.value.trim() || '-',
        ns: document.getElementById('inNepalSamvat')?.value.trim() || '-',
        ownerName,
        applicantName: ownerName,
        name: ownerName,
        applicantWard: document.getElementById('inApplicantWard')?.value.trim() || toNepaliDigit(activeWard),
        citNo: document.getElementById('inCitNo')?.value.trim() || '',
        citDate: document.getElementById('inCitDate')?.value.trim() || '',
        citDistrict: document.getElementById('inCitDistrict')?.value.trim() || 'झापा',
        landWard: document.getElementById('inLandWard')?.value.trim() || toNepaliDigit(activeWard),
        ward: document.getElementById('inLandWard')?.value.trim() || toNepaliDigit(activeWard),
        sabikAddr: document.getElementById('inSabikAddr')?.value.trim() || '',
        sheetNo: document.getElementById('inSheetNo')?.value.trim() || '',
        kittaNo: document.getElementById('inKittaNo')?.value.trim() || '',
        area: document.getElementById('inArea')?.value.trim() || '',
        fatherName: document.getElementById('inFatherName')?.value.trim() || '',
        familyRelLabel: document.getElementById('inFamilyRelLabel')?.value || 'हजुरबुवा को नाम',
        familyRelName: document.getElementById('inFamilyRelName')?.value.trim() || '',
        husbandName: (document.getElementById('inFamilyRelLabel')?.value || '').startsWith('पति')
            ? (document.getElementById('inFamilyRelName')?.value.trim() || '') : '',
        grandfatherName: !(document.getElementById('inFamilyRelLabel')?.value || '').startsWith('पति')
            ? (document.getElementById('inFamilyRelName')?.value.trim() || '') : '',
        showPhotoBox: document.getElementById('chkShowPhotoBox')?.checked ?? true,
        issueType,
        issueLabel: cfg.label,
        issueRelType: document.getElementById('inIssueRelType')?.value || 'बुवा',
        wrongValue: document.getElementById('inWrongValue')?.value.trim() || '',
        correctValue: document.getElementById('inCorrectValue')?.value.trim() || '',
        customClause: document.getElementById('inCustomClause')?.value.trim() || '',
        subject: 'लालपूर्जा विवरण संशोधन सिफारिस',
        signAuth: document.getElementById('inSignAuthority')?.value || '',
        actingSignName: document.getElementById('inActingSignName')?.value.trim() || '',
        customSignName: document.getElementById('inCustomSignName')?.value.trim() || '',
        customSignTitle: document.getElementById('inCustomSignTitle')?.value.trim() || '',
        sigMargin: document.getElementById('inSigMargin')?.value || '40',
        createdBy: localStorage.getItem('sifarish_user') || 'wada1',
        createdWard: activeWard,
        ward_id: parseInt(activeWard, 10) || 1,
        municipality_id: 'gauradaha',
        updatedAt: Date.now()
    };
}

function validateBeforeSave(obj) {
    if (!obj.ownerName) {
        alert("कृपया जग्गाधनीको नाम, थर अनिवार्य लेख्नुहोस् ।");
        document.getElementById('inOwnerName')?.focus();
        return false;
    }
    if (!obj.kittaNo) {
        alert("कृपया कित्ता नं. लेख्नुहोस् ।");
        document.getElementById('inKittaNo')?.focus();
        return false;
    }
    if (!obj.area) {
        alert("कृपया जग्गाको क्षेत्रफल लेख्नुहोस् ।");
        document.getElementById('inArea')?.focus();
        return false;
    }
    const cfg = ISSUE_CONFIGS[obj.issueType] || ISSUE_CONFIGS.cit_no_diff;
    if (cfg.mode === 'pair' && (!obj.wrongValue || !obj.correctValue)) {
        alert("कृपया पुर्जामा उल्लेख गलत विवरण र सही विवरण दुवै लेख्नुहोस् ।");
        document.getElementById(obj.wrongValue ? 'inCorrectValue' : 'inWrongValue')?.focus();
        return false;
    }
    if (cfg.mode === 'custom' && !obj.customClause) {
        alert("कृपया संशोधन / अद्यावधिकको व्यहोरा लेख्नुहोस् ।");
        document.getElementById('inCustomClause')?.focus();
        return false;
    }
    return true;
}

async function printAndSaveSystem() {
    const obj = collectFormPayload();
    if (!validateBeforeSave(obj)) return;

    const recordId = document.getElementById('editRecordIndex')?.value.trim() || '';
    try {
        let savedId = recordId;
        if (db) {
            if (window.SifarishSaveService && typeof window.SifarishSaveService.saveOrUpdateRecord === 'function') {
                const res = await window.SifarishSaveService.saveOrUpdateRecord({
                    db,
                    collectionName: 'lalpurjaSamsodhanRecords',
                    data: obj,
                    recordId,
                    category: 'land',
                    silent: true
                });
                savedId = (res && res.savedId) ? res.savedId : recordId;
            } else if (recordId) {
                await db.collection('lalpurjaSamsodhanRecords').doc(recordId).update(obj);
            } else {
                obj.timestamp = Date.now();
                const ref = await db.collection('lalpurjaSamsodhanRecords').add(obj);
                savedId = ref.id;
            }
        } else if (!savedId) {
            savedId = 'lalpurja_' + Date.now();
        }

        if (savedId) {
            document.getElementById('editRecordIndex').value = savedId;
            const titleEl = document.getElementById('formMainTitle');
            if (titleEl) titleEl.innerText = `🔄 सम्पादन मोड: ${obj.ownerName}`;
            const idx = globalDatabase.findIndex(r => r.id === savedId);
            if (idx !== -1) globalDatabase[idx] = { ...globalDatabase[idx], ...obj, id: savedId };
            else globalDatabase.unshift({ id: savedId, ...obj });
            renderDatabaseTable();
        }

        const existingToast = document.getElementById('sifarishToastNotification');
        if (existingToast) existingToast.remove();
        window.print();
    } catch (e) {
        console.error('[LalpurjaSamsodhan] Save failed:', e);
        alert("अभिलेख सुरक्षित गर्न सकिएन: " + (e.message || e));
    }
}
window.printAndSaveSystem = printAndSaveSystem;

function quickPrintOnly() {
    const existingToast = document.getElementById('sifarishToastNotification');
    if (existingToast) existingToast.remove();
    window.print();
}
window.quickPrintOnly = quickPrintOnly;

function copyLetterText() {
    const data = buildLetterParts();
    const bodyPlain = (document.getElementById('lblLetterBody')?.innerText || '').trim();
    const sigName = document.getElementById('lblSigName')?.innerText.trim() || '';
    const sigTitle = document.getElementById('lblSigTitle')?.innerText.trim() || '';

    const lines = [
        `प.सं.: ${data.ay}`,
        `च.नं.: ${data.chalaniNep || ''}`,
        `मिति: ${data.mitiNep} (ने.सं.: ${data.nsStr})`,
        '',
        'श्री भूमि प्रशासन कार्यालय,',
        'दमक, झापा ।',
        '',
        'विषयः जग्गाधनी दर्ता प्रमाणपुर्जा (स्रेस्ता) विवरण संशोधन / अद्यावधिक सिफारिस सम्बन्धमा ।',
        '',
        'महोदय,',
        bodyPlain,
        '',
        'तपसिलः',
        ...data.tapasilRows.map(r => `• ${r.label}: ${r.value}`),
        '',
        sigName ? `${sigName}\n${sigTitle}` : ''
    ];
    const fullText = lines.filter(l => l !== null && l !== undefined).join('\n');

    const showFeedback = () => {
        const banner = document.getElementById('copyFeedbackBanner');
        if (!banner) return;
        banner.style.display = 'block';
        clearTimeout(window._lsCopyTimer);
        window._lsCopyTimer = setTimeout(() => { banner.style.display = 'none'; }, 2600);
    };

    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(fullText).then(showFeedback).catch(() => {
            fallbackCopyText(fullText, showFeedback);
        });
    } else {
        fallbackCopyText(fullText, showFeedback);
    }
}
window.copyLetterText = copyLetterText;

function fallbackCopyText(text, onDone) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (e) {}
    ta.remove();
    if (typeof onDone === 'function') onDone();
}

function clearForm() {
    const activeWardNep = toNepaliDigit(getActiveWardSafe());
    document.getElementById('editRecordIndex').value = '';
    const titleEl = document.getElementById('formMainTitle');
    if (titleEl) titleEl.innerText = '🧾 लालपूर्जा विवरण संशोधन सिफारिस';

    const emptyIds = [
        'inChalani', 'inOwnerName', 'inCitNo', 'inCitDate', 'inSabikAddr',
        'inSheetNo', 'inKittaNo', 'inArea', 'inFatherName', 'inFamilyRelName',
        'inWrongValue', 'inCorrectValue', 'inCustomClause',
        'inActingSignName', 'inCustomSignName', 'inCustomSignTitle'
    ];
    emptyIds.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });

    const ayDefault = document.getElementById('ay3');
    if (ayDefault) ayDefault.checked = true;
    document.getElementById('inApplicantWard').value = activeWardNep;
    document.getElementById('inLandWard').value = activeWardNep;
    document.getElementById('inCitDistrict').value = 'झापा';
    document.getElementById('inFamilyRelLabel').value = 'हजुरबुवा को नाम';
    document.getElementById('inIssueType').value = 'cit_no_diff';
    document.getElementById('inIssueRelType').value = 'बुवा';
    document.getElementById('inSignAuthority').value = 'नगेन्द्र भण्डारी|वडा अध्यक्ष';
    document.getElementById('inSigMargin').value = '40';
    const chkPhoto = document.getElementById('chkShowPhotoBox');
    if (chkPhoto) chkPhoto.checked = true;

    initDefaultDate();
    toggleFamilyLabel();
    togglePhotoBoxVisibility();
    toggleCustomSign();
    adjustSignaturePosition('40');
    onIssueTypeChange();
}
window.clearForm = clearForm;

// ── Abhilekh Rendering, Edit & Soft Delete ─────────────
function renderDatabaseTable() {
    const tbody = document.getElementById('dbTableBody');
    if (!tbody) return;
    const query = (document.getElementById('searchField')?.value || '').trim().toLowerCase();

    const activeWard = getActiveWardSafe();
    const isSuper = (window.MultiWard && typeof window.MultiWard.isSuperAdmin === 'function')
        ? window.MultiWard.isSuperAdmin()
        : (localStorage.getItem('sifarish_admin') === 'true');

    const filtered = globalDatabase.filter(r => {
        if (r.isDeleted) return false;
        const wardMatch = isSuper || (String(r.createdWard || r.ward_id || '1') === String(activeWard));
        if (!wardMatch) return false;
        if (!query) return true;
        const haystack = [
            r.ownerName, r.applicantName, r.name, r.citNo, r.kittaNo, r.sheetNo,
            r.fatherName, r.familyRelName, r.chalani, r.issueLabel
        ].filter(Boolean).join(' ').toLowerCase();
        return haystack.includes(query);
    });

    if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding:20px; color:#718096;">कुनै अभिलेख फेला परेन ।</td></tr>';
        return;
    }

    tbody.innerHTML = filtered.map((r, i) => {
        const cfg = ISSUE_CONFIGS[r.issueType] || {};
        const issueTitle = r.issueLabel || cfg.label || '-';
        const kittaSheet = `कि.नं. ${toNepaliDigit(r.kittaNo || '-')}${r.sheetNo ? ' (सिट: ' + toNepaliDigit(r.sheetNo) + ')' : ''}`;
        const safeJsId = escapeHtml(JSON.stringify(String(r.id || '')));
        return `
            <tr>
                <td>${toNepaliDigit(i + 1)}</td>
                <td><strong>${escapeHtml(r.ownerName || r.name || '-')}</strong></td>
                <td>${escapeHtml(issueTitle)}</td>
                <td>${escapeHtml(kittaSheet)}</td>
                <td style="white-space:nowrap;">
                    <button type="button" onclick="editFromDB(${safeJsId})" style="background:#3182ce; color:#fff; border:none; padding:4px 8px; border-radius:4px; cursor:pointer; font-size:0.78rem;">खोल्नुहोस्</button>
                    <button type="button" onclick="deleteFromDB(${safeJsId})" style="background:#e53e3e; color:#fff; border:none; padding:4px 8px; border-radius:4px; cursor:pointer; font-size:0.78rem; margin-left:4px;">हटाउनुस्</button>
                </td>
            </tr>
        `;
    }).join('');
}
window.renderDatabaseTable = renderDatabaseTable;

function editFromDB(id) {
    const rec = globalDatabase.find(r => r.id === id);
    if (!rec) return;

    if (window.NepalSambat && typeof window.NepalSambat.setCurrentRecord === 'function') {
        window.NepalSambat.setCurrentRecord(rec);
    }

    document.getElementById('editRecordIndex').value = id;
    const titleEl = document.getElementById('formMainTitle');
    if (titleEl) titleEl.innerText = `🔄 सम्पादन मोड: ${rec.ownerName || rec.name || ''}`;

    document.querySelectorAll('input[name="ayRadio"]').forEach(r => { r.checked = (r.value === (rec.ay || '२०८३/०८४')); });
    document.getElementById('inChalani').value = (rec.chalani === '-' ? '' : (rec.chalani || ''));
    document.getElementById('inMiti').value = (rec.miti === '-' ? '' : (rec.miti || ''));
    document.getElementById('inNepalSamvat').value = (rec.ns === '-' ? '' : (rec.ns || ''));

    document.getElementById('inOwnerName').value = rec.ownerName || rec.name || '';
    document.getElementById('inApplicantWard').value = rec.applicantWard || toNepaliDigit(getActiveWardSafe());
    document.getElementById('inCitNo').value = rec.citNo || '';
    document.getElementById('inCitDate').value = rec.citDate || '';
    document.getElementById('inCitDistrict').value = rec.citDistrict || 'झापा';
    document.getElementById('inLandWard').value = rec.landWard || rec.ward || toNepaliDigit(getActiveWardSafe());
    document.getElementById('inSabikAddr').value = rec.sabikAddr || '';
    document.getElementById('inSheetNo').value = rec.sheetNo || '';
    document.getElementById('inKittaNo').value = rec.kittaNo || '';
    document.getElementById('inArea').value = rec.area || '';

    document.getElementById('inFatherName').value = rec.fatherName || '';
    document.getElementById('inFamilyRelLabel').value = rec.familyRelLabel || 'हजुरबुवा को नाम';
    toggleFamilyLabel();
    document.getElementById('inFamilyRelName').value = rec.familyRelName || rec.grandfatherName || rec.husbandName || '';

    const chkPhoto = document.getElementById('chkShowPhotoBox');
    if (chkPhoto) chkPhoto.checked = (rec.showPhotoBox !== false);
    togglePhotoBoxVisibility();

    document.getElementById('inIssueType').value = rec.issueType || 'cit_no_diff';
    document.getElementById('inIssueRelType').value = rec.issueRelType || 'बुवा';
    document.getElementById('inWrongValue').value = rec.wrongValue || '';
    document.getElementById('inCorrectValue').value = rec.correctValue || '';
    document.getElementById('inCustomClause').value = rec.customClause || '';

    if (rec.signAuth) document.getElementById('inSignAuthority').value = rec.signAuth;
    document.getElementById('inActingSignName').value = rec.actingSignName || '';
    document.getElementById('inCustomSignName').value = rec.customSignName || '';
    document.getElementById('inCustomSignTitle').value = rec.customSignTitle || '';
    toggleCustomSign();

    if (rec.sigMargin) {
        document.getElementById('inSigMargin').value = rec.sigMargin;
        adjustSignaturePosition(rec.sigMargin);
    }

    onIssueTypeChange();
    toggleModal(false);
}
window.editFromDB = editFromDB;

async function deleteFromDB(id) {
    if (!confirm("के तपाईं यो सिफारिस अभिलेख हटाउन चाहनुहुन्छ?")) return;
    try {
        if (typeof window.softDeleteRecord === 'function') {
            const rec = globalDatabase.find(r => r.id === id) || {};
            await window.softDeleteRecord('lalpurjaSamsodhanRecords', id, {
                name: rec.ownerName || rec.name,
                title: 'लालपूर्जा विवरण संशोधन सिफारिस'
            });
        } else if (db) {
            await db.collection('lalpurjaSamsodhanRecords').doc(id).delete();
        }
        globalDatabase = globalDatabase.filter(r => r.id !== id);
        window.globalDatabase = globalDatabase;
        renderDatabaseTable();
    } catch (e) {
        alert("डिलिट गर्न समस्या भयो ।");
    }
}
window.deleteFromDB = deleteFromDB;

// ── Date & Bootstrap ───────────────────────────────────
function updateNepalSambatFromMiti() {
    if (window.NepalSambat && typeof window.NepalSambat.updateNepalSambatFromMiti === 'function') {
        window.NepalSambat.updateNepalSambatFromMiti();
    }
}
window.updateNepalSambatFromMiti = updateNepalSambatFromMiti;

function initDefaultDate() {
    if (window.NepalSambat && typeof window.NepalSambat.ensureDefaultMiti === 'function') {
        window.NepalSambat.ensureDefaultMiti(false);
    }
    const inMiti = document.getElementById('inMiti');
    if (inMiti && !inMiti.value.trim()) {
        const conv = window['@sbmdkl/nepali-date-converter'];
        if (conv && typeof conv.adToBs === 'function') {
            const d = new Date();
            const utc = d.getTime() + (d.getTimezoneOffset() * 60000);
            const ktm = new Date(utc + (345 * 60000));
            const iso = `${ktm.getFullYear()}-${String(ktm.getMonth() + 1).padStart(2, '0')}-${String(ktm.getDate()).padStart(2, '0')}`;
            const bs = conv.adToBs(iso);
            if (typeof bs === 'string') {
                const p = bs.split(/[-/]/);
                inMiti.value = toNepaliDigit(`${p[0]}/${p[1].padStart(2, '0')}/${p[2].padStart(2, '0')}`);
            }
        }
    }
}

function populateFormerVdcSuggestions() {
    const dl = document.getElementById('sabikVdcSuggestions');
    if (!dl || !window.MultiWard || typeof window.MultiWard.getWardProfile !== 'function') return;
    const profile = window.MultiWard.getWardProfile(getActiveWardSafe());
    if (profile && Array.isArray(profile.formerVDCs) && profile.formerVDCs.length > 0) {
        dl.innerHTML = profile.formerVDCs.map(v => {
            const clean = String(v).replace(/^साविक\s+/, '');
            return `<option value="${escapeHtml(clean)}">`;
        }).join('');
    }
}

function initLalpurjaSamsodhanModule() {
    const activeWardNep = toNepaliDigit(getActiveWardSafe());
    const appWardEl = document.getElementById('inApplicantWard');
    const landWardEl = document.getElementById('inLandWard');
    if (appWardEl && (!appWardEl.value || appWardEl.value === '१')) appWardEl.value = activeWardNep;
    if (landWardEl && (!landWardEl.value || landWardEl.value === '१')) landWardEl.value = activeWardNep;

    const params = new URLSearchParams(window.location.search);
    pendingDeepLinkId = params.get('id') || params.get('edit') || '';

    populateFormerVdcSuggestions();
    initDefaultDate();
    toggleFamilyLabel();
    togglePhotoBoxVisibility();
    toggleCustomSign();
    onIssueTypeChange();

    if (db) {
        (window._firebaseAuthReady || Promise.resolve()).then(() => {
            db.collection('lalpurjaSamsodhanRecords').onSnapshot(snap => {
                globalDatabase = [];
                snap.forEach(doc => globalDatabase.push({ id: doc.id, ...doc.data() }));
                globalDatabase.sort((a, b) => (b.updatedAt || b.timestamp || 0) - (a.updatedAt || a.timestamp || 0));
                window.globalDatabase = globalDatabase;
                renderDatabaseTable();

                if (pendingDeepLinkId) {
                    const target = pendingDeepLinkId;
                    pendingDeepLinkId = '';
                    editFromDB(target);
                }
            }, () => {});
        }).catch(() => {});
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initLalpurjaSamsodhanModule);
} else {
    initLalpurjaSamsodhanModule();
}
