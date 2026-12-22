/* Nocturne — a quiet dream journal. Vanilla JS, Supabase backend, local preview fallback. */
(() => {
  const cfg = window.DREAM_CONFIG || {};
  const remote = Boolean(cfg.supabaseUrl && cfg.supabaseAnonKey && window.supabase);
  const sb = remote ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey) : null;

  const $app = document.getElementById("app");
  const $sheet = document.getElementById("sheet-root");
  const $toast = document.getElementById("toast");
  const state = { tab: "journal", weekBack: 0, user: null, profile: { display_name: "", ai_enabled: true, custom_feelings: [] }, dreams: [], insight: null, busy: false };

  // ---------- helpers ----------
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const today = () => iso(new Date());
  const parse = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
  const nice = (s) => {
    const diff = Math.round((parse(today()) - parse(s)) / 864e5);
    if (diff === 0) return "Last night";
    if (diff === 1) return "Yesterday";
    return parse(s).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
  };
  let toastTimer;
  const toast = (msg) => { $toast.textContent = msg; $toast.classList.add("show"); clearTimeout(toastTimer); toastTimer = setTimeout(() => $toast.classList.remove("show"), 2800); };
  const greeting = () => { const h = new Date().getHours(); return h < 5 ? "Still night" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening"; };
  const longDate = (s, year) => parse(s).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", ...(year ? { year: "numeric" } : {}) });
  const mondayOf = (d) => { const m = new Date(d); m.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return m; };
  const byDate = () => { const m = new Map(); state.dreams.forEach((d) => m.set(d.dream_date, [...(m.get(d.dream_date) || []), d])); return m; };

  // ---------- how a dream felt: one continuous scale from nightmare to beautiful ----------
  const hexRGB = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const mixHex = (a, b, t) => { const A = hexRGB(a), B = hexRGB(b); return "#" + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, "0")).join(""); };
  const ramp = (stops, t) => { t = Math.max(0, Math.min(1, t)); const k = t * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(k)); return mixHex(stops[i], stops[i + 1], k - i); };
  const TONES = [
    [15, "A nightmare", "Glad to be awake"],
    [38, "Unsettling", "Something felt off"],
    [62, "Mixed", "Some light, some shadow"],
    [85, "Pleasant", "A good place to be"],
    [101, "Beautiful", "I didn’t want to wake up"],
  ];
  const toneOf = (v) => TONES.find((t) => v < t[0]) || TONES[2];
  const toneColor = (v) => ramp(["#5b4670", "#8e7fb5", "#b9a7d6", "#efb29b", "#f1c27a"], (v ?? 50) / 100);
  const hasTone = (d) => typeof d.tone === "number";

  const FEELINGS = ["calm", "rested", "joyful", "tender", "curious", "nostalgic", "puzzled", "uneasy", "anxious", "sad", "afraid", "drained"];
  const CUES = {
    afraid: /\b(fear|scar|afraid|terrif|chas|monster|scream|hid(e|ing)|attack|angst|verfolg)/i,
    anxious: /\b(late|exam|test|miss(ed|ing)|forgot|couldn.?t|can.?t|trapped|stuck|fall(ing)?|panic|lost my|stress)/i,
    uneasy: /\b(strange|wrong|weird|eerie|creep|dark|empty|unknown|lost|stranger)/i,
    joyful: /\b(fly|flying|flew|laugh|happy|joy|danc|celebrat|beautiful|free|sunlight|bright|lach|flieg)/i,
    calm: /\b(calm|quiet|peace|float|still|gentle|soft|sea|ocean|lake|water|garden|ruhig)/i,
    sad: /\b(cry|crying|cried|tears|sad|died|death|funeral|goodbye|gone|grief|wein|traurig)/i,
    curious: /\b(door|discover|explor|found|hidden|secret|room|wonder|map|key|tunnel|stairs)/i,
    tender: /\b(hug|kiss|love|held|holding|mother|father|mom|mum|dad|grand|baby|friend|liebe|umarm)/i,
    nostalgic: /\b(childhood|school|old house|grew up|years ago|used to|remember|kindergarten|grandma|grandpa)/i,
    puzzled: /\b(confus|made no sense|didn.?t understand|odd|puzzl|somehow|suddenly|changed into|turned into)/i,
  };
  function guessFeelings(text, tone, options) {
    const scored = Object.entries(CUES).map(([f, re]) => [f, (text.match(new RegExp(re.source, "gi")) || []).length]).filter(([f, n]) => n && options.includes(f));
    scored.sort((a, b) => b[1] - a[1]);
    let out = scored.slice(0, 3).map(([f]) => f);
    if (tone != null) {
      if (tone < 25 && !out.some((f) => ["afraid", "anxious", "uneasy"].includes(f))) out.unshift(tone < 12 ? "afraid" : "uneasy");
      if (tone > 75 && !out.some((f) => ["joyful", "calm", "tender"].includes(f))) out.unshift(tone > 88 ? "joyful" : "calm");
    }
    return [...new Set(out)].slice(0, 3);
  }

  // ---------- data layer ----------
  const LS = "nocturne.preview";
  const local = {
    read() { try { return JSON.parse(localStorage.getItem(LS)) || {}; } catch { return {}; } },
    write(patch) { try { localStorage.setItem(LS, JSON.stringify({ ...this.read(), ...patch })); } catch {} },
  };
  const store = {
    async load() {
      if (!remote) {
        const d = local.read();
        state.dreams = d.dreams || [];
        state.profile = { ...state.profile, ...(d.profile || {}) };
        return;
      }
      const [dreams, profile, insight] = await Promise.all([
        sb.from("dreams").select("*").order("dream_date", { ascending: false }).order("created_at", { ascending: false }).limit(200),
        sb.from("profiles").select("*").eq("id", state.user.id).maybeSingle(),
        sb.from("insights").select("*").order("created_at", { ascending: false }).limit(1).maybeSingle(),
      ]);
      if (dreams.error) throw dreams.error;
      state.dreams = dreams.data || [];
      if (profile.data) state.profile = { ...profile.data, custom_feelings: profile.data.custom_feelings || [] };
      else await sb.from("profiles").upsert({ id: state.user.id });
      state.insight = insight.data || null;
    },
    async saveDream(d) {
      const feelings = (d.feelings || []).slice(0, 8);
      const fields = { dream_date: d.dream_date, title: d.title || null, body: d.body, mood: feelings[0] || null, lucid: !!d.lucid, tone: hasTone(d) ? Math.round(d.tone) : null, feelings };
      let saved;
      if (!remote) {
        saved = d.id ? { ...state.dreams.find((x) => x.id === d.id), ...fields }
          : { id: crypto.randomUUID(), themes: [], symbols: [], emotions: [], reflection: null, created_at: new Date().toISOString(), ...fields };
      } else {
        const q = d.id ? sb.from("dreams").update(fields).eq("id", d.id) : sb.from("dreams").insert(fields);
        const { data, error } = await q.select().single();
        if (error) throw error;
        saved = data;
      }
      state.dreams = [saved, ...state.dreams.filter((x) => x.id !== saved.id)].sort((a, b) => b.dream_date.localeCompare(a.dream_date) || (b.created_at || "").localeCompare(a.created_at || ""));
      if (!remote) local.write({ dreams: state.dreams });
      return saved;
    },
    async removeDream(id) {
      if (remote) { const { error } = await sb.from("dreams").delete().eq("id", id); if (error) throw error; }
      state.dreams = state.dreams.filter((x) => x.id !== id);
      if (!remote) local.write({ dreams: state.dreams });
    },
    async analyze(id) {
      if (!remote || !state.profile.ai_enabled) return null;
      const { data, error } = await sb.functions.invoke("analyze-dream", { body: { dream_id: id } });
      if (error || !data?.dream) throw new Error(data?.error || "Reflection unavailable");
      state.dreams = state.dreams.map((x) => (x.id === id ? data.dream : x));
      return data.dream;
    },
    async refreshInsights() {
      const { data, error } = await sb.functions.invoke("analyze-dream", { body: { mode: "insights" } });
      if (error || !data?.insight) throw new Error(data?.error || "Reflections unavailable right now");
      state.insight = data.insight;
    },
    async saveProfile(patch) {
      state.profile = { ...state.profile, ...patch };
      if (!remote) return local.write({ profile: state.profile });
      const { error } = await sb.from("profiles").upsert({ id: state.user.id, display_name: state.profile.display_name, ai_enabled: state.profile.ai_enabled, custom_feelings: state.profile.custom_feelings || [] });
      if (error) throw error;
    },
    // Pre-select how the dreamer probably woke, from their own words. AI when available, a gentle keyword read otherwise.
    async suggestFeelings(text, tone, options) {
      if (remote && state.profile.ai_enabled) {
        try {
          const { data, error } = await sb.functions.invoke("analyze-dream", { body: { mode: "feelings", text: text.slice(0, 8000), tone, options } });
          if (!error && Array.isArray(data?.feelings)) return data.feelings.map((f) => String(f).toLowerCase().trim()).filter(Boolean).slice(0, 4);
        } catch {}
      }
      return guessFeelings(text, tone, options);
    },
  };

  const icons = {
    journal: `<svg viewBox="0 0 26 26" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M6 4h12a2 2 0 0 1 2 2v16H8a2 2 0 0 1-2-2z"/><path d="M10 4v18"/><path class="accent" d="M13 9h4v3h-4z" stroke="none" fill="currentColor"/></svg>`,
    insights: `<svg viewBox="0 0 26 26" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M13 3l9 5-9 5-9-5z"/><path d="M4 13l9 5 9-5"/><path d="M4 18l9 5 9-5"/><circle class="accent" cx="13" cy="8" r="2" stroke="none" fill="currentColor"/></svg>`,
    profile: `<svg viewBox="0 0 26 26" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><circle cx="13" cy="9" r="4.5"/><path d="M4 23c1-5 5-7 9-7s8 2 9 7z"/><circle class="accent" cx="13" cy="9" r="1.8" stroke="none" fill="currentColor"/></svg>`,
  };

  // ---------- views ----------
  const hero = (eyebrow, title, slim) => {
    const sc = window.NocturneScenes.current();
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", sc.top);
    return `
    <header class="hero ${slim ? "slim" : ""} ink-${sc.ink}">
      <div class="scene-wrap" data-scene>${window.NocturneScenes.svg(sc)}</div><div class="hero-shade"></div>
      <div class="hero-top"><div><div class="eyebrow">${esc(eyebrow)}</div><h1>${title}</h1></div>
      ${remote ? "" : `<span class="preview-pill">Preview · on this device</span>`}</div>
    </header>`;
  };

  const chips = (d, max = 5) => {
    const all = [...(d.themes || []).map((t) => ["", t]), ...(d.symbols || []).map((t) => ["sym", t]), ...(d.emotions || []).map((t) => ["emo", t])].slice(0, max);
    if (!all.length) {
      const woke = d.feelings?.length ? d.feelings : d.mood ? [d.mood] : [];
      return woke.length ? `<div class="chips">${woke.slice(0, max).map((f) => `<span class="chip ghost">woke ${esc(f)}</span>`).join("")}</div>` : "";
    }
    return `<div class="chips">${all.map(([c, t]) => `<span class="chip ${c}">${esc(t)}</span>`).join("")}</div>`;
  };
  const toneDot = (d) => (hasTone(d) ? `<i class="tone-dot" style="--c:${toneColor(d.tone)}" title="${esc(toneOf(d.tone)[1])}"></i>` : "");

  // A horizontally scrolling strip of weeks, newest on the right.
  function weekStrip() {
    const by = byDate(), now = parse(today()), thisMon = mondayOf(now);
    const oldest = state.dreams.length ? mondayOf(parse(state.dreams[state.dreams.length - 1].dream_date)) : thisMon;
    const count = Math.min(156, Math.max(8, Math.round((thisMon - oldest) / (7 * 864e5)) + 2));
    let html = "";
    for (let w = count - 1; w >= 0; w--) {
      const mon = new Date(thisMon); mon.setDate(thisMon.getDate() - 7 * w);
      html += `<div class="wk" data-back="${w}">${[...Array(7)].map((_, i) => {
        const d = new Date(mon); d.setDate(mon.getDate() + i);
        const key = iso(d), list = by.get(key), has = !!list, tone = list?.find(hasTone)?.tone;
        return `<div class="day ${has ? "logged" : ""} ${key === today() ? "today" : ""} ${d > now ? "future" : ""}" data-date="${key}" aria-label="${d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}${has ? ", dream logged" : ""}">
          <small>${d.toLocaleDateString(undefined, { weekday: "narrow" })}</small><b>${d.getDate()}</b><i ${tone != null ? `style="--c:${toneColor(tone)}"` : ""}></i></div>`;
      }).join("")}</div>`;
    }
    return `<div class="weeks" data-calendar role="button" tabindex="0" aria-label="Your nights, week by week. Opens the calendar.">${html}</div>
      <div class="week-nav"><button data-wk-step="-1" aria-label="Earlier week">‹</button><p class="week-note" id="week-note"></p><button data-wk-step="1" aria-label="Later week">›</button></div>`;
  }
  function weekNote(back) {
    const by = byDate(), thisMon = mondayOf(parse(today()));
    const mon = new Date(thisMon); mon.setDate(thisMon.getDate() - 7 * back);
    let n = 0;
    for (let i = 0; i < 7; i++) { const d = new Date(mon); d.setDate(mon.getDate() + i); if (by.has(iso(d))) n++; }
    const sun = new Date(mon); sun.setDate(mon.getDate() + 6);
    const span = back === 0 ? "This week" : back === 1 ? "Last week" : `${mon.getDate()}${mon.getMonth() !== sun.getMonth() ? " " + mon.toLocaleDateString(undefined, { month: "short" }) : ""} – ${sun.toLocaleDateString(undefined, { day: "numeric", month: "short" })}`;
    return n ? `${span} · ${n} ${n === 1 ? "night" : "nights"} remembered` : back === 0 ? "No dreams logged yet this week" : `${span} · no dreams logged`;
  }
  function wireWeeks() {
    const el = $app.querySelector(".weeks"); if (!el) return;
    const note = $app.querySelector("#week-note"), weeks = el.children.length;
    const idx = () => Math.round(el.scrollLeft / el.clientWidth);
    const update = () => { const back = weeks - 1 - idx(); state.weekBack = back; note.textContent = weekNote(back); $app.querySelector('[data-wk-step="1"]').disabled = back <= 0; $app.querySelector('[data-wk-step="-1"]').disabled = back >= weeks - 1; };
    el.scrollLeft = (weeks - 1 - Math.min(state.weekBack || 0, weeks - 1)) * el.clientWidth;
    update();
    let t; el.addEventListener("scroll", () => { clearTimeout(t); t = setTimeout(update, 60); }, { passive: true });
  }

  function journalView() {
    const name = state.profile.display_name ? `, <em>${esc(state.profile.display_name)}</em>` : "";
    const doneToday = state.dreams.some((d) => d.dream_date === today());
    const entries = state.dreams.map((d) => `
      <button class="entry" data-open="${d.id}">
        <div class="date">${toneDot(d)}${esc(nice(d.dream_date))}${d.lucid ? `<span class="lucid">◆ lucid</span>` : ""}</div>
        <h3>${esc(d.title || "Untitled dream")}</h3><p>${esc(d.body)}</p>${chips(d)}
      </button>`).join("");
    return `${hero(new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" }), `${greeting()}${name}`)}
      <main class="body">
        <button class="tonight" data-new>
          <span class="moon"></span>
          <div><strong>${doneToday ? "Add another dream" : "Tonight’s entry"}</strong><span>${doneToday ? "Last night is already on the page" : "Write it down before it fades"}</span></div>
          <span class="plus" aria-hidden="true">+</span>
        </button>
        ${weekStrip()}
        <div class="section-title"><h2>Recent dreams</h2><span>${state.dreams.length || ""}</span></div>
        ${entries ? `<div class="timeline">${entries}</div>` : `<div class="empty"><h3>A blank first page</h3>Your dreams will gather here, newest first.<br>Start with whatever you remember — even a single image.</div>`}
      </main>`;
  }

  const tally = (key) => {
    const m = new Map();
    state.dreams.forEach((d) => (d[key] || []).forEach((t) => m.set(t, (m.get(t) || 0) + 1)));
    return [...m].sort((a, b) => b[1] - a[1]).slice(0, 6);
  };
  const bars = (rows, alt) => { const max = rows[0]?.[1] || 1; return rows.map(([n, c]) => `<div class="bar-row ${alt ? "alt" : ""}"><span>${esc(n)}</span><div class="track"><div class="fill" style="width:${Math.round((c / max) * 100)}%"></div></div><em>${c}</em></div>`).join(""); };
  function streak() {
    const s = new Set(state.dreams.map((d) => d.dream_date)); const d = parse(today()); let n = 0;
    if (!s.has(iso(d))) d.setDate(d.getDate() - 1);
    while (s.has(iso(d))) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }

  function insightsView() {
    const n = state.dreams.length, themes = tally("themes"), emos = tally("emotions"), syms = tally("symbols");
    const c = state.insight?.content;
    const ai = state.profile.ai_enabled;
    let reflect;
    if (!remote) reflect = `<div class="card"><h3>Reflections</h3><p class="muted">Connect your Supabase project to let patterns surface across your dreams. Until then, everything stays on this device.</p></div>`;
    else if (!ai) reflect = `<div class="card"><h3>Reflections are off</h3><p class="muted">You can turn them back on in your profile whenever you like.</p></div>`;
    else if (n < 3) reflect = `<div class="card"><h3>Patterns need a little time</h3><p class="muted">After three dreams, threads between them will start to appear here. ${3 - n} more to go.</p></div>`;
    else reflect = `
      ${c ? `<div class="card"><h3>What’s moving through</h3><p>${esc(c.overview)}</p>${c.question ? `<p class="question">${esc(c.question)}</p>` : ""}</div>
      ${(c.threads || []).length ? `<div class="card"><h3>Threads</h3>${c.threads.map((t) => `<div class="thread"><strong>${esc(t.title)}</strong><p>${esc(t.description)}</p>${(t.dates || []).length ? `<span class="muted">${t.dates.length} dreams</span>` : ""}</div>`).join("")}</div>` : ""}
      ${(c.themes || []).length ? `<div class="card"><h3>Themes, in words</h3>${c.themes.map((t) => `<p><b>${esc(t.name)}</b> — ${esc(t.note)}</p>`).join("")}</div>` : ""}` : ""}
      <button class="btn soft" data-refresh ${state.busy ? "disabled" : ""}>${state.busy ? "Reading across your dreams…" : c ? "Look again" : "Look for threads"}</button>
      ${c ? `<p class="muted" style="text-align:center;margin-top:10px">Last read ${new Date(state.insight.created_at).toLocaleDateString(undefined, { day: "numeric", month: "short" })} · ${state.insight.dream_count} dreams</p>` : ""}`;
    return `${hero("Insights", "What your nights <em>return to</em>", true)}
      <main class="body">
        <div class="stats"><div class="stat"><b>${n}</b><span>Dreams</span></div><div class="stat"><b>${streak()}</b><span>Night streak</span></div><div class="stat"><b>${state.dreams.filter((d) => d.lucid).length}</b><span>Lucid</span></div></div>
        <p class="helper-note">Observations, not answers. You know your own mind best.</p>
        ${themes.length ? `<div class="card"><h3>Recurring themes</h3>${bars(themes)}</div>` : ""}
        ${emos.length ? `<div class="card"><h3>Emotional weather</h3>${bars(emos, true)}</div>` : ""}
        ${syms.length ? `<div class="card"><h3>Images that return</h3><div class="chips">${syms.map(([s, k]) => `<span class="chip sym">${esc(s)}${k > 1 ? ` · ${k}` : ""}</span>`).join("")}</div></div>` : ""}
        ${reflect}
      </main>`;
  }

  function profileView() {
    return `${hero("Profile", "Your <em>quiet corner</em>", true)}
      <main class="body">
        <div class="card">
          <label class="field">Name<input id="p-name" maxlength="40" autocomplete="given-name" value="${esc(state.profile.display_name || "")}" placeholder="What should we call you?"></label>
          ${remote ? "" : `<p class="muted">Preview mode — no account yet.</p>`}
          <button class="btn small soft" data-save-name>Save name</button>
        </div>
        ${remote ? accountCard() : ""}
        <div class="card">
          <div class="row"><div><b>Gentle reflections</b><span class="muted">Let AI note themes in each dream and threads across them.</span></div>
          <button class="switch" role="switch" aria-checked="${state.profile.ai_enabled}" aria-label="Gentle reflections" data-ai></button></div>
        </div>
        ${(state.profile.custom_feelings || []).length ? `<div class="card">
          <h3>Your own feelings</h3>
          <p class="muted">Added while writing. They’re offered with every new dream.</p>
          <div class="chips">${state.profile.custom_feelings.map((f) => `<span class="chip ghost removable">${esc(f)}<button data-unfeel="${esc(f)}" aria-label="Remove ${esc(f)}">×</button></span>`).join("")}</div>
        </div>` : ""}
        <div class="card">
          <h3>Privacy</h3>
          <p>${remote ? "Your dreams are stored in your private account. Database rules allow only you to read or change them — nobody else, including other signed-in users." : "Your dreams are stored only in this browser."}</p>
          <div class="stack"><button class="btn soft" data-export>Export my journal</button>
          ${remote ? `${state.user.is_anonymous ? "" : `<button class="btn soft" data-signout>Sign out</button>`}<button class="btn danger" data-delete-account>Delete account and all dreams</button>` : `<button class="btn danger" data-wipe>Erase everything on this device</button>`}</div>
        </div>
      </main>`;
  }

  // Anonymous users can turn this device's journal into a normal account (email, then password).
  function accountCard() {
    if (!state.user.is_anonymous) return `<div class="card"><h3>Account</h3><p class="muted">Saved as ${esc(state.user.email)}. Sign in with it on any device.</p></div>`;
    return `<form class="card" id="save-account"><h3>Keep your journal</h3>
      <p class="muted">Right now Nocturne knows you only on this device. Add an email and password to read your dreams anywhere.</p>
      <label class="field">Email<input name="email" type="email" required autocomplete="email"></label>
      <label class="field">Password<input name="password" type="password" required minlength="8" autocomplete="new-password"></label>
      <div class="stack"><button class="btn" type="submit">Save my account</button>
      <button class="btn soft" type="button" data-use-existing>I already have an account</button></div></form>`;
  }

  function render() {
    if (remote && (!state.user || showSignIn)) return renderAuth();
    const view = { journal: journalView, insights: insightsView, profile: profileView }[state.tab]();
    $app.innerHTML = `${view}<nav class="tabs" aria-label="Main">${["journal", "insights", "profile"].map((t) =>
      `<button class="tab" data-tab="${t}" ${state.tab === t ? 'aria-current="page"' : ""}>${icons[t]}${t[0].toUpperCase() + t.slice(1)}</button>`).join("")}</nav>`;
    wireWeeks();
  }

  // ---------- sheets ----------
  // A sheet is sized to the *visual* viewport, so when the on-screen keyboard opens the sheet shrinks
  // above it instead of the page being pushed up and the top of the sheet disappearing.
  let sheetCleanup = null, sheetEscape = null;
  function closeSheet() {
    sheetCleanup?.(); sheetCleanup = null; sheetEscape = null;
    $sheet.innerHTML = ""; document.body.classList.remove("sheet-open");
  }
  function mountSheet(html, { onEscape, swap } = {}) {
    const wasOpen = !!$sheet.firstElementChild;
    sheetCleanup?.();
    $sheet.innerHTML = `<div class="scrim ${swap || wasOpen ? "swap" : ""}">${html}</div>`;
    document.body.classList.add("sheet-open");
    const scrim = $sheet.firstElementChild, vv = window.visualViewport;
    const fit = () => { if (!vv) return; scrim.style.top = `${vv.offsetTop}px`; scrim.style.height = `${vv.height}px`; };
    fit();
    vv?.addEventListener("resize", fit); vv?.addEventListener("scroll", fit);
    let extra = null;
    sheetCleanup = () => { vv?.removeEventListener("resize", fit); vv?.removeEventListener("scroll", fit); extra?.(); };
    sheetEscape = onEscape || closeSheet;
    scrim.onCleanup = (fn) => { extra = fn; };
    return scrim;
  }

  // ----- the dream orb: a small living sky that answers the slider -----
  const ORB_SKY_TOP = ["#17132a", "#2e2a55", "#5d5a92", "#e7b9b4", "#f6d6bd"];
  const ORB_SKY_BOT = ["#35263f", "#4f4170", "#a493c4", "#d9b6cf", "#c9b3d9"];
  const ORB_IN = ["#6e5a80", "#9b8db8", "#efe9fa", "#fff6e6", "#fffaf0"];
  const ORB_OUT = ["#2a2038", "#4c4372", "#9c8fc6", "#f0b79c", "#f3c47c"];
  const ORB_ECHO = ["#b08fc0", "#a99ad0", "#e6def6", "#fff0dd", "#fff1d6"];
  function orbSVG() {
    const st = Array.from({ length: 26 }, (_, i) => { const a = (i * 137.5 * Math.PI) / 180, rr = 70 + ((i * 53) % 60); return `<circle cx="${(150 + Math.cos(a) * rr * 1.25).toFixed(1)}" cy="${(98 + Math.sin(a) * rr * 0.7).toFixed(1)}" r="${(0.6 + (i % 3) * 0.35).toFixed(2)}"/>`; }).join("");
    return `<svg class="orb" viewBox="0 0 300 196" aria-hidden="true">
      <defs>
        <linearGradient id="ob-sky" x1="0" y1="0" x2="0" y2="1"><stop id="ob-s0" offset="0"/><stop id="ob-s1" offset="1"/></linearGradient>
        <radialGradient id="ob-fill" cx=".38" cy=".34" r=".75"><stop id="ob-f0" offset="0"/><stop id="ob-f1" offset="1"/></radialGradient>
        <radialGradient id="ob-glow"><stop offset="0" stop-color="#ffe9c2" stop-opacity=".95"/><stop offset=".55" stop-color="#ffe0b8" stop-opacity=".25"/><stop offset="1" stop-color="#ffe0b8" stop-opacity="0"/></radialGradient>
        <filter id="ob-blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="9"/></filter>
        <filter id="ob-soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3"/></filter>
        <clipPath id="ob-clip"><rect width="300" height="196" rx="28"/></clipPath>
      </defs>
      <g clip-path="url(#ob-clip)">
        <rect width="300" height="196" fill="url(#ob-sky)"/>
        <g id="ob-stars" fill="#fffaf0">${st}</g>
        <circle id="ob-glow" cx="150" cy="96" r="96" fill="url(#ob-glow)"/>
        <path id="ob-e2" fill="none" stroke-width="1"/>
        <path id="ob-e1" fill="none" stroke-width="1.4"/>
        <path id="ob-body" fill="url(#ob-fill)"/>
        <path id="ob-core" fill="#fff" opacity=".18"/>
        <ellipse id="ob-ref" cx="150" cy="184" rx="46" ry="5" filter="url(#ob-soft)"/>
        <g id="ob-clouds" filter="url(#ob-blur)" fill="#1a1426">
          <ellipse cx="80" cy="138" rx="80" ry="20"/><ellipse cx="230" cy="74" rx="70" ry="16"/><ellipse cx="180" cy="154" rx="90" ry="18"/>
        </g>
      </g></svg>`;
  }
  function orbDriver(svg, getT) {
    const q = (s) => svg.querySelector(s);
    const els = { s0: q("#ob-s0"), s1: q("#ob-s1"), f0: q("#ob-f0"), f1: q("#ob-f1"), body: q("#ob-body"), core: q("#ob-core"), e1: q("#ob-e1"), e2: q("#ob-e2"), glow: q("#ob-glow"), stars: q("#ob-stars"), clouds: q("#ob-clouds"), ref: q("#ob-ref") };
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0, ph = 0, last = performance.now();
    const shape = (R, amp, p, cx = 150, cy = 96) => {
      let d = "";
      for (let i = 0; i <= 90; i++) {
        const a = (i / 90) * Math.PI * 2;
        const rr = R + amp * (0.55 * Math.sin(5 * a + p) + 0.3 * Math.sin(8 * a - p * 1.4) + 0.15 * Math.sin(13 * a + p * 0.6));
        d += `${i ? "L" : "M"}${(cx + Math.cos(a) * rr).toFixed(1)},${(cy + Math.sin(a) * rr).toFixed(1)}`;
      }
      return d + "Z";
    };
    function frame(now) {
      const t = getT(), bad = 1 - t, dt = Math.min(60, now - last); last = now;
      ph += dt * 0.001 * (0.5 + bad * 1.9);
      const amp = 0.6 + Math.pow(bad, 1.5) * 12;
      els.s0.setAttribute("stop-color", ramp(ORB_SKY_TOP, t)); els.s1.setAttribute("stop-color", ramp(ORB_SKY_BOT, t));
      els.f0.setAttribute("stop-color", ramp(ORB_IN, t)); els.f1.setAttribute("stop-color", ramp(ORB_OUT, t));
      els.body.setAttribute("d", shape(50 + t * 4, amp, ph));
      els.core.setAttribute("d", shape(24 + t * 6, amp * 0.5, -ph * 1.3, 140, 86));
      const ec = ramp(ORB_ECHO, t);
      els.e1.setAttribute("d", shape(66 + Math.sin(ph * 0.9) * 2.5, amp * 1.35, ph * 0.7 + 1)); els.e1.setAttribute("stroke", ec); els.e1.setAttribute("opacity", (0.18 + bad * 0.5).toFixed(2));
      els.e2.setAttribute("d", shape(82 + Math.sin(ph * 0.6 + 1) * 3, amp * 1.7, -ph * 0.5 + 2)); els.e2.setAttribute("stroke", ec); els.e2.setAttribute("opacity", (0.1 + bad * 0.35).toFixed(2));
      els.glow.setAttribute("opacity", (0.05 + Math.pow(t, 1.5) * 0.95).toFixed(2));
      els.stars.setAttribute("opacity", (0.15 + t * 0.7 * (0.85 + 0.15 * Math.sin(ph * 3))).toFixed(2));
      els.clouds.setAttribute("opacity", (Math.pow(bad, 1.3) * 0.95).toFixed(2));
      els.clouds.setAttribute("transform", `translate(${(Math.sin(ph * 0.35) * 26).toFixed(1)} 0)`);
      els.ref.setAttribute("fill", ramp(ORB_OUT, t)); els.ref.setAttribute("opacity", (0.15 + t * 0.4).toFixed(2));
      if (!still) raf = requestAnimationFrame(frame);
    }
    frame(performance.now());
    return { stop: () => cancelAnimationFrame(raf), poke: () => still && frame(performance.now()) };
  }

  // ----- new / edit entry: how it felt → write it down → how you woke -----
  function openEditor(existing, date) {
    const d = existing
      ? { ...existing, tone: hasTone(existing) ? existing.tone : 50, feelings: [...(existing.feelings?.length ? existing.feelings : existing.mood ? [existing.mood] : [])] }
      : { dream_date: date || today(), title: "", body: "", tone: 50, lucid: false, feelings: [] };
    const snapshot = () => JSON.stringify([d.title, d.body, d.tone, d.lucid, d.feelings]);
    const initial = snapshot();
    let step = 0, orb = null, suggesting = false, suggested = new Set(), suggestedFor = existing ? existing.body : null, feelTouched = !!existing && d.feelings.length > 0, adding = false;

    const scrim = mountSheet(`<div class="sheet editor" role="dialog" aria-modal="true" aria-label="Dream entry">
      <div class="sheet-head"><button data-back>Cancel</button><div class="steps" aria-hidden="true"><i></i><i></i><i></i></div><button class="primary" data-next>Next</button></div>
      <div class="editor-body"></div></div>`, { onEscape: () => back() });
    const sheet = scrim.firstElementChild, $body = sheet.querySelector(".editor-body");
    const $back = sheet.querySelector(".sheet-head [data-back]"), $next = sheet.querySelector(".sheet-head [data-next]");
    scrim.onCleanup(() => orb?.stop());

    const options = () => [...new Set([...FEELINGS, ...(state.profile.custom_feelings || []), ...suggested, ...d.feelings])];
    const toneRead = () => { const [, name, sub] = toneOf(d.tone); return { name, sub }; };

    const views = [
      () => `<div class="feel">
          <div class="eyebrow">${esc(longDate(d.dream_date))}</div>
          <h2>How did the dream feel?</h2>
          <div class="orb-frame">${orbSVG()}</div>
          <div class="tone-read" aria-live="polite"><strong id="tone-name">${esc(toneRead().name)}</strong><span id="tone-sub">${esc(toneRead().sub)}</span></div>
          <input type="range" class="tone-range" min="0" max="100" step="1" value="${Math.round(d.tone)}" aria-label="How the dream felt, from nightmare to beautiful" aria-valuetext="${esc(toneRead().name)}">
          <div class="tone-ends"><span>Nightmare</span><span>Beautiful</span></div>
          <button class="lucid-row" role="switch" aria-checked="${d.lucid}" data-lucid>
            <span class="lucid-ico" aria-hidden="true">◆</span>
            <span class="lucid-text"><b>It was a lucid dream</b><small>I knew I was dreaming</small></span>
            <span class="switch" aria-hidden="true"></span>
          </button>
          <button class="btn" data-next>Continue</button>
        </div>`,
      () => `<div class="write">
          <button class="tone-chip" data-goto="0" aria-label="Change how it felt"><i style="background:${toneColor(d.tone)}"></i>${esc(toneRead().name)}${d.lucid ? " · lucid" : ""}</button>
          <input id="e-title" class="w-title" maxlength="80" placeholder="A title, if one comes" value="${esc(d.title || "")}" autocomplete="off">
          <div class="w-date">${esc(longDate(d.dream_date))}</div>
          <textarea id="e-body" class="w-body" maxlength="20000" placeholder="Start anywhere — a place, a face, a feeling…">${esc(d.body)}</textarea>
        </div>`,
      () => {
        const opts = options();
        return `<div class="woke">
          <h2>How did you wake up feeling?</h2>
          <p class="woke-note">${suggesting ? `<span class="pulse"></span>Reading what you wrote…` : suggested.size ? `<span class="spark">✦</span> A few are picked from your words. Change anything.` : "Choose any that fit."}</p>
          <div class="feelings">${opts.map((f) => {
            const chip = `<button class="feel-chip ${suggested.has(f) ? "sugg" : ""}" data-feel="${esc(f)}" aria-pressed="${d.feelings.includes(f)}">${suggested.has(f) ? `<span class="spark" aria-hidden="true">✦</span>` : ""}${esc(f)}</button>`;
            const own = !FEELINGS.includes(f) && (state.profile.custom_feelings || []).includes(f);
            return own ? `<span class="feel-own">${chip}<button class="feel-x" data-del-feel="${esc(f)}" aria-label="Remove ${esc(f)}">×</button></span>` : chip;
          }).join("")}
            ${adding ? `<input class="feel-input" maxlength="24" placeholder="your word" aria-label="Add your own feeling" enterkeyhint="done">` : `<button class="feel-chip add" data-add-feel>+ your own</button>`}
          </div>
          <button class="btn" data-save>${existing ? "Save changes" : "Keep this dream"}</button>
        </div>`;
      },
    ];

    function paint(focus) {
      orb?.stop(); orb = null;
      sheet.dataset.step = step;
      sheet.querySelectorAll(".steps i").forEach((el, i) => el.classList.toggle("on", i <= step));
      $back.textContent = step ? "Back" : "Cancel";
      $next.textContent = step === 2 ? (existing ? "Save" : "Keep") : "Next";
      $next.toggleAttribute("data-save", step === 2); $next.toggleAttribute("data-next", step !== 2);
      $body.innerHTML = views[step]();
      $body.scrollTop = 0;
      if (step === 0) {
        const range = $body.querySelector(".tone-range");
        orb = orbDriver($body.querySelector(".orb"), () => d.tone / 100);
        const setFill = () => range.style.setProperty("--p", `${d.tone}%`);
        setFill();
        let band = toneOf(d.tone)[1];
        range.addEventListener("input", () => {
          d.tone = Number(range.value); setFill(); orb.poke();
          const { name, sub } = toneRead();
          if (name !== band) { band = name; navigator.vibrate?.(6); }
          $body.querySelector("#tone-name").textContent = name; $body.querySelector("#tone-sub").textContent = sub;
          range.setAttribute("aria-valuetext", name);
        });
      }
      if (step === 1) {
        const ta = $body.querySelector("#e-body"), ti = $body.querySelector("#e-title");
        ta.addEventListener("input", () => { d.body = ta.value; });
        ti.addEventListener("input", () => { d.title = ti.value; });
        ti.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); ta.focus(); } });
        if (focus !== false && !d.body) ta.focus({ preventScroll: true });
      }
      if (step === 2) {
        const inp = $body.querySelector(".feel-input");
        if (inp) {
          inp.focus();
          const commit = async () => {
            const v = inp.value.trim().toLowerCase().replace(/\s+/g, " ");
            adding = false;
            if (v) {
              if (!d.feelings.includes(v)) d.feelings.push(v);
              feelTouched = true;
              if (!FEELINGS.includes(v) && !(state.profile.custom_feelings || []).includes(v)) {
                try { await store.saveProfile({ custom_feelings: [...(state.profile.custom_feelings || []), v].slice(-30) }); } catch { toast("Couldn’t remember that word for next time"); }
              }
            }
            paint();
          };
          inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); inp.blur(); } if (e.key === "Escape") { e.stopPropagation(); inp.value = ""; inp.blur(); } });
          inp.addEventListener("blur", commit, { once: true });
        }
      }
    }

    async function suggest() {
      const text = d.body.trim();
      if (!text || text === suggestedFor) return;
      suggestedFor = text; suggesting = true; paint();
      const got = await store.suggestFeelings(text, d.tone, options()).catch(() => []);
      suggesting = false;
      if (suggestedFor !== text) return;
      suggested = new Set(got);
      if (!feelTouched) d.feelings = [...got];
      if (step === 2 && !adding) paint();
    }

    function go(n) {
      if (n === 2 && !d.body.trim()) { toast("Write a few words first"); return $body.querySelector("#e-body")?.focus(); }
      step = n; paint();
      if (step === 2) suggest();
    }
    function back() {
      if (adding) { adding = false; return paint(); }
      if (step > 0) return go(step - 1);
      if (snapshot() !== initial && !confirm("Let this dream go? What you’ve written won’t be kept.")) return;
      closeSheet();
    }
    async function save(btn) {
      d.body = d.body.trim(); d.title = (d.title || "").trim();
      if (!d.body) return go(1);
      btn.disabled = true; const label = btn.textContent; btn.textContent = "Keeping…";
      try {
        const saved = await store.saveDream(d);
        closeSheet(); render(); toast(existing ? "Saved" : "Dream kept");
        if (remote && state.profile.ai_enabled) store.analyze(saved.id).then(render).catch(() => {});
      } catch { btn.disabled = false; btn.textContent = label; toast("Couldn’t save — your words are still here"); }
    }

    scrim.addEventListener("click", (e) => {
      const t = e.target;
      if (t === scrim) return back();
      if (t.closest("[data-back]")) return back();
      const sv = t.closest("[data-save]"); if (sv) return save(sv);
      if (t.closest("[data-next]")) return go(step + 1);
      const g = t.closest("[data-goto]"); if (g) return go(Number(g.dataset.goto));
      const lu = t.closest("[data-lucid]"); if (lu) { d.lucid = !d.lucid; lu.setAttribute("aria-checked", d.lucid); return; }
      const del = t.closest("[data-del-feel]");
      if (del) {
        const f = del.dataset.delFeel;
        d.feelings = d.feelings.filter((x) => x !== f);
        suggested.delete(f);
        store.saveProfile({ custom_feelings: (state.profile.custom_feelings || []).filter((x) => x !== f) }).catch(() => toast("Couldn’t remove that word"));
        return paint();
      }
      const fe = t.closest("[data-feel]");
      if (fe) { const f = fe.dataset.feel; d.feelings = d.feelings.includes(f) ? d.feelings.filter((x) => x !== f) : [...d.feelings, f]; feelTouched = true; fe.setAttribute("aria-pressed", d.feelings.includes(f)); return; }
      if (t.closest("[data-add-feel]")) { adding = true; return paint(); }
    });
    paint();
  }

  // ----- calendar of every night -----
  function openCalendar(focus) {
    const by = byDate(), now = parse(today());
    const oldest = state.dreams.length ? parse(state.dreams[state.dreams.length - 1].dream_date) : now;
    const floor = new Date(now.getFullYear(), now.getMonth() - 5, 1);
    const start = oldest < floor ? new Date(oldest.getFullYear(), oldest.getMonth(), 1) : floor;
    const heads = [...Array(7)].map((_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(undefined, { weekday: "narrow" }));
    let months = "";
    for (let m = new Date(start); m <= now; m = new Date(m.getFullYear(), m.getMonth() + 1, 1)) {
      const days = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate(), lead = (m.getDay() + 6) % 7;
      let cells = "", n = 0;
      for (let i = 0; i < lead; i++) cells += `<span></span>`;
      for (let day = 1; day <= days; day++) {
        const dt = new Date(m.getFullYear(), m.getMonth(), day), key = iso(dt), list = by.get(key) || [], future = dt > now;
        if (list.length) n++;
        const tone = list.find(hasTone)?.tone;
        cells += `<button class="cal-day ${list.length ? "has" : ""} ${key === today() ? "today" : ""}" data-day="${key}" ${future ? "disabled" : ""} aria-label="${esc(longDate(key))}${list.length ? `, ${list.length} ${list.length === 1 ? "dream" : "dreams"}` : ""}">
          <b>${day}</b>${list.length ? `<i ${tone != null ? `style="--c:${toneColor(tone)}"` : ""}></i>` : ""}${list.length > 1 ? `<sup>${list.length}</sup>` : ""}</button>`;
      }
      const ym = `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, "0")}`;
      months += `<section class="cal-month" data-month="${ym}"><h3>${m.toLocaleDateString(undefined, { month: "long" })} <span>${m.getFullYear()}</span>${n ? `<em>${n} ${n === 1 ? "night" : "nights"}</em>` : ""}</h3>
        <div class="cal-grid">${heads.map((h) => `<small>${h}</small>`).join("")}${cells}</div></section>`;
    }
    const scrim = mountSheet(`<div class="sheet calendar" role="dialog" aria-modal="true" aria-label="Calendar">
      <div class="sheet-head"><button data-close>Close</button><strong>Your nights</strong><button class="primary" data-cal-today>Today</button></div>
      ${months}
      <p class="cal-legend"><i></i> a dream you kept — its colour shows how it felt. Tap an empty night to write one in.</p>
    </div>`);
    const sheet = scrim.firstElementChild;
    const toMonth = (key, smooth) => { const el = sheet.querySelector(`[data-month="${key.slice(0, 7)}"]`) || sheet.querySelector(".cal-month:last-of-type"); sheet.scrollTo({ top: el.offsetTop - 56, behavior: smooth ? "smooth" : "auto" }); };
    requestAnimationFrame(() => toMonth(focus || today()));
    scrim.addEventListener("click", (e) => {
      const t = e.target;
      if (t === scrim || t.closest("[data-close]")) return closeSheet();
      if (t.closest("[data-cal-today]")) return toMonth(today(), true);
      const day = t.closest("[data-day]"); if (!day) return;
      const key = day.dataset.day, list = by.get(key) || [];
      const back = () => openCalendar(key);
      if (list.length === 1) openDetail(list[0].id, back);
      else if (list.length > 1) openDay(key, back);
      else openEditor(null, key);
    });
  }

  function openDay(key, back) {
    const list = byDate().get(key) || [];
    const scrim = mountSheet(`<div class="sheet daylist" role="dialog" aria-modal="true" aria-label="Dreams on ${esc(longDate(key))}">
      <div class="sheet-head"><button data-close>Back</button><strong>${esc(longDate(key))}</strong><button class="primary" data-add>Add</button></div>
      ${list.map((d) => `<button class="entry" data-open="${d.id}"><div class="date">${toneDot(d)}${d.lucid ? `<span class="lucid">◆ lucid</span>` : ""}</div><h3>${esc(d.title || "Untitled dream")}</h3><p>${esc(d.body)}</p>${chips(d)}</button>`).join("")}
    </div>`, { onEscape: back });
    scrim.addEventListener("click", (e) => {
      const t = e.target;
      if (t === scrim || t.closest("[data-close]")) return back();
      if (t.closest("[data-add]")) return openEditor(null, key);
      const o = t.closest("[data-open]"); if (o) openDetail(o.dataset.open, () => openDay(key, back));
    });
  }

  function openDetail(id, back) {
    const d = state.dreams.find((x) => x.id === id); if (!d) return;
    const group = (label, arr, cls) => (arr || []).length ? `<div class="mini-label">${label}</div><div class="chips">${arr.map((t) => `<span class="chip ${cls}">${esc(t)}</span>`).join("")}</div>` : "";
    const woke = d.feelings?.length ? d.feelings : d.mood ? [d.mood] : [];
    const scrim = mountSheet(`<div class="sheet detail" role="dialog" aria-modal="true" aria-label="Dream">
      <div class="sheet-head"><button data-close>${back ? "Back" : "Close"}</button><button class="primary" data-edit>Edit</button></div>
      <div class="eyebrow">${esc(longDate(d.dream_date, true))}</div>
      <h2>${esc(d.title || "Untitled dream")}</h2>
      ${hasTone(d) || d.lucid ? `<div class="detail-meta">${hasTone(d) ? `<span class="tone-chip static"><i style="background:${toneColor(d.tone)}"></i>${esc(toneOf(d.tone)[1])}</span>` : ""}${d.lucid ? `<span class="tone-chip static lucid-chip">◆ Lucid</span>` : ""}</div>` : ""}
      <p class="text">${esc(d.body)}</p>
      ${group("Woke feeling", woke, "ghost")}${group("Themes", d.themes, "")}${group("Images", d.symbols, "sym")}${group("Feelings in the dream", d.emotions, "emo")}
      ${d.reflection ? `<div class="reflection"><small>A gentle reading</small>${esc(d.reflection)}</div>` : ""}
      <div class="stack" style="margin-top:20px">
        ${remote && state.profile.ai_enabled ? `<button class="btn soft" data-analyze>${d.analyzed_at ? "Read this dream again" : "Find themes in this dream"}</button>` : ""}
        <button class="btn danger" data-remove>Delete this dream</button></div>
    </div>`, { onEscape: back || closeSheet });
    scrim.addEventListener("click", async (e) => {
      const t = e.target;
      if (t === scrim) return closeSheet();
      if (t.closest("[data-close]")) return back ? back() : closeSheet();
      if (t.closest("[data-edit]")) return openEditor(d);
      const an = t.closest("[data-analyze]");
      if (an) { an.disabled = true; an.textContent = "Reading…"; try { await store.analyze(id); render(); openDetail(id, back); } catch (err) { toast(err.message); an.disabled = false; an.textContent = "Try again"; } return; }
      if (t.closest("[data-remove]") && confirm("Delete this dream for good?")) {
        try { await store.removeDream(id); closeSheet(); render(); toast("Dream deleted"); } catch { toast("Couldn’t delete — try again"); }
      }
    });
  }

  // ---------- auth ----------
  // First screen for anyone without a session. Nothing is created until they pick an option.
  // Someone already using Nocturne without an account only gets the sign-in form here (showSignIn).
  let showSignIn = false, authMode = "choose";
  async function startAnonymous() {
    const { error } = await sb.auth.signInAnonymously();
    if (error) renderAuth("Couldn’t open Nocturne without an account right now. Create one, or try again in a minute.");
  }
  function renderAuth(msg = "") {
    const mode = state.user ? "in" : authMode, up = mode === "up";
    $app.innerHTML = `<div class="auth">
      <div class="eyebrow">Nocturne</div><h1>A journal<br>for your <em style="font-style:italic;font-weight:500">nights</em></h1>
      <p class="lede">Write dreams down. Watch what returns.</p><div class="auth-scene">${window.NocturneScenes.svg(window.NocturneScenes.current())}</div>
      <div class="panel">${mode === "choose" ? `<div class="stack">
          <button class="btn" type="button" data-mode="up">Create an account</button>
          <button class="btn soft" type="button" data-start>Use Nocturne without an account</button>
          <p class="muted">Without an account, your journal only opens in this browser. You can add an email later.</p>
          <p class="err" role="alert">${esc(msg)}</p></div>
          <p class="switcher">Already keeping a journal? <button type="button" data-mode="in">Sign in</button></p>`
        : `<form id="auth-form">
          <label class="field">Email<input name="email" type="email" required autocomplete="email"></label>
          <label class="field">Password<input name="password" type="password" required minlength="8" autocomplete="${up ? "new-password" : "current-password"}"></label>
          <p class="err" role="alert">${esc(msg)}</p>
          <button class="btn" type="submit">${up ? "Create my journal" : "Sign in"}</button>
        </form>
        <p class="switcher">${state.user ? `<button type="button" data-back>Back to my journal</button>` : `<button type="button" data-mode="choose">Back</button>`}</p>`}</div></div>`;
    $app.querySelectorAll("[data-mode]").forEach((b) => { b.onclick = () => { authMode = b.dataset.mode; renderAuth(); }; });
    $app.querySelector("[data-start]")?.addEventListener("click", (e) => { e.target.disabled = true; startAnonymous(); });
    $app.querySelector("[data-back]")?.addEventListener("click", () => { showSignIn = false; render(); });
    const form = $app.querySelector("#auth-form");
    if (form) form.onsubmit = async (e) => {
      e.preventDefault();
      const f = new FormData(form), btn = form.querySelector("button[type=submit]");
      const creds = { email: String(f.get("email")).trim(), password: f.get("password") };
      const fail = (text) => { renderAuth(text); $app.querySelector("[name=email]").value = creds.email; };
      btn.disabled = true;
      if (up) {
        const { data, error } = await sb.auth.signUp(creds);
        if (error) return fail(/already/i.test(error.message) ? "That email already has an account. Go back and sign in instead." : error.message);
        if (!data.session) { authMode = "in"; renderAuth("Check your inbox to confirm your email, then sign in."); }
        return;
      }
      const was = showSignIn; showSignIn = false;
      const { error } = await sb.auth.signInWithPassword(creds);
      if (error) { showSignIn = was; fail(error.message === "Invalid login credentials" ? "That email and password don’t match." : error.message); }
    };
  }

  async function saveAccount(form) {
    const f = new FormData(form), email = String(f.get("email")).trim(), btn = form.querySelector("button[type=submit]");
    btn.disabled = true;
    try {
      const { data, error } = await sb.auth.updateUser({ email });
      if (error) throw new Error(/already/i.test(error.message) ? "That email already has a Nocturne account. Use “I already have an account” to sign in to it." : error.message);
      if (data.user?.email !== email) return toast("Check your inbox and confirm your email, then come back to set a password.");
      const { error: pwError } = await sb.auth.updateUser({ password: f.get("password") });
      if (pwError) throw pwError;
      state.user = (await sb.auth.getUser()).data.user; render(); toast("Saved. Sign in with this email on any device.");
    } catch (err) { toast(err.message); btn.disabled = false; }
  }
  $app.addEventListener("submit", (e) => { if (e.target.id === "save-account") { e.preventDefault(); saveAccount(e.target); } });

  // ---------- events ----------
  function cycleScene(wrap) {
    const sc = window.NocturneScenes.next(), hero = wrap.closest(".hero");
    const old = wrap.querySelector("svg");
    wrap.insertAdjacentHTML("beforeend", window.NocturneScenes.svg(sc, "scene incoming"));
    hero.classList.remove("ink-light", "ink-dark"); hero.classList.add(`ink-${sc.ink}`);
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", sc.top);
    setTimeout(() => { old.remove(); wrap.querySelector(".incoming")?.classList.remove("incoming"); }, 900);
  }
  $app.addEventListener("click", async (e) => {
    const sceneWrap = e.target.closest("[data-scene]");
    if (sceneWrap && !sceneWrap.querySelector(".incoming")) return cycleScene(sceneWrap);
    const step = e.target.closest("[data-wk-step]");
    if (step) { const el = $app.querySelector(".weeks"); return el.scrollBy({ left: Number(step.dataset.wkStep) * el.clientWidth, behavior: "smooth" }); }
    const cal = e.target.closest("[data-calendar]");
    if (cal) return openCalendar(e.target.closest("[data-date]")?.dataset.date);
    const t = e.target.closest("button"); if (!t) return;
    const ds = t.dataset;
    try {
      if (ds.unfeel) { await store.saveProfile({ custom_feelings: (state.profile.custom_feelings || []).filter((f) => f !== ds.unfeel) }); render(); }
      else if (ds.tab) { state.tab = ds.tab; render(); window.scrollTo(0, 0); }
      else if ("new" in ds) openEditor();
      else if (ds.open) openDetail(ds.open);
      else if ("refresh" in ds) { state.busy = true; render(); try { await store.refreshInsights(); } finally { state.busy = false; render(); } }
      else if ("saveName" in ds) { await store.saveProfile({ display_name: document.getElementById("p-name").value.trim() }); toast("Saved"); }
      else if ("ai" in ds) { await store.saveProfile({ ai_enabled: !state.profile.ai_enabled }); render(); }
      else if ("export" in ds) {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([JSON.stringify({ exported_at: new Date().toISOString(), dreams: state.dreams }, null, 2)], { type: "application/json" }));
        a.download = `dream-journal-${today()}.json`; a.click(); URL.revokeObjectURL(a.href);
      }
      else if ("signout" in ds) await sb.auth.signOut();
      else if ("useExisting" in ds && confirm("Sign in to your saved account? Dreams written on this device without an account stay here and won’t move over.")) { showSignIn = true; render(); }
      else if ("wipe" in ds && confirm("Erase every dream stored on this device?")) { localStorage.removeItem(LS); state.dreams = []; state.profile = { display_name: "", ai_enabled: true, custom_feelings: [] }; render(); }
      else if ("deleteAccount" in ds && confirm("Delete your account and every dream in it? This can’t be undone.")) {
        const { error } = await sb.rpc("delete_my_account"); if (error) throw error; await sb.auth.signOut();
      }
    } catch (err) { toast(err.message || "Something went wrong"); }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && $sheet.firstElementChild) { e.preventDefault(); sheetEscape?.(); }
    if ((e.key === "Enter" || e.key === " ") && e.target.matches?.("[data-calendar]")) { e.preventDefault(); openCalendar(); }
  });

  // ---------- boot ----------
  async function boot() {
    if (!remote) { await store.load(); return render(); }
    sb.auth.onAuthStateChange((_evt, session) => {
      const next = session?.user || null;
      if (next?.id === state.user?.id) { state.user = next; return; }
      state.user = next; state.dreams = []; state.insight = null; state.tab = "journal"; authMode = "choose";
      if (!next) return render();
      setTimeout(async () => { try { await store.load(); } catch { toast("Couldn’t load your journal"); } render(); }, 0);
    });
    const { data } = await sb.auth.getSession();
    if (!data.session) render(); // first screen: create an account, start without one, or sign in
  }
  boot();
})();
