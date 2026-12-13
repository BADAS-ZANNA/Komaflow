# KomaFlow v13.0 Endgame — Universal Manga & Webtoon Reader (Edizione Modulare GitHub Pages)

Lettore Manga, Manhwa & Webtoon OLED Multi-Motore, Offline-First e Zero-Server per **GitHub Pages** e **Chrome WebAPK / PWABuilder**.

## Salvaguardia Dati & Retrocompatibilità
- **Chiave `localStorage` storica invariata:** `komaflow_v6_universal_store` (zero perdita di manga, capitoli, pagine esatte, tag e note).
- **Database Offline invariato:** IndexedDB `komaflow_offline_db_v1` (volumi e capitoli scaricati offline + export `.CBZ` e `.PDF` Kindle).
- **Auto-Fusione Titoli Troncati:** unisce automaticamente eventuali schede con titolo tagliato a 23 caratteri da MangaWorld (es. `Guar` vs `Guard`) preservando sempre il capitolo più alto letto.

## Struttura Modulare del Repository
- `index.html` — Shell UI leggera + script di auto-sblocco cache (`?reset=1`) + editor rapido segnalibro (`✏️`).
- `manifest.json` — Manifesto PWA standalone per installazione nativa Android/iOS/Desktop.
- `sw.js` — Service Worker **Network-First** per file locali (aggiornamenti istantanei ad ogni commit su GitHub + funzionamento completo Offline).
- `css/styles.css` — Tema OLED nero puro, filtro Carta Giapponese Tankōbon, 4 accenti colore e Modalità E-Ink Alto Contrasto.
- `js/data.js` — Mappe UUID MangaDex/WeebCentral/MangaPlus, alias internazionali, libreria base e catalogo di 43+ fonti.
- `js/core.js` — Stato corazzato anti-saturazione 5MB, Ricerca Universale su 6 cataloghi live (inclusi `mangaworld.me`, `mangaworldadult.org` e `mangadistrict.com`), 39+ categorie Esplora, Consigliati, Calendario e Sync QR/Cloud/Gist/AniList.
- `js/engines.js` — **7 Famiglie di Estrattori Paralleli** con isolamento rigoroso dello slug (zero inquinamento da sidebar) e riparazione titoli troncati:
  1. MangaDex API v5 (`limit=100` + `/aggregate` completo IT/EN)
  2. MangaWorld (`.me`) & MangaWorldAdult (`.org`) (`?style=list`)
  3. MangaPill HD
  4. WeebCentral HD & NatoManga
  5. MangaKatana & MangaBuddy
  6. Bato.to (IT/EN), NovelCool (IT/EN) & Server NAS Komga/Kavita
  7. **Manhwa & 18+ Multi-Hub** (MangaDistrict `/series/`, Manga18.club, Manhwa18.cc, Toonily, MangaRead HD, HariManga, ManhuaPlus, AquaManga, ManhwaFull)
- `js/reader.js` — Lettore OLED **Sticky-Source** (blocca lingua e fonte attiva senza passaggi casuali all'inglese), zero capitoli fantasma, indicizzazione completa in background, Auto-Crop, Auto-Stitch doppie tavole, Guided Panel-Zoom, Giroscopio Tilt-to-Scroll e Galleria Momenti Epici.
- `js/pro-features.js` — Passaporto Lettore `@Nickname` con Sfida Mensile, Medaglie ed export Card PNG HD (1080x1350), Link Magici `#kfshare=`, Codice Cloud 1-Tap & WebRTC P2P Serverless, Traduzione Automatica Pagina Intera (`🌐 Pagina ITA`), Doppiaggio Vignette Multi-Voce (`🎭 Voce`), Modalità Maratona (`♾️ Binge`), Comparatore Risoluzione Fonti (`⚖️ Confronta`), Mappa Saghe (`🗺️`) e Ricerca Capitolo da Scena/Citazione (`🔎`).

## Come Aggiornare su GitHub
1. Estrai lo `.ZIP` sul dispositivo.
2. Carica file e cartelle (`index.html`, `manifest.json`, `sw.js`, `README.md`, `css/`, `js/`) nella root del repository GitHub e premi **Commit changes**.
3. Attendi ~60 secondi: la WebAPK installata da Chrome si aggiornerà automaticamente all'apertura.


## Novità v12.7
- **Capitolo protetto**: il lettore ora spiega il motivo reale (protezione anti-bot del sito oppure proxy pubblici non raggiungibili) e propone l'attivazione del **ponte personale Cloudflare Worker** (gratuito). Guida passo-passo e pulsante **Testa ponte** in *App/JSON*. Il Worker generato accetta solo richieste dalla tua app e solo verso i siti manga noti.
- **Sicurezza**: escape HTML sui link `#kfshare=`; sanitizzazione di link condivisi, codici cloud, import JSON e Gist; token (`gistToken`, `anilistToken`, `komgaApiKey`) salvati in una chiave separata (`komaflow_secrets_v1`) e mai inclusi in backup, Gist o copia standalone.
- **Offline vero**: Tailwind compilato in `css/tailwind.css` (niente più CDN a runtime) e Lucide incluso in `vendor/`. Uscita di emergenza: apri l'app con `?tw=cdn`.
- **Service Worker**: rimosso il vecchio SW incorporato in `core.js`; `sw.js` network-first con timeout di 3,5 s e cache versionata.
- **PWA**: icone PNG vere (192, 512, maskable), `id`, `lang`, `categories` nel manifest.
- **Diagnostica** in *App/JSON*: ultimi errori, ultimo blocco di lettura, spazio usato.
- Etichette `aria-label` automatiche per i pulsanti con sole icone.

### Rigenerare Tailwind (solo se aggiungi nuove classi)
`npm i tailwindcss@3.4.17` e poi `npx tailwindcss -c tailwind.config.js -i in.css -o css/tailwind.css --minify` (config e `in.css` sono nella cartella `tools/`).


## Novità v12.8
- **🌐 Capitolo ITA**: traduce l'intero capitolo (non più una pagina alla volta). Parte dalla pagina che stai leggendo, lavora in background su tutte le tavole e passa da sola al capitolo successivo finché non la spegni. Per capitoli lunghi conviene una chiave gratuita personale di ocr.space (campo in *App/JSON*).
- **HD di default**: MangaDex non usa più il formato "risparmio dati" a meno che non attivi Ultra Data Saver.
- **Fonti italiane**: nuovo nodo Jina con browser reale per superare controlli anti-bot e pagine d'età; in *App/JSON → Diagnostica* il pulsante **Testa fonti** mostra, nodo per nodo, cosa risponde ogni sito.


## Novità v12.9 Turbo (Velocità Istantanea & Sblocco MangaWorldAdult 2026)
- **⚡ Motore di Rete Turbo a 2 Stadi con `AbortController`**: i nodi veloci (Worker Cloudflare, Jina Fast, CodeTabs, CorsProxy, AllOrigins, cors.eu.org) partono subito con timeout snello (~5s) e appena il primo risponde **annullano all'istante** tutte le altre connessioni pendenti. Eliminato il collo di bottiglia da 23 secondi di `Jina-browser` che bloccava ogni richiesta fallita.
- **🚀 Apertura Capitoli ITA-First (Zero Saturazione TCP)**: quando apri un capitolo con priorità Italiano, KomaFlow dedica il 100% della banda a MangaWorld/MangaWorldAdult e MangaDex ITA; se trova il capitolo in italiano lo apre **immediatamente** senza aspettare i 5 motori inglesi.
- **🔞 Sblocco MangaWorldAdult (`www.mangaworldadult.org`) + Nuovi Selettori fine 2026**:
  - Dizionario verificato a 0ms per le serie 18+ (incluso *Hypnotist Security Guard* → `/manga/4694/hypnotist-security-guar`) + troncamento automatico query a 22 caratteri per aggirare il taglio titoli nel database di MangaWorldAdult.
  - Nuovo estrattore capitoli e tavole compatibile col restyling di fine 2026 (`/read/<hash>/1`, `page-image`, hydration JSON `"pages":[...]`, qualsiasi CDN `/chapters/`) e fix URL `cdn.mangaworldadult.*`.
  - Il codice generato per il **Cloudflare Worker v12.9** invia automaticamente i cookie di verifica età + `Referer: https://www.mangaworldadult.org/` e serve direttamente anche le tavole CDN protette.
- **🌐 Traduzione Capitolo con Coda Dinamica**: se scorri avanti mentre la traduzione è in corso, la pagina attualmente visibile salta automaticamente in cima alla coda OCR.


## Novità v13.0 Endgame (Tutti e 5 gli Upgrade + Radar Domini Futuri)
1. **Auto-Update "Zero-Touch" (`version.json` + `updateViaCache: 'none'`)**: non serve più aprire `?reset=1` dopo un commit su GitHub. All'avvio e al ritorno nell'app, KomaFlow interroga `version.json` fuori-cache; se trova una versione nuova pulisce la vecchia shell preservando manga, offline e copertine (e se stai leggendo un capitolo aspetta che tu lo chiuda prima di ricaricare).
2. **Cloud Sync Gist "Anti-Conflitto" (Smart Merge per singolo manga)**: sia *Salva su Cloud* sia *Ripristina da Cloud* uniscono i progressi manga per manga tra PC e Smartphone (mantiene sempre il capitolo/pagina più avanzato, unisce tag, note, momenti epici e statistiche senza mai sovrascrivere i capitoli letti sull'altro dispositivo).
3. **Scudo RAM GPU per Webtoon & Maratone Binge**: oltre le 30 tavole, congela automaticamente la memoria grafica delle immagini lontane dalla schermata mantenendo l'altezza al pixel (zero salti di scroll) e le riattiva istantaneamente se torni indietro.
4. **Bundle Icone Lucide Tree-Shaken (-344 KB)**: `vendor/lucide.min.js` ridotto da 356 KB a ~11 KB con le sole icone utilizzate dall'app e scansione DOM mirata per contenitore (`root`).
5. **Cache Persistente Traduzioni OCR in IndexedDB (`komaflow_ocr_cache_v1`)**: i balloon tradotti da `🌐 Capitolo ITA` e `🎭 Voce` vengono salvati su disco nel browser; riaprendo il capitolo anche giorni dopo compaiono a 0ms senza consumare quota `ocr.space`.
6. **Auto-Regolazione Domini Futuri (MangaWorld + MangaWorldAdult)**: apprende automaticamente i nuovi suffissi TLD dai redirect HTTP (`x-kf-final-url`), dagli header canonical/Jina, dai link incollati e — in caso di oscuramento improvviso — interroga in autonomia gli indici pubblici GitHub della community (Keiyoushi/Mangayomi) e scansiona i nuovi TLD candidati.
