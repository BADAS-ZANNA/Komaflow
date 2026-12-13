/* KomaFlow v12.2 Modular — js/core.js (Stato Corazzato komaflow_v6_universal_store, Rete Anti-CORS, Libreria, 41 Categorie Esplora & Sync) */
// =========================================================================
// 3. STATO GLOBALE & MOTORE DI RETE MULTI-RACE ANTI-CORS
// =========================================================================
// Helper icone non-bloccante e mirato (evita di scansionare l'intero DOM a ogni render!)
function refreshIconsFast(rootEl = document) {
    const run = () => {
        if (window.lucide && typeof window.lucide.createIcons === 'function') {
            try {
                window.lucide.createIcons(rootEl && rootEl !== document ? { root: rootEl } : undefined);
            } catch (_) {
                try { window.lucide['createIcons'](); } catch (__) {}
            }
        }
    };
    if ('requestIdleCallback' in window) {
        requestIdleCallback(run, { timeout: 250 });
    } else {
        setTimeout(run, 16);
    }
}

// Caricatore pigro on-demand di JSZip (risparmia ~100KB di parsing JS all'avvio dell'app!)
let jsZipLoadPromise = null;
function ensureJsZipLoaded() {
    if (typeof window.JSZip !== 'undefined') return Promise.resolve(window.JSZip);
    if (jsZipLoadPromise) return jsZipLoadPromise;
    jsZipLoadPromise = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';
        s.onload = () => resolve(window.JSZip);
        s.onerror = () => { jsZipLoadPromise = null; reject(new Error('JSZip load error')); };
        document.head.appendChild(s);
    });
    return jsZipLoadPromise;
}

// Caricatore pigro on-demand di jsPDF (solo quando esporti un Volume .PDF per Kindle/eReader!)
let jsPdfLoadPromise = null;
function ensureJsPdfLoaded() {
    if (window.jspdf && window.jspdf.jsPDF) return Promise.resolve(window.jspdf.jsPDF);
    if (jsPdfLoadPromise) return jsPdfLoadPromise;
    jsPdfLoadPromise = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
        s.onload = () => resolve(window.jspdf.jsPDF);
        s.onerror = () => { jsPdfLoadPromise = null; reject(new Error('jsPDF load error')); };
        document.head.appendChild(s);
    });
    return jsPdfLoadPromise;
}

// Caricatore pigro on-demand di QRCode.js (genera QR Code 100% in locale anche Offline!)
let qrLibPromise = null;
function ensureQrLibLoaded() {
    if (window.QRCode) return Promise.resolve(window.QRCode);
    if (qrLibPromise) return qrLibPromise;
    qrLibPromise = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = 'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js';
        s.onload = () => resolve(window.QRCode);
        s.onerror = () => { qrLibPromise = null; reject(new Error('QR load error')); };
        document.head.appendChild(s);
    });
    return qrLibPromise;
}

// Caricatore pigro on-demand di Tesseract.js (fallback OCR neurale locale se l'API OCR rapida non risponde)
let tesseractPromise = null;
function ensureTesseractLoaded() {
    if (window.Tesseract) return Promise.resolve(window.Tesseract);
    if (tesseractPromise) return tesseractPromise;
    tesseractPromise = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
        s.onload = () => resolve(window.Tesseract);
        s.onerror = () => { tesseractPromise = null; reject(new Error('Tesseract load error')); };
        document.head.appendChild(s);
    });
    return tesseractPromise;
}

// Cache RAM ultra-rapida per apertura istantanea (0ms) di schede già visitate e capitoli pre-scaldati!
const sessionBucketsCache = new Map(); // key -> { bucketsEntries: Array, ts: number }
const hotPagesMemoryCache = new Map(); // `${mangaKey}_${chapNum}` -> { winningVariant, pages, availableVariants, ts }
const inFlightSpeculative = new Set();

// Web Worker 120Hz in Background (calcolo statistiche & ordinamento pesante fuori dal main thread)
let kfBgWorker = null;
const kfWorkerCallbacks = new Map();
function initBackgroundWorker() {
    if (kfBgWorker || typeof Worker === 'undefined') return;
    try {
        const workerCode = `
            self.onmessage = function(e) {
                const { reqId, type, payload } = e.data || {};
                if (type === 'COMPUTE_STATS') {
                    const items = payload.items || [];
                    let totalChaps = 0;
                    let completedSeries = 0;
                    for (let i = 0; i < items.length; i++) {
                        const n = Number(items[i].lastReadNum) || 0;
                        if (n > 0) totalChaps += Math.floor(n);
                        if (items[i].status === 'completed') completedSeries++;
                    }
                    self.postMessage({ reqId, result: { totalChaps, completedSeries } });
                }
            };
        `;
        const blobUrl = URL.createObjectURL(new Blob([workerCode], { type: 'application/javascript' }));
        kfBgWorker = new Worker(blobUrl);
        kfBgWorker.onmessage = (ev) => {
            const { reqId, result } = ev.data || {};
            const cb = kfWorkerCallbacks.get(reqId);
            if (cb) {
                kfWorkerCallbacks.delete(reqId);
                cb(result);
            }
        };
    } catch (_) {}
}

// Cache Persistente Copertine (Cache API) per vedere le cover a colori anche in Modalità Aereo!
const COVER_CACHE_NAME = 'komaflow-covers-v1';
function cacheCoverInDiskIdle(coverUrl) {
    if (!coverUrl || !coverUrl.startsWith('http') || !('caches' in window)) return;
    const saveTask = async () => {
        try {
            const c = await caches.open(COVER_CACHE_NAME);
            const hit = await c.match(coverUrl);
            if (!hit) {
                const resp = await fetch(coverUrl, { mode: 'cors', credentials: 'omit' });
                if (resp.ok) await c.put(coverUrl, resp);
            }
        } catch (_) {}
    };
    if ('requestIdleCallback' in window) requestIdleCallback(saveTask, { timeout: 3000 });
    else setTimeout(saveTask, 800);
}

// CHIAVE PRIMARIA INVARIATA v6.0: Zero perdite di capitoli salvati sul telefono quando incolli su GitHub!
const STORAGE_KEY = 'komaflow_v6_universal_store';

// ---- v12.7: sicurezza, segreti separati e log errori -------------------------------
const KF_VERSION = '13.0';
const SECRETS_STORAGE_KEY = 'komaflow_secrets_v1';
const SECRET_KEYS = ['gistToken', 'anilistToken', 'komgaApiKey', 'ocrSpaceKey'];

// Escape HTML per qualsiasi dato esterno inserito in innerHTML
function kfEsc(v) {
    return String(v == null ? '' : v)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/`/g, '&#96;');
}

// Pulisce una stringa proveniente da link condivisi / backup / cloud (non rompe i titoli normali)
function kfCleanStr(s) {
    return String(s)
        .replace(/[\u0000-\u001f\u007f]/g, ' ')
        .replace(/</g, '＜').replace(/>/g, '＞')
        .replace(/"/g, '”').replace(/`/g, '´').replace(/\\/g, '＼')
        .replace(/'/g, '’')
        .replace(/^\s*(?:javascript|vbscript|data\s*:\s*text)[^\s]*/i, '');
}

function kfSanitizeDeep(v, depth = 0) {
    if (depth > 12) return null;
    if (typeof v === 'string') return kfCleanStr(v);
    if (Array.isArray(v)) return v.map(x => kfSanitizeDeep(x, depth + 1));
    if (v && typeof v === 'object') {
        const out = {};
        Object.keys(v).forEach(k => {
            if (k === '__proto__' || k === 'constructor' || k === 'prototype') return;
            out[kfCleanStr(k)] = kfSanitizeDeep(v[k], depth + 1);
        });
        return out;
    }
    return v;
}

function stripSecrets(st) {
    const o = { ...st };
    SECRET_KEYS.forEach(k => { o[k] = ''; });
    return o;
}

// Log errori in memoria (ultimi 60) per la schermata Diagnostica
const kfErrorLog = [];
function kfLog(where, err) {
    try {
        kfErrorLog.push({ t: new Date().toISOString().slice(11, 19), where: String(where), msg: String((err && err.message) || err || '') });
        if (kfErrorLog.length > 60) kfErrorLog.shift();
    } catch (_) {}
}
window.addEventListener('error', e => kfLog('js', e.message + (e.filename ? ' @' + String(e.filename).split('/').pop() + ':' + e.lineno : '')));
window.addEventListener('unhandledrejection', e => kfLog('promise', e.reason));
window.kfLastScrapeFail = null;
function kfNoteScrapeFail(url, reason) {
    let host = '';
    try { host = new URL(url).hostname; } catch (_) {}
    window.kfLastScrapeFail = { url, host, reason, ts: Date.now(), hasWorker: Boolean(state && state.cfWorkerUrl) };
    kfLog('scrape-' + reason, host);
}
const FALLBACK_STORAGE_KEYS = ['komaflow_v7_universal_store', 'komaflow_state_v7'];
const ALL_MD_RATINGS = 'contentRating[]=safe&contentRating[]=suggestive&contentRating[]=erotica&contentRating[]=pornographic';

let MW_DOMAINS = [
    'https://www.mangaworld.me',
    'https://www.mangaworld.mx',
    'https://www.mangaworld.nz',
    'https://www.mangaworld.so',
    'https://www.mangaworld.bz',
    'https://www.mangaworld.ac',
    'https://www.mangaworld.cc'
];

let MW_ADULT_DOMAINS = [
    'https://www.mangaworldadult.org',
    'https://www.mangaworldadult.net'
];

let state = {
    activeTab: 'library',
    activeDomain: 'https://www.mangaworld.me',
    activeAdultDomain: 'https://www.mangaworldadult.org',
    lastDomainPingMs: null,
    lastDomainCheckTs: 0,
    learnedDomains: [],
    learnedAdultDomains: [],
    cfWorkerUrl: '',
    gistToken: '',
    gistId: '',
    gistAutoSync: false,
    anilistToken: '',
    libCategory: 'all',
    customTags: ['⭐ Preferiti', '🔥 Domenica', '🇰🇷 Manhwa'],
    recentHistory: [], // Ultimi manga letti con capitolo e pagina esatta
    offlineIndex: {},  // Indice capitoli salvati offline in IndexedDB { id: { mangaKey, mangaName, chapNum, pagesCount, bytes, savedAt } }
    langMode: 'auto',  // 'auto' (ITA->ENG), 'it', 'en'
    showNsfw: false,
    oledComfort: false,
    hdSharpen: false,
    sepiaPaper: false,
    smartAutoCrop: false,
    autoStitchSpreads: false,
    ultraDataSaver: false,
    infiniteBinge: false,
    themeAccent: 'violet', // 'violet' | 'emerald' | 'crimson' | 'gold'
    einkMode: false,
    userProfile: {
        nickname: '@LettoreKoma',
        avatar: '🥷',
        bio: 'Collezionista Manga & Webtoon',
        monthlyGoal: 30,
        monthlyCount: 0,
        monthlyKey: '',
        cloudSyncId: ''
    },
    incognitoMode: false,
    recSourceMode: 'both',
    komgaServerUrl: '',
    komgaApiKey: '',
    epicMoments: [], // [{ id, mangaKey, mangaName, chapNum, pageNum, thumbDataUrl, savedAt }]
    seriesProfiles: {}, // { [mangaKey]: { readerMode, smartAutoCrop, hdSharpen, sepiaPaper, autoStitchSpreads } }
    predictivePrefetch: true,
    readingStats: {
        streakDays: 1,
        lastReadDate: '',
        totalPagesSwiped: 0,
        readingSeconds: 0
    },
    srcFilter: 'all',
    readerMode: 'webtoon', // 'webtoon' | 'rtl' | 'ltr' | '2p'
    readerZoom: 100,
    disabledSources: {},
    library: {},
    coverCache: {},
    chapterHashes: {}, // Memorizza /read/<hash> per apertura istantanea
    resolvedSlugs: {}, // Cache dinamica { key: { mdUuid, mwPageUrl, wcId, natoUrl, mkPageUrl, ckHid, alId } }
    dynamicSources: []
};

async function timedFetch(url, options = {}, timeoutMs = 7000) {
    const ctrl = new AbortController();
    const id = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
        const res = await fetch(url, { ...options, signal: ctrl.signal });
        clearTimeout(id);
        return res;
    } catch (err) {
        clearTimeout(id);
        throw err;
    }
}

function buildCfWorkerProxyUrl(targetUrl) {
    const base = (state.cfWorkerUrl || '').trim().replace(/\/+$/, '');
    if (!base || !base.startsWith('http')) return '';
    return `${base}${base.includes('?') ? '&' : '?'}url=${encodeURIComponent(targetUrl)}`;
}

// Chiamata JSON diretta (MangaDex ha CORS `*` nativo) + eventuale Cloudflare Worker + triplo fallback
async function fetchJsonUniversal(apiUrl, timeoutMs = 6800) {
    try {
        const direct = await timedFetch(apiUrl, { headers: { 'Accept': 'application/json' } }, timeoutMs);
        if (direct.ok) return await direct.json();
    } catch (_) {}

    const cfUrl = buildCfWorkerProxyUrl(apiUrl);
    if (cfUrl) {
        try {
            const cfRes = await timedFetch(cfUrl, { headers: { 'Accept': 'application/json' } }, timeoutMs);
            if (cfRes.ok) return await cfRes.json();
        } catch (_) {}
    }

    return await Promise.any([
        (async () => {
            const r = await timedFetch(`https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(apiUrl)}`, {}, timeoutMs);
            if (!r.ok) throw new Error('ct');
            return await r.json();
        })(),
        (async () => {
            const r = await timedFetch(`https://api.allorigins.win/raw?url=${encodeURIComponent(apiUrl)}`, {}, timeoutMs);
            if (!r.ok) throw new Error('ao');
            return await r.json();
        })(),
        (async () => {
            const r = await timedFetch(`https://corsproxy.io/?url=${encodeURIComponent(apiUrl)}`, {}, timeoutMs);
            if (!r.ok) throw new Error('cp');
            return await r.json();
        })()
    ]);
}

function buildWsrvScanUrl(rawImgUrl, defaultQ = 92) {
    if (!rawImgUrl) return '';
    if (rawImgUrl.startsWith('blob:') || rawImgUrl.startsWith('data:')) return rawImgUrl;
    // Se il tuo Worker Cloudflare è attivo e l'immagine proviene da MangaWorldAdult CDN (che richiede Referer!), usa direttamente il Worker!
    if (state.cfWorkerUrl && /mangaworldadult/i.test(rawImgUrl) && !state.ultraDataSaver) {
        const viaCf = buildCfWorkerProxyUrl(rawImgUrl);
        if (viaCf) return viaCf;
    }
    const q = state.ultraDataSaver ? 62 : defaultQ;
    const wParam = state.ultraDataSaver ? '&w=820' : '';
    return `https://wsrv.nl/?url=${encodeURIComponent(rawImgUrl)}${wParam}&output=webp&q=${q}&n=-1`;
}

// Circuit-breaker intelligente per proxy pubblici temporaneamente in errore (evita attese inutili a ogni capitolo!)
const kfProxyCooldownUntil = new Map();
function kfIsProxyCooledDown(name) {
    return (kfProxyCooldownUntil.get(name) || 0) > Date.now();
}
function kfTripProxyCooldown(name, status) {
    if (status === 429 || status === 402 || status >= 502) {
        kfProxyCooldownUntil.set(name, Date.now() + 180000);
    }
}

// Motore Anti-CORS v12.9 TURBO a 2 Stadi con AbortController automatico:
// - Stadio 1 (Fast-Tier 0ms): Worker personale + Jina Fast + 4 Proxy rapidi (timeout ~5s). Appena UNO risponde, ABORTISCE all'istante tutti gli altri liberando la banda!
// - Stadio 2 (Headless Rescue): Jina-browser (timeout 11.5s, mai più 23s!) interviene SOLO per MangaWorld / MangaWorldAdult!
async function scrapePageRace(targetUrl, preferRawHtml = false, mustMatch = null, allowHeadlessFallback = null) {
    let sawChallenge = false;
    const isMwTarget = /mangaworld/i.test(targetUrl);
    const useHeadless = allowHeadlessFallback !== null ? allowHeadlessFallback : isMwTarget;

    const isValidBodyRaw = (txt) => {
        if (!txt || txt.length < 45) return false;
        const head = txt.slice(0, 4800);
        if (/Target URL returned error [45]\d\d/i.test(head)) return false;
        if (/(?:<title[^>]*>|Title:\s*)(?:Just a moment|Un momento|Un attimo|One moment,\s*please|Attention Required!?\s*\|\s*Cloudflare|Access denied|403 Forbidden|503 Service|Security Check|Robot Check|DDOS-GUARD)/i.test(head)) return false;
        if (/cf-browser-verification|cf_chl_opt|Enable JavaScript and cookies to continue|Verify you are human by completing|Performing security verification|age-verification-modal/i.test(head) && (!mustMatch || !mustMatch.test(txt))) return false;
        return true;
    };

    const isValidBody = (txt) => {
        const ok = isValidBodyRaw(txt);
        if (!ok && txt && txt.length >= 45) { sawChallenge = true; return false; }
        if (ok && mustMatch && !mustMatch.test(txt)) return false;
        return ok;
    };

    const activeControllers = [];
    const raceFetch = async (url, options = {}, timeoutMs = 5200) => {
        const ctrl = new AbortController();
        activeControllers.push(ctrl);
        const timer = setTimeout(() => ctrl.abort(), timeoutMs);
        try {
            const res = await fetch(url, { ...options, signal: ctrl.signal });
            clearTimeout(timer);
            return res;
        } catch (e) {
            clearTimeout(timer);
            throw e;
        }
    };
    const abortRemaining = () => {
        activeControllers.forEach(c => { try { c.abort(); } catch (_) {} });
        activeControllers.length = 0;
    };

    const fastTasks = [];

    // 0. Ponte personale Cloudflare Worker (priorità massima, cookie age-gate già inclusi)
    const cfUrl = buildCfWorkerProxyUrl(targetUrl);
    if (cfUrl) {
        fastTasks.push((async () => {
            const cfRes = await raceFetch(cfUrl, {}, 5800);
            if (cfRes.headers && cfRes.headers.get('x-kf-blocked')) sawChallenge = true;
            if (!cfRes.ok) throw new Error('cf ' + cfRes.status);
            const finalUpUrl = (cfRes.headers && cfRes.headers.get('x-kf-final-url')) || '';
            const cfTxt = await cfRes.text();
            if (!isValidBody(cfTxt)) throw new Error('cf invalid');
            if (finalUpUrl && /mangaworld/i.test(finalUpUrl)) {
                maybeAutoLearnDomainFromResponse(finalUpUrl, true, true);
            }
            return cfTxt;
        })());
    }

    // 1. Jina Reader Fast
    fastTasks.push((async () => {
        const headers = preferRawHtml
            ? { 'Accept': 'text/plain', 'X-Return-Format': 'html' }
            : { 'Accept': 'text/plain' };
        const r = await raceFetch(`https://r.jina.ai/${targetUrl}`, { headers }, 5600);
        if (!r.ok) throw new Error('jina ' + r.status);
        const txt = await r.text();
        if (!isValidBody(txt)) throw new Error('jina invalid');
        return txt;
    })());

    // 2. Jina Markdown Fast (se il primo chiedeva HTML)
    if (preferRawHtml) {
        fastTasks.push((async () => {
            const r = await raceFetch(`https://r.jina.ai/${targetUrl}`, { headers: { 'Accept': 'text/plain' } }, 5600);
            if (!r.ok) throw new Error('jina md');
            const txt = await r.text();
            if (!isValidBody(txt)) throw new Error('jina md invalid');
            return txt;
        })());
    }

    // 3. CodeTabs Raw HTML
    if (!kfIsProxyCooledDown('ct')) {
        fastTasks.push((async () => {
            const r = await raceFetch(`https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(targetUrl)}`, {}, 4900);
            if (!r.ok) { kfTripProxyCooldown('ct', r.status); throw new Error('ct'); }
            const txt = await r.text();
            if (!isValidBody(txt)) throw new Error('ct invalid');
            return txt;
        })());
    }

    // 4. AllOrigins Raw HTML
    if (!kfIsProxyCooledDown('ao')) {
        fastTasks.push((async () => {
            const r = await raceFetch(`https://api.allorigins.win/raw?url=${encodeURIComponent(targetUrl)}`, {}, 4900);
            if (!r.ok) { kfTripProxyCooldown('ao', r.status); throw new Error('ao'); }
            const txt = await r.text();
            if (!isValidBody(txt)) throw new Error('ao invalid');
            return txt;
        })());
    }

    // 5. CorsProxy
    if (!kfIsProxyCooledDown('cp')) {
        fastTasks.push((async () => {
            const r = await raceFetch(`https://corsproxy.io/?url=${encodeURIComponent(targetUrl)}`, {}, 4600);
            if (!r.ok) { kfTripProxyCooldown('cp', r.status); throw new Error('cp'); }
            const txt = await r.text();
            if (!isValidBody(txt)) throw new Error('cp invalid');
            return txt;
        })());
    }

    // 6. cors.eu.org
    if (!kfIsProxyCooledDown('ceu')) {
        fastTasks.push((async () => {
            const r = await raceFetch(`https://cors.eu.org/${targetUrl}`, {}, 4600);
            if (!r.ok) { kfTripProxyCooldown('ceu', r.status); throw new Error('ceu'); }
            const txt = await r.text();
            if (!isValidBody(txt)) throw new Error('ceu invalid');
            return txt;
        })());
    }

    // Per MangaWorldAdult (.org) avvia Jina-browser Headless con 350ms di scarto (supera challenge Cloudflare/age-gate)
    if (/mangaworldadult/i.test(targetUrl)) {
        fastTasks.push((async () => {
            await new Promise(r => setTimeout(r, 350));
            const headers = { 'Accept': 'text/plain', 'X-Engine': 'browser', 'X-No-Cache': 'true' };
            if (preferRawHtml) headers['X-Return-Format'] = 'html';
            const r = await raceFetch(`https://r.jina.ai/${targetUrl}`, { headers }, 12000);
            if (!r.ok) throw new Error('jb-html');
            const txt = await r.text();
            if (!isValidBody(txt)) throw new Error('jb-html invalid');
            return txt;
        })());
        fastTasks.push((async () => {
            await new Promise(r => setTimeout(r, 400));
            const headers = { 'Accept': 'text/plain', 'X-Engine': 'browser', 'X-No-Cache': 'true' };
            const r = await raceFetch(`https://r.jina.ai/${targetUrl}`, { headers }, 12000);
            if (!r.ok) throw new Error('jb-md');
            const txt = await r.text();
            if (!isValidBody(txt)) throw new Error('jb-md invalid');
            return txt;
        })());
    }

    let winnerTxt = '';
    try {
        winnerTxt = await Promise.any(fastTasks);
        abortRemaining();
    } catch (_) {
        abortRemaining();
        if (useHeadless && !/mangaworldadult/i.test(targetUrl)) {
            try {
                winnerTxt = await Promise.any([
                    (async () => {
                        const h = { 'Accept': 'text/plain', 'X-Engine': 'browser', 'X-No-Cache': 'true' };
                        if (preferRawHtml) h['X-Return-Format'] = 'html';
                        const r = await raceFetch(`https://r.jina.ai/${targetUrl}`, { headers: h }, 11000);
                        if (!r.ok) throw new Error('jb1');
                        const txt = await r.text();
                        if (!isValidBody(txt)) throw new Error('jb1 invalid');
                        return txt;
                    })(),
                    (async () => {
                        const h = { 'Accept': 'text/plain', 'X-Engine': 'browser', 'X-No-Cache': 'true' };
                        const r = await raceFetch(`https://r.jina.ai/${targetUrl}`, { headers: h }, 11000);
                        if (!r.ok) throw new Error('jb2');
                        const txt = await r.text();
                        if (!isValidBody(txt)) throw new Error('jb2 invalid');
                        return txt;
                    })()
                ]);
                abortRemaining();
            } catch (__) {
                abortRemaining();
            }
        }
    }

    if (!winnerTxt) {
        const reason = sawChallenge ? 'blocked' : 'network';
        kfNoteScrapeFail(targetUrl, reason);
        const err = new Error('scrape ' + reason);
        err.kfReason = reason;
        throw err;
    }

    if (/mangaworld/i.test(targetUrl)) {
        maybeAutoLearnDomainFromResponse(winnerTxt, false, true);
    }
    return winnerTxt;
}

// =========================================================================
// 4. AUTO-GUARIGIONE COPERTINE & CATENA 4-STADI IMMAGINI SCAN `<img>`
// =========================================================================
function getDomainShortSuffix(domUrl) {
    try {
        const host = new URL(domUrl || 'https://www.mangaworld.me').hostname;
        const parts = host.split('.');
        return '.' + (parts[parts.length - 1] || 'me');
    } catch (_) {
        return '.me';
    }
}

// Ripulisce qualsiasi ancora (#p2, #p1, #1), query (?style=pages) e barra finale prima di ?style=list
function stripMangaReadAnchors(rawUrl) {
    if (!rawUrl) return '';
    return String(rawUrl)
        .trim()
        .replace(/#.*$/, '')
        .replace(/\?.*$/, '')
        .replace(/\/+$/, '')
        .replace(/(\/read\/[a-zA-Z0-9]+)\/\d+$/i, '$1')
        .replace(/\/+$/, '');
}

function normalizeUrlToActiveDomain(rawUrl) {
    const activeDom = state.activeDomain || 'https://www.mangaworld.me';
    if (!rawUrl) return activeDom;
    let s = String(rawUrl).trim();
    if (/cdn\.mangaworld/i.test(s) || /mangaworldadult/i.test(s)) return s;
    try {
        const u = new URL(s);
        if (u.hostname.toLowerCase().includes('mangaworld')) {
            const activeHost = new URL(activeDom).hostname;
            u.protocol = 'https:';
            u.hostname = activeHost;
            return u.toString();
        }
        return s;
    } catch (_) {
        return s.replace(/https?:\/\/(?:www\.)?mangaworld\.[a-z]{2,6}/i, activeDom);
    }
}

// Auto-apprendimento domini futuri per ENTRAMBI: MangaWorld classico E MangaWorldAdult!
// Legge redirect HTTP 301/302 (x-kf-final-url dal Worker), Jina "URL Source:", canonical/og:url o qualsiasi link incollato dall'utente.
function propagateActiveAdultDomainToState(newAdultDom, silent = false) {
    if (!newAdultDom || !newAdultDom.includes('mangaworldadult')) return;
    state.activeAdultDomain = newAdultDom;
    if (!MW_ADULT_DOMAINS.includes(newAdultDom)) MW_ADULT_DOMAINS.unshift(newAdultDom);
    if (!Array.isArray(state.learnedAdultDomains)) state.learnedAdultDomains = [];
    if (!state.learnedAdultDomains.includes(newAdultDom)) state.learnedAdultDomains.push(newAdultDom);
    Object.values(state.library || {}).forEach(item => {
        if (item.mangaPageUrl && item.mangaPageUrl.includes('mangaworldadult') && !/cdn\./i.test(item.mangaPageUrl)) {
            item.mangaPageUrl = item.mangaPageUrl.replace(/^https?:\/\/(?:www\.)?mangaworldadult\.[a-z]{2,6}/i, newAdultDom);
        }
    });
    Object.values(state.resolvedSlugs || {}).forEach(cache => {
        if (cache && cache.mwPageUrl && cache.mwPageUrl.includes('mangaworldadult')) {
            cache.mwPageUrl = cache.mwPageUrl.replace(/^https?:\/\/(?:www\.)?mangaworldadult\.[a-z]{2,6}/i, newAdultDom);
        }
    });
    const mwaSrc = ALL_SOURCES_CATALOG.find(s => s.id === 'mangaworldadult');
    if (mwaSrc) {
        mwaSrc.domain = newAdultDom.replace(/^https?:\/\//, '');
        mwaSrc.searchUrl = `${newAdultDom}/archive?keyword={q}`;
    }
    saveState();
    if (!silent) showToast('Nuovo Dominio Adult Imparato! 🔞', `KomaFlow ora usa ${newAdultDom.replace('https://', '')}`);
}

function maybeAutoLearnDomainFromResponse(textOrUrl, isExplicitUserLink = false, silentRedirect = false) {
    if (!textOrUrl) return null;
    const sample = isExplicitUserLink ? String(textOrUrl) : String(textOrUrl).slice(0, 2600);

    // 1. Controlla se è un nuovo dominio di MangaWorldAdult (es. mangaworldadult.org -> .io / .me / .to / .cc)
    const adultMatch = isExplicitUserLink
        ? sample.match(/https?:\/\/(?:www\.)?mangaworldadult\.([a-z]{2,6})(?=\/|$)/i)
        : sample.match(/(?:URL Source:|og:url["']\s*content=["']|rel=["']canonical["']\s*href=["'])\s*https?:\/\/(?:www\.)?mangaworldadult\.([a-z]{2,6})/i);
    if (adultMatch && adultMatch[1]) {
        const aTld = adultMatch[1].toLowerCase();
        if (!['jpg', 'png', 'gif', 'css', 'com'].includes(aTld)) {
            const candAdult = `https://www.mangaworldadult.${aTld}`;
            if (state.activeAdultDomain !== candAdult) {
                propagateActiveAdultDomainToState(candAdult, silentRedirect);
            }
            return candAdult;
        }
    }

    // 2. Controlla se è un nuovo dominio di MangaWorld classico
    const match = isExplicitUserLink
        ? sample.match(/https?:\/\/(?:www\.)?mangaworld\.([a-z]{2,6})(?=\/|$)/i)
        : sample.match(/(?:URL Source:|og:url["']\s*content=["']|rel=["']canonical["']\s*href=["'])\s*https?:\/\/(?:www\.)?mangaworld\.([a-z]{2,6})/i);
    if (!match || !match[1]) return null;
    const tld = match[1].toLowerCase();
    if (['jpg', 'png', 'gif', 'css', 'net', 'com'].includes(tld) && !isExplicitUserLink) return null;

    const candidateDom = `https://www.mangaworld.${tld}`;
    if (!MW_DOMAINS.includes(candidateDom)) {
        MW_DOMAINS.unshift(candidateDom);
        if (!Array.isArray(state.learnedDomains)) state.learnedDomains = [];
        if (!state.learnedDomains.includes(candidateDom)) state.learnedDomains.push(candidateDom);
    }
    if (state.activeDomain !== candidateDom) {
        propagateActiveDomainToState(candidateDom);
        if (!silentRedirect) showToast('Nuovo Dominio Memorizzato!', `KomaFlow ora usa www.mangaworld.${tld}`);
    }
    return candidateDom;
}

// Radar Autonomo Anti-Oscuramento (v13.0): se un giorno tutti i domini salvati venissero spenti senza redirect,
// KomaFlow interroga gli indici pubblici aggiornati dalla community (Keiyoushi/Mangayomi GitHub) + scansiona 14 TLD candidati!
const kfTldDiscoveryCooldown = { classic: 0, adult: 0 };
async function autoDiscoverFutureMangaWorldDomain(isAdult = false) {
    const key = isAdult ? 'adult' : 'classic';
    if (Date.now() - kfTldDiscoveryCooldown[key] < 120000) return isAdult ? state.activeAdultDomain : state.activeDomain;
    kfTldDiscoveryCooldown[key] = Date.now();

    // Fase A: Controlla i 2 registri JSON ufficiali su GitHub (Keiyoushi & Mangayomi) dove la community italiana aggiorna il baseUrl entro poche ore da ogni cambio dominio!
    const registryUrls = [
        'https://raw.githubusercontent.com/keiyoushi/extensions/repo/index.min.json',
        'https://kodjodevf.github.io/mangayomi-extensions/index.json'
    ];
    for (const regU of registryUrls) {
        try {
            const r = await timedFetch(regU, { cache: 'no-store' }, 4500);
            if (!r.ok) continue;
            const txt = await r.text();
            const rx = isAdult
                ? /https?:\/\/(?:www\.)?mangaworldadult\.([a-z]{2,6})/gi
                : /https?:\/\/(?:www\.)?mangaworld\.([a-z]{2,6})/gi;
            let m;
            while ((m = rx.exec(txt)) !== null) {
                const tld = m[1].toLowerCase();
                if (['com', 'jpg', 'png'].includes(tld)) continue;
                const foundDom = isAdult ? `https://www.mangaworldadult.${tld}` : `https://www.mangaworld.${tld}`;
                const cur = isAdult ? state.activeAdultDomain : state.activeDomain;
                if (foundDom !== cur) {
                    if (isAdult) propagateActiveAdultDomainToState(foundDom, false);
                    else propagateActiveDomainToState(foundDom);
                    return foundDom;
                }
            }
        } catch (_) {}
    }

    // Fase B: Scansione parallela sui suffissi TLD storicamente usati da MangaWorld in caso di migrazione improvvisa
    const tldPool = isAdult
        ? ['org', 'net', 'me', 'io', 'to', 'cc', 'nz', 'ac', 'bz', 'so', 'gg']
        : ['me', 'nz', 'ac', 'bz', 'so', 'cc', 'mx', 'org', 'io', 'to', 'gg', 'tv'];
    const baseName = isAdult ? 'mangaworldadult' : 'mangaworld';
    const curDom = isAdult ? state.activeAdultDomain : state.activeDomain;
    const probeSlug = isAdult ? '/archive?keyword=the' : '/archive?keyword=one+piece';

    try {
        const discovered = await Promise.any(
            tldPool.map(t => `https://www.${baseName}.${t}`).filter(d => d !== curDom).slice(0, 6).map(async (cand, idx) => {
                if (idx > 1) await new Promise(r => setTimeout(r, idx * 180));
                const raw = await scrapePageRace(`${cand}${probeSlug}`, true, /\/manga\/\d+\/[a-z0-9-]+/i, false);
                if (!raw) throw new Error('empty');
                return cand;
            })
        );
        if (discovered) {
            if (isAdult) propagateActiveAdultDomainToState(discovered, false);
            else propagateActiveDomainToState(discovered);
            return discovered;
        }
    } catch (_) {}
    return curDom;
}

function healMangaWorldUrl(url, preserveWorkingHost = false) {
    if (!url) return '';
    let u = String(url).trim();
    u = u.replace(/https?:\/\/mangakatana\.comhttps?:\/\/mangakatana\.com/gi, 'https://mangakatana.com');
    // Ripara eventuali URL CDN alterati in precedenza (es. cdn.www.mangaworldadult.org -> cdn.mangaworldadult.net)
    u = u.replace(/cdn\.www\.mangaworldadult\.(?:org|net|com)/gi, 'cdn.mangaworldadult.net');
    u = u.replace(/cdn\.mangaworld\.(cc|io|in|so|bz|ac)/gi, 'cdn.mangaworld.mx');
    // Migra SOLO l'host web www.mangaworldadult.(com|net) -> www.mangaworldadult.org SENZA MAI toccare cdn.mangaworldadult.*!
    const actAdultHost = (state.activeAdultDomain || 'https://www.mangaworldadult.org').replace(/^https?:\/\//i, '');
    u = u.replace(/(^|\/)\/(?:www\.)?mangaworldadult\.(?:com|net)(?=\/|$)/gi, '$1/' + actAdultHost);
    if (!preserveWorkingHost && !/cdn\.mangaworld/i.test(u) && !/mangaworldadult/i.test(u) && /mangaworld\.[a-z]{2,6}/i.test(u)) {
        u = normalizeUrlToActiveDomain(u);
    }
    if (u.includes('mangaeden.com')) return '';
    return u;
}

function buildMangaReadUrl(mangaObj, chapterNum, chapterHash = '') {
    const isAdult = Boolean(mangaObj?.is18 || mangaObj?.source === 'MangaWorldAdult');
    const host = isAdult ? (state.activeAdultDomain || 'https://www.mangaworldadult.org') : (state.activeDomain || 'https://www.mangaworld.me');
    const rawSlug = (mangaObj?.urlName || mangaObj?.slug || '').replace(/^\/+/, '');
    const fallbackBase = rawSlug ? `${host}/manga/${rawSlug}` : `${host}/archive?keyword=${encodeURIComponent(mangaObj?.name || '')}`;
    const base = isAdult
        ? (mangaObj?.mangaPageUrl || fallbackBase)
        : normalizeUrlToActiveDomain(mangaObj?.mangaPageUrl || mangaObj?.url || fallbackBase);
    const cleanBase = stripMangaReadAnchors(base).replace(/\/read\/[a-z0-9]+.*$/i, '');
    const savedHash = chapterHash || state.chapterHashes?.[`${mangaObj?.key}_${chapterNum}`] || '';
    if (savedHash) {
        return `${cleanBase}/read/${savedHash}`;
    }
    return `${cleanBase}?chapter=${encodeURIComponent(chapterNum)}`;
}

function propagateActiveDomainToState(newDomain) {
    if (!newDomain) return;
    state.activeDomain = newDomain;
    if (!MW_DOMAINS.includes(newDomain)) MW_DOMAINS.unshift(newDomain);
    Object.values(state.library || {}).forEach(item => {
        if (item.mangaPageUrl && item.mangaPageUrl.includes('mangaworld') && !item.mangaPageUrl.includes('mangaworldadult')) {
            item.mangaPageUrl = normalizeUrlToActiveDomain(item.mangaPageUrl);
        }
    });
    Object.values(state.resolvedSlugs || {}).forEach(cache => {
        if (cache && cache.mwPageUrl && !cache.mwPageUrl.includes('mangaworldadult')) {
            cache.mwPageUrl = normalizeUrlToActiveDomain(cache.mwPageUrl);
        }
    });
    const mwSrc = ALL_SOURCES_CATALOG.find(s => s.id === 'mangaworld');
    if (mwSrc) {
        mwSrc.domain = newDomain.replace(/^https?:\/\//, '');
        mwSrc.searchUrl = `${newDomain}/archive?keyword={q}`;
    }
    saveState();
    renderDomainMirrorsUI();
}

function toggleHeaderDomainMenu(ev) {
    if (ev) ev.stopPropagation();
    const pop = document.getElementById('headerDomainPopover');
    renderDomainMirrorsUI();
    pop.classList.toggle('hidden');
}

function setManualActiveDomain(domain) {
    if (!domain) return;
    propagateActiveDomainToState(domain);
    showToast('Mirror Attivo Aggiornato', `Connesso a ${domain.replace('https://', '')}`);
    renderLibrary();
    if (state.activeTab === 'sources') renderSources();
}

function renderDomainMirrorsUI() {
    const suffix = getDomainShortSuffix(state.activeDomain);
    const topBadge = document.getElementById('headerDomainShortBadge');
    if (topBadge) topBadge.textContent = `🌐 ${suffix} ⚡`;
    const popLabel = document.getElementById('popCurrentDomainLabel');
    if (popLabel) popLabel.textContent = (state.activeDomain || 'https://www.mangaworld.me').replace(/^https?:\/\//, '');

    const pillsHtml = MW_DOMAINS.map(dom => {
        const active = state.activeDomain === dom;
        const short = dom.replace('https://www.', '');
        return `<button onclick="setManualActiveDomain('${dom}')" class="px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${active ? 'bg-emerald-500 text-zinc-950 font-extrabold shadow' : 'bg-oled border border-zinc-800 text-zinc-300 hover:border-emerald-400'}">${active ? '● ' : ''}${short}</button>`;
    }).join('');

    const hBox = document.getElementById('headerMirrorPills');
    if (hBox) hBox.innerHTML = pillsHtml;
    const sBox = document.getElementById('sourcesMirrorBar');
    if (sBox) sBox.innerHTML = `<span class="text-[11px] font-bold text-zinc-400 mr-1">Mirror MangaWorld:</span>` + pillsHtml;
}

async function autoDetectActiveDomain(manualTrigger = false) {
    if (manualTrigger) showToast('Gara Parallela Mirror ⚡', 'Ping simultaneo su tutti i mirror MangaWorld...');
    const candidates = [...new Set([state.activeDomain || 'https://www.mangaworld.me', ...MW_DOMAINS])];

    try {
        const winner = await Promise.any(candidates.map(async (domain) => {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 2800);
            const t0 = performance.now();
            try {
                // Leggero vantaggio di 35ms a mangaworld.me se entrambi rispondono istantaneamente
                if (domain !== 'https://www.mangaworld.me') {
                    await new Promise(r => setTimeout(r, 35));
                }
                await fetch(`${domain}/robots.txt?_t=${Date.now()}`, { mode: 'no-cors', cache: 'no-store', signal: controller.signal });
                clearTimeout(timer);
                return { domain, ms: Math.max(12, Math.round(performance.now() - t0)) };
            } catch (e) {
                clearTimeout(timer);
                throw e;
            }
        }));

        const changed = state.activeDomain !== winner.domain;
        state.lastDomainPingMs = winner.ms;
        state.lastDomainCheckTs = Date.now();
        propagateActiveDomainToState(winner.domain);
        if (changed || manualTrigger) {
            showToast('Mirror Più Veloce Agganciato ⚡', `${winner.domain.replace('https://', '')} (${winner.ms} ms)`);
            renderLibrary();
            if (state.activeTab === 'sources') renderSources();
        }
        return winner.domain;
    } catch (_) {
        renderDomainMirrorsUI();
        return state.activeDomain;
    }
}

// Apre istantaneamente un link capitolo incollato (es. https://www.mangaworld.me/manga/1708/one-piece/read/67ab...#p2 o WeebCentral)
async function openDirectChapterUrlFromInput(inputId) {
    const el = document.getElementById(inputId);
    if (!el) return;
    const rawInput = (el.value || '').trim();
    if (!rawInput || !rawInput.startsWith('http')) {
        showToast('Link non valido', 'Incolla un URL completo che inizia con https://');
        return;
    }

    // 1. Impara subito eventuale nuovo suffisso sia per MangaWorld sia per MangaWorldAdult!
    if (/mangaworld(?:adult)?\.[a-z]{2,6}/i.test(rawInput) && !/cdn\.mangaworld/i.test(rawInput)) {
        maybeAutoLearnDomainFromResponse(rawInput, true);
    }

    // 2. Ripulisce ancore come #p2, #p1 e parametri superflui
    const cleanUrl = stripMangaReadAnchors(rawInput);

    // 3. Determina il manga di riferimento SENZA MAI ereditare latestNum di un altro manga aperto prima!
    let targetManga = activeDetailManga || readerState.manga;
    const isAdultLink = /mangaworldadult/i.test(cleanUrl);
    const mwSlugMatch = cleanUrl.match(/\/manga\/(\d+\/[a-z0-9-]+)/i);
    if (mwSlugMatch) {
        const slug = mwSlugMatch[1];
        const foundInLib = Object.values(state.library).find(it => (it.urlName || '').toLowerCase() === slug.toLowerCase());
        if (foundInLib) {
            targetManga = foundInLib;
            if (isAdultLink) { targetManga.is18 = true; targetManga.source = 'MangaWorldAdult'; }
        } else {
            const curSlug = (targetManga?.urlName || '').toLowerCase();
            if (!targetManga || (curSlug && curSlug !== slug.toLowerCase())) {
                // È un manga DIVERSO da quello aperto prima: azzera completamente i vecchi bucket per evitare capitoli fantasma!
                chapterBucketsByNum = new Map();
                unifiedChaptersList = [];
                const prettyTitle = slug.split('/')[1].replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
                targetManga = normalizeBentoEntry({
                    name: prettyTitle,
                    urlName: slug,
                    source: isAdultLink ? 'MangaWorldAdult' : 'MangaWorld',
                    is18: isAdultLink,
                    latestChapter: '1',
                    isPlaceholderCount: true
                });
            }
        }
    }
    if (!targetManga) {
        targetManga = normalizeBentoEntry({ name: 'Capitolo Diretto', source: 'Direct Link' });
    }
    if (isAdultLink && !state.showNsfw) {
        state.showNsfw = true;
    }
    // Ripara eventuale titolo troncato nello slug (es. "Hypnotist Security Guar" -> "Hypnotist Security Guard") e salvalo subito in libreria!
    if (targetManga.name) {
        const repaired = getSearchVariants(targetManga.name)[0];
        if (repaired && repaired.length > targetManga.name.length) {
            targetManga.name = repaired;
        }
    }
    if (!state.incognitoMode && targetManga.key && !state.library[targetManga.key]) {
        targetManga.status = 'reading';
        targetManga.isReading = true;
        state.library[targetManga.key] = targetManga;
        saveState();
    }
    activeDetailManga = targetManga;

    // 4. Determina numero capitolo e variante motore
    let chapNum = readerState.chapNum || (targetManga.lastReadNum > 0 ? targetManga.lastReadNum + 1 : 1);
    const chMatchUrl = cleanUrl.match(/(?:chapter-|\/c)(\d+(?:\.\d+)?)/i);
    if (chMatchUrl) chapNum = parseFloat(chMatchUrl[1]);

    let customVariant = null;
    const mwReadHashMatch = cleanUrl.match(/\/read\/([a-zA-Z0-9]+)/i);
    const wcChapMatch = cleanUrl.match(/weebcentral\.com\/chapters\/([A-Z0-9]+)/i);

    if (mwReadHashMatch) {
        const rHash = mwReadHashMatch[1];
        state.chapterHashes[`${targetManga.key}_${chapNum}`] = rHash;
        saveState();
        customVariant = {
            uid: `mw_pasted_${rHash}`,
            chapNum: Number(chapNum),
            chapterHash: rHash,
            title: `Capitolo ${chapNum}`,
            lang: 'it',
            engine: 'mangaworld',
            engineLabel: isAdultLink ? '🇮🇹 MangaWorldAdult (.org)' : `🇮🇹 MangaWorld (${getDomainShortSuffix(state.activeDomain)})`,
            readUrl: isAdultLink ? healMangaWorldUrl(cleanUrl) : normalizeUrlToActiveDomain(cleanUrl)
        };
    } else if (wcChapMatch) {
        customVariant = {
            uid: `wc_pasted_${wcChapMatch[1]}`,
            chapNum: Number(chapNum),
            title: `Capitolo ${chapNum}`,
            lang: 'en',
            engine: 'weebcentral',
            engineLabel: '🇬🇧 WeebCentral HD',
            wcChapterId: wcChapMatch[1],
            readUrl: cleanUrl
        };
    } else if (cleanUrl.includes('mangakatana.com')) {
        customVariant = {
            uid: `mk_pasted_${Date.now()}`,
            chapNum: Number(chapNum),
            title: `Capitolo ${chapNum}`,
            lang: 'en',
            engine: 'mangakatana',
            engineLabel: '🇬🇧 MangaKatana',
            readUrl: cleanUrl
        };
    } else {
        customVariant = {
            uid: `nato_pasted_${Date.now()}`,
            chapNum: Number(chapNum),
            title: `Capitolo ${chapNum}`,
            lang: 'en',
            engine: 'natomanga',
            engineLabel: '⚡ Link Diretto Scan',
            readUrl: cleanUrl
        };
    }

    const keyNum = Number(Number(chapNum).toFixed(2));
    if (!chapterBucketsByNum.has(keyNum)) chapterBucketsByNum.set(keyNum, []);
    chapterBucketsByNum.get(keyNum).unshift(customVariant);
    rebuildUnifiedChaptersList();

    el.value = '';
    document.getElementById('headerDomainPopover')?.classList.add('hidden');
    openUniversalReaderForChapter(chapNum, customVariant.uid);
}

function wrapCoverWithWsrv(rawUrl) {
    const healed = healMangaWorldUrl(rawUrl);
    if (!healed) return '';
    if (healed.includes('anilist.co') || healed.includes('uploads.mangadex.org') || healed.includes('wsrv.nl') || healed.startsWith('data:')) return healed;
    return `https://wsrv.nl/?url=${encodeURIComponent(healed)}&w=420&output=webp&q=90&n=-1`;
}

function buildCleanInitialCard(title) {
    const safe = (title || 'Manga').slice(0, 22).replace(/[<>&"']/g, '');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="600" viewBox="0 0 400 600">
        <rect width="400" height="600" fill="#12121a"/>
        <rect x="20" y="20" width="360" height="560" rx="22" fill="none" stroke="#7c3aed" stroke-opacity="0.4" stroke-width="3"/>
        <text x="200" y="295" text-anchor="middle" fill="#f4f4f5" font-family="sans-serif" font-weight="bold" font-size="19">${safe}</text>
        <text x="200" y="325" text-anchor="middle" fill="#10b981" font-family="sans-serif" font-size="12">KomaFlow</text>
    </svg>`;
    return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
}

// Auto-healer Copertine: wsrv.nl -> MangaDex Cover -> AniList HD Cover
window.handleCoverImgError = async function(imgEl, encodedTitle, libKey) {
    const title = decodeURIComponent(encodedTitle || '');
    const step = parseInt(imgEl.getAttribute('data-step') || '0', 10);

    if (step === 0 && title) {
        imgEl.setAttribute('data-step', '1');
        if ('caches' in window && imgEl.src && imgEl.src.startsWith('http')) {
            try {
                const c = await caches.open(COVER_CACHE_NAME);
                const cachedResp = await c.match(imgEl.src);
                if (cachedResp) {
                    const b = await cachedResp.blob();
                    imgEl.src = URL.createObjectURL(b);
                    return;
                }
            } catch (_) {}
        }
        if (state.coverCache[title]) {
            imgEl.src = state.coverCache[title];
            return;
        }
        imgEl.src = buildCleanInitialCard(title);
        const cleanSearch = title.replace(/卍/g, ' ').trim();

        // 1. Prova AniList HD
        try {
            const res = await timedFetch('https://graphql.anilist.co', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    query: `query($s:String){Media(type:MANGA,search:$s){coverImage{extraLarge large}}}`,
                    variables: { s: cleanSearch }
                })
            }, 4800);
            const d = await res.json();
            const foundCover = d?.data?.Media?.coverImage?.extraLarge || d?.data?.Media?.coverImage?.large;
            if (foundCover) {
                state.coverCache[title] = foundCover;
                imgEl.src = foundCover;
                if (libKey && state.library[libKey]) {
                    state.library[libKey].coverUrl = foundCover;
                    saveState();
                }
                return;
            }
        } catch (_) {}

        // 2. Fallback Copertina Ufficiale MangaDex (inclusi 18+)
        try {
            const md = await fetchJsonUniversal(`https://api.mangadex.org/manga?title=${encodeURIComponent(cleanSearch)}&limit=1&includes[]=cover_art&${ALL_MD_RATINGS}`, 5000);
            const item = md?.data?.[0];
            const covRel = (item?.relationships || []).find(r => r.type === 'cover_art');
            if (item && covRel?.attributes?.fileName) {
                const mdCov = `https://wsrv.nl/?url=${encodeURIComponent(`https://uploads.mangadex.org/covers/${item.id}/${covRel.attributes.fileName}.512.jpg`)}&output=webp`;
                state.coverCache[title] = mdCov;
                imgEl.src = mdCov;
                if (libKey && state.library[libKey]) {
                    state.library[libKey].coverUrl = mdCov;
                    saveState();
                }
            }
        } catch (_) {}
    } else {
        imgEl.onerror = null;
        imgEl.src = buildCleanInitialCard(title);
    }
};

// Catena 4-Stadi Auto-Guarigione per OGNI tavola `<img>` nel Lettore OLED
// Mappa densità dialoghi per tavola (1.0 = normale, 0.55 = densa di balloon -> rallenta Auto-Scroll Adattivo; 1.35 = azione pura -> accelera!)
const pageDialogueFactorMap = new Map();

function analyzeAndMaybeAutoCropImg(imgEl) {
    if (!imgEl || !imgEl.naturalWidth || !imgEl.naturalHeight) return;
    const pgNum = parseInt(imgEl.getAttribute('data-pg') || '0', 10);

    try {
        // Campionamento super-veloce (96x136px) per rilevare sia i margini vuoti sia la densità di testo/balloon!
        const sw = 96;
        const sh = Math.max(64, Math.min(220, Math.round((imgEl.naturalHeight / imgEl.naturalWidth) * sw)));
        const c = document.createElement('canvas');
        c.width = sw;
        c.height = sh;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(imgEl, 0, 0, sw, sh);
        const data = ctx.getImageData(0, 0, sw, sh).data;

        // 1. Stima densità dialoghi: nei manga/manhwa i balloon sono aree bianche ad alta transizione nera (lettering)
        let textTransitions = 0;
        for (let y = 4; y < sh - 4; y += 2) {
            let rowFlips = 0;
            let prevBright = data[(y * sw) * 4] > 205;
            for (let x = 4; x < sw - 4; x++) {
                const idx = (y * sw + x) * 4;
                const lum = (data[idx] + data[idx + 1] + data[idx + 2]) / 3;
                const isBright = lum > 205;
                if (isBright !== prevBright) {
                    rowFlips++;
                    prevBright = isBright;
                }
            }
            if (rowFlips >= 10) textTransitions += rowFlips;
        }
        const normDensity = textTransitions / sh;
        if (pgNum > 0) {
            // Più transizioni testo ci sono, più l'Auto-Scroll Adattivo rallenta dolcemente per darti tempo di leggere!
            const factor = normDensity > 8.5 ? 0.54 : (normDensity > 5.0 ? 0.76 : (normDensity < 2.2 ? 1.38 : 1.05));
            pageDialogueFactorMap.set(pgNum, factor);
        }

        // 2. Smart Auto-Crop Margin Trim (se attivo e non ancora ritagliata)
        if (state.smartAutoCrop && !imgEl.getAttribute('data-cropped')) {
            // Rileva colore bordo esterno (bianco >240 o nero <15)
            const cornerIdx = 0;
            const cornerLum = (data[cornerIdx] + data[cornerIdx + 1] + data[cornerIdx + 2]) / 3;
            const isWhiteBorder = cornerLum > 236;
            const isDarkBorder = cornerLum < 16;

            if (isWhiteBorder || isDarkBorder) {
                const isMarginPixel = (x, y) => {
                    const k = (y * sw + x) * 4;
                    const l = (data[k] + data[k + 1] + data[k + 2]) / 3;
                    return isWhiteBorder ? l > 238 : l < 15;
                };

                let left = 0, right = sw - 1, top = 0, bottom = sh - 1;
                const maxSideTrim = Math.floor(sw * 0.18);
                const maxVertTrim = Math.floor(sh * 0.14);

                while (left < maxSideTrim) {
                    let uniform = 0;
                    for (let y = 2; y < sh - 2; y++) if (isMarginPixel(left, y)) uniform++;
                    if (uniform / (sh - 4) < 0.96) break;
                    left++;
                }
                while (sw - 1 - right < maxSideTrim) {
                    let uniform = 0;
                    for (let y = 2; y < sh - 2; y++) if (isMarginPixel(right, y)) uniform++;
                    if (uniform / (sh - 4) < 0.96) break;
                    right--;
                }
                while (top < maxVertTrim) {
                    let uniform = 0;
                    for (let x = 2; x < sw - 2; x++) if (isMarginPixel(x, top)) uniform++;
                    if (uniform / (sw - 4) < 0.97) break;
                    top++;
                }
                while (sh - 1 - bottom < maxVertTrim) {
                    let uniform = 0;
                    for (let x = 2; x < sw - 2; x++) if (isMarginPixel(x, bottom)) uniform++;
                    if (uniform / (sw - 4) < 0.97) break;
                    bottom--;
                }

                // Applica il ritaglio solo se recupera almeno il 3.5% di spazio utile!
                const horizSaved = (left + (sw - 1 - right)) / sw;
                const vertSaved = (top + (sh - 1 - bottom)) / sh;
                if ((horizSaved > 0.035 || vertSaved > 0.035) && right - left > sw * 0.55 && bottom - top > sh * 0.55) {
                    const scaleX = imgEl.naturalWidth / sw;
                    const scaleY = imgEl.naturalHeight / sh;
                    const sx = Math.max(0, Math.floor((left - 1) * scaleX));
                    const sy = Math.max(0, Math.floor((top - 1) * scaleY));
                    const sWidth = Math.min(imgEl.naturalWidth - sx, Math.ceil((right - left + 2) * scaleX));
                    const sHeight = Math.min(imgEl.naturalHeight - sy, Math.ceil((bottom - top + 2) * scaleY));

                    const fullC = document.createElement('canvas');
                    fullC.width = sWidth;
                    fullC.height = sHeight;
                    fullC.getContext('2d').drawImage(imgEl, sx, sy, sWidth, sHeight, 0, 0, sWidth, sHeight);
                    fullC.toBlob((blob) => {
                        if (blob) {
                            const croppedUrl = URL.createObjectURL(blob);
                            activeOfflineObjectUrls.push(croppedUrl);
                            imgEl.setAttribute('data-cropped', '1');
                            imgEl.setAttribute('data-orig-display', imgEl.src);
                            imgEl.src = croppedUrl;
                        }
                    }, 'image/webp', 0.93);
                } else {
                    imgEl.setAttribute('data-cropped', 'skip');
                }
            }
        }
    } catch (_) {
        // Canvas tainted solo se un mirror remoto non manda Access-Control-Allow-Origin (wsrv.nl e blob offline invece lo mandano sempre!)
    }
}

window.onScanImgLoaded = function(imgEl) {
    if (!imgEl) return;
    const curSrc = imgEl.getAttribute('src') || '';
    // Ignora il segnaposto 1x1 trasparente della Virtualizzazione GPU RAM
    if (curSrc.startsWith('data:image/gif')) return;
    // Se l'immagine è appena tornata attiva dallo stato congelato, sblocca l'altezza fissa del contenitore senza ricontarla
    const wrap = imgEl.parentElement;
    if (wrap && wrap.style && wrap.style.minHeight) wrap.style.minHeight = '';
    if (imgEl.getAttribute('data-cropped') === '1') return;
    if (!imgEl.dataset.kfCounted) {
        imgEl.dataset.kfCounted = '1';
        readerState.loadedCount = (readerState.loadedCount || 0) + 1;
    }
    const tot = readerState.pages.length || 1;
    const done = Math.min(readerState.loadedCount, tot);
    const pct = Math.round((done / tot) * 100);
    const txtEl = document.getElementById('readerLoadProgressText');
    const barEl = document.getElementById('readerLoadedBar');
    if (txtEl) txtEl.textContent = `Tavole HD: ${done}/${tot} pronte`;
    if (barEl) barEl.style.width = `${pct}%`;

    if (imgEl) {
        const postProcess = () => {
            analyzeAndMaybeAutoCropImg(imgEl);
            if (state.autoStitchSpreads) runAutoStitchOnLoadedWebtoon();
        };
        if ('requestIdleCallback' in window) requestIdleCallback(postProcess, { timeout: 400 });
        else setTimeout(postProcess, 30);
    }
};

window.handleScanPageError = function(imgEl) {
    const rawUrl = imgEl.getAttribute('data-raw') || '';
    const fullHd = imgEl.getAttribute('data-fullhd') || rawUrl;
    const stage = parseInt(imgEl.getAttribute('data-stage') || '0', 10);
    const cleanNoProto = rawUrl.replace(/^https?:\/\//i, '');

    const cfImgProxy = rawUrl ? buildCfWorkerProxyUrl(rawUrl) : '';
    if (stage === 0 && rawUrl) {
        imgEl.setAttribute('data-stage', '1');
        const curSrc = imgEl.getAttribute('src') || '';
        imgEl.src = (cfImgProxy && curSrc !== cfImgProxy)
            ? cfImgProxy
            : `https://wsrv.nl/?url=${encodeURIComponent(rawUrl)}&output=webp&q=92&n=-1`;
    } else if (stage === 1 && rawUrl) {
        imgEl.setAttribute('data-stage', '2');
        imgEl.removeAttribute('crossorigin');
        imgEl.src = rawUrl;
    } else if (stage === 2 && cleanNoProto) {
        imgEl.setAttribute('data-stage', '3');
        imgEl.src = `https://images.weserv.nl/?url=${encodeURIComponent(cleanNoProto)}&n=-1`;
    } else if (stage === 3 && cleanNoProto) {
        imgEl.setAttribute('data-stage', '4');
        imgEl.src = `https://i0.wp.com/${cleanNoProto}`;
    } else if (stage === 4 && fullHd && fullHd !== rawUrl) {
        imgEl.setAttribute('data-stage', '5');
        imgEl.removeAttribute('crossorigin');
        imgEl.src = fullHd;
    }
};

// =========================================================================
// 5. NORMALIZZAZIONE DATI LIBRERIA E UTILITÀ TITOLI
// =========================================================================
function escapeRegExp(str) {
    return String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function extractCleanChapterNum(str, strictLabel = false) {
    if (str === null || str === undefined) return 0;
    const s = String(str).trim();
    if (!s || s === '0' || s === '00') return 0;
    // Match parola chiave esplicita (rimossa la 'c' singola che causava falsi positivi su parole casuali!)
    const m1 = s.match(/(?:\b(?:capitolo|cap\.?|ch\.?|chap\.?|chapter|episodio|episode|ep\.?)|#)\s*0*(\d+(?:\.\d+)?)/i);
    if (m1) return parseFloat(m1[1]);
    // Numero puro (es. "104" o "271.5")
    const mPure = s.match(/^0*(\d+(?:\.\d+)?)$/);
    if (mPure) return parseFloat(mPure[1]);
    if (strictLabel) return 0;
    const m2 = s.match(/(\d+(?:\.\d+)?)/);
    return m2 ? parseFloat(m2[1]) : 0;
}

function makeMangaKey(name) {
    return 'mb_' + String(name || '').toLowerCase().replace(/卍/g, ' ').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}

// Trova una serie già presente in libreria anche se aveva il titolo troncato da MangaWorld (es. "Guar" vs "Guard") o stesso urlName!
function findExistingLibraryItem(nameOrObj) {
    const lib = state.library || {};
    const name = typeof nameOrObj === 'string' ? nameOrObj : (nameOrObj?.name || '');
    const slug = typeof nameOrObj === 'object' ? (nameOrObj?.urlName || '') : '';
    const directKey = makeMangaKey(name);
    if (lib[directKey]) return lib[directKey];

    if (slug) {
        const bySlug = Object.values(lib).find(it => it.urlName && it.urlName.toLowerCase() === slug.toLowerCase());
        if (bySlug) return bySlug;
    }

    const variants = getSearchVariants(name).map(v => makeMangaKey(v));
    for (const vk of variants) {
        if (lib[vk]) return lib[vk];
    }

    for (const it of Object.values(lib)) {
        const itVars = getSearchVariants(it.name).map(v => makeMangaKey(v));
        if (itVars.includes(directKey) || variants.some(v => itVars.includes(v))) {
            return it;
        }
    }
    return null;
}

// Auto-Fusione & Recupero Progresso: unisce eventuali doppioni "Titolo Mozzato (Cap. 91)" + "Titolo Intero (Cap. 1)" preservando SEMPRE il capitolo più alto!
function mergeTruncatedDuplicateEntries() {
    const lib = state.library || {};
    const keys = Object.keys(lib);
    let changed = false;

    for (let i = 0; i < keys.length; i++) {
        const kA = keys[i];
        const itA = lib[kA];
        if (!itA) continue;

        const repairedName = getSearchVariants(itA.name)[0] || itA.name;
        const kCanonical = makeMangaKey(repairedName);

        if (kCanonical !== kA && lib[kCanonical]) {
            const itB = lib[kCanonical];
            const bestRead = Math.max(Number(itA.lastReadNum || 0), Number(itB.lastReadNum || 0));
            const bestPage = (Number(itA.lastReadNum || 0) >= Number(itB.lastReadNum || 0)) ? (itA.lastPage || 1) : (itB.lastPage || 1);
            const bestPageChap = (Number(itA.lastReadNum || 0) >= Number(itB.lastReadNum || 0)) ? (itA.lastPageChap || bestRead) : (itB.lastPageChap || bestRead);

            itB.name = repairedName;
            itB.lastReadNum = bestRead;
            itB.lastPage = bestPage;
            itB.lastPageChap = bestPageChap;
            itB.latestNum = Math.max(Number(itA.latestNum || 0), Number(itB.latestNum || 0), bestRead);
            itB.urlName = itA.urlName || itB.urlName || '';
            itB.mangaPageUrl = healMangaWorldUrl(itA.mangaPageUrl || itB.mangaPageUrl || '');
            itB.coverUrl = itB.coverUrl || itA.coverUrl || '';
            itB.is18 = Boolean(itA.is18 || itB.is18 || /mangaworldadult/i.test(itB.mangaPageUrl));
            if (itB.is18 && (!itB.source || itB.source === 'Multi-Source')) itB.source = 'MangaWorldAdult';
            itB.notes = [itB.notes, itA.notes].filter(Boolean).join('\n').trim();
            itB.tags = [...new Set([...(itB.tags || []), ...(itA.tags || [])])];
            if (itA.status === 'reading' || itB.status === 'reading') {
                itB.status = 'reading';
                itB.isReading = true;
            }

            Object.keys(state.chapterHashes || {}).forEach(hk => {
                if (hk.startsWith(kA + '_')) {
                    const suffix = hk.slice(kA.length + 1);
                    state.chapterHashes[`${kCanonical}_${suffix}`] = state.chapterHashes[hk];
                }
            });
            if (state.resolvedSlugs?.[kA] && !state.resolvedSlugs[kCanonical]) {
                state.resolvedSlugs[kCanonical] = state.resolvedSlugs[kA];
            }

            delete lib[kA];
            changed = true;
        } else if (repairedName.length > itA.name.length && !lib[kCanonical]) {
            itA.name = repairedName;
            changed = true;
        }
    }

    if (Array.isArray(state.recentHistory)) {
        const seenHist = new Set();
        state.recentHistory = state.recentHistory.map(h => {
            if (!lib[h.key]) {
                const match = findExistingLibraryItem(h.name);
                if (match) return { ...h, key: match.key, name: match.name, chapNum: Math.max(h.chapNum || 0, match.lastReadNum || 0) };
            } else {
                const it = lib[h.key];
                if ((it.lastReadNum || 0) > (h.chapNum || 0)) h.chapNum = it.lastReadNum;
            }
            return h;
        }).filter(h => {
            if (!lib[h.key] || seenHist.has(h.key)) return false;
            seenHist.add(h.key);
            return true;
        });
    }

    if (changed) saveState();
}

const TRUNCATED_WORD_FIXES = {
    "guar": "guard",
    "worl": "world",
    "leve": "level",
    "retu": "return",
    "mast": "master",
    "acad": "academy",
    "hunt": "hunter",
    "vill": "villain",
    "prin": "prince",
    "empe": "emperor",
    "dung": "dungeon",
    "revi": "revival",
    "secr": "secret",
    "hypn": "hypnotist",
    "knig": "knight",
    "scho": "school",
    "brot": "brother",
    "sist": "sister"
};

function getSearchVariants(name) {
    const base = String(name || '').replace(/卍/g, ' ').replace(/\s+/g, ' ').trim();
    const lower = base.toLowerCase();
    const variants = [];

    // Auto-riparazione titoli troncati a ~23 caratteri da MangaWorld (es. "Hypnotist Security Guar" -> "Hypnotist Security Guard")
    const words = base.split(' ');
    const lastW = (words[words.length - 1] || '').toLowerCase();
    if (TRUNCATED_WORD_FIXES[lastW]) {
        const fixed = [...words.slice(0, -1), words[words.length - 1][0] + TRUNCATED_WORD_FIXES[lastW].slice(1)].join(' ');
        variants.push(fixed);
    }
    variants.push(base);

    if (TITLE_ALIASES[lower]) {
        TITLE_ALIASES[lower].forEach(a => { if (!variants.includes(a)) variants.push(a); });
    }
    if (words.length >= 3 && base.length >= 22 && lastW.length <= 4) {
        const prefixQuery = words.slice(0, -1).join(' ');
        if (!variants.includes(prefixQuery)) variants.push(prefixQuery);
    }
    const noColon = base.split(':')[0].trim();
    if (noColon.length > 4 && !variants.includes(noColon)) variants.push(noColon);
    return variants;
}

// Verifica anti-falsi-positivi: controlla che lo slug trovato da un motore condivida davvero le parole chiave del manga cercato!
function doesSlugMatchMangaTitle(mangaName, candidateSlugOrUrl) {
    if (!mangaName || !candidateSlugOrUrl) return false;
    const stop = new Set(['the', 'a', 'an', 'of', 'in', 'to', 'and', 'wo', 'no', 'wa', 'ga', 'ni', 'manga', 'manhwa', 'webtoon', 'raw', 'free']);
    const primaryVariant = getSearchVariants(mangaName)[0];
    const cleanTarget = primaryVariant.toLowerCase().replace(/[^a-z0-9\s]/g, ' ');
    const tokens = cleanTarget.split(/\s+/).filter(w => w.length >= 3 && !stop.has(w));
    if (!tokens.length) return true;

    const cand = String(candidateSlugOrUrl).toLowerCase().replace(/^https?:\/\/[^/]+/i, '').replace(/[^a-z0-9]/g, '');
    const aliasList = TITLE_ALIASES[String(mangaName).toLowerCase().trim()] || [];
    for (const al of aliasList) {
        const alNorm = al.toLowerCase().replace(/[^a-z0-9]/g, '');
        if (alNorm.length >= 5 && (cand.includes(alNorm) || alNorm.includes(cand))) return true;
    }

    let hits = 0;
    for (const tk of tokens) {
        if (cand.includes(tk.slice(0, Math.min(tk.length, 5)))) hits++;
    }
    const needed = tokens.length <= 2 ? tokens.length : Math.ceil(tokens.length * 0.65);
    return hits >= needed;
}

function lookupVerifiedMdUuid(name) {
    const clean = String(name || '').toLowerCase().replace(/卍/g, ' ').replace(/\s+/g, ' ').trim();
    if (VERIFIED_MANGADEX_UUIDS[clean]) return VERIFIED_MANGADEX_UUIDS[clean];
    for (const [k, v] of Object.entries(VERIFIED_MANGADEX_UUIDS)) {
        if (clean === k) return v;
    }
    return null;
}

function normalizeBentoEntry(entry) {
    const m = entry.manga ? entry.manga : entry;
    const name = kfCleanStr(m.name || m.title || 'Manga').trim();
    const key = makeMangaKey(name);
    const source = m.source || entry.source || 'MangaWorld';
    const urlName = m.urlName || '';
    const rawCover = healMangaWorldUrl(m.coverUrl || entry.coverUrl || '');
    const coverUrl = state.coverCache?.[name] || rawCover;

    const activeMw = state.activeDomain || 'https://www.mangaworld.me';
    let mangaPageUrl = healMangaWorldUrl(m.mangaPageUrl || m.url || entry.mangaPageUrl || entry.url || '');
    if (!mangaPageUrl && urlName) {
        if (source === 'MangaWorldAdult') mangaPageUrl = `https://www.mangaworldadult.org/manga/${urlName.replace(/^\//, '')}`;
        else if (source === 'MangaWorld' && /^\d+\//.test(urlName)) mangaPageUrl = `${activeMw}/manga/${urlName}`;
        else if (source === 'MangaKatana') mangaPageUrl = `https://mangakatana.com/${urlName.replace(/^https?:\/\/mangakatana\.com\/?/, '')}`;
    }

    const lastReadRaw = entry.lastReadChapter ?? m.lastReadChapter ?? '0';
    const latestRaw = entry.latestChapter ?? m.latestChapter ?? m.lastChapter ?? '0';
    const lastReadNum = extractCleanChapterNum(lastReadRaw);
    const latestParsed = extractCleanChapterNum(latestRaw);
    const fallbackCount = latestParsed === 0 && lastReadNum === 0 ? Number(entry.stats?.chapterCount || entry.chapterCount || 0) : 0;
    const latestNum = Math.max(latestParsed, lastReadNum, fallbackCount);

    const isReading = Boolean(entry.isReading);
    const hasNewChapter = Boolean(entry.hasNewChapter) || (latestParsed > lastReadNum && lastReadNum > 0);
    const is18 = Boolean(m.is18 || entry.is18 || source === 'MangaWorldAdult');

    let status = entry.status || 'plan';
    if (!entry.status) {
        if (isReading || (lastReadNum > 0 && hasNewChapter)) status = 'reading';
        else if (lastReadNum > 0) status = 'completed';
        else status = 'plan';
    }

    return {
        key,
        name,
        urlName,
        coverUrl,
        mangaPageUrl,
        source,
        mdUuid: entry.mdUuid || lookupVerifiedMdUuid(name),
        isReading,
        hasNewChapter,
        lastReadNum,
        latestNum,
        status,
        is18,
        notes: entry.notes || m.notes || '',
        isPlaceholderCount: Boolean(entry.isPlaceholderCount),
        komgaBooks: entry.komgaBooks || null,
        tags: Array.isArray(entry.tags) ? entry.tags : [],
        lastPage: entry.lastPage || 1,
        lastPageChap: entry.lastPageChap || lastReadNum || 0,
        updatedAt: entry.updatedAt || Date.now()
    };
}



// =========================================================================
// 10. LIBRERIA, ESPLORA GLOBALE, RADAR NOVITÀ, FONTI & PWA INSTALL
// =========================================================================
let deferredPwaPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPwaPrompt = e;
    const btn = document.getElementById('pwaNativeInstallBtn');
    if (btn) btn.classList.remove('hidden');
});

async function triggerNativePwaPrompt() {
    if (!deferredPwaPrompt) return;
    deferredPwaPrompt.prompt();
    await deferredPwaPrompt.userChoice;
    deferredPwaPrompt = null;
}

function injectDynamicPwaManifest() {
    if (document.querySelector('link[rel="manifest"]')) return;
    try {
        const manifest = {
            name: "KomaFlow Universal Manga Reader",
            short_name: "KomaFlow",
            start_url: ".",
            display: "standalone",
            background_color: "#08080c",
            theme_color: "#08080c",
            icons: [{
                src: "data:image/svg+xml;utf8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 192 192"><rect width="192" height="192" rx="42" fill="#08080c"/><rect x="12" y="12" width="168" height="168" rx="34" fill="none" stroke="#7c3aed" stroke-width="8"/><text x="96" y="128" text-anchor="middle" font-family="sans-serif" font-weight="900" font-size="98" fill="#10b981">K</text></svg>`),
                sizes: "192x192",
                type: "image/svg+xml"
            }]
        };
        const link = document.createElement('link');
        link.rel = 'manifest';
        link.href = URL.createObjectURL(new Blob([JSON.stringify(manifest)], { type: 'application/manifest+json' }));
        document.head.appendChild(link);
    } catch (_) {}
}


// =========================================================================
// 9Z. AUTO-UPDATE ZERO-TOUCH (Sostituisce definitivamente ?reset=1 manuale!)
// Controlla version.json fuori-cache su GitHub Pages. Se rileva una nuova build:
// - svuota le vecchie cache shell (preservando al 100% manga, offline e copertine)
// - se stai leggendo un capitolo, aspetta silenziosamente che tu chiuda il lettore!
// =========================================================================
let kfLastUpdateCheckTs = 0;
window.__kfPendingReloadVer = '';

async function kfCheckZeroTouchUpdate(forceNow = false) {
    if (!location.protocol.startsWith('http') || navigator.onLine === false) return;
    if (!forceNow && (Date.now() - kfLastUpdateCheckTs < 10 * 60 * 1000)) return;
    kfLastUpdateCheckTs = Date.now();
    try {
        const res = await fetch(`./version.json?_kf_nosc=${Date.now()}`, { cache: 'no-store' });
        if (!res.ok) return;
        const info = await res.json();
        const remoteVer = String(info?.version || '').trim();
        if (!remoteVer || remoteVer === KF_VERSION) return;

        // Evita loop se la CDN di GitHub Pages impiega qualche secondo a propagare tutti i file JS
        if (sessionStorage.getItem('kf_reloaded_for_ver') === remoteVer) return;

        if ('caches' in window) {
            const keys = await caches.keys();
            await Promise.all(
                keys.filter(k => k.startsWith('komaflow-') && k !== COVER_CACHE_NAME).map(k => caches.delete(k))
            );
        }
        if ('serviceWorker' in navigator) {
            const regs = await navigator.serviceWorker.getRegistrations();
            await Promise.all(regs.map(async r => {
                try {
                    await r.update();
                    if (r.waiting) r.waiting.postMessage('SKIP_WAITING');
                } catch (_) {}
            }));
        }

        const readerOpen = !document.getElementById('readerOverlay')?.classList.contains('hidden');
        if (readerOpen) {
            window.__kfPendingReloadVer = remoteVer;
            showToast(`⚡ KomaFlow v${remoteVer} Pronto`, 'L’aggiornamento si attiverà da solo appena chiudi il capitolo.');
        } else {
            sessionStorage.setItem('kf_reloaded_for_ver', remoteVer);
            showToast(`⚡ Aggiornamento Automatico v${remoteVer}`, 'Applicazione nuova versione da GitHub...');
            setTimeout(() => location.reload(), 450);
        }
    } catch (_) {}
}

document.addEventListener('visibilitychange', () => {
    if (!document.hidden) kfCheckZeroTouchUpdate(false);
});

function initApp() {
    injectDynamicPwaManifest();

    let saved = null;
    try {
        const baked = document.getElementById('bakedAppState');
        if (baked && baked.textContent && baked.textContent.trim() !== 'null') {
            saved = JSON.parse(baked.textContent);
        }
    } catch (_) {}

    try {
        let ls = localStorage.getItem(STORAGE_KEY);
        if (!ls) {
            for (const fk of FALLBACK_STORAGE_KEYS) {
                const alt = localStorage.getItem(fk);
                if (alt) { ls = alt; break; }
            }
        }
        if (ls) saved = JSON.parse(ls);
    } catch (_) {}

    if (saved) {
        try {
            const sec = JSON.parse(localStorage.getItem(SECRETS_STORAGE_KEY) || 'null');
            if (sec && typeof sec === 'object') SECRET_KEYS.forEach(k => { if (sec[k]) saved[k] = String(sec[k]); });
        } catch (_) {}
    }

    if (saved && saved.library) {
        if (Array.isArray(saved.library) && saved.library.length > 0) {
            const objLib = {};
            saved.library.forEach(rawIt => {
                const norm = normalizeBentoEntry(rawIt);
                objLib[norm.key] = norm;
            });
            state = { ...state, ...saved, library: objLib };
        } else if (!Array.isArray(saved.library) && Object.keys(saved.library).length > 0) {
            state = { ...state, ...saved };
        } else {
            loadDefaultUserLibrary();
        }

        // Migrazione automatica v12.9 Turbo: www.mangaworld.me attivo per MangaWorld ITA + www.mangaworldadult.org per 18+
        if (Array.isArray(state.learnedDomains)) {
            state.learnedDomains.forEach(d => { if (d && !MW_DOMAINS.includes(d)) MW_DOMAINS.push(d); });
        }
        if (Array.isArray(state.learnedAdultDomains)) {
            state.learnedAdultDomains.forEach(d => { if (d && !MW_ADULT_DOMAINS.includes(d)) MW_ADULT_DOMAINS.unshift(d); });
        }
        if (!state.activeAdultDomain) state.activeAdultDomain = 'https://www.mangaworldadult.org';
        const needs129Migration = !['12.9', '13.0'].includes(state.kfMigrationVer);
        if (!state.activeDomain || state.activeDomain.includes('mangaworld.mx') || (needs129Migration && state.activeDomain !== 'https://www.mangaworld.me')) {
            state.activeDomain = 'https://www.mangaworld.me';
        }
        if (!state.chapterHashes) state.chapterHashes = {};

        Object.values(state.library).forEach(it => {
            it.mdUuid = lookupVerifiedMdUuid(it.name) || it.mdUuid;
            const vAdult = typeof lookupVerifiedMwAdultSlug === 'function' ? lookupVerifiedMwAdultSlug(it.name) : '';
            if (vAdult) {
                it.urlName = vAdult;
                it.mangaPageUrl = `https://www.mangaworldadult.org/manga/${vAdult}`;
                it.source = 'MangaWorldAdult';
                it.is18 = true;
            }
            if (it.coverUrl) it.coverUrl = healMangaWorldUrl(it.coverUrl, true);
            if (it.mangaPageUrl) {
                const isAd = Boolean(it.is18 || it.source === 'MangaWorldAdult' || /mangaworldadult/i.test(it.mangaPageUrl));
                it.mangaPageUrl = healMangaWorldUrl(it.mangaPageUrl, isAd);
            }
        });
        Object.values(state.resolvedSlugs || {}).forEach(c => {
            if (!c) return;
            if (needs129Migration) {
                delete c.mwPageUrl;
            } else if (c.mwPageUrl) {
                c.mwPageUrl = healMangaWorldUrl(c.mwPageUrl, true);
            }
        });
        if (needs129Migration) {
            state.kfMigrationVer = '13.0';
            try { saveState(); } catch (_) {}
        }
        try { mergeTruncatedDuplicateEntries(); } catch (_) {}
    } else {
        loadDefaultUserLibrary();
    }

    // 1. BOOT ISTANTANEO (< 20ms): Disegna SUBITO la Libreria senza alcuna chiamata di rete bloccante!
    const mwSrcBoot = ALL_SOURCES_CATALOG.find(s => s.id === 'mangaworld');
    if (mwSrcBoot && state.activeDomain) {
        mwSrcBoot.domain = state.activeDomain.replace(/^https?:\/\//, '');
        mwSrcBoot.searchUrl = `${state.activeDomain}/archive?keyword={q}`;
    }
    try { if (typeof applyThemeAndEinkClasses === 'function') applyThemeAndEinkClasses(); } catch (_) {}
    try { checkUrlHashSyncOnBoot(); } catch (_) {}
    try { if (typeof checkSharedListHashOnBoot === 'function') checkSharedListHashOnBoot(); } catch (_) {}
    try { updateGlobalBadges(); } catch (_) {}
    try { renderLibrary(); } catch (err) { console.error('Render library fallback:', err); }

    // 2. Inizializzazione differita in idle (non ruba millisecondi al primo tocco!)
    const deferredBoot = () => {
        initBackgroundWorker();
        renderDomainMirrorsUI();
        syncCfWorkerUi();
        syncCloudAndAniListUi();
        updateOfflineStatsBadge();
        applyOledComfortClass();
        renderReadingStats();

        const pfToggle = document.getElementById('predictivePrefetchToggle');
        if (pfToggle) pfToggle.checked = state.predictivePrefetch !== false;

        // Registra sw.js con updateViaCache: 'none' + Sensore Auto-Update Zero-Touch (addio a ?reset=1 manuale!)
        if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
            navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then(reg => {
                try { reg.update(); } catch (_) {}
            }).catch(() => {});
            setTimeout(kfCheckZeroTouchUpdate, 1800);
        }

        // Salva su disco le prime 12 copertine In Lettura per averle pronte anche senza rete
        Object.values(state.library || {})
            .filter(it => it.status === 'reading' && it.coverUrl)
            .slice(0, 12)
            .forEach(it => cacheCoverInDiskIdle(wrapCoverWithWsrv(it.coverUrl)));

        // Auto-Sync mirror solo se non è già stato verificato nelle ultime 6 ore
        if (!state.lastDomainCheckTs || (Date.now() - state.lastDomainCheckTs > 6 * 3600 * 1000)) {
            autoDetectActiveDomain(false);
        }

        if (state.komgaServerUrl) {
            const kInp = document.getElementById('komgaServerUrlInput');
            if (kInp) kInp.value = state.komgaServerUrl;
        }
        if (navigator.onLine !== false) {
            setTimeout(() => loadPersonalizedRecommendations(state.recSourceMode || 'both', false), 950);
        }

        // Pre-fetching Predittivo Intelligente: dopo 2.4s pre-riscalda il prossimo capitolo delle Top 3 serie In Lettura!
        if (state.predictivePrefetch !== false && navigator.onLine !== false) {
            setTimeout(runIdlePredictivePrefetch, 2400);
        }
    };
    if ('requestIdleCallback' in window) {
        requestIdleCallback(deferredBoot, { timeout: 900 });
    } else {
        setTimeout(deferredBoot, 180);
    }
}

function loadDefaultUserLibrary() {
    state.library = {};
    USER_MANGABENTO_RAW.forEach((raw, idx) => {
        const norm = normalizeBentoEntry(raw);
        norm.updatedAt = Date.now() - idx * 1000;
        state.library[norm.key] = norm;
    });
    saveState();
}

function saveState() {
    try {
        const sec = {};
        SECRET_KEYS.forEach(k => { if (state[k]) sec[k] = state[k]; });
        localStorage.setItem(SECRETS_STORAGE_KEY, JSON.stringify(sec));
    } catch (_) {}
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(stripSecrets(state)));
    } catch (quotaErr) {
        kfLog('saveState', quotaErr);
        // Auto-protezione anti-blocco 5MB mobile: snellisce cache secondarie preservando al 100% libreria e capitoli!
        try {
            state.coverCache = {};
            if (Array.isArray(state.epicMoments) && state.epicMoments.length > 8) {
                state.epicMoments = state.epicMoments.slice(0, 8);
            }
            localStorage.setItem(STORAGE_KEY, JSON.stringify(stripSecrets(state)));
        } catch (e2) { kfLog('saveState-retry', e2); }
    }
    try { updateGlobalBadges(); } catch (_) {}
}

function updateGlobalBadges() {
    const allItems = Object.values(state.library).filter(x => state.showNsfw || !x.is18);
    const newCount = allItems.filter(x => x.hasNewChapter).length;

    const domClean = (state.activeDomain || 'https://www.mangaworld.me').replace(/^https?:\/\/(?:www\.)?/, '');
    document.getElementById('headerStatusSub').textContent = `${allItems.length} Serie • 6+ Motori • ${domClean}`;
    const dBadge = document.getElementById('headerDomainShortBadge');
    if (dBadge) dBadge.textContent = `🌐 ${getDomainShortSuffix(state.activeDomain)} ⚡`;

    const langMap = { auto: '🇮🇹➔🇬🇧', it: '🇮🇹 ITA', en: '🇬🇧 ENG' };
    document.getElementById('headerLangBadge').textContent = langMap[state.langMode] || '🇮🇹➔🇬🇧';

    const navBadge = document.getElementById('navUpdatesBadge');
    if (newCount > 0) {
        navBadge.textContent = newCount;
        navBadge.classList.remove('hidden');
    } else {
        navBadge.classList.add('hidden');
    }

    const hidden18 = Object.values(state.library).filter(x => x.is18).length;
    const hBtn = document.getElementById('headerNsfwBtn');
    const hLbl = document.getElementById('headerNsfwLabel');
    if (hBtn && hLbl) {
        hLbl.textContent = state.showNsfw ? `🔞 18+ ON` : `18+ OFF (+${hidden18})`;
        hBtn.className = state.showNsfw
            ? 'px-2.5 py-1.5 rounded-xl bg-rose-500/20 border border-rose-500/50 text-[11px] font-bold text-rose-300 transition'
            : 'px-2.5 py-1.5 rounded-xl bg-surface border border-zinc-800 text-[11px] font-bold text-zinc-400 hover:text-white transition';
    }

    const incBtn = document.getElementById('headerIncognitoBtn');
    const incLbl = document.getElementById('headerIncognitoLabel');
    if (incBtn && incLbl) {
        incLbl.textContent = state.incognitoMode ? '🕶️ ON' : '🕶️';
        incBtn.className = state.incognitoMode
            ? 'px-2.5 py-1.5 rounded-xl bg-amber-500 text-zinc-950 text-[11px] font-extrabold transition shadow'
            : 'px-2 py-1.5 rounded-xl bg-surface border border-zinc-800 hover:border-amber-400 text-[11px] font-extrabold text-zinc-400 transition';
    }
    const pAv = document.getElementById('headerProfileAvatar');
    const pNk = document.getElementById('headerProfileNick');
    if (pAv) pAv.textContent = state.userProfile?.avatar || '🥷';
    if (pNk) pNk.textContent = state.userProfile?.nickname || '@Lettore';

    const streakVal = Math.max(1, state.readingStats?.streakDays || 1);
    const hStreak = document.getElementById('headerStreakBadge');
    if (hStreak) hStreak.textContent = `${streakVal}🔥`;

    const srcNsfwBtn = document.getElementById('srcNsfwBtn');
    if (srcNsfwBtn) {
        srcNsfwBtn.textContent = state.showNsfw ? '🔞 18+: ON' : '🔞 18+: OFF';
        srcNsfwBtn.className = state.showNsfw
            ? 'px-3 py-1.5 rounded-xl border border-rose-500/50 bg-rose-500/15 text-rose-300 text-xs font-bold shrink-0'
            : 'px-3 py-1.5 rounded-xl border border-zinc-800 bg-surface text-zinc-400 text-xs font-bold shrink-0';
    }
}

function clearRecentHistory() {
    state.recentHistory = [];
    saveState();
    renderLibrary();
}

function renderContinueReadingStrip() {
    const sec = document.getElementById('continueReadingSection');
    const strip = document.getElementById('continueReadingStrip');
    if (!sec || !strip) return;

    const validHist = (state.recentHistory || []).filter(h => {
        const libIt = state.library[h.key];
        if (!libIt) return false;
        if (!state.showNsfw && libIt.is18) return false;
        return true;
    });

    if (!validHist.length) {
        sec.classList.add('hidden');
        return;
    }

    sec.classList.remove('hidden');
    strip.innerHTML = validHist.slice(0, 6).map(h => {
        const libIt = state.library[h.key] || h;
        const cov = state.coverCache?.[libIt.name] || wrapCoverWithWsrv(libIt.coverUrl) || buildCleanInitialCard(libIt.name);
        const pgTxt = h.page > 1 ? ` • Pag. ${h.page}${h.totalPages ? '/' + h.totalPages : ''}` : '';
        return `
            <div onpointerenter="speculativeWarmChapter('${h.key}', ${h.chapNum})" ontouchstart="speculativeWarmChapter('${h.key}', ${h.chapNum})" onclick="quickReadFromCard('${h.key}', ${h.chapNum})" class="min-w-[215px] max-w-[235px] bg-surface border border-zinc-800 hover:border-emerald-500/60 rounded-2xl p-2.5 flex items-center gap-2.5 cursor-pointer shrink-0 transition shadow">
                <img src="${cov}" referrerpolicy="no-referrer" onerror="this.src='${buildCleanInitialCard(libIt.name)}'" class="w-11 h-15 object-cover rounded-xl border border-zinc-800 shrink-0">
                <div class="min-w-0 flex-1">
                    <p class="text-xs font-extrabold text-white truncate">${libIt.name}</p>
                    <p class="text-[11px] font-bold text-emerald-400 truncate mt-0.5">▶ Cap. ${h.chapNum}${pgTxt}</p>
                    <p class="text-[10px] text-zinc-500 truncate mt-0.5">Tocca per riprendere</p>
                </div>
            </div>
        `;
    }).join('');
}

function setLibCategory(cat) {
    state.libCategory = cat;
    ['all', 'reading', 'new', 'offline', 'plan', 'completed', 'almost'].forEach(c => {
        const btn = document.getElementById(`libCat-${c}`);
        if (!btn) return;
        btn.className = c === cat
            ? 'px-3 py-2 rounded-xl text-xs font-bold bg-violet-600 text-white shrink-0 transition'
            : `px-3 py-2 rounded-xl text-xs font-bold bg-surface border border-zinc-800 ${c === 'offline' ? 'text-emerald-300' : 'text-zinc-300'} shrink-0 transition`;
    });
    renderLibrary();
}

function renderLibrary() {
    renderEpicMomentsGallery();
    renderContinueReadingStrip();
    const visibleItems = Object.values(state.library).filter(x => state.showNsfw || !x.is18);

    const counts = {
        all: visibleItems.length,
        reading: visibleItems.filter(x => x.status === 'reading').length,
        new: visibleItems.filter(x => x.hasNewChapter).length,
        offline: visibleItems.filter(x => hasMangaAnyOfflineChapter(x.key)).length,
        plan: visibleItems.filter(x => x.status === 'plan').length,
        completed: visibleItems.filter(x => x.status === 'completed').length,
        almost: visibleItems.filter(x => x.latestNum > x.lastReadNum && (x.latestNum - x.lastReadNum) <= 5 && x.lastReadNum > 0).length
    };
    Object.keys(counts).forEach(k => {
        const el = document.getElementById(`cnt-${k}`);
        if (el) el.textContent = `(${counts[k]})`;
    });

    // Renderizza dinamicamente i chip dei Tag Personalizzati usati nella libreria
    const usedTags = [...new Set(visibleItems.flatMap(it => Array.isArray(it.tags) ? it.tags : []))];
    const tagBox = document.getElementById('customTagPillsContainer');
    if (tagBox) {
        tagBox.innerHTML = usedTags.map(tag => {
            const catKey = `tag:${tag}`;
            const active = state.libCategory === catKey;
            const safeCat = catKey.replace(/'/g, "\\'");
            const cnt = visibleItems.filter(it => (it.tags || []).includes(tag)).length;
            return `<button onclick="setLibCategory('${safeCat}')" class="px-3 py-2 rounded-xl text-xs font-bold shrink-0 transition ${active ? 'bg-violet-600 text-white' : 'bg-surface border border-zinc-800 text-violet-300'}">${tag} (${cnt})</button>`;
        }).join('');
    }

    const q = (document.getElementById('libSearchInput').value || '').trim().toLowerCase();
    const sortBy = document.getElementById('libSortSelect').value;

    let filtered = visibleItems.filter(item => {
        // Quando l'utente scrive nella barra "Filtra manga...", cerca in TUTTA la libreria visibile (ignorando eventuali filtri "Nuovi Cap" / "Quasi in Pari" rimasti attivi) e tollera i titoli troncati da MangaWorld (es. "Guard" trova anche "Guar")!
        if (q) {
            const allItemTitles = getSearchVariants(item.name).map(v => v.toLowerCase());
            const qTrim = q.replace(/[^a-z0-9\s]/g, ' ').trim();
            const qShort = qTrim.length > 5 ? qTrim.slice(0, -1) : qTrim;
            const inName = allItemTitles.some(t => t.includes(q) || t.includes(qShort) || q.includes(t));
            const inSrc = (item.source || '').toLowerCase().includes(q);
            const inTags = (item.tags || []).some(t => t.toLowerCase().includes(q));
            return inName || inSrc || inTags;
        }
        if (state.libCategory === 'new' && !item.hasNewChapter) return false;
        if (state.libCategory === 'almost' && !(item.latestNum > item.lastReadNum && (item.latestNum - item.lastReadNum) <= 5 && item.lastReadNum > 0)) return false;
        if (state.libCategory === 'offline' && !hasMangaAnyOfflineChapter(item.key)) return false;
        if (state.libCategory.startsWith('tag:')) {
            const wantedTag = state.libCategory.slice(4);
            if (!(item.tags || []).includes(wantedTag)) return false;
        } else if (['reading', 'plan', 'completed'].includes(state.libCategory) && item.status !== state.libCategory) {
            return false;
        }
        return true;
    });

    if (sortBy === 'title') {
        filtered.sort((a, b) => a.name.localeCompare(b.name));
    } else if (sortBy === 'pct_desc') {
        const getPct = x => (x.lastReadNum > 0 ? (x.lastReadNum / Math.max(x.latestNum || 1, x.lastReadNum)) : 0);
        filtered.sort((a, b) => getPct(b) - getPct(a));
    } else if (sortBy === 'remaining_asc') {
        const getRem = x => (x.latestNum > x.lastReadNum ? (x.latestNum - x.lastReadNum) : 99999);
        filtered.sort((a, b) => getRem(a) - getRem(b));
    } else if (sortBy === 'chapter') {
        filtered.sort((a, b) => (b.lastReadNum || 0) - (a.lastReadNum || 0));
    } else if (sortBy === 'recent') {
        filtered.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    } else {
        filtered.sort((a, b) => {
            const scoreA = (a.status === 'reading' ? 4 : 0) + (a.hasNewChapter ? 2 : 0);
            const scoreB = (b.status === 'reading' ? 4 : 0) + (b.hasNewChapter ? 2 : 0);
            if (scoreB !== scoreA) return scoreB - scoreA;
            return (b.updatedAt || 0) - (a.updatedAt || 0);
        });
    }

    const grid = document.getElementById('libraryGrid');
    if (!filtered.length) {
        grid.innerHTML = `
            <div class="col-span-full bg-surface border border-zinc-800 rounded-2xl p-8 text-center space-y-2">
                <p class="font-bold text-sm text-white">Nessun manga in questa vista</p>
                <p class="text-xs text-zinc-400">Cambia categoria o attiva il filtro 18+ in alto se cerchi titoli maturi.</p>
            </div>
        `;
        return;
    }

    grid.innerHTML = filtered.map((item, cardIdx) => {
        const encTitle = encodeURIComponent(item.name);
        const initCover = state.coverCache?.[item.name] || wrapCoverWithWsrv(item.coverUrl) || buildCleanInitialCard(item.name);
        const maxRef = Math.max(item.latestNum || 0, item.lastReadNum || 0, 1);
        const pct = item.lastReadNum > 0 ? Math.min(100, Math.round((item.lastReadNum / maxRef) * 100)) : 0;

        const hasMidPage = item.lastPageChap && Math.abs(item.lastPageChap - item.lastReadNum) < 0.001 && item.lastPage > 1;
        const nextQuickChap = item.lastReadNum > 0
            ? (hasMidPage ? item.lastReadNum : (item.latestNum > item.lastReadNum ? Math.min(Math.floor(item.lastReadNum) + 1, item.latestNum) : item.lastReadNum))
            : 1;
        const quickBtnLabel = item.lastReadNum > 0
            ? (hasMidPage ? `Riprendi Cap. ${nextQuickChap} (P.${item.lastPage})` : `Leggi Cap. ${nextQuickChap}`)
            : 'Inizia Cap. 1';

        return `
            <div class="lib-card-fast bg-surface border ${item.hasNewChapter ? 'border-emerald-500/45' : 'border-zinc-800'} hover:border-violet-500/60 rounded-2xl p-3 flex gap-3 transition">
                <div class="relative shrink-0 cursor-pointer" onclick="openMangaByKey('${item.key}')">
                    <img
                        src="${initCover}"
                        data-step="0"
                        loading="${cardIdx < 8 ? 'eager' : 'lazy'}"
                        decoding="async"
                        referrerpolicy="no-referrer"
                        onerror="window.handleCoverImgError(this, '${encTitle}', '${item.key}')"
                        alt="${item.name.replace(/"/g, '&quot;')}"
                        class="w-20 h-28 object-cover rounded-xl bg-zinc-900 border border-zinc-800"
                    >
                    ${item.hasNewChapter ? '<span class="absolute -top-1.5 -left-1.5 px-1.5 py-0.5 rounded-md bg-emerald-500 text-zinc-950 font-extrabold text-[9px] shadow">🔥 NUOVO</span>' : ''}
                    ${item.is18 ? '<span class="absolute bottom-1 right-1 px-1 py-0.5 rounded bg-rose-600 text-white font-extrabold text-[9px]">18+</span>' : ''}
                </div>

                <div class="flex-1 min-w-0 flex flex-col justify-between">
                    <div>
                        <div class="flex items-start justify-between gap-1.5">
                            <h3 onclick="openMangaByKey('${item.key}')" class="font-bold text-sm text-white hover:text-violet-300 cursor-pointer truncate">${item.name}</h3>
                            <button onclick="deleteLibItem('${item.key}')" class="text-zinc-500 hover:text-rose-400 p-0.5 shrink-0" title="Rimuovi">
                                <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                            </button>
                        </div>

                        <div class="flex flex-wrap items-center gap-1.5 mt-1">
                            <span class="px-1.5 py-0.5 rounded bg-oled border border-zinc-800 text-[10px] font-semibold text-zinc-300">${item.source}</span>
                            <span class="px-2 py-0.5 rounded bg-violet-500/15 text-violet-300 text-[11px] font-bold">
                                ${item.lastReadNum > 0 ? 'Cap. ' + item.lastReadNum : 'Da iniziare'}
                            </span>
                            ${item.latestNum > item.lastReadNum ? `<span class="text-[10px] font-extrabold text-emerald-400">➔ ${item.latestNum}</span>` : ''}
                            ${hasMangaAnyOfflineChapter(item.key) ? '<span class="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[9px] font-extrabold">📥 OFFLINE</span>' : ''}
                            ${(item.tags || []).slice(0, 2).map(t => `<span class="px-1.5 py-0.5 rounded bg-violet-600/20 text-violet-300 text-[9px] font-bold">${t}</span>`).join('')}
                        </div>
                    </div>

                    <div class="space-y-2 mt-2">
                        <div class="flex items-center gap-2">
                            <div class="flex-1 h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                                <div class="h-full bg-gradient-to-r from-violet-500 to-emerald-400" style="width:${pct}%"></div>
                            </div>
                            <div class="inline-flex items-center bg-oled border border-zinc-800 rounded-lg text-[11px] font-bold">
                                <button onclick="bumpProgress('${item.key}', -1)" class="px-1.5 py-0.5 text-zinc-400 hover:text-white">−</button>
                                <button onclick="bumpProgress('${item.key}', 1)" class="px-1.5 py-0.5 text-emerald-400 hover:text-white border-l border-zinc-800">+</button>
                            </div>
                        </div>

                        <div class="flex gap-1.5">
                            <button onpointerenter="speculativeWarmChapter('${item.key}', ${nextQuickChap})" ontouchstart="speculativeWarmChapter('${item.key}', ${nextQuickChap})" onclick="quickReadFromCard('${item.key}', ${nextQuickChap})" class="flex-1 py-2 px-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-extrabold text-xs transition truncate">
                                ▶ ${quickBtnLabel}
                            </button>
                            <button onclick="openMangaByKey('${item.key}')" class="py-2 px-2.5 rounded-xl bg-oled border border-zinc-700 hover:border-violet-500 text-zinc-200 font-bold text-xs shrink-0" title="Lista capitoli">
                                Capitoli
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }).join('');

    refreshIconsFast(grid);
}

async function quickReadFromCard(key, targetChapNum) {
    const item = state.library[key];
    if (!item) return;
    activeDetailManga = item;
    // Riutilizza la cache di sessione se già popolata, altrimenti inizializza leggero senza bloccare!
    const cachedSession = sessionBucketsCache.get(key);
    if (cachedSession) {
        chapterBucketsByNum = new Map(cachedSession.bucketsEntries.map(([k, v]) => [k, [...v]]));
    } else {
        chapterBucketsByNum = new Map();
        seedInitialKnownChapters(item);
    }
    rebuildUnifiedChaptersList();
    openUniversalReaderForChapter(targetChapNum);
}

function bumpProgress(key, delta) {
    const it = state.library[key];
    if (!it) return;
    it.lastReadNum = Math.max(0, Math.floor(it.lastReadNum || 0) + delta);
    if (it.lastReadNum >= it.latestNum && it.latestNum > 0) it.hasNewChapter = false;
    if (it.lastReadNum > 0 && it.status === 'plan') { it.status = 'reading'; it.isReading = true; }
    it.updatedAt = Date.now();
    saveState();
    renderLibrary();
}

function deleteLibItem(key) {
    delete state.library[key];
    saveState();
    renderLibrary();
}

// =========================================================================
// 10A. TUTTE LE 39+ CATEGORIE ESPLORA + MOTORE RACCOMANDAZIONI (LETTURE & DA LEGGERE)
// =========================================================================
const EXPLORE_ALL_CATEGORIES = [
    // Demografie & Formati
    { id: 'Shounen', label: '👦 Shonen', kind: 'tag' },
    { id: 'Seinen', label: '🧔 Seinen', kind: 'tag' },
    { id: 'Shoujo', label: '🌸 Shoujo', kind: 'tag' },
    { id: 'Josei', label: '💼 Josei', kind: 'tag' },
    { id: 'Full Color', label: '🎨 Full Color', kind: 'tag' },
    // Tutti i 19 Generi Ufficiali
    { id: 'Action', label: '⚔️ Azione', kind: 'genre' },
    { id: 'Adventure', label: '🧭 Avventura', kind: 'genre' },
    { id: 'Comedy', label: '😂 Commedia', kind: 'genre' },
    { id: 'Drama', label: '🎭 Drammatico', kind: 'genre' },
    { id: 'Fantasy', label: '🐉 Fantasy', kind: 'genre' },
    { id: 'Horror', label: '👁️ Horror', kind: 'genre' },
    { id: 'Mystery', label: '🔮 Mistero', kind: 'genre' },
    { id: 'Psychological', label: '🧠 Psicologico', kind: 'genre' },
    { id: 'Romance', label: '💞 Romance', kind: 'genre' },
    { id: 'Sci-Fi', label: '🚀 Sci-Fi', kind: 'genre' },
    { id: 'Slice of Life', label: '🍰 Slice of Life', kind: 'genre' },
    { id: 'Sports', label: '🥊 Sport', kind: 'genre' },
    { id: 'Supernatural', label: '👻 Soprannaturale', kind: 'genre' },
    { id: 'Thriller', label: '🔪 Thriller', kind: 'genre' },
    { id: 'Mecha', label: '🤖 Mecha', kind: 'genre' },
    { id: 'Music', label: '🎸 Musica', kind: 'genre' },
    { id: 'Mahou Shoujo', label: '✨ Mahou Shoujo', kind: 'genre' },
    { id: 'Ecchi', label: '💋 Ecchi', kind: 'genre' },
    // Tutti i Sottogeneri & Temi Speciali
    { id: 'Isekai', label: '🌀 Isekai', kind: 'tag' },
    { id: 'Reincarnation', label: '🔄 Reincarnazione / Regressione', kind: 'tag' },
    { id: 'Dungeon', label: '🏰 Dungeon & Leveling', kind: 'tag' },
    { id: 'Martial Arts', label: '🥋 Arti Marziali', kind: 'tag' },
    { id: 'Samurai', label: '🗡️ Samurai', kind: 'tag' },
    { id: 'Cars', label: '🏎️ Motori & Racing', kind: 'tag' },
    { id: 'Detective', label: '🕵️ Detective & Crime', kind: 'tag' },
    { id: 'Post-Apocalyptic', label: '🧟 Post-Apocalittico', kind: 'tag' },
    { id: 'Gore', label: '🩸 Dark / Gore', kind: 'tag' },
    { id: 'Vampire', label: '🧛 Vampiri', kind: 'tag' },
    { id: 'Demons', label: '👹 Demoni', kind: 'tag' },
    { id: 'Historical', label: '🏛️ Storico', kind: 'tag' },
    { id: 'Military', label: '🎖️ Militare', kind: 'tag' },
    { id: 'School', label: '🏫 Vita Scolastica', kind: 'tag' },
    { id: 'Survival', label: '🎲 Survival Game', kind: 'tag' },
    { id: 'Food', label: '🍳 Cucina & Gourmet', kind: 'tag' },
    { id: 'Cyberpunk', label: '👾 Cyberpunk', kind: 'tag' },
    { id: "Boys' Love", label: '🏳️‍🌈 Boys Love', kind: 'tag' },
    { id: 'Yuri', label: '🌺 Girls Love (Yuri)', kind: 'tag' }
];

let exploreFilterState = {
    origin: 'ALL', // ALL | JP | KR | CN | ONESHOT
    activeCatId: '',
    page: 1,
    expandedCats: false,
    accItems: []
};

function renderExploreCategoriesBar() {
    const box = document.getElementById('exploreAllCategoriesGrid');
    if (!box) return;
    box.innerHTML = EXPLORE_ALL_CATEGORIES.map(cat => {
        const active = exploreFilterState.activeCatId === cat.id;
        const safeId = cat.id.replace(/'/g, "\\'");
        return `<button onclick="quickGenreSearch('${safeId}', 1)" class="px-3 py-1.5 rounded-xl text-xs font-bold transition shrink-0 ${active ? 'bg-violet-600 text-white shadow' : 'bg-oled border border-zinc-800 hover:border-violet-500 text-zinc-200'}">${cat.label}</button>`;
    }).join('');
}

function toggleAllCategoriesExpand() {
    const box = document.getElementById('exploreAllCategoriesGrid');
    const btn = document.getElementById('btnToggleAllCats');
    if (!box || !btn) return;
    exploreFilterState.expandedCats = !exploreFilterState.expandedCats;
    box.style.maxHeight = exploreFilterState.expandedCats ? '600px' : '168px';
    btn.textContent = exploreFilterState.expandedCats ? '▲ Comprimi Categorie' : `📚 Tutte (${EXPLORE_ALL_CATEGORIES.length})`;
}

function setExploreOriginFilter(orig) {
    exploreFilterState.origin = orig;
    ['ALL', 'JP', 'KR', 'CN', 'ONESHOT'].forEach(k => {
        const b = document.getElementById(`expOrig-${k}`);
        if (!b) return;
        b.className = k === orig
            ? 'px-2.5 py-1 rounded-xl text-[11px] font-extrabold bg-violet-600 text-white shrink-0'
            : 'px-2.5 py-1 rounded-xl text-[11px] font-bold bg-oled border border-zinc-800 text-zinc-300 shrink-0';
    });
    rerunActiveExploreFilter();
}

function rerunActiveExploreFilter() {
    quickGenreSearch(exploreFilterState.activeCatId || '', 1);
}

function loadMoreExploreCategoryPage() {
    quickGenreSearch(exploreFilterState.activeCatId || '', (exploreFilterState.page || 1) + 1);
}

// Motore Consigliati Intelligente basato SIA sulle tue Letture (`In Lettura`/`Completati`) SIA su `Da Leggere` (`plan`)!
let recsLoadedOnce = false;
async function loadPersonalizedRecommendations(mode = 'both', forceRefresh = false) {
    if (!forceRefresh && recsLoadedOnce && mode === state.recSourceMode) return;
    recsLoadedOnce = true;
    state.recSourceMode = mode;

    ['both', 'reading', 'plan'].forEach(m => {
        const b = document.getElementById(`recTab-${m}`);
        if (!b) return;
        b.className = m === mode
            ? 'px-2.5 py-1 rounded-xl text-[11px] font-extrabold bg-violet-600 text-white transition'
            : 'px-2.5 py-1 rounded-xl text-[11px] font-bold bg-oled border border-zinc-800 text-zinc-300 transition';
    });

    const allLib = Object.values(state.library || {}).filter(x => state.showNsfw || !x.is18);
    const libKeysSet = new Set(allLib.map(x => x.key));
    const libLowerNames = new Set(allLib.map(x => x.name.toLowerCase().trim()));

    const readingPool = allLib.filter(x => x.status === 'reading' || x.status === 'completed');
    const planPool = allLib.filter(x => x.status === 'plan');

    const shuffle = arr => [...arr].sort(() => Math.random() - 0.5);
    let seeds = [];
    if (mode === 'reading') {
        seeds = shuffle(readingPool).slice(0, 4).map(s => ({ item: s, tag: '📖 Letture' }));
    } else if (mode === 'plan') {
        seeds = shuffle(planPool).slice(0, 4).map(s => ({ item: s, tag: '📌 Da Leggere' }));
    } else {
        seeds = [
            ...shuffle(readingPool).slice(0, 2).map(s => ({ item: s, tag: '📖 Leggi' })),
            ...shuffle(planPool).slice(0, 2).map(s => ({ item: s, tag: '📌 Da Leggere' }))
        ];
    }
    if (!seeds.length) seeds = shuffle(allLib).slice(0, 3).map(s => ({ item: s, tag: '✨ Gusti' }));

    const subEl = document.getElementById('recSubtitleReason');
    if (subEl && seeds.length) {
        subEl.textContent = `Calcolati in base a: ${seeds.map(s => `${s.item.name} (${s.tag})`).join(' • ')}`;
    }

    const lGrid = document.getElementById('libRecommendationsGrid');
    const eGrid = document.getElementById('exploreRecommendationsGrid');
    if (lGrid && forceRefresh) lGrid.innerHTML = `<div class="col-span-full py-6 text-center text-xs text-zinc-400">Analisi affinità sui tuoi manga in corso...</div>`;

    const recCards = [];
    const seenKeys = new Set();

    await Promise.allSettled(seeds.map(async ({ item, tag }) => {
        try {
            const cleanName = item.name.replace(/卍/g, ' ').trim();
            const r = await timedFetch('https://graphql.anilist.co', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    query: `query($s:String){Media(type:MANGA,search:$s){recommendations(sort:RATING_DESC,perPage:8){nodes{mediaRecommendation{title{english romaji} coverImage{large} chapters isAdult}}}}}`,
                    variables: { s: cleanName }
                })
            }, 5500);
            const j = await r.json();
            const nodes = j?.data?.Media?.recommendations?.nodes || [];
            nodes.forEach(n => {
                const mr = n?.mediaRecommendation;
                if (!mr) return;
                if (!state.showNsfw && mr.isAdult) return;
                const t = mr.title?.english || mr.title?.romaji;
                if (!t) return;
                const k = makeMangaKey(t);
                if (libKeysSet.has(k) || libLowerNames.has(t.toLowerCase().trim()) || seenKeys.has(k)) return;
                seenKeys.add(k);
                const card = normalizeBentoEntry({
                    name: t,
                    coverUrl: mr.coverImage?.large || '',
                    source: 'Consigliato',
                    latestChapter: mr.chapters || 1,
                    isPlaceholderCount: !mr.chapters
                });
                card.recReason = `${tag}: ${item.name}`;
                recCards.push(card);
            });
        } catch (_) {}
    }));

    const finalRecs = recCards.slice(0, 12);
    const renderRecGrid = (targetId) => {
        const el = document.getElementById(targetId);
        if (!el) return;
        if (!finalRecs.length) {
            el.innerHTML = `<div class="col-span-full py-6 text-center text-xs text-zinc-400">Premi ↻ per generare nuovi consigli personalizzati.</div>`;
            return;
        }
        el.innerHTML = finalRecs.map(item => {
            const enc = encodeURIComponent(JSON.stringify(item));
            return `
                <div class="group bg-oled/85 border border-zinc-800 hover:border-emerald-500/60 rounded-2xl p-2 flex flex-col justify-between transition shadow">
                    <div onclick="openExploreCard('${enc}')" class="cursor-pointer space-y-1.5">
                        <div class="relative aspect-[2/3] rounded-xl overflow-hidden bg-surface">
                            <img src="${item.coverUrl || buildCleanInitialCard(item.name)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" class="w-full h-full object-cover group-hover:scale-105 transition duration-300">
                            <span class="absolute bottom-1.5 left-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/80 backdrop-blur-sm text-emerald-300 text-[9px] font-extrabold truncate">${item.recReason || 'Consigliato'}</span>
                        </div>
                        <h4 class="font-bold text-xs text-white group-hover:text-violet-300 line-clamp-1 px-0.5">${item.name}</h4>
                    </div>
                    <button onclick="quickAddRecToPlan('${enc}')" class="mt-2 w-full py-1.5 rounded-xl bg-violet-600/20 hover:bg-violet-600 text-violet-200 hover:text-white text-[10px] font-extrabold transition">
                        + Da Leggere
                    </button>
                </div>
            `;
        }).join('');
    };

    renderRecGrid('libRecommendationsGrid');
    renderRecGrid('exploreRecommendationsGrid');
}

function quickAddRecToPlan(enc) {
    try {
        const parsed = JSON.parse(decodeURIComponent(enc));
        parsed.status = 'plan';
        parsed.isReading = false;
        parsed.updatedAt = Date.now();
        state.library[parsed.key] = parsed;
        saveState();
        renderLibrary();
        showToast('Aggiunto a Da Leggere! 📌', `${parsed.name} salvato nella tua collezione.`);
        loadPersonalizedRecommendations(state.recSourceMode || 'both', true);
    } catch (_) {}
}

let exploreCatalogLoaded = false;
async function loadExploreCatalog() {
    renderExploreCategoriesBar();
    loadPersonalizedRecommendations(state.recSourceMode || 'both', false);
    if (exploreCatalogLoaded) return;
    exploreCatalogLoaded = true;
    timedFetch('https://graphql.anilist.co', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            query: `query {
                tr: Page(page:1, perPage:12) { media(type:MANGA, sort:TRENDING_DESC, isAdult:false) { title{english romaji} coverImage{large} chapters } }
                mw: Page(page:1, perPage:12) { media(type:MANGA, countryOfOrigin:"KR", sort:POPULARITY_DESC, isAdult:false) { title{english romaji} coverImage{large} chapters } }
            }`
        })
    }, 5500).then(r => r.json()).then(j => {
        const mapCard = m => normalizeBentoEntry({
            name: m.title?.english || m.title?.romaji || 'Manga',
            coverUrl: m.coverImage?.large || '',
            source: 'Multi-Engine',
            latestChapter: m.chapters || 1,
            isPlaceholderCount: !m.chapters
        });
        if (j?.data?.tr?.media) renderExploreCards('exploreTrendingGrid', j.data.tr.media.map(mapCard));
        if (j?.data?.mw?.media) renderExploreCards('exploreManhwaGrid', j.data.mw.media.map(mapCard));
    }).catch(() => {});

    // 2. MangaDex Ultime Uscite Reali ITA + ENG con UUID già pronti!
    fetchJsonUniversal(`https://api.mangadex.org/manga?limit=12&includes[]=cover_art&order[latestUploadedChapter]=desc&availableTranslatedLanguage[]=it&contentRating[]=safe&contentRating[]=suggestive`, 6000)
        .then(md => {
            const cards = (md?.data || []).map(item => {
                const titles = item.attributes?.title || {};
                const name = titles.it || titles.en || titles['ja-ro'] || Object.values(titles)[0] || 'Manga';
                const covRel = (item.relationships || []).find(r => r.type === 'cover_art');
                const fileName = covRel?.attributes?.fileName;
                const coverUrl = fileName ? `https://wsrv.nl/?url=${encodeURIComponent(`https://uploads.mangadex.org/covers/${item.id}/${fileName}.256.jpg`)}&output=webp` : '';
                const entry = normalizeBentoEntry({
                    name,
                    coverUrl,
                    source: 'MangaDex ITA',
                    latestChapter: item.attributes?.lastChapter || 1,
                    isPlaceholderCount: !item.attributes?.lastChapter
                });
                entry.mdUuid = item.id;
                return entry;
            });
            if (cards.length) renderExploreCards('exploreRecentItaGrid', cards);
        }).catch(() => {});
}

function renderExploreCards(containerId, items) {
    const el = document.getElementById(containerId);
    if (!el) return;
    el.innerHTML = items.map(item => {
        const enc = encodeURIComponent(JSON.stringify(item));
        const inLib = state.library[item.key];
        return `
            <div onclick="openExploreCard('${enc}')" class="group cursor-pointer space-y-1.5">
                <div class="relative aspect-[2/3] rounded-2xl overflow-hidden bg-surface border border-zinc-800 group-hover:border-violet-500 transition">
                    <img src="${item.coverUrl || buildCleanInitialCard(item.name)}" referrerpolicy="no-referrer" alt="" class="w-full h-full object-cover group-hover:scale-105 transition duration-300">
                    ${inLib ? `<span class="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-violet-600 text-white text-[10px] font-extrabold">In Libreria</span>` : ''}
                </div>
                <h4 class="font-bold text-xs sm:text-sm text-zinc-100 group-hover:text-violet-300 line-clamp-1">${item.name}</h4>
            </div>
        `;
    }).join('');
}

function openExploreCard(enc) {
    try {
        const parsed = JSON.parse(decodeURIComponent(enc));
        const existing = findExistingLibraryItem(parsed);
        if (existing) {
            if (parsed.mdUuid && !existing.mdUuid) existing.mdUuid = parsed.mdUuid;
            if (parsed.urlName && !existing.urlName) existing.urlName = parsed.urlName;
            if (parsed.mangaPageUrl && (!existing.mangaPageUrl || existing.source === 'Multi-Source')) {
                existing.mangaPageUrl = parsed.mangaPageUrl;
            }
            if (parsed.is18) existing.is18 = true;
            if (parsed.coverUrl && !existing.coverUrl) existing.coverUrl = parsed.coverUrl;
            openMangaDetail(existing);
            return;
        }
        openMangaDetail(parsed);
    } catch (_) {}
}

async function quickGenreSearch(catId = '', pageNum = 1) {
    exploreFilterState.activeCatId = catId;
    exploreFilterState.page = pageNum;
    renderExploreCategoriesBar();

    const catObj = EXPLORE_ALL_CATEGORIES.find(c => c.id === catId);
    const statusVal = document.getElementById('expStatusSelect')?.value || 'ALL';
    const sortVal = document.getElementById('expSortSelect')?.value || 'POPULARITY_DESC';
    const orig = exploreFilterState.origin || 'ALL';

    document.getElementById('exploreHomeRows').classList.add('hidden');
    const sec = document.getElementById('exploreSearchSection');
    const grid = document.getElementById('exploreSearchGrid');
    const moreBtn = document.getElementById('btnExploreLoadMore');
    sec.classList.remove('hidden');

    const titleParts = [
        catObj ? catObj.label : 'Catalogo Completo',
        orig !== 'ALL' ? `(${orig})` : '',
        statusVal !== 'ALL' ? `• ${statusVal === 'RELEASING' ? 'In Corso' : 'Conclusi'}` : ''
    ].filter(Boolean).join(' ');
    document.getElementById('exploreSearchHeading').textContent = titleParts;

    if (pageNum === 1) {
        exploreFilterState.accItems = [];
        grid.innerHTML = `<div class="col-span-full py-12 text-center text-xs text-zinc-400">Caricamento ${titleParts}...</div>`;
    }

    try {
        const isExplicitAdultCat = catObj && ['Hentai', 'Smut', 'Erotica'].includes(catObj.id);
        const adultArg = isExplicitAdultCat ? 'isAdult: true' : (state.showNsfw ? '' : 'isAdult: false');
        const args = ['type: MANGA', `sort: [${sortVal}]`, adultArg].filter(Boolean);
        const vars = { p: pageNum };
        const varDefs = ['$p: Int'];

        if (catObj) {
            if (catObj.kind === 'genre') {
                varDefs.push('$g: String');
                args.push('genre: $g');
                vars.g = catObj.id;
            } else {
                varDefs.push('$t: String');
                args.push('tag: $t');
                vars.t = catObj.id;
            }
        }
        if (orig === 'JP' || orig === 'KR' || orig === 'CN') {
            args.push(`countryOfOrigin: "${orig}"`);
        } else if (orig === 'ONESHOT') {
            args.push('format: ONE_SHOT');
        }
        if (statusVal === 'RELEASING' || statusVal === 'FINISHED') {
            args.push(`status: ${statusVal}`);
        }

        const gql = `query(${varDefs.join(',')}){Page(page:$p,perPage:24){pageInfo{hasNextPage} media(${args.join(',')}){title{english romaji} coverImage{large} chapters}}}`;
        const r = await timedFetch('https://graphql.anilist.co', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ query: gql, variables: vars })
        }, 6200);
        const j = await r.json();
        const batch = (j?.data?.Page?.media || []).map(m => normalizeBentoEntry({
            name: m.title?.english || m.title?.romaji || 'Manga',
            coverUrl: m.coverImage?.large || '',
            source: 'Multi-Engine',
            latestChapter: m.chapters || 1,
            isPlaceholderCount: !m.chapters
        }));
        exploreFilterState.accItems = pageNum === 1 ? batch : [...exploreFilterState.accItems, ...batch];
        renderExploreCards('exploreSearchGrid', exploreFilterState.accItems);
        if (moreBtn) moreBtn.classList.toggle('hidden', !j?.data?.Page?.pageInfo?.hasNextPage);
    } catch (_) {
        grid.innerHTML = `<div class="col-span-full py-10 text-center text-xs text-zinc-400">Nessun risultato trovato con questa combinazione di filtri.</div>`;
    }
}

async function executeLiveSearch() {
    const q = document.getElementById('exploreSearchInput').value.trim();
    if (!q) return;

    document.getElementById('exploreHomeRows').classList.add('hidden');
    document.getElementById('btnExploreLoadMore')?.classList.add('hidden');
    const sec = document.getElementById('exploreSearchSection');
    const grid = document.getElementById('exploreSearchGrid');
    sec.classList.remove('hidden');
    document.getElementById('exploreSearchHeading').textContent = `Risultati per "${q}"`;
    grid.innerHTML = `<div class="col-span-full py-12 text-center text-xs text-zinc-400">Ricerca universale su MangaWorld${state.showNsfw ? ' + MangaWorldAdult (.org) + MangaDistrict 18+' : ''} + MangaDex + WeebCentral + AniList...</div>`;

    const found = [];
    const seen = new Set();
    const pushUniqueResult = (entryObj) => {
        if (!entryObj || !entryObj.name) return;
        const normKey = makeMangaKey(entryObj.name).replace(/guar$/, 'guard');
        if (seen.has(normKey)) return;
        seen.add(normKey);
        found.push(entryObj);
    };

    // 0. Se il manga esiste già nella tua libreria locale (anche se col titolo troncato tipo "Guar"), mostralo subito in cima!
    const qLow = q.toLowerCase();
    const qShort = qLow.length > 6 ? qLow.slice(0, -1) : qLow;
    Object.values(state.library || {}).forEach(libIt => {
        if (!state.showNsfw && libIt.is18) return;
        const vars = getSearchVariants(libIt.name).map(v => v.toLowerCase());
        if (vars.some(v => v.includes(qLow) || v.includes(qShort) || qLow.includes(v))) {
            pushUniqueResult(libIt);
        }
    });

    const ratingParam = state.showNsfw ? ALL_MD_RATINGS : 'contentRating[]=safe&contentRating[]=suggestive&contentRating[]=erotica';

    // Query intelligente per MangaWorld / MangaWorldAdult (nel DB alcuni titoli sono troncati a 23 char come "Hypnotist Security Guar")
    const mwQueries = [q];
    if (q.length >= 20) {
        const trunc22 = q.slice(0, 22).trim();
        if (trunc22 && !mwQueries.includes(trunc22)) mwQueries.unshift(trunc22);
        const words = q.split(/\s+/);
        if (words.length >= 3) {
            const twoW = words.slice(0, 2).join(' ');
            if (!mwQueries.includes(twoW)) mwQueries.push(twoW);
        }
    }

    const parseMangaWorldArchiveHtml = (rawHtml, hostOrigin, isAdultSite) => {
        if (!rawHtml) return;
        // Estrae card HTML o Markdown da `/archive?keyword=...`
        const cardRx = /<a[^>]+href=["']((?:https?:\/\/(?:www\.)?mangaworld[a-z.]*)?\/manga\/(\d+\/[a-z0-9-]+))["'][^>]*>([\s\S]{0,600}?)<\/a>/gi;
        let m;
        const localSeenSlug = new Set();
        while ((m = cardRx.exec(rawHtml)) !== null) {
            const slug = m[2];
            if (localSeenSlug.has(slug)) continue;
            const inner = m[3];
            const imgMatch = inner.match(/src=["'](https?:\/\/cdn\.mangaworld[^"']+)["']/i);
            const titleAttr = (m[0].match(/title=["']([^"']+)["']/i)?.[1] || '').trim();
            const cleanInner = inner.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
            const rawTitle = titleAttr || cleanInner || slug.split('/')[1].replace(/-/g, ' ');
            if (!rawTitle || rawTitle.length < 2 || /^(?:leggi|capitolo|manga)$/i.test(rawTitle)) continue;

            // Se abbiamo usato una query accorciata (2 parole), verifica che combaci con la ricerca dell'utente
            if (!doesSlugMatchMangaTitle(rawTitle, slug) && !slug.includes(qLow.split(/\s+/)[0])) continue;
            localSeenSlug.add(slug);

            // Ripara eventuale titolo troncato da MangaWorld (es. "Hypnotist Security Guar" -> "Hypnotist Security Guard")
            const repairedTitle = getSearchVariants(rawTitle)[0] || rawTitle;
            // Cerca anche la cover nelle vicinanze dello slug se l'<a> del titolo era separato dall'<a> dell'immagine
            let coverUrl = imgMatch ? healMangaWorldUrl(imgMatch[1]) : '';
            if (!coverUrl) {
                const pos = Math.max(0, m.index - 700);
                const near = rawHtml.slice(pos, m.index + 700);
                const nearImg = near.match(/https?:\/\/cdn\.mangaworld[a-z.]*\/(?:mangas|volumes)\/[^"'\s<>)]+\.(?:jpg|jpeg|png|webp)/i);
                if (nearImg) coverUrl = healMangaWorldUrl(nearImg[0]);
            }

            pushUniqueResult(normalizeBentoEntry({
                name: repairedTitle,
                urlName: slug,
                mangaPageUrl: `${hostOrigin}/manga/${slug}`,
                coverUrl,
                source: isAdultSite ? 'MangaWorldAdult' : 'MangaWorld',
                is18: isAdultSite,
                latestChapter: '1',
                isPlaceholderCount: true
            }));
        }

        // Fallback formato Jina Markdown `[Titolo](https://www.mangaworld.../manga/1234/slug)`
        const mdRx = /\[([^\]]{2,90})\]\((https?:\/\/(?:www\.)?mangaworld[a-z.]*\/manga\/(\d+\/[a-z0-9-]+))\)/gi;
        while ((m = mdRx.exec(rawHtml)) !== null) {
            const slug = m[3];
            if (localSeenSlug.has(slug)) continue;
            const rawTitle = m[1].replace(/!\[[^\]]*\]\([^)]*\)/g, '').trim() || slug.split('/')[1].replace(/-/g, ' ');
            if (/^capitolo\s*\d+/i.test(rawTitle)) continue;
            localSeenSlug.add(slug);
            const repairedTitle = getSearchVariants(rawTitle)[0] || rawTitle;
            pushUniqueResult(normalizeBentoEntry({
                name: repairedTitle,
                urlName: slug,
                mangaPageUrl: `${hostOrigin}/manga/${slug}`,
                coverUrl: '',
                source: isAdultSite ? 'MangaWorldAdult' : 'MangaWorld',
                is18: isAdultSite,
                latestChapter: '1',
                isPlaceholderCount: true
            }));
        }
    };

    await Promise.allSettled([
        // 1. MangaWorld ITA (.me) Live Archive Search (con mustMatch anti-falso-200)
        (async () => {
            const host = state.activeDomain || 'https://www.mangaworld.me';
            for (const mq of mwQueries.slice(0, 2)) {
                try {
                    const raw = await scrapePageRace(`${host}/archive?keyword=${encodeURIComponent(mq)}`, true, /\/manga\/\d+\/[a-z0-9-]+/i);
                    parseMangaWorldArchiveHtml(raw, host, false);
                } catch (_) {}
                if (found.some(x => x.source === 'MangaWorld')) break;
            }
        })(),

        // 2. MangaWorldAdult ITA (.org) Live Archive Search
        (async () => {
            const vSlug = typeof lookupVerifiedMwAdultSlug === 'function' ? lookupVerifiedMwAdultSlug(q) : '';
            if (vSlug) {
                pushUniqueResult(normalizeBentoEntry({
                    name: getSearchVariants(q)[0] || q,
                    urlName: vSlug,
                    mangaPageUrl: `https://www.mangaworldadult.org/manga/${vSlug}`,
                    source: 'MangaWorldAdult',
                    is18: true,
                    latestChapter: '92',
                    isPlaceholderCount: true
                }));
                return;
            }
            if (!state.showNsfw) return;
            const adultHost = 'https://www.mangaworldadult.org';
            for (const mq of mwQueries.slice(0, 2)) {
                try {
                    const raw = await scrapePageRace(`${adultHost}/archive?keyword=${encodeURIComponent(mq)}`, true, /\/manga\/\d+\/[a-z0-9-]+/i);
                    parseMangaWorldArchiveHtml(raw, adultHost, true);
                } catch (_) {}
                if (found.some(x => x.source === 'MangaWorldAdult')) break;
            }
        })(),

        // 3. MangaDistrict HD & Toonily Manhwa 18+ Search (attivo con 18+ ON — trova tutti i Pornhwa/Manhwa 18+ ENG!)
        (async () => {
            if (!state.showNsfw) return;
            const raw = await scrapePageRace(`https://mangadistrict.com/?s=${encodeURIComponent(q)}&post_type=wp-manga`, true);
            const rx = /href=["'](https?:\/\/mangadistrict\.com\/(?:series|title|read-manga|manga)\/([a-z0-9-_]+)\/?)["'][^>]*>([\s\S]{0,300}?)<\/a>/gi;
            let m;
            const seenMdSlug = new Set();
            while ((m = rx.exec(raw)) !== null) {
                const slug = m[2];
                if (seenMdSlug.has(slug) || /^(?:page|genre|tag|author)/i.test(slug)) continue;
                seenMdSlug.add(slug);
                const imgM = m[3].match(/(?:data-src|src)=["'](https?:\/\/[^"']+\.(?:jpg|jpeg|png|webp)[^"']*)["']/i);
                const pretty = m[3].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() || slug.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
                if (pretty.length < 3) continue;
                pushUniqueResult(normalizeBentoEntry({
                    name: pretty,
                    mangaPageUrl: m[1],
                    coverUrl: imgM ? imgM[1] : '',
                    source: 'MangaDistrict 18+',
                    is18: true,
                    latestChapter: '1',
                    isPlaceholderCount: true
                }));
            }
        })(),

        // 4. MangaDex Universal API
        (async () => {
            const md = await fetchJsonUniversal(`https://api.mangadex.org/manga?title=${encodeURIComponent(q)}&limit=14&includes[]=cover_art&order[relevance]=desc&${ratingParam}`, 6000);
            (md?.data || []).forEach(item => {
                const titles = item.attributes?.title || {};
                const name = titles.en || titles.it || titles['ja-ro'] || Object.values(titles)[0] || 'Manga';
                const covRel = (item.relationships || []).find(r => r.type === 'cover_art');
                const fileName = covRel?.attributes?.fileName;
                const coverUrl = fileName ? `https://wsrv.nl/?url=${encodeURIComponent(`https://uploads.mangadex.org/covers/${item.id}/${fileName}.256.jpg`)}&output=webp` : '';
                const isEr = ['erotica', 'pornographic'].includes(item.attributes?.contentRating);
                const entry = normalizeBentoEntry({
                    name,
                    coverUrl,
                    source: 'MangaDex',
                    is18: isEr,
                    latestChapter: item.attributes?.lastChapter || 1,
                    isPlaceholderCount: !item.attributes?.lastChapter
                });
                entry.mdUuid = item.id;
                pushUniqueResult(entry);
            });
        })(),

        // 5. AniList GraphQL (FIX CRITICO: quando 18+ è ON, NON filtrare `isAdult: true` che nascondeva i non-adult, ma ometti il filtro così trova SIA normali SIA 18+!)
        (async () => {
            const adultFilterArg = state.showNsfw ? '' : ',isAdult:false';
            const r = await timedFetch('https://graphql.anilist.co', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    query: `query($s:String){Page(page:1,perPage:14){media(type:MANGA,search:$s${adultFilterArg}){title{english romaji} coverImage{large} chapters isAdult}}}`,
                    variables: { s: q }
                })
            }, 5000);
            const j = await r.json();
            (j?.data?.Page?.media || []).forEach(m => {
                const t = m.title?.english || m.title?.romaji;
                if (t) {
                    pushUniqueResult(normalizeBentoEntry({
                        name: t,
                        coverUrl: m.coverImage?.large || '',
                        source: 'Multi-Source',
                        is18: Boolean(m.isAdult),
                        latestChapter: m.chapters || 1,
                        isPlaceholderCount: !m.chapters
                    }));
                }
            });
        })(),

        // 6. WeebCentral HD Live Search
        (async () => {
            const raw = await scrapePageRace(`https://weebcentral.com/search/data?author=&text=${encodeURIComponent(q)}&sort=Best+Match&order=Descending&official=Any&anime=Any&adult=Any&display_mode=Full+Display`, true);
            const rx = /href=["'](?:https?:\/\/weebcentral\.com)?\/series\/([0-9A-Z]{26})\/([a-z0-9-]+)["'][\s\S]{0,240}?<\/a>/gi;
            let m;
            const seenWc = new Set();
            while ((m = rx.exec(raw)) !== null && seenWc.size < 8) {
                const wcId = m[1];
                if (seenWc.has(wcId)) continue;
                seenWc.add(wcId);
                const pretty = m[2].replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
                const entry = normalizeBentoEntry({
                    name: pretty,
                    coverUrl: `https://temp.compsci88.com/cover/normal/${wcId}.webp`,
                    source: 'WeebCentral HD',
                    latestChapter: '1',
                    isPlaceholderCount: true
                });
                pushUniqueResult(entry);
            }
        })()
    ]);

    if (found.length) {
        renderExploreCards('exploreSearchGrid', found);
    } else {
        const hint18 = !state.showNsfw
            ? `<div class="mt-3"><button onclick="toggleNsfwGlobal(); executeLiveSearch();" class="px-4 py-2 rounded-xl bg-rose-500/20 border border-rose-500/50 text-rose-300 font-extrabold text-xs">🔞 Attiva 18+ ON e Riprova Ricerca (include MangaWorldAdult & MangaDistrict)</button></div>`
            : '';
        grid.innerHTML = `<div class="col-span-full py-10 text-center text-xs text-zinc-400">Nessun manga trovato per "${q}".${hint18}</div>`;
    }
}

function clearExploreSearch() {
    exploreFilterState.activeCatId = '';
    renderExploreCategoriesBar();
    document.getElementById('exploreSearchInput').value = '';
    document.getElementById('exploreSearchSection').classList.add('hidden');
    document.getElementById('exploreHomeRows').classList.remove('hidden');
}

// Calendario Settimanale Uscite Simulpub & Serie Seguite
const KNOWN_RELEASE_DAYS = {
    "one piece": { dow: 0, label: "Domenica • 17:00 (Jump)" },
    "jujutsu kaisen": { dow: 0, label: "Domenica (Shonen Jump)" },
    "kagurabachi": { dow: 0, label: "Domenica • 17:00 (Jump)" },
    "sakamoto days": { dow: 0, label: "Domenica • 17:00" },
    "chainsaw man": { dow: 2, label: "Martedì • 17:00 (Jump+)" },
    "kaiju no. 8": { dow: 4, label: "Giovedì (Jump+)" },
    "dandadan": { dow: 1, label: "Lunedì • 17:00" },
    "solo leveling: ragnarok": { dow: 3, label: "Mercoledì (Webtoon KR)" },
    "solo leveling: arise": { dow: 4, label: "Giovedì" },
    "tower of god": { dow: 0, label: "Domenica (Webtoon)" },
    "detective conan": { dow: 2, label: "Martedì (Shonen Sunday)" },
    "hajime no ippo": { dow: 2, label: "Martedì (Magazine)" },
    "mf ghost": { dow: 0, label: "Domenica (Young Magazine)" },
    "boruto: two blue vortex": { monthlyDay: 20, label: "20 del Mese (V-Jump)" },
    "dragon ball super": { monthlyDay: 20, label: "20 del Mese (V-Jump)" }
};

function renderWeeklyReleaseCalendar() {
    const strip = document.getElementById('weeklyScheduleStrip');
    const todayLbl = document.getElementById('calendarTodayLabel');
    if (!strip) return;

    const now = new Date();
    const todayDow = now.getDay(); // 0=Dom .. 6=Sab
    const dayNames = ['Domenica', 'Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato'];
    if (todayLbl) todayLbl.textContent = `Oggi: ${dayNames[todayDow]} ${now.getDate()}/${now.getMonth() + 1}`;

    const activeSeries = Object.values(state.library || {}).filter(it => (it.status === 'reading' || it.hasNewChapter) && (state.showNsfw || !it.is18));
    const cards = activeSeries.map(it => {
        const low = it.name.toLowerCase().trim();
        const sched = KNOWN_RELEASE_DAYS[low];
        let diffDays = 3;
        let badgeTxt = 'In Corso';
        if (sched) {
            if (typeof sched.dow === 'number') {
                diffDays = (sched.dow - todayDow + 7) % 7;
                badgeTxt = diffDays === 0 ? '🔥 ESCE OGGI!' : (diffDays === 1 ? '⏳ Domani' : `Tra ${diffDays}g (${dayNames[sched.dow].slice(0, 3)})`);
            } else if (sched.monthlyDay) {
                const curD = now.getDate();
                diffDays = curD <= sched.monthlyDay ? (sched.monthlyDay - curD) : (30 - curD + sched.monthlyDay);
                badgeTxt = diffDays === 0 ? '🔥 ESCE OGGI!' : `Mensile • -${diffDays}g`;
            }
        } else {
            const pseudoDow = (low.charCodeAt(0) + low.length) % 7;
            diffDays = (pseudoDow - todayDow + 7) % 7;
            badgeTxt = diffDays === 0 ? '⚡ Check Oggi' : `${dayNames[pseudoDow]}`;
        }
        return { it, diffDays, badgeTxt, sub: sched?.label || 'Monitorato dal Radar' };
    }).sort((a, b) => a.diffDays - b.diffDays);

    strip.innerHTML = cards.slice(0, 12).map(({ it, diffDays, badgeTxt, sub }) => {
        const cov = state.coverCache?.[it.name] || wrapCoverWithWsrv(it.coverUrl) || buildCleanInitialCard(it.name);
        return `
            <div onclick="openMangaByKey('${it.key}')" class="min-w-[205px] max-w-[220px] bg-oled border ${diffDays === 0 ? 'border-emerald-400 shadow-lg shadow-emerald-500/10' : 'border-zinc-800'} hover:border-violet-500 rounded-2xl p-2.5 flex items-center gap-2.5 cursor-pointer shrink-0 transition">
                <img src="${cov}" loading="lazy" referrerpolicy="no-referrer" onerror="this.src='${buildCleanInitialCard(it.name)}'" class="w-11 h-15 object-cover rounded-xl border border-zinc-800 shrink-0">
                <div class="min-w-0 flex-1">
                    <span class="inline-block px-1.5 py-0.5 rounded ${diffDays === 0 ? 'bg-emerald-500 text-zinc-950' : 'bg-violet-500/20 text-violet-300'} text-[9px] font-extrabold">${badgeTxt}</span>
                    <p class="text-xs font-extrabold text-white truncate mt-1">${it.name}</p>
                    <p class="text-[10px] text-zinc-400 truncate">${sub}</p>
                </div>
            </div>
        `;
    }).join('');
}

// Radar Novità & Controllo Nuovi Capitoli Reali
function renderUpdatesFeed() {
    renderWeeklyReleaseCalendar();
    const box = document.getElementById('updatesFeedList');
    const newItems = Object.values(state.library)
        .filter(x => (state.showNsfw || !x.is18) && (x.hasNewChapter || x.status === 'reading'))
        .sort((a, b) => (b.hasNewChapter ? 1 : 0) - (a.hasNewChapter ? 1 : 0));

    box.innerHTML = newItems.map(item => {
        const nextCh = item.lastReadNum > 0 ? Math.min(Math.floor(item.lastReadNum) + 1, item.latestNum || item.lastReadNum + 1) : 1;
        return `
            <div class="bg-surface border ${item.hasNewChapter ? 'border-emerald-500/40' : 'border-zinc-800'} rounded-2xl p-3.5 flex items-center justify-between gap-3">
                <div class="flex items-center gap-3 min-w-0 cursor-pointer" onclick="openMangaByKey('${item.key}')">
                    <img src="${state.coverCache?.[item.name] || wrapCoverWithWsrv(item.coverUrl) || buildCleanInitialCard(item.name)}" referrerpolicy="no-referrer" onerror="this.src='${buildCleanInitialCard(item.name)}'" class="w-12 h-16 object-cover rounded-xl shrink-0 border border-zinc-800">
                    <div class="min-w-0">
                        <div class="flex items-center gap-1.5">
                            ${item.hasNewChapter ? '<span class="px-1.5 py-0.5 rounded bg-emerald-500 text-zinc-950 text-[9px] font-extrabold">NUOVO</span>' : ''}
                            <h4 class="font-bold text-sm text-white truncate">${item.name}</h4>
                        </div>
                        <p class="text-xs text-zinc-300 mt-0.5">
                            Segno: <strong class="text-violet-300">Cap. ${item.lastReadNum}</strong> • Ultimo: <strong class="text-emerald-400">Cap. ${item.latestNum}</strong>
                        </p>
                    </div>
                </div>
                <button onclick="quickReadFromCard('${item.key}', ${nextCh})" class="px-3.5 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-extrabold text-xs shrink-0">
                    ▶ Cap. ${nextCh}
                </button>
            </div>
        `;
    }).join('');
}

async function checkRealLibraryUpdates() {
    const btn = document.getElementById('btnRunLiveRadar');
    const box = document.getElementById('radarProgressBox');
    const stepTxt = document.getElementById('radarStepText');
    const stepPct = document.getElementById('radarStepPct');
    const bar = document.getElementById('radarBar');

    btn.disabled = true;
    box.classList.remove('hidden');

    // Scansiona TUTTA la lista In Lettura in batch paralleli da 4 serie alla volta (3x più veloce!)
    const readingList = Object.values(state.library).filter(x => x.status === 'reading');
    const total = Math.max(1, readingList.length);
    const BATCH_SIZE = 4;
    let foundNew = 0;

    for (let i = 0; i < readingList.length; i += BATCH_SIZE) {
        const batch = readingList.slice(i, i + BATCH_SIZE);
        const doneCount = Math.min(readingList.length, i + batch.length);
        const pct = Math.round((doneCount / total) * 100);
        stepTxt.textContent = `Batch parallelo (${doneCount}/${total}): ${batch.map(b => b.name).join(', ')}...`;
        stepPct.textContent = `${pct}%`;
        bar.style.width = `${pct}%`;

        await Promise.allSettled(batch.map(async (m) => {
            try {
                const [mdRes, mwRes, wcRes] = await Promise.allSettled([
                    runEngineAMangaDex(m),
                    runEngineBMangaWorld(m),
                    runEngineEWeebCentralAndNato(m)
                ]);
                const allChs = [
                    ...(mdRes.status === 'fulfilled' ? mdRes.value : []),
                    ...(mwRes.status === 'fulfilled' ? mwRes.value : []),
                    ...(wcRes.status === 'fulfilled' ? wcRes.value : [])
                ];
                if (allChs.length > 0) {
                    const maxC = Math.max(...allChs.map(c => c.chapNum));
                    if (maxC > m.latestNum) {
                        m.latestNum = maxC;
                        if (m.latestNum > m.lastReadNum) { m.hasNewChapter = true; foundNew++; }
                    }
                }
            } catch (_) {}
        }));
    }

    saveState();
    renderUpdatesFeed();
    renderLibrary();
    btn.disabled = false;
    box.classList.add('hidden');
    document.getElementById('radarLastSync').textContent = `Aggiornato alle ${new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}`;
    showToast('Radar Capitoli Completato', foundNew > 0 ? `🔔 Trovati nuovi capitoli per ${foundNew} serie!` : 'Tutte le serie in lettura sono aggiornate.');
}

// Gestione Fonti & Toggle Attivazione Motori
function setSrcFilter(f) {
    state.srcFilter = f;
    ['all', 'direct', 'it', 'en'].forEach(k => {
        const el = document.getElementById(`sf-${k}`);
        if (!el) return;
        el.className = k === f
            ? 'px-3 py-1.5 rounded-xl text-xs font-bold bg-violet-600 text-white shrink-0'
            : 'px-3 py-1.5 rounded-xl text-xs font-bold bg-surface border border-zinc-800 text-zinc-300 shrink-0';
    });
    renderSources();
}

function toggleSourceEnabled(srcId) {
    state.disabledSources[srcId] = !state.disabledSources[srcId];
    saveState();
    renderSources();
    showToast(' Impostazioni Fonti', state.disabledSources[srcId] ? 'Fonte disattivata nella ricerca automatica' : 'Fonte attivata nel motore universale');
}

function renderSources() {
    const q = (document.getElementById('srcSearchInput').value || '').trim().toLowerCase();
    const list = [...ALL_SOURCES_CATALOG, ...state.dynamicSources].filter(s => {
        if (!state.showNsfw && s.nsfw) return false;
        if (state.srcFilter === 'direct' && !s.directScan) return false;
        if (state.srcFilter === 'it' && s.lang !== 'it') return false;
        if (state.srcFilter === 'en' && s.lang !== 'en') return false;
        if (q && !s.name.toLowerCase().includes(q) && !s.domain.toLowerCase().includes(q)) return false;
        return true;
    });

    document.getElementById('sourcesGrid').innerHTML = list.map(s => {
        const enabled = !state.disabledSources[s.id];
        return `
            <div class="bg-surface border ${enabled ? 'border-zinc-800' : 'border-zinc-900 opacity-60'} rounded-2xl p-3.5 flex items-center justify-between gap-3">
                <div class="min-w-0">
                    <div class="flex flex-wrap items-center gap-1.5">
                        <span class="font-bold text-sm text-white">${s.flag} ${s.name}</span>
                        ${s.directScan ? '<span class="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-extrabold">⚡ IN-APP ENGINE</span>' : ''}
                        ${s.nsfw ? '<span class="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[10px] font-extrabold">18+</span>' : ''}
                    </div>
                    <p class="text-xs text-zinc-400 truncate mt-0.5">${s.domain}</p>
                </div>
                <div class="flex items-center gap-1.5 shrink-0">
                    ${s.directScan ? `<button onclick="testSingleSourceEngine('${s.id}')" class="px-2.5 py-1.5 rounded-xl bg-violet-600/25 hover:bg-violet-600 border border-violet-500/40 text-violet-200 hover:text-white text-[11px] font-extrabold transition" title="Testa in diretta questo estrattore">🧪 Test</button>` : ''}
                    <button onclick="toggleSourceEnabled('${s.id}')" class="px-3 py-1.5 rounded-xl text-xs font-extrabold transition ${enabled ? 'bg-emerald-500/20 border border-emerald-500/40 text-emerald-300' : 'bg-oled border border-zinc-700 text-zinc-400'}">
                        ${enabled ? 'Attiva' : 'Off'}
                    </button>
                    <a href="${s.searchUrl.replace('{q}', 'One+Piece').replace('{q_slug}', 'one_piece')}" target="_blank" rel="noopener noreferrer" class="p-2 rounded-xl bg-oled border border-zinc-800 hover:border-violet-500 text-zinc-300" title="Apri portale">
                        <i data-lucide="external-link" class="w-3.5 h-3.5"></i>
                    </a>
                </div>
            </div>
        `;
    }).join('');
    refreshIconsFast();
}

async function syncGithubReposLive() {
    showToast('GitHub Repository', 'Sincronizzazione indice estensioni IT/EN...');
    try {
        const json = await fetchJsonUniversal('https://kodjodevf.github.io/mangayomi-extensions/index.json', 6500);
        if (Array.isArray(json) && json.length) {
            const box = document.getElementById('ghRepoBox');
            const itemsEl = document.getElementById('ghRepoItems');
            box.classList.remove('hidden');
            const sub = json.filter(x => x.lang === 'it' || x.lang === 'en').slice(0, 80);
            document.getElementById('ghRepoTitle').textContent = `✓ ${json.length} Estensioni Trovate (${sub.length} IT/EN)`;
            itemsEl.innerHTML = sub.map(ext => {
                const bUrl = (ext.baseUrl || ext.sourceUrl || '').split(',')[0].trim();
                const enc = encodeURIComponent(JSON.stringify({ name: ext.name, lang: ext.lang, baseUrl: bUrl }));
                return `
                    <div class="flex items-center justify-between bg-oled border border-zinc-800 rounded-xl px-3 py-2 text-xs">
                        <span class="text-white font-semibold truncate">${ext.lang === 'it' ? '🇮🇹' : '🇬🇧'} ${ext.name} <span class="text-zinc-500 font-mono">${bUrl}</span></span>
                        <button onclick="addGhExt('${enc}')" class="px-2.5 py-1 rounded-lg bg-violet-600 text-white font-bold text-[11px] shrink-0">+ Aggiungi</button>
                    </div>
                `;
            }).join('');
        }
    } catch (_) {
        showToast('Fonti Attive', 'Tutte le 38+ sorgenti principali sono già operative.');
    }
}

function addGhExt(enc) {
    try {
        const e = JSON.parse(decodeURIComponent(enc));
        const id = 'dyn_' + e.name.replace(/\W+/g, '').toLowerCase();
        if (!state.dynamicSources.some(x => x.id === id)) {
            state.dynamicSources.push({
                id,
                name: e.name,
                lang: e.lang === 'it' ? 'it' : 'en',
                flag: e.lang === 'it' ? '🇮🇹' : '🇬🇧',
                domain: e.baseUrl.replace(/^https?:\/\//, ''),
                directScan: false,
                nsfw: false,
                searchUrl: `${e.baseUrl.replace(/\/$/, '')}/?s={q}`
            });
            saveState();
            renderSources();
            showToast('Fonte Aggiunta', `${e.name} salvata nel tuo catalogo.`);
        }
    } catch (_) {}
}

// Import / Export JSON MangaBento & Download App Standalone
function parseMangaBentoJsonOrText(rawText) {
    const imported = [];
    try {
        const j = kfSanitizeDeep(JSON.parse(rawText));
        if (Array.isArray(j.library)) {
            j.library.forEach(item => imported.push(normalizeBentoEntry(item)));
            return imported;
        }
        if (j.library && typeof j.library === 'object') {
            Object.values(j.library).forEach(item => imported.push(normalizeBentoEntry(item)));
            return imported;
        }
        if (Array.isArray(j)) {
            j.forEach(item => imported.push(normalizeBentoEntry(item)));
            return imported;
        }
    } catch (_) {
        rawText.split(/\r?\n/).forEach(line => {
            const clean = line.trim();
            if (!clean) return;
            const m = clean.match(/^(.*?)(?:\s+(\d+(?:\.\d+)?))?$/);
            if (m && m[1].trim()) {
                const ch = m[2] || '0';
                imported.push(normalizeBentoEntry({
                    name: m[1].trim(),
                    source: 'MangaWorld',
                    lastReadChapter: ch,
                    isReading: parseFloat(ch) > 0
                }));
            }
        });
    }
    return imported;
}

function importFromTextarea() {
    const txt = document.getElementById('bentoJsonInput').value.trim();
    if (!txt) {
        showToast('Importazione', 'Incolla prima il JSON di MangaBento.');
        return;
    }
    const parsed = parseMangaBentoJsonOrText(txt);
    if (!parsed.length) {
        showToast('Errore JSON', 'Formato non riconosciuto.');
        return;
    }
    parsed.forEach(item => { state.library[item.key] = item; });
    saveState();
    renderLibrary();
    renderUpdatesFeed();
    document.getElementById('bentoJsonInput').value = '';
    switchTab('library');
    showToast('Libreria Aggiornata', `${parsed.length} manga importati e collegati al motore universale!`);
}

function handleJsonFileUpload(ev) {
    const f = ev.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
        document.getElementById('bentoJsonInput').value = String(reader.result || '');
        importFromTextarea();
    };
    reader.readAsText(f);
}

function exportKomaFlowJson() {
    const payload = {
        komaflowV6: true,
        exportedAt: new Date().toISOString(),
        library: state.library,
        coverCache: state.coverCache,
        resolvedSlugs: state.resolvedSlugs,
        dynamicSources: state.dynamicSources
    };
    downloadBlob(JSON.stringify(payload, null, 2), `komaflow-v12-backup-${new Date().toISOString().slice(0, 10)}.json`, 'application/json');
    showToast('Backup Esportato', 'File KomaFlow .JSON salvato.');
}

function exportMangaBentoCompatibleJson() {
    const bentoPayload = {
        appKey: 'manga-bento',
        exportedBy: 'KomaFlow v11',
        library: Object.values(state.library).map(it => ({
            manga: {
                name: it.name,
                urlName: it.urlName || '',
                coverUrl: it.coverUrl || '',
                mangaPageUrl: it.mangaPageUrl || '',
                source: it.source || 'MangaWorld',
                is18: Boolean(it.is18)
            },
            isReading: Boolean(it.status === 'reading'),
            hasNewChapter: Boolean(it.hasNewChapter),
            latestChapter: String(it.latestNum || '0'),
            lastReadChapter: it.lastReadNum > 0 ? `Capitolo ${it.lastReadNum}` : '0',
            readerPreference: 'vertical'
        })),
        sources: ALL_SOURCES_CATALOG.map(s => s.name)
    };
    downloadBlob(JSON.stringify(bentoPayload, null, 2), `mangabento-export-${new Date().toISOString().slice(0, 10)}.json`, 'application/json');
    showToast('Esportato', 'File compatibile MangaBento scaricato.');
}

function resetToUserMangaBento() {
    loadDefaultUserLibrary();
    renderLibrary();
    renderUpdatesFeed();
    switchTab('library');
    showToast('Libreria Ripristinata', 'Ricaricate tutte le tue 64 serie originali.');
}

async function copyTextSafe(text, toastTitle, toastMsg) {
    try {
        await navigator.clipboard.writeText(text);
        showToast(toastTitle, toastMsg);
    } catch (_) {
        const ta = document.createElement('textarea');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
        showToast(toastTitle, toastMsg);
    }
}

function copyRepoPagesUrl() {
    copyTextSafe('https://badas-zanna.github.io/Komaflow/', 'URL GitHub Pages Copiato! 📋', 'Incollalo su PWABuilder.com per generare l’APK sicuro.');
}

function copyBubblewrapCmd() {
    const cmd = 'npx @bubblewrap/cli init --manifest=https://badas-zanna.github.io/Komaflow/manifest.json && npx @bubblewrap/cli build';
    copyTextSafe(cmd, 'Comando Bubblewrap Copiato! 💻', 'Eseguilo nel terminale per compilare l’APK firmato in locale.');
}

function getKfWorkerScript() {
    const origin = (function () { try { return new URL(getPublicAppBaseUrl()).origin; } catch (_) { return 'https://badas-zanna.github.io'; } })();
    return `// KomaFlow Proxy personale v13.0 Endgame (Cloudflare Workers, piano gratuito)
// Accetta richieste SOLO dalla tua app e SOLO verso i siti manga elencati.
const ALLOWED_ORIGINS = ["${origin}", "http://localhost:8080", "http://127.0.0.1:8080"];
const ALLOWED_HOST_KEYWORDS = [
  "mangaworld", "mangadex", "mangapill", "readdetectiveconan", "weebcentral", "natomanga", "manganato",
  "mangakatana", "mangabuddy", "bato.", "batoto", "novelcool", "mangadistrict", "manga18", "manhwa18",
  "toonily", "mangaforfree", "yaoiscan", "mangaread", "harimanga", "manhuaplus", "aquamanga", "manhwafull",
  "anilist.co", "wsrv.nl", "mangaplus"
];

export default {
  async fetch(request) {
    const origin = request.headers.get("Origin") || "";
    const originOk = !origin || ALLOWED_ORIGINS.includes(origin);
    const cors = {
      "Access-Control-Allow-Origin": originOk && origin ? origin : ALLOWED_ORIGINS[0],
      "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
      "Access-Control-Allow-Headers": "*",
      "Access-Control-Expose-Headers": "x-kf-blocked, x-kf-upstream-status, x-kf-final-url",
      "Vary": "Origin"
    };
    if (request.method === "OPTIONS") return new Response(null, { headers: cors });
    if (!originOk) return new Response("Origin non consentita", { status: 403, headers: cors });

    const target = new URL(request.url).searchParams.get("url");
    if (!target) return new Response("KomaFlow Worker attivo v13.0 Endgame", { status: 200, headers: cors });

    let tu;
    try { tu = new URL(target); } catch (e) { return new Response("URL non valido", { status: 400, headers: cors }); }
    if (!/^https?:$/.test(tu.protocol) || !ALLOWED_HOST_KEYWORDS.some(k => tu.hostname.includes(k))) {
      return new Response("Dominio non consentito", { status: 403, headers: cors });
    }

    const isImage = /\\.(jpe?g|png|webp|gif|avif)(\\?|$)/i.test(tu.pathname);
    const isMwAdult = tu.hostname.includes("mangaworldadult");
    const isMw = tu.hostname.includes("mangaworld");
    const refererOrigin = isMwAdult
      ? "https://www.mangaworldadult.org/"
      : (tu.hostname.startsWith("cdn.mangaworld") ? "https://www.mangaworld.me/" : (tu.origin + "/"));
    const upHeaders = {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      "Accept": isImage ? "image/avif,image/webp,image/apng,image/*,*/*;q=0.8" : (request.headers.get("Accept") || "text/html,application/xhtml+xml,application/json,*/*"),
      "Accept-Language": "it-IT,it;q=0.9,en-US;q=0.8,en;q=0.7",
      "Referer": refererOrigin
    };
    if (isMw) {
      upHeaders["Cookie"] = "adult=1; age_verified=1; over18=1; is_adult=1; mw_adult=1; consensus=1";
    }
    const upstream = await fetch(tu.toString(), {
      headers: upHeaders,
      redirect: "follow",
      cf: { cacheTtl: isImage ? 86400 : 120, cacheEverything: isImage }
    });

    const h = new Headers(upstream.headers);
    Object.entries(cors).forEach(([k, v]) => h.set(k, v));
    ["content-security-policy", "x-frame-options", "set-cookie"].forEach(k => h.delete(k));
    h.set("x-kf-upstream-status", String(upstream.status));
    if (upstream.url) h.set("x-kf-final-url", upstream.url);
    if (upstream.headers.get("cf-mitigated") === "challenge" || ((upstream.status === 403 || upstream.status === 503) && !isImage)) {
      h.set("x-kf-blocked", "1");
    }
    return new Response(upstream.body, { status: upstream.status, headers: h });
  }
};`;
}

function copyCloudflareWorkerCode() {
    copyTextSafe(getKfWorkerScript(), 'Worker copiato! ⚡', 'Ora incollalo in Cloudflare (Workers & Pages) e premi Deploy. Poi incolla qui il tuo indirizzo .workers.dev.');
}

async function testCfWorker() {
    const line = document.getElementById('cfWorkerStatusLine');
    const setLine = (txt, cls) => { if (line) { line.className = 'text-[11px] font-mono font-bold ' + cls; line.textContent = txt; } };
    const base = (state.cfWorkerUrl || '').trim();
    if (!base) { setLine('Prima incolla e salva l’indirizzo del tuo Worker.', 'text-amber-300'); return; }
    setLine('Test in corso...', 'text-zinc-300');
    try {
        const r1 = await timedFetch(buildCfWorkerProxyUrl('https://api.mangadex.org/ping'), {}, 9000);
        const t1 = (await r1.text()).trim();
        const up = r1.headers.get('x-kf-upstream-status');
        if (up === null) {
            const preview = t1.slice(0, 40).replace(/\s+/g, ' ');
            setLine('❌ Indirizzo raggiunto, ma NON è il codice KomaFlow (risposta: "' + preview + '"). Apri il Worker → Edit code → cancella tutto → incolla il codice copiato → Deploy.', 'text-rose-300');
            return;
        }
        if (up !== '200') {
            setLine('⚠️ Il Worker KomaFlow funziona, ma MangaDex ha risposto ' + up + '. Riprova tra poco.', 'text-amber-300');
            return;
        }
    } catch (e) {
        kfLog('test-worker', e);
        setLine('❌ Worker non raggiungibile: controlla l’indirizzo (https://nome.account.workers.dev) e che sia stato "Deployato".', 'text-rose-300');
        return;
    }
    let mwMsg = '';
    try {
        const dom = state.activeDomain || 'https://www.mangaworld.me';
        const r2 = await timedFetch(buildCfWorkerProxyUrl(dom + '/'), {}, 9000);
        const t2 = await r2.text();
        if (r2.headers.get('x-kf-blocked') || !r2.ok || /Just a moment|cf-browser-verification|Attention Required/i.test(t2)) {
            mwMsg = ' ⚠️ MangaWorld blocca anche il tuo Worker in questo momento: usa "Apri sul sito" dal lettore per i capitoli protetti.';
        } else {
            mwMsg = ' ✅ MangaWorld raggiungibile.';
        }
    } catch (_) { mwMsg = ' ⚠️ MangaWorld non ha risposto in tempo.'; }
    setLine('✅ Ponte attivo e funzionante.' + mwMsg, 'text-emerald-400');
}

function openWorkerSetup() {
    try { closeReader(); } catch (_) {}
    switchTab('backup');
    setTimeout(() => { document.getElementById('cfWorkerCard')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 120);
}

function renderDiagnostics() {
    const box = document.getElementById('kfDiagBox');
    if (!box) return;
    const okInp = document.getElementById('ocrKeyInput');
    if (okInp && document.activeElement !== okInp) okInp.value = state.ocrSpaceKey || '';
    const f = window.kfLastScrapeFail;
    let used = 0;
    try { used = (localStorage.getItem(STORAGE_KEY) || '').length; } catch (_) {}
    const lines = [
        `Versione app: ${KF_VERSION} (Auto-Update Zero-Touch ATTIVO)`,
        `Mirror attivi: ${(state.activeDomain || 'https://www.mangaworld.me').replace('https://', '')} | ${(state.activeAdultDomain || 'https://www.mangaworldadult.org').replace('https://', '')}`,
        `Ponte Worker: ${state.cfWorkerUrl ? 'impostato' : 'non impostato'}`,
        `Spazio salvataggi: ${(used / 1024).toFixed(0)} KB su ~5000 KB`,
        f ? `Ultimo blocco lettura: ${f.host} → ${f.reason === 'blocked' ? 'protezione anti-bot' : 'proxy non raggiungibili'} (${new Date(f.ts).toLocaleTimeString('it-IT')})` : 'Ultimo blocco lettura: nessuno',
        '',
        ...(kfErrorLog.length ? kfErrorLog.slice(-20).reverse().map(e => `${e.t} [${e.where}] ${e.msg}`) : ['Nessun errore registrato.'])
    ];
    box.textContent = lines.join('\n');
}

async function kfProbeNodes() {
    const box = document.getElementById('kfDiagBox');
    if (!box) return;
    box.textContent = 'Test in corso (circa 25 secondi)...';
    const targets = ['https://www.mangaworldadult.org/manga/4694/hypnotist-security-guar', 'https://www.mangaworld.me/manga/1708/one-piece'];
    const out = ['TEST FONTI ' + new Date().toLocaleTimeString('it-IT') + ' (app v' + KF_VERSION + ')'];
    for (const t of targets) {
        out.push('', '# ' + t);
        const nodes = [];
        const cf = buildCfWorkerProxyUrl(t);
        if (cf) nodes.push(['Worker', cf, {}]);
        nodes.push(['Jina', 'https://r.jina.ai/' + t, { 'Accept': 'text/plain' }]);
        nodes.push(['Jina-browser', 'https://r.jina.ai/' + t, { 'Accept': 'text/plain', 'X-Engine': 'browser', 'X-No-Cache': 'true' }]);
        nodes.push(['CodeTabs', 'https://api.codetabs.com/v1/proxy?quest=' + encodeURIComponent(t), {}]);
        nodes.push(['AllOrigins', 'https://api.allorigins.win/raw?url=' + encodeURIComponent(t), {}]);
        nodes.push(['CorsProxy', 'https://corsproxy.io/?url=' + encodeURIComponent(t), {}]);
        nodes.push(['cors.eu.org', 'https://cors.eu.org/' + t, {}]);
        const res = await Promise.all(nodes.map(async ([n, u, h]) => {
            const t0 = Date.now();
            try {
                const r = await timedFetch(u, { headers: h }, n === 'Jina-browser' ? 24000 : 10000);
                const txt = await r.text();
                const chall = /Just a moment|Attention Required|cf-browser-verification|Verify you are human|Checking your browser|Un attimo/i.test(txt);
                const chLinks = (txt.match(/\/read\/[a-z0-9]{8,}/gi) || []).length;
                return `${n}: HTTP ${r.status}, ${txt.length} byte, ${chall ? 'ANTI-BOT' : (chLinks ? chLinks + ' capitoli ITA OK' : '0 capitoli')}, ${Date.now() - t0}ms`;
            } catch (e) {
                return `${n}: errore ${(e && e.name) || 'rete'} (${Date.now() - t0}ms)`;
            }
        }));
        out.push(...res);
    }
    box.textContent = out.join('\n');
}

function saveOcrKey() {
    const v = (document.getElementById('ocrKeyInput')?.value || '').trim();
    state.ocrSpaceKey = v;
    saveState();
    showToast(v ? 'Chiave OCR salvata' : 'Chiave OCR rimossa', v ? 'La traduzione del capitolo userà la tua chiave personale.' : 'Uso la chiave pubblica di prova (più lenta, con limiti).');
}

function copyDiagnostics() {
    renderDiagnostics();
    copyTextSafe(document.getElementById('kfDiagBox')?.textContent || '', 'Diagnostica copiata', 'Incollala in chat per farmi vedere cosa non va.');
}

function syncCfWorkerUi() {
    const inp = document.getElementById('cfWorkerUrlInput');
    const line = document.getElementById('cfWorkerStatusLine');
    if (inp) inp.value = state.cfWorkerUrl || '';
    if (line) {
        if (state.cfWorkerUrl) {
            line.className = 'text-[11px] text-emerald-400 font-mono font-bold';
            line.textContent = `✓ Ponte Cloudflare Worker ATTIVO: ${state.cfWorkerUrl}`;
        } else {
            line.className = 'text-[11px] text-zinc-400 font-mono';
            line.textContent = 'Stato ponte personale: non impostato (si usano solo i proxy pubblici, che i siti protetti spesso bloccano)';
        }
    }
}

function saveCfWorkerUrl() {
    const val = (document.getElementById('cfWorkerUrlInput')?.value || '').trim().replace(/\/+$/, '');
    if (!val || !val.startsWith('http')) {
        showToast('URL Worker non valido', 'Inserisci un URL valido tipo https://komaflow.tuonome.workers.dev');
        return;
    }
    state.cfWorkerUrl = val;
    saveState();
    syncCfWorkerUi();
    showToast('Cloudflare Worker Attivato! ⚡', 'Tutte le richieste scan ora usano il tuo ponte privato come priorità #1.');
}

function clearCfWorkerUrl() {
    state.cfWorkerUrl = '';
    saveState();
    syncCfWorkerUi();
    showToast('Ponte Resettato', 'Ripristinati i nodi multi-race standard.');
}

// Cloud Sync Zero-Account tramite GitHub Gist Segreto
function syncCloudAndAniListUi() {
    const gTok = document.getElementById('gistTokenInput');
    const gId = document.getElementById('gistIdInput');
    const gAuto = document.getElementById('gistAutoSyncToggle');
    const gStat = document.getElementById('gistSyncStatusText');
    if (gTok) gTok.value = state.gistToken || '';
    if (gId) gId.value = state.gistId || '';
    if (gAuto) gAuto.checked = Boolean(state.gistAutoSync);
    if (gStat) {
        gStat.textContent = state.gistId
            ? `✓ Gist Segreto Collegato: ${state.gistId.slice(0, 10)}... ${state.gistAutoSync ? '(Auto-Sync ON)' : ''}`
            : 'Gist Cloud: Inserisci un Token GitHub (scope: gist) per attivarlo';
        gStat.className = state.gistId ? 'text-[11px] text-emerald-400 font-mono truncate font-bold' : 'text-[11px] text-zinc-500 font-mono truncate';
    }

    const alTok = document.getElementById('anilistTokenInput');
    const alStat = document.getElementById('anilistStatusText');
    if (alTok) alTok.value = state.anilistToken || '';
    if (alStat) {
        alStat.textContent = state.anilistToken ? '✓ AniList Auto-Tracker ATTIVO' : 'AniList Sync: Disattivato';
        alStat.className = state.anilistToken ? 'text-[11px] text-sky-400 font-mono font-bold' : 'text-[11px] text-zinc-500 font-mono';
    }
}

function toggleGistAutoSync(checked) {
    state.gistAutoSync = Boolean(checked);
    const gTok = (document.getElementById('gistTokenInput')?.value || '').trim();
    if (gTok) state.gistToken = gTok;
    const gId = (document.getElementById('gistIdInput')?.value || '').trim();
    if (gId) state.gistId = gId;
    saveState();
    syncCloudAndAniListUi();
}

// Merge Anti-Conflitto per Singolo Manga (v13.0): unisce progressi PC ⇄ Smartphone senza MAI perdere capitoli letti sull'altro dispositivo!
function mergeRemoteAndLocalKomaState(localSt, remoteSt) {
    if (!remoteSt || !remoteSt.library) return { mergedState: localSt, advancedCount: 0, addedCount: 0 };

    const toLibMap = (lib) => {
        if (!lib) return {};
        if (Array.isArray(lib)) {
            const m = {};
            lib.forEach(raw => { const n = normalizeBentoEntry(raw); m[n.key] = n; });
            return m;
        }
        return { ...lib };
    };

    const locLib = toLibMap(localSt.library);
    const remLib = toLibMap(remoteSt.library);
    const allKeys = new Set([...Object.keys(locLib), ...Object.keys(remLib)]);
    const mergedLib = {};
    let advancedCount = 0;
    let addedCount = 0;

    allKeys.forEach(k => {
        const loc = locLib[k];
        const rem = remLib[k];
        if (loc && !rem) {
            mergedLib[k] = loc;
            return;
        }
        if (!loc && rem) {
            mergedLib[k] = normalizeBentoEntry(rem);
            addedCount++;
            return;
        }

        const locRead = Number(loc.lastReadNum || 0);
        const remRead = Number(rem.lastReadNum || 0);
        const locTs = Number(loc.updatedAt || 0);
        const remTs = Number(rem.updatedAt || 0);

        // Vince sempre il dispositivo dove sei arrivato più avanti coi capitoli (o a parità di capitolo, la pagina più alta / modifica più recente)
        const remoteAhead = (remRead > locRead + 0.001) || (Math.abs(remRead - locRead) <= 0.001 && ((rem.lastPage || 1) > (loc.lastPage || 1)));
        if (remoteAhead) advancedCount++;

        const winProg = remoteAhead ? rem : loc;
        const newerMeta = remTs > locTs ? rem : loc;
        const bestRead = Math.max(locRead, remRead);
        const bestLatest = Math.max(Number(loc.latestNum || 0), Number(rem.latestNum || 0), bestRead);

        let mergedNotes = loc.notes || rem.notes || '';
        if (loc.notes && rem.notes && loc.notes.trim() !== rem.notes.trim()) {
            mergedNotes = loc.notes.includes(rem.notes) ? loc.notes : (rem.notes.includes(loc.notes) ? rem.notes : `${newerMeta.notes}\n${(newerMeta === rem ? loc.notes : rem.notes)}`);
        }

        const mergedStatus = (loc.status === 'reading' || rem.status === 'reading') && bestRead < bestLatest
            ? 'reading'
            : (newerMeta.status || winProg.status || 'reading');

        mergedLib[k] = {
            ...rem,
            ...loc,
            name: (loc.name && loc.name.length >= (rem.name || '').length) ? loc.name : (rem.name || loc.name),
            urlName: loc.urlName || rem.urlName || '',
            mangaPageUrl: loc.mangaPageUrl || rem.mangaPageUrl || '',
            coverUrl: loc.coverUrl || rem.coverUrl || '',
            mdUuid: loc.mdUuid || rem.mdUuid || null,
            is18: Boolean(loc.is18 || rem.is18),
            lastReadNum: bestRead,
            lastPage: winProg.lastPage || 1,
            lastPageChap: winProg.lastPageChap || bestRead,
            latestNum: bestLatest,
            hasNewChapter: bestLatest > bestRead && bestRead > 0,
            status: mergedStatus,
            isReading: mergedStatus === 'reading',
            tags: [...new Set([...(loc.tags || []), ...(rem.tags || [])])],
            notes: mergedNotes.slice(0, 4000),
            updatedAt: Math.max(locTs, remTs)
        };
    });

    // Unione intelligente di Momenti Epici, Cronologia, Statistiche, Hash Capitoli e Profili Serie
    const momMap = new Map();
    [...(localSt.epicMoments || []), ...(remoteSt.epicMoments || [])].forEach(m => { if (m && m.id && !momMap.has(m.id)) momMap.set(m.id, m); });
    const mergedMoments = [...momMap.values()].sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0)).slice(0, 24);

    const histMap = new Map();
    [...(localSt.recentHistory || []), ...(remoteSt.recentHistory || [])]
        .sort((a, b) => (b.ts || 0) - (a.ts || 0))
        .forEach(h => { if (h && h.key && !histMap.has(h.key)) histMap.set(h.key, h); });

    const locStats = localSt.readingStats || {};
    const remStats = remoteSt.readingStats || {};
    const mergedStats = {
        streakDays: Math.max(locStats.streakDays || 1, remStats.streakDays || 1),
        lastReadDate: (locStats.lastReadDate || '') >= (remStats.lastReadDate || '') ? (locStats.lastReadDate || '') : (remStats.lastReadDate || ''),
        totalPagesSwiped: Math.max(locStats.totalPagesSwiped || 0, remStats.totalPagesSwiped || 0),
        readingSeconds: Math.max(locStats.readingSeconds || 0, remStats.readingSeconds || 0)
    };

    const mergedState = {
        ...remoteSt,
        ...localSt,
        library: mergedLib,
        customTags: [...new Set([...(localSt.customTags || []), ...(remoteSt.customTags || [])])],
        learnedDomains: [...new Set([...(localSt.learnedDomains || []), ...(remoteSt.learnedDomains || [])])],
        learnedAdultDomains: [...new Set([...(localSt.learnedAdultDomains || []), ...(remoteSt.learnedAdultDomains || [])])],
        chapterHashes: { ...(remoteSt.chapterHashes || {}), ...(localSt.chapterHashes || {}) },
        resolvedSlugs: { ...(remoteSt.resolvedSlugs || {}), ...(localSt.resolvedSlugs || {}) },
        seriesProfiles: { ...(remoteSt.seriesProfiles || {}), ...(localSt.seriesProfiles || {}) },
        coverCache: { ...(remoteSt.coverCache || {}), ...(localSt.coverCache || {}) },
        epicMoments: mergedMoments,
        recentHistory: [...histMap.values()].slice(0, 8),
        readingStats: mergedStats,
        offlineIndex: localSt.offlineIndex || {}
    };
    SECRET_KEYS.forEach(sk => { mergedState[sk] = localSt[sk] || ''; });
    return { mergedState, advancedCount, addedCount };
}

async function pushStateToGithubGist(manualToast = true) {
    const token = (document.getElementById('gistTokenInput')?.value || state.gistToken || '').trim();
    let gistId = (document.getElementById('gistIdInput')?.value || state.gistId || '').trim();
    if (!token) {
        if (manualToast) showToast('Token Mancante', 'Inserisci il tuo GitHub Personal Access Token (permesso gist).');
        return;
    }
    state.gistToken = token;
    if (gistId) state.gistId = gistId;

    // Pre-Merge Anti-Conflitto prima del salvataggio: se hai un Gist attivo, legge prima eventuali capitoli letti sull'altro dispositivo così non li sovrascrive MAI!
    if (gistId) {
        try {
            const preRes = await timedFetch(`https://api.github.com/gists/${gistId}`, {
                headers: { 'Accept': 'application/vnd.github+json', 'Authorization': `Bearer ${token}` }
            }, 5500);
            if (preRes.ok) {
                const preData = await preRes.json();
                const preFile = preData?.files?.['komaflow_v6_universal_store.json'] || Object.values(preData?.files || {})[0];
                if (preFile?.content) {
                    const remSt = kfSanitizeDeep(JSON.parse(preFile.content));
                    const { mergedState, advancedCount, addedCount } = mergeRemoteAndLocalKomaState(state, remSt);
                    state = mergedState;
                    if (advancedCount > 0 || addedCount > 0) {
                        renderLibrary();
                    }
                }
            }
        } catch (_) {}
    }
    saveState();

    const safeCloudPayload = {
        ...stripSecrets(state),
        cloudSyncedAt: new Date().toISOString()
    };

    const bodyPayload = {
        description: 'KomaFlow Universal Manga Reader — Secret Cloud Sync (Smart Merge v13)',
        public: false,
        files: {
            'komaflow_v6_universal_store.json': {
                content: JSON.stringify(safeCloudPayload, null, 2)
            }
        }
    };

    try {
        if (manualToast) showToast('Cloud Sync Anti-Conflitto ☁️', gistId ? 'Unione e aggiornamento Gist segreto...' : 'Creazione nuovo Gist segreto...');
        const endpoint = gistId ? `https://api.github.com/gists/${gistId}` : 'https://api.github.com/gists';
        const method = gistId ? 'PATCH' : 'POST';

        const res = await timedFetch(endpoint, {
            method,
            headers: {
                'Accept': 'application/vnd.github+json',
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(bodyPayload)
        }, 10000);

        if (!res.ok) throw new Error('GitHub API ' + res.status);
        const data = await res.json();
        if (data?.id) {
            state.gistId = data.id;
            saveState();
            syncCloudAndAniListUi();
        }
        const gStat = document.getElementById('gistSyncStatusText');
        if (gStat) gStat.textContent = `✓ Merge Cloud OK (${new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })})`;
        if (manualToast) showToast('Sync Cloud Unificato! ☁️', `Zero conflitti: tutti i dispositivi sono allineati (ID: ${state.gistId.slice(0, 8)}...)`);
    } catch (_) {
        if (manualToast) showToast('Errore Gist Sync', 'Verifica che il Token abbia lo scope "gist" e il Gist ID sia valido.');
    }
}

async function pullStateFromGithubGist() {
    const token = (document.getElementById('gistTokenInput')?.value || state.gistToken || '').trim();
    const gistId = (document.getElementById('gistIdInput')?.value || state.gistId || '').trim();
    if (!token || !gistId) {
        showToast('Dati Mancanti', 'Inserisci sia il Token GitHub sia il Gist ID da cui sincronizzare.');
        return;
    }
    state.gistToken = token;
    state.gistId = gistId;

    try {
        showToast('Smart Merge Cloud 📥', 'Unione progressi dal tuo Gist segreto...');
        const res = await timedFetch(`https://api.github.com/gists/${gistId}`, {
            headers: {
                'Accept': 'application/vnd.github+json',
                'Authorization': `Bearer ${token}`
            }
        }, 10000);
        if (!res.ok) throw new Error('GitHub ' + res.status);
        const data = await res.json();
        const fileObj = data?.files?.['komaflow_v6_universal_store.json'] || Object.values(data?.files || {})[0];
        if (!fileObj?.content) throw new Error('File vuoto');

        const remoteState = kfSanitizeDeep(JSON.parse(fileObj.content));
        if (remoteState && remoteState.library) {
            const { mergedState, advancedCount, addedCount } = mergeRemoteAndLocalKomaState(state, remoteState);
            state = mergedState;
            saveState();
            syncCloudAndAniListUi();
            renderLibrary();
            renderUpdatesFeed();
            showToast(
                'Smart Merge Completato! ✓',
                `${Object.keys(state.library).length} serie allineate (${advancedCount} avanzate da Cloud, ${addedCount} nuove, 0 progressi locali persi).`
            );
        }
    } catch (_) {
        showToast('Errore Ripristino', 'Impossibile leggere il Gist specificato.');
    }
}

// Tracker Automatico AniList GraphQL
function saveAniListToken() {
    const val = (document.getElementById('anilistTokenInput')?.value || '').trim();
    state.anilistToken = val;
    saveState();
    syncCloudAndAniListUi();
    showToast('AniList Sync', val ? 'Token salvato! I capitoli letti verranno aggiornati su AniList.' : 'Token AniList rimosso.');
}

async function syncProgressToAniList(mangaObj, progressChapInt) {
    if (!state.anilistToken || !mangaObj) return;
    try {
        const cache = getCachedSlugObj(mangaObj);
        let mediaId = cache.alId;
        if (!mediaId) {
            const cleanSearch = mangaObj.name.replace(/卍/g, ' ').trim();
            const qRes = await timedFetch('https://graphql.anilist.co', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    query: `query($s:String){Media(type:MANGA,search:$s){id}}`,
                    variables: { s: cleanSearch }
                })
            }, 5000);
            const qJson = await qRes.json();
            mediaId = qJson?.data?.Media?.id;
            if (mediaId) {
                cache.alId = mediaId;
                saveState();
            }
        }
        if (!mediaId) return;

        await timedFetch('https://graphql.anilist.co', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${state.anilistToken}`
            },
            body: JSON.stringify({
                query: `mutation($mId:Int, $prog:Int){SaveMediaListEntry(mediaId:$mId, progress:$prog, status:CURRENT){id progress}}`,
                variables: { mId: Number(mediaId), prog: Number(progressChapInt) }
            })
        }, 6000);
    } catch (_) {}
}

function togglePredictivePrefetch(checked) {
    state.predictivePrefetch = Boolean(checked);
    saveState();
    showToast('Pre-fetch Predittivo 🚀', state.predictivePrefetch ? 'Attivo per le tue prime 3 serie In Lettura' : 'Pre-fetch automatico disattivato');
}

async function runIdlePredictivePrefetch() {
    if (state.predictivePrefetch === false) return;
    // Se l'utente ha già aperto il lettore, non disturbare la banda!
    if (!document.getElementById('readerOverlay')?.classList.contains('hidden')) return;

    const topReading = Object.values(state.library || {})
        .filter(it => it.status === 'reading' && (!it.is18 || state.showNsfw))
        .sort((a, b) => (b.hasNewChapter ? 1 : 0) - (a.hasNewChapter ? 1 : 0) || (b.updatedAt || 0) - (a.updatedAt || 0))
        .slice(0, 3);

    for (const item of topReading) {
        if (!document.getElementById('readerOverlay')?.classList.contains('hidden')) break;
        const hasMid = item.lastPageChap && Math.abs(item.lastPageChap - item.lastReadNum) < 0.001 && item.lastPage > 1;
        const nextCh = item.lastReadNum > 0
            ? (hasMid ? item.lastReadNum : (item.latestNum > item.lastReadNum ? Math.min(Math.floor(item.lastReadNum) + 1, item.latestNum) : item.lastReadNum))
            : 1;
        await speculativeWarmChapter(item.key, nextCh);
    }
}

// =========================================================================
// 10B. SYNC ISTANTANEO PC ⇄ TELEFONO VIA QR CODE & URL HASH (ZERO TOKEN)
// =========================================================================
function buildCompactSyncPayload(maxItems = 30) {
    // Compatta in formato ultra-denso i progressi attivi per farli stare comodamente dentro un singolo QR Code locale!
    const activeItems = Object.values(state.library || {})
        .filter(it => (it.lastReadNum > 0 || it.status === 'reading' || (it.tags && it.tags.length > 0)))
        .sort((a, b) => (b.status === 'reading' ? 1 : 0) - (a.status === 'reading' ? 1 : 0) || (b.updatedAt || 0) - (a.updatedAt || 0))
        .slice(0, maxItems);

    const rows = activeItems.map(it => {
        const entry = [
            it.name,
            it.lastReadNum || 0,
            it.lastPage || 1,
            it.status === 'reading' ? 'r' : (it.status === 'completed' ? 'c' : 'p')
        ];
        if (it.urlName && !USER_MANGABENTO_RAW.some(d => d.name.toLowerCase() === it.name.toLowerCase())) {
            entry.push(it.urlName);
        }
        return entry;
    });

    return {
        v: 10,
        d: getDomainShortSuffix(state.activeDomain),
        l: rows
    };
}

function encodeSyncString(obj) {
    const json = JSON.stringify(obj);
    const bytes = new TextEncoder().encode(json);
    let bin = '';
    bytes.forEach(b => { bin += String.fromCharCode(b); });
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeSyncString(b64url) {
    let b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return kfSanitizeDeep(JSON.parse(new TextDecoder().decode(bytes)));
}

function getPublicAppBaseUrl() {
    if (location.protocol.startsWith('http') && !location.hostname.includes('googleusercontent') && !location.hostname.includes('localhost')) {
        return location.origin + location.pathname;
    }
    return 'https://badas-zanna.github.io/Komaflow/';
}

async function generateSyncQrCode() {
    const box = document.getElementById('qrSyncDisplayBox');
    const img = document.getElementById('qrSyncImg');
    const rawField = document.getElementById('qrSyncRawUrlField');
    const badge = document.getElementById('qrSyncModeBadge');
    const desc = document.getElementById('qrSyncDescText');

    // Costruisce payload compatto (< 1700 caratteri per scansione QR immediata con qualsiasi fotocamera)
    let payload = buildCompactSyncPayload(28);
    let encoded = encodeSyncString(payload);
    if (encoded.length > 1850) {
        payload = buildCompactSyncPayload(16);
        encoded = encodeSyncString(payload);
    }

    const syncUrl = `${getPublicAppBaseUrl()}#kfsync=${encoded}`;
    if (rawField) rawField.value = syncUrl;
    if (badge) badge.textContent = `✓ ${payload.l.length} Serie Attive nel QR`;
    if (desc) desc.textContent = `Inquadra con il telefono: aprirà KomaFlow allineando all'istante capitoli, stati e pagine esatte (${payload.l.length} serie attive).`;
    box.classList.remove('hidden');

    // Genera il QR Code 100% in locale tramite QRCode.js su Canvas (con fallback API grafica se offline senza lib)
    try {
        const QRLib = await ensureQrLibLoaded();
        const tempDiv = document.createElement('div');
        new QRLib(tempDiv, {
            text: syncUrl,
            width: 240,
            height: 240,
            colorDark: '#08080c',
            colorLight: '#ffffff',
            correctLevel: QRLib.CorrectLevel.L
        });
        setTimeout(() => {
            const cv = tempDiv.querySelector('canvas');
            const qrIm = tempDiv.querySelector('img');
            if (cv) img.src = cv.toDataURL('image/png');
            else if (qrIm && qrIm.src) img.src = qrIm.src;
        }, 60);
        showToast('QR Code Sync Generato! 📱', 'Inquadralo col telefono per trasferire subito i tuoi progressi.');
    } catch (_) {
        img.src = `https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=6&data=${encodeURIComponent(syncUrl)}`;
        showToast('QR Code Pronto! 📱', 'Inquadra con la fotocamera per sincronizzare.');
    }
}

function copyInstantSyncUrl() {
    const fullPayload = buildCompactSyncPayload(64);
    const syncUrl = `${getPublicAppBaseUrl()}#kfsync=${encodeSyncString(fullPayload)}`;
    const rawField = document.getElementById('qrSyncRawUrlField');
    if (rawField) rawField.value = syncUrl;
    copyTextSafe(syncUrl, 'Link Sync Completo Copiato! 🔗', `Contiene tutte le ${fullPayload.l.length} serie attive: aprilo sull'altro dispositivo!`);
}

function checkUrlHashSyncOnBoot() {
    const h = location.hash || '';
    if (!h.startsWith('#kfsync=')) return;
    try {
        const rawToken = h.slice('#kfsync='.length);
        const data = decodeSyncString(rawToken);
        if (data && Array.isArray(data.l)) {
            let updatedCount = 0;
            data.l.forEach(row => {
                const [name, chapNum, pageNum, stCode, optSlug] = row;
                if (!name) return;
                const key = makeMangaKey(name);
                const statusMap = { r: 'reading', c: 'completed', p: 'plan' };
                const existing = state.library[key] || normalizeBentoEntry({
                    name,
                    urlName: optSlug || '',
                    source: 'MangaWorld',
                    lastReadChapter: String(chapNum || 0)
                });
                existing.lastReadNum = Number(chapNum) || 0;
                existing.lastPage = Number(pageNum) || 1;
                existing.lastPageChap = existing.lastReadNum;
                existing.status = statusMap[stCode] || existing.status || 'reading';
                existing.isReading = existing.status === 'reading';
                existing.updatedAt = Date.now();
                state.library[key] = existing;
                updatedCount++;
            });
            if (data.d && data.d.startsWith('.')) {
                const cand = `https://www.mangaworld${data.d}`;
                state.activeDomain = cand;
            }
            saveState();
            history.replaceState(null, '', location.pathname + location.search);
            setTimeout(() => {
                showToast('Sync QR Completato! 🎉', `${updatedCount} serie e pagine esatte sincronizzate sul dispositivo!`);
            }, 350);
        }
    } catch (_) {}
}

// Test Live Singolo Estrattore dalla scheda Fonti (dimostra il funzionamento autonomo di ogni motore!)
async function testSingleSourceEngine(srcId) {
    const probeManga = state.library['mb_one_piece'] || normalizeBentoEntry({ name: 'One Piece', urlName: '1708/one-piece' });
    showToast(`🧪 Test Motore: ${srcId.toUpperCase()}`, `Verifica estrazione capitoli su "${probeManga.name}"...`);
    try {
        let chaps = [];
        if (srcId === 'mangadex') chaps = await runEngineAMangaDex(probeManga);
        else if (srcId === 'mangaworld' || srcId === 'mangaworldadult') chaps = await runEngineBMangaWorld(probeManga);
        else if (srcId === 'mangapill') chaps = await runEngineFMangaPill(probeManga);
        else if (srcId === 'weebcentral' || srcId === 'mangasee' || srcId === 'mangalife' || srcId === 'manganato') chaps = await runEngineEWeebCentralAndNato(probeManga);
        else if (srcId === 'mangakatana' || srcId === 'mangabuddy') chaps = await runEngineCMangaKatanaAndBuddy(probeManga);
        else if (['mangadistrict', 'manga18club', 'manhwa18', 'toonily', 'harimanga', 'mangaread', 'manhwafull', 'aquamanga', 'manhuaplus', 'mangaforfree', 'yaoiscan'].includes(srcId)) {
            const testObj = ['mangadistrict', 'manga18club', 'manhwa18', 'mangaforfree', 'yaoiscan', 'toonily'].includes(srcId)
                ? normalizeBentoEntry({ name: 'Hypnotist Security Guard', is18: true })
                : normalizeBentoEntry({ name: 'Solo Leveling' });
            chaps = await runEngineHMadaraAndAdultManhwa(testObj, srcId);
        }
        else chaps = await runEngineGBatoAndNovelCool(probeManga);

        if (chaps && chaps.length > 0) {
            showToast(`✓ ${srcId.toUpperCase()} FUNZIONANTE!`, `Trovati ${chaps.length} capitoli pronti in-app per ${probeManga.name}!`);
        } else {
            showToast(`⚠️ Nessun risultato da ${srcId}`, `Il sito potrebbe filtrare temporaneamente i proxy pubblici: attiva il Cloudflare Worker gratuito in App/JSON per 100% accesso.`);
        }
    } catch (_) {
        showToast(`Errore Rete su ${srcId}`, `Riprova tra qualche istante.`);
    }
}

// Importazione 1-Clic Lista Pubblica MyAnimeList (tramite Jikan v4 CORS API) & Kitsu!
async function importFromMalPublicUser() {
    const username = (document.getElementById('malUsernameInput')?.value || '').trim();
    if (!username) {
        showToast('Username Mancante', 'Inserisci il tuo username pubblico di MyAnimeList.');
        return;
    }
    showToast('Importazione MAL 📘', `Lettura lista manga pubblica di ${username}...`);
    try {
        // Nota: Jikan v4 espone i dati pubblici utente / lista
        const j = await fetchJsonUniversal(`https://api.jikan.moe/v4/users/${encodeURIComponent(username)}/mangalist`, 8000);
        const data = j?.data || [];
        if (!data.length) throw new Error('empty');
        let count = 0;
        data.forEach(entry => {
            const m = entry.manga || entry;
            const title = m.title_english || m.title;
            if (!title) return;
            const stNum = entry.reading_status || entry.status;
            const status = (stNum === 1 || stNum === 'reading') ? 'reading' : ((stNum === 2 || stNum === 'completed') ? 'completed' : 'plan');
            const norm = normalizeBentoEntry({
                name: title,
                coverUrl: m.images?.jpg?.large_image_url || '',
                source: 'MyAnimeList',
                lastReadChapter: String(entry.chapters_read || 0),
                latestChapter: String(m.chapters || entry.chapters_read || 1),
                isPlaceholderCount: !m.chapters,
                status
            });
            state.library[norm.key] = norm;
            count++;
        });
        saveState();
        renderLibrary();
        showToast('MyAnimeList Importato! 🎉', `${count} manga aggiunti nella tua Libreria.`);
    } catch (_) {
        showToast('Lista MAL Privata o Non Trovata', 'Verifica che la lista su MyAnimeList sia impostata su Pubblica, oppure usa il file Export.');
    }
}

async function importFromKitsuPublicUser() {
    const username = (document.getElementById('malUsernameInput')?.value || '').trim();
    if (!username) {
        showToast('Username Mancante', 'Inserisci il tuo username pubblico di Kitsu.');
        return;
    }
    showToast('Importazione Kitsu 🦊', `Ricerca profilo Kitsu "${username}"...`);
    try {
        const uJson = await fetchJsonUniversal(`https://kitsu.io/api/edge/users?filter[name]=${encodeURIComponent(username)}`, 6500);
        const userId = uJson?.data?.[0]?.id;
        if (!userId) throw new Error('no user');
        const libJson = await fetchJsonUniversal(`https://kitsu.io/api/edge/library-entries?filter[userId]=${userId}&filter[kind]=manga&include=manga&page[limit]=100`, 8000);
        const entries = libJson?.data || [];
        const includedMap = new Map((libJson?.included || []).map(inc => [inc.id, inc]));
        let count = 0;
        entries.forEach(ent => {
            const mId = ent.relationships?.manga?.data?.id;
            const mObj = includedMap.get(mId);
            if (!mObj) return;
            const a = mObj.attributes || {};
            const title = a.titles?.en || a.titles?.en_jp || a.canonicalTitle;
            if (!title) return;
            const stRaw = ent.attributes?.status;
            const status = stRaw === 'current' ? 'reading' : (stRaw === 'completed' ? 'completed' : 'plan');
            const prog = ent.attributes?.progress || 0;
            const norm = normalizeBentoEntry({
                name: title,
                coverUrl: a.posterImage?.large || a.posterImage?.original || '',
                source: 'Kitsu',
                lastReadChapter: String(prog),
                latestChapter: String(a.chapterCount || prog || 1),
                isPlaceholderCount: !a.chapterCount,
                status
            });
            state.library[norm.key] = norm;
            count++;
        });
        saveState();
        renderLibrary();
        showToast('Kitsu Sincronizzato! 🦊', `${count} manga importati da Kitsu.`);
    } catch (_) {
        showToast('Utente Kitsu Non Trovato', 'Controlla lo spelling del nome utente Kitsu.');
    }
}

// Client Diretto Server Personale NAS: Komga, Kavita & OPDS XML Feed!
async function fetchKomgaOrOpdsCatalog() {
    const rawUrl = (document.getElementById('komgaServerUrlInput')?.value || state.komgaServerUrl || '').trim().replace(/\/+$/, '');
    const apiKey = (document.getElementById('komgaApiKeyInput')?.value || state.komgaApiKey || '').trim();
    if (!rawUrl || !rawUrl.startsWith('http')) {
        showToast('URL Server Mancante', 'Inserisci l’indirizzo del tuo server Komga, Kavita o feed OPDS.');
        return;
    }
    state.komgaServerUrl = rawUrl;
    state.komgaApiKey = apiKey;
    saveState();

    const box = document.getElementById('komgaSeriesResultsBox');
    box.classList.remove('hidden');
    box.innerHTML = `<div class="col-span-full py-4 text-center text-xs text-zinc-400">Connessione al server personale ${rawUrl}...</div>`;

    const headers = apiKey ? { 'X-API-Key': apiKey, 'Accept': 'application/json, application/atom+xml, text/xml' } : {};
    try {
        // Tentativo 1: REST API Komga (`/api/v1/series?size=40`)
        const r = await timedFetch(`${rawUrl}/api/v1/series?size=40`, { headers }, 6500);
        if (r.ok) {
            const j = await r.json();
            const seriesList = j?.content || [];
            if (seriesList.length > 0) {
                box.innerHTML = seriesList.map(s => {
                    const title = (s.metadata?.title || s.name || 'Serie').replace(/"/g, '&quot;');
                    const thumb = `${rawUrl}/api/v1/series/${s.id}/thumbnail${apiKey ? `?api_key=${encodeURIComponent(apiKey)}` : ''}`;
                    return `
                        <div onclick="openKomgaSeries('${s.id}', '${encodeURIComponent(title)}', '${encodeURIComponent(thumb)}')" class="bg-oled border border-zinc-800 hover:border-emerald-400 rounded-xl p-2 flex items-center gap-2.5 cursor-pointer transition">
                            <img src="${thumb}" onerror="this.src='${buildCleanInitialCard(title)}'" class="w-10 h-14 object-cover rounded-lg shrink-0">
                            <div class="min-w-0 flex-1">
                                <p class="text-xs font-bold text-white truncate">${title}</p>
                                <p class="text-[10px] text-emerald-400">${s.booksCount || 0} volumi/cap.</p>
                            </div>
                        </div>
                    `;
                }).join('');
                showToast('Server Komga Connesso! 🌐', `${seriesList.length} serie caricate dal tuo NAS.`);
                return;
            }
        }
    } catch (_) {}

    // Tentativo 2: Feed XML OPDS Standard (Komga OPDS, Kavita OPDS, Calibre-Web, Suwayomi)
    try {
        const xmlRes = await timedFetch(rawUrl, { headers }, 7000);
        const xmlTxt = await xmlRes.text();
        const doc = new DOMParser().parseFromString(xmlTxt, 'text/xml');
        const entries = [...doc.querySelectorAll('entry')];
        if (!entries.length) throw new Error('no opds entries');
        box.innerHTML = entries.slice(0, 40).map(ent => {
            const title = ent.querySelector('title')?.textContent || 'Volume OPDS';
            const links = [...ent.querySelectorAll('link')];
            const imgLink = links.find(l => (l.getAttribute('type') || '').startsWith('image/'))?.getAttribute('href') || '';
            const acqLink = links.find(l => (l.getAttribute('rel') || '').includes('acquisition'))?.getAttribute('href') || '';
            const fullImg = imgLink ? (imgLink.startsWith('http') ? imgLink : new URL(imgLink, rawUrl).href) : buildCleanInitialCard(title);
            const fullAcq = acqLink ? (acqLink.startsWith('http') ? acqLink : new URL(acqLink, rawUrl).href) : '';
            return `
                <div class="bg-oled border border-zinc-800 rounded-xl p-2 flex items-center justify-between gap-2">
                    <div class="flex items-center gap-2 min-w-0">
                        <img src="${fullImg}" class="w-9 h-12 object-cover rounded-lg shrink-0">
                        <span class="text-xs font-bold text-white truncate">${title}</span>
                    </div>
                    ${fullAcq ? `<a href="${fullAcq}" target="_blank" class="px-2 py-1 rounded-lg bg-emerald-500 text-zinc-950 text-[10px] font-extrabold shrink-0">Scarica</a>` : ''}
                </div>
            `;
        }).join('');
        showToast('Catalogo OPDS Connesso! 📚', `${entries.length} voci trovate nel feed OPDS.`);
    } catch (_) {
        box.innerHTML = `<div class="col-span-full py-3 text-center text-xs text-rose-300">Impossibile raggiungere ${rawUrl}. Assicurati che CORS sia abilitato nelle impostazioni di Komga/Kavita.</div>`;
    }
}

async function openKomgaSeries(seriesId, encTitle, encThumb) {
    const title = decodeURIComponent(encTitle);
    const coverUrl = decodeURIComponent(encThumb);
    const base = state.komgaServerUrl.replace(/\/+$/, '');
    const headers = state.komgaApiKey ? { 'X-API-Key': state.komgaApiKey, 'Accept': 'application/json' } : { 'Accept': 'application/json' };
    try {
        const r = await timedFetch(`${base}/api/v1/series/${seriesId}/books?size=500&sort=metadata.numberSort,asc`, { headers }, 7000);
        const j = await r.json();
        const books = (j?.content || []).map((b, idx) => ({
            id: b.id,
            number: parseFloat(b.metadata?.number || String(idx + 1)) || (idx + 1),
            title: b.metadata?.title || b.name || `Volume ${idx + 1}`,
            pagesCount: b.media?.pagesCount || 0
        }));
        const mangaObj = normalizeBentoEntry({
            name: title,
            coverUrl,
            source: 'Komga NAS',
            latestChapter: books.length || 1,
            komgaBooks: books
        });
        state.library[mangaObj.key] = mangaObj;
        saveState();
        openMangaDetail(mangaObj, true);
    } catch (_) {
        showToast('Errore Libri Komga', 'Impossibile leggere i volumi della serie.');
    }
}

function downloadStandaloneApp() {
    const baked = document.getElementById('bakedAppState');
    if (baked) baked.textContent = JSON.stringify(stripSecrets(state));
    const fullHtml = '<!DOCTYPE html>\n' + document.documentElement.outerHTML;
    downloadBlob(fullHtml, 'index.html', 'text/html;charset=utf-8');
    showToast('index.html Pronto! 📲', 'Pronto da caricare nel tuo repository BADAS-ZANNA/Komaflow.');
}

function downloadBlob(content, filename, mime) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([content], { type: mime }));
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
}

// Navigazione & Utility
function toggleNsfwGlobal() {
    state.showNsfw = !state.showNsfw;
    saveState();
    renderLibrary();
    renderUpdatesFeed();
    if (state.activeTab === 'sources') renderSources();
    showToast('Filtro 18+', state.showNsfw ? 'Serie e fonti 18+ attivate' : 'Serie e fonti 18+ nascoste');
}

function cycleLangMode() {
    const modes = ['auto', 'it', 'en'];
    state.langMode = modes[(modes.indexOf(state.langMode) + 1) % modes.length];
    saveState();
    if (unifiedChaptersList.length > 0) {
        rebuildUnifiedChaptersList();
        renderDetailChaptersList();
    }
    showToast('Priorità Lingua', state.langMode === 'auto' ? '🇮🇹 Italiano prioritario + 🇬🇧 ENG Fallback' : `Priorità ${state.langMode.toUpperCase()}`);
}



function switchTab(tab) {
    state.activeTab = tab;
    if (tab === 'backup') { try { renderDiagnostics(); } catch (_) {} }
    document.getElementById('headerDomainPopover')?.classList.add('hidden');
    ['library', 'explore', 'updates', 'sources', 'backup'].forEach(t => {
        const sec = document.getElementById(`tab-${t}`);
        const nav = document.getElementById(`nav-${t}`);
        if (sec) sec.classList.toggle('hidden', t !== tab);
        if (nav) {
            nav.className = t === tab
                ? 'relative flex flex-col items-center justify-center py-1.5 rounded-2xl text-violet-400 transition'
                : 'relative flex flex-col items-center justify-center py-1.5 rounded-2xl text-zinc-400 hover:text-zinc-200 transition';
        }
    });
    if (tab === 'library') renderLibrary();
    if (tab === 'explore') loadExploreCatalog();
    if (tab === 'updates') renderUpdatesFeed();
    if (tab === 'sources') renderSources();
    window.scrollTo({ top: 0, behavior: 'instant' });
    refreshIconsFast(document.getElementById(`tab-${tab}`) || document);
}

let toastTimer = null;
function showToast(title, msg) {
    const b = document.getElementById('toastBanner');
    document.getElementById('toastTitle').textContent = title;
    document.getElementById('toastMessage').textContent = msg;
    b.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, 3400);
}
function hideToast() { document.getElementById('toastBanner').classList.add('hidden'); }

window.addEventListener('keydown', e => {
    if (document.getElementById('readerOverlay').classList.contains('hidden')) return;
    if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;

    if (e.key === 'Escape') { closeReader(); return; }

    const vp = document.getElementById('readerViewport');
    const isNextKey = e.key === 'AudioVolumeDown' || e.key === 'VolumeDown' || e.key === 'PageDown' || (e.key === ' ' && !e.shiftKey);
    const isPrevKey = e.key === 'AudioVolumeUp' || e.key === 'VolumeUp' || e.key === 'PageUp' || (e.key === ' ' && e.shiftKey);

    if (state.readerMode === 'webtoon') {
        if (isNextKey || e.key === 'ArrowDown') {
            e.preventDefault();
            stopAutoScroll();
            vp.scrollBy({ top: Math.round(vp.clientHeight * 0.78), behavior: 'smooth' });
        } else if (isPrevKey || e.key === 'ArrowUp') {
            e.preventDefault();
            stopAutoScroll();
            vp.scrollBy({ top: -Math.round(vp.clientHeight * 0.78), behavior: 'smooth' });
        }
    } else {
        const rtl = state.readerMode === 'rtl' || state.readerMode === '2p';
        const step = state.readerMode === '2p' ? (readerState.lastSpreadStep || 2) : 1;
        if (e.key === 'ArrowLeft') { e.preventDefault(); moveSinglePage(rtl ? step : -step); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); moveSinglePage(rtl ? -step : step); }
        else if (isNextKey) { e.preventDefault(); moveSinglePage(step); }
        else if (isPrevKey) { e.preventDefault(); moveSinglePage(-step); }
    }
});

window.addEventListener('DOMContentLoaded', () => {
    initApp();
    refreshIconsFast();
});
    
