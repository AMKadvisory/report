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
    const schedLabel = i => 'Schedule-' + (i + 1); // Schedule-1, Schedule-2 (hand-made reports)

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
    // spacing values (before/after) are in POINTS (renderers convert)
    const P = (text, o) => Object.assign({ t: 'para', text: text ?? '' }, o || {});
    // lettered section heading "A. Particulars of Account:" — letter is
    // assigned in buildBlocks so it runs on across schedules (A … S)
    const H = text => ({ t: 'heading', text });

    function kvBlock(fields, values) {
        return { t: 'kv', labelW: 58, rows: fields.map(fld => [fld.label, (values || {})[fld.key] ?? '']) };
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
                rows: dirs.map(d => [{ t: d, bold: true, align: 'left' }, { t: (rows[d] || {}).present || '', align: 'left' }, { t: (rows[d] || {}).demarcation || '', align: 'left' }]) };
        }
        const L = v => ({ t: v || '', align: 'left' });
        return { t: 'table', cols: [19, 45, 36.2, 33, 32.35],
            header: ['Direction', 'Chowhoddi as per Deed', 'Present Chowhoddi', 'Demarcation', 'Access Road'],
            rows: dirs.map(d => { const r = rows[d] || {};
                return [{ t: d, bold: true, align: 'left' }, L(r.deed), L(r.present), L(r.demarcation), L(r.road)]; }) };
    }
    function chowSectionBlocks(sch, flatChow) {
        const out = [];
        chowBlocksOf(sch, flatChow).forEach(block => {
            if (block.title) out.push(P(block.title, { size: 10, bold: true, after: 4 }));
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
                    out.push(P(cs.text, { justify: true, after: 12 }));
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
        // widths sum to the text width (last column was ~4.5 mm before → tall header)
        return { t: 'table', size: 9,
            cols: [21, 14.5, 11, 11, 11, 16, 14, 12.5, 14, 14, 11, 0].map((w, i, a) => i === a.length - 1 ? 165.55 - a.slice(0, -1).reduce((s, x) => s + x, 0) : w),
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
        const fsvHead = 'Forced Sale Value (' + (c.fsvPct === 80 ? '20% less to Present Market Value'
            : c.fsvPct + '% of Present Market Value') + ')';
        if (sch.type === 'land') {
            // hand-made reports (Shawon Cha / AMK-1576): Land rows, then "Mouza Value" rows
            const rows = c.landRows.map(r => [{ t: r.desc || 'Land', align: 'left' }, fmt2(r.area), fmt(r.rate),
                { t: fmt(r.value), bold: true }, fmt(Math.round(r.value * c.fsvPct / 100))]);
            if (c.landRows.length > 1)
                rows.push([{ t: 'Total', bold: true, align: 'left' },
                    { t: fmt2(c.landRows.reduce((s, r) => s + r.area, 0)), bold: true }, '',
                    { t: fmt(c.pmv), bold: true }, { t: fmt(c.fsv), bold: true }]);
            const named = c.mouzaRows.filter(r => r.desc && !/^mouza value$/i.test(r.desc.trim()));
            if (named.length) {
                rows.push([{ t: 'Mouza Value', bold: true, span: 5, align: 'left' }]);
                c.mouzaRows.forEach(r => rows.push([{ t: r.desc || 'Mouza Value', align: 'left' }, fmt2(r.area), fmt(r.rate), fmt(r.value), '']));
            } else c.mouzaRows.forEach(r => rows.push([{ t: 'Mouza Value', align: 'left' }, fmt2(r.area), fmt(r.rate), fmt(r.value), '']));
            return { t: 'table', size: 10, cols: [48, 28, 30, 30, 29.55],
                header: ['Description', 'Total Land Area (Decimal)', 'Present Rate per Decimal\n(BDT)',
                         'Present Market Value (BDT)', fsvHead],
                subheader: ['', 'a', 'b', 'c=a*b', 'd=c*' + c.fsvPct + '%'], rows };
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
        // Knit Men Composite (Land with Building)
        const rows = [[{ t: 'Land & Building', align: 'left' }, fmt2(c.area), fmt(c.rate), fmt(c.landValue),
            fmt(c.buildingValue), { t: fmt(c.pmv), bold: true }, fmt(c.fsv)]];
        if (c.mouzaRate || c.mouzaArea)
            rows.push([{ t: 'Mouza Value', align: 'left' }, fmt2(c.mouzaArea || c.area), fmt(c.mouzaRate), fmt(c.mouzaValue), '', '', '']);
        return { t: 'table', size: 10, cols: [30, 20, 23, 23, 23, 23, 23.55],
            header: ['Description', 'Total Land Area (Decimal)', 'Present Rate per Decimal\n(BDT)',
                     'Land Value (BDT)', 'Building Value (BDT)', 'Total Value (BDT)', 'Forced Sale Value\n(BDT)'],
            subheader: ['', 'a', 'b', 'c=a*b', 'd', 'e=c+d', 'f=e*' + c.fsvPct + '%'], rows };
    }

    // ── Annexures (format of the hand-made CBPLC reports, same as LBFL) ──
    // numbering follows the Encl list (union of annexures present), each
    // page repeats the heading, maps/SRO 6.23"×7", Google map 6.23"×4" (2 per
    // page), QR 2"×2" (video + map QR on one page), photos 6.23"×4" two per
    // page with captions under them, two portrait photos side by side.
    const BOX = { photo: [158.2, 101.6], half: [76.2, 101.6], map: [158.2, 177.8], qr: [50.8, 50.8] };
    const ANNEX_ORDER = ['Hand Sketch Map', 'Mouza Map', 'Location on Google Map', 'QR Code for video of the Property',
        'QR Code for Map of the Property', 'SRO Mouza Value', 'Status in Area Master Plan', 'Photograph of Property'];
    const normTitle = t => /status in area master plan/i.test(t) ? 'Status in Area Master Plan' : t;
    function enclList(schedules) {
        const present = new Set();
        schedules.forEach(sch => ANNEX[sch.type].forEach((title, i) => {
            const list = (sch.photos || {})['ann' + (i + 1)];
            if (Array.isArray(list) && list.some(p => p && p.dataUrl)) present.add(normTitle(title));
        }));
        return ANNEX_ORDER.filter(t => present.has(t)).map((title, i) => ({ title, roman: ROMAN[i] }));
    }
    const isPortrait = p => p && p._w && p._h && p._h > p._w * 1.05;
    function photoRows(list) {
        const rows = [];
        for (let i = 0; i < list.length; i++) {
            const p = list[i];
            if (isPortrait(p) && isPortrait(list[i + 1])) {
                rows.push([p, list[i + 1]].map(x => ({ src: x.dataUrl, box: BOX.half, fit: 'cover', caption: x.caption || '' })));
                i++;
            } else rows.push([{ src: p.dataUrl, box: isPortrait(p) ? BOX.half : BOX.photo, fit: 'cover', caption: p.caption || '' }]);
        }
        return rows;
    }
    function annexBlocks(fd, sch, encl) {
        const blocks = [];
        const titles = ANNEX[sch.type];
        const photos = sch.photos || {};
        const f = sch.fields || {};
        const suffix = sch._total > 1 ? ' (' + schedLabel(sch._i) + ')' : '';
        const mouzaLine = () => P('At Mouza- ' + (f.sch_mouza || '') + ', P.S- ' + (f.sch_thana || '') +
            ', District- ' + (f.sch_district || ''), { size: 11, after: 11 });
        const acLine = () => P('A/C: ' + (fd.reference_account_name || ''), { size: 11 });
        const cap = t => P(t, { size: 11, align: 'center', after: 11 });
        let prevQrVideo = false;
        titles.forEach((rawTitle, i) => {
            const title = normTitle(rawTitle);
            const list = (Array.isArray(photos['ann' + (i + 1)]) ? photos['ann' + (i + 1)] : []).filter(p => p && p.dataUrl);
            if (!list.length) { prevQrVideo = false; return; }
            const en = encl.find(e => e.title === title);
            const head = () => ({ t: 'annexhead', roman: en ? en.roman : ROMAN[i], title: title + suffix });
            if (title === 'QR Code for Map of the Property' && prevQrVideo) blocks.push(P('', { after: 24 }));
            else blocks.push({ t: 'pagebreak' });
            prevQrVideo = title === 'QR Code for video of the Property' && list.length === 1;
            if (title === 'Photograph of Property') {
                photoRows(list).forEach((row, r) => {
                    if (r && r % 2 === 0) blocks.push({ t: 'pagebreak' });
                    if (r % 2 === 0) blocks.push(head());
                    blocks.push({ t: 'photorow', items: row, after: r % 2 === 0 ? 36 : 0 });
                });
            } else if (title === 'Location on Google Map') {
                list.forEach((p, k) => {
                    if (k && k % 2 === 0) blocks.push({ t: 'pagebreak' });
                    if (k % 2 === 0) {
                        blocks.push(head());
                        if (f.ann_coordinate) blocks.push(P('Location Co-ordinate: ' + f.ann_coordinate, { size: 11, after: 11 }));
                    }
                    blocks.push({ t: 'photorow', items: [{ src: p.dataUrl, box: list.length === 1 ? BOX.map : BOX.photo,
                        fit: 'fill', caption: p.caption || '' }], after: k % 2 === 0 ? 12 : 0 });
                });
            } else if (title.startsWith('QR Code')) {
                blocks.push(head());
                list.forEach(p => blocks.push({ t: 'photorow', items: [{ src: p.dataUrl, box: BOX.qr, fit: 'fill', caption: p.caption || '' }] }));
                if (title === 'QR Code for Map of the Property') {
                    blocks.push(P('Instructions for use:', { size: 11, bold: true, after: 2 }));
                    blocks.push({ t: 'numlist', bullet: true, italic: true, items: ['Download & install any QR Code scanner/reader.',
                        'Scan the attached QR Code.', 'Open the link using Google Chrome/any browser.'] });
                }
            } else {   // Hand Sketch, Mouza Map, SRO Mouza Value, Status in Area Master Plan: 6.23" × 7"
                list.forEach((p, k) => {
                    if (k) blocks.push({ t: 'pagebreak' });
                    blocks.push(head());
                    if (title === 'Hand Sketch Map') {
                        blocks.push(P('Location Map of the Property', { size: 11 }));
                        blocks.push(acLine()); blocks.push(mouzaLine());
                    } else if (title === 'Mouza Map') { blocks.push(acLine()); blocks.push(mouzaLine()); }
                    blocks.push({ t: 'photorow', items: [{ src: p.dataUrl, box: BOX.map, fit: 'fill', caption: p.caption || '' }] });
                    if (k === list.length - 1) {
                        if (title === 'Hand Sketch Map' && f.ann_sketch_caption) blocks.push(cap(f.ann_sketch_caption));
                        if (title === 'Mouza Map' && f.ann_mouza_caption) blocks.push(cap(f.ann_mouza_caption));
                        if (title.startsWith('Status')) {
                            if (f.ann_master_caption) blocks.push(cap(f.ann_master_caption));
                            if (f.ann_master_sheet) blocks.push(cap(f.ann_master_sheet));
                        }
                    }
                });
            }
        });
        (sch.customAnnexures || []).forEach(ca => {
            const list = (Array.isArray(ca.photos) ? ca.photos : []).filter(p => p && p.dataUrl);
            if (!list.length && !ca.title) return;
            blocks.push({ t: 'pagebreak' });
            blocks.push({ t: 'annexhead', raw: ca.title || 'Annexure' });
            if (ca.caption) blocks.push(cap(ca.caption));
            if (ca.perPage === 1) list.forEach((p, k) => {
                if (k) { blocks.push({ t: 'pagebreak' }); blocks.push({ t: 'annexhead', raw: ca.title || 'Annexure' }); }
                blocks.push({ t: 'photorow', items: [{ src: p.dataUrl, box: BOX.map, fit: 'fill', caption: p.caption || '' }] });
            });
            else photoRows(list).forEach((row, r) => {
                if (r && r % 2 === 0) { blocks.push({ t: 'pagebreak' }); blocks.push({ t: 'annexhead', raw: ca.title || 'Annexure' }); }
                blocks.push({ t: 'photorow', items: row, after: r % 2 === 0 ? 36 : 0 });
            });
        });
        return blocks;
    }

    function sameVals(a, b, keys) { return keys.every(k => String((a || {})[k] || '').trim() === String((b || {})[k] || '').trim()); }

    function scheduleDetailBlocks(fd, sch, first, encl, totalPages) {
        const f = sch.fields || {};
        const b = [];
        const flat = sch.type === 'flat';
        b.push({ t: 'pagebreak' });
        // Account / owner once; a later schedule repeats them only when they differ (AMK-1390)
        const accFields = flat ? BORROWER_FIELDS : ACCOUNT_FIELDS;
        const showAcc = sch._i === 0 || !sameVals(f, (first.fields || {}), accFields.map(x => x.key));
        const own = ownerFields(flat);
        const showOwn = sch._i === 0 || !sameVals(f, (first.fields || {}), own.map(x => x.key));
        if (sch._i === 0 || showAcc || showOwn) {
            if (showAcc) {
                b.push(H(flat ? 'Particulars of Proposed Borrower:' : 'Particulars of Account:'));
                b.push(kvBlock(accFields, f));
            }
            if (showOwn) {
                b.push(H('Particulars of Property Owner:'));
                b.push(kvBlock(own, f));
            }
        }
        if (sch._total > 1)
            b.push(P(schedLabel(sch._i) + (sch.title ? ' (' + sch.title + ')' : ''),
                { size: 12, bold: true, align: 'center', after: 12, keepNext: true }));
        else if (sch.title)
            b.push(P(sch.title, { size: 12, bold: true, align: 'center', after: 12, keepNext: true }));
        b.push(H('Schedule of Property:'));
        b.push(kvBlock(scheduleFields(sch.type), f));
        b.push(...customSectionBlocks(sch, 'after-schedule'));
        b.push(H('Property Identification:'));
        if (flat) b.push(P('Property:', { size: 10, bold: true, underline: true, after: 4 }));
        b.push(...chowSectionBlocks(sch, false));
        if (flat) {
            b.push(P('Flat:', { size: 10, bold: true, underline: true, after: 4 }));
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
                b.push({ t: 'table', size: 9, cols: [38, ...Array(10).fill(12.755)],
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
                subheader: ['', 'a', 'b', 'c', 'd=a*c', 'e=b*c', 'f', 'g=d*f', 'h=e*f'], rows: fvRows, gap: 3 });
            b.push(P('*Note: 1. Building value has been considered based on Approved Plan and construction cost as per current market standards.',
                { italic: true, size: 9, justify: true, after: f.depreciation_note ? 0 : 12 }));
            if (f.depreciation_note) b.push(P('2. ' + f.depreciation_note, { italic: true, size: 9, justify: true, after: 12 }));
        }
        b.push(...customSectionBlocks(sch, 'before-price'));
        b.push(H('Price Reference:'));
        b.push(kvBlock(PRICE_FIELDS, f));
        if (f.observation || (sch.customSections || []).some(cs => cs.placement === 'after-observation')) {
            b.push(H(sch.type === 'flat' ? 'Observations/Comments:' : 'Observation/Comments:'));
            if (f.observation) b.push(P(f.observation, { justify: true, after: 12 }));
            b.push(...customSectionBlocks(sch, 'after-observation'));
        }
        // About + Declaration close every schedule (as in the hand-made reports)
        b.push(H('About our overall Valuation:'));
        b.push({ t: 'numlist', items: OVERALL_BULLETS });
        b.push(H('Declaration:'));
        b.push({ t: 'numlist', line: 1.15, items: [...DECLARATION_BULLETS,
            'The report is duly signed by the authorized signatories of AMK and it contains ' +
            (typeof totalPages === 'number' ? totalPages + ' (' + pageWord(totalPages) + ')' : '__NUMPAGES__') + ' pages.'] });
        b.push(...annexBlocks(fd, sch, encl));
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
        const encl = enclList(schedules);
        const b = [];
        // ── Letter (page 2) ──
        b.push({ t: 'pagebreak' });
        b.push(P('Ref.: ' + (fd.letter_ref || ''), { after: 11 }));
        b.push(P('Date: ' + dt(fd.letter_date), { after: 11 }));
        const toLines = (fd.submitted_to_block || '').split('\n').filter(s => s.trim());
        toLines.forEach((line, i) => b.push(P(line, { bold: i === 0, after: i === toLines.length - 1 ? 11 : 0 })));
        b.push({ t: 'kv', labelW: 30, colonW: 6, rows: [
            ['Subject', subjectOf(fd, schedules)],
            ['Ref. A/C Name', fd.reference_account_name || '']], bold: true, noBorder: true, gap: 11, rowGap: 6 });
        b.push(P('Dear Sir,', { after: 11 }));
        b.push(P(fd.greeting || 'Greetings from AMK Advisory Limited and Thank You very much for referring us!',
            { after: 11 }));
        b.push(P('Pursuant to your communication through ' + (fd.comm_medium || 'email') +
            ', dated: ' + dt(fd.comm_date) + (fd.comm_person ? ', by ' + fd.comm_person : '') +
            ', we, AMK Advisory Limited (\u2018\u2018AMK\u2019\u2019) has conducted the inspection, survey and valuation. Summary of the valuation is as below:',
            { justify: true, after: 11 }));
        if (fd.letter_custom_before)
            b.push(P(fd.letter_custom_before, { justify: true, after: 11 }));
        schedules.forEach((sch, i) => {
            if (schedules.length > 1)
                b.push(P(schedLabel(i) + (sch.title ? ' (' + sch.title + ')' : '') + ':',
                    { bold: true, after: 4, keepNext: true }));
            else if (sch.title)
                b.push(P(sch.title + ':', { bold: true, after: 4, keepNext: true }));
            const f = sch.fields || {};
            const hasNote = (sch.type === 'flat' && f.depreciation_note) || f.valuation_note;
            b.push(Object.assign(valuationTable(sch, computed[i]), { gap: hasNote ? 2 : 11 }));
            if (sch.type === 'flat' && f.depreciation_note)
                b.push(P('*Note: ' + f.depreciation_note, { italic: true, size: 9, justify: true, after: f.valuation_note ? 0 : 11 }));
            if (f.valuation_note)
                b.push(P(f.valuation_note, { italic: true, size: 9, justify: true, after: 11 }));
        });
        if (schedules.length > 1) {
            const totalPmv = computed.reduce((s, c) => s + c.pmv, 0);
            const totalFsv = computed.reduce((s, c) => s + c.fsv, 0);
            b.push(P('Total Value of the Properties:', { bold: true, after: 4, keepNext: true }));
            b.push({ t: 'table', size: 10, cols: [85, 42, 38.55],
                header: ['Particulars', 'Present Market Value (BDT)', 'Forced Sale Value (BDT)'],
                rows: [...schedules.map((sch, i) => [schedLabel(i) + (sch.title ? ' (' + sch.title + ')' : ''),
                        fmt(computed[i].pmv), fmt(computed[i].fsv)]),
                    [{ t: 'Total Value', bold: true }, { t: fmt(totalPmv), bold: true }, { t: fmt(totalFsv), bold: true }]], gap: 11 });
        }
        if (fd.letter_custom_after)
            b.push(P(fd.letter_custom_after, { justify: true, after: 11 }));
        b.push(P('The report has been prepared based on our physical inspection, verification, necessary documents as provided by concern office/individual, local market analysis and assessment to the best of our knowledge.',
            { justify: true, after: 11 }));
        b.push(P('Detail Report and necessary attachments are enclosed herewith for your record and perusal.',
            { justify: true, after: 11 }));
        b.push(P('For any query, please feel free to contact us.', { after: 11 }));
        b.push(P('With best regards,', { after: 0 }));
        b.push({ t: 'signatures', signs: fd._signatories || [] });
        if (encl.length) {   // column-wise: 1-4 left, 5-8 right
            const half = Math.ceil(encl.length / 2), rows = [];
            for (let r = 0; r < half; r++) {
                const a = encl[r], z = encl[r + half];
                rows.push([r === 0 ? 'Encl:' : '', (r + 1) + '. Annexure-' + a.roman, ': ' + a.title,
                           z ? (r + half + 1) + '. Annexure-' + z.roman : '', z ? ': ' + z.title : '']
                          .map(x => ({ t: x, align: 'left' })));
            }
            b.push({ t: 'table', size: 9, italic: true, cols: [13.5, 24.6, 50.8, 27, 54], header: null, rows, noBorder: true, tight: true });
        }
        // ── Detail report per schedule (+ About, Declaration, Annexures) ──
        schedules.forEach(sch => b.push(...scheduleDetailBlocks(fd, sch, schedules[0], encl, totalPages)));
        // letter the section headings A., B., C. … across the whole report
        let n = 0;
        b.forEach(x => { if (x.t === 'heading' && !x.center) x.letter = String.fromCharCode(65 + (n++ % 26)); });
        return b;
    }

    // natural size of photos (portrait pairs) + crop/fit helper for renderers
    async function measurePhotos(fd) {
        const all = [];
        (fd.schedules || []).forEach(s => {
            Object.values(s.photos || {}).forEach(l => Array.isArray(l) && l.forEach(p => all.push(p)));
            (s.customAnnexures || []).forEach(ca => (ca.photos || []).forEach(p => all.push(p)));
        });
        await Promise.all(all.map(p => (p && p.dataUrl && !(p._w && p._h)) ? new Promise(res => {
            const im = new Image();
            im.onload = () => { p._w = im.naturalWidth; p._h = im.naturalHeight; res(); };
            im.onerror = () => res();
            im.src = p.dataUrl;
        }) : null));
    }
    async function fitImage(src, boxW, boxH, fit) {
        if (fit === 'fill') return { src, w: boxW, h: boxH };
        const im = await new Promise(res => {
            const x = new Image(); x.onload = () => res(x); x.onerror = () => res(null); x.src = src;
        });
        if (!im || !im.naturalWidth) return { src, w: boxW, h: boxH };
        const iw = im.naturalWidth, ih = im.naturalHeight, boxR = boxW / boxH, r = iw / ih;
        if (fit !== 'cover') { const s = Math.min(boxW / iw, boxH / ih); return { src, w: iw * s, h: ih * s }; }
        if (Math.abs(r - boxR) < 0.02) return { src, w: boxW, h: boxH };
        let sw = iw, sh = ih, sx = 0, sy = 0;
        if (r > boxR) { sw = ih * boxR; sx = (iw - sw) / 2; } else { sh = iw / boxR; sy = (ih - sh) / 2; }
        const cv = document.createElement('canvas');
        const scale = Math.min(1, 1600 / Math.max(sw, sh));
        cv.width = Math.round(sw * scale); cv.height = Math.round(sh * scale);
        cv.getContext('2d').drawImage(im, sx, sy, sw, sh, 0, 0, cv.width, cv.height);
        return { src: cv.toDataURL('image/jpeg', 0.88), w: boxW, h: boxH };
    }

    return { num, fmt, fmt2, dt, pageWord, ROMAN, schedLabel, TYPE_LABEL, ANNEX, measurePhotos, fitImage, BOX,
             ACCOUNT_FIELDS, BORROWER_FIELDS, ownerFields, scheduleFields, otherFeatureFields,
             civilFields, FLAT_SPEC_FIELDS, PRICE_FIELDS, WORK_COLS, compute, buildBlocks, subjectOf };
})();
