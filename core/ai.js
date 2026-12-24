// ═══════════════════════════════════════════════════════════
//  core/ai.js — AMK AI assistant for report forms.
//  Real AI runs in the Supabase Edge Function "ai-assist"
//  (supabase/functions/ai-assist) so the API key never reaches
//  the browser. Without it, writing falls back to a local
//  template draft and QA checks still run locally.
//  Privacy: NID / contact numbers are stripped before sending.
// ═══════════════════════════════════════════════════════════
const AMKAI = (() => {
    let available = null; // null=unknown, true/false after first call

    function sanitize(obj) {
        const drop = /(nid|contact|mobile|phone)/i;
        if (Array.isArray(obj)) return obj.map(sanitize);
        if (obj && typeof obj === 'object') {
            const out = {};
            Object.entries(obj).forEach(([k, v]) => {
                if (drop.test(k)) return;
                if (k !== 'imageDataUrl' && typeof v === 'string' && v.startsWith('data:image')) return;
                out[k] = sanitize(v);
            });
            return out;
        }
        return obj;
    }

    async function call(task, payload) {
        if (typeof db === 'undefined' || !db.functions) throw new Error('Supabase client not loaded');
        const { data, error } = await db.functions.invoke('ai-assist', {
            body: { task, payload: sanitize(payload) }
        });
        if (error) {
            available = false;
            let msg = error.message || 'AI function error';
            try { const body = await error.context.json(); if (body && body.error) msg = body.error; } catch (_) {}
            throw new Error(msg);
        }
        if (data && data.error) { available = false; throw new Error(data.error); }
        available = true;
        return data;
    }
    const isAvailable = () => available;

    // ── 1. AI writing (observation / justification / description / letter) ──
    const WRITE_PROMPTS = {
        observation: 'Write the Observation/Comments section of a Bangladesh bank property valuation report, based only on the data given. Professional, factual, 4-8 sentences. Mention location, access, possession, condition, marketability and any risk visible in the data. Do not invent facts not in the data.',
        price_justification: 'Write the Price justification for a Bangladesh bank property valuation report based only on the data given (rates, mouza value, price references, location features). Explain why the adopted rate is reasonable. 3-6 sentences. Do not invent transactions.',
        description: 'Write a concise Description of the Property for a valuation report based only on the data given. 2-4 sentences.',
        letter_note: 'Write a short paragraph for the cover letter of a valuation report summarising the property and valuation, based only on the data given. 2-4 sentences.'
    };
    function localDraft(kind, ctx) {
        const f = (ctx && ctx.fields) || {};
        const g = k => f[k] || '';
        const place = [g('sch_mouza') && ('Mouza-' + g('sch_mouza')), g('sch_thana'), g('sch_district')]
            .filter(Boolean).join(', ');
        if (kind === 'observation') {
            return [
                'The property is located at ' + (g('sch_address') || place || 'the stated address') + '.',
                g('sch_access_road') ? 'Access to the property is through ' + g('sch_access_road') + '.' : '',
                g('of_possession') ? 'Current possession: ' + g('of_possession') + '.' : '',
                g('of_description') ? g('of_description') : '',
                'Considering the location, access road, surrounding development and present market demand, the property is marketable.',
                '[AI draft — please review and edit before submitting.]'
            ].filter(Boolean).join(' ');
        }
        if (kind === 'price_justification') {
            return [
                g('pr_maximum') ? 'Maximum price in the locality: ' + g('pr_maximum') + '.' : '',
                g('pr_minimum') ? 'Minimum price in the locality: ' + g('pr_minimum') + '.' : '',
                'Considering the location, access, shape, present use and recent market trend of the locality, the adopted rate is considered reasonable and justified.',
                '[AI draft — please review and edit before submitting.]'
            ].filter(Boolean).join(' ');
        }
        if (kind === 'description') {
            return (g('sch_present_use') || 'The property') + ' at ' + (place || 'the stated location') +
                (g('sch_area_deed') ? ', measuring ' + g('sch_area_deed') : '') +
                '. [AI draft — please review and edit.]';
        }
        return 'Summary of valuation is presented schedule-wise above. [AI draft — please review and edit.]';
    }
    async function write(kind, context) {
        try {
            const data = await call('write', { kind, instruction: WRITE_PROMPTS[kind], context });
            if (data && data.text) return { text: data.text.trim(), source: 'ai' };
            throw new Error('Empty AI response');
        } catch (e) {
            return { text: localDraft(kind, context), source: 'local', error: e.message };
        }
    }

    // ── 2. Document auto-fill (deed / khatian / mutation / NID image or PDF text) ──
    const EXTRACT_FIELDS = ['own_name','own_father','own_mother','own_present_address','own_permanent_address',
        'sch_district','sch_thana','sch_mouza','sch_jl','sch_khatian','sch_dag','sch_deed','sch_mutation',
        'sch_jote','sch_dcr','sch_grr','sch_land_type','sch_area_deed','sch_address','bor_name','ac_name'];
    async function extractDocument(file) {
        let imageDataUrl = null, text = '';
        if (file.type && file.type.startsWith('image/')) {
            imageDataUrl = await new Promise((res, rej) => {
                const r = new FileReader();
                r.onload = () => res(r.result); r.onerror = rej;
                r.readAsDataURL(file);
            });
        } else if (file.type === 'application/pdf' && window.pdfjsLib) {
            const buf = await file.arrayBuffer();
            const pdf = await window.pdfjsLib.getDocument({ data: buf }).promise;
            for (let i = 1; i <= Math.min(pdf.numPages, 6); i++) {
                const page = await pdf.getPage(i);
                const tc = await page.getTextContent();
                text += tc.items.map(it => it.str).join(' ') + '\n';
            }
        } else {
            text = await file.text();
        }
        const data = await call('extract', { fields: EXTRACT_FIELDS, imageDataUrl, text: text.slice(0, 30000) });
        return (data && data.fields) || {};
    }

    // ── 3. Photo caption ─────────────────────────────────────
    async function captionPhoto(dataUrl) {
        const data = await call('caption', { imageDataUrl: dataUrl });
        return (data && data.text || '').trim();
    }

    // ── 4. QA check (local rules always; AI review when available) ──
    function qaLocal(fd) {
        const issues = [];
        const num = x => parseFloat(String(x ?? '').replace(/,/g, '')) || 0;
        if (!fd.reference_account_name) issues.push({ level: 'warn', msg: 'Reference Account Name খালি' });
        if (!fd.letter_ref) issues.push({ level: 'warn', msg: 'Letter Ref. খালি' });
        if (!fd.letter_date) issues.push({ level: 'warn', msg: 'Letter Date খালি' });
        (fd.schedules || []).forEach((sch, i) => {
            const label = 'Schedule-' + String.fromCharCode(65 + i);
            const f = sch.fields || {};
            if (!sch.title) issues.push({ level: 'info', msg: label + ': title দেওয়া হয়নি' });
            if (!f.sch_district || !f.sch_mouza)
                issues.push({ level: 'warn', msg: label + ': District/Mouza খালি' });
            if (!f.observation) issues.push({ level: 'info', msg: label + ': Observation খালি' });
            if (!f.pr_justification) issues.push({ level: 'info', msg: label + ': Price justification খালি' });
            const deedArea = num(f.sch_area_deed), physArea = num(f.sch_area_physical);
            if (deedArea && physArea && Math.abs(deedArea - physArea) / deedArea > 0.05)
                issues.push({ level: 'warn', msg: label + ': deed area আর physical area-র পার্থক্য 5%-এর বেশি' });
            if (typeof CBPLCModel !== 'undefined') {
                const c = CBPLCModel.compute(sch);
                if (!c.pmv) issues.push({ level: 'error', msg: label + ': Present Market Value 0 — valuation data বসানো হয়নি?' });
                if (sch.type === 'land' && c.mouzaRows && c.mouzaRows.length && c.landRows.length) {
                    const rate = c.landRows[0].rate, mRate = c.mouzaRows[0].rate;
                    if (mRate && rate && rate < mRate)
                        issues.push({ level: 'warn', msg: label + ': adopted rate mouza rate-এর চেয়ে কম' });
                    if (mRate && rate > mRate * 10)
                        issues.push({ level: 'info', msg: label + ': adopted rate mouza rate-এর 10 গুণের বেশি — justification শক্ত করা দরকার' });
                }
                if (sch.type === 'flat' && c.depPct > 60)
                    issues.push({ level: 'warn', msg: label + ': depreciation ' + c.depPct + '% — ঠিক আছে কিনা দেখো' });
            }
            const annexCount = Object.values(sch.photos || {}).filter(a => Array.isArray(a) && a.length).length;
            if (!annexCount) issues.push({ level: 'info', msg: label + ': কোনো annexure ছবি দেওয়া হয়নি' });
        });
        if (!(fd._signatories || []).some(s => s.name))
            issues.push({ level: 'warn', msg: 'Signatory-র নাম দেওয়া হয়নি' });
        return issues;
    }
    async function qaReview(fd) {
        const local = qaLocal(fd);
        try {
            const data = await call('review', { context: fd });
            const aiIssues = ((data && data.issues) || []).map(m =>
                ({ level: 'info', msg: 'AI: ' + m }));
            return { issues: [...local, ...aiIssues], source: 'ai' };
        } catch (e) {
            return { issues: local, source: 'local', error: e.message };
        }
    }

    // ── 5. Mouza rate lookup (Supabase table mouza_rates) ────
    async function mouzaLookup(districtEn, mouzaBn) {
        if (typeof db === 'undefined') throw new Error('Supabase client not loaded');
        let q = db.from('mouza_rates').select('district_en,office,mouza,jl_no,land_class,rate_per_decimal').limit(50);
        if (mouzaBn) q = q.ilike('mouza', '%' + mouzaBn + '%');
        if (districtEn) q = q.ilike('district_en', '%' + districtEn + '%');
        const { data, error } = await q;
        if (error) throw new Error(error.message);
        return data || [];
    }

    // ── 6. Voice input (browser speech recognition, Bangla) ──
    function voice(onText, onError) {
        const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SR) { onError && onError('এই browser-এ voice input নেই (Chrome ব্যবহার করো)'); return null; }
        const rec = new SR();
        rec.lang = 'bn-BD';
        rec.interimResults = false;
        rec.onresult = e => onText(e.results[0][0].transcript);
        rec.onerror = e => onError && onError(e.error);
        rec.start();
        return rec;
    }
    async function voiceToFields(transcript, fieldLabels) {
        const data = await call('voice', { transcript, fields: fieldLabels });
        return (data && data.fields) || {};
    }

    return { write, extractDocument, captionPhoto, qaLocal, qaReview, mouzaLookup, voice, voiceToFields, isAvailable };
})();
