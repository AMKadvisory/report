// ═══════════════════════════════════════════════════════════
//  forms/cbplc-report/pdf-template.js
//  City Bank PLC multi-schedule report PDF (jsPDF, Times,
//  A4, margins L72pt/R54pt/T72pt/B54pt, footer "Page X of Y"
//  — per the CBPLC DOCX templates). Content from model.js.
// ═══════════════════════════════════════════════════════════
const CBPLCPDF = {

    async render(formData, _E, mode) {
        const fd = formData || {};
        const M = CBPLCModel;
        const PW = 210, PH = 297, ML = 25.4, MR = 19.05, CW = PW - ML - MR;
        const MT = 25.4, BOTTOM = PH - 19.05;
        const lineH = sz => sz * 0.42;

        function build(totalPages) {
            const { jsPDF } = window.jspdf;
            const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
            let pageNo = 1;
            const setFont = (style, sz) => { doc.setFont('times', style); doc.setFontSize(sz); doc.setTextColor(0, 0, 0); };
            function footer() {
                setFont('normal', 9);
                doc.text('Page ' + pageNo + ' of ' + totalPages, PW - MR, PH - 12, { align: 'right' });
            }
            function newPage() { doc.addPage(); pageNo++; footer(); return MT; }
            const ensure = (y, need) => (y + need > BOTTOM) ? newPage() : y;
            function wrap(text, width, sz, style) {
                setFont(style || 'normal', sz);
                const out = [];
                String(text ?? '').split('\n').forEach(part => {
                    if (part === '') { out.push(''); return; }
                    doc.splitTextToSize(part, width).forEach(l => out.push(l));
                });
                return out.length ? out : [''];
            }
            function para(y, text, o) {
                o = o || {};
                const sz = o.size || 10, x = o.x ?? ML, w = o.width ?? CW;
                const style = o.bold && o.italic ? 'bolditalic' : o.bold ? 'bold' : o.italic ? 'italic' : 'normal';
                const lines = wrap(text, w, sz, style);
                lines.forEach((line, i) => {
                    y = ensure(y, lineH(sz) + 1);
                    setFont(style, sz);
                    if (o.align === 'center') doc.text(line, PW / 2, y, { align: 'center' });
                    else if (o.align === 'right') doc.text(line, x + w, y, { align: 'right' });
                    else if (o.justify && i < lines.length - 1) doc.text(line, x, y, { align: 'justify', maxWidth: w });
                    else doc.text(line, x, y);
                    if (o.underline && line) {
                        const tw = doc.getTextWidth(line);
                        const sx = o.align === 'center' ? (PW - tw) / 2 : x;
                        doc.setLineWidth(0.25); doc.line(sx, y + 0.9, sx + tw, y + 0.9);
                    }
                    y += lineH(sz);
                });
                return y + (o.after ?? 1.5);
            }
            function cellText(cell) { return typeof cell === 'object' && cell !== null ? (cell.t ?? '') : (cell ?? ''); }
            function drawTable(y, blk) {
                const sz = blk.size || 10;
                const drawRow = (cells, isHeader, isSub) => {
                    // expand spans
                    const spans = [];
                    let ci = 0;
                    cells.forEach(c => {
                        const span = (typeof c === 'object' && c && c.span) || 1;
                        spans.push({ cell: c, start: ci, span });
                        ci += span;
                    });
                    const wrapped = spans.map(s => {
                        const w = blk.cols.slice(s.start, s.start + s.span).reduce((a, x) => a + x, 0);
                        const boldCell = isHeader || (typeof s.cell === 'object' && s.cell && s.cell.bold);
                        return wrap(cellText(s.cell), w - 3, sz, boldCell ? 'bold' : isSub ? 'italic' : 'normal');
                    });
                    const n = Math.max(...wrapped.map(w => w.length), 1);
                    const rh = n * lineH(sz) + 1.2;
                    y = ensure(y, rh);
                    spans.forEach((s, si) => {
                        const x = ML + blk.cols.slice(0, s.start).reduce((a, v) => a + v, 0);
                        const w = blk.cols.slice(s.start, s.start + s.span).reduce((a, v) => a + v, 0);
                        if (!blk.noBorder) {
                            doc.setDrawColor(160, 160, 160); doc.setLineWidth(0.15);
                            doc.rect(x, y, w, rh);
                        }
                        const boldCell = isHeader || (typeof s.cell === 'object' && s.cell && s.cell.bold);
                        setFont(boldCell ? 'bold' : (isSub || blk.italic) ? 'italic' : 'normal', sz);
                        const align = (typeof s.cell === 'object' && s.cell && s.cell.align) ||
                            (s.start === 0 && !isHeader && !isSub ? 'left' : 'center');
                        wrapped[si].forEach((l, li) => {
                            const ty = y + 3.9 + li * lineH(sz);
                            if (align === 'left') doc.text(l, x + 1.5, ty);
                            else if (align === 'right') doc.text(l, x + w - 1.5, ty, { align: 'right' });
                            else doc.text(l, x + w / 2, ty, { align: 'center' });
                        });
                    });
                    y += rh;
                };
                if (blk.header) drawRow(blk.header, true, false);
                if (blk.subheader) drawRow(blk.subheader, false, true);
                (blk.rows || []).forEach(r => drawRow(r, false, false));
                return y + 4;
            }
            function kv(y, blk) {
                const ksz = blk.size || 10;
                const labelW = blk.labelW || 58, colonW = 5, valW = CW - labelW - colonW;
                blk.rows.forEach(([label, value]) => {
                    const style = blk.bold ? 'bold' : 'normal';
                    const lLines = wrap(label, labelW - 3, ksz, blk.labelBold ? 'bold' : style);
                    const vLines = wrap(value ?? '', valW - 3, ksz, style);
                    const rh = Math.max(lLines.length, vLines.length) * lineH(ksz) + 1.2;
                    y = ensure(y, rh);
                    if (!blk.noBorder) {
                        doc.setDrawColor(160, 160, 160); doc.setLineWidth(0.15);
                        doc.rect(ML, y, labelW, rh);
                        doc.rect(ML + labelW, y, colonW, rh);
                        doc.rect(ML + labelW + colonW, y, valW, rh);
                    }
                    setFont(blk.labelBold ? 'bold' : style, ksz);
                    lLines.forEach((l, i) => doc.text(l, ML + (blk.noBorder ? 0 : 1.5), y + 3.9 + i * lineH(ksz)));
                    doc.text(':', ML + labelW + 1.5, y + 3.9);
                    setFont(style, ksz);
                    vLines.forEach((l, i) => doc.text(l, ML + labelW + colonW + 1.5, y + 3.9 + i * lineH(ksz)));
                    y += rh;
                });
                return y + 4.5;
            }
            function images(y, blk) {
                const list = blk.photos || [];
                list.forEach((p, i) => {
                    if (!p.dataUrl) return;
                    let iw = CW, ih = 110;
                    try {
                        const props = doc.getImageProperties(p.dataUrl);
                        const scale = Math.min(CW / props.width, (blk.perPage === 1 ? 215 : 105) / props.height);
                        iw = props.width * scale; ih = props.height * scale;
                    } catch (e) { /* keep defaults */ }
                    y = ensure(y, ih + 8);
                    try { doc.addImage(p.dataUrl, ML + (CW - iw) / 2, y, iw, ih); } catch (e) { /* skip bad image */ }
                    y += ih + 2;
                    if (p.caption) y = para(y + 3, p.caption, { size: 11, align: 'center', after: 3 });
                    else y += 3;
                });
                return y;
            }
            function signatures(y, blk) {
                const signs = (blk.signs || []).filter(s => s.name || s.img);
                if (!signs.length) return y;
                y = ensure(y, 12);
                const colW = CW / Math.max(signs.length, 1);
                signs.forEach((s, i) => {
                    const x = ML + i * colW;
                    if (s.img) {
                        try {
                            const props = doc.getImageProperties(s.img);
                            const scale = Math.min(38 / props.width, 14 / props.height);
                            doc.addImage(s.img, x, y, props.width * scale, props.height * scale);
                        } catch (e) { /* ignore */ }
                    }
                    setFont('normal', 10);
                    doc.text(s.name || '', x, y + 11);
                    doc.text(s.desig || '', x, y + 15.5);
                });
                return y + 18;
            }

            // ── Cover ──
            footer();
            let y = 55;
            y = para(y, 'INSPECTION, SURVEY & VALUATION REPORT',
                { size: 18, bold: true, align: 'center', after: 14 });
            y = kv(y, { labelW: 58, size: 11, labelBold: true, rows: [
                ['Reference Account Name', fd.reference_account_name || ''],
                ['Reference No.', fd.reference_no || ''],
                ['W/O Received Date', M.dt(fd.wo_received_date)],
                ['Date of Inspection', fd.inspection_date_text || M.dt(fd.inspection_date)]] });
            y += 6;
            const surveyors = (fd._surveyors || []).filter(s => s.name || s.desig || s.nid || s.contact);
            if (surveyors.length) {
                const cols = [42, ...Array(surveyors.length).fill((CW - 42) / surveyors.length)];
                y = drawTable(y, { cols, size: 11, header: null, noBorder: true, rows: [
                    [{ t: 'Surveyor Name', bold: true, align: 'left' }, ...surveyors.map(s => ({ t: s.name || '', align: 'left' }))],
                    [{ t: 'Designation', bold: true, align: 'left' }, ...surveyors.map(s => ({ t: s.desig || '', align: 'left' }))],
                    [{ t: 'NID Number', bold: true, align: 'left' }, ...surveyors.map(s => ({ t: s.nid || '', align: 'left' }))],
                    [{ t: 'Contact Number', bold: true, align: 'left' }, ...surveyors.map(s => ({ t: s.contact || '', align: 'left' }))]
                ] });
                y += 8;
            }
            const byLines = (fd.submitted_by_block ||
                'AMK Advisory Limited\n68, Khilgaon Chowdhurypara (4th floor)\nDIT Road, Rampura, Dhaka-1219\nE-mail: service@amkadvisory.com\nwww.amkadvisory.com\nContact: +88 01841-132714').split('\n');
            const toLines = (fd.submitted_to_block || '').split('\n');
            y = Math.max(y + 32, 185); // balance cover page whitespace
            y = ensure(y, 55);
            const half = CW / 2;
            setFont('bold', 11);
            doc.text('Submitted by:', ML, y);
            doc.text('Submitted to:', ML + half, y);
            y += 6;
            const nLines = Math.max(byLines.length, toLines.length);
            for (let i = 0; i < nLines; i++) {
                const style = i === 0 ? 'bold' : 'normal';
                const l1 = byLines[i] ? wrap(byLines[i], half - 4, 11, style) : [];
                const l2 = toLines[i] ? wrap(toLines[i], half - 4, 11, style) : [];
                const n = Math.max(l1.length, l2.length, 1);
                setFont(style, 11);
                l1.forEach((l, li) => doc.text(l, ML, y + li * 5.0));
                l2.forEach((l, li) => doc.text(l, ML + half, y + li * 5.0));
                y += n * 5.0;
            }

            // ── Body blocks ──
            const blocks = M.buildBlocks(fd, totalPages);
            blocks.forEach(blk => {
                if (blk.t === 'pagebreak') y = newPage();
                else if (blk.t === 'para') y = para(ensure(y + (blk.before || 0), 6), blk.text, blk);
                else if (blk.t === 'heading') {
                    y = ensure(y, 12);
                    y = para(y + 3.6, blk.text, { size: 11, bold: true, underline: true, after: 1.5 });
                }
                else if (blk.t === 'kv') y = kv(y, blk);
                else if (blk.t === 'table') y = drawTable(y, blk);
                else if (blk.t === 'images') y = images(y, blk);
                else if (blk.t === 'signatures') y = signatures(y, blk);
                else if (blk.t === 'bullets') {
                    blk.items.forEach(item => {
                        const lines = wrap(item, CW - 8, 10, 'normal');
                        lines.forEach((l, i) => {
                            y = ensure(y, lineH(10) + 1);
                            setFont('normal', 10);
                            if (i === 0) doc.text('\u2022', ML + 2, y);
                            if (i < lines.length - 1) doc.text(l, ML + 8, y, { align: 'justify', maxWidth: CW - 8 });
                            else doc.text(l, ML + 8, y);
                            y += lineH(10);
                        });
                        y += 1.2;
                    });
                    y += 1.5;
                }
            });
            return { doc, pages: pageNo };
        }

        const first = build(0);
        const { doc } = build(first.pages);
        const filename = 'CBPLC-Report-' +
            String(fd.letter_ref || fd.reference_account_name || 'Report').replace(/[\\/:*?"<>|]/g, '-') + '.pdf';
        if (mode === 'preview') {
            const url = doc.output('bloburl');
            window.open(url, '_blank');
        } else if (mode === 'blob') {
            return doc.output('blob');
        } else {
            doc.save(filename);
        }
        return filename;
    }
};
