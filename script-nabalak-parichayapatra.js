// ══════════════════════════════════════════════════════
//  script-nabalak-parichayapatra.js
//  नाबालक परिचय पत्र सिफारिस — Firebase Firestore Logic & UI Handlers
// ══════════════════════════════════════════════════════

const firebaseConfig = (typeof window !== 'undefined' && typeof window.getFirebaseConfig === 'function') ? window.getFirebaseConfig() : ((typeof window !== 'undefined' && window.SIFARISH_FIREBASE_CONFIG) ? window.SIFARISH_FIREBASE_CONFIG : null);

if (typeof firebase !== 'undefined' && !firebase.apps.length && firebaseConfig) { firebase.initializeApp(firebaseConfig); }
const db = firebase.firestore();

let globalDatabase = [];
window.globalDatabase = globalDatabase;
let currentUploadedPhotoData = null;
let dbHasLoaded = false;

function getNabalakCacheKey() {
    const w = (localStorage.getItem('sifarish_ward') || '1').trim();
    return `nabalak_abhilekh_w${w}_v1`;
}

function hydrateNabalakCache() {
    try {
        const raw = localStorage.getItem(getNabalakCacheKey());
        if (raw) {
            const arr = JSON.parse(raw);
            if (Array.isArray(arr) && arr.length > 0 && globalDatabase.length === 0) {
                globalDatabase = arr.filter(r => !r.isDeleted);
                window.globalDatabase = globalDatabase;
            }
        }
    } catch (e) {}
}

function persistNabalakCache(list) {
    try {
        const compact = (list || []).slice(0, 250).map(item => {
            const copy = { ...item };
            if (copy.photoData) delete copy.photoData;
            return copy;
        });
        localStorage.setItem(getNabalakCacheKey(), JSON.stringify(compact));
    } catch (e) {}
}

hydrateNabalakCache();

// Auth ready भएपछि मात्र snapshot listener start गर्ने
(window._firebaseAuthReady || Promise.resolve()).then(() => {
    db.collection("nabalakRecords").onSnapshot((snapshot) => {
        globalDatabase = [];
        snapshot.forEach((doc) => {
            const data = doc.data();
            if (!data.isDeleted) {
                globalDatabase.push({ id: doc.id, ...data });
            }
        });
        globalDatabase.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        dbHasLoaded = true;
        window.globalDatabase = globalDatabase;
        persistNabalakCache(globalDatabase);
        renderDatabaseTable();
    }, () => { dbHasLoaded = true; });
}).catch(() => { dbHasLoaded = true; });


// ── Helpers ─────────────────────────────────────────
function toNepaliDigit(num) {
    const nd = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];
    return (num || '').toString().split('').map(d => nd[d] || d).join('');
}

function toEnglishDigit(num) {
    const ndMap = { '०': '0', '१': '1', '२': '2', '३': '3', '४': '4', '५': '5', '६': '6', '७': '7', '८': '8', '९': '9' };
    return (num || '').toString().split('').map(d => ndMap[d] || d).join('');
}

function getSelectedAY() {
    const radios = document.querySelectorAll('input[name="ayRadio"]');
    for (const r of radios) { if (r.checked) return r.value; }
    return '२०८३/०८४';
}

// ── Tabs Navigation Handler (Screenshot 3 style) ────────
function switchTab(tabId, btnElement) {
    const allTabs = document.querySelectorAll('.custom-tab-content');
    const allBtns = document.querySelectorAll('.custom-tab-btn');

    allTabs.forEach(t => t.classList.remove('active'));
    allBtns.forEach(b => b.classList.remove('active'));

    const targetTab = document.getElementById(tabId);
    if (targetTab) targetTab.classList.add('active');
    if (btnElement) btnElement.classList.add('active');
}

// ── Photo Upload & Management (Screenshot 1 style) ──────
function handlePhotoUpload(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function (e) {
        currentUploadedPhotoData = e.target.result;

        const safePhoto = (window.SifarishSecurity && typeof window.SifarishSecurity.sanitizeSafeUrl === 'function')
            ? window.SifarishSecurity.sanitizeSafeUrl(currentUploadedPhotoData, { allowDataImage: true })
            : currentUploadedPhotoData;

        // Update input side preview
        const container = document.getElementById('photoPreviewContainer');
        if (container && safePhoto) {
            container.innerHTML = '';
            const img = document.createElement('img');
            img.src = safePhoto;
            img.alt = 'Uploaded Photo';
            container.appendChild(img);
        }

        // Update remove button
        const btnRemove = document.getElementById('btnRemovePhoto');
        if (btnRemove) btnRemove.style.display = 'inline-block';

        // Update print preview side
        const printBox = document.getElementById('lblPhotoBox');
        if (printBox && safePhoto) {
            printBox.innerHTML = '';
            const pImg = document.createElement('img');
            pImg.src = safePhoto;
            pImg.alt = 'Photo';
            pImg.style.cssText = 'max-width:100%; max-height:100%; object-fit:cover;';
            printBox.appendChild(pImg);
        }
    };
    reader.readAsDataURL(file);
}

function removePhoto() {
    currentUploadedPhotoData = null;
    const container = document.getElementById('photoPreviewContainer');
    if (container) {
        container.innerHTML = `<span style="font-size: 2rem; color: #a0aec0;">👤</span>`;
    }
    const btnRemove = document.getElementById('btnRemovePhoto');
    if (btnRemove) btnRemove.style.display = 'none';
    const photoInput = document.getElementById('inPhotoUpload');
    if (photoInput) photoInput.value = '';

    const printBox = document.getElementById('lblPhotoBox');
    if (printBox) {
        printBox.innerHTML = `निवेदकको दुवै कान देखिने पासपोर्ट साइजको फोटो`;
    }
}

// ── Address Helpers ─────────────────────────────────
function copyBirthToPermanent() {
    const chk = document.getElementById('chkSameAsBirth');
    if (!chk || !chk.checked) return;

    const dist = document.getElementById('inBirthDistrict').value.trim();
    const rm = document.getElementById('inBirthRM').value.trim();
    const ward = document.getElementById('inBirthWard').value.trim();

    if (dist) document.getElementById('inPermDistrict').value = dist;
    if (rm) document.getElementById('inPermRM').value = rm;
    if (ward) {
        const wardSelect = document.getElementById('inPermWard');
        for (let i = 0; i < wardSelect.options.length; i++) {
            if (wardSelect.options[i].value === ward || toNepaliDigit(wardSelect.options[i].value) === ward) {
                wardSelect.selectedIndex = i;
                break;
            }
        }
    }
}

// ── DOB & Age Converter ─────────────────────────────
function autoFormatDateInput(elem, sep = '/') {
    if (!elem) return;
    let val = elem.value.trim();
    if (!val) return;

    // If pure 8 digits without separators (e.g., 20610202 or २०६१०२०२)
    if (/^[०-९0-9]{8}$/.test(val)) {
        elem.value = val.slice(0, 4) + sep + val.slice(4, 6) + sep + val.slice(6, 8);
        return;
    }
    // If pure 5 digits (e.g., 20610 or २०६१०) -> user just typed the 5th digit
    if (/^[०-९0-9]{5}$/.test(val)) {
        elem.value = val.slice(0, 4) + sep + val.slice(4);
        return;
    }
    // If pure 6 digits without separator (e.g., 206102 or २०६१०२)
    if (/^[०-९0-9]{6}$/.test(val)) {
        elem.value = val.slice(0, 4) + sep + val.slice(4, 6);
        return;
    }
    // If pure 7 digits without separator (e.g., 2061020 or २०६१०२०)
    if (/^[०-९0-9]{7}$/.test(val)) {
        elem.value = val.slice(0, 4) + sep + val.slice(4, 6) + sep + val.slice(6);
        return;
    }
    // If 4 digits + separator + 3 digits (e.g., 2061/020 or २०६१/०२० or 2061-020)
    if (/^[०-९0-9]{4}[/.-][०-९0-9]{3}$/.test(val)) {
        elem.value = val.slice(0, 7) + sep + val.slice(7);
        return;
    }
    // If 4 digits + separator + 4 digits without second separator (e.g., 2061/0202 or २०६१/०२०२)
    if (/^[०-९0-9]{4}[/.-][०-९0-9]{4}$/.test(val)) {
        elem.value = val.slice(0, 7) + sep + val.slice(7, 9);
        return;
    }
}

function autoConvertBsToAd() {
    try {
        const bsInputElem = document.getElementById('inDOB_BS');
        if (!bsInputElem) return;
        autoFormatDateInput(bsInputElem, '/');
        const bsDateStr = bsInputElem.value.trim();
        if (!bsDateStr) return;

        // Convert any Nepali digits (`०-९`) to English digits (`0-9`)
        const engDateStr = toEnglishDigit(bsDateStr).replace(/[.-]/g, '/').trim();
        const parts = engDateStr.split('/');
        if (parts.length === 3) {
            const yr = parseInt(parts[0], 10);
            const mo = parseInt(parts[1], 10);
            const da = parseInt(parts[2], 10);
            if (!isNaN(yr) && !isNaN(mo) && !isNaN(da) && yr >= 1970 && yr <= 2100 && mo >= 1 && mo <= 12 && da >= 1 && da <= 32) {
                const converter = window["@sbmdkl/nepali-date-converter"];
                if (converter && typeof converter.bsToAd === 'function') {
                    let adResult = null;
                    const strDash = `${yr}-${String(mo).padStart(2, '0')}-${String(da).padStart(2, '0')}`;
                    const strSlash = `${yr}/${String(mo).padStart(2, '0')}/${String(da).padStart(2, '0')}`;
                    try {
                        adResult = converter.bsToAd(strDash);
                    } catch (err1) {
                        try {
                            adResult = converter.bsToAd(strSlash);
                        } catch (err2) { }
                    }

                    let adFormatted = '';
                    if (adResult instanceof Date || (typeof adResult === 'object' && adResult !== null && typeof adResult.getFullYear === 'function')) {
                        const adYr = adResult.getFullYear();
                        const adMo = String(adResult.getMonth() + 1).padStart(2, '0');
                        const adDa = String(adResult.getDate()).padStart(2, '0');
                        adFormatted = `${adYr}-${adMo}-${adDa}`;
                    } else if (typeof adResult === 'string' && adResult.trim() !== '') {
                        adFormatted = adResult.trim().replace(/\//g, '-');
                    }

                    if (adFormatted) {
                        const adElem = document.getElementById('inDOB_AD');
                        if (adElem && adElem.value !== adFormatted) {
                            adElem.value = adFormatted;
                            if (typeof updateDoc === 'function') updateDoc();
                        }
                    }
                }
            }
        }
    } catch (e) { }
}
window.autoConvertBsToAd = autoConvertBsToAd;

function autoConvertAdToBs() {
    try {
        const adInputElem = document.getElementById('inDOB_AD');
        if (!adInputElem) return;
        autoFormatDateInput(adInputElem, '-');
        const adDateStr = toEnglishDigit(adInputElem.value.trim()).replace(/[/.]/g, '-');
        const parts = adDateStr.split('-');
        if (parts.length !== 3) return;
        const yr = parseInt(parts[0], 10);
        const mo = parseInt(parts[1], 10);
        const da = parseInt(parts[2], 10);
        if (isNaN(yr) || isNaN(mo) || isNaN(da) || yr < 1940 || yr > 2050 || mo < 1 || mo > 12 || da < 1 || da > 31) return;

        const converter = window["@sbmdkl/nepali-date-converter"];
        if (!converter || typeof converter.adToBs !== 'function') return;
        const isoStr = `${yr}-${String(mo).padStart(2, '0')}-${String(da).padStart(2, '0')}`;
        const bsResult = converter.adToBs(isoStr);
        if (typeof bsResult === 'string' && bsResult.trim()) {
            const bsNep = toNepaliDigit(bsResult.trim().replace(/-/g, '/'));
            const bsElem = document.getElementById('inDOB_BS');
            if (bsElem && bsElem.value !== bsNep) {
                bsElem.value = bsNep;
                if (typeof updateDoc === 'function') updateDoc();
            }
        }
    } catch (e) { }
}
window.autoConvertAdToBs = autoConvertAdToBs;

function calculateApproxAge(bsDateStr) {
    if (!bsDateStr) return '....';
    const engDateStr = toEnglishDigit(bsDateStr);
    const parts = engDateStr.split(/[-/.]/);
    if (parts.length > 0) {
        const yr = parseInt(parts[0], 10);
        if (!isNaN(yr) && yr > 2000) {
            let currBsYr = 2083;
            try {
                const converter = window["@sbmdkl/nepali-date-converter"];
                if (converter && typeof converter.adToBs === 'function') {
                    const today = new Date();
                    const bsToday = converter.adToBs(`${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`);
                    if (typeof bsToday === 'string') {
                        const todayYr = parseInt(bsToday.split(/[-/.]/)[0], 10);
                        if (!isNaN(todayYr) && todayYr > 2000) currBsYr = todayYr;
                    }
                }
            } catch (e) { }
            const age = currBsYr - yr;
            return age > 0 ? toNepaliDigit(age) : '०';
        }
    }
    return '....';
}

function autoFillGuardian(type) {
    const radio = document.querySelector(`input[name="guardSelect"][value="${type}"]`);
    if (radio) radio.checked = true;

    const fatherCard = document.getElementById('guardianFatherCard');
    const motherCard = document.getElementById('guardianMotherCard');
    const customFields = document.getElementById('guardianCustomFields');

    if (type === 'father') {
        if (fatherCard) fatherCard.style.display = 'block';
        if (motherCard) motherCard.style.display = 'none';
        if (customFields) customFields.style.display = 'none';
    } else if (type === 'mother') {
        if (fatherCard) fatherCard.style.display = 'none';
        if (motherCard) motherCard.style.display = 'block';
        if (customFields) customFields.style.display = 'none';
    } else {
        if (fatherCard) fatherCard.style.display = 'none';
        if (motherCard) motherCard.style.display = 'none';
        if (customFields) customFields.style.display = 'block';
    }
    updateDoc();
}
window.autoFillGuardian = autoFillGuardian;

function setFill(id, val) {
    const el = document.getElementById(id);
    if (!el) return;
    el.innerText = (val !== undefined && val !== null && String(val).trim() !== '') ? String(val).trim() : '\u00A0';
}

function formatCitWithType(citRaw, citTypeRaw) {
    const raw = (citRaw || '').trim();
    if (!raw) return '';
    const citOnly = raw.includes(',') ? raw.split(',')[0].trim() : raw;
    if (!citOnly) return '';
    const citNP = toNepaliDigit(citOnly);
    const typ = (citTypeRaw || '').trim();
    return (typ && typ !== 'XXX') ? `${citNP}, ${typ}` : citNP;
}

function hasRmUnitSuffix(rmStr) {
    return /(?:नगरपालिका|गाउँपालिका|उपमहानगरपालिका|महानगरपालिका|न\.पा\.|गा\.पा\.)$/.test((rmStr || '').trim());
}

// ── Main UI Update Document Function ─────────────────
function updateDoc() {
    // 1. Names
    const firstNP = document.getElementById('inNameFirstNP').value.trim();
    const midNP = document.getElementById('inNameMidNP').value.trim();
    const lastNP = document.getElementById('inNameLastNP').value.trim();
    const fullNP = [firstNP, midNP, lastNP].filter(Boolean).join(' ');

    const firstEN = document.getElementById('inNameFirstEN').value.trim();
    const midEN = document.getElementById('inNameMidEN').value.trim();
    const lastEN = document.getElementById('inNameLastEN').value.trim();
    const fullEN = [firstEN, midEN, lastEN].filter(Boolean).join(' ').toUpperCase();

    setFill('lblNameNP_tbl', fullNP);
    setFill('lblNameEN_tbl', fullEN);
    setFill('lblNameNP_Sif', fullNP);
    setFill('lblIntroChildName', fullNP);

    // 2. Birth Reg No & DOB
    const birthRegNo = document.getElementById('inBirthRegNo').value.trim();
    setFill('lblBirthReg_tbl', birthRegNo ? toNepaliDigit(birthRegNo) : '');
    setFill('lblBirthRegEN_tbl', birthRegNo ? toEnglishDigit(birthRegNo) : '');

    if (typeof autoFormatDateInput === 'function') autoFormatDateInput(document.getElementById('inDOB_AD'), '-');
    const dobBS = document.getElementById('inDOB_BS').value.trim();
    const dobAD = document.getElementById('inDOB_AD').value.trim();

    const engDobBS = toEnglishDigit(dobBS);
    const bsParts = engDobBS.split(/[-/.]/);
    setFill('lblDOB_BS_Year', bsParts[0] ? toNepaliDigit(bsParts[0]) : '');
    setFill('lblDOB_BS_Month', bsParts[1] ? toNepaliDigit(bsParts[1].padStart(2, '0')) : '');
    setFill('lblDOB_BS_Day', bsParts[2] ? toNepaliDigit(bsParts[2].padStart(2, '0')) : '');

    const engDobAD = toEnglishDigit(dobAD);
    const adParts = engDobAD.split(/[-/.]/);
    setFill('lblDOB_AD_Year', adParts[0] || '');
    setFill('lblDOB_AD_Month', adParts[1] ? adParts[1].padStart(2, '0') : '');
    setFill('lblDOB_AD_Day', adParts[2] ? adParts[2].padStart(2, '0') : '');

    setFill('lblDOB_Sif', dobBS ? toNepaliDigit(engDobBS.replace(/[.-]/g, '/')) : '');
    const calcAge = dobBS ? calculateApproxAge(dobBS) : '';
    setFill('lblAge_Sif', (calcAge && calcAge !== '....') ? calcAge : '');

    // 3. Gender, Religion, Caste, Contact
    const genderVal = document.getElementById('inGender').value || 'पुरुष|Male';
    const [genNP, genEN] = genderVal.split('|');
    setFill('lblGenderNP_tbl', genNP);
    setFill('lblGenderEN_tbl', genEN);
    const relText = (genNP === 'महिला') ? 'छोरी' : ((genNP === 'अन्य') ? 'छोरा/छोरी' : 'छोरा');
    const titleText = (genNP === 'महिला') ? 'सुश्री' : ((genNP === 'अन्य') ? 'श्री/सुश्री' : 'श्री');
    if (document.getElementById('lblRelation_Sif')) document.getElementById('lblRelation_Sif').innerText = relText;
    if (document.getElementById('lblTitle_Sif')) document.getElementById('lblTitle_Sif').innerText = titleText;
    if (document.getElementById('lblIntroChildTitle')) document.getElementById('lblIntroChildTitle').innerText = titleText;

    const relVal = document.getElementById('inReligion').value || '';
    const relENMap = { 'हिन्दू': 'Hindu', 'बौद्ध': 'Buddhist', 'किरात': 'Kirat', 'क्रिश्चियन': 'Christian', 'इस्लाम': 'Islam', 'अन्य': 'Other' };
    setFill('lblReligion_tbl', relVal);
    setFill('lblReligionEN_tbl', relENMap[relVal] || '');

    const casteVal = document.getElementById('inCaste').value.trim();
    setFill('lblCaste_tbl', casteVal);
    const casteMap = {
        'ब्राह्मण': 'Brahmin', 'बाहुन': 'Brahmin', 'क्षेत्री': 'Chhetri', 'नेवार': 'Newar', 'मगर': 'Magar',
        'तामाङ': 'Tamang', 'राई': 'Rai', 'लिम्बू': 'Limbu', 'लिम्बु': 'Limbu', 'गुरुङ': 'Gurung',
        'यादव': 'Yadav', 'थारु': 'Tharu', 'थारू': 'Tharu', 'मुस्लिम': 'Muslim', 'दलित': 'Dalit',
        'विश्वकर्मा': 'Bishwokarma', 'परियार': 'Pariyar', 'मिजार': 'Mijar', 'कालिकोटे': 'Kalikote',
        'शर्मा': 'Sharma', 'अधिकारी': 'Adhikari', 'पौडेल': 'Poudel', 'दाहाल': 'Dahal', 'कोइराला': 'Koirala',
        'राजवंशी': 'Rajbanshi', 'ताजपुरिया': 'Tajpuriya', 'माझी': 'Majhi', 'सतार': 'Satar', 'धानुक': 'Dhanuk'
    };
    const casteBaseKey = casteVal ? casteVal.split(/[\s(]+/)[0] : '';
    const casteEN = casteMap[casteVal] || casteMap[casteBaseKey] || (/^[a-zA-Z\s()\-]+$/.test(casteVal) ? casteVal : '');
    setFill('lblCasteEN_tbl', casteEN);

    const contactNo = document.getElementById('inContactNo').value.trim();
    setFill('lblContact_P1', contactNo ? toNepaliDigit(contactNo) : '');

    // 4. Addresses
    const birthDist = document.getElementById('inBirthDistrict').value.trim();
    const birthRM = document.getElementById('inBirthRM').value.trim();
    const birthWard = document.getElementById('inBirthWard').value.trim();

    let birthPlaceNP = '';
    if (birthRM || birthDist) {
        const rmAndWard = birthRM ? (birthWard ? `${birthRM}-${toNepaliDigit(birthWard)}` : birthRM) : (birthWard ? `वडा नं. ${toNepaliDigit(birthWard)}` : '');
        birthPlaceNP = [rmAndWard, birthDist].filter(Boolean).join(', ');
    }
    setFill('lblBirthPlaceNP_tbl', birthPlaceNP);
    setFill('lblRecRM_Sif', birthRM);
    const recUnitEl = document.getElementById('lblRecRM_Unit');
    if (recUnitEl) recUnitEl.style.display = hasRmUnitSuffix(birthRM) ? 'none' : 'inline';
    setFill('lblRecWard_Sif', birthWard ? toNepaliDigit(birthWard) : '');

    const permProv = document.getElementById('inPermProvince').value.trim();
    const permDist = document.getElementById('inPermDistrict').value.trim();
    const permRM = document.getElementById('inPermRM').value.trim();
    const permWard = document.getElementById('inPermWard').value || '';
    const permToleNP = document.getElementById('inPermToleNP').value.trim();
    const permToleENRaw = document.getElementById('inPermToleEN') ? document.getElementById('inPermToleEN').value.trim() : '';

    setFill('lblPermProv_tbl', permProv);
    setFill('lblPermDist_tbl', permDist);
    setFill('lblPermRM_tbl', permRM);
    setFill('lblPermWard_tbl', permWard);
    setFill('lblPermToleNP_tbl', permToleNP);

    setFill('lblPermRM_Sif', permRM);
    const permUnitEl = document.getElementById('lblPermRM_Unit');
    if (permUnitEl) permUnitEl.style.display = hasRmUnitSuffix(permRM) ? 'none' : 'inline';
    setFill('lblPermWard_Sif', permWard);

    // Permanent & Birth Address English Maps
    const provENMap = {
        'कोशी': 'Koshi', 'मधेश': 'Madhesh', 'बागमती': 'Bagmati', 'गण्डकी': 'Gandaki', 'लुम्बिनी': 'Lumbini', 'कर्णाली': 'Karnali', 'सुदूरपश्चिम': 'Sudurpaschim',
        '१': 'Koshi', '२': 'Madhesh', '३': 'Bagmati', '४': 'Gandaki', '५': 'Lumbini', '६': 'Karnali', '७': 'Sudurpaschim',
        '1': 'Koshi', '2': 'Madhesh', '3': 'Bagmati', '4': 'Gandaki', '5': 'Lumbini', '6': 'Karnali', '7': 'Sudurpaschim'
    };

    const distENMap = {
        'झापा': 'Jhapa', 'इलाम': 'Ilam', 'पाँचथर': 'Panchthar', 'ताप्लेजुङ': 'Taplejung', 'ताप्लेजुङ्ग': 'Taplejung',
        'मोरङ': 'Morang', 'सुनसरी': 'Sunsari', 'धनकुटा': 'Dhankuta', 'तेह्रथुम': 'Tehrathum', 'संखुवासभा': 'Sankhuwasabha',
        'भोजपुर': 'Bhojpur', 'सोलुखुम्बु': 'Solukhumbu', 'ओखलढुङ्गा': 'Okhaldhunga', 'ओखलढुंगा': 'Okhaldhunga',
        'खोटाङ': 'Khotang', 'उदयपुर': 'Udayapur', 'सप्तरी': 'Saptari', 'सिराहा': 'Siraha', 'सिरहा': 'Siraha',
        'धनुषा': 'Dhanusha', 'महोत्तरी': 'Mahottari', 'सर्लाही': 'Sarlahi', 'रौतहट': 'Rautahat', 'बारा': 'Bara',
        'पर्सा': 'Parsa', 'दोलखा': 'Dolakha', 'सिन्धुपाल्चोक': 'Sindhupalchok', 'रसुवा': 'Rasuwa', 'धादिङ': 'Dhading',
        'नुवाकोट': 'Nuwakot', 'काठमाडौं': 'Kathmandu', 'काठमाडौँ': 'Kathmandu', 'भक्तपुर': 'Bhaktapur',
        'ललितपुर': 'Lalitpur', 'काभ्रेपलाञ्चोक': 'Kavrepalanchok', 'काभ्रे': 'Kavrepalanchok', 'रामेछाप': 'Ramechhap',
        'सिन्धुली': 'Sindhuli', 'मकवानपुर': 'Makwanpur', 'चितवन': 'Chitwan', 'गोरखा': 'Gorkha', 'मनाङ': 'Manang',
        'मुस्ताङ': 'Mustang', 'म्याग्दी': 'Myagdi', 'कास्की': 'Kaski', 'लमजुङ': 'Lamjung', 'तनहुँ': 'Tanahun',
        'तनहु': 'Tanahun', 'स्याङ्जा': 'Syangja', 'स्याङ्गजा': 'Syangja', 'नवलपुर': 'Nawalpur',
        'नवलपरासी (ब.सु.पू.)': 'Nawalpur', 'नवलपरासी पूर्व': 'Nawalpur', 'पर्वत': 'Parbat', 'बागलुङ': 'Baglung',
        'गुल्मी': 'Gulmi', 'पाल्पा': 'Palpa', 'अर्घाखाँची': 'Arghakhanchi', 'नवलपरासी': 'Nawalparasi',
        'नवलपरासी (ब.सु.प.)': 'Parasi', 'नवलपरासी पश्चिम': 'Parasi', 'रुपन्देही': 'Rupandehi', 'कपिलवस्तु': 'Kapilvastu',
        'रोल्पा': 'Rolpa', 'प्युठान': 'Pyuthan', 'दाङ': 'Dang', 'बाँके': 'Banke', 'बर्दिया': 'Bardiya',
        'रुकुम पूर्व': 'Eastern Rukum', 'रुकुम (पूर्व)': 'Eastern Rukum', 'रुकुम पश्चिम': 'Western Rukum',
        'रुकुम (पश्चिम)': 'Western Rukum', 'सल्यान': 'Salyan', 'डोल्पा': 'Dolpa', 'जुम्ला': 'Jumla',
        'कालिकोट': 'Kalikot', 'मुगु': 'Mugu', 'हुम्ला': 'Humla', 'जाजरकोट': 'Jajarkot', 'दैलेख': 'Dailekh',
        'सुर्खेत': 'Surkhet', 'बाजुरा': 'Bajura', 'बझाङ': 'Bajhang', 'डोटी': 'Doti', 'अछाम': 'Achham',
        'दार्चुला': 'Darchula', 'बैतडी': 'Baitadi', 'डडेलधुरा': 'Dadeldhura', 'कञ्चनपुर': 'Kanchanpur', 'कैलाली': 'Kailali'
    };

    const rmENMap = {
        'गौरादह': 'Gauradaha', 'गौरादह नगरपालिका': 'Gauradaha Municipality',
        'दमक': 'Damak', 'दमक नगरपालिका': 'Damak Municipality',
        'विर्तामोड': 'Birtamod', 'बिर्तामोड': 'Birtamod', 'विर्तामोड नगरपालिका': 'Birtamod Municipality',
        'भद्रपुर': 'Bhadrapur', 'भद्रपुर नगरपालिका': 'Bhadrapur Municipality',
        'मेचीनगर': 'Mechinagar', 'मेचीनगर नगरपालिका': 'Mechinagar Municipality',
        'कन्काई': 'Kankai', 'कनकाई': 'Kankai', 'कन्काई नगरपालिका': 'Kankai Municipality',
        'शिवसताक्षी': 'Shivasatakshi', 'शिवसताक्षी नगरपालिका': 'Shivasatakshi Municipality',
        'अर्जुनधारा': 'Arjundhara', 'अर्जुनधारा नगरपालिका': 'Arjundhara Municipality',
        'कमल': 'Kamal', 'कमल गाउँपालिका': 'Kamal Rural Municipality',
        'गौरीगञ्ज': 'Gauriganj', 'गौरीगंज': 'Gauriganj', 'गौरीगञ्ज गाउँपालिका': 'Gauriganj Rural Municipality',
        'झापा गाउँपालिका': 'Jhapa Rural Municipality',
        'बाह्रदशी': 'Barhadashi', 'बाह्रदशी गाउँपालिका': 'Barhadashi Rural Municipality',
        'हल्दिबारी': 'Haldibari', 'हल्दिबारी गाउँपालिका': 'Haldibari Rural Municipality',
        'कचनकवल': 'Kachankawal', 'कचनकवल गाउँपालिका': 'Kachankawal Rural Municipality',
        'बुद्धशान्ति': 'Buddhashanti', 'बुद्धशान्ति गाउँपालिका': 'Buddhashanti Rural Municipality',
        'आठराई': 'Aathrai', 'आठराई गाउँपालिका': 'Aathrai Rural Municipality',
        'विराटनगर': 'Biratnagar', 'विराटनगर महानगरपालिका': 'Biratnagar Metropolitan City',
        'काठमाडौं': 'Kathmandu', 'काठमाडौँ': 'Kathmandu', 'काठमाडौं महानगरपालिका': 'Kathmandu Metropolitan City'
    };

    function convertNepToEng(val, map, upper = false) {
        if (!val) return '';
        if (/^[a-zA-Z0-9\s\-.,/()]+$/.test(val)) return upper ? val.toUpperCase() : val;
        if (map && map[val.trim()]) return upper ? map[val.trim()].toUpperCase() : map[val.trim()];
        if (map) {
            for (const k of Object.keys(map)) {
                if (val.includes(k)) return upper ? map[k].toUpperCase() : map[k];
            }
        }
        return '';
    }

    const permProvEN = convertNepToEng(permProv, provENMap, false);
    const permDistEN = convertNepToEng(permDist, distENMap, false);
    const permRmEN = convertNepToEng(permRM, rmENMap, false);
    const permWardEN = permWard ? toEnglishDigit(permWard) : '';

    setFill('lblPermProvEN_tbl', permProvEN);
    setFill('lblPermDistEN_tbl', permDistEN);
    setFill('lblPermRM_EN_tbl', permRmEN);
    setFill('lblPermWard_EN_tbl', permWardEN);
    setFill('lblPermToleEN_tbl', permToleENRaw);

    // Birth Place EN (Block / Uppercase)
    const birthDistEN = convertNepToEng(birthDist, distENMap, true);
    const birthRmMapped = convertNepToEng(birthRM, rmENMap, true);
    const birthWardEN = birthWard ? toEnglishDigit(birthWard) : '';
    let autoBirthPlaceEN = '';
    if (birthRmMapped || birthDistEN) {
        const leftPart = birthRmMapped ? (birthWardEN ? `${birthRmMapped}-${birthWardEN}` : birthRmMapped) : '';
        autoBirthPlaceEN = [leftPart, birthDistEN].filter(Boolean).join(', ');
    }
    const birthPlaceEN = (document.getElementById('inBirthPlaceEN') ? document.getElementById('inBirthPlaceEN').value.trim() : '') || autoBirthPlaceEN;
    setFill('lblBirthPlaceEN_tbl', birthPlaceEN ? birthPlaceEN.toUpperCase() : '');

    // 5. Family Details (#९ बाबु, #१० आमा, #१२ संरक्षक, #१३ हजुरबुबा, #१४ हजुरआमा)
    const defaultPermAddr = (permRM && permDist) ? `${permRM} -${permWard}, ${permDist}` : '';

    const fatherNP = document.getElementById('inFatherNameNP').value.trim();
    const fatherAddr = document.getElementById('inFatherAddress').value.trim() || defaultPermAddr;
    const fatherCit = document.getElementById('inFatherCitNo').value.trim();
    const fatherType = document.getElementById('inFatherCitType') ? document.getElementById('inFatherCitType').value.trim() : '';
    const fatherNid = document.getElementById('inFatherNidNo') ? document.getElementById('inFatherNidNo').value.trim() : '';

    setFill('lblFatherName_tbl', fatherNP);
    setFill('lblFatherAddr_tbl', fatherNP ? fatherAddr : document.getElementById('inFatherAddress').value.trim());
    setFill('lblFatherCit_tbl', formatCitWithType(fatherCit, fatherType));
    setFill('lblFatherNid_tbl', fatherNid ? toNepaliDigit(fatherNid) : '');

    const motherNP = document.getElementById('inMotherNameNP').value.trim();
    const motherAddr = document.getElementById('inMotherAddress').value.trim() || defaultPermAddr;
    const motherCit = document.getElementById('inMotherCitNo').value.trim();
    const motherType = document.getElementById('inMotherCitType') ? document.getElementById('inMotherCitType').value.trim() : '';
    const motherNid = document.getElementById('inMotherNidNo') ? document.getElementById('inMotherNidNo').value.trim() : '';

    setFill('lblMotherName_tbl', motherNP);
    setFill('lblMotherAddr_tbl', motherNP ? motherAddr : document.getElementById('inMotherAddress').value.trim());
    setFill('lblMotherCit_tbl', formatCitWithType(motherCit, motherType));
    setFill('lblMotherNid_tbl', motherNid ? toNepaliDigit(motherNid) : '');

    // Guardian Selection Resolution (Leave #१२ blank when Father or Mother is applicant, fill only if Custom Guardian selected)
    const guardRadio = document.querySelector('input[name="guardSelect"]:checked');
    const guardTypeVal = guardRadio ? guardRadio.value : 'father';

    const fatherCard = document.getElementById('guardianFatherCard');
    const motherCard = document.getElementById('guardianMotherCard');
    const customFields = document.getElementById('guardianCustomFields');

    if (guardTypeVal === 'father') {
        if (fatherCard) fatherCard.style.display = 'block';
        if (motherCard) motherCard.style.display = 'none';
        if (customFields) customFields.style.display = 'none';
    } else if (guardTypeVal === 'mother') {
        if (fatherCard) fatherCard.style.display = 'none';
        if (motherCard) motherCard.style.display = 'block';
        if (customFields) customFields.style.display = 'none';
    } else {
        if (fatherCard) fatherCard.style.display = 'none';
        if (motherCard) motherCard.style.display = 'none';
        if (customFields) customFields.style.display = 'block';
    }

    let guardianDisplayNP = '';
    let guardianCitDisplay = '';
    let guardianNidDisplay = '';
    let submitRel = guardTypeVal === 'mother' ? 'आमा' : 'बुवा';

    if (guardTypeVal === 'guardian') {
        const gRel = document.getElementById('inGuardianRelation') ? document.getElementById('inGuardianRelation').value.trim() : '';
        const gName = document.getElementById('inGuardianName') ? document.getElementById('inGuardianName').value.trim() : '';
        const gAddr = (document.getElementById('inGuardianAddress') ? document.getElementById('inGuardianAddress').value.trim() : '') || defaultPermAddr;
        const gCit = document.getElementById('inGuardianCitNo') ? document.getElementById('inGuardianCitNo').value.trim() : '';
        const gType = document.getElementById('inGuardianCitType') ? document.getElementById('inGuardianCitType').value.trim() : '';
        const gNid = document.getElementById('inGuardianNidNo') ? document.getElementById('inGuardianNidNo').value.trim() : '';

        if (gName) {
            const relLabel = gRel ? `(${gRel})` : '';
            const namePart = relLabel ? `${gName} ${relLabel}` : gName;
            guardianDisplayNP = gAddr ? `${namePart}, ${gAddr}` : namePart;
        }
        guardianCitDisplay = formatCitWithType(gCit, gType);
        guardianNidDisplay = gNid ? toNepaliDigit(gNid) : '';
        submitRel = gRel || 'संरक्षक';
    }

    setFill('lblGuardian_tbl', guardianDisplayNP);
    setFill('lblGuardianCit_tbl', guardianCitDisplay);
    setFill('lblGuardianNid_tbl', guardianNidDisplay);

    const grandfatherNP = document.getElementById('inGrandfatherName') ? document.getElementById('inGrandfatherName').value.trim() : '';
    const grandfatherNid = document.getElementById('inGrandfatherNidNo') ? document.getElementById('inGrandfatherNidNo').value.trim() : '';
    const grandmotherNP = document.getElementById('inGrandmotherName') ? document.getElementById('inGrandmotherName').value.trim() : '';
    const grandmotherNid = document.getElementById('inGrandmotherNidNo') ? document.getElementById('inGrandmotherNidNo').value.trim() : '';

    setFill('lblGrandfatherName_tbl', grandfatherNP);
    setFill('lblGrandfatherNid_tbl', grandfatherNid ? toNepaliDigit(grandfatherNid) : '');
    setFill('lblGrandmotherName_tbl', grandmotherNP);
    setFill('lblGrandmotherNid_tbl', grandmotherNid ? toNepaliDigit(grandmotherNid) : '');

    // Intro Paragraph Child Relation
    let introChildRel = relText;
    if (submitRel === 'हजुरबुबा' || submitRel === 'हजुरबुवा' || submitRel === 'हजुरआमा') {
        introChildRel = (genNP === 'महिला') ? 'नातिनी' : 'नाति';
    } else if (submitRel === 'काका' || submitRel === 'काकी' || submitRel === 'ठूलोबुबा' || submitRel === 'ठूलीआमा') {
        introChildRel = (genNP === 'महिला') ? 'भतिजी' : 'भतिजा';
    } else if (submitRel === 'दाजु' || submitRel === 'दिदी') {
        introChildRel = (genNP === 'महिला') ? 'बहिनी' : 'भाइ';
    } else if (submitRel === 'मामा' || submitRel === 'माइजु' || submitRel === 'अंकल') {
        introChildRel = (genNP === 'महिला') ? 'भान्जी' : 'भान्जा';
    }
    if (document.getElementById('lblIntroChildRel')) document.getElementById('lblIntroChildRel').innerText = introChildRel;

    // Page 1 Sifarish Parents Bindings
    setFill('lblSifFather', fatherNP);
    setFill('lblSifMother', motherNP);

    // 6. Dates & Receiver Office
    const miti = document.getElementById('inMiti').value.trim();
    setFill('lblSubmitMiti_P1', miti ? toNepaliDigit(miti) : '');
    setFill('lblSifarishMiti', miti ? toNepaliDigit(miti) : '');

    const esc = typeof window.escapeHtml === 'function' ? window.escapeHtml : (s => String(s ?? '').replace(/[&<>"'`]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' }[ch])));
    const recOfficeSel = document.getElementById('inReceiverOffice').value;
    if (recOfficeSel === 'CUSTOM') {
        const custRec = document.getElementById('inCustomReceiver').value.trim() || 'इलाका प्रशासन कार्यालय, गौरीगञ्ज ।';
        if (document.getElementById('lblReceiverOffice')) document.getElementById('lblReceiverOffice').innerHTML = `श्री प्रमुख जिल्ला अधिकारीज्यू,<br>${esc(custRec)}`;
        if (document.getElementById('inCustomReceiver')) document.getElementById('inCustomReceiver').style.display = 'block';
    } else {
        const parts = recOfficeSel.split(',');
        if (parts.length >= 2) {
            const line1 = parts[0].trim();
            const line2 = parts.slice(1).join(',').trim();
            if (document.getElementById('lblReceiverOffice')) document.getElementById('lblReceiverOffice').innerHTML = `${esc(line1)},<br>${esc(line2)}`;
        } else {
            if (document.getElementById('lblReceiverOffice')) document.getElementById('lblReceiverOffice').textContent = recOfficeSel;
        }
        if (document.getElementById('inCustomReceiver')) document.getElementById('inCustomReceiver').style.display = 'none';
    }

    // Localize office stamp dynamically based on active ward
    const officeStampEl = document.getElementById('lblNabalakOfficeStamp');
    if (officeStampEl) {
        const rawWard = (window.getActiveWardNumber ? window.getActiveWardNumber() : (localStorage.getItem('sifarish_ward') || '1')).toString();
        const wardNep = rawWard === 'municipality' ? 'कार्यपालिकाको कार्यालय' : `वडा नं. ${toNepaliDigit(rawWard)} कार्यालय`;
        officeStampEl.innerText = `गौरादह नगरपालिका ${wardNep}`;
    }

    // 7. Sign Authority
    toggleCustomSign();
}

function toggleCustomSign() {
    const sel = document.getElementById('inSignAuthority').value;
    const box = document.getElementById('customSignBox');

    if (sel === 'CUSTOM') {
        if (box) box.style.display = 'grid';
        const cName = document.getElementById('inCustomSignName').value.trim();
        const cTitle = document.getElementById('inCustomSignTitle').value.trim();
        setFill('lblSigName', cName);
        setFill('lblSigTitle', cTitle);
    } else if (sel === 'BLANK') {
        if (box) box.style.display = 'none';
        setFill('lblSigName', '');
        setFill('lblSigTitle', '');
    } else {
        if (box) box.style.display = 'none';
        const [name, title] = sel.split('|');
        setFill('lblSigName', name || 'नगेन्द्र भण्डारी');
        setFill('lblSigTitle', title || 'वडा अध्यक्ष');
    }
}

function adjustSignaturePosition(marginVal) {
    const val = Math.max(0, Math.min(40, parseInt(marginVal || 0, 10) || 0));
    const section = document.getElementById('docFooterSection');
    if (section) section.style.paddingTop = val + 'px';
    const label = document.getElementById('marginVal');
    if (label) label.innerText = toNepaliDigit(val) + ' px';
}

function updateNepalSambatFromMiti() {
    if (window.NepalSambat && typeof window.NepalSambat.updateNepalSambatFromMiti === 'function') {
        window.NepalSambat.updateNepalSambatFromMiti();
        return;
    }
    const inNS = document.getElementById('inNepalSamvat');
    if (inNS && !inNS.value) {
        inNS.value = '११४६';
        if (typeof updateDoc === 'function') updateDoc();
    }
}

async function fetchCurrentNepalSambat() {
    if (window.NepalSambat && typeof window.NepalSambat.getCurrentRecord === 'function' && window.NepalSambat.getCurrentRecord()) {
        return;
    }
    const editIdx = document.getElementById('editRecordIndex');
    if (editIdx && editIdx.value) {
        return;
    }
    if (window.NepalSambat && typeof window.NepalSambat.updateNepalSambatFromMiti === 'function') {
        window.NepalSambat.updateNepalSambatFromMiti();
        return;
    }
    const inNS = document.getElementById('inNepalSamvat');
    if (inNS && !inNS.value) {
        inNS.value = '११४६';
        if (typeof updateDoc === 'function') updateDoc();
    }
}

// ── Auto-fill Date on Page Load ─────────────────────
function initializeAutomaticDate() {
    try {
        let nepaliBSDateStr = '२०८३/०३/२६';
        const converter = window["@sbmdkl/nepali-date-converter"];
        if (converter && typeof converter.adToBs === 'function') {
            const today = new Date();
            const yyyy = today.getFullYear();
            const mm = String(today.getMonth() + 1).padStart(2, '0');
            const dd = String(today.getDate()).padStart(2, '0');
            const bsDate = converter.adToBs(`${yyyy}-${mm}-${dd}`);
            if (typeof bsDate === 'string') {
                nepaliBSDateStr = toNepaliDigit(bsDate.replace(/-/g, '/'));
            }
        }
        const inMiti = document.getElementById('inMiti');
        if (inMiti && !inMiti.value) inMiti.value = nepaliBSDateStr;
        const inNS = document.getElementById('inNepalSamvat');
        if (inNS && !inNS.value) inNS.value = '११४६';
        updateDoc();
    } catch (e) { }
}

// ── Database & Modal Handlers ───────────────────────
async function toggleModal(show) {
    const modal = document.getElementById('abhilekhModal');
    if (!modal) return;
    modal.style.display = show ? 'flex' : 'none';
    if (show) {
        renderDatabaseTable();
        if (!dbHasLoaded && globalDatabase.length === 0) {
            try {
                await (window._firebaseAuthReady || Promise.resolve());
                const snap = await db.collection("nabalakRecords").get();
                const list = [];
                snap.forEach(doc => {
                    const data = doc.data();
                    if (!data.isDeleted) list.push({ id: doc.id, ...data });
                });
                list.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
                globalDatabase = list;
                window.globalDatabase = globalDatabase;
                dbHasLoaded = true;
                persistNabalakCache(globalDatabase);
                renderDatabaseTable();
            } catch (e) {
                dbHasLoaded = true;
                renderDatabaseTable();
            }
        }
    }
}
window.toggleModal = toggleModal;

function renderDatabaseTable() {
    const tbody = document.getElementById('dbTableBody');
    if (!tbody) return;
    tbody.innerHTML = '';

    if (!dbHasLoaded && globalDatabase.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding: 20px; color: #3182ce;">⏳ अभिलेख लोड हुँदैछ...</td></tr>`;
        return;
    }

    const query = (document.getElementById('searchField') ? document.getElementById('searchField').value.trim().toLowerCase() : '');
    const toNep = typeof toNepaliDigit === 'function' ? toNepaliDigit : (window.toNepaliDigit || (x => x));
    const toEng = typeof toEnglishDigit === 'function' ? toEnglishDigit : (window.toEnglishDigit || (x => x));
    const qNep = toNep(query);
    const qEng = toEng(query);

    const filtered = globalDatabase.filter(r => {
        if (r.isDeleted) return false;
        if (!query) return true;
        const target = `${r.nameFirstNP || ''} ${r.nameMidNP || ''} ${r.nameLastNP || ''} ${r.nameNP || ''} ${r.birthRegNo || ''} ${r.fatherNP || ''} ${r.fatherCit || ''} ${r.fatherCitNo || ''} ${r.motherCit || ''} ${r.motherCitNo || ''}`.toLowerCase();
        const tNep = toNep(target);
        const tEng = toEng(target);
        return target.includes(query) || tNep.includes(qNep) || tEng.includes(qEng);
    });

    if (filtered.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding: 20px; color: #718096;">कुनै अभिलेख फेला परेन ।</td></tr>`;
        return;
    }

    const esc = typeof window.escapeHtml === 'function' ? window.escapeHtml : (s => String(s ?? '').replace(/[&<>"'`]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' }[ch])));
    filtered.forEach((r, idx) => {
        const tr = document.createElement('tr');
        const fullName = [r.nameFirstNP, r.nameMidNP, r.nameLastNP].filter(Boolean).join(' ') || r.nameNP || '-';
        const father = r.fatherNP || '-';
        const safeId = esc(r.id);
        tr.innerHTML = `
            <td style="text-align:center;">${toNepaliDigit(idx + 1)}</td>
            <td style="font-weight:600; color:#2b6cb0;">${esc(fullName)}</td>
            <td>${esc(r.birthRegNo || '-')}</td>
            <td>${esc(father)}</td>
            <td style="text-align:center;">
                <button data-id="${safeId}" onclick="populateFormForEdit(this.dataset.id)" style="background:#3182ce; color:#fff; border:none; padding:5px 10px; border-radius:4px; cursor:pointer;">✏️ खोल्नुहोस्</button>
                <button data-id="${safeId}" onclick="deleteFromDB(this.dataset.id)" style="background:#e53e3e; color:#fff; border:none; padding:5px 10px; border-radius:4px; cursor:pointer; margin-left: 4px;">🗑️ हटाउनुहोस्</button>
            </td>
        `;
        tbody.appendChild(tr);
    });
}
window.renderDatabaseTable = renderDatabaseTable;

async function deleteFromDB(id) {
    if (!confirm("के तपाईं यो अभिलेख रद्दीटोकरी (Recycle Bin) मा सार्न चाहनुहुन्छ?")) return;
    try {
        const rec = globalDatabase.find(item => item.id === id) || {};
        const fullName = [rec.nameFirstNP, rec.nameMidNP, rec.nameLastNP].filter(Boolean).join(' ') || rec.nameNP || 'नाबालक अभिलेख';
        if (typeof window.softDeleteRecord === 'function') {
            await window.softDeleteRecord('nabalakRecords', id, { name: fullName, title: 'नाबालक परिचय पत्र सिफारिस' });
        } else {
            await db.collection("nabalakRecords").doc(id).delete();
        }
        globalDatabase = globalDatabase.filter(item => item.id !== id);
        window.globalDatabase = globalDatabase;
        persistNabalakCache(globalDatabase);
        renderDatabaseTable();
    } catch (e) {
        alert("डिलिट गर्न समस्या भयो ।");
    }
}
window.deleteFromDB = deleteFromDB;

function populateFormForEdit(recordId) {
    const r = globalDatabase.find(item => item.id === recordId);
    if (!r) return;

    if (window.NepalSambat && typeof window.NepalSambat.setCurrentRecord === 'function') {
        window.NepalSambat.setCurrentRecord(r);
    }

    document.getElementById('editRecordIndex').value = r.id || '';
    document.getElementById('formMainTitle').innerText = "🔄 सम्पादन मोड (नाबालक परिचय पत्र)";

    // Letterhead & Receiver Office
    if (r.ay) {
        document.querySelectorAll('input[name="ayRadio"]').forEach(el => {
            if (el.value === r.ay) el.checked = true;
        });
    }
    if (r.chalani !== undefined) document.getElementById('inChalani').value = r.chalani === '-' ? '' : r.chalani;
    if (r.miti !== undefined) document.getElementById('inMiti').value = r.miti;
    if (r.ns !== undefined) document.getElementById('inNepalSamvat').value = r.ns;
    if (r.receiverOffice && document.getElementById('inReceiverOffice')) {
        document.getElementById('inReceiverOffice').value = r.receiverOffice;
    }
    if (r.customReceiver !== undefined && document.getElementById('inCustomReceiver')) {
        document.getElementById('inCustomReceiver').value = r.customReceiver;
    }

    if (r.idType) document.getElementById('inIdType').value = r.idType;
    if (r.birthRegNo !== undefined) document.getElementById('inBirthRegNo').value = r.birthRegNo;
    if (r.dobBS !== undefined) document.getElementById('inDOB_BS').value = r.dobBS;
    if (r.dobAD !== undefined) document.getElementById('inDOB_AD').value = r.dobAD;

    document.getElementById('inNameFirstNP').value = r.nameFirstNP || '';
    document.getElementById('inNameMidNP').value = r.nameMidNP || '';
    document.getElementById('inNameLastNP').value = r.nameLastNP || '';
    document.getElementById('inNameFirstEN').value = r.nameFirstEN || '';
    document.getElementById('inNameMidEN').value = r.nameMidEN || '';
    document.getElementById('inNameLastEN').value = r.nameLastEN || '';

    if (r.gender) document.getElementById('inGender').value = r.gender;
    if (r.religion !== undefined) document.getElementById('inReligion').value = r.religion;
    document.getElementById('inCaste').value = r.caste || '';
    document.getElementById('inContactNo').value = r.contactNo || '';

    // Restore Birth & Permanent Address
    if (document.getElementById('inBirthDistrict')) document.getElementById('inBirthDistrict').value = r.birthDistrict || '';
    if (document.getElementById('inBirthRM')) document.getElementById('inBirthRM').value = r.birthRM || '';
    if (document.getElementById('inBirthWard')) document.getElementById('inBirthWard').value = r.birthWard || '';
    if (document.getElementById('inBirthPlaceEN')) document.getElementById('inBirthPlaceEN').value = r.birthPlaceEN || '';

    if (document.getElementById('inPermProvince')) document.getElementById('inPermProvince').value = r.permProvince || '';
    if (document.getElementById('inPermDistrict')) document.getElementById('inPermDistrict').value = r.permDistrict || '';
    if (document.getElementById('inPermRM')) document.getElementById('inPermRM').value = r.permRM || '';
    if (r.permWard && document.getElementById('inPermWard')) document.getElementById('inPermWard').value = r.permWard;
    if (document.getElementById('inPermToleNP')) document.getElementById('inPermToleNP').value = r.permToleNP || '';
    if (document.getElementById('inPermToleEN')) document.getElementById('inPermToleEN').value = r.permToleEN || '';

    // Safely handle legacy photoData without crashing when sidebar upload widget is absent
    const previewCont = document.getElementById('photoPreviewContainer');
    const removeBtn = document.getElementById('btnRemovePhoto');
    const printPhotoBox = document.getElementById('lblPhotoBox');
    const safeSavedPhoto = (r.photoData && window.SifarishSecurity && typeof window.SifarishSecurity.sanitizeSafeUrl === 'function')
        ? window.SifarishSecurity.sanitizeSafeUrl(r.photoData, { allowDataImage: true })
        : '';
    if (safeSavedPhoto) {
        currentUploadedPhotoData = safeSavedPhoto;
        if (previewCont) {
            previewCont.innerHTML = '';
            const img = document.createElement('img');
            img.src = safeSavedPhoto;
            img.alt = 'Uploaded Photo';
            previewCont.appendChild(img);
        }
        if (removeBtn) removeBtn.style.display = 'inline-block';
        if (printPhotoBox) {
            printPhotoBox.innerHTML = '';
            const pImg = document.createElement('img');
            pImg.src = safeSavedPhoto;
            pImg.alt = 'Photo';
            pImg.style.cssText = 'max-width:100%; max-height:100%; object-fit:cover;';
            printPhotoBox.appendChild(pImg);
        }
    } else {
        currentUploadedPhotoData = null;
        if (printPhotoBox) printPhotoBox.innerHTML = 'निवेदकको दुवै कान देखिने पासपोर्ट साइजको फोटो';
    }

    document.getElementById('inFatherNameNP').value = r.fatherNP || '';
    document.getElementById('inFatherCitNo').value = r.fatherCit || '';
    if (r.fatherCitType !== undefined && document.getElementById('inFatherCitType')) document.getElementById('inFatherCitType').value = r.fatherCitType;
    if (document.getElementById('inFatherCitDist')) document.getElementById('inFatherCitDist').value = r.fatherCitDist || '';
    if (document.getElementById('inFatherAddress')) document.getElementById('inFatherAddress').value = r.fatherAddress || '';
    document.getElementById('inFatherNidNo').value = r.fatherNid || '';

    document.getElementById('inMotherNameNP').value = r.motherNP || '';
    document.getElementById('inMotherCitNo').value = r.motherCit || '';
    if (r.motherCitType !== undefined && document.getElementById('inMotherCitType')) document.getElementById('inMotherCitType').value = r.motherCitType;
    if (document.getElementById('inMotherCitDist')) document.getElementById('inMotherCitDist').value = r.motherCitDist || '';
    if (document.getElementById('inMotherAddress')) document.getElementById('inMotherAddress').value = r.motherAddress || '';
    document.getElementById('inMotherNidNo').value = r.motherNid || '';

    // Guardian Details
    if (r.guardSelect) {
        autoFillGuardian(r.guardSelect);
    } else {
        autoFillGuardian('father');
    }
    if (document.getElementById('inGuardianRelation')) document.getElementById('inGuardianRelation').value = r.guardianRelation || '';
    if (document.getElementById('inGuardianName')) document.getElementById('inGuardianName').value = r.guardianName || '';
    if (document.getElementById('inGuardianAddress')) document.getElementById('inGuardianAddress').value = r.guardianAddress || '';
    if (document.getElementById('inGuardianCitNo')) document.getElementById('inGuardianCitNo').value = r.guardianCit || '';
    if (r.guardianCitType !== undefined && document.getElementById('inGuardianCitType')) document.getElementById('inGuardianCitType').value = r.guardianCitType;
    if (document.getElementById('inGuardianCitDist')) document.getElementById('inGuardianCitDist').value = r.guardianCitDist || '';
    if (document.getElementById('inGuardianNidNo')) document.getElementById('inGuardianNidNo').value = r.guardianNid || '';

    if (document.getElementById('inGrandfatherName')) document.getElementById('inGrandfatherName').value = r.grandfatherNP || '';
    if (document.getElementById('inGrandfatherNidNo')) document.getElementById('inGrandfatherNidNo').value = r.grandfatherNid || '';
    if (document.getElementById('inGrandmotherName')) document.getElementById('inGrandmotherName').value = r.grandmotherNP || '';
    if (document.getElementById('inGrandmotherNidNo')) document.getElementById('inGrandmotherNidNo').value = r.grandmotherNid || '';

    if (r.signAuth && document.getElementById('inSignAuthority')) {
        document.getElementById('inSignAuthority').value = r.signAuth;
    }
    if (r.customSignName !== undefined && document.getElementById('inCustomSignName')) {
        document.getElementById('inCustomSignName').value = r.customSignName;
    }
    if (r.customSignTitle !== undefined && document.getElementById('inCustomSignTitle')) {
        document.getElementById('inCustomSignTitle').value = r.customSignTitle;
    }
    if (r.sigMargin !== undefined && document.getElementById('inSigMargin')) {
        document.getElementById('inSigMargin').value = r.sigMargin;
        adjustSignaturePosition(r.sigMargin);
    }

    toggleModal(false);
    updateDoc();
}
window.populateFormForEdit = populateFormForEdit;
window.editFromDB = populateFormForEdit;

// ── Print & Save to Firestore ───────────────────────
async function printAndSaveSystem() {
    const firstNP = document.getElementById('inNameFirstNP').value.trim();
    if (!firstNP) {
        alert("कृपया निवेदक (नाबालक) को पहिलो नाम अनिवार्य लेख्नुहोस् ।");
        return;
    }

    const fatherNP = document.getElementById('inFatherNameNP').value.trim();
    const motherNP = document.getElementById('inMotherNameNP').value.trim();
    const birthReg = document.getElementById('inBirthRegNo').value.trim();
    const dobBS = document.getElementById('inDOB_BS').value.trim();

    const birthDist = document.getElementById('inBirthDistrict').value.trim();
    const birthRM = document.getElementById('inBirthRM').value.trim();
    const birthWard = document.getElementById('inBirthWard').value.trim();

    const permDist = document.getElementById('inPermDistrict').value.trim();
    const permRM = document.getElementById('inPermRM').value.trim();
    const permWard = document.getElementById('inPermWard').value;

    let missingFields = [];
    if (!fatherNP && !motherNP) {
        missingFields.push("बुबा वा आमाको नाम");
    }
    if (!birthReg) {
        missingFields.push("जन्म दर्ता नम्बर");
    }
    if (!dobBS) {
        missingFields.push("जन्म मिति");
    }
    if (!birthDist || !birthRM || !birthWard) {
        missingFields.push("जन्मस्थान");
    }
    if (!permDist || !permRM || !permWard) {
        missingFields.push("स्थायी बसोबास");
    }

    if (missingFields.length > 0) {
        alert("तपाईंले निम्न विवरणहरू हाल्न बिर्सिनुभयो, कृपया विवरणहरू थप्नुहोस्:\n- " + missingFields.join("\n- "));
        return;
    }

    const recordId = document.getElementById('editRecordIndex').value;
    const guardRadio = document.querySelector('input[name="guardSelect"]:checked');

    const obj = {
        ay: getSelectedAY(),
        chalani: document.getElementById('inChalani').value.trim() || '-',
        miti: document.getElementById('inMiti').value.trim() || '-',
        ns: document.getElementById('inNepalSamvat').value.trim() || '-',
        idType: document.getElementById('inIdType').value,
        birthRegNo: document.getElementById('inBirthRegNo').value.trim() || '',
        dobBS: document.getElementById('inDOB_BS').value.trim() || '',
        dobAD: document.getElementById('inDOB_AD').value.trim() || '',
        nameFirstNP: document.getElementById('inNameFirstNP').value.trim() || '',
        nameMidNP: document.getElementById('inNameMidNP').value.trim() || '',
        nameLastNP: document.getElementById('inNameLastNP').value.trim() || '',
        nameFirstEN: document.getElementById('inNameFirstEN').value.trim() || '',
        nameMidEN: document.getElementById('inNameMidEN').value.trim() || '',
        nameLastEN: document.getElementById('inNameLastEN').value.trim() || '',
        gender: document.getElementById('inGender').value,
        religion: document.getElementById('inReligion').value,
        caste: document.getElementById('inCaste').value.trim() || '',
        contactNo: document.getElementById('inContactNo').value.trim() || '',
        photoData: currentUploadedPhotoData || null,
        birthDistrict: birthDist,
        birthRM: birthRM,
        birthWard: birthWard,
        birthPlaceEN: document.getElementById('inBirthPlaceEN') ? document.getElementById('inBirthPlaceEN').value.trim() : '',
        permProvince: document.getElementById('inPermProvince').value.trim() || '',
        permDistrict: permDist,
        permRM: permRM,
        permWard: permWard,
        permToleNP: document.getElementById('inPermToleNP').value.trim() || '',
        permToleEN: document.getElementById('inPermToleEN') ? document.getElementById('inPermToleEN').value.trim() : '',
        fatherNP: document.getElementById('inFatherNameNP').value.trim() || '',
        fatherAddress: document.getElementById('inFatherAddress') ? document.getElementById('inFatherAddress').value.trim() : '',
        fatherCit: document.getElementById('inFatherCitNo').value.trim() || '',
        fatherCitType: document.getElementById('inFatherCitType') ? document.getElementById('inFatherCitType').value : '',
        fatherCitDist: document.getElementById('inFatherCitDist') ? document.getElementById('inFatherCitDist').value.trim() : '',
        fatherNid: (document.getElementById('inFatherNidNo') ? document.getElementById('inFatherNidNo').value.trim() : ''),
        motherNP: document.getElementById('inMotherNameNP').value.trim() || '',
        motherAddress: document.getElementById('inMotherAddress') ? document.getElementById('inMotherAddress').value.trim() : '',
        motherCit: document.getElementById('inMotherCitNo').value.trim() || '',
        motherCitType: document.getElementById('inMotherCitType') ? document.getElementById('inMotherCitType').value : '',
        motherCitDist: document.getElementById('inMotherCitDist') ? document.getElementById('inMotherCitDist').value.trim() : '',
        motherNid: (document.getElementById('inMotherNidNo') ? document.getElementById('inMotherNidNo').value.trim() : ''),
        guardSelect: guardRadio ? guardRadio.value : 'father',
        guardianRelation: (document.getElementById('inGuardianRelation') ? document.getElementById('inGuardianRelation').value.trim() : ''),
        guardianName: (document.getElementById('inGuardianName') ? document.getElementById('inGuardianName').value.trim() : ''),
        guardianAddress: (document.getElementById('inGuardianAddress') ? document.getElementById('inGuardianAddress').value.trim() : ''),
        guardianCit: (document.getElementById('inGuardianCitNo') ? document.getElementById('inGuardianCitNo').value.trim() : ''),
        guardianCitType: (document.getElementById('inGuardianCitType') ? document.getElementById('inGuardianCitType').value : ''),
        guardianCitDist: (document.getElementById('inGuardianCitDist') ? document.getElementById('inGuardianCitDist').value.trim() : ''),
        guardianNid: (document.getElementById('inGuardianNidNo') ? document.getElementById('inGuardianNidNo').value.trim() : ''),
        grandfatherNP: document.getElementById('inGrandfatherName') ? document.getElementById('inGrandfatherName').value.trim() : '',
        grandfatherNid: (document.getElementById('inGrandfatherNidNo') ? document.getElementById('inGrandfatherNidNo').value.trim() : ''),
        grandmotherNP: (document.getElementById('inGrandmotherName') ? document.getElementById('inGrandmotherName').value.trim() : ''),
        grandmotherNid: (document.getElementById('inGrandmotherNidNo') ? document.getElementById('inGrandmotherNidNo').value.trim() : ''),
        receiverOffice: document.getElementById('inReceiverOffice') ? document.getElementById('inReceiverOffice').value : '',
        customReceiver: document.getElementById('inCustomReceiver') ? document.getElementById('inCustomReceiver').value.trim() : '',
        signAuth: document.getElementById('inSignAuthority').value,
        customSignName: document.getElementById('inCustomSignName') ? document.getElementById('inCustomSignName').value.trim() : '',
        customSignTitle: document.getElementById('inCustomSignTitle') ? document.getElementById('inCustomSignTitle').value.trim() : '',
        sigMargin: document.getElementById('inSigMargin').value,
        applicantName:       [document.getElementById('inNameFirstNP').value.trim(), document.getElementById('inNameMidNP').value.trim(), document.getElementById('inNameLastNP').value.trim()].filter(Boolean).join(' '),
        createdBy:           localStorage.getItem('sifarish_user') || 'wada1',
        createdWard:         localStorage.getItem('sifarish_ward') || '1',
        ward_id:             parseInt(localStorage.getItem('sifarish_ward') || '1', 10) || 1,
        municipality_id:     'gauradaha',
        hasNepalSambatTithi: true,
        nsFeatureVersion:    1,
        nsRolloutCommit:     (window.NepalSambat && window.NepalSambat.CONFIG) ? window.NepalSambat.CONFIG.rolloutCommit : 'd2ba29cef12ba2cfdd7cb211861af69f57880811',
        timestamp:           Date.now()
    };

    const btn = document.querySelector('.btn-print');
    const originalText = btn ? btn.innerHTML : '';
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = "⏳ सुरक्षित हुँदैछ...";
    }

    try {
        if (recordId !== "") {
            await db.collection("nabalakRecords").doc(recordId).update(obj);
        } else {
            const docRef = await db.collection("nabalakRecords").add(obj);
            document.getElementById('editRecordIndex').value = docRef.id;
            document.getElementById('formMainTitle').innerText = "🔄 सम्पादन मोड (नाबालक परिचय पत्र)";
        }
        window.print();
    } catch (e) {
        alert("क्लाउडमा डाटा सुरक्षित गर्दा समस्या भयो! तर प्रिन्ट सुरु गरिँदैछ ।");
        window.print();
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = originalText;
        }
    }
}
window.printAndSaveSystem = printAndSaveSystem;

// ── Core Birth Certificate HTML Parser ─────────────────────────
function parseBirthCertificateDOM(doc) {
    if (!doc) return;

    function clean(str) {
        if (!str) return "";
        return str.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
    }

    function getCleanNodeText(node) {
        if (!node) return '';
        if (node.nodeType === 3) return node.nodeValue || '';
        if (node.nodeType !== 1) return '';
        const tag = node.tagName;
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
        return clean(row.innerText || getCleanNodeText(row));
    }

    function extractCellText(cell) {
        if (!cell) return '';
        return clean((cell.innerText || getCleanNodeText(cell)).replace(/\s*\|\s*/g, ' '));
    }

    function isCorruptedOrInvalid(str) {
        if (!str) return true;
        let cleanStr = str.replace(/[\uFFFD?\s,.\-–:()\/]+/g, '').trim();
        return cleanStr.length === 0;
    }
    function isOnlyQuestionMarks(str) {
        return isCorruptedOrInvalid(str);
    }

    function hasValidNepali(str) {
        if (!str) return false;
        let nepaliLetters = str.match(/[\u0900-\u097F]/g);
        let corruptedLetters = str.match(/[\uFFFD?]/g);
        if (!nepaliLetters) return false;
        if (corruptedLetters && corruptedLetters.length > nepaliLetters.length) return false;
        return true;
    }

    const stopKeywords = [
        "Full Name", "पूरा नाम", "नाम (नेपालीमा)", "नाम (नेपाली)", "नाम (अंग्रेजीमा)", "जन्म मिति", "Date of Birth",
        "लिङ्ग", "Sex", "जन्म स्थान", "Birth Place", "स्थायी ठेगाना", "ठेगाना", "Permanent Address",
        "बाजेको पूरा नाम", "बाजेको नाम", "हजुरबुवाको पूरा नाम", "हजुरबुवाको नाम", "Full Name of Grandfather",
        "बाबुको विवरण", "बाबुको पूरा नाम", "बाबुको नाम", "बाबुको नागरिकता", "Father's Details", "Father's Name",
        "आमाको विवरण", "आमाको पूरा नाम", "आमाको नाम", "आमाको नागरिकता", "Mother's Details", "Mother's Name",
        "सूचकको विवरण", "सूचकको नाम", "सूचकको", "सूचना दिने", "Informant's Details", "Applicant's Details",
        "नागरिकता प्रमाणपत्र नं", "नागरिकता नं", "राष्ट्रिय परिचय नं", "राष्ट्रिय परिचयपत्र नं", "दर्ता नम्बर", "Registration No",
        "हजुरबुवा", "बाजेको", "बाबुको", "आमाको", "शिशुको"
    ];

    function cleanTrailingLabels(val, currentLabels) {
        if (!val) return "";
        let trimmed = val.replace(/^[:\s\-–]+/, '').trim();
        let lines = trimmed.split(/[\r\n]+/);
        let firstLine = lines[0].trim();
        
        let minIdx = firstLine.length;
        for (let kw of stopKeywords) {
            if (currentLabels && currentLabels.some(l => l.includes(kw) || kw.includes(l))) continue;
            let idx = firstLine.indexOf(kw);
            if (idx > 0 && idx < minIdx) {
                minIdx = idx;
            }
        }
        return firstLine.substring(0, minIdx).replace(/^[:\s\-–]+|[:\s\-–]+$/g, '').trim();
    }

    function findValueByLabels(labelList) {
        // 1. First inspect strong, b, span, label, th, td elements
        const labelNodes = doc.querySelectorAll('strong, b, span, label, th, td, dt, dd, p');
        for (let el of labelNodes) {
            if (el.children.length > 3) continue;

            let t = clean(el.innerText || el.textContent || '');
            for (let lbl of labelList) {
                if (t.includes(lbl)) {
                    // Check next sibling in DOM (e.g. text node or adjacent span)
                    if (el.nextSibling && el.nextSibling.textContent) {
                        let sibTxt = clean(el.nextSibling.textContent);
                        if (sibTxt && sibTxt.length > 0 && !labelList.some(l => sibTxt.startsWith(l))) {
                            let res = cleanTrailingLabels(sibTxt, labelList);
                            if (res && !isOnlyQuestionMarks(res)) return res;
                        }
                    }

                    // Check if value is in the same element
                    let idx = t.indexOf(lbl);
                    let after = t.substring(idx + lbl.length).replace(/^[:\s\-–]+/, '').trim();
                    if (after && after.length > 0 && after !== lbl) {
                        let res = cleanTrailingLabels(after, labelList);
                        if (res && !isOnlyQuestionMarks(res)) return res;
                    }

                    // If inside td/th, check next td/th
                    let td = el.closest('td, th');
                    if (td && td.nextElementSibling) {
                        let nextVal = clean(td.nextElementSibling.innerText || td.nextElementSibling.textContent || '');
                        if (nextVal && !labelList.some(l => nextVal.startsWith(l))) {
                            let res = cleanTrailingLabels(nextVal, labelList);
                            if (res && !isOnlyQuestionMarks(res)) return res;
                        }
                    }

                    // Check parent element if parent is a paragraph or small block
                    let p = el.parentElement;
                    if (p && p.tagName !== 'BODY' && p.tagName !== 'HTML' && p.children.length <= 4) {
                        let pText = clean(p.innerText || p.textContent || '');
                        let pIdx = pText.indexOf(lbl);
                        if (pIdx !== -1) {
                            let pAfter = pText.substring(pIdx + lbl.length).replace(/^[:\s\-–]+/, '').trim();
                            if (pAfter && pAfter.length > 0) {
                                let res = cleanTrailingLabels(pAfter, labelList);
                                if (res && !isOnlyQuestionMarks(res)) return res;
                            }
                        }
                    }
                }
            }
        }

        // 2. Line by line search on body text (preserve cell boundaries on detached DOMParser nodes)
        const rawBody = doc.body ? (doc.body.innerText || getCleanNodeText(doc.body)) : '';
        const bodyLines = rawBody.split(/[\r\n]+/);
        for (let line of bodyLines) {
            let cl = clean(line);
            for (let lbl of labelList) {
                if (cl.includes(lbl)) {
                    let idx = cl.indexOf(lbl);
                    let after = cl.substring(idx + lbl.length).replace(/^[:\s\-–]+/, '').trim();
                    if (after) {
                        let res = cleanTrailingLabels(after, labelList);
                        if (res && !isOnlyQuestionMarks(res)) return res;
                    }
                }
            }
        }

        return "";
    }

    let childData = { nameNP: "", nameEN: "", dobBS: "", dobAD: "", gender: "", regNo: "", nin: "", birthPlaceNP: "", birthPlaceEN: "", permAddrNP: "", permAddrEN: "" };
    let gfData = { nameNP: "", nameEN: "", cit: "", nid: "" };
    let fatherData = { nameNP: "", nameEN: "", cit: "", citType: "वंशज", citDist: "", nid: "", addr: "" };
    let motherData = { nameNP: "", nameEN: "", cit: "", citType: "वंशज", citDist: "", nid: "", addr: "" };
    let informantData = { nameNP: "", nameEN: "", rel: "", cit: "", addr: "" };

    // ── Table Traversal Strategy ─────────────────────────────
    const tables = doc.querySelectorAll('table');
    for (let tbl of tables) {
        const rows = tbl.querySelectorAll('tr');
        if (rows.length === 0) continue;

        // Check if table has side-by-side Father and Mother columns in the SAME row
        let multiColFound = false;
        let fatherCol = -1;
        let motherCol = -1;
        let headerRowIdx = -1;

        for (let rIdx = 0; rIdx < rows.length; rIdx++) {
            const cells = rows[rIdx].querySelectorAll('th, td');
            let rowFatherCol = -1;
            let rowMotherCol = -1;
            for (let cIdx = 0; cIdx < cells.length; cIdx++) {
                let cellTxt = extractCellText(cells[cIdx]);
                let hasFather = (cellTxt.includes("बाबुको") || cellTxt.toLowerCase().includes("father")) && !cellTxt.includes("हजुरबाबु");
                let hasMother = cellTxt.includes("आमाको") || cellTxt.toLowerCase().includes("mother");
                if (hasFather && !hasMother) rowFatherCol = cIdx;
                if (hasMother && !hasFather) rowMotherCol = cIdx;
            }
            if (rowFatherCol !== -1 && rowMotherCol !== -1 && rowFatherCol !== rowMotherCol) {
                fatherCol = rowFatherCol;
                motherCol = rowMotherCol;
                headerRowIdx = rIdx;
                multiColFound = true;
                break;
            }
        }

        if (multiColFound && headerRowIdx !== -1) {
            // Process side-by-side columns
            for (let rIdx = headerRowIdx + 1; rIdx < rows.length; rIdx++) {
                const cells = rows[rIdx].querySelectorAll('th, td');
                if (cells.length === 0) continue;
                let rowLabel = extractRowText(rows[rIdx]);

                let fCellTxt = (fatherCol < cells.length) ? extractCellText(cells[fatherCol]) : '';
                let mCellTxt = (motherCol < cells.length) ? extractCellText(cells[motherCol]) : '';

                function extractMultiCellVal(txt) {
                    return txt.replace(/^(?:पूरा नाम|नाम|Full Name|ठेगाना|स्थायी ठेगाना|नागरिकता प्रमाणपत्र नं\.?|नागरिकता नं\.?|जारी मिति|जारी जिल्ला|राष्ट्रिय परिचय नं\.?|Passport No\.?|Citizenship No\.?)[:\s\-–]+/i, '').trim();
                }

                if (rowLabel.includes("पूरा नाम") || rowLabel.includes("नाम (नेपाली") || rowLabel.includes("नाम:")) {
                    let fVal = extractMultiCellVal(fCellTxt);
                    let mVal = extractMultiCellVal(mCellTxt);
                    if (!fatherData.nameNP && hasValidNepali(fVal)) fatherData.nameNP = fVal;
                    else if (!fatherData.nameNP && !isOnlyQuestionMarks(fVal)) fatherData.nameNP = fVal;
                    if (!motherData.nameNP && hasValidNepali(mVal)) motherData.nameNP = mVal;
                    else if (!motherData.nameNP && !isOnlyQuestionMarks(mVal)) motherData.nameNP = mVal;
                } else if (rowLabel.includes("Full Name")) {
                    let fVal = extractMultiCellVal(fCellTxt);
                    let mVal = extractMultiCellVal(mCellTxt);
                    if (!fatherData.nameEN && !isOnlyQuestionMarks(fVal)) fatherData.nameEN = fVal;
                    if (!motherData.nameEN && !isOnlyQuestionMarks(mVal)) motherData.nameEN = mVal;
                } else if (rowLabel.includes("नागरिकता") || rowLabel.includes("Citizenship") || rowLabel.includes("Passport") || rowLabel.includes("NIN")) {
                    if (!fatherData.cit && fCellTxt) {
                        let c = extractMultiCellVal(fCellTxt).split(/\s|\(/)[0];
                        if (c) fatherData.cit = c;
                    }
                    if (!motherData.cit && mCellTxt) {
                        let c = extractMultiCellVal(mCellTxt).split(/\s|\(/)[0];
                        if (c) motherData.cit = c;
                    }
                } else if (rowLabel.includes("ठेगाना") || rowLabel.includes("Address")) {
                    if (!fatherData.addr && fCellTxt) fatherData.addr = extractMultiCellVal(fCellTxt);
                    if (!motherData.addr && mCellTxt) motherData.addr = extractMultiCellVal(mCellTxt);
                } else if (rowLabel.includes("जारी जिल्ला") || rowLabel.includes("District")) {
                    if (!fatherData.citDist && fCellTxt) fatherData.citDist = extractMultiCellVal(fCellTxt);
                    if (!motherData.citDist && mCellTxt) motherData.citDist = extractMultiCellVal(mCellTxt);
                } else if (rowLabel.includes("राष्ट्रिय परिचय") || rowLabel.includes("National ID") || rowLabel.includes("NIN")) {
                    if (!fatherData.nid && fCellTxt) fatherData.nid = extractMultiCellVal(fCellTxt);
                    if (!motherData.nid && mCellTxt) motherData.nid = extractMultiCellVal(mCellTxt);
                }
            }
        } else {
            // Process Sequential Section Rows (like VERSP-MIS with rowspan)
            let activeSection = 'child';
            for (let rIdx = 0; rIdx < rows.length; rIdx++) {
                const row = rows[rIdx];
                const rowTxt = extractRowText(row);
                if (!rowTxt) continue;

                // Detect Section Change
                const cells = row.querySelectorAll('th, td');
                for (let cell of cells) {
                    let cTxt = extractCellText(cell);
                    let isSectionHeaderCell = cell.hasAttribute('rowspan') || cell.tagName === 'TH' || cell.querySelector('strong, b') || cTxt.length < 50;
                    if (isSectionHeaderCell) {
                        if ((cTxt.includes("बाबुको विवरण") || cTxt.includes("Father's Details") || cTxt.includes("(Father's Details)")) && !cTxt.includes("हजुरबाबु")) {
                            activeSection = 'father';
                        } else if (cTxt.includes("आमाको विवरण") || cTxt.includes("Mother's Details") || cTxt.includes("(Mother's Details)")) {
                            activeSection = 'mother';
                        } else if (cTxt.includes("सूचकको विवरण") || cTxt.includes("Informant's Details") || cTxt.includes("(Informant's Details)") || cTxt.includes("Applicant's Details")) {
                            activeSection = 'informant';
                        } else if (cTxt.includes("बाजेको पूरा नाम") || cTxt.includes("हजुरबुवा") || cTxt.includes("Full Name of Grandfather")) {
                            activeSection = 'grandfather';
                        }
                    }
                }

                // Extract fields based on activeSection
                if (activeSection === 'father') {
                    if (rowTxt.includes("पूरा नाम:") || rowTxt.includes("पूरा नाम :") || rowTxt.includes("नाम (नेपालीमा):") || rowTxt.includes("नाम (नेपाली):")) {
                        let val = rowTxt.split(/[:\-–]+/).slice(1).join(':').trim();
                        if (val && !isOnlyQuestionMarks(val) && !fatherData.nameNP) {
                            fatherData.nameNP = cleanTrailingLabels(val, ["पूरा नाम", "नाम"]);
                        }
                    } else if (rowTxt.includes("Full Name :") || rowTxt.includes("Full Name:") || rowTxt.includes("Full Name")) {
                        let val = rowTxt.split(/[:\-–]+/).slice(1).join(':').trim();
                        if (val && !isOnlyQuestionMarks(val) && !fatherData.nameEN) {
                            fatherData.nameEN = cleanTrailingLabels(val, ["Full Name"]);
                        }
                    } else if (rowTxt.includes("नागरिकता") || rowTxt.includes("Citizenship") || rowTxt.includes("NIN") || rowTxt.includes("Passport")) {
                        let numMatch = rowTxt.match(/\(([0-9]+)\)/) || rowTxt.match(/[:\-–]\s*([०-९0-9\/-]+)/);
                        if (numMatch && numMatch[1] && !fatherData.cit) {
                            fatherData.cit = numMatch[1].trim();
                        } else if (!fatherData.cit) {
                            let val = rowTxt.split(/[:\-–]+/).pop().trim().split(/\s|\(/)[0];
                            if (val && /[०-९0-9]/.test(val)) fatherData.cit = val;
                        }
                    } else if (rowTxt.includes("जारी जिल्ला") || rowTxt.includes("District")) {
                        let val = rowTxt.split(/[:\-–]+/).pop().trim();
                        if (val && !fatherData.citDist) fatherData.citDist = val;
                    } else if (rowTxt.includes("ठेगाना") || rowTxt.includes("Address")) {
                        let val = rowTxt.split(/[:\-–]+/).slice(1).join(':').trim();
                        if (val && !fatherData.addr) fatherData.addr = val;
                    }
                } else if (activeSection === 'mother') {
                    if (rowTxt.includes("पूरा नाम:") || rowTxt.includes("पूरा नाम :") || rowTxt.includes("नाम (नेपालीमा):") || rowTxt.includes("नाम (नेपाली):")) {
                        let val = rowTxt.split(/[:\-–]+/).slice(1).join(':').trim();
                        if (val && !isOnlyQuestionMarks(val) && !motherData.nameNP) {
                            motherData.nameNP = cleanTrailingLabels(val, ["पूरा नाम", "नाम"]);
                        }
                    } else if (rowTxt.includes("Full Name :") || rowTxt.includes("Full Name:") || rowTxt.includes("Full Name")) {
                        let val = rowTxt.split(/[:\-–]+/).slice(1).join(':').trim();
                        if (val && !isOnlyQuestionMarks(val) && !motherData.nameEN) {
                            motherData.nameEN = cleanTrailingLabels(val, ["Full Name"]);
                        }
                    } else if (rowTxt.includes("नागरिकता") || rowTxt.includes("Citizenship") || rowTxt.includes("NIN") || rowTxt.includes("Passport")) {
                        let numMatch = rowTxt.match(/\(([0-9]+)\)/) || rowTxt.match(/[:\-–]\s*([०-९0-9\/-]+)/);
                        if (numMatch && numMatch[1] && !motherData.cit) {
                            motherData.cit = numMatch[1].trim();
                        } else if (!motherData.cit) {
                            let val = rowTxt.split(/[:\-–]+/).pop().trim().split(/\s|\(/)[0];
                            if (val && /[०-९0-9]/.test(val)) motherData.cit = val;
                        }
                    } else if (rowTxt.includes("जारी जिल्ला") || rowTxt.includes("District")) {
                        let val = rowTxt.split(/[:\-–]+/).pop().trim();
                        if (val && !motherData.citDist) motherData.citDist = val;
                    } else if (rowTxt.includes("ठेगाना") || rowTxt.includes("Address")) {
                        let val = rowTxt.split(/[:\-–]+/).slice(1).join(':').trim();
                        if (val && !motherData.addr) motherData.addr = val;
                    }
                } else if (activeSection === 'informant') {
                    if (rowTxt.includes("पूरा नाम:") || rowTxt.includes("पूरा नाम :") || rowTxt.includes("नाम:")) {
                        let val = rowTxt.split(/[:\-–]+/).slice(1).join(':').trim();
                        if (val && !isOnlyQuestionMarks(val) && !informantData.nameNP) {
                            informantData.nameNP = cleanTrailingLabels(val, ["पूरा नाम", "नाम"]);
                        }
                    } else if (rowTxt.includes("Full Name :") || rowTxt.includes("Full Name:") || rowTxt.includes("Full Name")) {
                        let val = rowTxt.split(/[:\-–]+/).slice(1).join(':').trim();
                        if (val && !isOnlyQuestionMarks(val) && !informantData.nameEN) {
                            informantData.nameEN = cleanTrailingLabels(val, ["Full Name"]);
                        }
                    } else if (rowTxt.includes("नाता:") || rowTxt.includes("नाता :") || rowTxt.includes("Relation")) {
                        let val = rowTxt.split(/[:\-–]+/).pop().trim();
                        if (val && !informantData.rel) informantData.rel = val;
                    } else if (rowTxt.includes("नागरिकता") || rowTxt.includes("Citizenship") || rowTxt.includes("ID") || rowTxt.includes("NIN")) {
                        let numMatch = rowTxt.match(/\(([0-9]+)\)/) || rowTxt.match(/[:\-–]\s*([०-९0-9\/-]+)/);
                        if (numMatch && numMatch[1] && !informantData.cit) {
                            informantData.cit = numMatch[1].trim();
                        } else if (!informantData.cit) {
                            let val = rowTxt.split(/[:\-–]+/).pop().trim().split(/\s|\(/)[0];
                            if (val && /[०-९0-9]/.test(val)) informantData.cit = val;
                        }
                    }
                } else if (activeSection === 'grandfather') {
                    if (rowTxt.includes("बाजेको पूरा नाम:") || rowTxt.includes("हजुरबुवाको नाम:") || rowTxt.includes("पूरा नाम:")) {
                        let val = rowTxt.split(/[:\-–]+/).slice(1).join(':').trim();
                        if (val && !isOnlyQuestionMarks(val) && !gfData.nameNP) {
                            gfData.nameNP = cleanTrailingLabels(val, ["बाजेको पूरा नाम", "पूरा नाम"]);
                        }
                    } else if (rowTxt.includes("Full Name of Grandfather:") || (rowTxt.includes("Full Name:") && activeSection === 'grandfather')) {
                        let val = rowTxt.split(/[:\-–]+/).slice(1).join(':').trim();
                        if (val && !isOnlyQuestionMarks(val) && !gfData.nameEN) {
                            gfData.nameEN = cleanTrailingLabels(val, ["Full Name of Grandfather", "Full Name"]);
                        }
                    }
                } else if (activeSection === 'child') {
                    if ((rowTxt.includes("पूरा नाम :") || rowTxt.includes("पूरा नाम:") || rowTxt.includes("नाम (नेपालीमा):")) && !rowTxt.includes("बाजेको") && !rowTxt.includes("बाबुको") && !rowTxt.includes("आमाको")) {
                        let val = rowTxt.split(/[:\-–]+/).slice(1).join(':').trim();
                        if (val && !isOnlyQuestionMarks(val) && !childData.nameNP) {
                            childData.nameNP = cleanTrailingLabels(val, ["पूरा नाम"]);
                        }
                    } else if ((rowTxt.includes("Full Name :") || rowTxt.includes("Full Name:") || rowTxt.includes("Full Name")) && !rowTxt.includes("Grandfather") && !rowTxt.includes("Father") && !rowTxt.includes("Mother")) {
                        let val = rowTxt.split(/[:\-–]+/).slice(1).join(':').trim();
                        if (val && !isOnlyQuestionMarks(val) && !childData.nameEN) {
                            childData.nameEN = cleanTrailingLabels(val, ["Full Name"]);
                        }
                    }
                }
            }
        }
    }

    // ── Dedicated Container Parser (for divs/fieldsets/sections) ──
    function parseContainerForPerson(keywordRegex) {
        const containers = doc.querySelectorAll('div, fieldset, section, .card, .box');
        for (let c of containers) {
            let h = c.querySelector('h1, h2, h3, h4, h5, h6, legend, strong, b');
            let hTxt = h ? clean(h.innerText || h.textContent || '') : '';
            if (keywordRegex.test(hTxt) && c.children.length <= 15) {
                let nameNP = "", nameEN = "", cit = "", citDist = "", nid = "", addr = "";
                let lines = (c.innerText || c.textContent || '').split(/[\r\n]+/);
                for (let l of lines) {
                    l = clean(l);
                    if ((l.includes("पूरा नाम") || l.includes("नाम (नेपाली")) && !nameNP) {
                        let v = l.split(/[:\-–]+/).slice(1).join(':').trim();
                        if (v && !isOnlyQuestionMarks(v)) nameNP = cleanTrailingLabels(v, ["पूरा नाम"]);
                    } else if (l.includes("Full Name") && !nameEN) {
                        let v = l.split(/[:\-–]+/).slice(1).join(':').trim();
                        if (v && !isOnlyQuestionMarks(v)) nameEN = cleanTrailingLabels(v, ["Full Name"]);
                    } else if (l.includes("नागरिकता") || l.includes("Citizenship") || l.includes("Passport") || l.includes("NIN")) {
                        let m = l.match(/\(([0-9]+)\)/) || l.match(/[:\-–]\s*([०-९0-9\/-]+)/);
                        if (m && m[1] && !cit) cit = m[1].trim();
                    } else if (l.includes("जारी जिल्ला")) {
                        let v = l.split(/[:\-–]+/).pop().trim();
                        if (v && !citDist) citDist = v;
                    } else if (l.includes("ठेगाना")) {
                        let v = l.split(/[:\-–]+/).slice(1).join(':').trim();
                        if (v && !addr) addr = v;
                    }
                }
                return { nameNP, nameEN, cit, citDist, nid, addr };
            }
        }
        return null;
    }

    if (!fatherData.nameNP && !fatherData.nameEN) {
        let fBox = parseContainerForPerson(/(?:बाबुको|Father)/i);
        if (fBox) {
            if (fBox.nameNP) fatherData.nameNP = fBox.nameNP;
            if (fBox.nameEN) fatherData.nameEN = fBox.nameEN;
            if (fBox.cit) fatherData.cit = fBox.cit;
            if (fBox.citDist) fatherData.citDist = fBox.citDist;
            if (fBox.addr) fatherData.addr = fBox.addr;
        }
    }

    if (!motherData.nameNP && !motherData.nameEN) {
        let mBox = parseContainerForPerson(/(?:आमाको|Mother)/i);
        if (mBox) {
            if (mBox.nameNP) motherData.nameNP = mBox.nameNP;
            if (mBox.nameEN) motherData.nameEN = mBox.nameEN;
            if (mBox.cit) motherData.cit = mBox.cit;
            if (mBox.citDist) motherData.citDist = mBox.citDist;
            if (mBox.addr) motherData.addr = mBox.addr;
        }
    }

    // ── Explicit Label Fallback ──────────────────────────────
    if (!fatherData.nameNP) {
        let val = findValueByLabels(["बाबुको पूरा नाम:", "बाबुको पूरा नाम", "बाबुको नाम, थर:", "बाबुको नाम:"]);
        if (val && !isOnlyQuestionMarks(val)) fatherData.nameNP = val;
    }
    if (!fatherData.nameEN) {
        let val = findValueByLabels(["Father's Full Name:", "Father's Full Name", "Father's Name:"]);
        if (val && !isOnlyQuestionMarks(val)) fatherData.nameEN = val;
    }
    if (!fatherData.cit) {
        let val = findValueByLabels(["बाबुको नागरिकता प्रमाणपत्र नं.:", "बाबुको नागरिकता प्रमाणपत्र नं", "बाबुको नागरिकता नं.:", "बाबुको नागरिकता नं", "बाबुको राष्ट्रिय परिचय नं"]);
        if (val) fatherData.cit = val.split(/\s|\(/)[0];
    }

    if (!motherData.nameNP) {
        let val = findValueByLabels(["आमाको पूरा नाम:", "आमाको पूरा नाम", "आमाको नाम, थर:", "आमाको नाम:"]);
        if (val && !isOnlyQuestionMarks(val)) motherData.nameNP = val;
    }
    if (!motherData.nameEN) {
        let val = findValueByLabels(["Mother's Full Name:", "Mother's Full Name", "Mother's Name:"]);
        if (val && !isOnlyQuestionMarks(val)) motherData.nameEN = val;
    }
    if (!motherData.cit) {
        let val = findValueByLabels(["आमाको नागरिकता प्रमाणपत्र नं.:", "आमाको नागरिकता प्रमाणपत्र नं", "आमाको नागरिकता नं.:", "आमाको नागरिकता नं", "आमाको राष्ट्रिय परिचय नं"]);
        if (val) motherData.cit = val.split(/\s|\(/)[0];
    }

    if (!gfData.nameNP) {
        let val = findValueByLabels(["बाजेको पूरा नाम (नेपाली):", "बाजेको पूरा नाम:", "बाजेको पूरा नाम", "बाजेको नाम, थर:", "बाजेको नाम:", "हजुरबुवाको पूरा नाम:", "हजुरबुवाको पूरा नाम", "हजुरबुवाको नाम:", "हजुरबाबुको पूरा नाम:"]);
        if (val && !isOnlyQuestionMarks(val)) gfData.nameNP = val;
    }
    if (!gfData.nameEN) {
        let val = findValueByLabels(["Full Name of Grandfather:", "Grandfather's Full Name:", "Grandfather's Name:"]);
        if (val && !isOnlyQuestionMarks(val)) gfData.nameEN = val;
    }
    if (!gfData.nid) {
        let val = findValueByLabels(["बाजेको राष्ट्रिय परिचयपत्र नं.:", "बाजेको राष्ट्रिय परिचय नं.:", "बाजेको नागरिकता प्रमाणपत्र नं.:", "बाजेको नागरिकता नं.:"]);
        if (val) gfData.nid = val.split(/\s|\(/)[0];
    }

    // ── Resolve & Assign Grandfather, Father, Mother Values ────
    let finalFatherName = "";
    if (fatherData.nameNP && hasValidNepali(fatherData.nameNP)) {
        finalFatherName = fatherData.nameNP;
    } else if (fatherData.nameEN && !isCorruptedOrInvalid(fatherData.nameEN)) {
        finalFatherName = fatherData.nameEN;
    } else if (fatherData.nameNP && !isCorruptedOrInvalid(fatherData.nameNP)) {
        finalFatherName = fatherData.nameNP;
    }

    let finalMotherName = "";
    if (motherData.nameNP && hasValidNepali(motherData.nameNP)) {
        finalMotherName = motherData.nameNP;
    } else if (motherData.nameEN && !isCorruptedOrInvalid(motherData.nameEN)) {
        finalMotherName = motherData.nameEN;
    } else if (motherData.nameNP && !isCorruptedOrInvalid(motherData.nameNP)) {
        finalMotherName = motherData.nameNP;
    }

    let finalGfName = "";
    if (gfData.nameNP && hasValidNepali(gfData.nameNP)) {
        finalGfName = gfData.nameNP;
    } else if (gfData.nameEN && !isCorruptedOrInvalid(gfData.nameEN)) {
        finalGfName = gfData.nameEN;
    } else if (gfData.nameNP && !isCorruptedOrInvalid(gfData.nameNP)) {
        finalGfName = gfData.nameNP;
    }

    if (finalGfName && document.getElementById('inGrandfatherName')) {
        document.getElementById('inGrandfatherName').value = finalGfName.split(/\(|\n/)[0].trim();
    }
    if (gfData.nid && document.getElementById('inGrandfatherNidNo')) {
        document.getElementById('inGrandfatherNidNo').value = gfData.nid.split(/\s|\(/)[0].trim();
    }

    // Set Father values in Form
    if (finalFatherName && document.getElementById('inFatherNameNP')) {
        document.getElementById('inFatherNameNP').value = finalFatherName;
    }
    if (fatherData.cit && document.getElementById('inFatherCitNo')) {
        document.getElementById('inFatherCitNo').value = fatherData.cit;
    }
    if (fatherData.citDist && document.getElementById('inFatherCitDist')) {
        document.getElementById('inFatherCitDist').value = fatherData.citDist;
    }
    if (fatherData.nid && document.getElementById('inFatherNidNo')) {
        document.getElementById('inFatherNidNo').value = fatherData.nid;
    }
    if (fatherData.addr && document.getElementById('inFatherAddress')) {
        document.getElementById('inFatherAddress').value = fatherData.addr;
    }

    // Set Mother values in Form
    if (finalMotherName && document.getElementById('inMotherNameNP')) {
        document.getElementById('inMotherNameNP').value = finalMotherName;
    }
    if (motherData.cit && document.getElementById('inMotherCitNo')) {
        document.getElementById('inMotherCitNo').value = motherData.cit;
    }
    if (motherData.citDist && document.getElementById('inMotherCitDist')) {
        document.getElementById('inMotherCitDist').value = motherData.citDist;
    }
    if (motherData.nid && document.getElementById('inMotherNidNo')) {
        document.getElementById('inMotherNidNo').value = motherData.nid;
    }
    if (motherData.addr && document.getElementById('inMotherAddress')) {
        document.getElementById('inMotherAddress').value = motherData.addr;
    }

    // ── Informant & Guardian Resolution ───────────────────────
    let infRel = informantData.rel || findValueByLabels(["शिशुसँगको नाता:", "बच्चासँगको नाता:", "सूचकको नाता:", "नाता:"]);
    let infName = informantData.nameNP || informantData.nameEN || findValueByLabels(["सूचकको पूरा नाम:", "सूचकको नाम:", "सूचकको नाम", "सूचना दिने व्यक्तिको नाम:", "सूचना दिनेको नाम:"]);
    let infCit = informantData.cit || findValueByLabels(["सूचकको नागरिकता प्रमाणपत्र नं.:", "सूचकको नागरिकता नं.:", "सूचकको नागरिकता:"]);
    let infAddr = informantData.addr || findValueByLabels(["सूचकको ठेगाना:"]);

    let isFather = false;
    let isMother = false;

    if (infRel) {
        let rLow = infRel.toLowerCase();
        if (rLow.includes("बाबु") || rLow.includes("बुवा") || rLow.includes("बुबा") || rLow.includes("father")) {
            isFather = true;
        } else if (rLow.includes("आमा") || rLow.includes("mother")) {
            isMother = true;
        }
    }

    if (!isFather && !isMother && infName) {
        let infClean = infName.toLowerCase().replace(/[^a-z\u0900-\u097F]/g, '');
        let fCleanNP = (fatherData.nameNP || '').toLowerCase().replace(/[^a-z\u0900-\u097F]/g, '');
        let fCleanEN = (fatherData.nameEN || '').toLowerCase().replace(/[^a-z\u0900-\u097F]/g, '');
        let mCleanNP = (motherData.nameNP || '').toLowerCase().replace(/[^a-z\u0900-\u097F]/g, '');
        let mCleanEN = (motherData.nameEN || '').toLowerCase().replace(/[^a-z\u0900-\u097F]/g, '');

        if (fCleanNP && infClean.includes(fCleanNP)) isFather = true;
        else if (fCleanEN && infClean.includes(fCleanEN)) isFather = true;
        else if (mCleanNP && infClean.includes(mCleanNP)) isMother = true;
        else if (mCleanEN && infClean.includes(mCleanEN)) isMother = true;
    }

    if (isMother) {
        autoFillGuardian('mother');
    } else if (isFather) {
        autoFillGuardian('father');
    } else if (infName && infRel && !infRel.includes("बाबु") && !infRel.includes("आमा")) {
        autoFillGuardian('guardian');
        if (document.getElementById('inGuardianRelation')) document.getElementById('inGuardianRelation').value = infRel;
        if (infName && document.getElementById('inGuardianName')) document.getElementById('inGuardianName').value = infName;
        if (infCit && document.getElementById('inGuardianCitNo')) document.getElementById('inGuardianCitNo').value = infCit.split(/\s|\(/)[0];
        if (infAddr && document.getElementById('inGuardianAddress')) document.getElementById('inGuardianAddress').value = infAddr;
    } else {
        autoFillGuardian('father');
    }

    // ── Registration No ───────────────────────────────────────
    let regNoRaw = childData.regNo;
    if (!regNoRaw || isCorruptedOrInvalid(regNoRaw)) {
        regNoRaw = findValueByLabels(["दर्ता नम्बर (Registration No.):", "दर्ता नम्बर:", "दर्ता नम्बर", "दर्ता नं.:", "दर्ता नं", "Registration No.:", "Registration No"]);
    }
    if (!regNoRaw || isCorruptedOrInvalid(regNoRaw)) {
        let bodyTxt = doc.body ? (doc.body.innerText || doc.body.textContent || '') : '';
        let m = bodyTxt.match(/(?:दर्ता नम्बर|Registration No)[^\d०-९]*([0-9०-९]{10,})/i);
        if (m) regNoRaw = m[1];
    }
    if (regNoRaw && document.getElementById('inBirthRegNo')) {
        let cleanReg = regNoRaw.match(/\(([0-9]{10,})\)/) || regNoRaw.match(/[0-9]{10,}/) || regNoRaw.match(/[०-९]{10,}/);
        if (cleanReg) {
            document.getElementById('inBirthRegNo').value = cleanReg[1] || cleanReg[0];
        } else if (!isCorruptedOrInvalid(regNoRaw)) {
            document.getElementById('inBirthRegNo').value = regNoRaw.split(/\s|\(/)[0] || regNoRaw;
        }
    }

    // ── Child Full Name Nepali ────────────────────────────────
    let childNameNP = childData.nameNP;
    if (!childNameNP || !hasValidNepali(childNameNP)) {
        let nameNpCandidate = findValueByLabels(["शिशुको पूरा नाम:", "शिशुको पूरा नाम", "नाम (नेपालीमा):", "पूरा नाम :", "पूरा नाम:"]);
        if (nameNpCandidate && nameNpCandidate !== finalFatherName && nameNpCandidate !== finalMotherName && nameNpCandidate !== finalGfName && hasValidNepali(nameNpCandidate)) {
            childNameNP = nameNpCandidate;
        }
    }
    if ((!childNameNP || !hasValidNepali(childNameNP)) && childData.nameEN) {
        childNameNP = childData.nameEN;
    }
    if (childNameNP && document.getElementById('inNameFirstNP')) {
        let names = childNameNP.split(/\s+/);
        if (names.length === 1) {
            document.getElementById('inNameFirstNP').value = names[0];
            document.getElementById('inNameMidNP').value = '';
            document.getElementById('inNameLastNP').value = '';
        } else if (names.length === 2) {
            document.getElementById('inNameFirstNP').value = names[0];
            document.getElementById('inNameMidNP').value = '';
            document.getElementById('inNameLastNP').value = names[1];
        } else if (names.length >= 3) {
            document.getElementById('inNameFirstNP').value = names[0];
            document.getElementById('inNameLastNP').value = names[names.length - 1];
            document.getElementById('inNameMidNP').value = names.slice(1, names.length - 1).join(' ');
        }
    }

    // ── Child Full Name English ───────────────────────────────
    let childNameEN = childData.nameEN;
    if (!childNameEN || isCorruptedOrInvalid(childNameEN)) {
        let nameEnRaw = findValueByLabels(["Full Name :", "Full Name:", "Full Name (in Block):", "Full Name (in English):", "नाम (अंग्रेजीमा):"]);
        if (nameEnRaw && !isCorruptedOrInvalid(nameEnRaw)) {
            childNameEN = nameEnRaw;
        }
    }
    if (childNameEN && document.getElementById('inNameFirstEN')) {
        let names = childNameEN.split(/\s+/);
        if (names.length === 1) {
            document.getElementById('inNameFirstEN').value = names[0].toUpperCase();
            document.getElementById('inNameMidEN').value = '';
            document.getElementById('inNameLastEN').value = '';
        } else if (names.length === 2) {
            document.getElementById('inNameFirstEN').value = names[0].toUpperCase();
            document.getElementById('inNameMidEN').value = '';
            document.getElementById('inNameLastEN').value = names[1].toUpperCase();
        } else if (names.length >= 3) {
            document.getElementById('inNameFirstEN').value = names[0].toUpperCase();
            document.getElementById('inNameLastEN').value = names[names.length - 1].toUpperCase();
            document.getElementById('inNameMidEN').value = names.slice(1, names.length - 1).join(' ').toUpperCase();
        }
    }

    // ── Gender ────────────────────────────────────────────────
    const genderRaw = findValueByLabels(["लिङ्ग/Sex:", "लिङ्ग / Sex:", "लिङ्ग:", "Sex:"]);
    if (genderRaw && document.getElementById('inGender')) {
        if (genderRaw.includes("पुरूष") || genderRaw.includes("पुरुष") || genderRaw.toUpperCase().includes("MALE")) {
            document.getElementById('inGender').value = "पुरुष|Male";
        } else if (genderRaw.includes("महिला") || genderRaw.toUpperCase().includes("FEMALE")) {
            document.getElementById('inGender').value = "महिला|Female";
        } else {
            document.getElementById('inGender').value = "अन्य|Other";
        }
    }

    // ── DOB (BS and AD) ───────────────────────────────────────
    const dobRaw = findValueByLabels(["जन्म मिति /Date of Birth:", "जन्म मिति / Date of Birth:", "जन्म मिति (वि.सं.):", "जन्म मिति:", "Date of Birth:"]);
    if (dobRaw) {
        let bsMatch = dobRaw.match(/([०-९]{4}[/-][०-९]{1,2}[/-][०-९]{1,2})/);
        if (bsMatch && document.getElementById('inDOB_BS')) {
            document.getElementById('inDOB_BS').value = bsMatch[1].replace(/-/g, '/');
        } else {
            let bsMatchEn = dobRaw.match(/(\d{4}[/-]\d{1,2}[/-]\d{1,2})/);
            if (bsMatchEn && document.getElementById('inDOB_BS')) {
                document.getElementById('inDOB_BS').value = bsMatchEn[1].replace(/-/g, '/');
            }
        }
        let adMatch = dobRaw.match(/\((\d{1,2}[/-]\d{1,2}[/-]\d{4})\s*A\.?D\.?\)/i) || dobRaw.match(/\((\d{4}[/-]\d{1,2}[/-]\d{1,2})\s*A\.?D\.?\)/i);
        if (adMatch && document.getElementById('inDOB_AD')) {
            let p = adMatch[1].split(/[-/]/);
            if (p[0].length === 4) {
                document.getElementById('inDOB_AD').value = `${p[0]}-${p[1].padStart(2, '0')}-${p[2].padStart(2, '0')}`;
            } else if (p[2].length === 4) {
                document.getElementById('inDOB_AD').value = `${p[2]}-${p[1].padStart(2, '0')}-${p[0].padStart(2, '0')}`;
            }
        }
        if (typeof autoConvertBsToAd === 'function') autoConvertBsToAd();
    }

    // ── Birth Place ───────────────────────────────────────────
    const birthPlaceRaw = findValueByLabels(["Birth Place:", "जन्म स्थान/Birth Place:", "जन्म स्थान / Birth Place:", "जन्म स्थान:", "जन्मस्थान:"]);
    if (birthPlaceRaw) {
        applyParsedAddressToFields(birthPlaceRaw, 'Birth');
    }

    // ── Permanent Address ─────────────────────────────────────
    const permPlaceRaw = findValueByLabels(["Permanent Address:", "स्थायी ठेगाना/Permanent Address:", "स्थायी ठेगाना:", "स्थायी बसोबास:"]);
    if (permPlaceRaw) {
        applyParsedAddressToFields(permPlaceRaw, 'Perm');
    }

    if (typeof updateDoc === 'function') updateDoc();
}

// ── Auto-Fill from Birth Certificate HTML ─────────────────────
function handleBirthCertUpload(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function(e) {
        try {
            const htmlText = e.target.result;
            const parser = new DOMParser();
            const doc = parser.parseFromString(htmlText, "text/html");

            parseBirthCertificateDOM(doc);
            alert("जन्म दर्ता फाइलबाट सम्पूर्ण विवरणहरू (बाबु, आमा, हजुरबुबा, जन्मस्थान) सफलतापूर्वक भरिएको छ!");
        } catch (err) {
            alert("फाइल पढ्दा समस्या भयो। कृपया सही जन्म दर्ता HTML फाइल छान्नुहोस्।");
        } finally {
            if (event.target) event.target.value = '';
        }
    };
    reader.readAsText(file);
}
window.handleBirthCertUpload = handleBirthCertUpload;

// ── Smart Auto-Fill Paste Box ─────────────────────────────────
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

function applyParsedAddressToFields(rawStr, prefix) {
    if (!rawStr) return;
    const text = rawStr.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();

    let provMatch = text.match(/(?:प्रदेश\s*[:\-]\s*([^,\s]+)|([^,\s]+)\s*(?:Province|प्रदेश))/i);
    let distMatch = text.match(/(?:जिल्ला\s*[:\-]\s*([^,\s]+)|([^,\s]+)\s*(?:District|जिल्ला))/i);
    let rmMatch = text.match(/([^,\-]+(?:Municipality|Rural Municipality|Sub-Metropolitan|Metropolitan|नगरपालिका|गाउँपालिका|उपमहानगरपालिका|महानगरपालिका|न\.पा\.|गा\.पा\.))/i);
    let wardMatch = text.match(/(?:Ward No\.?|वडा\s*नं\.?)\s*[:\-]?\s*([०-९0-9]+)|[-–]\s*([०-९0-9]+)(?=\s*(?:,|$|\s))/i);

    let provVal = provMatch ? (provMatch[1] || provMatch[2] || '').trim() : '';
    let distVal = distMatch ? (distMatch[1] || distMatch[2] || '').trim() : '';
    if (!distVal && rmMatch) {
        let trailingDist = text.split(',').pop().replace(/\([^)]*\)/g, '').trim();
        if (trailingDist && trailingDist.length < 25 && !trailingDist.includes('प्रदेश')) distVal = trailingDist;
    }
    let rmVal = rmMatch ? rmMatch[1].replace(/-.*$/, '').trim() : '';
    let wardVal = wardMatch ? (wardMatch[1] || wardMatch[2] || '').trim() : '';

    if (prefix === 'Birth') {
        if (wardVal && document.getElementById('inBirthWard')) document.getElementById('inBirthWard').value = toNepaliDigit(wardVal);
        if (rmVal && document.getElementById('inBirthRM')) document.getElementById('inBirthRM').value = rmVal;
        if (distVal && document.getElementById('inBirthDistrict')) document.getElementById('inBirthDistrict').value = distVal;
        let enMatch = text.match(/\(([A-Za-z0-9\s,.-]+)\)/);
        if (enMatch && document.getElementById('inBirthPlaceEN')) {
            document.getElementById('inBirthPlaceEN').value = enMatch[1].trim().toUpperCase();
        }
    } else if (prefix === 'Perm') {
        if (provVal && document.getElementById('inPermProvince')) document.getElementById('inPermProvince').value = provVal;
        if (distVal && document.getElementById('inPermDistrict')) document.getElementById('inPermDistrict').value = distVal;
        if (rmVal && document.getElementById('inPermRM')) document.getElementById('inPermRM').value = rmVal;
        if (wardVal && document.getElementById('inPermWard')) {
            const wNep = toNepaliDigit(wardVal);
            const sel = document.getElementById('inPermWard');
            if (Array.from(sel.options).some(o => o.value === wNep)) sel.value = wNep;
        }
        let toleMatch = text.match(/(?:गाउँ\s*\/\s*टोल|टोल|Tole|Village)\s*[:\-]?\s*([^,()]+)/i);
        if (toleMatch && document.getElementById('inPermToleNP')) {
            document.getElementById('inPermToleNP').value = toleMatch[1].trim();
        }
    }
}

function executeSmartPaste() {
    const inp = document.getElementById('smartPasteInput');
    if (!inp || !inp.value.trim()) {
        alert("कृपया पहिले जन्म दर्ताको विवरण (Text वा HTML) पेस्ट गर्नुहोस्!");
        return;
    }
    const content = inp.value.trim();

    if (content.includes('<table') || content.includes('<p') || content.includes('<strong') || content.includes('<div') || content.includes('<tr') || content.includes('<!DOCTYPE')) {
        const parser = new DOMParser();
        const doc = parser.parseFromString(content, "text/html");
        parseBirthCertificateDOM(doc);
    } else {
        const rawLines = content.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
        // Merge standalone trailing-colon labels with next line if value is on next line
        const lines = [];
        for (let i = 0; i < rawLines.length; i++) {
            if (/[:\-]$/.test(rawLines[i]) && i + 1 < rawLines.length && !/[:\-]/.test(rawLines[i + 1])) {
                lines.push(`${rawLines[i]} ${rawLines[i + 1]}`);
                i++;
            } else {
                lines.push(rawLines[i]);
            }
        }

        function splitNameIntoFields(val, firstId, midId, lastId, upper = false) {
            const cleaned = (val || '').trim();
            if (!cleaned) return;
            const names = cleaned.split(/\s+/);
            const fmt = s => upper ? s.toUpperCase() : s;
            if (document.getElementById(firstId)) document.getElementById(firstId).value = fmt(names[0] || '');
            if (names.length === 1) {
                if (document.getElementById(midId)) document.getElementById(midId).value = '';
                if (document.getElementById(lastId)) document.getElementById(lastId).value = '';
            } else if (names.length === 2) {
                if (document.getElementById(midId)) document.getElementById(midId).value = '';
                if (document.getElementById(lastId)) document.getElementById(lastId).value = fmt(names[1]);
            } else {
                if (document.getElementById(midId)) document.getElementById(midId).value = fmt(names.slice(1, names.length - 1).join(' '));
                if (document.getElementById(lastId)) document.getElementById(lastId).value = fmt(names[names.length - 1]);
            }
        }

        let activeSection = 'child';
        let sideBySideParents = false;
        for (let line of lines) {
            if ((line.includes("बाबुको विवरण") || line.includes("Father's Details")) && (line.includes("आमाको विवरण") || line.includes("Mother's Details"))) {
                sideBySideParents = true;
                activeSection = 'parents_both';
                continue;
            }
            if ((line.includes("बाबुको विवरण") || line.includes("Father's Details")) && !line.includes("हजुरबाबु")) {
                sideBySideParents = false;
                activeSection = 'father';
                continue;
            } else if (line.includes("आमाको विवरण") || line.includes("Mother's Details")) {
                sideBySideParents = false;
                activeSection = 'mother';
                continue;
            } else if (line.includes("सूचकको विवरण") || line.includes("Informant's Details")) {
                sideBySideParents = false;
                activeSection = 'informant';
                continue;
            } else if (line.includes("बाजेको विवरण") || line.includes("हजुरबुवा") || line.includes("Full Name of Grandfather")) {
                sideBySideParents = false;
                activeSection = 'grandfather';
                continue;
            }

            if (sideBySideParents && line.includes('\t')) {
                const cols = line.split(/\t+/).map(c => c.trim()).filter(Boolean);
                if (cols.length >= 2) {
                    const fVal = cols[0].split(/[:\-–]+/).slice(1).join(':').trim() || cols[0];
                    const mVal = cols[1].split(/[:\-–]+/).slice(1).join(':').trim() || cols[1];
                    if (line.includes("पूरा नाम") && !line.includes("Full Name")) {
                        if (document.getElementById('inFatherNameNP')) document.getElementById('inFatherNameNP').value = fVal;
                        if (document.getElementById('inMotherNameNP')) document.getElementById('inMotherNameNP').value = mVal;
                    } else if (line.includes("नागरिकता")) {
                        let fc = (fVal.match(/([०-९0-9\/-]+)/) || [])[1];
                        let mc = (mVal.match(/([०-९0-9\/-]+)/) || [])[1];
                        if (fc && document.getElementById('inFatherCitNo')) document.getElementById('inFatherCitNo').value = fc;
                        if (mc && document.getElementById('inMotherCitNo')) document.getElementById('inMotherCitNo').value = mc;
                    }
                    continue;
                }
            }

            if ((line.includes("दर्ता नम्बर") || line.includes("Registration No")) && document.getElementById('inBirthRegNo')) {
                let parts = line.split(/[:\s(]+/);
                for (let p of parts) {
                    if (/[०-९0-9]{8,}/.test(p)) {
                        document.getElementById('inBirthRegNo').value = p.replace(/\)/g, '');
                        break;
                    }
                }
            } else if (activeSection === 'child' && (line.includes("पूरा नाम") || line.includes("Full Name") || line.includes("नाम (नेपालीमा)") || line.includes("शिशुको नाम")) && !line.includes("बाजेको") && !line.includes("बाबुको") && !line.includes("आमाको") && !line.includes("सूचक")) {
                let val = line.split(/[:\-–]+/).slice(1).join(':').trim();
                if (line.includes("Full Name") && !/[\u0900-\u097F]/.test(val)) {
                    splitNameIntoFields(val, 'inNameFirstEN', 'inNameMidEN', 'inNameLastEN', true);
                } else {
                    splitNameIntoFields(val, 'inNameFirstNP', 'inNameMidNP', 'inNameLastNP', false);
                }
            } else if ((line.includes("जन्म मिति") || line.includes("Date of Birth"))) {
                let bsMatch = line.match(/([०-९0-9]{4}[/-][०-९0-9]{1,2}[/-][०-९0-9]{1,2})/);
                let adMatch = line.match(/\((\d{1,2}[/-]\d{1,2}[/-]\d{4})\s*A\.?D\.?\)|(\d{4}-\d{2}-\d{2})\s*(?:A\.?D\.?|\()/i);
                if (bsMatch && document.getElementById('inDOB_BS')) {
                    document.getElementById('inDOB_BS').value = toNepaliDigit(bsMatch[1].replace(/-/g, '/'));
                    if (typeof autoConvertBsToAd === 'function') autoConvertBsToAd();
                } else if (adMatch && document.getElementById('inDOB_AD')) {
                    const adToken = (adMatch[1] || adMatch[2] || '').trim();
                    const p = adToken.split(/[/-]/);
                    document.getElementById('inDOB_AD').value = p[0].length === 4 ? `${p[0]}-${p[1].padStart(2,'0')}-${p[2].padStart(2,'0')}` : `${p[2]}-${p[1].padStart(2,'0')}-${p[0].padStart(2,'0')}`;
                    if (typeof autoConvertAdToBs === 'function') autoConvertAdToBs();
                }
            } else if ((line.includes("लिङ्ग") || line.includes("Sex")) && document.getElementById('inGender')) {
                if (line.includes("पुरूष") || line.includes("पुरुष") || line.toUpperCase().includes("MALE")) {
                    document.getElementById('inGender').value = "पुरुष|Male";
                } else if (line.includes("महिला") || line.toUpperCase().includes("FEMALE")) {
                    document.getElementById('inGender').value = "महिला|Female";
                }
            } else if ((line.includes("जन्म स्थान") || line.includes("जन्मस्थान") || line.includes("Birth Place")) && !line.includes("बाबु") && !line.includes("आमा")) {
                let val = line.split(/[:\-–]+/).slice(1).join(':').trim();
                applyParsedAddressToFields(val || line, 'Birth');
            } else if (line.includes("स्थायी ठेगाना") || line.includes("Permanent Address") || line.includes("स्थायी बसोबास")) {
                let val = line.split(/[:\-–]+/).slice(1).join(':').trim();
                applyParsedAddressToFields(val || line, 'Perm');
            } else if ((activeSection === 'grandfather' || line.includes("बाजेको पूरा नाम") || line.includes("बाजेको नाम") || line.includes("हजुरबुबा") || line.includes("Full Name of Grandfather")) && document.getElementById('inGrandfatherName')) {
                let val = line.split(/[:\-–]+/).slice(1).join(':').trim();
                if (val && !/^[A-Za-z\s.]+$/.test(val)) document.getElementById('inGrandfatherName').value = val;
            } else if ((activeSection === 'father' || line.includes("बाबुको पूरा नाम") || line.includes("बाबुको नाम")) && (line.includes("पूरा नाम") || line.includes("नाम") || line.includes("Full Name") || line.includes("बाबुको"))) {
                let val = line.split(/[:\-–]+/).slice(1).join(':').trim();
                if (val && document.getElementById('inFatherNameNP') && /[\u0900-\u097F]/.test(val)) document.getElementById('inFatherNameNP').value = val;
            } else if ((activeSection === 'mother' || line.includes("आमाको पूरा नाम") || line.includes("आमाको नाम")) && (line.includes("पूरा नाम") || line.includes("नाम") || line.includes("Full Name") || line.includes("आमाको"))) {
                let val = line.split(/[:\-–]+/).slice(1).join(':').trim();
                if (val && document.getElementById('inMotherNameNP') && /[\u0900-\u097F]/.test(val)) document.getElementById('inMotherNameNP').value = val;
            } else if (activeSection === 'father' && (line.includes("नागरिकता") || line.includes("Citizenship") || line.includes("NIN") || line.includes("Passport"))) {
                let numMatch = line.match(/\(([०-९0-9\/-]+)\)/) || line.match(/[:\-–]\s*([०-९0-9\/-]+)/);
                if (numMatch && document.getElementById('inFatherCitNo')) document.getElementById('inFatherCitNo').value = numMatch[1].trim();
            } else if (activeSection === 'mother' && (line.includes("नागरिकता") || line.includes("Citizenship") || line.includes("NIN") || line.includes("Passport"))) {
                let numMatch = line.match(/\(([०-९0-9\/-]+)\)/) || line.match(/[:\-–]\s*([०-९0-9\/-]+)/);
                if (numMatch && document.getElementById('inMotherCitNo')) document.getElementById('inMotherCitNo').value = numMatch[1].trim();
            } else if (line.includes("बाबुको नागरिकता") && document.getElementById('inFatherCitNo')) {
                document.getElementById('inFatherCitNo').value = line.split(/[:\-–]+/).pop().trim().split(/\s|\(/)[0];
            } else if (line.includes("आमाको नागरिकता") && document.getElementById('inMotherCitNo')) {
                document.getElementById('inMotherCitNo').value = line.split(/[:\-–]+/).pop().trim().split(/\s|\(/)[0];
            }
        }
    }

    if (typeof updateDoc === 'function') updateDoc();
    alert("पेस्ट गरिएको डाटाबाट विवरणहरू सफलतापूर्वक भरिएको छ!");
    toggleSmartPasteBox(false);
}
window.executeSmartPaste = executeSmartPaste;

// ── Bootstrap ─────────────────────────────────────────
window.onload = function () {
    initializeAutomaticDate();
    adjustSignaturePosition(5);
    autoFillGuardian('father');
    updateDoc();
};

