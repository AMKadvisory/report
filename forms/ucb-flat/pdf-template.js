// ═══════════════════════════════════════════════════════════
//  forms/ucb-flat/pdf-template.js
//  ► United Commercial Bank PLC. Home Loan Flat Valuation.
//  ► Updated 2026-12-22 to UCBL_Home_Loan_Flat_Template_v2.docx
//    + final report AMK-2092: A4, Times New Roman, margins
//    72pt all round, no header logo, "Page X of Y" footer.
//  ► SELF-CONTAINED — no dependency on pdf-engine.js
// ═══════════════════════════════════════════════════════════
const UCBFlatPDF = {

    async render(formData, _E, mode) {
        const fd = formData || {};
        const LEGACY = {
            submitted_to_name: 'recipient', amk_ref: 'letter_ref',
            flat_space_sft: 'flat_total', land_share_decimal: 'land_share',
            val_parking_amount: 'val_pmv_2'
        };
        const v = (k, fb = '') => {
            let val = fd[k];
            if ((val === undefined || val === null || val === '') && LEGACY[k]) val = fd[LEGACY[k]];
            return (val === undefined || val === null || val === '') ? fb : String(val);
        };
        const num = x => parseFloat(String(x ?? '').replace(/,/g, '')) || 0;
        const fmt = n => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
        const lac = n => 'Tk. ' + (Math.round(n / 1000) / 100).toFixed(2);
        const dt = k => {
            const s = fd[k];
            if (!s) return '';
            const d = new Date(s + (String(s).length === 10 ? 'T00:00:00' : ''));
            return isNaN(d) ? String(s)
                : d.toLocaleDateString('en-US', { month: 'long', day: '2-digit', year: 'numeric' });
        };
        const words = n => {
            n = Math.round(Math.abs(n));
            if (!n) return 'Zero only.';
            const ones = ['','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten','Eleven','Twelve','Thirteen','Fourteen','Fifteen','Sixteen','Seventeen','Eighteen','Nineteen'];
            const tens = ['','','Twenty','Thirty','Forty','Fifty','Sixty','Seventy','Eighty','Ninety'];
            const two = x => x < 20 ? ones[x] : tens[Math.floor(x / 10)] + (x % 10 ? '-' + ones[x % 10] : '');
            const three = x => (x >= 100 ? ones[Math.floor(x / 100)] + ' Hundred' + (x % 100 ? ' ' : '') : '') + (x % 100 ? two(x % 100) : '');
            let out = '';
            const crore = Math.floor(n / 10000000); n %= 10000000;
            const lacN = Math.floor(n / 100000); n %= 100000;
            const thou = Math.floor(n / 1000); n %= 1000;
            if (crore) out += three(crore) + ' Crore ';
            if (lacN) out += two(lacN) + ' Lac ';
            if (thou) out += two(thou) + ' Thousand ';
            if (n) out += three(n) + ' ';
            return out.trim() + ' only.';
        };
        const pageWord = n => {
            const w = ['Zero','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten',
                       'Eleven','Twelve','Thirteen','Fourteen','Fifteen','Sixteen','Seventeen','Eighteen','Nineteen','Twenty'];
            return w[n] || String(n);
        };

        // Valuation tables (recomputed so old drafts still print)
        const age = num(fd.structure_age_years);
        const fsvPct = num(fd.forced_sale_pct) || 80;
        function calcTable(prefix) {
            const area = num(v(prefix + '_area_1')), rate = num(v(prefix + '_rate_1'));
            const parking = num(v(prefix + '_parking_amount'));
            const depPct = num(v(prefix + '_dep_pct')) || (age ? age * 0.5 : 0);
            const flatPmv = area * rate, totalPmv = flatPmv + parking;
            const dep = Math.round(totalPmv * depPct / 100);
            const netPmv = totalPmv - dep;
            const fsv = x => Math.round(x * fsvPct / 100);
            return { area, rate, parking, depPct, flatPmv, totalPmv, dep, netPmv,
                     flatFsv: fsv(flatPmv), parkingFsv: fsv(parking), totalFsv: fsv(totalPmv),
                     depFsv: fsv(dep), netFsv: fsv(netPmv) };
        }

        const PW = 210, PH = 297;
        const ML = 25.4, MR = 25.4, CW = PW - ML - MR;   // 159.2 (72pt margins)
        const MT = 20, BOTTOM = 286;

        const annex = [
            { key: 'ann1', roman: 'I',   title: 'Photograph of Property' },
            { key: 'ann2', roman: 'II',  title: 'Hand Sketch Map' },
            { key: 'ann3', roman: 'III', title: 'Location on Google Map' },
            { key: 'ann4', roman: 'IV',  title: 'QR Code for video of the Property' },
            { key: 'ann5', roman: 'V',   title: 'QR Code for Map of the Property' },
            { key: 'ann6', roman: 'VI',  title: 'Status in Area Master Plan' }
        ];
        const photosOf = k => Array.isArray(fd['_' + k + '_photos']) ? fd['_' + k + '_photos'] : [];
        const includedAnnex = annex.filter(a => photosOf(a.key).length);

        function build(totalPages) {
            const { jsPDF } = window.jspdf;
            const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
            let pageNo = 1;

            const bold = (sz = 10) => { doc.setFont('times', 'bold'); doc.setFontSize(sz); doc.setTextColor(0, 0, 0); };
            const normal = (sz = 10) => { doc.setFont('times', 'normal'); doc.setFontSize(sz); doc.setTextColor(0, 0, 0); };
            const italic = (sz = 10) => { doc.setFont('times', 'italic'); doc.setFontSize(sz); doc.setTextColor(0, 0, 0); };
            const boldItalic = (sz = 10) => { doc.setFont('times', 'bolditalic'); doc.setFontSize(sz); doc.setTextColor(0, 0, 0); };

            function headerFooter() {
                normal(9);
                doc.text(`Page ${pageNo} of ${totalPages || pageNo}`, PW - MR, 290, { align: 'right' });
            }
            function newPage() {
                doc.addPage(); pageNo++; headerFooter();
                return MT;
            }
            function ensure(y, need) { return (y + need > BOTTOM) ? newPage() : y; }

            // Wrapped lines for a cell/paragraph (explicit \n kept)
            function wrap(text, width, sz = 10, style = 'normal') {
                doc.setFont('times', style); doc.setFontSize(sz);
                const out = [];
                String(text ?? '').split('\n').forEach(part => {
                    if (part === '') { out.push(''); return; }
                    doc.splitTextToSize(part, width).forEach(l => out.push(l));
                });
                return out.length ? out : [''];
            }
            const lineH = sz => sz * 0.42;   // ~10pt -> 4.2mm, DOCX single spacing

            function para(y, text, o = {}) {
                const sz = o.size || 10, x = o.x ?? ML, w = o.width ?? CW;
                (o.bold ? bold : o.italic ? italic : normal)(sz);
                const lines = wrap(text, w, sz, o.bold ? 'bold' : o.italic ? 'italic' : 'normal');
                lines.forEach((line, i) => {
                    y = ensure(y, lineH(sz) + 1);
                    const isLast = i === lines.length - 1;
                    if (o.align === 'center') doc.text(line, PW / 2, y, { align: 'center' });
                    else if (o.align === 'right') doc.text(line, x + w, y, { align: 'right' });
                    else if (o.justify && !isLast) doc.text(line, x, y, { align: 'justify', maxWidth: w });
                    else doc.text(line, x, y);
                    if (o.underline) {
                        const tw = doc.getTextWidth(line);
                        const sx = o.align === 'center' ? (PW - tw) / 2 : x;
                        doc.setLineWidth(0.25); doc.line(sx, y + 0.9, sx + tw, y + 0.9);
                    }
                    y += lineH(sz);
                });
                return y + (o.after ?? 1.5);
            }

            function heading(y, text) {          // numbered, bold, underlined, 11pt
                y = ensure(y, 11);
                return para(y + 3.2, text, { size: 11, bold: true, underline: true, after: 0.7 });
            }
            function centerHeading(y, text) {    // centred, bold, underlined, 11pt
                y = ensure(y, 11);
                return para(y + 4.8, text, { size: 11, bold: true, underline: true, align: 'center', after: 1.4 });
            }

            // Label : value table row(s), light borders like the DOCX
            function kvRows(y, rows, labelW = 58) {
                const colonW = 5, valW = CW - labelW - colonW;
                rows.forEach(([label, value]) => {
                    const lLines = wrap(label, labelW - 3, 10);
                    const vLines = wrap(value ?? '', valW - 3, 10);
                    const n = Math.max(lLines.length, vLines.length);
                    const rh = n * lineH(10) + 0.7;
                    y = ensure(y, rh);
                    doc.setDrawColor(215, 215, 215); doc.setLineWidth(0.15);
                    doc.rect(ML, y, labelW, rh);
                    doc.rect(ML + labelW, y, colonW, rh);
                    doc.rect(ML + labelW + colonW, y, valW, rh);
                    normal(10);
                    lLines.forEach((l, i) => doc.text(l, ML + 1.5, y + 3.7 + i * lineH(10)));
                    doc.text(':', ML + labelW + 1.5, y + 3.7);
                    vLines.forEach((l, i) => doc.text(l, ML + labelW + colonW + 1.5, y + 3.7 + i * lineH(10)));
                    y += rh;
                });
                return y;
            }

            // Generic table. cols: [{w, align}], header: [text], rows: [[{t,bold,align}]]
            function table(y, cols, header, rows, o = {}) {
                const sz = o.size || 10;
                const drawRow = (cells, isHeader) => {
                    const wrapped = cells.map((c, i) => {
                        const text = typeof c === 'object' ? c.t : c;
                        return wrap(text ?? '', cols[i].w - 3, sz, (isHeader || (typeof c === 'object' && c.bold)) ? 'bold' : 'normal');
                    });
                    const n = Math.max(...wrapped.map(w => w.length));
                    const rh = n * lineH(sz) + 0.7;
                    y = ensure(y, rh);
                    let x = ML;
                    cells.forEach((c, i) => {
                        doc.setDrawColor(215, 215, 215); doc.setLineWidth(0.15);
                        doc.rect(x, y, cols[i].w, rh);
                        (isHeader || (typeof c === 'object' && c.bold)) ? bold(sz) : normal(sz);
                        const align = (typeof c === 'object' && c.align) || cols[i].align || 'left';
                        wrapped[i].forEach((l, li) => {
                            const tx = align === 'center' ? x + cols[i].w / 2
                                     : align === 'right' ? x + cols[i].w - 1.5 : x + 1.5;
                            doc.text(l, tx, y + 3.7 + li * lineH(sz), { align });
                        });
                        x += cols[i].w;
                    });
                    y += rh;
                };
                if (header) drawRow(header.map(h => ({ t: h, align: 'center' })), true);
                rows.forEach(r => drawRow(r, false));
                return y;
            }

            function numberedList(y, items) {
                items.forEach((item, i) => {
                    const prefix = `${i + 1}.`;
                    const lines = wrap(item, CW - 9, 10);
                    lines.forEach((line, li) => {
                        y = ensure(y, lineH(10) + 1);
                        normal(10);
                        if (li === 0) doc.text(prefix, ML + 2, y);
                        const isLast = li === lines.length - 1;
                        if (!isLast) doc.text(line, ML + 9, y, { align: 'justify', maxWidth: CW - 9 });
                        else doc.text(line, ML + 9, y);
                        y += lineH(10);
                    });
                    y += 0.4;
                });
                return y;
            }

            function drawPhoto(y, photo, w, h) {
                y = ensure(y, h + 8);
                const x = ML + (CW - w) / 2;
                try {
                    const fmtImg = String(photo.dataUrl).startsWith('data:image/png') ? 'PNG' : 'JPEG';
                    doc.addImage(photo.dataUrl, fmtImg, x, y, w, h);
                } catch (e) {
                    doc.setDrawColor(200, 200, 200); doc.rect(x, y, w, h);
                }
                y += h;
                const caption = photo.caption || '';
                if (caption) y = para(y + 4.5, caption, { size: 10, align: 'center', after: 3 });
                else y += 4;
                return y;
            }


            headerFooter();
            let y = MT;

            // ═══ PAGE 1: COVER (no photo, like final report) ═══
            y = para(68, 'INSPECTION, SURVEY & VALUATION REPORT',
                     { size: 18, bold: true, align: 'center', after: 6 });
            y = para(122, 'Reference Account Name: ' + v('reference_account_name'),
                     { size: 11, bold: true, align: 'center', after: 3 });
            y = para(y + 2, 'Reference No: ' + v('reference_no', 'N/A'),
                     { size: 11, bold: true, align: 'center', after: 6 });
            const byLines = v('submitted_by_block',
                'AMK Associates Limited\n68, Khilgaon Chowdhurypara (4th Floor)\nDIT Road, Rampura, Dhaka-1219\nE-mail: amkassociatesbd@gmail.com\nWebsite: www.amkassociatesltd.com\nContact: +88 01841-132714');
            const toLines = [v('submitted_to_name'), v('submitted_to_designation'), v('submitted_to_org'),
                             v('submitted_to_email') ? 'Email: ' + v('submitted_to_email') : '',
                             v('submitted_to_cell') ? 'Cell: ' + v('submitted_to_cell') : '',
                             v('submitted_to_ip') ? 'IP Phone: ' + v('submitted_to_ip') : '']
                            .filter(Boolean).join('\n');
            table(232, [{ w: CW / 2 }, { w: CW / 2 }],
                ['Submitted by:', 'Submitted to:'],
                [[{ t: byLines }, { t: toLines }]]);

            // ═══ PAGE 2: LETTER + 1–4 ═══
            y = newPage();
            y = para(y, 'Bank Ref No: ' + v('bank_ref_no', 'N/A'), { after: 1 });
            y = para(y, 'AMK Ref: ' + v('amk_ref'), { after: 1 });
            y = para(y, 'Date of Print: ' + dt('letter_date'), { after: 5 });
            const recipient = [v('submitted_to_name'), v('submitted_to_designation'),
                               v('recipient_org', 'United Commercial Bank PLC.'),
                               v('recipient_office')].filter(Boolean);
            // Final report: name, designation, bank, branch/office
            const recipLines = [v('submitted_to_name'), v('submitted_to_designation'),
                                v('recipient_org', 'United Commercial Bank PLC.'),
                                v('submitted_to_org') || v('recipient_office')].filter(Boolean);
            recipLines.forEach((line, i) => { y = para(y, line, { bold: i === 0, after: 0.8 }); });
            if (v('recipient_dept') && !v('submitted_to_org')) {
                // template-v2 style addressee block
            }
            if (v('requested_by_name')) {
                y += 2;
                y = para(y, 'Requested By:', { bold: true, after: 1 });
                y = para(y, v('requested_by_name'), { after: 0.8 });
                if (v('requested_by_designation')) y = para(y, v('requested_by_designation'), { after: 1 });
            }
            y += 2;
            y = para(y, 'Dear Sir,', { after: 2 });
            y = para(y, 'Ref. A/C Title: ' + (v('ref_ac_title') || v('reference_account_name')),
                     { size: 11, bold: true, after: 3 });
            y = para(y, `Presenting Valuation Report on Collateral Security to be Mortgaged at ${v('presenting_at')}. Pursuant to your communication through ${v('comm_medium', 'email')}, dated: ${dt('comm_date')}, by ${v('comm_person')}, we, AMK Associates Limited (“AMK”), have conducted the inspection, survey and valuation. Summary of the valuation is as below:`,
                     { justify: true, after: 4 });

            y = heading(y, '1.  Particulars of Loan/Investment Customer:');
            y = kvRows(y, [
                ['Name of the Account', v('borrower_name')],
                ['Name of the Client', v('client_name')],
                ['NID Number', v('client_nid')],
                ['Telephone Number', v('telephone_number')],
                ['Client Address (Present)', v('client_address')]
            ], 56);
            y = heading(y, '2.  Particulars of the Engineers /Surveyor/Valuers conducted the Inspection and Survey of the Flat:');
            y = kvRows(y, [
                ['Name (Surveyor)', v('surveyor_name')],
                ['NID', v('surv_nid_number')],
                ['Designation', v('surv_designation')],
                ['Mobile', v('surv_mobile')]
            ], 56);
            y = heading(y, '3.  Details of the proposed Flat to be mortgaged:');
            const flatRows = [
                ['Name of the Present Flat Owner', v('flat_owner_name')],
                ['Present Flat Owner NID', v('flat_owner_nid_number')],
                ['Present Flat Owner S/O', v('flat_owner_s_o')],
                ['Present Address', v('flat_owner_present_address')],
                ['Permanent Address', v('flat_owner_permanent_address')]
            ];
            if (v('proposed_flat_owner_name') || v('proposed_flat_owner_nid')) {
                flatRows.push(
                    ['Name of the Proposed Flat Owner', v('proposed_flat_owner_name')],
                    ['Proposed Flat Owner NID', v('proposed_flat_owner_nid')],
                    ['Proposed Flat Owner S/O & D/O', v('proposed_flat_owner_s_o')]);
            }
            flatRows.push(['Relation with owner', v('proposed_flat_owner_relation')]);
            if (v('property_address')) flatRows.push(['Address of the Property', v('property_address')]);
            flatRows.push(['Address of the Flat Space', v('flat_address')]);
            y = kvRows(y, flatRows, 56);

            y = heading(y, '4.  Schedule of Flat to be mortgaged');
            {
                const labelW = 34, colW = (CW - labelW) / 5;
                const schedTitle = `Flat Space = ${fmt(num(v('flat_space_sft')))} sft. (approx.) along with Undivided & Undemarcated ${v('land_share_decimal')} decimal Land`;
                y = table(y, [{ w: CW }], null, [[{ t: schedTitle, bold: true }]]);
                const kv2 = (label, value) => {
                    y = table(y, [{ w: labelW }, { w: CW - labelW }], null, [[label, value]]);
                };
                kv2('Mouza', v('mouza_summary'));
                const five = (label, prefix) => {
                    y = table(y, [{ w: labelW }, ...Array(5).fill({ w: colW })], null,
                        [[label, 'CS- ' + v(prefix + '_cs', 'N/A'), 'SA- ' + v(prefix + '_sa', 'N/A'),
                          'RS- ' + v(prefix + '_rs', 'N/A'), 'BS- ' + v(prefix + '_bs', 'N/A'),
                          'DCJ/BRS- ' + v(prefix + '_dcj', 'N/A')]]);
                };
                five('JL No', 'jl_no');
                five('Khatian', 'khatian');
                five('Dag No', 'dag');
                kv2('Mutation & Jote', v('mutation_jote'));
                kv2('S.R.O.', v('sro'));
                kv2('Thana', v('thana_summary'));
                kv2('District', v('district_summary'));
            }

            // ═══ PAGE 3: (a)–(g), 5–11 ═══
            y = newPage();
            const chowVal = (prefix, d, ci) => {
                const val = v(`${prefix}_${d.toLowerCase()}_${ci}`);
                if (val) return val;
                // legacy land chowhoddi field names
                if (prefix === 'chow_land') {
                    const legacy = [d.toLowerCase() + '_deed', 'prop_' + d.toLowerCase() + '_present',
                                    'prop_' + d.toLowerCase() + '_demar', d.toLowerCase() + '_road'][ci];
                    return v(legacy);
                }
                return '';
            };
            y = heading(y, '(a) Surroundings/Chowhoddi of Land:');
            y = table(y, [{ w: 24 }, { w: 36 }, { w: 36 }, { w: 34 }, { w: CW - 130 }],
                ['Direction', 'Chowhoddi in Deed*', 'Present Chowhoddi', 'Demarcation', 'Access Road'],
                ['North', 'South', 'East', 'West'].map(d =>
                    [{ t: d, bold: true }, chowVal('chow_land', d, 0), chowVal('chow_land', d, 1),
                     chowVal('chow_land', d, 2), chowVal('chow_land', d, 3)]));
            if (v('chow_land_note')) y = para(y + 2, v('chow_land_note'), { size: 9, italic: true, after: 2 });
            y = heading(y, '(b) Surroundings/Chowhoddi of the Flat:');
            const flatDeedFilled = ['North', 'South', 'East', 'West'].some(d => chowVal('chow_flat', d, 0));
            if (flatDeedFilled) {
                y = table(y, [{ w: 24 }, { w: 45 }, { w: 45 }, { w: CW - 114 }],
                    ['Direction', 'Chowhoddi in Deed', 'Present Chowhoddi', 'Demarcation'],
                    ['North', 'South', 'East', 'West'].map(d =>
                        [{ t: d, bold: true }, chowVal('chow_flat', d, 0), chowVal('chow_flat', d, 1), chowVal('chow_flat', d, 2)]));
            } else {
                y = table(y, [{ w: 24 }, { w: 67 }, { w: CW - 91 }],
                    ['Direction', 'Present Chowhoddi', 'Demarcation'],
                    ['North', 'South', 'East', 'West'].map(d =>
                        [{ t: d, bold: true }, chowVal('chow_flat', d, 1), chowVal('chow_flat', d, 2)]));
            }
            const inline = (label, value) => {
                y = ensure(y, 8);
                y = para(y + 3.6, label + ' ' + value, { bold: false, after: 1 });
                // bold the label part by overdrawing is complex; keep plain like a line item
            };
            const boldLine = (text) => { y = para(y + 3.1, text, { bold: true, after: 0.4 }); };
            boldLine('(c) Area of Flat Space in deed: ' + v('area_in_deed'));
            boldLine('(d) Description of the Construction of Flat Space: ' + v('flat_construction'));
            boldLine('(e) Approach / Access Road with size: ' + v('flat_accessroad'));
            boldLine('(f) Road Type- Government/Owned/Other: ' + v('flat_road_type'));
            boldLine('(g) Nature of Road- Muddy, Brick or other: ' + v('flat_nature_road'));
            boldLine('5.  Location of The Flat: ' + v('flat_location'));
            boldLine('6.  Importance of The Location: ' + v('flat_importance_location'));
            boldLine('7.  Route for Communication to the Flat to be Mortgaged: ' +
                     v('flat_route_communication').replace(/→/g, '>'));
            boldLine('8.  Possibility of Future Improved or Further Disadvantage Factors: ' + v('flat_future_adv'));

            y = heading(y, "9.  Flat's Physical Observation:");
            const obsRows = [
                ['Classification of Land', 'classification_of_land'],
                ['Nature of Land', 'nature_of_land'],
                ['Present use of Land', 'present_use_of_land'],
                ['Communication Facilities', 'communication_facilities'],
                ['Fitting & Fixture', 'fiting_type'],
                ['Flooring Type', 'flooring_type'],
                ['Demarcation', 'demarcation_obs'],
                ['Shape & Size', 'shape_size'],
                ['Utility Service', 'utility_service'],
                ['Year of Construction', 'year_of_construction'],
                ['Type of Foundation', 'type_of_foundation'],
                ['Distance from the Main Road', 'distance_from_main_road'],
                ['Facing of the Flat', 'facing_of_flat'],
                ['Flat Area', 'flat_area_obs'],
                ['Flat No.', 'flat_no_obs'],
                ['Floor No.', 'floor_no_obs'],
                ['Number of Unit Concern Floor', 'unit_concern_floor']
            ].filter(([, k]) => v(k) !== '');
            // label/value table without colon column, like final report
            obsRows.forEach(([label, k]) => {
                y = table(y, [{ w: 56 }, { w: CW - 56 }], null, [[label, v(k)]]);
            });
            boldLine('10.  Physical Condition of the Flat: ' + v('physical_condition'));
            boldLine('11.  Basis of the Valuation of Flat: ' + v('basis_valuation'));

            // ═══ PAGE 4: 12–17 ═══
            y = newPage();
            boldLine('12.  Percentage of Flat work completed with detail description: ' + v('percentage_completed'));
            y = heading(y, '13.  Summary of Deviation:');
            {
                const labels = { flat_area: 'Flat Area except common space', common_area: 'Common Area',
                                 floor_area: 'Floor Area', plinth_area: 'Plinth Area', parking_area: 'Parking Area' };
                const rowsData = Array.isArray(fd._deviation_rows) ? fd._deviation_rows : [];
                const planProvided = rowsData.some(r => r.plan);
                const rows = rowsData.map((r, i) => [
                    labels[r.key] || r.key,
                    { t: r.deed || '-', align: 'center' },
                    { t: planProvided ? (r.plan || '-') : (i === 2 ? 'Documents not provided' : ''), align: 'center' },
                    { t: r.phys || '-', align: 'center' },
                    { t: planProvided ? (r.dev || '-') : '-', align: 'center' },
                    { t: planProvided ? (r.pct || '-') : '-', align: 'center' }
                ]);
                y = table(y,
                    [{ w: 40 }, { w: 24 }, { w: 28 }, { w: 24 }, { w: 22 }, { w: CW - 138 }],
                    ['Particulars', 'As per Deed\n(sft.)', 'As per Approved\nPlan (sft.)*', 'As per Physical\n(sft.)', 'Deviation\n(sft.)', 'Deviation\n(%)'],
                    [[{ t: 'Particulars', align: 'center' }, { t: 'a', align: 'center' }, { t: 'b', align: 'center' },
                      { t: 'c', align: 'center' }, { t: 'd = (c-b)', align: 'center' }, { t: 'e', align: 'center' }],
                     ...rows]);
                if (v('deviation_note')) y = para(y + 2, v('deviation_note'), { size: 9, italic: true, after: 2 });
            }
            y = heading(y, '14.  Road Measurement:');
            {
                const roadRows = (Array.isArray(fd._road_rows) ? fd._road_rows : [])
                    .filter(r => r.side || r.plan || r.phys)
                    .map(r => [{ t: r.side, align: 'center' }, { t: r.plan, align: 'center' },
                               { t: r.phys, align: 'center' }, { t: r.remarks, align: 'center' }]);
                y = table(y, [{ w: 40 }, { w: 38 }, { w: 38 }, { w: CW - 116 }],
                    ['Road Side', 'According to Plan', 'As per Physical', 'Remarks'],
                    [...roadRows,
                     [{ t: 'Observation (If there is no Road beside building)', bold: true },
                      { t: '', align: 'center' }, { t: '', align: 'center' },
                      { t: v('road_observation', 'N/A'), align: 'center' }]]);
            }
            boldLine('15.  Basis of Valuation of Building & Civil Works: ' + v('basis_building_works'));
            y = heading(y, '16.  Summary of Valuation:');

            const valTables = [
                { prefix: 'val',  title: 'Present Market Value (As per Deed)' },
                { prefix: 'val2', title: 'Present Market Value (As per the Approved Building Plan)' },
                { prefix: 'val3', title: 'After Valuation Value (100% Completion)' }
            ];
            valTables.forEach(({ prefix, title }, idx) => {
                const c = calcTable(prefix);
                if (idx > 0 && !c.totalPmv) return;   // optional tables only when filled
                y = ensure(y, 62);
                y = table(y, [{ w: CW }], null, [[{ t: title, bold: true }]]);
                const desc = v(prefix + '_desc_1') ||
                    `Flat Space to be Mortgaged with undivided & undemarcated proportionate share of Total ${v('land_share_decimal')} Decimal Land with Flat Space Total Floor Covered Area = ${fmt(c.area)} sft. (approx.) along with Water Supply, Corridor, Stair, Lifts, Decoration etc.`;
                const completion = v(prefix + '_completion_pct');
                const rateText = `${fmt(c.rate)} /sft.` + (completion ? ` x ${completion}% Completed` : '');
                const cols = [{ w: 10, align: 'center' }, { w: 70 }, { w: 27, align: 'center' },
                              { w: 26, align: 'right' }, { w: CW - 133, align: 'right' }];
                y = table(y, cols,
                    ['Sl.', 'Particulars', 'Rate in Tk.', 'Present Market\nValue (PMV)\nTK. (Lac)', 'Forced Sale\nValue (FSV)\nTK. (Lac)'],
                    [
                        [{ t: '1', align: 'center' }, desc, { t: rateText, align: 'center' },
                         lac(c.flatPmv), lac(c.flatFsv)],
                        [{ t: '2', align: 'center' }, v(prefix + '_desc_2', 'One Car Parking Space'),
                         { t: 'Lump-Sum', align: 'center' }, lac(c.parking), lac(c.parkingFsv)],
                        [{ t: '', align: 'center' }, { t: 'Total Present Market Value', bold: true, align: 'right' },
                         '', { t: lac(c.totalPmv), bold: true }, { t: lac(c.totalFsv), bold: true }],
                        [{ t: '', align: 'center' }, { t: `Depreciation* @ ${c.depPct}%`, align: 'right' },
                         '', lac(c.dep), lac(c.depFsv)],
                        [{ t: '', align: 'center' }, { t: 'Net Flat Value', bold: true, align: 'right' },
                         '', { t: lac(c.netPmv), bold: true }, { t: lac(c.netFsv), bold: true }]
                    ]);
                y = table(y, [{ w: CW }], null, [
                    [{ t: 'PMV In Word: Taka ' + words(c.netPmv), bold: true }],
                    [{ t: 'FSV In Word: Taka ' + words(c.netFsv), bold: true }]
                ]);
                const note = v('depreciation_note') || (age
                    ? `*Note: As this structure is ${age}-year-old, thus the Depreciation is considered as (${age} x 0.005) x 100 =${c.depPct}% as per the Agreement. Here flat area has been calculated including common area.`
                    : '');
                if (note) y = para(y + 2, note, { size: 9, italic: true, justify: true, after: 4 });
            });

            if (v('observation_comment')) {
                y = heading(y, '17.  Observation/Comment:');
                y = para(y, v('observation_comment'), { justify: true, after: 4 });
            }

            // ═══ PAGE 5: 18–19 + signatures ═══
            y = newPage();
            y = heading(y, '18.  About our overall Valuation:');
            y = numberedList(y, [
                'Physical inspection.',
                'Interview with local people.',
                'Interview with owner.',
                'Market price of recent transfer of property in nearby locality.',
                'Access road & transport facility.',
                'Current economic activity and development features in the locality.',
                'Future prospect of the locality.',
                'Present Market Value has been considered based on various parameters including but not limited to the above. Mentionable that the said value may vary time to time on different aspects or situations which may not match with the basis of present valuation.',
                'In case of Forced Sale Value, the rate is assumed based on the property’s demand, price, marketability and other factors, which may have relation to unforeseen or uncontrollable event that drives to sell the property within a short duration.'
            ]);
            y = heading(y, '19.  Declaration:');
            y = numberedList(y, [
                'The valuation has been performed based on our physical inspection, verification, local market analysis and assessment to the best of our knowledge and all the information provided in this report is based on the property/ land related documents, other necessary documents and information as provided by the concerned Bank/NBFI/Officials/Property Owner/Borrower/Individual (the client). No responsibility is accepted for any errors resulting from incorrect information provided by the client.',
                'The inspection was limited to a visual examination only. So, AMK shall not be held responsible, for any latent defects not apparent during inspection.',
                'AMK’s responsibility is limited to the valuation of the said property only without considering any legal matter related to the property and documents as well.',
                'This report is not a certificate of title or ownership. Legal verification should be undertaken independently.',
                'The valuation reflects the market value on the date of inspection only. No responsibility is accepted for any changes in market conditions thereafter.',
                'Except inspection, survey and valuation of the said property, AMK or any of its Officials has no interest directly or indirectly, at present or in future in any manner whatsoever in the subject matter of this report.',
                'This report is not intended to absolve the concerned parties from their contractual obligations.',
                'This report is confidential and intended only for the named client. AMK accepts no liability to any third party for any loss or damage suffered as a result of reliance on this report.',
                `The report is duly signed by the authorized signatories of AMK and it contains ${totalPages} (${pageWord(totalPages)}) pages.`
            ]);
            y = para(y + 2, 'The report has been prepared based on our physical inspection, verification, necessary documents as provided by concern office/individual, local market analysis and assessment to the best of our knowledge. For any query, please feel free to contact us.',
                     { justify: true, after: 4 });
            y = para(y, 'With best regards,', { after: 8 });

            y = ensure(y, 36);
            const sigCols = [
                { img: photosOf('sign1')[0], name: v('valuer_1_name'), desig: v('valuer_1_designation'), x: ML },
                { img: photosOf('sign2')[0], name: v('valuer_2_name'), desig: v('valuer_2_designation'), x: ML + CW / 2 + 10 }
            ];
            sigCols.forEach(s => {
                if (s.img) {
                    try {
                        const f = String(s.img.dataUrl).startsWith('data:image/png') ? 'PNG' : 'JPEG';
                        doc.addImage(s.img.dataUrl, f, s.x, y, 42, 13);
                    } catch (e) {}
                }
                doc.setDrawColor(0, 0, 0); doc.setLineWidth(0.3);
                doc.line(s.x, y + 15, s.x + 52, y + 15);
                normal(10);
                doc.text(s.name, s.x, y + 19.5);
                doc.text(s.desig, s.x, y + 24);
            });
            y += 32;

            if (includedAnnex.length) {
                y = ensure(y, 8 + Math.ceil(includedAnnex.length / 2) * 5);
                italic(10);
                doc.text('Encl:', ML, y + 4);
                includedAnnex.forEach((a, i) => {
                    const colX = i % 2 === 0 ? ML + 14 : ML + CW / 2 + 8;
                    const rowY = y + 4 + Math.floor(i / 2) * 5;
                    normal(9);
                    doc.text(`${i + 1}. Annexure-${a.roman}`, colX, rowY);
                    doc.text(': ' + a.title.replace(' of the Property', '').replace('Photograph', 'Photo'), colX + 29, rowY);
                });
                y += 6 + Math.ceil(includedAnnex.length / 2) * 5;
            }

            // ═══ ANNEXURES ═══
            const annexHeading = (roman, title) => {
                y = para(y, `Annexure-${roman}: ${title}`,
                         { size: 11, bold: true, italic: true, underline: true, after: 4 });
            };
            if (photosOf('ann1').length) {
                photosOf('ann1').forEach((photo, i) => {
                    if (i % 2 === 0) { y = newPage(); annexHeading('I', 'Photograph of Property'); }
                    y = drawPhoto(y, photo, CW, 92);
                });
            }
            if (photosOf('ann2').length) {
                y = newPage(); annexHeading('II', 'Hand Sketch Map');
                y = para(y, 'Location Map of the Property', { after: 1 });
                y = para(y, 'A/C: ' + v('reference_account_name'), { after: 1 });
                y = para(y, `At Mouza- ${v('mouza_summary')}, P.S- ${v('thana_summary')}, District- ${v('district_summary')}`, { after: 4 });
                y = drawPhoto(y, { ...photosOf('ann2')[0], caption: '' }, CW, 190);
                if (v('ann2_caption')) y = para(y, 'Located: ' + v('ann2_caption'), { align: 'center' });
            }
            if (photosOf('ann3').length) {
                y = newPage(); annexHeading('III', 'Location on Google Map');
                if (v('ann3_coordinate')) y = para(y, 'Location Co-ordinate: ' + v('ann3_coordinate'), { after: 4 });
                photosOf('ann3').forEach(photo => { y = drawPhoto(y, { ...photo, caption: '' }, CW, 92); });
            }
            if (photosOf('ann4').length || photosOf('ann5').length) {
                y = newPage();
                if (photosOf('ann4').length) {
                    annexHeading('IV', 'QR Code for video of the Property');
                    y = drawPhoto(y, { ...photosOf('ann4')[0], caption: '' }, 62, 62);
                    y += 4;
                }
                if (photosOf('ann5').length) {
                    annexHeading('V', 'QR Code for Map of the Property');
                    y = drawPhoto(y, { ...photosOf('ann5')[0], caption: '' }, 62, 62);
                    y += 4;
                }
                y = para(y, 'Instructions for use:', { bold: true, after: 2 });
                ['Download & install any QR Code scanner/reader.',
                 'Scan the attached QR Code.',
                 'Open the link using Google Chrome/any browser.'].forEach(t => {
                    y = ensure(y, 6);
                    doc.circle(ML + 8, y - 1.2, 0.9, 'F');
                    italic(10); doc.text(t, ML + 12, y);
                    y += 5.5;
                });
            }
            if (photosOf('ann6').length) {
                y = newPage(); annexHeading('VI', 'Status in Area Master Plan');
                y = drawPhoto(y, { ...photosOf('ann6')[0], caption: '' }, CW, 185);
                if (v('ann6_caption')) y = para(y, v('ann6_caption'), { align: 'center', after: 1 });
                if (v('ann6_sheet')) y = para(y, v('ann6_sheet'), { align: 'center', after: 3 });
                if (v('ann6_note')) y = para(y, 'Note: ' + v('ann6_note'), { italic: true, justify: true });
            }

            return doc;
        }

        const firstPass = build(0);
        const totalPages = firstPass.getNumberOfPages
            ? firstPass.getNumberOfPages()
            : firstPass.internal.getNumberOfPages();
        const doc = build(totalPages);

        if (mode === 'preview') return doc.output('bloburl');
        const ref = (v('amk_ref') || v('reference_account_name') || 'UCB-Flat')
            .replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-');
        doc.save(`UCB-Flat-${ref}.pdf`);
    }
};
