// ══════════════════════════════════════════════════════
//  script-chhatrabritti-sifarish.js
//  छात्रवृत्ति सिफारिस (छोरीबुहारी छात्रवृत्ति + सामान्य छात्रवृत्ति)
//  Collection: chhatrabrittiRecords
// ══════════════════════════════════════════════════════

const firebaseConfig = (typeof window !== 'undefined' && typeof window.getFirebaseConfig === 'function') ? window.getFirebaseConfig() : ((typeof window !== 'undefined' && window.SIFARISH_FIREBASE_CONFIG) ? window.SIFARISH_FIREBASE_CONFIG : null);

if (typeof firebase !== 'undefined' && !firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
}
const db = (typeof firebase !== 'undefined' && firebase.firestore) ? firebase.firestore() : null;
window.db = db;

let globalDatabase = [];
try {
    Object.defineProperty(window, 'globalDatabase', {
        get: function () { return globalDatabase; },
        set: function (v) { globalDatabase = Array.isArray(v) ? v : []; },
        configurable: true
    });
} catch (e) {
    window.globalDatabase = globalDatabase;
}

// ── Safe HTML Escaper ──────────────────────────────────
function escapeHtml(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

// ── Helpers ───────────────────────────────────────────
function toNepaliDigit(num) {
    if (num === null || num === undefined) return '';
    const nd = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];
    return String(num).replace(/[0-9]/g, d => nd[parseInt(d, 10)] || d);
}
window.toNepaliDigit = toNepaliDigit;

function getCheckedRadio(name, fallback = '') {
    const radios = document.querySelectorAll(`input[name="${name}"]`);
    for (const r of radios) {
        if (r.checked) return r.value;
    }
    return fallback;
}

function getSelectedAY() {
    return getCheckedRadio('ayRadio', '२०८३/०८४');
}
window.getSelectedAY = getSelectedAY;

let lastAutoSchool = '';

const SCHOLARSHIP_PROGRAMS = {
    'गौरादह कृषि क्याम्पसमा अध्ययनरत गौरादह निवासी विद्यार्थी': {
        bodyTitle: 'गौरादह कृषि क्याम्पसमा अध्ययनरत गौरादह निवासी विद्यार्थी',
        kisim: 'गौरादह कृषि क्याम्पसमा अध्ययनरत गौरादह निवासी विद्यार्थी छात्रवृत्ति',
        defaultGroup: 'गौरादह कृषि क्याम्पस',
        defaultPoor: false,
        suggestedSchool: 'गौरादह कृषि क्याम्पस'
    },
    'विपन्न, दलित, आदिवासी जनजाति': {
        bodyTitle: 'विपन्न, दलित, आदिवासी जनजाति',
        kisim: 'विपन्न, दलित, आदिवासी जनजाति छात्रवृत्ति',
        defaultGroup: 'विपन्न',
        defaultPoor: true,
        suggestedSchool: ''
    },
    'डिप्लोमा र कक्षा ११, १२ प्राविधिक तर्फ छात्रवृत्ति': {
        bodyTitle: 'डिप्लोमा र कक्षा ११, १२ प्राविधिक तर्फ',
        kisim: 'डिप्लोमा र कक्षा ११, १२ प्राविधिक तर्फ छात्रवृत्ति',
        defaultGroup: 'प्राविधिक / डिप्लोमा',
        defaultPoor: false,
        suggestedSchool: ''
    }
};

const TARGET_GROUP_REASONS = {
    'विपन्न': {
        base: 'निज आर्थिक रूपले विपन्न परिवारको विद्यार्थी भएको',
        withPoor: 'निज आर्थिक रूपले विपन्न परिवारको विद्यार्थी भएको'
    },
    'दलित': {
        base: 'निज दलित समुदायको विद्यार्थी भएको',
        withPoor: 'निज दलित समुदाय तथा आर्थिक रूपले विपन्न परिवारको विद्यार्थी भएको'
    },
    'आदिवासी जनजाति': {
        base: 'निज आदिवासी जनजाति समुदायको विद्यार्थी भएको',
        withPoor: 'निज आदिवासी जनजाति समुदाय तथा आर्थिक रूपले विपन्न परिवारको विद्यार्थी भएको'
    },
    'गौरादह कृषि क्याम्पस': {
        base: 'निज गौरादह कृषि क्याम्पसमा अध्ययनरत गौरादह निवासी विद्यार्थी भएको',
        withPoor: 'निज गौरादह कृषि क्याम्पसमा अध्ययनरत गौरादह निवासी तथा आर्थिक रूपले विपन्न परिवारको विद्यार्थी भएको'
    },
    'प्राविधिक / डिप्लोमा': {
        base: 'निज प्राविधिक धार (डिप्लोमा / कक्षा ११, १२) तर्फ अध्ययनरत विद्यार्थी भएको',
        withPoor: 'निज प्राविधिक धार (डिप्लोमा / कक्षा ११, १२) तर्फ अध्ययनरत तथा आर्थिक रूपले विपन्न परिवारको विद्यार्थी भएको'
    }
};

// ── Mode Switching (छोरीबुहारी vs छात्रवृत्ति सिफारिस) ──
function setMode(mode) {
    const safeMode = (mode === 'general') ? 'general' : 'chhori-buhari';
    document.getElementById('currentMode').value = safeMode;

    const btnChhori = document.getElementById('btnModeChhoriBuhari');
    const btnGen = document.getElementById('btnModeGeneral');
    const chhoriFields = document.getElementById('chhoriEducationFields');
    const genFields = document.getElementById('generalEducationFields');
    const guardianFields = document.getElementById('guardianOnlyFields');
    const studentSecTitle = document.getElementById('studentSectionTitle');
    const eduTitle = document.getElementById('eduSectionTitle');
    const bodyChhori = document.getElementById('bodyChhoriBuhari');
    const bodyGen = document.getElementById('bodyGeneral');

    const wrapChhori = document.getElementById('wrapRelChhori');
    const wrapBuhari = document.getElementById('wrapRelBuhari');
    const wrapChhora = document.getElementById('wrapRelChhora');
    const curRel = getCheckedRadio('relationRadio', 'छोरी');

    if (safeMode === 'chhori-buhari') {
        if (btnChhori) btnChhori.className = 'mode-btn active-chhori';
        if (btnGen) btnGen.className = 'mode-btn';
        if (guardianFields) guardianFields.style.display = 'block';
        if (studentSecTitle) studentSecTitle.innerText = '👤 विद्यार्थी तथा अभिभावक विवरण';
        if (chhoriFields) chhoriFields.style.display = 'block';
        if (genFields) genFields.style.display = 'none';
        if (eduTitle) eduTitle.innerText = '🎓 क्याम्पस तथा अध्ययन विवरण (छोरीबुहारी)';
        if (bodyChhori) bodyChhori.style.display = 'block';
        if (bodyGen) bodyGen.style.display = 'none';

        if (wrapChhori) wrapChhori.style.display = '';
        if (wrapBuhari) wrapBuhari.style.display = '';
        if (wrapChhora) wrapChhora.style.display = 'none';
        if (curRel === 'छोरा') {
            const relChhori = document.getElementById('relChhori');
            if (relChhori) relChhori.checked = true;
        }
        document.getElementById('lblSubject').innerText = 'छोरीबुहारी छात्रवृत्ति सिफारिस सम्बन्धमा ।';
    } else {
        if (btnChhori) btnChhori.className = 'mode-btn';
        if (btnGen) btnGen.className = 'mode-btn active-general';
        if (guardianFields) guardianFields.style.display = 'none';
        if (studentSecTitle) studentSecTitle.innerText = '👤 विद्यार्थी विवरण';
        if (chhoriFields) chhoriFields.style.display = 'none';
        if (genFields) genFields.style.display = 'block';
        if (eduTitle) eduTitle.innerText = '🎓 छात्रवृत्ति तथा शिक्षण संस्था विवरण';
        if (bodyChhori) bodyChhori.style.display = 'none';
        if (bodyGen) bodyGen.style.display = 'block';

        document.getElementById('lblSubject').innerText = 'छात्रवृत्ति सिफारिस सम्बन्धमा ।';
    }

    toggleRelationFields();
    toggleCustomScholarshipTitle();
    toggleTargetGroupFields();
    updateDoc();
}
window.setMode = setMode;

// ── Conditional Field Toggles ───────────────────────────
function toggleRelationFields() {
    const rel = getCheckedRadio('relationRadio', 'छोरी');
    const isBuhari = (rel === 'बुहारी');
    const husBox = document.getElementById('husbandBox');
    const lblF = document.getElementById('lblInFatherName');
    const lblM = document.getElementById('lblInMotherName');
    if (husBox) husBox.style.display = isBuhari ? 'block' : 'none';
    if (lblF) lblF.innerText = 'बुबाको नाम (ऐच्छिक):';
    if (lblM) lblM.innerText = 'आमाको नाम (ऐच्छिक):';
}
window.toggleRelationFields = toggleRelationFields;
function toggleIdDocSection() {
    const docType = getCheckedRadio('idDocTypeRadio', 'CITIZENSHIP');
    const citBox = document.getElementById('citizenshipBox');
    const birthBox = document.getElementById('birthRegBox');
    if (citBox) citBox.style.display = (docType === 'CITIZENSHIP') ? 'block' : 'none';
    if (birthBox) birthBox.style.display = (docType === 'BIRTH_REG') ? 'block' : 'none';
}
window.toggleIdDocSection = toggleIdDocSection;

function toggleCustomSubject() {
    const val = getCheckedRadio('subjectRadio', '');
    const box = document.getElementById('inCustomSubject');
    if (box) box.style.display = (val === 'CUSTOM') ? 'block' : 'none';
}
window.toggleCustomSubject = toggleCustomSubject;

function toggleCustomYear() {
    const val = getCheckedRadio('yearRadio', '');
    const box = document.getElementById('inCustomYear');
    if (box) box.style.display = (val === 'CUSTOM') ? 'block' : 'none';
}
window.toggleCustomYear = toggleCustomYear;

function toggleCustomScholarshipTitle() {
    const val = getCheckedRadio('scholarshipProgramRadio', '');
    const box = document.getElementById('inCustomScholarshipTitle');
    if (box) box.style.display = (val === 'CUSTOM') ? 'block' : 'none';
}
window.toggleCustomScholarshipTitle = toggleCustomScholarshipTitle;

function toggleTargetGroupFields() {
    const val = getCheckedRadio('targetGroupRadio', 'विपन्न');
    const customBox = document.getElementById('inCustomReason');
    const poorWrap = document.getElementById('poorFamilyToggleWrap');
    if (customBox) customBox.style.display = (val === 'CUSTOM') ? 'block' : 'none';
    if (poorWrap) poorWrap.style.display = (val === 'विपन्न' || val === 'CUSTOM') ? 'none' : 'block';
}
window.toggleTargetGroupFields = toggleTargetGroupFields;

function handleManualSchoolInput() {
    lastAutoSchool = '';
}
window.handleManualSchoolInput = handleManualSchoolInput;

function onScholarshipProgramChange() {
    toggleCustomScholarshipTitle();
    const progVal = getCheckedRadio('scholarshipProgramRadio', 'विपन्न, दलित, आदिवासी जनजाति');
    const meta = SCHOLARSHIP_PROGRAMS[progVal];
    if (meta) {
        const curGroup = getCheckedRadio('targetGroupRadio', 'विपन्न');
        const isEthnicOrPoor = (curGroup === 'विपन्न' || curGroup === 'दलित' || curGroup === 'आदिवासी जनजाति');
        if (progVal !== 'विपन्न, दलित, आदिवासी जनजाति' || !isEthnicOrPoor) {
            document.querySelectorAll('input[name="targetGroupRadio"]').forEach(r => {
                r.checked = (r.value === meta.defaultGroup);
            });
        }
        const chkPoor = document.getElementById('chkPoorFamily');
        if (chkPoor) chkPoor.checked = meta.defaultPoor;

        const schEl = document.getElementById('inSchoolName');
        if (schEl) {
            const curSchool = schEl.value.trim();
            if (!curSchool || (lastAutoSchool && curSchool === lastAutoSchool)) {
                schEl.value = meta.suggestedSchool;
                lastAutoSchool = meta.suggestedSchool;
            }
        }
    }
    toggleTargetGroupFields();
    updateDoc();
}
window.onScholarshipProgramChange = onScholarshipProgramChange;

function toggleCustomSign() {
    const val = document.getElementById('inSignAuthority')?.value || '';
    const box = document.getElementById('customSignBox');
    if (box) box.style.display = (val === 'CUSTOM') ? 'grid' : 'none';
}
window.toggleCustomSign = toggleCustomSign;

function adjustSignaturePosition(value) {
    const mv = document.getElementById('marginVal');
    if (mv) mv.innerText = toNepaliDigit(value) + " px";
    const footer = document.getElementById('docFooterSection');
    if (footer) footer.style.marginTop = value + "px";
}
window.adjustSignaturePosition = adjustSignaturePosition;

function toggleModal(show) {
    const modal = document.getElementById('abhilekhModal');
    if (!modal) return;
    modal.style.display = show ? 'flex' : 'none';
    if (show) renderDatabaseTable();
}
window.toggleModal = toggleModal;

// ── Sentence Builders (Guardian, Identity Doc, Income, Scholarship) ──
function buildGuardianClause(father, mother, husband, relation) {
    const f = father.trim();
    const m = mother.trim();
    const h = (husband || '').trim();
    const rel = escapeHtml(relation || 'छोरा');

    let parentBase = '';
    if (f && m) {
        parentBase = `<span style="font-weight:600;">${escapeHtml(f)}</span> तथा <span style="font-weight:600;">${escapeHtml(m)}</span>`;
    } else if (f) {
        parentBase = `<span style="font-weight:600;">${escapeHtml(f)}</span>`;
    } else if (m) {
        parentBase = `<span style="font-weight:600;">${escapeHtml(m)}</span>`;
    }

    if (rel === 'बुहारी') {
        if (parentBase && h) {
            return `${parentBase}को छोरी, <span style="font-weight:600;">${escapeHtml(h)}</span>को श्रीमती `;
        }
        if (h) {
            return `<span style="font-weight:600;">${escapeHtml(h)}</span>को श्रीमती `;
        }
        if (parentBase) {
            return `${parentBase}को छोरी `;
        }
        return '';
    }

    return parentBase ? `${parentBase}को ${rel} ` : '';
}

function getIdentityParts(docType) {
    if (docType === 'CITIZENSHIP') {
        const no = document.getElementById('inCitNo')?.value.trim() || '';
        if (!no) return null;
        return {
            type: 'CITIZENSHIP',
            no: toNepaliDigit(no),
            date: toNepaliDigit(document.getElementById('inCitDate')?.value.trim() || ''),
            district: document.getElementById('inCitDistrict')?.value.trim() || ''
        };
    }
    if (docType === 'BIRTH_REG') {
        const no = document.getElementById('inBirthRegNo')?.value.trim() || '';
        if (!no) return null;
        return {
            type: 'BIRTH_REG',
            no: toNepaliDigit(no),
            date: toNepaliDigit(document.getElementById('inBirthRegDate')?.value.trim() || ''),
            district: ''
        };
    }
    return null;
}

function buildIdentityClause(docType) {
    const info = getIdentityParts(docType);
    if (!info) return '';
    if (info.type === 'CITIZENSHIP') {
        const parts = [`ना.प्र.नं. ${escapeHtml(info.no)}`];
        if (info.date) parts.push(`जारी मिति: ${escapeHtml(info.date)}`);
        if (info.district) parts.push(escapeHtml(info.district));
        return ` (${parts.join(', ')})`;
    }
    const parts = [`जन्म दर्ता नं. ${escapeHtml(info.no)}`];
    if (info.date) parts.push(`दर्ता मिति: ${escapeHtml(info.date)}`);
    return ` (${parts.join(', ')})`;
}

function buildIdentityDetailText(docType) {
    const info = getIdentityParts(docType);
    if (!info) return '';
    if (info.type === 'CITIZENSHIP') {
        const parts = [escapeHtml(info.no)];
        if (info.date) parts.push(`जारी मिति: ${escapeHtml(info.date)}`);
        if (info.district) parts.push(escapeHtml(info.district));
        return parts.join(', ');
    }
    const parts = [`${escapeHtml(info.no)} (जन्म दर्ता)`];
    if (info.date) parts.push(`दर्ता मिति: ${escapeHtml(info.date)}`);
    return parts.join(', ');
}

function formatNepaliIncome(raw) {
    const cleaned = String(raw || '')
        .trim()
        .replace(/^(?:रू\.?|रु\.?)\s*/g, '')
        .replace(/\/-$/g, '')
        .trim();
    return cleaned ? toNepaliDigit(cleaned) : '';
}

function buildScholarshipProgramParts(choice, customVal) {
    if (choice === 'CUSTOM') {
        const raw = (customVal || '').trim();
        if (!raw) {
            return {
                bodyTitle: '....................................................................',
                kisim: '..................................................'
            };
        }
        const cleanBase = raw.replace(/\s*छात्रवृत्ति$/, '').trim() || raw;
        const kisim = /छात्रवृत्ति/.test(raw) ? raw : `${raw} छात्रवृत्ति`;
        return { bodyTitle: cleanBase, kisim };
    }
    const preset = SCHOLARSHIP_PROGRAMS[choice] || SCHOLARSHIP_PROGRAMS['विपन्न, दलित, आदिवासी जनजाति'];
    return { bodyTitle: preset.bodyTitle, kisim: preset.kisim };
}

function buildGeneralReasonClause(groupChoice, includePoor, customVal) {
    if (groupChoice === 'CUSTOM') {
        return (customVal || '').trim() || '........................................................................';
    }
    const entry = TARGET_GROUP_REASONS[groupChoice] || TARGET_GROUP_REASONS['विपन्न'];
    return includePoor ? entry.withPoor : entry.base;
}

// ── Live Preview Updater ────────────────────────────────
function updateDoc() {
    const mode = document.getElementById('currentMode')?.value || 'chhori-buhari';
    const ay = getSelectedAY();
    const chalani = document.getElementById('inChalani')?.value || '';
    const miti = document.getElementById('inMiti')?.value || '';
    const ns = document.getElementById('inNepalSamvat')?.value || '';

    const activeWard = (window.MultiWard && typeof window.MultiWard.getActiveWard === 'function')
        ? window.MultiWard.getActiveWard()
        : (localStorage.getItem('sifarish_ward') || '1');
    const wardNep = toNepaliDigit(activeWard);

    // Letterhead Meta
    const lblPatra = document.getElementById('lblPatraSankhya');
    if (lblPatra) lblPatra.innerHTML = `<span id="lblAY">${escapeHtml(ay)}</span>`;
    const lblChal = document.getElementById('lblChalani');
    if (lblChal) lblChal.innerText = chalani ? toNepaliDigit(chalani) : '';
    const lblMiti = document.getElementById('lblMiti');
    if (lblMiti) lblMiti.innerText = miti ? toNepaliDigit(miti) : '................';

    const nsStr = (window.NepalSambat && typeof window.NepalSambat.formatPrint === 'function')
        ? window.NepalSambat.formatPrint(ns, miti)
        : ns;
    const lblNS = document.getElementById('lblNepalSamvat');
    if (lblNS) lblNS.innerText = nsStr || '११४७';

    // Student & Family Details
    const father = document.getElementById('inFatherName')?.value || '';
    const mother = document.getElementById('inMotherName')?.value || '';
    const husband = document.getElementById('inHusbandName')?.value || '';
    const relation = getCheckedRadio('relationRadio', mode === 'chhori-buhari' ? 'छोरी' : 'छोरा');
    const studentRaw = document.getElementById('inStudentName')?.value.trim() || '';
    const studentDisplay = studentRaw ? escapeHtml(studentRaw) : '................';
    const docType = getCheckedRadio('idDocTypeRadio', 'CITIZENSHIP');

    const guardianClause = buildGuardianClause(father, mother, husband, relation);
    const idClause = buildIdentityClause(docType);

    if (mode === 'chhori-buhari') {
        const campus = document.getElementById('inCampusName')?.value.trim() || 'त्रिभुवन विश्वविद्यालय अन्तर्गतको गौरादह बहुमुखी क्याम्पस';
        const subChoice = getCheckedRadio('subjectRadio', 'बी.एड. (ब्याचलर अफ एजुकेशन)');
        const subject = (subChoice === 'CUSTOM')
            ? (document.getElementById('inCustomSubject')?.value.trim() || '................')
            : subChoice;
        const yearChoice = getCheckedRadio('yearRadio', 'पहिलो');
        const yearVal = (yearChoice === 'CUSTOM')
            ? (document.getElementById('inCustomYear')?.value.trim() || '................')
            : yearChoice;
        const yearSuffix = (yearChoice === 'CUSTOM' && /(?:बर्ष|वर्ष|सेमेस्टर)/.test(yearVal)) ? 'मा' : ' वर्षमा';

        const formattedIncome = formatNepaliIncome(document.getElementById('inAnnualIncome')?.value || '');
        const incomeClause = formattedIncome
            ? ` तथा निजको पारिवारिक आर्थिक अवस्था कम्जोर भई बार्षिक आय रू.<span style="font-weight:bold;">${escapeHtml(formattedIncome)}</span>/- भन्दा कम हुने`
            : '';

        const bodyEl = document.getElementById('bodyChhoriBuhari');
        if (bodyEl) {
            bodyEl.innerHTML =
                `उपरोक्त विषयमा झापा जिल्ला, गौरादह नगरपालिका वडा नं. ${wardNep} बस्ने ` +
                `${guardianClause}<span style="font-weight:bold;">${studentDisplay}</span>${idClause}ले ` +
                `यस वडा कार्यालयमा पेस गर्नुभएको माग निवेदन बमोजिम निज निवेदक ` +
                `<span style="font-weight:bold;">${studentDisplay}</span> हाल ${escapeHtml(campus)}मा ` +
                `स्नातक तह <span style="font-weight:bold;">${escapeHtml(subject)}</span> ` +
                `<span style="font-weight:bold;">${escapeHtml(yearVal)}</span>${yearSuffix} अध्ययनरत रहनुभएको` +
                `${incomeClause} हुँदा ` +
                `निजलाई गौरादह नगरपालिकाद्वारा शैक्षिक छात्रवृत्ति कार्यक्रम अन्तर्गत छोरी बुहारीलाई प्राप्त हुने ` +
                `छात्रवृत्ति कार्यक्रममा समावेश गरिदिनुहुन सिफारिस साथ अनुरोध छ ।`;
        }
    } else {
        const progChoice = getCheckedRadio('scholarshipProgramRadio', 'विपन्न, दलित, आदिवासी जनजाति');
        const customProg = document.getElementById('inCustomScholarshipTitle')?.value || '';
        const { bodyTitle, kisim } = buildScholarshipProgramParts(progChoice, customProg);

        const schoolRaw = document.getElementById('inSchoolName')?.value.trim() || '';
        const schoolDisplay = schoolRaw ? escapeHtml(toNepaliDigit(schoolRaw)) : '........................................................';
        const classRaw = document.getElementById('inClassDetails')?.value.trim() || '';
        const classClean = classRaw.replace(/\s+मा$/, '').trim();
        const classDisplay = classClean ? escapeHtml(toNepaliDigit(classClean)) : '';
        const instAndClassDisplay = (schoolRaw && classDisplay)
            ? `${schoolDisplay} (${classDisplay})`
            : (schoolRaw ? schoolDisplay : (classDisplay || '..................................................'));

        const groupChoice = getCheckedRadio('targetGroupRadio', 'विपन्न');
        const includePoor = document.getElementById('chkPoorFamily')?.checked ?? true;
        const customReason = document.getElementById('inCustomReason')?.value || '';
        const reasonClause = buildGeneralReasonClause(groupChoice, includePoor, customReason);

        const idSpaceClause = idClause ? `${idClause} ` : '';
        const paraEl = document.getElementById('bodyGeneralPara');
        if (paraEl) {
            paraEl.innerHTML =
                `प्रस्तुत विषयमा गौरादह नगरपालिकाको चालु आ.व. <span style="font-weight:bold;">${escapeHtml(ay)}</span> को ` +
                `स्वीकृत वार्षिक बजेट, नीति तथा कार्यक्रम एवं छात्रवृत्ति वितरण कार्यविधि, २०८१ बमोजिम सञ्चालन हुने ` +
                `<span style="font-weight:bold;">${escapeHtml(bodyTitle)}</span> शीर्षकको छात्रवृत्ति कार्यक्रममा सहभागी हुन ` +
                `झापा जिल्ला, गौरादह नगरपालिका वडा नं. ${wardNep} मा स्थायी बसोबास गर्ने ` +
                `<span style="font-weight:bold;">${studentDisplay}</span>${idSpaceClause}ले यस वडा कार्यालयमा पेस गर्नुभएको ` +
                `माग निवेदन तथा संलग्न कागजात एवं बुझिएको व्यहोरा अनुसार निवेदक यस वडाको स्थायी बासिन्दा रहेको, ` +
                `हाल <span style="font-weight:bold;">${schoolDisplay}</span> शिक्षण संस्थामा नियमित अध्ययनरत रहेको ` +
                `तथा <span style="font-weight:bold;">${escapeHtml(reasonClause)}</span> व्यहोरा मनासिब देखिएकाले ` +
                `निजलाई नियमानुसार छात्रवृत्ति उपलब्ध गराइदिनुहुन सिफारिस साथ सादर अनुरोध छ ।`;
        }

        const detailsEl = document.getElementById('generalDetailsSection');
        if (detailsEl) {
            const idDetailText = buildIdentityDetailText(docType);
            detailsEl.innerHTML =
                `<div class="tapasil-title" style="margin-top: 12px; margin-bottom: 6px;">निवेदकको विवरण:</div>` +
                `<div class="beneficiary-details-block">` +
                `<div class="detail-line">` +
                `<span class="detail-label">विद्यार्थीको नाम, थर</span>` +
                `<span class="detail-sep">:</span>` +
                `<span class="detail-val">${studentRaw ? escapeHtml(studentRaw) : '..................................................'}</span>` +
                `</div>` +
                `<div class="detail-line">` +
                `<span class="detail-label">स्थायी ठेगाना</span>` +
                `<span class="detail-sep">:</span>` +
                `<span class="detail-val">गौरादह नगरपालिका वडा नं. ${wardNep}, झापा</span>` +
                `</div>` +
                (idDetailText ? (
                    `<div class="detail-line">` +
                    `<span class="detail-label">ना.प्र.नं. / जन्म दर्ता नं.</span>` +
                    `<span class="detail-sep">:</span>` +
                    `<span class="detail-val">${idDetailText}</span>` +
                    `</div>`
                ) : '') +
                `<div class="detail-line">` +
                `<span class="detail-label">अध्ययनरत शिक्षण संस्था तथा तह/कक्षा</span>` +
                `<span class="detail-sep">:</span>` +
                `<span class="detail-val">${instAndClassDisplay}</span>` +
                `</div>` +
                `<div class="detail-line">` +
                `<span class="detail-label">छात्रवृत्तिको किसिम</span>` +
                `<span class="detail-sep">:</span>` +
                `<span class="detail-val">${escapeHtml(kisim)}</span>` +
                `</div>` +
                `</div>`;
        }
    }

    // Signatory block
    const signSelect = document.getElementById('inSignAuthority')?.value || 'नगेन्द्र भण्डारी|वडा अध्यक्ष';
    let sigName = "", sigTitle = "";
    const lblSigName = document.getElementById('lblSigName');
    const lblSigTitle = document.getElementById('lblSigTitle');
    if (signSelect === 'BLANK') {
        if (lblSigName) lblSigName.style.borderTop = "none";
    } else {
        if (lblSigName) lblSigName.style.borderTop = "1.5px dashed #000";
        if (signSelect === 'CUSTOM') {
            sigName = document.getElementById('inCustomSignName')?.value || '....................';
            sigTitle = document.getElementById('inCustomSignTitle')?.value || '....................';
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

// ── Save / Update & Print ───────────────────────────────
async function printAndSaveSystem() {
    const mode = document.getElementById('currentMode')?.value || 'chhori-buhari';
    const studentName = document.getElementById('inStudentName')?.value.trim() || '';
    if (!studentName) {
        alert("कृपया विद्यार्थीको पूरा नाम अनिवार्य लेख्नुहोस् ।");
        document.getElementById('inStudentName')?.focus();
        return;
    }

    const scholarshipProgram = getCheckedRadio('scholarshipProgramRadio', 'विपन्न, दलित, आदिवासी जनजाति');
    const customScholarshipTitle = document.getElementById('inCustomScholarshipTitle')?.value.trim() || '';
    const targetGroup = getCheckedRadio('targetGroupRadio', 'विपन्न');
    const customReason = document.getElementById('inCustomReason')?.value.trim() || '';

    if (mode === 'general') {
        if (scholarshipProgram === 'CUSTOM' && !customScholarshipTitle) {
            alert("कृपया अन्य छात्रवृत्ति शीर्षक लेख्नुहोस् ।");
            document.getElementById('inCustomScholarshipTitle')?.focus();
            return;
        }
        if (targetGroup === 'CUSTOM' && !customReason) {
            alert("कृपया छात्रवृत्तिको व्यहोरा लेख्नुहोस् ।");
            document.getElementById('inCustomReason')?.focus();
            return;
        }
        const sch = document.getElementById('inSchoolName')?.value.trim() || '';
        const cls = document.getElementById('inClassDetails')?.value.trim() || '';
        if (!sch) {
            alert("कृपया शिक्षण संस्थाको नाम लेख्नुहोस् ।");
            document.getElementById('inSchoolName')?.focus();
            return;
        }
        if (!cls) {
            alert("कृपया अध्ययनरत तह / कक्षा विवरण लेख्नुहोस् ।");
            document.getElementById('inClassDetails')?.focus();
            return;
        }
    }

    const activeWard = (window.MultiWard && typeof window.MultiWard.getActiveWard === 'function')
        ? window.MultiWard.getActiveWard()
        : (localStorage.getItem('sifarish_ward') || '1');
    const recordId = document.getElementById('editRecordIndex')?.value.trim() || '';

    const docType = getCheckedRadio('idDocTypeRadio', 'CITIZENSHIP');
    const subjectChoice = getCheckedRadio('subjectRadio', 'बी.एड. (ब्याचलर अफ एजुकेशन)');
    const yearChoice = getCheckedRadio('yearRadio', 'पहिलो');

    const obj = {
        mode,
        ay: getSelectedAY(),
        chalani: document.getElementById('inChalani')?.value.trim() || '-',
        miti: document.getElementById('inMiti')?.value.trim() || '-',
        ns: document.getElementById('inNepalSamvat')?.value.trim() || '-',
        fatherName: document.getElementById('inFatherName')?.value.trim() || '',
        motherName: document.getElementById('inMotherName')?.value.trim() || '',
        husbandName: document.getElementById('inHusbandName')?.value.trim() || '',
        relation: getCheckedRadio('relationRadio', mode === 'chhori-buhari' ? 'छोरी' : 'छोरा'),
        studentName,
        applicantName: studentName,
        idDocType: docType,
        citNo: (docType === 'CITIZENSHIP') ? (document.getElementById('inCitNo')?.value.trim() || '') : '',
        citDate: (docType === 'CITIZENSHIP') ? (document.getElementById('inCitDate')?.value.trim() || '') : '',
        citDistrict: (docType === 'CITIZENSHIP') ? (document.getElementById('inCitDistrict')?.value.trim() || '') : '',
        birthRegNo: (docType === 'BIRTH_REG') ? (document.getElementById('inBirthRegNo')?.value.trim() || '') : '',
        birthRegDate: (docType === 'BIRTH_REG') ? (document.getElementById('inBirthRegDate')?.value.trim() || '') : '',
        campusName: document.getElementById('inCampusName')?.value.trim() || '',
        subjectChoice,
        customSubject: document.getElementById('inCustomSubject')?.value.trim() || '',
        yearChoice,
        customYear: document.getElementById('inCustomYear')?.value.trim() || '',
        annualIncome: document.getElementById('inAnnualIncome')?.value.trim() || '',
        scholarshipProgram,
        customScholarshipTitle,
        targetGroup,
        includePoorFamily: document.getElementById('chkPoorFamily')?.checked ?? true,
        customReason,
        schoolWard: document.getElementById('inSchoolWard')?.value || toNepaliDigit(activeWard),
        schoolName: document.getElementById('inSchoolName')?.value.trim() || '',
        classDetails: document.getElementById('inClassDetails')?.value.trim() || '',
        faculty: document.getElementById('inFaculty')?.value.trim() || '',
        studySubject: document.getElementById('inStudySubject')?.value.trim() || '',
        studentAddress: document.getElementById('inStudentAddress')?.value.trim() || '',
        contactNo: document.getElementById('inStudentPhone')?.value.trim() || '',
        subject: mode === 'chhori-buhari' ? 'छोरीबुहारी छात्रवृत्ति सिफारिस' : 'छात्रवृत्ति सिफारिस',
        signAuth: document.getElementById('inSignAuthority')?.value || '',
        customSignName: document.getElementById('inCustomSignName')?.value.trim() || '',
        customSignTitle: document.getElementById('inCustomSignTitle')?.value.trim() || '',
        sigMargin: document.getElementById('inSigMargin')?.value || '40',
        createdBy: localStorage.getItem('sifarish_user') || 'wada1',
        createdWard: String(activeWard),
        ward_id: parseInt(activeWard, 10) || 1,
        municipality_id: 'gauradaha',
        updatedAt: Date.now()
    };

    const payload = (window.SifarishSecurity && typeof window.SifarishSecurity.sanitizePayload === 'function')
        ? window.SifarishSecurity.sanitizePayload(obj)
        : obj;

    try {
        let savedId = recordId;
        if (db) {
            if (window.SifarishSaveService && typeof window.SifarishSaveService.saveOrUpdateRecord === 'function') {
                const res = await window.SifarishSaveService.saveOrUpdateRecord({
                    db,
                    collectionName: 'chhatrabrittiRecords',
                    data: payload,
                    recordId,
                    category: 'citizen',
                    silent: true
                });
                savedId = res && res.savedId ? res.savedId : recordId;
            } else if (recordId) {
                await db.collection('chhatrabrittiRecords').doc(recordId).update(payload);
            } else {
                payload.timestamp = Date.now();
                const ref = await db.collection('chhatrabrittiRecords').add(payload);
                savedId = ref.id;
            }
        } else {
            if (!savedId) savedId = 'chhatrabritti_' + Date.now();
        }

        if (savedId) {
            document.getElementById('editRecordIndex').value = savedId;
            const titleEl = document.getElementById('formMainTitle');
            if (titleEl) titleEl.innerText = `🔄 सम्पादन मोड: ${studentName}`;
            const idx = globalDatabase.findIndex(r => r.id === savedId);
            if (idx !== -1) globalDatabase[idx] = { ...globalDatabase[idx], ...payload, id: savedId };
            else globalDatabase.unshift({ id: savedId, ...payload });
            renderDatabaseTable();
        }

        const existingToast = document.getElementById('sifarishToastNotification');
        if (existingToast) existingToast.remove();
        window.print();
    } catch (e) {
        console.error('[Chhatrabritti] Save failed:', e);
        alert("अभिलेख सुरक्षित गर्न सकिएन: " + (e.message || e));
    }
}
window.printAndSaveSystem = printAndSaveSystem;

// ── Abhilekh Rendering, Edit & Delete ──────────────────
function renderDatabaseTable() {
    const tbody = document.getElementById('dbTableBody');
    if (!tbody) return;
    const query = (document.getElementById('searchField')?.value || '').trim().toLowerCase();

    const activeWard = (window.MultiWard && typeof window.MultiWard.getActiveWard === 'function')
        ? window.MultiWard.getActiveWard()
        : (localStorage.getItem('sifarish_ward') || '1');
    const isSuper = (window.MultiWard && typeof window.MultiWard.isSuperAdmin === 'function')
        ? window.MultiWard.isSuperAdmin()
        : (localStorage.getItem('sifarish_admin') === 'true');

    const filtered = globalDatabase.filter(r => {
        if (r.isDeleted) return false;
        const wardMatch = isSuper || (String(r.createdWard || r.ward_id || '1') === String(activeWard));
        if (!wardMatch) return false;
        if (!query) return true;
        const haystack = [
            r.studentName, r.fatherName, r.motherName, r.husbandName, r.citNo,
            r.birthRegNo, r.schoolName, r.campusName, r.chalani,
            r.scholarshipProgram, r.customScholarshipTitle, r.targetGroup, r.annualIncome,
            r.faculty, r.studySubject, r.studentAddress, r.contactNo
        ].filter(Boolean).join(' ').toLowerCase();
        return haystack.includes(query);
    });

    const summaryEl = document.getElementById('abhilekhExportSummary');
    if (summaryEl) {
        const genCount = (window.ChhatrabrittiExport && typeof window.ChhatrabrittiExport.getGeneralScholarshipRecords === 'function')
            ? window.ChhatrabrittiExport.getGeneralScholarshipRecords(globalDatabase).length
            : globalDatabase.filter(r => !r.isDeleted && r.mode === 'general' && (isSuper || String(r.createdWard || r.ward_id || '1') === String(activeWard))).length;
        const chhoriCount = globalDatabase.filter(r => !r.isDeleted && r.mode === 'chhori-buhari' && (isSuper || String(r.createdWard || r.ward_id || '1') === String(activeWard))).length;
        summaryEl.textContent = `🎓 निर्यात योग्य छात्रवृत्ति: ${toNepaliDigit(genCount)} वटा (छोरीबुहारी ${toNepaliDigit(chhoriCount)} वटा अलग गरिएको)`;
    }

    if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding:20px; color:#718096;">कुनै अभिलेख फेला परेन ।</td></tr>';
        return;
    }

    tbody.innerHTML = filtered.map((r, i) => {
        const typeLabel = (r.mode === 'general') ? '🎓 छात्रवृत्ति' : '👩‍🎓 छोरीबुहारी';
        const inst = (r.mode === 'general')
            ? `${r.schoolName || '-'} (${r.classDetails || '-'})`
            : `${r.subjectChoice === 'CUSTOM' ? (r.customSubject || '-') : (r.subjectChoice || '-')} (${r.yearChoice === 'CUSTOM' ? (r.customYear || '-') : (r.yearChoice || '-')})`;
        const safeJsId = escapeHtml(JSON.stringify(String(r.id || '')));
        return `
            <tr>
                <td>${toNepaliDigit(i + 1)}</td>
                <td><strong>${escapeHtml(r.studentName || '-')}</strong></td>
                <td>${typeLabel}</td>
                <td>${escapeHtml(inst)}</td>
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

    lastAutoSchool = '';

    if (window.NepalSambat && typeof window.NepalSambat.setCurrentRecord === 'function') {
        window.NepalSambat.setCurrentRecord(rec);
    }

    document.getElementById('editRecordIndex').value = id;
    const titleEl = document.getElementById('formMainTitle');
    if (titleEl) titleEl.innerText = `🔄 सम्पादन मोड: ${rec.studentName || ''}`;

    setMode(rec.mode || 'chhori-buhari');

    document.querySelectorAll('input[name="ayRadio"]').forEach(r => { r.checked = (r.value === rec.ay); });
    document.getElementById('inChalani').value = (rec.chalani === '-' ? '' : (rec.chalani || ''));
    document.getElementById('inMiti').value = (rec.miti === '-' ? '' : (rec.miti || ''));
    document.getElementById('inNepalSamvat').value = (rec.ns === '-' ? '' : (rec.ns || ''));

    document.getElementById('inFatherName').value = rec.fatherName || '';
    document.getElementById('inMotherName').value = rec.motherName || '';
    const husbandInput = document.getElementById('inHusbandName');
    if (husbandInput) husbandInput.value = rec.husbandName || '';
    document.getElementById('inStudentName').value = rec.studentName || '';

    document.querySelectorAll('input[name="relationRadio"]').forEach(r => {
        r.checked = (r.value === (rec.relation || (rec.mode === 'general' ? 'छोरा' : 'छोरी')));
    });
    if (typeof toggleRelationFields === 'function') toggleRelationFields();

    const docType = rec.idDocType || (rec.birthRegNo ? 'BIRTH_REG' : (rec.citNo ? 'CITIZENSHIP' : 'NONE'));
    document.querySelectorAll('input[name="idDocTypeRadio"]').forEach(r => { r.checked = (r.value === docType); });
    toggleIdDocSection();
    document.getElementById('inCitNo').value = rec.citNo || '';
    document.getElementById('inCitDate').value = rec.citDate || '';
    document.getElementById('inCitDistrict').value = rec.citDistrict || 'झापा';
    document.getElementById('inBirthRegNo').value = rec.birthRegNo || '';
    document.getElementById('inBirthRegDate').value = rec.birthRegDate || '';

    if (rec.campusName) document.getElementById('inCampusName').value = rec.campusName;
    document.querySelectorAll('input[name="subjectRadio"]').forEach(r => { r.checked = (r.value === (rec.subjectChoice || 'बी.एड. (ब्याचलर अफ एजुकेशन)')); });
    toggleCustomSubject();
    document.getElementById('inCustomSubject').value = rec.customSubject || '';

    const normalizedYear = rec.yearChoice === 'दोश्रो' ? 'दोस्रो' : (rec.yearChoice || 'पहिलो');
    document.querySelectorAll('input[name="yearRadio"]').forEach(r => { r.checked = (r.value === normalizedYear); });
    toggleCustomYear();
    document.getElementById('inCustomYear').value = rec.customYear || '';

    const incomeEl = document.getElementById('inAnnualIncome');
    if (incomeEl) incomeEl.value = rec.annualIncome || '';

    const savedProg = rec.scholarshipProgram || 'विपन्न, दलित, आदिवासी जनजाति';
    document.querySelectorAll('input[name="scholarshipProgramRadio"]').forEach(r => { r.checked = (r.value === savedProg); });
    toggleCustomScholarshipTitle();
    const customProgEl = document.getElementById('inCustomScholarshipTitle');
    if (customProgEl) customProgEl.value = rec.customScholarshipTitle || '';

    const savedGroup = rec.targetGroup || 'विपन्न';
    document.querySelectorAll('input[name="targetGroupRadio"]').forEach(r => { r.checked = (r.value === savedGroup); });
    const chkPoorEl = document.getElementById('chkPoorFamily');
    if (chkPoorEl) chkPoorEl.checked = (rec.includePoorFamily !== false);
    toggleTargetGroupFields();
    const customReasonEl = document.getElementById('inCustomReason');
    if (customReasonEl) customReasonEl.value = rec.customReason || '';

    const schoolWardEl = document.getElementById('inSchoolWard');
    if (schoolWardEl && rec.schoolWard) schoolWardEl.value = rec.schoolWard;
    document.getElementById('inSchoolName').value = rec.schoolName || '';
    document.getElementById('inClassDetails').value = rec.classDetails || '';
    const facEl = document.getElementById('inFaculty');
    if (facEl) facEl.value = rec.faculty || '';
    const subStudyEl = document.getElementById('inStudySubject');
    if (subStudyEl) subStudyEl.value = rec.studySubject || '';
    const addrEl = document.getElementById('inStudentAddress');
    if (addrEl) addrEl.value = rec.studentAddress || '';
    const phoneEl = document.getElementById('inStudentPhone');
    if (phoneEl) phoneEl.value = rec.contactNo || rec.phone || '';

    if (rec.signAuth) {
        const sel = document.getElementById('inSignAuthority');
        if (sel) sel.value = rec.signAuth;
    }
    toggleCustomSign();
    document.getElementById('inCustomSignName').value = rec.customSignName || '';
    document.getElementById('inCustomSignTitle').value = rec.customSignTitle || '';
    if (rec.sigMargin) {
        document.getElementById('inSigMargin').value = rec.sigMargin;
        adjustSignaturePosition(rec.sigMargin);
    }

    updateDoc();
    toggleModal(false);
}
window.editFromDB = editFromDB;

async function deleteFromDB(id) {
    if (!confirm("के तपाईं यो सिफारिस अभिलेख हटाउन चाहनुहुन्छ?")) return;
    try {
        if (typeof window.softDeleteRecord === 'function') {
            const rec = globalDatabase.find(r => r.id === id) || {};
            await window.softDeleteRecord('chhatrabrittiRecords', id, { name: rec.studentName, title: 'छात्रवृत्ति सिफारिस' });
        } else if (db) {
            await db.collection('chhatrabrittiRecords').doc(id).delete();
        }
        globalDatabase = globalDatabase.filter(r => r.id !== id);
        window.globalDatabase = globalDatabase;
        renderDatabaseTable();
    } catch (e) {
        alert("डिलिट गर्न समस्या भयो ।");
    }
}
window.deleteFromDB = deleteFromDB;

function updateNepalSambatFromMiti() {
    if (window.NepalSambat && typeof window.NepalSambat.updateNepalSambatFromMiti === 'function') {
        window.NepalSambat.updateNepalSambatFromMiti();
    }
}
window.updateNepalSambatFromMiti = updateNepalSambatFromMiti;

// ── Init Date & Realtime Sync ───────────────────────────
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

async function initChhatrabrittiModule() {
    initDefaultDate();

    const activeWard = (window.MultiWard && typeof window.MultiWard.getActiveWard === 'function')
        ? window.MultiWard.getActiveWard()
        : (localStorage.getItem('sifarish_ward') || '1');
    const schoolWardEl = document.getElementById('inSchoolWard');
    if (schoolWardEl) {
        schoolWardEl.value = toNepaliDigit(activeWard);
    }

    const chalInput = document.getElementById('inChalani');
    if (chalInput) chalInput.value = '';

    setMode('chhori-buhari');

    if (db) {
        (window._firebaseAuthReady || Promise.resolve()).then(() => {
            db.collection('chhatrabrittiRecords').onSnapshot(snap => {
                globalDatabase = [];
                snap.forEach(doc => globalDatabase.push({ id: doc.id, ...doc.data() }));
                globalDatabase.sort((a, b) => (b.updatedAt || b.timestamp || 0) - (a.updatedAt || a.timestamp || 0));
                window.globalDatabase = globalDatabase;
                renderDatabaseTable();
            }, () => { });
        }).catch(() => { });
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initChhatrabrittiModule);
} else {
    initChhatrabrittiModule();
}
