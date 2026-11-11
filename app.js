/* Nocturne — a quiet dream journal. Vanilla JS, Supabase backend, local preview fallback. */
(() => {
  const cfg = window.DREAM_CONFIG || {};
  const remote = Boolean(cfg.supabaseUrl && cfg.supabaseAnonKey && window.supabase);
  const sb = remote ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey) : null;

  const $app = document.getElementById("app");
  const $sheet = document.getElementById("sheet-root");
  const $toast = document.getElementById("toast");
  const state = { tab: "journal", user: null, profile: { display_name: "", ai_enabled: true }, dreams: [], insight: null, busy: false };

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
        state.profile = d.profile || state.profile;
        return;
      }
      const [dreams, profile, insight] = await Promise.all([
        sb.from("dreams").select("*").order("dream_date", { ascending: false }).order("created_at", { ascending: false }).limit(200),
        sb.from("profiles").select("*").eq("id", state.user.id).maybeSingle(),
        sb.from("insights").select("*").order("created_at", { ascending: false }).limit(1).maybeSingle(),
      ]);
      if (dreams.error) throw dreams.error;
      state.dreams = dreams.data || [];
      if (profile.data) state.profile = profile.data;
      else await sb.from("profiles").upsert({ id: state.user.id });
      state.insight = insight.data || null;
    },
    async saveDream(d) {
      const fields = { dream_date: d.dream_date, title: d.title || null, body: d.body, mood: d.mood || null, lucid: !!d.lucid };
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
      const { error } = await sb.from("profiles").upsert({ id: state.user.id, display_name: state.profile.display_name, ai_enabled: state.profile.ai_enabled });
      if (error) throw error;
    },
  };

  // ---------- art ----------
  const art = `
  <svg class="hero-art" viewBox="0 0 400 150" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <circle cx="318" cy="46" r="24" fill="#fff3d6" opacity=".9"/><circle cx="318" cy="46" r="38" fill="#fff3d6" opacity=".18"/>
    <g fill="#fff" opacity=".7"><circle cx="60" cy="30" r="1.6"/><circle cx="130" cy="52" r="1.2"/><circle cx="238" cy="22" r="1.4"/><circle cx="374" cy="92" r="1.2"/><circle cx="24" cy="84" r="1.2"/></g>
    <polygon points="0,150 0,118 70,96 150,128 150,150" fill="#d99a9a" opacity=".55"/>
    <polygon points="250,150 250,120 330,100 400,124 400,150" fill="#b99fce" opacity=".6"/>
    <!-- tower -->
    <polygon points="170,60 200,45 230,60 200,75" fill="#fbe3cf"/>
    <polygon points="170,60 200,75 200,150 170,150" fill="#5aa39b"/>
    <polygon points="230,60 200,75 200,150 230,150" fill="#3d7f7d"/>
    <path d="M179 150v-22a6 6 0 0 1 12 0v22z" fill="#2f2a4a" opacity=".55"/>
    <polygon points="188,45 200,22 212,45 200,51" fill="#e5806a"/><polygon points="200,22 212,45 200,51" fill="#c9634f"/>
    <!-- stairs -->
    <g fill="#f1c98a"><polygon points="230,112 246,104 262,112 246,120"/><polygon points="246,124 262,116 278,124 262,132"/><polygon points="262,136 278,128 294,136 278,144"/></g>
    <g fill="#d9a35f"><polygon points="230,112 246,120 246,150 230,150"/><polygon points="246,124 262,132 262,150 246,150"/><polygon points="262,136 278,144 278,150 262,150"/></g>
    <g fill="#c48a4a"><polygon points="262,112 246,120 246,124 262,116"/><polygon points="278,124 262,132 262,136 278,128"/><polygon points="294,136 278,144 278,150 294,150"/></g>
    <!-- side block -->
    <polygon points="118,104 144,91 170,104 144,117" fill="#f6c9bd"/><polygon points="118,104 144,117 144,150 118,150" fill="#e5806a"/><polygon points="170,104 144,117 144,150 170,150" fill="#c9634f"/>
  </svg>`;
  const icons = {
    journal: `<svg viewBox="0 0 26 26" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M6 4h12a2 2 0 0 1 2 2v16H8a2 2 0 0 1-2-2z"/><path d="M10 4v18"/><path class="accent" d="M13 9h4v3h-4z" stroke="none" fill="currentColor"/></svg>`,
    insights: `<svg viewBox="0 0 26 26" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M13 3l9 5-9 5-9-5z"/><path d="M4 13l9 5 9-5"/><path d="M4 18l9 5 9-5"/><circle class="accent" cx="13" cy="8" r="2" stroke="none" fill="currentColor"/></svg>`,
    profile: `<svg viewBox="0 0 26 26" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><circle cx="13" cy="9" r="4.5"/><path d="M4 23c1-5 5-7 9-7s8 2 9 7z"/><circle class="accent" cx="13" cy="9" r="1.8" stroke="none" fill="currentColor"/></svg>`,
  };

  // ---------- views ----------
  const hero = (eyebrow, title, slim) => `
    <header class="hero ${slim ? "slim" : ""}">
      <div class="hero-top"><div><div class="eyebrow">${esc(eyebrow)}</div><h1>${title}</h1></div>
      ${remote ? "" : `<span class="preview-pill">Preview · on this device</span>`}</div>${art}
    </header>`;

  const chips = (d, max = 5) => {
    const all = [...(d.themes || []).map((t) => ["", t]), ...(d.symbols || []).map((t) => ["sym", t]), ...(d.emotions || []).map((t) => ["emo", t])].slice(0, max);
    if (!all.length) return d.mood ? `<div class="chips"><span class="chip ghost">woke ${esc(d.mood)}</span></div>` : "";
    return `<div class="chips">${all.map(([c, t]) => `<span class="chip ${c}">${esc(t)}</span>`).join("")}</div>`;
  };

  function journalView() {
    const logged = new Set(state.dreams.map((d) => d.dream_date));
    const now = parse(today());
    const monday = new Date(now); monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
    let count = 0;
    const week = [...Array(7)].map((_, i) => {
      const d = new Date(monday); d.setDate(monday.getDate() + i);
      const key = iso(d), has = logged.has(key); if (has) count++;
      return `<div class="day ${has ? "logged" : ""} ${key === today() ? "today" : ""} ${d > now ? "future" : ""}" aria-label="${d.toLocaleDateString(undefined, { weekday: "long" })}${has ? ", dream logged" : ""}">
        <small>${d.toLocaleDateString(undefined, { weekday: "narrow" })}</small><b>${d.getDate()}</b><i></i></div>`;
    }).join("");
    const name = state.profile.display_name ? `, <em>${esc(state.profile.display_name)}</em>` : "";
    const doneToday = logged.has(today());
    const entries = state.dreams.map((d) => `
      <button class="entry" data-open="${d.id}">
        <div class="date">${esc(nice(d.dream_date))}${d.lucid ? `<span class="lucid">◆ lucid</span>` : ""}</div>
        <h3>${esc(d.title || "Untitled dream")}</h3><p>${esc(d.body)}</p>${chips(d)}
      </button>`).join("");
    return `${hero(new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" }), `${greeting()}${name}`)}
      <main class="body">
        <button class="tonight" data-new>
          <span class="moon"></span>
          <div><strong>${doneToday ? "Add another dream" : "Tonight’s entry"}</strong><span>${doneToday ? "Last night is already on the page" : "Write it down before it fades"}</span></div>
          <span class="plus" aria-hidden="true">+</span>
        </button>
        <div class="week">${week}</div>
        <p class="week-note">${count ? `${count} ${count === 1 ? "night" : "nights"} remembered this week` : "No dreams logged yet this week"}</p>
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
          ${remote ? `<p class="muted">Signed in as ${esc(state.user.email)}</p>` : `<p class="muted">Preview mode — no account yet.</p>`}
          <button class="btn small soft" data-save-name>Save name</button>
        </div>
        <div class="card">
          <div class="row"><div><b>Gentle reflections</b><span class="muted">Let AI note themes in each dream and threads across them.</span></div>
          <button class="switch" role="switch" aria-checked="${state.profile.ai_enabled}" aria-label="Gentle reflections" data-ai></button></div>
        </div>
        <div class="card">
          <h3>Privacy</h3>
          <p>${remote ? "Your dreams are stored in your private account. Database rules allow only you to read or change them — nobody else, including other signed-in users." : "Your dreams are stored only in this browser."}</p>
          <div class="stack"><button class="btn soft" data-export>Export my journal</button>
          ${remote ? `<button class="btn soft" data-signout>Sign out</button><button class="btn danger" data-delete-account>Delete account and all dreams</button>` : `<button class="btn danger" data-wipe>Erase everything on this device</button>`}</div>
        </div>
      </main>`;
  }

  function render() {
    if (remote && !state.user) return renderAuth();
    const view = { journal: journalView, insights: insightsView, profile: profileView }[state.tab]();
    $app.innerHTML = `${view}<nav class="tabs" aria-label="Main">${["journal", "insights", "profile"].map((t) =>
      `<button class="tab" data-tab="${t}" ${state.tab === t ? 'aria-current="page"' : ""}>${icons[t]}${t[0].toUpperCase() + t.slice(1)}</button>`).join("")}</nav>`;
  }

  // ---------- sheets ----------
  const closeSheet = () => { $sheet.innerHTML = ""; };
  const MOODS = ["calm", "curious", "uneasy", "joyful", "sad", "afraid", "tender", "puzzled"];

  function openEditor(existing) {
    const d = existing ? { ...existing } : { dream_date: today(), title: "", body: "", mood: "", lucid: false };
    $sheet.innerHTML = `<div class="scrim"><div class="sheet notebook" role="dialog" aria-modal="true" aria-label="Dream entry">
      <div class="sheet-head"><button data-close>Cancel</button><button class="primary" data-save>Keep this dream</button></div>
      <div class="page">
        <input id="e-title" maxlength="80" placeholder="A title, if one comes" value="${esc(d.title || "")}">
        <div class="stamp">${esc(parse(d.dream_date).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" }))}</div>
        <textarea id="e-body" maxlength="20000" placeholder="I was somewhere…">${esc(d.body)}</textarea>
      </div>
      <div class="mini-label">I woke feeling</div>
      <div class="moods">${MOODS.map((m) => `<button class="mood" data-mood="${m}" aria-pressed="${d.mood === m}">${m}</button>`).join("")}
        <button class="mood" data-lucid aria-pressed="${d.lucid}">◆ lucid</button></div>
    </div></div>`;
    const root = $sheet.firstElementChild;
    const ta = root.querySelector("#e-body");
    const grow = () => { ta.style.height = "auto"; ta.style.height = Math.ceil(ta.scrollHeight / 34) * 34 + "px"; };
    ta.addEventListener("input", grow); grow();
    if (!existing) ta.focus();
    root.addEventListener("click", async (e) => {
      const t = e.target;
      if (t === root || t.closest("[data-close]")) {
        if (ta.value.trim() !== (existing?.body || "") && !confirm("Discard what you’ve written?")) return;
        return closeSheet();
      }
      const mood = t.closest("[data-mood]");
      if (mood) { d.mood = d.mood === mood.dataset.mood ? "" : mood.dataset.mood; root.querySelectorAll("[data-mood]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.mood === d.mood)); return; }
      const lucid = t.closest("[data-lucid]");
      if (lucid) { d.lucid = !d.lucid; lucid.setAttribute("aria-pressed", d.lucid); return; }
      const save = t.closest("[data-save]");
      if (save) {
        d.body = ta.value.trim(); d.title = root.querySelector("#e-title").value.trim();
        if (!d.body) { toast("Write a few words first"); return ta.focus(); }
        save.disabled = true; save.textContent = "Keeping…";
        try {
          const saved = await store.saveDream(d);
          closeSheet(); render(); toast("Dream kept");
          if (remote && state.profile.ai_enabled) store.analyze(saved.id).then(render).catch(() => {});
        } catch (err) { save.disabled = false; save.textContent = "Keep this dream"; toast("Couldn’t save — your text is still here"); }
      }
    });
  }

  function openDetail(id) {
    const d = state.dreams.find((x) => x.id === id); if (!d) return;
    const group = (label, arr, cls) => (arr || []).length ? `<div class="mini-label">${label}</div><div class="chips">${arr.map((t) => `<span class="chip ${cls}">${esc(t)}</span>`).join("")}</div>` : "";
    $sheet.innerHTML = `<div class="scrim"><div class="sheet detail" role="dialog" aria-modal="true" aria-label="Dream">
      <div class="sheet-head"><button data-close>Close</button><button class="primary" data-edit>Edit</button></div>
      <div class="eyebrow">${esc(parse(d.dream_date).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" }))}${d.lucid ? " · ◆ lucid" : ""}${d.mood ? ` · woke ${esc(d.mood)}` : ""}</div>
      <h2>${esc(d.title || "Untitled dream")}</h2>
      <p class="text">${esc(d.body)}</p>
      ${group("Themes", d.themes, "")}${group("Images", d.symbols, "sym")}${group("Feelings", d.emotions, "emo")}
      ${d.reflection ? `<div class="reflection"><small>A gentle reading</small>${esc(d.reflection)}</div>` : ""}
      <div class="stack" style="margin-top:20px">
        ${remote && state.profile.ai_enabled ? `<button class="btn soft" data-analyze>${d.analyzed_at ? "Read this dream again" : "Find themes in this dream"}</button>` : ""}
        <button class="btn danger" data-remove>Delete this dream</button></div>
    </div></div>`;
    const root = $sheet.firstElementChild;
    root.addEventListener("click", async (e) => {
      const t = e.target;
      if (t === root || t.closest("[data-close]")) return closeSheet();
      if (t.closest("[data-edit]")) return openEditor(d);
      const an = t.closest("[data-analyze]");
      if (an) { an.disabled = true; an.textContent = "Reading…"; try { await store.analyze(id); render(); openDetail(id); } catch (err) { toast(err.message); an.disabled = false; an.textContent = "Try again"; } return; }
      if (t.closest("[data-remove]") && confirm("Delete this dream for good?")) {
        try { await store.removeDream(id); closeSheet(); render(); toast("Dream deleted"); } catch { toast("Couldn’t delete — try again"); }
      }
    });
  }

  // ---------- auth ----------
  let authMode = "in";
  function renderAuth(msg = "") {
    const up = authMode === "up";
    $app.innerHTML = `<div class="auth">
      <div class="eyebrow">Nocturne</div><h1>A journal<br>for your <em style="font-style:italic;font-weight:500">nights</em></h1>
      <p class="lede">Write dreams down. Watch what returns.</p>${art}
      <form class="panel" id="auth-form">
        ${up ? `<label class="field">Name<input name="name" maxlength="40" autocomplete="given-name"></label>` : ""}
        <label class="field">Email<input name="email" type="email" required autocomplete="email"></label>
        <label class="field">Password<input name="password" type="password" required minlength="8" autocomplete="${up ? "new-password" : "current-password"}"></label>
        <p class="err" role="alert">${esc(msg)}</p>
        <button class="btn" type="submit">${up ? "Create my journal" : "Sign in"}</button>
        <p class="switcher">${up ? "Already keeping a journal?" : "New here?"} <button type="button" data-auth-switch>${up ? "Sign in" : "Create an account"}</button></p>
      </form></div>`;
    $app.querySelector("[data-auth-switch]").onclick = () => { authMode = up ? "in" : "up"; renderAuth(); };
    $app.querySelector("#auth-form").onsubmit = async (e) => {
      e.preventDefault();
      const f = new FormData(e.target), btn = e.target.querySelector(".btn");
      btn.disabled = true;
      const creds = { email: f.get("email"), password: f.get("password") };
      const { data, error } = up
        ? await sb.auth.signUp({ ...creds, options: { data: { display_name: f.get("name") || null } } })
        : await sb.auth.signInWithPassword(creds);
      if (error) return renderAuth(error.message);
      if (up && !data.session) renderAuth("Check your inbox to confirm your email, then sign in.");
    };
  }

  // ---------- events ----------
  $app.addEventListener("click", async (e) => {
    const t = e.target.closest("button"); if (!t) return;
    const ds = t.dataset;
    try {
      if (ds.tab) { state.tab = ds.tab; render(); window.scrollTo(0, 0); }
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
      else if ("wipe" in ds && confirm("Erase every dream stored on this device?")) { localStorage.removeItem(LS); state.dreams = []; state.profile = { display_name: "", ai_enabled: true }; render(); }
      else if ("deleteAccount" in ds && confirm("Delete your account and every dream in it? This can’t be undone.")) {
        const { error } = await sb.rpc("delete_my_account"); if (error) throw error; await sb.auth.signOut();
      }
    } catch (err) { toast(err.message || "Something went wrong"); }
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && $sheet.firstElementChild) $sheet.querySelector("[data-close]")?.click(); });

  // ---------- boot ----------
  async function boot() {
    if (!remote) { await store.load(); return render(); }
    sb.auth.onAuthStateChange((_evt, session) => {
      const next = session?.user || null;
      if (next?.id === state.user?.id) return;
      state.user = next; state.dreams = []; state.insight = null; state.tab = "journal";
      if (!next) return render();
      setTimeout(async () => { try { await store.load(); } catch { toast("Couldn’t load your journal"); } render(); }, 0);
    });
    const { data } = await sb.auth.getSession();
    if (!data.session) render();
  }
  boot();
})();
