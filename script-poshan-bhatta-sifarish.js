// ══════════════════════════════════════════════════════
//  script-poshan-bhatta-sifarish.js
//  सुत्केरी पोषण भत्ता सिफारिस (Smart Birth Cert Auto-Fill + Multi-Ward)
//  Collection: poshanBhattaRecords
// ══════════════════════════════════════════════════════

const firebaseConfig = (typeof window !== 'undefined' && typeof window.getFirebaseConfig === 'function')
    ? window.getFirebaseConfig()
    : ((typeof window !== 'undefined' && window.SIFARISH_FIREBASE_CONFIG) ? window.SIFARISH_FIREBASE_CONFIG : null);

if (typeof firebase !== 'undefined' && !firebase.apps.length && firebaseConfig) {
    firebase.initializeApp(firebaseConfig);
}
const db = (typeof firebase !== 'undefined' && firebase.firestore) ? firebase.firestore() : null;
window.db = db;

let globalDatabase = [];
window.globalDatabase = globalDatabase;
let pendingDeepLinkId = '';

// Cache parsed parent details so switching निवेदक between आमा/बुबा keeps citizenship in sync
const parsedParentCache = {
    fatherName: '',
    fatherCit: '',
    motherName: '',
    motherCit: ''
};
let isApplicantManuallyEdited = false;

// ── Shared Safe Helpers ────────────────────────────────
function escapeHtml(str) {
    if (window.SifarishSecurity && typeof window.SifarishSecurity.escapeHtml === 'function') {
        return window.SifarishSecurity.escapeHtml(str);
    }
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;')
        .replace(/`/g, '&#96;');
}

function toNepaliDigit(num) {
    if (num === null || num === undefined) return '';
    const nep = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];
    return String(num).replace(/[0-9]/g, d => nep[d]);
}
window.toNepaliDigit = toNepaliDigit;

function toEnglishDigit(num) {
    if (num === null || num === undefined) return '';
    const nep = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];
    return String(num).replace(/[०-९]/g, d => {
        const idx = nep.indexOf(d);
        return idx !== -1 ? String(idx) : d;
    });
}
window.toEnglishDigit = toEnglishDigit;

function getActiveWardSafe() {
    if (window.MultiWard && typeof window.MultiWard.getActiveWard === 'function') {
        return String(window.MultiWard.getActiveWard() || '1');
    }
    return String(localStorage.getItem('sifarish_ward') || '1');
}

function getSelectedAY() {
    const checked = document.querySelector('input[name="ayRadio"]:checked');
    return checked ? checked.value : '२०८३/०८४';
}

function getSelectedApplicantRole() {
    const checked = document.querySelector('input[name="applicantRoleRadio"]:checked');
    return checked ? checked.value : 'mother';
}

function autoFormatDateInput(elem, sep = '/') {
    if (!elem) return;
    const val = elem.value.trim();
    if (!val) return;
    if (/^[०-९0-9]{8}$/.test(val)) {
        elem.value = val.slice(0, 4) + sep + val.slice(4, 6) + sep + val.slice(6, 8);
    } else if (/^[०-९0-9]{4}[/.-][०-९0-9]{4}$/.test(val)) {
        elem.value = val.slice(0, 7) + sep + val.slice(7, 9);
    }
}

function onBirthDateInput() {
    autoFormatDateInput(document.getElementById('inBirthDateBS'), '/');
}
window.onBirthDateInput = onBirthDateInput;

// ── UI Control Toggles ─────────────────────────────────
function toggleCustomReceiver() {
    const sel = document.getElementById('inReceiverOffice')?.value || 'DEFAULT';
    const box = document.getElementById('customReceiverBox');
    if (box) box.style.display = (sel === 'CUSTOM') ? 'block' : 'none';
}
window.toggleCustomReceiver = toggleCustomReceiver;

function toggleCustomOrder() {
    const sel = document.getElementById('inChildOrder')?.value || 'पहिलो';
    const inp = document.getElementById('inCustomChildOrder');
    if (inp) inp.style.display = (sel === 'CUSTOM') ? 'block' : 'none';
}
window.toggleCustomOrder = toggleCustomOrder;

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

// ── Applicant Auto-Sync with Mother / Father ───────────
function onParentFieldInput() {
    if (isApplicantManuallyEdited) return;
    const role = getSelectedApplicantRole();
    const fatherVal = document.getElementById('inFatherName')?.value.trim() || '';
    const motherVal = document.getElementById('inMotherName')?.value.trim() || '';
    const appInp = document.getElementById('inApplicantName');
    const citInp = document.getElementById('inApplicantCitNo');

    if (role === 'mother' && appInp) {
        appInp.value = motherVal;
        if (citInp && parsedParentCache.motherCit) citInp.value = parsedParentCache.motherCit;
    } else if (role === 'father' && appInp) {
        appInp.value = fatherVal;
        if (citInp && parsedParentCache.fatherCit) citInp.value = parsedParentCache.fatherCit;
    }
}
window.onParentFieldInput = onParentFieldInput;

function onManualApplicantEdit() {
    const role = getSelectedApplicantRole();
    const curVal = document.getElementById('inApplicantName')?.value.trim() || '';
    const targetVal = role === 'mother'
        ? (document.getElementById('inMotherName')?.value.trim() || '')
        : (role === 'father' ? (document.getElementById('inFatherName')?.value.trim() || '') : '');
    if (role === 'custom' || (curVal !== '' && curVal !== targetVal)) {
        isApplicantManuallyEdited = true;
    } else if (curVal === '') {
        isApplicantManuallyEdited = false;
    }
}
window.onManualApplicantEdit = onManualApplicantEdit;

function onApplicantRoleChange() {
    const role = getSelectedApplicantRole();
    const appInp = document.getElementById('inApplicantName');
    const citInp = document.getElementById('inApplicantCitNo');
    if (role === 'mother') {
        isApplicantManuallyEdited = false;
        if (appInp) appInp.value = document.getElementById('inMotherName')?.value.trim() || '';
        if (citInp && parsedParentCache.motherCit) citInp.value = parsedParentCache.motherCit;
    } else if (role === 'father') {
        isApplicantManuallyEdited = false;
        if (appInp) appInp.value = document.getElementById('inFatherName')?.value.trim() || '';
        if (citInp && parsedParentCache.fatherCit) citInp.value = parsedParentCache.fatherCit;
    } else {
        isApplicantManuallyEdited = true;
    }
    updateDoc();
}
window.onApplicantRoleChange = onApplicantRoleChange;

// ── Live Preview Computation ───────────────────────────
function buildLetterParts() {
    const activeWardNep = toNepaliDigit(getActiveWardSafe());
    const ay = getSelectedAY();
    const chalaniRaw = document.getElementById('inChalani')?.value.trim() || '';
    const mitiRaw = document.getElementById('inMiti')?.value.trim() || '';
    const nsRaw = document.getElementById('inNepalSamvat')?.value.trim() || '';

    const fatherRaw = document.getElementById('inFatherName')?.value.trim() || '';
    const motherRaw = document.getElementById('inMotherName')?.value.trim() || '';
    const appRaw = document.getElementById('inApplicantName')?.value.trim() || '';
    const appCitRaw = document.getElementById('inApplicantCitNo')?.value.trim() || '';
    const districtRaw = document.getElementById('inDistrict')?.value.trim() || 'झापा';
    const muniRaw = document.getElementById('inMunicipality')?.value.trim() || 'गौरादह नगरपालिका';
    const wardRaw = document.getElementById('inApplicantWard')?.value.trim() || activeWardNep;

    const childNameRaw = document.getElementById('inChildName')?.value.trim() || '';
    const childGender = document.getElementById('inChildGender')?.value || 'छोरी';
    const childOrderSel = document.getElementById('inChildOrder')?.value || 'पहिलो';
    const childOrderRaw = (childOrderSel === 'CUSTOM')
        ? (document.getElementById('inCustomChildOrder')?.value.trim() || 'पहिलो')
        : childOrderSel;
    const birthDateRaw = document.getElementById('inBirthDateBS')?.value.trim() || '';
    const birthRegRaw = document.getElementById('inBirthRegNo')?.value.trim() || '';
    const includeBirthReg = document.getElementById('chkIncludeBirthReg')?.checked ?? false;

    const wardNep = toNepaliDigit(wardRaw) || activeWardNep;
    const appDisplay = appRaw || motherRaw || '....................';
    const citNep = appCitRaw ? toNepaliDigit(appCitRaw) : '';
    const citSegment = citNep
        ? ` (<span style="white-space:nowrap;">ना.प्र.नं. ${escapeHtml(citNep)}</span>)`
        : '';

    let parentsHtml = '';
    if (fatherRaw && motherRaw) {
        parentsHtml = `<strong>${escapeHtml(fatherRaw)}</strong> तथा <strong>${escapeHtml(motherRaw)}</strong>को`;
    } else if (motherRaw) {
        parentsHtml = `<strong>${escapeHtml(motherRaw)}</strong>को`;
    } else if (fatherRaw) {
        parentsHtml = `<strong>${escapeHtml(fatherRaw)}</strong>को`;
    } else {
        parentsHtml = `<strong>....................</strong> तथा <strong>....................</strong>को`;
    }

    const childDisplay = childNameRaw || '....................';
    const dobFormatted = birthDateRaw
        ? toNepaliDigit(toEnglishDigit(birthDateRaw).replace(/[.-]/g, '/'))
        : '..../..../....';
    const birthRegClause = (includeBirthReg && birthRegRaw)
        ? ` (जन्म दर्ता नं. ${escapeHtml(toNepaliDigit(birthRegRaw))})`
        : '';

    const bodyHtml =
        `प्रस्तुत विषयमा जिल्ला ${escapeHtml(districtRaw)} ${escapeHtml(muniRaw)} वडा नं. ${escapeHtml(wardNep)} ` +
        `मा बसोबास गर्ने <strong>${escapeHtml(appDisplay)}</strong>${citSegment} ले यस वडा कार्यालयमा दिनुभएको माग निवेदन अनुसार ` +
        `${parentsHtml} ${escapeHtml(childOrderRaw)} सन्तान ${escapeHtml(childGender)} ` +
        `<strong>${escapeHtml(childDisplay)}</strong>${birthRegClause}को मिति: ` +
        `<strong>${escapeHtml(dobFormatted)}</strong> गते जन्म भएको हुँदा तहाँ कार्यालयको नियमानुसार ` +
        `सुत्केरी पोषण भत्ता उपलब्ध गराईदिन हुन सिफारिस साथ अनुरोध छ ।`;

    return {
        ay,
        chalaniNep: chalaniRaw ? toNepaliDigit(chalaniRaw) : '',
        mitiNep: mitiRaw ? toNepaliDigit(mitiRaw) : '................',
        nsStr: (window.NepalSambat && typeof window.NepalSambat.formatPrint === 'function')
            ? window.NepalSambat.formatPrint(nsRaw, mitiRaw)
            : (nsRaw || '११४७'),
        bodyHtml,
        appDisplay,
        citNep,
        childDisplay,
        dobFormatted,
        fatherRaw,
        motherRaw,
        childOrderRaw,
        childGender
    };
}

function resolveReceiverLines() {
    const sel = document.getElementById('inReceiverOffice')?.value || 'DEFAULT';
    if (sel === 'HEALTH') {
        return ['श्री गौरादह नगरपालिका,', 'स्वास्थ्य शाखा,', 'गौरादह, झापा ।'];
    }
    if (sel === 'CUSTOM') {
        const raw = document.getElementById('inCustomReceiver')?.value.trim() || '';
        if (raw) {
            return raw.split(/[\n,]+/).map(s => s.trim()).filter(Boolean);
        }
    }
    return ['श्री गौरादह नगरपालिका,', 'नगर कार्यपालिकाको कार्यालय,', 'गौरादह, झापा ।'];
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

    const recEl = document.getElementById('lblReceiverAddress');
    if (recEl) {
        const lines = resolveReceiverLines();
        recEl.innerHTML = lines.map(l => escapeHtml(l)).join('<br>');
    }

    const bodyEl = document.getElementById('lblLetterBody');
    if (bodyEl) bodyEl.innerHTML = data.bodyHtml;

    // Signatory block (supports वडा अध्यक्ष, वडा सचिव, कार्यवाहक, Custom & Blank)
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

// ── Birth Certificate HTML & Smart Paste Auto-Fill Engine ──
function showAutofillStatus(msg, isError = false) {
    const el = document.getElementById('autofillBanner');
    if (!el) return;
    el.style.display = 'block';
    el.style.background = isError ? '#fed7d7' : '#c6f6d5';
    el.style.color = isError ? '#9b2c2c' : '#22543d';
    el.style.borderColor = isError ? '#feb2b2' : '#9ae6b4';
    el.textContent = msg;
}

function parseBirthCertificateDOM(doc) {
    if (!doc) return 0;

    function clean(str) {
        if (!str) return '';
        return str.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
    }

    function getCleanNodeText(node) {
        if (!node) return '';
        if (node.nodeType === 3) return node.nodeValue || '';
        if (node.nodeType !== 1) return '';
        const tag = node.tagName;
        if (tag === 'SCRIPT' || tag === 'STYLE') return '';
        if (tag === 'BR') return '\n';
        const isBlock = /^(TR|P|DIV|LI|DT|DD|H[1-6])$/.test(tag);
        const isCell = /^(TD|TH)$/.test(tag);
        let out = '';
        for (const ch of node.childNodes) {
            out += getCleanNodeText(ch);
            if (isCell) out += ' ';
        }
        if (isCell) out = out.trim() + ' | ';
        else if (isBlock) out = out.trim() + '\n';
        return out;
    }

    function extractRowText(row) {
        if (!row) return '';
        const cells = row.querySelectorAll('th, td');
        if (cells.length > 0) {
            return Array.from(cells).map(c => clean(getCleanNodeText(c).replace(/\|/g, ' '))).filter(Boolean).join(' ');
        }
        return clean(getCleanNodeText(row));
    }

    function extractCellText(cell) {
        if (!cell) return '';
        return clean(getCleanNodeText(cell).replace(/\s*\|\s*/g, ' '));
    }

    function isCorruptedOrInvalid(str) {
        if (!str) return true;
        const cleanStr = str.replace(/[\uFFFD?\s,.\-–:()\/]+/g, '').trim();
        return cleanStr.length === 0;
    }

    function hasValidNepali(str) {
        if (!str) return false;
        const nepaliLetters = str.match(/[\u0900-\u097F]/g);
        const corruptedLetters = str.match(/[\uFFFD?]/g);
        if (!nepaliLetters) return false;
        if (corruptedLetters && corruptedLetters.length > nepaliLetters.length) return false;
        return true;
    }

    const stopKeywords = [
        'Full Name', 'पूरा नाम', 'नाम (नेपालीमा)', 'नाम (नेपाली)', 'नाम (अंग्रेजीमा)', 'जन्म मिति', 'Date of Birth',
        'लिङ्ग', 'Sex', 'जन्म स्थान', 'Birth Place', 'स्थायी ठेगाना', 'ठेगाना', 'Permanent Address',
        'बाजेको पूरा नाम', 'बाजेको नाम', 'हजुरबुवाको पूरा नाम', 'हजुरबुवाको नाम', 'Full Name of Grandfather',
        'बाबुको विवरण', 'बाबुको पूरा नाम', 'बाबुको नाम', 'बाबुको नागरिकता', "Father's Details", "Father's Name",
        'आमाको विवरण', 'आमाको पूरा नाम', 'आमाको नाम', 'आमाको नागरिकता', "Mother's Details", "Mother's Name",
        'सूचकको विवरण', 'सूचकको नाम', 'सूचकको', 'सूचना दिने', "Informant's Details", "Applicant's Details",
        'नागरिकता प्रमाणपत्र नं', 'नागरिकता नं', 'राष्ट्रिय परिचय नं', 'राष्ट्रिय परिचयपत्र नं', 'दर्ता नम्बर', 'Registration No',
        'हजुरबुवा', 'बाजेको', 'बाबुको', 'आमाको', 'शिशुको'
    ];

    function cleanTrailingLabels(val, currentLabels) {
        if (!val) return '';
        const firstLine = val.replace(/^[:\s\-–]+/, '').trim().split(/[\r\n]+/)[0].trim();
        let minIdx = firstLine.length;
        for (const kw of stopKeywords) {
            if (currentLabels && currentLabels.some(l => l.includes(kw) || kw.includes(l))) continue;
            const idx = firstLine.indexOf(kw);
            if (idx > 0 && idx < minIdx) minIdx = idx;
        }
        return firstLine.substring(0, minIdx).replace(/^[:\s\-–]+|[:\s\-–]+$/g, '').trim();
    }

    function findValueByLabels(labelList) {
        const labelNodes = doc.querySelectorAll('strong, b, span, label, th, td, dt, dd, p');
        for (const el of labelNodes) {
            if (el.children.length > 3) continue;
            const t = clean(el.textContent || '');
            for (const lbl of labelList) {
                if (t.includes(lbl)) {
                    if (el.nextSibling && el.nextSibling.textContent) {
                        const sibTxt = clean(el.nextSibling.textContent);
                        if (sibTxt && !labelList.some(l => sibTxt.startsWith(l))) {
                            const res = cleanTrailingLabels(sibTxt, labelList);
                            if (res && !isCorruptedOrInvalid(res)) return res;
                        }
                    }
                    const idx = t.indexOf(lbl);
                    const after = t.substring(idx + lbl.length).replace(/^[:\s\-–]+/, '').trim();
                    if (after && after !== lbl) {
                        const res = cleanTrailingLabels(after, labelList);
                        if (res && !isCorruptedOrInvalid(res)) return res;
                    }
                    const td = el.closest('td, th');
                    if (td && td.nextElementSibling) {
                        const nextVal = clean(td.nextElementSibling.textContent || '');
                        if (nextVal && !labelList.some(l => nextVal.startsWith(l))) {
                            const res = cleanTrailingLabels(nextVal, labelList);
                            if (res && !isCorruptedOrInvalid(res)) return res;
                        }
                    }
                }
            }
        }
        const rawBody = doc.body ? getCleanNodeText(doc.body) : '';
        const bodyLines = rawBody.split(/[\r\n]+/);
        for (const line of bodyLines) {
            const cl = clean(line);
            for (const lbl of labelList) {
                if (cl.includes(lbl)) {
                    const idx = cl.indexOf(lbl);
                    const after = cl.substring(idx + lbl.length).replace(/^[:\s\-–]+/, '').trim();
                    if (after) {
                        const res = cleanTrailingLabels(after, labelList);
                        if (res && !isCorruptedOrInvalid(res)) return res;
                    }
                }
            }
        }
        return '';
    }

    function extractCitToken(txt) {
        if (!txt) return '';
        const afterColon = txt.includes(':') ? txt.split(':').slice(1).join(':').trim() : txt.trim();
        const parenMatch = afterColon.match(/\(([०-९0-9][०-९0-9\/-]*)\)/);
        if (parenMatch && parenMatch[1]) return parenMatch[1].trim();
        const seqMatch = afterColon.match(/([०-९0-9]+(?:[\/-][०-९0-9]+)+)/);
        if (seqMatch && seqMatch[1]) return seqMatch[1].trim();
        const singleMatch = afterColon.match(/([०-९0-9]{4,})/);
        if (singleMatch && singleMatch[1]) return singleMatch[1].trim();
        return '';
    }

    const childData = { nameNP: '', nameEN: '', regNo: '' };
    const fatherData = { nameNP: '', nameEN: '', cit: '' };
    const motherData = { nameNP: '', nameEN: '', cit: '' };
    const informantData = { nameNP: '', rel: '', cit: '' };

    const tables = doc.querySelectorAll('table');
    for (const tbl of tables) {
        const rows = tbl.querySelectorAll('tr');
        if (rows.length === 0) continue;

        let multiColFound = false;
        let fatherCol = -1;
        let motherCol = -1;
        let headerRowIdx = -1;

        for (let rIdx = 0; rIdx < rows.length; rIdx++) {
            const cells = rows[rIdx].querySelectorAll('th, td');
            let rf = -1;
            let rm = -1;
            for (let cIdx = 0; cIdx < cells.length; cIdx++) {
                const cellTxt = extractCellText(cells[cIdx]);
                const hasF = (cellTxt.includes('बाबुको') || cellTxt.toLowerCase().includes('father')) && !cellTxt.includes('हजुरबाबु');
                const hasM = cellTxt.includes('आमाको') || cellTxt.toLowerCase().includes('mother');
                if (hasF && !hasM) rf = cIdx;
                if (hasM && !hasF) rm = cIdx;
            }
            if (rf !== -1 && rm !== -1 && rf !== rm) {
                fatherCol = rf;
                motherCol = rm;
                headerRowIdx = rIdx;
                multiColFound = true;
                break;
            }
        }

        if (multiColFound && headerRowIdx !== -1) {
            for (let rIdx = headerRowIdx + 1; rIdx < rows.length; rIdx++) {
                const cells = rows[rIdx].querySelectorAll('th, td');
                if (cells.length === 0) continue;
                const rowLabel = extractRowText(rows[rIdx]);
                const fTxt = (fatherCol < cells.length) ? extractCellText(cells[fatherCol]) : '';
                const mTxt = (motherCol < cells.length) ? extractCellText(cells[motherCol]) : '';
                const stripLabel = txt => txt.replace(/^(?:पूरा नाम|नाम|Full Name|नागरिकता प्रमाणपत्र नं\.?|नागरिकता नं\.?|Citizenship No\.?)[:\s\-–]+/i, '').trim();

                if (rowLabel.includes('पूरा नाम') || rowLabel.includes('नाम (नेपाली') || rowLabel.includes('नाम:')) {
                    const fv = stripLabel(fTxt);
                    const mv = stripLabel(mTxt);
                    if (!fatherData.nameNP && fv && !isCorruptedOrInvalid(fv)) fatherData.nameNP = fv;
                    if (!motherData.nameNP && mv && !isCorruptedOrInvalid(mv)) motherData.nameNP = mv;
                } else if (rowLabel.includes('Full Name')) {
                    const fv = stripLabel(fTxt);
                    const mv = stripLabel(mTxt);
                    if (!fatherData.nameEN && fv && !isCorruptedOrInvalid(fv)) fatherData.nameEN = fv;
                    if (!motherData.nameEN && mv && !isCorruptedOrInvalid(mv)) motherData.nameEN = mv;
                } else if (rowLabel.includes('नागरिकता') || rowLabel.includes('Citizenship')) {
                    if (!fatherData.cit && fTxt) fatherData.cit = extractCitToken(stripLabel(fTxt));
                    if (!motherData.cit && mTxt) motherData.cit = extractCitToken(stripLabel(mTxt));
                }
            }
        } else {
            let activeSection = 'child';
            for (let rIdx = 0; rIdx < rows.length; rIdx++) {
                const row = rows[rIdx];
                const rowTxt = extractRowText(row);
                if (!rowTxt) continue;

                const cells = row.querySelectorAll('th, td');
                for (const cell of cells) {
                    const cTxt = extractCellText(cell);
                    const isHeader = cell.hasAttribute('rowspan') || cell.tagName === 'TH' || cell.querySelector('strong, b') || cTxt.length < 50;
                    if (isHeader) {
                        if ((cTxt.includes('बाबुको विवरण') || cTxt.includes("Father's Details")) && !cTxt.includes('हजुरबाबु')) activeSection = 'father';
                        else if (cTxt.includes('आमाको विवरण') || cTxt.includes("Mother's Details")) activeSection = 'mother';
                        else if (cTxt.includes('सूचकको विवरण') || cTxt.includes("Informant's Details") || cTxt.includes("Applicant's Details")) activeSection = 'informant';
                        else if (cTxt.includes('बाजेको पूरा नाम') || cTxt.includes('हजुरबुवा') || cTxt.includes('Full Name of Grandfather')) activeSection = 'grandfather';
                    }
                }

                if (activeSection === 'father') {
                    if (rowTxt.includes('पूरा नाम') || rowTxt.includes('नाम (नेपाली')) {
                        const v = cleanTrailingLabels(rowTxt.split(/[:\-–]+/).slice(1).join(':').trim(), ['पूरा नाम', 'नाम']);
                        if (v && !isCorruptedOrInvalid(v) && !fatherData.nameNP) fatherData.nameNP = v;
                    } else if (rowTxt.includes('Full Name')) {
                        const v = cleanTrailingLabels(rowTxt.split(/[:\-–]+/).slice(1).join(':').trim(), ['Full Name']);
                        if (v && !isCorruptedOrInvalid(v) && !fatherData.nameEN) fatherData.nameEN = v;
                    } else if (rowTxt.includes('नागरिकता') || rowTxt.includes('Citizenship')) {
                        if (!fatherData.cit) fatherData.cit = extractCitToken(rowTxt);
                    }
                } else if (activeSection === 'mother') {
                    if (rowTxt.includes('पूरा नाम') || rowTxt.includes('नाम (नेपाली')) {
                        const v = cleanTrailingLabels(rowTxt.split(/[:\-–]+/).slice(1).join(':').trim(), ['पूरा नाम', 'नाम']);
                        if (v && !isCorruptedOrInvalid(v) && !motherData.nameNP) motherData.nameNP = v;
                    } else if (rowTxt.includes('Full Name')) {
                        const v = cleanTrailingLabels(rowTxt.split(/[:\-–]+/).slice(1).join(':').trim(), ['Full Name']);
                        if (v && !isCorruptedOrInvalid(v) && !motherData.nameEN) motherData.nameEN = v;
                    } else if (rowTxt.includes('नागरिकता') || rowTxt.includes('Citizenship')) {
                        if (!motherData.cit) motherData.cit = extractCitToken(rowTxt);
                    }
                } else if (activeSection === 'informant') {
                    if (rowTxt.includes('पूरा नाम') || rowTxt.includes('नाम:')) {
                        const v = cleanTrailingLabels(rowTxt.split(/[:\-–]+/).slice(1).join(':').trim(), ['पूरा नाम', 'नाम']);
                        if (v && !isCorruptedOrInvalid(v) && !informantData.nameNP) informantData.nameNP = v;
                    } else if (rowTxt.includes('नाता')) {
                        const v = rowTxt.split(/[:\-–]+/).pop().trim();
                        if (v && !informantData.rel) informantData.rel = v;
                    } else if (rowTxt.includes('नागरिकता') || rowTxt.includes('Citizenship')) {
                        if (!informantData.cit) informantData.cit = extractCitToken(rowTxt);
                    }
                } else if (activeSection === 'child') {
                    if ((rowTxt.includes('पूरा नाम') || rowTxt.includes('नाम (नेपाली')) && !rowTxt.includes('बाजेको') && !rowTxt.includes('बाबुको') && !rowTxt.includes('आमाको')) {
                        const v = cleanTrailingLabels(rowTxt.split(/[:\-–]+/).slice(1).join(':').trim(), ['पूरा नाम']);
                        if (v && !isCorruptedOrInvalid(v) && !childData.nameNP) childData.nameNP = v;
                    } else if (rowTxt.includes('Full Name') && !rowTxt.includes('Grandfather') && !rowTxt.includes('Father') && !rowTxt.includes('Mother')) {
                        const v = cleanTrailingLabels(rowTxt.split(/[:\-–]+/).slice(1).join(':').trim(), ['Full Name']);
                        if (v && !isCorruptedOrInvalid(v) && !childData.nameEN) childData.nameEN = v;
                    }
                }
            }
        }
    }

    if (!fatherData.nameNP) {
        const v = findValueByLabels(['बाबुको पूरा नाम:', 'बाबुको पूरा नाम', 'बाबुको नाम, थर:', 'बाबुको नाम:']);
        if (v && !isCorruptedOrInvalid(v)) fatherData.nameNP = v;
    }
    if (!fatherData.cit) {
        const v = findValueByLabels(['बाबुको नागरिकता प्रमाणपत्र नं.:', 'बाबुको नागरिकता प्रमाणपत्र नं', 'बाबुको नागरिकता नं.:', 'बाबुको नागरिकता नं']);
        if (v) fatherData.cit = extractCitToken(v);
    }
    if (!motherData.nameNP) {
        const v = findValueByLabels(['आमाको पूरा नाम:', 'आमाको पूरा नाम', 'आमाको नाम, थर:', 'आमाको नाम:']);
        if (v && !isCorruptedOrInvalid(v)) motherData.nameNP = v;
    }
    if (!motherData.cit) {
        const v = findValueByLabels(['आमाको नागरिकता प्रमाणपत्र नं.:', 'आमाको नागरिकता प्रमाणपत्र नं', 'आमाको नागरिकता नं.:', 'आमाको नागरिकता नं']);
        if (v) motherData.cit = extractCitToken(v);
    }

    const finalFatherName = hasValidNepali(fatherData.nameNP) ? fatherData.nameNP : (fatherData.nameNP || fatherData.nameEN || '');
    const finalMotherName = hasValidNepali(motherData.nameNP) ? motherData.nameNP : (motherData.nameNP || motherData.nameEN || '');

    let childNameNP = childData.nameNP;
    if (!childNameNP || !hasValidNepali(childNameNP)) {
        const cand = findValueByLabels(['शिशुको पूरा नाम:', 'शिशुको पूरा नाम', 'नाम (नेपालीमा):', 'पूरा नाम :', 'पूरा नाम:']);
        if (cand && cand !== finalFatherName && cand !== finalMotherName && hasValidNepali(cand)) {
            childNameNP = cand;
        }
    }
    if (!childNameNP && childData.nameEN) childNameNP = childData.nameEN;

    // DOB Extraction (BS direct, or AD fallback converted via nepali-date-converter)
    let extractedDobBS = '';
    const dobRaw = findValueByLabels(['जन्म मिति /Date of Birth:', 'जन्म मिति / Date of Birth:', 'जन्म मिति (वि.सं.):', 'जन्म मिति:', 'Date of Birth:']);
    if (dobRaw) {
        const bsMatch = dobRaw.match(/([०-९]{4}[/-][०-९]{1,2}[/-][०-९]{1,2})/) || dobRaw.match(/(\d{4}[/-]\d{1,2}[/-]\d{1,2})/);
        if (bsMatch) {
            const p = toEnglishDigit(bsMatch[1]).replace(/-/g, '/').split('/');
            const yr = parseInt(p[0], 10);
            if (yr >= 2000 && yr <= 2120) {
                extractedDobBS = toNepaliDigit(`${p[0]}/${p[1].padStart(2, '0')}/${p[2].padStart(2, '0')}`);
            }
        }
        if (!extractedDobBS) {
            const adMatch = dobRaw.match(/\((\d{1,2}[/-]\d{1,2}[/-]\d{4})\s*A\.?D\.?\)/i)
                || dobRaw.match(/\((\d{4}[/-]\d{1,2}[/-]\d{1,2})\s*A\.?D\.?\)/i)
                || dobRaw.match(/(\d{4}-\d{2}-\d{2})/);
            if (adMatch) {
                const p = adMatch[1].split(/[/-]/);
                const iso = p[0].length === 4 ? `${p[0]}-${p[1].padStart(2, '0')}-${p[2].padStart(2, '0')}` : `${p[2]}-${p[1].padStart(2, '0')}-${p[0].padStart(2, '0')}`;
                const conv = window['@sbmdkl/nepali-date-converter'];
                if (conv && typeof conv.adToBs === 'function') {
                    try {
                        const bsVal = conv.adToBs(iso);
                        if (typeof bsVal === 'string' && bsVal.trim()) {
                            extractedDobBS = toNepaliDigit(bsVal.trim().replace(/-/g, '/'));
                        }
                    } catch (e) {}
                }
            }
        }
    }

    // Gender Extraction
    let extractedGender = '';
    const genderRaw = findValueByLabels(['लिङ्ग/Sex:', 'लिङ्ग / Sex:', 'लिङ्ग:', 'Sex:']);
    if (genderRaw) {
        if (genderRaw.includes('महिला') || genderRaw.toUpperCase().includes('FEMALE')) extractedGender = 'छोरी';
        else if (genderRaw.includes('पुरूष') || genderRaw.includes('पुरुष') || genderRaw.toUpperCase().includes('MALE')) extractedGender = 'छोरा';
    }

    // Birth Reg No
    let regNoRaw = findValueByLabels(['दर्ता नम्बर (Registration No.):', 'दर्ता नम्बर:', 'दर्ता नम्बर', 'दर्ता नं.:', 'दर्ता नं', 'Registration No.:', 'Registration No']);
    if (!regNoRaw || isCorruptedOrInvalid(regNoRaw)) {
        const bodyTxt = doc.body ? getCleanNodeText(doc.body) : '';
        const m = bodyTxt.match(/(?:दर्ता नम्बर|Registration No)[^\d०-९]*([0-9०-९]{8,})/i);
        if (m) regNoRaw = m[1];
    }
    let cleanRegNo = '';
    if (regNoRaw) {
        const rm = regNoRaw.match(/\(([0-9]{8,})\)/) || regNoRaw.match(/([0-9०-९]{8,})/);
        cleanRegNo = rm ? (rm[1] || rm[0]) : regNoRaw.split(/\s|\(/)[0];
    }

    // Permanent Address (District / Municipality / Ward)
    let extractedWard = '';
    let extractedDistrict = '';
    let extractedMuni = '';
    const addrRaw = findValueByLabels(['स्थायी ठेगाना/Permanent Address:', 'स्थायी ठेगाना:', 'स्थायी बसोबास:', 'Permanent Address:', 'जन्म स्थान/Birth Place:', 'जन्म स्थान:']);
    if (addrRaw) {
        const distM = addrRaw.match(/(?:जिल्ला\s*[:\-]\s*([^,\s]+)|([^,\s]+)\s*(?:District|जिल्ला))/i);
        const rmM = addrRaw.match(/([^,\-]+(?:नगरपालिका|गाउँपालिका|उपमहानगरपालिका|महानगरपालिका|न\.पा\.|गा\.पा\.))/i);
        const wardM = addrRaw.match(/(?:Ward No\.?|वडा\s*नं\.?)\s*[:\-]?\s*([०-९0-9]+)|[-–]\s*([०-९0-9]+)(?=\s*(?:,|$|\s))/i);
        if (distM) extractedDistrict = (distM[1] || distM[2] || '').trim();
        if (rmM) extractedMuni = rmM[1].replace(/-.*$/, '').trim();
        if (wardM) extractedWard = toNepaliDigit((wardM[1] || wardM[2] || '').trim());
    }

    // Apply Extracted Fields into Form
    let filledCount = 0;
    parsedParentCache.fatherName = finalFatherName;
    parsedParentCache.fatherCit = fatherData.cit ? toNepaliDigit(fatherData.cit) : '';
    parsedParentCache.motherName = finalMotherName;
    parsedParentCache.motherCit = motherData.cit ? toNepaliDigit(motherData.cit) : '';

    if (finalFatherName && document.getElementById('inFatherName')) {
        document.getElementById('inFatherName').value = finalFatherName;
        filledCount++;
    }
    if (finalMotherName && document.getElementById('inMotherName')) {
        document.getElementById('inMotherName').value = finalMotherName;
        filledCount++;
    }
    if (childNameNP && document.getElementById('inChildName')) {
        document.getElementById('inChildName').value = childNameNP;
        filledCount++;
    }
    if (extractedGender && document.getElementById('inChildGender')) {
        document.getElementById('inChildGender').value = extractedGender;
        filledCount++;
    }
    if (extractedDobBS && document.getElementById('inBirthDateBS')) {
        document.getElementById('inBirthDateBS').value = extractedDobBS;
        filledCount++;
    }
    if (cleanRegNo && document.getElementById('inBirthRegNo')) {
        document.getElementById('inBirthRegNo').value = toNepaliDigit(cleanRegNo);
        filledCount++;
    }
    if (extractedDistrict && document.getElementById('inDistrict')) document.getElementById('inDistrict').value = extractedDistrict;
    if (extractedMuni && document.getElementById('inMunicipality')) document.getElementById('inMunicipality').value = extractedMuni;
    if (extractedWard && document.getElementById('inApplicantWard')) document.getElementById('inApplicantWard').value = extractedWard;

    // Select applicant (prefer mother for Sutkeri Poshan Bhatta; sync her citizenship if present)
    isApplicantManuallyEdited = false;
    const roleMother = document.getElementById('roleMother');
    if (roleMother) roleMother.checked = true;
    if (finalMotherName && document.getElementById('inApplicantName')) {
        document.getElementById('inApplicantName').value = finalMotherName;
    } else if (informantData.nameNP && document.getElementById('inApplicantName')) {
        document.getElementById('inApplicantName').value = informantData.nameNP;
    }
    const appCit = parsedParentCache.motherCit || (informantData.cit ? toNepaliDigit(informantData.cit) : '') || parsedParentCache.fatherCit;
    if (appCit && document.getElementById('inApplicantCitNo')) {
        document.getElementById('inApplicantCitNo').value = appCit;
        filledCount++;
    }

    updateDoc();
    return filledCount;
}

function handleBirthCertUpload(event) {
    const file = event && event.target && event.target.files ? event.target.files[0] : null;
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function (e) {
        try {
            const htmlText = e.target.result;
            const parser = new DOMParser();
            const doc = parser.parseFromString(htmlText, 'text/html');
            const count = parseBirthCertificateDOM(doc);
            if (count > 0) {
                showAutofillStatus(`✅ जन्म दर्ता फाइलबाट ${toNepaliDigit(count)} विवरण स्वतः भरियो !`);
            } else {
                showAutofillStatus('⚠️ फाइलबाट आवश्यक विवरण फेला परेन । कृपया सही जन्म दर्ता HTML छान्नुहोस् ।', true);
            }
        } catch (err) {
            showAutofillStatus('⚠️ फाइल पढ्दा समस्या भयो । कृपया सही जन्म दर्ता HTML फाइल छान्नुहोस् ।', true);
        } finally {
            if (event.target) event.target.value = '';
        }
    };
    reader.readAsText(file);
}
window.handleBirthCertUpload = handleBirthCertUpload;

function toggleSmartPasteBox(show) {
    const box = document.getElementById('smartPasteContainer');
    if (box) {
        box.style.display = show ? 'block' : 'none';
        if (show) {
            const inp = document.getElementById('smartPasteInput');
            if (inp) {
                inp.value = '';
                inp.focus();
            }
        }
    }
}
window.toggleSmartPasteBox = toggleSmartPasteBox;

function executeSmartPaste() {
    const inp = document.getElementById('smartPasteInput');
    if (!inp || !inp.value.trim()) {
        alert('कृपया पहिले जन्म दर्ताको विवरण (Text वा HTML) पेस्ट गर्नुहोस्!');
        return;
    }
    const content = inp.value.trim();

    if (content.includes('<table') || content.includes('<p') || content.includes('<strong') || content.includes('<div') || content.includes('<tr') || content.includes('<!DOCTYPE')) {
        const parser = new DOMParser();
        const doc = parser.parseFromString(content, 'text/html');
        const count = parseBirthCertificateDOM(doc);
        if (count > 0) {
            showAutofillStatus(`✅ पेस्ट गरिएको HTML बाट ${toNepaliDigit(count)} विवरण स्वतः भरियो !`);
        } else {
            showAutofillStatus('⚠️ पेस्ट गरिएको HTML बाट विवरण पढ्न सकिएन ।', true);
        }
        toggleSmartPasteBox(false);
        return;
    }

    // Plain-text line parser (handles VERSPIS copied tables/lines cleanly)
    const rawLines = content.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const lines = [];
    for (let i = 0; i < rawLines.length; i++) {
        if (/[:\-]$/.test(rawLines[i]) && i + 1 < rawLines.length && !/[:\-]/.test(rawLines[i + 1])) {
            lines.push(`${rawLines[i]} ${rawLines[i + 1]}`);
            i++;
        } else {
            lines.push(rawLines[i]);
        }
    }

    let fatherNP = '';
    let motherNP = '';
    let fatherCit = '';
    let motherCit = '';
    let childNP = '';
    let genderVal = '';
    let dobBS = '';
    let regNo = '';
    let districtVal = '';
    let muniVal = '';
    let wardVal = '';

    let activeSection = 'child';
    let sideBySideParents = false;

    for (const line of lines) {
        if ((line.includes('बाबुको विवरण') || line.includes("Father's Details")) && (line.includes('आमाको विवरण') || line.includes("Mother's Details"))) {
            sideBySideParents = true;
            activeSection = 'parents_both';
            continue;
        }
        if ((line.includes('बाबुको विवरण') || line.includes("Father's Details")) && !line.includes('हजुरबाबु')) {
            sideBySideParents = false;
            activeSection = 'father';
            continue;
        }
        if (line.includes('आमाको विवरण') || line.includes("Mother's Details")) {
            sideBySideParents = false;
            activeSection = 'mother';
            continue;
        }
        if (line.includes('सूचकको विवरण') || line.includes("Informant's Details")) {
            sideBySideParents = false;
            activeSection = 'informant';
            continue;
        }
        if (line.includes('बाजेको विवरण') || line.includes('हजुरबुवा') || line.includes('Full Name of Grandfather')) {
            sideBySideParents = false;
            activeSection = 'grandfather';
            continue;
        }

        if (sideBySideParents && line.includes('\t')) {
            const cols = line.split(/\t+/).map(c => c.trim()).filter(Boolean);
            if (cols.length >= 2) {
                const fv = cols[0].split(/[:\-–]+/).slice(1).join(':').trim() || cols[0];
                const mv = cols[1].split(/[:\-–]+/).slice(1).join(':').trim() || cols[1];
                if (line.includes('पूरा नाम') && !line.includes('Full Name')) {
                    if (/[\u0900-\u097F]/.test(fv)) fatherNP = fv;
                    if (/[\u0900-\u097F]/.test(mv)) motherNP = mv;
                } else if (line.includes('नागरिकता')) {
                    const fc = (fv.match(/([०-९0-9\/-]+)/) || [])[1];
                    const mc = (mv.match(/([०-९0-9\/-]+)/) || [])[1];
                    if (fc) fatherCit = fc;
                    if (mc) motherCit = mc;
                }
                continue;
            }
        }

        if ((line.includes('दर्ता नम्बर') || line.includes('Registration No')) && !regNo) {
            const m = line.match(/([०-९0-9]{8,})/);
            if (m) regNo = toNepaliDigit(m[1]);
        } else if (activeSection === 'child' && (line.includes('पूरा नाम') || line.includes('नाम (नेपालीमा)') || line.includes('शिशुको नाम')) && !line.includes('बाजेको') && !line.includes('बाबुको') && !line.includes('आमाको') && !line.includes('सूचक')) {
            const val = line.split(/[:\-–]+/).slice(1).join(':').trim();
            if (val && !childNP) childNP = val;
        } else if (line.includes('जन्म मिति') || line.includes('Date of Birth')) {
            const bsM = line.match(/([०-९0-9]{4}[/-][०-९0-9]{1,2}[/-][०-९0-9]{1,2})/);
            const adM = line.match(/\((\d{1,2}[/-]\d{1,2}[/-]\d{4})\s*A\.?D\.?\)|(\d{4}-\d{2}-\d{2})\s*(?:A\.?D\.?|\()/i);
            if (bsM) {
                const p = toEnglishDigit(bsM[1]).replace(/-/g, '/').split('/');
                if (parseInt(p[0], 10) >= 2000) {
                    dobBS = toNepaliDigit(`${p[0]}/${p[1].padStart(2, '0')}/${p[2].padStart(2, '0')}`);
                }
            }
            if (!dobBS && adM) {
                const adTok = (adM[1] || adM[2] || '').trim();
                const p = adTok.split(/[/-]/);
                const iso = p[0].length === 4 ? `${p[0]}-${p[1].padStart(2, '0')}-${p[2].padStart(2, '0')}` : `${p[2]}-${p[1].padStart(2, '0')}-${p[0].padStart(2, '0')}`;
                const conv = window['@sbmdkl/nepali-date-converter'];
                if (conv && typeof conv.adToBs === 'function') {
                    try {
                        const res = conv.adToBs(iso);
                        if (typeof res === 'string' && res.trim()) dobBS = toNepaliDigit(res.trim().replace(/-/g, '/'));
                    } catch (e) {}
                }
            }
        } else if (line.includes('लिङ्ग') || line.includes('Sex')) {
            if (line.includes('महिला') || line.toUpperCase().includes('FEMALE')) genderVal = 'छोरी';
            else if (line.includes('पुरूष') || line.includes('पुरुष') || line.toUpperCase().includes('MALE')) genderVal = 'छोरा';
        } else if (line.includes('स्थायी ठेगाना') || line.includes('Permanent Address') || line.includes('स्थायी बसोबास')) {
            const distM = line.match(/(?:जिल्ला\s*[:\-]\s*([^,\s]+)|([^,\s]+)\s*(?:District|जिल्ला))/i);
            const rmM = line.match(/([^,\-]+(?:नगरपालिका|गाउँपालिका|उपमहानगरपालिका|महानगरपालिका|न\.पा\.|गा\.पा\.))/i);
            const wardM = line.match(/(?:Ward No\.?|वडा\s*नं\.?)\s*[:\-]?\s*([०-९0-9]+)|[-–]\s*([०-९0-9]+)(?=\s*(?:,|$|\s))/i);
            if (distM) districtVal = (distM[1] || distM[2] || '').trim();
            if (rmM) muniVal = rmM[1].replace(/-.*$/, '').trim();
            if (wardM) wardVal = toNepaliDigit((wardM[1] || wardM[2] || '').trim());
        } else if ((activeSection === 'father' || line.includes('बाबुको पूरा नाम') || line.includes('बाबुको नाम')) && (line.includes('पूरा नाम') || line.includes('नाम') || line.includes('बाबुको'))) {
            const val = line.split(/[:\-–]+/).slice(1).join(':').trim();
            if (val && /[\u0900-\u097F]/.test(val) && !fatherNP) fatherNP = val;
        } else if ((activeSection === 'mother' || line.includes('आमाको पूरा नाम') || line.includes('आमाको नाम')) && (line.includes('पूरा नाम') || line.includes('नाम') || line.includes('आमाको'))) {
            const val = line.split(/[:\-–]+/).slice(1).join(':').trim();
            if (val && /[\u0900-\u097F]/.test(val) && !motherNP) motherNP = val;
        } else if (activeSection === 'father' && (line.includes('नागरिकता') || line.includes('Citizenship'))) {
            const afterC = line.includes(':') ? line.split(':').slice(1).join(':').trim() : line;
            const m = afterC.match(/\(([०-९0-9][०-९0-9\/-]*)\)/) || afterC.match(/([०-९0-9]+(?:[\/-][०-९0-9]+)*)/);
            if (m && !fatherCit) fatherCit = toNepaliDigit(m[1].trim());
        } else if (activeSection === 'mother' && (line.includes('नागरिकता') || line.includes('Citizenship'))) {
            const afterC = line.includes(':') ? line.split(':').slice(1).join(':').trim() : line;
            const m = afterC.match(/\(([०-९0-9][०-९0-9\/-]*)\)/) || afterC.match(/([०-९0-9]+(?:[\/-][०-९0-9]+)*)/);
            if (m && !motherCit) motherCit = toNepaliDigit(m[1].trim());
        } else if (line.includes('बाबुको नागरिकता') && !fatherCit) {
            const afterC = line.includes(':') ? line.split(':').slice(1).join(':').trim() : line;
            const m = afterC.match(/([०-९0-9]+(?:[\/-][०-९0-9]+)*)/);
            if (m) fatherCit = toNepaliDigit(m[1]);
        } else if (line.includes('आमाको नागरिकता') && !motherCit) {
            const afterC = line.includes(':') ? line.split(':').slice(1).join(':').trim() : line;
            const m = afterC.match(/([०-९0-9]+(?:[\/-][०-९0-9]+)*)/);
            if (m) motherCit = toNepaliDigit(m[1]);
        }
    }

    let filled = 0;
    parsedParentCache.fatherName = fatherNP;
    parsedParentCache.fatherCit = fatherCit;
    parsedParentCache.motherName = motherNP;
    parsedParentCache.motherCit = motherCit;

    if (fatherNP && document.getElementById('inFatherName')) { document.getElementById('inFatherName').value = fatherNP; filled++; }
    if (motherNP && document.getElementById('inMotherName')) { document.getElementById('inMotherName').value = motherNP; filled++; }
    if (childNP && document.getElementById('inChildName')) { document.getElementById('inChildName').value = childNP; filled++; }
    if (genderVal && document.getElementById('inChildGender')) { document.getElementById('inChildGender').value = genderVal; filled++; }
    if (dobBS && document.getElementById('inBirthDateBS')) { document.getElementById('inBirthDateBS').value = dobBS; filled++; }
    if (regNo && document.getElementById('inBirthRegNo')) { document.getElementById('inBirthRegNo').value = regNo; filled++; }
    if (districtVal && document.getElementById('inDistrict')) document.getElementById('inDistrict').value = districtVal;
    if (muniVal && document.getElementById('inMunicipality')) document.getElementById('inMunicipality').value = muniVal;
    if (wardVal && document.getElementById('inApplicantWard')) document.getElementById('inApplicantWard').value = wardVal;

    isApplicantManuallyEdited = false;
    const roleMother = document.getElementById('roleMother');
    if (roleMother) roleMother.checked = true;
    if (motherNP && document.getElementById('inApplicantName')) document.getElementById('inApplicantName').value = motherNP;
    if ((motherCit || fatherCit) && document.getElementById('inApplicantCitNo')) {
        document.getElementById('inApplicantCitNo').value = motherCit || fatherCit;
        filled++;
    }

    updateDoc();
    if (filled > 0) {
        showAutofillStatus(`✅ पेस्ट गरिएको विवरणबाट ${toNepaliDigit(filled)} क्षेत्र स्वतः भरियो !`);
    } else {
        showAutofillStatus('⚠️ पेस्ट गरिएको टेक्स्टबाट जन्म दर्ता विवरण पहिचान हुन सकेन ।', true);
    }
    toggleSmartPasteBox(false);
}
window.executeSmartPaste = executeSmartPaste;

// ── Save, Print, Copy & Clear Actions ──────────────────
function collectFormPayload() {
    const activeWard = getActiveWardSafe();
    const fatherName = document.getElementById('inFatherName')?.value.trim() || '';
    const motherName = document.getElementById('inMotherName')?.value.trim() || '';
    const applicantName = document.getElementById('inApplicantName')?.value.trim() || motherName;
    const childName = document.getElementById('inChildName')?.value.trim() || '';
    const childOrderSel = document.getElementById('inChildOrder')?.value || 'पहिलो';
    const childOrder = (childOrderSel === 'CUSTOM')
        ? (document.getElementById('inCustomChildOrder')?.value.trim() || 'पहिलो')
        : childOrderSel;

    const raw = {
        ay: getSelectedAY(),
        chalani: document.getElementById('inChalani')?.value.trim() || '-',
        miti: document.getElementById('inMiti')?.value.trim() || '-',
        ns: document.getElementById('inNepalSamvat')?.value.trim() || '-',
        receiverOffice: document.getElementById('inReceiverOffice')?.value || 'DEFAULT',
        customReceiver: document.getElementById('inCustomReceiver')?.value.trim() || '',
        applicantRole: getSelectedApplicantRole(),
        applicantName,
        name: applicantName,
        applicantCitNo: document.getElementById('inApplicantCitNo')?.value.trim() || '',
        citNo: document.getElementById('inApplicantCitNo')?.value.trim() || '',
        district: document.getElementById('inDistrict')?.value.trim() || 'झापा',
        municipality: document.getElementById('inMunicipality')?.value.trim() || 'गौरादह नगरपालिका',
        applicantWard: document.getElementById('inApplicantWard')?.value.trim() || toNepaliDigit(activeWard),
        ward: document.getElementById('inApplicantWard')?.value.trim() || toNepaliDigit(activeWard),
        fatherName,
        motherName,
        childName,
        childGender: document.getElementById('inChildGender')?.value || 'छोरी',
        childOrderSel,
        childOrder,
        birthDateBS: document.getElementById('inBirthDateBS')?.value.trim() || '',
        birthRegNo: document.getElementById('inBirthRegNo')?.value.trim() || '',
        includeBirthReg: document.getElementById('chkIncludeBirthReg')?.checked ?? false,
        subject: 'सुत्केरी पोषण भत्ता सिफारिस',
        signAuth: document.getElementById('inSignAuthority')?.value || '',
        actingSignName: document.getElementById('inActingSignName')?.value.trim() || '',
        customSignName: document.getElementById('inCustomSignName')?.value.trim() || '',
        customSignTitle: document.getElementById('inCustomSignTitle')?.value.trim() || '',
        sigMargin: document.getElementById('inSigMargin')?.value || '55',
        createdBy: localStorage.getItem('sifarish_user') || 'wada1',
        createdWard: activeWard,
        ward_id: parseInt(activeWard, 10) || 1,
        municipality_id: 'gauradaha',
        updatedAt: Date.now()
    };

    if (window.SifarishSecurity && typeof window.SifarishSecurity.sanitizePayload === 'function') {
        return window.SifarishSecurity.sanitizePayload(raw);
    }
    return raw;
}

function validateBeforeSave(obj) {
    if (!obj.applicantName) {
        alert('कृपया निवेदकको नाम, थर अनिवार्य लेख्नुहोस् ।');
        document.getElementById('inApplicantName')?.focus();
        return false;
    }
    if (!obj.motherName && !obj.fatherName) {
        alert('कृपया बुबा वा आमाको नाम लेख्नुहोस् ।');
        document.getElementById('inMotherName')?.focus();
        return false;
    }
    if (!obj.childName) {
        alert('कृपया शिशुको नाम, थर अनिवार्य लेख्नुहोस् ।');
        document.getElementById('inChildName')?.focus();
        return false;
    }
    if (!obj.birthDateBS) {
        alert('कृपया शिशुको जन्म मिति (वि.सं.) लेख्नुहोस् ।');
        document.getElementById('inBirthDateBS')?.focus();
        return false;
    }
    return true;
}

async function printAndSaveSystem() {
    if (window.SifarishSecurity && typeof window.SifarishSecurity.checkActionRateLimit === 'function') {
        if (!window.SifarishSecurity.checkActionRateLimit('poshan_bhatta_save', 12, 60000)) {
            alert('धेरै छिटो अनुरोध पठाइयो । कृपया केहि सेकेन्ड पछि पुनः प्रयास गर्नुहोस् ।');
            return;
        }
    }

    const obj = collectFormPayload();
    if (!validateBeforeSave(obj)) return;

    const recordId = document.getElementById('editRecordIndex')?.value.trim() || '';
    try {
        let savedId = recordId;
        if (db) {
            if (window.SifarishSaveService && typeof window.SifarishSaveService.saveOrUpdateRecord === 'function') {
                const res = await window.SifarishSaveService.saveOrUpdateRecord({
                    db,
                    collectionName: 'poshanBhattaRecords',
                    data: obj,
                    recordId,
                    category: 'citizen',
                    silent: true
                });
                savedId = (res && res.savedId) ? res.savedId : recordId;
            } else if (recordId) {
                await db.collection('poshanBhattaRecords').doc(recordId).update(obj);
            } else {
                obj.timestamp = Date.now();
                const ref = await db.collection('poshanBhattaRecords').add(obj);
                savedId = ref.id;
            }
        } else if (!savedId) {
            savedId = 'poshan_' + Date.now();
        }

        if (savedId) {
            document.getElementById('editRecordIndex').value = savedId;
            const titleEl = document.getElementById('formMainTitle');
            if (titleEl) titleEl.innerText = `🔄 सम्पादन मोड: ${obj.childName}`;
            const idx = globalDatabase.findIndex(r => r.id === savedId);
            if (idx !== -1) globalDatabase[idx] = { ...globalDatabase[idx], ...obj, id: savedId };
            else globalDatabase.unshift({ id: savedId, ...obj });
            renderDatabaseTable();
        }
    } catch (e) {
        if (window.APP_DEBUG) console.error('Poshan bhatta save error:', e);
    }

    updateDoc();
    window.print();
}
window.printAndSaveSystem = printAndSaveSystem;

function quickPrintOnly() {
    updateDoc();
    window.print();
}
window.quickPrintOnly = quickPrintOnly;

function copyLetterText() {
    updateDoc();
    const rec = document.getElementById('lblReceiverAddress')?.innerText.trim() || '';
    const subj = document.querySelector('.subject-title')?.innerText.trim() || 'विषयः सिफारिस सम्बन्धमा ।';
    const body = document.getElementById('lblLetterBody')?.innerText.trim() || '';
    const sigName = document.getElementById('lblSigName')?.innerText.trim() || '';
    const sigTitle = document.getElementById('lblSigTitle')?.innerText.trim() || '';

    const fullText = [rec, '', subj, '', body, '', sigName ? `${sigName}\n${sigTitle}` : ''].filter(Boolean).join('\n');

    const banner = document.getElementById('copyFeedbackBanner');
    const showDone = () => {
        if (banner) {
            banner.style.display = 'block';
            setTimeout(() => { banner.style.display = 'none'; }, 2400);
        }
    };

    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(fullText).then(showDone).catch(() => fallbackCopyText(fullText, showDone));
    } else {
        fallbackCopyText(fullText, showDone);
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
    if (titleEl) titleEl.innerText = '🍼 पोषण भत्ता सिफारिस';

    isApplicantManuallyEdited = false;
    parsedParentCache.fatherName = '';
    parsedParentCache.fatherCit = '';
    parsedParentCache.motherName = '';
    parsedParentCache.motherCit = '';

    const emptyIds = [
        'inChalani', 'inCustomReceiver', 'inFatherName', 'inMotherName',
        'inApplicantName', 'inApplicantCitNo', 'inChildName', 'inCustomChildOrder',
        'inBirthDateBS', 'inBirthRegNo', 'inActingSignName', 'inCustomSignName', 'inCustomSignTitle'
    ];
    emptyIds.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });

    const ayDefault = document.getElementById('ay3');
    if (ayDefault) ayDefault.checked = true;
    const roleMother = document.getElementById('roleMother');
    if (roleMother) roleMother.checked = true;

    document.getElementById('inReceiverOffice').value = 'DEFAULT';
    document.getElementById('inDistrict').value = 'झापा';
    document.getElementById('inMunicipality').value = 'गौरादह नगरपालिका';
    document.getElementById('inApplicantWard').value = activeWardNep;
    document.getElementById('inChildGender').value = 'छोरी';
    document.getElementById('inChildOrder').value = 'पहिलो';
    const chkBirthReg = document.getElementById('chkIncludeBirthReg');
    if (chkBirthReg) chkBirthReg.checked = false;

    const signSel = document.getElementById('inSignAuthority');
    if (signSel && signSel.options.length > 0) {
        signSel.selectedIndex = 0;
    }
    document.getElementById('inSigMargin').value = '55';

    const statusBanner = document.getElementById('autofillBanner');
    if (statusBanner) statusBanner.style.display = 'none';

    initDefaultDate();
    toggleCustomReceiver();
    toggleCustomOrder();
    toggleCustomSign();
    adjustSignaturePosition('55');
    updateDoc();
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
            r.applicantName, r.name, r.applicantCitNo, r.citNo,
            r.childName, r.fatherName, r.motherName, r.birthDateBS, r.birthRegNo, r.chalani
        ].filter(Boolean).join(' ').toLowerCase();
        return haystack.includes(query);
    });

    if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding:20px; color:#718096;">कुनै अभिलेख फेला परेन ।</td></tr>';
        return;
    }

    tbody.innerHTML = filtered.map((r, i) => {
        const appName = r.applicantName || r.name || '-';
        const citStr = (r.applicantCitNo || r.citNo) ? ` (${toNepaliDigit(r.applicantCitNo || r.citNo)})` : '';
        const childSummary = `${r.childName || '-'} (${r.childGender || ''}${r.birthDateBS ? ', ' + toNepaliDigit(r.birthDateBS) : ''})`;
        const parentsSummary = `${r.fatherName || '-'} / ${r.motherName || '-'} (${r.childOrder || 'पहिलो'} सन्तान)`;
        const safeJsId = escapeHtml(JSON.stringify(String(r.id || '')));
        return `
            <tr>
                <td>${toNepaliDigit(i + 1)}</td>
                <td><strong>${escapeHtml(appName)}</strong><br><small style="color:#4a5568;">${escapeHtml(citStr)}</small></td>
                <td>${escapeHtml(childSummary)}</td>
                <td>${escapeHtml(parentsSummary)}</td>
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
    if (titleEl) titleEl.innerText = `🔄 सम्पादन मोड: ${rec.childName || rec.applicantName || ''}`;

    document.querySelectorAll('input[name="ayRadio"]').forEach(r => { r.checked = (r.value === (rec.ay || '२०८३/०८४')); });
    document.getElementById('inChalani').value = (rec.chalani === '-' ? '' : (rec.chalani || ''));
    document.getElementById('inMiti').value = (rec.miti === '-' ? '' : (rec.miti || ''));
    document.getElementById('inNepalSamvat').value = (rec.ns === '-' ? '' : (rec.ns || ''));

    document.getElementById('inReceiverOffice').value = rec.receiverOffice || 'DEFAULT';
    document.getElementById('inCustomReceiver').value = rec.customReceiver || '';
    toggleCustomReceiver();

    isApplicantManuallyEdited = true;
    document.getElementById('inFatherName').value = rec.fatherName || '';
    document.getElementById('inMotherName').value = rec.motherName || '';
    const roleVal = rec.applicantRole || 'mother';
    document.querySelectorAll('input[name="applicantRoleRadio"]').forEach(r => { r.checked = (r.value === roleVal); });
    document.getElementById('inApplicantName').value = rec.applicantName || rec.name || '';
    document.getElementById('inApplicantCitNo').value = rec.applicantCitNo || rec.citNo || '';
    document.getElementById('inDistrict').value = rec.district || 'झापा';
    document.getElementById('inMunicipality').value = rec.municipality || 'गौरादह नगरपालिका';
    document.getElementById('inApplicantWard').value = rec.applicantWard || rec.ward || toNepaliDigit(getActiveWardSafe());

    document.getElementById('inChildName').value = rec.childName || '';
    document.getElementById('inChildGender').value = rec.childGender || 'छोरी';
    document.getElementById('inChildOrder').value = rec.childOrderSel || rec.childOrder || 'पहिलो';
    document.getElementById('inCustomChildOrder').value = rec.childOrder || '';
    toggleCustomOrder();

    document.getElementById('inBirthDateBS').value = rec.birthDateBS || '';
    document.getElementById('inBirthRegNo').value = rec.birthRegNo || '';
    const chkBirthReg = document.getElementById('chkIncludeBirthReg');
    if (chkBirthReg) chkBirthReg.checked = Boolean(rec.includeBirthReg);

    if (rec.signAuth) {
        const signSel = document.getElementById('inSignAuthority');
        if (signSel) signSel.value = rec.signAuth;
    }
    document.getElementById('inActingSignName').value = rec.actingSignName || '';
    document.getElementById('inCustomSignName').value = rec.customSignName || '';
    document.getElementById('inCustomSignTitle').value = rec.customSignTitle || '';
    toggleCustomSign();

    if (rec.sigMargin) {
        document.getElementById('inSigMargin').value = rec.sigMargin;
        adjustSignaturePosition(rec.sigMargin);
    }

    updateDoc();
    toggleModal(false);
}
window.editFromDB = editFromDB;

async function deleteFromDB(id) {
    if (!confirm('के तपाईं यो सिफारिस अभिलेख हटाउन चाहनुहुन्छ?')) return;
    try {
        if (typeof window.softDeleteRecord === 'function') {
            const rec = globalDatabase.find(r => r.id === id) || {};
            await window.softDeleteRecord('poshanBhattaRecords', id, {
                name: `${rec.applicantName || rec.motherName || ''} (${rec.childName || ''})`,
                title: 'पोषण भत्ता सिफारिस'
            });
        } else if (db) {
            await db.collection('poshanBhattaRecords').doc(id).delete();
        }
        globalDatabase = globalDatabase.filter(r => r.id !== id);
        window.globalDatabase = globalDatabase;
        renderDatabaseTable();
    } catch (e) {
        alert('डिलिट गर्न समस्या भयो ।');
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
    if (window.NepalSambat && typeof window.NepalSambat.initializeAutomaticDate === 'function') {
        window.NepalSambat.initializeAutomaticDate();
        return;
    }
    try {
        const converter = window['@sbmdkl/nepali-date-converter'];
        if (converter && typeof converter.adToBs === 'function') {
            const now = new Date();
            const iso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
            const bs = converter.adToBs(iso);
            if (bs && document.getElementById('inMiti')) {
                document.getElementById('inMiti').value = toNepaliDigit(bs.replace(/-/g, '/'));
            }
        }
    } catch (e) {}
    if (document.getElementById('inMiti') && !document.getElementById('inMiti').value) {
        document.getElementById('inMiti').value = '२०८३/०८/२२';
    }
    if (document.getElementById('inNepalSamvat') && !document.getElementById('inNepalSamvat').value) {
        document.getElementById('inNepalSamvat').value = '११४७';
    }
}

function initPoshanBhattaModule() {
    const activeWardNep = toNepaliDigit(getActiveWardSafe());
    const wardEl = document.getElementById('inApplicantWard');
    if (wardEl && !wardEl.value) wardEl.value = activeWardNep;

    const params = new URLSearchParams(window.location.search);
    pendingDeepLinkId = params.get('editId') || params.get('id') || '';

    initDefaultDate();
    toggleCustomReceiver();
    toggleCustomOrder();
    toggleCustomSign();
    adjustSignaturePosition(document.getElementById('inSigMargin')?.value || '55');
    updateDoc();

    if (db) {
        (window._firebaseAuthReady || Promise.resolve()).then(() => {
            db.collection('poshanBhattaRecords').onSnapshot(snap => {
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

document.addEventListener('DOMContentLoaded', initPoshanBhattaModule);
