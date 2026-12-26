"use strict";
// CARMATCH AI v24 • API v67.8
(() => {
  const config = window.CARMATCH_CONFIG || {};
  const $ = id => document.getElementById(id);
  const form = $("searchForm"), query = $("aiRequest"), button = $("searchButton");
  const results = $("results"), section = $("resultsSection");
  const label = button.querySelector(".button-label");
  let client, busy = false;

  function status(message, type = "") {
    $("status").className = ("status " + type).trim();
    $("status").textContent = message;
  }

  function usage(n, limit = 5) {
    const known = Number.isInteger(n) && n >= 0 && n <= limit;
    $("remainingSearches").textContent = known ? String(n) : "—";
    $("usageCount").textContent = known
      ? (limit - n) + " / " + limit + " vyhľadávaní dnes"
      : "Denný limit " + limit + " vyhľadávaní";
  }

  function payload() {
    const filters = {};
    const length = $("length").value.trim().replace(",", ".");

    $("length").setCustomValidity(
      length && (
        !/^\d{1,2}(?:\.\d{1,3})?$/.test(length) ||
        Number(length) <= 0
      )
        ? "Zadaj dĺžku v metroch, napríklad 4,850."
        : ""
    );

    if (!form.checkValidity()) {
      $("advanced").open = true;
      form.reportValidity();
      status("Skontroluj označené pole.", "error");
      return null;
    }

    if (length) filters.length = Number(length);

    for (const id of ["budget","seats","power","trunk","year"]) {
      if ($(id).value !== "") {
        filters[id] = $(id).valueAsNumber;
      }
    }

    for (const id of ["drive","fuel","body","style","avoidBrands"]) {
      const value = $(id).value.trim();
      if (value) {
        filters[id === "avoidBrands" ? "avoid" : id] = value;
      }
    }

    const naturalLanguage = query.value.trim().slice(0,1000);

    if (!naturalLanguage && !Object.keys(filters).length) {
      status(
        "Napíš požiadavku alebo nastav aspoň jeden filter.",
        "error"
      );
      query.focus();
      return null;
    }

    return { naturalLanguage, filters };
  }

  function failure(message) {
    return Object.assign(
      new Error(message),
      { publicMessage: message }
    );
  }

  async function accessToken(refresh) {
    if (!window.supabase?.createClient) {
      throw failure(
        "Prihlásenie sa nenačítalo. Obnov stránku."
      );
    }

    client ??= window.supabase.createClient(
      config.supabaseUrl,
      config.supabasePublishableKey || config.supabaseAnonKey,
      {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: false
        }
      }
    );

    const result = await (
      refresh
        ? client.auth.refreshSession()
        : client.auth.getSession()
    );

    if (result.error) {
      throw failure(
        "Prihlásenie sa nepodarilo obnoviť. Skús to znova o chvíľu."
      );
    }

    if (result.data?.session?.access_token) {
      return result.data.session.access_token;
    }

    if (refresh) {
      throw failure("Relácia vypršala. Obnov stránku.");
    }

    const login = await client.auth.signInAnonymously();

    if (login.error || !login.data?.session?.access_token) {
      throw failure(
        "Prihlásenie sa nepodarilo. Skús to znova neskôr."
      );
    }

    return login.data.session.access_token;
  }

  async function search(input, signal) {
    const endpoint = new URL(
      config.apiEndpoint || "/api/search",
      location.href
    );

    if (endpoint.origin !== location.origin) {
      throw failure("Skontroluj nastavenie vyhľadávania.");
    }

    for (let attempt = 0; attempt < 2; attempt++) {
      const token = await accessToken(attempt > 0);

      if (signal.aborted) {
        throw failure("Čas vyhľadávania vypršal.");
      }

      const response = await fetch(endpoint, {
        method: "POST",
        cache: "no-store",
        signal,
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token
        },
        body: JSON.stringify(input)
      });

      const raw = await response.text();

      let data;

      try {
        data = JSON.parse(raw);
      } catch {
        data = null;
      }

      if (!response.ok) {
        if (
          response.status === 401 &&
          data?.code === "invalid_token" &&
          !attempt
        ) {
          continue;
        }

        if (data?.code === "DAILY_LIMIT_REACHED") {
          usage(0);
        }

        const fallback = response.status === 504
          ? "Overovanie trvalo príliš dlho."
          : "Vyhľadávanie je dočasne nedostupné.";

        const err = failure(
          data?.backendVersion &&
          typeof data.message === "string"
            ? data.message
            : fallback
        );

        if (data?.searchSummary?.confirmed?.length) {
          err.publicMessage =
            "Nepodarilo sa overiť tri rôzne autá podľa všetkých podmienok. " +
            (
              data.refunded
                ? "Vyhľadávanie sme ti vrátili."
                : "Vrátenie pokusu sa nepodarilo potvrdiť."
            );
        }

        if (
          response.status === 422 &&
          data?.code === "FILTER_CANDIDATES_NOT_FOUND" &&
          !input.compareCatalogues
        ) {
          err.comparison = data.comparisonFilters;
        }

        throw err;
      }

      if (
        !Array.isArray(data?.cars) ||
        data.cars.length !== 3 ||
        data.cars.some(car => !car?.brand || !car.model) ||
        new Set(
          data.cars.map(car =>
            (car.brand + " " + car.model)
              .toLowerCase()
              .trim()
              .replace(/\s+/g," ")
          )
        ).size !== 3
      ) {
        throw failure(
          "Server nevrátil tri úplné odporúčania."
        );
      }

      return data;
    }
  }

  function node(tag, className = "", value = "") {
    const element = document.createElement(tag);

    if (className) {
      element.className = className;
    }

    element.textContent = value;
    return element;
  }

  function secure(value) {
    try {
      const u = new URL(value);

      return u.protocol === "https:" &&
        !u.username &&
        !u.password
          ? u.href
          : "";
    } catch {
      return "";
    }
  }

  function link(parent, url, title, css = "") {
    const href = secure(url);

    if (!href) return;

    const a = node("a", css, title);

    Object.assign(a, {
      href,
      target: "_blank",
      rel: "noopener noreferrer"
    });

    parent.append(a);
  }

  // Fotografie a ich zdroje.
  function photo(car, wrap, actions, name) {
    const choices = [];
    const seen = new Set();

    function add(url, source) {
      const href = secure(url);

      if (
        href &&
        !seen.has(href) &&
        choices.length < 8
      ) {
        choices.push({ href, source });
        seen.add(href);
      }
    }

    add(car.image || car.imageUrl, car.photoSource);

    for (const item of car.imageCandidates || car.images || []) {
      if (
        item?.modelYearMatched ||
        item?.generationMatched ||
        (
          !car.generation &&
          !car.modelYear &&
          item?.officialCurrentModel
        )
      ) {
        add(item.url, item.source);
      }
    }

    function next() {
      const item = choices.shift();

      if (!item) {
        wrap.replaceChildren(
          node(
            "div",
            "empty-image photo-placeholder",
            "Fotografia modelu nie je dostupná."
          )
        );

        return;
      }

      const img = new Image();

      img.alt = name;
      img.loading = "lazy";
      img.decoding = "async";
      img.referrerPolicy = "no-referrer";

      img.onerror = next;

      img.onload = () => link(
        actions,
        item.source,
        "Zdroj fotografie",
        "card-action card-action-soft"
      );

      wrap.replaceChildren(img);
      img.src = item.href;
    }

    next();
  }

  const number = n => n.toLocaleString("sk-SK", {
    maximumFractionDigits: 3
  });

  const unit = (value, suffix) =>
    Number.isFinite(value)
      ? number(value) + suffix
      : "Neoverené";

  function power(value) {
    const match = String(value).match(
      /(\d+(?:[.,]\d+)?)\s*kW/i
    );

    if (!match) return "Neoverené";

    const kw = Number(match[1].replace(",","."));

    return number(kw) +
      " kW / " +
      Math.round(kw * 1.34102209) +
      " HP" +
      (
        /systémový/i.test(value)
          ? " (systémový výkon)"
          : ""
      );
  }

  function price(value) {
    const match = String(value).match(
      /^(od )?([\d .,]+)\s*€$/i
    );

    if (!match) return value || "Cena neoverená";

    const amount = Number(
      match[2]
        .replace(/\s/g,"")
        .replace(",",".")
    );

    return Number.isFinite(amount)
      ? (match[1] || "") + number(amount) + " €"
      : value;
  }

  // Vytvorenie karty automobilu.
  function card(car, index, sources) {
    const name = car.brand + " " + car.model;

    const article = node(
      "article",
      "carmatch-car-card"
    );

    article.dataset.carIndex = index;

    const wrap = node("div","carmatch-photo-wrap");
    const body = node("div","card-body");
    const actions = node("div","card-actions");

    article.append(wrap,body);

    body.append(
      node(
        "div",
        "card-rank",
        "Odporúčanie č. " + (index + 1)
      ),
      node("h3","card-title",name)
    );

    const subtitle = [
      car.trim,
      car.body,
      car.generation,
      car.modelYear
    ].filter(v => v && v !== "Neoverené");

    if (subtitle.length) {
      body.append(
        node(
          "div",
          "card-subtitle",
          subtitle.join(" · ")
        )
      );
    }

    const specs = node("div","spec-grid");

    const seats = car.verifiedSeatOptions?.length > 1
      ? car.verifiedSeatOptions.join(" / ") + " podľa verzie"
      : car.seats;

    for (const [title,value] of [
      ["Cena",price(car.price)],
      ["Výkon",power(car.power)],
      ["Spotreba WLTP",car.consumptionWltp],
      ["Motor",car.engine],
      ["Sedadlá",seats],
      ["Kufor",unit(car.trunkLiters," l")],
      ["Pohon",car.drivetrain],
      ["Palivo",car.fuel],
      ["Prevodovka",car.transmission],
      ["Dĺžka",unit(car.lengthMm," mm")]
    ]) {
      const field = node("div","spec-item");

      field.append(
        node("b","",title),
        node("span","",value || "Neoverené")
      );

      specs.append(field);
    }

    body.append(specs);

    if (car.reason) {
      body.append(
        node("div","card-reason",car.reason)
      );
    }

    const columns = node("div","card-columns");

    for (const [title,values] of [
      ["Výhody",car.pros],
      ["Nevýhody",car.cons]
    ]) {
      const block = node("div");
      const list = node("ul");

      for (const value of (
        values?.length
          ? values
          : ["Bez overených údajov."]
      )) {
        list.append(node("li","",value));
      }

      block.append(
        node("h4","",title),
        list
      );

      columns.append(block);
    }

    const service = node("div","maintenance");

    service.append(
      node("h4","","Údržba"),
      node(
        "span",
        "",
        car.maintenance || "Neoverené"
      )
    );

    body.append(columns,service,actions);

    link(
      actions,
      car.priceSource,
      "Oficiálna cena",
      "card-action card-action-dark"
    );

    link(
      actions,
      car.configurator,
      "Konfigurátor",
      "card-action card-action-soft"
    );

    if (car.officialUrl !== car.configurator) {
      link(
        actions,
        car.officialUrl,
        "Výrobca",
        "card-action card-action-soft"
      );
    }

    const details = node("details");
    const links = node("div","source-links");

    for (const id of car.sourceIds || []) {
      const source = sources.get(id);

      if (source) {
        link(
          links,
          source.url,
          source.title || id
        );
      }
    }

    if (links.childElementCount) {
      details.append(
        node(
          "summary",
          "",
          "Zdroje k modelu (" +
            links.childElementCount +
            ")"
        ),
        links
      );

      body.append(details);
    }

    photo(car,wrap,actions,name);

    return article;
  }

  // Zvukové upozornenie a vibrácie.
  function feedback() {
    try {
      navigator.vibrate?.([70,40,100]);
    } catch {}

    try {
      const ctx = new AudioContext();
      const tone = ctx.createOscillator();
      const gain = ctx.createGain();

      tone.connect(gain).connect(ctx.destination);

      tone.frequency.value = 760;

      gain.gain.setValueAtTime(
        0.05,
        ctx.currentTime
      );

      gain.gain.exponentialRampToValueAtTime(
        0.0001,
        ctx.currentTime + 0.18
      );

      tone.onended = () => ctx.close().catch(() => {});

      tone.start();
      tone.stop(ctx.currentTime + 0.2);
    } catch {}
  }

  // Alternatívne porovnanie troch vozidiel.
  const option = $("compareOption");
  const compareButton = $("compareButton");

  let proposed = null;

  function resetOption() {
    proposed = null;
    option.hidden = true;
  }

  function showOption(filters,original) {
    if (
      !filters ||
      filters.seats !== 7 ||
      filters.body !== "SUV" ||
      !Number.isFinite(filters.power) ||
      !Number.isFinite(filters.budget) ||
      JSON.stringify(payload()) !== original
    ) {
      return;
    }

    proposed = {original,filters};

    $("compareText").textContent =
      "Nové porovnanie bez obmedzenia značky použije iba tieto filtre — SUV, 7 miest, do " +
      number(filters.budget) +
      " €, od " +
      number(filters.power) +
      " kW. Ostatné textové želania sa neprenesú. Úspešný výber stojí 1 pokus.";

    option.hidden = false;
  }

  form.addEventListener("input",resetOption);
  form.addEventListener("change",resetOption);

  document.querySelectorAll(".example-chip").forEach(
    chip => chip.addEventListener("click",resetOption)
  );

  compareButton.addEventListener("click",() => {
    if (
      !proposed ||
      JSON.stringify(payload()) !== proposed.original
    ) {
      return resetOption();
    }

    executeSearch({
      filters: proposed.filters,
      compareCatalogues: true
    });
  });

  // Hlavná funkcia vyhľadávania.
  async function findCars() {
    if (busy) return;

    const input = payload();

    if (input) {
      await executeSearch(input);
    }
  }

  async function executeSearch(input) {
    if (busy) return;

    resetOption();

    busy = button.disabled = true;

    label.textContent = "Vyhľadávam…";

    section.hidden = true;
    results.replaceChildren();

    $("resultsCount").textContent = "";

    status("Hľadám vhodné autá a overujem údaje…");

    const controller = new AbortController();

    const timer = setTimeout(
      () => controller.abort(),
      280000
    );

    const notice = setTimeout(
      () => status(
        "Overovanie stále prebieha. Môže trvať niekoľko minút."
      ),
      15000
    );

    try {
      const timeout = new Promise((_,reject) =>
        controller.signal.addEventListener(
          "abort",
          () => reject(
            failure(
              "Čas vyhľadávania vypršal. Započítanie pokusu sa nepodarilo overiť."
            )
          ),
          {once:true}
        )
      );

      const data = await Promise.race([
        search(input,controller.signal),
        timeout
      ]);

      const sources = new Map(
        (data.sources || []).map(s => [s.id,s])
      );

      results.replaceChildren(
        ...data.cars.map(
          (car,i) => card(car,i,sources)
        )
      );

      usage(
        data.remaining,
        data.dailyLimit
      );

      section.hidden = false;

      $("resultsCount").textContent = "3 odporúčania";

      $("resultsTitle").textContent =
        input.compareCatalogues
          ? "SUV rôznych značiek"
          : "Autá pre teba";

      status(
        input.compareCatalogues
          ? "Overené tri sedemmiestne SUV bez obmedzenia pôvodu značky."
          : "Hotovo. Našli sme tri autá.",
        "success"
      );

      section.scrollIntoView({
        behavior: "smooth",
        block: "start"
      });

      feedback();

    } catch (error) {
      showOption(
        error.comparison,
        JSON.stringify(input)
      );

      status(
        error.publicMessage ||
        "Vyhľadávanie sa nepodarilo dokončiť. Skontroluj pripojenie a skús to znova.",
        "error"
      );

    } finally {
      clearTimeout(timer);
      clearTimeout(notice);

      busy = button.disabled = false;

      label.textContent = "Nájsť moje auto";
    }
  }

  // Počítadlo znakov.
  const count = () => {
    $("charCount").textContent =
      query.value.length +
      " / " +
      query.maxLength;
  };

  query.addEventListener("input",count);

  query.addEventListener("keydown",event => {
    if (
      event.key === "Enter" &&
      (event.ctrlKey || event.metaKey)
    ) {
      event.preventDefault();
      findCars();
    }
  });

  // Odoslanie formulára.
  form.addEventListener("submit",event => {
    event.preventDefault();
    findCars();
  });

  // Ukážkové požiadavky.
  for (const chip of document.querySelectorAll(".example-chip")) {
    chip.onclick = () => {
      query.value = chip.dataset.example;
      count();
      query.focus();
    };
  }

  // Rozšírené filtre.
  $("advanced").ontoggle = () => {
    form.querySelector(".summary-arrow").textContent =
      $("advanced").open ? "−" : "+";
  };

  $("year").max = new Date().getUTCFullYear() + 1;

  window.findCars = findCars;

  count();

  button.disabled = false;

  status("Pripravené na vyhľadávanie.");
})();