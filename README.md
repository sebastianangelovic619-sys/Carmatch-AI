# CARMATCH AI v92

Táto verzia vychádza z projektu Carmatch-AI na GitHube, z vetvy `main` pri revízii `9a74d10`. Používa webovú stránku v slovenčine a angličtine, serverovú funkciu pre Vercel a pôvodný Supabase projekt. Nevyžaduje zmenu schémy databázy.

## Ako dostať v92 do projektu

1. V repozitári vytvor novú vetvu z aktuálnej vetvy `main`. Ak pracuješ so ZIP súborom, rozbaľ ho a vlož **obsah** do koreňa tejto vetvy. Zachovaj priečinky `api`, `vendor`, `scripts` a `tests`. Nekopíruj jednotlivé kúsky backendu do HTML.
2. Pri práci s Gitom môžeš namiesto rozbaľovania ZIP použiť priloženú záplatu. Ulož ju vedľa priečinka repozitára. Na čistej pracovnej kópii projektu spusti príkazy uvedené nižšie. Ak kontrola záplaty zlyhá, porovnaj medzitým zmenené súbory pred pokračovaním.
3. Vercel má zostaviť projekt z jeho koreňa pomocou `npm run build` a sprístupniť priečinok `public`. Nastavenia sú v `vercel.json`. Nepoužívaj starý príkaz, ktorý kopíroval len tri súbory. Skontroluj aj prípadné vlastné nastavenie v projekte Vercel.
4. Najprv over náhľad vetvy. V pätičke má byť v92. Na adrese `/api/search?health=1` má byť `backendVersion` rovné `v92-online`, `authConfigured` a `marketConfigValid` majú byť pravdivé. Tieto príznaky kontrolujú konfiguráciu. Pripojenie over reálnym vyhľadávaním v náhľade.
5. Po kontrole porovnania a chýb zaraď rovnaký commit do produkcie. Ak vznikne problém, obnov posledné funkčné nasadenie a vráť príslušný commit.

```sh
git switch -c carmatch-v92
git apply --check ../CARMATCH_v92_9a74d10.patch
git apply ../CARMATCH_v92_9a74d10.patch
npm run build
git status --short
```

Skontroluj zoznam zmien. Do repozitára nepatria lokálne súbory s heslami ani premennými prostredia. Pri použití ZIP súboru nepridávaj súčasne záplatu.

## Nastavenie

| Premenná na serveri | Použitie |
| --- | --- |
| SUPABASE_URL | Adresa existujúceho projektu cez HTTPS. |
| SUPABASE_PUBLISHABLE_KEY alebo SUPABASE_ANON_KEY | Verejný kľúč toho istého projektu. Zostavenie z neho vytvorí verejnú konfiguráciu. |
| CARMATCH_STOCK a CARMATCH_ADS | Slovenský skladový prehľad a priame inzertné zdroje. Hodnota 0 danú skupinu vypne. |
| CARMATCH_AUTOPALACE, CARMATCH_DEALER_PHOTOS a CARMATCH_PORSCHE | Prepínače ďalších zdrojov. Hodnota 0 daný zdroj vypne. |
| CARMATCH_FEED_URL alebo CARMATCH_FEED_URLS | Jedna HTTPS adresa alebo JSON pole adries s cenami v EUR pre EÚ. Najviac štyri zdroje spolu. |
| CARMATCH_MARKETS_JSON | Voliteľné samostatné trhy opísané nižšie. |
| CARMATCH_AI | Hodnota 1 povoľuje plánovanie a zoradenie s GROQ_API_KEY alebo OPENROUTER_API_KEY pre pôvodný výber SK a EÚ. |
| CARMATCH_WEB_LOOKUP | Hodnota 1 povoľuje dohľadávanie s SERPER_API_KEY alebo TAVILY_API_KEY pre pôvodný výber. |
| UPSTASH_REDIS_REST_URL a UPSTASH_REDIS_REST_TOKEN | Zdieľaná pamäť a obmedzenie požiadaviek naprieč serverovými inštanciami. Bez Redis aplikácia používa lokálnu pamäť jednotlivých inštancií. |

Zachovaj anonymné prihlásenie v Supabase a doterajšie funkcie pre odpočet a vrátenie vyhľadávania. Pre odpočet server podporuje `increment_search`, `consume_search` alebo `use_search`. Pre vrátenie podporuje `refund_search`, `refund_search_usage` alebo `decrement_search`. Over, že databáza kontroluje identitu a limit na serveri a že vrátenie potvrdí napríklad hodnotou `{"refunded":true}`. Pri chýbajúcom potvrdení rozhranie upozorní používateľa. Bez prístupu k databáze nemožno overiť súbežné transakcie a oprávnenia RPC.

V súbore `config.js` sú pôvodné verejné údaje webu. Pri nastavení premenných Vercelu použije zostavenie nakonfigurovaný verejný kľúč. Prístupové kľúče AI, Redis a služieb pre vyhľadávanie ponechaj výhradne na serveri. Do verejného kľúča nepatrí `service_role` ani `sb_secret_`. Pri vlastnej doméne Supabase doplň jej presný pôvod do pravidla `connect-src` vo `vercel.json`.

## Krajiny, jazyky a ceny

- Predvolený výber Slovensko a EÚ zahŕňa dostupné ponuky v eurách. Výber Slovensko prijíma iba slovenské ponuky. Samotné geografické pokrytie závisí od dostupných zdrojov a ich ponuky.
- Prehliadače s jazykom slovenčina alebo čeština začínajú v slovenčine. Ostatné začínajú v angličtine. Jazyk sa dá prepnúť bez nového vyhľadávania. Rozhranie si ho zapamätá, ak je povolené miestne úložisko.
- Rozpoznávanie anglického textu podporuje bežné pokyny pre cenu, karosériu, počet miest, pohon, výkon a vybrané položky výbavy. Presné hranice zadaj do filtrov. Technické jednotky zostávajú metrické. Text predajcu môže zostať v pôvodnom jazyku. Ponuky vyžadujú názov značky a modelu v latinke alebo s číslicami.
- Pri zmene meny sa vymažú cenové filtre. Rozpočet vo voľnom texte treba skontrolovať. Sumy sa neprepočítavajú a nezahŕňajú dodatočné náklady na dovoz.
- Nový trh používa výlučne svoj nakonfigurovaný zdroj a lokálne radenie. Chybný alebo nedostupný zdroj neaktivuje náhradné výsledky z inej krajiny. Prepínač krajiny signalizuje konfiguráciu zdroja, nie záruku dostupnosti áut.

Príklad hodnoty pre `CARMATCH_MARKETS_JSON` používa ukážkové adresy. Nahraď ich adresami dohodnutými s dodávateľmi. Krajinu zo zoznamu vynechaj, kým nemáš jej reálne údaje a fotografie s povolením na zobrazenie.

```json
[
  {"country":"US","currency":"USD","feed":"https://dealer.example/inventory/us"},
  {"country":"GB","currency":"GBP","feed":"https://dealer.example/inventory/gb"}
]
```

Jeden záznam prepája dvojpísmenový kód krajiny, trojpísmenový kód meny a adresu zdroja. Kódy SK a EU sú rezervované. Verzia podporuje meny s najviac dvoma desatinnými miestami. Pre JPY sa vyžaduje celé číslo. Pri samostatnom trhu sa musia pole krajiny i mena na vozidle presne zhodovať s nastavením zdroja.

### Štruktúra zdroja

Nasleduje ukážka jednej ponuky. Dátum `asOf` vymeň pri každom vydaní za skutočný dátum aktualizácie. Server kontroluje dátum voči UTC, prijíma údaje mladšie než 48 hodín, najviac 5 000 záznamov a 5 000 000 bajtov v jednom zdroji. Príklad s fiktívnymi údajmi nepatrí do produkcie.

```json
{
  "asOf":"2027-01-01",
  "cars":[{
    "listingId":"EX-100", "market":"US", "currency":"USD",
    "brand":"Example", "model":"Series A", "trim":"Comfort",
    "condition":"used", "stock":true, "available":true,
    "priceAmount":28500, "finalPrice":true, "seller":"Example Motors",
    "powerKw":165, "body":"SUV", "seats":7, "fuel":"Petrol",
    "transmission":"Automatic", "drivetrain":"AWD",
    "productionYear":2025, "mileageKm":18000, "equipment":["ISOFIX"],
    "priceSource":"https://dealer.example/offer/EX-100",
    "photoSource":"https://dealer.example/offer/EX-100",
    "photoScope":"vehicle",
    "image":"https://dealer.example/photos/EX-100/front.webp"
  }]
}
```

Použi konečnú cenu konkrétneho auta. Pôvodný formát `priceEUR` zostáva podporovaný výhradne pri eurách. Pri nových autách v pôvodnom európskom zdroji sa vyžaduje `vatIncluded: true`. Pri jazdených autách musí byť uvedený rok výroby aj nájazd. Zdroj fotky a zdroj ceny musia byť tou istou stránkou konkrétneho auta. Dodávateľ môže pridať pole `photos` s ďalšími zábermi vozidla.

## Fungovanie a obmedzenia

Web vyžaduje tri ponuky s načítanými fotografiami. Môže porovnať aj odlišné verzie jedného modelu. Najviac šesť záložných ponúk pokryje výpadky fotiek. Aplikácia kontroluje väzbu fotografie na inzerát a minimálne rozmery 320 × 160. Obsah snímky vizuálne nerozpoznáva. Nesprávne označený obrázok u predajcu môže prejsť.

Výber nových alebo jazdených vozidiel má prednosť pred opisom, predvádzacie autá sa na webe nezobrazujú. Pri povolených alternatívach môže byť cena do 10 % nad rozpočtom a výkon do 10 % pod minimom. Ostatné povinné filtre ostávajú zachované. AI nemôže pridať vlastné auto ani cenu.

Vyhľadávanie zdieľa súbežné totožné výpočty v rámci jednej inštancie. Prihlásenie, odpočet, pokus o vrátenie a ID požiadavky zostávajú samostatné. Získavanie automobilových zdrojov má spoločný časový rozpočet 10,5 sekundy. Overenie účtu, databáza, prípadné radenie AI a stiahnutie fotiek zaberú ďalší čas. Pri dočasnom výpadku môže byť označená posledná známa cena z predchádzajúcich 24 hodín.

V produkcii platí na bezplatnom účte päť vyhľadávaní za deň podľa databázového počítadla. Ak server nedodá tri presné čerstvé výsledky s výkonom a fotkami, požiada o vrátenie pokusu. Ak prehliadač nedokáže stiahnuť fotografie až po úspešnej odpovedi servera, automatické vrátenie nie je zaručené. Päť minút možno zopakovať načítanie fotiek bez ďalšieho vyhľadávania. V režime Vercel Preview sa denná kvóta neuplatňuje. Platené externé služby môžu aj tam spotrebovať kredit.

## Overenie

Na zostavenie použi Node.js 24. Supabase JS 2.121.0 je súčasťou balíka spolu s licenciou. Projekt nemá ďalšie povinné npm závislosti.

| Príkaz | Kontrola |
| --- | --- |
| `npm run build` | Syntax, 101 automatických testov a vytvorenie verejných súborov |
| `npm run load` | 4 800 požiadaviek od 2 400 simulovaných účtov, po 40 naraz, šesť rozpočtov a dve karosérie |
| `npm run load:varied` | 24 požiadaviek s rôznymi filtrami nad 1 200 simulovanými ponukami |
| `npm run browser` | Skúška webu v Chromiu cez Python Playwright, vyžaduje lokálnu inštaláciu Playwrightu a Chromium. Cestu k vlastnému Chromiu možno zadať v CHROMIUM_PATH. |

Skúšky používajú simulované služby. Nepotvrdzujú odozvu živých predajcov ani kapacitu nasadenia na Verceli. V náhľade over oba režimy vrátane dotazu „Rodinné SUV do 70 000 € pre 7 osôb nad 150 kW“. Pri menej než troch ponukách skontroluj vysvetlenie. V produkcii skontroluj aj zostatok a vrátenie pokusu na kontrolnom účte.

Podľa ID z podrobností vyhľadávania nájdeš v logoch `CARMATCH v92` trh, dĺžku požiadavky, počty ponúk a dôvody vyradenia. Sleduj `deadline`, `providers`, `breakdown`, `exact` a `refunded`. Pred rozšírením na ďalšie krajiny zmeraj reálne časy vrátane fotiek, dostupnosť troch presných ponúk a náklady na vyhľadávanie pre každú krajinu.
