/*
  Mod by niwori
  Based on Minus 34 by mamon.xx
  Автор мода: niwori. На базе Minus 34 (mamon.xx) и идей комьюнити.
  Порт в формат Sever Mods (внешний мод, подключается в окне «Моды»):
  иней и запотевание стёкол, обдув (B / Shift+B) и ручные дворники
  OFF/1X/INT/LOW/HIGH (E).
  Условия использования: оставляйте кредит «Mod by niwori» в описании и
  шапке файлов; нельзя убирать кредит, выдавать код за свой или перепродавать.
*/
SeverMods.define({
  id: "niwori-frost-wipers",
  name: "Иней, обдув и дворники",
  author: "niwori",
  version: "2.1",
  description: "Mod by niwori. Based on Minus 34 by mamon.xx. Иней и запотевание стёкол, обдув (B) и ручные дворники OFF/1X/INT/LOW/HIGH (E)."
}, function (api) {
  "use strict";

  var STROKE = api.wipers.strokeTime;
  var layer = api.ui.root();
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };

  // ── Шейдер: иней, очистка щётки, конденсат лобового и боковых стёкол ──
  api.fx.chunk("decl", [
    "uniform vec4 m34Frost;",
    "float m34Clean = 0.;"
  ].join("\n"));

  api.fx.chunk("blade", [
    "if(m34Frost.w>.5){",
    "  float m34Touched=0.;",
    "  if(cycle>=outward){ m34Touched=1.; }",
    "  else if(m34Frost.z>.5){ m34Touched=1.; }",
    "  float m34ContactAge=max(0.,age);",
    "  float m34Recovery=exp(-m34ContactAge*.093);",
    "  float m34BladeClean=mask*m34Touched*m34Recovery;",
    "  m34Clean=max(m34Clean,m34BladeClean);",
    "}"
  ].join("\n"));

  api.fx.chunk("windshield", [
    "if(m34Frost.w>.5 && m34Frost.x>.0001){",
    "  float m34Fog=m34Frost.x;",
    "  float m34Heat=m34Frost.y;",
    "  vec2 m34P=glass;",
    "  float m34Large=valueNoise(m34P*8.7+vec2(3.4,9.2));",
    "  float m34Middle=valueNoise(m34P*34.7+vec2(7.8,1.3));",
    "  float m34Small=valueNoise(m34P*118.);",
    "  float m34Fine=valueNoise(m34P*287.);",
    "  float m34Cloud=.43*m34Large+.31*m34Middle+.18*m34Small+.08*m34Fine;",
    "  float m34Top=smoothstep(.185,.485,m34P.y+.068*(m34Large-.5));",
    "  float m34Bottom=1.-smoothstep(-.028,.132,m34P.y);",
    "  float m34Left=1.-smoothstep(-.465,-.176,m34P.x);",
    "  float m34Right=smoothstep(.708,1.124,m34P.x);",
    "  float m34Edge=max(max(m34Left,m34Right),max(m34Top,m34Bottom*.78));",
    "  float m34Centre=.26+.74*m34Edge;",
    "  float m34Crystal=pow(m34Small,2.65)*pow(m34Fine,1.38);",
    "  float m34Density=m34Fog*(m34Centre*(.70+.88*m34Cloud)+.24*m34Crystal);",
    "  m34Density*=1.-clamp(m34Clean,0.,1.)*.94;",
    "  float m34VentW=.145+.125*m34Heat;",
    "  float m34VentH=.116+.285*m34Heat;",
    "  vec2 m34VentSize=vec2(m34VentW,m34VentH);",
    "  vec2 m34A=(m34P-vec2(-.094,.012))/m34VentSize;",
    "  vec2 m34B=(m34P-vec2(.312,.008))/(m34VentSize*vec2(1.24,1.02));",
    "  vec2 m34C=(m34P-vec2(.735,.012))/m34VentSize;",
    "  float m34AirA=exp(-dot(m34A,m34A)*.88);",
    "  float m34AirB=exp(-dot(m34B,m34B)*.84);",
    "  float m34AirC=exp(-dot(m34C,m34C)*.91);",
    "  float m34Air=clamp(m34AirA+m34AirB+m34AirC,0.,1.);",
    "  m34Density*=1.-m34Air*m34Heat*.98;",
    "  m34Density=clamp(m34Density,0.,.85);",
    "  float m34Luma=dot(outside,vec3(.24,.65,.11));",
    "  vec3 m34ColdTint=vec3(.78,.89,1.);",
    "  vec3 m34Mist=mix(softened,vec3(m34Luma)*m34ColdTint,.52);",
    "  m34Mist+=m34ColdTint*(.045+.061*m34Cloud+.042*m34Crystal);",
    "  outside=mix(outside,m34Mist,m34Density);",
    "  outside+=m34ColdTint*m34Crystal*m34Density*.125;",
    "}"
  ].join("\n"));

  api.fx.chunk("side", [
    "if(!windshield && peek<.5 && m34Frost.w>.5 && m34Frost.x>.0001){",
    "  float m34SideFog=clamp(m34Frost.x,0.,1.);",
    "  float m34SideHeat=clamp(m34Frost.y,0.,1.);",
    "  float m34SideSign=dir.x<0.?0.:1.;",
    "  vec2 m34SideP=glass;",
    "  vec2 m34SideSeed=vec2(12.73+m34SideSign*27.81,6.84+m34SideSign*13.57);",
    "  vec2 m34SideQ=m34SideP+m34SideSeed;",
    "  float m34SideLarge=valueNoise(m34SideQ*6.4);",
    "  float m34SideMiddle=valueNoise(m34SideQ*21.7);",
    "  float m34SideFine=valueNoise(m34SideQ*83.5);",
    "  float m34SideMicro=valueNoise(m34SideQ*245.);",
    "  float m34SideCloud=.46*m34SideLarge+.31*m34SideMiddle+.16*m34SideFine+.07*m34SideMicro;",
    "  float m34SideWarp=(m34SideLarge-.5)*.051+(m34SideMiddle-.5)*.024;",
    "  float m34SideTop=smoothstep(.205,.455,m34SideP.y+m34SideWarp);",
    "  float m34SideBottom=1.-smoothstep(-.035,.128,m34SideP.y+m34SideWarp);",
    "  float m34SideRear=1.-smoothstep(-.095,.163,m34SideP.x+m34SideWarp);",
    "  float m34SideFront=smoothstep(.735,1.065,m34SideP.x+m34SideWarp);",
    "  float m34SideEdge=max(max(m34SideTop,m34SideBottom*.86),max(m34SideRear*.78,m34SideFront*.91));",
    "  float m34SideIce=pow(max(0.,m34SideFine),3.15)*pow(max(0.,m34SideMicro),1.75);",
    "  float m34SideGrain=m34SideIce*(.14+.86*m34SideEdge);",
    "  float m34SideBase=.32+.68*m34SideEdge;",
    "  float m34SideDensity=m34SideFog*(m34SideBase*(.53+.82*m34SideCloud)+.17*m34SideGrain);",
    "  vec2 m34SideVentPos=vec2(.79,.025);",
    "  vec2 m34SideVentRadius=vec2(.175+.37*m34SideHeat,.105+.29*m34SideHeat);",
    "  vec2 m34SideVentDelta=(m34SideP-m34SideVentPos)/m34SideVentRadius;",
    "  float m34SideAir=exp(-dot(m34SideVentDelta,m34SideVentDelta)*.86);",
    "  m34SideDensity*=1.-m34SideAir*m34SideHeat*.77;",
    "  m34SideDensity*=1.-m34SideHeat*.53;",
    "  m34SideDensity=clamp(m34SideDensity,0.,.72);",
    "  vec2 m34SideDistort=vec2(m34SideMiddle-.5,m34SideFine-.5);",
    "  vec2 m34SideOffset=m34SideDistort*(.0022+.0056*m34SideDensity);",
    "  vec2 m34SideUV1=clamp(uv+m34SideOffset,vec2(.002),vec2(.998));",
    "  vec2 m34SideUV2=clamp(uv-m34SideOffset,vec2(.002),vec2(.998));",
    "  vec3 m34SideSoftA=sceneRead(tex,m34SideUV1).rgb;",
    "  vec3 m34SideSoftB=sceneRead(tex,m34SideUV2).rgb;",
    "  vec3 m34SideSoft=(m34SideSoftA+m34SideSoftB+outside*2.)*.25;",
    "  float m34SideLuma=dot(m34SideSoft,vec3(.24,.65,.11));",
    "  vec3 m34SideTint=vec3(.79,.90,1.);",
    "  vec3 m34SideMist=mix(m34SideSoft,vec3(m34SideLuma)*m34SideTint,.56);",
    "  m34SideMist+=m34SideTint*(.039+.063*m34SideCloud+.03*m34SideEdge+.049*m34SideGrain);",
    "  float m34SideLight=min(.24,m34SideLuma*.21);",
    "  m34SideMist+=m34SideTint*m34SideLight*(.43+.57*m34SideCloud);",
    "  outside=mix(outside,m34SideMist,m34SideDensity);",
    "  outside+=m34SideTint*m34SideGrain*m34SideDensity*.086;",
    "}"
  ].join("\n"));

  api.fx.uniform("m34Frost", function (T) { return new T.Vector4(0, 0, 0, 0); });

  // ── Обдув: состояние, индикатор, звук печки ──
  var modes = ["OFF", "LOW", "MID", "HIGH"];
  var powers = [0, 0.28, 0.58, 1];
  var frost = { enabled: true, heater: 0, heat: 0, fog: 0.32, lastTime: null };

  function isHome() {
    return !!(document.body && document.body.classList.contains("home"));
  }
  function raceActive() {
    return api.mode() === "run" && !document.hidden && !isHome();
  }

  var indicator = document.createElement("div");
  indicator.setAttribute("aria-hidden", "true");
  Object.assign(indicator.style, {
    position: "absolute",
    left: "calc(5.75vw + 96px)",
    bottom: "1.9%",
    width: "85px",
    height: "34px",
    boxSizing: "border-box",
    display: "none",
    alignItems: "center",
    justifyContent: "center",
    gap: "10px",
    borderRadius: "5px",
    border: "1px solid rgba(255,132,20,0.22)",
    background: "linear-gradient(180deg,rgba(23,13,6,0.78),rgba(8,5,3,0.78))",
    color: "#ff922c",
    fontFamily: "Consolas, monospace",
    fontSize: "11px",
    fontWeight: "bold",
    letterSpacing: "1px",
    pointerEvents: "none",
    userSelect: "none",
    transition: "opacity 300ms ease, box-shadow 300ms ease"
  });
  var indIcon = document.createElement("div");
  indIcon.innerHTML =
    '<svg width="24" height="22" viewBox="0 0 28 24" fill="none" xmlns="http://www.w3.org/2000/svg">' +
    '<path d="M3 19 L5 6 Q14 3 23 6 L25 19 Z" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>' +
    '<path d="M9 17 C6 14 12 12 9 8" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>' +
    '<path d="M14 17 C11 14 17 12 14 8" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>' +
    '<path d="M19 17 C16 14 22 12 19 8" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>' +
    '<path d="M7 10 L9 7 L11 10" stroke="currentColor" stroke-width="1"/>' +
    '<path d="M12 10 L14 7 L16 10" stroke="currentColor" stroke-width="1"/>' +
    '<path d="M17 10 L19 7 L21 10" stroke="currentColor" stroke-width="1"/>' +
    "</svg>";
  var indRight = document.createElement("div");
  Object.assign(indRight.style, { display: "flex", flexDirection: "column", alignItems: "center", gap: "4px" });
  var indLabel = document.createElement("div");
  indLabel.textContent = "OFF";
  var indBars = document.createElement("div");
  Object.assign(indBars.style, { display: "flex", gap: "3px" });
  var indSegs = [];
  for (var si = 0; si < 3; si++) {
    var seg = document.createElement("div");
    Object.assign(seg.style, {
      width: "8px", height: "3px", borderRadius: "1px",
      background: "rgba(255,135,25,0.16)", transition: "all 250ms ease"
    });
    indSegs.push(seg);
    indBars.appendChild(seg);
  }
  indRight.appendChild(indLabel);
  indRight.appendChild(indBars);
  indicator.appendChild(indIcon);
  indicator.appendChild(indRight);
  layer.appendChild(indicator);

  function updateIndicator() {
    indLabel.textContent = modes[frost.heater];
    var active = frost.heater > 0;
    indicator.style.opacity = active ? "0.95" : "0.55";
    indicator.style.color = active ? "#ff9a31" : "#bd651d";
    indicator.style.boxShadow = active ? "0 0 12px rgba(255,125,20,0.12)" : "none";
    indIcon.style.filter = active ? "drop-shadow(0 0 3px rgba(255,136,20,0.50))" : "none";
    indLabel.style.textShadow = active ? "0 0 5px rgba(255,125,20,0.48)" : "none";
    for (var i = 0; i < indSegs.length; i++) {
      var lit = i < frost.heater;
      indSegs[i].style.background = lit ? "#ff932d" : "rgba(255,135,25,0.16)";
      indSegs[i].style.boxShadow = lit ? "0 0 5px rgba(255,133,23,0.65)" : "none";
    }
  }
  updateIndicator();

  function setIndicatorVisible(on) {
    var d = on ? "flex" : "none";
    if (indicator.style.display !== d) indicator.style.display = d;
  }

  var audioContext = null;
  var fanSource = null;
  var fanGain = null;
  var fanFilter = null;
  var fanTimer = null;
  var fanPower = -1;

  function stopFanNow() {
    if (fanTimer !== null) {
      clearTimeout(fanTimer);
      fanTimer = null;
    }
    if (fanSource) {
      try { fanSource.stop(); fanSource.disconnect(); } catch (err) {}
      fanSource = null;
    }
    if (fanFilter) {
      try { fanFilter.disconnect(); } catch (err) {}
      fanFilter = null;
    }
    if (fanGain) {
      try { fanGain.disconnect(); } catch (err) {}
      fanGain = null;
    }
  }
  function createFan() {
    try {
      var AudioClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioClass) return;
      if (!audioContext) audioContext = new AudioClass();
      if (audioContext.state === "suspended") audioContext.resume().catch(function () {});
      if (fanSource) return;
      var sampleRate = audioContext.sampleRate;
      var buffer = audioContext.createBuffer(1, sampleRate * 4, sampleRate);
      var data = buffer.getChannelData(0);
      var previous = 0;
      for (var i = 0; i < data.length; i++) {
        var white = Math.random() * 2 - 1;
        previous = previous * 0.91 + white * 0.09;
        data[i] = previous * 2.4;
      }
      fanSource = audioContext.createBufferSource();
      fanSource.buffer = buffer;
      fanSource.loop = true;
      fanFilter = audioContext.createBiquadFilter();
      fanFilter.type = "lowpass";
      fanFilter.frequency.value = 450;
      fanFilter.Q.value = 0.5;
      var highPass = audioContext.createBiquadFilter();
      highPass.type = "highpass";
      highPass.frequency.value = 65;
      highPass.Q.value = 0.5;
      fanGain = audioContext.createGain();
      fanGain.gain.value = 0;
      fanSource.connect(highPass);
      highPass.connect(fanFilter);
      fanFilter.connect(fanGain);
      fanGain.connect(audioContext.destination);
      fanSource.start();
    } catch (err) {
      stopFanNow();
    }
  }
  function updateFan(racing) {
    if (!racing) {
      stopFanNow();
      fanPower = -1;
      return;
    }
    if (!frost.enabled || frost.heater === 0) {
      if (!audioContext || !fanGain) {
        fanPower = -1;
        return;
      }
      try {
        var tOff = audioContext.currentTime;
        fanGain.gain.cancelScheduledValues(tOff);
        fanGain.gain.setTargetAtTime(0, tOff, 0.17);
      } catch (err) {}
      if (fanTimer !== null) clearTimeout(fanTimer);
      fanTimer = setTimeout(function () { stopFanNow(); fanPower = -1; }, 1100);
      fanPower = -1;
      return;
    }
    if (fanTimer !== null) {
      clearTimeout(fanTimer);
      fanTimer = null;
    }
    createFan();
    if (!audioContext || !fanGain) return;
    var power = powers[frost.heater];
    if (power === fanPower) return;
    fanPower = power;
    var now = audioContext.currentTime;
    fanGain.gain.cancelScheduledValues(now);
    fanGain.gain.setTargetAtTime(0.022 * power, now, 0.25);
    if (fanFilter) fanFilter.frequency.setTargetAtTime(330 + power * 500, now, 0.32);
    if (fanSource) fanSource.playbackRate.setTargetAtTime(0.80 + power * 0.32, now, 0.3);
  }

  function blockedTarget(e) {
    var target = e.target;
    if (!target) return false;
    if (target.isContentEditable) return true;
    if (target.matches && target.matches("input,textarea,select,button,[contenteditable=true]")) return true;
    if (target.closest && target.closest("#mods,#garage,#pioneer-player")) return true;
    return false;
  }

  api.key("KeyB", function (e) {
    if (!raceActive()) return false;
    if (blockedTarget(e)) return false;
    if (e.shiftKey) {
      frost.enabled = !frost.enabled;
      if (!frost.enabled) {
        frost.heater = 0;
        frost.heat = 0;
        frost.fog = 0.32;
        stopFanNow();
        fanPower = -1;
      }
      updateIndicator();
      return true;
    }
    if (!frost.enabled) return true;
    frost.heater = (frost.heater + 1) % modes.length;
    updateIndicator();
    updateFan(true);
    return true;
  });

  // ── Ручные дворники OFF / 1X / INT / LOW / HIGH ──
  var rw = (function () {
    var config = Object.freeze({
      holdMs: 550,
      intervalPause: 4.0,
      normalDuration: STROKE,
      highDuration: 0.90
    });
    var rwModes = ["OFF", "INT", "LOW", "HIGH"];
    var amberConfig = Object.freeze({
      xPercent: 8.4,
      yPercent: 96.5,
      scale: 0.68,
      activeColor: "#ff8c3b",
      brightColor: "#ffad62",
      dimColor: "#9b572d",
      inactiveColor: "#462713",
      background: "rgba(12,7,4,0.78)",
      border: "rgba(255,137,56,0.21)",
      offOpacity: 0.62,
      activeOpacity: 1.0,
      showOff: true,
      glow: true
    });

    var selected = 0;
    var pressed = false;
    var switched = false;
    var pressedAt = 0;
    var pendingSingle = false;
    var nextAt = 0;
    var singleUntil = -Infinity;
    var previousTime = -Infinity;
    var lastMode = "";
    var lastProgress = -1;
    var hud = null;
    var progress = null;
    var title = null;
    var visible = false;
    var amberArm = null;
    var amberIcon = null;
    var amberSegments = [];
    var amberLastAngle = null;
    var amberLastTime = -Infinity;
    var amberLastSelected = -1;
    var amberWasSingle = false;

    function durationForMode() {
      return selected === 3 ? config.highDuration : config.normalDuration;
    }
    function cycleTime(elapsed, duration) {
      if (!Number.isFinite(elapsed)) return elapsed;
      if (elapsed <= 0) return elapsed;
      if (elapsed >= duration) return STROKE + elapsed - duration;
      return elapsed * STROKE / duration;
    }
    function createHUD() {
      if (hud && hud.isConnected) return;
      if (!document.body) return;
      if (document.getElementById("m34-wiper-hud")) return;
      hud = document.createElement("div");
      hud.id = "m34-wiper-hud";
      hud.setAttribute("aria-hidden", "true");
      Object.assign(hud.style, {
        position: "fixed",
        left: amberConfig.xPercent + "%",
        top: amberConfig.yPercent + "%",
        transform: "translate(-50%, -50%) scale(" + amberConfig.scale + ")",
        transformOrigin: "center center",
        width: "126px",
        height: "52px",
        display: "none",
        alignItems: "center",
        justifyContent: "center",
        gap: "11px",
        padding: "7px 11px",
        boxSizing: "border-box",
        background: amberConfig.background,
        border: "1px solid " + amberConfig.border,
        borderRadius: "6px",
        boxShadow: "inset 0 0 13px rgba(0,0,0,0.72),0 2px 9px rgba(0,0,0,0.42)",
        fontFamily: "Consolas, 'Courier New', monospace",
        color: amberConfig.activeColor,
        overflow: "hidden",
        pointerEvents: "none",
        userSelect: "none",
        whiteSpace: "nowrap",
        zIndex: "90",
        transition: "opacity 280ms ease, border-color 180ms ease"
      });
      var ns = "http://www.w3.org/2000/svg";
      function svgElement(tag, attributes) {
        var node = document.createElementNS(ns, tag);
        for (var k in attributes) node.setAttribute(k, String(attributes[k]));
        return node;
      }
      amberIcon = svgElement("svg", {
        viewBox: "0 0 48 40", width: 39, height: 34, fill: "none",
        stroke: "currentColor", "stroke-width": 2.1, "stroke-linecap": "round", "stroke-linejoin": "round"
      });
      Object.assign(amberIcon.style, {
        width: "39px", height: "34px", display: "block", flexShrink: "0",
        overflow: "visible", color: amberConfig.activeColor
      });
      amberIcon.appendChild(svgElement("path", { d: "M3 11 Q24 -1 45 11 L38 29 Q24 24 10 29 Z" }));
      amberArm = svgElement("g", { transform: "rotate(-48 24 34)" });
      amberArm.appendChild(svgElement("path", { d: "M24 34 L24 17", "stroke-width": 2.2 }));
      amberArm.appendChild(svgElement("path", { d: "M24 22 L24 8", "stroke-width": 3.2 }));
      amberIcon.appendChild(amberArm);
      amberIcon.appendChild(svgElement("circle", { cx: 24, cy: 34, r: 2.2, fill: "currentColor", stroke: "none" }));
      hud.appendChild(amberIcon);

      var right = document.createElement("div");
      Object.assign(right.style, {
        display: "flex", flexDirection: "column", alignItems: "center",
        justifyContent: "center", gap: "5px", minWidth: "51px"
      });
      title = document.createElement("div");
      title.textContent = "OFF";
      Object.assign(title.style, {
        width: "100%", textAlign: "center", color: amberConfig.activeColor,
        fontFamily: "Consolas, 'Courier New', monospace",
        fontSize: "19px", fontWeight: "700", lineHeight: "20px", letterSpacing: "1.4px",
        transition: "color 160ms ease, text-shadow 160ms ease"
      });
      right.appendChild(title);
      var segmentRow = document.createElement("div");
      Object.assign(segmentRow.style, {
        display: "flex", alignItems: "center", justifyContent: "center", gap: "3px", height: "5px"
      });
      amberSegments = [];
      for (var i = 0; i < 4; i++) {
        var segment = document.createElement("div");
        Object.assign(segment.style, {
          width: "10px", height: "4px", borderRadius: "1px",
          background: amberConfig.inactiveColor,
          transition: "background 150ms ease, box-shadow 150ms ease"
        });
        amberSegments.push(segment);
        segmentRow.appendChild(segment);
      }
      right.appendChild(segmentRow);
      hud.appendChild(right);
      progress = document.createElement("div");
      Object.assign(progress.style, {
        position: "absolute", left: "0", bottom: "0", width: "100%", height: "2px",
        transform: "scaleX(0)", transformOrigin: "left center",
        background: amberConfig.brightColor,
        boxShadow: "0 0 6px rgba(255,133,43,0.85)", pointerEvents: "none"
      });
      hud.appendChild(progress);
      layer.appendChild(hud);
      lastMode = "";
      lastProgress = -1;
      amberLastAngle = null;
      amberLastSelected = -1;
      amberLastTime = -Infinity;
      amberWasSingle = false;
    }

    function updateHUD(t) {
      createHUD();
      if (!hud || !hud.isConnected) return;
      var shouldShow = visible && !document.hidden && !(document.body && document.body.classList.contains("clean"));
      var single = t < singleUntil;
      if (selected !== amberLastSelected || single && !amberWasSingle || t < amberLastTime || pressed) {
        amberLastTime = t;
      }
      amberLastTime = t;
      amberLastSelected = selected;
      amberWasSingle = single;
      var display = shouldShow ? "flex" : "none";
      if (hud.style.display !== display) hud.style.display = display;
      if (!shouldShow) return;
      var targetOpacity = selected === 0 && !single && !pressed ? amberConfig.offOpacity : amberConfig.activeOpacity;
      if (hud.style.opacity !== String(targetOpacity)) hud.style.opacity = String(targetOpacity);
      var current = selected + ":" + Number(single) + ":" + Number(pressed);
      if (current !== lastMode) {
        lastMode = current;
        var active = selected !== 0 || single || pressed;
        var color = active ? amberConfig.activeColor : amberConfig.dimColor;
        var textColor = single ? amberConfig.brightColor : color;
        title.textContent = single ? "1X" : rwModes[selected];
        title.style.color = textColor;
        title.style.textShadow = amberConfig.glow && active ? "0 0 7px rgba(255,115,28,0.65)" : "none";
        amberIcon.style.color = color;
        amberIcon.style.filter = amberConfig.glow && active ? "drop-shadow(0 0 2px rgba(255,117,29,0.55))" : "none";
        hud.style.borderColor = active ? amberConfig.border : "rgba(151,82,36,0.16)";
        var levels = [0, 1, 2, 4];
        var count = single ? 1 : levels[selected];
        for (var i = 0; i < amberSegments.length; i++) {
          var enabled = i < count;
          amberSegments[i].style.background = enabled ? amberConfig.activeColor : amberConfig.inactiveColor;
          amberSegments[i].style.boxShadow = enabled && amberConfig.glow ? "0 0 4px rgba(255,123,30,0.62)" : "none";
        }
      }
      var phase = 0;
      if (Number.isFinite(t)) {
        var value = api.wipers.blade(t);
        if (Number.isFinite(value)) phase = Math.max(0, Math.min(1, value));
      }
      var angle = Math.round(-48 + phase * 96);
      if (amberArm && angle !== amberLastAngle) {
        amberArm.setAttribute("transform", "rotate(" + angle + " 24 34)");
        amberLastAngle = angle;
      }
      var ratio = pressed && !switched
        ? Math.min(1, Math.max(0, (performance.now() - pressedAt) / config.holdMs))
        : 0;
      var progressValue = Math.round(ratio * 100);
      if (progressValue !== lastProgress) {
        lastProgress = progressValue;
        progress.style.transform = "scaleX(" + (progressValue / 100) + ")";
      }
    }

    function cancelPress() {
      pressed = false;
      switched = false;
      pressedAt = 0;
      pendingSingle = false;
      if (progress) progress.style.transform = "scaleX(0)";
      lastProgress = -1;
    }
    function reset() {
      cancelPress();
      selected = 0;
      nextAt = 0;
      singleUntil = -Infinity;
      previousTime = -Infinity;
      lastMode = "";
      visible = false;
      if (hud) hud.style.display = "none";
    }
    function changeMode() {
      selected = (selected + 1) % rwModes.length;
      switched = true;
      pendingSingle = false;
      nextAt = 0;
      singleUntil = -Infinity;
      lastMode = "";
    }
    function keyDown(e, gameMode) {
      if (gameMode !== "run") return;
      if (e.code !== "KeyE" || e.repeat || e.isComposing || e.ctrlKey || e.altKey || e.metaKey || pressed || blockedTarget(e)) return;
      pressed = true;
      switched = false;
      pressedAt = performance.now();
    }
    function keyUp(e, gameMode) {
      if (e.code !== "KeyE" || !pressed) return;
      if (gameMode !== "run" || document.hidden || blockedTarget(e)) {
        cancelPress();
        return;
      }
      var elapsed = performance.now() - pressedAt;
      if (!switched) {
        if (elapsed >= config.holdMs) changeMode();
        else pendingSingle = true;
      }
      pressed = false;
      switched = false;
      pressedAt = 0;
    }
    function modeChanged(gameMode) {
      if (gameMode !== "run") {
        cancelPress();
        visible = false;
        if (hud) hud.style.display = "none";
      }
      if (gameMode === "ready" || gameMode === "done") reset();
    }
    function tick(t, gameMode, crashing, recordWipe) {
      if (gameMode !== "run" || crashing || document.hidden || !Number.isFinite(t)) {
        cancelPress();
        visible = false;
        if (hud) hud.style.display = "none";
        return;
      }
      if (Number.isFinite(previousTime) && t < previousTime - 0.05) reset();
      previousTime = t;
      visible = true;
      if (pressed && !switched && performance.now() - pressedAt >= config.holdMs) changeMode();
      var solver = api.wipers.solver();
      if (!solver) {
        updateHUD(t);
        return;
      }
      var activeDuration = solver.m34Duration || STROKE;
      var end = solver.start + activeDuration;
      if (pendingSingle) {
        pendingSingle = false;
        if (t >= end) {
          var duration = durationForMode();
          if (api.wipers.wipe(t, duration)) {
            recordWipe();
            singleUntil = t + duration;
            nextAt = t + duration + (selected === 1 ? config.intervalPause : 0);
          }
        }
      }
      if (selected !== 0 && t >= nextAt) {
        var currentDuration = solver.m34Duration || STROKE;
        var currentEnd = solver.start + currentDuration;
        if (t >= currentEnd) {
          var d2 = durationForMode();
          if (api.wipers.wipe(t, d2)) {
            recordWipe();
            nextAt = t + d2 + (selected === 1 ? config.intervalPause : 0);
          }
        }
      }
      updateHUD(t);
    }

    return Object.freeze({
      config: config,
      keyDown: keyDown,
      keyUp: keyUp,
      tick: tick,
      reset: reset,
      cancelPress: cancelPress,
      modeChanged: modeChanged,
      cycleTime: cycleTime
    });
  })();

  api.wipers.set(rw);
  api.onMode(function (m) { rw.modeChanged(m); });

  // ── Физика инея/запотевания (вызывается в кадре) ──
  api.onFrame(function (ev) {
    var u = ev.u;
    var exporting = !!ev.exporting;
    var racing = api.mode() === "run" && !exporting && !isHome();
    setIndicatorVisible(racing);
    if (!racing) {
      u.m34Frost.value.set(0, 0, 0, 0);
      if (!exporting) {
        frost.lastTime = null;
        if (isHome()) {
          frost.fog = 0.32;
          frost.heat = 0;
        }
      }
      updateFan(false);
      return;
    }
    var now = Number.isFinite(ev.t) ? ev.t : 0;
    var dt = 0;
    if (frost.lastTime !== null) {
      var elapsed = now - frost.lastTime;
      if (elapsed < -0.05) {
        frost.heat = 0;
        frost.fog = 0.32;
      }
      dt = Math.max(0, Math.min(0.1, elapsed));
    }
    frost.lastTime = now;
    if (!frost.enabled) {
      u.m34Frost.value.set(0, 0, 0, 0);
      updateFan(false);
      return;
    }
    var speed = Math.abs(ev.speed || 0) * 3.6;
    var target = powers[frost.heater] || 0;
    var inertia = target > frost.heat ? 0.51 : 0.23;
    frost.heat += (target - frost.heat) * (1 - Math.exp(-dt * inertia));
    var movement = Math.min(1, speed / 18);
    var wind = Math.min(1.6, speed / 100);
    var growth = 0.0165 * (0.33 + movement * 0.67) * (0.64 + wind * 0.86);
    var heaterMelt = 0.039 * frost.heat + 0.043 * frost.heat * frost.heat;
    var naturalMelt = (1 - movement) * 0.0012;
    frost.fog += (growth * (1 - frost.heat * 0.90) - heaterMelt - naturalMelt) * dt;
    frost.fog = Math.max(0, Math.min(0.96, frost.fog));
    var solver = api.wipers.solver();
    var previousWipe = solver && Number.isFinite(solver.previous) ? 1 : 0;
    u.m34Frost.value.set(frost.fog, frost.heat, previousWipe, 1);
    updateFan(true);
  });
});
