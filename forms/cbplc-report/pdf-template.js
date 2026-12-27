// ═══════════════════════════════════════════════════════════
//  forms/cbplc-report/pdf-template.js
//  City Bank PLC multi-schedule report PDF (jsPDF).
//  Same layout as docx-template.js / the hand-made CBPLC reports:
//  Times, text #333333, A4, margins L1"/R0.75"/T1"/B0.75",
//  numbered headings, light khaki table borders, footer "Page X of Y",
//  annexure heading on every page, photos 6.23"×4" two per page,
//  captions under the pictures. Content from model.js
//  (spacing values there are in points).
// ═══════════════════════════════════════════════════════════
const CBPLCPDF = {

    async render(formData, _E, mode) {
        const fd = formData || {};
        const M = CBPLCModel;
        const PW = 210, PH = 297, ML = 25.4, MR = 19.05, CW = PW - ML - MR;
        const MT = 25.4, BOTTOM = PH - 19.05;
        const lineH = sz => sz * 0.4064;          // single line, Times (mm)
        const pt = v => (v || 0) * 0.3528;        // points -> mm
        const INK = [51, 51, 51], LINE = [221, 217, 195];
        const hex = h => [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];

        // prepare every picture once (crop / fit like the DOCX)
        await M.measurePhotos(fd);
        const fitCache = new Map();
        async function prep(src, w, h, fit) {
            const k = src.length + ':' + src.slice(-40) + w + h + fit;
            if (!fitCache.has(k)) fitCache.set(k, await M.fitImage(src, w, h, fit));
            return fitCache.get(k);
        }
        const preBlocks = M.buildBlocks(fd, 0);
        for (const blk of preBlocks)
            if (blk.t === 'photorow') for (const it of blk.items) await prep(it.src, it.box[0], it.box[1], it.fit);
        for (const s of (fd._signatories || [])) if (s.img) await prep(s.img, 38, 14, 'contain');

        function build(totalPages) {
            const { jsPDF } = window.jspdf;
            const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
            let pageNo = 1;
            const setFont = (style, sz, color) => {
                doc.setFont('times', style); doc.setFontSize(sz);
                const c = color || INK; doc.setTextColor(c[0], c[1], c[2]);
            };
            const styleOf = o => o.bold && o.italic ? 'bolditalic' : o.bold ? 'bold' : o.italic ? 'italic' : 'normal';
            function footer() {
                const y = PH - 10.5;
                setFont('bold', 8, [0, 0, 0]);
                const tot = String(totalPages || ''), cur = String(pageNo);
                const wTot = doc.getTextWidth(tot);
                setFont('normal', 8, [0, 0, 0]);
                const wOf = doc.getTextWidth(' of ');
                setFont('bold', 8, [0, 0, 0]);
                const wCur = doc.getTextWidth(cur);
                setFont('normal', 8, [0, 0, 0]);
                const wPg = doc.getTextWidth('Page ');
                let x = PW - MR - (wPg + wCur + wOf + wTot);
                doc.text('Page ', x, y); x += wPg;
                setFont('bold', 8, [0, 0, 0]); doc.text(cur, x, y); x += wCur;
                setFont('normal', 8, [0, 0, 0]); doc.text(' of ', x, y); x += wOf;
                setFont('bold', 8, [0, 0, 0]); doc.text(tot, x, y);
            }
            function newPage() { doc.addPage(); pageNo++; footer(); return MT + lineH(10); }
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
            function underline(x, y, w, sz) { doc.setDrawColor(INK[0], INK[1], INK[2]); doc.setLineWidth(0.2); doc.line(x, y + sz * 0.06, x + w, y + sz * 0.06); }
            function para(y, text, o) {
                o = o || {};
                const sz = o.size || 10, x = ML + (o.indent || 0), w = CW - (o.indent || 0);
                const st = styleOf(o), lh = lineH(sz) * (o.line || 1);
                y += pt(o.before);
                if (String(text ?? '') === '') return y + pt(o.after ?? 0);
                const lines = wrap(text, w, sz, st);
                lines.forEach((line, i) => {
                    y = ensure(y, lh);
                    setFont(st, sz);
                    if (o.align === 'center') doc.text(line, ML + CW / 2, y, { align: 'center' });
                    else if (o.align === 'right') doc.text(line, x + w, y, { align: 'right' });
                    else if (o.justify && i < lines.length - 1) doc.text(line, x, y, { align: 'justify', maxWidth: w });
                    else doc.text(line, x, y);
                    if (o.underline && line) {
                        const tw = doc.getTextWidth(line);
                        underline(o.align === 'center' ? ML + (CW - tw) / 2 : x, y, tw, sz);
                    }
                    y += lh;
                });
                return y + pt(o.after ?? 0);
            }
            const cellText = cell => typeof cell === 'object' && cell !== null ? String(cell.t ?? '') : String(cell ?? '');
            function drawTable(y, blk) {
                const sz = blk.size || 10, lh = lineH(sz);
                const total = blk.cols.reduce((a, x) => a + x, 0);
                const x0 = blk.center ? ML + (CW - total) / 2 : ML;
                const pad = blk.noBorder ? 0.7 : 1.5;
                const border = hex(blk.borderColor || 'DDD9C3');
                const drawRow = (cells, isHeader) => {
                    const spans = [];
                    let ci = 0;
                    cells.forEach(c => {
                        const span = (typeof c === 'object' && c && c.span) || 1;
                        spans.push({ cell: c, start: ci, span });
                        ci += span;
                    });
                    const info = spans.map(s => {
                        const w = blk.cols.slice(s.start, s.start + s.span).reduce((a, x) => a + x, 0);
                        const obj = typeof s.cell === 'object' && s.cell ? s.cell : {};
                        const bold = isHeader || obj.bold;
                        const st = styleOf({ bold, italic: blk.italic });
                        const lines = wrap(cellText(s.cell), w - 2 * pad, sz, st);
                        return { w, obj, st, lines,
                                 align: obj.align || (s.start === 0 && !isHeader ? 'left' : 'center') };
                    });
                    const n = Math.max(...info.map(c => c.lines.length), 1);
                    const rh = n * lh + 1.3;
                    y = ensure(y, rh);
                    spans.forEach((s, si) => {
                        const x = x0 + blk.cols.slice(0, s.start).reduce((a, v) => a + v, 0);
                        const c = info[si];
                        if (!blk.noBorder) {
                            doc.setDrawColor(border[0], border[1], border[2]); doc.setLineWidth(0.18);
                            doc.rect(x, y, c.w, rh);
                        }
                        const off = isHeader ? (rh - c.lines.length * lh) / 2 : 0.65;
                        c.lines.forEach((l, li) => {
                            const st = (c.obj.bu && li === 0) ? 'bold' : c.st;
                            setFont(st, sz);
                            const ty = y + off + lh * 0.78 + li * lh;
                            let tx = x + pad;
                            if (c.align === 'right') { doc.text(l, x + c.w - pad, ty, { align: 'right' }); tx = x + c.w - pad - doc.getTextWidth(l); }
                            else if (c.align === 'center') { doc.text(l, x + c.w / 2, ty, { align: 'center' }); tx = x + (c.w - doc.getTextWidth(l)) / 2; }
                            else if (c.obj.justify && li < c.lines.length - 1 && l) doc.text(l, tx, ty, { align: 'justify', maxWidth: c.w - 2 * pad });
                            else doc.text(l, tx, ty);
                            if (c.obj.bu && li === 0) underline(tx, ty, doc.getTextWidth(l), sz);
                        });
                    });
                    y += rh;
                };
                if (blk.header) drawRow(blk.header, true);
                if (blk.subheader) drawRow(blk.subheader, true);
                (blk.rows || []).forEach(r => drawRow(r, false));
                return y + pt(blk.gap ?? (blk.tight ? 0 : 12)) + lh * 0.75;
            }
            function kv(y, blk) {
                const labelW = blk.labelW || 58.6, colonW = blk.colonW || 4.4, valW = CW - labelW - colonW;
                return drawTable(y, { size: blk.size || 10, noBorder: blk.noBorder, center: blk.center, gap: blk.gap,
                    cols: blk.center ? [labelW, colonW, valW - 10] : [labelW, colonW, valW],
                    rows: blk.rows.map(r => r && r.span
                        ? [{ t: r.span, span: 3, align: 'left' }]
                        : [{ t: r[0], bold: blk.bold || blk.labelBold, align: 'left' },
                           { t: ':', bold: blk.bold, align: 'left' },
                           { t: r[1] ?? '', bold: blk.bold || blk.valueBold, align: 'left' }]) });
            }
            // picture + thin border (0.75pt, 50% grey; cover photo black) as in the hand-made report
            function addImg(src, x, y, w, h, border) {
                try { doc.addImage(src, 'JPEG', x, y, w, h); }
                catch (e) { try { doc.addImage(src, x, y, w, h); } catch (e2) { /* skip bad image */ } }
                if (border !== 'none') {
                    const c = border === 'black' ? [0, 0, 0] : [128, 128, 128];
                    doc.setDrawColor(c[0], c[1], c[2]); doc.setLineWidth(0.26); doc.rect(x, y, w, h);
                }
            }
            function photoRow(y, items, after) {
                const fits = items.map(it => fitCache.get(it.src.length + ':' + it.src.slice(-40) + it.box[0] + it.box[1] + it.fit)
                    || { src: it.src, w: it.box[0], h: it.box[1] });
                const hasCap = items.some(i => i.caption);
                const hMax = Math.max(...fits.map(f => f.h));
                y = ensure(y - lineH(10) * 0.75, hMax + (hasCap ? 9 : 4));
                // two portrait photos: 3" each from the left margin, 1/3" gap
                const pos = items.length === 1 ? [{ x: ML + (CW - fits[0].w) / 2, w: fits[0].w }]
                    : [{ x: ML, w: fits[0].w }, { x: ML + fits[0].w + 8.47, w: fits[1].w }];
                items.forEach((it, k) => {
                    const f = fits[k];
                    addImg(f.src, pos[k].x, y, f.w, f.h);
                    if (it.caption) {                       // caption always under the picture
                        let cy = y + hMax + pt(5) + lineH(11) * 0.78;
                        wrap(it.caption, pos[k].w, 11, 'normal').forEach(l => {
                            setFont('normal', 11); doc.text(l, pos[k].x + pos[k].w / 2, cy, { align: 'center' }); cy += lineH(11);
                        });
                    }
                });
                return y + hMax + pt(5) + lineH(11) + pt(after ?? 11) + lineH(10) * 0.75;
            }
            function signatures(y, blk) {
                const signs = (blk.signs || []).filter(s => s.name || s.img);
                if (!signs.length) return y;
                y = ensure(y, 26);
                const colW = CW / Math.max(signs.length, 2);
                signs.forEach((s, i) => {
                    const x = ML + i * colW;
                    if (s.img) {
                        const f = fitCache.get(s.img.length + ':' + s.img.slice(-40) + 38 + 14 + 'contain');
                        if (f) addImg(f.src, x, y, f.w, f.h, 'none');
                    }
                    doc.setDrawColor(INK[0], INK[1], INK[2]); doc.setLineWidth(0.3);
                    doc.line(x, y + 13.5, x + 36, y + 13.5);
                    setFont('normal', 10);
                    doc.text(s.name || '', x, y + 13.5 + lineH(10));
                    doc.text(s.desig || '', x, y + 13.5 + 2 * lineH(10));
                });
                return y + 13.5 + 3 * lineH(10) + pt(10);
            }

            // ── Cover (hand-made CBPLC reports) ──
            footer();
            let y = MT + 55;
            setFont('bold', 18);
            doc.text('INSPECTION, SURVEY & VALUATION REPORT', ML + CW / 2, y, { align: 'center' });
            y += 75;
            const B = t => ({ t, bold: true, align: 'left' });
            const rowsOf = rows => rows.map(([l, ...v]) => [B(l), { t: ':', align: 'left' }, ...v.map(B)]);
            y = drawTable(y, { noBorder: true, size: 11, cols: [52.2, 7.4, 105.95], gap: 6,
                rows: rowsOf([['Reference Account Name', fd.reference_account_name || ''],
                    ['Reference No.', fd.reference_no || 'N/A'],
                    ['W/O Received Date', M.dt(fd.wo_received_date)],
                    ['Date of Inspection', fd.inspection_date_text || M.dt(fd.inspection_date)]]) });
            const surveyors = (fd._surveyors || []).filter(s => s.name || s.desig || s.nid || s.contact);
            if (surveyors.length) {
                const vw = 105.95 / surveyors.length;
                y = drawTable(y, { noBorder: true, size: 11, cols: [52.2, 7.4, ...Array(surveyors.length).fill(vw)], gap: 12,
                    rows: rowsOf([['Surveyor Name', ...surveyors.map(s => s.name || '')],
                        ['Designation', ...surveyors.map(s => s.desig || '')],
                        ['NID Number', ...surveyors.map(s => s.nid || '')],
                        ['Contact Number', ...surveyors.map(s => s.contact || '')]]) });
            }
            const byLines = (fd.submitted_by_block ||
                'AMK Advisory Limited\n68, Khilgaon Chowdhurypara (4th floor)\nDIT Road, Rampura, Dhaka-1219\nE-mail: service@amkadvisory.com\nWebsite: www.amkadvisory.com\nContact: +88 01841-132714').split('\n');
            const toLines = (fd.submitted_to_block || '').split('\n').filter((l, i) => l.trim() || i === 0);
            const half = 80, w2 = 85.55, lh11 = lineH(11);
            const lines1 = byLines.map(l => wrap(l, half - 3, 11, 'normal')).flat();
            const lines2 = toLines.map(l => wrap(l, w2 - 3, 11, 'normal')).flat();
            const n = Math.max(lines1.length, lines2.length);
            y = ensure(y - lh11, (n + 1) * lh11 + 4);
            const bc = hex('948A54');
            doc.setDrawColor(bc[0], bc[1], bc[2]); doc.setLineWidth(0.2);
            doc.rect(ML, y, half, lh11 + 1.3); doc.rect(ML + half, y, w2, lh11 + 1.3);
            doc.rect(ML, y + lh11 + 1.3, half, n * lh11 + 1.3); doc.rect(ML + half, y + lh11 + 1.3, w2, n * lh11 + 1.3);
            setFont('bold', 11);
            doc.text('Submitted by:', ML + 1.5, y + lh11 * 0.95);
            doc.text('Submitted to:', ML + half + 1.5, y + lh11 * 0.95);
            [lines1, lines2].forEach((ls, k) => ls.forEach((l, i) => {
                setFont(i === 0 ? 'bold' : 'normal', 11);
                doc.text(l, ML + k * half + 1.5, y + lh11 + 1.3 + lh11 * 0.95 + i * lh11);
            }));

            // ── Body ──
            const blocks = M.buildBlocks(fd, totalPages);
            y = MT;
            blocks.forEach(blk => {
                if (blk.t === 'pagebreak') y = newPage();
                else if (blk.t === 'para') y = para(y, blk.text, blk);
                else if (blk.t === 'heading') {
                    y = ensure(y, 18);
                    if (blk.center) y = para(y, blk.text, { size: 11, bold: true, underline: true, align: 'center', after: 12 });
                    else {
                        setFont('bold', 11);
                        doc.text((blk.letter || blk.num) + '.', ML, y);
                        y = para(y, blk.text, { size: 11, bold: true, underline: true, indent: 6.35, after: 12 });
                    }
                }
                else if (blk.t === 'kv') y = kv(y - lineH(10) * 0.75, blk);
                else if (blk.t === 'table') y = drawTable(y - lineH(10) * 0.75, blk);
                else if (blk.t === 'photorow') y = photoRow(y, blk.items, blk.after);
                else if (blk.t === 'signatures') y = signatures(y, blk);
                else if (blk.t === 'annexhead' && blk.raw) {
                    y = para(y + pt(24), blk.raw, { size: 11, bold: true, italic: true, underline: true, after: 21 });
                }
                else if (blk.t === 'annexhead') {
                    y += pt(24);                            // 2 blank lines above (sample)
                    setFont('bolditalic', 11);
                    const a = 'Annexure-' + blk.roman;
                    doc.text(a, ML, y);
                    const aw = doc.getTextWidth(a);
                    underline(ML, y, aw, 11);
                    doc.text(': ' + blk.title, ML + aw, y);
                    y += lineH(11) + pt(21);
                }
                else if (blk.t === 'numlist') {
                    blk.items.forEach((item, k) => {
                        const st = blk.italic ? 'italic' : 'normal';
                        const lh = lineH(10) * (blk.line || 1);
                        const lines = wrap(String(item).replace('__NUMPAGES__', totalPages), CW - 6.35, 10, st);
                        lines.forEach((l, i) => {
                            y = ensure(y, lh);
                            setFont(st, 10);
                            if (i === 0) {
                                if (blk.bullet) { doc.setFillColor(INK[0], INK[1], INK[2]); doc.circle(ML + 1.2, y - 1.1, 0.7, 'F'); }
                                else doc.text((k + 1) + '.', ML, y);
                            }
                            if (!blk.bullet && i < lines.length - 1) doc.text(l, ML + 6.35, y, { align: 'justify', maxWidth: CW - 6.35 });
                            else doc.text(l, ML + 6.35, y);
                            y += lh;
                        });
                    });
                    y += pt(12);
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
