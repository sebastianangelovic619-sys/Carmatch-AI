# CARMATCH AI v90

Pri nových autách je pole najazdených kilometrov vypnuté. Po prepnutí späť sa hodnota obnoví. Tlačidlo Vymazať obnoví predvolený režim a odstráni aj skryté hodnoty. ID požiadavky je v podrobnostiach vyhľadávania.
Na úvodnej stránke vyber Nové autá alebo Jazdené autá. Predvolené sú nové. Prepínač má prednosť pred textom. Predvádzacie autá sa nezobrazujú. Bez požiadavky na karosériu môžu prejsť aj ponuky bez tohto údaja. Ak ju vyžaduješ v texte alebo vo filtri, ponuka ju musí doložiť.

## Ako sa vyberajú autá

Pri odporúčanom poradí AI navrhuje modelové rady a môže zoradiť už overené ponuky. Plánovanie vidíš v logu ako aiPlan, úspešné zoradenie ako aiRanked. Hodnota aiConfigured potvrdzuje iba nastavenie. Pri výpadku AI ostávajú filtre a lokálne poradie. Priame zdroje fungujú nezávisle od kreditov Serper a Tavily.

Skús „Chcem spoľahlivé rodinné SUV do 30k eur na každodenné jazdenie. Musí mať ISOFIX, ideálne aj vyhrievaný volant.“ Jazdenie neurčuje stav vozidla. Pri zapnutých alternatívach môže byť cena najviac o 10 % vyššia a výkon najviac o 10 % nižší. Pre prísne hranice vypni alternatívy. Spoľahlivosť a pohodlie si treba overiť osobne.

Položky výbavy sa overujú pri konkrétnej ponuke. Dodávateľ môže pridať pole equipment so zoznamom potvrdených názvov. Rozpoznávajú sa ISOFIX, adaptívny tempomat, vyhrievané sedadlá, vyhrievaný volant, cúvacia kamera, parkovacie senzory, Apple CarPlay, Android Auto, ťažné zariadenie, sledovanie mŕtveho uhla, panoramatická strecha a automatická klimatizácia. Pre povinné položky použi „musí mať“, pre želané „ideálne“. Ostatné funkcie môžu ovplyvniť návrh AI, ich prítomnosť systém nezaručí.

## Nasadenie z v89

1. Rozbaľ ZIP do samostatného priečinka. V testovacej vetve GitHubu prenes jeho obsah do koreňa projektu. Zachovaj cesty a malé písmená. Nahraj súbory naraz, aby sa na krátku dobu nespúšťali rozdielne verzie. Pôvodný commit si ponechaj na prípadný návrat.
2. Nahraj celý obsah balíka spolu vrátane style.css a tests/market.mjs. Pri kopírovaní po častiach vlož všetky časti rovnakého súboru za sebou do jednej cesty.
3. Na automatické kontroly pri zostavení prenes aj package.json a tests/market.mjs spolu. Nové package.json potrebuje testy. Súbor vercel.json v balíku používa príkaz npm run check a následne vytvorí public s index.html, app.js a style.css. Serverový súbor musí zostať v api/search.js. Priečinok public sa vytvára pri zostavení. Ak už máš totožné nastavenie z v89, ponechaj ho.
4. Najprv skontroluj Vercel Preview. V pätičke má byť v90 a na /api/search?health=1 musí byť backendVersion s hodnotou v90-online. V Preview sa denný limit neuplatňuje. Zdroje, ktoré chceš skúšať, musia mať nastavené premenné aj v Preview. Po úspešnej skúške môžeš nasadiť rovnaký commit do produkcie. Pri neočakávanom probléme obnov posledné funkčné nasadenie a vráť príslušný commit.

## Nastavenia vo Verceli

| Premenná | Úloha |
| --- | --- |
| SUPABASE_URL a SUPABASE_ANON_KEY alebo SUPABASE_PUBLISHABLE_KEY | Rovnaký Supabase projekt ako v index.html. Zachovaj anonymné prihlásenie a existujúce RPC pre odpočet a vrátenie pokusu. Balík nič nemení v databáze. |
| CARMATCH_STOCK=1 | Slovenský skladový prehľad a detaily ponúk. |
| CARMATCH_ADS=1 | Priame inzertné zdroje vrátane Autobazar.EU a AutoPalace. |
| CARMATCH_DEALER_PHOTOS=1 | Doplnková kontrola galérie Fordu. Hodnota 0 ju vypne. |
| CARMATCH_AUTOPALACE=1 | Doplnkový priamy zdroj pri podporovaných karosériách. Hodnota 0 ho vypne. |
| CARMATCH_WEB_LOOKUP=0 | Voliteľné dočasné vypnutie Serper a Tavily, napríklad do obnovy kreditu. Priame zdroje zostávajú aktívne. |
| CARMATCH_WEB_LOOKUP=1 | Zapína doplnkové hľadanie odkazov s kľúčom SERPER_API_KEY alebo TAVILY_API_KEY. Nevytvára kredit. |
| CARMATCH_AI=1 | Voliteľné plánovanie a radenie s GROQ_API_KEY alebo OPENROUTER_API_KEY. Služba nesmie vymýšľať údaje vozidla. |
| UPSTASH_REDIS_REST_URL a UPSTASH_REDIS_REST_TOKEN | Voliteľná zdieľaná pamäť a obmedzenie požiadaviek medzi inštanciami. Bez Redis platí prestávka iba pre danú bežiacu inštanciu. |
| CARMATCH_FEED_URL | Voliteľný HTTPS zdroj priamo od predajcu. Formát JSON s asOf v tvare YYYY-MM-DD a s poľom cars. Príklad dátovej štruktúry je v scripts/load.mjs. Testovacie adresy nepoužívaj v produkcii. |

Nové nastavenia sa majú použiť pri novom nasadení. Prechod z v89 nevyžaduje povinne žiadny nový kľúč. Verejný kľúč Supabase v index.html ponechaj pre rovnaký projekt. Tajné kľúče patria len na server. Zapnuté externé služby môžu spracovať časť zadania a účtovať poplatky. Pre stabilnejšie pokrytie uprednostni pravidelne aktualizovaný zdroj s ID, cenou s DPH, VIN alebo jednoznačnou identitou, karosériou, výkonom a povolenými fotografiami od predajcu.

## Kontrola po aktualizácii

Do formulára bez ďalších filtrov napíš „Chcem nový športový kabriolet na víkendy, s výkonom nad 150 koní a kvalitným motorom do 50000 eur“. Slovo „kvalitný“ nie je overiteľný technický údaj. V skúške sa rozpoznal nový kabriolet, rozpočet 50 000 € a minimum 110,33 kW po prepočte metrických koní na dve desatinné miesta.

- Pri vypnutých alternatívach nesmie prejsť ponuka nad 50 000 € ani kupé. Má zmysel aj prázdny výsledok s vysvetlením.
- Pri zapnutých alternatívach sa pri vyššej cene alebo nižšom výkone ukáže rozdiel. Karoséria, stav, konkrétny model a ostatné povinné kritériá zostávajú v platnosti. Ponuka s jedným chýbajúcim podporovaným údajom z voľného textu môže byť dostupná po samostatnom kliknutí. Známy nesúlad sa tým neobíde. Chýbajúca karoséria do tohto náhľadu nepatrí.
- Návrh na jazdené vozidlá spúšťa nové vyhľadávanie až po kliknutí. Opätovné načítanie fotiek po ich výpadku používa pôvodnú odpoveď bez ďalšej požiadavky na vyhľadávanie, pokiaľ je ešte k dispozícii v pamäti prehliadača.
- V produkcii pri menej než troch presných výsledkoch server žiada vrátenie pokusu. V rozhraní sleduj potvrdenie a v logu refunded. Ak server vrátil tri úplné výsledky, ale až mobil zlyhal pri sťahovaní fotiek, server nevie tento stav automaticky vyhodnotiť. Ďalší pokus o načítanie fotiek je preto oddelený od nového hľadania.
- V nastaveniach projektu ponechaj pôvodné RPC increment_search, consume_search alebo use_search a refund_search, refund_search_usage alebo decrement_search podľa existujúcej schémy. Ak dostaneš REFUND_UNCONFIRMED, skontroluj odpoveď databázovej funkcie.

## Ako čítať záznamy

Zadaj do Vercel Logs krátke ID z obrazovky výsledkov a vyhľadaj príslušný záznam CARMATCH v90.

| Pole | Význam |
| --- | --- |
| providers | credits znamená hlásenie o kredite Serper. Pri Tavily 432 sa rozlišuje plan_limit, key_limit, workspace_limit a neurčený usage_limit. Surová odpoveď ani kľúč sa nelogujú. |
| paused, daily_cap | Zdroj má dočasnú prestávku alebo aplikácia dosiahla vlastný limit. Pri vyčerpaní kreditu Serper alebo 432 od Tavily trvá prestávka hodinu. Následne je možný ďalší pokus. |
| webMode | disabled znamená vypnuté dohľadávanie, direct_sufficient znamená, že včas prišli tri čerstvé presné výsledky. lookup znamená, že aplikácia použila cestu cez vyhľadávače alebo ich vyrovnávaciu pamäť. |
| portal a direct | Počet nájdených odkazov, kontrolovaných detailov, rozpoznaných záznamov a záznamov s fotkou. Pri výpadku alebo zmene šablóny tieto polia pomôžu určiť, v ktorom kroku nastal problém. |
| dealerPhotos a linkedPhotos | Kontrola externej galérie Fordu a dodatočné spojenie fotky so správnym skladovým detailom. Hodnota verified potvrdzuje väzbu na záznam. Stiahnutie a rozmery kontroluje až prehliadač. |
| breakdown | Prvá zistená príčina vyradenia pri každej prijatej ponuke. noPhoto nevylučuje ďalší problém. unknownBody označuje chýbajúcu alebo rozpornú karosériu. wrongBody označuje iný typ. |
| attempts, validated, withPhotos | Počty kontrolovaných skladových detailov, uznaných skladových záznamov a prijatých ponúk s priradenou fotkou zo všetkých zdrojov. |
| hits, exact, refunded | Počet vrátených kariet, počet presných zhôd a potvrdenie o vrátení pokusu. |

webSearchConfigured a aiConfigured na /api/search?health=1 potvrdzujú zapnutie a prítomnosť aspoň jedného kľúča pre danú skupinu. Skutočnú dostupnosť a limity overuje až konkrétna požiadavka. Stav služieb skontroluj na [Serper](https://serper.dev/) a [Tavily](https://app.tavily.com/). [Dokumentácia Tavily](https://docs.tavily.com/documentation/platform/managing-organizations) vysvetľuje aj limity pracovných priestorov.

## Lokálne testy

Balík bol overený v Node.js 24. Príkaz npm run check kontroluje syntax a spustí 74 testov so simulovanými službami. Na podrobný výpis použi node --test tests/market.mjs. Príkaz npm run load preverí 4 800 simulovaných požiadaviek od 2 400 účtov v skupinách po 40. Ide o lokálnu skúšku logiky a pamäte. Výsledok neurčuje kapacitu Vercelu ani dostupnosť predajcov.

Kontrola galérie Fordu porovnáva odkaz z ponuky, VIN, názov, model, predajcu, cenu, výkon, karosériu a dostupnosť. Prijíma iba súbory uvedené v galérii daného produktu. Pre iné portály platia ich vlastné kontroly. Aplikácia nepoužíva generované fotografie a nevykonáva automatickú vizuálnu kontrolu obsahu snímok. Zmena stránky, neúplné údaje, blokovanie externých fotiek alebo nedostatok vozidiel môžu obmedziť počet výsledkov. Pred kúpou over cenu a výbavu v pôvodnom inzeráte.
