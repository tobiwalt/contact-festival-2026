(() => {
  "use strict";

  const F = window.FESTIVAL;
  const $view = document.getElementById("view");
  const $sheet = document.getElementById("sheet");
  const $backdrop = document.getElementById("sheetBackdrop");
  const stageById = Object.fromEntries(F.stages.map((s) => [s.id, s]));

  // ?now=2026-12-05T21:30 simulates a time (handy for testing)
  const params = new URLSearchParams(location.search);
  const fakeNow = params.get("now") ? parseLocal(params.get("now")) : null;
  const t0 = Date.now();
  const now = () => (fakeNow ? new Date(fakeNow.getTime() + (Date.now() - t0)) : new Date());

  const DOORS = parseLocal(F.festival.doors);
  const END = parseLocal(F.festival.end);

  // ---------- helpers ----------
  function parseLocal(s) {
    if (!s) return null;
    const [d, t = "00:00"] = s.split("T");
    const [y, m, day] = d.split("-").map(Number);
    const [hh, mm] = t.split(":").map(Number);
    return new Date(y, m - 1, day, hh, mm);
  }
  const pad = (n) => String(n).padStart(2, "0");
  const hm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /** Poster-style name: "A B2B B" stacked with a thin B2B, "X Pres. Y" with thin second line. */
  function nameHtml(a, grid) {
    let html;
    if (grid && a.poster) html = a.poster.split("|").map(esc).join("<br>");
    else if (a.b2b) html = a.name.split(/ B2B /i).map(esc).join("<small>B2B</small>");
    else if (/ Pres\. /i.test(a.name)) {
      const [main, rest] = a.name.split(/ (?=Pres\. )/i);
      html = `${esc(main)}<small>${esc(rest)}</small>`;
    } else html = esc(a.name);
    if (a.note) html += `<small>${esc(a.note)}</small>`;
    return html;
  }
  const inlineName = (a) => esc(a.name) + (a.note ? ` <small>· ${esc(a.note)}</small>` : "");

  const acts = F.acts.map((a) => ({ ...a, startD: parseLocal(a.start), endD: parseLocal(a.end), stageObj: a.stage ? stageById[a.stage] : null }));
  const timed = acts.filter((a) => a.startD && a.endD && a.stageObj).sort((a, b) => a.startD - b.startD || F.stages.indexOf(a.stageObj) - F.stages.indexOf(b.stageObj));

  const favs = new Set(JSON.parse(localStorage.getItem("contact26.favs") || "[]"));
  function toggleFav(id) {
    favs.has(id) ? favs.delete(id) : favs.add(id);
    localStorage.setItem("contact26.favs", JSON.stringify([...favs]));
    if (navigator.vibrate) navigator.vibrate(8);
  }

  const state = (a, t = now()) => (!a.startD ? "tba" : t >= a.endD ? "past" : t >= a.startD ? "playing" : "upcoming");
  const clashes = (a) =>
    !a.startD || !favs.has(a.id) ? [] : timed.filter((b) => b.id !== a.id && favs.has(b.id) && b.startD < a.endD && a.startD < b.endD);

  const starSvg = '<svg viewBox="0 0 24 24"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/></svg>';
  const banner = (text) => `<div class="banner-title"><svg viewBox="0 0 100 10" preserveAspectRatio="none"><polygon points="4,0 100,0 96,10 0,10" fill="none" stroke="#c4251c" stroke-width="1" vector-effect="non-scaling-stroke"/></svg><span>${text}</span></div>`;
  const dateLine = `<div class="date"><b>05 DEC 26</b> <span>MUNICH</span></div><div class="venues">${esc(F.festival.venues)}</div>`;

  function actRow(a) {
    const st = state(a);
    const c = clashes(a);
    const sub = [];
    if (a.stageObj) sub.push(`<span>${esc(a.stageObj.name)}</span>`);
    if (a.headliner) sub.push('<span class="tag hl">Headliner</span>');
    if (a.support) sub.push('<span class="tag">Support</span>');
    if (c.length) sub.push(`<span class="clash">⚠︎ Clash: ${esc(c.map((x) => x.name).join(", "))}</span>`);
    return `<div class="row ${st}">
      <div class="time">${a.startD ? hm(a.startD) : "TBA"}${a.endD ? `<small>${hm(a.endD)}</small>` : ""}</div>
      <button class="main" data-open="${a.id}"><div class="name">${inlineName(a)}${st === "playing" ? '<span class="live-tag">LIVE</span>' : ""}</div><div class="sub">${sub.join("")}</div></button>
      <button class="star" data-fav="${a.id}" aria-pressed="${favs.has(a.id)}" aria-label="Favorit">${starSvg}</button>
    </div>`;
  }

  // ---------- views ----------
  const views = {
    now() {
      const t = now();
      let status = "";
      if (t < DOORS) status = `<div class="countdown" id="countdown"></div><div class="status">Einlass · Sa 15:00</div>`;
      else if (t < END) status = `<div class="status"><span class="pulse"></span>Live · bis 05:00</div><div class="progress"><i style="width:${(((t - DOORS) / (END - DOORS)) * 100).toFixed(1)}%"></i></div>`;
      else status = `<div class="status">Danke Contact 2026 🖤</div>`;

      const cards = F.stages.map((s) => {
        const sa = timed.filter((a) => a.stage === s.id);
        const cur = sa.find((a) => state(a, t) === "playing");
        const nxt = sa.find((a) => a.startD > t);
        const head = `<div class="sn-head"><b>${esc(s.name)}</b><small>${esc(s.host ? s.host : s.venue)}</small></div>`;
        const curHtml = cur
          ? `<button class="block sn-cur" data-open="${cur.id}"><div class="nm">${nameHtml(cur)}</div><div class="tm">bis ${hm(cur.endD)}</div></button>`
          : `<div class="block sn-cur idle"><div class="tm">${t >= END || !nxt ? "Ende" : "noch zu"}</div></div>`;
        const nxtHtml = nxt ? `<button class="sn-next" data-open="${nxt.id}"><span>${cur ? "Danach" : "Start"}</span><b>${esc(nxt.name)}</b><em>${hm(nxt.startD)}</em></button>` : "";
        return `<div>${head}${curHtml}${nxtHtml}</div>`;
      });

      const myFavs = acts.filter((a) => favs.has(a.id)).sort((a, b) => (a.startD || Infinity) - (b.startD || Infinity));
      const upcoming = myFavs.filter((a) => state(a, t) !== "past");
      const favHtml = myFavs.length
        ? `<div class="list">${(upcoming.length ? upcoming : myFavs).map(actRow).join("")}</div>`
        : `<div class="empty">Noch keine Favoriten – tipp im Line-up oder Timetable auf ☆.</div>`;

      return `
        <section class="hero"><img src="logo.png" alt="Contact">${banner("FESTIVAL")}${dateLine}${status}</section>
        <div class="section-title">${t < DOORS ? "Opening" : t < END ? "Jetzt &amp; Danach" : "Stages"}</div>
        <div class="stages-now">${cards.join("")}</div>
        <div class="section-title">Mein Plan <span class="count">${myFavs.length}</span></div>
        ${favHtml}
        <p class="note">Inoffizielle Fan-App · kein Angebot des Veranstalters · Angaben ohne Gewähr</p>`;
    },

    timetable() {
      const mode = sessionStorage.getItem("tt.mode") || "grid";
      const toggle = `<div class="seg" role="group"><button data-ttmode="grid" aria-pressed="${mode === "grid"}">Raster</button><button data-ttmode="list" aria-pressed="${mode === "list"}">Liste</button><button data-ttmode="mine" aria-pressed="${mode === "mine"}">★ Mein Plan</button></div>`;
      const head = `${banner("TIMETABLE")}${toggle}`;

      if (mode !== "grid") {
        const list = mode === "mine" ? timed.filter((a) => favs.has(a.id)) : timed;
        let html = "", hour = null;
        for (const a of list) {
          const h = a.startD.getHours();
          if (h !== hour) { if (hour !== null) html += "</div>"; hour = h; html += `<div class="letter">${pad(h)}:00</div><div class="list">`; }
          html += actRow(a);
        }
        if (hour !== null) html += "</div>";
        return head + (html || '<div class="empty">Noch keine Favoriten markiert.</div>');
      }

      const PX = 1.55; // px per minute
      const startT = new Date(DOORS);
      const total = (END - startT) / 60000;
      const y = (d) => ((d - startT) / 60000) * PX;
      const height = total * PX;
      const t = now();
      const marks = [];
      for (let m = 0; m <= total; m += 30) {
        const d = new Date(startT.getTime() + m * 60000);
        const full = d.getMinutes() === 0;
        marks.push(`<div class="${full ? "h" : "m"}" style="top:${m * PX}px">${full ? pad(d.getHours()) : "30"}</div><div class="tick" style="top:${m * PX}px;width:${full ? 7 : 5}px"></div>`);
      }
      const cols = F.stages.map((s) => `<div class="tt-col" style="height:${height}px">${timed.filter((a) => a.stage === s.id).map((a) => {
        const st = state(a, t);
        const L = Math.max(7, ...(a.poster ? a.poster.split("|") : a.name.replace(/ Pres\..*/i, "").split(/\s+/)).map((w) => w.length));
        return `<button class="block tt-act ${favs.has(a.id) ? "fav" : ""} ${st === "past" || st === "playing" ? st : ""}" data-open="${a.id}" style="--L:${L};top:${y(a.startD) + 1.5}px;height:${y(a.endD) - y(a.startD) - 3}px"><div class="nm">${nameHtml(a, true)}</div></button>`;
      }).join("")}</div>`);
      const nowLine = t >= startT && t <= END ? `<div class="tt-now" style="top:calc(${y(t)}px + var(--hh))"><span>${hm(t)}</span></div>` : "";

      return `${head}
        <div class="tt-wrap" id="ttWrap"><div class="tt" style="--cols:${F.stages.length};--hh:0px">
          <div class="tt-head"></div>
          ${F.stages.map((s) => `<div class="tt-head"><span class="host">${esc(s.host || "")}</span><b>${esc(s.name)}</b></div>`).join("")}
          <div class="tt-times" style="height:${height}px">${marks.join("")}</div>
          ${cols.join("")}
          ${nowLine}
        </div></div>
        <div class="tt-foot">${dateLine}</div>
        <p class="note">Tipp auf einen Act für Details &amp; ☆. Inoffizielle Fan-App, Angaben ohne Gewähr.</p>`;
    },

    lineup() {
      const filter = sessionStorage.getItem("lu.filter") || "all";
      const q = sessionStorage.getItem("lu.q") || "";
      const chips = [["all", "Alle"], ["fav", "★ Favoriten"], ["hl", "Headliner"], ...F.stages.map((s) => [s.id, s.name])];
      return `${banner("LINE-UP")}
        <div class="toolbar">
          <input class="search" id="search" type="search" placeholder="Artist suchen" value="${esc(q)}" autocomplete="off">
          <div class="chips">${chips.map(([k, l]) => `<button class="chip" data-filter="${k}" aria-pressed="${filter === k}">${esc(l)}</button>`).join("")}</div>
        </div>
        <div id="luList">${lineupList(filter, q.toLowerCase())}</div>
        <p class="note">Inoffizielle Fan-App · Daten von contact-festival.de · ohne Gewähr</p>`;
    },
  };

  // ---------- site plan + live location ----------
  const M = F.map;
  const [VX, VY, VW, VH] = M.view;
  // on a portrait phone the wide plan is turned 90° clockwise so it fills the screen height
  let TURN = false;
  const aspect = () => (TURN ? VH / VW : VW / VH);
  const pct = (x, y) => TURN
    ? [(((VY + VH - y) / VH) * 100).toFixed(3), (((x - VX) / VW) * 100).toFixed(3)]
    : [(((x - VX) / VW) * 100).toFixed(3), (((y - VY) / VH) * 100).toFixed(3)];
  const mapState = { s: 1, tx: 0, ty: 0, w: 0, h: 0 };
  let geo = { watch: null, pos: null, err: null };
  const mapFilter = new Set(JSON.parse(sessionStorage.getItem("map.filter") || "[]"));

  // similarity transform metres -> plan units, fitted on the buildings (least squares)
  const REF = M.geo[0];
  const toM = (lat, lon) => [(lon - REF.lon) * 111320 * Math.cos((REF.lat * Math.PI) / 180), -(lat - REF.lat) * 110540]; // east, south
  const fit = (() => {
    const g = M.geo.map((p) => toM(p.lat, p.lon)), w = M.geo.map((p) => [p.x, p.y]);
    const mean = (a) => [a.reduce((s, v) => s + v[0], 0) / a.length, a.reduce((s, v) => s + v[1], 0) / a.length];
    const gm = mean(g), wm = mean(w);
    let re = 0, im = 0, n = 0;
    g.forEach((gv, k) => {
      const gx = gv[0] - gm[0], gy = gv[1] - gm[1], wx = w[k][0] - wm[0], wy = w[k][1] - wm[1];
      re += wx * gx + wy * gy; im += wy * gx - wx * gy; n += gx * gx + gy * gy;
    });
    const a = [re / n, im / n];
    return { a, b: [wm[0] - (a[0] * gm[0] - a[1] * gm[1]), wm[1] - (a[1] * gm[0] + a[0] * gm[1])], scale: Math.hypot(a[0], a[1]) };
  })();
  function geoToPlan(lat, lon) {
    const [x, y] = toM(lat, lon);
    return { x: fit.a[0] * x - fit.a[1] * y + fit.b[0], y: fit.a[1] * x + fit.a[0] * y + fit.b[1] };
  }
  const distM = (lat, lon) => Math.hypot(...toM(lat, lon));

  // ---------- vector site plan ----------
  const shade = (hex, f) => {
    const n = parseInt(hex.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255];
    const m = c.map((v) => Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f));
    return `rgb(${m.join(",")})`;
  };
  const P = (pts) => pts.map((p) => p.join(",")).join(" ");
  const down = (pts, d) => pts.map(([x, y]) => [x, y + d]);
  const FLT = Object.fromEntries(M.filters.flatMap((f) => f.types.map((t) => [t, f.id])));
  const ALWAYS = new Set(["ubahn", "bus", "parking", "uber", "autobahn"]);
  const POI_NAME = { wc: "Toilette", access: "Barrierefreie Toilette", drinks: "Drinks", food: "Essen", casa: "Casa Nostra Pizza & Grill", firstaid: "Erste Hilfe", awareness: "Awareness", heat: "Wärmezelt", locker: "Locker", smoking: "Raucherbereich", merch: "Merch", jewelry: "Schmuck", ubahn: "U-Bahn Freimann", bus: "Bus", parking: "MOC Parken", uber: "Uber", autobahn: "Autobahn" };
  const GLYPH = {
    wc: '<text x="12" y="15.6" text-anchor="middle" font-size="9.5" font-weight="800" fill="#fff" stroke="none">WC</text>',
    access: '<circle cx="12.5" cy="5" r="1.8" fill="#fff" stroke="none"/><path d="M11.5 8v5.5h4.5l2 4.5M9 10.8a5 5 0 1 0 6.3 6.6"/>',
    drinks: '<path d="M7 7.5h8v9.5a2.5 2.5 0 0 1-2.5 2.5h-3A2.5 2.5 0 0 1 7 17z M15 10h1.7a2 2 0 0 1 0 4H15 M7.3 7.5c0-2.6 7.4-2.6 7.4 0"/>',
    food: '<path d="M8 4v16 M5.5 4v4.5a2.5 2.5 0 0 0 5 0V4 M16 20V4c-2.2 1.6-2.8 5-2.4 8.5H16"/>',
    casa: '<path d="M5 7c4.6-2.4 9.4-2.4 14 0L12 20z"/><circle cx="10.5" cy="10" r=".9" fill="#fff"/><circle cx="13.5" cy="12.5" r=".9" fill="#fff"/>',
    firstaid: '<path d="M12 6v12M6 12h12" stroke-width="3.4" stroke-linecap="butt"/>',
    awareness: '<path d="M12 19.5s-7-4.3-7-9.2A3.9 3.9 0 0 1 12 8a3.9 3.9 0 0 1 7 2.3c0 4.9-7 9.2-7 9.2z" fill="#fff" stroke="none"/>',
    heat: '<path d="M10.2 5.2a1.8 1.8 0 0 1 3.6 0v8.4a3.6 3.6 0 1 1-3.6 0z"/><circle cx="12" cy="16.5" r="1.6" fill="#fff" stroke="none"/>',
    locker: '<path d="M10.4 7.2a1.7 1.7 0 1 1 2.4 1.5c-.6.3-.8.7-.8 1.3v.6l7 5H5l7-5"/>',
    smoking: '<path d="M4 14.5h12v3H4z M18 14.5v3 M20.5 14.5v3 M18.3 12c0-1.8 2.2-1.8 2.2-4"/>',
    merch: '<path d="M8.6 5 5 7.4l1.6 3 1.8-.9V19h7.2V9.5l1.8.9 1.6-3L15.4 5c-.7 1.3-2 2-3.4 2S9.3 6.3 8.6 5z" fill="#fff" stroke="none"/>',
    jewelry: '<circle cx="12" cy="14" r="5"/><path d="M9.5 5.5 12 8.5l2.5-3"/>',
    ubahn: '<text x="12" y="17" text-anchor="middle" font-size="14" font-weight="900" fill="#fff" stroke="none">U</text>',
    bus: '<text x="12" y="17" text-anchor="middle" font-size="14" font-weight="900" fill="#1a1a1a" stroke="none">H</text>',
    parking: '<text x="12" y="17" text-anchor="middle" font-size="14" font-weight="900" fill="#fff" stroke="none">P</text>',
    uber: '<text x="12" y="15.4" text-anchor="middle" font-size="7.6" font-weight="700" fill="#fff" stroke="none">Uber</text>',
    autobahn: '<path d="M9.5 6 7 19 M14.5 6 17 19 M12 7v2.5 M12 12v2.5 M12 17v2" />',
  };
  const icon = (t) => `<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${GLYPH[t] || ""}</svg>`;

  function planSvg(t) {
    const D = M.depth;
    const defs = M.stages.map((z) => `<linearGradient id="g-${z.stage}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${shade(z.color, 0.22)}"/><stop offset="1" stop-color="${shade(z.color, -0.2)}"/></linearGradient>`).join("");
    const grounds = M.grounds.map((g) => `<polygon class="ground" points="${P(g)}"/>`).join("");
    const roads = M.roads.map((r) => `<polyline class="road" points="${P(r.pts)}" stroke-width="${r.w}"/><polyline class="road-dash" points="${P(r.pts)}"/>`).join("");
    const bridges = M.bridges.map((b) => `<path class="bridge" d="M${b.x - b.w / 2},${b.y + 8} Q${b.x},${b.y - 14} ${b.x + b.w / 2},${b.y + 8} L${b.x + b.w / 2 - 8},${b.y + 13} Q${b.x},${b.y - 4} ${b.x - b.w / 2 + 8},${b.y + 13}z"/>`).join("");
    const block = (pts, fill, cls = "") => {
      const [tl, tr, br, bl] = pts;
      return `<polygon class="face ${cls}" points="${P([bl, br, ...down([br, bl], D)])}" fill="${shade(fill, -0.45)}"/>` +
        `<polygon class="face ${cls}" points="${P([tr, br, ...down([br, tr], D)])}" fill="${shade(fill, -0.6)}"/>`;
    };
    const tents = M.tents.map((p) => block(p, "#9b1f24") + `<polygon class="tent" points="${P(p)}"/>`).join("");
    const buildings = M.buildings.map((b) => block(b.pts, b.color) + `<polygon class="roof" points="${P(b.pts)}" fill="${b.color}"/>`).join("");
    const zones = M.stages.map((z) => {
      const sa = timed.filter((a) => a.stage === z.stage);
      const live = sa.some((a) => state(a, t) === "playing");
      return `<g class="zone ${live ? "live" : ""}" data-stage="${z.stage}"><polygon points="${P(z.pts)}" fill="url(#g-${z.stage})"/>` +
        `<polygon class="platform" points="${P(z.platform)}"/></g>`;
    }).join("");
    const zenDiv = (() => { const sp = M.stages.find((z) => z.stage === "space"); return sp ? `<line class="divider" x1="${sp.pts[3][0]}" y1="${sp.pts[3][1]}" x2="${sp.pts[2][0]}" y2="${sp.pts[2][1]}"/>` : ""; })();
    const paths = M.paths.map((p) => `<polyline class="path ${p.kind}" points="${P(p.pts)}"/>`).join("");
    const arrows = M.arrows.map((a) => `<g class="arrow ${a.kind}" transform="translate(${a.x} ${a.y}) rotate(${a.a})"><path d="M-7,-6.5 0,0 -7,6.5 M1,-6.5 8,0 1,6.5"/></g>` +
      (a.text ? `<text class="arrow-t ${a.kind}" x="${a.tx}" y="${a.ty}">${esc(a.text)}</text>` : "")).join("");
    const texts = M.texts.map((x) => `<text class="ptext" x="${x.x}" y="${x.y}" font-size="${x.s}" font-weight="${x.w || 700}" letter-spacing="${x.ls || 0.5}" opacity="${x.o ?? 1}"${x.a ? ` transform="rotate(${x.a} ${x.x} ${x.y})"` : ""}>${esc(x.t)}</text>`).join("");
    const body = `${grounds}${roads}${bridges}${paths}${tents}${buildings}${zones}${zenDiv}${arrows}${texts}`;
    return `<svg class="plan" viewBox="${TURN ? `0 0 ${VH} ${VW}` : `${VX} ${VY} ${VW} ${VH}`}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <defs>${defs}<filter id="glow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
      ${TURN ? `<g transform="translate(${VH} 0) rotate(90) translate(${-VX} ${-VY})">${body}</g>` : body}</svg>`;
  }

  function stageLabel(z, t) {
    const st = stageById[z.stage];
    const sa = timed.filter((a) => a.stage === z.stage);
    const cur = sa.find((a) => state(a, t) === "playing");
    const nxt = sa.find((a) => a.startD > t);
    const txt = cur ? esc(cur.name) : nxt ? `ab ${hm(nxt.startD)}` : "Ende";
    const [x, y] = pct(...z.label);
    return `<button class="slabel ${cur ? "live" : ""}" data-stage="${z.stage}" style="left:${x}%;top:${y}%"><b>${esc(st.name)}</b><span>${cur ? '<i class="dot"></i>' : ""}${txt}</span></button>`;
  }

  views.map = function () {
    const t = now();
    TURN = window.innerWidth < 700 && window.innerHeight > window.innerWidth;
    const pois = M.pois.map((p) => {
      const [x, y] = pct(p.x, p.y);
      return `<div class="poi p-${p.t} ${ALWAYS.has(p.t) ? "always" : ""}" data-f="${FLT[p.t] || ""}" style="left:${x}%;top:${y}%" title="${POI_NAME[p.t] || ""}">${icon(p.t)}</div>`;
    }).join("");
    const chips = M.filters.map((f) => `<button class="chip" data-mapfilter="${f.id}" aria-pressed="${mapFilter.has(f.id)}"><i class="poi p-${f.types[0]}">${icon(f.types[0])}</i>${esc(f.label)}</button>`).join("");
    return `${banner("SITE PLAN")}
      <div class="map-box" id="mapBox" style="aspect-ratio:${aspect()}">
        <div class="map-inner" id="mapInner">${planSvg(t)}${pois}${M.stages.map((z) => stageLabel(z, t)).join("")}<div class="me-acc" id="meAcc" hidden></div><div class="me" id="me" hidden></div></div>
        <div class="map-tools">
          <button data-zoom="1" aria-label="Zoom in">+</button><button data-zoom="-1" aria-label="Zoom out">−</button>
          <button data-locate class="${geo.watch !== null ? "on" : ""}" aria-label="Mein Standort"><svg viewBox="0 0 24 24"><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2" fill="currentColor"/></svg></button>
        </div>
      </div>
      <div class="map-status" id="mapStatus"></div>
      <div class="map-chips">${chips}</div>
      <p class="note">Tipp auf eine Stage → wer läuft wann · reinzoomen zeigt alle Symbole · ${esc(M.note)}. Standort ist ungefähr.</p>`;
  };

  function applyMapFilter() {
    const box = document.getElementById("mapBox");
    if (!box) return;
    box.classList.toggle("filtering", mapFilter.size > 0);
    box.querySelectorAll(".poi").forEach((el) => el.classList.toggle("hl", mapFilter.has(el.dataset.f)));
    document.querySelectorAll("[data-mapfilter]").forEach((b) => b.setAttribute("aria-pressed", mapFilter.has(b.dataset.mapfilter)));
    sessionStorage.setItem("map.filter", JSON.stringify([...mapFilter]));
  }

  function mapApply() {
    const inner = document.getElementById("mapInner");
    if (!inner) return;
    const box = document.getElementById("mapBox");
    const bw = box.clientWidth, bh = box.clientHeight;
    const s = mapState.s, w = mapState.w, h = mapState.h;
    // keep the plan inside the box
    const minX = Math.min(0, bw - w * s), minY = Math.min(0, bh - h * s);
    const maxY = Math.max(0, (bh - h * s) / 2);
    mapState.tx = w * s < bw ? (bw - w * s) / 2 : Math.min(0, Math.max(minX, mapState.tx));
    mapState.ty = h * s < bh ? (bh - h * s) / 2 : Math.min(maxY, Math.max(minY, mapState.ty));
    inner.style.transform = `translate(${mapState.tx}px, ${mapState.ty}px) scale(${s})`;
    box.classList.toggle("z2", s >= 1.8);
    const ls = `translate(-50%, -50%) scale(${1 / Math.sqrt(s)})`, ps = `translate(-50%, -50%) scale(${Math.pow(s, -0.8)})`;
    inner.querySelectorAll(".slabel").forEach((el) => (el.style.transform = ls));
    inner.querySelectorAll(".poi").forEach((el) => (el.style.transform = ps));
    const me = document.getElementById("me");
    if (me) me.style.transform = `scale(${1 / s})`;
  }
  function mapZoom(f, cx, cy) {
    const s0 = mapState.s, s1 = Math.min(6, Math.max(1, s0 * f));
    mapState.tx = cx - ((cx - mapState.tx) / s0) * s1;
    mapState.ty = cy - ((cy - mapState.ty) / s0) * s1;
    mapState.s = s1;
    mapApply();
  }
  function initMap(first) {
    const box = document.getElementById("mapBox"), inner = document.getElementById("mapInner");
    if (!box || !inner) return;
    const bw = box.clientWidth;
    const fitW = bw;
    mapState.w = fitW; mapState.h = fitW / aspect();
    inner.style.width = mapState.w + "px"; inner.style.height = mapState.h + "px";
    if (first) {
      const bh = box.clientHeight;
      mapState.s = 1;
      mapState.tx = (bw - mapState.w * mapState.s) / 2; mapState.ty = (bh - mapState.h * mapState.s) / 2;
    }
    mapApply();
    applyMapFilter();
    updateMe();
    const pts = new Map();
    let last = null, moved = 0;
    box.addEventListener("pointerdown", (e) => { box.setPointerCapture?.(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; last = null; });
    box.addEventListener("pointermove", (e) => {
      if (!pts.has(e.pointerId)) return;
      const prev = pts.get(e.pointerId);
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      const r = box.getBoundingClientRect();
      if (pts.size === 1) {
        mapState.tx += e.clientX - prev[0]; mapState.ty += e.clientY - prev[1];
        moved += Math.abs(e.clientX - prev[0]) + Math.abs(e.clientY - prev[1]);
        mapApply();
      } else if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        const c = [(a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top];
        if (last) { mapState.tx += c[0] - last.c[0]; mapState.ty += c[1] - last.c[1]; mapZoom(d / last.d, c[0], c[1]); }
        last = { d, c }; moved += 10;
      }
    });
    const up = (e) => { pts.delete(e.pointerId); if (pts.size < 2) last = null; };
    box.addEventListener("pointerup", up); box.addEventListener("pointercancel", up);
    box.addEventListener("click", (e) => { if (moved > 8) { e.stopPropagation(); e.preventDefault(); } }, true);
    box.addEventListener("wheel", (e) => { e.preventDefault(); const r = box.getBoundingClientRect(); mapZoom(Math.exp(-e.deltaY * 0.002), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
    box.addEventListener("dblclick", (e) => { const r = box.getBoundingClientRect(); mapZoom(2, e.clientX - r.left, e.clientY - r.top); });
  }

  function toggleLocate() {
    if (geo.watch !== null) { navigator.geolocation.clearWatch(geo.watch); geo = { watch: null, pos: null, err: null }; return render("map", true); }
    if (!navigator.geolocation) { geo.err = "Standort wird von diesem Browser nicht unterstützt."; return updateMe(); }
    geo.err = null;
    geo.watch = navigator.geolocation.watchPosition(
      (p) => { geo.pos = p.coords; geo.err = null; updateMe(); },
      (e) => { geo.err = e.code === 1 ? "Standortfreigabe abgelehnt – in den Einstellungen erlauben." : "Standort gerade nicht verfügbar."; updateMe(); },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 }
    );
    render("map", true);
  }
  function updateMe() {
    const st = document.getElementById("mapStatus"), me = document.getElementById("me"), acc = document.getElementById("meAcc");
    if (!st || !me) return;
    me.hidden = acc.hidden = true;
    if (geo.watch === null) { st.textContent = ""; return; }
    if (geo.err) { st.textContent = geo.err; return; }
    if (!geo.pos) { st.textContent = "Suche Standort …"; return; }
    const { latitude: lat, longitude: lon, accuracy } = geo.pos;
    const d = distM(lat, lon);
    if (d > 450) {
      const km = d >= 1000 ? `${(d / 1000).toFixed(1).replace(".", ",")} km` : `${Math.round(d)} m`;
      st.textContent = `Du bist ${km} vom Gelände entfernt.`;
      return;
    }
    const p = geoToPlan(lat, lon);
    const [px, py] = pct(p.x, p.y);
    me.style.left = acc.style.left = px + "%";
    me.style.top = acc.style.top = py + "%";
    const r = Math.min(60, accuracy) * fit.scale; // plan units
    acc.style.width = acc.style.height = `${(2 * r * mapState.w) / (TURN ? VH : VW)}px`;
    me.hidden = acc.hidden = false;
    mapApply();
    st.textContent = `Live-Standort · ±${Math.round(accuracy)} m`;
  }

  function openStage(id) {
    const s = stageById[id];
    const list = timed.filter((a) => a.stage === id);
    $sheet.innerHTML = `<div class="grab"></div>
      <div class="block hd"><div class="nm">${esc(s.name)}</div></div>
      <div class="stage-line"><b>${esc(s.venue)}</b><span>${s.host ? `hosted by ${esc(s.host)}` : ""}</span></div>
      <p class="muted">${esc(s.description)}</p>
      <div class="list">${list.map(actRow).join("")}</div>`;
    $sheet.scrollTop = 0;
    $sheet.hidden = $backdrop.hidden = false;
    document.body.style.overflow = "hidden";
  }

  function lineupList(filter, q) {
    const list = acts
      .filter((a) => {
        if (q && !a.name.toLowerCase().includes(q)) return false;
        if (filter === "fav") return favs.has(a.id);
        if (filter === "hl") return a.headliner;
        if (stageById[filter]) return a.stage === filter;
        return true;
      })
      .sort((a, b) => (stageById[filter] ? a.startD - b.startD : a.name.localeCompare(b.name, "de", { numeric: true })));
    if (!list.length) return `<div class="empty">${filter === "fav" ? "Noch keine Favoriten – tipp auf ☆." : "Nichts gefunden."}</div>`;
    if (stageById[filter]) return `<div class="list">${list.map(actRow).join("")}</div>`;
    let html = "", letter = null;
    for (const a of list) {
      const l = /[A-Z]/.test(a.name[0]) ? a.name[0] : "#";
      if (l !== letter) { if (letter !== null) html += "</div>"; letter = l; html += `<div class="letter">${l}</div><div class="list">`; }
      html += actRow(a);
    }
    return html + "</div>";
  }

  // ---------- detail sheet ----------
  function openSheet(id) {
    const a = acts.find((x) => x.id === id);
    if (!a) return;
    const q = encodeURIComponent(a.name.replace(/\s*Pres\..*/i, "").replace(/ B2B /gi, " "));
    const c = clashes(a);
    const s = a.stageObj;
    // other sets of the same artist(s) (e.g. solo + B2B)
    const parts = a.name.toUpperCase().split(/ B2B /).map((p) => p.trim());
    const related = timed.filter((b) => b.id !== a.id && b.name.toUpperCase().split(/ B2B /).some((p) => parts.includes(p.trim())));
    $sheet.innerHTML = `<div class="grab"></div>
      <div class="block hd"><div class="nm">${nameHtml(a)}</div></div>
      ${s ? `<div class="stage-line"><b>${esc(s.name)}</b><span>${esc(s.venue)}${s.host ? ` · hosted by ${esc(s.host)}` : ""}</span></div>` : ""}
      <div class="when"><div><small>Start</small><b>${a.startD ? hm(a.startD) : "TBA"}</b></div><div><small>Ende</small><b>${a.endD ? hm(a.endD) : "TBA"}</b></div><div><small>Dauer</small><b>${a.startD ? `${Math.round((a.endD - a.startD) / 60000)}′` : "–"}</b></div></div>
      ${c.length ? `<div class="warn">⚠︎ Überschneidung mit <b>${esc(c.map((x) => x.name).join(", "))}</b></div>` : ""}
      ${a.bio ? `<p class="bio">${esc(a.bio)}</p>` : ""}
      ${related.length ? `<p class="muted">Auch: ${related.map((r) => `<a href="#" data-open="${r.id}">${esc(r.name)} · ${esc(r.stageObj.name)} ${hm(r.startD)}</a>`).join(" · ")}</p>` : ""}
      ${s ? `<p class="muted">${esc(s.description)}</p>` : ""}
      <div class="actions">
        <button class="btn primary ${favs.has(a.id) ? "on" : ""}" data-fav="${a.id}" data-sheetfav>${favs.has(a.id) ? "★ In meinem Plan" : "☆ Zu meinem Plan"}</button>
        <a class="btn" href="https://soundcloud.com/search?q=${q}" target="_blank" rel="noopener">SoundCloud ↗</a>
        <a class="btn" href="https://open.spotify.com/search/${q}" target="_blank" rel="noopener">Spotify ↗</a>
        <a class="btn" href="https://www.youtube.com/results?search_query=${q}+set" target="_blank" rel="noopener">YouTube ↗</a>
        <a class="btn" href="https://ra.co/search?query=${q}" target="_blank" rel="noopener">RA ↗</a>
      </div>`;
    $sheet.scrollTop = 0;
    $sheet.hidden = $backdrop.hidden = false;
    document.body.style.overflow = "hidden";
  }
  function closeSheet() {
    $sheet.hidden = $backdrop.hidden = true;
    document.body.style.overflow = "";
  }
  $backdrop.addEventListener("click", closeSheet);
  document.addEventListener("keydown", (e) => e.key === "Escape" && closeSheet());
  let touchY = null;
  $sheet.addEventListener("touchstart", (e) => { if ($sheet.scrollTop <= 0) touchY = e.touches[0].clientY; }, { passive: true });
  $sheet.addEventListener("touchend", (e) => { if (touchY !== null && e.changedTouches[0].clientY - touchY > 80) closeSheet(); touchY = null; });


  // ---------- care (Emma log; shared end-to-end encrypted with everyone who has the password) ----------
  const C = F.care;
  const CV = C.curve;
  const CARE_KEY = "contact26.care2";
  const PH = Object.fromEntries(C.phases.map((p) => [p.id, p]));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  // one-time wipe of everything entered before the festival (test entries)
  if (localStorage.getItem("contact26.careReset") !== "2026-12-05") {
    ["contact26.care2", "contact26.care"].forEach((k) => localStorage.removeItem(k));
    localStorage.setItem("contact26.careReset", "2026-12-05");
  }
  // a person is identified by their name (lower case), so the same person is the same profile on every phone
  const pid = (name) => name.trim().toLowerCase();
  const colorFor = (name) => {
    const i = (C.crew || []).findIndex((n) => pid(n) === pid(name));
    if (i >= 0) return C.colors[i % C.colors.length];
    let h = 0; for (const ch of pid(name)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return C.colors[(4 + (h % (C.colors.length - 4))) % C.colors.length];
  };
  let care = JSON.parse(localStorage.getItem(CARE_KEY) || "null") || { active: null, profiles: [] };
  care.hidden = care.hidden || [];
  // older local-only profiles (random ids, shared copies) → name-keyed profiles
  care.profiles = care.profiles.filter((q) => !q.shared).reduce((all, q) => {
    const id = pid(q.name), was = q.id;
    if (care.active === was) care.active = id;
    const x = all.find((y) => y.id === id);
    const doses = q.doses.map((d) => ({ ...d, u: d.u || d.t })), water = q.water || [];
    if (x) { x.doses.push(...doses); x.water.push(...water); } else all.push({ id, name: q.name, color: colorFor(q.name), doses, water, gone: q.gone || [], sent: q.sent || 0 });
    return all;
  }, []);
  let careAmt = C.amounts[0];
  let carePreview = false;
  let careAdding = false;
  const saveCare = () => localStorage.setItem(CARE_KEY, JSON.stringify(care));
  // the Emma log is only for the crew (festival.json → care.crew); everyone else sees just the Safer-Rave part
  const isCrew = (id) => (C.crew || []).some((n) => pid(n) === id);
  const locals = () => care.profiles.filter((p) => isCrew(p.id) && !care.hidden.includes(p.id));
  const me = () => locals().find((p) => p.id === care.active) || null;

  // ---- sync: one encrypted message per person on a relay topic derived from the password ----
  const L = F.lock;
  const SYNC = { key: null, topic: null, since: "12h", at: 0, err: null, busy: false };
  const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
  const unhex = (h) => new Uint8Array(h.match(/../g).map((x) => parseInt(x, 16)));
  const sha = async (bytes, tag) => hex(await crypto.subtle.digest("SHA-256", new Uint8Array([...bytes, ...new TextEncoder().encode(tag)])));
  async function deriveLock(pw) {
    const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveBits"]);
    return new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode(L.salt), iterations: L.iter }, base, 512));
  }
  /** true if the 64 derived bytes match the password check; then sets up key + topic */
  async function openLock(raw) {
    const ver = raw.slice(32);
    if ((await sha(ver, "check")) !== L.check) return false;
    SYNC.key = await crypto.subtle.importKey("raw", raw.slice(0, 32), "AES-GCM", false, ["encrypt", "decrypt"]);
    SYNC.topic = "c26" + (await sha(ver, "topic")).slice(0, 28);
    return true;
  }
  const b64 = (u8) => btoa(String.fromCharCode(...u8));
  const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  async function seal(obj) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, SYNC.key, new TextEncoder().encode(JSON.stringify(obj))));
    return b64(new Uint8Array([...iv, ...ct]));
  }
  async function unseal(s) {
    const all = unb64(s);
    return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: all.slice(0, 12) }, SYNC.key, all.slice(12))));
  }
  const DAY = 24 * 3600000, MIN = 60000;
  const pack = (p) => ({ v: 2, n: p.name, at: Date.now(),
    d: p.doses.filter((d) => Date.now() - d.t < DAY).map((d) => [d.id, Math.round(d.t / MIN), d.amount, d.onset ? Math.round(d.onset / MIN) : 0, Math.round((d.u || d.t) / 1000)]),
    w: p.water.filter((w) => Date.now() - w.t < DAY).map((w) => [w.id, Math.round(w.t / MIN)]),
    g: (p.gone || []).slice(-60) });
  /** merge a received person into the local data (union of entries, deletions win, newer edit wins) */
  function mergeIn(o) {
    if (o.v !== 2 || !o.n) return false;
    const id = pid(o.n);
    let p = care.profiles.find((q) => q.id === id);
    const before = p ? JSON.stringify([p.doses, p.water, p.gone]) : "";
    if (!p) { p = { id, name: String(o.n).slice(0, 24), color: colorFor(o.n), doses: [], water: [], gone: [], sent: 0 }; care.profiles.push(p); }
    const gone = new Set([...(p.gone || []), ...(o.g || [])]);
    for (const [i, tm, a, on, u] of o.d || []) {
      const d = { id: i, t: tm * MIN, amount: Number(a) || 0.5, onset: on ? on * MIN : null, u: u * 1000 };
      const k = p.doses.findIndex((x) => x.id === i);
      if (k < 0) p.doses.push(d); else if (d.u > (p.doses[k].u || 0)) p.doses[k] = d;
    }
    for (const [i, tm] of o.w || []) if (!p.water.some((x) => x.id === i)) p.water.push({ id: i, t: tm * MIN });
    p.doses = p.doses.filter((d) => !gone.has(d.id));
    p.water = p.water.filter((w) => !gone.has(w.id));
    p.gone = [...gone].slice(-80);
    return JSON.stringify([p.doses, p.water, p.gone]) !== before;
  }
  async function pull() {
    if (!SYNC.topic || SYNC.busy) return;
    SYNC.busy = true;
    try {
      const r = await fetch(`${L.relay}/${SYNC.topic}/json?poll=1&since=${SYNC.since}`, { cache: "no-store" });
      if (!r.ok) throw new Error(r.status);
      let changed = false;
      for (const line of (await r.text()).split("\n")) {
        if (!line.trim()) continue;
        const m = JSON.parse(line);
        if (m.event !== "message") continue;
        SYNC.since = m.id;
        try { changed = mergeIn(await unseal(m.message)) || changed; } catch (_) { /* not ours / broken */ }
      }
      SYNC.at = Date.now(); SYNC.err = null;
      if (changed) { saveCare(); careRefresh(); }
    } catch (e) { SYNC.err = "offline"; }
    SYNC.busy = false;
    await pushDue();
  }
  /** send people that changed here, plus everyone every 2 h so the relay (12 h memory) never forgets */
  async function pushDue() {
    if (!SYNC.topic) return;
    for (const p of care.profiles) {
      const has = p.doses.length || p.water.length || (p.gone || []).length;
      if (!p.dirty && !(has && Date.now() - (p.sent || 0) > 2 * 3600000)) continue;
      try {
        const r = await fetch(`${L.relay}/${SYNC.topic}`, { method: "POST", body: await seal(pack(p)) });
        if (!r.ok) throw new Error(r.status);
        p.dirty = false; p.sent = Date.now();
      } catch (_) { SYNC.err = "offline"; break; }
    }
    saveCare();
  }
  function careRefresh() {
    if (current === "care" && $sheet.hidden && !document.activeElement?.matches("input")) render("care", true);
  }
  setInterval(() => { if (document.visibilityState === "visible") pull(); }, 20000);
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && pull());
  const frac = (x) => { const w = Math.floor(x + 1e-9), r = Math.round((x - w) * 4); return (w ? w : "") + (["", "¼", "½", "¾"][r] || "") || "0"; };
  const ago = (ms) => { const m = Math.max(0, Math.round(ms / 60000)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)}:${pad(m % 60)} h`; };
  const H12 = 12 * 3600000;
  const sessionDoses = (p, t) => p.doses.filter((d) => t - d.t < H12 && d.t - t < 5 * 60000).sort((a, b) => a.t - b.t);

  // estimated effect curve: wait → come up → plateau → comedown; later doses weaker (tolerance)
  const ss = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
  const onsetMin = (d) => (d.onset ? (d.onset - d.t) / 60000 : CV.onset);
  const shape = (x, o) => {
    if (x < o) return 0.15 * ss((x - (o - 25)) / 25);
    if (x < o + CV.rise) return 0.15 + 0.85 * ss((x - o) / CV.rise);
    if (x < o + CV.rise + CV.plateau) return 1;
    return 1 - ss((x - o - CV.rise - CV.plateau) / CV.fall);
  };
  const doseEnd = (d) => d.t + (onsetMin(d) + CV.rise + CV.plateau + CV.fall) * 60000;
  function model(doses) {
    const s = doses.slice().sort((a, b) => a.t - b.t);
    const parts = s.map((d, i) => ({ d, o: onsetMin(d), amp: d.amount ** CV.power * CV.redoseFactor ** s.slice(0, i).filter((e) => d.t - e.t < CV.toleranceMin * 60000).length }));
    const at = (t) => parts.reduce((v, p) => v + p.amp * shape((t - p.d.t) / 60000, p.o), 0);
    return { parts, at, start: s.length ? s[0].t : null, end: s.length ? Math.max(...s.map(doseEnd)) : null };
  }
  function phaseOf(m, t) {
    if (!m.parts.length) return null;
    if (t >= m.end) return PH.over;
    const v = m.at(t), dv = m.at(t + 10 * 60000) - v;
    if (v < 0.12) return dv < 0 ? PH.down : PH.wait;
    return dv > 0.015 ? PH.come : dv < -0.015 ? PH.down : PH.peak;
  }
  // harm-reduction timing: at most one top-up, at most ½, only once the first dose starts to fade
  function advice(doses, t) {
    if (!doses.length) return { kind: "start", text: C.advice.start };
    if (doses.length >= C.maxDoses) return { kind: "max", text: C.advice.max };
    const first = doses[0];
    const from = first.t + Math.max(C.redoseWarnMin, onsetMin(first) + CV.rise + CV.plateau - 30) * 60000;
    const to = from + 90 * 60000;
    const kind = t < from ? "wait" : t <= to ? "window" : "late";
    return { kind, from, to, calibrate: !first.onset, text: C.advice[kind].replace("{t}", hm(new Date(from))) };
  }

  function careChart(series, t, adv) {
    const live = series.filter((s) => s.m.parts.length);
    if (!live.length) return "";
    const W = 340, H = 150, PT = 12, PB = 20;
    const x0 = Math.min(t, ...live.map((s) => s.m.start)) - 20 * 60000;
    const x1 = Math.max(t + 30 * 60000, ...live.map((s) => s.m.end)) + 10 * 60000;
    const N = 140, ts = Array.from({ length: N + 1 }, (_, i) => x0 + ((x1 - x0) * i) / N);
    const vals = live.map((s) => ts.map((x) => s.m.at(x)));
    const ymax = Math.max(1.15, ...vals.flat()) * 1.08;
    const X = (x) => ((x - x0) / (x1 - x0)) * W;
    const Y = (v) => H - PB - (v / ymax) * (H - PB - PT);
    const line = (vs) => vs.map((v, i) => `${i ? "L" : "M"}${X(ts[i]).toFixed(1)},${Y(v).toFixed(1)}`).join("");
    let g = "";
    for (let h = Math.ceil(x0 / 3600000) * 3600000; h < x1; h += 3600000) {
      g += `<line class="cg" x1="${X(h)}" x2="${X(h)}" y1="${PT}" y2="${H - PB}"/><text class="cx" x="${X(h)}" y="${H - 6}">${pad(new Date(h).getHours())}</text>`;
    }
    g += `<line class="cfull" x1="0" x2="${W}" y1="${Y(1)}" y2="${Y(1)}"/><text class="cy" x="3" y="${Y(1) - 3}">volle Wirkung</text>`;
    if (adv && adv.from && adv.kind !== "late") {
      g += `<rect class="cwin" x="${X(adv.from)}" y="${PT}" width="${X(adv.to) - X(adv.from)}" height="${H - PB - PT}"/><text class="cwt" x="${X(adv.from) + 3}" y="${PT + 9}">max ½</text>`;
    }
    live.forEach((s, i) => {
      if (s.fill) g += `<path d="${line(vals[i])}L${W},${Y(0)}L0,${Y(0)}Z" fill="url(#cfill)"/>`;
      g += `<path class="cl${s.dashed ? " dash" : ""}" d="${line(vals[i])}" stroke="${s.color}"/>`;
    });
    const main = live.find((s) => s.fill);
    if (main) main.m.parts.forEach((p) => {
      g += `<g class="cdose" transform="translate(${X(p.d.t)} ${H - PB})"><circle r="6"/><text y="3">${frac(p.d.amount)}</text></g>`;
      if (p.d.onset) g += `<line class="conset" x1="${X(p.d.onset)}" x2="${X(p.d.onset)}" y1="${Y(0)}" y2="${Y(0.3)}"/>`;
    });
    if (t >= x0 && t <= x1) g += `<line class="cnow" x1="${X(t)}" x2="${X(t)}" y1="${PT - 4}" y2="${H - PB}"/><text class="cnt" x="${X(t)}" y="${PT - 5}">jetzt</text>`;
    return `<svg class="care-chart" viewBox="0 -6 ${W} ${H + 6}" preserveAspectRatio="none"><defs><linearGradient id="cfill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c4251c" stop-opacity=".55"/><stop offset="1" stop-color="#c4251c" stop-opacity="0"/></linearGradient></defs>${g}</svg>`;
  }

  function careLogin(first) {
    return `<div class="care-login">
      <b>Person hinzufügen</b>
      <p>Für jemanden ohne eigenes Handy – oder um für andere einzutragen.</p>
      <div class="crew-pick">${(C.crew || []).filter((n) => first || !locals().some((q) => q.id === pid(n))).map((n) => `<button class="pick" data-care="pick:${esc(n)}">${esc(n)}</button>`).join("")}
        ${first ? "" : `<button class="pick" data-care="cancel">✕</button>`}</div>
    </div>`;
  }

  views.care = function () {
    const t = now().getTime();
    const p = me();
    const head = `${banner("CARE")}<p class="care-sub">Verschlüsselt geteilt mit allen, die das Passwort haben</p>`;
    const foot = `<div class="section-title">Safer Rave</div>
      <ul class="tips">${C.tips.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
      <div class="help"><p>${esc(C.help)}</p><button class="btn" data-tab="map">Map: Awareness &amp; Erste Hilfe</button></div>`;
    // nobody from the crew picked → only the Safer-Rave part, plus a small name row to get in
    if (!p) return `${banner("CARE")}${foot}<div class="crew-door"><span>Crew</span>${(C.crew || []).map((n) => `<button data-care="pick:${esc(n)}">${esc(n)}</button>`).join("")}</div>`;

    const doses = sessionDoses(p, t);
    const m = model(doses);
    const ph = phaseOf(m, t);
    const adv = advice(doses, t);
    const last = doses[doses.length - 1];
    const total = doses.reduce((s, d) => s + d.amount, 0);
    const pending = last && !last.onset && t - last.t < 3 * 3600000 ? last : null;

    const bar = `<div class="care-profiles">${locals().map((q) => `<button class="pchip" data-care="use:${q.id}" aria-pressed="${q.id === p.id}"><i style="background:${q.color}"></i>${esc(q.name)}</button>`).join("")}
      ${locals().length < (C.crew || []).length ? `<button class="pchip add" data-care="adding">+ Person</button>` : ""}</div>${careAdding ? careLogin(false) : ""}`;

    // crew overview: who has taken how much
    const crewAll = [p, ...locals().filter((q) => q.id !== p.id)].map((q) => ({ q, ds: sessionDoses(q, t) }));
    const overview = crewAll.length > 1 ? `<div class="crew-grid">${crewAll.map(({ q, ds }) => {
      const tot = ds.reduce((s, d) => s + d.amount, 0), l = ds[ds.length - 1], pp = phaseOf(model(ds), t);
      return `<button class="crew-card ${q.id === p.id ? "self" : ""}" data-care="use:${q.id}" style="--c:${q.color}">
        <span class="nm">${esc(q.name)}</span><b>${ds.length ? frac(tot) : "–"}</b>
        <small>${l ? `${esc(pp ? pp.label : "")} · ${hm(new Date(l.t))}` : "nichts"}</small></button>`;
    }).join("")}</div>` : "";

    let hero = `<div class="empty">Noch nichts eingetragen, ${esc(p.name)}.</div>`;
    if (doses.length) {
      const series = [{ m, color: "#ff5a4f", fill: true }];
      if (carePreview) series.push({ m: model(doses.concat({ id: "x", t, amount: 0.5, onset: null })), color: "#ffffff", dashed: true });
      hero = `<div class="care-hero">
        <div class="care-top"><div><small>Letzte</small><b>vor ${ago(t - last.t)}</b></div><div><small>Phase</small><b>${ph ? esc(ph.label) : "–"}</b></div><div><small>12 h gesamt</small><b>${frac(total)}</b></div></div>
        ${careChart(series, t, adv)}
        <div class="chart-legend"><span><i class="lg-main"></i>deine Kurve (geschätzt)</span>${carePreview ? `<span><i class="lg-prev"></i>wenn du jetzt ½ nimmst</span>` : ""}</div>
        ${ph ? `<p class="muted">${esc(ph.hint)}</p>` : ""}
        ${pending ? `<button class="btn primary onset" data-care="onset:${pending.id}">Wirkt jetzt</button>` : ""}
      </div>`;
    }
    const advBox = `<div class="advice ${adv.kind}"><b>${{ start: "Start", wait: "Warten", window: "Wenn überhaupt", late: "Nicht mehr", max: "Stopp" }[adv.kind]}</b><p>${esc(adv.text)}</p>
      ${adv.calibrate ? `<small>${esc(C.advice.calibrate)}</small>` : ""}
      ${doses.length && adv.kind !== "max" ? `<button class="btn" data-care="preview" aria-pressed="${carePreview}">${carePreview ? "Vorschau aus" : "Vorschau: ½ jetzt?"}</button>` : ""}</div>`;

    const form = `<div class="care-form">
      <div class="amts">${C.amounts.map((a) => `<button class="chip" data-amt="${a}" aria-pressed="${a === careAmt}">${frac(a)} ${esc(C.name)}</button>`).join("")}</div>
      <div class="care-when"><label>Genommen um <input id="careTime" type="time" value="${hm(now())}"></label>
        <button class="btn primary" data-care="add">Eintragen</button></div>
    </div>`;

    const water12 = p.water.filter((w) => t - w.t < H12);
    const lastW = p.water.length ? Math.max(...p.water.map((w) => w.t)) : null;
    const thirsty = !lastW || t - lastW > C.waterEveryMin * 60000;
    const water = `<div class="water ${thirsty ? "due" : ""}">
      <div><b>${water12.length}×</b> Wasser<small>${lastW ? `zuletzt vor ${ago(t - lastW)}` : "noch nichts"}${thirsty ? " · Zeit zu trinken" : ""}</small></div>
      <button class="btn" data-care="water">+ Wasser</button></div>`;

    const items = p.doses.map((d) => ({ k: "d", t: d.t, d })).concat(p.water.map((w) => ({ k: "w", t: w.t, w }))).sort((a, b) => b.t - a.t);
    const list = items.length ? `<div class="list">${items.map((it) => {
      if (it.k === "w") return `<div class="row water-row"><div class="time">${hm(new Date(it.t))}<small>💧</small></div>
          <div class="main"><div class="name">Wasser</div><div class="sub"><span>vor ${ago(t - it.t)}</span></div></div>
          <button class="star" data-care="delw:${it.w.id}" aria-label="Löschen">✕</button></div>`;
      const d = it.d, active = t < doseEnd(d) && t - d.t < H12;
      return `<div class="row ${active ? "playing" : "past"}"><div class="time">${hm(new Date(d.t))}<small>${frac(d.amount)}</small></div>
        <div class="main"><div class="name">${esc(C.name)}</div><div class="sub"><span>vor ${ago(t - d.t)}</span><span>${d.onset ? `wirkt ab ${hm(new Date(d.onset))}` : active ? `<a href="#" data-care="onset:${d.id}">wirkt jetzt?</a>` : ""}</span></div></div>
        <button class="star" data-care="del:${d.id}" aria-label="Löschen">✕</button></div>`;
    }).join("")}</div>` : "";

    // compare: everyone with doses in the last 12 h
    const others = locals().filter((q) => q.id !== p.id);
    const crew = [p, ...others].map((q) => ({ q, ds: sessionDoses(q, t) }));
    const withData = crew.filter((c) => c.ds.length);
    const compare = `<div class="section-title">Vergleich <span class="count">${crew.length}</span></div>
      ${withData.length >= 2 ? careChart(withData.map((c) => ({ m: model(c.ds), color: c.q.color })), t) : `<p class="note left">Sobald jemand aus der Crew etwas einträgt, erscheint die Kurve hier automatisch.</p>`}
      <div class="crew">${crew.map((c) => {
        const mm = model(c.ds), pp = phaseOf(mm, t), l = c.ds[c.ds.length - 1];
        return `<div class="crew-row"><i style="background:${c.q.color}"></i><b>${esc(c.q.name)}</b>
          <span>${pp ? `<em>${frac(c.ds.reduce((s, d) => s + d.amount, 0))} gesamt</em> · ${esc(pp.label)}` : "nichts eingetragen"}
            ${c.ds.length ? `<span class="doses">${c.ds.map((d) => `<span class="dz">${hm(new Date(d.t))} <b>${frac(d.amount)}</b></span>`).join("")}</span>` : ""}</span>
          ${c.q.id !== p.id ? `<button class="star" data-care="delp:${c.q.id}" aria-label="Ausblenden">✕</button>` : ""}</div>`;
      }).join("")}</div>
      <p class="sync-state ${SYNC.err ? "off" : ""}">${SYNC.err ? "Gerade offline – wird automatisch nachgeholt." : SYNC.at ? `Automatisch geteilt · Stand ${hm(new Date(SYNC.at))}` : "Verbinde …"}</p>`;

    return `${head}${bar}${overview}${hero}${advBox}
      <div class="section-title">Eintragen · ${esc(p.name)}</div>${form}
      <div class="section-title">Wasser</div>${water}
      ${items.length ? `<div class="section-title">Verlauf <span class="count">${items.length}</span></div>${list}` : ""}
      <p class="note">${esc(C.timesNote)} ${esc(C.waterHint)}</p>
      ${compare}
      ${foot}
      ${items.length ? `<button class="btn wipe" data-care="clear">Verlauf von ${esc(p.name)} löschen</button>` : ""}
      <button class="btn wipe" data-care="logout">Nicht ${esc(p.name)}? Person wechseln</button>`;
  };

  async function careAction(a) {
    const t = now();
    const p = me();
    const touch = (q) => { q.dirty = true; };
    if (a.startsWith("pick:")) {
      const name = a.slice(5).trim().slice(0, 24);
      const id = pid(name);
      if (!isCrew(id)) return;
      if (!care.profiles.some((q) => q.id === id)) care.profiles.push({ id, name, color: colorFor(name), doses: [], water: [], gone: [], sent: 0 });
      care.hidden = care.hidden.filter((x) => x !== id);
      care.active = id; careAdding = false;
    } else if (a === "adding") careAdding = true;
    else if (a === "cancel") careAdding = false;
    else if (a === "logout") { care.active = null; careAdding = false; }
    else if (a.startsWith("use:")) { care.active = a.slice(4); carePreview = false; }
    else if (a === "preview") carePreview = !carePreview;
    else if (a === "add" && p) {
      const [h, m] = (document.getElementById("careTime").value || hm(t)).split(":").map(Number);
      const d = new Date(t); d.setHours(h, m, 0, 0);
      if (d - t > 5 * 60000) d.setDate(d.getDate() - 1); // e.g. 23:50 entered at 00:10
      p.doses.push({ id: uid(), t: d.getTime(), amount: careAmt, onset: null, u: Date.now() });
      carePreview = false; touch(p);
    } else if (a.startsWith("onset:") && p) {
      const d = p.doses.find((x) => x.id === a.slice(6));
      if (d) { d.onset = Math.max(d.t, t.getTime()); d.u = Date.now(); touch(p); }
    } else if (a === "water" && p) { p.water.push({ id: uid(), t: t.getTime() }); touch(p); }
    else if ((a.startsWith("delw:") || a.startsWith("del:")) && p) {
      const id = a.slice(a.indexOf(":") + 1);
      p.gone = [...(p.gone || []), id];
      p.water = p.water.filter((w) => w.id !== id); p.doses = p.doses.filter((d) => d.id !== id); touch(p);
    } else if (a.startsWith("delp:")) {
      const q = care.profiles.find((x) => x.id === a.slice(5));
      if (!q || !confirm(`${q.name} auf diesem Handy ausblenden? (Kommt zurück, wenn du den Namen wieder antippst.)`)) return;
      care.hidden.push(q.id);
    } else if (a === "clear" && p) {
      if (!confirm(`Verlauf von ${p.name} löschen – auch auf den anderen Handys?`)) return;
      p.gone = [...(p.gone || []), ...p.doses.map((d) => d.id), ...p.water.map((w) => w.id)];
      p.doses = []; p.water = []; touch(p);
    }
    saveCare();
    if (navigator.vibrate) navigator.vibrate(8);
    render("care", true);
    if (care.profiles.some((q) => q.dirty)) pushDue();
  }

  // ---------- password gate ----------
  const LOCK_KEY = "contact26.key";
  function lockView(err) {
    return `<div class="lock">
      <img class="lock-logo" src="logo.png" alt="Contact Festival">
      <p>Private Crew-App · bitte Passwort eingeben</p>
      <form id="lockForm"><input id="lockPw" type="password" autocomplete="current-password" placeholder="Passwort" autofocus>
      <button class="btn primary" type="submit">Öffnen</button></form>
      <p class="lock-err">${err || ""}</p></div>`;
  }
  async function unlock() {
    const saved = localStorage.getItem(LOCK_KEY);
    if (saved) { try { if (await openLock(unhex(saved))) return; } catch (_) { /* fall through */ } }
    document.body.classList.add("locked");
    $view.innerHTML = lockView();
    await new Promise((done) => {
      document.getElementById("lockForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        const pw = document.getElementById("lockPw").value.trim();
        if (!pw) return;
        const btn = e.target.querySelector("button"), msg = document.querySelector(".lock-err");
        btn.disabled = true; msg.textContent = "";
        const raw = await deriveLock(pw);
        if (await openLock(raw)) { localStorage.setItem(LOCK_KEY, hex(raw)); return done(); }
        btn.disabled = false; msg.textContent = "Falsches Passwort.";
        document.getElementById("lockPw").select();
      });
    });
    document.body.classList.remove("locked");
  }

  // ---------- routing ----------
  let current = null;
  function render(tab, keepScroll = false) {
    if (!views[tab]) tab = "now";
    const y = window.scrollY;
    const w0 = document.getElementById("ttWrap");
    const ttPos = w0 ? [w0.scrollLeft, w0.scrollTop] : null;
    current = tab;
    $view.innerHTML = views[tab]();
    document.querySelectorAll(".tabbar button").forEach((b) => b.setAttribute("aria-current", b.dataset.tab === tab ? "page" : "false"));
    if (tab === "map") initMap(!keepScroll);
    const w = document.getElementById("ttWrap");
    if (w) {
      // offset the now-line by the sticky header height
      const hh = w.querySelector(".tt-head").offsetHeight;
      w.querySelector(".tt").style.setProperty("--hh", hh + "px");
    }
    if (keepScroll) {
      window.scrollTo(0, y);
      if (w && ttPos) [w.scrollLeft, w.scrollTop] = ttPos;
    } else {
      window.scrollTo(0, 0);
      const line = w && w.querySelector(".tt-now");
      if (line) w.scrollTop = Math.max(0, line.offsetTop - 140);
    }
    tick();
  }
  function go(tab) {
    if (location.hash.slice(1) !== tab) history.pushState(null, "", "#" + tab);
    render(tab);
  }
  window.addEventListener("resize", () => {
    if (current !== "map") return;
    const turn = window.innerWidth < 700 && window.innerHeight > window.innerWidth;
    if (turn !== TURN) render("map", true); else initMap(false);
  });
  window.addEventListener("popstate", () => render(location.hash.slice(1) || "now"));

  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-tab],[data-fav],[data-open],[data-filter],[data-ttmode],[data-stage],[data-zoom],[data-locate],[data-care],[data-amt],[data-mapfilter]");
    if (!el) return;
    e.preventDefault();
    if (el.dataset.tab) return go(el.dataset.tab);
    if (el.dataset.fav) {
      toggleFav(el.dataset.fav);
      if (el.hasAttribute("data-sheetfav")) openSheet(el.dataset.fav);
      else if (!$sheet.hidden) el.setAttribute("aria-pressed", favs.has(el.dataset.fav));
      return render(current, true);
    }
    if (el.dataset.open) return openSheet(el.dataset.open);
    if (el.dataset.stage) return openStage(el.dataset.stage);
    if (el.dataset.zoom) { const b = document.getElementById("mapBox"); return mapZoom(el.dataset.zoom > 0 ? 1.6 : 1 / 1.6, b.clientWidth / 2, b.clientHeight / 2); }
    if (el.hasAttribute("data-locate")) return toggleLocate();
    if (el.dataset.care) return careAction(el.dataset.care);
    if (el.dataset.mapfilter) { const f = el.dataset.mapfilter; mapFilter.has(f) ? mapFilter.delete(f) : mapFilter.add(f); return applyMapFilter(); }
    if (el.dataset.amt) { careAmt = Number(el.dataset.amt); document.querySelectorAll("[data-amt]").forEach((b) => b.setAttribute("aria-pressed", b === el)); return; }
    if (el.dataset.filter) { sessionStorage.setItem("lu.filter", el.dataset.filter); return render("lineup", true); }
    if (el.dataset.ttmode) { sessionStorage.setItem("tt.mode", el.dataset.ttmode); return render("timetable"); }
  });
  document.addEventListener("input", (e) => {
    if (e.target.id !== "search") return;
    sessionStorage.setItem("lu.q", e.target.value);
    document.getElementById("luList").innerHTML = lineupList(sessionStorage.getItem("lu.filter") || "all", e.target.value.toLowerCase());
  });

  // ---------- clock / countdown ----------
  function tick() {
    const t = now();
    const cd = document.getElementById("countdown");
    if (cd) {
      let s = Math.max(0, Math.floor((DOORS - t) / 1000));
      const d = Math.floor(s / 86400); s -= d * 86400;
      const h = Math.floor(s / 3600); s -= h * 3600;
      const m = Math.floor(s / 60); s -= m * 60;
      cd.innerHTML = [[d, "Tage"], [h, "Std"], [m, "Min"], [s, "Sek"]].map(([v, l]) => `<div class="block"><b>${pad(v)}</b><span>${l}</span></div>`).join("");
      if (t >= DOORS) render("now", true);
    }
  }
  setInterval(tick, 1000);
  // refresh live states (now playing, now line) every minute
  setInterval(() => { if ($sheet.hidden && !document.activeElement?.matches("input")) render(current, true); }, 60000);

  if (window.FESTIVAL_BG) document.querySelector(".bg-img").style.backgroundImage = `url("${window.FESTIVAL_BG}")`;
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});

  unlock().then(() => { render(location.hash.slice(1) || "now"); pull(); });
})();
