(function () {
  "use strict";
  var DATA = window.RICHARD_TREE;
  if (!DATA) return;
  var P = DATA.people;
  var ROOT = DATA.root;

  var SVGNS = "http://www.w3.org/2000/svg";
  var $ = function (id) { return document.getElementById(id); };

  // ---------- helpers ----------
  function tc(s) {
    // Book names are in capitals; show them in ordinary capitals-and-lowercase.
    if (!s) return "";
    return s.toLowerCase().replace(/(^|[\s\-\(\/\.'’])([a-zà-ÿ])/g, function (m, a, b) { return a + b.toUpperCase(); })
      .replace(/\bMc([a-z])/g, function (m, a) { return "Mc" + a.toUpperCase(); })
      .replace(/\bIi\b/g, "II").replace(/\bIii\b/g, "III")
      .replace(/(^|\s)(Dit|Of|The|De|Du|La|Le)(?=\s)/g, function (m, a, b) { return a + b.toLowerCase(); });
  }
  function yearOf(s) {
    if (!s) return "";
    var m = String(s).match(/\b(1[5-9]\d\d|20\d\d)\b/);
    return m ? m[1] : "";
  }
  function years(p) {
    var b = yearOf(p.b), d = yearOf(p.d);
    if (b && d) return b + " – " + d;
    if (b) return "b. " + b;
    if (d) return "d. " + d;
    if (p.d || p.dp) return "d.";
    return "";
  }
  function joinDatePlace(date, place) {
    if (date && place) return date + ", " + place;
    return date || place || "";
  }
  function kidsOf(id) { return P[id].c || []; }
  function el(tag, attrs, text) {
    var e = document.createElement(tag);
    if (attrs) for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    return e;
  }
  function svgEl(tag, attrs) {
    var e = document.createElementNS(SVGNS, tag);
    if (attrs) for (var k in attrs) e.setAttribute(k, attrs[k]);
    return e;
  }
  function ancestors(id) {
    var out = [];
    var cur = P[id].p;
    while (cur) { out.unshift(cur); cur = P[cur].p; }
    return out;
  }
  function spouseNames(p) {
    return (p.s || []).map(function (s) { return tc(s.n); });
  }
  var GEN_WORDS = ["", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "eleventh", "twelfth", "thirteenth", "fourteenth"];
  function ordinal(n) {
    var s = ["th", "st", "nd", "rd"], v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
  }

  // ---------- state ----------
  var expanded = {};      // diagram: id -> true when children shown
  var oExpanded = {};     // outline
  var selected = null;
  var view = null;
  var foundId = null;

  function defaultExpansion() {
    expanded = {};
    expanded[ROOT] = true;
  }
  function defaultOutlineExpansion() {
    oExpanded = {};
    oExpanded[ROOT] = true;
  }

  // ---------- diagram layout ----------
  var NW = 186, NH = 62, COLW = 246, ROWH = 76;
  var layout = { nodes: [], links: [] };

  function computeLayout() {
    var nodes = [], links = [];
    var nextY = 0;
    function place(id, depth) {
      var p = P[id];
      var kids = expanded[id] ? kidsOf(id) : [];
      var y;
      if (kids.length) {
        var ys = kids.map(function (c) { return place(c, depth + 1); });
        y = (ys[0] + ys[ys.length - 1]) / 2;
        kids.forEach(function (c, i) {
          links.push({ from: id, to: c, x1: depth * COLW + NW, y1: y + NH / 2, x2: depth * COLW + COLW, y2: ys[i] + NH / 2 });
        });
      } else {
        y = nextY;
        nextY += ROWH;
      }
      nodes.push({ id: id, x: depth * COLW, y: y, depth: depth });
      return y;
    }
    place(ROOT, 0);
    layout = { nodes: nodes, links: links };
  }

  var diagram = $("diagram"), svg = $("tree-svg"), world = $("tree-world");
  var gLinks = $("tree-links"), gNodes = $("tree-nodes");
  var nodeEls = {};
  var view_t = { x: 0, y: 0, k: 1 };

  function fitText(t, maxChars) {
    var s = t.textContent;
    if (s.length > maxChars) t.textContent = s.slice(0, maxChars - 1).trim() + "…";
  }

  function renderDiagram() {
    computeLayout();
    gLinks.textContent = "";
    gNodes.textContent = "";
    nodeEls = {};
    layout.links.forEach(function (l) {
      var mx = (l.x1 + l.x2) / 2;
      var d = "M" + l.x1 + "," + l.y1 + " C" + mx + "," + l.y1 + " " + mx + "," + l.y2 + " " + l.x2 + "," + l.y2;
      gLinks.appendChild(svgEl("path", { d: d }));
    });
    layout.nodes.forEach(function (n) {
      var p = P[n.id];
      var g = svgEl("g", { "class": "tnode", transform: "translate(" + n.x + "," + n.y + ")", "data-id": n.id });
      g.appendChild(svgEl("rect", { "class": "box", width: NW, height: NH, rx: 2 }));
      var nm = svgEl("text", { "class": "nm", x: 10, y: 22 });
      nm.textContent = tc(p.n);
      fitText(nm, 22);
      g.appendChild(nm);
      var dt = svgEl("text", { "class": "dt", x: 10, y: 39 });
      var y = years(p);
      dt.textContent = p.step ? "Lisa's child" : y;
      g.appendChild(dt);
      var sps = spouseNames(p);
      if (sps.length) {
        var sp = svgEl("text", { "class": "sp", x: 10, y: 54 });
        sp.textContent = "m. " + sps.join("; ");
        fitText(sp, 27);
        g.appendChild(sp);
      } else if (!y) {
        // keep box balanced
      }
      if (!y && sps.length) { /* fine */ }
      var kids = kidsOf(p.id || n.id);
      if (kids.length) {
        var tg = svgEl("g", { "class": "toggle", transform: "translate(" + NW + "," + (NH / 2) + ")", "data-toggle": n.id });
        tg.appendChild(svgEl("circle", { r: 9 }));
        var tt = svgEl("text", { y: 5 });
        tt.textContent = expanded[n.id] ? "−" : "+";
        tg.appendChild(tt);
        if (!expanded[n.id]) {
          var cnt = svgEl("text", { x: 14, y: 4, "class": "dt" });
          cnt.textContent = kids.length;
          tg.appendChild(cnt);
        }
        g.appendChild(tg);
      }
      if (n.id === selected) g.setAttribute("class", "tnode selected");
      gNodes.appendChild(g);
      nodeEls[n.id] = g;
    });
    applyTransform();
  }

  function applyTransform() {
    world.setAttribute("transform", "translate(" + view_t.x + "," + view_t.y + ") scale(" + view_t.k + ")");
  }

  function bounds() {
    var maxX = 0, maxY = 0;
    layout.nodes.forEach(function (n) {
      maxX = Math.max(maxX, n.x + NW + 40);
      maxY = Math.max(maxY, n.y + NH);
    });
    return { w: maxX, h: maxY };
  }

  function fitDiagram() {
    var b = bounds();
    var w = diagram.clientWidth, h = diagram.clientHeight;
    var k = Math.min((w - 20) / b.w, (h - 20) / b.h, 1.1);
    var narrow = w < 700;
    if (narrow) k = Math.max(k, 0.62);
    k = Math.max(k, 0.2);
    view_t.k = k;
    if (b.w * k < w - 20) view_t.x = (w - b.w * k) / 2 + 5;
    else view_t.x = 10;
    if (b.h * k < h - 20) view_t.y = (h - b.h * k) / 2;
    else view_t.y = 10;
    applyTransform();
  }

  function homeView() {
    var w = diagram.clientWidth, h = diagram.clientHeight;
    var b = bounds();
    var k = w < 700 ? 0.8 : 1;
    // shrink a little if the open branches do not fit vertically, but stay readable
    if (b.h * k > h - 24) k = Math.max(w < 700 ? 0.62 : 0.7, (h - 24) / b.h);
    view_t.k = k;
    view_t.x = 14;
    // put Michel in view; on a phone the first generation is taller than the frame
    var root = null;
    layout.nodes.forEach(function (n) { if (n.id === ROOT) root = n; });
    if (b.h * k <= h - 28 || w >= 700) view_t.y = 14;
    else view_t.y = h * 0.42 - (root.y + NH / 2) * k;
    applyTransform();
  }

  function centerOn(id, minK) {
    var n = null;
    layout.nodes.forEach(function (m) { if (m.id === id) n = m; });
    if (!n) return;
    var w = diagram.clientWidth, h = diagram.clientHeight;
    if (minK && view_t.k < minK) view_t.k = minK;
    var panel = $("person-panel");
    var offX = 0, offY = 0;
    if (!panel.hidden) {
      if (w > 860) offX = Math.min(panel.offsetWidth, w * 0.4) / 2;
      else offY = Math.min(panel.offsetHeight, h * 0.6) / 2;
    }
    var avail = w - offX * 2;
    var cx = Math.max(avail * 0.62, Math.min(avail / 2 + (COLW * 0.55) * view_t.k, avail - (NW / 2 + 30) * view_t.k));
    if (n.depth === 0) cx = (NW / 2) * view_t.k + 14;
    view_t.x = cx - (n.x + NW / 2) * view_t.k;
    view_t.y = h / 2 - offY - (n.y + NH / 2) * view_t.k;
    applyTransform();
  }

  function zoomAt(factor, cx, cy) {
    var k2 = Math.min(2.5, Math.max(0.15, view_t.k * factor));
    var f = k2 / view_t.k;
    view_t.x = cx - (cx - view_t.x) * f;
    view_t.y = cy - (cy - view_t.y) * f;
    view_t.k = k2;
    applyTransform();
  }

  // pointer handling: drag, pinch, tap
  var pointers = {};
  var dragStart = null;
  var moved = false;
  var pinchStart = null;

  function localPoint(e) {
    var r = diagram.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  diagram.addEventListener("pointerdown", function (e) {
    diagram.setPointerCapture && diagram.setPointerCapture(e.pointerId);
    pointers[e.pointerId] = localPoint(e);
    var ids = Object.keys(pointers);
    if (ids.length === 1) {
      dragStart = { p: localPoint(e), x: view_t.x, y: view_t.y, target: e.target };
      moved = false;
    } else if (ids.length === 2) {
      var a = pointers[ids[0]], b = pointers[ids[1]];
      pinchStart = { d: Math.hypot(a.x - b.x, a.y - b.y), k: view_t.k, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, x: view_t.x, y: view_t.y };
      moved = true;
    }
  });
  diagram.addEventListener("pointermove", function (e) {
    if (!(e.pointerId in pointers)) return;
    pointers[e.pointerId] = localPoint(e);
    var ids = Object.keys(pointers);
    if (ids.length === 2 && pinchStart) {
      var a = pointers[ids[0]], b = pointers[ids[1]];
      var d = Math.hypot(a.x - b.x, a.y - b.y);
      var cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
      var k2 = Math.min(2.5, Math.max(0.15, pinchStart.k * d / pinchStart.d));
      var f = k2 / pinchStart.k;
      view_t.k = k2;
      view_t.x = cx - (pinchStart.cx - pinchStart.x) * f;
      view_t.y = cy - (pinchStart.cy - pinchStart.y) * f;
      applyTransform();
      return;
    }
    if (ids.length === 1 && dragStart) {
      var p = localPoint(e);
      var dx = p.x - dragStart.p.x, dy = p.y - dragStart.p.y;
      if (Math.abs(dx) + Math.abs(dy) > 5) { moved = true; diagram.classList.add("dragging"); }
      if (moved) {
        view_t.x = dragStart.x + dx;
        view_t.y = dragStart.y + dy;
        applyTransform();
      }
    }
  });
  function endPointer(e) {
    if (!(e.pointerId in pointers)) return;
    delete pointers[e.pointerId];
    var ids = Object.keys(pointers);
    if (ids.length < 2) pinchStart = null;
    if (ids.length === 0 && dragStart) {
      diagram.classList.remove("dragging");
      if (!moved && e.type === "pointerup") {
        var t = dragStart.target;
        var tg = t.closest && t.closest("[data-toggle]");
        var nd = t.closest && t.closest(".tnode");
        if (tg) toggleDiagram(tg.getAttribute("data-toggle"));
        else if (nd) selectPerson(nd.getAttribute("data-id"), { center: false });
      }
      dragStart = null;
    }
  }
  diagram.addEventListener("pointerup", endPointer);
  diagram.addEventListener("pointercancel", endPointer);
  diagram.addEventListener("wheel", function (e) {
    e.preventDefault();
    var p = localPoint(e);
    var factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0018));
    zoomAt(factor, p.x, p.y);
  }, { passive: false });

  $("zoom-in").addEventListener("click", function () { zoomAt(1.25, diagram.clientWidth / 2, diagram.clientHeight / 2); });
  $("zoom-out").addEventListener("click", function () { zoomAt(0.8, diagram.clientWidth / 2, diagram.clientHeight / 2); });
  $("zoom-fit").addEventListener("click", fitDiagram);
  $("collapse-all").addEventListener("click", function () {
    defaultExpansion();
    renderDiagram();
    homeView();
  });

  function toggleDiagram(id) {
    if (expanded[id]) {
      delete expanded[id];
    } else {
      expanded[id] = true;
    }
    renderDiagram();
    // keep the toggled node roughly where it was
    centerOn(id);
  }

  // ---------- outline ----------
  var outlineRoot = $("outline-root");
  function outlineItem(id) {
    var p = P[id];
    var li = el("li", { "data-id": id });
    var row = el("div", { "class": "row" });
    var kids = kidsOf(id);
    var tw = el("button", { type: "button", "class": "tw" + (kids.length ? "" : " leaf") });
    if (kids.length) {
      tw.textContent = oExpanded[id] ? "−" : "+";
      tw.setAttribute("aria-expanded", oExpanded[id] ? "true" : "false");
      tw.setAttribute("aria-label", (oExpanded[id] ? "Close" : "Open") + " the children of " + tc(p.n));
      tw.addEventListener("click", function () {
        if (oExpanded[id]) delete oExpanded[id]; else oExpanded[id] = true;
        renderOutline();
      });
    } else {
      tw.setAttribute("aria-hidden", "true");
      tw.tabIndex = -1;
    }
    row.appendChild(tw);
    var btn = el("button", { type: "button", "class": "pn" });
    btn.appendChild(document.createTextNode(tc(p.n)));
    var y = years(p);
    if (p.step) btn.appendChild(el("span", { "class": "yrs" }, "Lisa's child"));
    else if (y) btn.appendChild(el("span", { "class": "yrs" }, y));
    var sps = spouseNames(p);
    if (sps.length) btn.appendChild(el("span", { "class": "spo" }, "m. " + sps.join("; ")));
    btn.addEventListener("click", function () { selectPerson(id, { center: window.innerWidth <= 860 }); });
    row.appendChild(btn);
    if (id === selected) li.classList.add("selected");
    li.appendChild(row);
    if (p.lu && !kids.length) {
      var x = el("div", { "class": "row" });
      x.appendChild(el("span", { "class": "tw leaf", "aria-hidden": "true" }));
      var xs = el("span", { "class": "xref" }, "Children listed under " + tc(P[p.lu].n) + " ");
      xs.appendChild(personButton(p.lu, "go there"));
      x.appendChild(xs);
      li.appendChild(x);
    }
    if (kids.length && oExpanded[id]) {
      var ol = el("ol", { "class": "kids" });
      kids.forEach(function (c) { ol.appendChild(outlineItem(c)); });
      li.appendChild(ol);
    }
    return li;
  }
  function renderOutline() {
    outlineRoot.textContent = "";
    outlineRoot.appendChild(outlineItem(ROOT));
  }
  $("outline-close").addEventListener("click", function () {
    defaultOutlineExpansion();
    renderOutline();
  });

  // ---------- detail panel ----------
  var panel = $("person-panel"), ppBody = $("pp-body");

  function personButton(id, label) {
    var b = el("button", { type: "button", "class": "linklike" }, label || tc(P[id].n));
    b.addEventListener("click", function () { goToPerson(id); });
    return b;
  }
  function addRow(dl, label, content) {
    dl.appendChild(el("dt", null, label));
    var dd = el("dd");
    if (typeof content === "string") dd.textContent = content;
    else dd.appendChild(content);
    dl.appendChild(dd);
  }

  function renderPanel(id) {
    var p = P[id];
    ppBody.textContent = "";
    ppBody.appendChild(el("h2", { id: "pp-name" }, tc(p.n)));
    var gen = "Generation " + p.g;
    if (p.no) gen += " · no. " + p.no + " in the descendant report";
    ppBody.appendChild(el("p", { "class": "pp-gen" }, gen));
    var dl = el("dl");
    var b = joinDatePlace(p.b, p.bp);
    var d = joinDatePlace(p.d, p.dp);
    if (b) addRow(dl, "Born", b);
    if (d) addRow(dl, "Died", d);
    if (p.step) {
      addRow(dl, "Parents", "Lisa, from her previous marriage");
      if (p.p) {
        var shown = el("span");
        shown.appendChild(personButton(p.p));
        shown.appendChild(document.createTextNode(", who married Lisa."));
        addRow(dl, "Shown under", shown);
      }
    } else if (p.p) {
      var par = el("span");
      par.appendChild(personButton(p.p));
      if (p.op) par.appendChild(document.createTextNode(" and " + tc(p.op)));
      addRow(dl, "Parents", par);
    }
    if (p.s && p.s.length) {
      var ul = el("ul");
      p.s.forEach(function (s) {
        var li = el("li");
        var label = tc(s.n);
        if (p.s.length > 1 && s.o) label = "(" + s.o + ") " + label;
        if (s.pid) li.appendChild(personButton(s.pid, label));
        else li.appendChild(document.createTextNode(label));
        var bits = [];
        var m = joinDatePlace(s.m, s.mp);
        if (m) bits.push("married " + m);
        var sb = joinDatePlace(s.b, s.bp);
        if (sb) bits.push("born " + sb);
        var sd = joinDatePlace(s.d, s.dp);
        if (sd) bits.push("died " + sd);
        if (bits.length) li.appendChild(el("span", { "class": "sub" }, " — " + bits.join("; ")));
        ul.appendChild(li);
      });
      addRow(dl, p.s.length > 1 ? "Spouses" : "Spouse", ul);
    }
    var kids = kidsOf(id);
    var own = kids.filter(function (c) { return !P[c].step; });
    var steps = kids.filter(function (c) { return P[c].step; });
    function childList(ids) {
      var kul = el("ul");
      ids.forEach(function (c) {
        var li = el("li");
        li.appendChild(personButton(c));
        var cy = years(P[c]);
        if (cy) li.appendChild(el("span", { "class": "sub" }, " " + cy));
        if (id === "p576" && P[c].op) {
          li.appendChild(el("span", { "class": "sub" }, " · with " + tc(P[c].op)));
        }
        kul.appendChild(li);
      });
      return kul;
    }
    if (own.length) addRow(dl, own.length > 1 ? "Children" : "Child", childList(own));
    if (steps.length) addRow(dl, "Lisa's children from a previous marriage", childList(steps));
    if (p.lu) {
      var sp = el("span");
      sp.appendChild(document.createTextNode("Listed under "));
      sp.appendChild(personButton(p.lu));
      sp.appendChild(document.createTextNode(", who is also a descendant."));
      addRow(dl, "Children", sp);
    }
    if (p.ao && p.ao.length) {
      var ap = el("span");
      p.ao.forEach(function (a, i) {
        if (i) ap.appendChild(document.createTextNode("; "));
        ap.appendChild(personButton(a));
      });
      ap.appendChild(document.createTextNode(" married into the family and is also a descendant; the book lists the children here."));
      addRow(dl, "Also a parent", ap);
    }
    if (p.nt && p.nt.length) {
      addRow(dl, "Notes in the book", p.nt.join("; "));
    }
    if (p.an && p.an.length) {
      addRow(dl, "Note", p.an.join(" "));
    }
    ppBody.appendChild(dl);
    var act = el("p", { "class": "pp-actions" });
    if (p.added) {
      var a = el("a", { href: "chronicle/" + p.u }, "Read Jerry's entry in the chronicle");
      act.appendChild(a);
    } else if (p.u) {
      var a = el("a", { href: "chronicle/" + p.u }, "Read this entry in the chronicle");
      act.appendChild(a);
    }
    if (kids.length) {
      act.appendChild(document.createTextNode(" · "));
      var show = el("button", { type: "button", "class": "linklike" }, "Show the children in the tree");
      show.addEventListener("click", function () {
        if (view === "diagram") {
          expanded[id] = true; renderDiagram(); centerOn(id, 0.8);
        } else {
          oExpanded[id] = true; renderOutline();
          var li = outlineRoot.querySelector('li[data-id="' + id + '"]');
          if (li) li.scrollIntoView({ block: "start" });
        }
      });
      act.appendChild(show);
    }
    ppBody.appendChild(act);
  }

  function scrollOutlineTo(id) {
    var li = outlineRoot.querySelector('li[data-id="' + id + '"]');
    if (!li) return;
    var row = li.querySelector(".row") || li;
    var rect = row.getBoundingClientRect();
    var bottomLimit = window.innerHeight;
    if (!panel.hidden && window.innerWidth <= 860) bottomLimit -= panel.offsetHeight;
    var target = (bottomLimit + 60) / 2;
    window.scrollBy({ top: rect.top + rect.height / 2 - target, behavior: "instant" });
  }

  function selectPerson(id, opts) {
    opts = opts || {};
    selected = id;
    panel.hidden = false;
    syncPanelClass();
    renderPanel(id);
    if (view === "diagram") {
      renderDiagram();
      if (opts.center) centerOn(id, 0.8);
    } else {
      renderOutline();
      if (opts.center) scrollOutlineTo(id);
    }
    if (history.replaceState) history.replaceState(null, "", "#" + id);
  }
  function syncPanelClass() {
    document.body.classList.toggle("panel-open", !panel.hidden);
  }
  function closePanel() {
    panel.hidden = true;
    syncPanelClass();
    selected = null;
    if (view === "diagram") renderDiagram(); else renderOutline();
    if (history.replaceState) history.replaceState(null, "", location.pathname);
  }
  $("pp-close").addEventListener("click", closePanel);
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && !panel.hidden) closePanel();
  });

  function reveal(id) {
    ancestors(id).forEach(function (a) { expanded[a] = true; oExpanded[a] = true; });
  }
  function goToPerson(id) {
    reveal(id);
    selectPerson(id, { center: true });
  }

  // ---------- search ----------
  var q = $("tree-q"), results = $("tree-results");
  var index = Object.keys(P).map(function (id) {
    var p = P[id];
    return { id: id, name: tc(p.n), key: norm(p.n), spouses: (p.s || []).map(function (s) { return norm(s.n); }), spouseNames: spouseNames(p) };
  });
  function norm(s) {
    return (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
  }
  var activeIdx = -1;
  var currentResults = [];

  function search(text) {
    var k = norm(text);
    if (!k) return [];
    var words = k.split(" ");
    var hits = [];
    index.forEach(function (r) {
      var hay = r.key;
      var ok = words.every(function (w) { return hay.indexOf(w) >= 0; });
      var viaSpouse = false;
      if (!ok) {
        ok = r.spouses.some(function (s) { return words.every(function (w) { return s.indexOf(w) >= 0; }); });
        viaSpouse = ok;
      }
      if (ok) {
        var score = (viaSpouse ? 100 : 0) + (r.key.indexOf(k) === 0 ? 0 : 10) + P[r.id].g / 100;
        hits.push({ r: r, score: score, viaSpouse: viaSpouse });
      }
    });
    hits.sort(function (a, b) { return a.score - b.score || a.r.name.localeCompare(b.r.name); });
    return hits;
  }

  function lineageText(id) {
    var anc = ancestors(id).map(function (a) { return tc(P[a].n); });
    if (!anc.length) return "Generation 1";
    var s = "Generation " + P[id].g + " · child of " + anc[anc.length - 1];
    if (anc.length > 2) s += " · " + ordinal(2) + "-generation line of " + anc[1];
    return s;
  }

  function renderResults(hits) {
    results.textContent = "";
    currentResults = hits.slice(0, 40);
    activeIdx = -1;
    if (!hits.length) {
      results.appendChild(el("li", { "class": "r-none" }, "No one by that name."));
    }
    currentResults.forEach(function (h, i) {
      var li = el("li", { role: "option" });
      var b = el("button", { type: "button" });
      var nm = h.r.name;
      if (h.viaSpouse) nm = h.r.name + " (married " + h.r.spouseNames.join("; ") + ")";
      var y = years(P[h.r.id]);
      b.appendChild(el("span", { "class": "r-name" }, nm + (y ? ", " + y : "")));
      b.appendChild(el("span", { "class": "r-detail" }, lineageText(h.r.id)));
      b.addEventListener("click", function () { chooseResult(h.r.id); });
      li.appendChild(b);
      results.appendChild(li);
    });
    if (hits.length > 40) results.appendChild(el("li", { "class": "r-none" }, (hits.length - 40) + " more. Type more of the name to narrow the list."));
    results.hidden = false;
  }
  function chooseResult(id) {
    results.hidden = true;
    q.value = tc(P[id].n);
    foundId = id;
    goToPerson(id);
    q.blur();
  }
  q.addEventListener("input", function () {
    if (!q.value.trim()) { results.hidden = true; return; }
    renderResults(search(q.value));
  });
  q.addEventListener("focus", function () {
    if (q.value.trim()) renderResults(search(q.value));
  });
  q.addEventListener("keydown", function (e) {
    if (results.hidden) return;
    var items = results.querySelectorAll("li[role=option]");
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!items.length) return;
      activeIdx += e.key === "ArrowDown" ? 1 : -1;
      if (activeIdx < 0) activeIdx = items.length - 1;
      if (activeIdx >= items.length) activeIdx = 0;
      items.forEach(function (it, i) { it.classList.toggle("active", i === activeIdx); });
      items[activeIdx].scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter") {
      e.preventDefault();
      var i = activeIdx >= 0 ? activeIdx : 0;
      if (currentResults[i]) chooseResult(currentResults[i].r.id);
    } else if (e.key === "Escape") {
      results.hidden = true;
    }
  });
  document.addEventListener("click", function (e) {
    if (!e.target.closest(".tree-search")) results.hidden = true;
  });

  // ---------- views ----------
  var btnD = $("view-diagram"), btnO = $("view-outline");
  function setView(v, opts) {
    view = v;
    $("diagram").hidden = v !== "diagram";
    $("outline").hidden = v !== "outline";
    btnD.setAttribute("aria-pressed", v === "diagram" ? "true" : "false");
    $("diagram-controls").hidden = v !== "diagram";
    btnO.setAttribute("aria-pressed", v === "outline" ? "true" : "false");
    if (v === "diagram") {
      renderDiagram();
      if (selected) centerOn(selected, 0.85); else homeView();
    } else {
      renderOutline();
      if (selected) {
        scrollOutlineTo(selected);
      }
    }
    try { if (opts && opts.remember) sessionStorage.setItem("richard-tree-view", v); } catch (e) {}
  }
  btnD.addEventListener("click", function () {
    setView("diagram", { remember: true });
    if (window.innerWidth < 700) {
      var top = $("tree-stage").getBoundingClientRect().top + window.scrollY - 8;
      window.scrollTo({ top: top, behavior: "instant" });
    }
  });
  btnO.addEventListener("click", function () { setView("outline", { remember: true }); });

  window.addEventListener("resize", function () {
    if (view === "diagram") { if (selected) centerOn(selected); else homeView(); }
  });

  window.addEventListener("hashchange", function () {
    var h = (location.hash || "").slice(1);
    if (h && P[h] && h !== selected) goToPerson(h);
  });

  // ---------- start ----------
  defaultExpansion();
  defaultOutlineExpansion();
  var startView = window.innerWidth < 700 ? "outline" : "diagram";
  try {
    var saved = sessionStorage.getItem("richard-tree-view");
    if (saved === "diagram" || saved === "outline") startView = saved;
  } catch (e) {}
  var hash = (location.hash || "").slice(1);
  if (hash && P[hash]) {
    reveal(hash);
    selected = hash;
  }
  setView(startView);
  if (selected) {
    panel.hidden = false;
    syncPanelClass();
    renderPanel(selected);
    if (view === "diagram") { renderDiagram(); centerOn(selected, 0.8); }
    else {
      renderOutline();
      var li0 = outlineRoot.querySelector('li[data-id="' + selected + '"]');
      scrollOutlineTo(selected);
    }
  }
})();
