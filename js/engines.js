/* KomaFlow v12.2 Modular — js/engines.js (6 Famiglie di Estrattori Indipendenti con Isolamento Slug) */
// =========================================================================
// 6. UNIVERSAL MULTI-ENGINE SCAN PIPELINE (TUTTI E 4 I MOTORI IN PRODUZIONE!)
// =========================================================================

function getCachedSlugObj(mangaObj) {
    if (!state.resolvedSlugs[mangaObj.key]) state.resolvedSlugs[mangaObj.key] = {};
    return state.resolvedSlugs[mangaObj.key];
}

// ---------------- ENGINE A: MANGADEX UNIVERSAL RESOLVER ----------------
// Include TUTTI i contentRating (safe/suggestive/erotica/pornographic) + paginazione parallela offset 0 & 500!
async function resolveMangaDexUuid(mangaObj) {
    const cache = getCachedSlugObj(mangaObj);
    let uuid = mangaObj.mdUuid || cache.mdUuid || lookupVerifiedMdUuid(mangaObj.name);
    if (uuid) {
        cache.mdUuid = uuid;
        mangaObj.mdUuid = uuid;
        return uuid;
    }

    const variants = getSearchVariants(mangaObj.name);
    for (const qTitle of variants) {
        try {
            const url = `https://api.mangadex.org/manga?title=${encodeURIComponent(qTitle)}&limit=6&order[followedCount]=desc&${ALL_MD_RATINGS}`;
            const j = await fetchJsonUniversal(url, 5500);
            if (j?.data?.length) {
                const targetLow = qTitle.toLowerCase();
                const exact = j.data.find(m => {
                    const allT = [
                        ...Object.values(m.attributes?.title || {}),
                        ...(m.attributes?.altTitles || []).flatMap(o => Object.values(o))
                    ].map(s => String(s).toLowerCase());
                    return allT.some(t => t === targetLow || t.includes(targetLow) || targetLow.includes(t));
                }) || j.data[0];

                uuid = exact.id;
                cache.mdUuid = uuid;
                mangaObj.mdUuid = uuid;
                return uuid;
            }
        } catch (_) {}
    }
    return null;
}

// ---------------- ENGINE A: MANGADEX v5 (FEED DEDICATO ITA + /aggregate COMPLETO IT/EN CON FALLBACK OTHERS) ----------------
async function runEngineAMangaDex(mangaObj) {
    if (state.disabledSources['mangadex']) return [];
    const uuid = await resolveMangaDexUuid(mangaObj);
    if (!uuid) return [];

    const itFeed = `https://api.mangadex.org/manga/${uuid}/feed?limit=100&translatedLanguage[]=it&includeEmptyPages=0&includeExternalUrl=0&${ALL_MD_RATINGS}`;
    const baseFeed = `https://api.mangadex.org/manga/${uuid}/feed?limit=100&translatedLanguage[]=it&translatedLanguage[]=en&includeEmptyPages=0&includeExternalUrl=0&${ALL_MD_RATINGS}`;
    const [pIt0, pItAsc, p0, p1, aggIt, aggEn] = await Promise.allSettled([
        fetchJsonUniversal(`${itFeed}&offset=0&order[chapter]=desc`, 6500),
        fetchJsonUniversal(`${itFeed}&offset=0&order[chapter]=asc`, 6500),
        fetchJsonUniversal(`${baseFeed}&offset=0&order[chapter]=desc`, 6500),
        fetchJsonUniversal(`${baseFeed}&offset=100&order[chapter]=desc`, 6500),
        fetchJsonUniversal(`https://api.mangadex.org/manga/${uuid}/aggregate?translatedLanguage[]=it`, 6000),
        fetchJsonUniversal(`https://api.mangadex.org/manga/${uuid}/aggregate?translatedLanguage[]=en`, 6000)
    ]);

    const seenIds = new Set();
    const out = [];

    [pIt0, pItAsc, p0, p1].forEach(res => {
        if (res.status !== 'fulfilled') return;
        (res.value?.data || []).forEach(ch => {
            const a = ch?.attributes || {};
            if (!ch?.id || seenIds.has(ch.id) || Number(a.pages) <= 0 || a.externalUrl) return;
            const chapNum = parseFloat(a.chapter || '1');
            if (isNaN(chapNum)) return;
            seenIds.add(ch.id);
            const lang = a.translatedLanguage || 'en';
            out.push({
                uid: `md_${ch.id}`,
                chapNum,
                title: `Capitolo ${a.chapter || chapNum}${a.title ? ' — ' + a.title : ''}`,
                lang,
                engine: 'mangadex',
                engineLabel: lang === 'it' ? '🇮🇹 MangaDex ITA' : '🇬🇧 MangaDex ENG',
                pagesCount: Number(a.pages),
                mdChapterId: ch.id
            });
        });
    });

    const ingestAggregate = (aggData, lang) => {
        Object.values(aggData?.volumes || {}).forEach(vol => {
            Object.values(vol?.chapters || {}).forEach(chObj => {
                const cNum = parseFloat(chObj.chapter);
                const chId = chObj.id;
                const others = Array.isArray(chObj.others) ? chObj.others : [];
                if (!chId || isNaN(cNum) || seenIds.has(chId)) return;
                seenIds.add(chId);
                others.forEach(oid => seenIds.add(oid));
                out.push({
                    uid: `md_${chId}`,
                    chapNum: cNum,
                    title: `Capitolo ${chObj.chapter}`,
                    lang,
                    engine: 'mangadex',
                    engineLabel: lang === 'it' ? '🇮🇹 MangaDex ITA' : '🇬🇧 MangaDex ENG',
                    mdChapterId: chId,
                    otherMdIds: others
                });
            });
        });
    };
    if (aggIt.status === 'fulfilled') ingestAggregate(aggIt.value, 'it');
    if (aggEn.status === 'fulfilled') ingestAggregate(aggEn.value, 'en');

    return out;
}

async function queryMangaDexExactChapter(mangaObj, chapNum) {
    const uuid = await resolveMangaDexUuid(mangaObj);
    if (!uuid) return [];
    const chStr = encodeURIComponent(String(chapNum));
    const url = `https://api.mangadex.org/manga/${uuid}/feed?chapter=${chStr}&limit=20&translatedLanguage[]=it&translatedLanguage[]=en&includeEmptyPages=0&${ALL_MD_RATINGS}`;
    const j = await fetchJsonUniversal(url, 5500);
    const valid = (j?.data || []).filter(ch => Number(ch.attributes?.pages) > 0 && !ch.attributes?.externalUrl);
    valid.sort((a, b) => {
        const la = a.attributes?.translatedLanguage;
        const lb = b.attributes?.translatedLanguage;
        if (state.langMode === 'en') return (lb === 'en' ? 1 : 0) - (la === 'en' ? 1 : 0);
        return (lb === 'it' ? 1 : 0) - (la === 'it' ? 1 : 0);
    });
    return valid.map(ch => ({
        uid: `md_${ch.id}`,
        chapNum: Number(chapNum),
        lang: ch.attributes?.translatedLanguage || 'en',
        engine: 'mangadex',
        engineLabel: ch.attributes?.translatedLanguage === 'it' ? '🇮🇹 MangaDex ITA' : '🇬🇧 MangaDex ENG',
        mdChapterId: ch.id
    }));
}

// ---------------- ENGINE B: MANGAWORLD ITA (.mx/.ac) & MANGAWORLDADULT (.org/.me/.nz) v12.8.3 ----------------
function cleanMwChapterReadUrl(rawUrl, fallbackHost) {
    if (!rawUrl) return '';
    let u = String(rawUrl).trim().replace(/^['"(]+|['")]+$/g, '');
    if (u.startsWith('/')) u = `${fallbackHost}${u}`;
    u = healMangaWorldUrl(u, true)
        .replace(/#.*$/, '')
        .replace(/\?.*$/, '')
        .replace(/\/+$/, '')
        .replace(/(\/read\/[a-zA-Z0-9]+)\/\d+$/i, '$1')
        .replace(/\/+$/, '');
    return u;
}

async function resolveMangaWorldPageUrl(mangaObj, forceLiveSearch = false) {
    const cache = getCachedSlugObj(mangaObj);
    const isAdult = Boolean(mangaObj.is18 || mangaObj.source === 'MangaWorldAdult');
    const defaultHost = isAdult ? 'https://www.mangaworldadult.org' : (state.activeDomain || 'https://www.mangaworld.mx');

    if (!forceLiveSearch) {
        if (cache.mwPageUrl) {
            return healMangaWorldUrl(cache.mwPageUrl, true);
        }
        if (mangaObj.mangaPageUrl && mangaObj.mangaPageUrl.includes('mangaworld')) {
            cache.mwPageUrl = healMangaWorldUrl(mangaObj.mangaPageUrl, isAdult);
            return cache.mwPageUrl;
        }
        if (mangaObj.urlName && /^\d+\//.test(mangaObj.urlName)) {
            cache.mwPageUrl = `${defaultHost}/manga/${mangaObj.urlName.replace(/^\//, '')}`;
            return cache.mwPageUrl;
        }
    }

    // Include anche le prime 2 parole quando il titolo supera 20 caratteri (MangaWorld/MangaWorldAdult tronca titoli lunghi come "Hypnotist Security Guar")
    const baseVariants = getSearchVariants(mangaObj.name);
    const mwQueries = [...baseVariants];
    baseVariants.forEach(v => {
        const w = v.split(/\s+/);
        if (v.length >= 20 && w.length >= 3) {
            const twoWords = w.slice(0, 2).join(' ');
            if (!mwQueries.includes(twoWords)) mwQueries.push(twoWords);
        }
    });

    const tryHosts = (isAdult || state.showNsfw)
        ? [...new Set(['https://www.mangaworldadult.org', 'https://www.mangaworld.me', 'https://www.mangaworld.nz', 'https://www.mangaworld.mx', 'https://www.mangaworld.ac'])]
        : [...new Set([defaultHost, 'https://www.mangaworld.mx', 'https://www.mangaworld.ac', 'https://www.mangaworld.bz', 'https://www.mangaworldadult.org', 'https://www.mangaworld.me'])];

    for (const h of tryHosts) {
        for (const qStr of mwQueries) {
            try {
                const searchUrl = `${h}/archive?keyword=${encodeURIComponent(qStr)}`;
                // mustMatch obbliga Promise.any ad attendere un nodo con veri link /manga/ID/slug (scartando challenge e pagine vuote!)
                const raw = await scrapePageRace(searchUrl, true, /\/manga\/\d+\/[a-z0-9-]+/i);
                const rxAll = /(?:https?:\/\/(?:www\.)?mangaworld[a-z.]*)?(\/manga\/\d+\/[a-z0-9-]+)/gi;
                let m;
                while ((m = rxAll.exec(raw)) !== null) {
                    if (doesSlugMatchMangaTitle(mangaObj.name, m[1])) {
                        const full = `${h}${m[1]}`;
                        cache.mwPageUrl = healMangaWorldUrl(full, true);
                        mangaObj.urlName = m[1].replace(/^\/manga\//i, '');
                        if (h.includes('mangaworldadult')) mangaObj.is18 = true;
                        return cache.mwPageUrl;
                    }
                }
            } catch (_) {}
        }
    }
    return '';
}

async function runEngineBMangaWorld(mangaObj) {
    if (state.disabledSources['mangaworld'] && state.disabledSources['mangaworldadult']) return [];

    const tryFetchSeriesChapters = async (pageUrl) => {
        if (!pageUrl) return null;
        const seriesPathMatch = pageUrl.match(/(\/manga\/\d+\/[a-z0-9-]+)/i);
        if (!seriesPathMatch) return null;
        const seriesPath = seriesPathMatch[1];
        const isAdult = Boolean(mangaObj.is18 || mangaObj.source === 'MangaWorldAdult' || pageUrl.includes('mangaworldadult'));
        const originMatch = pageUrl.match(/^https?:\/\/[^/]+/i);
        const initialHost = originMatch ? originMatch[0] : (isAdult ? 'https://www.mangaworldadult.org' : (state.activeDomain || 'https://www.mangaworld.mx'));

        const candidateHosts = isAdult
            ? [...new Set([initialHost, 'https://www.mangaworldadult.org', 'https://www.mangaworld.me', 'https://www.mangaworld.nz', 'https://www.mangaworld.mx'])]
            : [...new Set([initialHost, 'https://www.mangaworld.mx', 'https://www.mangaworld.ac', 'https://www.mangaworld.bz', 'https://www.mangaworld.so', 'https://www.mangaworld.me'])];

        for (const h of candidateHosts) {
            try {
                const raw = await scrapePageRace(`${h}${seriesPath}`, true, /\/read\/[a-zA-Z0-9]{8,}/i);
                if (raw && /\/read\/[a-zA-Z0-9]{8,}/i.test(raw)) {
                    getCachedSlugObj(mangaObj).mwPageUrl = `${h}${seriesPath}`;
                    return { raw, workingHost: h, seriesPath, isAdult: isAdult || h.includes('mangaworldadult') };
                }
            } catch (_) {}
        }
        return null;
    };

    let pageUrl = await resolveMangaWorldPageUrl(mangaObj, false);
    let hit = await tryFetchSeriesChapters(pageUrl);

    // Self-Healing: se l'ID/slug vecchio non esiste più su quei mirror, cerca live in /archive?keyword=...
    if (!hit) {
        getCachedSlugObj(mangaObj).mwPageUrl = '';
        pageUrl = await resolveMangaWorldPageUrl(mangaObj, true);
        hit = await tryFetchSeriesChapters(pageUrl);
    }
    if (!hit || !hit.raw) return [];

    const { raw, workingHost, seriesPath, isAdult } = hit;
    const requiredPathLower = seriesPath.toLowerCase();
    const results = [];
    const seenHashes = new Set();
    const labelTag = isAdult
        ? `🇮🇹 MangaWorldAdult (${getDomainShortSuffix(workingHost)})`
        : `🇮🇹 MangaWorld (${getDomainShortSuffix(workingHost)})`;

    const addChapterMatch = (rawHref, contextText) => {
        const cleanU = cleanMwChapterReadUrl(rawHref, workingHost);
        if (!cleanU.toLowerCase().includes(requiredPathLower + '/read/')) return;
        const rHash = cleanU.split('/read/')[1] || '';
        if (!rHash || seenHashes.has(rHash)) return;
        const num = extractCleanChapterNum(contextText, true);
        if (num > 0 || /\b(?:capitolo|cap\.?|ch\.?)\s*0+\b/i.test(contextText)) {
            seenHashes.add(rHash);
            if (mangaObj?.key) state.chapterHashes[`${mangaObj.key}_${num}`] = rHash;
            results.push({
                uid: `mw_${rHash}`,
                chapNum: num,
                chapterHash: rHash,
                title: `Capitolo ${num}`,
                lang: 'it',
                engine: 'mangaworld',
                engineLabel: labelTag,
                readUrl: cleanU
            });
        }
    };

    // Strato 1: HTML <a> (supporta /read/<hash>, /read/<hash>/1, /read/<hash>/, ?style=pages/list e attributi prima/dopo href)
    const htmlRegex = /<a\b([^>]*?)href=["']((?:https?:\/\/(?:www\.)?mangaworld[a-z.]*)?\/manga\/[^"']+?\/read\/[a-zA-Z0-9]+(?:\/\d+)?\/?(?:\?[^"']*)?)["']([^>]*)>([\s\S]*?)<\/a>/gi;
    let m;
    while ((m = htmlRegex.exec(raw)) !== null) {
        const attrs = `${m[1]} ${m[3]}`;
        const titleAttr = attrs.match(/title=["']([^"']+)["']/i)?.[1] || '';
        const textInside = m[4].replace(/<[^>]+>/g, ' ').trim();
        addChapterMatch(m[2], `${titleAttr} ${textInside}`);
    }

    // Strato 2: Jina Markdown [Capitolo X ...](https://.../read/<hash>/1 "titolo opzionale")
    const mdRegex = /\[([^\r\n]+?)\]\(((?:https?:\/\/(?:www\.)?mangaworld[a-z.]*)?\/manga\/[^)\s"'<>]+?\/read\/[a-zA-Z0-9]+(?:\/\d+)?\/?(?:\?[^)\s"'<>]*)?)(?:\s+"([^"]*)")?\)/gi;
    while ((m = mdRegex.exec(raw)) !== null) {
        addChapterMatch(m[2], `${m[3] || ''} ${m[1]}`);
    }

    // Strato 3: Scansione di prossimità anti-rottura layout (se la pagina ha link /read/<hash> ma markup custom)
    if (results.length === 0) {
        const proxRx = new RegExp(`((?:https?:\/\/(?:www\.)?mangaworld[a-z.]*)?${escapeRegExp(seriesPath)}\/read\/[a-zA-Z0-9]{8,}(?:\/\d+)?)`, 'gi');
        while ((m = proxRx.exec(raw)) !== null) {
            const winStart = Math.max(0, m.index - 180);
            const winEnd = Math.min(raw.length, m.index + m[0].length + 220);
            const snippet = raw.slice(winStart, winEnd).replace(/<[^>]+>/g, ' ');
            addChapterMatch(m[1], snippet);
        }
    }

    return results;
}

// ---------------- ENGINE C: MANGAKATANA & MANGABUDDY ENG (ISOLAMENTO RIGOROSO SLUG SERIE!) ----------------
async function resolveMangaKatanaPageUrl(mangaObj) {
    const cache = getCachedSlugObj(mangaObj);
    if (cache.mkPageUrl) return cache.mkPageUrl;
    if (mangaObj.mangaPageUrl && mangaObj.mangaPageUrl.includes('mangakatana.com')) {
        cache.mkPageUrl = healMangaWorldUrl(mangaObj.mangaPageUrl);
        return cache.mkPageUrl;
    }
    if (mangaObj.urlName && mangaObj.urlName.includes('.')) {
        const slug = mangaObj.urlName.replace(/^https?:\/\/mangakatana\.com\/?/, '').replace(/^manga\//, '');
        cache.mkPageUrl = `https://mangakatana.com/manga/${slug}`;
        return cache.mkPageUrl;
    }

    for (const variant of getSearchVariants(mangaObj.name)) {
        try {
            const sUrl = `https://mangakatana.com/?search=${encodeURIComponent(variant)}&search_by=book_name`;
            const raw = await scrapePageRace(sUrl, true);
            const m = raw.match(/(?:https?:\/\/mangakatana\.com)?\/manga\/([a-z0-9-]+\.\d+)/i);
            if (m && m[1] && doesSlugMatchMangaTitle(mangaObj.name, m[1])) {
                cache.mkPageUrl = `https://mangakatana.com/manga/${m[1]}`;
                return cache.mkPageUrl;
            }
        } catch (_) {}
    }
    return '';
}

async function runEngineCMangaKatanaAndBuddy(mangaObj) {
    if (state.disabledSources['mangakatana'] && state.disabledSources['mangabuddy']) return [];
    const out = [];

    await Promise.allSettled([
        (async () => {
            if (state.disabledSources['mangakatana']) return;
            const mkUrl = await resolveMangaKatanaPageUrl(mangaObj);
            if (!mkUrl) return;
            // Estrai lo slug ESATTO `nome-manga.12345` per escludere tutti i manga della sidebar "Hot Updates"!
            const mkSlugMatch = mkUrl.match(/\/manga\/([a-z0-9-]+\.\d+)/i);
            if (!mkSlugMatch || !mkSlugMatch[1]) return;
            const exactMkSlug = escapeRegExp(mkSlugMatch[1]);

            const raw = await scrapePageRace(mkUrl, true);
            const seen = new Set();
            const rx = new RegExp(`(?:https?:\\/\\/mangakatana\\.com)?(\\/manga\\/${exactMkSlug}\\/c(\\d+(?:\\.\\d+)?))(?![0-9a-z])`, 'gi');
            let m;
            while ((m = rx.exec(raw)) !== null) {
                const fullUrl = `https://mangakatana.com${m[1]}`;
                const num = parseFloat(m[2]);
                if (!seen.has(fullUrl) && !isNaN(num)) {
                    seen.add(fullUrl);
                    out.push({
                        uid: `mk_${num}`,
                        chapNum: num,
                        title: `Capitolo ${num}`,
                        lang: 'en',
                        engine: 'mangakatana',
                        engineLabel: '🇬🇧 MangaKatana ENG',
                        readUrl: fullUrl
                    });
                }
            }
        })(),
        (async () => {
            if (state.disabledSources['mangabuddy']) return;
            const cache = getCachedSlugObj(mangaObj);
            let mbSlug = cache.mbSlug || '';
            if (!mbSlug) {
                for (const variant of getSearchVariants(mangaObj.name)) {
                    const guessSlug = variant.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
                    try {
                        const sRaw = await scrapePageRace(`https://mangabuddy.com/search?q=${encodeURIComponent(variant)}`, true);
                        const sm = sRaw.match(/href=["'](?:https?:\/\/mangabuddy\.com)?\/([a-z0-9][a-z0-9-]{2,80})["']/i);
                        const bad = new Set(['search', 'home', 'latest', 'popular', 'genres', 'login', 'register', 'az-list', 'manga-list', 'completed', 'users', 'top', 'novel-list']);
                        if (sm && sm[1] && !bad.has(sm[1].toLowerCase()) && !sm[1].includes('/') && doesSlugMatchMangaTitle(mangaObj.name, sm[1])) {
                            mbSlug = sm[1];
                            cache.mbSlug = mbSlug;
                            break;
                        }
                    } catch (_) {}
                    if (!mbSlug) mbSlug = guessSlug;
                }
            }
            if (!mbSlug) return;
            let raw = '';
            try {
                raw = await scrapePageRace(`https://mangabuddy.com/api/manga/${mbSlug}/chapters?source=detail`, true);
            } catch (_) {
                raw = await scrapePageRace(`https://mangabuddy.com/${mbSlug}`, true);
            }
            // VINCOLO RIGOROSO SULLO SLUG ESATTO `mbSlug`: ignora al 100% altri manhwa consigliati a lato pagina!
            const exactMbSlug = escapeRegExp(mbSlug);
            const rx = new RegExp(`(?:https?:\\/\\/mangabuddy\\.com)?(\\/${exactMbSlug}\\/chapter-(\\d+(?:\\.\\d+)?)(?:-[a-z0-9-]+)?)`, 'gi');
            const seen = new Set();
            let m;
            while ((m = rx.exec(raw)) !== null) {
                const fullUrl = `https://mangabuddy.com${m[1]}`;
                const num = parseFloat(m[2]);
                if (!seen.has(fullUrl) && !isNaN(num)) {
                    seen.add(fullUrl);
                    out.push({
                        uid: `mbd_${num}`,
                        chapNum: num,
                        title: `Capitolo ${num}`,
                        lang: 'en',
                        engine: 'mangabuddy',
                        engineLabel: '🇬🇧 MangaBuddy ENG',
                        readUrl: fullUrl
                    });
                }
            }
        })()
    ]);

    return out;
}

// ---------------- ENGINE F: MANGAPILL HD (VINCOLATO ALL'ID ESATTO DELLA SERIE!) ----------------
async function resolveMangaPillUrl(mangaObj) {
    const cache = getCachedSlugObj(mangaObj);
    if (cache.mpPageUrl) return cache.mpPageUrl;
    for (const variant of getSearchVariants(mangaObj.name)) {
        try {
            const raw = await scrapePageRace(`https://mangapill.com/search?q=${encodeURIComponent(variant)}&type=&status=`, true);
            const m = raw.match(/(?:https?:\/\/mangapill\.com)?(\/manga\/\d+\/[a-z0-9-]+)/i);
            if (m && m[1] && doesSlugMatchMangaTitle(mangaObj.name, m[1])) {
                cache.mpPageUrl = `https://mangapill.com${m[1]}`;
                return cache.mpPageUrl;
            }
        } catch (_) {}
    }
    return '';
}

async function runEngineFMangaPill(mangaObj) {
    if (state.disabledSources['mangapill']) return [];
    try {
        const mpUrl = await resolveMangaPillUrl(mangaObj);
        if (!mpUrl) return [];
        const mpIdMatch = mpUrl.match(/\/manga\/(\d+)\//i);
        if (!mpIdMatch || !mpIdMatch[1]) return [];
        const exactMpSeriesId = escapeRegExp(mpIdMatch[1]);

        const raw = await scrapePageRace(mpUrl, true);
        const out = [];
        const seen = new Set();
        // Accetta SOLO capitoli con prefisso `${exactMpSeriesId}-` appartenenti a questa serie!
        const rx = new RegExp(`(?:https?:\\/\\/mangapill\\.com)?(\\/chapters\\/(${exactMpSeriesId}-\\d+)\\/[^"'\\s<>)]*?chapter-(\\d+(?:\\.\\d+)?)[^"'\\s<>)]*)`, 'gi');
        let m;
        while ((m = rx.exec(raw)) !== null) {
            const fullUrl = `https://mangapill.com${m[1]}`;
            const num = parseFloat(m[3]);
            if (!seen.has(fullUrl) && !isNaN(num)) {
                seen.add(fullUrl);
                out.push({
                    uid: `mp_${m[2]}`,
                    chapNum: num,
                    title: `Capitolo ${num}`,
                    lang: 'en',
                    engine: 'mangapill',
                    engineLabel: '🇬🇧 MangaPill HD',
                    readUrl: fullUrl
                });
            }
        }
        return out;
    } catch (_) {
        return [];
    }
}

// ---------------- ENGINE G: BATO.TO (IT & EN) + NOVELCOOL (IT & EN) + KOMGA/OPDS (ISOLATI PER SERIE!) ----------------
async function runEngineGBatoAndNovelCool(mangaObj) {
    const out = [];
    const cache = getCachedSlugObj(mangaObj);

    if (Array.isArray(mangaObj.komgaBooks) && mangaObj.komgaBooks.length > 0) {
        mangaObj.komgaBooks.forEach(bk => {
            out.push({
                uid: `komga_${bk.id}`,
                chapNum: Number(bk.number) || 1,
                title: bk.title || `Volume / Cap. ${bk.number}`,
                lang: 'it',
                engine: 'komga',
                engineLabel: '🌐 Server NAS Komga',
                komgaBookId: bk.id,
                pagesCount: bk.pagesCount || 0
            });
        });
    }

    await Promise.allSettled([
        // G1: NovelCool ITA & ENG (supporto /chapter/Capitolo-X/ID/ HTML + Markdown!)
        (async () => {
            const hosts = [];
            if (!state.disabledSources['novelcool_it']) hosts.push({ host: 'https://it.novelcool.com', lang: 'it', label: '🇮🇹 NovelCool ITA' });
            if (!state.disabledSources['novelcool_en']) hosts.push({ host: 'https://www.novelcool.com', lang: 'en', label: '🇬🇧 NovelCool ENG' });
            for (const hObj of hosts) {
                try {
                    let pageUrl = '';
                    if (mangaObj.mangaPageUrl && mangaObj.mangaPageUrl.includes(hObj.host.replace('https://', ''))) {
                        pageUrl = mangaObj.mangaPageUrl;
                    } else {
                        const q = getSearchVariants(mangaObj.name)[0];
                        const sRaw = await scrapePageRace(`${hObj.host}/search/?name=${encodeURIComponent(q)}`, true, /\/novel\/[A-Za-z0-9_-]+\.html/i);
                        const rxNovel = /(\/novel\/[A-Za-z0-9_-]+\.html)/gi;
                        let sm;
                        while ((sm = rxNovel.exec(sRaw)) !== null) {
                            if (doesSlugMatchMangaTitle(mangaObj.name, sm[1])) {
                                pageUrl = `${hObj.host}${sm[1]}`;
                                break;
                            }
                        }
                    }
                    if (!pageUrl) continue;

                    let raw = await scrapePageRace(pageUrl, true, /\/chapter\/[^"'\s)]+\/\d+/i);
                    // Esclude eventuali box di serie consigliate in fondo alla pagina
                    const cutIdx = raw.search(/class=["'][^"']*(?:recommend|hot-novel|related-novel)/i);
                    if (cutIdx > 1500) raw = raw.slice(0, cutIdx);

                    const seen = new Set();
                    const addNc = (rawHref, segSlug, chId, extraTxt) => {
                        const cUrl = rawHref.startsWith('http') ? rawHref : `${hObj.host}${rawHref}`;
                        if (seen.has(cUrl)) return;
                        const combined = `${segSlug.replace(/[_-]+/g, ' ')} ${extraTxt}`;
                        const num = extractCleanChapterNum(combined, true) || extractCleanChapterNum(segSlug.replace(/[_-]+/g, ' '), false);
                        if (num > 0) {
                            seen.add(cUrl);
                            out.push({ uid: `nc_${hObj.lang}_${chId}`, chapNum: num, title: `Capitolo ${num}`, lang: hObj.lang, engine: 'novelcool', engineLabel: hObj.label, readUrl: cUrl });
                        }
                    };

                    const rx = /<a\b([^>]*?)href=["']((?:https?:\/\/[a-z.]+novelcool\.com)?\/chapter\/([^"'\/]+)\/(\d+)\/?)["']([^>]*)>([\s\S]{0,520}?)<\/a>/gi;
                    let m;
                    while ((m = rx.exec(raw)) !== null) {
                        const titleAttr = (`${m[1]} ${m[5]}`).match(/title=["']([^"']+)["']/i)?.[1] || '';
                        const labelClean = m[6].replace(/<[^>]+>/g, ' ');
                        addNc(m[2], m[3], m[4], `${titleAttr} ${labelClean}`);
                    }
                    const mdRx = /\[([^\r\n]+?)\]\(((?:https?:\/\/[a-z.]+novelcool\.com)?\/chapter\/([^"'\/)\s]+)\/(\d+)\/?)(?:\s+"([^"]*)")?\)/gi;
                    while ((m = mdRx.exec(raw)) !== null) {
                        addNc(m[2], m[3], m[4], `${m[5] || ''} ${m[1]}`);
                    }
                } catch (_) {}
            }
        })(),

        // G2: Bato.to v3x Mirrors (ricerca dedicata &lang=it per Italiano + fallback ENG!)
        (async () => {
            if (state.disabledSources['bato_it'] && state.disabledSources['bato_en']) return;
            const q = getSearchVariants(mangaObj.name)[0];
            const batoHost = 'https://xbato.com';
            const batoSearches = [];
            if (!state.disabledSources['bato_it']) batoSearches.push({ langHint: 'it', cacheKey: 'batoItUrl', url: `${batoHost}/v3x-search?word=${encodeURIComponent(q)}&lang=it` });
            if (!state.disabledSources['bato_en']) batoSearches.push({ langHint: 'en', cacheKey: 'batoUrl', url: `${batoHost}/v3x-search?word=${encodeURIComponent(q)}&lang=en` });

            await Promise.allSettled(batoSearches.map(async (bSearch) => {
                try {
                    let seriesUrl = cache[bSearch.cacheKey] || '';
                    if (!seriesUrl) {
                        const sRaw = await scrapePageRace(bSearch.url, true, /\/title\/\d+/i);
                        const rxT = /(?:https?:\/\/(?:xbato\.com|bato\.to|mangatoto\.com))?(\/title\/\d+[a-z0-9-]*)/gi;
                        let sm;
                        while ((sm = rxT.exec(sRaw)) !== null) {
                            if (doesSlugMatchMangaTitle(mangaObj.name, sm[1])) {
                                seriesUrl = `${batoHost}${sm[1]}`;
                                cache[bSearch.cacheKey] = seriesUrl;
                                break;
                            }
                        }
                    }
                    if (!seriesUrl) return;
                    const batoIdMatch = seriesUrl.match(/\/title\/(\d+)/i);
                    if (!batoIdMatch || !batoIdMatch[1]) return;
                    const exactBatoId = escapeRegExp(batoIdMatch[1]);

                    const raw = await scrapePageRace(seriesUrl, true);
                    const isIt = bSearch.langHint === 'it' ? !/Translated\s*:\s*English/i.test(raw.slice(0, 3000)) && /\b(?:italiano|italian|it)\b/i.test(raw.slice(0, 6000)) : false;
                    const lang = isIt ? 'it' : 'en';
                    if ((lang === 'it' && state.disabledSources['bato_it']) || (lang === 'en' && state.disabledSources['bato_en'])) return;

                    const seen = new Set();
                    const rx = new RegExp(`(?:https?:\\/\\/(?:xbato\\.com|bato\\.to|mangatoto\\.com))?(\\/title\\/${exactBatoId}[^"'\\s<>)]*\\/(\\d+)-ch_(\\d+(?:\\.\\d+)?))`, 'gi');
                    let m;
                    while ((m = rx.exec(raw)) !== null) {
                        const fullUrl = `${batoHost}${m[1]}`;
                        const num = parseFloat(m[3]);
                        if (!seen.has(fullUrl) && !isNaN(num)) {
                            seen.add(fullUrl);
                            out.push({
                                uid: `bato_${m[2]}`,
                                chapNum: num,
                                title: `Capitolo ${num}`,
                                lang,
                                engine: 'bato',
                                engineLabel: lang === 'it' ? '🇮🇹 Bato.to ITA' : '🇬🇧 Bato.to ENG',
                                readUrl: fullUrl
                            });
                        }
                    }
                } catch (_) {}
            }));
        })()
    ]);

    return out;
}

async function runEngineDComicK(mangaObj) {
    return runEngineGBatoAndNovelCool(mangaObj);
}

// ---------------- ENGINE E: WEEBCENTRAL HD + NATOMANGA / MANGAKAKALOT (ISOLATI PER SERIE!) ----------------
async function resolveWeebCentralSeriesId(mangaObj, forceLiveSearch = false) {
    const cache = getCachedSlugObj(mangaObj);
    if (!forceLiveSearch && cache.wcId) return cache.wcId;

    const cleanLower = String(mangaObj.name || '').toLowerCase().replace(/卍/g, ' ').replace(/\s+/g, ' ').trim();
    if (!forceLiveSearch && VERIFIED_WEEBCENTRAL_SERIES[cleanLower]) {
        cache.wcId = VERIFIED_WEEBCENTRAL_SERIES[cleanLower];
        return cache.wcId;
    }

    for (const variant of getSearchVariants(mangaObj.name)) {
        try {
            const searchUrl = `https://weebcentral.com/search/data?author=&text=${encodeURIComponent(variant)}&sort=Best+Match&order=Descending&official=Any&anime=Any&adult=Any&display_mode=Full+Display`;
            const raw = await scrapePageRace(searchUrl, true);
            const m = raw.match(/(?:weebcentral\.com)?\/series\/([0-9A-Z]{26})/i);
            if (m && m[1]) {
                cache.wcId = m[1];
                return cache.wcId;
            }
        } catch (_) {}
    }
    return '';
}

async function parseWeebCentralChaptersById(wcId) {
    if (!wcId) return [];
    const out = [];
    let raw = '';
    try {
        // `full-chapter-list` contiene ESCLUSIVAMENTE i capitoli di questa serie (zero consigliati/sidebar!)
        raw = await scrapePageRace(`https://weebcentral.com/series/${wcId}/full-chapter-list`, true);
    } catch (_) {
        raw = await scrapePageRace(`https://weebcentral.com/series/${wcId}`, true);
        const recCut = raw.search(/Recommendations|Similar Series|Hot Updates/i);
        if (recCut > 500) raw = raw.slice(0, recCut);
    }
    const seenWc = new Set();
    const htmlRx = /href=["'](?:https?:\/\/weebcentral\.com)?\/chapters\/([0-9A-Z]{20,30})["'][\s\S]{0,360}?(?:Chapter|Ch\.?|Episode|#)\s*(\d+(?:\.\d+)?)/gi;
    let m;
    while ((m = htmlRx.exec(raw)) !== null) {
        const chId = m[1];
        const num = parseFloat(m[2]);
        if (!seenWc.has(chId) && !isNaN(num)) {
            seenWc.add(chId);
            out.push({ uid: `wc_${chId}`, chapNum: num, title: `Capitolo ${num}`, lang: 'en', engine: 'weebcentral', engineLabel: '🇬🇧 WeebCentral HD', wcChapterId: chId, readUrl: `https://weebcentral.com/chapters/${chId}` });
        }
    }
    if (out.length === 0) {
        const mdRx = /\[([^\]]*?(?:Chapter|Ch\.?|#)\s*(\d+(?:\.\d+)?)[^\]]*)\]\((?:https?:\/\/weebcentral\.com)?\/chapters\/([0-9A-Z]{20,30})\)/gi;
        while ((m = mdRx.exec(raw)) !== null) {
            const num = parseFloat(m[2]);
            const chId = m[3];
            if (!seenWc.has(chId) && !isNaN(num)) {
                seenWc.add(chId);
                out.push({ uid: `wc_${chId}`, chapNum: num, title: `Capitolo ${num}`, lang: 'en', engine: 'weebcentral', engineLabel: '🇬🇧 WeebCentral HD', wcChapterId: chId, readUrl: `https://weebcentral.com/chapters/${chId}` });
            }
        }
    }
    return out;
}

async function runEngineEWeebCentralAndNato(mangaObj) {
    const wcDisabled = state.disabledSources['weebcentral'] && state.disabledSources['mangasee'];
    const natoDisabled = state.disabledSources['manganato'] && state.disabledSources['mangakakalot'];
    if (wcDisabled && natoDisabled) return [];

    const out = [];
    const cache = getCachedSlugObj(mangaObj);

    await Promise.allSettled([
        (async () => {
            if (wcDisabled) return;
            let wcId = await resolveWeebCentralSeriesId(mangaObj, false);
            let wcChaps = await parseWeebCentralChaptersById(wcId);
            if (wcChaps.length === 0) {
                cache.wcId = '';
                wcId = await resolveWeebCentralSeriesId(mangaObj, true);
                if (wcId) wcChaps = await parseWeebCentralChaptersById(wcId);
            }
            wcChaps.forEach(c => out.push(c));
        })(),
        (async () => {
            if (natoDisabled) return;
            let natoSeriesUrl = cache.natoUrl || '';
            const mirrors = ['https://www.natomanga.com', 'https://www.mangakakalot.gg'];
            if (!natoSeriesUrl) {
                for (const mHost of mirrors) {
                    for (const variant of getSearchVariants(mangaObj.name)) {
                        const qSlug = variant.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
                        try {
                            const sRaw = await scrapePageRace(`${mHost}/search/story/${qSlug}`, true);
                            const sm = sRaw.match(/(https?:\/\/(?:www\.)?(?:natomanga|mangakakalot|manganato|nelomanga)\.[a-z]+\/manga\/[a-z0-9_-]+)/i)
                                || sRaw.match(/href=["'](\/manga\/[a-z0-9_-]+)["']/i);
                            if (sm && sm[1] && doesSlugMatchMangaTitle(mangaObj.name, sm[1])) {
                                natoSeriesUrl = sm[1].startsWith('http') ? sm[1] : `${mHost}${sm[1]}`;
                                cache.natoUrl = natoSeriesUrl;
                                break;
                            }
                        } catch (_) {}
                    }
                    if (natoSeriesUrl) break;
                }
            }
            if (!natoSeriesUrl) return;
            const natoSlugMatch = natoSeriesUrl.match(/\/manga\/([a-z0-9_-]+)/i);
            if (!natoSlugMatch || !natoSlugMatch[1]) return;
            const exactNatoSlug = escapeRegExp(natoSlugMatch[1]);

            const originHost = new URL(natoSeriesUrl).origin;
            const rawNato = await scrapePageRace(natoSeriesUrl, true);
            const seenNato = new Set();
            const chRx = new RegExp(`((?:https?:\\/\\/(?:www\\.)?(?:natomanga|mangakakalot|manganato|nelomanga)\\.[a-z]+)?\\/manga\\/${exactNatoSlug}\\/chapter-(\\d+(?:[.-]\\d+)?))`, 'gi');
            let nm;
            while ((nm = chRx.exec(rawNato)) !== null) {
                const cUrl = nm[1].startsWith('http') ? nm[1] : `${originHost}${nm[1]}`;
                const num = parseFloat(nm[2].replace('-', '.'));
                if (!seenNato.has(cUrl) && !isNaN(num)) {
                    seenNato.add(cUrl);
                    out.push({ uid: `nato_${num}`, chapNum: num, title: `Capitolo ${num}`, lang: 'en', engine: 'natomanga', engineLabel: '🇬🇧 NatoManga', readUrl: cUrl });
                }
            }
        })()
    ]);

    return out;
}

// ---------------- ENGINE H: UNIVERSAL MADARA, MANHWA & 18+ MULTI-HUB (MangaDistrict, Manga18, Manhwa18, Toonily, MangaRead, HariManga) ----------------
const MADARA_HUB_SITES = [
    // Portali Manhwa & Webtoon 18+ (attivi quando 18+ è ON o la serie è 18+)
    { id: 'mangadistrict', label: '🇬🇧 MangaDistrict 18+', host: 'https://mangadistrict.com', pathPrefix: '(?:series|title|read-manga|manga)', searchTpl: 'https://mangadistrict.com/?s={q}&post_type=wp-manga', nsfw: true },
    { id: 'manga18club', label: '🇬🇧 Manga18.club 18+', host: 'https://manga18.club', pathPrefix: 'manhwa', searchTpl: 'https://manga18.club/list-manga/{q_Path}', nsfw: true },
    { id: 'manhwa18', label: '🇬🇧 Manhwa18.cc 18+', host: 'https://manhwa18.cc', pathPrefix: 'webtoon', searchTpl: 'https://manhwa18.cc/search?q={q}', nsfw: true },
    { id: 'toonily', label: '🇬🇧 Toonily Manhwa', host: 'https://toonily.com', pathPrefix: '(?:webtoon|serie)', searchTpl: 'https://toonily.com/?s={q}&post_type=wp-manga', nsfw: true },
    { id: 'mangaforfree', label: '🇬🇧 MangaForFree 18+', host: 'https://mangaforfree.net', pathPrefix: 'manga', searchTpl: 'https://mangaforfree.net/?s={q}&post_type=wp-manga', nsfw: true },
    { id: 'yaoiscan', label: '🇬🇧 YaoiScan 18+', host: 'https://yaoiscan.com', pathPrefix: 'read', searchTpl: 'https://yaoiscan.com/?s={q}&post_type=wp-manga', nsfw: true },
    // Portali Manhwa Action, Fantasy & Manga Generalisti (sempre attivi)
    { id: 'mangaread', label: '🇬🇧 MangaRead HD', host: 'https://www.mangaread.org', pathPrefix: 'manga', searchTpl: 'https://www.mangaread.org/?s={q}&post_type=wp-manga', nsfw: false },
    { id: 'harimanga', label: '🇬🇧 HariManga', host: 'https://harimanga.me', pathPrefix: 'manga', searchTpl: 'https://harimanga.me/?s={q}&post_type=wp-manga', nsfw: false },
    { id: 'manhuaplus', label: '🇬🇧 ManhuaPlus', host: 'https://manhuaplus.org', pathPrefix: 'manga', searchTpl: 'https://manhuaplus.org/?s={q}&post_type=wp-manga', nsfw: false },
    { id: 'aquamanga', label: '🇬🇧 AquaManga', host: 'https://aquamanga.org', pathPrefix: 'manga', searchTpl: 'https://aquamanga.org/?s={q}&post_type=wp-manga', nsfw: false },
    { id: 'manhwafull', label: '🇬🇧 ManhwaFull', host: 'https://manhwafull.com', pathPrefix: 'manga', searchTpl: 'https://manhwafull.com/search?q={q}', nsfw: false }
];

async function scrapeSingleMadaraSite(mangaObj, siteCfg) {
    if (state.disabledSources[siteCfg.id]) return [];
    if (siteCfg.nsfw && !state.showNsfw && !mangaObj.is18) return [];

    const cache = getCachedSlugObj(mangaObj);
    if (!cache.madaraUrls) cache.madaraUrls = {};
    let seriesUrl = cache.madaraUrls[siteCfg.id] || '';
    const variants = getSearchVariants(mangaObj.name);
    const hostClean = siteCfg.host.replace(/^https?:\/\//i, '');

    if (!seriesUrl) {
        // 1. Tentativo diretto sullo slug canonico riparato (es. `hypnotist-security-guard`) + ricerca live in parallelo!
        for (const v of variants.slice(0, 2)) {
            const guessSlug = v.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
            const sUrl = siteCfg.searchTpl
                .replace('{q}', encodeURIComponent(v))
                .replace('{q_Path}', encodeURIComponent(guessSlug));
            try {
                const sRaw = await scrapePageRace(sUrl, true);
                const linkRx = new RegExp(`(?:https?:\\/\\/${escapeRegExp(hostClean)})?(\\/${siteCfg.pathPrefix}\\/([a-z0-9][a-z0-9-_]{2,90}))\\/?["')\\s<>]`, 'gi');
                let lm;
                while ((lm = linkRx.exec(sRaw)) !== null) {
                    const slugPart = lm[2];
                    if (/^(?:page|genre|tag|author|artist|status|type|chapter)/i.test(slugPart)) continue;
                    if (doesSlugMatchMangaTitle(mangaObj.name, slugPart)) {
                        seriesUrl = `${siteCfg.host}${lm[1].replace(/\/+$/, '')}/`;
                        cache.madaraUrls[siteCfg.id] = seriesUrl;
                        break;
                    }
                }
                if (seriesUrl) break;
            } catch (_) {}

            // Fallback probe diretto URL slug per siti Madara che bloccano `/?s=` ma servono la scheda diretta (es. MangaDistrict `/title/hypnotist-security-guard/`)
            if (!seriesUrl && siteCfg.id === 'mangadistrict') {
                seriesUrl = `https://mangadistrict.com/series/${guessSlug}/`;
            } else if (!seriesUrl && siteCfg.id === 'mangaread') {
                seriesUrl = `https://www.mangaread.org/manga/${guessSlug}/`;
            }
            if (seriesUrl) break;
        }
    }

    if (!seriesUrl) return [];

    try {
        let raw = await scrapePageRace(seriesUrl, true);
        // Alcuni temi Madara caricano la lista capitoli via endpoint AJAX `/ajax/chapters/`
        const slugMatch = seriesUrl.match(/\/([a-z0-9-_]+)\/?$/i);
        if (!slugMatch || !doesSlugMatchMangaTitle(mangaObj.name, slugMatch[1])) return [];
        const exactSlug = escapeRegExp(slugMatch[1]);

        const parseChaptersFromBody = (bodyTxt) => {
            const list = [];
            const seen = new Set();
            const chRx = new RegExp(`((?:https?:\\/\\/${escapeRegExp(hostClean)})?\\/[^"'\\s<>)]*?${exactSlug}\\/(?:chapter|ch|ep|episode)[-_]?(\\d+(?:[._-]\\d+)?)(?:[-_/a-z0-9]*?)\\/?)(?=["'\\s<>)]|$)`, 'gi');
            let m;
            while ((m = chRx.exec(bodyTxt)) !== null) {
                const cUrl = m[1].startsWith('http') ? m[1] : `${siteCfg.host}${m[1]}`;
                const num = parseFloat(m[2].replace(/[_-]/g, '.'));
                if (!seen.has(cUrl) && !isNaN(num) && num >= 0) {
                    seen.add(cUrl);
                    list.push({
                        uid: `${siteCfg.id}_${num}`,
                        chapNum: num,
                        title: `Capitolo ${num}`,
                        lang: 'en',
                        engine: 'madara',
                        sourceId: siteCfg.id,
                        engineLabel: siteCfg.label,
                        readUrl: cUrl
                    });
                }
            }
            return list;
        };

        let found = parseChaptersFromBody(raw);
        if (found.length === 0) {
            try {
                const ajaxRaw = await scrapePageRace(`${seriesUrl.replace(/\/+$/, '')}/ajax/chapters/`, true);
                found = parseChaptersFromBody(ajaxRaw);
            } catch (_) {}
        }
        if (found.length > 0) {
            cache.madaraUrls[siteCfg.id] = seriesUrl;
        }
        return found;
    } catch (_) {
        return [];
    }
}

async function runEngineHMadaraAndAdultManhwa(mangaObj, forcedSiteId = '') {
    let activeSites = MADARA_HUB_SITES;
    if (forcedSiteId) {
        activeSites = MADARA_HUB_SITES.filter(s => s.id === forcedSiteId);
    } else {
        // Se 18+ è attivo o il titolo è 18+, interroga in parallelo i top hub 18+ + i top hub Manhwa/Manga!
        const isAdultMode = Boolean(state.showNsfw || mangaObj.is18);
        activeSites = isAdultMode
            ? MADARA_HUB_SITES.filter(s => ['mangadistrict', 'manga18club', 'manhwa18', 'toonily', 'mangaread', 'harimanga'].includes(s.id))
            : MADARA_HUB_SITES.filter(s => !s.nsfw && ['mangaread', 'harimanga', 'manhuaplus', 'aquamanga'].includes(s.id));
    }

    const settled = await Promise.allSettled(activeSites.map(site => scrapeSingleMadaraSite(mangaObj, site)));
    const combined = [];
    settled.forEach(res => {
        if (res.status === 'fulfilled' && Array.isArray(res.value)) {
            res.value.forEach(ch => combined.push(ch));
        }
    });
    return combined;
}

// =========================================================================
// 7. ESTRATTORE UNIVERSALE DELLE TAVOLE `<img>` DA TUTTI I MOTORI (ZERO RANDOM CHAPTERS!)
// =========================================================================
async function extractPagesFromSourceVariant(variant, logFn) {
    // 0. Server NAS Personale Komga / Kavita
    if (variant.engine === 'komga' && variant.komgaBookId && state.komgaServerUrl) {
        logFn(`Streaming tavole dal tuo Server Komga...`);
        const base = state.komgaServerUrl.replace(/\/+$/, '');
        const headers = state.komgaApiKey ? { 'X-API-Key': state.komgaApiKey, 'Accept': 'application/json' } : { 'Accept': 'application/json' };
        const pagesMeta = await (await timedFetch(`${base}/api/v1/books/${variant.komgaBookId}/pages`, { headers }, 7000)).json();
        if (Array.isArray(pagesMeta) && pagesMeta.length > 0) {
            return pagesMeta.map(pm => {
                const imgU = `${base}/api/v1/books/${variant.komgaBookId}/pages/${pm.number}${state.komgaApiKey ? `?api_key=${encodeURIComponent(state.komgaApiKey)}` : ''}`;
                return { displayUrl: imgU, rawUrl: imgU, fullHd: imgU };
            });
        }
    }

    // 1. MangaDex At-Home Server (con fallback automatico su otherMdIds se la prima release in aggregate era esterna/vuota!)
    if (variant.engine === 'mangadex' && variant.mdChapterId) {
        logFn(`Connessione MangaDex At-Home (${variant.engineLabel})...`);
        const candidateIds = [variant.mdChapterId, ...(Array.isArray(variant.otherMdIds) ? variant.otherMdIds : [])];
        for (const mdId of candidateIds) {
            try {
                const atHome = await fetchJsonUniversal(`https://api.mangadex.org/at-home/server/${mdId}`, 6500);
                const hash = atHome?.chapter?.hash;
                const baseUrl = atHome?.baseUrl || 'https://uploads.mangadex.org';
                const saver = atHome?.chapter?.dataSaver || [];
                const full = atHome?.chapter?.data || [];

                if (hash && (saver.length > 0 || full.length > 0)) {
                    const useSaver = Boolean(state.ultraDataSaver) && saver.length > 0;
                    const arr = (useSaver && saver.length > 0) ? saver : full;
                    const modePath = (useSaver && saver.length > 0) ? 'data-saver' : 'data';
                    return arr.map((f, idx) => {
                        const raw = `${baseUrl}/${modePath}/${hash}/${f}`;
                        const hd = full[idx] ? `${baseUrl}/data/${hash}/${full[idx]}` : raw;
                        return { displayUrl: buildWsrvScanUrl(raw, 92), rawUrl: raw, fullHd: hd };
                    });
                }
            } catch (_) {}
        }
    }

    // 2. MangaWorld (.mx/.ac) / MangaWorldAdult (.org/.me/.nz) — Preserva l'host funzionante + fallback multi-mirror!
    if (variant.engine === 'mangaworld' && variant.readUrl) {
        const originHost = (variant.readUrl.match(/^https?:\/\/[^/]+/i)?.[0]) || (state.activeDomain || 'https://www.mangaworld.mx');
        let targetUrl = cleanMwChapterReadUrl(variant.readUrl, originHost);

        if (!/\/read\/[a-zA-Z0-9]{8,36}/i.test(targetUrl)) {
            logFn(`Verifica esatta Cap. ${variant.chapNum} su ${getDomainShortSuffix(originHost)}...`);
            try {
                const seriesOnlyUrl = targetUrl.replace(/\?.*$/, '');
                const probe = await scrapePageRace(seriesOnlyUrl, true, /\/read\/[a-zA-Z0-9]{8,}/i);
                const chEsc = String(variant.chapNum || '').replace('.', '\\.');
                const rxExact = new RegExp(`Capitolo\\s*0*${chEsc}(?![0-9.])[^\\n\\r]{0,180}?\\/read\\/([a-zA-Z0-9]{8,36})`, 'i');
                const rxRev = new RegExp(`\\/read\\/([a-zA-Z0-9]{8,36})(?:\\/\\d+)?["')][^\\n\\r]{0,180}?Capitolo\\s*0*${chEsc}(?![0-9.])`, 'i');
                const hm = probe.match(rxExact) || probe.match(rxRev);
                if (hm && hm[1]) {
                    variant.chapterHash = hm[1];
                    targetUrl = `${seriesOnlyUrl.replace(/\/read\/.*$/i, '')}/read/${hm[1]}`;
                    variant.readUrl = targetUrl;
                    if (readerState.manga?.key && variant.chapNum) {
                        state.chapterHashes[`${readerState.manga.key}_${variant.chapNum}`] = hm[1];
                    }
                } else {
                    return [];
                }
            } catch (_) {
                return [];
            }
        }

        const baseClean = cleanMwChapterReadUrl(targetUrl, originHost);
        const curOrigin = (baseClean.match(/^https?:\/\/[^/]+/i)?.[0]) || originHost;
        const pathPart = baseClean.slice(curOrigin.length);
        const isAdultChap = Boolean(baseClean.includes('mangaworldadult') || readerState.manga?.is18 || readerState.manga?.source === 'MangaWorldAdult');
        const mirrorPool = isAdultChap
            ? [...new Set([curOrigin, 'https://www.mangaworldadult.org', 'https://www.mangaworld.me', 'https://www.mangaworld.nz', 'https://www.mangaworld.mx'])]
            : [...new Set([curOrigin, 'https://www.mangaworld.mx', 'https://www.mangaworld.ac', 'https://www.mangaworld.bz', 'https://www.mangaworld.me'])];

        logFn(`Estrazione tavole ${isAdultChap ? 'MangaWorldAdult' : 'MangaWorld'} (${getDomainShortSuffix(curOrigin)} ?style=list)...`);

        let raw = '';
        for (const candHost of mirrorPool) {
            try {
                raw = await scrapePageRace(`${candHost}${pathPart}?style=list`, true, /cdn\.mangaworld[a-z.]*\/chapters\/|"pages"\s*:/i);
                if (raw) break;
            } catch (_) {}
        }

        const pages = [];
        const seen = new Set();
        const pushPage = (u) => {
            const clean = healMangaWorldUrl(u.replace(/\\+/g, ''), true);
            if (clean && !seen.has(clean) && /\/chapters\//i.test(clean) && /\.(?:jpg|jpeg|png|webp|avif)(\?.*)?$/i.test(clean)) {
                seen.add(clean);
                pages.push({ displayUrl: buildWsrvScanUrl(clean, 92), rawUrl: clean, fullHd: clean });
            }
        };

        const directRx = /https?:\/\/cdn\.mangaworld[a-z.]*\/chapters\/[^\s"'<>\\)]+?\.(?:jpg|jpeg|png|webp|avif)(?:\?\d+)?/gi;
        let m;
        while ((m = directRx.exec(raw)) !== null) pushPage(m[0]);

        if (pages.length === 0 && raw) {
            const cdnFolderMatch = raw.match(/https?:\/\/cdn\.mangaworld[a-z.]*\/chapters\/[^"'\s<>\\]+\//i);
            const pagesJsonMatch = raw.match(/"pages"\s*:\s*\[([^\]]+)\]/);
            if (cdnFolderMatch && pagesJsonMatch) {
                const folder = healMangaWorldUrl(cdnFolderMatch[0], true);
                (pagesJsonMatch[1].match(/"([^"]+\.(?:jpg|jpeg|png|webp|avif))"/gi) || []).forEach(f => {
                    const fname = f.replace(/"/g, '');
                    pushPage(fname.startsWith('http') ? fname : folder + fname);
                });
            }
        }
        if (pages.length > 0) return pages;
    }

    // 3. MangaPill HD Extractor (`data-src="https://cdn.readdetectiveconan.com/file/mangapill/..."`)
    if (variant.engine === 'mangapill' && variant.readUrl) {
        logFn(`Estrazione tavole HD da MangaPill...`);
        const raw = await scrapePageRace(variant.readUrl, true);
        const pages = [];
        const seen = new Set();
        const pushMp = (u) => {
            const clean = String(u || '').replace(/\\+/g, '').trim();
            if (!clean.startsWith('http') || seen.has(clean) || /logo|avatar|icon|banner/i.test(clean)) return;
            if (!/\.(?:jpg|jpeg|png|webp)(\?.*)?$/i.test(clean)) return;
            seen.add(clean);
            pages.push({ displayUrl: buildWsrvScanUrl(clean, 93), rawUrl: clean, fullHd: clean });
        };
        const rx = /(?:data-src|src)=["'](https?:\/\/[^"'\s<>]+?(?:mangapill|readdetectiveconan)[^"'\s<>]+?\.(?:jpg|jpeg|png|webp)(?:\?[^"'\s<>]*)?)["']/gi;
        let m;
        while ((m = rx.exec(raw)) !== null) pushMp(m[1]);
        if (pages.length === 0) {
            const mdRx = /https?:\/\/[^\s)"'<>\\]+?(?:mangapill|readdetectiveconan)[^\s)"'<>\\]+?\.(?:jpg|jpeg|png|webp)/gi;
            while ((m = mdRx.exec(raw)) !== null) pushMp(m[0]);
        }
        if (pages.length > 0) return pages;
    }

    // 4. MangaKatana (`var thzq = [...]` / `ytaw = [...]` / `data-src`)
    if (variant.engine === 'mangakatana' && variant.readUrl) {
        logFn(`Estrazione tavole MangaKatana ENG...`);
        const raw = await scrapePageRace(variant.readUrl, true);
        const pages = [];
        const seen = new Set();
        const pushMk = (u) => {
            if (!u || !u.startsWith('http') || u.includes('/cover/') || u.includes('logo') || u.includes('avatar') || seen.has(u)) return;
            seen.add(u);
            pages.push({ displayUrl: buildWsrvScanUrl(u, 92), rawUrl: u, fullHd: u });
        };
        const jsArr = raw.match(/var\s+(?:thzq|ytaw|htnc)\s*=\s*\[([\s\S]*?)\];/);
        if (jsArr) {
            (jsArr[1].match(/['"](https?:\/\/[^'"]+)['"]/g) || []).forEach(s => pushMk(s.replace(/['"]/g, '').trim()));
        }
        if (pages.length === 0) {
            const dataSrcRx = /(?:data-src|src)=["'](https?:\/\/[^"']+\.(?:jpg|jpeg|png|webp)[^"']*)["']/gi;
            let m;
            while ((m = dataSrcRx.exec(raw)) !== null) pushMk(m[1]);
        }
        if (pages.length === 0) {
            const mdImgRx = /!\[[^\]]*\]\((https?:\/\/[^)\s]+\.(?:jpg|jpeg|png|webp)[^)\s]*)\)/gi;
            let m;
            while ((m = mdImgRx.exec(raw)) !== null) pushMk(m[1]);
        }
        if (pages.length > 0) return pages;
    }

    // 5. MangaBuddy (`var chapImages = '...'` o `mbcdn` / `mbbcdn`)
    if (variant.engine === 'mangabuddy' && variant.readUrl) {
        logFn(`Estrazione tavole MangaBuddy...`);
        const raw = await scrapePageRace(variant.readUrl, true);
        const pages = [];
        const seen = new Set();
        const pushMb = (u) => {
            if (!u || !u.startsWith('http') || u.includes('avatar') || u.includes('thumb') || u.includes('logo') || seen.has(u)) return;
            seen.add(u);
            pages.push({ displayUrl: buildWsrvScanUrl(u, 92), rawUrl: u, fullHd: u });
        };
        const chapImgsMatch = raw.match(/var\s+chapImages\s*=\s*['"]([^'"]+)['"]/i);
        if (chapImgsMatch && chapImgsMatch[1]) {
            chapImgsMatch[1].split(',').map(s => s.trim()).forEach(pushMb);
        }
        const mbRx = /https?:\/\/[^\s"'<>\\)]+?(?:mbcdn|mbbcdn|mangabuddy|s1\.mbcdn|zbcdn)[^\s"'<>\\)]+?\.(?:jpg|jpeg|png|webp)/gi;
        let m;
        while ((m = mbRx.exec(raw)) !== null) pushMb(m[0]);
        if (pages.length > 0) return pages;
    }

    // 6. Bato.to v3x (`const imgHttps = [...]`)
    if (variant.engine === 'bato' && variant.readUrl) {
        logFn(`Estrazione tavole Bato.to...`);
        const raw = await scrapePageRace(variant.readUrl, true);
        const pages = [];
        const seen = new Set();
        const pushBt = (u) => {
            const clean = String(u || '').replace(/\\+/g, '').trim();
            if (!clean.startsWith('http') || seen.has(clean) || /avatar|logo|banner/i.test(clean)) return;
            seen.add(clean);
            pages.push({ displayUrl: buildWsrvScanUrl(clean, 92), rawUrl: clean, fullHd: clean });
        };
        const arrMatch = raw.match(/(?:imgHttps|imgHttpLis)\s*=\s*\[([\s\S]*?)\]/i);
        if (arrMatch && arrMatch[1]) {
            (arrMatch[1].match(/"(https?:\/\/[^"]+)"/g) || []).forEach(s => pushBt(s.replace(/"/g, '')));
        }
        if (pages.length === 0) {
            const btRx = /https?:\/\/[^\s"'<>\\)]+?(?:mbimg|bato|mbbcdn|zbimg)[^\s"'<>\\)]+?\.(?:jpg|jpeg|png|webp)(?:\?[^\s"'<>\\)]*)?/gi;
            let m;
            while ((m = btRx.exec(raw)) !== null) pushBt(m[0]);
        }
        if (pages.length > 0) return pages;
    }

    // 7. NovelCool (ITA & ENG — vista tutte le pagine `10-1.html`)
    if (variant.engine === 'novelcool' && variant.readUrl) {
        logFn(`Estrazione tavole ${variant.engineLabel}...`);
        const baseChap = variant.readUrl.replace(/\/+$/, '');
        let raw = '';
        try {
            raw = await scrapePageRace(`${baseChap}/10-1.html`, true);
        } catch (_) {
            raw = await scrapePageRace(variant.readUrl, true);
        }
        const pages = [];
        const seen = new Set();
        const rx = /https?:\/\/(?:pic|img)[0-9.]*\.novelcool\.com\/[^\s"'<>\\)]+?\.(?:jpg|jpeg|png|webp)/gi;
        let m;
        while ((m = rx.exec(raw)) !== null) {
            const u = m[0];
            if (!u.includes('/logo/') && !seen.has(u)) {
                seen.add(u);
                pages.push({ displayUrl: buildWsrvScanUrl(u, 92), rawUrl: u, fullHd: u });
            }
        }
        if (pages.length > 0) return pages;
    }

    // 8. WeebCentral HD Extractor
    if (variant.engine === 'weebcentral' && (variant.wcChapterId || variant.readUrl)) {
        logFn(`Estrazione tavole HD da WeebCentral...`);
        const wcId = variant.wcChapterId || (variant.readUrl.match(/\/chapters\/([0-9A-Z]+)/i)?.[1] || '');
        const imgEndpoint = wcId
            ? `https://weebcentral.com/chapters/${wcId}/images?is_prev=False&current_page=1&reading_style=long_strip`
            : stripMangaReadAnchors(variant.readUrl);

        let raw = '';
        try {
            raw = await scrapePageRace(imgEndpoint, true);
        } catch (_) {
            if (variant.readUrl) raw = await scrapePageRace(stripMangaReadAnchors(variant.readUrl), true);
        }

        const pages = [];
        const seen = new Set();
        const pushWc = (u) => {
            const clean = String(u || '').replace(/\\+/g, '').trim();
            if (!clean.startsWith('http') || seen.has(clean)) return;
            if (/logo|avatar|favicon|banner|brand|icon|thumb/i.test(clean)) return;
            if (!/\.(?:png|jpg|jpeg|webp)(\?.*)?$/i.test(clean)) return;
            seen.add(clean);
            pages.push({ displayUrl: buildWsrvScanUrl(clean, 94), rawUrl: clean, fullHd: clean });
        };

        const srcRx = /(?:src|data-src)=["'](https?:\/\/[^"'\s<>]+?\.(?:png|jpg|jpeg|webp)(?:\?[^"'\s<>]*)?)["']/gi;
        let m;
        while ((m = srcRx.exec(raw)) !== null) pushWc(m[1]);
        if (pages.length === 0) {
            const mdRx = /https?:\/\/[^\s)"'<>\\]+?\.(?:png|jpg|jpeg|webp)(?:\?[^\s)"'<>\\]*)?/gi;
            while ((m = mdRx.exec(raw)) !== null) pushWc(m[0]);
        }
        if (pages.length > 0) return pages;
    }

    // 9. NatoManga / MangaKakalot / Link Diretto Scan Extractor
    if (variant.engine === 'natomanga' && variant.readUrl) {
        logFn(`Estrazione tavole NatoManga...`);
        const raw = await scrapePageRace(stripMangaReadAnchors(variant.readUrl), true);
        const pages = [];
        const seen = new Set();
        const pushNato = (u) => {
            const clean = String(u || '').replace(/\\+/g, '').trim();
            if (!clean.startsWith('http') || seen.has(clean)) return;
            if (/logo|avatar|favicon|banner|themes|icon|loading/i.test(clean)) return;
            if (!/\.(?:jpg|jpeg|png|webp)(\?.*)?$/i.test(clean)) return;
            seen.add(clean);
            pages.push({ displayUrl: buildWsrvScanUrl(clean, 92), rawUrl: clean, fullHd: clean });
        };
        const imgRx = /(?:data-src|src)=["'](https?:\/\/[^"'\s<>]+?\.(?:jpg|jpeg|png|webp)(?:\?[^"'\s<>]*)?)["']/gi;
        let m;
        while ((m = imgRx.exec(raw)) !== null) pushNato(m[1]);
        if (pages.length === 0) {
            const mdRx = /https?:\/\/[^\s)"'<>\\]+?\.(?:jpg|jpeg|png|webp)(?:\?[^\s)"'<>\\]*)?/gi;
            while ((m = mdRx.exec(raw)) !== null) pushNato(m[0]);
        }
        if (pages.length > 0) return pages;
    }

    // 10. Universal Madara & Manhwa 18+ Page Extractor (MangaDistrict, Manga18.club, Manhwa18, Toonily, MangaRead, HariManga, ManhuaPlus, AquaManga)
    if (variant.engine === 'madara' && variant.readUrl) {
        logFn(`Estrazione tavole HD da ${variant.engineLabel}...`);
        const cleanTarget = stripMangaReadAnchors(variant.readUrl);
        const listTarget = cleanTarget.includes('?') ? cleanTarget : `${cleanTarget.replace(/\/+$/, '')}/?style=list`;
        let raw = '';
        try {
            raw = await scrapePageRace(listTarget, true);
        } catch (_) {
            raw = await scrapePageRace(cleanTarget, true);
        }

        const pages = [];
        const seen = new Set();
        const pushMadaraImg = (u) => {
            const clean = String(u || '').replace(/\\+/g, '').trim();
            if (!clean.startsWith('http') || seen.has(clean)) return;
            if (/logo|avatar|favicon|banner|icon|loading|spinner|ads|gravatar|discord|patreon|ko-fi|cropped-|150x150|300x/i.test(clean)) return;
            if (!/\.(?:jpg|jpeg|png|webp)(\?[^"'\s<>)]*)?$/i.test(clean)) return;
            seen.add(clean);
            pages.push({ displayUrl: buildWsrvScanUrl(clean, 93), rawUrl: clean, fullHd: clean });
        };

        // Priorità 1: Tag `<img class="wp-manga-chapter-img" data-src="..." / src="...">` (standard WordPress Madara)
        const wpImgRx = /<img[^>]+wp-manga-chapter-img[^>]+>/gi;
        let tagMatch;
        while ((tagMatch = wpImgRx.exec(raw)) !== null) {
            const tag = tagMatch[0];
            const attrM = tag.match(/(?:data-src|data-lazy-src|data-cfsrc|src)=["']\s*(https?:\/\/[^"'\s<>]+)["']/i);
            if (attrM && attrM[1]) pushMadaraImg(attrM[1]);
        }

        // Priorità 2: Contenitore `.reading-content` / `chapter-content` / array JS (`chapter_preloaded_images`)
        if (pages.length === 0) {
            const preloadArr = raw.match(/chapter_preloaded_images\s*=\s*\[([\s\S]*?)\]/i);
            if (preloadArr && preloadArr[1]) {
                (preloadArr[1].match(/https?:\\?\/\\?\/[^"'\s\]]+/gi) || []).forEach(s => pushMadaraImg(s.replace(/\\\//g, '/')));
            }
        }

        // Priorità 3: Qualsiasi `data-src` / `data-lazy-src` / `src` di tavole capitolo o Markdown Jina
        if (pages.length === 0) {
            const genericAttrRx = /(?:data-src|data-lazy-src|data-original|src)=["']\s*(https?:\/\/[^"'\s<>]+?\.(?:jpg|jpeg|png|webp)(?:\?[^"'\s<>]*)?)\s*["']/gi;
            let gm;
            while ((gm = genericAttrRx.exec(raw)) !== null) {
                if (/WP-manga|uploads\/manga|chapters|chapter-|cdn|manhwa|webtoon|media|img/i.test(gm[1])) {
                    pushMadaraImg(gm[1]);
                }
            }
        }
        if (pages.length === 0) {
            const mdImgRx = /!\[[^\]]*\]\((https?:\/\/[^)\s]+?\.(?:jpg|jpeg|png|webp)(?:\?[^)\s]*)?)\)/gi;
            let mm;
            while ((mm = mdImgRx.exec(raw)) !== null) pushMadaraImg(mm[1]);
        }

        if (pages.length > 0) return pages;
    }

    return [];
}


