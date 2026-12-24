// ═══════════════════════════════════════════════════════════
//  scripts/build-web.mjs — copy the website into www/ for the app
//   • copies all site files (not build tools, APKs, backups…)
//   • downloads CDN scripts (supabase, jsPDF, JSZip…) into www/vendor
//     so forms open without internet
//   • adds js/native-bridge.js (app features) to every page
//   • writes www/web-version.json
//  Env: WEB_VERSION, APP_VERSION_URL (optional; derived from GITHUB_REPOSITORY)
// ═══════════════════════════════════════════════════════════
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import crypto from 'node:crypto';
import * as esbuild from 'esbuild';

const ROOT = process.cwd();
const OUT = path.join(ROOT, 'www');

const EXCLUDE = new Set([
    'www', 'android', 'node_modules', '.git', '.github', 'scripts', 'native', 'assets',
    'package.json', 'package-lock.json', 'capacitor.config.json', 'README.md', 'APP-BUILD.md',
    'supabase', 'app-version.json', '.gitignore', 'release',
]);
const EXCLUDE_EXT = ['.apk', '.aab', '.zip', '.jks', '.keystore'];
const skip = name => EXCLUDE.has(name) || name.startsWith('.') ||
    name.startsWith('report-main-backup') || EXCLUDE_EXT.some(e => name.toLowerCase().endsWith(e));

function copyDir(src, dst, top = true) {
    fs.mkdirSync(dst, { recursive: true });
    for (const e of fs.readdirSync(src, { withFileTypes: true })) {
        if (top ? skip(e.name) : (e.name.startsWith('.') || EXCLUDE_EXT.some(x => e.name.toLowerCase().endsWith(x)))) continue;
        const s = path.join(src, e.name), d = path.join(dst, e.name);
        if (e.isDirectory()) copyDir(s, d, false);
        else if (e.isFile()) fs.copyFileSync(s, d);
    }
}

function webVersion() {
    if (process.env.WEB_VERSION) return process.env.WEB_VERSION;
    let sha = 'local';
    try { sha = execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { /* no git */ }
    const d = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
    return `${d}-${sha}`;
}

function versionUrl() {
    if (process.env.APP_VERSION_URL) return process.env.APP_VERSION_URL;
    const repo = process.env.GITHUB_REPOSITORY || 'amkadvisory/report';
    const [owner, name] = repo.split('/');
    const host = `${owner.toLowerCase()}.github.io`;
    return name.toLowerCase() === host ? `https://${host}/app-version.json`
                                       : `https://${host}/${name}/app-version.json`;
}

function htmlFiles(dir) {
    const out = [];
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory() && e.name !== 'vendor') out.push(...htmlFiles(p));
        else if (e.isFile() && e.name.toLowerCase().endsWith('.html')) out.push(p);
    }
    return out;
}

async function vendorScripts(files) {
    const vendorDir = path.join(OUT, 'vendor');
    fs.mkdirSync(vendorDir, { recursive: true });
    const cache = new Map();
    const re = /(<script\b[^>]*\bsrc=")(https:\/\/[^"]+)("[^>]*>)/gi;
    for (const f of files) {
        let html = fs.readFileSync(f, 'utf8');
        const urls = [...new Set([...html.matchAll(re)].map(m => m[2]))];
        for (const url of urls) {
            if (!cache.has(url)) {
                try {
                    const r = await fetch(url);
                    if (!r.ok) throw new Error('HTTP ' + r.status);
                    const buf = Buffer.from(await r.arrayBuffer());
                    const base = path.basename(new URL(url).pathname) || 'lib.js';
                    const name = crypto.createHash('sha1').update(url).digest('hex').slice(0, 8) + '-' + base;
                    fs.writeFileSync(path.join(vendorDir, name), buf);
                    cache.set(url, name);
                    console.log('  vendored', url, '→ vendor/' + name);
                } catch (e) {
                    console.warn('  ! could not download', url, '-', e.message, '(page keeps the CDN link)');
                    cache.set(url, null);
                }
            }
            const name = cache.get(url);
            if (!name) continue;
            const rel = path.relative(path.dirname(f), path.join(vendorDir, name)).split(path.sep).join('/');
            html = html.split(`src="${url}"`).join(`src="${rel}"`);
        }
        fs.writeFileSync(f, html);
    }
}

function injectBridge(files) {
    for (const f of files) {
        let html = fs.readFileSync(f, 'utf8');
        if (html.includes('native-bridge.js')) continue;
        const rel = path.relative(path.dirname(f), path.join(OUT, 'js', 'native-bridge.js')).split(path.sep).join('/');
        const tag = `<script src="${rel}"></script>`;
        // Right after core/db.js so DB is wrapped before page code runs; else before </body>.
        const dbTag = /<script\b[^>]*\bsrc="[^"]*core\/db\.js"[^>]*>\s*<\/script>/i;
        if (dbTag.test(html)) html = html.replace(dbTag, m => m + '\n' + tag);
        else if (/<\/body>/i.test(html)) html = html.replace(/<\/body>/i, tag + '\n</body>');
        else html += '\n' + tag;
        // viewport-fit=cover for notches
        html = html.replace(/(<meta[^>]+name="viewport"[^>]+content=")([^"]*)"/i,
            (m, a, c) => c.includes('viewport-fit') ? m : `${a}${c}, viewport-fit=cover"`);
        fs.writeFileSync(f, html);
    }
}

async function main() {
    const ver = webVersion();
    const vurl = versionUrl();
    console.log('Web version:', ver);
    console.log('Version URL:', vurl);

    fs.rmSync(OUT, { recursive: true, force: true });
    copyDir(ROOT, OUT);
    if (!fs.existsSync(path.join(OUT, 'index.html'))) throw new Error('index.html not found — run from the site root');

    const files = htmlFiles(OUT);
    console.log(`Pages: ${files.length}`);
    await vendorScripts(files);

    fs.mkdirSync(path.join(OUT, 'js'), { recursive: true });
    await esbuild.build({
        entryPoints: [path.join(ROOT, 'native', 'native-entry.js')],
        bundle: true,
        format: 'iife',
        target: ['chrome70'],
        minify: true,
        outfile: path.join(OUT, 'js', 'native-bridge.js'),
        define: { __VERSION_URL__: JSON.stringify(vurl), __WEB_VERSION__: JSON.stringify(ver) },
        logLevel: 'info',
    });
    injectBridge(files);

    fs.writeFileSync(path.join(OUT, 'web-version.json'), JSON.stringify({ webVersion: ver }) + '\n');
    console.log('www/ ready');
}

main().catch(e => { console.error(e); process.exit(1); });
