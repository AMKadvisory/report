// ═══════════════════════════════════════════════════════════
//  forms/lbfl-flat/pdf-template.js
//  ► Edit THIS file to change the LankaBangla (LBFL) Flat PDF.
//  ► SELF-CONTAINED — no dependency on pdf-engine.js
//  Layout follows Lankabangla_Flat_Format_V1.docx + the final
//  AMK-2364 report: A4, Times New Roman, margins L72pt/R54pt,
//  no header/footer.
// ═══════════════════════════════════════════════════════════
const LBFLFlatPDF = {

    async render(formData, _E, mode) {
        const fd = formData || {};

        // ── Value helpers ────────────────────────────────────
        const v = (k, fb = '') => {
            const val = fd[k];
            return (val === undefined || val === null || val === '') ? fb : String(val);
        };
        const num = x => parseFloat(String(x ?? '').replace(/,/g, '')) || 0;
        const fmt = n => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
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
            const lac = Math.floor(n / 100000); n %= 100000;
            const thou = Math.floor(n / 1000); n %= 1000;
            if (crore) out += three(crore) + ' Crore ';
            if (lac) out += two(lac) + ' Lac ';
            if (thou) out += two(thou) + ' Thousand ';
            if (n) out += three(n) + ' ';
            return out.trim() + ' only.';
        };
        const pageWord = n => {
            const w = ['Zero','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten',
                       'Eleven','Twelve','Thirteen','Fourteen','Fifteen','Sixteen','Seventeen','Eighteen','Nineteen','Twenty'];
            return w[n] || String(n);
        };

        // ── Valuation (recomputed so old drafts still print) ─
        const area = num(fd.flat_area_sft), rate = num(fd.flat_rate);
        const parking = num(fd.parking_amount);
        const depPct = num(fd.depreciation_pct);
        const forcedPct = num(fd.forced_sale_pct) || 80;
        const flatAmount = area * rate;
        const totalValue = flatAmount + parking;
        const depAmount = Math.round(totalValue * depPct / 100);
        const netValue = totalValue - depAmount;
        const forcedValue = Math.round(netValue * forcedPct / 100);
        const age = num(fd.structure_age_years);

        // No header/footer (per user request 2026-12-22).

        // ── Page constants (DOCX: L72pt R54pt T72pt B54pt) ──
        const PW = 210, PH = 297;
        const ML = 25.4, MR = 19.05, CW = PW - ML - MR;   // 165.55
        const MT = 21, BOTTOM = 287;

        const annex = [
            { key: 'ann1', roman: 'I',    title: 'Photograph of Property' },
            { key: 'ann2', roman: 'II',   title: 'Hand Sketch Map' },
            { key: 'ann3', roman: 'III',  title: 'Mouza Map' },
            { key: 'ann4', roman: 'IV',   title: 'Location on Google Map' },
            { key: 'ann5', roman: 'V',    title: 'QR Code for video of the Property' },
            { key: 'ann6', roman: 'VI',   title: 'QR Code for Map of the Property' },
            { key: 'ann7', roman: 'VII',  title: 'SRO Mouza Value' },
            { key: 'ann8', roman: 'VIII', title: 'Status in Area Masterplan' }
        ];
        const photosOf = k => Array.isArray(fd['_' + k + '_photos']) ? fd['_' + k + '_photos'] : [];
        const includedAnnex = annex.filter(a => photosOf(a.key).length);

        // ── Document builder (run twice for total page count) ─
        function build(totalPages) {
            const { jsPDF } = window.jspdf;
            const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
            let pageNo = 1;

            const bold = (sz = 10) => { doc.setFont('times', 'bold'); doc.setFontSize(sz); doc.setTextColor(0, 0, 0); };
            const normal = (sz = 10) => { doc.setFont('times', 'normal'); doc.setFontSize(sz); doc.setTextColor(0, 0, 0); };
            const italic = (sz = 10) => { doc.setFont('times', 'italic'); doc.setFontSize(sz); doc.setTextColor(0, 0, 0); };
            const boldItalic = (sz = 10) => { doc.setFont('times', 'bolditalic'); doc.setFontSize(sz); doc.setTextColor(0, 0, 0); };

            function headerFooter() { /* header/footer removed */ }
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
                return para(y + 3.6, text, { size: 11, bold: true, underline: true, after: 0.9 });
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
                    const rh = n * lineH(10) + 0.9;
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
                    const rh = n * lineH(sz) + 0.9;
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

            // ═══ PAGE 1: COVER ═══
            bold(20);
            const title = 'INSPECTION, SURVEY & VALUATION REPORT';
            let titleSize = 20;
            while (doc.getTextWidth(title) > CW && titleSize > 12) { titleSize -= 0.5; bold(titleSize); }
            y = para(y + 4, title, { size: titleSize, bold: true, align: 'center', after: 6 });

            const coverPhoto = photosOf('cover')[0] || photosOf('ann1')[0];
            if (coverPhoto) y = drawPhoto(y, { ...coverPhoto, caption: '' }, CW, 98);
            y += 8;
            y = kvRows(y, [
                ['Reference Account Name', v('reference_account_name')],
                ['Property Address', v('property_address')]
            ], 52);
            y += 14;
            // Submitted by / to
            const byLines = v('submitted_by_block',
                'AMK Associates Limited\n68, Khilgaon Chowdhurypara (4th floor)\nDIT Road, Rampura, Dhaka-1219\nE-mail: amkassociatesbd@gmail.com\nWebsite: www.amkassociatesltd.com\nContact: +88 01841-132714');
            const toLines = [v('submitted_to_name'), v('submitted_to_designation'), v('submitted_to_department'),
                             v('submitted_to_team'), v('submitted_to_org'),
                             v('submitted_to_contact') ? 'Contact: ' + v('submitted_to_contact') : '']
                            .filter(Boolean).join('\n');
            y = table(y, [{ w: CW / 2 }, { w: CW / 2 }],
                ['Submitted by:', 'Submitted to:'],
                [[{ t: byLines }, { t: toLines }]]);
            // header row of that table should be left-aligned like the DOCX
            // (drawn centred above is acceptable; keep consistent)

            // ═══ PAGE 2: SYNOPSIS ═══
            y = newPage();
            y = para(y + 4, 'Synopsis of the Report', { size: 20, bold: true, align: 'center', after: 8 });
            y = kvRows(y, [
                ['A/C Name', v('syn_ac_name') || v('reference_account_name')],
                ['Property Owner', v('syn_property_owner')],
                ["Father's Name", v('syn_father_name')],
                ['Address of Property', v('syn_address') || v('property_address')]
            ], 42);
            y += 10;
            y = centerHeading(y, 'Present Market Value');
            const flatLabel = 'Flat' + (v('flat_nature') ? ` (${v('flat_nature')})` : '');
            y = table(y,
                [{ w: 74 }, { w: 28, align: 'center' }, { w: 30, align: 'right' }, { w: CW - 132, align: 'right' }],
                ['Particulars of the Property\n(Security)', 'Area\n(Sft.)', 'Rate\n(BDT)', 'Amount\n(BDT)'],
                [
                    [flatLabel, area ? fmt(area) : '-', rate ? fmt(rate) : '-', fmt(flatAmount)],
                    ['Car Parking', '-', parking ? fmt(parking) : '-', fmt(parking)],
                    [{ t: 'Total Value', bold: true }, '', '', { t: fmt(totalValue), bold: true }],
                    [`Depreciation*@${depPct}%`, '', '', fmt(depAmount)],
                    [{ t: 'Net Value/Total Present Market Value', bold: true }, '', '', { t: fmt(netValue), bold: true }]
                ]);
            const depNote = v('depreciation_note') || (age
                ? `*Note: Average life of concrete structure has been considered as 70 years. As this structure is ${age}-year-old, thus the Depreciation is considered as (100/70) x ${age} = ${(100 / 70 * age).toFixed(2)} approx. ${depPct}%.`
                : '');
            if (depNote) y = para(y + 3, depNote, { size: 9, italic: true, justify: true, after: 4 });
            y += 4;
            y = centerHeading(y, 'Forced Sale Value');
            y = table(y, [{ w: CW - 42 }, { w: 42, align: 'right' }], null,
                [[`Forced Sale Value (${forcedPct}% of Total Present Market Value)`,
                  { t: 'BDT ' + fmt(forcedValue), bold: true }]]);

            // ═══ PAGE 3: LETTER + 1–5 ═══
            y = newPage();
            y = para(y, 'Ref.: ' + v('letter_ref'), { after: 2 });
            y = para(y, 'Date: ' + dt('letter_date'), { after: 5 });
            const recipient = [v('submitted_to_name'), v('submitted_to_designation'), v('submitted_to_department'),
                               v('submitted_to_team'), v('submitted_to_org')].filter(Boolean);
            recipient.forEach((line, i) => { y = para(y, line, { bold: i === 0, after: 0.8 }); });
            y += 3;
            y = para(y, 'Dear Sir,', { after: 2 });
            if (v('letter_greeting')) y = para(y, v('letter_greeting'), { justify: true, after: 3 });
            y = para(y, 'Ref. A/C Name: ' + (v('syn_ac_name') || v('reference_account_name')),
                     { size: 11, bold: true, after: 3 });
            y = para(y, `Pursuant to your communication through ${v('comm_medium', 'email')}, dated: ${dt('comm_date')}, by ${v('comm_person')}, we, AMK Associates Limited (“AMK”) has conducted the inspection, survey and valuation. Summary of the valuation is as below:`,
                     { justify: true, after: 4 });

            y = centerHeading(y, 'Particulars of Client');
            y = heading(y, '1. Information of the Client:');
            y = kvRows(y, [
                ['Name', v('client_name')],
                ["Father's Name", v('client_father_name')],
                ['NID Number', v('client_nid')]
            ]);
            y = heading(y, '2. Address of the Client:');
            y = kvRows(y, [
                ['Present Address', v('client_present_address')],
                ['Permanent Address', v('client_permanent_address')]
            ]);
            y = heading(y, '3. Contact number of the Client:');
            y = kvRows(y, [['Contact Number', v('client_contact')]]);
            y = centerHeading(y, 'Particular of Engineer/Surveyor/Valuer');
            y = heading(y, '4. Name of the Officer/Surveyor who made physical verification:');
            y = kvRows(y, [
                ['Surveyor Name', v('surveyor_name')],
                ['Designation', v('surveyor_designation')],
                ['NID Number', v('surveyor_nid')],
                ['Contact Number', v('surveyor_contact')],
                ['Report prepared/composed by', v('report_prepared_by')]
            ]);
            y = heading(y, '5. Persons accompanied during visit:');
            y = kvRows(y, [
                ['LBFL', v('accompanied_lbfl')],
                ["Client/Client's representative", v('accompanied_client')],
                ['Owner/Mortgagor of land', v('accompanied_owner')]
            ]);

            // ═══ PAGE 4: 6–12 ═══
            y = newPage();
            y = centerHeading(y, 'Particulars of the Property');
            y = heading(y, '6. Date of Physical Verification:');
            y = para(y, dt('inspection_date'), { x: ML + 8, after: 3 });
            y = heading(y, '7. Address of the Place/Spot:');
            y = para(y, v('property_spot_address') || v('property_address'), { x: ML + 8, after: 3 });
            y = heading(y, '8. Description of the Property:');
            y = para(y, v('property_description'), { x: ML + 8, after: 3 });
            y = heading(y, "9. Owner/Mortgagor's Information:");
            y = kvRows(y, [
                ['Property Owner Name', v('owner_name')],
                ['Father Name', v('owner_father_name')],
                ['Mother Name', v('owner_mother_name')],
                ['Present & Permanent Address', v('owner_address')],
                ['Relationship with Borrower', v('owner_relationship')],
                ['Ownership Category', v('ownership_category')]
            ]);
            y = heading(y, '10. Type of the Property:');
            y = kvRows(y, [
                ['Nature as per Deed', v('nature_as_per_deed')],
                ['Nature as per physical inspection', v('nature_physical')],
                ['Demarcation', v('demarcation')],
                ['Approach road connectivity', v('approach_road')],
                ['Vehicle facility', v('vehicle_facility')],
                ['Availability of utility connection', ''],
                ['    Electricity', v('utility_electricity')],
                ['    Gas', v('utility_gas')],
                ['    Water Supply', v('utility_water')]
            ]);
            y = heading(y, '11. Schedule of the Property:');
            y = kvRows(y, [
                ['Holding No', v('sched_holding_no')],
                ['District', v('sched_district')],
                ['Mouza', v('sched_mouza')],
                ['Thana', v('sched_thana')],
                ['Sub-registrar office', v('sched_sub_registrar')],
                ['Local Authority', v('sched_local_authority')],
                ['J.L. No.', v('sched_jl_no')],
                ['Jote No.', v('sched_jote_no')],
                ['Khatian No.', v('sched_khatian_no')],
                ['Corresponding Dag No.', v('sched_dag_no')],
                ['Deed & date No.', v('sched_deed')]
            ], 46);
            y = heading(y, '12. Proportionate Area of Land:');
            y = kvRows(y, [
                ['As per Deed', v('land_area_deed')],
                ['As per Mutation', v('land_area_mutation')]
            ], 46);

            // ═══ PAGE 5: 13–16 ═══
            y = newPage();
            y = heading(y, '13. Boundaries/Chowhoddi:');
            const chow = (prefix, cols, widths) => {
                const rows = ['North', 'South', 'East', 'West'].map(d =>
                    [d, ...cols.map((_, ci) => v(`${prefix}_${d.toLowerCase()}_${ci}`))]);
                return table(y, widths.map(w => ({ w })), ['Direction', ...cols], rows);
            };
            y = para(y + 4.2, 'a.  Flat:', { bold: true, underline: true, x: ML + 8, after: 1 });
            y = chow('chow_flat', ['Present Chowhoddi', 'Demarcation'], [30, 68, CW - 98]);
            y = para(y + 4.2, 'b.  Land:', { bold: true, underline: true, x: ML + 8, after: 1 });
            y = chow('chow_land', ['Chowhoddi in Deed', 'Present Chowhoddi', 'Demarcation', 'Access Road'],
                     [24, 38, 40, 30, CW - 132]);

            y = heading(y, '14. Other Features of Property:');
            const otherRows = [
                ['Electricity', 'of_electricity'], ['Gas', 'of_gas'], ['Water Supply', 'of_water'],
                ['Sewerage System', 'of_sewerage'], ['Internet', 'of_internet'],
                ['Satellite / Google Location', 'of_satellite'],
                ['Status of access Road for Transports', 'of_access_road'],
                ['Nature of Land', 'of_nature_of_land'], ['Plot Location', 'of_plot_location'],
                ['Description of the Property', 'of_description'],
                ['Usage Restriction', 'of_usage_restriction'],
                ['Possibility of Frequent Flood', 'of_flood'],
                ['Classification of Land', 'of_classification'],
                ['Status in Area Master Plan', 'of_master_plan'],
                ['Current Possession', 'of_possession'],
                ['Present Use of the Property', 'of_present_use'],
                ['Future Prospect', 'of_future_prospect']
            ].filter(([, k]) => v(k) !== '').map(([label, k]) => [label, v(k)]);
            if (otherRows.length) y = kvRows(y, otherRows);

            y = heading(y, '15. Civil Construction of Property:');
            const stories = [v('cc_stories_plan') ? 'a) As per Plan: ' + v('cc_stories_plan') : '',
                             v('cc_stories_physical') ? 'b) As per Physical Inspection: ' + v('cc_stories_physical') : '']
                            .filter(Boolean).join('\n');
            y = kvRows(y, [
                ['Structure Type', v('cc_structure_type')],
                ['Foundation Type', v('cc_foundation_type')],
                ['Number of Stories', stories],
                ['Approval Authority', v('cc_approval_authority')],
                ['Plan No. & Date', v('cc_plan_no_date')],
                ['Occupancy Category', v('cc_occupancy')],
                ['Age of Structure', v('cc_age')],
                ['Shape of Building', v('cc_shape')],
                ['Project Name', v('cc_project_name')],
                ['Developers Name', v('cc_developer')],
                ["Owner's Name in Building Plan", v('cc_owner_in_plan')],
                ['Security Guards', v('cc_security_guards')],
                ['Commercial', v('cc_commercial')],
                ['Garden/Play Area', v('cc_garden')],
                ['Generator Facilities', v('cc_generator')],
                ['Lift Facilities', v('cc_lift')],
                ['Close Circuit Camera (CCTV)', v('cc_cctv')],
                ['Fire Fighting & Emergency Exit', v('cc_fire')],
                ['Front Face of Structure', v('cc_front_face')]
            ]);
            y = heading(y, '16. Location of the land/building (way to visit the property):');
            y = para(y, v('location_way').replace(/→/g, '>'), { x: ML + 8, width: CW - 8, justify: true, after: 3 });

            // ═══ PAGE 6: 17–24 ═══
            y = newPage();
            const simple = (title, key) => {
                y = heading(y, title);
                y = para(y, v(key), { x: ML + 8, width: CW - 8, after: 3 });
            };
            simple('17. Nearest Landmark/ Important place:', 'nearest_landmark');
            simple('18. Present occupancy/possession of the property:', 'present_occupancy');
            simple('19. Importance of the location:', 'importance_location');
            simple('20. Legal aspects of the property/type of property:', 'legal_aspects');
            simple('21. Possibilities of future improvement or future disadvantage factor:', 'future_improvement');
            y = heading(y, '22. Unit Value of the Flat:');
            y = para(y, v('unit_value_display') || ('BDT ' + fmt(rate)), { x: ML + 8, after: 3 });

            y = heading(y, '23. Flat Specification:');
            // Narrow table on the left, like the final report
            {
                const labelW = 52, colonW = 5, valW = 38;
                const rows = [
                    ['Floor Number', v('flat_floor_number')],
                    ['Flat Number', v('flat_number')],
                    ['Direction of Flat', v('flat_direction')],
                    ['Unit as per Plan', v('unit_as_per_plan')],
                    ['Unit as per Physical Inspection', v('unit_as_per_physical')],
                    ['Number of Room', v('no_of_room')],
                    ['No of Dining', v('no_of_dining')],
                    ['No of Drawing Room', v('no_of_drawing')],
                    ['Number of Bathroom', v('no_of_bathroom')],
                    ['Number of Balcony', v('no_of_balcony')]
                ];
                rows.forEach(([label, value]) => {
                    const rh = lineH(10) + 0.9;
                    y = ensure(y, rh);
                    doc.setDrawColor(215, 215, 215); doc.setLineWidth(0.15);
                    doc.rect(ML, y, labelW, rh);
                    doc.rect(ML + labelW, y, colonW, rh);
                    doc.rect(ML + labelW + colonW, y, valW, rh);
                    normal(10);
                    doc.text(label, ML + 1.5, y + 3.7);
                    doc.text(':', ML + labelW + 1.5, y + 3.7);
                    doc.text(String(value), ML + labelW + colonW + valW / 2, y + 3.7, { align: 'center' });
                    y += rh;
                });
            }
            y += 3;
            const areaLabels = { flat_area: 'Flat Area except common space', common_area: 'Common Area',
                                 floor_area: 'Floor Area', plinth_area: 'Plinth Area', parking_area: 'Parking Area' };
            const areaRows = (Array.isArray(fd._area_rows) ? fd._area_rows : [])
                .map(r => [areaLabels[r.key] || r.key, r.plan || '-', r.phys || '-', r.dev || '-', r.pct || '-']);
            if (areaRows.length) {
                y = table(y,
                    [{ w: 55 }, { w: 32, align: 'center' }, { w: 32, align: 'center' },
                     { w: 23, align: 'center' }, { w: CW - 142, align: 'center' }],
                    ['Particulars', 'As per Approved\nPlan (Sft.)', 'As per Physical\n(Sft.)', 'Deviation\n(Sft.)', 'Deviation\n(%)'],
                    areaRows);
            }
            y = ensure(y, 42);
            y = heading(y, '24. Setback Comparison with Approved Plan:');
            const sbRows = (Array.isArray(fd._setback_rows) ? fd._setback_rows : [])
                .filter(r => r.label || r.plan || r.phys)
                .map(r => [{ t: r.label, bold: true },
                           { t: r.plan || '-', align: 'center' },
                           { t: r.phys || '-', align: 'center' },
                           { t: r.dev || '-', align: 'center' }]);
            y = table(y,
                [{ w: 34 }, { w: 42 }, { w: 48 }, { w: CW - 124 }],
                ['Direction', 'As per Approved Plan (Ft.)', 'As per Physical Inspection (Ft.)', 'Deviation (Ft.)'],
                [[{ t: 'Direction', align: 'center' }, { t: 'a', align: 'center' },
                  { t: 'b', align: 'center' }, { t: 'c = b-a', align: 'center' }], ...sbRows]);

            // ═══ PAGE 7: 25–29 ═══
            y = newPage();
            y = ensure(y, 48);
            y = heading(y, '25. Construction Work Completion Percentage (Flat):');
            {
                // Vertical column headers like the final report
                const cols = [26, ...Array(10).fill(11), CW - 26 - 110];
                const heads = ['Floor', 'Structure', 'Brick', 'Wood', 'Metal', 'Plumbing',
                               'Electrical', 'Plaster', 'Gen. Floor', 'Aluminum', 'Paint', 'Work Completion (%)'];
                const headH = 20;
                y = ensure(y, headH + 8);
                let x = ML;
                doc.setDrawColor(215, 215, 215); doc.setLineWidth(0.15);
                heads.forEach((h, i) => {
                    doc.rect(x, y, cols[i], headH);
                    bold(9);
                    if (i === 0 || i === heads.length - 1) {
                        wrap(h, cols[i] - 2, 9, 'bold').forEach((l, li) =>
                            doc.text(l, x + cols[i] / 2, y + headH / 2 - 2 + li * 4, { align: 'center' }));
                    } else {
                        doc.text(h, x + cols[i] / 2 + 1.2, y + headH - 2, { angle: 90 });
                    }
                    x += cols[i];
                });
                y += headH;
                const workRows = (Array.isArray(fd._work_flat_rows) ? fd._work_flat_rows : [])
                    .filter(r => r.floor || (r.values || []).some(val => val));
                (workRows.length ? workRows : [{ floor: '-', values: Array(10).fill('-'), total: '-' }])
                    .forEach(r => {
                        const rh = lineH(10) + 0.9;
                        y = ensure(y, rh);
                        let cx = ML;
                        const cells = [r.floor || '-', ...(r.values || []), r.total || '-'];
                        cells.forEach((c, i) => {
                            doc.setDrawColor(215, 215, 215); doc.setLineWidth(0.15);
                            doc.rect(cx, y, cols[i], rh);
                            i === cells.length - 1 ? bold(10) : normal(10);
                            doc.text(String(c ?? '-'), cx + cols[i] / 2, y + 4, { align: 'center' });
                            cx += cols[i];
                        });
                        y += rh;
                    });
            }

            y = heading(y, '26. Construction Work Completion Percentage (Building):');
            {
                const rows = Array.isArray(fd._work_building_rows) ? fd._work_building_rows : [];
                const c1 = 80, c2 = 40, c3 = CW - c1 - c2;
                y = table(y, [{ w: c1 }, { w: c2, align: 'center' }, { w: c3, align: 'center' }],
                    ['Particulars', 'Work\nCompletion (%)', 'Total Work Completion of the\nBuilding (%)'],
                    rows.map((r, i) => [r.name, r.value || '-',
                        i === Math.floor(rows.length / 2)
                            ? { t: v('building_work_total'), bold: true, align: 'center' } : '']));
            }

            y = heading(y, '27. Value of total securities as per present market rate:');
            {
                const amountX = ML + CW;
                const line = (label, amount, isBold) => {
                    y = ensure(y, 7);
                    isBold ? bold(10) : normal(10);
                    doc.text(label, ML, y + 4);
                    doc.text(amount, amountX, y + 4, { align: 'right' });
                    y += 5.4;
                };
                line(`Flat (${fmt(area)} sqft. X @ Tk. ${fmt(rate)} – per sqft.)`, fmt(flatAmount));
                line('Car Parking', fmt(parking));
                line('Total Value', fmt(totalValue), true);
                line(`Depreciation* @ ${depPct}%`, fmt(depAmount));
                line('Net Present Market Value (BDT)', fmt(netValue), true);
                const note = v('valuation_note') || depNote;
                if (note) y = para(y + 1, note, { size: 9, italic: true, justify: true, after: 3 });
                y = para(y, 'Present Market Value (In Word): ' + words(netValue), { after: 4 });
            }

            y = heading(y, '28. Value of total securities as per forced sale rate:');
            y = para(y, `Forced Sale Value (${forcedPct}% net present market value)`, { after: 1 });
            // amount on the same visual line group, right aligned like final
            bold(10);
            doc.text('BDT ' + fmt(forcedValue), ML + CW, y - lineH(10) - 1, { align: 'right' });
            y = para(y + 1, 'Forced Sale Value (In Word): ' + words(forcedValue), { after: 4 });

            y = heading(y, '29. Price Justification:');
            y = table(y, [{ w: 38 }, { w: CW - 38 }], null, [
                ['Maximum price', v('price_maximum')],
                ['Minimum price', v('price_minimum')],
                ['Recent Buy-Sell', v('price_recent_buy_sell')],
                ['Basis of valuation', v('price_basis')]
            ]);

            // ═══ PAGE 8: 30–31 + signatures ═══
            y = newPage();
            y = heading(y, '30. About our overall Valuation:');
            y = numberedList(y, [
                'Physical inspection and measure, as necessary.',
                'Interview with local people.',
                'Interview with owner.',
                'Market price of recent transfer of property in nearby locality.',
                'Access road and transport facility.',
                'Current economic activity and development features in the locality.',
                'Future prospect of the locality.',
                'Present Market Value has been considered based on various parameters including but not limited to the above. Mentionable here that the said value may vary time to time on different aspects or situations which may not match with the basis of present valuation.',
                'In case of Forced Sale Value, the rate is assumed based on the property’s demand, price, marketability and other factors, which may have relation to unforeseen or uncontrollable event that drives to sell the property within a short duration.'
            ]);
            y = heading(y, '31. Declaration:');
            y = numberedList(y, [
                'The valuation has been performed based on our physical inspection, verification, local market analysis and assessment to the best of our knowledge and all the information provided in this report is based on the property/ land related documents, other necessary documents and information as provided by the concerned Bank/NBFI/Officials/Property Owner/Borrower/Individual (the client). No responsibility is accepted for any errors resulting from incorrect information provided by the client.',
                'The inspection was limited to a visual examination only. So, AMK shall not be held responsible, for any latent defects not apparent during inspection.',
                'AMK’s responsibility is limited to the valuation of the said property only without considering any legal matter related to the property and documents as well.',
                'This report is not a certificate of title or ownership. Legal verification should be undertaken independently.',
                'The valuation reflects the market value on the date of inspection only. No responsibility is accepted for any changes in market conditions thereafter.',
                'Except inspection, survey and valuation of the said property, AMK or any of its Officials has no interest directly or indirectly, at present or in near future in any manner whatsoever in the subject matter of this report.',
                'This report is not intended to absolve the concerned parties from their contractual obligations.',
                'This report is confidential and intended only for the named client. AMK accepts no liability to any third party for any loss or damage suffered as a result of reliance on this report.',
                `The report is duly signed by the authorized signatories of AMK and it contains ${totalPages} (${pageWord(totalPages)}) pages.`
            ]);
            y = para(y + 2, 'The report has been prepared based on our physical inspection, verification, necessary documents as provided by concern office/individual, local market analysis and assessment to the best of our knowledge.',
                     { justify: true, after: 3 });
            y = para(y, 'Necessary attachments are enclosed herewith for your record and perusal.', { justify: true, after: 3 });
            y = para(y, 'For any query, please feel free to contact us.', { after: 3 });
            y = para(y, 'With best regards,', { after: 6 });

            // Signatures
            y = ensure(y, 34);
            const sigCols = [
                { img: photosOf('sign1')[0], name: v('sign1_name'), desig: v('sign1_designation'), x: ML },
                { img: photosOf('sign2')[0], name: v('sign2_name'), desig: v('sign2_designation'), x: ML + CW / 2 + 10 }
            ];
            sigCols.forEach(s => {
                if (s.img) {
                    try {
                        const f = String(s.img.dataUrl).startsWith('data:image/png') ? 'PNG' : 'JPEG';
                        doc.addImage(s.img.dataUrl, f, s.x, y, 42, 14);
                    } catch (e) {}
                }
                normal(10);
                doc.text(s.name, s.x, y + 19);
                doc.text(s.desig, s.x, y + 23.5);
            });
            y += 30;

            // Enclosures (only annexures actually included)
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

            // I: photographs, 2 per page
            if (photosOf('ann1').length) {
                photosOf('ann1').forEach((photo, i) => {
                    if (i % 2 === 0) { y = newPage(); annexHeading('I', 'Photograph of Property'); }
                    y = drawPhoto(y, photo, CW, 92);
                });
            }
            // II: hand sketch map
            if (photosOf('ann2').length) {
                y = newPage(); annexHeading('II', 'Hand Sketch Map');
                y = para(y, 'Location Map of the Property', { after: 1 });
                y = para(y, 'A/C: ' + (v('syn_ac_name') || v('reference_account_name')), { after: 1 });
                y = para(y, `At Mouza- ${v('sched_mouza')}, P.S- ${v('sched_thana')}, District- ${v('sched_district')}`, { after: 4 });
                y = drawPhoto(y, { ...photosOf('ann2')[0], caption: '' }, CW, 190);
                if (v('ann2_caption')) y = para(y, 'Located: ' + v('ann2_caption'), { align: 'center' });
            }
            // III: mouza map
            if (photosOf('ann3').length) {
                y = newPage(); annexHeading('III', 'Mouza Map');
                y = para(y, 'A/C: ' + (v('syn_ac_name') || v('reference_account_name')), { after: 1 });
                y = para(y, `At Mouza- ${v('sched_mouza')}, P.S- ${v('sched_thana')}, District- ${v('sched_district')}`, { after: 4 });
                y = drawPhoto(y, photosOf('ann3')[0], CW, 190);
                if (v('ann3_caption')) y = para(y, v('ann3_caption'), { align: 'center' });
            }
            // IV: google map (up to 2, stacked)
            if (photosOf('ann4').length) {
                y = newPage(); annexHeading('IV', 'Location on Google Map');
                if (v('ann4_coordinate')) y = para(y, 'Location Co-ordinate: ' + v('ann4_coordinate'), { after: 4 });
                photosOf('ann4').forEach(photo => { y = drawPhoto(y, { ...photo, caption: '' }, CW, 92); });
            }
            // V + VI: QR codes on one page
            if (photosOf('ann5').length || photosOf('ann6').length) {
                y = newPage();
                if (photosOf('ann5').length) {
                    annexHeading('V', 'QR Code for video of the Property');
                    y = drawPhoto(y, { ...photosOf('ann5')[0], caption: '' }, 62, 62);
                    y += 4;
                }
                if (photosOf('ann6').length) {
                    annexHeading('VI', 'QR Code for Map of the Property');
                    y = drawPhoto(y, { ...photosOf('ann6')[0], caption: '' }, 62, 62);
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
            // VII: SRO mouza value
            if (photosOf('ann7').length) {
                y = newPage(); annexHeading('VII', 'SRO Mouza Value');
                photosOf('ann7').forEach(photo => { y = drawPhoto(y, photo, CW, 110); });
            }
            // VIII: master plan
            if (photosOf('ann8').length) {
                y = newPage(); annexHeading('VIII', 'Status in Area Master Plan');
                y = drawPhoto(y, { ...photosOf('ann8')[0], caption: '' }, CW, 185);
                if (v('ann8_caption')) y = para(y, v('ann8_caption'), { align: 'center', after: 1 });
                if (v('ann8_sheet')) y = para(y, v('ann8_sheet'), { align: 'center', after: 3 });
                if (v('ann8_note')) y = para(y, 'Note: ' + v('ann8_note'), { italic: true, justify: true });
            }

            return doc;
        }

        // Two passes so "Page X of Y" and the declaration page count are exact
        const firstPass = build(0);
        const totalPages = firstPass.getNumberOfPages
            ? firstPass.getNumberOfPages()
            : firstPass.internal.getNumberOfPages();
        const doc = build(totalPages);

        if (mode === 'preview') return doc.output('bloburl');
        const ref = (v('letter_ref') || v('reference_account_name') || 'LBFL-Flat')
            .replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-');
        doc.save(`LBFL-Flat-${ref}.pdf`);
    }
};
