/* KomaFlow v12.2 Modular — js/reader.js (Vault Offline IndexedDB, .CBZ/.PDF, Scheda Manga & Lettore Sticky-Source OLED) */
// =========================================================================
// 7B. MOTORE CAPITOLI OFFLINE (IndexedDB Blob Storage) & TAG PERSONALIZZATI
// =========================================================================
const OFFLINE_DB_NAME = 'komaflow_offline_db_v1';
const OFFLINE_STORE_NAME = 'chapters';
let activeOfflineObjectUrls = [];
let downloadingChapSet = new Set();

function openOfflineIdb() {
    return new Promise((resolve, reject) => {
        if (!window.indexedDB) return reject(new Error('IndexedDB non supportato'));
        const req = indexedDB.open(OFFLINE_DB_NAME, 1);
        req.onupgradeneeded = (e) => {
            const db = e.target.result;
            if (!db.objectStoreNames.contains(OFFLINE_STORE_NAME)) {
                db.createObjectStore(OFFLINE_STORE_NAME, { keyPath: 'id' });
            }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

function makeOfflineChapId(mangaKey, chapNum) {
    return `${mangaKey}__${Number(chapNum).toFixed(2)}`;
}

function isChapterSavedOffline(mangaKey, chapNum) {
    const id = makeOfflineChapId(mangaKey, chapNum);
    return Boolean(state.offlineIndex && state.offlineIndex[id]);
}

function hasMangaAnyOfflineChapter(mangaKey) {
    return Object.values(state.offlineIndex || {}).some(entry => entry.mangaKey === mangaKey);
}

async function fetchImageBlobWithFallback(pageObj) {
    const candidates = [
        pageObj.displayUrl,
        pageObj.rawUrl ? `https://wsrv.nl/?url=${encodeURIComponent(pageObj.rawUrl)}&output=webp&q=90&n=-1` : '',
        pageObj.rawUrl ? `https://images.weserv.nl/?url=${encodeURIComponent(pageObj.rawUrl.replace(/^https?:\/\//i, ''))}&n=-1` : ''
    ].filter(Boolean);

    for (const u of candidates) {
        try {
            const r = await timedFetch(u, {}, 12000);
            if (r.ok) {
                const b = await r.blob();
                if (b && b.size > 800) return b;
            }
        } catch (_) {}
    }
    throw new Error('Impossibile scaricare una tavola');
}

async function toggleOrDownloadChapterOffline(chapNum, ev) {
    if (ev) ev.stopPropagation();
    if (!activeDetailManga) return;
    const mangaObj = activeDetailManga;
    const id = makeOfflineChapId(mangaObj.key, chapNum);

    if (downloadingChapSet.has(id)) return;

    // Se è già offline, rimuovilo con un tap di pulizia
    if (state.offlineIndex[id]) {
        try {
            const db = await openOfflineIdb();
            await new Promise((res, rej) => {
                const tx = db.transaction(OFFLINE_STORE_NAME, 'readwrite');
                tx.objectStore(OFFLINE_STORE_NAME).delete(id);
                tx.oncomplete = () => res();
                tx.onerror = () => rej(tx.error);
            });
        } catch (_) {}
        delete state.offlineIndex[id];
        saveState();
        updateOfflineStatsBadge();
        renderDetailChaptersList();
        showToast('Offline Rimosso', `Cap. ${chapNum} rimosso dalla memoria offline.`);
        return;
    }

    downloadingChapSet.add(id);
    renderDetailChaptersList();
    showToast('Download Offline Avviato 📥', `Scaricamento tavole Cap. ${chapNum} di ${mangaObj.name}...`);

    try {
        const keyNum = Number(Number(chapNum).toFixed(2));
        let variants = sortVariantsByPreference(chapterBucketsByNum.get(keyNum) || []);
        if (!variants.length) {
            variants = await discoverOnDemandVariantsForChapter(mangaObj, chapNum, () => {});
        }

        let pages = [];
        let winningLabel = 'Offline Scan';
        for (const v of variants) {
            try {
                const extr = await extractPagesFromSourceVariant(v, () => {});
                if (extr && extr.length > 0) {
                    pages = extr;
                    winningLabel = v.engineLabel;
                    break;
                }
            } catch (_) {}
        }

        if (!pages.length) throw new Error('Nessuna tavola trovata');

        // Scarica i Blob in batch paralleli da 4 tavole per massima velocità
        const blobs = new Array(pages.length);
        let totalBytes = 0;
        for (let i = 0; i < pages.length; i += 4) {
            const slice = pages.slice(i, i + 4);
            const chunkBlobs = await Promise.all(slice.map(p => fetchImageBlobWithFallback(p)));
            chunkBlobs.forEach((b, idx) => {
                blobs[i + idx] = b;
                totalBytes += b.size;
            });
        }

        const db = await openOfflineIdb();
        await new Promise((res, rej) => {
            const tx = db.transaction(OFFLINE_STORE_NAME, 'readwrite');
            tx.objectStore(OFFLINE_STORE_NAME).put({
                id,
                mangaKey: mangaObj.key,
                mangaName: mangaObj.name,
                chapNum: Number(chapNum),
                engineLabel: winningLabel,
                blobs,
                savedAt: Date.now()
            });
            tx.oncomplete = () => res();
            tx.onerror = () => rej(tx.error);
        });

        state.offlineIndex[id] = {
            mangaKey: mangaObj.key,
            mangaName: mangaObj.name,
            chapNum: Number(chapNum),
            pagesCount: blobs.length,
            bytes: totalBytes,
            savedAt: Date.now()
        };
        saveState();
        updateOfflineStatsBadge();
        showToast('Capitolo Salvato Offline! ✓', `${mangaObj.name} Cap. ${chapNum} (${blobs.length}p • ${(totalBytes / 1048576).toFixed(1)} MB)`);
    } catch (_) {
        showToast('Download Non Riuscito', `Impossibile salvare offline il Cap. ${chapNum} in questo momento.`);
    } finally {
        downloadingChapSet.delete(id);
        renderDetailChaptersList();
    }
}

async function loadOfflineChapterPages(mangaKey, chapNum) {
    const id = makeOfflineChapId(mangaKey, chapNum);
    if (!state.offlineIndex?.[id]) return null;
    try {
        const db = await openOfflineIdb();
        const record = await new Promise((res, rej) => {
            const tx = db.transaction(OFFLINE_STORE_NAME, 'readonly');
            const req = tx.objectStore(OFFLINE_STORE_NAME).get(id);
            req.onsuccess = () => res(req.result);
            req.onerror = () => rej(req.error);
        });
        if (!record || !Array.isArray(record.blobs) || !record.blobs.length) return null;

        revokeActiveOfflineUrls();
        const pages = record.blobs.map(blob => {
            const objUrl = URL.createObjectURL(blob);
            activeOfflineObjectUrls.push(objUrl);
            return { displayUrl: objUrl, rawUrl: objUrl, fullHd: objUrl };
        });
        return { pages, engineLabel: `📥 Offline (${record.engineLabel || 'Locale'})` };
    } catch (_) {
        return null;
    }
}

function revokeActiveOfflineUrls() {
    activeOfflineObjectUrls.forEach(u => { try { URL.revokeObjectURL(u); } catch (_) {} });
    activeOfflineObjectUrls = [];
}

async function clearAllOfflineChapters() {
    try {
        const db = await openOfflineIdb();
        await new Promise((res, rej) => {
            const tx = db.transaction(OFFLINE_STORE_NAME, 'readwrite');
            tx.objectStore(OFFLINE_STORE_NAME).clear();
            tx.oncomplete = () => res();
            tx.onerror = () => rej(tx.error);
        });
    } catch (_) {}
    state.offlineIndex = {};
    saveState();
    updateOfflineStatsBadge();
    renderLibrary();
    showToast('Memoria Offline Svuotata', 'Tutti i capitoli scaricati sono stati rimossi dal browser.');
}

function updateOfflineStatsBadge() {
    const entries = Object.values(state.offlineIndex || {});
    const totalBytes = entries.reduce((acc, x) => acc + (x.bytes || 0), 0);
    const badge = document.getElementById('offlineStatsBadge');
    if (badge) {
        badge.textContent = `${entries.length} cap • ${(totalBytes / 1048576).toFixed(1)} MB`;
    }
    const statOff = document.getElementById('statOfflineSavedVal');
    if (statOff) statOff.textContent = `${entries.length} cap`;
    renderOfflineSeriesVault();
}

// Renderizza la Libreria Volumi & Serie Scaricate Offline nel Tab App/JSON
function renderOfflineSeriesVault() {
    const box = document.getElementById('offlineSeriesVaultList');
    if (!box) return;
    const entries = Object.values(state.offlineIndex || {});
    if (!entries.length) {
        box.innerHTML = `<div class="text-[11px] text-zinc-500 bg-oled/60 border border-zinc-800/70 rounded-xl px-3 py-2">Nessun volume o capitolo salvato offline. Apri la scheda di un manga per scaricare un pack di capitoli o esportare un volume .CBZ!</div>`;
        return;
    }

    const bySeries = {};
    entries.forEach(e => {
        if (!bySeries[e.mangaKey]) {
            bySeries[e.mangaKey] = { mangaKey: e.mangaKey, mangaName: e.mangaName || 'Manga', chaps: [], bytes: 0 };
        }
        bySeries[e.mangaKey].chaps.push(e.chapNum);
        bySeries[e.mangaKey].bytes += (e.bytes || 0);
    });

    box.innerHTML = Object.values(bySeries).map(grp => {
        grp.chaps.sort((a, b) => a - b);
        const rangeLabel = grp.chaps.length > 1
            ? `Cap. ${grp.chaps[0]}➔${grp.chaps[grp.chaps.length - 1]} (${grp.chaps.length} cap)`
            : `Cap. ${grp.chaps[0]} (1 cap)`;
        const mb = (grp.bytes / 1048576).toFixed(1);
        return `
            <div class="flex items-center justify-between gap-2 bg-oled border border-zinc-800 rounded-xl px-3 py-2 text-xs">
                <div class="min-w-0 flex-1 cursor-pointer" onclick="openOfflineSeriesDirectly('${grp.mangaKey}')">
                    <p class="font-bold text-white truncate">${grp.mangaName}</p>
                    <p class="text-[10px] text-emerald-400 font-mono">${rangeLabel} • ${mb} MB</p>
                </div>
                <div class="flex items-center gap-1 shrink-0">
                    <button onclick="openOfflineSeriesDirectly('${grp.mangaKey}')" class="px-2 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 font-extrabold text-[10px]" title="Leggi Offline">▶ Leggi</button>
                    <button onclick="exportSavedOfflineSeriesAsCbz('${grp.mangaKey}')" class="px-2 py-1 rounded-lg bg-violet-600 text-white font-extrabold text-[10px]" title="Esporta Volume .CBZ">📦 .CBZ</button>
                    <button onclick="exportSavedOfflineSeriesAsPdf('${grp.mangaKey}')" class="px-2 py-1 rounded-lg bg-amber-500 text-zinc-950 font-extrabold text-[10px]" title="Esporta Volume .PDF ottimizzato per Kindle / Kobo / iPad">📄 .PDF</button>
                    <button onclick="deleteSeriesOfflineChapters('${grp.mangaKey}')" class="px-2 py-1 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-rose-400 font-bold text-[10px]" title="Rimuovi serie offline">✕</button>
                </div>
            </div>
        `;
    }).join('');
}

function openOfflineSeriesDirectly(mangaKey) {
    const item = state.library[mangaKey];
    if (!item) return;
    openMangaDetail(item).then(() => {
        setDetailLangFilter('offline');
    });
}

async function deleteSeriesOfflineChapters(mangaKey) {
    const toDelete = Object.entries(state.offlineIndex || {}).filter(([, v]) => v.mangaKey === mangaKey).map(([id]) => id);
    if (!toDelete.length) return;
    try {
        const db = await openOfflineIdb();
        await new Promise((res, rej) => {
            const tx = db.transaction(OFFLINE_STORE_NAME, 'readwrite');
            const st = tx.objectStore(OFFLINE_STORE_NAME);
            toDelete.forEach(id => st.delete(id));
            tx.oncomplete = () => res();
            tx.onerror = () => rej(tx.error);
        });
    } catch (_) {}
    toDelete.forEach(id => delete state.offlineIndex[id]);
    saveState();
    updateOfflineStatsBadge();
    renderLibrary();
    showToast('Serie Offline Rimossa', `${toDelete.length} capitoli liberati dalla memoria.`);
}

// Esporta in 1 secondo un Volume .CBZ direttamente dai capitoli già salvati in IndexedDB (ZERO internet richiesto!)
async function exportSavedOfflineSeriesAsCbz(mangaKey) {
    const savedEntries = Object.entries(state.offlineIndex || {})
        .filter(([, v]) => v.mangaKey === mangaKey)
        .sort((a, b) => a[1].chapNum - b[1].chapNum);
    if (!savedEntries.length) return;

    try {
        await ensureJsZipLoaded();
        const zip = new JSZip();
        const db = await openOfflineIdb();
        const mangaTitle = savedEntries[0][1].mangaName || 'Manga';

        showToast('Creazione Volume .CBZ 📦', `Impacchettamento ${savedEntries.length} capitoli offline di ${mangaTitle}...`);

        for (const [id, meta] of savedEntries) {
            const rec = await new Promise((res) => {
                const tx = db.transaction(OFFLINE_STORE_NAME, 'readonly');
                const req = tx.objectStore(OFFLINE_STORE_NAME).get(id);
                req.onsuccess = () => res(req.result);
                req.onerror = () => res(null);
            });
            if (rec && Array.isArray(rec.blobs)) {
                const chapFolder = `Cap_${String(meta.chapNum).padStart(4, '0')}`;
                rec.blobs.forEach((blob, idx) => {
                    const ext = (blob.type && blob.type.includes('png')) ? 'png' : (blob.type && blob.type.includes('jpeg') ? 'jpg' : 'webp');
                    zip.file(`${chapFolder}/Pag_${String(idx + 1).padStart(3, '0')}.${ext}`, blob);
                });
            }
        }

        const cStart = savedEntries[0][1].chapNum;
        const cEnd = savedEntries[savedEntries.length - 1][1].chapNum;
        zip.file('ComicInfo.xml', `<?xml version="1.0" encoding="utf-8"?><ComicInfo><Series>${mangaTitle.replace(/[<>&]/g, '')}</Series><Title>${mangaTitle.replace(/[<>&]/g, '')} Cap. ${cStart}-${cEnd}</Title><Manga>Yes</Manga></ComicInfo>`);

        const cbzBlob = await zip.generateAsync({ type: 'blob', compression: 'STORE' });
        const safeFile = `${mangaTitle.replace(/[^a-z0-9]+/gi, '_')}_Cap_${cStart}-${cEnd}.cbz`;
        const a = document.createElement('a');
        a.href = URL.createObjectURL(cbzBlob);
        a.download = safeFile;
        document.body.appendChild(a);
        a.click();
        a.remove();
        showToast('Volume .CBZ Scaricato! 🎉', `${safeFile} salvato sul dispositivo.`);
    } catch (_) {
        showToast('Errore .CBZ', 'Impossibile generare il file .CBZ.');
    }
}

// Helper universale: converte un array di Blob tavole in un vero file .PDF a pagina piena zero-margini (perfetto per Kindle, Kobo, iPad Libri e Tablet!)
async function buildAndDownloadMangaPdf(allPageBlobs, filenameBase) {
    const JsPDFClass = await ensureJsPdfLoaded();
    let pdf = null;

    for (let i = 0; i < allPageBlobs.length; i++) {
        const blob = allPageBlobs[i];
        const bmpUrl = URL.createObjectURL(blob);
        try {
            const imgInfo = await new Promise((resolve, reject) => {
                const im = new Image();
                im.onload = () => {
                    // Converti qualsiasi WebP/PNG in JPEG alta qualità su canvas per massima compatibilità con lettori Kindle/e-Ink!
                    const cv = document.createElement('canvas');
                    cv.width = im.naturalWidth || 800;
                    cv.height = im.naturalHeight || 1200;
                    const ctx = cv.getContext('2d');
                    ctx.fillStyle = '#08080c';
                    ctx.fillRect(0, 0, cv.width, cv.height);
                    ctx.drawImage(im, 0, 0);
                    resolve({
                        w: cv.width,
                        h: cv.height,
                        jpegDataUrl: cv.toDataURL('image/jpeg', 0.89)
                    });
                };
                im.onerror = reject;
                im.src = bmpUrl;
            });

            const orient = imgInfo.w > imgInfo.h ? 'l' : 'p';
            if (!pdf) {
                pdf = new JsPDFClass({ orientation: orient, unit: 'px', format: [imgInfo.w, imgInfo.h], compress: true });
            } else {
                pdf.addPage([imgInfo.w, imgInfo.h], orient);
            }
            pdf.addImage(imgInfo.jpegDataUrl, 'JPEG', 0, 0, imgInfo.w, imgInfo.h, undefined, 'FAST');
        } finally {
            URL.revokeObjectURL(bmpUrl);
        }
    }

    if (pdf) {
        pdf.save(`${filenameBase}.pdf`);
    }
}

async function exportSavedOfflineSeriesAsPdf(mangaKey) {
    const savedEntries = Object.entries(state.offlineIndex || {})
        .filter(([, v]) => v.mangaKey === mangaKey)
        .sort((a, b) => a[1].chapNum - b[1].chapNum);
    if (!savedEntries.length) return;

    try {
        await ensureJsPdfLoaded();
        const db = await openOfflineIdb();
        const mangaTitle = savedEntries[0][1].mangaName || 'Manga';
        showToast('Creazione Volume .PDF 📄', `Impaginazione ${savedEntries.length} capitoli per Kindle/eReader...`);

        const allBlobs = [];
        for (const [id] of savedEntries) {
            const rec = await new Promise((res) => {
                const tx = db.transaction(OFFLINE_STORE_NAME, 'readonly');
                const req = tx.objectStore(OFFLINE_STORE_NAME).get(id);
                req.onsuccess = () => res(req.result);
                req.onerror = () => res(null);
            });
            if (rec && Array.isArray(rec.blobs)) {
                rec.blobs.forEach(b => allBlobs.push(b));
            }
        }

        const cStart = savedEntries[0][1].chapNum;
        const cEnd = savedEntries[savedEntries.length - 1][1].chapNum;
        const baseName = `${mangaTitle.replace(/[^a-z0-9]+/gi, '_')}_Volume_Cap_${cStart}-${cEnd}`;
        await buildAndDownloadMangaPdf(allBlobs, baseName);
        showToast('Volume .PDF Scaricato! 📄', `${baseName}.pdf pronto per Kindle, Kobo o Libri.`);
    } catch (_) {
        showToast('Errore .PDF', 'Connettiti un istante per inizializzare il motore PDF.');
    }
}

// SCARICATORE BATCH DI VOLUMI / RANGE CAPITOLI (SIA IN-APP OFFLINE SIA FILE .CBZ!)
let volBatchCancelFlag = false;
let volBatchRunning = false;

function populateDefaultVolumeRange(mangaObj) {
    const sEl = document.getElementById('volStartInput');
    const eEl = document.getElementById('volEndInput');
    if (!sEl || !eEl || !mangaObj) return;
    const last = Math.floor(mangaObj.lastReadNum || 0);
    const maxKnown = Math.max(Math.floor(mangaObj.latestNum || 0), last + 10, 10);
    const start = last > 0 ? Math.min(last + 1, maxKnown) : 1;
    const end = Math.min(start + 9, maxKnown);
    sEl.value = start;
    eEl.value = Math.max(start, end);
}

function cancelVolumeBatchAction() {
    volBatchCancelFlag = true;
}

function downloadNextUnreadPackOffline(packSize = 5) {
    if (!activeDetailManga) return;
    const asc = [...unifiedChaptersList].sort((a, b) => a.chapNum - b.chapNum);
    const last = activeDetailManga.lastReadNum || 0;
    const unread = asc.filter(c => c.chapNum > last + 0.001).slice(0, packSize);
    const targetList = unread.length > 0 ? unread : asc.slice(-packSize);
    if (!targetList.length) return;

    const sEl = document.getElementById('volStartInput');
    const eEl = document.getElementById('volEndInput');
    if (sEl) sEl.value = targetList[0].chapNum;
    if (eEl) eEl.value = targetList[targetList.length - 1].chapNum;
    startVolumeBatchAction('offline');
}

async function startVolumeBatchAction(mode = 'offline') {
    if (!activeDetailManga || volBatchRunning) return;
    const mangaObj = activeDetailManga;
    const rawStart = parseFloat(document.getElementById('volStartInput')?.value || '1');
    const rawEnd = parseFloat(document.getElementById('volEndInput')?.value || String(rawStart));
    const cMin = Math.min(rawStart, rawEnd);
    const cMax = Math.max(rawStart, rawEnd);

    const asc = [...unifiedChaptersList].sort((a, b) => a.chapNum - b.chapNum);
    let chapsInRange = asc.filter(c => c.chapNum >= cMin - 0.001 && c.chapNum <= cMax + 0.001);
    if (!chapsInRange.length) {
        for (let n = Math.floor(cMin); n <= Math.floor(cMax); n++) {
            chapsInRange.push({ chapNum: n, variants: [] });
        }
    }
    if (chapsInRange.length > 25) {
        chapsInRange = chapsInRange.slice(0, 25);
        showToast('Volume Limitato a 25 Cap.', 'Per proteggere la RAM mobile elaboriamo fino a 25 capitoli per blocco.');
    }

    if (mode === 'cbz') {
        try { await ensureJsZipLoaded(); } catch (_) {
            showToast('Modulo .CBZ Richiede Rete', 'Connettiti una volta per caricare il generatore .CBZ.');
            return;
        }
    } else if (mode === 'pdf') {
        try { await ensureJsPdfLoaded(); } catch (_) {
            showToast('Modulo .PDF Richiede Rete', 'Connettiti una volta per caricare il generatore .PDF.');
            return;
        }
    }

    volBatchRunning = true;
    volBatchCancelFlag = false;
    const progBox = document.getElementById('volBatchProgressBox');
    const statTxt = document.getElementById('volBatchStatusText');
    const pctTxt = document.getElementById('volBatchPctText');
    const barEl = document.getElementById('volBatchBar');
    if (progBox) progBox.classList.remove('hidden');

    const zip = mode === 'cbz' ? new JSZip() : null;
    const pdfBlobsCollector = mode === 'pdf' ? [] : null;
    let savedCount = 0;

    try {
        const db = await openOfflineIdb();

        for (let idx = 0; idx < chapsInRange.length; idx++) {
            if (volBatchCancelFlag) break;
            const cNum = chapsInRange[idx].chapNum;
            const offId = makeOfflineChapId(mangaObj.key, cNum);
            const overallPct = Math.round(((idx) / chapsInRange.length) * 100);
            if (pctTxt) pctTxt.textContent = `${overallPct}%`;
            if (barEl) barEl.style.width = `${Math.max(6, overallPct)}%`;

            // Se il capitolo è GIÀ in IndexedDB, riusiamo i suoi Blob a 0ms senza riscaricare!
            let chapBlobs = null;
            let winningLabel = 'Offline Cache';
            if (state.offlineIndex?.[offId]) {
                const existingRec = await new Promise(res => {
                    const tx = db.transaction(OFFLINE_STORE_NAME, 'readonly');
                    const req = tx.objectStore(OFFLINE_STORE_NAME).get(offId);
                    req.onsuccess = () => res(req.result);
                    req.onerror = () => res(null);
                });
                if (existingRec?.blobs?.length) {
                    chapBlobs = existingRec.blobs;
                    winningLabel = existingRec.engineLabel || 'Offline';
                }
            }

            if (!chapBlobs) {
                if (statTxt) statTxt.textContent = `Cap. ${cNum} (${idx + 1}/${chapsInRange.length}): ricerca tavole...`;
                const keyNum = Number(Number(cNum).toFixed(2));
                let variants = sortVariantsByPreference(chapterBucketsByNum.get(keyNum) || []);
                if (!variants.length) {
                    variants = await discoverOnDemandVariantsForChapter(mangaObj, cNum, () => {});
                }
                const won = await raceExtractPagesFromVariants(variants, () => {}, true);
                if (!won || !won.pages.length) continue;

                winningLabel = won.winningVariant.engineLabel;
                chapBlobs = new Array(won.pages.length);
                let bytesSum = 0;

                for (let p = 0; p < won.pages.length; p += 4) {
                    if (volBatchCancelFlag) break;
                    const slice = won.pages.slice(p, p + 4);
                    if (statTxt) statTxt.textContent = `Cap. ${cNum} (${idx + 1}/${chapsInRange.length}) • Tavola ${Math.min(p + 4, won.pages.length)}/${won.pages.length}...`;
                    const bChunk = await Promise.all(slice.map(pg => fetchImageBlobWithFallback(pg)));
                    bChunk.forEach((b, k) => {
                        chapBlobs[p + k] = b;
                        bytesSum += b.size;
                    });
                }

                if (!volBatchCancelFlag && chapBlobs.every(Boolean)) {
                    // Salva SEMPRE anche in IndexedDB così ti resta disponibile anche in-app offline!
                    await new Promise((res, rej) => {
                        const tx = db.transaction(OFFLINE_STORE_NAME, 'readwrite');
                        tx.objectStore(OFFLINE_STORE_NAME).put({
                            id: offId,
                            mangaKey: mangaObj.key,
                            mangaName: mangaObj.name,
                            chapNum: Number(cNum),
                            engineLabel: winningLabel,
                            blobs: chapBlobs,
                            savedAt: Date.now()
                        });
                        tx.oncomplete = () => res();
                        tx.onerror = () => rej(tx.error);
                    });
                    state.offlineIndex[offId] = {
                        mangaKey: mangaObj.key,
                        mangaName: mangaObj.name,
                        chapNum: Number(cNum),
                        pagesCount: chapBlobs.length,
                        bytes: bytesSum,
                        savedAt: Date.now()
                    };
                }
            }

            if (!volBatchCancelFlag && chapBlobs && chapBlobs.length) {
                savedCount++;
                if (zip) {
                    const folder = `Cap_${String(cNum).padStart(4, '0')}`;
                    chapBlobs.forEach((blob, pIdx) => {
                        const ext = (blob.type && blob.type.includes('png')) ? 'png' : (blob.type && blob.type.includes('jpeg') ? 'jpg' : 'webp');
                        zip.file(`${folder}/Pag_${String(pIdx + 1).padStart(3, '0')}.${ext}`, blob);
                    });
                }
                if (pdfBlobsCollector) {
                    chapBlobs.forEach(blob => pdfBlobsCollector.push(blob));
                }
            }
        }

        saveState();
        updateOfflineStatsBadge();
        renderDetailChaptersList();

        if (volBatchCancelFlag) {
            showToast('Operazione Interrotta', `Salvati ${savedCount} capitoli prima dello stop.`);
        } else if (savedCount === 0) {
            showToast('Nessun Capitolo Scaricabile', 'Questi capitoli potrebbero essere in simulpub protetto esterno.');
        } else if (mode === 'cbz' && zip) {
            if (statTxt) statTxt.textContent = `Compressione archivio Volume .CBZ (${savedCount} cap.)...`;
            if (barEl) barEl.style.width = '98%';
            const firstC = chapsInRange[0].chapNum;
            const lastC = chapsInRange[chapsInRange.length - 1].chapNum;
            zip.file('ComicInfo.xml', `<?xml version="1.0" encoding="utf-8"?><ComicInfo><Series>${mangaObj.name.replace(/[<>&]/g, '')}</Series><Title>${mangaObj.name.replace(/[<>&]/g, '')} Cap. ${firstC}-${lastC}</Title><Manga>Yes</Manga></ComicInfo>`);
            const cbzBlob = await zip.generateAsync({ type: 'blob', compression: 'STORE' });
            const fname = `${mangaObj.name.replace(/[^a-z0-9]+/gi, '_')}_Volume_Cap_${firstC}-${lastC}.cbz`;
            const a = document.createElement('a');
            a.href = URL.createObjectURL(cbzBlob);
            a.download = fname;
            document.body.appendChild(a);
            a.click();
            a.remove();
            showToast('Volume .CBZ Pronto! 📦', `${fname} scaricato + salvato anche Offline in-app!`);
        } else if (mode === 'pdf' && pdfBlobsCollector && pdfBlobsCollector.length > 0) {
            if (statTxt) statTxt.textContent = `Impaginazione Volume .PDF Kindle/eReader (${pdfBlobsCollector.length} tavole)...`;
            if (barEl) barEl.style.width = '98%';
            const firstC = chapsInRange[0].chapNum;
            const lastC = chapsInRange[chapsInRange.length - 1].chapNum;
            const baseName = `${mangaObj.name.replace(/[^a-z0-9]+/gi, '_')}_Volume_Cap_${firstC}-${lastC}`;
            await buildAndDownloadMangaPdf(pdfBlobsCollector, baseName);
            showToast('Volume .PDF Pronto! 📄', `${baseName}.pdf scaricato + salvato anche Offline in-app!`);
        } else {
            showToast('Volume Salvato Offline! 📥', `${savedCount} capitoli di ${mangaObj.name} pronti per la lettura senza internet.`);
        }
    } catch (_) {
        showToast('Errore Download Volume', 'Verifica la connessione e riprova con un range più piccolo.');
    } finally {
        volBatchRunning = false;
        if (progBox) progBox.classList.add('hidden');
    }
}

// Salva Offline + Esporta .CBZ rapido del capitolo già aperto nel Lettore OLED!
async function exportOrSaveCurrentOpenChapter() {
    if (!readerState.manga || !readerState.pages.length) return;
    const m = readerState.manga;
    const cNum = readerState.chapNum;
    const offId = makeOfflineChapId(m.key, cNum);

    showToast('Salvataggio Capitolo 📥', `Download tavole Cap. ${cNum} in Offline + .CBZ...`);
    try {
        await ensureJsZipLoaded();
        const blobs = [];
        let totalBytes = 0;
        for (let i = 0; i < readerState.pages.length; i += 4) {
            const chunk = readerState.pages.slice(i, i + 4);
            const resBlobs = await Promise.all(chunk.map(p => fetchImageBlobWithFallback(p)));
            resBlobs.forEach(b => { blobs.push(b); totalBytes += b.size; });
        }

        if (m.source !== 'Locale .CBZ') {
            const db = await openOfflineIdb();
            await new Promise((res, rej) => {
                const tx = db.transaction(OFFLINE_STORE_NAME, 'readwrite');
                tx.objectStore(OFFLINE_STORE_NAME).put({
                    id: offId,
                    mangaKey: m.key,
                    mangaName: m.name,
                    chapNum: Number(cNum),
                    engineLabel: 'Reader Direct',
                    blobs,
                    savedAt: Date.now()
                });
                tx.oncomplete = () => res();
                tx.onerror = () => rej(tx.error);
            });
            state.offlineIndex[offId] = {
                mangaKey: m.key,
                mangaName: m.name,
                chapNum: Number(cNum),
                pagesCount: blobs.length,
                bytes: totalBytes,
                savedAt: Date.now()
            };
            saveState();
            updateOfflineStatsBadge();
        }

        const zip = new JSZip();
        blobs.forEach((b, idx) => {
            const ext = (b.type && b.type.includes('png')) ? 'png' : 'webp';
            zip.file(`Pag_${String(idx + 1).padStart(3, '0')}.${ext}`, b);
        });
        const cbz = await zip.generateAsync({ type: 'blob', compression: 'STORE' });
        const fname = `${m.name.replace(/[^a-z0-9]+/gi, '_')}_Cap_${cNum}.cbz`;
        const a = document.createElement('a');
        a.href = URL.createObjectURL(cbz);
        a.download = fname;
        document.body.appendChild(a);
        a.click();
        a.remove();
        showToast('Salvato Offline & .CBZ! ✓', `${fname} scaricato e memorizzato in-app.`);
    } catch (_) {
        showToast('Errore Salvataggio', 'Impossibile esportare alcune tavole di questo capitolo.');
    }
}

// Gestione Tag / Categorie Personalizzate
function renderDetailTagsBar() {
    const box = document.getElementById('detTagsList');
    if (!box || !activeDetailManga) return;
    const libItem = state.library[activeDetailManga.key] || activeDetailManga;
    const itemTags = Array.isArray(libItem.tags) ? libItem.tags : [];
    const allTags = [...new Set([...(state.customTags || []), ...itemTags])];

    box.innerHTML = allTags.map(tag => {
        const active = itemTags.includes(tag);
        const safeTag = tag.replace(/'/g, "\\'");
        return `<button onclick="toggleTagOnActiveManga('${safeTag}')" class="px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${active ? 'bg-violet-600 text-white shadow' : 'bg-oled border border-zinc-800 text-zinc-400 hover:text-white'}">${active ? '✓ ' : ''}${tag}</button>`;
    }).join('');
}

function toggleTagOnActiveManga(tag) {
    if (!activeDetailManga) return;
    const key = activeDetailManga.key;
    const item = state.library[key] || normalizeBentoEntry(activeDetailManga);
    if (!Array.isArray(item.tags)) item.tags = [];
    if (item.tags.includes(tag)) {
        item.tags = item.tags.filter(t => t !== tag);
    } else {
        item.tags.push(tag);
    }
    state.library[key] = item;
    activeDetailManga = item;
    document.getElementById('detStatusSelect').value = item.status || 'reading';
    saveState();
    renderDetailTagsBar();
    renderLibrary();
}

function addCustomTagToActiveManga() {
    const inp = document.getElementById('detNewTagInput');
    const val = (inp?.value || '').trim();
    if (!val) return;
    if (!Array.isArray(state.customTags)) state.customTags = [];
    if (!state.customTags.includes(val)) state.customTags.push(val);
    inp.value = '';
    toggleTagOnActiveManga(val);
}

// Lettore File Locali .CBZ / .ZIP tramite JSZip
async function handleLocalCbzUpload(ev) {
    const file = ev.target.files?.[0];
    if (!file) return;
    ev.target.value = '';

    try {
        await ensureJsZipLoaded();
    } catch (_) {
        showToast('Modulo .CBZ non disponibile', 'Connettiti un istante per inizializzare il lettore .CBZ.');
        return;
    }

    showToast('Apertura .CBZ Locale 📂', `Estrazione tavole da ${file.name}...`);
    try {
        const zip = await JSZip.loadAsync(file);
        const imgEntries = [];
        zip.forEach((relPath, zipEntry) => {
            if (!zipEntry.dir && /\.(?:jpg|jpeg|png|webp|avif|gif)$/i.test(relPath) && !relPath.includes('__MACOSX')) {
                imgEntries.push(zipEntry);
            }
        });

        imgEntries.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
        if (!imgEntries.length) {
            showToast('Nessuna Immagine', 'Il file selezionato non contiene tavole manga.');
            return;
        }

        revokeActiveOfflineUrls();
        const pages = [];
        for (const entry of imgEntries) {
            const blob = await entry.async('blob');
            const url = URL.createObjectURL(blob);
            activeOfflineObjectUrls.push(url);
            pages.push({ displayUrl: url, rawUrl: url, fullHd: url });
        }

        const cleanTitle = file.name.replace(/\.(?:cbz|zip)$/i, '').replace(/[_-]+/g, ' ').trim();
        const localManga = normalizeBentoEntry({ name: cleanTitle, source: 'Locale .CBZ', latestChapter: 1 });
        activeDetailManga = localManga;
        chapterBucketsByNum = new Map([[1, []]]);
        unifiedChaptersList = [{ chapNum: 1, title: cleanTitle, variants: [], hasIt: true, hasEn: false }];

        readerState.manga = localManga;
        readerState.chapNum = 1;
        readerState.availableVariants = [];
        readerState.activeVariantUid = 'local_cbz';
        readerState.pages = pages;
        readerState.loadedCount = 0;
        readerState.currentPage = 1;
        readerState.hudVisible = true;

        stopAutoScroll();
        syncReaderHudVisibility();
        document.getElementById('readerOverlay').classList.remove('hidden');
        document.getElementById('readerLoadingBox').classList.add('hidden');
        document.getElementById('readerFallbackPanel').classList.add('hidden');
        document.body.style.overflow = 'hidden';

        document.getElementById('readerTitle').textContent = cleanTitle;
        populateReaderChapterDropdown(1);
        finishReaderLoadSuccess({ uid: 'local_cbz', engineLabel: `📂 File .CBZ (${pages.length}p)` }, pages);
        refreshIconsFast();
    } catch (_) {
        showToast('Errore .CBZ', 'Impossibile leggere questo archivio .CBZ/.ZIP.');
    }
}

// =========================================================================
// 8. SCHEDA MANGA CON AGGREGATORE UNIVERSALE UNIFICATO (DEDUPLICATO PER CAPITOLO)
// =========================================================================
let activeDetailManga = null;
let chapterBucketsByNum = new Map(); // Map<number, Array<SourceVariant>>
let unifiedChaptersList = [];        // Array ordinato di capitoli unificati
let detailLangFilter = 'all';        // 'all' | 'it' | 'en'
let detailSortDesc = true;
let detailFetchToken = 0;

function openMangaByKey(key) {
    const item = state.library[key];
    if (item) openMangaDetail(item);
}

function setEnginePillState(engineCode, status, count = 0) {
    const el = document.getElementById(`engPill-${engineCode}`);
    if (!el) return;
    const names = {
        md: 'MangaDex',
        mw: `MangaWorld (${getDomainShortSuffix(state.activeDomain)})`,
        mp: 'MangaPill HD',
        wc: 'WeebCentral/Nato',
        mk: 'Katana/Buddy',
        bt: 'Bato/NovelCool',
        mh: 'Manhwa & 18+ Hub'
    };
    if (status === 'loading') {
        el.className = 'px-2 py-0.5 rounded bg-oled border border-zinc-800 text-zinc-400 font-semibold';
        el.textContent = `⏳ ${names[engineCode]}`;
    } else if (status === 'ok' && count > 0) {
        el.className = 'px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 font-bold';
        el.textContent = `✓ ${names[engineCode]} (${count})`;
    } else {
        el.className = 'px-2 py-0.5 rounded bg-oled border border-zinc-800/60 text-zinc-500 font-medium';
        el.textContent = `• ${names[engineCode]} (0)`;
    }
}

async function openMangaDetail(mangaObj, forceNetworkRefresh = false) {
    activeDetailManga = mangaObj;
    chapterBucketsByNum = new Map();
    unifiedChaptersList = [];
    detailLangFilter = 'all';
    detailSortDesc = true;
    const myToken = ++detailFetchToken;

    document.getElementById('detailModal').classList.remove('hidden');
    document.body.style.overflow = 'hidden';

    document.getElementById('detStickyTitle').textContent = mangaObj.name;
    document.getElementById('detTitleText').textContent = mangaObj.name;
    document.getElementById('detSourceTag').textContent = mangaObj.source || 'Universale';
    document.getElementById('detProgressTag').textContent = mangaObj.lastReadNum > 0
        ? `Ultimo letto: Cap. ${mangaObj.lastReadNum} ✏️`
        : 'Imposta Cap. letto ✏️';
    document.getElementById('detEngineStatusPill').textContent = '⚡ Ricerca multi-motore...';
    document.getElementById('detSubInfo').textContent = mangaObj.latestNum > 0
        ? `Ultimo capitolo registrato: Cap. ${mangaObj.latestNum}`
        : 'Aggregazione capitoli ITA + ENG in tempo reale';

    const covEl = document.getElementById('detCoverImg');
    covEl.setAttribute('data-step', '0');
    covEl.onerror = () => window.handleCoverImgError(covEl, encodeURIComponent(mangaObj.name), mangaObj.key);
    covEl.src = state.coverCache?.[mangaObj.name] || wrapCoverWithWsrv(mangaObj.coverUrl) || buildCleanInitialCard(mangaObj.name);

    const inLib = state.library[mangaObj.key];
    document.getElementById('detStatusSelect').value = inLib ? inLib.status : 'none';
    renderDetailTagsBar();
    populateDefaultVolumeRange(mangaObj);
    syncDetailLangFilterButtons();

    // 1. Controlla Cache Sessione (apertura 0ms se già visitato negli ultimi 15 minuti!)
    const cachedSession = !forceNetworkRefresh ? sessionBucketsCache.get(mangaObj.key) : null;
    if (cachedSession && (Date.now() - cachedSession.ts < 15 * 60 * 1000)) {
        chapterBucketsByNum = new Map(cachedSession.bucketsEntries.map(([k, v]) => [k, [...v]]));
        rebuildUnifiedChaptersList();
        updatePrimaryResumeButton();
        renderDetailChaptersList();
        const directCnt = unifiedChaptersList.filter(c => c.variants.length > 0).length;
        document.getElementById('detEngineStatusPill').textContent = `⚡ Cache Istantanea (${directCnt || unifiedChaptersList.length} Cap.)`;
        ['md', 'mw', 'mp', 'wc', 'mk', 'bt', 'mh'].forEach(c => setEnginePillState(c, 'ok', cachedSession.counts?.[c] || 0));
        refreshIconsFast(document.getElementById('detailModal'));
        return;
    }

    // Popola istantaneamente la struttura base dei capitoli noti così l'utente può cliccare SUBITO senza attendere!
    seedInitialKnownChapters(mangaObj);
    rebuildUnifiedChaptersList();
    updatePrimaryResumeButton();
    renderDetailChaptersList();
    refreshIconsFast(document.getElementById('detailModal'));

    // Sincronizza anche il blocco Appunti Serie & il Badge Profilo Serie su misura!
    syncDetailNotesAndProfileUi(mangaObj);
    renderStoryArcTracker(mangaObj);
    document.getElementById('detSceneResultsList').innerHTML = '';

    // 2. Avvia in parallelo TUTTI i 6 Gruppi di Motori Indipendenti!
    ['md', 'mw', 'mp', 'wc', 'mk', 'bt', 'mh'].forEach(c => setEnginePillState(c, 'loading'));
    const engineCounts = { md: 0, mw: 0, mp: 0, wc: 0, mk: 0, bt: 0, mh: 0 };
    let renderDebounceTimer = null;

    const mergeVariants = (arr, code) => {
        if (myToken !== detailFetchToken) return;
        const list = Array.isArray(arr) ? arr : [];
        engineCounts[code] = list.length;
        setEnginePillState(code, 'ok', list.length);
        if (!list.length) return;

        list.forEach(v => {
            const keyNum = Number(v.chapNum.toFixed(2));
            if (!chapterBucketsByNum.has(keyNum)) chapterBucketsByNum.set(keyNum, []);
            const bucket = chapterBucketsByNum.get(keyNum);
            if (!bucket.some(x => x.uid === v.uid)) bucket.push(v);
        });

        clearTimeout(renderDebounceTimer);
        renderDebounceTimer = setTimeout(() => {
            if (myToken !== detailFetchToken) return;
            rebuildUnifiedChaptersList();
            updatePrimaryResumeButton();
            renderDetailChaptersList();
        }, 55);
    };

    // TURBO PRIORITY v12.9: Stadio 1 (0ms) dà il 100% della banda a MangaWorld/Adult ITA + MangaDex; Stadio 2 (+520ms) accoda gli estrattori secondari ENG senza intasare i socket TCP!
    const delayedRun = (ms, fn) => new Promise(r => setTimeout(r, ms)).then(() => (myToken === detailFetchToken ? fn() : []));
    await Promise.allSettled([
        runEngineBMangaWorld(mangaObj).then(r => mergeVariants(r, 'mw')).catch(() => setEnginePillState('mw', 'done', 0)),
        runEngineAMangaDex(mangaObj).then(r => mergeVariants(r, 'md')).catch(() => setEnginePillState('md', 'done', 0)),
        delayedRun(320, () => runEngineGBatoAndNovelCool(mangaObj)).then(r => mergeVariants(r, 'bt')).catch(() => setEnginePillState('bt', 'done', 0)),
        delayedRun(520, () => runEngineFMangaPill(mangaObj)).then(r => mergeVariants(r, 'mp')).catch(() => setEnginePillState('mp', 'done', 0)),
        delayedRun(560, () => runEngineEWeebCentralAndNato(mangaObj)).then(r => mergeVariants(r, 'wc')).catch(() => setEnginePillState('wc', 'done', 0)),
        delayedRun(620, () => runEngineCMangaKatanaAndBuddy(mangaObj)).then(r => mergeVariants(r, 'mk')).catch(() => setEnginePillState('mk', 'done', 0)),
        delayedRun(680, () => runEngineHMadaraAndAdultManhwa(mangaObj)).then(r => mergeVariants(r, 'mh')).catch(() => setEnginePillState('mh', 'done', 0))
    ]);

    if (myToken === detailFetchToken) {
        clearTimeout(renderDebounceTimer);
        // ZERO CAPITOLI FANTASMA: non appena i motori restituiscono i capitoli reali, elimina TUTTI i bucket vuoti privi di fonte!
        const realScrapedNums = [...chapterBucketsByNum.entries()].filter(([, arr]) => arr.length > 0).map(([k]) => k);
        if (realScrapedNums.length > 0) {
            const maxReal = Math.max(...realScrapedNums);
            for (const [k, arr] of chapterBucketsByNum.entries()) {
                if (arr.length === 0 && !isChapterSavedOffline(mangaObj.key, k)) {
                    chapterBucketsByNum.delete(k);
                }
            }
            mangaObj.latestNum = maxReal;
            mangaObj.isPlaceholderCount = false;
            if (state.library[mangaObj.key]) {
                state.library[mangaObj.key].latestNum = maxReal;
                saveState();
            }
        }
        rebuildUnifiedChaptersList();
        updatePrimaryResumeButton();
        renderDetailChaptersList();
        sessionBucketsCache.set(mangaObj.key, {
            bucketsEntries: [...chapterBucketsByNum.entries()],
            counts: engineCounts,
            ts: Date.now()
        });
        const directCount = unifiedChaptersList.filter(c => c.variants.length > 0).length;
        document.getElementById('detEngineStatusPill').textContent = directCount > 0
            ? `✓ ${directCount} Capitoli Scan Pronti`
            : `✓ ${unifiedChaptersList.length} Capitoli Indicizzati`;
    }
}

function seedInitialKnownChapters(mangaObj) {
    // ZERO CAPITOLI FANTASMA (v12.4): carica subito solo gli hash reali già salvati in cache o i capitoli Offline,
    // più al massimo l'ultimo capitolo letto per il pulsante Riprendi mentre i 7 motori rispondono in tempo reale!
    const mKey = mangaObj.key || '';
    Object.entries(state.chapterHashes || {}).forEach(([hk, rHash]) => {
        if (hk.startsWith(mKey + '_') && rHash) {
            const cNum = parseFloat(hk.slice(mKey.length + 1));
            if (!isNaN(cNum)) {
                const kn = Number(cNum.toFixed(2));
                if (!chapterBucketsByNum.has(kn)) chapterBucketsByNum.set(kn, []);
                const b = chapterBucketsByNum.get(kn);
                const isAdult = Boolean(mangaObj.is18 || mangaObj.source === 'MangaWorldAdult');
                if (!b.some(x => x.chapterHash === rHash)) {
                    b.push({
                        uid: `mw_${rHash}`,
                        chapNum: cNum,
                        chapterHash: rHash,
                        title: `Capitolo ${cNum}`,
                        lang: 'it',
                        engine: 'mangaworld',
                        engineLabel: isAdult ? '🇮🇹 MangaWorldAdult (.org)' : `🇮🇹 MangaWorld (${getDomainShortSuffix(state.activeDomain)})`,
                        readUrl: buildMangaReadUrl(mangaObj, cNum, rHash)
                    });
                }
            }
        }
    });

    Object.values(state.offlineIndex || {}).forEach(off => {
        if (off.mangaKey === mKey && !isNaN(off.chapNum)) {
            const kn = Number(Number(off.chapNum).toFixed(2));
            if (!chapterBucketsByNum.has(kn)) chapterBucketsByNum.set(kn, []);
        }
    });

    if (chapterBucketsByNum.size === 0) {
        const startC = mangaObj.lastReadNum > 0 ? Number(mangaObj.lastReadNum.toFixed(2)) : 1;
        chapterBucketsByNum.set(startC, []);
    }
}

function getPreferredTargetLang() {
    return state.langMode === 'en' ? 'en' : 'it';
}

function sortVariantsByPreference(variants) {
    const wantedLang = getPreferredTargetLang();
    const currMangaKey = readerState.manga?.key || activeDetailManga?.key || '';
    const hasSticky = readerState.stickyMangaKey === currMangaKey && readerState.stickyEngine;
    // Per l'Italiano diamo leggera priorità a MangaWorld (.me) e MangaDex ITA, più +45 punti alla fonte che stai già leggendo (Sticky Lock)!
    const engineRank = { komga: 52, mangaworld: 46, mangadex: 44, mangapill: 38, madara: 37, weebcentral: 36, bato: 34, novelcool: 32, natomanga: 30, mangakatana: 28, mangabuddy: 26 };
    return [...variants].sort((a, b) => {
        const langScoreA = a.lang === wantedLang ? 200 : 20;
        const langScoreB = b.lang === wantedLang ? 200 : 20;
        if (langScoreB !== langScoreA) return langScoreB - langScoreA;

        const stickyA = (hasSticky && a.engine === readerState.stickyEngine && a.lang === readerState.stickyLang) ? 45 : 0;
        const stickyB = (hasSticky && b.engine === readerState.stickyEngine && b.lang === readerState.stickyLang) ? 45 : 0;
        return ((engineRank[b.engine] || 10) + stickyB) - ((engineRank[a.engine] || 10) + stickyA);
    });
}

function rebuildUnifiedChaptersList() {
    const out = [];
    const mKey = activeDetailManga?.key || readerState.manga?.key || '';
    const hasRealScraped = [...chapterBucketsByNum.values()].some(arr => arr && arr.length > 0);
    for (const [chapNum, rawVariants] of chapterBucketsByNum.entries()) {
        // Non mostrare MAI righe fantasma vuote (senza IT/EN) quando abbiamo già capitoli reali!
        if (hasRealScraped && (!rawVariants || rawVariants.length === 0) && !isChapterSavedOffline(mKey, chapNum)) {
            continue;
        }
        const sortedVars = sortVariantsByPreference(rawVariants);
        const hasIt = sortedVars.some(v => v.lang === 'it');
        const hasEn = sortedVars.some(v => v.lang === 'en');
        const bestTitle = sortedVars.find(v => v.title && v.title.includes('—'))?.title || `Capitolo ${chapNum}`;

        out.push({
            chapNum,
            title: bestTitle,
            variants: sortedVars,
            hasIt,
            hasEn
        });
    }

    out.sort((a, b) => detailSortDesc ? b.chapNum - a.chapNum : a.chapNum - b.chapNum);
    unifiedChaptersList = out;

    // Aggiorna latestNum reale della serie se abbiamo scoperto nuovi capitoli!
    if (activeDetailManga && out.length > 0) {
        const highest = Math.max(...out.map(c => c.chapNum));
        if (highest > (activeDetailManga.latestNum || 0)) {
            activeDetailManga.latestNum = highest;
            document.getElementById('detSubInfo').textContent = `Ultimo capitolo disponibile: Cap. ${highest}`;
        }
    }
}

function updatePrimaryResumeButton() {
    if (!activeDetailManga || !unifiedChaptersList.length) return;
    const last = activeDetailManga.lastReadNum || 0;
    const asc = [...unifiedChaptersList].sort((a, b) => a.chapNum - b.chapNum);

    let target = asc[0];
    let label = `Inizia dal Capitolo ${target.chapNum}`;

    const savedPage = (activeDetailManga.lastPageChap && Math.abs(activeDetailManga.lastPageChap - last) < 0.001 && activeDetailManga.lastPage > 1)
        ? activeDetailManga.lastPage
        : 0;
    if (last > 0) {
        if (savedPage > 1) {
            target = asc.find(c => Math.abs(c.chapNum - last) < 0.001) || asc[0];
            label = `Riprendi: Cap. ${target.chapNum} • Pag. ${savedPage}`;
        } else {
            const nextUnread = asc.find(c => c.chapNum > last + 0.001);
            if (nextUnread) {
                target = nextUnread;
                label = `Riprendi: Capitolo ${nextUnread.chapNum}`;
            } else {
                target = asc[asc.length - 1];
                label = `Rileggi Ultimo: Capitolo ${target.chapNum}`;
            }
        }
    }

    document.getElementById('detPrimaryReadBtnText').textContent = label;
}

function startOrResumeManga() {
    if (!activeDetailManga || !unifiedChaptersList.length) return;
    const last = activeDetailManga.lastReadNum || 0;
    const hasMidChapterPage = activeDetailManga.lastPageChap && Math.abs(activeDetailManga.lastPageChap - last) < 0.001 && activeDetailManga.lastPage > 1;
    const asc = [...unifiedChaptersList].sort((a, b) => a.chapNum - b.chapNum);
    let target = asc[0];
    if (last > 0) {
        if (hasMidChapterPage) {
            target = asc.find(c => Math.abs(c.chapNum - last) < 0.001) || asc[0];
        } else {
            target = asc.find(c => c.chapNum > last + 0.001) || asc[asc.length - 1];
        }
    }
    openUniversalReaderForChapter(target.chapNum);
}

function setDetailLangFilter(f) {
    detailLangFilter = f;
    syncDetailLangFilterButtons();
    renderDetailChaptersList();
}

function syncDetailLangFilterButtons() {
    ['all', 'it', 'en', 'offline'].forEach(k => {
        const btn = document.getElementById(`detLf-${k}`);
        if (!btn) return;
        btn.className = k === detailLangFilter
            ? 'px-2.5 py-1 rounded-lg text-[11px] font-extrabold bg-violet-600 text-white'
            : `px-2.5 py-1 rounded-lg text-[11px] font-bold bg-oled border border-zinc-800 ${k === 'offline' ? 'text-emerald-300' : 'text-zinc-300'}`;
    });
}

function toggleChapterSortDir() {
    detailSortDesc = !detailSortDesc;
    document.getElementById('detSortDirBtn').textContent = detailSortDesc ? '↓ Recenti' : '↑ Dal Cap. 1';
    rebuildUnifiedChaptersList();
    renderDetailChaptersList();
}

function refreshDetailScrapers() {
    if (activeDetailManga) {
        sessionBucketsCache.delete(activeDetailManga.key);
        openMangaDetail(activeDetailManga, true);
    }
}

function renderDetailChaptersList() {
    const container = document.getElementById('detChaptersContainer');
    const q = (document.getElementById('detChapterFilter').value || '').trim().toLowerCase();
    const lastRead = activeDetailManga?.lastReadNum || 0;

    const mKey = activeDetailManga?.key || '';
    const filtered = unifiedChaptersList.filter(ch => {
        if (detailLangFilter === 'it' && !ch.hasIt) return false;
        if (detailLangFilter === 'en' && !ch.hasEn) return false;
        if (detailLangFilter === 'offline' && !isChapterSavedOffline(mKey, ch.chapNum)) return false;
        if (q && !String(ch.chapNum).includes(q) && !ch.title.toLowerCase().includes(q)) return false;
        return true;
    });

    if (!filtered.length) {
        container.innerHTML = `
            <div class="bg-surface border border-zinc-800 rounded-2xl p-6 text-center space-y-2">
                <p class="text-xs text-zinc-300 font-semibold">Nessun capitolo corrispondente al filtro selezionato.</p>
                ${detailLangFilter !== 'all' ? `<button onclick="setDetailLangFilter('all')" class="px-3.5 py-1.5 rounded-xl bg-violet-600 text-white text-xs font-bold">Mostra Tutte le Lingue (ITA + ENG)</button>` : ''}
            </div>
        `;
        return;
    }

    const slice = q ? filtered : filtered.slice(0, 300);

    container.innerHTML = slice.map(ch => {
        const isLastRead = lastRead > 0 && Math.abs(ch.chapNum - lastRead) < 0.01;
        const isRead = lastRead > 0 && ch.chapNum <= lastRead;
        const primaryVar = ch.variants[0];

        const badgesHtml = ch.variants.length > 0
            ? ch.variants.slice(0, 3).map(v => `
                <span class="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-[10px] font-extrabold">
                    ${v.engineLabel}${v.pagesCount ? ` • ${v.pagesCount}p` : ''}
                </span>
            `).join('')
            : `<span class="px-2 py-0.5 rounded bg-oled border border-zinc-800 text-zinc-400 text-[10px] font-semibold">⚡ Risoluzione Automatica al Tap</span>`;

        const offId = makeOfflineChapId(mKey, ch.chapNum);
        const isOff = Boolean(state.offlineIndex?.[offId]);
        const isDl = downloadingChapSet.has(offId);
        const resumePgBadge = (isLastRead && activeDetailManga?.lastPage > 1 && Math.abs((activeDetailManga?.lastPageChap || 0) - ch.chapNum) < 0.01)
            ? `<span class="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[9px] font-extrabold">PAG. ${activeDetailManga.lastPage}</span>`
            : '';

        return `
            <div onclick="openUniversalReaderForChapter(${ch.chapNum})" class="cursor-pointer p-3 rounded-2xl border transition flex items-center justify-between gap-2 ${isLastRead ? 'bg-violet-950/40 border-violet-500/60' : 'bg-surface border-zinc-800 hover:border-emerald-500/50'}">
                <div class="min-w-0 flex-1 space-y-1">
                    <div class="flex flex-wrap items-center gap-1.5">
                        <span class="font-bold text-xs sm:text-sm ${isRead && !isLastRead ? 'text-zinc-500' : 'text-white'}">${isRead ? '✓ ' : ''}${ch.title}</span>
                        ${isLastRead ? '<span class="px-1.5 py-0.5 rounded bg-violet-600 text-white text-[9px] font-extrabold">ULTIMO LETTO</span>' : ''}
                        ${resumePgBadge}
                    </div>
                    <div class="flex flex-wrap items-center gap-1.5">
                        ${isOff ? '<span class="px-2 py-0.5 rounded bg-emerald-500 text-zinc-950 text-[10px] font-extrabold">📥 OFFLINE PRONTO</span>' : ''}
                        ${badgesHtml}
                    </div>
                </div>
                <div class="flex items-center gap-1.5 shrink-0">
                    <button onclick="toggleOrDownloadChapterOffline(${ch.chapNum}, event)" class="w-8 h-8 rounded-xl border text-xs font-extrabold flex items-center justify-center transition ${isOff ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300' : isDl ? 'bg-amber-500/20 border-amber-500/40 text-amber-300 animate-pulse' : 'bg-oled border-zinc-700 hover:border-emerald-400 text-zinc-300'}" title="${isOff ? 'Salvato Offline (clicca per rimuovere)' : 'Scarica capitolo offline'}">
                        ${isOff ? '✓' : isDl ? '⏳' : '⬇'}
                    </button>
                    <span class="px-3 py-1.5 rounded-xl ${primaryVar || isOff ? 'bg-emerald-500 text-zinc-950' : 'bg-violet-600 text-white'} text-xs font-extrabold shrink-0">
                        Leggi
                    </span>
                </div>
            </div>
        `;
    }).join('');
}

// =========================================================================
// 9. UNIVERSAL AUTOMATIC CHAPTER RESOLVER & LETTORE OLED v6.0
// =========================================================================
let readerState = {
    manga: null,
    chapNum: 1,
    availableVariants: [],
    activeVariantUid: null,
    stickyMangaKey: null,
    stickyEngine: null,
    stickyLang: null,
    pages: [],
    loadedCount: 0,
    currentPage: 1,
    hudVisible: true,
    preloadedNextChap: null,
    openToken: 0
};

function appendReaderLog(msg) {
    const box = document.getElementById('readerStepLog');
    if (!box) return;
    const line = document.createElement('div');
    line.textContent = `› ${msg}`;
    box.appendChild(line);
}

// Risolve in PARALLELO TOTALE tutte le varianti per `(manga, chapNum)` (niente più attese in serie!)
async function discoverOnDemandVariantsForChapter(mangaObj, chapNum, logFn) {
    const keyNum = Number(Number(chapNum).toFixed(2));
    let bucket = chapterBucketsByNum.get(keyNum) || [];

    // Fast-Path Istantaneo: se conosciamo già l'hash `/read/<hash>` salvato di MangaWorld, iniettalo subito a 0ms!
    const savedHash = state.chapterHashes?.[`${mangaObj.key}_${chapNum}`];
    if (savedHash && !state.disabledSources['mangaworld'] && !bucket.some(v => v.chapterHash === savedHash)) {
        bucket.push({
            uid: `mw_${savedHash}`,
            chapNum: Number(chapNum),
            chapterHash: savedHash,
            lang: 'it',
            engine: 'mangaworld',
            engineLabel: `🇮🇹 MangaWorld (${getDomainShortSuffix(state.activeDomain)})`,
            readUrl: buildMangaReadUrl(mangaObj, chapNum, savedHash)
        });
    }

    const wantedLang = getPreferredTargetLang();
    const ingestList = (arr) => {
        if (!Array.isArray(arr)) return;
        arr.forEach(v => {
            const kn = Number(v.chapNum.toFixed(2));
            if (!chapterBucketsByNum.has(kn)) chapterBucketsByNum.set(kn, []);
            const b = chapterBucketsByNum.get(kn);
            if (!b.some(x => x.uid === v.uid)) b.push(v);
        });
    };

    // STADIO 1 TURBO (ITA-FIRST): interroga subito MangaWorld/Adult + MangaDex con 100% della banda!
    logFn(`⚡ Turbo Stage 1: ricerca prioritaria ITA per Cap. ${chapNum}...`);
    const [mdRes, mwRes] = await Promise.allSettled([
        !bucket.some(v => v.engine === 'mangadex') ? queryMangaDexExactChapter(mangaObj, chapNum) : Promise.resolve([]),
        (!bucket.some(v => v.engine === 'mangaworld' && v.chapterHash) && !(state.disabledSources['mangaworld'] && state.disabledSources['mangaworldadult'])) ? runEngineBMangaWorld(mangaObj) : Promise.resolve([])
    ]);
    if (mdRes.status === 'fulfilled') mdRes.value.forEach(v => { if (!bucket.some(x => x.uid === v.uid)) bucket.push(v); });
    if (mwRes.status === 'fulfilled') ingestList(mwRes.value);
    bucket = chapterBucketsByNum.get(keyNum) || bucket;

    // Se abbiamo GIÀ trovato il capitolo nella lingua richiesta (es. Italiano su MangaWorld o MangaDex), APRI SUBITO A RAZZO senza aspettare i 5 siti inglesi!
    if (bucket.some(v => v.lang === wantedLang)) {
        chapterBucketsByNum.set(keyNum, bucket);
        rebuildUnifiedChaptersList();
        return sortVariantsByPreference(bucket);
    }

    // STADIO 2 (Solo se il capitolo non era su MangaWorld/MangaDex nella lingua richiesta): interroga Bato/NovelCool + gli hub internazionali ENG!
    logFn(`Ricerca estesa su Bato/NovelCool + Hub Internazionali per Cap. ${chapNum}...`);
    const [mpRes, wcRes, mkRes, btRes, mhRes] = await Promise.allSettled([
        !bucket.some(v => v.engine === 'mangapill') ? runEngineFMangaPill(mangaObj) : Promise.resolve([]),
        !bucket.some(v => v.engine === 'weebcentral') ? runEngineEWeebCentralAndNato(mangaObj) : Promise.resolve([]),
        !bucket.some(v => v.engine === 'mangakatana' || v.engine === 'mangabuddy') ? runEngineCMangaKatanaAndBuddy(mangaObj) : Promise.resolve([]),
        !bucket.some(v => v.engine === 'bato' || v.engine === 'novelcool') ? runEngineGBatoAndNovelCool(mangaObj) : Promise.resolve([]),
        !bucket.some(v => v.engine === 'madara') ? runEngineHMadaraAndAdultManhwa(mangaObj) : Promise.resolve([])
    ]);
    [mpRes, wcRes, mkRes, btRes, mhRes].forEach(res => {
        if (res.status === 'fulfilled') ingestList(res.value);
    });

    bucket = chapterBucketsByNum.get(keyNum) || bucket;

    // Aggiunge tentativo diretto MangaWorld SOLO se lo scraper lista non era riuscito a rispondere affatto
    if (mwRes.status === 'rejected' && !bucket.some(v => v.engine === 'mangaworld') && !state.disabledSources['mangaworld'] && (mangaObj.urlName || mangaObj.mangaPageUrl?.includes('mangaworld'))) {
        bucket.push({
            uid: `mw_smart_${chapNum}`,
            chapNum: Number(chapNum),
            lang: 'it',
            engine: 'mangaworld',
            engineLabel: `🇮🇹 MangaWorld (${getDomainShortSuffix(state.activeDomain)})`,
            readUrl: buildMangaReadUrl(mangaObj, chapNum, '')
        });
    }

    const cache = getCachedSlugObj(mangaObj);
    if (cache.mkPageUrl && !bucket.some(v => v.engine === 'mangakatana')) {
        bucket.push({
            uid: `mk_direct_${chapNum}`,
            chapNum: Number(chapNum),
            lang: 'en',
            engine: 'mangakatana',
            engineLabel: '🇬🇧 MangaKatana Direct',
            readUrl: `${cache.mkPageUrl.replace(/\/$/, '')}/c${chapNum}`
        });
    }

    chapterBucketsByNum.set(keyNum, bucket);
    rebuildUnifiedChaptersList();
    return sortVariantsByPreference(bucket);
}

// Gara parallela delle tavole: avvia contemporaneamente le migliori fonti così il primo server che risponde apre subito il capitolo!
// Risoluzione a 2 Livelli Separati (v11.1):
// Livello 1: interroga PRIMA e SOLO le fonti nella tua lingua preferita (es. Italiano: MangaWorld, MangaDex ITA, Bato ITA, NovelCool ITA) dando priorità alla fonte attiva (Sticky Source).
// Livello 2: interroga l'altra lingua (es. Inglese) SOLO ED ESCLUSIVAMENTE se TUTTE le fonti italiane non hanno il capitolo!
async function raceSingleLangGroup(group, logFn) {
    if (!group || !group.length) return null;
    if (group.length === 1) {
        try {
            const pgs = await extractPagesFromSourceVariant(group[0], logFn);
            if (pgs && pgs.length > 0) return { winningVariant: group[0], pages: pgs };
        } catch (_) {}
        return null;
    }

    const top = group.slice(0, 3);
    try {
        return await Promise.any(top.map(async (cand, idx) => {
            // 550ms di vantaggio reale alla tua fonte attiva (#1) rispetto alla #2 della STESSA lingua!
            if (idx > 0) await new Promise(r => setTimeout(r, idx * 550));
            const extracted = await extractPagesFromSourceVariant(cand, logFn);
            if (!extracted || extracted.length === 0) throw new Error('empty');
            return { winningVariant: cand, pages: extracted };
        }));
    } catch (_) {
        for (const rest of group.slice(3)) {
            try {
                const extracted = await extractPagesFromSourceVariant(rest, logFn);
                if (extracted && extracted.length > 0) return { winningVariant: rest, pages: extracted };
            } catch (__) {}
        }
        return null;
    }
}

async function raceExtractPagesFromVariants(variants, logFn, respectFirstPriority = true) {
    if (!variants || !variants.length) return null;
    if (!respectFirstPriority) {
        const pgs = await extractPagesFromSourceVariant(variants[0], logFn);
        if (pgs && pgs.length > 0) return { winningVariant: variants[0], pages: pgs };
        return null;
    }

    const sorted = sortVariantsByPreference(variants);
    const wantedLang = getPreferredTargetLang();
    const primaryLangVars = sorted.filter(v => v.lang === wantedLang);
    const fallbackLangVars = sorted.filter(v => v.lang !== wantedLang);

    // 1. Prova ESCLUSIVAMENTE la lingua scelta (es. Italiano) fino in fondo senza far mai intromettere server inglesi!
    if (primaryLangVars.length > 0) {
        const wonPrimary = await raceSingleLangGroup(primaryLangVars, logFn);
        if (wonPrimary && wonPrimary.pages.length > 0) return wonPrimary;
    }

    // 2. Solo se NESSUN motore nella lingua principale aveva il capitolo, ripiega sulla lingua secondaria
    if (fallbackLangVars.length > 0) {
        const wonFallback = await raceSingleLangGroup(fallbackLangVars, logFn);
        if (wonFallback && wonFallback.pages.length > 0) {
            return { ...wonFallback, usedLangFallback: primaryLangVars.length > 0 || wantedLang === 'it' };
        }
    }
    return null;
}

// Pre-riscaldamento speculativo sicuro (rispetta rigorosamente la lingua preferita!)
async function speculativeWarmChapter(mangaKey, chapNum) {
    const cacheKey = `${mangaKey}_${Number(chapNum).toFixed(2)}`;
    if (hotPagesMemoryCache.has(cacheKey) || inFlightSpeculative.has(cacheKey)) return;
    const item = state.library[mangaKey];
    if (!item || isChapterSavedOffline(mangaKey, chapNum)) return;

    inFlightSpeculative.add(cacheKey);
    try {
        const wantedLang = getPreferredTargetLang();
        const fastCandidates = [];
        const savedHash = state.chapterHashes?.[`${mangaKey}_${chapNum}`];
        if (savedHash && !state.disabledSources['mangaworld']) {
            fastCandidates.push({
                uid: `mw_${savedHash}`,
                chapNum: Number(chapNum),
                chapterHash: savedHash,
                lang: 'it',
                engine: 'mangaworld',
                engineLabel: `🇮🇹 MangaWorld (${getDomainShortSuffix(state.activeDomain)})`,
                readUrl: buildMangaReadUrl(item, chapNum, savedHash)
            });
        }
        if (item.mdUuid && !state.disabledSources['mangadex']) {
            const mdExact = await queryMangaDexExactChapter(item, chapNum);
            mdExact.forEach(v => fastCandidates.push(v));
        }

        // Se l'utente legge in Italiano ma `fastCandidates` ha trovato solo Inglese (perché MangaWorld non era ancora stato interrogato), interroga prima MangaWorld!
        if (wantedLang === 'it' && !fastCandidates.some(v => v.lang === 'it') && !state.disabledSources['mangaworld']) {
            try {
                const mwChaps = await runEngineBMangaWorld(item);
                mwChaps.filter(c => Math.abs(c.chapNum - Number(chapNum)) < 0.01).forEach(v => fastCandidates.push(v));
            } catch (_) {}
        }

        const sorted = sortVariantsByPreference(fastCandidates);
        if (sorted.some(v => v.lang === wantedLang)) {
            const won = await raceExtractPagesFromVariants(sorted, () => {}, true);
            if (won && won.pages.length > 0) {
                hotPagesMemoryCache.set(cacheKey, {
                    winningVariant: won.winningVariant,
                    pages: won.pages,
                    availableVariants: sorted,
                    ts: Date.now()
                });
                won.pages.slice(0, 2).forEach(p => {
                    const im = new Image();
                    im.referrerPolicy = 'no-referrer';
                    im.src = p.displayUrl;
                });
            }
        }
    } catch (_) {
    } finally {
        inFlightSpeculative.delete(cacheKey);
    }
}

async function openUniversalReaderForChapter(chapNum, forcedVariantUid = null) {
    if (!activeDetailManga) return;
    const myToken = ++readerState.openToken;
    stopAutoScroll();
    stopGyroTiltScroll();
    resetGuidedPanelState();
    applyMangaSeriesProfile(activeDetailManga);

    // Se stiamo aprendo un manga diverso dal precedente, azzera Sticky Source & Preloader del vecchio manga!
    if (readerState.stickyMangaKey !== activeDetailManga.key) {
        readerState.stickyMangaKey = activeDetailManga.key;
        readerState.stickyEngine = null;
        readerState.stickyLang = null;
        readerState.preloadedNextChap = null;
    }

    const prevItem = state.library[activeDetailManga.key] || activeDetailManga;
    const savedResumePage = (prevItem.lastPageChap && Math.abs(prevItem.lastPageChap - Number(chapNum)) < 0.001 && prevItem.lastPage > 1)
        ? prevItem.lastPage
        : 1;

    readerState.manga = activeDetailManga;
    readerState.chapNum = Number(chapNum);
    readerState.targetResumePage = savedResumePage;
    readerState.pages = [];
    pageDialogueFactorMap.clear();
    readerState.loadedCount = 0;
    readerState.currentPage = 1;
    readerState.hudVisible = true;
    document.getElementById('readerSourcePopover').classList.add('hidden');
    syncReaderHudVisibility();
    applyOledComfortClass();

    document.getElementById('readerOverlay').classList.remove('hidden');
    document.body.style.overflow = 'hidden';

    document.getElementById('readerTitle').textContent = activeDetailManga.name;
    document.getElementById('readerProviderBadge').textContent = `Cap. ${chapNum}`;
    document.getElementById('readerLoadProgressText').textContent = `Risoluzione tavole Cap. ${chapNum}...`;
    document.getElementById('readerLoadedBar').style.width = '10%';

    populateReaderChapterDropdown(chapNum);
    recordRealProgress(activeDetailManga, Number(chapNum), savedResumePage);

    const wantedLang = getPreferredTargetLang();

    // 0. CONTROLLO ISTANTANEO MEMORIA OFFLINE (IndexedDB)
    if (!forcedVariantUid) {
        const offlineData = await loadOfflineChapterPages(activeDetailManga.key, chapNum);
        if (offlineData && offlineData.pages.length > 0) {
            readerState.availableVariants = [{ uid: 'offline_idb', engineLabel: offlineData.engineLabel }];
            readerState.activeVariantUid = 'offline_idb';
            readerState.pages = offlineData.pages;
            document.getElementById('readerLoadingBox').classList.add('hidden');
            finishReaderLoadSuccess({ uid: 'offline_idb', engineLabel: offlineData.engineLabel }, offlineData.pages);
            return;
        }
    }

    // 0B. CONTROLLO HOT CACHE IN RAM (usata SOLO se appartiene alla lingua richiesta o non esistono alternative!)
    const hotKey = `${activeDetailManga.key}_${Number(chapNum).toFixed(2)}`;
    const hotHit = !forcedVariantUid ? hotPagesMemoryCache.get(hotKey) : null;
    if (hotHit && hotHit.pages.length > 0 && (Date.now() - hotHit.ts < 20 * 60 * 1000) && hotHit.winningVariant?.lang === wantedLang) {
        readerState.availableVariants = hotHit.availableVariants;
        readerState.activeVariantUid = hotHit.winningVariant.uid;
        readerState.pages = hotHit.pages;
        document.getElementById('readerLoadingBox').classList.add('hidden');
        finishReaderLoadSuccess(hotHit.winningVariant, hotHit.pages);
        return;
    }

    // 0C. CONTROLLO PRELOADER CAPITOLO SUCCESSIVO (ora verifica rigorosamente `mangaKey` + numero capitolo esatto + lingua coerente!)
    if (
        !forcedVariantUid &&
        readerState.preloadedNextChap &&
        readerState.preloadedNextChap.mangaKey === activeDetailManga.key &&
        Math.abs(readerState.preloadedNextChap.chapNum - Number(chapNum)) < 0.001 &&
        readerState.preloadedNextChap.pages.length > 0 &&
        readerState.preloadedNextChap.activeVariant?.lang === wantedLang
    ) {
        const pre = readerState.preloadedNextChap;
        readerState.availableVariants = pre.variants;
        readerState.activeVariantUid = pre.activeVariant.uid;
        readerState.pages = pre.pages;
        readerState.preloadedNextChap = null;
        document.getElementById('readerLoadingBox').classList.add('hidden');
        finishReaderLoadSuccess(pre.activeVariant, pre.pages);
        return;
    }

    // Reset schermata di caricamento
    document.getElementById('readerWebtoonStream').innerHTML = '';
    document.getElementById('readerWebtoonStream').classList.add('hidden');
    document.getElementById('readerPagedStream').classList.add('hidden');
    document.getElementById('readerFallbackPanel').classList.add('hidden');
    document.getElementById('readerStepLog').innerHTML = '';
    document.getElementById('readerLoadingBox').classList.remove('hidden');
    document.getElementById('readerLoadingTitle').textContent = `${activeDetailManga.name} — Capitolo ${chapNum}`;
    refreshIconsFast(document.getElementById('readerOverlay'));

    const keyNum = Number(Number(chapNum).toFixed(2));
    let variants = sortVariantsByPreference(chapterBucketsByNum.get(keyNum) || []);

    // FAST-TRACK SICURA: usa la scorciatoia rapida SOLO se contiene già una variante nella TUA lingua preferita (`wantedLang`), altrimenti lancia subito la scoperta completa (che include MangaWorld ITA)!
    if (!variants.some(v => v.lang === wantedLang) && !forcedVariantUid) {
        const savedHash = state.chapterHashes?.[`${activeDetailManga.key}_${chapNum}`];
        const fastVars = [...variants];
        if (savedHash && !state.disabledSources['mangaworld'] && !fastVars.some(v => v.chapterHash === savedHash)) {
            fastVars.push({
                uid: `mw_${savedHash}`,
                chapNum: Number(chapNum),
                chapterHash: savedHash,
                lang: 'it',
                engine: 'mangaworld',
                engineLabel: `🇮🇹 MangaWorld (${getDomainShortSuffix(state.activeDomain)})`,
                readUrl: buildMangaReadUrl(activeDetailManga, chapNum, savedHash)
            });
        }
        if (activeDetailManga.mdUuid && !state.disabledSources['mangadex']) {
            try {
                const mdFast = await queryMangaDexExactChapter(activeDetailManga, chapNum);
                mdFast.forEach(v => { if (!fastVars.some(x => x.uid === v.uid)) fastVars.push(v); });
            } catch (_) {}
        }
        variants = sortVariantsByPreference(fastVars);
    }

    // Se ancora non abbiamo varianti nella lingua preferita (es. italiano su MangaWorld non ancora indicizzato!), esegui SEMPRE la scoperta completa sui 6 motori!
    if ((variants.length === 0 || !variants.some(v => v.lang === wantedLang)) && !forcedVariantUid) {
        variants = await discoverOnDemandVariantsForChapter(activeDetailManga, chapNum, appendReaderLog);
    }

    if (myToken !== readerState.openToken) return;

    let loadedPages = [];
    let winningVariant = null;
    let usedFallbackNotice = false;

    if (forcedVariantUid) {
        const chosen = variants.find(v => v.uid === forcedVariantUid);
        const ordered = chosen ? [chosen, ...variants.filter(v => v.uid !== forcedVariantUid)] : variants;
        readerState.availableVariants = ordered;
        for (const cand of ordered) {
            if (myToken !== readerState.openToken) return;
            try {
                const extracted = await extractPagesFromSourceVariant(cand, appendReaderLog);
                if (extracted && extracted.length > 0) {
                    loadedPages = extracted;
                    winningVariant = cand;
                    break;
                }
            } catch (_) {}
        }
    } else {
        readerState.availableVariants = variants;
        const won = await raceExtractPagesFromVariants(variants, appendReaderLog, true);
        if (won) {
            loadedPages = won.pages;
            winningVariant = won.winningVariant;
            usedFallbackNotice = Boolean(won.usedLangFallback);
        }
    }

    // Ultimo tentativo se la cache parziale aveva fallito
    if (loadedPages.length === 0 && !forcedVariantUid) {
        const extraVars = await discoverOnDemandVariantsForChapter(activeDetailManga, chapNum, appendReaderLog);
        readerState.availableVariants = extraVars;
        const unseen = extraVars.filter(c => !variants.some(v => v.uid === c.uid));
        if (myToken !== readerState.openToken) return;
        if (unseen.length > 0) {
            const wonExtra = await raceExtractPagesFromVariants(unseen, appendReaderLog, true);
            if (wonExtra) {
                loadedPages = wonExtra.pages;
                winningVariant = wonExtra.winningVariant;
                usedFallbackNotice = Boolean(wonExtra.usedLangFallback);
            }
        }
    }

    if (myToken !== readerState.openToken) return;
    document.getElementById('readerLoadingBox').classList.add('hidden');

    if (loadedPages.length > 0 && winningVariant) {
        readerState.activeVariantUid = winningVariant.uid;
        readerState.pages = loadedPages;
        hotPagesMemoryCache.set(hotKey, {
            winningVariant,
            pages: loadedPages,
            availableVariants: readerState.availableVariants,
            ts: Date.now()
        });
        if (usedFallbackNotice && winningVariant.lang !== wantedLang) {
            showToast(`Cap. ${chapNum} non presente in ITA`, `Aperto automaticamente da ${winningVariant.engineLabel}`);
        }
        finishReaderLoadSuccess(winningVariant, loadedPages);
    } else {
        const realChaps = unifiedChaptersList.filter(c => c.variants && c.variants.length > 0).map(c => c.chapNum);
        const maxReal = realChaps.length >= 3 ? Math.max(...realChaps, Number(activeDetailManga.latestNum || 0)) : 0;
        if (maxReal > 0 && Number(chapNum) > maxReal + 0.001) {
            if (activeDetailManga && !state.incognitoMode) {
                recordRealProgress(activeDetailManga, maxReal, 1);
            }
            showToast('✓ Capitoli Terminati!', `Sei arrivato all'ultimo capitolo disponibile (Cap. ${maxReal}). Uscita dal lettore.`);
            closeReader();
            return;
        }
        renderEmergencyExternalPanel(activeDetailManga, chapNum);
    }
}

function finishReaderLoadSuccess(winningVariant, pages) {
    if (readerState.manga) {
        setTimeout(() => ensureFullChapterIndexInBackground(readerState.manga), 350);
    }
    // Memorizza la fonte e la lingua con cui stai leggendo ("Sticky Lock"), così i capitoli successivi restano coerenti sulla stessa fonte!
    if (winningVariant && winningVariant.engine && readerState.manga?.key) {
        readerState.stickyMangaKey = readerState.manga.key;
        readerState.stickyEngine = winningVariant.engine;
        readerState.stickyLang = winningVariant.lang || getPreferredTargetLang();
    }

    readerState.loadedCount = 0;
    const resumePg = (readerState.targetResumePage && readerState.targetResumePage > 1 && readerState.targetResumePage <= pages.length)
        ? readerState.targetResumePage
        : 1;
    readerState.currentPage = resumePg;
    readerState.targetResumePage = 1;

    document.getElementById('readerProviderBadge').textContent = winningVariant.engineLabel;
    document.getElementById('readerLoadProgressText').textContent = `Caricamento ${pages.length} tavole HD...`;
    document.getElementById('readerPageSlider').max = pages.length;
    document.getElementById('readerPageSlider').value = resumePg;

    renderReaderSourceSwitcherOptions();
    applyReaderZoomStyle();
    renderActiveScanPages();

    if (resumePg > 1) {
        setTimeout(() => {
            if (state.readerMode === 'webtoon') {
                const targetImg = document.querySelector(`#readerWebtoonStream img[data-pg="${resumePg}"]`);
                if (targetImg) targetImg.scrollIntoView({ behavior: 'instant', block: 'start' });
            }
            updateReaderCounter();
            showToast('Ripresa Esatta ⏱', `Ripreso da Pagina ${resumePg} di ${pages.length}`);
        }, 140);
    }
}

function populateReaderChapterDropdown(currentChapNum) {
    const ascDesc = [...unifiedChaptersList].sort((a, b) => b.chapNum - a.chapNum);
    const currIdx = Math.max(0, ascDesc.findIndex(c => Math.abs(c.chapNum - currentChapNum) < 0.001));
    const start = Math.max(0, currIdx - 80);
    const end = Math.min(ascDesc.length, currIdx + 80);

    document.getElementById('readerChapterDropdown').innerHTML = ascDesc.slice(start, end).map(c => {
        const langs = [c.hasIt ? 'IT' : '', c.hasEn ? 'EN' : ''].filter(Boolean).join('/');
        return `<option value="${c.chapNum}" ${Math.abs(c.chapNum - currentChapNum) < 0.001 ? 'selected' : ''}>Cap. ${c.chapNum}${langs ? ` (${langs})` : ''}</option>`;
    }).join('');
}

function toggleReaderSourceMenu(ev) {
    if (ev) ev.stopPropagation();
    const pop = document.getElementById('readerSourcePopover');
    renderReaderSourceSwitcherOptions();
    pop.classList.toggle('hidden');
}

function renderReaderSourceSwitcherOptions() {
    const box = document.getElementById('readerSourceOptions');
    if (!box) return;
    const vars = readerState.availableVariants || [];

    if (!vars.length) {
        box.innerHTML = `<span class="text-xs text-zinc-400">Ricerca altre fonti per Cap. ${readerState.chapNum}...</span>`;
        return;
    }

    box.innerHTML = vars.map(v => {
        const active = v.uid === readerState.activeVariantUid;
        return `
            <button onclick="openUniversalReaderForChapter(${readerState.chapNum}, '${v.uid}')" class="px-3 py-1.5 rounded-xl text-xs font-bold transition ${active ? 'bg-emerald-500 text-zinc-950 font-extrabold' : 'bg-oled border border-zinc-700 text-zinc-200 hover:border-violet-500'}">
                ${v.engineLabel}${v.pagesCount ? ` (${v.pagesCount}p)` : ''}
            </button>
        `;
    }).join('') + `
        <button onclick="retryForceAllEnginesCurrentChapter()" class="px-3 py-1.5 rounded-xl bg-violet-600/25 border border-violet-500/40 text-violet-200 text-xs font-bold">
            🔍 Cerca Altri Mirror
        </button>
    `;
}

async function retryForceAllEnginesCurrentChapter() {
    if (!readerState.manga) return;
    document.getElementById('readerSourcePopover').classList.add('hidden');
    await discoverOnDemandVariantsForChapter(readerState.manga, readerState.chapNum, () => {});
    openUniversalReaderForChapter(readerState.chapNum);
}

function renderEmergencyExternalPanel(mangaObj, chapNum) {
    document.getElementById('readerLoadProgressText').textContent = 'Segnalibro salvato • Capitolo protetto esternamente';
    document.getElementById('readerLoadedBar').style.width = '100%';
    const panel = document.getElementById('readerFallbackPanel');
    panel.classList.remove('hidden');
    document.getElementById('fallbackHeading').textContent = `${mangaObj.name} — Capitolo ${chapNum}`;

    // Diagnosi reale: perché non si apre?
    const diag = document.getElementById('fallbackDiagBox');
    if (diag) {
        const f = window.kfLastScrapeFail;
        const fresh = f && (Date.now() - f.ts) < 180000;
        const hasWorker = Boolean(state.cfWorkerUrl);
        let why = 'Nessuna fonte ha restituito le tavole di questo capitolo.';
        if (fresh && f.reason === 'blocked') why = `Il sito (${kfEsc(f.host)}) risponde con un controllo anti-bot (Cloudflare): i proxy pubblici vengono respinti.`;
        else if (fresh && f.reason === 'network') why = 'I proxy pubblici non rispondono (sovraccarichi o bloccati) e non è stato possibile leggere il sito.';
        const cta = hasWorker
            ? '<p class="text-[11px] text-zinc-300">Il tuo ponte personale è attivo ma il sito lo blocca in questo momento: apri il capitolo dal sito con i pulsanti qui sotto, il segnalibro è già salvato.</p>'
            : '<button onclick="openWorkerSetup()" class="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-extrabold text-xs">⚡ Attiva il ponte personale gratuito (2 minuti)</button>';
        diag.innerHTML = `<div class="bg-amber-500/10 border border-amber-500/40 rounded-2xl p-3 space-y-2"><p class="text-xs text-amber-100 leading-relaxed"><b>Perché non si apre?</b> ${why}</p>${cta}</div>`;
    }

    const q = encodeURIComponent(mangaObj.name.replace(/卍/g, ' ').trim());
    const cleanLower = mangaObj.name.toLowerCase().replace(/卍/g, ' ').trim();
    const mpId = MANGAPLUS_IDS[cleanLower];
    const savedHash = state.chapterHashes?.[`${mangaObj.key}_${chapNum}`] || '';
    const mwUrl = (getCachedSlugObj(mangaObj).mwPageUrl || (mangaObj.urlName && /^\d+\//.test(mangaObj.urlName)))
        ? buildMangaReadUrl({ ...mangaObj, mangaPageUrl: getCachedSlugObj(mangaObj).mwPageUrl || mangaObj.mangaPageUrl }, chapNum, savedHash)
        : `${state.activeDomain}/archive?keyword=${q}`;

    const links = [
        ...(mpId ? [{
            title: `🌐 Leggi Ufficiale Gratis su MANGA Plus Shueisha`,
            sub: 'Ultimi capitoli ufficiali in simulpub HD senza spot',
            href: `https://mangaplus.shueisha.co.jp/titles/${mpId}`,
            cls: 'bg-amber-500/20 hover:bg-amber-500/30 border-amber-500/50 text-amber-200'
        }] : []),
        {
            title: mangaObj.is18 ? `🔞🇮🇹 Apri su MangaWorldAdult (mangaworldadult.org)` : `🇮🇹 Apri su MangaWorld (${(state.activeDomain || 'https://www.mangaworld.me').replace('https://www.', '')})`,
            sub: `${mangaObj.name} — Capitolo ${chapNum}`,
            href: mangaObj.is18 && lookupVerifiedMwAdultSlug(mangaObj.name) ? `https://www.mangaworldadult.org/manga/${lookupVerifiedMwAdultSlug(mangaObj.name)}` : mwUrl,
            cls: 'bg-emerald-500/20 hover:bg-emerald-500/30 border-emerald-500/50 text-emerald-200'
        },
        {
            title: `🇬🇧 Apri su MangaKatana ENG`,
            sub: 'Archivio completo scan in inglese',
            href: `https://mangakatana.com/?search=${q}&search_by=book_name`,
            cls: 'bg-violet-600/25 hover:bg-violet-600/35 border-violet-500/50 text-violet-200'
        },
        {
            title: `🇬🇧 Apri su WeebCentral / MangaSee`,
            sub: 'Mirror internazionale alta qualità',
            href: `https://weebcentral.com/search?text=${q}`,
            cls: 'bg-surfaceLight hover:bg-zinc-800 border-zinc-700 text-zinc-200'
        }
    ];

    document.getElementById('fallbackMirrorButtons').innerHTML = links.map(l => `
        <a href="${l.href}" target="_blank" rel="noopener noreferrer" class="p-3.5 rounded-2xl border ${l.cls} transition flex items-center justify-between gap-2">
            <div class="min-w-0">
                <p class="font-extrabold text-xs sm:text-sm truncate">${l.title}</p>
                <p class="text-[10px] opacity-80 truncate">${l.sub}</p>
            </div>
            <span class="text-xs font-extrabold shrink-0">Apri ↗</span>
        </a>
    `).join('');
}

function renderActiveScanPages() {
    const { pages, currentPage, chapNum } = readerState;
    const webtoonBox = document.getElementById('readerWebtoonStream');
    const pagedBox = document.getElementById('readerPagedStream');
    const viewport = document.getElementById('readerViewport');

    ['webtoon', 'rtl', 'ltr', '2p'].forEach(m => {
        const el = document.getElementById(`rMode-${m}`);
        if (!el) return;
        el.className = state.readerMode === m
            ? 'px-2 py-1 rounded-lg bg-violet-600 text-white transition'
            : 'px-2 py-1 rounded-lg text-zinc-400 hover:text-white transition';
    });

    if (!pages.length) return;
    document.getElementById('readerFallbackPanel').classList.add('hidden');

    const nextAvail = getNextAvailableChapterObj(chapNum);

    if (state.readerMode === 'webtoon') {
        webtoonBox.classList.remove('hidden');
        pagedBox.classList.add('hidden');

        webtoonBox.innerHTML = pages.map((p, idx) => `
            <div class="kf-page-scan-wrap" data-wrap-pg="${idx + 1}" data-chap="${chapNum}">
                <img
                    src="${p.displayUrl}"
                    data-raw="${p.rawUrl}"
                    data-fullhd="${p.fullHd || p.rawUrl}"
                    data-stage="0"
                    data-pg="${idx + 1}"
                    data-chap="${chapNum}"
                    referrerpolicy="no-referrer"
                    decoding="async"
                    fetchpriority="${Math.abs((idx + 1) - currentPage) <= 1 ? 'high' : 'auto'}"
                    loading="${idx < Math.max(5, currentPage + 3) ? 'eager' : 'lazy'}"
                    crossorigin="anonymous"
                    onload="window.onScanImgLoaded(this)"
                    onerror="window.handleScanPageError(this)"
                    alt="Pagina ${idx + 1}"
                    class="webtoon-scan-img"
                >
            </div>
        `).join('') + `
            <div class="w-full py-12 px-4 bg-zinc-950 border-t border-zinc-800 text-center space-y-3">
                <p class="text-xs font-bold text-emerald-400">✓ Capitolo ${chapNum} Completato (${pages.length} tavole)</p>
                ${nextAvail
                    ? `<button onclick="stepChapter(1, event)" class="px-7 py-3.5 rounded-2xl bg-gradient-to-r from-violet-600 to-emerald-500 hover:from-violet-500 hover:to-emerald-400 text-white font-extrabold text-xs sm:text-sm shadow-xl transition">
                        Prossimo: Capitolo ${nextAvail.chapNum} ➔
                       </button>`
                    : `<button onclick="finishAndExitReader(event)" class="px-7 py-3.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-extrabold text-xs sm:text-sm shadow-xl transition">
                        ✓ Capitoli Terminati (Sei in Pari!) — Esci dal Lettore ✕
                       </button>`
                }
            </div>
        `;
        if (currentPage <= 1) viewport.scrollTop = 0;
    } else {
        stopAutoScroll();
        webtoonBox.classList.add('hidden');
        pagedBox.classList.remove('hidden');
        setSinglePageImage(currentPage);
    }

    updateReaderCounter();
}

// Pre-caricamento silenzioso BLINDATO (v11.1): verifica mangaKey, sequenzialità e rispetta Sticky Source + Italiano!
async function maybePreloadNextChapter() {
    if (!readerState.manga || !readerState.pages.length) return;
    if (readerState.currentPage < Math.max(1, readerState.pages.length - 3)) return;

    const mObj = readerState.manga;
    const wantedLang = getPreferredTargetLang();
    const nextEntry = getNextAvailableChapterObj(readerState.chapNum);
    if (!nextEntry) return;
    // Non pre-caricare mai se c'è un salto anomalo > 2 capitoli (lascia che `stepChapter` indicizzi prima la lista completa!)
    if (nextEntry.chapNum > Math.floor(readerState.chapNum) + 2.01) return;

    if (
        readerState.preloadedNextChap &&
        readerState.preloadedNextChap.mangaKey === mObj.key &&
        Math.abs(readerState.preloadedNextChap.chapNum - nextEntry.chapNum) < 0.001
    ) {
        return;
    }

    readerState.preloadedNextChap = { mangaKey: mObj.key, chapNum: nextEntry.chapNum, pages: [], variants: [] };
    try {
        let vars = sortVariantsByPreference(nextEntry.variants || []);
        if (!vars.some(v => v.lang === wantedLang)) {
            vars = await discoverOnDemandVariantsForChapter(mObj, nextEntry.chapNum, () => {});
        }
        const won = await raceExtractPagesFromVariants(vars, () => {}, true);
        if (won && won.pages.length > 0 && readerState.manga?.key === mObj.key) {
            readerState.preloadedNextChap = {
                mangaKey: mObj.key,
                chapNum: nextEntry.chapNum,
                pages: won.pages,
                variants: vars,
                activeVariant: won.winningVariant
            };
            won.pages.slice(0, 3).forEach(p => { const im = new Image(); im.referrerPolicy = 'no-referrer'; im.src = p.displayUrl; });
        }
    } catch (_) {}
}

function setSinglePageImage(pgNum) {
    document.querySelectorAll('#readerSingleWrap .kf-auto-balloon-box').forEach(el => el.remove());
    const p = readerState.pages[pgNum - 1];
    if (!p) return;
    const pagedBox = document.getElementById('readerPagedStream');
    const img1 = document.getElementById('readerSingleImg');
    const img2 = document.getElementById('readerSecondImg');

    img1.classList.remove('double-tap-zoomed');
    img2.classList.remove('double-tap-zoomed');

    if (state.readerMode === '2p') {
        pagedBox.style.flexDirection = 'row-reverse';
        img1.className = 'max-h-[86vh] max-w-[49.5%] object-contain transition-transform duration-200';

        const p2 = readerState.pages[pgNum];
        img1.setAttribute('data-raw', p.rawUrl);
        img1.setAttribute('data-fullhd', p.fullHd || p.rawUrl);
        img1.setAttribute('data-stage', '0');
        img1.onload = () => {
            window.onScanImgLoaded(img1);
            if (img1.naturalWidth > img1.naturalHeight * 1.15) {
                img2.classList.add('hidden');
                img1.className = 'max-h-[86vh] max-w-full object-contain transition-transform duration-200';
                readerState.lastSpreadStep = 1;
            }
        };
        img1.onerror = () => window.handleScanPageError(img1);
        img1.src = p.displayUrl;

        if (p2) {
            readerState.lastSpreadStep = 2;
            img2.classList.remove('hidden');
            img2.setAttribute('data-raw', p2.rawUrl);
            img2.setAttribute('data-fullhd', p2.fullHd || p2.rawUrl);
            img2.setAttribute('data-stage', '0');
            img2.onload = () => {
                window.onScanImgLoaded(img1);
                if (img2.naturalWidth > img2.naturalHeight * 1.15) {
                    img2.classList.add('hidden');
                    img1.className = 'max-h-[86vh] max-w-full object-contain transition-transform duration-200';
                    readerState.lastSpreadStep = 1;
                }
            };
            img2.onerror = () => window.handleScanPageError(img2);
            img2.src = p2.displayUrl;
        } else {
            readerState.lastSpreadStep = 1;
            img2.classList.add('hidden');
            img1.className = 'max-h-[86vh] max-w-full object-contain transition-transform duration-200';
        }
    } else {
        pagedBox.style.flexDirection = 'row';
        img2.classList.add('hidden');
        img1.className = 'max-h-[85vh] max-w-full object-contain transition-transform duration-200';
        img1.setAttribute('data-raw', p.rawUrl);
        img1.setAttribute('data-fullhd', p.fullHd || p.rawUrl);
        img1.setAttribute('data-stage', '0');
        img1.onload = () => window.onScanImgLoaded(img1);
        img1.onerror = () => window.handleScanPageError(img1);
        img1.src = p.displayUrl;
    }

    if (readerState.manga) recordRealProgress(readerState.manga, readerState.chapNum, pgNum);
    maybePreloadNextChapter();
}

function setReaderMode(mode) {
    state.readerMode = mode;
    saveCurrentMangaProfile();
    saveState();
    if (readerState.pages.length) renderActiveScanPages();
}

function cycleReaderZoom() {
    const steps = [100, 140, 180];
    state.readerZoom = steps[(steps.indexOf(state.readerZoom) + 1) % steps.length];
    saveState();
    applyReaderZoomStyle();
}

function applyReaderZoomStyle() {
    document.getElementById('readerZoomBtn').textContent = `${state.readerZoom}%`;
    const stream = document.getElementById('readerWebtoonStream');
    if (state.readerZoom === 100) {
        stream.style.width = '100%';
        stream.style.maxWidth = '840px';
    } else {
        stream.style.width = `${state.readerZoom}%`;
        stream.style.maxWidth = 'none';
    }
}

function onReaderDropdownChange(chapVal) {
    const num = parseFloat(chapVal);
    if (!isNaN(num)) openUniversalReaderForChapter(num);
}

// Selezione Sequenziale Intelligente del prossimo capitolo:
// Evita che extra decimali solo-ENG (es. 42.5 ENG) interrompano la tua lettura in Italiano quando il Cap. 43 è regolarmente in ITA!
let bgIndexInFlightKey = '';
async function ensureFullChapterIndexInBackground(mangaObj) {
    if (!mangaObj || !mangaObj.key || mangaObj.source === 'Locale .CBZ') return;
    const scrapedChapters = unifiedChaptersList.filter(c => c.variants && c.variants.length > 0);
    // Se abbiamo già indicizzato la lista completa (>= 3 capitoli con varianti reali), non serve rifarlo!
    if (scrapedChapters.length >= 3 || bgIndexInFlightKey === mangaObj.key) return;

    bgIndexInFlightKey = mangaObj.key;
    try {
        const nextProbe = Math.floor(Number(readerState.chapNum || mangaObj.lastReadNum || 1)) + 1;
        await discoverOnDemandVariantsForChapter(mangaObj, nextProbe, () => {});
        // Pulisci solo i segnaposto superiori al vero ultimo capitolo trovato (se la scansione completa ha restituito >= 3 capitoli)
        const realNums = [...chapterBucketsByNum.entries()].filter(([, arr]) => arr.length > 0).map(([k]) => k);
        if (realNums.length >= 3) {
            const maxReal = Math.max(...realNums);
            for (const [k, arr] of chapterBucketsByNum.entries()) {
                if (arr.length === 0 && !isChapterSavedOffline(mangaObj.key, k)) chapterBucketsByNum.delete(k);
            }
            mangaObj.latestNum = Math.max(mangaObj.latestNum || 0, maxReal);
            rebuildUnifiedChaptersList();
        }
        if (!document.getElementById('readerOverlay')?.classList.contains('hidden') && readerState.manga?.key === mangaObj.key) {
            populateReaderChapterDropdown(readerState.chapNum);
            updateWebtoonEndFooterButton();
        }
    } catch (_) {
    } finally {
        if (bgIndexInFlightKey === mangaObj.key) bgIndexInFlightKey = '';
    }
}

function updateWebtoonEndFooterButton() {
    if (state.readerMode !== 'webtoon' || !readerState.pages.length) return;
    const stream = document.getElementById('readerWebtoonStream');
    const footer = stream?.lastElementChild;
    if (!footer || footer.classList.contains('kf-page-scan-wrap')) return;
    const tailWraps = stream.querySelectorAll('.kf-page-scan-wrap[data-chap]');
    const tailChap = tailWraps.length ? parseFloat(tailWraps[tailWraps.length - 1].getAttribute('data-chap')) : readerState.chapNum;
    const nextAvail = getNextAvailableChapterObj(tailChap);
    footer.innerHTML = `
        <p class="text-xs font-bold text-emerald-400">✓ Capitolo ${tailChap} Completato (${readerState.pages.length} tavole)</p>
        ${nextAvail
            ? `<button onclick="stepChapter(1, event)" class="px-7 py-3.5 rounded-2xl bg-gradient-to-r from-violet-600 to-emerald-500 hover:from-violet-500 hover:to-emerald-400 text-white font-extrabold text-xs sm:text-sm shadow-xl transition">
                Prossimo: Capitolo ${nextAvail.chapNum} ➔
               </button>`
            : `<button onclick="finishAndExitReader(event)" class="px-7 py-3.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-extrabold text-xs sm:text-sm shadow-xl transition">
                ✓ Capitoli Terminati (Sei in Pari!) — Esci dal Lettore ✕
               </button>`
        }
    `;
}

function getNextAvailableChapterObj(currChapNum) {
    const curr = Number(currChapNum);
    const mObj = readerState.manga || activeDetailManga;
    const mKey = mObj?.key || '';
    const wantedLang = readerState.stickyLang || getPreferredTargetLang();

    // Conta quanti capitoli hanno effettivamente le varianti caricate:
    // FIX CRITICO: se solo 1-2 capitoli hanno varianti (perché aperti in Fast-Track dalla card Home o link incollato!),
    // NON escludere gli altri capitoli (es. Cap. 90..100 presenti nel menu a tendina)!
    const scrapedList = unifiedChaptersList.filter(c => c.variants && c.variants.length > 0);
    const fullListWasScraped = scrapedList.length >= 3 && scrapedList.length >= unifiedChaptersList.length * 0.4;

    let pool;
    if (fullListWasScraped) {
        const maxScraped = Math.max(...scrapedList.map(c => c.chapNum));
        const knownLatest = Number(mObj?.latestNum || 0);
        // Se la libreria sa già che esistono capitoli più avanti (es. latestNum = 100), mantieni visibili anche i capitoli fino a knownLatest!
        pool = unifiedChaptersList.filter(c =>
            (c.variants && c.variants.length > 0) ||
            isChapterSavedOffline(mKey, c.chapNum) ||
            (knownLatest > maxScraped && c.chapNum <= knownLatest + 0.001)
        );
    } else {
        pool = unifiedChaptersList;
    }

    const asc = [...pool].filter(c => c.chapNum > curr + 0.001).sort((a, b) => a.chapNum - b.chapNum);
    if (!asc.length) return null;

    const firstCand = asc[0];
    if (fullListWasScraped && firstCand.chapNum % 1 !== 0) {
        const firstHasWanted = wantedLang === 'it' ? firstCand.hasIt : firstCand.hasEn;
        if (!firstHasWanted) {
            const nextIntInWanted = asc.find(c =>
                c.chapNum <= Math.floor(curr) + 1.05 &&
                (wantedLang === 'it' ? c.hasIt : c.hasEn)
            );
            if (nextIntInWanted) return nextIntInWanted;
        }
    }
    return firstCand;
}

function finishAndExitReader(ev) {
    if (ev) ev.stopPropagation();
    if (readerState.manga && !state.incognitoMode) {
        const it = state.library[readerState.manga.key];
        if (it) {
            it.hasNewChapter = false;
            it.lastPage = 1;
            saveState();
        }
    }
    showToast('✓ Lettura Completata!', 'Hai finito tutti i capitoli disponibili per questa serie.');
    closeReader();
}

async function stepChapter(dir, ev) {
    if (ev) ev.stopPropagation();
    if (dir > 0) {
        const curr = Number(readerState.chapNum);
        let nextTarget = getNextAvailableChapterObj(curr);

        // GUARDIA ANTI-SALTO: se avevi aperto il manga rapido dalla card prima dell'indicizzazione completa e c'è un buco > 1.5 capitoli (o nessun capitolo indicizzato), indicizza prima `curr + 1` su tutti i motori!
        if (readerState.manga && (!nextTarget || nextTarget.chapNum > Math.floor(curr) + 1.5)) {
            const expectedNext = Math.floor(curr) + 1;
            document.getElementById('readerLoadProgressText').textContent = `Verifica Capitolo ${expectedNext}...`;
            await discoverOnDemandVariantsForChapter(readerState.manga, expectedNext, () => {});
            // Rimuovi segnaposto vuoti oltre l'ultimo capitolo reale trovato!
            const realScrapedNums = [...chapterBucketsByNum.entries()].filter(([, arr]) => arr.length > 0).map(([k]) => k);
            if (realScrapedNums.length > 0) {
                const maxReal = Math.max(...realScrapedNums);
                for (const [k, arr] of chapterBucketsByNum.entries()) {
                    if (arr.length === 0 && k > maxReal + 0.001) chapterBucketsByNum.delete(k);
                }
                rebuildUnifiedChaptersList();
            }
            nextTarget = getNextAvailableChapterObj(curr);
        }

        if (nextTarget) {
            openUniversalReaderForChapter(nextTarget.chapNum);
        } else {
            finishAndExitReader();
        }
        return;
    }
    const asc = [...unifiedChaptersList].sort((a, b) => a.chapNum - b.chapNum);
    const idx = asc.findIndex(c => Math.abs(c.chapNum - readerState.chapNum) < 0.001);
    const prevTarget = idx > 0 ? asc[idx - 1] : null;
    if (prevTarget) {
        openUniversalReaderForChapter(prevTarget.chapNum);
    } else {
        showToast('Primo Capitolo', 'Sei già al primo capitolo della serie.');
    }
}

function onReaderPageSlide(val) {
    const pg = parseInt(val, 10);
    readerState.currentPage = pg;
    updateReaderCounter();
    if (state.readerMode === 'webtoon') {
        const target = document.querySelector(`#readerWebtoonStream img[data-pg="${pg}"]`);
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
        setSinglePageImage(pg);
    }
}

// Scudo RAM GPU (v13.0): Virtualizzazione DOM senza salti di scroll per Webtoon lunghi e Maratone Binge (200-500+ tavole a RAM piatta!)
const KF_GPU_TINY_GIF = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
let kfVirtRafPending = false;

function kfVirtualizeWebtoonGpuMemory(centerDomIdx, wrapsNodeList) {
    const total = wrapsNodeList.length;
    // Attiva lo scudo RAM solo oltre le 30 tavole (capitoli lunghi Webtoon o Binge multi-capitolo)
    if (total <= 30) return;

    const keepMin = Math.max(0, centerDomIdx - 16);
    const keepMax = Math.min(total - 1, centerDomIdx + 18);
    const freezeMin = Math.max(0, centerDomIdx - 20);
    const freezeMax = Math.min(total - 1, centerDomIdx + 22);

    for (let i = 0; i < total; i++) {
        const wrap = wrapsNodeList[i];
        const im = wrap.querySelector('img.webtoon-scan-img');
        if (!im) continue;

        if (i >= keepMin && i <= keepMax) {
            // Riattiva istantaneamente le tavole che rientrano nella finestra visibile ±18
            if (im.dataset.kfFrozen === '1' && im.dataset.kfFrozenSrc) {
                const restoreSrc = im.dataset.kfFrozenSrc;
                delete im.dataset.kfFrozen;
                im.src = restoreSrc;
            }
        } else if (i < freezeMin || i > freezeMax) {
            // Congela la texture GPU delle tavole lontane mantenendo al pixel l'altezza esatta del box (zero salti di scroll!)
            if (im.dataset.kfFrozen !== '1' && im.complete && im.naturalHeight > 0 && !im.getAttribute('src')?.startsWith('data:image/gif')) {
                const h = wrap.getBoundingClientRect().height;
                if (h > 48) {
                    wrap.style.minHeight = `${Math.round(h)}px`;
                    im.dataset.kfFrozenSrc = im.getAttribute('src');
                    im.dataset.kfFrozen = '1';
                    im.src = KF_GPU_TINY_GIF;
                }
            }
        }
    }
}

document.getElementById('readerViewport').addEventListener('scroll', () => {
    if (state.readerMode !== 'webtoon' || !readerState.pages.length) return;
    if (kfVirtRafPending) return;
    kfVirtRafPending = true;
    requestAnimationFrame(() => {
        kfVirtRafPending = false;
        const vp = document.getElementById('readerViewport');
        if (!vp || state.readerMode !== 'webtoon') return;
        const wraps = document.querySelectorAll('#readerWebtoonStream .kf-page-scan-wrap[data-wrap-pg]');
        const mid = window.innerHeight * 0.45;
        let curr = readerState.currentPage;
        let visibleChap = readerState.chapNum;
        let activeDomIdx = Math.max(0, curr - 1);

        for (let i = 0; i < wraps.length; i++) {
            const w = wraps[i];
            const r = w.getBoundingClientRect();
            if (r.top <= mid && r.bottom >= mid) {
                activeDomIdx = i;
                curr = parseInt(w.getAttribute('data-wrap-pg'), 10) || (i + 1);
                const cAttr = parseFloat(w.getAttribute('data-chap') || String(readerState.chapNum));
                if (!isNaN(cAttr)) visibleChap = cAttr;
                break;
            }
        }

        if (visibleChap !== readerState.chapNum) {
            readerState.chapNum = visibleChap;
            document.getElementById('readerProviderBadge').textContent = `♾️ Cap. ${visibleChap}`;
            populateReaderChapterDropdown(visibleChap);
        }
        if (curr !== readerState.currentPage) {
            readerState.currentPage = curr;
            updateReaderCounter();
            maybePreloadNextChapter();
            if (readerState.manga) recordRealProgress(readerState.manga, readerState.chapNum, curr);
        }

        // Applica Scudo RAM GPU per mantenere 60/120fps fissi anche dopo 10 capitoli in Binge!
        kfVirtualizeWebtoonGpuMemory(activeDomIdx, wraps);

        // Modalità Binge Infinita: quando sei a meno di 950px dal fondo, aggancia sotto il prossimo capitolo senza interruzioni!
        if (state.infiniteBinge && (vp.scrollHeight - (vp.scrollTop + vp.clientHeight) < 950)) {
            maybeAppendNextBingeChapter();
        }
    });
}, { passive: true });

function updateReaderCounter() {
    const tot = readerState.pages.length || 1;
    document.getElementById('readerPageCounter').textContent = `${readerState.currentPage} / ${tot}`;
    document.getElementById('readerPageSlider').value = readerState.currentPage;
}

// Auto-Scroll Mani Libere a 60fps + Modalità Adattiva AI-Lite (rallenta sui dialoghi, accelera sulle scene d'azione!)
let autoScrollSpeedIdx = 0; // 0=Off, 1=🧠Adattivo, 2=1x, 3=1.8x, 4=3x
let autoScrollRaf = null;

function cycleAutoScrollSpeed(ev) {
    if (ev) ev.stopPropagation();
    if (state.readerMode !== 'webtoon') {
        setReaderMode('webtoon');
    }
    autoScrollSpeedIdx = (autoScrollSpeedIdx + 1) % 5;
    syncAutoScrollBtn();
    if (autoScrollSpeedIdx > 0) {
        if (autoScrollSpeedIdx === 1) {
            showToast('Auto-Scroll Adattivo 🧠', 'Rallenta automaticamente sui balloon densi e scorre fluido nelle scene d’azione!');
        }
        startAutoScrollLoop();
    } else {
        stopAutoScroll();
    }
}

function syncAutoScrollBtn() {
    const btn = document.getElementById('readerAutoScrollBtn');
    if (!btn) return;
    const labels = ['▶ Scroll', '🧠 Smart', '⏸ 1x', '⏸ 1.8x', '⏸ 3x'];
    btn.textContent = labels[autoScrollSpeedIdx] || '▶ Scroll';
    btn.className = autoScrollSpeedIdx > 0
        ? 'px-2.5 py-1.5 rounded-xl bg-emerald-500 text-zinc-950 text-[11px] font-extrabold shrink-0 transition shadow'
        : 'px-2.5 py-1.5 rounded-xl bg-zinc-900 border border-zinc-700 text-[11px] font-extrabold text-zinc-300 hover:text-white shrink-0 transition';
}

function startAutoScrollLoop() {
    cancelAnimationFrame(autoScrollRaf);
    const baseSpeeds = [0, 2.15, 1.35, 2.5, 4.2];
    const basePx = baseSpeeds[autoScrollSpeedIdx] || 0;
    if (!basePx) return;
    const vp = document.getElementById('readerViewport');
    const tick = () => {
        if (autoScrollSpeedIdx === 0 || document.getElementById('readerOverlay').classList.contains('hidden')) return;
        // Se siamo in modalità 🧠 Smart (idx === 1), modula la velocità in base alla densità di balloon della tavola corrente!
        const factor = autoScrollSpeedIdx === 1 ? (pageDialogueFactorMap.get(readerState.currentPage) || 1.0) : 1.0;
        vp.scrollTop += basePx * factor;
        if (vp.scrollTop + vp.clientHeight >= vp.scrollHeight - 4) {
            stopAutoScroll();
            return;
        }
        autoScrollRaf = requestAnimationFrame(tick);
    };
    autoScrollRaf = requestAnimationFrame(tick);
}

function stopAutoScroll() {
    autoScrollSpeedIdx = 0;
    cancelAnimationFrame(autoScrollRaf);
    syncAutoScrollBtn();
}

// Pausa immediata dell'Auto-Scroll appena l'utente scorre col dito o rotella
document.getElementById('readerViewport').addEventListener('touchmove', () => {
    if (autoScrollSpeedIdx > 0) stopAutoScroll();
}, { passive: true });
document.getElementById('readerViewport').addEventListener('wheel', () => {
    if (autoScrollSpeedIdx > 0) stopAutoScroll();
}, { passive: true });

// =========================================================================
// 9A. PROFILI SERIE SU MISURA, FILTRI CARTA/OLED/HD, STITCH, VIGNETTE & TILT
// =========================================================================
function saveCurrentMangaProfile() {
    if (!readerState.manga || !readerState.manga.key || state.incognitoMode) return;
    if (!state.seriesProfiles) state.seriesProfiles = {};
    state.seriesProfiles[readerState.manga.key] = {
        readerMode: state.readerMode,
        smartAutoCrop: Boolean(state.smartAutoCrop),
        hdSharpen: Boolean(state.hdSharpen),
        sepiaPaper: Boolean(state.sepiaPaper),
        autoStitchSpreads: Boolean(state.autoStitchSpreads)
    };
}

function applyMangaSeriesProfile(mangaObj) {
    if (!mangaObj || !mangaObj.key) return;
    const prof = state.seriesProfiles?.[mangaObj.key];
    if (prof) {
        if (prof.readerMode) state.readerMode = prof.readerMode;
        state.smartAutoCrop = Boolean(prof.smartAutoCrop);
        state.hdSharpen = Boolean(prof.hdSharpen);
        state.sepiaPaper = Boolean(prof.sepiaPaper);
        state.autoStitchSpreads = Boolean(prof.autoStitchSpreads);
    }
}

function syncDetailNotesAndProfileUi(mangaObj) {
    const libIt = state.library[mangaObj.key] || mangaObj;
    const notesInp = document.getElementById('detSeriesNotesInput');
    const notesInd = document.getElementById('detNotesIndicator');
    const profBadge = document.getElementById('detSeriesProfileBadge');
    if (notesInp) notesInp.value = libIt.notes || '';
    if (notesInd) {
        notesInd.textContent = (libIt.notes && libIt.notes.trim()) ? '✓ Salvati' : 'Apri';
        notesInd.className = (libIt.notes && libIt.notes.trim())
            ? 'px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold'
            : 'px-1.5 py-0.5 rounded bg-oled border border-zinc-700 text-[10px] text-zinc-400';
    }
    if (profBadge) {
        const p = state.seriesProfiles?.[mangaObj.key];
        profBadge.textContent = p
            ? `⚙️ Profilo: ${p.readerMode.toUpperCase()}${p.sepiaPaper ? ' • Carta' : ''}${p.hdSharpen ? ' • HD' : ''}${p.smartAutoCrop ? ' • Crop' : ''}`
            : '⚙️ Profilo Serie: Auto-Save Attivo';
    }
}

function toggleDetailNotesBox() {
    document.getElementById('detNotesCollapsible')?.classList.toggle('hidden');
}

function saveActiveMangaNotes(val) {
    if (!activeDetailManga || state.incognitoMode) return;
    const key = activeDetailManga.key;
    const item = state.library[key] || normalizeBentoEntry(activeDetailManga);
    item.notes = val;
    state.library[key] = item;
    activeDetailManga = item;
    syncDetailNotesAndProfileUi(item);
    saveState();
}

function toggleHdSharpen() {
    state.hdSharpen = !state.hdSharpen;
    saveCurrentMangaProfile();
    saveState();
    applyOledComfortClass();
    showToast('Nitidezza HD ✨', state.hdSharpen ? 'Filtro SVG Sharpen attivo' : 'Nitidezza standard ripristinata');
}

function toggleSepiaPaper() {
    state.sepiaPaper = !state.sepiaPaper;
    saveCurrentMangaProfile();
    saveState();
    applyOledComfortClass();
    showToast('Carta Manga Tankōbon 📜', state.sepiaPaper ? 'Tono caldo carta giapponese attivato (riposa la vista)' : 'Bianco originale ripristinato');
}

function toggleOledComfort() {
    state.oledComfort = !state.oledComfort;
    saveState();
    applyOledComfortClass();
    showToast('Filtro OLED 🌙', state.oledComfort ? 'Bordi bianchi attenuati per lettura al buio' : 'Luminosità originale ripristinata');
}

function toggleUltraDataSaver() {
    state.ultraDataSaver = !state.ultraDataSaver;
    saveState();
    applyOledComfortClass();
    showToast('Risparmio Dati 70% + Anti-Burn-In 🔋', state.ultraDataSaver ? 'Compressione WebP leggera & Pixel-Shift OLED attivi!' : 'Qualità massima ripristinata');
}

// Anti-Burn-in Pixel Shift per schermi OLED (sposta impercettibilmente di 1px l'HUD ogni 60s)
let burnInStep = 0;
setInterval(() => {
    if (document.getElementById('readerOverlay')?.classList.contains('hidden')) return;
    burnInStep = (burnInStep + 1) % 4;
    const shifts = ['translate(0px,0px)', 'translate(1px,0px)', 'translate(0px,1px)', 'translate(-1px,0px)'];
    const topH = document.getElementById('readerTopHud');
    const botH = document.getElementById('readerBottomHud');
    if (topH) topH.style.transform = shifts[burnInStep];
    if (botH) botH.style.transform = shifts[burnInStep];
}, 60000);

function applyOledComfortClass() {
    const vp = document.getElementById('readerViewport');
    if (vp) {
        vp.classList.toggle('oled-comfort-filter', Boolean(state.oledComfort));
        vp.classList.toggle('hd-sharpen-filter', Boolean(state.hdSharpen));
        vp.classList.toggle('sepia-paper-filter', Boolean(state.sepiaPaper));
    }
    const setBtnStyle = (id, active, activeCls) => {
        const b = document.getElementById(id);
        if (!b) return;
        b.className = active
            ? activeCls
            : 'px-2.5 py-1 rounded-xl bg-zinc-900 border border-zinc-700 text-[11px] font-bold text-zinc-300 shrink-0';
    };
    setBtnStyle('readerOledDimBtn', state.oledComfort, 'px-2.5 py-1 rounded-xl bg-amber-500/25 border border-amber-400 text-[11px] font-extrabold text-amber-300 shrink-0');
    setBtnStyle('readerSharpenBtn', state.hdSharpen, 'px-2.5 py-1 rounded-xl bg-violet-600 border border-violet-400 text-[11px] font-extrabold text-white shrink-0 shadow');
    setBtnStyle('readerPaperBtn', state.sepiaPaper, 'px-2.5 py-1 rounded-xl bg-amber-200 text-zinc-950 text-[11px] font-extrabold shrink-0 shadow');
    setBtnStyle('readerAutoCropBtn', state.smartAutoCrop, 'px-2.5 py-1 rounded-xl bg-emerald-500 text-zinc-950 text-[11px] font-extrabold shrink-0 shadow');
    setBtnStyle('readerStitchBtn', state.autoStitchSpreads, 'px-2.5 py-1 rounded-xl bg-indigo-500 text-white text-[11px] font-extrabold shrink-0 shadow');
    setBtnStyle('readerDataSaverBtn', state.ultraDataSaver, 'px-2.5 py-1 rounded-xl bg-emerald-500/25 border border-emerald-400 text-[11px] font-extrabold text-emerald-300 shrink-0');
    setBtnStyle('readerBingeBtn', state.infiniteBinge, 'px-2.5 py-1 rounded-xl bg-emerald-500 text-zinc-950 text-[11px] font-extrabold shrink-0 shadow');
}

function toggleSmartAutoCrop() {
    state.smartAutoCrop = !state.smartAutoCrop;
    saveCurrentMangaProfile();
    saveState();
    applyOledComfortClass();
    if (state.smartAutoCrop) {
        showToast('Auto-Crop Margini ✂️ ATTIVO', 'Ritaglio intelligente dei bordi vuoti sulle tavole!');
        document.querySelectorAll('#readerViewport img').forEach(im => {
            if (im.complete && im.naturalWidth) analyzeAndMaybeAutoCropImg(im);
        });
    } else {
        showToast('Auto-Crop Disattivato', 'Ripristinate le dimensioni originali.');
        document.querySelectorAll('#readerViewport img[data-orig-display]').forEach(im => {
            im.src = im.getAttribute('data-orig-display');
            im.removeAttribute('data-cropped');
        });
    }
}

// Unificatore Automatico Doppia-Pagina Spezzata (`🧩 Stitch`)
function toggleAutoStitchSpreads() {
    state.autoStitchSpreads = !state.autoStitchSpreads;
    saveCurrentMangaProfile();
    saveState();
    applyOledComfortClass();
    if (state.autoStitchSpreads) {
        showToast('Auto-Stitch Doppia Pagina 🧩', 'Ricerca e fusione panoramica delle doppie tavole spezzate...');
        runAutoStitchOnLoadedWebtoon();
    } else {
        renderActiveScanPages();
        showToast('Auto-Stitch Disattivato', 'Tavole mostrate singolarmente.');
    }
}

function runAutoStitchOnLoadedWebtoon() {
    if (!state.autoStitchSpreads || state.readerMode !== 'webtoon') return;
    const imgs = [...document.querySelectorAll('#readerWebtoonStream img.webtoon-scan-img')];
    for (let i = 0; i < imgs.length - 1; i++) {
        const a = imgs[i], b = imgs[i + 1];
        if (!a.complete || !b.complete || !a.naturalWidth || !b.naturalWidth) continue;
        if (a.getAttribute('data-stitched') || b.getAttribute('data-stitched')) continue;
        // Se due tavole consecutive hanno altezza identica (±2%) e rapporto tipico da metà-spread, controlla continuità sul bordo interno!
        const sameH = Math.abs(a.naturalHeight - b.naturalHeight) / a.naturalHeight < 0.02;
        const aspectA = a.naturalWidth / a.naturalHeight;
        if (!sameH || aspectA > 0.92 || aspectA < 0.58) continue;
        try {
            const testC = document.createElement('canvas');
            testC.width = 4; testC.height = 64;
            const tCtx = testC.getContext('2d', { willReadFrequently: true });
            // Nel manga giapponese RTL: pagina `a` è la metà destra (bordo interno = lato SINISTRO x=0), pagina `b` è la metà sinistra (bordo interno = lato DESTRO)
            tCtx.drawImage(a, 0, 0, 2, a.naturalHeight, 0, 0, 2, 64);
            tCtx.drawImage(b, b.naturalWidth - 2, 0, 2, b.naturalHeight, 2, 0, 2, 64);
            const px = tCtx.getImageData(0, 0, 4, 64).data;
            let nonWhiteSeams = 0, matchingSeams = 0;
            for (let y = 4; y < 60; y++) {
                const lA = (px[(y * 4 + 0) * 4] + px[(y * 4 + 0) * 4 + 1] + px[(y * 4 + 0) * 4 + 2]) / 3;
                const lB = (px[(y * 4 + 3) * 4] + px[(y * 4 + 3) * 4 + 1] + px[(y * 4 + 3) * 4 + 2]) / 3;
                if (lA < 230 || lB < 230) nonWhiteSeams++;
                if (Math.abs(lA - lB) < 28) matchingSeams++;
            }
            // Se il bordo centrale non è un margine bianco vuoto (c'è disegno che prosegue!) e combacia: uniscile in panoramica RTL (b a sinistra + a a destra)!
            if (nonWhiteSeams > 22 && matchingSeams > 36) {
                const pan = document.createElement('canvas');
                pan.width = b.naturalWidth + a.naturalWidth;
                pan.height = Math.max(a.naturalHeight, b.naturalHeight);
                const pCtx = pan.getContext('2d');
                pCtx.drawImage(b, 0, 0);
                pCtx.drawImage(a, b.naturalWidth, 0);
                pan.toBlob(blob => {
                    if (blob) {
                        const u = URL.createObjectURL(blob);
                        activeOfflineObjectUrls.push(u);
                        a.setAttribute('data-stitched', '1');
                        b.setAttribute('data-stitched', 'hidden');
                        a.src = u;
                        b.style.display = 'none';
                    }
                }, 'image/webp', 0.92);
                i++; // Salta la seconda metà appena fusa
            }
        } catch (_) {}
    }
}

// Lettura Guidata Vignetta-per-Vignetta (`🎬 Vignette` Smart Panel Zoom)
let guidedPanelState = { active: false, panels: [], panelIdx: 0, pageForPanels: 0 };

function resetGuidedPanelState() {
    guidedPanelState = { active: false, panels: [], panelIdx: 0, pageForPanels: 0 };
    const btn = document.getElementById('readerGuidedPanelBtn');
    if (btn) btn.className = 'px-2.5 py-1 rounded-xl bg-zinc-900 border border-zinc-700 hover:border-violet-400 text-[11px] font-extrabold text-violet-300 shrink-0';
    const img1 = document.getElementById('readerSingleImg');
    if (img1) img1.style.transform = '';
}

function toggleGuidedPanelMode(ev) {
    if (ev) ev.stopPropagation();
    if (guidedPanelState.active) {
        resetGuidedPanelState();
        showToast('Vista Pagina Intera', 'Uscito dalla lettura guidata vignetta-per-vignetta.');
        return;
    }
    if (state.readerMode === 'webtoon' || state.readerMode === '2p') {
        setReaderMode('rtl');
    }
    guidedPanelState.active = true;
    const btn = document.getElementById('readerGuidedPanelBtn');
    if (btn) btn.className = 'px-2.5 py-1 rounded-xl bg-violet-600 text-white text-[11px] font-extrabold shrink-0 shadow';
    computePanelsForActiveSingleImg();
    showToast('🎬 Guided Panel-Zoom Attivo!', 'Tocca a sinistra/destra per scorrere vignetta per vignetta in ordine manga!');
}

function computePanelsForActiveSingleImg() {
    const img1 = document.getElementById('readerSingleImg');
    if (!img1 || !img1.complete || !img1.naturalWidth) return;
    guidedPanelState.pageForPanels = readerState.currentPage;
    guidedPanelState.panelIdx = 0;

    // Rileva le fasce orizzontali (gutter bianchi/neri) della tavola per isolare le righe di vignette, oppure divide in quadranti intelligenti RTL!
    const panels = [];
    try {
        const sw = 100, sh = 150;
        const c = document.createElement('canvas');
        c.width = sw; c.height = sh;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img1, 0, 0, sw, sh);
        const d = ctx.getImageData(0, 0, sw, sh).data;

        const rowBreaks = [0];
        for (let y = 20; y < sh - 20; y++) {
            let whiteCnt = 0;
            for (let x = 6; x < sw - 6; x++) {
                const k = (y * sw + x) * 4;
                if ((d[k] + d[k + 1] + d[k + 2]) / 3 > 242) whiteCnt++;
            }
            if (whiteCnt / (sw - 12) > 0.94 && (y - rowBreaks[rowBreaks.length - 1]) > 28) {
                rowBreaks.push(y);
            }
        }
        rowBreaks.push(sh);

        for (let r = 0; r < rowBreaks.length - 1; r++) {
            const y0 = rowBreaks[r] / sh, y1 = rowBreaks[r + 1] / sh;
            const cy = ((y0 + y1) / 2) * 100;
            // Se la fascia è stretta in altezza, dividi destra -> sinistra (RTL)
            if ((y1 - y0) < 0.42) {
                panels.push({ ox: 76, oy: cy, scale: 1.95 });
                panels.push({ ox: 24, oy: cy, scale: 1.95 });
            } else {
                panels.push({ ox: 50, oy: cy, scale: 1.75 });
            }
        }
    } catch (_) {}

    if (panels.length < 2) {
        panels.push(
            { ox: 75, oy: 22, scale: 1.95 },
            { ox: 25, oy: 22, scale: 1.95 },
            { ox: 75, oy: 76, scale: 1.95 },
            { ox: 25, oy: 76, scale: 1.95 }
        );
    }
    guidedPanelState.panels = panels;
    applyCurrentGuidedPanelTransform();
}

function applyCurrentGuidedPanelTransform() {
    const img1 = document.getElementById('readerSingleImg');
    const p = guidedPanelState.panels[guidedPanelState.panelIdx];
    if (!img1 || !p) return;
    img1.style.transformOrigin = `${p.ox}% ${p.oy}%`;
    img1.style.transform = `scale(${p.scale})`;
}

function stepGuidedPanel(delta) {
    if (!guidedPanelState.active) return false;
    if (guidedPanelState.pageForPanels !== readerState.currentPage || !guidedPanelState.panels.length) {
        computePanelsForActiveSingleImg();
    }
    const nextIdx = guidedPanelState.panelIdx + delta;
    if (nextIdx >= 0 && nextIdx < guidedPanelState.panels.length) {
        guidedPanelState.panelIdx = nextIdx;
        applyCurrentGuidedPanelTransform();
        return true;
    }
    // Passa alla tavola successiva/precedente e ricalcola le vignette!
    const img1 = document.getElementById('readerSingleImg');
    if (img1) img1.style.transform = '';
    moveSinglePage(delta);
    setTimeout(() => { if (guidedPanelState.active) computePanelsForActiveSingleImg(); }, 180);
    return true;
}

// Segnalibri Vignette Epiche & Galleria Momenti (`📸 Momento`)
async function captureCurrentMomentBookmark(ev) {
    if (ev) ev.stopPropagation();
    if (!readerState.manga || !readerState.pages.length) return;
    const pgNum = readerState.currentPage || 1;
    const targetImg = state.readerMode === 'webtoon'
        ? (document.querySelector(`#readerWebtoonStream img[data-pg="${pgNum}"]`) || document.querySelector('#readerWebtoonStream img'))
        : document.getElementById('readerSingleImg');
    if (!targetImg) return;

    let thumbDataUrl = targetImg.src;
    try {
        const cv = document.createElement('canvas');
        const w = 320;
        const h = Math.round((targetImg.naturalHeight / Math.max(1, targetImg.naturalWidth)) * w) || 460;
        cv.width = w; cv.height = Math.min(540, h);
        cv.getContext('2d').drawImage(targetImg, 0, 0, cv.width, cv.height);
        thumbDataUrl = cv.toDataURL('image/webp', 0.82);
    } catch (_) {}

    if (!Array.isArray(state.epicMoments)) state.epicMoments = [];
    const momentObj = {
        id: 'mom_' + Date.now(),
        mangaKey: readerState.manga.key,
        mangaName: readerState.manga.name,
        chapNum: readerState.chapNum,
        pageNum: pgNum,
        rawImgUrl: readerState.pages[pgNum - 1]?.fullHd || readerState.pages[pgNum - 1]?.displayUrl || targetImg.src,
        thumbDataUrl,
        savedAt: Date.now()
    };
    state.epicMoments = [momentObj, ...state.epicMoments].slice(0, 24);
    saveState();
    renderEpicMomentsGallery();
    showToast('📸 Momento Epico Salvato!', `${readerState.manga.name} • Cap. ${readerState.chapNum} Pag. ${pgNum} aggiunto in Galleria!`);
}

function renderEpicMomentsGallery() {
    const sec = document.getElementById('epicMomentsSection');
    const wrap = document.getElementById('epicMomentsGridWrap');
    const cnt = document.getElementById('epicMomentsCountBadge');
    if (!sec || !wrap) return;
    const list = state.epicMoments || [];
    if (!list.length) {
        sec.classList.add('hidden');
        return;
    }
    sec.classList.remove('hidden');
    if (cnt) cnt.textContent = String(list.length);
    wrap.innerHTML = list.map(m => `
        <div onclick="openSavedMoment('${m.id}')" class="min-w-[148px] max-w-[158px] bg-oled border border-zinc-800 hover:border-amber-400 rounded-2xl p-2 space-y-1.5 cursor-pointer shrink-0 transition">
            <div class="relative aspect-[3/4] rounded-xl overflow-hidden bg-zinc-900">
                <img src="${m.thumbDataUrl}" referrerpolicy="no-referrer" class="w-full h-full object-cover">
                <button onclick="deleteSavedMoment('${m.id}', event)" class="absolute top-1 right-1 w-6 h-6 rounded-lg bg-black/75 text-zinc-300 hover:text-rose-400 text-xs font-bold">✕</button>
                <button onclick="downloadSavedMoment('${m.id}', event)" class="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-amber-500 text-zinc-950 text-[9px] font-extrabold">⬇ HD</button>
            </div>
            <p class="text-[11px] font-extrabold text-white truncate">${m.mangaName}</p>
            <p class="text-[10px] font-mono text-amber-300">Cap. ${m.chapNum} • P.${m.pageNum}</p>
        </div>
    `).join('');
}

function openSavedMoment(id) {
    const m = (state.epicMoments || []).find(x => x.id === id);
    if (!m) return;
    const libIt = state.library[m.mangaKey] || normalizeBentoEntry({ name: m.mangaName });
    libIt.lastReadNum = m.chapNum;
    libIt.lastPageChap = m.chapNum;
    libIt.lastPage = m.pageNum;
    activeDetailManga = libIt;
    quickReadFromCard(libIt.key, m.chapNum);
}

async function downloadSavedMoment(id, ev) {
    if (ev) ev.stopPropagation();
    const m = (state.epicMoments || []).find(x => x.id === id);
    if (!m) return;
    try {
        const b = await fetchImageBlobWithFallback({ displayUrl: buildWsrvScanUrl(m.rawImgUrl, 96), rawUrl: m.rawImgUrl });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(b);
        a.download = `${m.mangaName.replace(/[^a-z0-9]+/gi, '_')}_Cap${m.chapNum}_Pag${m.pageNum}.webp`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        showToast('Wallpaper Scaricato! 🖼️', 'Immagine HD salvata sul dispositivo.');
    } catch (_) {
        window.open(m.rawImgUrl, '_blank');
    }
}

function deleteSavedMoment(id, ev) {
    if (ev) ev.stopPropagation();
    state.epicMoments = (state.epicMoments || []).filter(x => x.id !== id);
    saveState();
    renderEpicMomentsGallery();
}

// Controllo Inclinazione Micro-Giroscopio (`📐 Tilt-to-Scroll`)
let gyroTiltState = { active: false, baseBeta: null, currentDelta: 0, raf: null };

function onDeviceOrientationTilt(e) {
    if (!gyroTiltState.active || e.beta === null || e.beta === undefined) return;
    if (gyroTiltState.baseBeta === null) gyroTiltState.baseBeta = e.beta;
    gyroTiltState.currentDelta = e.beta - gyroTiltState.baseBeta;
}

async function toggleGyroTiltScroll(ev) {
    if (ev) ev.stopPropagation();
    if (gyroTiltState.active) {
        stopGyroTiltScroll();
        showToast('Giroscopio Disattivato', 'Scorrimento ad inclinazione spento.');
        return;
    }
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
        try {
            const perm = await DeviceOrientationEvent.requestPermission();
            if (perm !== 'granted') {
                showToast('Permesso Negato', 'Consenti i sensori movimento per usare il Tilt-to-Scroll.');
                return;
            }
        } catch (_) {}
    }
    if (state.readerMode !== 'webtoon') setReaderMode('webtoon');
    stopAutoScroll();
    gyroTiltState = { active: true, baseBeta: null, currentDelta: 0, raf: null };
    window.addEventListener('deviceorientation', onDeviceOrientationTilt, true);
    const btn = document.getElementById('readerTiltScrollBtn');
    if (btn) btn.className = 'px-2 py-1.5 rounded-xl bg-sky-500 text-zinc-950 text-[11px] font-extrabold shrink-0 transition shadow';
    showToast('📐 Tilt-to-Scroll Attivo!', 'Inclina leggermente la punta del telefono in avanti/indietro per scorrere senza mani!');

    const vp = document.getElementById('readerViewport');
    const loop = () => {
        if (!gyroTiltState.active || document.getElementById('readerOverlay')?.classList.contains('hidden')) return;
        const d = gyroTiltState.currentDelta;
        // Zona morta di ±4° per tenere fermo comodamente; oltre ±4° scorre proporzionalmente!
        if (Math.abs(d) > 4.2) {
            const speed = Math.max(-9, Math.min(11, (d - Math.sign(d) * 4.2) * 0.36));
            vp.scrollTop += speed;
        }
        gyroTiltState.raf = requestAnimationFrame(loop);
    };
    gyroTiltState.raf = requestAnimationFrame(loop);
}

function stopGyroTiltScroll() {
    gyroTiltState.active = false;
    cancelAnimationFrame(gyroTiltState.raf);
    window.removeEventListener('deviceorientation', onDeviceOrientationTilt, true);
    const btn = document.getElementById('readerTiltScrollBtn');
    if (btn) btn.className = 'px-2 py-1.5 rounded-xl bg-zinc-900 border border-zinc-700 text-[11px] font-extrabold text-zinc-300 hover:text-white shrink-0 transition';
}

// Modalità Incognito / Ospite in 1 Tap (`🕶️`)
function toggleIncognitoMode() {
    state.incognitoMode = !state.incognitoMode;
    updateGlobalBadges();
    showToast(
        state.incognitoMode ? '🕶️ Modalità Incognito ATTIVA' : '🕶️ Modalità Incognito Disattivata',
        state.incognitoMode ? 'Cronologia, segnalibri e statistiche sono congelati finché non la spegni.' : 'Ripreso il normale salvataggio dei capitoli.'
    );
}

// =========================================================================
// 9B. TRADUTTORE BALLOON / VIGNETTE AL VOLO (OCR + TRADUZIONE ITALIANO LIVE)
// =========================================================================
let ocrLassoMode = false;
let ocrDragState = null;

function toggleOcrBalloonMode(ev) {
    if (ev) ev.stopPropagation();
    ocrLassoMode = !ocrLassoMode;
    const vp = document.getElementById('readerViewport');
    const btn = document.getElementById('readerOcrTranslateBtn');
    const hint = document.getElementById('ocrSelectionHintBar');
    const lasso = document.getElementById('ocrLassoRect');

    if (ocrLassoMode) {
        stopAutoScroll();
        vp.classList.add('ocr-select-active');
        hint.classList.remove('hidden');
        btn.className = 'px-2 py-1.5 rounded-xl bg-sky-500 text-zinc-950 text-[11px] font-extrabold shrink-0 shadow';
    } else {
        vp.classList.remove('ocr-select-active');
        hint.classList.add('hidden');
        lasso.classList.add('hidden');
        btn.className = 'px-2 py-1.5 rounded-xl bg-zinc-900 border border-zinc-700 hover:border-sky-400 text-[11px] font-extrabold text-sky-300 shrink-0';
    }
}

(function wireOcrPointerEvents() {
    const vp = document.getElementById('readerViewport');
    const lasso = document.getElementById('ocrLassoRect');
    if (!vp || !lasso) return;

    vp.addEventListener('pointerdown', (e) => {
        if (!ocrLassoMode) return;
        const imgEl = e.target.closest('img');
        if (!imgEl) return;
        e.preventDefault();
        e.stopPropagation();
        ocrDragState = {
            startX: e.clientX,
            startY: e.clientY,
            currX: e.clientX,
            currY: e.clientY,
            imgEl
        };
        lasso.style.left = `${e.clientX}px`;
        lasso.style.top = `${e.clientY}px`;
        lasso.style.width = '0px';
        lasso.style.height = '0px';
        lasso.classList.remove('hidden');
    });

    window.addEventListener('pointermove', (e) => {
        if (!ocrLassoMode || !ocrDragState) return;
        ocrDragState.currX = e.clientX;
        ocrDragState.currY = e.clientY;
        const x = Math.min(ocrDragState.startX, e.clientX);
        const y = Math.min(ocrDragState.startY, e.clientY);
        const w = Math.abs(e.clientX - ocrDragState.startX);
        const h = Math.abs(e.clientY - ocrDragState.startY);
        lasso.style.left = `${x}px`;
        lasso.style.top = `${y}px`;
        lasso.style.width = `${w}px`;
        lasso.style.height = `${h}px`;
    });

    window.addEventListener('pointerup', async (e) => {
        if (!ocrLassoMode || !ocrDragState) return;
        const st = ocrDragState;
        ocrDragState = null;
        const x = Math.min(st.startX, st.currX);
        const y = Math.min(st.startY, st.currY);
        const w = Math.abs(st.currX - st.startX);
        const h = Math.abs(st.currY - st.startY);

        toggleOcrBalloonMode(); // Esce subito dalla modalità selezione

        if (w < 18 || h < 18) {
            showToast('Area Troppo Piccola', 'Trascina un rettangolo intorno al fumetto/balloon da tradurre.');
            return;
        }
        await captureAndTranslateBalloonRegion(st.imgEl, { x, y, w, h });
    });
})();

async function captureAndTranslateBalloonRegion(imgEl, screenRect) {
    const card = document.getElementById('ocrResultCard');
    const transEl = document.getElementById('ocrTranslatedText');
    const origEl = document.getElementById('ocrOriginalText');
    card.classList.remove('hidden');
    transEl.textContent = '🔍 Lettura testo del balloon e traduzione in Italiano...';
    origEl.textContent = '...';

    try {
        const imgBounds = imgEl.getBoundingClientRect();
        const relX = Math.max(0, screenRect.x - imgBounds.left);
        const relY = Math.max(0, screenRect.y - imgBounds.top);
        const relW = Math.min(imgBounds.width - relX, screenRect.w);
        const relH = Math.min(imgBounds.height - relY, screenRect.h);

        // Assicuriamoci di avere un'immagine con CORS pulito per estrarre i pixel sul Canvas
        let cleanImg = imgEl;
        const testCanvas = document.createElement('canvas');
        testCanvas.width = 4; testCanvas.height = 4;
        let canReadDirect = true;
        try {
            testCanvas.getContext('2d').drawImage(imgEl, 0, 0, 4, 4);
            testCanvas.getContext('2d').getImageData(0, 0, 1, 1);
        } catch (_) {
            canReadDirect = false;
        }

        if (!canReadDirect) {
            const rawSrc = imgEl.getAttribute('data-raw') || imgEl.src;
            const corsUrl = rawSrc.startsWith('blob:') ? rawSrc : `https://wsrv.nl/?url=${encodeURIComponent(rawSrc)}&output=png&n=-1`;
            cleanImg = await new Promise((res, rej) => {
                const im = new Image();
                im.crossOrigin = 'anonymous';
                im.onload = () => res(im);
                im.onerror = rej;
                im.src = corsUrl;
            });
        }

        const scaleX = cleanImg.naturalWidth / imgBounds.width;
        const scaleY = cleanImg.naturalHeight / imgBounds.height;
        const sx = Math.max(0, Math.floor(relX * scaleX));
        const sy = Math.max(0, Math.floor(relY * scaleY));
        const sw = Math.max(24, Math.floor(relW * scaleX));
        const sh = Math.max(24, Math.floor(relH * scaleY));

        // Ingrandisci 2x + alto contrasto bianco/nero per rendere l'OCR dei font manga super preciso!
        const cropCanvas = document.createElement('canvas');
        const upscale = sw < 400 ? 2 : 1;
        cropCanvas.width = sw * upscale;
        cropCanvas.height = sh * upscale;
        const ctx = cropCanvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, cropCanvas.width, cropCanvas.height);
        ctx.filter = 'contrast(1.35) grayscale(1)';
        ctx.drawImage(cleanImg, sx, sy, sw, sh, 0, 0, cropCanvas.width, cropCanvas.height);
        const base64Png = cropCanvas.toDataURL('image/png');

        let detectedText = '';

        // Motore OCR 1: API OCR.space gratuita (ultra-veloce <800ms per balloon manga in ENG)
        try {
            const fd = new FormData();
            fd.append('apikey', state.ocrSpaceKey || 'helloworld');
            fd.append('base64Image', base64Png);
            fd.append('language', 'eng');
            fd.append('OCREngine', '2');
            fd.append('scale', 'true');
            const r = await timedFetch('https://api.ocr.space/parse/image', { method: 'POST', body: fd }, 6500);
            const j = await r.json();
            detectedText = (j?.ParsedResults?.[0]?.ParsedText || '').replace(/\s+/g, ' ').trim();
        } catch (_) {}

        // Motore OCR 2 (Fallback Locale / Offline): Tesseract.js WASM
        if (!detectedText) {
            transEl.textContent = '🧠 Avvio OCR neurale locale sul balloon...';
            const Tess = await ensureTesseractLoaded();
            const res = await Tess.recognize(base64Png, 'eng');
            detectedText = (res?.data?.text || '').replace(/\s+/g, ' ').trim();
        }

        if (!detectedText || detectedText.length < 2) {
            transEl.textContent = 'Nessun testo chiaro rilevato. Prova a selezionare solo l’interno bianco del balloon.';
            origEl.textContent = '(Vuoto)';
            return;
        }

        // Se il fumetto era scritto TUTTO IN MAIUSCOLO (tipico dei manga inglesi), normalizza il case per una traduzione italiana naturale!
        const cleanForTrans = detectedText === detectedText.toUpperCase()
            ? detectedText.toLowerCase().replace(/(^|[.!?]\s+)([a-z])/g, (m, p1, p2) => p1 + p2.toUpperCase())
            : detectedText;
        origEl.textContent = detectedText;

        // Traduzione istantanea in Italiano (Google GTX + fallback MyMemory)
        let itaText = '';
        try {
            const gUrl = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=it&dt=t&q=${encodeURIComponent(cleanForTrans)}`;
            const gRes = await timedFetch(gUrl, {}, 5000);
            const gJson = await gRes.json();
            if (Array.isArray(gJson?.[0])) {
                itaText = gJson[0].map(seg => seg[0]).join('').trim();
            }
        } catch (_) {}

        if (!itaText) {
            const mmRes = await fetchJsonUniversal(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(cleanForTrans)}&langpair=en|it`, 5500);
            itaText = mmRes?.responseData?.translatedText || '';
        }

        transEl.textContent = itaText || cleanForTrans;
    } catch (_) {
        transEl.textContent = 'Impossibile leggere questo balloon. Riprova zoomando leggermente la vignetta.';
    }
}

// Doppio Tap / Doppio Clic Zoom sul punto esatto della vignetta senza chiudere l'HUD per errore
let lastViewportTapTime = 0;
let singleTapTimer = null;

function onReaderViewportClick(e) {
    if (ocrLassoMode) return;
    document.getElementById('readerSourcePopover').classList.add('hidden');
    if (!readerState.pages.length) return;

    const now = Date.now();
    const isDoubleTap = (now - lastViewportTapTime) < 280;
    lastViewportTapTime = now;

    if (isDoubleTap) {
        clearTimeout(singleTapTimer);
        const imgEl = e.target.closest('img');
        if (imgEl) {
            if (imgEl.classList.contains('double-tap-zoomed')) {
                imgEl.classList.remove('double-tap-zoomed');
            } else {
                document.querySelectorAll('#readerViewport img.double-tap-zoomed').forEach(el => el.classList.remove('double-tap-zoomed'));
                const rect = imgEl.getBoundingClientRect();
                const xPct = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
                const yPct = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
                imgEl.style.transformOrigin = `${xPct}% ${yPct}%`;
                imgEl.classList.add('double-tap-zoomed');
            }
        }
        return;
    }

    clearTimeout(singleTapTimer);
    singleTapTimer = setTimeout(() => {
        const w = window.innerWidth;
        if (state.readerMode !== 'webtoon') {
            const rtl = state.readerMode === 'rtl' || state.readerMode === '2p';
            if (guidedPanelState.active) {
                if (e.clientX < w * 0.35) { stepGuidedPanel(rtl ? 1 : -1); return; }
                if (e.clientX > w * 0.65) { stepGuidedPanel(rtl ? -1 : 1); return; }
            }
            const step = state.readerMode === '2p' ? (readerState.lastSpreadStep || 2) : 1;
            if (e.clientX < w * 0.33) { moveSinglePage(rtl ? step : -step); return; }
            if (e.clientX > w * 0.67) { moveSinglePage(rtl ? -step : step); return; }
        }
        readerState.hudVisible = !readerState.hudVisible;
        syncReaderHudVisibility();
    }, 240);
}

function syncReaderHudVisibility() {
    document.getElementById('readerTopHud').style.display = readerState.hudVisible ? 'block' : 'none';
    document.getElementById('readerBottomHud').style.display = readerState.hudVisible ? 'block' : 'none';
}

function moveSinglePage(delta) {
    const next = readerState.currentPage + delta;
    if (next >= 1 && next <= readerState.pages.length) {
        readerState.currentPage = next;
        setSinglePageImage(next);
        updateReaderCounter();
    } else if (delta > 0 && next > readerState.pages.length) {
        stepChapter(1);
    } else if (delta < 0 && readerState.currentPage > 1) {
        readerState.currentPage = 1;
        setSinglePageImage(1);
        updateReaderCounter();
    }
}

let lastSyncedAnilistChapKey = '';
let gistAutoSyncTimer = null;

function updateReadingStreakAndPages(swipedDelta = 1) {
    if (!state.readingStats) {
        state.readingStats = { streakDays: 1, lastReadDate: '', totalPagesSwiped: 0, readingSeconds: 0 };
    }
    const today = new Date().toISOString().slice(0, 10);
    const prevDate = state.readingStats.lastReadDate || '';
    if (prevDate !== today) {
        if (prevDate) {
            const diffDays = Math.round((new Date(today) - new Date(prevDate)) / 86400000);
            if (diffDays === 1) state.readingStats.streakDays = (state.readingStats.streakDays || 1) + 1;
            else if (diffDays > 1) state.readingStats.streakDays = 1;
        } else {
            state.readingStats.streakDays = Math.max(1, state.readingStats.streakDays || 1);
        }
        state.readingStats.lastReadDate = today;
    }
    state.readingStats.totalPagesSwiped = (state.readingStats.totalPagesSwiped || 0) + swipedDelta;
}

function toggleReadingStatsPanel() {
    const sec = document.getElementById('readingStatsSection');
    if (!sec) return;
    if (state.activeTab !== 'library') switchTab('library');
    sec.classList.toggle('hidden');
    if (!sec.classList.contains('hidden')) renderReadingStats();
}

function renderReadingStats() {
    initBackgroundWorker();
    const st = state.readingStats || { streakDays: 1, totalPagesSwiped: 0, readingSeconds: 0 };
    const streak = Math.max(1, st.streakDays || 1);
    const hBadge = document.getElementById('headerStreakBadge');
    if (hBadge) hBadge.textContent = `${streak}🔥`;

    const items = Object.values(state.library || {});
    const updateDomStats = (totalChaps) => {
        const sEl = document.getElementById('statStreakVal');
        const cEl = document.getElementById('statTotalChapsVal');
        const pEl = document.getElementById('statPagesReadVal');
        const tEl = document.getElementById('statHoursVal');
        const oEl = document.getElementById('statOfflineSavedVal');
        if (sEl) sEl.textContent = `${streak} giorni 🔥`;
        if (cEl) cEl.textContent = String(totalChaps);
        const estPages = Math.max(st.totalPagesSwiped || 0, totalChaps * 18);
        if (pEl) pEl.textContent = estPages.toLocaleString('it-IT');
        const estHours = Math.max(1, Math.round(((st.readingSeconds || 0) / 3600) + (totalChaps * 3.5 / 60)));
        if (tEl) tEl.textContent = `~${estHours} ore`;
        if (oEl) oEl.textContent = `${Object.keys(state.offlineIndex || {}).length} cap`;
    };

    if (kfBgWorker) {
        const reqId = 'st_' + Date.now();
        kfWorkerCallbacks.set(reqId, (res) => updateDomStats(res.totalChaps || 0));
        kfBgWorker.postMessage({ reqId, type: 'COMPUTE_STATS', payload: { items } });
    } else {
        const tot = items.reduce((acc, it) => acc + Math.max(0, Math.floor(Number(it.lastReadNum) || 0)), 0);
        updateDomStats(tot);
    }
}

// Timer leggero che registra i secondi reali di lettura quando il lettore è aperto
setInterval(() => {
    const ov = document.getElementById('readerOverlay');
    if (ov && !ov.classList.contains('hidden') && !document.hidden) {
        if (!state.readingStats) state.readingStats = { streakDays: 1, lastReadDate: '', totalPagesSwiped: 0, readingSeconds: 0 };
        state.readingStats.readingSeconds = (state.readingStats.readingSeconds || 0) + 15;
    }
}, 15000);

function promptSetManualChapterProgress() {
    if (!activeDetailManga) return;
    const curr = activeDetailManga.lastReadNum || 0;
    const ans = prompt(`A quale capitolo sei arrivato di "${activeDetailManga.name}"?`, String(curr > 0 ? curr : 91));
    if (ans === null) return;
    const num = parseFloat(String(ans).replace(',', '.'));
    if (isNaN(num) || num < 0) return;
    recordRealProgress(activeDetailManga, num, 1);
    document.getElementById('detProgressTag').textContent = num > 0 ? `Ultimo letto: Cap. ${num} ✏️` : 'Imposta Cap. letto ✏️';
    updatePrimaryResumeButton();
    renderDetailChaptersList();
    showToast('Segnalibro Ripristinato! ✓', `${activeDetailManga.name} impostato al Capitolo ${num}.`);
}

function recordRealProgress(mangaObj, chapNum, pageNum) {
    if (state.incognitoMode) return;
    updateReadingStreakAndPages(1);
    if (!mangaObj || mangaObj.source === 'Locale .CBZ') return;
    const existingMatch = typeof findExistingLibraryItem === 'function' ? findExistingLibraryItem(mangaObj) : null;
    const key = existingMatch ? existingMatch.key : (mangaObj.key || makeMangaKey(mangaObj.name));
    const item = existingMatch || state.library[key] || normalizeBentoEntry(mangaObj);
    const prevChap = item.lastReadNum || 0;

    if (chapNum > 0) {
        item.lastReadNum = chapNum;
        if (item.latestNum > 0 && chapNum >= item.latestNum) item.hasNewChapter = false;
    }
    if (item.status === 'plan') {
        item.status = 'reading';
        item.isReading = true;
    }
    item.lastPage = pageNum || 1;
    item.lastPageChap = chapNum;
    item.updatedAt = Date.now();
    state.library[key] = item;
    activeDetailManga = item;

    // Aggiorna striscia "Continua a Leggere" (ultimi 8 manga letti)
    if (!Array.isArray(state.recentHistory)) state.recentHistory = [];
    state.recentHistory = [
        {
            key,
            name: item.name,
            coverUrl: item.coverUrl || '',
            chapNum: Number(chapNum),
            page: item.lastPage,
            totalPages: readerState.pages?.length || 0,
            ts: Date.now()
        },
        ...state.recentHistory.filter(h => h.key !== key)
    ].slice(0, 8);

    saveState();

    // Aggiorna contatore Sfida Mensile se l'utente ha avanzato di almeno 1 capitolo!
    if (chapNum > 0 && Math.floor(chapNum) > Math.floor(prevChap)) {
        incrementMonthlyChallengeCount(1);
    }

    // Se è cambiato il capitolo e l'utente ha attivato AniList Token, invia il progresso in background!
    if (state.anilistToken && chapNum > 0 && Math.floor(chapNum) > Math.floor(prevChap)) {
        const syncTag = `${key}_${Math.floor(chapNum)}`;
        if (lastSyncedAnilistChapKey !== syncTag) {
            lastSyncedAnilistChapKey = syncTag;
            syncProgressToAniList(item, Math.floor(chapNum));
        }
    }

    // Se Auto-Sync GitHub Gist è attivo, sincronizza in background (debounced 4s)
    if (state.gistAutoSync && state.gistToken) {
        clearTimeout(gistAutoSyncTimer);
        gistAutoSyncTimer = setTimeout(() => pushStateToGithubGist(false), 4000);
    }
}

function closeReader() {
    readerState.openToken++;
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    stopAutoScroll();
    stopGyroTiltScroll();
    resetGuidedPanelState();
    document.getElementById('readerOverlay').classList.add('hidden');
    if (!document.getElementById('detailModal').classList.contains('hidden')) {
        document.getElementById('detProgressTag').textContent = activeDetailManga?.lastReadNum > 0
            ? `Ultimo letto: Cap. ${activeDetailManga.lastReadNum}`
            : 'Da iniziare';
        updatePrimaryResumeButton();
        renderDetailChaptersList();
    } else {
        document.body.style.overflow = '';
    }
    renderLibrary();
    // Se durante la lettura è stato preparato un aggiornamento Zero-Touch da GitHub, attivalo ora che hai chiuso il capitolo!
    if (window.__kfPendingReloadVer) {
        const nextV = window.__kfPendingReloadVer;
        window.__kfPendingReloadVer = '';
        try { sessionStorage.setItem('kf_reloaded_for_ver', nextV); } catch (_) {}
        setTimeout(() => location.reload(), 180);
    }
}

function changeDetailLibStatus(val) {
    if (!activeDetailManga) return;
    if (val === 'none') {
        delete state.library[activeDetailManga.key];
        showToast('Libreria', 'Rimosso dalla libreria');
    } else {
        const existing = state.library[activeDetailManga.key] || normalizeBentoEntry(activeDetailManga);
        existing.status = val;
        existing.isReading = val === 'reading';
        existing.updatedAt = Date.now();
        state.library[activeDetailManga.key] = existing;
        showToast('Libreria Aggiornata', 'Salvato nella tua collezione');
    }
    saveState();
    renderLibrary();
}

function closeDetailModal() {
    detailFetchToken++;
    document.getElementById('detailModal').classList.add('hidden');
    document.body.style.overflow = '';
    renderLibrary();
}


