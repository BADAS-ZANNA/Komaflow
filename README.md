# KomaFlow v12.2 — Edizione Modulare GitHub Pages

Architettura scomposta, leggera e anti-crash per **GitHub Pages** e **WebAPK / PWABuilder**.
Mantiene intatta al 100% la chiave di salvataggio storica `komaflow_v6_universal_store` e i capitoli salvati in IndexedDB.

## Struttura dei File
- `index.html` — Interfaccia leggera + Auto-guarigione cache Service Worker
- `manifest.json` — Manifesto ufficiale PWA / Android WebAPK
- `sw.js` — Service Worker *Network-First* (aggiornamenti immediati + modalità Offline)
- `css/styles.css` — Stili OLED, Carta Tankōbon, Temi & Modalità E-Ink
- `js/data.js` — Mappe UUID, Alias, Libreria base e Catalogo 38+ Fonti
- `js/core.js` — Stato corazzato, Libreria, 41 Categorie Esplora, Consigliati, Calendario e Sync
- `js/engines.js` — 6 Famiglie di Estrattori Indipendenti con isolamento rigoroso dello slug
- `js/reader.js` — Lettore OLED Sticky-Source (ITA->ENG), Offline Vault, .CBZ/.PDF, Auto-Crop, Stitch, Vignette & Tilt
- `js/pro-features.js` — Passaporto Lettore PNG, Link Magici `#kfshare=`, Cloud Code & WebRTC P2P, Auto-Page ITA, Doppiaggio Multi-Voce, Binge Infinito, Comparatore Fonti, Saghe & Trova Scena
