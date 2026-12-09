// ═══════════════════════════════════════════════════════════════════════════
//  chhatrabritti-export.js
//  छात्रवृत्ति सिफारिस (छोरीबुहारी बाहेक) — आधिकारिक Excel (.xlsx) र PDF/Print निर्यात
//  Zero external libraries: Native ECMA-376 OOXML (.xlsx) + Landscape A4 ढाँचा
// ═══════════════════════════════════════════════════════════════════════════
(function (window) {
    'use strict';

    function toNep(val) {
        if (typeof window.toNepaliDigit === 'function') return window.toNepaliDigit(val);
        if (val === null || val === undefined) return '';
        const nd = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];
        return String(val).replace(/[0-9]/g, d => nd[parseInt(d, 10)] || d);
    }

    function escHtml(str) {
        if (window.SifarishSecurity && typeof window.SifarishSecurity.escapeHtml === 'function') {
            return window.SifarishSecurity.escapeHtml(str);
        }
        return String(str || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function stripXmlInvalid(str) {
        return String(str === null || str === undefined ? '' : str)
            .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
    }

    function escXml(str) {
        return stripXmlInvalid(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&apos;');
    }

    function getActiveWard() {
        if (window.MultiWard && typeof window.MultiWard.getActiveWard === 'function') {
            return String(window.MultiWard.getActiveWard() || '1');
        }
        return String(localStorage.getItem('sifarish_ward') || '1');
    }

    function isSuperAdminUser() {
        if (window.MultiWard && typeof window.MultiWard.isSuperAdmin === 'function') {
            return window.MultiWard.isSuperAdmin();
        }
        return localStorage.getItem('sifarish_admin') === 'true';
    }

    function detectFacultyAndSubject(rawText, programTitle) {
        const txt = String(rawText || '').trim();
        const prog = String(programTitle || '').trim();
        let faculty = '';
        let studySubject = '';
        let level = txt;

        // Check parenthesized detail e.g. "कक्षा १२ (विज्ञान)" or "डिप्लोमा (सिभिल)"
        const parenM = txt.match(/^(.+?)\s*\(([^)]+)\)\s*$/);
        if (parenM) {
            level = parenM[1].trim();
            const inner = parenM[2].trim();
            if (/विज्ञान|व्यवस्थापन|शिक्षा|मानविकी|कानून|कृषि|प्राविधिक/i.test(inner)) {
                faculty = inner;
            } else {
                studySubject = inner;
            }
        }

        // Detect known faculty tokens from level/program if still blank
        const hay = `${txt} ${prog}`;
        if (!faculty) {
            if (/कृषि क्याम्पस|कृषि विज्ञान|बी\.एस्सी\.?\s*एजी/i.test(hay)) faculty = 'कृषि विज्ञान';
            else if (/प्राविधिक|डिप्लोमा/i.test(hay)) faculty = 'प्राविधिक';
            else if (/विज्ञान|Science/i.test(txt)) faculty = 'विज्ञान';
            else if (/व्यवस्थापन|Management|BBS|कमर्स/i.test(txt)) faculty = 'व्यवस्थापन';
            else if (/शिक्षा|Education|B\.?Ed/i.test(txt)) faculty = 'शिक्षा';
            else if (/मानविकी|Humanities|B\.?A\b/i.test(txt)) faculty = 'मानविकी';
        }

        if (!studySubject && /सिभिल|कम्प्युटर|इलेक्ट्रिकल|भेटेरिनरी|बाली विज्ञान|पशु विज्ञान|फार्मेसी|नर्सिङ|अमिन|ओभरसियर/i.test(txt)) {
            const subM = txt.match(/(सिभिल(?:\s+इन्जिनियरिङ)?|कम्प्युटर(?:\s+इन्जिनियरिङ)?|इलेक्ट्रिकल|भेटेरिनरी|बाली विज्ञान|पशु विज्ञान|फार्मेसी|नर्सिङ|अमिन|ओभरसियर)/i);
            if (subM) studySubject = subM[1].trim();
        }

        return { level, faculty, studySubject };
    }

    function resolveKisimLabel(rec) {
        const prog = rec.scholarshipProgram || '';
        const customTitle = rec.customScholarshipTitle || '';
        const tg = (rec.targetGroup || '').trim();

        let baseKisim = '';
        if (prog === 'CUSTOM') {
            baseKisim = customTitle ? (/छात्रवृत्ति/.test(customTitle) ? customTitle : `${customTitle} छात्रवृत्ति`) : 'छात्रवृत्ति';
        } else if (prog === 'गौरादह कृषि क्याम्पसमा अध्ययनरत गौरादह निवासी विद्यार्थी') {
            baseKisim = 'गौरादह कृषि क्याम्पसमा अध्ययनरत गौरादह निवासी विद्यार्थी छात्रवृत्ति';
        } else if (prog === 'डिप्लोमा र कक्षा ११, १२ प्राविधिक तर्फ छात्रवृत्ति') {
            baseKisim = 'डिप्लोमा र कक्षा ११, १२ प्राविधिक तर्फ छात्रवृत्ति';
        } else {
            baseKisim = 'विपन्न, दलित, आदिवासी जनजाति छात्रवृत्ति';
        }

        if (prog === 'विपन्न, दलित, आदिवासी जनजाति' && tg && ['विपन्न', 'दलित', 'आदिवासी जनजाति'].includes(tg)) {
            return `${tg} (${baseKisim})`;
        }
        if (tg === 'CUSTOM' && rec.customReason) {
            return baseKisim;
        }
        return baseKisim;
    }

    /**
     * Filter records to strictly exclude छोरीबुहारी छात्रवृत्ति and keep only general छात्रवृत्ति सिफारिस.
     */
    function getGeneralScholarshipRecords(records) {
        const list = Array.isArray(records) ? records : [];
        const activeWard = getActiveWard();
        const isSuper = isSuperAdminUser();

        const filtered = list.filter(r => {
            if (!r || r.isDeleted) return false;
            const wardMatch = isSuper || (String(r.createdWard || r.ward_id || '1') === String(activeWard));
            if (!wardMatch) return false;

            const subj = String(r.subject || '');
            if (r.mode === 'chhori-buhari' || subj.includes('छोरीबुहारी')) return false;
            if (r.mode === 'general') return true;
            if (!r.mode && !r.campusName && (subj.includes('छात्रवृत्ति') || r.scholarshipProgram || r.schoolName)) {
                return true;
            }
            return false;
        });

        // Order chronologically (earliest first so क्र.सं. १, २, ३... follows natural register order)
        return filtered.slice().sort((a, b) => (a.timestamp || a.updatedAt || 0) - (b.timestamp || b.updatedAt || 0));
    }

    function mapRecordToRow(rec, idx, fallbackWardNep) {
        const r = rec || {};
        const parsed = detectFacultyAndSubject(r.classDetails || '', r.scholarshipProgram || '');
        const recWardNep = toNep(String(r.createdWard || r.ward_id || fallbackWardNep || '१'));

        const level = toNep((r.level && r.level.trim()) ? r.level.trim() : parsed.level);
        const faculty = toNep((r.faculty && r.faculty.trim()) ? r.faculty.trim() : parsed.faculty);
        const studySubject = toNep((r.studySubject && r.studySubject.trim()) ? r.studySubject.trim() : parsed.studySubject);
        const address = (r.studentAddress && r.studentAddress.trim())
            ? toNep(r.studentAddress.trim())
            : `गौरादह न.पा. वडा नं. ${recWardNep}, झापा`;

        return {
            id: r.id || `row_${idx}`,
            sn: toNep(idx + 1),
            studentName: (r.studentName || r.applicantName || '').trim(),
            address: address,
            schoolName: toNep((r.schoolName || '').trim()),
            level: level,
            faculty: faculty,
            studySubject: studySubject,
            kisim: resolveKisimLabel(r),
            contactNo: toNep((r.contactNo || r.phone || r.mobile || '').trim())
        };
    }

    // ── CRC-32 & Minimal OOXML (.xlsx) PKZIP Builder ─────────────────────────
    const CRC_TABLE = (() => {
        const tbl = new Uint32Array(256);
        for (let i = 0; i < 256; i++) {
            let c = i;
            for (let k = 0; k < 8; k++) {
                c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
            }
            tbl[i] = c >>> 0;
        }
        return tbl;
    })();

    function crc32(bytes) {
        let crc = 0xFFFFFFFF;
        for (let i = 0; i < bytes.length; i++) {
            crc = CRC_TABLE[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
        }
        return (crc ^ 0xFFFFFFFF) >>> 0;
    }

    function makeDosTimeDate(dateObj) {
        const d = dateObj || new Date();
        const year = Math.max(1980, d.getFullYear());
        const dosTime = ((d.getHours() & 0x1F) << 11) | ((d.getMinutes() & 0x3F) << 5) | ((d.getSeconds() >> 1) & 0x1F);
        const dosDate = (((year - 1980) & 0x7F) << 9) | (((d.getMonth() + 1) & 0x0F) << 5) | (d.getDate() & 0x1F);
        return { dosTime, dosDate };
    }

    function buildStoreZip(entries) {
        const enc = new TextEncoder();
        const { dosTime, dosDate } = makeDosTimeDate(new Date());
        const localParts = [];
        const centralParts = [];
        let offset = 0;

        for (const entry of entries) {
            const nameBytes = enc.encode(entry.name);
            const dataBytes = (entry.data instanceof Uint8Array) ? entry.data : enc.encode(entry.data);
            const crc = crc32(dataBytes);
            const size = dataBytes.length;

            // Local File Header (30 bytes + name)
            const lfh = new Uint8Array(30 + nameBytes.length);
            const lv = new DataView(lfh.buffer);
            lv.setUint32(0, 0x04034b50, true);
            lv.setUint16(4, 20, true);       // version needed
            lv.setUint16(6, 0x0800, true);   // UTF-8 filename flag
            lv.setUint16(8, 0, true);        // STORE compression
            lv.setUint16(10, dosTime, true);
            lv.setUint16(12, dosDate, true);
            lv.setUint32(14, crc, true);
            lv.setUint32(18, size, true);
            lv.setUint32(22, size, true);
            lv.setUint16(26, nameBytes.length, true);
            lv.setUint16(28, 0, true);
            lfh.set(nameBytes, 30);

            localParts.push(lfh, dataBytes);

            // Central Directory Header (46 bytes + name)
            const cdh = new Uint8Array(46 + nameBytes.length);
            const cv = new DataView(cdh.buffer);
            cv.setUint32(0, 0x02014b50, true);
            cv.setUint16(4, 20, true);
            cv.setUint16(6, 20, true);
            cv.setUint16(8, 0x0800, true);
            cv.setUint16(10, 0, true);
            cv.setUint16(12, dosTime, true);
            cv.setUint16(14, dosDate, true);
            cv.setUint32(16, crc, true);
            cv.setUint32(20, size, true);
            cv.setUint32(24, size, true);
            cv.setUint16(28, nameBytes.length, true);
            cv.setUint16(30, 0, true);
            cv.setUint16(32, 0, true);
            cv.setUint16(34, 0, true);
            cv.setUint16(36, 0, true);
            cv.setUint32(38, 0, true);
            cv.setUint32(42, offset, true);
            cdh.set(nameBytes, 46);

            centralParts.push(cdh);
            offset += lfh.length + dataBytes.length;
        }

        let cdSize = 0;
        for (const p of centralParts) cdSize += p.length;

        const eocd = new Uint8Array(22);
        const ev = new DataView(eocd.buffer);
        ev.setUint32(0, 0x06054b50, true);
        ev.setUint16(4, 0, true);
        ev.setUint16(6, 0, true);
        ev.setUint16(8, entries.length, true);
        ev.setUint16(10, entries.length, true);
        ev.setUint32(12, cdSize, true);
        ev.setUint32(16, offset, true);
        ev.setUint16(20, 0, true);

        const totalLen = offset + cdSize + eocd.length;
        const zipBytes = new Uint8Array(totalLen);
        let pos = 0;
        for (const p of localParts) { zipBytes.set(p, pos); pos += p.length; }
        for (const p of centralParts) { zipBytes.set(p, pos); pos += p.length; }
        zipBytes.set(eocd, pos);
        return zipBytes;
    }

    function colLetter(idxZeroBased) {
        let s = '';
        let n = idxZeroBased;
        while (n >= 0) {
            s = String.fromCharCode((n % 26) + 65) + s;
            n = Math.floor(n / 26) - 1;
        }
        return s;
    }

    function cellXml(rowIdx1, colIdx0, text, styleIdx) {
        const ref = `${colLetter(colIdx0)}${rowIdx1}`;
        const val = escXml(text);
        return `<c r="${ref}" t="inlineStr" s="${styleIdx}"><is><t xml:space="preserve">${val}</t></is></c>`;
    }

    /**
     * Build a genuine ECMA-376 .xlsx Uint8Array matching the official Ward Education Committee letter + 9-column table.
     */
    function buildScholarshipXlsxBytes(meta, rowsData) {
        const wardNep = toNep(meta.wardNep || '१');
        const letterDate = toNep(meta.letterDate || '................');
        const decisionDate = toNep(meta.decisionDate || '................................');
        const secLine = meta.memberSecretary ? `${meta.memberSecretary}\nसदस्य सचिव\nवडा शिक्षा समिति` : '...........................\nसदस्य सचिव\nवडा शिक्षा समिति';
        const chairLine = meta.chairperson ? `${meta.chairperson}\nअध्यक्ष\nवडा शिक्षा समिति` : '...........................\nअध्यक्ष\nवडा शिक्षा समिति';

        const bodyParagraph =
            `प्रस्तुत विषयमा गौरादह नगरपालिका वडा नं. ${wardNep} मा स्थायी बसोबास गरी मान्यता प्राप्त सामुदायिक शिक्षण संस्थाहरूमा अध्ययन गरिरहेका विद्यार्थीहरूलाई छात्रवृत्ति वितरण कार्यविधि, २०८१ बमोजिमका छात्रवृत्तिहरू प्रदान गर्नका लागि तोकिएको समयावधिभित्र रितपूर्वक प्राप्त भएका निवेदन तथा आवश्यक कागजातहरू रुजु गरी छात्रवृत्तिका लागि वडा शिक्षा समितिको मिति ${decisionDate} गतेको निर्णय सहित तपसिल बमोजिम सिफारिस गरिएको व्यहोरा अनुरोध छ ।`;

        const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="6">
    <font><sz val="11"/><name val="Kalimati"/></font>
    <font><b/><sz val="14"/><name val="Kalimati"/></font>
    <font><b/><u/><sz val="12"/><name val="Kalimati"/></font>
    <font><b/><sz val="11"/><name val="Kalimati"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Kalimati"/></font>
    <font><sz val="11"/><name val="Kalimati"/></font>
  </fonts>
  <fills count="4">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFE2E8F0"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF8FAFC"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FF000000"/></left>
      <right style="thin"><color rgb="FF000000"/></right>
      <top style="thin"><color rgb="FF000000"/></top>
      <bottom style="thin"><color rgb="FF000000"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="10">
    <!-- 0: Default -->
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <!-- 1: Top Title Centered Bold -->
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <!-- 2: Left Bold Address -->
    <xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <!-- 3: Right Miti -->
    <xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="right" vertical="center" wrapText="1"/></xf>
    <!-- 4: Subject Centered Bold Underlined -->
    <xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <!-- 5: Paragraph Wrapped -->
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="left" vertical="top" wrapText="1"/></xf>
    <!-- 6: Table Header Bordered Bold Gray -->
    <xf numFmtId="0" fontId="3" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <!-- 7: Table Cell Centered Bordered (क्र.सं., तह, सम्पर्क नं.) -->
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <!-- 8: Table Cell Left Bordered (नाम, ठेगाना, संस्था, आदि) -->
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <!-- 9: Signature Centered Wrapped -->
    <xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="top" wrapText="1"/></xf>
  </cellXfs>
</styleSheet>`;

        const sheetRows = [];
        const merges = [];

        // Row 1: Top Header
        sheetRows.push(`<row r="1" ht="26" customHeight="1">${cellXml(1, 0, `गौरादह नगरपालिका वडा नं. ${wardNep} (वडा शिक्षा समिति) — छात्रवृत्ति सिफारिस`, 1)}</row>`);
        merges.push('A1:I1');

        // Row 2: Addressee Line 1 + Date
        sheetRows.push(`<row r="2" ht="20" customHeight="1">${cellXml(2, 0, 'श्री छात्रवृत्ति व्यवस्थापन समिति,', 2)}${cellXml(2, 6, `मिति: ${letterDate}`, 3)}</row>`);
        merges.push('A2:F2', 'G2:I2');

        // Row 3: Addressee Line 2
        sheetRows.push(`<row r="3" ht="20" customHeight="1">${cellXml(3, 0, 'गौरादह नगरपालिका, झापा ।', 2)}</row>`);
        merges.push('A3:I3');

        // Row 4: Subject
        sheetRows.push(`<row r="4" ht="24" customHeight="1">${cellXml(4, 0, 'विषयः छात्रवृत्ति सिफारिस सम्बन्धमा ।', 4)}</row>`);
        merges.push('A4:I4');

        // Row 5: Official Paragraph
        sheetRows.push(`<row r="5" ht="64" customHeight="1">${cellXml(5, 0, bodyParagraph, 5)}</row>`);
        merges.push('A5:I5');

        // Row 6: Spacer
        sheetRows.push(`<row r="6" ht="10" customHeight="1"></row>`);

        // Row 7: 9-Column Table Header (matching photo exactly)
        const headers = [
            'क्र.सं.',
            'विद्यार्थीको नाम',
            'ठेगाना',
            'अध्ययनरत शैक्षिक संस्थाको नाम',
            'तह',
            'संकाय',
            'विषय',
            'छात्रवृत्तिको किसिम',
            'सम्पर्क नं.'
        ];
        const headerCells = headers.map((h, ci) => cellXml(7, ci, h, 6)).join('');
        sheetRows.push(`<row r="7" ht="30" customHeight="1">${headerCells}</row>`);

        // Data Rows
        let curRow = 8;
        const safeRows = rowsData.length > 0 ? rowsData : [{
            sn: '१', studentName: '', address: '', schoolName: '', level: '', faculty: '', studySubject: '', kisim: '', contactNo: ''
        }];

        for (const r of safeRows) {
            const vals = [
                [r.sn, 7],
                [r.studentName, 8],
                [r.address, 8],
                [r.schoolName, 8],
                [r.level, 7],
                [r.faculty, 7],
                [r.studySubject, 8],
                [r.kisim, 8],
                [r.contactNo, 7]
            ];
            const maxChars = Math.max(
                String(r.studentName || '').length,
                String(r.schoolName || '').length,
                String(r.kisim || '').length
            );
            const rowHeight = Math.max(24, Math.min(54, 18 + Math.ceil(maxChars / 26) * 14));
            const cells = vals.map(([v, s], ci) => cellXml(curRow, ci, v || '', s)).join('');
            sheetRows.push(`<row r="${curRow}" ht="${rowHeight}" customHeight="1">${cells}</row>`);
            curRow++;
        }

        // Blank Spacer Row + Dual Signatories matching photo
        sheetRows.push(`<row r="${curRow}" ht="20" customHeight="1"></row>`);
        curRow++;
        sheetRows.push(
            `<row r="${curRow}" ht="56" customHeight="1">` +
            cellXml(curRow, 1, secLine, 9) +
            cellXml(curRow, 6, chairLine, 9) +
            `</row>`
        );
        merges.push(`B${curRow}:D${curRow}`, `G${curRow}:I${curRow}`);

        const worksheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheetViews><sheetView workbookViewId="0"/></sheetViews>
  <sheetFormatPr defaultRowHeight="20"/>
  <cols>
    <col min="1" max="1" width="8" customWidth="1"/>
    <col min="2" max="2" width="24" customWidth="1"/>
    <col min="3" max="3" width="24" customWidth="1"/>
    <col min="4" max="4" width="32" customWidth="1"/>
    <col min="5" max="5" width="14" customWidth="1"/>
    <col min="6" max="6" width="15" customWidth="1"/>
    <col min="7" max="7" width="16" customWidth="1"/>
    <col min="8" max="8" width="34" customWidth="1"/>
    <col min="9" max="9" width="16" customWidth="1"/>
  </cols>
  <sheetData>
    ${sheetRows.join('\n    ')}
  </sheetData>
  <mergeCells count="${merges.length}">
    ${merges.map(ref => `<mergeCell ref="${ref}"/>`).join('\n    ')}
  </mergeCells>
  <pageMargins left="0.45" right="0.45" top="0.5" bottom="0.5" header="0.25" footer="0.25"/>
  <pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>
</worksheet>`;

        const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

        const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

        const wbRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

        const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="छात्रवृत्ति सिफारिस" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`;

        return buildStoreZip([
            { name: '[Content_Types].xml', data: contentTypesXml },
            { name: '_rels/.rels', data: rootRelsXml },
            { name: 'xl/_rels/workbook.xml.rels', data: wbRelsXml },
            { name: 'xl/workbook.xml', data: workbookXml },
            { name: 'xl/styles.xml', data: stylesXml },
            { name: 'xl/worksheets/sheet1.xml', data: worksheetXml }
        ]);
    }

    // ── Live Export Modal State & Renderer ──────────────────────────────────
    let currentExportRows = [];
    let currentMeta = {
        wardNep: '१',
        letterDate: '',
        decisionDate: '',
        memberSecretary: '',
        chairperson: ''
    };

    function getDefaultReportDateNep() {
        const mitiEl = document.getElementById('inMiti');
        if (mitiEl && mitiEl.value.trim()) return toNep(mitiEl.value.trim());
        return '';
    }

    function readReportMetaFromInputs() {
        const wardNep = toNep(getActiveWard());
        const dIn = document.getElementById('repInLetterDate');
        const decIn = document.getElementById('repInDecisionDate');
        const secIn = document.getElementById('repInSecName');
        const chairIn = document.getElementById('repInChairName');

        currentMeta = {
            wardNep,
            letterDate: dIn ? dIn.value.trim() : getDefaultReportDateNep(),
            decisionDate: decIn ? decIn.value.trim() : '',
            memberSecretary: secIn ? secIn.value.trim() : '',
            chairperson: chairIn ? chairIn.value.trim() : ''
        };
        return currentMeta;
    }

    function buildRowsFromGlobalDatabase() {
        const fallbackWardNep = toNep(getActiveWard());
        const genRecs = getGeneralScholarshipRecords(window.globalDatabase || []);
        return genRecs.map((rec, idx) => mapRecordToRow(rec, idx, fallbackWardNep));
    }

    function renderReportPreviewDocument() {
        const meta = readReportMetaFromInputs();
        const container = document.getElementById('reportPrintArea');
        if (!container) return;

        const wardNep = escHtml(meta.wardNep);
        const letterDateHtml = meta.letterDate ? escHtml(toNep(meta.letterDate)) : '....................';
        const decisionDateHtml = meta.decisionDate ? escHtml(toNep(meta.decisionDate)) : '.................................';
        const secNameHtml = meta.memberSecretary ? `<div class="rep-sig-person">${escHtml(meta.memberSecretary)}</div>` : '';
        const chairNameHtml = meta.chairperson ? `<div class="rep-sig-person">${escHtml(meta.chairperson)}</div>` : '';

        const countEl = document.getElementById('reportStudentCountBadge');
        if (countEl) {
            countEl.textContent = `जम्मा छात्रवृत्ति (छोरीबुहारी बाहेक): ${toNep(currentExportRows.length)} जना`;
        }

        const rowsHtml = currentExportRows.length === 0
            ? `<tr><td colspan="9" style="text-align:center; padding:18px; color:#718096;">कुनै सामान्य छात्रवृत्ति सिफारिस अभिलेख फेला परेन (छोरीबुहारी छात्रवृत्ति स्वतः अलग गरिएको छ) ।</td></tr>`
            : currentExportRows.map((row, idx) => `
                <tr>
                    <td style="text-align:center;">${escHtml(row.sn)}</td>
                    <td contenteditable="true" data-row-idx="${idx}" data-col-key="studentName">${escHtml(row.studentName)}</td>
                    <td contenteditable="true" data-row-idx="${idx}" data-col-key="address">${escHtml(row.address)}</td>
                    <td contenteditable="true" data-row-idx="${idx}" data-col-key="schoolName">${escHtml(row.schoolName)}</td>
                    <td contenteditable="true" data-row-idx="${idx}" data-col-key="level" style="text-align:center;">${escHtml(row.level)}</td>
                    <td contenteditable="true" data-row-idx="${idx}" data-col-key="faculty" style="text-align:center;">${escHtml(row.faculty)}</td>
                    <td contenteditable="true" data-row-idx="${idx}" data-col-key="studySubject">${escHtml(row.studySubject)}</td>
                    <td contenteditable="true" data-row-idx="${idx}" data-col-key="kisim">${escHtml(row.kisim)}</td>
                    <td contenteditable="true" data-row-idx="${idx}" data-col-key="contactNo" style="text-align:center;">${escHtml(row.contactNo)}</td>
                </tr>
            `).join('');

        container.innerHTML = `
            <div class="rep-sheet">
                <div class="rep-top-brand">
                    <div class="rep-brand-center">
                        <img src="assets/emblem_of_nepal.svg" alt="नेपाल सरकार निशान छाप" class="rep-emblem">
                        <div>
                            <div class="rep-top-title">वडा शिक्षा समितिको सिफारिस</div>
                            <div class="rep-top-sub">गौरादह नगरपालिका वडा नं. ${wardNep}, झापा</div>
                        </div>
                    </div>
                    <div class="rep-top-date">मिति: <span>${letterDateHtml}</span></div>
                </div>

                <div class="rep-addressee">
                    श्री छात्रवृत्ति व्यवस्थापन समिति,<br>
                    गौरादह नगरपालिका, झापा ।
                </div>

                <div class="rep-subject">
                    <span style="color:#c51923;">विषयः</span> छात्रवृत्ति सिफारिस सम्बन्धमा ।
                </div>

                <div class="rep-body">
                    प्रस्तुत विषयमा गौरादह नगरपालिका वडा नं. <strong>${wardNep}</strong> मा स्थायी बसोबास गरी मान्यता प्राप्त सामुदायिक शिक्षण संस्थाहरूमा अध्ययन गरिरहेका विद्यार्थीहरूलाई छात्रवृत्ति वितरण कार्यविधि, २०८१ बमोजिमका छात्रवृत्तिहरू प्रदान गर्नका लागि तोकिएको समयावधिभित्र रितपूर्वक प्राप्त भएका निवेदन तथा आवश्यक कागजातहरू रुजु गरी छात्रवृत्तिका लागि वडा शिक्षा समितिको मिति <strong>${decisionDateHtml}</strong> गतेको निर्णय सहित तपसिल बमोजिम सिफारिस गरिएको व्यहोरा अनुरोध छ ।
                </div>

                <table class="rep-table">
                    <thead>
                        <tr>
                            <th style="width: 5%;">क्र.सं.</th>
                            <th style="width: 14%;">विद्यार्थीको नाम</th>
                            <th style="width: 14%;">ठेगाना</th>
                            <th style="width: 18%;">अध्ययनरत शैक्षिक संस्थाको नाम</th>
                            <th style="width: 8%;">तह</th>
                            <th style="width: 9%;">संकाय</th>
                            <th style="width: 10%;">विषय</th>
                            <th style="width: 13%;">छात्रवृत्तिको किसिम</th>
                            <th style="width: 9%;">सम्पर्क नं.</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rowsHtml}
                    </tbody>
                </table>

                <div class="rep-signatures">
                    <div class="rep-sig-col">
                        <div class="rep-sig-dots">.........................</div>
                        ${secNameHtml}
                        <div class="rep-sig-role">सदस्य सचिव</div>
                        <div class="rep-sig-comm">वडा शिक्षा समिति</div>
                    </div>
                    <div class="rep-sig-col">
                        <div class="rep-sig-dots">.........................</div>
                        ${chairNameHtml}
                        <div class="rep-sig-role">अध्यक्ष</div>
                        <div class="rep-sig-comm">वडा शिक्षा समिति</div>
                    </div>
                </div>
            </div>
        `;

        // Bind inline cell edits back into currentExportRows cleanly
        container.querySelectorAll('td[contenteditable="true"]').forEach(td => {
            td.addEventListener('input', function () {
                const rIdx = parseInt(this.getAttribute('data-row-idx'), 10);
                const key = this.getAttribute('data-col-key');
                if (!isNaN(rIdx) && currentExportRows[rIdx] && key) {
                    currentExportRows[rIdx][key] = (this.textContent || '').trim();
                }
            });
        });
    }

    function openReportExportModal(show = true) {
        const modal = document.getElementById('reportExportModal');
        if (!modal) return;

        if (!show) {
            modal.style.display = 'none';
            return;
        }

        // Seed fresh filtered records from live Abhilekh database
        currentExportRows = buildRowsFromGlobalDatabase();

        const dIn = document.getElementById('repInLetterDate');
        if (dIn && !dIn.value.trim()) dIn.value = getDefaultReportDateNep();

        renderReportPreviewDocument();
        modal.style.display = 'flex';
    }

    function exportExcelWorkbook(useModalEdits = false) {
        const rows = (useModalEdits && currentExportRows.length > 0)
            ? currentExportRows
            : buildRowsFromGlobalDatabase();

        if (!rows || rows.length === 0) {
            alert('निर्यात गर्नका लागि सामान्य छात्रवृत्ति सिफारिस (छोरीबुहारी बाहेक) को अभिलेख फेला परेन । पहिले कम्तिमा एक छात्रवृत्ति सिफारिस तयार गरी सुरक्षित गर्नुहोस् ।');
            return false;
        }

        const meta = useModalEdits
            ? readReportMetaFromInputs()
            : {
                wardNep: toNep(getActiveWard()),
                letterDate: getDefaultReportDateNep(),
                decisionDate: (document.getElementById('repInDecisionDate')?.value.trim()) || '',
                memberSecretary: (document.getElementById('repInSecName')?.value.trim()) || '',
                chairperson: (document.getElementById('repInChairName')?.value.trim()) || ''
            };

        const zipBytes = buildScholarshipXlsxBytes(meta, rows);
        const blob = new Blob([zipBytes], {
            type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        });

        const wardAscii = String(getActiveWard()).replace(/[^0-9a-zA-Z]/g, '') || '1';
        const fileName = `Gauradaha_Ward${wardAscii}_Chhatrabritti_Sifaris.xlsx`;

        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        return true;
    }

    function printReportAsPdf() {
        if (!currentExportRows || currentExportRows.length === 0) {
            currentExportRows = buildRowsFromGlobalDatabase();
        }
        if (currentExportRows.length === 0) {
            alert('PDF / प्रिन्ट गर्नका लागि सामान्य छात्रवृत्ति सिफारिस अभिलेख फेला परेन ।');
            return false;
        }

        renderReportPreviewDocument();

        // Inject temporary landscape @page override strictly while printing this report
        let dynPageStyle = document.getElementById('chhatrabrittiLandscapePageStyle');
        if (!dynPageStyle) {
            dynPageStyle = document.createElement('style');
            dynPageStyle.id = 'chhatrabrittiLandscapePageStyle';
            dynPageStyle.textContent = '@page { size: A4 landscape; margin: 10mm 12mm; }';
            document.head.appendChild(dynPageStyle);
        }

        document.body.classList.add('printing-chhatrabritti-report');

        const cleanup = () => {
            document.body.classList.remove('printing-chhatrabritti-report');
            const st = document.getElementById('chhatrabrittiLandscapePageStyle');
            if (st) st.remove();
            window.removeEventListener('afterprint', cleanup);
        };
        window.addEventListener('afterprint', cleanup);
        setTimeout(cleanup, 15000);

        window.print();
        return true;
    }

    window.ChhatrabrittiExport = Object.freeze({
        getGeneralScholarshipRecords,
        mapRecordToRow,
        buildScholarshipXlsxBytes,
        openReportExportModal,
        renderReportPreviewDocument,
        exportExcelWorkbook,
        printReportAsPdf
    });

    window.openScholarshipReportModal = () => openReportExportModal(true);
    window.closeScholarshipReportModal = () => openReportExportModal(false);
    window.exportScholarshipExcel = (useModalEdits) => exportExcelWorkbook(Boolean(useModalEdits));
    window.printScholarshipPdfReport = () => printReportAsPdf();
    window.refreshScholarshipReportPreview = () => renderReportPreviewDocument();
})(typeof window !== 'undefined' ? window : globalThis);
