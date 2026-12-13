/* KomaFlow v12.2 Modular — js/pro-features.js (Passaporto Profilo PNG, Link Magici, Cloud/WebRTC P2P, Pagina ITA, Voce, Binge, Saghe & Scene) */
// =========================================================================
// 12. KOMAFLOW v12 ENGINES: PROFILO CONDIVISIBILE, CARD PNG, LINK MAGICI,
//     CLOUD CODE, WEBRTC P2P, TEMI/E-INK, VOCE, MULTI-VOICE TTS, AUTO-PAGE ITA,
//     INFINITE BINGE, COMPARATORE SCAN, STORY ARC MAP & SCENE FINDER
// =========================================================================

// --- 12.1 Temi Cromatici & Modalità E-Ink ---
function applyThemeAndEinkClasses() {
    const b = document.body;
    b.classList.remove('kf-theme-emerald', 'kf-theme-crimson', 'kf-theme-gold');
    if (state.themeAccent && state.themeAccent !== 'violet') {
        b.classList.add(`kf-theme-${state.themeAccent}`);
    }
    b.classList.toggle('kf-eink-mode', Boolean(state.einkMode));
    const einkBtn = document.getElementById('btnToggleEink');
    if (einkBtn) {
        einkBtn.textContent = state.einkMode ? '📰 E-Ink ON' : '📰 E-Ink OFF';
        einkBtn.className = state.einkMode
            ? 'px-2.5 py-1 rounded-xl bg-zinc-900 text-white border border-zinc-900 text-[11px] font-extrabold'
            : 'px-2.5 py-1 rounded-xl bg-surface border border-zinc-700 text-zinc-200 text-[11px] font-extrabold';
    }
}

function setAppThemeAccent(acc) {
    state.themeAccent = acc;
    saveState();
    applyThemeAndEinkClasses();
    showToast('Tema Aggiornato 🎨', `Accento ${acc.toUpperCase()} applicato.`);
}

function toggleEinkHighContrastMode() {
    state.einkMode = !state.einkMode;
    saveState();
    applyThemeAndEinkClasses();
    showToast('Modalità E-Ink 📰', state.einkMode ? 'Alto contrasto carta E-Ink attivo (zero animazioni)' : 'Modalità OLED scura ripristinata');
}

// --- 12.2 Ricerca Vocale Nativa (Libreria & Esplora) ---
function startVoiceSearchForInput(inputId, isLibFilter = true) {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
        showToast('Microfono Non Supportato', 'Usa Chrome, Edge o Safari aggiornato per la dettatura vocale.');
        return;
    }
    const rec = new SR();
    rec.lang = 'it-IT';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    showToast('🎤 In Ascolto...', 'Pronuncia ora il titolo del manga o un genere...');
    rec.onresult = (ev) => {
        const transcript = (ev.results?.[0]?.[0]?.transcript || '').trim();
        const el = document.getElementById(inputId);
        if (el && transcript) {
            el.value = transcript;
            showToast('🎤 Rilevato', `"${transcript}"`);
            if (isLibFilter) renderLibrary();
            else executeLiveSearch();
        }
    };
    rec.onerror = () => showToast('Microfono', 'Nessuna voce rilevata o permesso microfono negato.');
    rec.start();
}

// --- 12.3 Passaporto Profilo, Sfida Mensile, Medaglie & Card PNG Social ---
function ensureUserProfileObj() {
    const curMonth = new Date().toISOString().slice(0, 7); // YYYY-MM
    if (!state.userProfile) {
        state.userProfile = { nickname: '@LettoreKoma', avatar: '🥷', bio: 'Collezionista Manga & Webtoon', monthlyGoal: 30, monthlyCount: 0, monthlyKey: curMonth, cloudSyncId: '' };
    }
    if (state.userProfile.monthlyKey !== curMonth) {
        state.userProfile.monthlyKey = curMonth;
        state.userProfile.monthlyCount = 0;
    }
    return state.userProfile;
}

function incrementMonthlyChallengeCount(delta = 1) {
    const p = ensureUserProfileObj();
    p.monthlyCount = (p.monthlyCount || 0) + delta;
    if (p.monthlyCount === p.monthlyGoal) {
        showToast('🏆 Sfida Mensile Completata!', `Hai raggiunto il tuo obiettivo di ${p.monthlyGoal} capitoli questo mese!`);
    }
}

function computeUserBadges() {
    const items = Object.values(state.library || {});
    const totalChaps = items.reduce((a, x) => a + Math.max(0, Math.floor(x.lastReadNum || 0)), 0);
    const completedCnt = items.filter(x => x.status === 'completed').length;
    const offCnt = Object.keys(state.offlineIndex || {}).length;
    const streak = Math.max(1, state.readingStats?.streakDays || 1);
    const p = ensureUserProfileObj();

    const badges = [];
    if (items.length >= 10) badges.push('📚 Collezionista (' + items.length + ')');
    if (totalChaps >= 100) badges.push('⚡ 100+ Cap.');
    if (totalChaps >= 1000) badges.push('👑 Re dei Manga (1000+ Cap)');
    if (completedCnt >= 5) badges.push('✅ Finisher (' + completedCnt + ' serie)');
    if (streak >= 3) badges.push('🔥 Streak ' + streak + 'gg');
    if (offCnt >= 1) badges.push('📥 Archivista Offline');
    if ((p.monthlyCount || 0) >= (p.monthlyGoal || 30)) badges.push('🏆 Campione del Mese');
    if (!badges.length) badges.push('🌱 Nuovo Esploratore');
    return { badges, totalChaps, seriesCount: items.length, completedCnt };
}

function openProfilePassportModal() {
    const p = ensureUserProfileObj();
    document.getElementById('profModalBigAvatar').textContent = p.avatar || '🥷';
    document.getElementById('profNickInput').value = p.nickname || '@LettoreKoma';
    document.getElementById('profBioInput').value = p.bio || '';
    document.getElementById('profMonthlyGoalSelect').value = String(p.monthlyGoal || 30);
    if (p.cloudSyncId) {
        document.getElementById('cloudRelayCodeInput').value = `KF-${p.cloudSyncId}`;
    }
    refreshProfileChallengeUi();
    applyThemeAndEinkClasses();
    document.getElementById('profilePassportModal').classList.remove('hidden');
}

function closeProfilePassportModal() {
    document.getElementById('profilePassportModal').classList.add('hidden');
}

function setProfileAvatar(em) {
    const p = ensureUserProfileObj();
    p.avatar = em;
    document.getElementById('profModalBigAvatar').textContent = em;
    saveState();
}

function saveUserProfileFields() {
    const p = ensureUserProfileObj();
    let nk = (document.getElementById('profNickInput')?.value || '').trim();
    if (nk && !nk.startsWith('@')) nk = '@' + nk;
    p.nickname = nk || '@LettoreKoma';
    p.bio = (document.getElementById('profBioInput')?.value || '').trim();
    saveState();
}

function updateMonthlyGoalTarget(val) {
    const p = ensureUserProfileObj();
    p.monthlyGoal = parseInt(val, 10) || 30;
    saveState();
    refreshProfileChallengeUi();
}

function refreshProfileChallengeUi() {
    const p = ensureUserProfileObj();
    const goal = p.monthlyGoal || 30;
    const done = p.monthlyCount || 0;
    const pct = Math.min(100, Math.round((done / goal) * 100));
    const lbl = document.getElementById('profChallengeLabel');
    const bar = document.getElementById('profChallengeBar');
    if (lbl) lbl.textContent = `${done} / ${goal} capitoli letti questo mese (${pct}%)`;
    if (bar) bar.style.width = `${Math.max(4, pct)}%`;

    const { badges } = computeUserBadges();
    const bRow = document.getElementById('profUnlockedBadgesRow');
    if (bRow) {
        bRow.innerHTML = badges.map(b => `<span class="px-2.5 py-1 rounded-xl bg-violet-600/25 border border-violet-500/40 text-violet-200 text-[11px] font-extrabold">${b}</span>`).join('');
    }
}

// Esporta Scheda Profilo PNG HD 1080x1350 (pronta per Instagram Stories / Telegram!)
async function exportReaderPassportCardPng() {
    const p = ensureUserProfileObj();
    const { badges, totalChaps, seriesCount } = computeUserBadges();
    const top5 = Object.values(state.library || {})
        .filter(x => !x.is18)
        .sort((a, b) => (b.lastReadNum || 0) - (a.lastReadNum || 0))
        .slice(0, 5);

    const cv = document.createElement('canvas');
    cv.width = 1080;
    cv.height = 1350;
    const ctx = cv.getContext('2d');

    // Sfondo gradiente OLED cyber-violet
    const grad = ctx.createLinearGradient(0, 0, 1080, 1350);
    grad.addColorStop(0, '#090910');
    grad.addColorStop(0.5, '#17112b');
    grad.addColorStop(1, '#071c18');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1080, 1350);

    // Cornice neon sottile
    ctx.strokeStyle = '#7c3aed';
    ctx.lineWidth = 6;
    ctx.strokeRect(44, 44, 992, 1262);

    // Header Card
    ctx.fillStyle = '#10b981';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText('KOMAFLOW v12 • READER PASSPORT', 96, 120);

    ctx.font = '110px sans-serif';
    ctx.fillText(p.avatar || '🥷', 92, 260);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 62px sans-serif';
    ctx.fillText(p.nickname || '@LettoreKoma', 240, 225);

    ctx.fillStyle = '#a1a1aa';
    ctx.font = '32px sans-serif';
    ctx.fillText((p.bio || 'Collezionista Manga & Webtoon').slice(0, 48), 240, 275);

    // Box Statistiche
    const statsBoxes = [
        { lbl: 'SERIE IN COLLEZIONE', val: String(seriesCount), col: '#c4b5fd' },
        { lbl: 'CAPITOLI LETTI', val: totalChaps.toLocaleString('it-IT'), col: '#34d399' },
        { lbl: 'STREAK ATTUALE', val: `${Math.max(1, state.readingStats?.streakDays || 1)} 🔥`, col: '#fbbf24' }
    ];
    statsBoxes.forEach((sb, idx) => {
        const bx = 96 + idx * 305;
        ctx.fillStyle = 'rgba(18, 18, 26, 0.92)';
        ctx.fillRect(bx, 340, 280, 165);
        ctx.strokeStyle = '#27272a';
        ctx.lineWidth = 3;
        ctx.strokeRect(bx, 340, 280, 165);
        ctx.fillStyle = '#a1a1aa';
        ctx.font = 'bold 20px sans-serif';
        ctx.fillText(sb.lbl, bx + 24, 388);
        ctx.fillStyle = sb.col;
        ctx.font = 'bold 54px sans-serif';
        ctx.fillText(sb.val, bx + 24, 468);
    });

    // Medaglie
    ctx.fillStyle = '#34d399';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText('MEDAGLIE SBLOCCATE', 96, 580);
    ctx.fillStyle = '#e4e4e7';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(badges.slice(0, 4).join('   •   '), 96, 628);

    // Top 5 Serie
    ctx.fillStyle = '#a78bfa';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText('TOP 5 SERIE PIÙ LETTE', 96, 720);

    top5.forEach((m, i) => {
        const y = 760 + i * 96;
        ctx.fillStyle = 'rgba(24, 24, 34, 0.9)';
        ctx.fillRect(96, y, 888, 78);
        ctx.fillStyle = '#10b981';
        ctx.font = 'bold 34px sans-serif';
        ctx.fillText(`#${i + 1}`, 122, y + 50);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 32px sans-serif';
        ctx.fillText(m.name.slice(0, 34), 195, y + 50);
        ctx.fillStyle = '#c4b5fd';
        ctx.font = 'bold 28px monospace';
        ctx.fillText(`Cap. ${m.lastReadNum || 0}`, 815, y + 50);
    });

    ctx.fillStyle = '#71717a';
    ctx.font = '24px sans-serif';
    ctx.fillText('Generato con KomaFlow Universal Reader • Zero Tracking', 96, 1272);

    cv.toBlob(blob => {
        if (!blob) return;
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `KomaFlow_Passport_${(p.nickname || 'Reader').replace(/[^a-z0-9]/gi, '')}.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        showToast('Scheda PNG Scaricata! 🖼️', 'Pronta da condividere su Telegram, Instagram o WhatsApp.');
    }, 'image/png');
}

// --- 12.4 Condivisione Liste, Serie Singola & Profilo tramite Link Magico `#kfshare=` ---
let pendingSharedPayload = null;

function buildShareUrlFromItems(titleLabel, itemsArray) {
    const p = ensureUserProfileObj();
    const payload = {
        n: p.nickname || '@Lettore',
        a: p.avatar || '🥷',
        b: titleLabel || p.bio || '',
        m: itemsArray.slice(0, 25).map(it => [
            it.name,
            it.urlName || '',
            it.coverUrl || '',
            it.latestNum || 1
        ])
    };
    const token = encodeSyncString(payload);
    const baseUrl = location.href.startsWith('http') ? location.href.split('#')[0] : 'https://badas-zanna.github.io/Komaflow/';
    return `${baseUrl}#kfshare=${token}`;
}

async function copyAndShareUrl(url, titleText) {
    if (navigator.share) {
        try {
            await navigator.share({ title: titleText, text: titleText, url });
            return;
        } catch (_) {}
    }
    try { await navigator.clipboard.writeText(url); } catch (_) {}
    showToast('Link Magico Copiato! 📤', 'Invialo a un amico: potrà importare la selezione in 1 clic!');
}

function shareProfilePassportLink() {
    const topItems = Object.values(state.library || {})
        .filter(x => !x.is18)
        .sort((a, b) => (b.lastReadNum || 0) - (a.lastReadNum || 0))
        .slice(0, 15);
    const p = ensureUserProfileObj();
    const url = buildShareUrlFromItems(`Top 15 Serie di ${p.nickname}`, topItems);
    copyAndShareUrl(url, `Passaporto Manga di ${p.nickname} su KomaFlow`);
}

function shareCurrentVisibleListWithFriends() {
    const visible = Object.values(state.library || {}).filter(x => (!x.is18 || state.showNsfw));
    const sub = state.libCategory === 'all' ? visible.slice(0, 20) : visible.filter(x => {
        if (state.libCategory.startsWith('tag:')) return (x.tags || []).includes(state.libCategory.slice(4));
        return x.status === state.libCategory;
    }).slice(0, 20);
    if (!sub.length) {
        showToast('Lista Vuota', 'Nessun manga nella vista corrente da condividere.');
        return;
    }
    const p = ensureUserProfileObj();
    const url = buildShareUrlFromItems(`Lista "${state.libCategory}" consigliata da ${p.nickname}`, sub);
    copyAndShareUrl(url, `Lista Manga da ${p.nickname}`);
}

function shareSingleMangaLink() {
    if (!activeDetailManga) return;
    const p = ensureUserProfileObj();
    const url = buildShareUrlFromItems(`${p.nickname} ti consiglia di leggere ${activeDetailManga.name}!`, [activeDetailManga]);
    copyAndShareUrl(url, `Leggi ${activeDetailManga.name} su KomaFlow`);
}

function checkSharedListHashOnBoot() {
    const h = location.hash || '';
    if (!h.startsWith('#kfshare=')) return;
    try {
        const data = decodeSyncString(h.slice('#kfshare='.length));
        if (data && Array.isArray(data.m) && data.m.length > 0) {
            pendingSharedPayload = data;
            history.replaceState(null, '', location.pathname + location.search);
            setTimeout(() => {
                document.getElementById('sharedSenderAvatar').textContent = data.a || '🥷';
                document.getElementById('sharedSenderHeading').textContent = `Consigliati da ${data.n || '@Amico'} (${data.m.length})`;
                document.getElementById('sharedSenderBio').textContent = data.b || '';
                document.getElementById('sharedItemsListContainer').innerHTML = data.m.map((row, idx) => {
                    const [name, slug, cov, latest] = row;
                    const already = Boolean(state.library[makeMangaKey(name)]);
                    return `
                        <div class="flex items-center justify-between gap-2 bg-oled border border-zinc-800 rounded-xl p-2 text-xs">
                            <div class="flex items-center gap-2.5 min-w-0">
                                <img src="${wrapCoverWithWsrv(cov) || buildCleanInitialCard(name)}" class="w-9 h-12 object-cover rounded-lg shrink-0">
                                <div class="min-w-0">
                                    <p class="font-bold text-white truncate">${kfEsc(name)}</p>
                                    <p class="text-[10px] text-zinc-400">${already ? '✓ Già nella tua libreria' : `Fino a Cap. ${kfEsc(latest || '?')}`}</p>
                                </div>
                            </div>
                            <button onclick="importSingleSharedRow(${idx})" class="px-2.5 py-1 rounded-lg ${already ? 'bg-zinc-800 text-zinc-400' : 'bg-violet-600 text-white'} font-extrabold text-[10px] shrink-0">
                                ${already ? 'Apri' : '+ Aggiungi'}
                            </button>
                        </div>
                    `;
                }).join('');
                document.getElementById('sharedImportModal').classList.remove('hidden');
            }, 300);
        }
    } catch (_) {}
}

function importSingleSharedRow(idx) {
    if (!pendingSharedPayload?.m?.[idx]) return;
    const [name, slug, cov, latest] = pendingSharedPayload.m[idx];
    const key = makeMangaKey(name);
    if (!state.library[key]) {
        state.library[key] = normalizeBentoEntry({ name, urlName: slug, coverUrl: cov, latestChapter: String(latest || 1), status: 'plan' });
        saveState();
        renderLibrary();
    }
    document.getElementById('sharedImportModal').classList.add('hidden');
    openMangaByKey(key);
}

function importAllSharedItemsToPlan() {
    if (!pendingSharedPayload?.m) return;
    let added = 0;
    pendingSharedPayload.m.forEach(row => {
        const [name, slug, cov, latest] = row;
        const key = makeMangaKey(name);
        if (!state.library[key]) {
            state.library[key] = normalizeBentoEntry({ name, urlName: slug, coverUrl: cov, latestChapter: String(latest || 1), status: 'plan' });
            added++;
        }
    });
    saveState();
    renderLibrary();
    document.getElementById('sharedImportModal').classList.add('hidden');
    showToast('Lista Importata! 🎉', `${added} nuove serie aggiunte in "Da Leggere" (i tuoi salvataggi esistenti non sono stati toccati).`);
}

// --- 12.5 Codice Cloud Rapido (JSONBlob CORS Relay) & Serverless WebRTC P2P ---
async function createQuickCloudSyncCode() {
    const p = ensureUserProfileObj();
    const payload = buildCompactSyncPayload();
    payload.prof = { n: p.nickname, a: p.avatar, b: p.bio, g: p.monthlyGoal, c: p.monthlyCount };
    showToast('Creazione Codice Cloud ☁️', 'Sincronizzazione istantanea in corso...');
    try {
        const existingId = (p.cloudSyncId || '').replace(/^KF-/i, '').trim();
        let blobId = existingId;
        if (existingId) {
            const putRes = await timedFetch(`https://jsonblob.com/api/jsonBlob/${existingId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                body: JSON.stringify(payload)
            }, 7000);
            if (!putRes.ok) blobId = '';
        }
        if (!blobId) {
            const postRes = await timedFetch('https://jsonblob.com/api/jsonBlob', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                body: JSON.stringify(payload)
            }, 7000);
            const loc = postRes.headers.get('Location') || postRes.headers.get('location') || postRes.headers.get('X-jsonblob') || '';
            blobId = loc.split('/').pop().trim();
        }
        if (!blobId) throw new Error('no id');
        p.cloudSyncId = blobId;
        saveState();
        const code = `KF-${blobId}`;
        document.getElementById('cloudRelayCodeInput').value = code;
        try { await navigator.clipboard.writeText(code); } catch (_) {}
        showToast('Codice Cloud Pronto & Copiato! ☁️', `Usa il codice ${code} sull'altro dispositivo.`);
    } catch (_) {
        // Fallback universale: genera direttamente il token offline auto-contenuto!
        const fallbackToken = 'KFLOCAL-' + encodeSyncString(payload);
        document.getElementById('cloudRelayCodeInput').value = fallbackToken;
        try { await navigator.clipboard.writeText(fallbackToken); } catch (__) {}
        showToast('Token Diretto Copiato! ⚡', 'Incollalo nel campo Codice sull’altro dispositivo.');
    }
}

async function pullFromQuickCloudSyncCode() {
    const raw = (document.getElementById('cloudRelayCodeInput')?.value || '').trim();
    if (!raw) {
        showToast('Codice Mancante', 'Incolla un codice KF-... per sincronizzare.');
        return;
    }
    try {
        let data = null;
        if (raw.startsWith('KFLOCAL-')) {
            data = decodeSyncString(raw.slice('KFLOCAL-'.length));
        } else {
            const id = raw.replace(/^KF-/i, '').trim();
            const r = await timedFetch(`https://jsonblob.com/api/jsonBlob/${encodeURIComponent(id)}`, { headers: { 'Accept': 'application/json' } }, 7000);
            if (!r.ok) throw new Error('not found');
            data = await r.json();
            ensureUserProfileObj().cloudSyncId = id;
        }
        applyIncomingCompactSyncData(data);
    } catch (_) {
        showToast('Codice Non Trovato', 'Controlla il codice Cloud inserito.');
    }
}

function applyIncomingCompactSyncData(data) {
    if (!data || !Array.isArray(data.l)) return;
    let cnt = 0;
    const statusMap = { r: 'reading', c: 'completed', p: 'plan' };
    data.l.forEach(row => {
        const [name, chapNum, pageNum, stCode, optSlug] = row;
        if (!name) return;
        const key = makeMangaKey(name);
        const ex = state.library[key] || normalizeBentoEntry({ name, urlName: optSlug || '', source: 'MangaWorld' });
        ex.lastReadNum = Math.max(ex.lastReadNum || 0, Number(chapNum) || 0);
        ex.lastPage = Number(pageNum) || 1;
        ex.lastPageChap = ex.lastReadNum;
        ex.status = statusMap[stCode] || ex.status || 'reading';
        ex.isReading = ex.status === 'reading';
        state.library[key] = ex;
        cnt++;
    });
    if (data.prof) {
        const p = ensureUserProfileObj();
        if (data.prof.n) p.nickname = data.prof.n;
        if (data.prof.a) p.avatar = data.prof.a;
        if (data.prof.b) p.bio = data.prof.b;
    }
    saveState();
    renderLibrary();
    refreshProfileChallengeUi();
    showToast('Sincronizzazione Riuscita! 🎉', `${cnt} serie aggiornate istantaneamente.`);
}

// WebRTC P2P Diretto Serverless tra due browser
let rtcPeer = null;
let rtcChannel = null;

function toggleWebRtcP2pBox() {
    document.getElementById('webrtcP2pBox')?.classList.toggle('hidden');
}

function waitIceComplete(pc) {
    return new Promise(resolve => {
        if (pc.iceGatheringState === 'complete') return resolve();
        const check = () => {
            if (pc.iceGatheringState === 'complete') {
                pc.removeEventListener('icegatheringstatechange', check);
                resolve();
            }
        };
        pc.addEventListener('icegatheringstatechange', check);
        setTimeout(resolve, 2600);
    });
}

async function startWebRtcHostOffer() {
    const stEl = document.getElementById('webrtcStatusText');
    const area = document.getElementById('webrtcSignalTextarea');
    try {
        rtcPeer = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
        rtcChannel = rtcPeer.createDataChannel('komaflow_sync');
        rtcChannel.onopen = () => {
            stEl.textContent = 'Stato P2P: Connesso! Invio libreria completa...';
            rtcChannel.send(JSON.stringify({ fullLibrary: state.library, epicMoments: state.epicMoments, userProfile: state.userProfile }));
            showToast('⚡ P2P Completato!', 'Libreria inviata direttamente all’altro dispositivo!');
        };
        const offer = await rtcPeer.createOffer();
        await rtcPeer.setLocalDescription(offer);
        stEl.textContent = 'Raccolta candidati rete locale...';
        await waitIceComplete(rtcPeer);
        const token = btoa(JSON.stringify(rtcPeer.localDescription));
        area.value = token;
        try { await navigator.clipboard.writeText(token); } catch (_) {}
        stEl.textContent = 'Offerta copiata! Incollala sul Dispositivo 2 e premi "2. Ricevi Offerta".';
    } catch (_) {
        stEl.textContent = 'Errore avvio WebRTC su questo browser.';
    }
}

async function acceptWebRtcOfferAndCreateAnswer() {
    const stEl = document.getElementById('webrtcStatusText');
    const area = document.getElementById('webrtcSignalTextarea');
    try {
        const rawOffer = JSON.parse(atob((area.value || '').trim()));
        rtcPeer = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
        rtcPeer.ondatachannel = (ev) => {
            ev.channel.onmessage = (msg) => {
                const incoming = JSON.parse(msg.data);
                if (incoming.fullLibrary) {
                    Object.assign(state.library, incoming.fullLibrary);
                    if (Array.isArray(incoming.epicMoments)) state.epicMoments = incoming.epicMoments;
                    if (incoming.userProfile) state.userProfile = incoming.userProfile;
                    saveState();
                    renderLibrary();
                    stEl.textContent = '✓ Libreria P2P ricevuta e salvata!';
                    showToast('⚡ Sync P2P Ricevuto!', 'Tutti i manga, appunti e momenti sono sincronizzati!');
                }
            };
        };
        await rtcPeer.setRemoteDescription(rawOffer);
        const answer = await rtcPeer.createAnswer();
        await rtcPeer.setLocalDescription(answer);
        await waitIceComplete(rtcPeer);
        const ansToken = btoa(JSON.stringify(rtcPeer.localDescription));
        area.value = ansToken;
        try { await navigator.clipboard.writeText(ansToken); } catch (_) {}
        stEl.textContent = 'Risposta copiata! Incollala sul Dispositivo 1 e premi "3. Conferma Risposta".';
    } catch (_) {
        stEl.textContent = 'Token Offerta non valido. Incolla prima l’Offerta del Dispositivo 1.';
    }
}

async function completeWebRtcHostConnection() {
    const stEl = document.getElementById('webrtcStatusText');
    const area = document.getElementById('webrtcSignalTextarea');
    try {
        const rawAns = JSON.parse(atob((area.value || '').trim()));
        await rtcPeer.setRemoteDescription(rawAns);
        stEl.textContent = 'Connessione P2P stabilita! Trasferimento dati...';
    } catch (_) {
        stEl.textContent = 'Token Risposta non valido.';
    }
}

// --- 12.6 Fumetto Parlato & Doppiaggio Vignette Multi-Voce (`🎭 Voce` TTS AI-Lite) ---
let multiVoiceSpeaking = false;

function speakDialogueLinesMultiVoice(linesArray) {
    if (!('speechSynthesis' in window)) {
        showToast('Sintesi Vocale Assente', 'Il browser non supporta Web Speech TTS.');
        return;
    }
    window.speechSynthesis.cancel();
    if (!linesArray || !linesArray.length) return;

    const voices = window.speechSynthesis.getVoices().filter(v => v.lang.toLowerCase().startsWith('it'));
    multiVoiceSpeaking = true;
    document.getElementById('readerMultiVoiceBtn')?.classList.add('bg-amber-500', 'text-zinc-950');

    // Alterna pitch & cadenza per simulare Protagonista, Co-protagonista e Narratore/Voce profonda!
    const castProfiles = [
        { pitch: 1.14, rate: 1.05 }, // Voce energica protagonista
        { pitch: 0.80, rate: 0.96 }, // Voce profonda antagonista/senpai
        { pitch: 1.00, rate: 1.02 }  // Voce neutra narratore
    ];

    linesArray.forEach((line, idx) => {
        const clean = String(line || '').trim();
        if (!clean) return;
        const utt = new SpeechSynthesisUtterance(clean);
        utt.lang = 'it-IT';
        if (voices.length > 0) utt.voice = voices[idx % voices.length];
        const prof = clean.endsWith('!') ? castProfiles[0] : castProfiles[idx % castProfiles.length];
        utt.pitch = prof.pitch;
        utt.rate = prof.rate;
        if (idx === linesArray.length - 1) {
            utt.onend = () => {
                multiVoiceSpeaking = false;
                document.getElementById('readerMultiVoiceBtn')?.classList.remove('bg-amber-500', 'text-zinc-950');
            };
        }
        window.speechSynthesis.speak(utt);
    });
}

function speakLastTranslatedBalloon() {
    const txt = (document.getElementById('ocrTranslatedText')?.textContent || '').trim();
    if (!txt || txt.startsWith('🔍')) return;
    const sentences = (txt.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [txt]).map(s => s.trim()).filter(Boolean);
    speakDialogueLinesMultiVoice(sentences.length ? sentences : [txt]);
}

async function speakCurrentPageMultiVoice(ev) {
    if (ev) ev.stopPropagation();
    if (multiVoiceSpeaking && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        multiVoiceSpeaking = false;
        document.getElementById('readerMultiVoiceBtn')?.classList.remove('bg-amber-500', 'text-zinc-950');
        showToast('Doppiaggio Fermato ⏹', 'Audio interrotto.');
        return;
    }
    // Se la pagina ha già i balloon tradotti dall'Auto-Page ITA, leggili subito in sequenza multi-voce!
    const pg = readerState.currentPage || 1;
    const container = state.readerMode === 'webtoon'
        ? document.querySelector(`.kf-page-scan-wrap[data-wrap-pg="${pg}"]`)
        : document.getElementById('readerSingleWrap');
    let existingBoxes = container ? [...container.querySelectorAll('.kf-auto-balloon-box')] : [];
    if (!existingBoxes.length) {
        const cachedBoxes = await kfOcrCacheGet(kfTrKey(readerState.chapNum, pg));
        if (cachedBoxes && cachedBoxes.length && container) {
            cachedBoxes.forEach(d => {
                const div = document.createElement('div');
                div.className = 'kf-auto-balloon-box';
                div.style.left = d.l + '%'; div.style.top = d.t + '%';
                div.style.width = d.w + '%'; div.style.minHeight = d.mh + '%';
                div.textContent = d.txt;
                div.onclick = (e) => { e.stopPropagation(); div.remove(); };
                container.appendChild(div);
            });
            existingBoxes = [...container.querySelectorAll('.kf-auto-balloon-box')];
        } else {
            showToast('🎭 Scansione Dialoghi Pagina...', 'Rilevamento e traduzione balloon per il doppiaggio multi-voce...');
            await autoTranslateCurrentFullPage(null, true);
            existingBoxes = container ? [...container.querySelectorAll('.kf-auto-balloon-box')] : [];
        }
    }
    if (existingBoxes.length > 0) {
        const lines = existingBoxes.map(b => b.textContent.trim()).filter(Boolean);
        showToast('🎭 Doppiaggio Multi-Voce Avviato', `Lettura di ${lines.length} balloon in ordine manga!`);
        speakDialogueLinesMultiVoice(lines);
    } else {
        showToast('Nessun Balloon Rilevato', 'Usa "🈶 Balloon" trascinando sul singolo fumetto per ascoltarlo.');
    }
}

// --- 12.7 Traduzione Automatica dell'Intera Tavola con Overlay sui Balloon (`🌐 Pagina ITA`) ---
async function autoTranslateCurrentFullPage(ev, silentForTts = false) {
    if (ev) ev.stopPropagation();
    if (!readerState.pages.length) return;
    const pg = readerState.currentPage || 1;
    const wrapEl = state.readerMode === 'webtoon'
        ? document.querySelector(`.kf-page-scan-wrap[data-wrap-pg="${pg}"]`)
        : document.getElementById('readerSingleWrap');
    const imgEl = state.readerMode === 'webtoon'
        ? wrapEl?.querySelector('img')
        : document.getElementById('readerSingleImg');
    if (!wrapEl || !imgEl) return;

    // Toggle OFF se i riquadri tradotti erano già presenti su questa tavola!
    const currentOverlays = wrapEl.querySelectorAll('.kf-auto-balloon-box');
    if (currentOverlays.length > 0 && !silentForTts) {
        currentOverlays.forEach(el => el.remove());
        showToast('Overlay Traduzione Nascosto', 'Ripristinata la tavola originale pulita.');
        return;
    }

    if (!silentForTts) showToast('🌐 Traduzione Pagina Intera...', `Scansione balloon Pagina ${pg} e traduzione in Italiano...`);

    try {
        // Prepara immagine scalata ~1000px su canvas per OCR veloce con coordinate esatte
        let cleanImg = imgEl;
        try {
            const tc = document.createElement('canvas'); tc.width = 2; tc.height = 2;
            tc.getContext('2d').drawImage(imgEl, 0, 0, 2, 2);
            tc.getContext('2d').getImageData(0, 0, 1, 1);
        } catch (_) {
            const rawSrc = imgEl.getAttribute('data-raw') || imgEl.src;
            cleanImg = await new Promise((res, rej) => {
                const im = new Image(); im.crossOrigin = 'anonymous';
                im.onload = () => res(im); im.onerror = rej;
                im.src = rawSrc.startsWith('blob:') ? rawSrc : `https://wsrv.nl/?url=${encodeURIComponent(rawSrc)}&output=png&n=-1`;
            });
        }

        const maxW = 1050;
        const scale = Math.min(1, maxW / Math.max(1, cleanImg.naturalWidth));
        const cw = Math.max(200, Math.round(cleanImg.naturalWidth * scale));
        const ch = Math.max(200, Math.round(cleanImg.naturalHeight * scale));
        const cv = document.createElement('canvas');
        cv.width = cw; cv.height = ch;
        const ctx = cv.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, cw, ch);
        ctx.drawImage(cleanImg, 0, 0, cw, ch);
        const b64 = cv.toDataURL('image/jpeg', 0.84);

        const fd = new FormData();
        fd.append('apikey', state.ocrSpaceKey || 'helloworld');
        fd.append('base64Image', b64);
        fd.append('language', 'eng');
        fd.append('isOverlayRequired', 'true');
        fd.append('OCREngine', '2');

        const r = await timedFetch('https://api.ocr.space/parse/image', { method: 'POST', body: fd }, 9500);
        const j = await r.json();
        const lines = j?.ParsedResults?.[0]?.TextOverlay?.Lines || [];
        if (!lines.length) {
            if (!silentForTts) showToast('Nessun Testo Rilevato', 'Questa tavola sembra priva di dialoghi (o usa font speciali: prova 🈶 Balloon).');
            return;
        }

        // Raggruppa le righe vicine verticalmente/orizzontalmente in singoli Balloon!
        const rawBoxes = lines.map(ln => {
            const words = ln.Words || [];
            const left = Math.min(...words.map(w => w.Left));
            const top = Math.min(...words.map(w => w.Top));
            const right = Math.max(...words.map(w => w.Left + w.Width));
            const bottom = Math.max(...words.map(w => w.Top + w.Height));
            return { text: ln.LineText || '', left, top, right, bottom };
        }).filter(b => b.text.replace(/[^a-zA-Z]/g, '').length >= 2);

        const clusters = [];
        rawBoxes.forEach(box => {
            const match = clusters.find(cl => {
                const horizOverlap = Math.min(cl.right, box.right) - Math.max(cl.left, box.left) > -28;
                const vertClose = Math.abs(box.top - cl.bottom) < 36 || Math.abs(cl.top - box.bottom) < 36;
                return horizOverlap && vertClose;
            });
            if (match) {
                match.text += ' ' + box.text;
                match.left = Math.min(match.left, box.left);
                match.top = Math.min(match.top, box.top);
                match.right = Math.max(match.right, box.right);
                match.bottom = Math.max(match.bottom, box.bottom);
            } else {
                clusters.push({ ...box });
            }
        });

        // Ordina i balloon in ordine di lettura manga (dall'alto in basso, destra -> sinistra)!
        clusters.sort((a, b) => (Math.abs(a.top - b.top) > 60 ? a.top - b.top : b.left - a.left));
        const limitedClusters = clusters.slice(0, 14);
        if (!limitedClusters.length) return;

        // Traduci tutti i balloon insieme con separatore ` ||| ` in 1 sola chiamata velocissima!
        const joinedQuery = limitedClusters.map(c => {
            const t = c.text.trim();
            return t === t.toUpperCase() ? t.toLowerCase() : t;
        }).join(' \n ');

        const gUrl = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=it&dt=t&q=${encodeURIComponent(joinedQuery)}`;
        const gRes = await timedFetch(gUrl, {}, 6000);
        const gJson = await gRes.json();
        const fullTranslated = Array.isArray(gJson?.[0]) ? gJson[0].map(s => s[0]).join('') : joinedQuery;
        const splitIta = fullTranslated.split(/\n/).map(s => s.trim());

        limitedClusters.forEach((cl, idx) => {
            const itaTxt = splitIta[idx] || cl.text;
            const div = document.createElement('div');
            div.className = 'kf-auto-balloon-box';
            const padX = 0.6, padY = 0.4;
            div.style.left = `${Math.max(0, (cl.left / cw) * 100 - padX)}%`;
            div.style.top = `${Math.max(0, (cl.top / ch) * 100 - padY)}%`;
            div.style.width = `${Math.min(96, ((cl.right - cl.left) / cw) * 100 + padX * 2)}%`;
            div.style.minHeight = `${Math.min(45, ((cl.bottom - cl.top) / ch) * 100 + padY * 2)}%`;
            div.textContent = itaTxt;
            div.title = `Originale: ${cl.text} (Tocca per rimuovere)`;
            div.onclick = (e) => { e.stopPropagation(); div.remove(); };
            wrapEl.appendChild(div);
        });

        if (!silentForTts) {
            showToast('✓ Pagina Tradotta in Italiano!', `${limitedClusters.length} balloon sovrapposti (ripremi 🌐 Pagina ITA per nasconderli).`);
        }
    } catch (_) {
        if (!silentForTts) showToast('Errore Auto-Page OCR', 'Prova a tradurre il singolo fumetto con 🈶 Balloon.');
    }
}

// --- 12.8 Modalità "Binge / Maratona Infinita" (`♾️ Binge` Infinite Chapter Scroll) ---
let bingeAppendingLock = false;
let lastAppendedBingeChap = null;

function toggleInfiniteBingeMode() {
    state.infiniteBinge = !state.infiniteBinge;
    if (state.infiniteBinge && state.readerMode !== 'webtoon') {
        setReaderMode('webtoon');
    }
    saveState();
    applyOledComfortClass();
    showToast(
        state.infiniteBinge ? '♾️ Modalità Binge ATTIVA!' : '♾️ Modalità Binge Disattivata',
        state.infiniteBinge ? 'A fine capitolo il successivo si aggancerà direttamente sotto senza interruzioni!' : 'Ripristinato avanzamento manuale a fine capitolo.'
    );
}

async function maybeAppendNextBingeChapter() {
    if (!state.infiniteBinge || bingeAppendingLock || !readerState.manga) return;
    const stream = document.getElementById('readerWebtoonStream');
    if (!stream || stream.classList.contains('hidden')) return;

    // Trova l'ultimo capitolo attualmente montato nello stream
    const allWraps = stream.querySelectorAll('.kf-page-scan-wrap[data-chap]');
    const tailChap = allWraps.length
        ? parseFloat(allWraps[allWraps.length - 1].getAttribute('data-chap'))
        : readerState.chapNum;

    if (lastAppendedBingeChap === tailChap) return;
    const nextObj = getNextAvailableChapterObj(tailChap);
    if (!nextObj) return; // Fine dei capitoli reali: non agganciare nulla, il bottone "Capitoli Terminati — Esci" è già in fondo!

    bingeAppendingLock = true;
    lastAppendedBingeChap = tailChap;

    try {
        const nextNum = nextObj.chapNum;
        const wantedLang = getPreferredTargetLang();
        let vars = sortVariantsByPreference(nextObj.variants || []);
        if (!vars.some(v => v.lang === wantedLang)) {
            vars = await discoverOnDemandVariantsForChapter(readerState.manga, nextNum, () => {});
        }
        const won = await raceExtractPagesFromVariants(vars, () => {}, true);
        if (!won || !won.pages.length) return;

        // Rimuovi il vecchio footer di fine capitolo e inserisci il divisore continuo + le nuove tavole + il nuovo footer!
        const oldFooter = stream.lastElementChild;
        if (oldFooter && oldFooter.tagName === 'DIV' && !oldFooter.classList.contains('kf-page-scan-wrap')) {
            oldFooter.remove();
        }

        const divider = document.createElement('div');
        divider.className = 'w-full py-5 px-4 bg-gradient-to-r from-violet-950/80 via-zinc-900 to-emerald-950/80 border-y border-violet-500/40 text-center';
        divider.innerHTML = `<span class="text-xs font-extrabold uppercase tracking-widest text-emerald-300">♾️ Capitolo ${nextNum} • ${won.winningVariant.engineLabel} (${won.pages.length} tavole)</span>`;
        stream.appendChild(divider);

        const baseOffset = readerState.pages.length;
        won.pages.forEach((p, idx) => {
            readerState.pages.push(p);
            const wrap = document.createElement('div');
            wrap.className = 'kf-page-scan-wrap';
            wrap.setAttribute('data-wrap-pg', String(baseOffset + idx + 1));
            wrap.setAttribute('data-chap', String(nextNum));
            wrap.innerHTML = `
                <img
                    src="${p.displayUrl}"
                    data-raw="${p.rawUrl}"
                    data-fullhd="${p.fullHd || p.rawUrl}"
                    data-stage="0"
                    data-pg="${baseOffset + idx + 1}"
                    data-chap="${nextNum}"
                    referrerpolicy="no-referrer"
                    decoding="async"
                    loading="lazy"
                    crossorigin="anonymous"
                    onload="window.onScanImgLoaded(this)"
                    onerror="window.handleScanPageError(this)"
                    alt="Cap ${nextNum} Pag ${idx + 1}"
                    class="webtoon-scan-img"
                >
            `;
            stream.appendChild(wrap);
        });

        const afterNext = getNextAvailableChapterObj(nextNum);
        const newFooter = document.createElement('div');
        newFooter.className = 'w-full py-12 px-4 bg-zinc-950 border-t border-zinc-800 text-center space-y-3';
        newFooter.innerHTML = `
            <p class="text-xs font-bold text-emerald-400">✓ Capitolo ${nextNum} Completato</p>
            ${afterNext
                ? `<button onclick="stepChapter(1, event)" class="px-7 py-3.5 rounded-2xl bg-gradient-to-r from-violet-600 to-emerald-500 text-white font-extrabold text-xs sm:text-sm shadow-xl">Prossimo: Capitolo ${afterNext.chapNum} ➔</button>`
                : `<button onclick="finishAndExitReader(event)" class="px-7 py-3.5 rounded-2xl bg-emerald-500 text-zinc-950 font-extrabold text-xs sm:text-sm shadow-xl">✓ Capitoli Terminati (Sei in Pari!) — Esci dal Lettore ✕</button>`
            }
        `;
        stream.appendChild(newFooter);
        document.getElementById('readerPageSlider').max = readerState.pages.length;
        lastAppendedBingeChap = null;
    } catch (_) {
    } finally {
        bingeAppendingLock = false;
    }
}

// --- 12.9 Comparatore Qualità Scan Side-by-Side (`⚖️ Confronta Fonti`) ---
async function openSourceComparatorModal(ev) {
    if (ev) ev.stopPropagation();
    if (!readerState.manga) return;
    const modal = document.getElementById('sourceComparatorModal');
    const grid = document.getElementById('compCardsGrid');
    const cNum = readerState.chapNum || 1;
    const pgIdx = Math.max(0, (readerState.currentPage || 1) - 1);

    document.getElementById('compModalTitle').textContent = `⚖️ Confronto Qualità Fonti — ${readerState.manga.name} Cap. ${cNum} (Pag. ${pgIdx + 1})`;
    modal.classList.remove('hidden');
    grid.innerHTML = `<div class="col-span-full py-10 text-center text-xs text-zinc-300">Estrazione parallela da tutti i motori disponibili per confrontare risoluzione reale (px) e nitidezza...</div>`;

    let vars = readerState.availableVariants || [];
    if (vars.length < 2) {
        vars = await discoverOnDemandVariantsForChapter(readerState.manga, cNum, () => {});
        readerState.availableVariants = vars;
    }

    const probeResults = [];
    await Promise.allSettled(vars.slice(0, 6).map(async (v) => {
        try {
            const pgs = await extractPagesFromSourceVariant(v, () => {});
            if (pgs && pgs.length > 0) {
                const sample = pgs[Math.min(pgIdx, pgs.length - 1)];
                probeResults.push({ variant: v, sample, totalPages: pgs.length });
            }
        } catch (_) {}
    }));

    if (!probeResults.length) {
        grid.innerHTML = `<div class="col-span-full py-8 text-center text-xs text-zinc-400">Una sola fonte disponibile per questo capitolo.</div>`;
        return;
    }

    grid.innerHTML = probeResults.map((pr, idx) => {
        const isCurrent = pr.variant.uid === readerState.activeVariantUid;
        return `
            <div class="bg-oled border ${isCurrent ? 'border-emerald-400' : 'border-zinc-800'} rounded-2xl p-3 flex flex-col justify-between space-y-2.5">
                <div class="space-y-1">
                    <div class="flex items-center justify-between gap-2">
                        <span class="font-extrabold text-xs text-white truncate">${pr.variant.engineLabel}</span>
                        <span id="compResBadge-${idx}" class="px-2 py-0.5 rounded bg-violet-500/20 text-violet-300 font-mono text-[10px] font-bold">Misura px...</span>
                    </div>
                    <p class="text-[10px] text-zinc-400">${pr.totalPages} tavole totali</p>
                </div>
                <div class="aspect-[3/4] bg-zinc-950 rounded-xl overflow-hidden border border-zinc-800 flex items-center justify-center">
                    <img
                        src="${pr.sample.displayUrl}"
                        referrerpolicy="no-referrer"
                        onload="document.getElementById('compResBadge-${idx}').textContent = this.naturalWidth + '×' + this.naturalHeight + ' px'"
                        class="max-w-full max-h-full object-contain"
                    >
                </div>
                <button onclick="document.getElementById('sourceComparatorModal').classList.add('hidden'); openUniversalReaderForChapter(${cNum}, '${pr.variant.uid}')" class="w-full py-2 rounded-xl ${isCurrent ? 'bg-emerald-500 text-zinc-950' : 'bg-violet-600 hover:bg-violet-500 text-white'} font-extrabold text-xs transition">
                    ${isCurrent ? '✓ Fonte Attuale' : '⚡ Passa a Questa Fonte'}
                </button>
            </div>
        `;
    }).join('');
}

// --- 12.10 Mappa Saghe / Story Arc Tracker (`🗺️`) & Ricerca Capitolo da Scena (`🔎`) ---
const STORY_ARCS_DATABASE = {
    "one piece": [
        ["Mare Orientale (East Blue)", 1, 100], ["Alabasta", 101, 217], ["Isola nel Cielo (Skypiea)", 218, 302],
        ["Water Seven & Enies Lobby", 303, 441], ["Thriller Bark", 442, 489], ["Sabaody, Impel Down & Marineford", 490, 597],
        ["Isola degli Uomini-Pesce", 598, 653], ["Punk Hazard & Dressrosa", 654, 801], ["Zou & Whole Cake Island", 802, 908],
        ["Paese di Wano (Atto 1-3)", 909, 1057], ["Isola di Egghead", 1058, 1125], ["Elbaph (Saga Finale)", 1126, 1300]
    ],
    "jujutsu kaisen": [
        ["Introduzione & Uttero Maledetto", 1, 18], ["Vs Mahito & Scambio Kyoto", 19, 64], ["Inventario Nascosto (Gojo Past)", 65, 79],
        ["Incidente di Shibuya", 80, 136], ["Sterminio & Preparazione", 137, 159], ["Culling Game (Gioco di Sterminio)", 160, 221],
        ["Battaglia di Shinjuku (Gojo/Sukuna)", 222, 272]
    ],
    "chainsaw man": [
        ["Batdevil & Eternity", 1, 21], ["Katana Man", 22, 39], ["Bomb Girl (Reze)", 40, 52],
        ["Assassini Internazionali", 53, 70], ["Gun Devil & Control Devil (Fine Parte 1)", 71, 97],
        ["Parte 2: Accademia & War Devil (Asa/Yoru)", 98, 155], ["Chainsaw Man Church & Aging Devil", 156, 260]
    ],
    "naruto": [
        ["Paese delle Onde & Esami Chunin", 1, 114], ["Attacco a Konoha & Ricerca di Tsunade", 115, 171],
        ["Recupero di Sasuke", 172, 244], ["Salvataggio del Kazekage & Sai", 245, 310], ["Hidan, Kakuzu & Caccia a Itachi", 311, 402],
        ["Assalto di Pain", 403, 453], ["Summit dei 5 Kage", 454, 514], ["Quarta Grande Guerra Ninja & Kaguya", 515, 700]
    ],
    "bleach": [
        ["Sostituto Shinigami", 1, 70], ["Soul Society (Salvataggio Rukia)", 71, 183], ["Arrancar & Hueco Mundo", 184, 315],
        ["Fake Karakura & Sconfitta di Aizen", 316, 423], ["Agente Perduto (Fullbring)", 424, 479], ["Guerra Millenaria (TYBW)", 480, 686.5]
    ],
    "dragon ball super": [
        ["Battle of Gods & Universo 6", 1, 13], ["Goku Black & Zamasu", 14, 26], ["Torneo del Potere", 27, 42],
        ["Prigioniero della Pattuglia Galattica (Moro)", 43, 67], ["Sopravvissuto Granolah", 68, 87], ["Super Hero (Gohan Beast)", 88, 104]
    ],
    "berserk": [
        ["Guerriero Nero", 1, 8], ["Età dell'Oro & Eclissi", 9, 94], ["Condanna (Lost Children & Torre)", 95, 176],
        ["Falco del Millennio", 177, 307], ["Fantasia & Elfhelm", 308, 400]
    ],
    "shingeki no kyojin": [
        ["Caduta di Shiganshina & Trost", 1, 34], ["Gigante Femmina & Scontro dei Giganti", 35, 50],
        ["Insurrezione Reale", 51, 70], ["Ritorno a Shiganshina", 71, 90], ["Marley", 91, 106], ["Guerra per Paradis & Rumbling", 107, 139.5]
    ],
    "solo leveling": [
        ["Risveglio & Dungeon Doppio", 1, 27], ["Cambio Classe (Necromante)", 28, 45], ["Portale Rosso & Castello Demoniaco", 46, 89],
        ["Isola di Jeju (Formiche)", 90, 110], [" ritorno al Tempio & Guerra dei Monarchi", 111, 179], ["Storie Secondarie / Epilogo", 180, 200]
    ]
};

function toggleStoryArcMapPanel() {
    document.getElementById('detStoryArcsStrip')?.classList.toggle('hidden');
}

function renderStoryArcTracker(mangaObj) {
    const strip = document.getElementById('detStoryArcsStrip');
    const badge = document.getElementById('detCurrentArcBadge');
    if (!strip || !mangaObj) return;

    const low = mangaObj.name.toLowerCase().replace(/卍/g, ' ').trim();
    let arcs = STORY_ARCS_DATABASE[low];

    // Se non è nel DB saghe classiche, genera automaticamente Blocchi Volume (ogni ~25 capitoli) così ogni serie ha una timeline navigabile!
    const maxC = Math.max(mangaObj.latestNum || 0, mangaObj.lastReadNum || 0);
    if (!arcs) {
        if (maxC >= 30) {
            arcs = [];
            const step = maxC > 300 ? 50 : 25;
            for (let s = 1, v = 1; s <= maxC; s += step, v++) {
                arcs.push([`Blocco / Parte ${v}`, s, Math.min(maxC, s + step - 1)]);
            }
        } else {
            if (badge) badge.textContent = 'Serie Breve';
            strip.innerHTML = `<span class="text-xs text-zinc-400">Serie compatta (${maxC || '?'} cap.) — Tutti i capitoli sono elencati qui sotto.</span>`;
            return;
        }
    }

    const curRead = mangaObj.lastReadNum || 0;
    let activeArcName = arcs[0][0];

    strip.innerHTML = arcs.map(([arcTitle, cStart, cEnd]) => {
        const isCurrent = curRead >= cStart && curRead <= cEnd;
        const isDone = curRead > cEnd;
        if (isCurrent) activeArcName = arcTitle;
        const arcLen = Math.max(1, cEnd - cStart + 1);
        const arcPct = isDone ? 100 : (isCurrent ? Math.round(((curRead - cStart + 1) / arcLen) * 100) : 0);

        return `
            <div onclick="openUniversalReaderForChapter(${cStart})" class="min-w-[175px] max-w-[195px] p-2.5 rounded-xl border cursor-pointer shrink-0 transition ${isCurrent ? 'bg-emerald-950/50 border-emerald-400 shadow' : (isDone ? 'bg-oled/60 border-zinc-800 opacity-75' : 'bg-oled border-zinc-800 hover:border-violet-500')}">
                <div class="flex items-center justify-between text-[10px] font-extrabold">
                    <span class="${isCurrent ? 'text-emerald-300' : (isDone ? 'text-zinc-400' : 'text-violet-300')}">${isCurrent ? '📍 SEI QUI' : (isDone ? '✓ LETTA' : 'SAGA')}</span>
                    <span class="font-mono text-zinc-400">Cap. ${cStart}–${cEnd}</span>
                </div>
                <p class="text-xs font-bold text-white truncate mt-1" title="${arcTitle}">${arcTitle}</p>
                <div class="w-full h-1 bg-zinc-800 rounded-full overflow-hidden mt-2">
                    <div class="h-full ${isCurrent ? 'bg-emerald-400' : 'bg-violet-500'}" style="width:${arcPct}%"></div>
                </div>
            </div>
        `;
    }).join('');

    if (badge) badge.textContent = curRead > 0 ? `Saga: ${activeArcName}` : `${arcs.length} Saghe`;
}

// Ricerca Capitolo dal Ricordo di una Scena o Citazione (`🔎`)
async function searchChapterBySceneMemory() {
    if (!activeDetailManga) return;
    const q = (document.getElementById('detSceneQueryInput')?.value || '').trim();
    const resBox = document.getElementById('detSceneResultsList');
    if (!q || !resBox) return;

    resBox.innerHTML = `<div class="text-xs text-zinc-400 py-2">🔎 Ricerca scena "${q}" nei titoli capitoli e nelle Wiki di ${activeDetailManga.name}...</div>`;
    const hits = [];
    const seenNums = new Set();
    const qLow = q.toLowerCase();

    // 1. Cerca nei titoli capitoli già caricati (es. MangaDex ha spesso i titoli completi tipo "Capitolo 1044 — Guerriero della Liberazione")
    unifiedChaptersList.forEach(ch => {
        if (ch.title.toLowerCase().includes(qLow) && !seenNums.has(ch.chapNum)) {
            seenNums.add(ch.chapNum);
            hits.push({ chapNum: ch.chapNum, reason: ch.title });
        }
    });

    // 2. Interroga in parallelo Wikipedia / Fandom MediaWiki API & DuckDuckGo HTML per trovare "Chapter X" associato alla scena!
    const wikiDomains = {
        "one piece": "onepiece.fandom.com",
        "jujutsu kaisen": "jujutsu-kaisen.fandom.com",
        "naruto": "naruto.fandom.com",
        "bleach": "bleach.fandom.com",
        "chainsaw man": "chainsaw-man.fandom.com",
        "dragon ball super": "dragonball.fandom.com",
        "boku no hero academia": "myheroacademia.fandom.com",
        "shingeki no kyojin": "attackontitan.fandom.com",
        "berserk": "berserk.fandom.com",
        "solo leveling": "solo-leveling.fandom.com"
    };
    const mLow = activeDetailManga.name.toLowerCase().replace(/卍/g, ' ').trim();
    const fandomHost = wikiDomains[mLow];

    await Promise.allSettled([
        (async () => {
            if (!fandomHost) return;
            const apiUrl = `https://${fandomHost}/api.php?action=query&list=search&srsearch=${encodeURIComponent(q + ' Chapter')}&format=json&origin=*`;
            const j = await fetchJsonUniversal(apiUrl, 5500);
            (j?.query?.search || []).forEach(s => {
                const combined = `${s.title} ${(s.snippet || '').replace(/<[^>]+>/g, ' ')}`;
                const m = combined.match(/Chapter\s*(\d+(?:\.\d+)?)/i);
                if (m) {
                    const num = parseFloat(m[1]);
                    if (!isNaN(num) && !seenNums.has(num)) {
                        seenNums.add(num);
                        hits.push({ chapNum: num, reason: `${s.title}: ${combined.slice(0, 95)}...` });
                    }
                }
            });
        })(),
        (async () => {
            const searchQ = `${activeDetailManga.name} manga chapter "${q}"`;
            const raw = await scrapePageRace(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(searchQ)}`, false);
            const rx = /(?:Chapter|Capitolo|Ch\.?)\s*(\d{1,4}(?:\.\d)?)\b([^\n\r<]{0,90})/gi;
            let m;
            while ((m = rx.exec(raw)) !== null && hits.length < 8) {
                const num = parseFloat(m[1]);
                if (num > 0 && num <= (activeDetailManga.latestNum || 2000) + 20 && !seenNums.has(num)) {
                    seenNums.add(num);
                    hits.push({ chapNum: num, reason: `Trovato riferimento: Cap. ${num} ${m[2].trim()}` });
                }
            }
        })()
    ]);

    if (!hits.length) {
        resBox.innerHTML = `<div class="text-xs text-amber-300 py-2">Nessun capitolo esatto trovato per "${q}". Prova con parole chiave in inglese (es. "Gear 5", "Eclipse", "Shibuya").</div>`;
        return;
    }

    resBox.innerHTML = hits.slice(0, 6).map(h => `
        <div onclick="openUniversalReaderForChapter(${h.chapNum})" class="flex items-center justify-between gap-2 bg-oled border border-zinc-800 hover:border-sky-400 rounded-xl px-3 py-2 cursor-pointer transition">
            <div class="min-w-0">
                <span class="text-xs font-extrabold text-sky-300">Capitolo ${h.chapNum}</span>
                <p class="text-[11px] text-zinc-300 truncate">${h.reason}</p>
            </div>
            <span class="px-2.5 py-1 rounded-lg bg-sky-500 text-zinc-950 text-[10px] font-extrabold shrink-0">Apri ▶</span>
        </div>
    `).join('');
}


// =========================================================================
// 12.8 TRADUZIONE DELL'INTERO CAPITOLO (🌐 Capitolo ITA)
// Traduce TUTTE le tavole del capitolo in background (partendo dalla pagina corrente),
// con overlay applicati man mano e ricordati finché resti nel capitolo. Passa da solo al capitolo successivo.
// =========================================================================
const kfTrCache = new Map();   // "mangaKey#cap|pagina" -> [{l,t,w,mh,txt,orig}] in percentuali
// Database IndexedDB Persistente per i Balloon Tradotti (v13.0): conserva tutte le traduzioni anche se chiudi l'app (0ms al ritorno e zero consumo quota API!)
const KF_OCR_IDB_NAME = 'komaflow_ocr_cache_v1';
const KF_OCR_IDB_STORE = 'pages';
let kfOcrDbPromise = null;

function openOcrCacheIdb() {
    if (kfOcrDbPromise) return kfOcrDbPromise;
    kfOcrDbPromise = new Promise((resolve, reject) => {
        if (!window.indexedDB) return reject(new Error('no idb'));
        const req = indexedDB.open(KF_OCR_IDB_NAME, 1);
        req.onupgradeneeded = (e) => {
            const db = e.target.result;
            if (!db.objectStoreNames.contains(KF_OCR_IDB_STORE)) {
                db.createObjectStore(KF_OCR_IDB_STORE, { keyPath: 'k' });
            }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => { kfOcrDbPromise = null; reject(req.error); };
    });
    return kfOcrDbPromise;
}

async function kfOcrCacheGet(key) {
    if (kfTrCache.has(key)) return kfTrCache.get(key);
    try {
        const db = await openOcrCacheIdb();
        const rec = await new Promise((res) => {
            const tx = db.transaction(KF_OCR_IDB_STORE, 'readonly');
            const rq = tx.objectStore(KF_OCR_IDB_STORE).get(key);
            rq.onsuccess = () => res(rq.result);
            rq.onerror = () => res(null);
        });
        if (rec && Array.isArray(rec.boxes)) {
            kfTrCache.set(key, rec.boxes);
            return rec.boxes;
        }
    } catch (_) {}
    return null;
}

async function kfOcrCacheSave(key, boxes) {
    kfTrCache.set(key, boxes);
    try {
        const db = await openOcrCacheIdb();
        await new Promise((res) => {
            const tx = db.transaction(KF_OCR_IDB_STORE, 'readwrite');
            tx.objectStore(KF_OCR_IDB_STORE).put({ k: key, boxes, ts: Date.now() });
            tx.oncomplete = () => res();
            tx.onerror = () => res();
        });
    } catch (_) {}
}

async function kfOcrPreloadChapterFromIdb(chap, totalPages) {
    let restored = 0;
    try {
        const db = await openOcrCacheIdb();
        await new Promise((res) => {
            const tx = db.transaction(KF_OCR_IDB_STORE, 'readonly');
            const st = tx.objectStore(KF_OCR_IDB_STORE);
            let pending = totalPages;
            if (pending <= 0) return res();
            for (let p = 1; p <= totalPages; p++) {
                const k = kfTrKey(chap, p);
                if (kfTrCache.has(k)) {
                    restored++;
                    if (--pending === 0) res();
                    continue;
                }
                const rq = st.get(k);
                rq.onsuccess = () => {
                    if (rq.result && Array.isArray(rq.result.boxes)) {
                        kfTrCache.set(k, rq.result.boxes);
                        restored++;
                    }
                    if (--pending === 0) res();
                };
                rq.onerror = () => { if (--pending === 0) res(); };
            }
        });
    } catch (_) {}
    return restored;
}

async function clearPersistentOcrCache() {
    kfTrCache.clear();
    try {
        const db = await openOcrCacheIdb();
        await new Promise((res) => {
            const tx = db.transaction(KF_OCR_IDB_STORE, 'readwrite');
            tx.objectStore(KF_OCR_IDB_STORE).clear();
            tx.oncomplete = () => res();
            tx.onerror = () => res();
        });
    } catch (_) {}
    showToast('Cache Traduzioni Svuotata', 'Tutte le traduzioni OCR salvate sono state rimosse.');
}

let kfTrActive = false;
let kfTrRunId = 0;
let kfTrRunKey = '';
let kfTrTimer = null;
let kfTrRunning = false;

function kfTrKey(chap, pg) { return `${readerState.manga?.key || ''}#${chap}|${pg}`; }
function kfTrSleep(ms) { return new Promise(r => setTimeout(r, ms)); }

function kfTrSetBtn(txt, active) {
    const b = document.getElementById('readerFullPageTransBtn');
    if (!b) return;
    b.textContent = txt;
    b.classList.toggle('bg-sky-900/50', Boolean(active));
}

async function kfTrLoadImage(pageObj) {
    const load = (src) => new Promise((res, rej) => {
        const im = new Image();
        im.crossOrigin = 'anonymous';
        im.referrerPolicy = 'no-referrer';
        im.onload = () => res(im);
        im.onerror = () => rej(new Error('img'));
        im.src = src;
    });
    const canDraw = (im) => {
        try {
            const tc = document.createElement('canvas'); tc.width = 2; tc.height = 2;
            const x = tc.getContext('2d'); x.drawImage(im, 0, 0, 2, 2); x.getImageData(0, 0, 1, 1);
            return true;
        } catch (_) { return false; }
    };
    const primary = pageObj.displayUrl || pageObj.rawUrl;
    try {
        const im = await load(primary);
        if (canDraw(im)) return im;
    } catch (_) {}
    const raw = pageObj.rawUrl || pageObj.fullHd || primary;
    return await load(raw.startsWith('blob:') ? raw : `https://wsrv.nl/?url=${encodeURIComponent(raw)}&output=jpg&q=90&n=-1`);
}

async function kfTrTranslatePage(pageObj) {
    const img = await kfTrLoadImage(pageObj);
    const maxW = 1050;
    const scale = Math.min(1, maxW / Math.max(1, img.naturalWidth));
    const cw = Math.max(200, Math.round(img.naturalWidth * scale));
    const ch = Math.max(200, Math.round(img.naturalHeight * scale));
    const cv = document.createElement('canvas');
    cv.width = cw; cv.height = ch;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, cw, ch);
    ctx.drawImage(img, 0, 0, cw, ch);
    const b64 = cv.toDataURL('image/jpeg', 0.84);

    let lines = null;
    for (let attempt = 0; attempt < 3 && lines === null; attempt++) {
        const fd = new FormData();
        fd.append('apikey', state.ocrSpaceKey || 'helloworld');
        fd.append('base64Image', b64);
        fd.append('language', 'eng');
        fd.append('isOverlayRequired', 'true');
        fd.append('OCREngine', '2');
        try {
            const r = await timedFetch('https://api.ocr.space/parse/image', { method: 'POST', body: fd }, 20000);
            if (r.status === 429 || r.status === 403) throw Object.assign(new Error('ocr-limit'), { limit: true });
            const j = await r.json();
            const msg = [].concat(j?.ErrorMessage || []).join(' ');
            if (j?.IsErroredOnProcessing) {
                if (/limit|quota|rate/i.test(msg)) throw Object.assign(new Error('ocr-limit'), { limit: true });
                throw new Error('ocr ' + msg);
            }
            lines = j?.ParsedResults?.[0]?.TextOverlay?.Lines || [];
        } catch (e) {
            if (e.limit) throw e;
            await kfTrSleep(1200 * (attempt + 1));
        }
    }
    if (lines === null) throw new Error('ocr-fail');
    if (!lines.length) return [];

    const rawBoxes = lines.map(ln => {
        const words = ln.Words || [];
        if (!words.length) return null;
        return {
            text: ln.LineText || '',
            left: Math.min(...words.map(w => w.Left)), top: Math.min(...words.map(w => w.Top)),
            right: Math.max(...words.map(w => w.Left + w.Width)), bottom: Math.max(...words.map(w => w.Top + w.Height))
        };
    }).filter(b => b && b.text.replace(/[^a-zA-Z]/g, '').length >= 2);

    const clusters = [];
    rawBoxes.forEach(box => {
        const match = clusters.find(cl => {
            const horiz = Math.min(cl.right, box.right) - Math.max(cl.left, box.left) > -28;
            const vert = Math.abs(box.top - cl.bottom) < 36 || Math.abs(cl.top - box.bottom) < 36;
            return horiz && vert;
        });
        if (match) {
            match.text += ' ' + box.text;
            match.left = Math.min(match.left, box.left); match.top = Math.min(match.top, box.top);
            match.right = Math.max(match.right, box.right); match.bottom = Math.max(match.bottom, box.bottom);
        } else clusters.push({ ...box });
    });
    clusters.sort((a, b) => (Math.abs(a.top - b.top) > 60 ? a.top - b.top : b.left - a.left));
    const lim = clusters.slice(0, 16);
    if (!lim.length) return [];

    const joined = lim.map(c2 => { const t = c2.text.trim(); return t === t.toUpperCase() ? t.toLowerCase() : t; }).join(' \n ');
    let split = [];
    try {
        const gRes = await timedFetch(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=it&dt=t&q=${encodeURIComponent(joined)}`, {}, 9000);
        const gJson = await gRes.json();
        const full = Array.isArray(gJson?.[0]) ? gJson[0].map(s => s[0]).join('') : joined;
        split = full.split(/\n/).map(s => s.trim());
    } catch (_) { split = []; }

    const padX = 0.6, padY = 0.4;
    return lim.map((cl, idx) => ({
        l: Math.max(0, (cl.left / cw) * 100 - padX),
        t: Math.max(0, (cl.top / ch) * 100 - padY),
        w: Math.min(96, ((cl.right - cl.left) / cw) * 100 + padX * 2),
        mh: Math.min(45, ((cl.bottom - cl.top) / ch) * 100 + padY * 2),
        txt: split[idx] || cl.text,
        orig: cl.text
    }));
}

function kfTrApplyVisible() {
    if (!kfTrActive) return;
    const webtoon = state.readerMode === 'webtoon';
    const wraps = webtoon
        ? [...document.querySelectorAll('.kf-page-scan-wrap[data-wrap-pg]')]
        : [document.getElementById('readerSingleWrap')].filter(Boolean);
    wraps.forEach(w => {
        const pg = webtoon ? Number(w.dataset.wrapPg) : (readerState.currentPage || 1);
        const chap = (webtoon && w.dataset.chap) ? w.dataset.chap : readerState.chapNum;
        const key = kfTrKey(chap, pg);
        if (w.dataset.kfTr === key) return;
        if (w.dataset.kfTr) { w.querySelectorAll('.kf-auto-balloon-box').forEach(el => el.remove()); delete w.dataset.kfTr; }
        const data = kfTrCache.get(key);
        if (!data) return;
        data.forEach(d => {
            const div = document.createElement('div');
            div.className = 'kf-auto-balloon-box';
            div.style.left = d.l + '%'; div.style.top = d.t + '%';
            div.style.width = d.w + '%'; div.style.minHeight = d.mh + '%';
            div.textContent = d.txt;
            div.title = 'Originale: ' + d.orig + ' (tocca per nascondere)';
            div.onclick = (ev) => { ev.stopPropagation(); div.remove(); };
            w.appendChild(div);
        });
        w.dataset.kfTr = key;
    });
}

async function kfTrRunChapter() {
    if (kfTrRunning || !kfTrActive) return;
    const pages = readerState.pages || [];
    if (!pages.length) return;
    kfTrRunning = true;
    const runId = ++kfTrRunId;
    const chap = readerState.chapNum;
    kfTrRunKey = kfTrKey(chap, 0);
    const n = pages.length;
    const start = Math.min(Math.max(1, readerState.currentPage || 1), n);
    const order = [];
    for (let i = 0; i < n; i++) order.push(((start - 1 + i) % n) + 1);
    let next = 0, done = 0, failed = 0, limitHit = false;
    const stillValid = () => kfTrActive && runId === kfTrRunId;

    const donePages = new Set();
    const pickNextPage = () => {
        const cur = Math.min(Math.max(1, readerState.currentPage || 1), n);
        for (const cand of [cur, cur + 1, ...order]) {
            if (cand >= 1 && cand <= n && !donePages.has(cand)) {
                donePages.add(cand);
                return cand;
            }
        }
        return undefined;
    };
    const worker = async () => {
        while (stillValid() && !limitHit) {
            const pg = pickNextPage();
            if (pg === undefined) return;
            const key = kfTrKey(chap, pg);
            if (!kfTrCache.has(key)) {
                const fromDisk = await kfOcrCacheGet(key);
                if (!fromDisk) {
                    try {
                        const boxes = await kfTrTranslatePage(pages[pg - 1]);
                        await kfOcrCacheSave(key, boxes);
                    } catch (e) {
                        kfLog('translate-p' + pg, e);
                        if (e && e.limit) { limitHit = true; return; }
                        failed++;
                        kfTrCache.set(key, []);
                    }
                }
            }
            done++;
            if (stillValid()) { kfTrSetBtn(`🌐 ${done}/${n}`, true); kfTrApplyVisible(); }
            await kfTrSleep(350);
        }
    };
    // Pre-carica a 0ms tutte le tavole di questo capitolo già tradotte in precedenza da IndexedDB!
    const cachedHits = await kfOcrPreloadChapterFromIdb(chap, n);
    if (cachedHits > 0 && stillValid()) {
        kfTrApplyVisible();
    }
    kfTrSetBtn(`🌐 ${cachedHits}/${n}`, true);
    await Promise.all([worker(), worker()]);
    kfTrRunning = false;
    if (!stillValid()) return;
    kfTrApplyVisible();
    if (limitHit) {
        kfTrSetBtn('🌐 Limite OCR', true);
        showToast('Limite gratuito OCR raggiunto', `Tradotte ${done}/${n} tavole. Inserisci una chiave gratuita personale di ocr.space in App/JSON per continuare senza limiti.`);
    } else {
        kfTrSetBtn('🌐 Capitolo ITA ✓', true);
        showToast('✓ Capitolo tradotto in italiano', failed ? `${n - failed}/${n} tavole tradotte (${failed} senza testo leggibile). Tocca un riquadro per nasconderlo.` : `Tutte le ${n} tavole sono pronte. Tocca un riquadro per nasconderlo.`);
    }
}

function kfTrTick() {
    if (!kfTrActive) return;
    if (!readerState.pages || !readerState.pages.length) return;
    kfTrApplyVisible();
    // cambio capitolo mentre la traduzione è attiva: riparte da sola sul nuovo capitolo
    if (!kfTrRunning && kfTrRunKey !== kfTrKey(readerState.chapNum, 0)) kfTrRunChapter();
}

function toggleChapterTranslation(ev) {
    if (ev) ev.stopPropagation();
    if (kfTrActive) {
        kfTrActive = false; kfTrRunId++; kfTrRunning = false;
        clearInterval(kfTrTimer); kfTrTimer = null;
        document.querySelectorAll('.kf-auto-balloon-box').forEach(el => el.remove());
        document.querySelectorAll('[data-kf-tr]').forEach(el => { delete el.dataset.kfTr; });
        kfTrSetBtn('🌐 Capitolo ITA', false);
        showToast('Traduzione disattivata', 'Tavole originali ripristinate.');
        return;
    }
    if (!readerState.pages || !readerState.pages.length) return;
    const v = (readerState.availableVariants || []).find(x => x.uid === readerState.activeVariantUid);
    if (v && v.lang === 'it') {
        showToast('Già in italiano', 'Questo capitolo è già in italiano: la traduzione serve per le fonti inglesi.');
        return;
    }
    kfTrActive = true;
    showToast('🌐 Traduzione dell’intero capitolo', 'Parto dalla pagina corrente: i riquadri compaiono man mano su tutte le tavole.');
    kfTrTimer = setInterval(kfTrTick, 700);
    kfTrRunChapter();
}
