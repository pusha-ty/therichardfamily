(function () {
  const canvas = document.getElementById("voyage");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const labels = Array.from(document.querySelectorAll(".place-label"));
  const legend = document.getElementById("place-legend");
  const params = new URLSearchParams(location.search);
  const forced = params.get("frame");

  const W = 1280;
  const H = 720;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const ink = "#1d1c1b";
  const paper = "#f3eadc";
  const DURATION = 18000;
  let start = null;
  let skipped = false;
  let raf = 0;
  let ready = false;
  const art = { crossing: null, ship: null, continent: null };

  const frames = { start: 0.04, crossing: 0.3, arrival: 0.5, fade: 0.61, spread: 1 };

  // Ship path, in plate pixels. France is on the right; Acadia is on the left.
  const depart = { x: 848, y: 608 };
  const arrive = { x: 338, y: 608 };

  const places = [
    { name: "Port-Royal", x: 1006, y: 292, at: 0.68, side: "right" },
    { name: "Québec", x: 908, y: 268, at: 0.76, side: "left", bend: { x: 962, y: 252 } },
    { name: "New England", x: 908, y: 348, at: 0.82, side: "below", bend: { x: 968, y: 328 } },
    { name: "Louisiana", x: 748, y: 486, at: 0.9, side: "left", bend: { x: 868, y: 392 } },
    { name: "North Dakota", x: 600, y: 248, at: 0.965, side: "right", bend: { x: 812, y: 228 } }
  ];

  const coasts = [
    { name: "France", x: 1048, y: 168 },
    { name: "Acadia", x: 168, y: 176 }
  ];

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function ease(t) {
    t = clamp(t, 0, 1);
    return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  }

  function sailAmount(progress) {
    if (progress <= 0.1) return 0;
    if (progress >= 0.46) return 1;
    return ease((progress - 0.1) / 0.36);
  }

  function shipPose(progress) {
    const sail = sailAmount(progress);
    const x = depart.x + (arrive.x - depart.x) * sail;
    const arc = Math.sin(sail * Math.PI) * 26;
    const bob = Math.sin(sail * Math.PI * 8) * 2.4;
    return { x: x, y: depart.y + (arrive.y - depart.y) * sail - arc + bob, sail: sail };
  }

  function drawShip(pose) {
    if (!art.ship) return;
    const sw = 150;
    const sh = sw * (art.ship.height / art.ship.width);
    ctx.drawImage(art.ship, pose.x - sw / 2, pose.y - sh * 0.8, sw, sh);
  }

  function drawCrossing(progress) {
    if (!art.crossing) return;
    ctx.drawImage(art.crossing, 0, 0, W, H);
    drawShip(shipPose(progress));
  }

  function drawContinent(alpha) {
    if (!art.continent || alpha <= 0) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.drawImage(art.continent, 0, 0, W, H);
    ctx.restore();
  }

  function pointOnCurve(from, bend, to, t) {
    const u = 1 - t;
    return {
      x: u * u * from.x + 2 * u * t * bend.x + t * t * to.x,
      y: u * u * from.y + 2 * u * t * bend.y + t * t * to.y
    };
  }

  function drawRoutes(progress, alpha) {
    if (alpha <= 0) return;
    const origin = places[0];
    places.slice(1).forEach((place, index) => {
      const previous = index === 0 ? places[0].at : places[index].at;
      const startAt = previous + 0.01;
      if (progress < startAt) return;
      const grown = Math.min(1, (progress - startAt) / (place.at - startAt));
      if (grown <= 0) return;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.15;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      const steps = 28;
      const last = Math.max(1, Math.round(steps * grown));
      for (let i = 0; i <= last; i++) {
        const point = pointOnCurve(origin, place.bend, place, (i / steps) * grown);
        if (i === 0) ctx.moveTo(point.x, point.y);
        else ctx.lineTo(point.x, point.y);
      }
      ctx.stroke();
      ctx.restore();
    });
  }

  function drawPlaces(progress, alpha) {
    if (alpha <= 0) return;
    places.forEach((place) => {
      if (progress < place.at) return;
      const local = Math.min(1, (progress - place.at) / 0.035);
      ctx.save();
      ctx.globalAlpha = alpha * local;
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.arc(place.x, place.y, 3.4, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2 + 0.35;
        const dist = 9 + local * (7 + (i % 3) * 2.2);
        ctx.beginPath();
        ctx.arc(place.x + Math.cos(ang) * dist, place.y + Math.sin(ang) * dist * 0.62, 1.15, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    });
  }

  function setCoastLabels(progress, on) {
    coasts.forEach((coast) => {
      const el = labels.find((node) => node.getAttribute("data-place") === coast.name);
      if (!el) return;
      el.classList.toggle("show", on);
      // "Acadia" fades in once the ship reaches the far shore (progress 0.46).
      const opacity = coast.name === "Acadia" ? clamp((progress - 0.46) / 0.04, 0, 1) : 1;
      el.style.opacity = String(on ? opacity : 0);
      el.style.left = (coast.x / W) * 100 + "%";
      el.style.top = (coast.y / H) * 100 + "%";
    });
  }

  function setPlaceLabels(progress, visible) {
    const shown = [];
    places.forEach((place) => {
      const fade = visible ? Math.min(1, Math.max(0, (progress - place.at) / 0.02)) : 0;
      const el = labels.find((node) => node.getAttribute("data-place") === place.name);
      if (el) {
        el.classList.toggle("left", place.side === "left");
        el.classList.toggle("below", place.side === "below");
        el.style.left = (place.x / W) * 100 + "%";
        el.style.top = (place.y / H) * 100 + "%";
        el.style.opacity = String(fade);
      }
      if (fade > 0) shown.push(place.name);
    });
    if (legend) legend.textContent = shown.length ? shown.join(" · ") : "";
  }

  function scene(progress) {
    if (!ready) return;
    ctx.clearRect(0, 0, W, H);

    // Hold the arrival, then cross-fade to the map. Neither plate is scaled.
    const fade = progress < 0.56 ? 0 : Math.min(1, (progress - 0.56) / 0.1);
    const fadeEase = ease(fade);

    ctx.fillStyle = fade > 0 ? "#f2e7d3" : "#e6d7bc";
    ctx.fillRect(0, 0, W, H);

    if (fade < 1) {
      ctx.save();
      ctx.globalAlpha = 1 - fadeEase;
      drawCrossing(Math.min(progress, 0.54));
      ctx.restore();
    }

    if (fade > 0) drawContinent(fadeEase);

    if (fade >= 1) {
      drawRoutes(progress, 1);
      drawPlaces(progress, 1);
    }

    setCoastLabels(progress, fade === 0);
    setPlaceLabels(progress, fade >= 1);
  }

  function finish() {
    skipped = true;
    cancelAnimationFrame(raf);
    scene(1);

  }

  function frame(now) {
    if (skipped) return;
    if (!start) start = now;
    const progress = Math.min(1, (now - start) / DURATION);
    scene(progress);
    if (progress < 1) raf = requestAnimationFrame(frame);
    else finish();
  }

  function play() {
    skipped = false;
    start = null;
    cancelAnimationFrame(raf);
    const status = document.getElementById("voyage-status");
    if (status) status.textContent = "";
    if (!ready) return;
    raf = requestAnimationFrame(frame);
  }

  function load(src, attempt) {
    attempt = attempt || 0;
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => {
        if (attempt < 2) {
          setTimeout(() => load(src, attempt + 1).then(resolve, reject), 600);
        } else {
          reject(new Error(src));
        }
      };
      img.src = attempt ? src + "?retry=" + attempt : src;
    });
  }

  Promise.all([
    load("art/crossing.jpg"),
    load("art/ship.png"),
    load("art/continent.jpg")
  ]).then(([crossing, ship, continent]) => {
    art.crossing = crossing;
    art.ship = ship;
    art.continent = continent;
    ready = true;
    if (forced && frames[forced] != null) scene(frames[forced]);
    else play();
  }).catch(() => {
    const status = document.getElementById("voyage-status");
    if (status) status.textContent = "The drawing could not be loaded.";
  });
})();
