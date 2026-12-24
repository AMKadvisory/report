// ═══════════════════════════════════════════════════════════
//  forms/cbplc-report/docx-template.js
//  City Bank PLC multi-schedule report as a real .docx
//  (OOXML built in the browser with JSZip). Same content as
//  the PDF via model.js: Times New Roman, A4, margins
//  L72pt/R54pt/T72pt/B54pt, footer "Page X of Y".
// ═══════════════════════════════════════════════════════════
const CBPLCDocx = (() => {
    const M = () => CBPLCModel;
    const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
        .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const TW = mm => Math.round(mm * 56.7); // mm -> twips

    function run(text, o) {
        o = o || {};
        const sz = Math.round((o.size || 10) * 2);
        let rPr = '<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>' +
            '<w:sz w:val="' + sz + '"/><w:szCs w:val="' + sz + '"/>';
        if (o.bold) rPr += '<w:b/>';
        if (o.italic) rPr += '<w:i/>';
        if (o.underline) rPr += '<w:u w:val="single"/>';
        const parts = String(text ?? '').split('\n');
        const inner = parts.map((p, i) =>
            (i ? '<w:br/>' : '') + '<w:t xml:space="preserve">' + esc(p) + '</w:t>').join('');
        return '<w:r><w:rPr>' + rPr + '</w:rPr>' + inner + '</w:r>';
    }
    function para(text, o) {
        o = o || {};
        let pPr = '';
        if (o.align === 'center') pPr += '<w:jc w:val="center"/>';
        else if (o.align === 'right') pPr += '<w:jc w:val="right"/>';
        else if (o.justify) pPr += '<w:jc w:val="both"/>';
        const before = o.before ? Math.round(o.before * 56.7) : 0;
        const after = Math.round((o.after ?? 1.5) * 56.7);
        pPr += '<w:spacing w:before="' + before + '" w:after="' + after + '" w:line="240" w:lineRule="auto"/>';
        if (o.indent) pPr += '<w:ind w:left="' + TW(o.indent) + '" w:hanging="' + TW(6) + '"/>';
        return '<w:p><w:pPr>' + pPr + '</w:pPr>' + run(text, o) + '</w:p>';
    }
    const pageBreak = () => '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';

    function tableXml(blk, imageRels) {
        const cols = blk.cols;
        const grid = cols.map(w => '<w:gridCol w:w="' + TW(w) + '"/>').join('');
        const borders = blk.noBorder
            ? '<w:tblBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/></w:tblBorders>'
            : '<w:tblBorders>' + ['top','left','bottom','right','insideH','insideV']
                .map(s => '<w:' + s + ' w:val="single" w:sz="4" w:space="0" w:color="A0A0A0"/>').join('') + '</w:tblBorders>';
        const cellXml = (cell, widthMm, isHeader, isSub, startIdx) => {
            const isObj = typeof cell === 'object' && cell !== null;
            const text = isObj ? (cell.t ?? '') : (cell ?? '');
            const span = isObj && cell.span ? cell.span : 1;
            const align = (isObj && cell.align) || (startIdx === 0 && !isHeader && !isSub ? 'left' : 'center');
            let tcPr = '<w:tcW w:w="' + TW(widthMm) + '" w:type="dxa"/>';
            if (span > 1) tcPr += '<w:gridSpan w:val="' + span + '"/>';
            return '<w:tc><w:tcPr>' + tcPr + '</w:tcPr>' +
                para(text, { size: blk.size || 10, bold: isHeader || (isObj && cell.bold),
                             italic: isSub || blk.italic, align: align === 'left' ? undefined : align, after: 0.5 }) + '</w:tc>';
        };
        const rowXml = (cells, isHeader, isSub) => {
            let ci = 0, out = '';
            cells.forEach(c => {
                const span = (typeof c === 'object' && c && c.span) || 1;
                const w = cols.slice(ci, ci + span).reduce((a, x) => a + x, 0);
                out += cellXml(c, w, isHeader, isSub, ci);
                ci += span;
            });
            return '<w:tr>' + out + '</w:tr>';
        };
        let rows = '';
        if (blk.header) rows += rowXml(blk.header, true, false);
        if (blk.subheader) rows += rowXml(blk.subheader, false, true);
        (blk.rows || []).forEach(r => { rows += rowXml(r, false, false); });
        return '<w:tbl><w:tblPr><w:tblW w:w="' + TW(cols.reduce((a, x) => a + x, 0)) +
            '" w:type="dxa"/>' + borders + '</w:tblPr><w:tblGrid>' + grid + '</w:tblGrid>' + rows + '</w:tbl>' +
            para('', { after: 2 });
    }
    function kvXml(blk) {
        const labelW = blk.labelW || 58, colonW = 5, valW = 165.55 - labelW - colonW;
        return tableXml({ cols: [labelW, colonW, valW], noBorder: blk.noBorder, size: blk.size || 10,
            rows: blk.rows.map(([label, value]) => [
                { t: label, bold: blk.bold || blk.labelBold, align: 'left' },
                { t: ':', bold: blk.bold || blk.labelBold, align: 'left' },
                { t: value ?? '', bold: blk.bold, align: 'left' }]) });
    }

    async function render(formData, mode) {
        const fd = formData || {};
        const model = M();
        const zip = new JSZip();
        const media = [];       // {name, data(base64), ext}
        const imageRels = [];   // {id, target}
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
        function imagePara(dataUrl, maxWmm, maxHmm) {
            const id = addImage(dataUrl);
            if (!id) return '';
            // size unknown without decoding; use max box, Word keeps aspect via cx/cy ratio guess 4:3
            const cx = Math.round(maxWmm * 36000), cy = Math.round(maxHmm * 36000);
            return '<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="170"/></w:pPr><w:r><w:drawing>' +
                '<wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">' +
                '<wp:extent cx="' + cx + '" cy="' + cy + '"/>' +
                '<wp:docPr id="' + imgSeq + '" name="Picture ' + imgSeq + '"/>' +
                '<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">' +
                '<a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
                '<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
                '<pic:nvPicPr><pic:cNvPr id="' + imgSeq + '" name="' + imgSeq + '"/><pic:cNvPicPr/></pic:nvPicPr>' +
                '<pic:blipFill><a:blip r:embed="' + id + '"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>' +
                '<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm>' +
                '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic>' +
                '</a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>';
        }
        // Pre-size images properly when possible (browser Image decode)
        async function sizedImagePara(dataUrl, maxWmm, maxHmm) {
            const dims = await new Promise(res => {
                const img = new Image();
                img.onload = () => res({ w: img.naturalWidth, h: img.naturalHeight });
                img.onerror = () => res(null);
                img.src = dataUrl;
            });
            if (!dims) return imagePara(dataUrl, maxWmm, maxHmm);
            const scale = Math.min(maxWmm / dims.w, maxHmm / dims.h);
            return imagePara(dataUrl, dims.w * scale, dims.h * scale);
        }

        let body = '';
        // ── Cover ──
        body += para('', { after: 18 });
        body += para('INSPECTION, SURVEY & VALUATION REPORT',
            { size: 18, bold: true, align: 'center', after: 14 });
        body += kvXml({ size: 11, labelBold: true, rows: [
            ['Reference Account Name', fd.reference_account_name || ''],
            ['Reference No.', fd.reference_no || ''],
            ['W/O Received Date', model.dt(fd.wo_received_date)],
            ['Date of Inspection', fd.inspection_date_text || model.dt(fd.inspection_date)]] });
        const surveyors = (fd._surveyors || []).filter(s => s.name || s.desig || s.nid || s.contact);
        if (surveyors.length) {
            body += tableXml({ noBorder: true, size: 11,
                cols: [42, ...Array(surveyors.length).fill((165.55 - 42) / surveyors.length)],
                rows: [[{ t: 'Surveyor Name', bold: true, align: 'left' }, ...surveyors.map(s => ({ t: s.name || '', align: 'left' }))],
                       [{ t: 'Designation', bold: true, align: 'left' }, ...surveyors.map(s => ({ t: s.desig || '', align: 'left' }))],
                       [{ t: 'NID Number', bold: true, align: 'left' }, ...surveyors.map(s => ({ t: s.nid || '', align: 'left' }))],
                       [{ t: 'Contact Number', bold: true, align: 'left' }, ...surveyors.map(s => ({ t: s.contact || '', align: 'left' }))]] });
        }
        const byLines = (fd.submitted_by_block ||
            'AMK Advisory Limited\n68, Khilgaon Chowdhurypara (4th floor)\nDIT Road, Rampura, Dhaka-1219\nE-mail: service@amkadvisory.com\nwww.amkadvisory.com\nContact: +88 01841-132714').split('\n');
        const toLines = (fd.submitted_to_block || '').split('\n');
        body += para('', { after: 2 }).repeat(6); // balance cover page whitespace
        body += tableXml({ noBorder: true, size: 11, cols: [82.77, 82.78], rows: [
            [{ t: 'Submitted by:', bold: true, align: 'left' }, { t: 'Submitted to:', bold: true, align: 'left' }],
            [{ t: byLines.join('\n'), align: 'left' }, { t: toLines.join('\n'), align: 'left' }]] });

        // ── Body ──
        const blocks = model.buildBlocks(fd, '__NUMPAGES__');
        for (const blk of blocks) {
            if (blk.t === 'pagebreak') body += pageBreak();
            else if (blk.t === 'para') body += para(blk.text, blk);
            else if (blk.t === 'heading') body += para(blk.text,
                { size: 11, bold: true, underline: true, before: 3.6, after: 1.5 });
            else if (blk.t === 'kv') body += kvXml(blk);
            else if (blk.t === 'table') body += tableXml(blk);
            else if (blk.t === 'bullets') blk.items.forEach(item => {
                if (item.includes('__NUMPAGES__')) {
                    const [pre, post] = item.split('__NUMPAGES__ (__NUMPAGES__)');
                    const fieldXml = '<w:r><w:fldChar w:fldCharType="begin"/></w:r>' +
                        '<w:r><w:instrText xml:space="preserve"> NUMPAGES </w:instrText></w:r>' +
                        '<w:r><w:fldChar w:fldCharType="separate"/></w:r>' + run('1', {}) +
                        '<w:r><w:fldChar w:fldCharType="end"/></w:r>';
                    body += '<w:p><w:pPr><w:jc w:val="both"/><w:ind w:left="' + TW(8) +
                        '" w:hanging="' + TW(6) + '"/><w:spacing w:after="68" w:line="240" w:lineRule="auto"/></w:pPr>' +
                        run('\u2022  ' + pre, {}) + fieldXml + run(post || '', {}) + '</w:p>';
                } else body += para('\u2022  ' + item, { justify: true, indent: 8, after: 1.2 });
            });
            else if (blk.t === 'images') {
                for (const p of (blk.photos || [])) {
                    body += await sizedImagePara(p.dataUrl, 165.55, blk.perPage === 1 ? 215 : 105);
                    if (p.caption) body += para(p.caption, { size: 11, align: 'center', after: 3 });
                }
            } else if (blk.t === 'signatures') {
                const signs = (blk.signs || []).filter(s => s.name || s.img);
                if (signs.length) {
                    const cells = [];
                    for (const s of signs) {
                        let cell = '';
                        if (s.img) cell += await sizedImagePara(s.img, 38, 14);
                        cell += para(s.name || '', { after: 0.5 }) + para(s.desig || '', { after: 0.5 });
                        cells.push(cell);
                    }
                    const colW = 165.55 / signs.length;
                    body += '<w:tbl><w:tblPr><w:tblW w:w="' + TW(165.55) + '" w:type="dxa"/>' +
                        '<w:tblBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/></w:tblBorders></w:tblPr>' +
                        '<w:tblGrid>' + signs.map(() => '<w:gridCol w:w="' + TW(colW) + '"/>').join('') + '</w:tblGrid>' +
                        '<w:tr>' + cells.map(c => '<w:tc><w:tcPr><w:tcW w:w="' + TW(colW) +
                            '" w:type="dxa"/></w:tcPr>' + c + '</w:tc>').join('') + '</w:tr></w:tbl>' + para('', { after: 2 });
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

        const field = name => '<w:r><w:fldChar w:fldCharType="begin"/></w:r>' +
            '<w:r><w:instrText xml:space="preserve"> ' + name + ' </w:instrText></w:r>' +
            '<w:r><w:fldChar w:fldCharType="separate"/></w:r>' + run('1', { size: 9 }) +
            '<w:r><w:fldChar w:fldCharType="end"/></w:r>';
        const footerXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
            '<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ' +
            'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
            '<w:p><w:pPr><w:jc w:val="right"/></w:pPr>' + run('Page ', { size: 9 }) + field('PAGE') +
            run(' of ', { size: 9 }) + field('NUMPAGES') + '</w:p></w:ftr>';

        const stylesXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
            '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
            '<w:docDefaults><w:rPrDefault><w:rPr>' +
            '<w:rFonts w:ascii="Times New Roman" w:eastAsia="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>' +
            '<w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:rPrDefault></w:docDefaults>' +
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
