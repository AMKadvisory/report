// ═══════════════════════════════════════════════════════════
//  native/native-entry.js  —  Android-app-only features
//  Bundled by esbuild into www/js/native-bridge.js (IIFE) and
//  injected into every page of the APP build only. The website on
//  GitHub Pages never loads this file.
//
//  Features:
//   1. Auto update — web part (instant, no APK) + APK (install screen)
//   2. Camera with GPS + date/time stamp on inspection photos
//   3. Offline drafts — save without internet, sync automatically
//   4. PDF / DOCX: save to Download/AMK Reports, open, share (WhatsApp…)
//   5. Fingerprint / face lock
//   6. Notifications when a report's status changes
//   7. Home-screen shortcuts (deep links amkadvisory://open/<page>)
//   8. Back button, offline banner, settings panel
// ═══════════════════════════════════════════════════════════
import { Capacitor, registerPlugin } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { Geolocation } from '@capacitor/geolocation';
import { Network } from '@capacitor/network';
import { Preferences } from '@capacitor/preferences';
import { LocalNotifications } from '@capacitor/local-notifications';
import { SplashScreen } from '@capacitor/splash-screen';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { CapacitorUpdater } from '@capgo/capacitor-updater';
import { BiometricAuth } from '@aparajita/capacitor-biometric-auth';

const AmkNative = registerPlugin('AmkNative');

/* global __VERSION_URL__, __WEB_VERSION__ */
const VERSION_URL = __VERSION_URL__;
const WEB_VERSION = __WEB_VERSION__;     // version of the web files inside this bundle
const PAGE = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
const IS_NATIVE = Capacitor.isNativePlatform();

// ─────────────────────────────────────────────────────────────
//  Small helpers
// ─────────────────────────────────────────────────────────────
const sleep = ms => new Promise(r => setTimeout(r, ms));

function toast(msg, type = 'info', dur = 3500) {
    // ui.js / core/db.js declare `const UI` / `const DB`: global names, not window properties
    if (typeof UI !== 'undefined' && UI && document.getElementById('toast-container')) return UI.showToast(msg, type, dur);
    const t = document.createElement('div');
    t.className = 'amk-toast amk-toast-' + type;
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), dur);
}

function blobToBase64(blob) {
    return new Promise((res, rej) => {
        const r = new FileReader();
        r.onload = () => res(String(r.result).split(',')[1] || '');
        r.onerror = rej;
        r.readAsDataURL(blob);
    });
}

function mimeFor(name, fallback) {
    const n = (name || '').toLowerCase();
    if (n.endsWith('.pdf')) return 'application/pdf';
    if (n.endsWith('.docx')) return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    if (n.endsWith('.xlsx')) return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    if (n.endsWith('.png')) return 'image/png';
    if (n.endsWith('.jpg') || n.endsWith('.jpeg')) return 'image/jpeg';
    return fallback || 'application/octet-stream';
}

async function prefGet(key, dflt = null) {
    try { const { value } = await Preferences.get({ key }); return value === null ? dflt : value; } catch { return dflt; }
}
async function prefSet(key, value) { try { await Preferences.set({ key, value: String(value) }); } catch { /* ignore */ } }

// A small bottom sheet with buttons. Resolves with the chosen value or null.
function sheet(title, options) {
    return new Promise(resolve => {
        const wrap = document.createElement('div');
        wrap.className = 'amk-sheet-bg';
        wrap.innerHTML = `<div class="amk-sheet"><div class="amk-sheet-title"></div><div class="amk-sheet-btns"></div></div>`;
        wrap.querySelector('.amk-sheet-title').textContent = title;
        const box = wrap.querySelector('.amk-sheet-btns');
        const close = v => { wrap.remove(); resolve(v); };
        options.forEach(o => {
            const b = document.createElement('button');
            b.className = 'amk-sheet-btn' + (o.primary ? ' primary' : '');
            b.textContent = o.label;
            b.onclick = e => { e.stopPropagation(); close(o.value); };
            box.appendChild(b);
        });
        const c = document.createElement('button');
        c.className = 'amk-sheet-btn cancel';
        c.textContent = 'Cancel';
        c.onclick = () => close(null);
        box.appendChild(c);
        wrap.onclick = e => { if (e.target === wrap) close(null); };
        document.body.appendChild(wrap);
    });
}

function injectCss() {
    const css = `
.amk-toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#0d1b2a;color:#fff;padding:10px 16px;border-radius:10px;z-index:99999;font:14px system-ui,sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.25);max-width:90vw}
.amk-toast-error{background:#9b1c1c}.amk-toast-success{background:#14532d}
.amk-sheet-bg{position:fixed;inset:0;background:rgba(13,27,42,.55);z-index:99998;display:flex;align-items:flex-end;justify-content:center}
.amk-sheet{background:#fff;width:100%;max-width:520px;border-radius:18px 18px 0 0;padding:16px 16px calc(16px + env(safe-area-inset-bottom));font-family:system-ui,sans-serif}
.amk-sheet-title{font-weight:600;color:#0d1b2a;margin:4px 4px 12px;font-size:15px;white-space:pre-line}
.amk-sheet-btns{display:flex;flex-direction:column;gap:8px}
.amk-sheet-btn{border:1.5px solid #d6dbe1;background:#fff;color:#0d1b2a;border-radius:12px;padding:13px;font-size:15px;text-align:left}
.amk-sheet-btn.primary{background:#0d1b2a;color:#e8c97a;border-color:#0d1b2a}
.amk-sheet-btn.cancel{text-align:center;color:#6b7280}
.amk-banner{position:fixed;top:0;left:0;right:0;z-index:99990;background:#9b1c1c;color:#fff;text-align:center;font:13px system-ui,sans-serif;padding:6px calc(10px + env(safe-area-inset-right)) 6px 10px;padding-top:calc(6px + env(safe-area-inset-top))}
.amk-banner.sync{background:#a16207}
.amk-lock{position:fixed;inset:0;z-index:100000;background:#0d1b2a;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;color:#e8c97a;font-family:system-ui,sans-serif}
.amk-lock .logo{width:96px;height:96px;border-radius:24px;border:2px solid #c9a84c;display:flex;align-items:center;justify-content:center;font:700 30px Georgia,serif}
.amk-lock button{background:#c9a84c;color:#0d1b2a;border:0;border-radius:12px;padding:12px 26px;font-size:16px;font-weight:600}
.amk-fab{position:fixed;right:16px;bottom:calc(16px + env(safe-area-inset-bottom));width:48px;height:48px;border-radius:50%;background:#0d1b2a;color:#e8c97a;border:2px solid #c9a84c;font-size:22px;z-index:9000;box-shadow:0 6px 18px rgba(0,0,0,.3)}
.amk-panel .row{display:flex;justify-content:space-between;align-items:center;padding:10px 4px;border-bottom:1px solid #eef0f3;font-size:14px;color:#0d1b2a}
.amk-panel .muted{color:#6b7280;font-size:12px}
.amk-progress{position:fixed;left:0;right:0;bottom:0;height:5px;background:#e5e7eb;z-index:99999}
.amk-progress>div{height:100%;width:0;background:#c9a84c;transition:width .2s}`;
    const s = document.createElement('style');
    s.textContent = css;
    document.head.appendChild(s);
}

// ─────────────────────────────────────────────────────────────
//  1. AUTO UPDATE
//  app-version.json (written by GitHub Actions):
//  { versionCode, versionName, apkUrl, webVersion, webUrl, minNativeCode, notes }
// ─────────────────────────────────────────────────────────────
const Updater = {
    checking: false,

    async fetchInfo() {
        const r = await fetch(VERSION_URL + '?t=' + Date.now(), { cache: 'no-store' });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
    },

    async check({ manual = false } = {}) {
        if (this.checking) return;
        this.checking = true;
        try {
            if (!navigator.onLine) { if (manual) toast('No internet — cannot check for updates', 'error'); return; }
            const info = await this.fetchInfo();
            const app = await App.getInfo();
            const nativeCode = parseInt(app.build, 10) || 0;

            // (a) New APK? (only when native features changed)
            if (info.versionCode && parseInt(info.versionCode, 10) > nativeCode && info.apkUrl) {
                const skip = await prefGet('amk_skip_apk');
                if (manual || skip !== String(info.versionCode)) {
                    const ans = await sheet(`New app version ${info.versionName || ''} available` +
                        (info.notes ? `\n${info.notes}` : ''), [
                        { label: '⬇️  Update now', value: 'yes', primary: true },
                        { label: 'Later', value: 'later' },
                    ]);
                    if (ans === 'yes') return this.installApk(info.apkUrl);
                    if (ans === 'later') await prefSet('amk_skip_apk', info.versionCode);
                }
                return; // a web update for a newer APK may not fit this one
            }

            // (b) New web files? (forms, PDF templates…) — no APK needed
            const minNative = parseInt(info.minNativeCode || 0, 10);
            if (info.webVersion && info.webUrl && info.webVersion !== WEB_VERSION && nativeCode >= minNative) {
                await this.downloadWeb(info, manual);
            } else if (manual) {
                toast(`You have the latest version (app ${app.version}, web ${WEB_VERSION})`, 'success');
            }
        } catch (e) {
            if (manual) toast('Update check failed: ' + e.message, 'error');
            console.warn('[AMK] update check', e);
        } finally {
            this.checking = false;
        }
    },

    async downloadWeb(info, manual) {
        let bundle = null;
        try {
            const pending = await prefGet('amk_web_ready');
            if (pending) {
                const p = JSON.parse(pending);
                if (p.version === info.webVersion) bundle = { id: p.id, version: p.version };
            }
            if (!bundle) {
                if (manual) toast('Downloading update…', 'info', 5000);
                try {
                    bundle = await CapacitorUpdater.download({ url: info.webUrl, version: info.webVersion });
                } catch (e) {
                    // already downloaded earlier?
                    const { bundles } = await CapacitorUpdater.list();
                    bundle = (bundles || []).find(b => b.version === info.webVersion);
                    if (!bundle) throw e;
                }
                await CapacitorUpdater.next({ id: bundle.id });   // applied on next app start
                await prefSet('amk_web_ready', JSON.stringify({ id: bundle.id, version: bundle.version }));
            }
            const ans = await sheet('Update downloaded. Restart the app now to use it?', [
                { label: '🔄  Restart now', value: 'now', primary: true },
                { label: 'Next time I open the app', value: 'later' },
            ]);
            if (ans === 'now') {
                await prefSet('amk_web_ready', '');
                await CapacitorUpdater.set({ id: bundle.id });   // reloads the app
            }
        } catch (e) {
            if (manual) toast('Web update failed: ' + e.message, 'error');
            console.warn('[AMK] web update', e);
        }
    },

    async installApk(url) {
        const bar = document.createElement('div');
        bar.className = 'amk-progress';
        bar.innerHTML = '<div></div>';
        document.body.appendChild(bar);
        const h = await AmkNative.addListener('downloadProgress', p => { bar.firstChild.style.width = p.percent + '%'; });
        try {
            toast('Downloading new app…', 'info', 6000);
            const { path } = await AmkNative.downloadApk({ url });
            let r = await AmkNative.installApk({ path });
            if (r && r.needsPermission) {
                toast('Allow "Install unknown apps" for AMK Advisory, then come back', 'info', 8000);
                // When the user returns from settings, try again.
                const once = await App.addListener('resume', async () => {
                    once.remove();
                    const { value } = await AmkNative.canInstall();
                    if (value) await AmkNative.installApk({ path });
                });
            }
        } catch (e) {
            toast(e.message || String(e), 'error', 6000);
        } finally {
            h.remove();
            bar.remove();
        }
    }
};

// ─────────────────────────────────────────────────────────────
//  2. CAMERA WITH GPS + TIME STAMP
//  Every <input type=file accept=image/*> gets a choice:
//  Camera (stamped) or Gallery. Signatures / QR / AI document
//  inputs keep the normal file picker.
// ─────────────────────────────────────────────────────────────
const NO_STAMP = /sign|qr|aidoc|logo/i;

function isPhotoInput(el) {
    if (!el || el.tagName !== 'INPUT' || el.type !== 'file') return false;
    const accept = (el.getAttribute('accept') || '').toLowerCase();
    if (!accept.includes('image')) return false;
    if (accept.includes('pdf')) return false;
    const hint = (el.getAttribute('onchange') || '') + ' ' + (el.id || '') + ' ' + (el.name || '');
    return !NO_STAMP.test(hint) && el.dataset.amkNoStamp === undefined;
}

async function getPosition() {
    try {
        const perm = await Geolocation.checkPermissions();
        if (perm.location !== 'granted') {
            const req = await Geolocation.requestPermissions();
            if (req.location !== 'granted') return null;
        }
        const p = await Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 });
        return p.coords;
    } catch (e) {
        console.warn('[AMK] gps', e);
        return null;
    }
}

function loadImage(src) {
    return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
}

async function stampPhoto(dataUrl, coords) {
    const img = await loadImage(dataUrl);
    const maxSide = 2400;   // keep reports light
    const k = Math.min(1, maxSide / Math.max(img.width, img.height));
    const w = Math.round(img.width * k), h = Math.round(img.height * k);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0, w, h);

    const now = new Date();
    const when = now.toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric',
        hour: '2-digit', minute: '2-digit', hour12: true });
    const lines = [when];
    if (coords) {
        lines.unshift(`Lat ${coords.latitude.toFixed(6)}, Long ${coords.longitude.toFixed(6)}` +
            (coords.accuracy ? `  (±${Math.round(coords.accuracy)} m)` : ''));
    } else {
        lines.unshift('Location not available');
    }
    lines.push('AMK Advisory');

    const fs = Math.max(16, Math.round(w / 42));
    const pad = Math.round(fs * 0.6);
    const lh = Math.round(fs * 1.35);
    const boxH = lines.length * lh + pad * 2;
    g.fillStyle = 'rgba(13,27,42,0.62)';
    g.fillRect(0, h - boxH, w, boxH);
    g.fillStyle = '#c9a84c';
    g.fillRect(0, h - boxH, Math.max(4, Math.round(fs / 4)), boxH);
    g.textBaseline = 'top';
    lines.forEach((t, i) => {
        g.font = `${i === lines.length - 1 ? 'bold ' : ''}${fs}px sans-serif`;
        g.fillStyle = i === lines.length - 1 ? '#e8c97a' : '#ffffff';
        g.fillText(t, pad + Math.round(fs / 3), h - boxH + pad + i * lh);
    });
    return new Promise(res => c.toBlob(b => res(b), 'image/jpeg', 0.88));
}

function putFiles(input, files) {
    const dt = new DataTransfer();
    files.forEach(f => dt.items.add(f));
    input.files = dt.files;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
}

let bypassPicker = false;

async function onPhotoInputClick(input) {
    const choice = await sheet('Add photo', [
        { label: '📷  Camera  (GPS + time stamp)', value: 'camera', primary: true },
        { label: '🖼️  Gallery / files', value: 'gallery' },
    ]);
    if (choice === 'gallery') {
        bypassPicker = true;
        input.click();               // still inside the user's tap → system picker
        setTimeout(() => { bypassPicker = false; }, 500);
        return;
    }
    if (choice !== 'camera') return;

    const files = [];
    const many = input.multiple;
    try {
        for (let n = 1; ; n++) {
            const posPromise = getPosition();   // GPS while the camera is open
            const photo = await Camera.getPhoto({
                source: CameraSource.Camera, resultType: CameraResultType.DataUrl,
                quality: 88, correctOrientation: true, saveToGallery: false,
            });
            const coords = await posPromise;
            const blob = await stampPhoto(photo.dataUrl, coords);
            const stamp = new Date().toISOString().replace(/[:.]/g, '-');
            files.push(new File([blob], `site-photo-${stamp}.jpg`, { type: 'image/jpeg', lastModified: Date.now() }));
            if (!coords) toast('Photo saved without GPS — turn on Location for the stamp', 'info', 4000);
            if (!many) break;
            const more = await sheet(`${files.length} photo(s) taken`, [
                { label: '📷  Take another', value: 'more', primary: true },
                { label: '✅  Done', value: 'done' },
            ]);
            if (more !== 'more') break;
        }
    } catch (e) {
        if (!/cancel/i.test(String(e && e.message))) toast('Camera: ' + (e.message || e), 'error');
    }
    if (files.length) putFiles(input, files);
}

function installCameraHook() {
    document.addEventListener('click', e => {
        if (bypassPicker) return;
        const input = e.target && e.target.tagName === 'INPUT' ? e.target : null;
        if (!isPhotoInput(input)) return;
        e.preventDefault();
        e.stopPropagation();
        onPhotoInputClick(input);
    }, true);
}

// ─────────────────────────────────────────────────────────────
//  3. OFFLINE DRAFTS
//  DB.saveDraft / DB.submitReport keep working without internet:
//  the report is queued on the phone and sent when online.
// ─────────────────────────────────────────────────────────────
const QUEUE_FILE = 'amk-offline-queue.json';
const Offline = {
    queue: [],
    idMap: {},
    loaded: false,
    syncing: false,

    async load() {
        if (this.loaded) return;
        try {
            const r = await Filesystem.readFile({ path: QUEUE_FILE, directory: Directory.Data, encoding: Encoding.UTF8 });
            const j = JSON.parse(r.data || '{}');
            this.queue = j.queue || []; this.idMap = j.idMap || {};
        } catch { this.queue = []; this.idMap = {}; }
        this.loaded = true;
    },
    async persist() {
        await Filesystem.writeFile({ path: QUEUE_FILE, directory: Directory.Data, encoding: Encoding.UTF8,
            data: JSON.stringify({ queue: this.queue, idMap: this.idMap }) });
        Banner.refresh();
    },
    isOfflineId: id => typeof id === 'string' && id.startsWith('offline-'),
    isNetErr(e) {
        return !navigator.onLine || /fetch|network|load failed|timeout|ERR_INTERNET|Failed to/i.test(String(e && (e.message || e)));
    },
    async enqueue(kind, userId, formData, existingId) {
        await this.load();
        const key = existingId || ('offline-' + Date.now());
        const prev = this.queue.find(q => q.key === key);
        const entry = { key, kind: kind === 'submit' || (prev && prev.kind === 'submit') ? 'submit' : 'draft',
            userId, formData, ts: new Date().toISOString() };
        this.queue = this.queue.filter(q => q.key !== key).concat(entry);
        await this.persist();
        toast(kind === 'submit' ? 'No internet — report will be submitted automatically when online'
                                : 'No internet — draft saved on this phone', 'info', 4000);
        return { id: key, status: entry.kind === 'submit' ? 'submitted' : 'draft',
                 form_data: formData, form_type: formData._formType, updated_at: entry.ts, _offline: true };
    },

    install() {
        const D = (typeof DB !== 'undefined') ? DB : null;
        if (!D || D.__amkWrapped) return;
        D.__amkWrapped = true;
        const orig = { saveDraft: D.saveDraft.bind(D), submitReport: D.submitReport.bind(D), getSubmission: D.getSubmission.bind(D) };
        this.orig = orig;
        const self = this;
        const wrap = (kind, fn) => async function (userId, formData, existingId = null) {
            await self.load();
            if (existingId && self.idMap[existingId]) existingId = self.idMap[existingId];
            if (self.isOfflineId(existingId) || !navigator.onLine) return self.enqueue(kind, userId, formData, existingId);
            try {
                return await fn(userId, formData, existingId);
            } catch (e) {
                if (self.isNetErr(e)) return self.enqueue(kind, userId, formData, existingId);
                throw e;
            }
        };
        D.saveDraft = wrap('draft', orig.saveDraft);
        D.submitReport = wrap('submit', orig.submitReport);
        D.getSubmission = async function (id) {
            await self.load();
            if (self.idMap[id]) id = self.idMap[id];
            const q = self.queue.find(x => x.key === id);
            if (q && (self.isOfflineId(id) || !navigator.onLine)) {
                return { id, user_id: q.userId, form_data: q.formData, form_type: q.formData._formType,
                         status: q.kind === 'submit' ? 'submitted' : 'draft', updated_at: q.ts, _offline: true };
            }
            return orig.getSubmission(id);
        };
    },

    async sync() {
        await this.load();
        if (this.syncing || !navigator.onLine || !this.queue.length || !this.orig) return;
        this.syncing = true;
        let ok = 0;
        try {
            for (const q of [...this.queue]) {
                let target = this.idMap[q.key] || (this.isOfflineId(q.key) ? null : q.key);
                const fn = q.kind === 'submit' ? this.orig.submitReport : this.orig.saveDraft;
                try {
                    const res = await fn(q.userId, q.formData, target);
                    if (this.isOfflineId(q.key) && res && res.id) this.idMap[q.key] = res.id;
                    this.queue = this.queue.filter(x => x !== q);
                    ok++;
                    await this.persist();
                } catch (e) {
                    if (this.isNetErr(e)) break;          // still offline – try later
                    console.warn('[AMK] sync failed for', q.key, e);
                    q.error = String(e.message || e);
                    await this.persist();
                }
            }
        } finally { this.syncing = false; }
        if (ok) toast(`${ok} offline report(s) synced ✔`, 'success', 4000);
    }
};

// Offline / waiting-to-sync banner
const Banner = {
    el: null,
    refresh() {
        const off = !navigator.onLine;
        const n = Offline.queue.length;
        let text = '';
        if (off) text = 'Offline — drafts are saved on this phone' + (n ? ` (${n} waiting)` : '');
        else if (n) text = `${n} report(s) waiting to sync…`;
        if (!text) { if (this.el) { this.el.remove(); this.el = null; } return; }
        if (!this.el) { this.el = document.createElement('div'); document.body.appendChild(this.el); }
        this.el.className = 'amk-banner' + (off ? '' : ' sync');
        this.el.textContent = text;
    }
};

// ─────────────────────────────────────────────────────────────
//  4. PDF / DOCX — save, open, share
// ─────────────────────────────────────────────────────────────
async function handleFile(blob, name, { preview = false } = {}) {
    name = name || ('AMK-Report-' + Date.now() + '.pdf');
    const mime = mimeFor(name, blob.type);
    const data = await blobToBase64(blob);
    const { path } = await AmkNative.writeCache({ name, data });
    if (preview) {
        try { await AmkNative.openFile({ path, mime }); }
        catch { toast('Install a PDF viewer to preview reports', 'error'); }
        return;
    }
    let saved = '';
    try { saved = (await AmkNative.saveToDownloads({ name, mime, data })).location; } catch (e) { console.warn(e); }
    const ans = await sheet(saved ? `Saved: ${saved}` : name, [
        { label: '📄  Open', value: 'open', primary: true },
        { label: '📤  Share (WhatsApp, Email, Drive…)', value: 'share' },
    ]);
    try {
        if (ans === 'open') await AmkNative.openFile({ path, mime });
        if (ans === 'share') await AmkNative.shareFile({ path, mime });
    } catch (e) { toast(e.message || String(e), 'error'); }
}

function patchJsPdf() {
    const J = window.jspdf && window.jspdf.jsPDF;
    if (!J || J.prototype.__amkPatched) return;
    J.prototype.__amkPatched = true;
    J.prototype.save = function (filename) {
        const blob = this.output('blob');
        handleFile(blob, filename || 'report.pdf');
        return this;
    };
}

function installFileHooks() {
    patchJsPdf();
    window.addEventListener('load', patchJsPdf);

    // <a download href="blob:…">.click()  (DOCX download etc.)
    const aClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
        const href = this.href || '';
        if (this.hasAttribute('download') && (href.startsWith('blob:') || href.startsWith('data:'))) {
            const name = this.getAttribute('download') || 'download';
            fetch(href).then(r => r.blob()).then(b => handleFile(b, name)).catch(e => toast(e.message, 'error'));
            return;
        }
        return aClick.call(this);
    };
    document.addEventListener('click', e => {
        const a = e.target && e.target.closest && e.target.closest('a[download]');
        if (!a) return;
        const href = a.href || '';
        if (href.startsWith('blob:') || href.startsWith('data:')) {
            e.preventDefault();
            fetch(href).then(r => r.blob()).then(b => handleFile(b, a.getAttribute('download') || 'download'));
        }
    }, true);

    // window.open(blobUrl) — PDF preview → native PDF viewer
    const wOpen = window.open;
    window.open = function (url, ...rest) {
        const u = String(url || '');
        if (u.startsWith('blob:')) {
            fetch(u).then(r => r.blob()).then(b => handleFile(b, 'Preview-' + Date.now() + '.pdf', { preview: true }));
            return null;
        }
        return wOpen.call(window, url, ...rest);
    };
}

// ─────────────────────────────────────────────────────────────
//  5. FINGERPRINT / FACE LOCK
// ─────────────────────────────────────────────────────────────
const Lock = {
    lastHidden: 0,
    async enabled() { return (await prefGet('amk_bio_lock')) === '1'; },
    async available() {
        try { const r = await BiometricAuth.checkBiometry(); return !!(r.isAvailable || r.deviceIsSecure); } catch { return false; }
    },
    async show() {
        if (document.querySelector('.amk-lock')) return;
        const o = document.createElement('div');
        o.className = 'amk-lock';
        o.innerHTML = '<div class="logo">AMK</div><div>AMK Advisory is locked</div><button>🔓 Unlock</button>';
        document.body.appendChild(o);
        const tryUnlock = async () => {
            try {
                await BiometricAuth.authenticate({
                    reason: 'Unlock AMK Advisory', cancelTitle: 'Cancel',
                    allowDeviceCredential: true, androidTitle: 'AMK Advisory',
                    androidSubtitle: 'Fingerprint, face or phone PIN',
                });
                o.remove();
                sessionStorage.setItem('amk_unlocked', '1');
            } catch { /* stays locked */ }
        };
        o.querySelector('button').onclick = tryUnlock;
        tryUnlock();
    },
    async onStart() {
        if (!(await this.enabled())) return;
        if (sessionStorage.getItem('amk_unlocked') === '1') return;
        this.show();
    },
    async toggle(on) {
        if (on) {
            if (!(await this.available())) { toast('No fingerprint / screen lock set on this phone', 'error'); return false; }
            try {
                await BiometricAuth.authenticate({ reason: 'Turn on app lock', allowDeviceCredential: true, androidTitle: 'AMK Advisory' });
            } catch { return false; }
            sessionStorage.setItem('amk_unlocked', '1');
        }
        await prefSet('amk_bio_lock', on ? '1' : '0');
        toast(on ? 'App lock ON' : 'App lock OFF', 'success');
        return on;
    }
};

// ─────────────────────────────────────────────────────────────
//  6. STATUS NOTIFICATIONS
//  On app open / resume (and live while the app runs) compare report
//  statuses with the last check and notify about changes.
// ─────────────────────────────────────────────────────────────
const Notify = {
    channel: null,
    async ensurePermission() {
        try {
            const p = await LocalNotifications.checkPermissions();
            if (p.display === 'granted') return true;
            const r = await LocalNotifications.requestPermissions();
            return r.display === 'granted';
        } catch { return false; }
    },
    async send(title, body) {
        if (!(await this.ensurePermission())) return;
        await LocalNotifications.schedule({ notifications: [{ id: Math.floor(Date.now() % 2147483000), title, body }] });
    },
    label(s) {
        const d = s.form_data || {};
        return d.ownerName || d.owner_name || d.clientName || d.client_name || d.ref || d.refNo || d.reference || s.form_type || 'Report';
    },
    async check() {
        if (typeof db === 'undefined' || !db || !navigator.onLine) return;
        try {
            const { data: { session } } = await db.auth.getSession();
            if (!session) return;
            const uid = session.user.id;
            const { data: prof } = await db.from('profiles').select('role').eq('id', uid).maybeSingle();
            const admin = prof && prof.role === 'admin';
            let q = db.from('submissions').select('id,status,form_type,form_data,updated_at');
            q = admin ? q.in('status', ['submitted', 'reviewed']) : q.eq('user_id', uid);
            const { data, error } = await q.order('updated_at', { ascending: false }).limit(300);
            if (error || !data) return;
            const key = 'amk_status_' + uid;
            const prevRaw = await prefGet(key);
            const now = {};
            data.forEach(s => { now[s.id] = s.status; });
            if (prevRaw) {
                const prev = JSON.parse(prevRaw);
                const changed = data.filter(s => prev[s.id] && prev[s.id] !== s.status);
                const added = admin ? data.filter(s => !prev[s.id] && s.status === 'submitted') : [];
                for (const s of changed.slice(0, 5)) {
                    await this.send(`Report ${s.status}`, `${this.label(s)} is now ${s.status}`);
                }
                if (added.length) await this.send('New report submitted', added.length === 1
                    ? `${this.label(added[0])} is waiting for review` : `${added.length} new reports waiting for review`);
            }
            await prefSet(key, JSON.stringify(now));
            this.live(uid, admin);
        } catch (e) { console.warn('[AMK] notify', e); }
    },
    live(uid, admin) {
        // Works when Realtime is enabled for "submissions" in Supabase; harmless otherwise.
        if (this.channel || !db.channel) return;
        try {
            const filter = admin ? undefined : `user_id=eq.${uid}`;
            this.channel = db.channel('amk-status')
                .on('postgres_changes', Object.assign({ event: 'UPDATE', schema: 'public', table: 'submissions' }, filter ? { filter } : {}),
                    () => this.check())
                .subscribe();
        } catch { /* realtime not available */ }
    }
};

// ─────────────────────────────────────────────────────────────
//  7. SHORTCUTS / DEEP LINKS   amkadvisory://open/<page.html>
// ─────────────────────────────────────────────────────────────
function openDeepLink(url) {
    try {
        const u = new URL(url);
        if (u.protocol !== 'amkadvisory:') return;
        const page = (u.pathname || '').replace(/^\/+/, '') || 'dashboard.html';
        if (!/^[\w.-]+\.html$/.test(page)) return;
        if (PAGE !== page) location.href = page + (u.search || '');
    } catch { /* bad url */ }
}

// ─────────────────────────────────────────────────────────────
//  8. SETTINGS PANEL (dashboard / admin)
// ─────────────────────────────────────────────────────────────
async function openSettings() {
    const app = await App.getInfo();
    const lockOn = await Lock.enabled();
    await Offline.load();
    const bg = document.createElement('div');
    bg.className = 'amk-sheet-bg';
    bg.innerHTML = `<div class="amk-sheet amk-panel">
      <div class="amk-sheet-title">App settings</div>
      <div class="row"><div>Version<div class="muted">App ${app.version} (${app.build}) · Web ${WEB_VERSION}</div></div>
        <button class="amk-sheet-btn" data-a="update" style="padding:8px 12px">Check update</button></div>
      <div class="row"><div>Fingerprint / face lock<div class="muted">Ask to unlock when the app opens</div></div>
        <input type="checkbox" data-a="lock" ${lockOn ? 'checked' : ''} style="width:22px;height:22px"></div>
      <div class="row"><div>Offline reports<div class="muted">${Offline.queue.length} waiting to sync</div></div>
        <button class="amk-sheet-btn" data-a="sync" style="padding:8px 12px">Sync now</button></div>
      <div class="row"><div>Notifications<div class="muted">Report status changes</div></div>
        <button class="amk-sheet-btn" data-a="notif" style="padding:8px 12px">Allow</button></div>
      <div class="amk-sheet-btns" style="margin-top:12px"><button class="amk-sheet-btn cancel" data-a="close">Close</button></div>
    </div>`;
    bg.addEventListener('click', async e => {
        const a = e.target.getAttribute && e.target.getAttribute('data-a');
        if (e.target === bg || a === 'close') return bg.remove();
        if (a === 'update') { bg.remove(); Updater.check({ manual: true }); }
        if (a === 'sync') { if (!navigator.onLine) toast('No internet', 'error'); else { await Offline.sync(); bg.remove(); } }
        if (a === 'notif') { const ok = await Notify.ensurePermission(); toast(ok ? 'Notifications allowed' : 'Notifications blocked in phone settings', ok ? 'success' : 'error'); }
    });
    bg.querySelector('[data-a="lock"]').addEventListener('change', async e => {
        const want = e.target.checked;
        const got = await Lock.toggle(want);
        e.target.checked = !!got;
    });
    document.body.appendChild(bg);
}

function addSettingsButton() {
    if (!/^(dashboard|admin)\.html$/.test(PAGE)) return;
    const b = document.createElement('button');
    b.className = 'amk-fab';
    b.title = 'App settings';
    b.textContent = '⚙';
    b.onclick = openSettings;
    document.body.appendChild(b);
}

// ─────────────────────────────────────────────────────────────
//  START
// ─────────────────────────────────────────────────────────────
function onReady(fn) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn);
    else fn();
}

if (IS_NATIVE) {
    // Must run synchronously, before the page's own scripts use DB / jsPDF.
    Offline.install();
    installFileHooks();
    installCameraHook();
    window.AMKApp = { Updater, Offline, Lock, Notify, handleFile, openSettings };

    // Tell the web-updater this bundle works (otherwise it rolls back).
    CapacitorUpdater.notifyAppReady().catch(() => {});

    onReady(async () => {
        injectCss();
        try { await SplashScreen.hide(); } catch { /* not shown */ }
        Lock.onStart();
        addSettingsButton();
        await Offline.load();
        Banner.refresh();
        Offline.sync();

        // Shortcut / deep link that started the app (once per launch)
        try {
            const launch = await App.getLaunchUrl();
            if (launch && launch.url && sessionStorage.getItem('amk_launch_done') !== launch.url) {
                sessionStorage.setItem('amk_launch_done', launch.url);
                openDeepLink(launch.url);
            }
        } catch { /* none */ }

        // Check updates + statuses once per app session, a few seconds after start
        if (!sessionStorage.getItem('amk_checked')) {
            sessionStorage.setItem('amk_checked', '1');
            setTimeout(() => { Updater.check(); Notify.check(); }, 2500);
        } else if (/^(dashboard|admin)\.html$/.test(PAGE)) {
            setTimeout(() => Notify.check(), 2500);
        }
    });

    App.addListener('appUrlOpen', e => openDeepLink(e.url));

    App.addListener('appStateChange', ({ isActive }) => {
        if (!isActive) { Lock.lastHidden = Date.now(); return; }
        // back in the app
        if (Lock.lastHidden && Date.now() - Lock.lastHidden > 60000) {
            sessionStorage.removeItem('amk_unlocked');
            Lock.onStart();
        }
        Offline.sync();
        Notify.check();
        if (Date.now() - (Updater.lastAuto || 0) > 30 * 60000) { Updater.lastAuto = Date.now(); Updater.check(); }
    });

    App.addListener('backButton', ({ canGoBack }) => {
        const open = document.querySelector('.amk-sheet-bg');
        if (open) { open.remove(); return; }
        if (document.querySelector('.amk-lock')) { App.minimizeApp(); return; }
        if (canGoBack && !/^(dashboard|index)\.html$/.test(PAGE)) history.back();
        else App.minimizeApp();
    });

    Network.addListener('networkStatusChange', s => {
        Banner.refresh();
        if (s.connected) setTimeout(() => Offline.sync(), 1500);
    });
}
