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
        return isNaN(d) ? v : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' });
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
        const landOnly = fd._formType === 'lbfl-land';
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
    const H = text => P(text, { size: 11, bold: true, underline: true, before: 6, after: 3 });
    const HC = text => P(text, { size: 11, bold: true, underline: true, align: 'center', before: 6, after: 3 });
    const kv = (rows, o) => ({ t: 'kv', rows, labelW: 62, ...(o || {}) });
    const val = (fd, k) => fd[k] || '';

    function synopsisTable(fd, c, forced) {
        const rows = [[
            'Land', val(fd, 'nature_deed'),
            c.landArea ? fmt2(c.landArea) + ' Dec' : '',
            forced ? fmt(c.landRate * c.fsvPct / 100) : fmt(c.landRate),
            'BDT ' + fmt(forced ? c.landFsv : c.landValue)]];
        if (!c.landOnly) {
            const shown = forced ? Math.round(c.buildingValue * c.fsvPct / 100) : c.buildingValue;
            rows.push(['Building' + (c.authorized ? '' : ' (Not Considered*)'), '-', '-', '-',
                'BDT ' + fmt(shown)]);
        }
        rows.push([{ t: forced ? 'Total Distressed Value' : 'Total Market Value', bold: true, span: 4 },
            { t: 'BDT ' + fmt(forced ? c.fsv : c.pmv), bold: true }]);
        return { t: 'table', size: 10, cols: [42, 28, 32, 30, 33.55],
            header: ['Security', 'Nature', 'Area (Decimal/Sft.)', 'Rate / (BDT)', 'Amount'], rows };
    }

    function buildBlocks(fd, totalPages) {
        const c = compute(fd);
        const b = [];
        const unauthNote = '*The building plan is not authorized; therefore the building value shown above has not been considered in the total value. The total value comprises land value only.';

        // ── Synopsis ──
        b.push({ t: 'pagebreak' });
        b.push(P('Synopsis of the Report', { size: 20, bold: true, align: 'center', after: 6 }));
        b.push({ t: 'table', size: 10, cols: [45, 8, 112.55], header: null, rows: [
            ['A/C Name', ':', val(fd, 'reference_account_name')],
            ['Property Owner', ':', val(fd, 'owner_name')],
            ["Father's Name", ':', val(fd, 'owner_father')],
            ['Address of Property', ':', val(fd, 'property_address')]] });
        b.push(HC('Present Market Value'));
        b.push(synopsisTable(fd, c, false));
        b.push(HC('Forced Sale Value'));
        b.push(synopsisTable(fd, c, true));
        if (!c.landOnly && !c.authorized)
            b.push(P(unauthNote, { italic: true, size: 9, justify: true, before: 3 }));

        // ── Letter + detail ──
        b.push({ t: 'pagebreak' });
        b.push(P('Ref.: ' + val(fd, 'letter_ref'), { after: 1 }));
        b.push(P('Date: ' + dt(fd.letter_date), { after: 4 }));
        (fd.submitted_to_block || '').split('\n').filter(Boolean).forEach((line, i) =>
            b.push(P(line, { bold: i === 0, after: 0.5 })));
        b.push(P('Ref. A/C Name: ' + val(fd, 'reference_account_name'),
            { size: 11, bold: true, align: 'center', before: 4, after: 3 }));
        b.push(P('Dear Sir,', { after: 2 }));
        b.push(P('Greetings from AMK Associates Limited and Thank You very much for referring us!', { after: 2 }));
        b.push(P('Pursuant to your communication through ' + (fd.comm_medium || 'email') +
            ', dated: ' + dt(fd.comm_date) + (fd.comm_person ? ', by ' + fd.comm_person : '') +
            ', we, AMK Associates Limited (‘‘AMK’’) has conducted the inspection, survey and valuation. Summary of the valuation is as below:',
            { justify: true, after: 3 }));

        b.push(HC('Particulars of Client'));
        b.push(H('Information of the Client:'));
        b.push(kv([['Name', val(fd, 'client_name')], ["Father's Name", val(fd, 'client_father')],
                   ['NID Number', val(fd, 'client_nid')]], { noBorder: true }));
        b.push(H('Address of the Client:'));
        b.push(kv([['Present & Permanent Address', val(fd, 'client_address')]], { noBorder: true }));
        b.push(H('Contact number of the Client:'));
        b.push(kv([['Contact Number', val(fd, 'client_contact')]], { noBorder: true }));

        b.push(HC('Particular of Engineer/Surveyor/Valuer'));
        b.push(H('Name of the Officer/Surveyor who made physical verification:'));
        b.push(kv([['Surveyor Name', val(fd, 'surveyor_name')], ['Designation', val(fd, 'surveyor_desig')],
                   ['NID Number', val(fd, 'surveyor_nid')], ['Contact Number', val(fd, 'surveyor_contact')],
                   ['Report prepared/composed by', val(fd, 'prepared_by')]], { noBorder: true }));
        b.push(H('Persons accompanied during visit:'));
        b.push(kv([['LBFL', val(fd, 'acc_lbfl')],
                   ["Client/Client's representative", val(fd, 'acc_client')],
                   ['Owner/Mortgager of land', val(fd, 'acc_owner')]], { noBorder: true }));

        b.push(HC('Particulars of the Property'));
        b.push(H('Date of Physical Verification:'));
        b.push(P(dt(fd.inspection_date), { after: 2 }));
        b.push(H('Address of the Place/Spot:'));
        b.push(P(val(fd, 'property_address'), { after: 2 }));
        b.push(H('Description of the Property:'));
        b.push(P(val(fd, 'property_description') || (c.landOnly ? 'Land' : 'Land & Building'), { after: 2 }));
        b.push(H("Owner/Mortgagor's Information:"));
        b.push(kv([['Property Owner Name', val(fd, 'owner_name')], ['Father Name', val(fd, 'owner_father')],
                   ['Mother Name', val(fd, 'owner_mother')],
                   ['Present & Permanent Address', val(fd, 'owner_address')],
                   ['Relationship with Borrower', val(fd, 'owner_relation')],
                   ['Ownership Category', val(fd, 'ownership_category')]], { noBorder: true }));
        b.push(H('Type of the Property:'));
        b.push(kv([['Nature as per Deed', val(fd, 'nature_deed')],
                   ['Nature as per physical inspection', val(fd, 'nature_physical')],
                   ['Demarcation', val(fd, 'demarcation')],
                   ['Approach road connectivity', val(fd, 'approach_road')],
                   ['Vehicle facility', val(fd, 'vehicle_facility')],
                   ['Electricity', val(fd, 'electricity')], ['Gas', val(fd, 'gas')],
                   ['Water Supply', val(fd, 'water')]]));
        b.push(H('Schedule of the Property:'));
        const schedRows = [['Holding No', val(fd, 'holding_no')], ['District', val(fd, 'district')],
            ['Mouza', val(fd, 'mouza')], ['Thana', val(fd, 'thana')],
            ['Sub-registrar office', val(fd, 'sro')], ['Local Authority', val(fd, 'local_authority')],
            ['J.L. No.', val(fd, 'jl_no')], ['Jote No.', val(fd, 'jote_no')],
            ['Khatian No.', val(fd, 'khatian_no')], ['Corresponding Dag No.', val(fd, 'dag_no')]];
        if (fd.mutation_khatian) schedRows.push(['Mutation Khatian No.', val(fd, 'mutation_khatian')]);
        schedRows.push(['Deed & date No.', val(fd, 'deed_no')]);
        b.push(kv(schedRows));
        b.push(H('Area of Land:'));
        b.push(kv([['As per Deed', fd.area_deed ? fmt2(fd.area_deed) + ' Decimal' : ''],
                   ['As per Mutation', fd.area_mutation ? fmt2(fd.area_mutation) + ' Decimal' : ''],
                   ['As per Actual Possession', fd.area_possession ? fmt2(fd.area_possession) + ' Decimal' : '']]));
        if (fd.area_note) b.push(P(fd.area_note, { italic: true, size: 9, justify: true, before: 3 }));
        b.push(H('Boundaries/Chowhoddi of the land:'));
        const chow = fd.chow || {};
        b.push({ t: 'table', size: 10, cols: [24, 38, 42, 32, 29.55],
            header: ['Direction', 'Chowhoddi in Deed', 'Present Chowhoddi', 'Demarcation', 'Access Road'],
            rows: ['North', 'South', 'East', 'West'].map(d => {
                const r = chow[d.toLowerCase()] || {};
                return [d, r.deed || '', r.present || '', r.demarcation || '', r.road || ''];
            }) });
        const paraField = (label, key) => { b.push(H(label)); b.push(P(val(fd, key), { justify: true, after: 2 })); };
        paraField(c.landOnly ? 'Location of the land (way to visit the property):'
                             : 'Location of the land/building (way to visit the property):', 'location_way');
        paraField('Nearest Landmark/ Important place:', 'nearest_landmark');
        paraField('Present occupancy/possession of the property:', 'occupancy');
        paraField('Importance of the location:', 'importance');
        paraField('Legal aspects of the property/type of property:', 'legal_aspect');
        paraField('Possibilities of future improvement or future disadvantage factor:', 'future_prospect');
        paraField('Unit price/Value of the land:', 'unit_price_text');

        if (!c.landOnly) {
            b.push(H('Technical Details of building:'));
            const tech = fd.tech || {};
            const techRow = (label, k) => {
                const plan = num(tech[k + '_plan']), phys = num(tech[k + '_physical']);
                return [label, tech[k + '_plan'] ? fmt(plan) : '', tech[k + '_physical'] ? fmt(phys) : '',
                        (tech[k + '_plan'] || tech[k + '_physical']) ? fmt(phys - plan) : ''];
            };
            b.push({ t: 'table', size: 10, cols: [62, 36, 38, 29.55],
                header: ['Particulars', 'As per Approved Plan (Sft.)', 'As Per Physical Inspection (Sft.)', 'Deviation / (Sft)'],
                rows: [techRow('No. of Stories', 'stories'),
                       techRow('Plinth Area (column to column)', 'plinth'),
                       techRow('Floor area (roof to roof)', 'floor')] });
            b.push(P(c.authorized
                ? 'Building Plan Status: Authorized (as per approved plan).'
                : 'Building Plan Status: Not Authorized. The building value below is shown for information only and has not been considered in the total value.',
                { bold: true, before: 4, after: 2 }));
            b.push(H('Basis of valuation of building/structure:'));
            const basisRows = c.rows.map(r => [
                r.name + (r.area ? '\nConstruction Area= ' + fmt(r.area) + ' sft.' : '') +
                (r.cost ? '\nConstruction cost= BDT ' + fmt(r.cost) : '') +
                '\nConstruction complete= ' + fmt(r.pct) + ' % Completed',
                'BDT ' + fmt(r.value)]);
            basisRows.push([{ t: 'Total construction value (BDT)', bold: true },
                            { t: 'BDT ' + fmt(c.constructionValue), bold: true }]);
            basisRows.push(['Depreciation' + (c.depPct ? ' @ ' + fmt2(c.depPct) + '%' : ''),
                            'BDT ' + fmt(c.depreciation)]);
            basisRows.push([{ t: 'Net value (BDT)' + (c.authorized ? '' : ' (Not Considered in Total*)'), bold: true },
                            { t: 'BDT ' + fmt(c.buildingValue), bold: true }]);
            b.push({ t: 'table', size: 10, cols: [110, 55.55],
                header: ['Construction Description', 'Total Value (BDT)'], rows: basisRows });
        }

        b.push(H('Value of total securities as per present market rate:'));
        const pmvRows = [[`Land (${fmt2(c.landArea)} Decimal X @ Tk. ${fmt(c.landRate)} - Per Decimal)`,
                          'BDT ' + fmt(c.landValue)]];
        if (!c.landOnly) pmvRows.push([
            'Structure (Building)' + (c.authorized ? '' : ' — Not Considered (Unauthorized Plan)*'),
            'BDT ' + fmt(c.buildingValue)]);
        pmvRows.push([{ t: 'Total Present Market Value (BDT)', bold: true },
                      { t: 'BDT ' + fmt(c.pmv), bold: true }]);
        pmvRows.push([{ t: 'In Word: Taka ' + inWords(c.pmv) + ' Only', span: 2 }]);
        b.push({ t: 'table', size: 10, cols: [110, 55.55], header: null, rows: pmvRows });

        b.push(H('Value of total securities as per forced sale rate:'));
        const fsvRows = [[`Land (${fmt(c.fsvPct)}% total value)`, 'BDT ' + fmt(c.landFsv)]];
        if (!c.landOnly) fsvRows.push([
            `Structure (${fmt(c.fsvPct)}% total value)` + (c.authorized ? '' : ' — Not Considered (Unauthorized Plan)*'),
            'BDT ' + fmt(Math.round(c.buildingValue * c.fsvPct / 100))]);
        fsvRows.push([{ t: `Total Forced Sale Value (${fmt(c.fsvPct)}% total value)`, bold: true },
                      { t: 'BDT ' + fmt(c.fsv), bold: true }]);
        fsvRows.push([{ t: 'In Word: Taka ' + inWords(c.fsv) + ' Only', span: 2 }]);
        b.push({ t: 'table', size: 10, cols: [110, 55.55], header: null, rows: fsvRows });
        if (!c.landOnly && !c.authorized)
            b.push(P(unauthNote, { italic: true, size: 9, justify: true, before: 3 }));

        b.push(H('Price Reference:'));
        b.push({ t: 'table', size: 10, cols: [45, 120.55], header: null, rows: [
            ['Maximum price', val(fd, 'price_max')], ['Minimum price', val(fd, 'price_min')],
            ['Recent Buy-Sell', val(fd, 'price_recent')], ['Basis of valuation', val(fd, 'price_basis')]] });

        b.push(H('About our overall Valuation:'));
        ['Physical inspection and measure, as necessary.', 'Interview with local people.',
         'Interview with owner.', 'Market price of recent transfer of property in nearby locality.',
         'Access road and transport facility.',
         'Current economic activity and development features in the locality.',
         'Future prospect of the locality.',
         'Present Market Value has been considered based on various parameters including but not limited to the above. Mentionable here that the said value may vary time to time on different aspects or situations which may not match with the basis of present valuation.',
         'In case of Forced Sale Value, the rate is assumed based on the property’s demand, price, marketability and other factors, which may have relation to unforeseen or uncontrollable event that drives to sell the property within a short duration.']
            .forEach(t => b.push(P(t, { justify: true, after: 1.5 })));

        b.push(H('Declaration:'));
        ['The valuation has been performed based on our physical inspection, verification, local market analysis and assessment to the best of our knowledge and all the information provided in this report is based on the property/ land related documents, other necessary documents and information as provided by concern office/individual.',
         'The inspection was limited to a visual examination only. So, AMK shall not be held responsible, for any latent defects not apparent during inspection.',
         'AMK’s responsibility is limited to the valuation of the said property only without considering any legal matter related to the property and documents as well.',
         'This report is not a certificate of title or ownership. Legal verification should be undertaken independently.',
         'The valuation reflects the market value on the date of inspection only. No responsibility is accepted for any changes in market conditions thereafter.',
         'Except inspection, survey and valuation of the said property, AMK or any of its Officials has no interest directly or indirectly, at present or in near future in any manner whatsoever in the subject matter of this report.',
         'This report is not intended to absolve the concerned parties from their contractual obligations.',
         'This report is confidential and intended only for the named client. AMK accepts no liability to any third party for any loss or damage suffered as a result of reliance on this report.',
         'The report is duly signed by the authorized signatories of AMK and it contains ' +
            (typeof totalPages === 'number' ? totalPages + ' (' + pageWord(totalPages) + ')' : '__NUMPAGES__') + ' pages.',
         'The report has been prepared based on our physical inspection, verification, necessary documents as provided by concern office/individual, local market analysis and assessment to the best of our knowledge.',
         'Necessary attachments are enclosed herewith for your record and perusal.']
            .forEach(t => b.push(P(t, { justify: true, after: 1.5 })));
        b.push(P('For any query, please feel free to contact us.', { before: 3, after: 1 }));
        b.push(P('With best regards,', { after: 2 }));
        b.push({ t: 'signatures', signs: fd._signatories || [] });

        const encl = [];
        ANNEX.forEach((title, i) => {
            const list = (fd.photos || {})['ann' + (i + 1)];
            if (Array.isArray(list) && list.length) encl.push({ roman: ROMAN[i], title });
        });
        if (encl.length) {
            const rows = [];
            for (let i = 0; i < encl.length; i += 2)
                rows.push([(i === 0 ? 'Encl:' : ''), (i + 1) + '. Annexure-' + encl[i].roman, ': ' + encl[i].title,
                    encl[i + 1] ? (i + 2) + '. Annexure-' + encl[i + 1].roman : '',
                    encl[i + 1] ? ': ' + encl[i + 1].title : '']);
            b.push({ t: 'table', size: 9, italic: true, cols: [14, 30, 52, 30, 39.55],
                     header: null, rows, noBorder: true });
        }

        // ── Annexures ──
        ANNEX.forEach((title, i) => {
            const list = (fd.photos || {})['ann' + (i + 1)];
            if (!Array.isArray(list) || !list.length) return;
            b.push({ t: 'pagebreak' });
            b.push(P('Annexure-' + ROMAN[i] + ': ' + title,
                { size: 11, bold: true, italic: true, underline: true, after: 3 }));
            if (title === 'Hand Sketch Map') {
                b.push(P('Location Map of the Property', { size: 11, after: 1 }));
                b.push(P('A/C: ' + val(fd, 'reference_account_name'), { size: 11, after: 1 }));
                b.push(P('At Mouza- ' + val(fd, 'mouza') + ', P.S- ' + val(fd, 'thana') +
                    ', District- ' + val(fd, 'district'), { size: 11, after: 2 }));
                if (fd.ann_sketch_caption) b.push(P(fd.ann_sketch_caption, { size: 11, align: 'center', after: 2 }));
            }
            if (title === 'Mouza Map') {
                b.push(P('A/C: ' + val(fd, 'reference_account_name'), { size: 11, after: 1 }));
                b.push(P('At Mouza- ' + val(fd, 'mouza') + ', P.S- ' + val(fd, 'thana') +
                    ', District- ' + val(fd, 'district'), { size: 11, after: 2 }));
                if (fd.ann_mouza_caption) b.push(P(fd.ann_mouza_caption, { size: 11, align: 'center', after: 2 }));
            }
            if (title === 'Location on Google Map' && fd.ann_coordinate)
                b.push(P('Location Co-ordinate: ' + fd.ann_coordinate, { size: 11, after: 2 }));
            if (title.startsWith('Status')) {
                if (fd.ann_master_caption) b.push(P(fd.ann_master_caption, { size: 11, align: 'center', after: 1 }));
                if (fd.ann_master_sheet) b.push(P(fd.ann_master_sheet, { size: 11, align: 'center', after: 2 }));
            }
            b.push({ t: 'images', photos: list, qr: title.startsWith('QR Code'), perPage: list.length >= 2 ? 2 : 1 });
            if (title === 'QR Code for Map of the Property') {
                b.push(P('Instructions for use:', { size: 11, bold: true, after: 1 }));
                ['Download & install any QR Code scanner/reader.',
                 'Scan the attached QR Code.',
                 'Open the link using Google Chrome/any browser.']
                    .forEach(s => b.push(P(s, { italic: true, after: 0.5 })));
            }
        });
        return b;
    }

    return { num, fmt, fmt2, dt, inWords, ROMAN, ANNEX, GROUPS, compute, buildBlocks };
})();
