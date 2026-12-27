// ═══════════════════════════════════════════════════════════
//  forms/lbfl-land/model.js
//  LankaBangla Finance PLC (LBFL) Land & Building and Land-only
//  reports. Structure/format from
//  Lankabangla_Land___Buliding_Format_V1.docx (A4, Times,
//  margins L72/R54/T72/B54pt, footer "Page X of Y", no header).
//  Land-only drops every building section/table/row.
//  Unauthorized-plan rule (user, 2026-12-27): when the building
//  plan is not authorized, the building value is still shown in
//  the Basis of Valuation table (and noted in the totals), but
//  it is NOT added into Total Present Market / Forced Sale
//  Value — the total is land only.
// ═══════════════════════════════════════════════════════════
const LBFLLandModel = (() => {
    const num = v => { const n = parseFloat(String(v ?? '').replace(/,/g, '')); return isNaN(n) ? 0 : n; };
    const fmt = v => Math.round(num(v)).toLocaleString('en-US');
    const fmt2 = v => num(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const dt = v => {
        if (!v) return '';
        const d = new Date(v + 'T00:00:00');
        // 'December 06, 2026' (hand-made report format)
        return isNaN(d) ? v : d.toLocaleDateString('en-US', { month: 'long', day: '2-digit', year: 'numeric' });
    };
    const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
    const ANNEX = ['Photograph of Property', 'Hand Sketch Map', 'Mouza Map',
        'Location on Google Map', 'QR Code for video of the Property',
        'QR Code for Map of the Property', 'SRO Mouza Value', 'Status in Area Master Plan'];

    function inWords(n) {
        n = Math.round(Math.abs(num(n)));
        if (!n) return 'Zero';
        const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
            'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
        const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
        const two = x => x < 20 ? ones[x] : tens[Math.floor(x / 10)] + (x % 10 ? '-' + ones[x % 10] : '');
        const three = x => (x >= 100 ? ones[Math.floor(x / 100)] + ' Hundred' + (x % 100 ? ' ' : '') : '') + (x % 100 ? two(x % 100) : '');
        const parts = [];
        const crore = Math.floor(n / 1e7), lac = Math.floor(n % 1e7 / 1e5),
              thou = Math.floor(n % 1e5 / 1e3), rest = n % 1000;
        if (crore) parts.push(three(crore) + ' Crore');
        if (lac) parts.push(two(lac) + ' Lac');
        if (thou) parts.push(two(thou) + ' Thousand');
        if (rest) parts.push(three(rest));
        return parts.join(' ');
    }
    const pageWord = n => inWords(n);

    const F = (key, label, type) => ({ key, label, type: type || 'text' });
    const GROUPS = [
        { title: 'Client', fields: [
            F('client_name', 'Client Name'), F('client_father', "Father's Name"),
            F('client_nid', 'NID Number'), F('client_address', 'Present & Permanent Address', 'textarea'),
            F('client_contact', 'Contact Number')] },
        { title: 'Surveyor', fields: [
            F('surveyor_name', 'Surveyor Name'), F('surveyor_desig', 'Designation'),
            F('surveyor_nid', 'NID Number'), F('surveyor_contact', 'Contact Number'),
            F('prepared_by', 'Report Prepared/Composed By'),
            F('acc_lbfl', 'Accompanied: LBFL'), F('acc_client', "Accompanied: Client/Client's Representative"),
            F('acc_owner', 'Accompanied: Owner/Mortgager of Land')] },
        { title: 'Property & Owner', fields: [
            F('inspection_date', 'Date of Physical Verification', 'date'),
            F('property_address', 'Address of the Place/Spot', 'textarea'),
            F('property_description', 'Description of the Property'),
            F('owner_name', 'Property Owner Name'), F('owner_father', 'Father Name'),
            F('owner_mother', 'Mother Name'), F('owner_address', 'Present & Permanent Address', 'textarea'),
            F('owner_relation', 'Relationship with Borrower'), F('ownership_category', 'Ownership Category')] },
        { title: 'Type of Property', fields: [
            F('nature_deed', 'Nature as per Deed'), F('nature_physical', 'Nature as per Physical Inspection'),
            F('demarcation', 'Demarcation'), F('approach_road', 'Approach Road Connectivity'),
            F('vehicle_facility', 'Vehicle Facility'), F('electricity', 'Electricity'),
            F('gas', 'Gas'), F('water', 'Water Supply')] },
        { title: 'Schedule of Property', fields: [
            F('holding_no', 'Holding No'), F('district', 'District'), F('mouza', 'Mouza'),
            F('thana', 'Thana'), F('sro', 'Sub-Registrar Office'), F('local_authority', 'Local Authority'),
            F('jl_no', 'J.L. No.'), F('jote_no', 'Jote No.'), F('khatian_no', 'Khatian No.'),
            F('dag_no', 'Corresponding Dag No.'), F('mutation_khatian', 'Mutation Khatian No.'),
            F('deed_no', 'Deed & Date No.')] },
        { title: 'Area of Land', fields: [
            F('area_deed', 'As per Deed (Decimal)'), F('area_mutation', 'As per Mutation (Decimal)'),
            F('area_possession', 'As per Actual Possession (Decimal)'),
            F('area_note', 'Area Note', 'textarea')] },
        { title: 'Location & Legal', fields: [
            F('location_way', 'Location (Way to Visit the Property)', 'textarea'),
            F('nearest_landmark', 'Nearest Landmark / Important Place', 'textarea'),
            F('occupancy', 'Present Occupancy/Possession'),
            F('importance', 'Importance of the Location', 'textarea'),
            F('legal_aspect', 'Legal Aspect (Freehold/Leasehold)'),
            F('future_prospect', 'Future Improvement / Disadvantage Factor', 'textarea'),
            F('unit_price_text', 'Unit Price/Value of the Land (Text)')] },
        { title: 'Price Reference', fields: [
            F('price_max', 'Maximum Price'), F('price_min', 'Minimum Price'),
            F('price_recent', 'Recent Buy-Sell', 'textarea'),
            F('price_basis', 'Basis of Valuation', 'textarea')] },
        { title: 'Annexure Captions', fields: [
            F('ann_sketch_caption', 'Hand Sketch Caption'), F('ann_mouza_caption', 'Mouza Map Caption'),
            F('ann_coordinate', 'Location Co-ordinate'),
            F('ann_master_caption', 'Master Plan Caption'), F('ann_master_sheet', 'Master Plan Sheet No.')] },
    ];

    function compute(fd) {
        const landOnly = isLandOnly(fd);
        const landArea = num(fd.land_area) || num(fd.area_deed);
        const landRate = num(fd.land_rate);
        const landValue = Math.round(landArea * landRate);
        const rows = (fd.building_rows || []).map(r => {
            const area = num(r.area), cost = num(r.cost), pct = r.pct === '' || r.pct == null ? 100 : num(r.pct);
            const value = r.value !== '' && r.value != null ? Math.round(num(r.value))
                : Math.round(area * cost * pct / 100);
            return { ...r, area, cost, pct, value };
        });
        const constructionValue = rows.reduce((s, r) => s + r.value, 0);
        const depPct = num(fd.depreciation_pct);
        const depreciation = Math.round(constructionValue * depPct / 100);
        const buildingValue = landOnly ? 0 : constructionValue - depreciation;
        const authorized = landOnly ? false : fd.building_authorized !== false && fd.building_authorized !== 'no';
        const countedBuilding = authorized ? buildingValue : 0;
        const fsvPct = fd.fsv_pct === '' || fd.fsv_pct == null ? 80 : num(fd.fsv_pct);
        const pmv = landValue + countedBuilding;
        const fsv = Math.round(pmv * fsvPct / 100);
        return { landOnly, landArea, landRate, landValue, rows, constructionValue,
                 depPct, depreciation, buildingValue, authorized, countedBuilding,
                 fsvPct, pmv, fsv,
                 landFsv: Math.round(landValue * fsvPct / 100),
                 buildingFsv: Math.round(countedBuilding * fsvPct / 100) };
    }

    const P = (text, o) => ({ t: 'para', text, ...(o || {}) });
    // Format per AMK-2636 (LBFL hand-made report, 2026-12-27): Times New Roman,
    // dark text, light khaki table borders, numbered section headings,
    // one blank line (≈12pt) between blocks, annexure photos 2 per page
    // (6.23"×4"), heading repeated on every annexure page, captions UNDER
    // the picture.
    const kv = (rows, o) => ({ t: 'kv', rows, labelW: 58.6, ...(o || {}) });
    const val = (fd, k) => fd[k] || '';
    const isNumText = v => /^\s*[\d,]+(\.\d+)?\s*$/.test(String(v || ''));

    // Land-only: the Land form, OR a report whose description is plain "Land"
    // (AMK-2793 was made from the L&B form with description "Land" and still
    // printed building rows/tables — land reports never show building info).
    function isLandOnly(fd) {
        if (fd._formType === 'lbfl-land') return true;
        const d = String(fd.property_description || '').trim();
        return !!d && /\bland\b/i.test(d) && !/build|structure|flat|house/i.test(d);
    }

    function synopsisTable(fd, c, forced) {
        const rows = [[
            { t: 'Land', align: 'left' }, val(fd, 'nature_deed'),
            c.landArea ? fmt2(c.landArea) + ' Dec' : '',
            forced ? fmt(c.landRate * c.fsvPct / 100) : fmt(c.landRate),
            { t: 'BDT ' + fmt(forced ? c.landFsv : c.landValue), align: 'right' }]];
        if (!c.landOnly) {
            const shown = forced ? Math.round(c.buildingValue * c.fsvPct / 100) : c.buildingValue;
            rows.push([{ t: 'Building' + (c.authorized ? '' : ' (Not Considered*)'), align: 'left' }, '-', '-', '-',
                { t: 'BDT ' + fmt(shown), align: 'right' }]);
        }
        rows.push([{ t: forced ? 'Total Distressed Value' : 'Total Market Value', bold: true, span: 4, align: 'right' },
            { t: 'BDT ' + fmt(forced ? c.fsv : c.pmv), bold: true, align: 'right' }]);
        return { t: 'table', size: 10, cols: [33.1, 33.1, 33.1, 33.1, 33.15],
            header: ['Security', 'Nature', 'Area\n(Decimal/Sft.)', 'Rate\n(BDT)', 'Amount'], rows };
    }

    // ── photo layout helpers (sizes in mm, as in the hand-made report) ──
    const BOX = { photo: [158.2, 101.6], half: [76.2, 101.6], map: [158.2, 177.8], qr: [50.8, 50.8] };
    const isPortrait = p => p && p._w && p._h && p._h > p._w * 1.05;
    // Annexure-I: landscape photo = one full-width row; two portrait photos
    // in a row = side by side (South/West side view). 2 rows per page.
    function photoRows(list) {
        const rows = [];
        for (let i = 0; i < list.length; i++) {
            const p = list[i];
            if (!p || !p.dataUrl) continue;
            if (isPortrait(p) && isPortrait(list[i + 1])) {
                rows.push([p, list[i + 1]].map(x => ({ src: x.dataUrl, box: BOX.half, fit: 'cover', caption: x.caption || '' })));
                i++;
            } else if (isPortrait(p)) {
                rows.push([{ src: p.dataUrl, box: BOX.half, fit: 'cover', caption: p.caption || '' }]);
            } else {
                rows.push([{ src: p.dataUrl, box: BOX.photo, fit: 'cover', caption: p.caption || '' }]);
            }
        }
        return rows;
    }

    function buildBlocks(fd, totalPages) {
        const c = compute(fd);
        const b = [];
        let hn = 0;
        const H = text => ({ t: 'heading', text, num: ++hn });          // "1. Information of the Client:"
        const HC = text => ({ t: 'heading', text, center: true });       // centred section title
        const V = (text, o) => P(text, { after: 12, ...(o || {}) });      // value line + blank line
        const unauthNote = '*The building plan is not authorized; therefore the building value shown above has not been considered in the total value. The total value comprises land value only.';

        // ── Synopsis (page 2) ──
        b.push({ t: 'pagebreak' });
        b.push(P('Synopsis of the Report', { size: 20, bold: true, align: 'center', before: 0, after: 40 }));
        b.push({ t: 'table', size: 11, noBorder: true, center: true, cols: [42.8, 6.4, 116.3], header: null, gap: 36, rows: [
            ['A/C Name', ':', val(fd, 'reference_account_name')],
            ['Property Owner', ':', val(fd, 'owner_name')],
            ["Father’s Name", ':', val(fd, 'owner_father')],
            ['Address of Property', ':', val(fd, 'property_address')]].map(r => r.map(x => ({ t: x, bold: true, align: 'left' }))) });
        b.push(HC('Present Market Value'));
        b.push(synopsisTable(fd, c, false));
        b.push(HC('Forced Sale Value'));
        b.push(synopsisTable(fd, c, true));
        if (!c.landOnly && !c.authorized)
            b.push(P(unauthNote, { italic: true, size: 9, justify: true }));

        // ── Letter (page 3) ──
        b.push({ t: 'pagebreak' });
        b.push(P('Ref.: ' + val(fd, 'letter_ref'), { after: 11 }));
        b.push(P('Date: ' + dt(fd.letter_date), { after: 11 }));
        const toLines = (fd.submitted_to_block || '').split('\n').filter(s => s.trim());
        toLines.forEach((line, i) => b.push(P(line, { bold: i === 0, after: i === toLines.length - 1 ? 22 : 0 })));
        b.push(P('Ref. A/C Name: ' + val(fd, 'reference_account_name'), { size: 11, bold: true, align: 'center', after: 11 }));
        b.push(P('Dear Sir,', { after: 11 }));
        b.push(P('Greetings from AMK Associates Limited and Thank You very much for referring us!', { after: 11 }));
        b.push(P('Pursuant to your communication through ' + (fd.comm_medium || 'email').toLowerCase() +
            ', dated: ' + dt(fd.comm_date) + (fd.comm_person ? ', by ' + fd.comm_person : '') +
            ', we, AMK Associates Limited (‘‘AMK’’) has conducted the inspection, survey and valuation. Summary of the valuation is as below:',
            { justify: true, after: 12 }));

        b.push(HC('Particulars of Client'));
        b.push(H('Information of the Client:'));
        b.push(kv([['Name', val(fd, 'client_name')], ["Father’s Name", val(fd, 'client_father')],
                   ['NID Number', val(fd, 'client_nid')]]));
        b.push(H('Address of the Client:'));
        b.push(kv([['Present & Permanent Address', val(fd, 'client_address')]]));
        b.push(H('Contact number of the Client:'));
        b.push(kv([['Contact Number', val(fd, 'client_contact')]]));

        b.push(HC('Particular of Engineer/Surveyor/Valuer'));
        b.push(H('Name of the Officer/Surveyor who made physical verification:'));
        b.push(kv([['Surveyor Name', val(fd, 'surveyor_name')], ['Designation', val(fd, 'surveyor_desig')],
                   ['NID Number', val(fd, 'surveyor_nid')], ['Contact Number', val(fd, 'surveyor_contact')],
                   ['Report prepared/composed by', val(fd, 'prepared_by')]]));
        b.push(H('Persons accompanied during visit:'));
        b.push(kv([['LBFL', val(fd, 'acc_lbfl')],
                   ["Client/Client’s representative", val(fd, 'acc_client')],
                   ['Owner/Mortgager of land', val(fd, 'acc_owner')]]));

        // ── Particulars of the Property (new page, as in the hand-made report) ──
        b.push({ t: 'pagebreak' });
        b.push(HC('Particulars of the Property'));
        b.push(H('Date of Physical Verification:'));
        b.push(V(dt(fd.inspection_date), { indent: 6.35 }));
        b.push(H('Address of the Place/Spot:'));
        b.push(V(val(fd, 'property_address'), { indent: 6.35 }));
        b.push(H('Description of the Property:'));
        b.push(V(val(fd, 'property_description') || (c.landOnly ? 'Land' : 'Land & Building'), { indent: 6.35 }));
        b.push(H("Owner/Mortgagor’s Information:"));
        b.push(kv([['Property Owner Name', val(fd, 'owner_name')], ['Father Name', val(fd, 'owner_father')],
                   ['Mother Name', val(fd, 'owner_mother')],
                   ['Present & Permanent Address', val(fd, 'owner_address')],
                   ['Relationship with Borrower', val(fd, 'owner_relation')],
                   ['Ownership Category', val(fd, 'ownership_category')]]));
        b.push(H('Type of the Property:'));
        b.push(kv([['Nature as per Deed', val(fd, 'nature_deed')],
                   ['Nature as per physical inspection', val(fd, 'nature_physical')],
                   ['Demarcation', val(fd, 'demarcation')],
                   ['Approach road connectivity', val(fd, 'approach_road')],
                   ['Vehicle facility', val(fd, 'vehicle_facility')],
                   { span: 'Availability of utility connection' },
                   ['Electricity', val(fd, 'electricity')], ['Gas', val(fd, 'gas')],
                   ['Water Supply', val(fd, 'water')]]));
        b.push(H('Schedule of the Property:'));
        const schedRows = [];
        if (fd.holding_no) schedRows.push(['Holding No', val(fd, 'holding_no')]);
        schedRows.push(['District', val(fd, 'district')],
            ['Mouza', val(fd, 'mouza')], ['Thana', val(fd, 'thana')],
            ['Sub-registrar office', val(fd, 'sro')], ['Local Authority', val(fd, 'local_authority')],
            ['J.L. No.', val(fd, 'jl_no')], ['Jote No.', val(fd, 'jote_no')],
            ['Khatian No.', val(fd, 'khatian_no')], ['Corresponding Dag No.', val(fd, 'dag_no')]);
        if (fd.mutation_khatian) schedRows.push(['Mutation Khatian No.', val(fd, 'mutation_khatian')]);
        schedRows.push(['Deed & date No.', val(fd, 'deed_no')]);
        b.push(kv(schedRows));
        b.push(H('Area of Land:'));
        const star = fd.area_note ? '*' : '';
        b.push(kv([['As per Deed' + star, fd.area_deed ? fmt2(fd.area_deed) + ' Decimal' : ''],
                   ['As per Mutation' + star, fd.area_mutation ? fmt2(fd.area_mutation) + ' Decimal' : ''],
                   ['As per Actual Possession', fd.area_possession ? fmt2(fd.area_possession) + ' Decimal' : '']],
                  { labelW: 45.9, gap: fd.area_note ? 0 : 12 }));
        if (fd.area_note) b.push(P((/^\*/.test(fd.area_note) ? '' : '*Note: ') + fd.area_note, { italic: true, size: 9, justify: true, after: 12 }));
        b.push(H('Boundaries/Chowhoddi of the land:'));
        const chow = fd.chow || {};
        b.push({ t: 'table', size: 10, cols: [23.7, 27, 46, 28.6, 40.1],
            header: ['Direction', 'Chowhoddi in Deed', 'Present Chowhoddi', 'Demarcation', 'Access Road'],
            borderColor: 'C3BD96',
            rows: ['North', 'South', 'East', 'West'].map(d => {
                const r = chow[d.toLowerCase()] || {};
                return [{ t: d, bold: true, align: 'left' }, r.deed || '', r.present || '', r.demarcation || '', r.road || ''];
            }) });
        const paraField = (label, text) => { b.push(H(label)); b.push(V(text, { justify: true, indent: 6.35 })); };
        paraField(c.landOnly ? 'Location of the land (way to visit the property):'
                             : 'Location of the land/building (way to visit the property):', val(fd, 'location_way'));
        paraField('Nearest Landmark/ Important place:', val(fd, 'nearest_landmark'));
        paraField('Present occupancy/possession of the property:', val(fd, 'occupancy'));
        paraField('Importance of the location:', val(fd, 'importance'));
        paraField('Legal aspects of the property/type of property:', val(fd, 'legal_aspect'));
        paraField('Possibilities of future improvement or future disadvantage factor:', val(fd, 'future_prospect'));
        const up = val(fd, 'unit_price_text') || (c.landRate ? String(c.landRate) : '');
        paraField('Unit price/Value of the land:', isNumText(up) ? 'BDT ' + fmt(up) : up);

        if (!c.landOnly) {
            b.push(H('Technical Details of building:'));
            const tech = fd.tech || {};
            const techRow = (label, k) => {
                const plan = num(tech[k + '_plan']), phys = num(tech[k + '_physical']);
                return [{ t: label, align: 'left' }, tech[k + '_plan'] ? fmt(plan) : '', tech[k + '_physical'] ? fmt(phys) : '',
                        (tech[k + '_plan'] || tech[k + '_physical']) ? fmt(phys - plan) : ''];
            };
            b.push({ t: 'table', size: 10, cols: [54, 34.9, 33.3, 42.9],
                header: ['Particulars', 'As per Approved Plan (Sft.)', 'As Per Physical Inspection (Sft.)', 'Deviation\n(Sft)'],
                rows: [techRow('No. of Stories', 'stories'),
                       techRow('Plinth Area (column to column)', 'plinth'),
                       techRow('Floor area (roof to roof)', 'floor')] });
            if (!c.authorized)
                b.push(P('Building Plan Status: Not Authorized. The building value below is shown for information only and has not been considered in the total value.',
                    { bold: true, after: 12 }));
            b.push(H('Basis of valuation of building/structure:'));
            const basisRows = c.rows.map(r => [
                { t: r.name + (r.area ? '\nConstruction Area= ' + fmt(r.area) + ' sft.' : '') +
                    (r.cost ? '\nConstruction cost= BDT ' + fmt(r.cost) : '') +
                    '\nConstruction complete= ' + fmt(r.pct) + ' % Completed', align: 'left', bu: true },
                { t: 'BDT ' + fmt(r.value), align: 'right' }]);
            basisRows.push([{ t: 'Total construction value (BDT)', bold: true, align: 'left' },
                            { t: 'BDT ' + fmt(c.constructionValue), bold: true, align: 'right' }]);
            basisRows.push([{ t: 'Depreciation' + (c.depPct ? ' @ ' + (Number.isInteger(c.depPct) ? c.depPct : fmt2(c.depPct)) + '%' : ''), align: 'left' },
                            { t: 'BDT ' + fmt(c.depreciation), align: 'right' }]);
            basisRows.push([{ t: 'Net value (BDT)' + (c.authorized ? '' : ' (Not Considered in Total*)'), bold: true, align: 'left' },
                            { t: 'BDT ' + fmt(c.buildingValue), bold: true, align: 'right' }]);
            b.push({ t: 'table', size: 10, cols: [133.3, 31.7],
                header: [{ t: 'Construction Description' }, { t: 'Total Value (BDT)' }], rows: basisRows });
        }

        b.push(H('Value of total securities as per present market rate:'));
        const pmvRows = [[{ t: `Land (${fmt2(c.landArea)} Decimal X @ Tk. ${fmt(c.landRate)} - Per Decimal)`, align: 'left' },
                          { t: 'BDT ' + fmt(c.landValue), align: 'right' }]];
        if (!c.landOnly) pmvRows.push([
            { t: 'Structure (Building)' + (c.authorized ? '' : ' — Not Considered (Unauthorized Plan)*'), align: 'left' },
            { t: 'BDT ' + fmt(c.buildingValue), align: 'right' }]);
        pmvRows.push([{ t: 'Total Present Market Value (BDT)', bold: true, align: 'left' },
                      { t: 'BDT ' + fmt(c.pmv), bold: true, align: 'right' }]);
        pmvRows.push([{ t: 'In Word: Taka ' + inWords(c.pmv) + ' Only', span: 2, bold: true, align: 'left' }]);
        b.push({ t: 'table', size: 10, cols: [133.4, 31.7], header: null, rows: pmvRows });

        b.push(H('Value of total securities as per forced sale rate:'));
        const fsvRate = Math.round(c.landRate * c.fsvPct / 100);
        const fsvRows = [[{ t: `Land (${fmt2(c.landArea)} Decimal X @ Tk. ${fmt(fsvRate)} - Per Decimal)`, align: 'left' },
                          { t: 'BDT ' + fmt(c.landFsv), align: 'right' }]];
        if (!c.landOnly) fsvRows.push([
            { t: 'Structure (Building)' + (c.authorized ? '' : ' — Not Considered (Unauthorized Plan)*'), align: 'left' },
            { t: 'BDT ' + fmt(Math.round(c.buildingValue * c.fsvPct / 100)), align: 'right' }]);
        fsvRows.push([{ t: 'Total Forced Sale Value (BDT)', bold: true, align: 'left' },
                      { t: 'BDT ' + fmt(c.fsv), bold: true, align: 'right' }]);
        fsvRows.push([{ t: 'In Word: Taka ' + inWords(c.fsv) + ' Only', span: 2, bold: true, align: 'left' }]);
        b.push({ t: 'table', size: 10, cols: [133.4, 31.7], header: null, rows: fsvRows,
                 gap: (!c.landOnly && !c.authorized) ? 3 : 12 });
        if (!c.landOnly && !c.authorized)
            b.push(P(unauthNote, { italic: true, size: 9, justify: true, after: 12 }));

        b.push(H('Price Reference:'));
        b.push({ t: 'table', size: 10, cols: [33.3, 128.6], header: null, rows: [
            ['Maximum price', val(fd, 'price_max')], ['Minimum price', val(fd, 'price_min')],
            ['Recent Buy-Sell', val(fd, 'price_recent')], ['Basis of valuation', val(fd, 'price_basis')]]
            .map(([a, v]) => [{ t: a, align: 'left' }, { t: v, align: 'left', justify: true }]) });

        b.push(H('About our overall Valuation:'));
        b.push({ t: 'numlist', items: ['Physical inspection and measure, as necessary.', 'Interview with local people.',
         'Interview with owner.', 'Market price of recent transfer of property in nearby locality.',
         'Access road and transport facility.',
         'Current economic activity and development features in the locality.',
         'Future prospect of the locality.',
         'Present Market Value has been considered based on various parameters including but not limited to the above. Mentionable here that the said value may vary time to time on different aspects or situations which may not match with the basis of present valuation.',
         'In case of Forced Sale Value, the rate is assumed based on the property’s demand, price, marketability and other factors, which may have relation to unforeseen or uncontrollable event that drives to sell the property within a short duration.'] });

        b.push(H('Declaration:'));
        b.push({ t: 'numlist', line: 1.15, items: ['The valuation has been performed based on our physical inspection, verification, local market analysis and assessment to the best of our knowledge and all the information provided in this report is based on the property/ land related documents, other necessary documents and information as provided by concern office/individual.',
         'The inspection was limited to a visual examination only. So, AMK shall not be held responsible, for any latent defects not apparent during inspection.',
         'AMK’s responsibility is limited to the valuation of the said property only without considering any legal matter related to the property and documents as well.',
         'This report is not a certificate of title or ownership. Legal verification should be undertaken independently.',
         'The valuation reflects the market value on the date of inspection only. No responsibility is accepted for any changes in market conditions thereafter.',
         'Except inspection, survey and valuation of the said property, AMK or any of its Officials has no interest directly or indirectly, at present or in near future in any manner whatsoever in the subject matter of this report.',
         'This report is not intended to absolve the concerned parties from their contractual obligations.',
         'This report is confidential and intended only for the named client. AMK accepts no liability to any third party for any loss or damage suffered as a result of reliance on this report.',
         'The report is duly signed by the authorized signatories of AMK and it contains ' +
            (typeof totalPages === 'number' ? totalPages + ' (' + pageWord(totalPages) + ')' : '__NUMPAGES__') + ' pages.'] });
        b.push(P('The report has been prepared based on our physical inspection, verification, necessary documents as provided by concern office/individual, local market analysis and assessment to the best of our knowledge.', { justify: true, after: 11 }));
        b.push(P('Necessary attachments are enclosed herewith for your record and perusal.', { justify: true, after: 11 }));
        b.push(P('For any query, please feel free to contact us.', { after: 11 }));
        b.push(P('With best regards,', { after: 0 }));
        b.push({ t: 'signatures', signs: fd._signatories || [] });

        const photos = fd.photos || {};
        const encl = [];
        ANNEX.forEach((title, i) => {
            const list = photos['ann' + (i + 1)];
            if (Array.isArray(list) && list.length) encl.push({ roman: ROMAN[i], title });
        });
        if (encl.length) {
            // column-wise like the hand-made report: 1-4 left, 5-7 right
            const half = Math.ceil(encl.length / 2), rows = [];
            for (let r = 0; r < half; r++) {
                const a = encl[r], z = encl[r + half];
                rows.push([r === 0 ? 'Encl:' : '', (r + 1) + '. Annexure-' + a.roman, ': ' + a.title,
                           z ? (r + half + 1) + '. Annexure-' + z.roman : '', z ? ': ' + z.title : '']
                          .map(x => ({ t: x, align: 'left' })));
            }
            b.push({ t: 'table', size: 9, italic: true, cols: [13.5, 24.6, 50.8, 27, 54],
                     header: null, rows, noBorder: true, tight: true });
        }

        // ── Annexures ──
        const head = (i) => ({ t: 'annexhead', roman: ROMAN[i], title: ANNEX[i] });   // sample: 2 blank lines above, 1 below
        const acLines = () => [P('A/C: ' + val(fd, 'reference_account_name'), { size: 11, after: 0 }),
            P('At Mouza- ' + val(fd, 'mouza') + ', P.S- ' + val(fd, 'thana') + ', District- ' + val(fd, 'district'),
              { size: 11, after: 11 })];
        const cap = t => P(t, { size: 11, align: 'center', after: 11 });
        let prevQrVideo = false;
        ANNEX.forEach((title, i) => {
            const list = (photos['ann' + (i + 1)] || []).filter(p => p && p.dataUrl);
            if (!list.length) { prevQrVideo = false; return; }
            const qr = title.startsWith('QR Code');
            // Annexure V + VI (two QR codes) share one page
            if (!(title === 'QR Code for Map of the Property' && prevQrVideo)) b.push({ t: 'pagebreak' });
            else b.push(P('', { after: 24 }));
            prevQrVideo = title === 'QR Code for video of the Property' && list.length === 1;

            if (title === 'Photograph of Property') {
                const rows = photoRows(list);
                rows.forEach((row, r) => {
                    if (r && r % 2 === 0) b.push({ t: 'pagebreak' });
                    if (r % 2 === 0) b.push(head(i));
                    b.push({ t: 'photorow', items: row, after: r % 2 === 0 ? 36 : 0 });
                });
            } else if (title === 'Hand Sketch Map' || title === 'Mouza Map' ||
                       title === 'SRO Mouza Value' || title.startsWith('Status')) {
                list.forEach((p, k) => {
                    if (k) b.push({ t: 'pagebreak' });
                    b.push(head(i));
                    if (title === 'Hand Sketch Map') {
                        b.push(P('Location Map of the Property', { size: 11, after: 0 }));
                        acLines().forEach(x => b.push(x));
                    } else if (title === 'Mouza Map') acLines().forEach(x => b.push(x));
                    b.push({ t: 'photorow', items: [{ src: p.dataUrl, box: BOX.map, fit: 'fill', caption: p.caption || '' }] });
                    if (k === list.length - 1) {
                        if (title === 'Hand Sketch Map' && fd.ann_sketch_caption) b.push(cap(fd.ann_sketch_caption));
                        if (title === 'Mouza Map' && fd.ann_mouza_caption) b.push(cap(fd.ann_mouza_caption));
                        if (title.startsWith('Status')) {
                            if (fd.ann_master_caption) b.push(cap(fd.ann_master_caption));
                            if (fd.ann_master_sheet) b.push(cap(fd.ann_master_sheet));
                        }
                    }
                });
            } else if (title === 'Location on Google Map') {
                list.forEach((p, k) => {
                    if (k && k % 2 === 0) b.push({ t: 'pagebreak' });
                    if (k % 2 === 0) {
                        b.push(head(i));
                        if (fd.ann_coordinate) b.push(P('Location Co-ordinate: ' + fd.ann_coordinate, { size: 11, after: 11 }));
                    }
                    b.push({ t: 'photorow', items: [{ src: p.dataUrl, box: list.length === 1 ? BOX.map : BOX.photo, fit: 'fill', caption: p.caption || '' }], after: k % 2 === 0 ? 12 : 0 });
                });
            } else if (qr) {
                b.push(head(i));
                list.forEach(p => b.push({ t: 'photorow', items: [{ src: p.dataUrl, box: BOX.qr, fit: 'fill', caption: p.caption || '' }] }));
                if (title === 'QR Code for Map of the Property') {
                    b.push(P('Instructions for use:', { size: 11, bold: true, after: 2 }));
                    b.push({ t: 'numlist', bullet: true, italic: true, items: ['Download & install any QR Code scanner/reader.',
                        'Scan the attached QR Code.', 'Open the link using Google Chrome/any browser.'] });
                }
            } else {
                b.push(head(i));
                list.forEach(p => b.push({ t: 'photorow', items: [{ src: p.dataUrl, box: BOX.map, fit: 'fill', caption: p.caption || '' }] }));
            }
        });
        return b;
    }

    // Browser helpers shared by the PDF and DOCX templates ──────────
    // natural size of every photo (needed to put portrait photos side by side)
    async function measurePhotos(fd) {
        const all = [];
        Object.values(fd.photos || {}).forEach(l => Array.isArray(l) && l.forEach(p => all.push(p)));
        await Promise.all(all.map(p => (p && p.dataUrl && !(p._w && p._h)) ? new Promise(res => {
            const im = new Image();
            im.onload = () => { p._w = im.naturalWidth; p._h = im.naturalHeight; res(); };
            im.onerror = () => res();
            im.src = p.dataUrl;
        }) : null));
    }
    // fit a picture into a box: 'cover' = crop to the box (Annexure-I photos),
    // 'fill' = exactly the box size (maps 6.23"×7", Google map 6.23"×4", QR 2"×2"),
    // 'contain' = keep whole picture inside the box
    async function fitImage(src, boxW, boxH, fit) {
        const im = await new Promise(res => {
            const x = new Image(); x.onload = () => res(x); x.onerror = () => res(null); x.src = src;
        });
        if (!im || !im.naturalWidth) return { src, w: boxW, h: boxH };
        const iw = im.naturalWidth, ih = im.naturalHeight, boxR = boxW / boxH, r = iw / ih;
        if (fit === 'fill') return { src, w: boxW, h: boxH };   // exact box (hand-made report)
        if (fit !== 'cover') {
            const s = Math.min(boxW / iw, boxH / ih);
            return { src, w: iw * s, h: ih * s };
        }
        if (Math.abs(r - boxR) < 0.02) return { src, w: boxW, h: boxH };
        let sw = iw, sh = ih, sx = 0, sy = 0;
        if (r > boxR) { sw = ih * boxR; sx = (iw - sw) / 2; } else { sh = iw / boxR; sy = (ih - sh) / 2; }
        const cv = document.createElement('canvas');
        const scale = Math.min(1, 1600 / Math.max(sw, sh));
        cv.width = Math.round(sw * scale); cv.height = Math.round(sh * scale);
        cv.getContext('2d').drawImage(im, sx, sy, sw, sh, 0, 0, cv.width, cv.height);
        return { src: cv.toDataURL('image/jpeg', 0.88), w: boxW, h: boxH };
    }
    function coverPhoto(fd) {
        const p = fd.photos || {};
        const c = (p.cover || []).find(x => x && x.dataUrl) || (p.ann1 || []).find(x => x && x.dataUrl);
        return c ? c.dataUrl : null;
    }

    return { num, fmt, fmt2, dt, inWords, ROMAN, ANNEX, GROUPS, compute, buildBlocks,
             isLandOnly, measurePhotos, fitImage, coverPhoto, BOX };
})();
