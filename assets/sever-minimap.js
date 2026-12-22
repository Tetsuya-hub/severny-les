/* HUD minimap: draws the stage route (or a local window in Endless Rally) and the car. */
(function () {
  "use strict";

  var ID = "sevMinimap";
  var TAU = Math.PI * 2;
  var finiteCache = { key: "", pts: null, minX: 0, maxX: 0, len: 0 };

  var CSS = [
    "#" + ID + "{position:absolute;right:var(--track-pad,clamp(18px,3.55vw,84px));top:50%;transform:translateY(-50%);width:clamp(104px,min(24vw,29dvh),152px);aspect-ratio:1;border-radius:19px;overflow:hidden;pointer-events:none;z-index:3;background:radial-gradient(125% 105% at 50% 0%,#182330d9 0%,#0a1018cc 56%,#070b10db 100%);border:1px solid #ffffff24;box-shadow:0 14px 34px #00000099,inset 0 1px 0 #ffffff14;backdrop-filter:blur(9px) saturate(1.1);-webkit-backdrop-filter:blur(9px) saturate(1.1)}",
    "#" + ID + ":after{content:\"\";position:absolute;inset:0;border-radius:inherit;box-shadow:inset 0 0 0 1px #ffffff0d,inset 0 -22px 28px #00000052;pointer-events:none}",
    "#" + ID + " canvas{position:absolute;inset:0;width:100%;height:100%;display:block}",
    ".handheld .north.drive #" + ID + "{right:var(--edgeR);top:calc(50% + 2px)}",
    "@media(max-width:560px){#" + ID + "{border-radius:16px}}"
  ].join("\n");

  function injectCSS() {
    if (document.getElementById(ID + "Css")) return;
    var st = document.createElement("style");
    st.id = ID + "Css";
    st.textContent = CSS;
    (document.head || document.documentElement).appendChild(st);
  }

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function xAt(route, m) { return route.xAt(route.station(m)); }

  function getFinite(route, track) {
    var key = (track || "forest") + "|" + route.length;
    if (finiteCache.key === key) return finiteCache;
    var len = route.length;
    var step = Math.max(4, len / 420);
    var pts = [];
    var minX = Infinity, maxX = -Infinity;
    for (var m = 0; m < len; m += step) {
      var x = xAt(route, m);
      pts.push({ m: m, x: x });
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
    }
    var ex = xAt(route, len);
    pts.push({ m: len, x: ex });
    if (ex < minX) minX = ex;
    if (ex > maxX) maxX = ex;
    finiteCache = { key: key, pts: pts, minX: minX, maxX: maxX, len: len };
    return finiteCache;
  }

  function stroke(ctx, pts, color, width) {
    if (!pts || pts.length < 2) return;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.stroke();
  }

  function drawStart(ctx, x, y) {
    ctx.beginPath();
    ctx.arc(x, y, 4.1, 0, TAU);
    ctx.fillStyle = "rgba(6,11,18,.85)";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, 2.6, 0, TAU);
    ctx.fillStyle = "#ffb574";
    ctx.fill();
  }

  function drawFlag(ctx, x, y) {
    var s = 3.1;
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = "rgba(6,11,18,.85)";
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(0, 1);
    ctx.lineTo(0, -9);
    ctx.stroke();
    ctx.strokeStyle = "#eef4fa";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, 1);
    ctx.lineTo(0, -9);
    ctx.stroke();
    ctx.fillStyle = "#eef4fa";
    ctx.fillRect(0, -9, s, s);
    ctx.fillRect(s * 2, -9 + s, s, s);
    ctx.fillStyle = "#0b1119";
    ctx.fillRect(s, -9, s, s);
    ctx.fillRect(0, -9 + s, s, s);
    ctx.strokeStyle = "rgba(6,11,18,.78)";
    ctx.lineWidth = 0.9;
    ctx.strokeRect(0, -9, s * 2, s * 2);
    ctx.restore();
  }

  function drawPlayer(ctx, x, y, angle) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.arc(0, 0, 9.2, 0, TAU);
    ctx.fillStyle = "rgba(255,181,116,.16)";
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, -7.7);
    ctx.lineTo(5.4, 6.2);
    ctx.lineTo(0, 3.7);
    ctx.lineTo(-5.4, 6.2);
    ctx.closePath();
    ctx.fillStyle = "#ffb574";
    ctx.strokeStyle = "rgba(8,13,20,.92)";
    ctx.lineWidth = 1.5;
    ctx.lineJoin = "round";
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawFinite(ctx, size, st, route) {
    var pad = Math.max(12, size * 0.105);
    var left = pad, right = size - pad, top = pad, bottom = size - pad;
    var boxW = right - left, boxH = bottom - top;
    var cache = getFinite(route, st.track);
    var len = cache.len;
    var span = cache.maxX - cache.minX;
    var useX = span > 4;
    var fx = useX ? boxW / span : 0;
    var fy = boxH / len;
    var midX = (left + right) / 2;
    function P(m, x) {
      return [useX ? left + (x - cache.minX) * fx : midX, bottom - m * fy];
    }

    var dist = clamp(Number(st.dist) || 0, 0, len);
    var proj = [];
    for (var i = 0; i < cache.pts.length; i++) proj.push(P(cache.pts[i].m, cache.pts[i].x));

    stroke(ctx, proj, "rgba(5,9,15,.58)", 5.4);
    stroke(ctx, proj, "rgba(228,237,247,.28)", 2.1);

    if (dist < len) {
      var ahead = [P(dist, xAt(route, dist))];
      for (var j = 0; j < cache.pts.length; j++) {
        if (cache.pts[j].m > dist + 0.5) ahead.push(proj[j]);
      }
      stroke(ctx, ahead, "rgba(232,241,250,.78)", 2.2);

      var turns = route.turns || [], speeds = route.speeds || [];
      for (var k = 0; k < turns.length; k++) {
        var t = turns[k];
        if (t.end <= dist) continue;
        var a = Math.max(dist, t.start), b = Math.min(len, t.end);
        if (b - a < 1) continue;
        var grade = t.tight ? 2 : (speeds[k] <= 72 ? 1 : 0);
        if (!grade) continue;
        var seg = [];
        var steps = Math.max(2, Math.ceil((b - a) / 5));
        for (var s = 0; s <= steps; s++) {
          var m = Math.min(len, a + (b - a) * s / steps);
          seg.push(P(m, xAt(route, m)));
        }
        stroke(ctx, seg, grade === 2 ? "rgba(255,137,116,.98)" : "rgba(242,189,132,.92)", grade === 2 ? 2.5 : 2.25);
      }
    }

    var sp = proj[0];
    drawStart(ctx, sp[0], sp[1]);
    var fp = proj[proj.length - 1];
    drawFlag(ctx, fp[0], fp[1]);

    var dm = Math.min(2.5, len / 2);
    var xa = xAt(route, Math.max(0, dist - dm));
    var xb = xAt(route, Math.min(len, dist + dm));
    var pp = P(dist, xAt(route, dist));
    var angle = Math.atan2((xb - xa) * fx, (Math.min(len, dist + dm) - Math.max(0, dist - dm)) * fy);
    drawPlayer(ctx, pp[0], pp[1], angle);
  }

  function drawEndless(ctx, size, st, route) {
    var pad = Math.max(12, size * 0.105);
    var left = pad, right = size - pad, top = pad, bottom = size - pad;
    var boxW = right - left, boxH = bottom - top;
    var behind = 110, ahead = 310, windowM = behind + ahead;
    var dist = Math.max(0, Number(st.dist) || 0);
    var sy = boxH / windowM;
    var anchorX = (left + right) / 2;
    var anchorY = bottom - Math.min(dist, behind) * sy;
    var carX = xAt(route, dist);

    var from = Math.max(0, dist - behind), to = dist + ahead;
    var count = 64;
    var samples = [], lo = Infinity, hi = -Infinity;
    for (var i = 0; i <= count; i++) {
      var m = from + (to - from) * i / count;
      var x = xAt(route, m);
      samples.push([m, x]);
      if (x < lo) lo = x;
      if (x > hi) hi = x;
    }
    var maxOff = Math.max(carX - lo, hi - carX);
    var sx = sy * 3.4;
    if (maxOff * sx > boxW * 0.82) sx = boxW * 0.82 / Math.max(1, maxOff);
    function P(m, x) {
      return [anchorX + (x - carX) * sx, anchorY - (m - dist) * sy];
    }

    var proj = [];
    for (var j = 0; j < samples.length; j++) proj.push(P(samples[j][0], samples[j][1]));

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, size, size);
    ctx.clip();

    stroke(ctx, proj, "rgba(5,9,15,.52)", 5.4);
    stroke(ctx, proj, "rgba(228,237,247,.24)", 2.1);

    var aheadPts = [P(dist, carX)];
    for (var k = 0; k < samples.length; k++) {
      if (samples[k][0] > dist + 1) aheadPts.push(proj[k]);
    }
    if (aheadPts.length > 1) stroke(ctx, aheadPts, "rgba(232,241,250,.82)", 2.2);

    if (dist <= behind) {
      var sp = P(0, xAt(route, 0));
      drawStart(ctx, sp[0], sp[1]);
    }

    var dm = 3;
    var xa = xAt(route, Math.max(0, dist - dm));
    var xb = xAt(route, dist + dm);
    var angle = Math.atan2((xb - xa) * sx, 2 * dm * sy);
    drawPlayer(ctx, anchorX, anchorY, angle);

    ctx.restore();
  }

  function boot() {
    var hud = document.getElementById("hud");
    if (!hud || document.getElementById(ID)) return;
    injectCSS();

    var wrap = document.createElement("div");
    wrap.id = ID;
    wrap.setAttribute("role", "img");
    wrap.setAttribute("aria-label", "Карта трассы");
    var canvas = document.createElement("canvas");
    wrap.appendChild(canvas);
    hud.appendChild(wrap);

    var ctx = canvas.getContext("2d");
    if (!ctx) return;
    var last = 0, dpr = 1;

    function frame(now) {
      requestAnimationFrame(frame);
      if (now - last < 30) return;
      last = now;
      var host = document.getElementById("hud");
      if (!host) return;
      if (wrap.parentNode !== host) host.appendChild(wrap);
      var drive = window.SeverDrive;
      if (!drive || !drive.state || !drive.route) return;
      var st;
      try { st = drive.state(); } catch (e) { return; }
      if (!st || st.mode !== "run") { wrap.style.display = "none"; return; }
      wrap.style.display = "";
      var rect = wrap.getBoundingClientRect();
      if (rect.width < 24 || rect.height < 24) return;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      var w = Math.round(rect.width * dpr), h = Math.round(rect.height * dpr);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      var size = rect.width;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);
      var route;
      try { route = drive.route(); } catch (e) { return; }
      if (!route) return;
      if (route.endless) drawEndless(ctx, size, st, route);
      else drawFinite(ctx, size, st, route);
    }
    requestAnimationFrame(frame);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot, { once: true });
  else boot();
})();
