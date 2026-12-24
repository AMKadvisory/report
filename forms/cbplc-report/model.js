// ═══════════════════════════════════════════════════════════
//  forms/cbplc-report/model.js
//  City Bank PLC (CBPLC) multi-schedule report model.
//  One report = cover + letter (schedule-wise summary) +
//  one full detail section per schedule (Land / Flat /
//  Land & Building, mixable) + declaration.
//  Layout/content follow the three CBPLC DOCX templates
//  (Land Sep 08 2026, HL Flat & HL Land & Building Aug 03 2026).
//  Shared by pdf-template.js and docx-template.js so both
//  outputs always carry identical content.
// ═══════════════════════════════════════════════════════════
const CBPLCModel = (() => {

    const num = x => parseFloat(String(x ?? '').replace(/,/g, '')) || 0;
    const fmt = n => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    const fmt2 = n => {
        const r = Math.round(n * 100) / 100;
        const [i, d] = String(r).split('.');
        return fmt(+i) + (d ? '.' + d.padEnd(2, '0') : '');
    };
    const dt = s => {
        if (!s) return '';
        const d = new Date(s + (String(s).length === 10 ? 'T00:00:00' : ''));
        return isNaN(d) ? String(s)
            : d.toLocaleDateString('en-US', { month: 'long', day: '2-digit', year: 'numeric' });
    };
    const pageWord = n => {
        const w = ['Zero','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten',
            'Eleven','Twelve','Thirteen','Fourteen','Fifteen','Sixteen','Seventeen','Eighteen','Nineteen','Twenty',
            'Twenty-one','Twenty-two','Twenty-three','Twenty-four','Twenty-five','Twenty-six','Twenty-seven','Twenty-eight','Twenty-nine','Thirty'];
        return w[n] || String(n);
    };
    const ROMAN = ['I','II','III','IV','V','VI','VII','VIII','IX','X'];
    const schedLabel = i => 'Schedule-' + String.fromCharCode(65 + i); // A, B, C…

    // ── Field schemas (form UI + report tables share these) ──
    const F = (key, label, type) => ({ key, label, type: type || 'text' });

    const ACCOUNT_FIELDS = [ // Land / Land & Building
        F('ac_name', 'A/C Name'), F('ac_office_address', 'Office/Business Address', 'textarea'),
        F('ac_factory_address', 'Factory Address', 'textarea'), F('ac_nature_business', 'Nature of Business'),
        F('ac_age_business', 'Age of Business'), F('ac_org_type', 'Organization Type'),
        F('ac_contact_person', 'Contact Person Name'), F('ac_contact_mobile', 'Mobile Number of Contact Person')
    ];
    const BORROWER_FIELDS = [ // Flat
        F('bor_name', 'Name of Proposed Borrower'), F('bor_father', "Father's Name"),
        F('bor_mother', "Mother's Name"), F('bor_present_address', 'Present Address', 'textarea'),
        F('bor_permanent_address', 'Permanent Address', 'textarea'), F('bor_contact', 'Contact Number'),
        F('bor_nid', 'NID Number'), F('bor_contact_person', 'Contact Person Name'),
        F('bor_contact_mobile', 'Mobile Number of Contact Person')
    ];
    const ownerFields = flat => [
        F('own_name', flat ? 'Property Owner Name' : 'Property Owner(s) Name'),
        F('own_father', "Father's Name"), F('own_mother', "Mother's Name"),
        F('own_present_address', 'Present Address', 'textarea'),
        F('own_permanent_address', 'Permanent Address', 'textarea'),
        F('own_contact', 'Contact Number'), F('own_nid', 'NID Number'),
        F('own_relationship', 'Relationship with Borrower')
    ];
    const scheduleFields = type => {
        const base = [
            F('sch_district', 'District'), F('sch_thana', 'Thana / Upazila'), F('sch_mouza', 'Mouza'),
            F('sch_jl', type === 'flat' ? 'JL No' : 'JL No.'), F('sch_local_authority', 'Local Authority'),
            F('sch_land_office', 'Land Office'),
            F('sch_sub_register', type === 'flat' ? 'Sub-Registrar Office' : 'Sub-Register Office'),
            F('sch_khatian', type === 'flat' ? 'Khatian Number' : 'Khatian No.'),
            F('sch_dag', type === 'flat' ? 'Corresponding Dag Number' : 'Corresponding Dag No.'),
            F('sch_deed', 'Deed Number & Registration Date'), F('sch_mutation', type === 'flat' ? 'Mutation Khatian Number' : 'Mutation Khatian No.')
        ];
        if (type === 'flat') {
            base.push(F('sch_land_type', 'Land Type (as per Khajna)'), F('sch_present_use', 'Present Use of the Property'),
                F('sch_jote', 'Jote Number'), F('sch_dcr', 'DCR Number'), F('sch_grr', 'GRR Number'),
                F('sch_address', 'Property Address', 'textarea'), F('sch_last_transfer', 'Last Ownership Transfer'),
                F('sch_area_deed', 'Area of Land as per Deed'), F('sch_way', 'Way to Visit the Property', 'textarea'),
                F('sch_access_road', 'Access Road'));
        } else {
            base.push(F('sch_jote', 'Jote No.'), F('sch_dcr', 'DCR No.'), F('sch_grr', 'GRR No.'),
                F('sch_land_type', 'Land Type (as per Khajna)'), F('sch_present_use', 'Present Use of the Property'),
                F('sch_address', 'Property Address', 'textarea'), F('sch_last_transfer', 'Last Ownership Transfer'),
                F('sch_area_deed', 'Total Area of Land as per Deed'),
                F('sch_area_physical', 'Total Area of Land Physically found'),
                F('sch_way', 'Way to visit the Property', 'textarea'), F('sch_access_road', 'Access Road'));
        }
        return base;
    };
    const otherFeatureFields = flat => [
        F('of_electricity', 'Electricity'), F('of_gas', 'Gas'), F('of_water', 'Water Supply'),
        F('of_sewerage', 'Sewerage System'), F('of_internet', 'Internet'),
        F('of_satellite', 'Satellite / Google Location'),
        F('of_access_road_status', 'Status of access Road for Transports'),
        F('of_nature_land', 'Nature of Land'), F('of_type_land', 'Type of Land'),
        F('of_plot_location', 'Plot Location'), F('of_description', 'Description of the Property', 'textarea'),
        F('of_usage_restriction', 'Usage Restriction'), F('of_flood', 'Possibility of Frequent Flood'),
        F('of_classification', 'Classification of Land'), F('of_master_plan', 'Status in Area Master Plan'),
        F('of_possession', 'Current Possession'),
        F('of_public_establishments', flat ? 'Public Establishments nearby' : 'Public Establishments nearby the Property'),
        F('of_distance_prominent', flat ? 'Distance from nearby Landmark' : 'Distance from nearby Prominent location'),
        F('of_distance_main_road', 'Distance from nearby Main Road'),
        F('of_distance_branch', flat ? 'Distance from nearby Branch' : 'Distance from nearby Branch / Office'),
        F('of_annual_income', 'Annual Income from the Property'), F('of_future_prospect', 'Future Prospect', 'textarea')
    ];
    const civilFields = flat => [
        F('cc_structure', 'Structure Type'), F('cc_foundation', 'Foundation Type'),
        F('cc_stories', 'Number of Stories'), F('cc_approval', 'Approval Authority'),
        F('cc_plan', 'Plan No. & Date'), F('cc_occupancy', 'Occupancy Category'),
        F('cc_age', 'Age of Structure'), F('cc_shape', 'Shape of Building'),
        F('cc_project', 'Project Name'), F('cc_developer', flat ? 'Developers Name' : "Developer's Name"),
        F('cc_owner_plan', "Owner's Name in Building Plan"), F('cc_security', 'Security Guards'),
        F('cc_commercial', 'Commercial'), F('cc_garden', flat ? 'Garden/Play Area' : 'Garden Area/Play Zone'),
        F('cc_generator', 'Generator Facilities'), F('cc_lift', 'Lift Facilities'),
        F('cc_cctv', 'Close Circuit Camera (CCTV)'), F('cc_fire', 'Fire Fighting & Emergency Exit'),
        F('cc_front_face', 'Front Face of Structure')
    ];
    const FLAT_SPEC_FIELDS = [
        F('fs_floor', 'Floor Number'), F('fs_flat_no', 'Flat Number'), F('fs_direction', 'Direction of Flat'),
        F('fs_unit_plan', 'Unit as per Plan'), F('fs_unit_physical', 'Unit as per Physical Inspection'),
        F('fs_rooms', 'Number of Room'), F('fs_dining_drawing', 'No of Dining cum Drawing Room'),
        F('fs_bathrooms', 'Number of Bathroom'), F('fs_balcony', 'Number of Balcony')
    ];
    const PRICE_FIELDS = [
        F('pr_maximum', 'Maximum Price'), F('pr_minimum', 'Minimum Price'),
        F('pr_last_buy_sell', 'Last Buy-Sell Record', 'textarea'), F('pr_justification', 'Price justification', 'textarea')
    ];

    const ANNEX = {
        land: ['Hand Sketch Map', 'Mouza Map', 'Location on Google Map', 'QR Code for video of the Property',
               'QR Code for Map of the Property', 'SRO Mouza Value', 'Status In Area Master Plan', 'Photograph of Property'],
        flat: ['Hand Sketch Map', 'Location on Google Map', 'QR Code for video of the Property',
               'QR Code for Map of the Property', 'Status in Area Master Plan', 'Photograph of Property']
    };
    ANNEX['land-building'] = ANNEX.land;

    const TYPE_LABEL = { land: 'Land', flat: 'Flat', 'land-building': 'Land with Building' };

    // ── Valuation computation per schedule ───────────────────
    function compute(sch) {
        const f = sch.fields || {};
        const rows = sch.rows || {};
        if (sch.type === 'land') {
            const landRows = (rows.land || []).filter(r => r.desc || num(r.area) || num(r.rate))
                .map(r => ({ desc: r.desc || '', area: num(r.area), rate: num(r.rate), value: num(r.area) * num(r.rate) }));
            const mouzaRows = (rows.mouza || []).filter(r => r.desc || num(r.area) || num(r.rate))
                .map(r => ({ desc: r.desc || '', area: num(r.area), rate: num(r.rate), value: num(r.area) * num(r.rate) }));
            const pmv = landRows.reduce((s, r) => s + r.value, 0);
            const fsvPct = num(f.fsv_pct) || 80;
            return { landRows, mouzaRows, pmv, fsv: Math.round(pmv * fsvPct / 100), fsvPct };
        }
        if (sch.type === 'flat') {
            const flatRows = (rows.flat || []).filter(r => r.desc || num(r.plan) || num(r.phys) || num(r.rate))
                .map(r => {
                    const work = r.work === '' || r.work == null ? 100 : num(r.work);
                    return { desc: r.desc || '', plan: num(r.plan), phys: num(r.phys), rate: num(r.rate), work,
                             e: num(r.plan) * num(r.rate) * work / 100, fv: num(r.phys) * num(r.rate) * work / 100 };
                });
            const parking = num(f.parking_amount);
            const extraRows = (rows.extra || []).filter(r => r.desc || num(r.amount))
                .map(r => ({ desc: r.desc || '', amount: num(r.amount) }));
            const extraTotal = extraRows.reduce((s, r) => s + r.amount, 0);
            const depPct = num(f.depreciation_pct);
            const totalE = flatRows.reduce((s, r) => s + r.e, 0) + parking + extraTotal;
            const totalF = flatRows.reduce((s, r) => s + r.fv, 0) + parking + extraTotal;
            const depE = Math.round(totalE * depPct / 100), depF = Math.round(totalF * depPct / 100);
            const netE = totalE - depE, netF = totalF - depF;
            const fsvPct = num(f.fsv_pct) || 80;
            // Report value follows the plan column (template g = 0.8*e)
            return { flatRows, extraRows, parking, parkingDesc: f.parking_desc || 'Car Parking', depPct,
                     totalE, totalF, depE, depF, netE, netF, pmv: netE,
                     fsv: Math.round(netE * fsvPct / 100), fsvPct };
        }
        // land-building
        const area = num(f.lb_land_area), rate = num(f.lb_land_rate);
        const landValue = area * rate;
        const floorRows = (rows.floorValue || []).filter(r => r.floor || num(r.plan) || num(r.phys) || num(r.cost))
            .map(r => {
                const work = r.work === '' || r.work == null ? 100 : num(r.work);
                const d = num(r.plan) * num(r.cost), e = num(r.phys) * num(r.cost);
                return { floor: r.floor || '', plan: num(r.plan), phys: num(r.phys), cost: num(r.cost),
                         work, d, e, g: d * work / 100, h: e * work / 100 };
            });
        const depPct = num(f.depreciation_pct);
        const bTotalG = floorRows.reduce((s, r) => s + r.g, 0);
        const bTotalH = floorRows.reduce((s, r) => s + r.h, 0);
        const bDepG = Math.round(bTotalG * depPct / 100), bDepH = Math.round(bTotalH * depPct / 100);
        const buildingValue = num(f.lb_building_value) || (bTotalG - bDepG);
        const pmv = landValue + buildingValue;
        const fsvPct = num(f.fsv_pct) || 80;
        const mouzaArea = num(f.lb_mouza_area), mouzaRate = num(f.lb_mouza_rate);
        return { area, rate, landValue, floorRows, depPct, bTotalG, bTotalH, bDepG, bDepH,
                 bNetG: bTotalG - bDepG, bNetH: bTotalH - bDepH, buildingValue, pmv,
                 fsv: Math.round(pmv * fsvPct / 100), fsvPct,
                 mouzaArea, mouzaRate, mouzaValue: mouzaArea * mouzaRate };
    }

    // ── Block builder ────────────────────────────────────────
    // Blocks: {t:'para',text,size,bold,italic,underline,align,justify,after}
    //         {t:'heading',text} {t:'kv',rows:[[label,value]],labelW}
    //         {t:'table',cols:[w...],header:[..],rows:[[cell..]],size}
    //         cell = string | {t,bold,align,span}
    //         {t:'pagebreak'} {t:'images',photos:[{dataUrl,caption}],perPage}
    //         {t:'bullets',items:[..]} {t:'signatures',signs:[{name,desig,img}]}
    //         {t:'cover',...} handled by renderers via fd directly.
    const P = (text, o) => Object.assign({ t: 'para', text: text ?? '' }, o || {});
    const H = text => ({ t: 'heading', text });

    function kvBlock(fields, values) {
        return { t: 'kv', rows: fields.map(fld => [fld.label, (values || {})[fld.key] ?? '']) };
    }
    // Chowhoddi blocks: repeatable (2-3 times when needed), each with
    // an optional custom title. Falls back to legacy single fields.
    function chowBlocksOf(sch, flatChow) {
        const key = flatChow ? 'chowFlatBlocks' : 'chowBlocks';
        if (Array.isArray(sch[key]) && sch[key].length) return sch[key];
        const f = sch.fields || {};
        const prefix = flatChow ? 'chowf_' : 'chow_';
        const cols = flatChow ? ['present', 'demarcation'] : ['deed', 'present', 'demarcation', 'road'];
        const rows = {};
        ['North','South','East','West'].forEach(d => {
            rows[d] = {};
            cols.forEach(c => rows[d][c] = f[prefix + d.toLowerCase() + '_' + c] || '');
        });
        return [{ title: '', rows }];
    }
    function chowTable(sch, block, flatChow) {
        const dirs = ['North', 'South', 'East', 'West'];
        const rows = block.rows || {};
        if (flatChow) {
            return { t: 'table', cols: [30, 75, 60.55], header: ['Direction', 'Present Chowhoddi', 'Demarcation'],
                rows: dirs.map(d => [d, (rows[d] || {}).present || '', (rows[d] || {}).demarcation || '']) };
        }
        return { t: 'table', cols: [24, 38, 38, 33, 32.55],
            header: ['Direction', sch.type === 'flat' ? 'Chowhoddi as Per Deed' : 'Chowhoddi in Deed', 'Present Chowhoddi', 'Demarcation', 'Access Road'],
            rows: dirs.map(d => { const r = rows[d] || {};
                return [d, r.deed || '', r.present || '', r.demarcation || '', r.road || '']; }) };
    }
    function chowSectionBlocks(sch, flatChow) {
        const out = [];
        chowBlocksOf(sch, flatChow).forEach(block => {
            if (block.title) out.push(P(block.title, { size: 11, bold: true, underline: true, before: 4, after: 2.5 }));
            out.push(chowTable(sch, block, flatChow));
        });
        return out;
    }

    // Custom sections: format stays, but user can add their own
    // heading + key-value rows / table / paragraph anywhere.
    function customSectionBlocks(sch, placement) {
        const out = [];
        (sch.customSections || []).filter(cs => (cs.placement || 'before-price') === placement)
            .forEach(cs => {
                if (cs.heading) out.push(H(cs.heading));
                if (cs.kind === 'kv') {
                    out.push({ t: 'kv', rows: (cs.rows || []).filter(r => r.label || r.value)
                        .map(r => [r.label || '', r.value || '']) });
                } else if (cs.kind === 'table') {
                    const cols = (cs.columns || []).filter(Boolean);
                    if (cols.length) {
                        const w = 165.55 / cols.length;
                        out.push({ t: 'table', size: 10, cols: cols.map(() => w), header: cols,
                            rows: (cs.rows || []).map(r => cols.map((_, i) => (r.cells || [])[i] || '')) });
                    }
                } else if (cs.text) {
                    out.push(P(cs.text, { justify: true, after: 2 }));
                }
            });
        return out;
    }

    function deviationRows(rows, labelKey) {
        return (rows || []).filter(r => r[labelKey] || num(r.plan) || num(r.phys)).map(r => {
            const dev = num(r.phys) - num(r.plan);
            const pct = num(r.plan) ? (dev / num(r.plan) * 100) : 0;
            return [r[labelKey] || '', r.plan ? fmt2(num(r.plan)) : '', r.phys ? fmt2(num(r.phys)) : '',
                    (num(r.plan) || num(r.phys)) ? fmt2(dev) : '', num(r.plan) ? fmt2(pct) + '%' : ''];
        });
    }
    function setbackTable(sch) {
        const rows = (sch.rows && sch.rows.setback) || [];
        return { t: 'table', cols: [45, 42, 45, 33.55],
            header: ['Direction', 'As per Approved Plan (Ft.)', 'As per Physical Inspection (Ft.)', 'Deviation (Ft.)'],
            subheader: ['', 'a', 'b', 'c = b-a'],
            rows: rows.filter(r => r.dir || r.plan || r.phys).map(r => [r.dir || '', r.plan || '', r.phys || '',
                (r.plan !== '' && r.phys !== '' && r.plan != null && r.phys != null) ? fmt2(num(r.phys) - num(r.plan)) : '']) };
    }
    const WORK_COLS = ['Structure','Brick','Wood','Metal','Plumbing & Sanitary','Electrical','Plaster','General Floor','Aluminum','Paint'];
    const WORK_WEIGHTS = [37, 9, 7, 4, 8, 9, 6, 8, 6, 6];
    function workTable(sch) {
        const rows = (sch.rows && sch.rows.workFlat) || [];
        return { t: 'table', size: 10,
            cols: [26, 15, 12, 12, 12, 17, 14, 13, 15, 14, 11, 0].map((w, i, a) => i === a.length - 1 ? 165.55 - a.slice(0, -1).reduce((s, x) => s + x, 0) : w),
            header: ['Floor', ...WORK_COLS, 'Work Completion (%)'],
            rows: rows.filter(r => r.floor).map(r => {
                const vals = WORK_COLS.map((c, i) => r['w' + i] ?? '');
                const filled = vals.some(v => v !== '' && v !== '-');
                const pct = filled ? vals.reduce((s, v, i) => s + (num(v) * WORK_WEIGHTS[i] / 100), 0) : null;
                return [r.floor, ...vals.map(v => v === '' ? '-' : v), pct === null ? '-' : fmt2(pct)];
            }) };
    }

    // Valuation summary table for one schedule (letter + breakdown)
    function valuationTable(sch, c) {
        const f = sch.fields || {};
        if (sch.type === 'land') {
            const rows = c.landRows.map(r => [r.desc, fmt2(r.area), fmt(r.rate), fmt(r.value),
                fmt(Math.round(r.value * c.fsvPct / 100))]);
            if (c.landRows.length > 1)
                rows.push([{ t: 'Total Area' + (sch.title ? ' (' + schedLabel(sch._i) + ')' : ''), bold: true },
                    { t: fmt2(c.landRows.reduce((s, r) => s + r.area, 0)), bold: true }, '',
                    { t: fmt(c.pmv), bold: true }, { t: fmt(c.fsv), bold: true }]);
            c.mouzaRows.forEach(r => rows.push(['Mouza Value' + (r.desc && !/mouza value/i.test(r.desc) ? ' (' + r.desc + ')' : ''),
                fmt2(r.area), fmt(r.rate), fmt(r.value), '']));
            return { t: 'table', size: 10, cols: [52, 30, 32, 28, 23.55],
                header: ['Description', 'Total Land Area (Decimal)', 'Present Rate per Decimal (BDT)',
                         'Land Present Market Value (BDT)', 'Forced Sale Value (BDT)'],
                subheader: ['', 'a', 'b', 'c=a*b', 'd=' + (c.fsvPct / 100) + '*c'], rows };
        }
        if (sch.type === 'flat') {
            const rows = c.flatRows.map(r => [r.desc, fmt2(r.plan), fmt2(r.phys), fmt(r.rate),
                fmt2(r.work) + '%', fmt(r.e), fmt(r.fv), fmt(Math.round(r.e * c.fsvPct / 100))]);
            if (c.parking) rows.push([c.parkingDesc, '', '', '', '', fmt(c.parking), fmt(c.parking),
                fmt(Math.round(c.parking * c.fsvPct / 100))]);
            (c.extraRows || []).forEach(r => rows.push([r.desc, '', '', '', '', fmt(r.amount), fmt(r.amount),
                fmt(Math.round(r.amount * c.fsvPct / 100))]));
            rows.push([{ t: 'Total Value of the Flat', bold: true, span: 5 }, { t: fmt(c.totalE), bold: true },
                { t: fmt(c.totalF), bold: true }, '']);
            if (c.depPct) rows.push([{ t: 'Depreciation* @ ' + fmt2(c.depPct) + '%', span: 5 },
                fmt(c.depE), fmt(c.depF), '']);
            rows.push([{ t: 'Net Value of the Flat', bold: true, span: 5 }, { t: fmt(c.netE), bold: true },
                { t: fmt(c.netF), bold: true }, { t: fmt(c.fsv), bold: true }]);
            return { t: 'table', size: 10, cols: [24, 17, 19, 17, 13, 26, 25, 24.55],
                header: ['Description', 'Flat Area as per Plan (Sft.)', 'Flat Area as per Physical Inspection (Sft.)',
                         'Present Rate per Sft. (BDT)', 'Work Completion (%)',
                         'Total Present Market Value as per Plan (BDT)',
                         'Total Present Market as per Physical (BDT)', 'Forced Sale Value (BDT)'],
                subheader: ['', 'a', 'b', 'c', 'd', 'e=a*c*d', 'f=b*c*d', 'g=' + (c.fsvPct / 100) + '*e'], rows };
        }
        const rows = [['Land & Building Value', fmt2(c.area), fmt(c.rate), fmt(c.landValue),
            fmt(c.buildingValue), fmt(c.pmv), fmt(c.fsv)]];
        if (c.mouzaRate || c.mouzaArea)
            rows.push(['Mouza Value', fmt2(c.mouzaArea || c.area), fmt(c.mouzaRate), fmt(c.mouzaValue), '', '', '']);
        return { t: 'table', size: 10, cols: [32, 22, 24, 24, 22, 0, 0].map((w, i, a) =>
                w || (165.55 - 32 - 22 - 24 - 24 - 22) / 2),
            header: ['Description', 'Total Land Area (Decimal)', 'Present Rate per Decimal (BDT)',
                     'Land Present Market Value (BDT)', 'Building Present Market Value (BDT)',
                     'Total Value (BDT)', 'Forced Sale Value (BDT)'],
            subheader: ['', 'a', 'b', 'c=a*b', 'd', 'e=c+d', 'f=' + (c.fsvPct / 100) + '*e'], rows };
    }

    function annexBlocks(fd, sch) {
        const blocks = [];
        const titles = ANNEX[sch.type];
        const photos = sch.photos || {};
        titles.forEach((title, i) => {
            const key = 'ann' + (i + 1);
            const list = Array.isArray(photos[key]) ? photos[key] : [];
            if (!list.length) return;
            blocks.push({ t: 'pagebreak' });
            blocks.push(P('Annexure-' + ROMAN[i] + ': ' + title,
                { size: 11, bold: true, italic: true, underline: true, after: 3 }));
            const f = sch.fields || {};
            if (title === 'Hand Sketch Map') {
                blocks.push(P('Location Map of the Property', { size: 11, after: 1 }));
                blocks.push(P('A/C: ' + (fd.reference_account_name || ''), { size: 11, after: 1 }));
                blocks.push(P('At Mouza- ' + (f.sch_mouza || '') + ', P.S- ' + (f.sch_thana || '') +
                    ', District- ' + (f.sch_district || ''), { size: 11, after: 2 }));
                if (f.ann_sketch_caption) blocks.push(P(f.ann_sketch_caption, { size: 11, align: 'center', after: 2 }));
            }
            if (title === 'Mouza Map') {
                blocks.push(P('A/C: ' + (fd.reference_account_name || ''), { size: 11, after: 1 }));
                blocks.push(P('At Mouza- ' + (f.sch_mouza || '') + ', P.S- ' + (f.sch_thana || '') +
                    ', District- ' + (f.sch_district || ''), { size: 11, after: 2 }));
                if (f.ann_mouza_caption) blocks.push(P(f.ann_mouza_caption, { size: 11, align: 'center', after: 2 }));
            }
            if (title === 'Location on Google Map' && f.ann_coordinate)
                blocks.push(P('Location Co-ordinate: ' + f.ann_coordinate, { size: 11, after: 2 }));
            if (title.startsWith('Status')) {
                if (f.ann_master_caption) blocks.push(P(f.ann_master_caption, { size: 11, align: 'center', after: 1 }));
                if (f.ann_master_sheet) blocks.push(P(f.ann_master_sheet, { size: 11, align: 'center', after: 2 }));
            }
            blocks.push({ t: 'images', photos: list, perPage: title === 'Photograph of Property' ? 2 : 1 });
            if (title === 'QR Code for Map of the Property') {
                blocks.push(P('Instructions for use:', { size: 11, bold: true, after: 1 }));
                ['Download & install any QR Code scanner/reader.', 'Scan the attached QR Code.',
                 'Open the link using Google Chrome/any browser.']
                    .forEach(s => blocks.push(P(s, { italic: true, after: 0.5 })));
            }
        });
        (sch.customAnnexures || []).forEach(ca => {
            const list = Array.isArray(ca.photos) ? ca.photos : [];
            if (!list.length && !ca.title) return;
            blocks.push({ t: 'pagebreak' });
            blocks.push(P(ca.title || 'Annexure', { size: 11, bold: true, italic: true, underline: true, after: 3 }));
            if (ca.caption) blocks.push(P(ca.caption, { size: 11, align: 'center', after: 2 }));
            if (list.length) blocks.push({ t: 'images', photos: list, perPage: ca.perPage === 1 ? 1 : 2 });
        });
        return blocks;
    }

    function scheduleDetailBlocks(fd, sch) {
        const f = sch.fields || {};
        const b = [];
        const flat = sch.type === 'flat';
        b.push({ t: 'pagebreak' });
        if (sch._total > 1)
            b.push(P(schedLabel(sch._i) + (sch.title ? ' (' + sch.title + ')' : ''),
                { size: 13, bold: true, align: 'center', underline: true, after: 4 }));
        else if (sch.title)
            b.push(P(sch.title, { size: 13, bold: true, align: 'center', underline: true, after: 4 }));
        if (flat) {
            b.push(H('Particulars of Proposed Borrower:'));
            b.push(kvBlock(BORROWER_FIELDS, f));
        } else {
            b.push(H('Particulars of Account:'));
            b.push(kvBlock(ACCOUNT_FIELDS, f));
        }
        b.push(H('Particulars of Property Owner:'));
        b.push(kvBlock(ownerFields(flat), f));
        b.push(H('Schedule of Property:'));
        b.push(kvBlock(scheduleFields(sch.type), f));
        b.push(...customSectionBlocks(sch, 'after-schedule'));
        b.push(H('Property Identification:'));
        if (flat) b.push(P('Property:', { size: 11, bold: true, underline: true, after: 1.5 }));
        b.push(...chowSectionBlocks(sch, false));
        if (flat) {
            b.push(P('Flat:', { size: 11, bold: true, underline: true, after: 1.5 }));
            b.push(...chowSectionBlocks(sch, true));
        }
        b.push(H('Other Features of Property:'));
        b.push(kvBlock(otherFeatureFields(flat), f));
        b.push(...customSectionBlocks(sch, 'after-features'));
        if (sch.type !== 'land') {
            b.push(H('Civil Construction of Property:'));
            b.push(kvBlock(civilFields(flat), f));
        }
        if (flat) {
            b.push(H('Flat Specification:'));
            b.push(kvBlock(FLAT_SPEC_FIELDS, f));
            b.push({ t: 'table', cols: [52, 32, 32, 26, 23.55],
                header: ['Particulars', 'As per Approved Plan (Sft.)', 'As per Physical (Sft.)', 'Deviation (Sft.)', 'Deviation (%)'],
                rows: deviationRows(sch.rows && sch.rows.flatArea, 'label') });
            b.push(H('Setback Comparison with Approved Plan:'));
            b.push(setbackTable(sch));
            b.push(H('Construction Work Completion Percentage (Flat):'));
            b.push(workTable(sch));
            b.push(H('Construction Work Completion Percentage (Building):'));
            const bw = (sch.rows && sch.rows.buildingWork) || [];
            b.push({ t: 'table', cols: [70, 45, 50.55],
                header: ['Particulars', 'Work Completion (%)', 'Total Work Completion of Building (%)'],
                rows: bw.filter(r => r.label).map((r, i) => [r.label, r.pct ?? '',
                    i === 0 ? (f.building_work_total || '') : '']) });
        }
        if (sch.type === 'land-building') {
            b.push({ t: 'table', cols: [36, 34, 34, 30, 31.55],
                header: ['Floor', 'Area as per Plan (Sft.)', 'Area as per Physical (Sft.)', 'Deviation (Sft.)', 'Deviation (%)'],
                rows: deviationRows(sch.rows && sch.rows.floorArea, 'floor') });
            const unitRows = (sch.rows && sch.rows.unitInfo) || [];
            if (unitRows.length) {
                const floors = ['Ground Floor','1st Floor','2nd Floor','3rd Floor','4th Floor','5th Floor','6th Floor','7th Floor','8th Floor','9th Floor'];
                b.push({ t: 'table', size: 10, cols: [38, ...Array(10).fill(12.755)],
                    header: ['Particulars', ...floors],
                    rows: unitRows.filter(r => r.label).map(r => [r.label, ...floors.map((_, i) => r['f' + i] ?? '')]) });
            }
            b.push(H('Setback Comparison with Approved Plan:'));
            b.push(setbackTable(sch));
            b.push(H('Construction Work Completion Percentage:'));
            b.push(workTable(sch));
            b.push(H('Floor-wise Building Value:'));
            const c = compute(sch);
            const fvRows = c.floorRows.map(r => [r.floor, fmt2(r.plan), fmt2(r.phys), fmt(r.cost),
                fmt(r.d), fmt(r.e), fmt2(r.work) + '%', fmt(r.g), fmt(r.h)]);
            fvRows.push([{ t: 'Total Value of the Building', bold: true, span: 4 },
                { t: fmt(c.floorRows.reduce((s, r) => s + r.d, 0)), bold: true },
                { t: fmt(c.floorRows.reduce((s, r) => s + r.e, 0)), bold: true }, '',
                { t: fmt(c.bTotalG), bold: true }, { t: fmt(c.bTotalH), bold: true }]);
            if (c.depPct) fvRows.push([{ t: 'Depreciation @ ' + fmt2(c.depPct) + '%', span: 7 },
                fmt(c.bDepG), fmt(c.bDepH)]);
            fvRows.push([{ t: 'Net Value of the Building', bold: true, span: 7 },
                { t: fmt(c.bNetG), bold: true }, { t: fmt(c.bNetH), bold: true }]);
            b.push({ t: 'table', size: 9, cols: [24, 17, 19, 20, 20, 20, 15, 0, 0].map((w, i, a) =>
                    w || (165.55 - 24 - 17 - 19 - 20 - 20 - 20 - 15) / 2),
                header: ['Floor', 'Area (Sft.) As per Plan', 'Area (Sft.) As per Physical Inspection',
                    'Present Construction Cost per Sft. (BDT)',
                    'Estimated Value (BDT) for 100% completion of Construction — As per Plan',
                    'Estimated Value (BDT) for 100% completion of Construction — As per Physical Inspection',
                    'Work Completion (%) till date',
                    'Present Market Value (BDT) — As per Plan',
                    'Present Market Value (BDT) — As per Physical Inspection'],
                subheader: ['', 'a', 'b', 'c', 'd=a*c', 'e=b*c', 'f', 'g=d*f', 'h=e*f'], rows: fvRows });
            b.push(P('*Note: 1. Building value has been considered based on Approved Plan and construction cost as per current market standards.',
                { italic: true, size: 9, justify: true, before: 3.5, after: 1 }));
            if (f.depreciation_note) b.push(P('2. ' + f.depreciation_note, { italic: true, size: 9, justify: true, before: 3.5, after: 2 }));
        }
        b.push(...customSectionBlocks(sch, 'before-price'));
        b.push(H('Price Reference:'));
        b.push(kvBlock(PRICE_FIELDS, f));
        b.push(H(sch.type === 'flat' ? 'Observations/Comments:' : 'Observation/Comments:'));
        if (f.observation) b.push(P(f.observation, { justify: true, after: 2 }));
        b.push(...customSectionBlocks(sch, 'after-observation'));
        b.push(...annexBlocks(fd, sch));
        return b;
    }

    const OVERALL_BULLETS = [
        'Physical inspection and measure, as necessary.',
        'Interview with local people.',
        'Interview with owner.',
        'Market price of recent transfer of property in nearby locality.',
        'Access road and transport facility.',
        'Current economic activity and development features in the locality.',
        'Future prospect of the locality.',
        'Present Market Value has been considered based on various parameters including but not limited to the above. Mentionable here that the said value may vary time to time on different aspects or situations which may not match with the basis of present valuation.',
        'In case of Forced Sale Value, the rate is assumed based on the property\u2019s demand, price, marketability and other factors, which may have relation to unforeseen or uncontrollable event that drives to sell the property within a short duration.'
    ];
    const DECLARATION_BULLETS = [
        'The valuation has been performed based on our physical inspection, verification, local market analysis and assessment to the best of our knowledge and all the information provided in this report is based on the property/ land related documents, other necessary documents and information as provided by concern office/individual.',
        'The inspection was limited to a visual examination only. AMK shall only be responsible up to the identification of the inspected property. Therefore, AMK shall not be responsible for any latent defects not apparent during inspection.',
        'AMK\u2019s responsibility is limited to the valuation of the said property only without considering any legal matter related to the property and documents as well.',
        'This report is not a certificate of title or ownership. Legal verification should be undertaken independently.',
        'The valuation reflects the market value on the date of inspection only. No responsibility is accepted for any changes in market conditions thereafter.',
        'Except inspection, survey and valuation of the said property, AMK or any of its Officials has no interest directly or indirectly, at present or in near future in any manner whatsoever in the subject matter of this report.',
        'This report is not intended to absolve the concerned parties from their contractual obligations.',
        'This report is confidential and intended only for the named client. AMK accepts no liability to any third party for any loss or damage suffered as a result of reliance on this report.'
    ];

    function subjectOf(fd, schedules) {
        if (fd.subject) return fd.subject;
        const types = [...new Set(schedules.map(s => TYPE_LABEL[s.type]))];
        return 'Inspection, Survey & Valuation Report on ' + types.join(', ');
    }

    // Full report blocks after the cover page.
    function buildBlocks(fd, totalPages) {
        const schedules = (fd.schedules || []).map((s, i, a) => Object.assign({}, s, { _i: i, _total: a.length }));
        const computed = schedules.map(s => compute(s));
        const b = [];
        // ── Letter ──
        b.push({ t: 'pagebreak' });
        b.push(P('Ref.: ' + (fd.letter_ref || ''), { after: 1 }));
        b.push(P('Date: ' + dt(fd.letter_date), { after: 4 }));
        (fd.submitted_to_block || '').split('\n').filter(Boolean).forEach((line, i) =>
            b.push(P(line, { bold: i === 0, after: 0.5 })));
        b.push(P('', { after: 2 }));
        b.push({ t: 'kv', labelW: 32, rows: [
            ['Subject', subjectOf(fd, schedules)],
            ['Ref. A/C Name', fd.reference_account_name || '']], bold: true, noBorder: true });
        b.push(P('Dear Sir,', { before: 4, after: 2 }));
        b.push(P(fd.greeting || 'Greetings from AMK Advisory Limited and Thank You very much for referring us!',
            { after: 2 }));
        b.push(P('Pursuant to your communication through ' + (fd.comm_medium || 'email') +
            ', dated: ' + dt(fd.comm_date) + (fd.comm_person ? ' by ' + fd.comm_person : '') +
            ', we, AMK Advisory Limited (\u2018\u2018AMK\u2019\u2019) has conducted the inspection, survey and valuation. Summary of which is as per following:',
            { justify: true, after: 3 }));
        if (fd.letter_custom_before)
            b.push(P(fd.letter_custom_before, { justify: true, after: 3 }));
        schedules.forEach((sch, i) => {
            if (schedules.length > 1)
                b.push(P(schedLabel(i) + (sch.title ? ' (' + sch.title + ')' : '') + ':',
                    { bold: true, before: 2, after: 2.5 }));
            else if (sch.title)
                b.push(P(sch.title + ':', { bold: true, before: 2, after: 2.5 }));
            b.push(valuationTable(sch, computed[i]));
            const f = sch.fields || {};
            if (sch.type === 'flat' && f.depreciation_note)
                b.push(P('*Note: ' + f.depreciation_note, { italic: true, size: 9, justify: true, before: 3.5, after: 2 }));
            if (f.valuation_note)
                b.push(P(f.valuation_note, { italic: true, size: 9, justify: true, before: 3.5, after: 2 }));
        });
        if (schedules.length > 1) {
            const totalPmv = computed.reduce((s, c) => s + c.pmv, 0);
            const totalFsv = computed.reduce((s, c) => s + c.fsv, 0);
            b.push(P('Total Value of the Properties:', { bold: true, before: 4, after: 2.5 }));
            b.push({ t: 'table', size: 10, cols: [85, 42, 38.55],
                header: ['Particulars', 'Present Market Value (BDT)', 'Forced Sale Value (BDT)'],
                rows: [...schedules.map((sch, i) => [schedLabel(i) + (sch.title ? ' (' + sch.title + ')' : ''),
                        fmt(computed[i].pmv), fmt(computed[i].fsv)]),
                    [{ t: 'Total Value', bold: true }, { t: fmt(totalPmv), bold: true }, { t: fmt(totalFsv), bold: true }]] });
        }
        if (fd.letter_custom_after)
            b.push(P(fd.letter_custom_after, { justify: true, after: 3 }));
        b.push(P('The report has been prepared based on our physical inspection, verification, necessary documents as provided by concern office/individual, local market analysis and assessment to the best of our knowledge.',
            { justify: true, before: 3, after: 2 }));
        b.push(P('Detail Report and necessary attachments are enclosed herewith for your record and perusal.',
            { justify: true, after: 2 }));
        b.push(P('For any query, please feel free to contact us.', { after: 2 }));
        b.push(P('With best regards,', { after: 8 }));
        b.push({ t: 'signatures', signs: fd._signatories || [] });
        // Enclosures (union of annexure titles actually included)
        const encl = [];
        schedules.forEach(sch => {
            ANNEX[sch.type].forEach((title, i) => {
                const list = (sch.photos || {})['ann' + (i + 1)];
                if (Array.isArray(list) && list.length && !encl.some(e => e.title === title)) encl.push({ roman: ROMAN[i], title });
            });
        });
        if (encl.length) {
            const rows = [];
            for (let i = 0; i < encl.length; i += 2)
                rows.push([(i === 0 ? 'Encl:' : ''), (i + 1) + '. Annexure-' + encl[i].roman, ': ' + encl[i].title,
                    encl[i + 1] ? (i + 2) + '. Annexure-' + encl[i + 1].roman : '',
                    encl[i + 1] ? ': ' + encl[i + 1].title : '']);
            b.push({ t: 'table', size: 9, italic: true, cols: [14, 30, 52, 30, 39.55], header: null, rows, noBorder: true });
        }
        // ── Schedule details ──
        schedules.forEach(sch => b.push(...scheduleDetailBlocks(fd, sch)));
        // ── Overall + Declaration ──
        b.push({ t: 'pagebreak' });
        b.push(H('About our overall Valuation:'));
        b.push({ t: 'bullets', items: OVERALL_BULLETS });
        b.push(H('Declaration:'));
        b.push({ t: 'bullets', items: [...DECLARATION_BULLETS,
            'The report is duly signed by the authorized signatories of AMK and it contains ' +
            (totalPages || '') + ' (' + pageWord(totalPages || 0) + ') pages.'] });
        return b;
    }

    return { num, fmt, fmt2, dt, pageWord, ROMAN, schedLabel, TYPE_LABEL, ANNEX,
             ACCOUNT_FIELDS, BORROWER_FIELDS, ownerFields, scheduleFields, otherFeatureFields,
             civilFields, FLAT_SPEC_FIELDS, PRICE_FIELDS, WORK_COLS, compute, buildBlocks, subjectOf };
})();
