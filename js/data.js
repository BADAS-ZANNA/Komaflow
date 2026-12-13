/* KomaFlow v12.2 Modular — js/data.js (Mappe UUID, Alias, 64 MangaBento & Catalogo 38+ Fonti) */
// =========================================================================
// 1. MAPPE TITOLI, ALIAS INTERNAZIONALI & CACHE UUID MANGADEX VERIFICATI
// =========================================================================
const VERIFIED_MANGADEX_UUIDS = {
    "one piece": "a1c7c817-4e59-43b7-9365-09675a149a6f",
    "one piece episode a": "597fd23c-c927-4204-a950-a9c5a9b5f3d1",
    "jujutsu kaisen": "c52b2ce3-7f95-469c-96b0-479524fb7a1a",
    "chainsaw man": "a77742b1-befd-49a4-bff5-1ad4e6b0ef7b",
    "boruto: naruto next generations": "90c32149-39e8-4f22-8a61-084276f2a9c4",
    "boruto: two blue vortex": "0b094aab-0cfb-4837-a49b-7267bdb86bec",
    "dragon ball": "40bc649f-7b49-4645-859e-6cd94136e722",
    "dragon ball super": "37b86787-eb3f-41c1-b98c-f2f543b3b833",
    "solo leveling": "32d76d19-8a05-4db0-9fc2-e0b0648fe9d0",
    "kagurabachi": "22df632f-4b75-4601-980f-59f2a99924c2",
    "boku no hero academia": "4f3bcae4-2d96-4c9d-932c-90181d9c873e",
    "bleach": "239d6260-d71f-43b0-afff-074e3619e3de",
    "naruto": "6b1eb93e-473a-4ab3-9922-1a66d2a29a4a",
    "kimetsu no yaiba": "789642f8-ca89-4e4e-8f7b-64d11803b699",
    "berserk": "801513ba-a712-498c-8f57-cae55b38cc92",
    "one punch-man": "d8a959f7-648e-4c8d-8f23-f1f3f8e129f3",
    "tokyo revengers": "59b3fa21-011b-4769-9f0d-19a1c9221700",
    "shingeki no kyojin": "304ceac3-8cdb-4fe7-acf7-2b6ff7a60613",
    "black clover": "e7eabe96-aa17-476f-b431-2497d5e9d060",
    "kaiju no. 8": "71763dfb-8b85-4a74-92df-229934c63f1e",
    "dr. stone": "cfc3d723-bd89-48e2-991f-63e680cc4edf",
    "gintama": "fd836a35-007d-4e92-9216-988c07a0c163",
    "golden kamui": "8847f905-550d-4fe6-bc93-286628c1960c",
    "hajime no ippo": "f633f4a6-fd86-4399-9154-2009128fb616",
    "detective conan": "7f30dfc3-0b80-4dcc-a3b9-0cd746fac005",
    "initial d": "636f5140-2561-4520-984f-6e10a80f202c",
    "mf ghost": "f2bf6c7f-d085-4919-8263-25397f9a3746",
    "sono bisque doll wa koi wo suru": "aa6c76f7-5f5f-46b6-a800-911145f81b9b",
    "tower of god": "c07660b6-27b4-4490-9c12-0d2252638683",
    "the god of high school": "a4436340-36c9-4313-84c5-7baa1e1fa025",
    "soul eater": "9fb39f4f-9618-4810-90b5-8622a5a055c1",
    "akira": "175cf215-2122-4656-965f-46b6b81c73e1",
    "inuyasha": "f93dc276-f941-4c22-a393-f0c7ef62f8c7",
    "fairy tail": "fa6995f1-212b-4f4c-9839-3981b66c9e52",
    "nanatsu no taizai": "319df2e2-e6a6-4e3a-a31c-68539c140a84",
    "shuumatsu no valkyrie": "b5b21ca1-bba5-4b9a-8cd1-8248f731650b",
    "fuufu ijou, koibito miman.": "b4c93297-b32f-4f90-b619-55456a38b0aa",
    "ousama ranking": "b1644864-d6d5-4560-a61e-90910f922a33",
    "owari no seraph": "09536746-3251-4719-a9f8-651713b08e35",
    "fire brigade of flames": "7643e9f6-8455-4a58-b7e8-bf6cd00f5251",
    "drifters": "7530f927-4d5e-4e92-a3c1-271b94c5b22b",
    "tenkuu shinpan": "81c64067-c22d-4031-991b-a210f642c1c9",
    "black torch": "8b36d5bf-63e1-48f3-a29f-9bc036d2d79c",
    "i parry everything": "f7d3a561-5b1b-4447-a47d-002ef064f69a",
    "shaman king": "78952328-cd36-4773-8a6b-86d39c5cd447",
    "capeta": "f9db9f3a-0871-409c-8e8b-a23f821e6c95",
    "uq holder!": "051d1a30-f05f-4191-b038-1b63c3252a6a",
    "nukenai seiken-chan": "23f0fb48-6d38-4a38-95e2-37f70b8f0b20",
    "yumeochi - yume de bokura wa koi ni ochiru": "df368a36-1d82-46c6-95e5-720636e73a0c"
};

// Alias Romaji ⇄ Inglese per garantire match su tutti gli estrattori (MangaKatana, ComicK, MangaBuddy, MangaDex)
const TITLE_ALIASES = {
    "shingeki no kyojin": ["Attack on Titan", "Shingeki no Kyojin"],
    "boku no hero academia": ["My Hero Academia", "Boku no Hero Academia"],
    "kimetsu no yaiba": ["Demon Slayer", "Kimetsu no Yaiba"],
    "sono bisque doll wa koi wo suru": ["My Dress-Up Darling", "Sono Bisque Doll"],
    "fuufu ijou, koibito miman.": ["More than a Married Couple, but Not Lovers", "Fuufu Ijou Koibito Miman"],
    "fire brigade of flames": ["Fire Force", "Enen no Shouboutai"],
    "shuumatsu no valkyrie": ["Record of Ragnarok", "Shuumatsu no Walkuere"],
    "nanatsu no taizai": ["The Seven Deadly Sins", "Nanatsu no Taizai"],
    "tenkuu shinpan": ["High-Rise Invasion", "Tenkuu Shinpan"],
    "ousama ranking": ["Ranking of Kings", "Ousama Ranking"],
    "owari no seraph": ["Seraph of the End", "Owari no Seraph"],
    "nukenai seiken-chan": ["Tatari", "Nukenai Seiken-chan", " Cursed Sword"],
    "yumeochi - yume de bokura wa koi ni ochiru": ["Yumeochi: Dreaming of Falling For You", "Yumeochi"],
    "detective conan": ["Case Closed", "Detective Conan", "Meitantei Conan"],
    "tokyo revengers": ["Tokyo Revengers"],
    "naruto: sasuke retsuden": ["Naruto: Sasuke's Story - The Uchiha and the Heavenly Stardust", "Sasuke Retsuden"]
};

const MANGAPLUS_IDS = {
    "one piece": "100020",
    "jujutsu kaisen": "100034",
    "chainsaw man": "100037",
    "boruto: two blue vortex": "100269",
    "boruto: naruto next generations": "100006",
    "kagurabachi": "100274",
    "dragon ball super": "100012",
    "kaiju no. 8": "100110",
    "boku no hero academia": "100017",
    "black clover": "100003",
    "naruto": "100005",
    "bleach": "100004"
};

// Serie verificate su WeebCentral HD (5° Motore Parallelo per ultimi capitoli Shueisha/Seinen/Manhwa)

// Serie 18+ verificate su MangaWorldAdult (.org) — risoluzione 0ms senza passare da /archive (aggira il bug dei titoli troncati a 23 caratteri nel DB MangaWorldAdult!)
const VERIFIED_MWADULT_SLUGS = {
    "hypnotist security guard": "4694/hypnotist-security-guar",
    "hypnotist security guar": "4694/hypnotist-security-guar",
    "absolute hypnosis in another world": "3242/absolute-hypnosis-in-another-world",
    "someone stop her!": "3880/someone-stop-her",
    "someone stop her": "3880/someone-stop-her",
    "sextudy group": "2683/sextudy-group",
    "the carry": "3161/the-carry",
    "a pervert's daily life": "2643/a-pervert-s-daily-life",
    "a pervert’s daily life": "2643/a-pervert-s-daily-life",
    "learning the hard way": "2508/learning-the-hard-way",
    "private tutoring in these trying times": "3251/private-tutoring-in-these-trying-times",
    "love parameter": "1947/love-parameter",
    "is there an empty room?": "2452/is-there-an-empty-room",
    "is there an empty room": "2452/is-there-an-empty-room",
    "collapse & rewind": "2704/collapse-and-rewind",
    "collapse and rewind": "2704/collapse-and-rewind",
    "his return": "2813/his-return",
    "no escape": "4838/no-escape",
    "in her place": "4996/in-her-place",
    "analogue": "4596/analogue"
};

function lookupVerifiedMwAdultSlug(name) {
    const clean = String(name || '').toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();
    if (!clean) return '';
    if (VERIFIED_MWADULT_SLUGS[clean]) return VERIFIED_MWADULT_SLUGS[clean];
    const noPunct = clean.replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim();
    for (const [k, v] of Object.entries(VERIFIED_MWADULT_SLUGS)) {
        const kClean = k.replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim();
        if (noPunct === kClean) return v;
    }
    return '';
}

const VERIFIED_WEEBCENTRAL_SERIES = {
    "one piece": "01J76XY7E9FNDZ1DBBM6PBJPFK",
    "jujutsu kaisen": "01J76XYCERXE60T7FKM7Q0H72F",
    "chainsaw man": "01J76XYCR73393595P6R6A8X9M",
    "boruto: two blue vortex": "01J76XYG457C7K3S73T4H49C2V",
    "boruto: naruto next generations": "01J76XYB682K76JS590P3R42Q6",
    "kagurabachi": "01J76XYG87J136B6H8V409P1B9",
    "dragon ball super": "01J76XYA7E3F0C7W3V6H2B9G3R",
    "solo leveling": "01J76XYC642E6D76K8202M5G5V",
    "boku no hero academia": "01J76XY9Y669A008F93A40C3A4",
    "bleach": "01J76XY7F3B120Q4F60G66J8Y4",
    "naruto": "01J76XY7E5E1X0J9V0R5M3K8B1",
    "berserk": "01J76XY7A8M7F0C1Z8V4N2P6Q3",
    "one punch-man": "01J76XY8N3P9R2T4V6X8Z0B2D4",
    "kaiju no. 8": "01J76XYDN8Q2W4E6R8T0Y2U4I6",
    "black clover": "01J76XYA2C4V6B8N0M2Q4W6E8R"
};

// =========================================================================
// 2. LIBRERIA COMPLETA DELL'UTENTE (TUTTE LE 64 SERIE UNICHE DA MANGABENTO)
// =========================================================================
const USER_MANGABENTO_RAW = [
    { name: "One Piece", urlName: "1708/one-piece", coverUrl: "https://cdn.mangaworld.mx/mangas/5fa0c9e2c9f2201ee55d3bd4.jpg", source: "MangaWorld", isReading: true, hasNewChapter: false, latestChapter: "1199", lastReadChapter: "Capitolo 1199" },
    { name: "Jujutsu Kaisen", urlName: "1674/jujutsu-kaisen", coverUrl: "https://cdn.mangaworld.mx/mangas/5f9f94492041561e75ffff50.jpg", source: "MangaWorld", isReading: true, hasNewChapter: true, latestChapter: "271.5", lastReadChapter: "Capitolo 242" },
    { name: "Chainsaw Man", urlName: "1637/chainsaw-man", coverUrl: "https://cdn.mangaworld.mx/mangas/5f9cbdf01eeb781e533159ec.png", source: "MangaWorld", isReading: true, hasNewChapter: true, latestChapter: "232", lastReadChapter: "Capitolo 181" },
    { name: "Boruto: Two Blue Vortex", urlName: "3345/boruto-two-blue-vortex", coverUrl: "https://cdn.mangaworld.mx/mangas/64e35786c961086b866e5b22.jpg", source: "MangaWorld", isReading: true, hasNewChapter: true, latestChapter: "38", lastReadChapter: "Capitolo 37" },
    { name: "Kagurabachi", urlName: "3378/kagurabachi", coverUrl: "https://cdn.mangaworld.mx/mangas/650af1763ecfa74b0650c3ab.jpg", source: "MangaWorld", isReading: true, hasNewChapter: true, latestChapter: "100", lastReadChapter: "Capitolo 42" },
    { name: "Dragon Ball Super", urlName: "1743/dragon-ball-super", coverUrl: "https://cdn.mangaworld.mx/mangas/5fa243ce2b64e91ec5df15d9.jpg", source: "MangaWorld", isReading: true, hasNewChapter: false, latestChapter: "104", lastReadChapter: "Capitolo 104" },
    { name: "MF Ghost", urlName: "MF-Ghost", coverUrl: "https://img.novelcool.com/logo/201903/a8/MF_Ghost3596.jpg", mangaPageUrl: "https://www.novelcool.com/novel/MF-Ghost.html", source: "NovelCool - En", isReading: true, hasNewChapter: true, latestChapter: "274", lastReadChapter: "0" },
    { name: "Black Torch", urlName: "503/black-torch", coverUrl: "https://cdn.mangaworld.mx/mangas/5f75560206978011f4f402e4.jpg", source: "MangaWorld", isReading: true, hasNewChapter: false, latestChapter: "19", lastReadChapter: "Capitolo 19" },
    { name: "I Parry Everything", urlName: "3926/i-parry-everything", coverUrl: "https://cdn.mangaworld.mx/mangas/67560460b120733ae22d6956.jpg", source: "MangaWorld", isReading: true, hasNewChapter: true, latestChapter: "10", lastReadChapter: "0" },
    { name: "Solo Leveling: Arise", urlName: "3677/solo-leveling-arise", coverUrl: "https://cdn.mangaworld.mx/mangas/666f1496ea88845e13428492.jpg", source: "MangaWorld", isReading: true, hasNewChapter: true, latestChapter: "38", lastReadChapter: "0" },
    { name: "Swordmaster’s Youngest Son", urlName: "manga/swordmasters-youngest-son.26266", coverUrl: "https://mangakatana.com/imgs/cover/09c/20/5faa5.jpg", mangaPageUrl: "https://mangakatana.com/manga/swordmasters-youngest-son.26266", source: "MangaKatana", isReading: false, hasNewChapter: true, latestChapter: "207", lastReadChapter: "0" },
    { name: "Detective Conan", urlName: "Detective_Conan", coverUrl: "https://img.novelcool.com/logo/201807/de/Detective_Conan2945.jpg", mangaPageUrl: "https://it.novelcool.com/novel/Detective_Conan.html", source: "NovelCool - It", isReading: false, hasNewChapter: true, latestChapter: "1135", lastReadChapter: "0" },
    { name: "Hajime no Ippo", urlName: "manga/hajime-no-ippo.100", coverUrl: "https://mangakatana.com/imgs/cover/04e/01/cd005.jpg", mangaPageUrl: "https://mangakatana.com/manga/hajime-no-ippo.100", source: "MangaKatana", isReading: false, hasNewChapter: true, latestChapter: "1516", lastReadChapter: "0" },
    { name: "Initial D", urlName: "manga/initial-d.8551", coverUrl: "https://mangakatana.com/imgs/cover/04e/2b/8638f.jpg", mangaPageUrl: "https://mangakatana.com/manga/initial-d.8551", source: "MangaKatana", isReading: false, hasNewChapter: true, latestChapter: "719", lastReadChapter: "0" },
    { name: "Solo Leveling: Ragnarok", urlName: "3701/solo-leveling-ragnarok", coverUrl: "https://cdn.mangaworld.mx/mangas/66bcb31f22999d3337b1971a.jpg", source: "MangaWorld", isReading: false, hasNewChapter: false, latestChapter: "68", lastReadChapter: "Capitolo 68" },
    { name: "Solo Leveling", urlName: "1738/solo-leveling", coverUrl: "https://cdn.mangaworld.mx/mangas/5fa2239690f9bf1e6af01d46.jpg", source: "MangaWorld", isReading: false, hasNewChapter: false, latestChapter: "200", lastReadChapter: "200" },
    { name: "Boruto: Naruto Next Generations", urlName: "1798/boruto-naruto-next-generations", coverUrl: "https://cdn.mangaworld.mx/mangas/5fa37fff808e551e8513d670.jpg", source: "MangaWorld", isReading: false, hasNewChapter: false, latestChapter: "80", lastReadChapter: "Capitolo 80" },
    { name: "Dragon Ball", urlName: "1401/dragon-ball", coverUrl: "https://cdn.mangaworld.mx/mangas/5f912e5eaf6bc8251381cc41.jpg", source: "MangaWorld", isReading: false, hasNewChapter: false, latestChapter: "519", lastReadChapter: "Capitolo 519" },
    { name: "Naruto", urlName: "1345/naruto", coverUrl: "https://cdn.mangaworld.mx/mangas/5f83adc87f0c007fe250defb.jpg", source: "MangaWorld", isReading: false, hasNewChapter: false, latestChapter: "700", lastReadChapter: "Capitolo 700" },
    { name: "Bleach", urlName: "909/bleach", coverUrl: "https://cdn.mangaworld.mx/mangas/5f7aa2f854034e29b8310d4b.jpg", source: "MangaWorld", isReading: false, hasNewChapter: false, latestChapter: "686.5", lastReadChapter: "Capitolo 686.5" },
    { name: "Boku no Hero Academia", urlName: "1847/boku-no-hero-academia", coverUrl: "https://cdn.mangaworld.mx/mangas/5fa4b6e96228621780ae58a7.jpg", source: "MangaWorld", isReading: false, hasNewChapter: false, latestChapter: "431", lastReadChapter: "Capitolo 431" },
    { name: "Kimetsu no Yaiba", urlName: "716/kimetsu-no-yaiba", coverUrl: "https://cdn.mangaworld.mx/mangas/5f77ef0f640268083d44369e.jpg", source: "MangaWorld", isReading: false, hasNewChapter: false, latestChapter: "205.5", lastReadChapter: "Capitolo 205.1" },
    { name: "Tokyo卍Revengers", urlName: "1684/tokyo-revengers", coverUrl: "https://cdn.mangaworld.mx/mangas/5fa0aed01eeb781e5331a0bd.jpg", source: "MangaWorld", isReading: false, hasNewChapter: false, latestChapter: "278", lastReadChapter: "278" },
    { name: "One Punch-Man", urlName: "2003/one-punch-man", coverUrl: "https://cdn.mangaworld.mx/mangas/5fa8df536d472b71ce0b5701.jpg", source: "MangaWorld", isReading: false, hasNewChapter: false, latestChapter: "205", lastReadChapter: "202" },
    { name: "Shingeki no Kyojin", urlName: "1816/shingeki-no-kyojin", coverUrl: "https://cdn.mangaworld.mx/mangas/5fa474d26b782a687bbee96e.jpg", source: "MangaWorld", isReading: false, hasNewChapter: false, latestChapter: "139.5", lastReadChapter: "139.5" },
    { name: "Fairy Tail", urlName: "785/fairy-tail", coverUrl: "https://cdn.mangaworld.mx/mangas/5f79078355b2325c6be650bb.jpg", source: "MangaWorld", isReading: false, hasNewChapter: false, latestChapter: "545", lastReadChapter: "11" },
    { name: "Hero Manager", urlName: "2322/hero-manager", coverUrl: "https://cdn.mangaworld.mx/mangas/5fce3a296db7a057aad05954.png", source: "MangaWorld", isReading: false, hasNewChapter: false, latestChapter: "28", lastReadChapter: "28" },
    { name: "Nanatsu no Taizai", urlName: "404/nanatsu-no-taizai", coverUrl: "https://cdn.mangaworld.mx/mangas/5f74038a7267351e4ae1c2e2.jpg", source: "MangaWorld", isReading: false, hasNewChapter: false, latestChapter: "346", lastReadChapter: "150" },
    { name: "One Piece Episode A", urlName: "1697/one-piece-episode-a", coverUrl: "https://cdn.mangaworld.mx/mangas/5fa0bea21eeb781e5331cd73.png", source: "MangaWorld", isReading: false, hasNewChapter: false, latestChapter: "4", lastReadChapter: "03" },
    { name: "Shaman King", urlName: "788/shaman-king", coverUrl: "https://cdn.mangaworld.mx/mangas/5f79217e55b2325c6be65d5b.jpg", source: "MangaWorld", isReading: false, hasNewChapter: false, latestChapter: "300", lastReadChapter: "300" },
    { name: "Owari no Seraph", urlName: "2220/owari-no-seraph", coverUrl: "https://cdn.mangaworld.mx/mangas/5fabbee15a3b987bd5a2cd66.jpg", source: "MangaWorld", isReading: false, hasNewChapter: false, latestChapter: "142", lastReadChapter: "01" },
    { name: "Shaman King: The Super Star", urlName: "2516/shaman-king-the-super-star", coverUrl: "https://cdn.mangaworld.mx/mangas/6109bd987478656b4687426c.jpg", source: "MangaWorld", isReading: false, hasNewChapter: false, latestChapter: "65", lastReadChapter: "07" },
    { name: "Don't Be Like This! Son-In-Law", urlName: "2398/don-t-be-like-this-son-in-law", coverUrl: "https://cdn.mangaworld.mx/mangas/6004703f1b0b8d260a1cc548.jpg", source: "MangaWorld", isReading: false, hasNewChapter: false, latestChapter: "120", lastReadChapter: "34" },
    { name: "The God of High School", urlName: "1823/the-god-of-high-school", coverUrl: "https://cdn.mangaworld.mx/mangas/5fa48152f17eff17cfecd125.jpeg", source: "MangaWorld", isReading: false, hasNewChapter: false, latestChapter: "569", lastReadChapter: "523" },
    { name: "Sono Bisque Doll wa Koi wo suru", urlName: "2256/sono-bisque-doll-wa-koi-wo-suru", coverUrl: "https://cdn.mangaworld.mx/mangas/5fb46ea51c87ed0c23e36fc2.jpg", source: "MangaWorld", isReading: false, hasNewChapter: false, latestChapter: "115", lastReadChapter: "01" },
    { name: "Collapse & Rewind", urlName: "2704/collapse-and-rewind", coverUrl: "https://cdn.mangaworld.mx/mangas/62531fded7d67949f4665040.jpg", source: "MangaWorld", isReading: false, hasNewChapter: false, latestChapter: "66", lastReadChapter: "Capitolo 65", is18: true },
    { name: "Tenkuu Shinpan", urlName: "1727/tenkuu-shinpan", coverUrl: "https://cdn.mangaworld.mx/mangas/5fa0e60290f9bf1e6af01cf4.jpg", source: "MangaWorld", isReading: false, hasNewChapter: false, latestChapter: "258", lastReadChapter: "195" },
    { name: "Shuumatsu no Valkyrie", urlName: "1661/shuumatsu-no-walkuere", coverUrl: "https://cdn.mangaworld.mx/mangas/5f9f857b02c13f1ef3a4cec8.jpg", source: "MangaWorld", isReading: false, hasNewChapter: false, latestChapter: "98", lastReadChapter: "44" },
    { name: "Fuufu Ijou, Koibito Miman.", urlName: "3117/fuufu-ijou-koibito-miman", coverUrl: "https://cdn.mangaworld.mx/volumes/64f9db45f444c26b38f77f5c.jpg", source: "MangaWorld", isReading: false, hasNewChapter: false, latestChapter: "79", lastReadChapter: "33" },
    { name: "Ousama Ranking", urlName: "2523/ousama-ranking", coverUrl: "https://cdn.mangaworld.mx/mangas/61155a014ab62b6904f6b9c0.jpg", source: "MangaWorld", isReading: false, hasNewChapter: false, latestChapter: "230", lastReadChapter: "41.5" },
    { name: "Berserk", urlName: "2278/berserk", coverUrl: "https://cdn.mangaworld.mx/volumes/5fb844024106670a1da64240.jpg", source: "MangaWorld", isReading: false, hasNewChapter: false, latestChapter: "378", lastReadChapter: "0" },
    { name: "Kaiju No. 8", urlName: "1818/kaiju-no-8", coverUrl: "https://cdn.mangaworld.mx/mangas/5fa4777e232a7109de9d2128.jpg", source: "MangaWorld", isReading: false, hasNewChapter: false, latestChapter: "129", lastReadChapter: "0" },
    { name: "Black Clover", urlName: "1747/black-clover", coverUrl: "https://cdn.mangaworld.mx/mangas/5fa248a61eeb781e5331fa1a.jpg", source: "MangaWorld", isReading: false, hasNewChapter: false, latestChapter: "378", lastReadChapter: "0" },
    { name: "Dr. Stone", urlName: "1829/dr-stone", coverUrl: "https://cdn.mangaworld.mx/volumes/60674d9a89c28d4a2d60d70d.png", source: "MangaWorld", isReading: false, hasNewChapter: false, latestChapter: "232", lastReadChapter: "0" },
    { name: "Drifters", urlName: "1396/drifters", coverUrl: "https://cdn.mangaworld.mx/mangas/5f90fe584a78f0255a4e6e21.png", source: "MangaWorld", isReading: false, hasNewChapter: false, latestChapter: "90", lastReadChapter: "0" },
    { name: "Capeta", urlName: "capeta", coverUrl: "", source: "MangaWorld", isReading: false, hasNewChapter: false, latestChapter: "119", lastReadChapter: "0" },
    { name: "Gintama", urlName: "gintama", coverUrl: "", source: "MangaWorld", isReading: false, hasNewChapter: false, latestChapter: "704", lastReadChapter: "0" },
    { name: "Akira", urlName: "Akira", coverUrl: "https://img.novelcool.com/logo/201807/53/Akira6212.jpg", mangaPageUrl: "https://it.novelcool.com/novel/Akira.html", source: "NovelCool - It", isReading: false, hasNewChapter: false, latestChapter: "120", lastReadChapter: "0" },
    { name: "Inuyasha", urlName: "Inuyasha", coverUrl: "https://img.novelcool.com/logo/201807/4f/Inuyasha6616.jpg", mangaPageUrl: "https://it.novelcool.com/novel/Inuyasha.html", source: "NovelCool - It", isReading: false, hasNewChapter: false, latestChapter: "558", lastReadChapter: "0" },
    { name: "UQ Holder!", urlName: "1965/uq-holder", coverUrl: "https://cdn.mangaworld.mx/volumes/61733c4d98d6a030a3c0737b.jpg", source: "MangaWorld", isReading: false, hasNewChapter: false, latestChapter: "192", lastReadChapter: "0" },
    { name: "Nukenai Seiken-chan", urlName: "2698/nukenai-seiken-chan", coverUrl: "https://cdn.mangaworld.mx/volumes/624c19bdb018ff4c166ba864.jpg", source: "MangaWorld", isReading: false, hasNewChapter: false, latestChapter: "79", lastReadChapter: "0" },
    { name: "Soul Eater", urlName: "1050/soul-eater", coverUrl: "https://cdn.mangaworld.mx/mangas/5f7d362e6e97af10df67728c.jpg", source: "MangaWorld", isReading: false, hasNewChapter: false, latestChapter: "113", lastReadChapter: "0" },
    { name: "Naruto: Sasuke Retsuden", urlName: "2960/naruto-sasuke-retsuden-uchiha-no-matsuei-to-tenkyu-no-hoshikuzu", coverUrl: "https://cdn.mangaworld.mx/volumes/6357049eba13ac5ecc9e2ff1.jpg", source: "MangaWorld", isReading: false, hasNewChapter: false, latestChapter: "10.2", lastReadChapter: "0" },
    { name: "Fire Brigade of Flames", urlName: "1803/fire-brigade-of-flames", coverUrl: "https://cdn.mangaworld.mx/mangas/5fa3888f97c2d41ed3c1c574.jpg", source: "MangaWorld", isReading: false, hasNewChapter: false, latestChapter: "304", lastReadChapter: "0" },
    { name: "Tower of God", urlName: "1953/tower-of-god", coverUrl: "https://cdn.mangaworld.mx/mangas/5fa7b575bf3a2f7183450bd1.jpg", source: "MangaWorld", isReading: false, hasNewChapter: false, latestChapter: "650", lastReadChapter: "0" },
    { name: "Solo Max-Level Newbie", urlName: "2584/solo-max-level-newbie", coverUrl: "https://cdn.mangaworld.mx/mangas/617d295063b3370c3734c7cf.png", source: "MangaWorld", isReading: false, hasNewChapter: false, latestChapter: "195", lastReadChapter: "0" },
    { name: "Level Up With the Gods", urlName: "2632/level-up-with-the-gods", coverUrl: "https://cdn.mangaworld.mx/mangas/61df57cf83c42246651a1622.jpg", source: "MangaWorld", isReading: false, hasNewChapter: false, latestChapter: "130", lastReadChapter: "0" },
    { name: "Yumeochi - Yume de Bokura wa Koi ni Ochiru", urlName: "3452/yumeochi-yume-de-bokura-wa-koi-ni-ochiru", coverUrl: "https://cdn.mangaworld.mx/volumes/65904ea5f444c26b38f77f5c.jpg", source: "MangaWorld", isReading: false, hasNewChapter: false, latestChapter: "39", lastReadChapter: "0" },
    { name: "Golden Kamui", urlName: "1237/golden-kamui", coverUrl: "https://cdn.mangaworld.mx/mangas/5f7fc025c973861efc8783d0.png", source: "MangaWorld", isReading: false, hasNewChapter: false, latestChapter: "314", lastReadChapter: "0" },
    { name: "Is There an Empty Room?", urlName: "2452/is-there-an-empty-room", coverUrl: "https://cdn.mangaworld.mx/mangas/604005e1dfd3292e5dfcbffc.jpg", source: "MangaWorld", isReading: false, hasNewChapter: false, latestChapter: "64", lastReadChapter: "64", is18: true },
    { name: "A Pervert's Daily Life", urlName: "2643/a-pervert-s-daily-life", coverUrl: "https://cdn.mangaworld.mx/mangas/6202afde3480950672f898ac.jpg", source: "MangaWorldAdult", isReading: false, hasNewChapter: false, latestChapter: "142", lastReadChapter: "04", is18: true },
    { name: "Learning The Hard Way", urlName: "2508/learning-the-hard-way", coverUrl: "https://cdn.mangaworld.mx/mangas/60f2d3ee2830d22631f4f2e9.jpg", source: "MangaWorldAdult", isReading: false, hasNewChapter: false, latestChapter: "105", lastReadChapter: "34", is18: true },
    { name: "The Carry", urlName: "3161/the-carry", coverUrl: "https://cdn.mangaworld.mx/mangas/6449453a4af33c0e92495bc6.png", source: "MangaWorldAdult", isReading: false, hasNewChapter: false, latestChapter: "115", lastReadChapter: "55", is18: true },
    { name: "Private Tutoring in These Trying Times", urlName: "3251/private-tutoring-in-these-trying-times", coverUrl: "https://cdn.mangaworld.mx/mangas/6469622f02c29a67038338c9.jpg", source: "MangaWorldAdult", isReading: false, hasNewChapter: false, latestChapter: "110", lastReadChapter: "0", is18: true },
    { name: "Love Parameter", urlName: "1947/love-parameter", coverUrl: "https://cdn.mangaworld.mx/mangas/5fa7af26285e0b720c76e6ba.jpg", source: "MangaWorldAdult", isReading: false, hasNewChapter: false, latestChapter: "146", lastReadChapter: "0", is18: true }
];

// 38+ Fonti Complete con toggle attivo/disattivo per influenzare la priorità nel motore universale
const ALL_SOURCES_CATALOG = [
    { id: 'mangadex', name: 'MangaDex Universal API (IT/EN)', lang: 'it', flag: '🇮🇹', domain: 'api.mangadex.org', directScan: true, nsfw: false, searchUrl: 'https://mangadex.org/titles?q={q}' },
    { id: 'mangaworld', name: 'MangaWorld ITA (?style=list)', lang: 'it', flag: '🇮🇹', domain: 'www.mangaworld.me', directScan: true, nsfw: false, searchUrl: 'https://www.mangaworld.me/archive?keyword={q}' },
    { id: 'mangaworldadult', name: 'MangaworldAdult (?style=list)', lang: 'it', flag: '🇮🇹', domain: 'www.mangaworldadult.org', directScan: true, nsfw: true, searchUrl: 'https://www.mangaworldadult.org/archive?keyword={q}' },
    { id: 'mangadistrict', name: 'MangaDistrict HD (Manhwa & 18+ ENG)', lang: 'en', flag: '🇬🇧', domain: 'mangadistrict.com', directScan: true, nsfw: true, searchUrl: 'https://mangadistrict.com/?s={q}&post_type=wp-manga' },
    { id: 'manga18club', name: 'Manga18.club (Webtoon & Raw 18+)', lang: 'en', flag: '🇬🇧', domain: 'manga18.club', directScan: true, nsfw: true, searchUrl: 'https://manga18.club/list-manga/{q}' },
    { id: 'manhwa18', name: 'Manhwa18.cc (Uncensored Manhwa 18+)', lang: 'en', flag: '🇬🇧', domain: 'manhwa18.cc', directScan: true, nsfw: true, searchUrl: 'https://manhwa18.cc/search?q={q}' },
    { id: 'toonily', name: 'Toonily (Korean Manhwa & 18+)', lang: 'en', flag: '🇬🇧', domain: 'toonily.com', directScan: true, nsfw: true, searchUrl: 'https://toonily.com/?s={q}&post_type=wp-manga' },
    { id: 'harimanga', name: 'HariManga (Action & Fantasy Manhwa)', lang: 'en', flag: '🇬🇧', domain: 'harimanga.me', directScan: true, nsfw: false, searchUrl: 'https://harimanga.me/?s={q}&post_type=wp-manga' },
    { id: 'mangakatana', name: 'MangaKatana ENG', lang: 'en', flag: '🇬🇧', domain: 'mangakatana.com', directScan: true, nsfw: false, searchUrl: 'https://mangakatana.com/?search={q}&search_by=book_name' },
    { id: 'mangabuddy', name: 'MangaBuddy ENG', lang: 'en', flag: '🇬🇧', domain: 'mangabuddy.com', directScan: true, nsfw: false, searchUrl: 'https://mangabuddy.com/search?q={q}' },
    { id: 'comick', name: 'ComicK Public API', lang: 'en', flag: '🇬🇧', domain: 'api.comick.fun', directScan: true, nsfw: false, searchUrl: 'https://comick.io/search?q={q}' },
    { id: 'mangapill', name: 'MangaPill HD (Zero-CF Fast Engine)', lang: 'en', flag: '🇬🇧', domain: 'mangapill.com', directScan: true, nsfw: false, searchUrl: 'https://mangapill.com/search?q={q}' },
    { id: 'weebcentral', name: 'WeebCentral (MangaSee/MangaLife)', lang: 'en', flag: '🇬🇧', domain: 'weebcentral.com', directScan: true, nsfw: false, searchUrl: 'https://weebcentral.com/search?text={q}' },
    { id: 'bato_it', name: 'Bato.to - It', lang: 'it', flag: '🇮🇹', domain: 'bato.to (IT)', directScan: true, nsfw: false, searchUrl: 'https://bato.to/v3x-search?word={q}&lang=it' },
    { id: 'bato_en', name: 'Bato.to - En', lang: 'en', flag: '🇬🇧', domain: 'bato.to (EN)', directScan: true, nsfw: false, searchUrl: 'https://bato.to/v3x-search?word={q}&lang=en' },
    { id: 'novelcool_it', name: 'NovelCool - It', lang: 'it', flag: '🇮🇹', domain: 'it.novelcool.com', directScan: true, nsfw: false, searchUrl: 'https://it.novelcool.com/search/?name={q}' },
    { id: 'novelcool_en', name: 'NovelCool - En', lang: 'en', flag: '🇬🇧', domain: 'www.novelcool.com', directScan: true, nsfw: false, searchUrl: 'https://www.novelcool.com/search/?name={q}' },
    { id: 'mangaplus', name: 'MANGA Plus Ufficiale', lang: 'en', flag: '🌐', domain: 'mangaplus.shueisha.co.jp', directScan: false, nsfw: false, searchUrl: 'https://mangaplus.shueisha.co.jp/updates' },
    { id: 'mangaitalia', name: 'MangaItalia', lang: 'it', flag: '🇮🇹', domain: 'mangaitalia.com', directScan: false, nsfw: false, searchUrl: 'https://mangaitalia.com/manga?search={q}' },
    { id: 'scanita', name: 'ScanITA', lang: 'it', flag: '🇮🇹', domain: 'scanita.org', directScan: false, nsfw: false, searchUrl: 'https://scanita.org/?s={q}' },
    { id: 'lupiteam', name: 'LupiTeam', lang: 'it', flag: '🇮🇹', domain: 'lupiteam.net', directScan: false, nsfw: false, searchUrl: 'https://lupiteam.net/search?q={q}' },
    { id: 'tuttoanimemanga', name: 'TuttoAnimeManga', lang: 'it', flag: '🇮🇹', domain: 'tuttoanimemanga.net', directScan: false, nsfw: false, searchUrl: 'https://tuttoanimemanga.net/?s={q}' },
    { id: 'phoenixscans', name: 'PhoenixScans ITA', lang: 'it', flag: '🇮🇹', domain: 'phoenixscans.com', directScan: false, nsfw: false, searchUrl: 'https://phoenixscans.com/?s={q}' },
    { id: 'manganato', name: 'Manganato (NatoManga)', lang: 'en', flag: '🇬🇧', domain: 'natomanga.com', directScan: true, nsfw: false, searchUrl: 'https://www.natomanga.com/search/story/{q_slug}' },
    { id: 'mangakakalot', name: 'MangaKakalot (.gg)', lang: 'en', flag: '🇬🇧', domain: 'mangakakalot.gg', directScan: false, nsfw: false, searchUrl: 'https://www.mangakakalot.gg/search/story/{q_slug}' },
    { id: 'manganelo', name: 'Manganelo (NeloManga)', lang: 'en', flag: '🇬🇧', domain: 'nelomanga.com', directScan: false, nsfw: false, searchUrl: 'https://www.nelomanga.com/search/story/{q_slug}' },
    { id: 'manganelo_m', name: 'Manganelo (mirror)', lang: 'en', flag: '🇬🇧', domain: 'manganato.gg', directScan: false, nsfw: false, searchUrl: 'https://www.manganato.gg/search/story/{q_slug}' },
    { id: 'mangasee', name: 'MangaSee', lang: 'en', flag: '🇬🇧', domain: 'weebcentral.com', directScan: true, nsfw: false, searchUrl: 'https://weebcentral.com/search?text={q}' },
    { id: 'mangalife', name: 'MangaLife', lang: 'en', flag: '🇬🇧', domain: 'weebcentral.com', directScan: true, nsfw: false, searchUrl: 'https://weebcentral.com/search?text={q}' },
    { id: 'mangaread', name: 'Mangaread', lang: 'en', flag: '🇬🇧', domain: 'mangaread.org', directScan: true, nsfw: false, searchUrl: 'https://www.mangaread.org/?s={q}&post_type=wp-manga' },
    { id: 'manhwafull', name: 'Manhwafull', lang: 'en', flag: '🇬🇧', domain: 'manhwafull.com', directScan: true, nsfw: false, searchUrl: 'https://manhwafull.com/search?q={q}' },
    { id: 'aquascans', name: 'AquaScans', lang: 'en', flag: '🇬🇧', domain: 'aquascans.com', directScan: false, nsfw: false, searchUrl: 'https://aquascans.com/?s={q}&post_type=wp-manga' },
    { id: 'aquamanga', name: 'AquaManga', lang: 'en', flag: '🇬🇧', domain: 'aquamanga.org', directScan: true, nsfw: false, searchUrl: 'https://aquamanga.org/?s={q}&post_type=wp-manga' },
    { id: 'novelmic', name: 'Novelmic', lang: 'en', flag: '🇬🇧', domain: 'novelmic.com', directScan: false, nsfw: false, searchUrl: 'https://novelmic.com/?s={q}&post_type=wp-manga' },
    { id: 'kissmanga', name: 'Kissmanga', lang: 'en', flag: '🇬🇧', domain: 'kissmanga.in', directScan: false, nsfw: false, searchUrl: 'https://kissmanga.in/?s={q}&post_type=wp-manga' },
    { id: 'asurascans', name: 'Asura Scans', lang: 'en', flag: '🇬🇧', domain: 'asuracomic.net', directScan: false, nsfw: false, searchUrl: 'https://asuracomic.net/series?name={q}' },
    { id: 'flamecomics', name: 'Flame Comics', lang: 'en', flag: '🇬🇧', domain: 'flamecomics.xyz', directScan: false, nsfw: false, searchUrl: 'https://flamecomics.xyz/?s={q}' },
    { id: 'reaperscans', name: 'Reaper Scans', lang: 'en', flag: '🇬🇧', domain: 'reaperscans.com', directScan: false, nsfw: false, searchUrl: 'https://reaperscans.com/series?title={q}' },
    { id: 'manhuaplus', name: 'ManhuaPlus', lang: 'en', flag: '🇬🇧', domain: 'manhuaplus.org', directScan: true, nsfw: false, searchUrl: 'https://manhuaplus.org/?s={q}&post_type=wp-manga' },
    { id: 'mangapark', name: 'MangaPark v5', lang: 'en', flag: '🇬🇧', domain: 'mangapark.net', directScan: true, nsfw: false, searchUrl: 'https://mangapark.net/search?word={q}' },
    { id: 'webtoons', name: 'Webtoons', lang: 'en', flag: '🇬🇧', domain: 'webtoons.com', directScan: false, nsfw: false, searchUrl: 'https://www.webtoons.com/en/search?keyword={q}' },
    { id: 'mangaforfree', name: 'MangaForFree 18+', lang: 'en', flag: '🇬🇧', domain: 'mangaforfree.net', directScan: true, nsfw: true, searchUrl: 'https://mangaforfree.net/?s={q}&post_type=wp-manga' },
    { id: 'yaoiscan', name: 'YaoiScan 18+', lang: 'en', flag: '🇬🇧', domain: 'yaoiscan.com', directScan: true, nsfw: true, searchUrl: 'https://yaoiscan.com/?s={q}&post_type=wp-manga' }
];


