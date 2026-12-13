# KomaFlow v12.8.3 — Universal Manga & Webtoon Reader (Edizione Modulare GitHub Pages)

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


## Novità v12.8.3 (Ripristino Completo Fonti Italiane)
- **Ripristino domini MangaWorld & MangaWorldAdult**: `www.mangaworld.mx` (con fallback automatico `.ac` / `.bz` / `.so`) ripristinato come mirror principale per il catalogo classico, mentre `www.mangaworldadult.org` + i mirror `.me` e `.nz` vengono usati in catena per il catalogo 18+. Migrazione automatica delle vecchie URL salvate in `localStorage` senza perdere alcun capitolo letto.
- **Fix parser capitoli MangaWorld (`/read/<hash>/1` e multi-strato)**: corretta l'espressione regolare che scartava i link capitolo terminanti con `/1`, `/` o `?style=...`; aggiunto estrattore a 3 strati (HTML, Jina Markdown e prossimità) + auto-guarigione live tramite `/archive?keyword=...` se un vecchio ID non risponde.
- **Fix CDN immagini MangaWorldAdult**: corretta la normalizzazione URL che trasformava `cdn.mangaworldadult.*` in un dominio non valido (`cdn.www.mangaworldadult.org`).
- **Filtro Anti-Falso-200 su `scrapePageRace`**: ora intercetta le pagine challenge Cloudflare sia in HTML (`<title>Just a moment...`) sia in Jina Markdown (`Title: Just a moment...` / `Un momento...` / errori upstream 4xx-5xx), impedendo ai nodi bloccati di battere `Jina-browser` o il tuo Cloudflare Worker.
- **Ripristino NovelCool ITA, Bato.to ITA e MangaDex ITA**: rimosso il filtro slug errato che bloccava i capitoli `/chapter/Capitolo-X/...` su `it.novelcool.com`, aggiunta ricerca dedicata `&lang=it` su Bato.to e feed italiano dedicato (`includeExternalUrl=0`) su MangaDex.
- **Worker Cloudflare v12.8.3**: aggiunti cookie automatici di superamento gate 18+ per i domini MangaWorld.
