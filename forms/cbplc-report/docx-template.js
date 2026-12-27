// ═══════════════════════════════════════════════════════════
//  forms/cbplc-report/docx-template.js
//  City Bank PLC multi-schedule report as a real .docx (JSZip).
//  Format copied from the hand-made CBPLC reports (AMK-1390,
//  AMK-1576, Knit Men, Shawon Cha) — same house style as LBFL:
//   • Times New Roman, text colour #333333, A4,
//     margins T1"/B0.75"/L1"/R0.75", footer "Page X of Y" (8pt, bold numbers)
//   • cover: title 18pt bold → Reference A/C / Ref No / W/O date / inspection
//     date and surveyor table (11pt bold) → Submitted by / Submitted to box
//   • lettered section headings "A. Particulars of Account:", one blank line
//     between blocks, light khaki table borders
//   • annexures: heading on every page, photos 6.23"×4" two per page,
//     portrait pairs side by side (3"×4" each), captions UNDER pictures,
//     maps 6.23"×7", QR codes 2"×2" (Annexure V + VI on one page)
//  Spacing values from model.js are in points.
// ═══════════════════════════════════════════════════════════
const CBPLCDocx = (() => {
    const M = () => CBPLCModel;
    const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
        .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const TW = mm => Math.round(mm * 56.7);   // mm -> twips
    const PT = pt => Math.round(pt * 20);     // pt -> twips
    const EMU = mm => Math.round(mm * 36000); // mm -> EMU
    const CW = 165.55;                        // text width (mm)
    const INK = '333333';
    const LINE = 'DDD9C3';                    // table borders (hand-made report)

    function run(text, o) {
        o = o || {};
        const sz = Math.round((o.size || 10) * 2);
        let rPr = '<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>';
        if (o.bold) rPr += '<w:b/>';
        if (o.italic) rPr += '<w:i/>';
        rPr += '<w:color w:val="' + (o.color || INK) + '"/>';
        rPr += '<w:sz w:val="' + sz + '"/><w:szCs w:val="' + sz + '"/>';
        if (o.underline) rPr += '<w:u w:val="single"/>';
        const parts = String(text ?? '').split('\n');
        const inner = parts.map((p, i) =>
            (i ? '<w:br/>' : '') + '<w:t xml:space="preserve">' + esc(p) + '</w:t>').join('');
        return '<w:r><w:rPr>' + rPr + '</w:rPr>' + inner + '</w:r>';
    }
    const field = (name, o) => '<w:r><w:fldChar w:fldCharType="begin"/></w:r>' +
        '<w:r><w:instrText xml:space="preserve"> ' + name + ' </w:instrText></w:r>' +
        '<w:r><w:fldChar w:fldCharType="separate"/></w:r>' + run('1', o) +
        '<w:r><w:fldChar w:fldCharType="end"/></w:r>';
    // text with "__NUMPAGES__" -> runs with a NUMPAGES field
    function runs(text, o) {
        const s = String(text ?? '');
        if (!s.includes('__NUMPAGES__')) return run(s, o);
        const [pre, post] = s.split('__NUMPAGES__');
        return run(pre, o) + field('NUMPAGES', o) + run(post, o);
    }
    function pPr(o) {
        o = o || {};
        let x = '';
        if (o.keepNext) x += '<w:keepNext/>';
        if (o.border) x += '<w:pBdr><w:top w:val="single" w:sz="6" w:space="1" w:color="' + INK + '"/></w:pBdr>';
        const line = o.line ? Math.round(240 * o.line) : 240;
        x += '<w:spacing w:before="' + PT(o.before || 0) + '" w:after="' + PT(o.after ?? 0) +
             '" w:line="' + line + '" w:lineRule="auto"/>';
        if (o.hang) x += '<w:ind w:left="' + TW(o.hang) + '" w:hanging="' + TW(o.hangBy || 6.35) + '"/>';
        else if (o.indent || o.indentRight) x += '<w:ind w:left="' + TW(o.indent || 0) + '" w:right="' + TW(o.indentRight || 0) + '"/>';
        if (o.align === 'center') x += '<w:jc w:val="center"/>';
        else if (o.align === 'right') x += '<w:jc w:val="right"/>';
        else if (o.justify) x += '<w:jc w:val="both"/>';
        return '<w:pPr>' + x + '</w:pPr>';
    }
    const para = (text, o) => '<w:p>' + pPr(o) + runs(text, o) + '</w:p>';
    const pageBreak = () => '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/><w:rPr><w:sz w:val="2"/></w:rPr></w:pPr>' +
        '<w:r><w:rPr><w:sz w:val="2"/></w:rPr><w:br w:type="page"/></w:r></w:p>';
    const gapPara = pt => pt > 0 ? '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="' + PT(pt) +
        '" w:lineRule="exact"/></w:pPr><w:r><w:rPr><w:sz w:val="2"/></w:rPr><w:t></w:t></w:r></w:p>' : '';

    function bordersXml(noBorder, color) {
        return noBorder
            ? '<w:tblBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/></w:tblBorders>'
            : '<w:tblBorders>' + ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']
                .map(s => '<w:' + s + ' w:val="single" w:sz="4" w:space="0" w:color="' + (color || LINE) + '"/>').join('') + '</w:tblBorders>';
    }
    function tableXml(blk) {
        const cols = blk.cols;
        const grid = cols.map(w => '<w:gridCol w:w="' + TW(w) + '"/>').join('');
        const sz = blk.size || 10;
        let keepRow = false;   // small tables stay on one page (keep-with-next on every row but the last)
        const cellXml = (cell, widthMm, isHeader, startIdx, vm) => {
            const isObj = typeof cell === 'object' && cell !== null;
            const text = String(isObj ? (cell.t ?? '') : (cell ?? ''));
            const span = isObj && cell.span ? cell.span : 1;
            const align = (isObj && cell.align) || (startIdx === 0 && !isHeader ? 'left' : 'center');
            const bold = isHeader || (isObj && cell.bold);
            const o = { size: sz, bold, italic: blk.italic, align: align === 'left' ? undefined : align,
                        justify: isObj && cell.justify, keepNext: keepRow };
            let tcPr = '<w:tcW w:w="' + TW(widthMm) + '" w:type="dxa"/>';
            if (span > 1) tcPr += '<w:gridSpan w:val="' + span + '"/>';
            if (vm) tcPr += '<w:vMerge' + (vm === 'restart' ? ' w:val="restart"' : '') + '/>';
            tcPr += '<w:vAlign w:val="' + (isHeader ? 'center' : 'top') + '"/>';
            let inner;
            if (isObj && cell.bu) {   // first line bold+underlined (Foundation / Ground Floor …)
                const [first, ...rest] = text.split('\n');
                inner = '<w:p>' + pPr(o) + run(first, { ...o, bold: true, underline: true }) +
                    (rest.length ? run('\n' + rest.join('\n'), o) : '') + '</w:p>';
            } else inner = para(text, o);
            return '<w:tc><w:tcPr>' + tcPr + '</w:tcPr>' + inner + '</w:tc>';
        };
        const cellTxt = c => String(typeof c === 'object' && c !== null ? (c.t ?? '') : (c ?? ''));
        const rowXml = (cells, isHeader, vm) => {
            let ci = 0, out = '';
            cells.forEach((c, k) => {
                const span = (typeof c === 'object' && c && c.span) || 1;
                const w = cols.slice(ci, ci + span).reduce((a, x) => a + x, 0);
                out += cellXml(vm === 'continue' && k === 0 ? '' : c, w, isHeader, ci, k === 0 ? vm : null);
                ci += span;
            });
            return '<w:tr><w:trPr><w:cantSplit/></w:trPr>' + out + '</w:tr>';
        };
        let rows = '';
        // small tables stay on one page: keep-with-next on every row but the last
        const nRows = (blk.rows || []).length, small = nRows + (blk.header ? 1 : 0) <= 14;
        keepRow = small && nRows > 0;
        if (blk.header && blk.subheader && cellTxt(blk.subheader[0]) === '') {
            // first header cell ("Description"/"Floor") spans header + letter row
            rows += rowXml(blk.header, true, 'restart');
            rows += rowXml(blk.subheader, true, 'continue');
        } else {
            if (blk.header) rows += rowXml(blk.header, true);
            if (blk.subheader) rows += rowXml(blk.subheader, true);
        }
        (blk.rows || []).forEach((r, k) => { keepRow = small && k < nRows - 1; rows += rowXml(r, false); });
        const total = cols.reduce((a, x) => a + x, 0);
        return '<w:tbl><w:tblPr><w:tblW w:w="' + TW(total) + '" w:type="dxa"/>' +
            (blk.center ? '<w:jc w:val="center"/>' : '') +
            bordersXml(blk.noBorder, blk.borderColor) +
            '<w:tblLayout w:type="fixed"/>' +
            '<w:tblCellMar><w:left w:w="' + (blk.noBorder ? 40 : 85) + '" w:type="dxa"/><w:right w:w="85" w:type="dxa"/></w:tblCellMar>' +
            '</w:tblPr><w:tblGrid>' + grid + '</w:tblGrid>' + rows + '</w:tbl>' +
            gapPara(blk.gap ?? (blk.tight ? 0 : 12));
    }
    function kvXml(blk) {
        const labelW = blk.labelW || 58.6, colonW = blk.colonW || 4.4, valW = CW - labelW - colonW;
        return tableXml({ cols: [labelW, colonW, valW], noBorder: blk.noBorder, size: blk.size || 10, gap: blk.gap,
            center: blk.center,
            rows: blk.rows.map(r => r && r.span
                ? [{ t: r.span, span: 3, align: 'left' }]
                : [{ t: r[0], bold: blk.bold || blk.labelBold, align: 'left' },
                   { t: ':', bold: blk.bold, align: 'left' },
                   { t: r[1] ?? '', bold: blk.bold || blk.valueBold, align: 'left' }]) });
    }

    async function render(formData, mode) {
        const fd = formData || {};
        const model = M();
        await model.measurePhotos(fd);
        const zip = new JSZip();
        const media = [];
        const imageRels = [];
        let imgSeq = 0;
        function addImage(dataUrl) {
            const m = /^data:image\/(png|jpe?g|gif);base64,(.*)$/.exec(dataUrl || '');
            if (!m) return null;
            imgSeq++;
            const ext = m[1] === 'jpeg' ? 'jpg' : m[1];
            const name = 'image' + imgSeq + '.' + ext;
            media.push({ name, data: m[2] });
            const id = 'rIdImg' + imgSeq;
            imageRels.push({ id, target: 'media/' + name });
            return id;
        }
        // picture border as in the hand-made report: 0.75pt, 50% grey (cover photo: black)
        function drawing(dataUrl, wmm, hmm, borderColor) {
            const id = addImage(dataUrl);
            if (!id) return '';
            const cx = EMU(wmm), cy = EMU(hmm);
            return '<w:r><w:drawing>' +
                '<wp:inline distT="0" distB="0" distL="0" distR="0" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">' +
                '<wp:extent cx="' + cx + '" cy="' + cy + '"/>' +
                '<wp:docPr id="' + imgSeq + '" name="Picture ' + imgSeq + '"/>' +
                '<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">' +
                '<a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
                '<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
                '<pic:nvPicPr><pic:cNvPr id="' + imgSeq + '" name="' + imgSeq + '"/><pic:cNvPicPr/></pic:nvPicPr>' +
                '<pic:blipFill><a:blip r:embed="' + id + '"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>' +
                '<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm>' +
                '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>' +
                (borderColor === 'none' ? '' : '<a:ln w="9525"><a:solidFill><a:srgbClr val="' + (borderColor || '808080') + '"/></a:solidFill></a:ln>') +
                '</pic:spPr></pic:pic>' +
                '</a:graphicData></a:graphic></wp:inline></w:drawing></w:r>';
        }
        async function fitted(item) {
            const [bw, bh] = item.box;
            return model.fitImage(item.src, bw, bh, item.fit);
        }
        // one row of pictures, caption always UNDER each picture.
        // Spacing from the hand-made report: caption ~8pt under the photo,
        // ~36pt gap before the 2nd photo of an Annexure-I page.
        async function photoRowXml(items, after) {
            const fit = await Promise.all(items.map(fitted));
            const gapAfter = after ?? 11;
            if (items.length === 1) {
                const f = fit[0];
                let x = '<w:p>' + pPr({ align: 'center', after: 5, keepNext: true }) + drawing(f.src, f.w, f.h) + '</w:p>';
                x += para(items[0].caption || '', { size: 11, align: 'center', after: gapAfter });
                return x;
            }
            // two portrait photos side by side: 3" each, 1/3" gap, starting at the left margin
            const gap = 8.47, w1 = fit[0].w + gap, w2 = CW - w1;
            const cell = (k, w, right) => '<w:tc><w:tcPr><w:tcW w:w="' + TW(w) + '" w:type="dxa"/></w:tcPr>' +
                '<w:p>' + pPr({ after: 5 }) + drawing(fit[k].src, fit[k].w, fit[k].h) + '</w:p>' +
                para(items[k].caption || '', { size: 11, align: 'center', indentRight: right }) + '</w:tc>';
            return '<w:tbl><w:tblPr><w:tblW w:w="' + TW(CW) + '" w:type="dxa"/>' + bordersXml(true) +
                '<w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tblCellMar>' +
                '</w:tblPr><w:tblGrid><w:gridCol w:w="' + TW(w1) + '"/><w:gridCol w:w="' + TW(w2) + '"/></w:tblGrid>' +
                '<w:tr><w:trPr><w:cantSplit/></w:trPr>' + cell(0, w1, gap) + cell(1, w2, Math.max(0, w2 - fit[1].w)) +
                '</w:tr></w:tbl>' + gapPara(gapAfter);
        }

        let body = '';
        // ── Cover (hand-made CBPLC reports) ──
        body += gapPara(150);
        body += para('INSPECTION, SURVEY & VALUATION REPORT', { size: 18, bold: true, align: 'center', after: 0 });
        body += gapPara(200);
        const B = (t) => ({ t, bold: true, align: 'left' });
        const coverRows = (rows) => rows.map(([l, ...v]) => [B(l), { t: ':', align: 'left' }, ...v.map(B)]);
        body += tableXml({ noBorder: true, size: 11, cols: [52.2, 7.4, 105.95], gap: 11,
            rows: coverRows([['Reference Account Name', fd.reference_account_name || ''],
                ['Reference No.', fd.reference_no || 'N/A'],
                ['W/O Received Date', model.dt(fd.wo_received_date)],
                ['Date of Inspection', fd.inspection_date_text || model.dt(fd.inspection_date)]]) });
        const surveyors = (fd._surveyors || []).filter(s => s.name || s.desig || s.nid || s.contact);
        if (surveyors.length) {
            const vw = 105.95 / surveyors.length;
            body += tableXml({ noBorder: true, size: 11, cols: [52.2, 7.4, ...Array(surveyors.length).fill(vw)], gap: 22,
                rows: coverRows([['Surveyor Name', ...surveyors.map(s => s.name || '')],
                    ['Designation', ...surveyors.map(s => s.desig || '')],
                    ['NID Number', ...surveyors.map(s => s.nid || '')],
                    ['Contact Number', ...surveyors.map(s => s.contact || '')]]) });
        } else body += gapPara(22);
        const byLines = (fd.submitted_by_block ||
            'AMK Advisory Limited\n68, Khilgaon Chowdhurypara (4th floor)\nDIT Road, Rampura, Dhaka-1219\nE-mail: service@amkadvisory.com\nWebsite: www.amkadvisory.com\nContact: +88 01841-132714').split('\n');
        const toLines = (fd.submitted_to_block || '').split('\n');
        const block = lines => lines.filter((l, i) => l.trim() || i === 0)
            .map((l, i) => para(l, { size: 11, bold: i === 0 })).join('');
        body += '<w:tbl><w:tblPr><w:tblW w:w="' + TW(165.55) + '" w:type="dxa"/>' + bordersXml(false, '948A54') +
            '<w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid><w:gridCol w:w="' + TW(80) + '"/><w:gridCol w:w="' + TW(85.55) + '"/></w:tblGrid>' +
            '<w:tr><w:tc><w:tcPr><w:tcW w:w="' + TW(80) + '" w:type="dxa"/></w:tcPr>' + para('Submitted by:', { size: 11, bold: true }) + '</w:tc>' +
            '<w:tc><w:tcPr><w:tcW w:w="' + TW(85.55) + '" w:type="dxa"/></w:tcPr>' + para('Submitted to:', { size: 11, bold: true }) + '</w:tc></w:tr>' +
            '<w:tr><w:tc><w:tcPr><w:tcW w:w="' + TW(80) + '" w:type="dxa"/></w:tcPr>' + block(byLines) + '</w:tc>' +
            '<w:tc><w:tcPr><w:tcW w:w="' + TW(85.55) + '" w:type="dxa"/></w:tcPr>' + block(toLines) + '</w:tc></w:tr></w:tbl>';

        // ── Body ──
        const blocks = model.buildBlocks(fd, '__NUMPAGES__');
        for (const blk of blocks) {
            if (blk.t === 'pagebreak') body += pageBreak();
            else if (blk.t === 'para') body += para(blk.text, blk);
            else if (blk.t === 'heading') {
                if (blk.center) body += para(blk.text, { size: 11, bold: true, underline: true, align: 'center', after: 12, keepNext: true });
                else body += '<w:p>' + pPr({ hang: 6.35, after: 12, keepNext: true }) +
                    run((blk.letter || blk.num) + '.\t', { size: 11, bold: true }) +
                    run(blk.text, { size: 11, bold: true, underline: true }) + '</w:p>';
            }
            else if (blk.t === 'kv') body += kvXml(blk);
            else if (blk.t === 'table') body += tableXml(blk);
            else if (blk.t === 'numlist') {
                blk.items.forEach((item, k) => {
                    const mark = blk.bullet ? '\u25CF\t' : (k + 1) + '.\t';
                    body += '<w:p>' + pPr({ hang: 6.35, justify: !blk.bullet, line: blk.line }) +
                        run(mark, { italic: blk.italic }) + runs(item, { italic: blk.italic }) + '</w:p>';
                });
                body += gapPara(12);
            }
            else if (blk.t === 'annexhead' && blk.raw) {
                body += gapPara(24) + para(blk.raw, { size: 11, bold: true, italic: true, underline: true, after: 21, keepNext: true });
            }
            else if (blk.t === 'annexhead') {
                body += gapPara(24) + '<w:p>' + pPr({ after: 21, keepNext: true }) +
                    run('Annexure-' + blk.roman, { size: 11, bold: true, italic: true, underline: true }) +
                    run(': ' + blk.title, { size: 11, bold: true, italic: true }) + '</w:p>';
            }
            else if (blk.t === 'photorow') body += await photoRowXml(blk.items, blk.after);
            else if (blk.t === 'signatures') {
                const signs = (blk.signs || []).filter(s => s.name || s.img);
                if (signs.length) {
                    const colW = CW / Math.max(signs.length, 2);
                    const cells = [];
                    for (const s of signs) {
                        let cell = '';
                        if (s.img) {
                            const f = await model.fitImage(s.img, 38, 14, 'contain');
                            cell += '<w:p>' + pPr({}) + drawing(f.src, f.w, f.h, 'none') + '</w:p>';
                        } else cell += gapPara(34);
                        // signature line (3.6 cm) above the name, as in the hand-made report
                        cell += para(s.name || '', { border: true, indentRight: Math.max(0, colW - 40) }) +
                            para(s.desig || '', {});
                        cells.push(cell);
                    }
                    body += '<w:tbl><w:tblPr><w:tblW w:w="' + TW(colW * signs.length) + '" w:type="dxa"/>' +
                        bordersXml(true) + '<w:tblLayout w:type="fixed"/></w:tblPr>' +
                        '<w:tblGrid>' + signs.map(() => '<w:gridCol w:w="' + TW(colW) + '"/>').join('') + '</w:tblGrid>' +
                        '<w:tr><w:trPr><w:cantSplit/></w:trPr>' + cells.map(c => '<w:tc><w:tcPr><w:tcW w:w="' + TW(colW) +
                            '" w:type="dxa"/></w:tcPr>' + c + '</w:tc>').join('') + '</w:tr></w:tbl>' + gapPara(14);
                }
            }
        }

        const sectPr = '<w:sectPr><w:footerReference w:type="default" r:id="rIdFooter"/>' +
            '<w:pgSz w:w="11909" w:h="16834"/>' +
            '<w:pgMar w:top="1440" w:right="1080" w:bottom="1080" w:left="1440" w:header="720" w:footer="576" w:gutter="0"/>' +
            '<w:pgNumType w:start="1"/></w:sectPr>';
        const documentXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
            '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ' +
            'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
            '<w:body>' + body + sectPr + '</w:body></w:document>';

        const fo = { size: 8, color: '000000' };
        const footerXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
            '<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ' +
            'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
            '<w:p><w:pPr><w:jc w:val="right"/></w:pPr>' + run('Page ', fo) + field('PAGE', { ...fo, bold: true }) +
            run(' of ', fo) + field('NUMPAGES', { ...fo, bold: true }) + '</w:p></w:ftr>';

        const stylesXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
            '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
            '<w:docDefaults><w:rPrDefault><w:rPr>' +
            '<w:rFonts w:ascii="Times New Roman" w:eastAsia="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>' +
            '<w:color w:val="' + INK + '"/><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:rPrDefault>' +
            '<w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
            '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style></w:styles>';

        const exts = [...new Set(media.map(m => m.name.split('.').pop()))];
        const contentTypes = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
            '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
            '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
            '<Default Extension="xml" ContentType="application/xml"/>' +
            exts.map(e => '<Default Extension="' + e + '" ContentType="image/' + (e === 'jpg' ? 'jpeg' : e) + '"/>').join('') +
            '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
            '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
            '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>' +
            '</Types>';
        const rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
            '</Relationships>';
        const docRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
            '<Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
            '<Relationship Id="rIdFooter" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>' +
            imageRels.map(r => '<Relationship Id="' + r.id +
                '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="' + r.target + '"/>').join('') +
            '</Relationships>';

        zip.file('[Content_Types].xml', contentTypes);
        zip.file('_rels/.rels', rels);
        zip.file('word/document.xml', documentXml);
        zip.file('word/styles.xml', stylesXml);
        zip.file('word/footer1.xml', footerXml);
        zip.file('word/_rels/document.xml.rels', docRels);
        media.forEach(m => zip.file('word/media/' + m.name, m.data, { base64: true }));

        const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 9 },
            mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
        const filename = 'CBPLC-Report-' +
            String(fd.letter_ref || fd.reference_account_name || 'Report').replace(/[\\/:*?"<>|]/g, '-') + '.docx';
        if (mode === 'blob') return blob;
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = filename;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        return filename;
    }
    return { render };
})();
