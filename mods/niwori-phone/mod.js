/*
  Mod by niwori
  Based on Minus 34 by mamon.xx
  Автор мода: niwori. Исходники подготовлены niwori.
  На базе Minus 34 (mamon.xx) и идей комьюнити.

  Порт в формат Sever Mods (внешний мод, подключается в окне «Моды»):
  телефон iPhone XS (F8) с приложением штатной магнитолы Pioneer
  (Плеер / Музыка / EQ / Салон) и онлайн-радио.
  В браузерной версии: Pioneer-приложение работает через штатный
  window.pioneer и #pioneer-player, онлайн-радио — встроенный плеер
  (iframe srcdoc из buildRadioHtml). Spotify, SoundCloud, YouTube,
  YouTube Music и Яндекс Музыка тоже работают в браузере: по вставленной
  ссылке открывается официальный embed-плеер сервиса (iframe srcdoc из
  buildAppHtml) прямо в телефоне.

  Не менять id: #m34-ios, #m34-ios-btn, #m34-web-slot, #m34-web-bar;
  имена IPC-каналов m34:* и window.m34api сохранены.
  Клавиши: F8 — телефон; Esc — закрыть; E — дворники; B — обдув (не конфликтуют).
  Условия использования: оставляйте кредит «Mod by niwori» в описании и
  шапке файлов; нельзя убирать кредит, выдавать код за свой или перепродавать.
*/
SeverMods.define({
  id: "niwori-phone",
  name: "Телефон и аудиосистема Pioneer",
  author: "niwori",
  version: "1.1",
  description: "Mod by niwori. Based on Minus 34 by mamon.xx. iPhone XS (F8): приложение Pioneer (плеер, музыка, EQ, салон), онлайн-радио и музыкальные приложения Spotify, SoundCloud, YouTube, YouTube Music и Яндекс Музыка (официальные embed-плееры по ссылке) — работают и в браузере."
}, function (api) {
  "use strict";

  /* ===== Mod by niwori. Based on Minus 34 by mamon.xx. ===== */
  /* Онлайн-радио: список станций (из music_main_logic.txt) */
  const STATIONS = [
    {
        name: 'Nightride FM',
        genre: 'Synthwave / Retrowave',
        icon: '🌃',
        url: 'https://stream.nightride.fm/nightride.mp3'
    },
    {
        name: 'Groove Salad',
        genre: 'SomaFM • Chillout',
        icon: '🌿',
        url: 'https://ice1.somafm.com/groovesalad-128-mp3'
    },
    {
        name: 'DEF CON',
        genre: 'SomaFM • Electronic',
        icon: '⚡',
        url: 'https://ice1.somafm.com/defcon-128-mp3'
    },
    {
        name: 'Synphaera',
        genre: 'SomaFM • Ambient',
        icon: '🌌',
        url: 'https://ice1.somafm.com/synphaera-128-mp3'
    },
    {
        name: 'Metal Detector',
        genre: 'SomaFM • Metal',
        icon: '🤘',
        url: 'https://ice1.somafm.com/metal-128-mp3'
    },
    {
        name: 'Beat Blender',
        genre: 'SomaFM • Deep House',
        icon: '🎧',
        url: 'https://ice1.somafm.com/beatblender-128-mp3'
    },
    {
        name: 'Radio Paradise',
        genre: 'Rock / Indie / Alternative',
        icon: '🌅',
        url: 'https://stream.radioparadise.com/mp3-192'
    }
];

  /* ===== Браузерный IPC-мост: заменяет Electron ipcRenderer/main для мода niwori ===== */
  var m34Ipc = (function () {
    var handlers = {};
    var phoneOpen = false;
    var face = null;
    var radioFrame = null;
    var radioPoll = null;
    var mixer = { volume: 0.36, muted: false };
    var lastPlaying = null;
    var lastBusy = false;
    var pioneerReady = false;

    function on(channel, fn) {
      if (typeof fn !== 'function') return;
      (handlers[channel] = handlers[channel] || []).push(fn);
    }
    function emit(channel) {
      var args = Array.prototype.slice.call(arguments, 1);
      var list = handlers[channel] || [];
      for (var i = 0; i < list.length; i++) {
        try { list[i].apply(null, [null].concat(args)); } catch (e) { try { console.error("[niwori-phone] " + channel, e); } catch (e2) {} }
      }
    }
    function pShadow() {
      var host = document.getElementById('pioneer-player');
      return host ? host.shadowRoot : null;
    }
    function orig(id) {
      var s = pShadow();
      return s ? s.getElementById(id) : null;
    }
    function origClick(id) {
      var b = orig(id);
      if (!b || b.disabled) return false;
      b.click();
      requestState();
      return true;
    }
    function requestState() {
      document.dispatchEvent(new Event('m34-pioneer-request'));
    }
    function pioneerState() {
      var p = window.pioneer;
      if (!p || typeof p.state !== 'function') return null;
      var st;
      try { st = p.state(); } catch (e) { return null; }
      if (!st || typeof st !== 'object') return null;
      var g = orig('gain');
      var gain = g ? Number(g.value) || 0 : 45;
      var volume = Number(st.volume) || 0;
      var master = gain > 0 ? Math.max(0, Math.min(1, volume / (gain / 100))) : 0.8;
      var count = Number(st.count) || 0;
      var title = '';
      if (count > 0) {
        var song = orig('song');
        title = song ? String(song.textContent || '') : String(st.title || '');
      }
      return {
        title: title,
        playing: !!st.playing,
        time: Number(st.time) || 0,
        duration: 0,
        volume: volume,
        gain: gain,
        master: master,
        muted: !!st.muted,
        preset: st.preset && typeof st.preset === 'object' ? st.preset : {},
        bypass: !!st.bypass,
        graph: String(st.graph || ''),
        level: Number(st.level) || 0,
        peak: Number(st.peak) || 0,
        count: count,
        index: Number.isFinite(st.idx) ? st.idx : -1,
        busy: !!st.busy,
        mode: String(st.mode || ''),
        error: String(st.error || '')
      };
    }
    function sendState() {
      var data = pioneerState();
      if (!data) return;
      var wasPlaying = lastPlaying;
      lastPlaying = data.playing;
      lastBusy = !!data.busy;
      if (wasPlaying === false && data.playing === true) {
        document.dispatchEvent(new Event('m34-pioneer-local-playing'));
      }
      document.dispatchEvent(new CustomEvent('m34-pioneer-state', { detail: JSON.stringify(data) }));
      if (face) {
        var p = window.pioneer;
        if (p && typeof p.playback === 'function' && typeof p.state === 'function') {
          try {
            var st = p.state();
            if (st && st.title !== face.message) p.playback(face);
          } catch (e) {}
        }
      }
    }
    document.addEventListener('m34-pioneer-request', sendState);
    document.addEventListener('m34-pioneer-pause-local', function () {
      var p = window.pioneer;
      if (p && p.playing) {
        var b = orig('toggle');
        if (b && !b.disabled) b.click();
      }
      sendState();
    });
    document.addEventListener('m34-pioneer-face', function (event) {
      try {
        var data = JSON.parse(event.detail);
        var p = window.pioneer;
        if (!p || typeof p.playback !== 'function') return;
        if (!data || !data.active) {
          if (face !== null) {
            face = null;
            p.playback(null);
          }
          return;
        }
        var next = {
          message: String(data.title || 'PHONE AUX').toUpperCase().slice(0, 180),
          on: !!data.playing,
          off: !!data.muted,
          loaded: true,
          level: 0,
          peak: 0
        };
        if (face && face.message === next.message && face.on === next.on && face.off === next.off) return;
        face = next;
        p.playback(next);
      } catch (e) {}
    });

    function radioWin() {
      if (!radioFrame) return null;
      try { return radioFrame.contentWindow; } catch (e) { return null; }
    }
    function radioAudio() {
      try {
        var w = radioWin();
        if (!w || !w.document) return null;
        return w.document.getElementById('audio');
      } catch (e) { return null; }
    }
    function hasRadioFrame() { return !!radioFrame; }
    function applyMixer() {
      var audio = radioAudio();
      if (!audio) return;
      try {
        audio.volume = Math.max(0, Math.min(1, Number(mixer.volume) || 0));
        audio.muted = !!mixer.muted;
      } catch (e) {}
    }
    function applyMixerSoon() {
      setTimeout(applyMixer, 60);
      setTimeout(applyMixer, 350);
      setTimeout(applyMixer, 1200);
    }
    function pollRadio() {
      if (!radioFrame) return;
      var w = radioWin();
      var st = null;
      try { st = w && w.m34Radio ? w.m34Radio.state() : null; } catch (e) {}
      if (!st) return;
      applyMixer();
      emit('m34:media', {
        service: 'radio',
        title: String(st.title || 'Онлайн-радио').slice(0, 180),
        playing: st.playing === true,
        time: Number.isFinite(st.time) ? Math.max(0, st.time) : 0,
        duration: Number.isFinite(st.duration) ? Math.max(0, st.duration) : 0
      });
    }
    function stopRadio() {
      if (radioPoll) { clearInterval(radioPoll); radioPoll = null; }
      var w = radioWin();
      try { if (w && w.m34Radio) w.m34Radio.stop(); } catch (e) {}
      if (radioFrame) {
        try { radioFrame.remove(); } catch (e) {}
        radioFrame = null;
      }
    }
    function bindRadioKeys() {
      var w = radioWin();
      if (!w || !w.document || w.document.__m34keys) return;
      try {
        w.document.__m34keys = true;
        w.document.addEventListener('keydown', function (e) {
          if (!e || e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return;
          var codes = ['F8', 'Escape', 'KeyO', 'KeyK', 'BracketLeft', 'BracketRight'];
          if (codes.indexOf(e.code) < 0) return;
          e.preventDefault();
          try {
            window.dispatchEvent(new KeyboardEvent('keydown', { code: e.code, key: e.key, bubbles: true, cancelable: true, repeat: e.repeat }));
          } catch (err) {}
        }, true);
      } catch (e) {}
    }
    function showRadio(slot) {
      if (!slot) return;
      if (appFrame) stopApp();
      if (!radioFrame) {
        var fr = document.createElement('iframe');
        fr.id = 'm34-radio-frame';
        fr.title = 'Онлайн-радио';
        fr.setAttribute('allow', 'autoplay');
        fr.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;border:0;background:#0d0e15;border-radius:26px;';
        fr.srcdoc = buildRadioHtml(Math.max(0, Math.min(1, Number(mixer.volume) || 0.36)));
        fr.addEventListener('load', function () { applyMixerSoon(); bindRadioKeys(); });
        radioFrame = fr;
      }
      if (radioFrame.parentNode !== slot || slot.childNodes.length !== 1) {
        slot.textContent = '';
        slot.appendChild(radioFrame);
      }
      bindRadioKeys();
      if (!radioPoll) {
        radioPoll = setInterval(pollRadio, 550);
        setTimeout(pollRadio, 150);
      }
      applyMixerSoon();
    }
    function radioCommand(command) {
      var w = radioWin();
      if (!w) return;
      try {
        if (command === 'toggle') { if (w.m34Radio) w.m34Radio.toggle(); }
        else if (command === 'next') { if (w.m34Radio) w.m34Radio.step(1); }
        else if (command === 'prev') { if (w.m34Radio) w.m34Radio.step(-1); }
        else if (command === 'pause') { var a = radioAudio(); if (a) a.pause(); }
      } catch (e) {}
      setTimeout(pollRadio, 150);
    }
    /* Музыкальные приложения (embed-плееры) */
    var appFrame = null;
    var appService = '';
    function appWin() {
      if (!appFrame) return null;
      try { return appFrame.contentWindow; } catch (e) { return null; }
    }
    function hasAppFrame(svc) { return !!appFrame && appService === svc; }
    function bindFrameKeys(w) {
      if (!w || !w.document || w.document.__m34keys) return;
      try {
        w.document.__m34keys = true;
        w.document.addEventListener('keydown', function (e) {
          if (!e || e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return;
          var t = e.target;
          if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || '') || t.isContentEditable)) return;
          var codes = ['F8', 'Escape', 'KeyO', 'KeyK', 'BracketLeft', 'BracketRight'];
          if (codes.indexOf(e.code) < 0) return;
          e.preventDefault();
          try {
            window.dispatchEvent(new KeyboardEvent('keydown', { code: e.code, key: e.key, bubbles: true, cancelable: true, repeat: e.repeat }));
          } catch (err) {}
        }, true);
      } catch (e) {}
    }
    function showApp(svc, slot) {
      if (!slot || APP_SERVICES.indexOf(svc) < 0) return;
      if (radioFrame) stopRadio();
      if (appFrame && appService !== svc) stopApp();
      if (!appFrame) {
        var fr = document.createElement('iframe');
        fr.id = 'm34-app-frame';
        fr.title = String(svc);
        fr.setAttribute('allow', 'autoplay; encrypted-media; fullscreen; picture-in-picture; clipboard-write');
        fr.setAttribute('allowfullscreen', '');
        fr.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;border:0;background:#0d0e15;border-radius:26px;';
        fr.srcdoc = buildAppHtml(svc);
        fr.addEventListener('load', function () { bindFrameKeys(appWin()); });
        appFrame = fr;
        appService = svc;
      }
      if (appFrame.parentNode !== slot || slot.childNodes.length !== 1) {
        slot.textContent = '';
        slot.appendChild(appFrame);
      }
      bindFrameKeys(appWin());
    }
    function stopApp() {
      var w = appWin();
      try { if (w && w.m34App && w.m34App.stop) w.m34App.stop(); } catch (e) {}
      if (appFrame) {
        try { appFrame.remove(); } catch (e) {}
        appFrame = null;
      }
      appService = '';
    }
    function appCommand(command, value) {
      var w = appWin();
      if (!w || !w.m34App) return;
      try { w.m34App.command(command, value); } catch (e) {}
    }
    function appBack() {
      var w = appWin();
      if (w && w.m34App && w.m34App.back) {
        try { w.m34App.back(); } catch (e) {}
      }
    }
    window.__m34AppBridge = {
      media: function (info) { if (info && info.service && info.service === appService) emit('m34:media', info); },
      open: function (url) {
        try { window.open(String(url), '_blank', 'noopener'); } catch (e) {}
      }
    };
    function send(channel) {
      var a = Array.prototype.slice.call(arguments, 1);
      switch (channel) {
        case 'm34:ready':
          pioneerReady = !!(window.pioneer && typeof window.pioneer.state === 'function');
          emit('m34:version', { version: '4.1', electron: 'Браузер', noPause: true, pioneer: pioneerReady });
          break;
        case 'm34:phone-state':
          phoneOpen = a[0] === true;
          break;
        case 'm34:show':
          if (!a[0] || a[0] === 'radio') showRadio(m34Ipc.slot);
          else showApp(a[0], m34Ipc.slot);
          break;
        case 'm34:hide':
          break;
        case 'm34:back':
          if (appFrame) appBack();
          break;
        case 'm34:stop':
          stopRadio();
          stopApp();
          break;
        case 'm34:layout':
          applyMixerSoon();
          break;
        case 'm34:mix':
          if (a[0] && Number.isFinite(a[0].volume)) {
            mixer.volume = Math.max(0, Math.min(1, a[0].volume));
            mixer.muted = a[0].muted === true;
            applyMixer();
          }
          break;
        case 'm34:command':
          if (typeof a[0] === 'string') {
            if (appFrame) appCommand(a[0], a[1]);
            else radioCommand(a[0], a[1]);
          }
          break;
      }
    }
    window.addEventListener('keydown', function (e) {
      if (!e || e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return;
      var t = e.target;
      if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || '') || t.isContentEditable)) return;
      if (e.code === 'F8') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!e.repeat) emit('m34:toggle');
        return;
      }
      if (e.code === 'Escape' && phoneOpen) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!e.repeat) emit('m34:escape');
      }
    }, true);
    /* Stock Pioneer ловит KeyO/K/[/] в capture-фазе раньше мода; хук базы
       __severKeyCapture (carduo: mods-key-pioneer) отдаёт эти клавиши телефону. */
    window.__severKeyCapture = function (e) {
      if (!e || e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return false;
      var t = e.target;
      if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || '') || t.isContentEditable)) return false;
      var s = pShadow();
      var dlg = s ? s.querySelector('dialog') : null;
      if (dlg && dlg.open) return false;
      if (e.code === 'KeyO') return pioneerReady;
      if (e.code === 'KeyK' || e.code === 'BracketLeft' || e.code === 'BracketRight') {
        return face !== null && !lastBusy && pioneerReady;
      }
      return false;
    };
    return { send: send, on: on, emit: emit, slot: null, hasRadioFrame: hasRadioFrame, hasAppFrame: hasAppFrame };
  })();

  /* Онлайн-радио 4.0: страница плеера (из radio_proxy.txt, грузится как srcdoc) */
  function buildRadioHtml(initialVolume) {
    const stations = JSON.stringify(STATIONS)
        .replace(/</g, '\\u003c');
    return `<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="UTF-8">
<meta name="viewport"
content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy"
content="default-src 'none';
style-src 'unsafe-inline';
script-src 'unsafe-inline';
media-src https:;
object-src 'none';
base-uri 'none';
form-action 'none';">
<style>
* {
    box-sizing:border-box;
}
body {
    margin:0;
    padding:14px;
    min-height:100vh;
    color:white;
    font-family:"Segoe UI",Arial,sans-serif;
    background:
        radial-gradient(
            ellipse at top right,
            #42296b,
            transparent 55%
        ),
        #0d0e15;
}
h1 {
    margin:0;
    font-size:23px;
}
small {
    color:#acabc5;
    font-size:11px;
}
.player {
    margin:16px 0;
    padding:16px;
    background:#ffffff0e;
    border:1px solid #ffffff18;
    border-radius:20px;
}
#name {
    font-size:17px;
    font-weight:650;
}
#status {
    margin:7px 0 13px;
    min-height:20px;
    font-size:12px;
    color:#ababc5;
}
.controls {
    display:flex;
    gap:7px;
}
button {
    border:0;
    color:white;
    background:#ffffff12;
    border-radius:12px;
    cursor:pointer;
    font-family:inherit;
}
button:hover {
    filter:brightness(1.2);
}
.controls button {
    flex:1;
    height:38px;
    font-size:16px;
}
#play {
    background:#8158ed;
    flex:1.6;
}
.station {
    width:100%;
    padding:11px;
    margin-bottom:8px;
    display:flex;
    align-items:center;
    gap:10px;
    text-align:left;
    border:1px solid #ffffff0c;
    border-radius:15px;
}
.station.active {
    border-color:#ad87ff;
    background:#8054ed38;
}
.icon {
    width:37px;
    height:37px;
    display:grid;
    place-items:center;
    font-size:22px;
    background:#ffffff10;
    border-radius:12px;
}
.info {
    flex:1;
}
.title {
    font-size:13px;
    font-weight:650;
}
.genre {
    font-size:10px;
    color:#a8a9be;
    margin-top:3px;
}
::-webkit-scrollbar {
    width:3px;
}
::-webkit-scrollbar-thumb {
    background:#696482;
    border-radius:6px;
}
</style>
</head>
<body>
<h1>Онлайн-радио</h1>
<small>MINUS 34 • LIVE RADIO</small>
<div class="player">
    <div id="name">Выбери станцию</div>
    <div id="status">Готово к воспроизведению</div>
    <div class="controls">
        <button id="prev">⏮</button>
        <button id="play">▶</button>
        <button id="next">⏭</button>
        <button id="stop">■</button>
    </div>
</div>
<div id="list"></div>
<audio id="audio" preload="none"></audio>
<script>
'use strict';
const stations = ${stations};
const get = id => document.getElementById(id);
const audio = get('audio');
let selected = -1;
let operation = 0;
audio.volume = ${initialVolume};
function status(text, color) {
    get('status').textContent = text;
    get('status').style.color = color || '#aaaac3';
}
async function start(index) {
    selected =
        (index + stations.length) % stations.length;
    const s = stations[selected];
    const ticket = ++operation;
    audio.pause();
    get('name').textContent = s.name;
    document.title = s.name;
    document.querySelectorAll('.station')
        .forEach((button, i) => {
            button.classList.toggle(
                'active',
                i === selected
            );
        });
    audio.src = s.url;
    audio.load();
    status('Подключение к эфиру…');
    try {
        await audio.play();
        if (ticket !== operation) return;
        get('play').textContent = 'Ⅱ';
    } catch {
        if (ticket !== operation) return;
        status(
            'Станция недоступна. Выбери другую.',
            '#ff9292'
        );
    }
}
function toggle() {
    if (selected < 0) {
        start(0);
    } else if (!audio.paused) {
        audio.pause();
    } else if (!audio.getAttribute('src') || audio.error) {
        start(selected);
    } else {
        audio.play().catch(() => start(selected));
    }
}
function stop() {
    operation++;
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
    get('play').textContent = '▶';
    status('Воспроизведение остановлено');
}
function step(delta) {
    start(selected < 0 ? 0 : selected + delta);
}
stations.forEach((s, index) => {
    const button = document.createElement('button');
    button.className = 'station';
    const icon = document.createElement('div');
    icon.className = 'icon';
    icon.textContent = s.icon;
    const info = document.createElement('div');
    info.className = 'info';
    const title = document.createElement('div');
    title.className = 'title';
    title.textContent = s.name;
    const genre = document.createElement('div');
    genre.className = 'genre';
    genre.textContent = s.genre;
    info.append(title, genre);
    button.append(icon, info);
    button.onclick = () => start(index);
    get('list').appendChild(button);
});
get('prev').onclick = () => step(-1);
get('next').onclick = () => step(1);
get('play').onclick = toggle;
get('stop').onclick = stop;
audio.addEventListener('playing', () => {
    status('● В прямом эфире', '#6df3a4');
    get('play').textContent = 'Ⅱ';
});
audio.addEventListener('pause', () => {
    if (audio.getAttribute('src')) {
        status('Пауза');
    }
    get('play').textContent = '▶';
});
audio.addEventListener('waiting', () => {
    status('Буферизация…');
});
audio.addEventListener('error', () => {
    if (!audio.getAttribute('src')) return;
    status('Ошибка подключения', '#ff9292');
});
window.m34Radio = {
    toggle,
    stop,
    step,
    state() {
        return {
            title: selected >= 0
                ? stations[selected].name
                : 'Онлайн-радио',
            playing:
                !audio.paused &&
                !audio.ended &&
                audio.readyState >= 2,
            time: 0,
            duration: 0
        };
    }
};
<\/script>
</body>
</html>`;
}
/* ===== END | Онлайн-радио 4.0 (страница плеера) ===== */

  /* Музыкальные приложения в браузере: официальные embed-плееры Spotify, SoundCloud,
     YouTube, YouTube Music и Яндекс Музыки по вставленной ссылке (srcdoc-оболочка). */
  var APP_SERVICES = ['sp', 'sc', 'yt', 'ytm', 'ym'];
  function buildAppHtml(service) {
    var CFG = ({
      sp: {
        name: 'Spotify',
        placeholder: 'Ссылка Spotify: трек, альбом, плейлист…',
        hint: 'Вставьте ссылку open.spotify.com на трек, альбом или плейлист — плеер Spotify откроется здесь. Без входа доступны превью; для полных треков войдите в Spotify внутри окна.',
        bad: 'Не похоже на ссылку Spotify. Пример: open.spotify.com/track/…',
        empty: 'Вставьте ссылку Spotify и нажмите «Играть» — плеер появится здесь.',
        site: 'https://open.spotify.com/',
        control: false
      },
      sc: {
        name: 'SoundCloud',
        placeholder: 'Ссылка SoundCloud: трек или плейлист…',
        hint: 'Вставьте ссылку soundcloud.com на трек, сет или плейлист — виджет SoundCloud заиграет здесь.',
        bad: 'Не похоже на ссылку SoundCloud. Пример: soundcloud.com/исполнитель/трек',
        empty: 'Вставьте ссылку SoundCloud и нажмите «Играть» — плеер появится здесь.',
        site: 'https://soundcloud.com/',
        control: true
      },
      yt: {
        name: 'YouTube',
        placeholder: 'Ссылка YouTube: видео или плейлист…',
        hint: 'Вставьте ссылку youtube.com/watch, youtu.be или плейлист (list=…) — видео заиграет здесь.',
        bad: 'Не похоже на ссылку YouTube. Пример: youtube.com/watch?v=… или youtu.be/…',
        empty: 'Вставьте ссылку YouTube и нажмите «Играть» — видео появится здесь.',
        site: 'https://www.youtube.com/',
        control: true
      },
      ytm: {
        name: 'YouTube Music',
        placeholder: 'Ссылка YouTube Music: трек, альбом, плейлист…',
        hint: 'Вставьте ссылку music.youtube.com на трек или плейлист (подойдёт и обычная ссылка YouTube) — музыка заиграет здесь. Каталог и поиск — кнопкой «Открыть сайт».',
        bad: 'Не похоже на ссылку YouTube Music. Пример: music.youtube.com/watch?v=… или music.youtube.com/playlist?list=…',
        empty: 'Вставьте ссылку YouTube Music и нажмите «Играть» — плеер появится здесь.',
        site: 'https://music.youtube.com/',
        control: true
      },
      ym: {
        name: 'Яндекс Музыка',
        placeholder: 'Ссылка Яндекс Музыки: трек, альбом, плейлист…',
        hint: 'Вставьте ссылку music.yandex.ru на трек (album/…/track/…), альбом, плейлист или исполнителя — встроенный плеер откроется здесь. Без входа доступны превью; для полных треков войдите в Яндекс внутри окна.',
        bad: 'Не похоже на ссылку Яндекс Музыки. Пример: music.yandex.ru/album/…/track/… или music.yandex.ru/album/…',
        empty: 'Вставьте ссылку Яндекс Музыки и нажмите «Играть» — плеер появится здесь.',
        site: 'https://music.yandex.ru/',
        control: false
      }
    })[service];
    if (!CFG) return '';
    var cfgJson = JSON.stringify(CFG).replace(/</g, '\\u003c');
    return `<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
* { box-sizing:border-box; }
html, body { height:100%; }
body {
    margin:0; color:#fff; font-family:"Segoe UI",Arial,sans-serif;
    background:radial-gradient(ellipse at top right,#2a2350,transparent 55%),#0d0e15;
}
.app { position:absolute; inset:0; display:flex; flex-direction:column; padding:14px; gap:8px; overflow:hidden; }
h1 { margin:0; font-size:19px; }
.sub { color:#acabc5; font-size:11px; margin-top:2px; }
.bar { display:flex; gap:6px; }
.bar input {
    flex:1; min-width:0; height:36px; border-radius:11px; border:1px solid #ffffff26;
    background:#ffffff10; color:#fff; padding:0 10px; font:12px "Segoe UI",Arial,sans-serif;
    outline:none; user-select:text; -webkit-user-select:text;
}
.bar input:focus { border-color:#8f7bff; }
button {
    border:0; color:#fff; background:#ffffff16; border-radius:11px; cursor:pointer;
    font:600 12px "Segoe UI",Arial,sans-serif; padding:0 12px; height:36px; white-space:nowrap;
    font-family:"Segoe UI",Arial,sans-serif;
}
button.primary { background:linear-gradient(135deg,#7c5cff,#b04cff); }
button:active { transform:scale(.97); }
.row { display:flex; gap:6px; flex-wrap:wrap; }
.row button { height:30px; font-weight:500; font-size:11px; }
.note { color:#b9b8d3; font-size:11px; line-height:1.45; }
.note.err { color:#ff9a8a; }
.box { position:relative; flex:1; min-height:120px; border-radius:16px; overflow:hidden; background:#000; border:1px solid #ffffff1a; }
.box iframe { position:absolute; inset:0; width:100%; height:100%; border:0; background:#000; }
.box iframe[hidden] { display:none; }
.empty {
    position:absolute; inset:0; display:flex; align-items:center; justify-content:center;
    text-align:center; padding:22px; color:#9d9cb8; font-size:12px; line-height:1.5; background:#ffffff08;
}
.empty[hidden] { display:none; }
</style>
</head>
<body>
<div class="app">
 <div><h1 id="appName"></h1><div class="sub">Музыка в браузере · интернет</div></div>
 <div class="bar">
  <input id="link" type="text" spellcheck="false" autocomplete="off" inputmode="url" dir="ltr">
  <button id="play" class="primary">Играть</button>
 </div>
 <div class="row">
  <button id="openSite">Открыть сайт ↗</button>
  <button id="openLink">Открыть ссылку ↗</button>
  <button id="clear">Сброс</button>
 </div>
 <div class="note" id="note"></div>
 <div class="box">
  <div class="empty" id="empty"></div>
  <iframe id="embed" hidden allow="autoplay; encrypted-media; fullscreen; picture-in-picture; clipboard-write" allowfullscreen></iframe>
 </div>
</div>
<script>
(function () {
    var S = ${JSON.stringify(service)};
    var CFG = ${cfgJson};
    var input = document.getElementById('link');
    var iframe = document.getElementById('embed');
    var empty = document.getElementById('empty');
    var note = document.getElementById('note');
    var KEY = 'sever.m34.app.' + S;
    var playing = false, paused = false, title = '', embedUrl = '';
    document.getElementById('appName').textContent = CFG.name;
    input.placeholder = CFG.placeholder;
    empty.textContent = CFG.empty;
    function bridge() {
        try { return window.parent && window.parent.__m34AppBridge ? window.parent.__m34AppBridge : null; } catch (e) { return null; }
    }
    function media(on, ttl) {
        playing = !!on;
        title = ttl || title || CFG.name;
        var b = bridge();
        if (b && b.media) {
            try { b.media({ service: S, title: title, playing: playing, time: 0, duration: 0 }); } catch (e) {}
        }
    }
    function save(v) { try { localStorage.setItem(KEY, v); } catch (e) {} }
    function load() { try { return localStorage.getItem(KEY) || ''; } catch (e) { return ''; } }
    function setNote(text, err) {
        note.textContent = text || '';
        note.className = 'note' + (err ? ' err' : '');
    }
    function enc(s) { return encodeURIComponent(s); }
    function norm(raw) {
        raw = String(raw == null ? '' : raw).trim();
        if (!raw) return '';
        if (!/^[a-z][a-z0-9+.-]*:/i.test(raw)) raw = 'https://' + raw.replace(/^\\/+/, '');
        return raw;
    }
    function ytParse(raw) {
        var m;
        if ((m = raw.match(/(?:youtube\\.com|youtube-nocookie\\.com)\\/embed\\/(videoseries)\\?list=([A-Za-z0-9_-]+)/))) {
            return 'https://www.youtube.com/embed/videoseries?list=' + m[2] + '&autoplay=1&enablejsapi=1';
        }
        if ((m = raw.match(/(?:youtube\\.com|youtube-nocookie\\.com)\\/embed\\/([A-Za-z0-9_-]{6,})/))) {
            var lst = raw.match(/[?&]list=([A-Za-z0-9_-]+)/);
            var extra = lst && !/^RD/i.test(lst[1]) ? '&list=' + lst[1] : '';
            return 'https://www.youtube.com/embed/' + m[1] + '?autoplay=1&rel=0&playsinline=1&enablejsapi=1' + extra;
        }
        if (!/(youtu\\.be|youtube\\.com|youtube-nocookie\\.com)\\//i.test(raw)) return '';
        var v = '', list = '';
        if ((m = raw.match(/youtu\\.be\\/([A-Za-z0-9_-]{6,})/))) v = m[1];
        if ((m = raw.match(/[?&]v=([A-Za-z0-9_-]{6,})/))) v = m[1];
        if ((m = raw.match(/\\/shorts\\/([A-Za-z0-9_-]{6,})/))) v = m[1];
        if ((m = raw.match(/\\/live\\/([A-Za-z0-9_-]{6,})/))) v = m[1];
        if ((m = raw.match(/[?&]list=([A-Za-z0-9_-]+)/))) list = m[1];
        if (list && /^RD/i.test(list)) list = '';
        if (v) return 'https://www.youtube.com/embed/' + v + '?autoplay=1&rel=0&playsinline=1&enablejsapi=1' + (list ? '&list=' + list : '');
        if (list) return 'https://www.youtube.com/embed/videoseries?list=' + list + '&autoplay=1&enablejsapi=1';
        return '';
    }
    function spParse(raw) {
        var m = raw.match(/^spotify:(track|album|playlist|artist|episode|show|audiobook|chapter):([A-Za-z0-9]+)/i);
        if (m) return 'https://open.spotify.com/embed/' + m[1].toLowerCase() + '/' + m[2];
        m = raw.match(/(?:open|play)\\.spotify\\.com\\/(?:intl-[a-z]{2}\\/)?(embed\\/)?(track|album|playlist|artist|episode|show|audiobook|chapter)\\/([A-Za-z0-9]+)/i);
        if (m) return 'https://open.spotify.com/embed/' + m[2].toLowerCase() + '/' + m[3];
        return '';
    }
    function scParse(raw) {
        if (/w\\.soundcloud\\.com\\/player/i.test(raw) && /[?&]url=/.test(raw)) return raw;
        if (!/(^|\\/\\/|\\.)soundcloud\\.com\\//i.test(raw)) return '';
        return 'https://w.soundcloud.com/player/?url=' + enc(raw) + '&color=%23ff5500&auto_play=true&hide_related=true&show_comments=false&show_user=true&show_reposts=false&show_teaser=false&visual=false';
    }
    function ymParse(raw) {
        var m = raw.match(/music\\.yandex\\.[a-z]+\\/iframe\\/(?:#\\/)?(.+)$/i);
        if (m) return 'https://music.yandex.ru/iframe/' + m[1];
        if (!/(music\\.yandex\\.|yandex\\.[a-z]+\\/music)/i.test(raw)) return '';
        var host = 'https://music.yandex.ru';
        if ((m = raw.match(/\\/album\\/(\\d+)\\/track\\/(\\d+)/))) return host + '/iframe/track/' + m[2] + '/' + m[1];
        if ((m = raw.match(/\\/album\\/(\\d+)/))) return host + '/iframe/album/' + m[1];
        if ((m = raw.match(/\\/users\\/([^\\/?#]+)\\/playlists\\/(\\d+)/))) return host + '/iframe/playlist/' + m[1] + '/' + m[2];
        if ((m = raw.match(/\\/playlists\\/([^\\/?#]+)\\/(\\d+)/))) return host + '/iframe/playlist/' + m[1] + '/' + m[2];
        if ((m = raw.match(/\\/artist\\/(\\d+)/))) return host + '/iframe/artist/' + m[1];
        if ((m = raw.match(/\\/track\\/(\\d+)/))) return host + '/iframe/track/' + m[1] + '/';
        return '';
    }
    function parse(raw) {
        raw = norm(raw);
        if (!raw) return '';
        if (S === 'sp') return spParse(raw);
        if (S === 'sc') return scParse(raw);
        if (S === 'ym') return ymParse(raw);
        return ytParse(raw);
    }
    function stopEmbed() {
        try { iframe.src = 'about:blank'; } catch (e) {}
        iframe.hidden = true;
        empty.hidden = false;
        embedUrl = '';
        paused = false;
        media(false);
    }
    function back() { if (embedUrl) { stopEmbed(); setNote(CFG.hint, false); } }
    function play(raw) {
        raw = String(raw == null ? input.value : raw).trim();
        if (!raw) { setNote(CFG.hint, true); try { input.focus(); } catch (e) {} return false; }
        var url = parse(raw);
        if (!url) { setNote(CFG.bad, true); return false; }
        save(raw);
        embedUrl = url;
        empty.hidden = true;
        iframe.hidden = false;
        setNote(CFG.hint, false);
        title = CFG.name;
        iframe.src = url;
        paused = false;
        media(true, CFG.name);
        return true;
    }
    function post(action) {
        try {
            var w = iframe.contentWindow;
            if (!w) return;
            if (S === 'sc') w.postMessage(JSON.stringify({ method: action === 'pause' ? 'pause' : 'play' }), '*');
            else w.postMessage(JSON.stringify({ event: 'command', func: action === 'pause' ? 'pauseVideo' : 'playVideo', args: [] }), '*');
        } catch (e) {}
    }
    function command(cmd) {
        if (!embedUrl) return;
        if (cmd === 'back') { back(); return; }
        if (cmd === 'toggle' || cmd === 'pause') {
            if (!CFG.control) { setNote('Пауза недоступна: управляйте воспроизведением в самом плеере, а кнопка «Стоп» закроет его.', true); return; }
            if (cmd === 'pause' && paused) return;
            paused = cmd === 'pause' ? true : !paused;
            post(paused ? 'pause' : 'play');
            media(!paused);
            setNote(paused ? 'Пауза.' : 'Играет.', false);
        }
    }
    function openUrl(u) {
        var b = bridge();
        if (b && b.open) { try { b.open(u); return; } catch (e) {} }
        try { window.open(u, '_blank', 'noopener'); } catch (e) {}
    }
    document.getElementById('play').onclick = function () { play(); };
    input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); play(); }
        if (e.key === 'Escape') { try { input.blur(); } catch (err) {} }
    });
    document.getElementById('openSite').onclick = function () { openUrl(norm(input.value) || CFG.site); };
    document.getElementById('openLink').onclick = function () {
        var raw = norm(input.value);
        if (!raw) { setNote(CFG.hint, true); return; }
        openUrl(raw);
    };
    document.getElementById('clear').onclick = function () { input.value = ''; save(''); stopEmbed(); setNote(CFG.hint, false); };
    window.m34App = {
        play: play,
        command: command,
        back: back,
        stop: function () { stopEmbed(); playing = false; }
    };
    var saved = load();
    if (saved) input.value = saved;
    setNote(CFG.hint, false);
})();
<\/script>
</body>
</html>`;
  }

  /* ===== Mod by niwori. Based on Minus 34 by mamon.xx. ===== */
  /* Телефон iPhone XS: UI, стили, приложения, Pioneer-вкладки (из phone_ui_and_logic.js) */
  function createMusicPhone() {
    /* Browser port (Sever Mods): Electron-проверки протокола убраны. */
    const ipcRenderer = m34Ipc;
    if (!document.documentElement) return;
    if (document.getElementById('m34-music-root')) {
        return;
    }
    const applications = {
        sp: 'Spotify',
        sc: 'SoundCloud',
        yt: 'YouTube',
        ytm: 'YouTube Music',
        ym: 'Яндекс Музыка',
        radio: 'Онлайн-радио'
    };
    const ICONS = {
        play:
            '<svg viewBox="0 0 24 24">' +
            '<path d="M8 5v14l11-7z"/></svg>',
        pause:
            '<svg viewBox="0 0 24 24">' +
            '<path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/>' +
            '</svg>'
    };
    const OPEN_MS = 340;
    const CLOSE_MS = 260;
    let phoneOpen = false;
    let shown = false;
    let phoneAnimating = false;
    let animToken = 0;
    let phoneAnim = null;
    let screen = 'home';
    let service = null;
    let tab = 'player';
    let connected = false;
    let patchReady = false;
    let auxActive = false;
    let launcherPlaying = false;
    let toastTimer = null;
    let layoutFrame = null;
    let lastRect = '';
    let lastMix = '';
    let lastFace = '';
    let lastLibrary = '';
    let seeking = false;
    let local = {
        title: '',
        playing: false,
        time: 0,
        duration: 0,
        gain: 45,
        volume: 0.36,
        master: 0.8,
        muted: false,
        preset: {},
        bypass: false,
        graph: '',
        level: 0,
        peak: 0,
        count: 0,
        index: -1,
        busy: false
    };
    let media = {
        title: '',
        playing: false,
        time: 0,
        duration: 0
    };
    const root = document.createElement('div');
    root.id = 'm34-music-root';
    root.style.cssText = `
        all:initial!important;
        position:fixed!important;
        width:0!important;
        height:0!important;
        top:0!important;
        left:0!important;
        overflow:visible!important;
        pointer-events:none!important;
        z-index:2147483647!important;
    `;
    document.documentElement.appendChild(root);
    const shadow = root.attachShadow({
        mode: 'closed'
    });
    // ========================================================
    // 3. ИНТЕРФЕЙС
    // ========================================================
    shadow.innerHTML = `
<style>
* {
    box-sizing:border-box;
    font-family:"Segoe UI",Arial,sans-serif;
    user-select:none;
    -webkit-tap-highlight-color:transparent;
}
[hidden] {
    display:none!important;
}
button {
    border:0;
    outline:0;
    cursor:pointer;
    color:white;
    background:#ffffff12;
    font-family:inherit;
    border-radius:11px;
    transition:
        background .15s,
        filter .15s,
        transform .12s;
    -webkit-app-region:no-drag;
}
button:hover {
    filter:brightness(1.2);
}
button:active {
    transform:scale(.96);
}
button:disabled {
    opacity:.35;
    cursor:default;
}
input {
    font-family:inherit;
    color:white;
}
input[type=range] {
    margin:0;
    accent-color:#ff593f;
    cursor:pointer;
    min-width:0;
}
::-webkit-scrollbar {
    width:3px;
}
::-webkit-scrollbar-thumb {
    background:#ffffff35;
    border-radius:10px;
}
/* ========================================================= */
/* КНОПКА ВЫЗОВА */
/* ========================================================= */
#launcher {
    position:fixed;
    left:18px;
    bottom:16px;
    width:48px;
    height:48px;
    padding:0;
    display:grid;
    place-items:center;
    color:#ffb066;
    border-radius:15px;
    background:
        radial-gradient(
            circle at 30% 18%,
            #3d2d20,
            #15100c 72%
        );
    border:1px solid #ffa04a47;
    box-shadow:
        0 8px 24px #000a,
        0 0 14px #ff8a2a2e,
        inset 0 1px 1px #ffd2a026;
    pointer-events:auto;
    transition:
        box-shadow .25s,
        border-color .25s,
        color .25s,
        transform .12s,
        filter .15s;
}
#launcher:hover {
    border-color:#ffb36b99;
    color:#ffc88f;
    box-shadow:
        0 8px 24px #000a,
        0 0 22px #ff8a2a66,
        inset 0 1px 1px #ffd2a026;
}
#launcher .ic {
    grid-area:1 / 1;
    width:24px;
    height:24px;
    transition:opacity .2s,transform .25s;
}
#launcher .ic-close {
    opacity:0;
    transform:rotate(-60deg) scale(.6);
}
#launcher.open .ic-phone {
    opacity:0;
    transform:rotate(60deg) scale(.6);
}
#launcher.open .ic-close {
    opacity:1;
    transform:none;
}
#launcher.playing {
    animation:launcherGlow 2.4s ease-in-out infinite;
}
#launcher.tap {
    animation:launcherTap .5s ease-out;
}
#launcher .tip {
    position:absolute;
    left:60px;
    top:50%;
    transform:translate(-6px,-50%);
    white-space:nowrap;
    padding:7px 11px;
    border-radius:10px;
    font-size:11px;
    letter-spacing:1.4px;
    color:#ffd7b0;
    background:#14100cf2;
    border:1px solid #ffa04a40;
    box-shadow:0 6px 20px #0008;
    opacity:0;
    pointer-events:none;
    transition:opacity .18s,transform .18s;
}
#launcher .tip b {
    color:#ff9a3d;
    margin-right:6px;
}
#launcher:hover .tip {
    opacity:1;
    transform:translate(0,-50%);
}
#launcher.playing{animation:none !important}
#launcher.tap{animation:none !important}
#launcher .tip{animation:none !important}
@keyframes launcherGlow {
    0%,100% {
        box-shadow:
            0 8px 24px #000a,
            0 0 12px #ff8a2a33,
            inset 0 1px 1px #ffd2a026;
    }
    50% {
        box-shadow:
            0 8px 24px #000a,
            0 0 28px #ff8a2acc,
            0 0 0 4px #ff8a2a1f,
            inset 0 1px 1px #ffd2a026;
    }
}
@keyframes launcherTap {
    0% {
        transform:scale(1);
    }
    30% {
        transform:scale(.86);
        box-shadow:
            0 8px 24px #000a,
            0 0 10px #ff8a2a55;
    }
    62% {
        transform:scale(1.1);
        box-shadow:
            0 8px 24px #000a,
            0 0 0 8px #ff9a4a33,
            0 0 32px #ff8a2acc;
    }
    100% {
        transform:scale(1);
    }
}
/* ========================================================= */
/* ТЕЛЕФОН */
/* ========================================================= */
#phone {
    position:fixed;
    left:18px;
    bottom:76px;
    width:340px;
    height:680px;
    border:6px solid #292b31;
    border-radius:50px;
    background:#08090d;
    overflow:hidden;
    color:#fff;
    pointer-events:auto;
    transform-origin:left bottom;
    box-shadow:
        0 24px 75px #000a,
        0 0 0 1px #777982,
        inset 0 0 0 2px #030405;
}
.wallpaper {
    position:absolute;
    inset:0;
    overflow:hidden;
    background:#080b12;
}
.scene {
    position:absolute;
    inset:0;
    width:100%;
    height:100%;
}
.snow {
    position:absolute;
    left:0;
    right:0;
    top:-160px;
    bottom:0;
    pointer-events:none;
    opacity:.5;
    will-change:transform;
    background-size:160px 160px;
    background-image:
        radial-gradient(circle 1.8px at 18px 22px,#fff,#fff0),
        radial-gradient(circle 1.3px at 74px 96px,#fff,#fff0),
        radial-gradient(circle 2px at 122px 58px,#fff,#fff0),
        radial-gradient(circle 1.1px at 47px 134px,#fff,#fff0),
        radial-gradient(circle 1.5px at 140px 140px,#fff,#fff0),
        radial-gradient(circle 1.2px at 100px 12px,#fff,#fff0);
    animation:snowFall 9s linear infinite;
}
@keyframes snowFall {
    from {
        transform:translateY(0);
    }
    to {
        transform:translateY(160px);
    }
}
.vignette {
    position:absolute;
    inset:0;
    pointer-events:none;
    background:
        radial-gradient(
            ellipse at 50% 48%,
            transparent 38%,
            #00000080 100%
        ),
        linear-gradient(
            #000000a8,
            transparent 24%,
            transparent 60%,
            #000000b0
        );
}
.notch {
    position:absolute;
    top:0;
    left:50%;
    transform:translateX(-50%);
    width:157px;
    height:29px;
    border-radius:0 0 20px 20px;
    background:#030304;
    z-index:20;
    pointer-events:none;
}
.speaker {
    position:absolute;
    top:10px;
    left:48px;
    width:49px;
    height:5px;
    border-radius:10px;
    background:#24252a;
}
.camera {
    position:absolute;
    top:8px;
    right:31px;
    width:8px;
    height:8px;
    background:#14203b;
    border-radius:50%;
    box-shadow:0 0 0 1px #292c36;
}
#clock {
    position:absolute;
    top:9px;
    left:26px;
    font-size:13px;
    font-weight:650;
    letter-spacing:.2px;
    z-index:15;
    text-shadow:0 1px 3px #0009;
}
.status {
    position:absolute;
    right:22px;
    top:10px;
    height:14px;
    display:flex;
    align-items:center;
    gap:6px;
    z-index:15;
}
.sig {
    width:17px;
    height:11px;
}
.bat {
    width:26px;
    height:12px;
}
#home {
    position:absolute;
    inset:40px 14px 28px;
    display:flex;
    flex-direction:column;
    align-items:center;
}
#home:not([hidden]),
#pioneer:not([hidden]) {
    animation:screenIn .22s ease-out;
}
@keyframes screenIn {
    from {
        opacity:0;
        transform:translateY(6px);
    }
    to {
        opacity:1;
        transform:none;
    }
}
.temperature {
    font-size:54px;
    letter-spacing:-2px;
    line-height:58px;
    font-weight:200;
    text-shadow:0 0 26px #ffb06655,0 2px 8px #0008;
}
.subtitle {
    font-size:10px;
    letter-spacing:4px;
    color:#ffffffa6;
    margin-top:2px;
}
.env {
    display:flex;
    gap:7px;
    margin:10px 0 14px;
}
.chip {
    display:flex;
    align-items:center;
    gap:5px;
    padding:3px 9px 3px 7px;
    border-radius:11px;
    font-size:10px;
    color:#ffffffc4;
    background:#ffffff12;
    border:1px solid #ffffff16;
    backdrop-filter:blur(8px);
}
.chip svg {
    width:11px;
    height:11px;
}
.chip.dim {
    color:#ffffff88;
}
.apps {
    display:grid;
    grid-template-columns:repeat(3,86px);
    gap:12px 10px;
}
.app {
    display:flex;
    padding:0;
    align-items:center;
    flex-direction:column;
    background:none;
    gap:6px;
    font-size:10.5px;
    white-space:nowrap;
    color:#ffffffe8;
    text-shadow:0 1px 3px #000c;
}
.icon {
    position:relative;
    width:64px;
    height:64px;
    display:grid;
    place-items:center;
    border-radius:15px;
    box-shadow:
        0 8px 18px #0006,
        inset 0 1px 1px #ffffff40,
        inset 0 -1px 1px #0004;
}
.icon svg {
    display:block;
    width:38px;
    height:38px;
}
.sp {
    background:linear-gradient(145deg,#28ed78,#13a34c);
}
.sp svg {
    width:46px;
    height:46px;
}
.sc {
    background:linear-gradient(145deg,#ff9d2c,#ff4100);
}
.sc svg {
    width:42px;
    height:42px;
}
.yt {
    background:#fff;
}
.yt svg {
    width:44px;
    height:31px;
}
.ytm {
    background:linear-gradient(145deg,#303034,#09090b);
}
.ytm svg {
    width:46px;
    height:46px;
}
.ym {
    background:linear-gradient(145deg,#2c2c30,#050506);
}
.ym svg {
    width:46px;
    height:46px;
}
.radio {
    background:linear-gradient(145deg,#a16eff,#4b25c7);
}
.radio svg {
    width:42px;
    height:42px;
}
.pioneerIcon {
    background:
        radial-gradient(
            ellipse at 50% 125%,
            #ff8a2a88,
            transparent 70%
        ),
        linear-gradient(160deg,#27211b,#0c0b0a);
    color:#ff9a3d;
    font-size:14px;
    font-style:italic;
    font-weight:900;
    letter-spacing:-.6px;
    border:1px solid #ff9a3d44;
    text-shadow:0 0 10px #ff8a2a99;
}
.pioneerIcon:after {
    content:"";
    position:absolute;
    left:13px;
    right:13px;
    bottom:11px;
    height:2px;
    border-radius:2px;
    background:linear-gradient(
        90deg,
        transparent,
        #ff9a3d,
        transparent
    );
}
#widget {
    width:278px;
    padding:12px 14px;
    margin-top:16px;
    border-radius:22px;
    background:#181a2a73;
    border:1px solid #ffffff2b;
    box-shadow:
        0 10px 28px #0006,
        inset 0 1px 0 #ffffff22;
    backdrop-filter:blur(20px) saturate(1.4);
}
#widgetTitle {
    display:block;
    background:none;
    padding:0;
    width:100%;
    min-width:0;
    overflow:hidden;
    text-overflow:ellipsis;
    white-space:nowrap;
    font-size:14px;
    text-align:left;
    font-weight:650;
}
#widgetSource {
    font-size:11px;
    margin-top:4px;
    color:#cfcfe6;
    white-space:nowrap;
    overflow:hidden;
    text-overflow:ellipsis;
}
.transport {
    display:flex;
    justify-content:center;
    gap:18px;
    align-items:center;
    margin-top:11px;
}
.transport button {
    width:40px;
    height:40px;
    padding:0;
    display:grid;
    place-items:center;
    border-radius:50%;
    background:#ffffff14;
    border:1px solid #ffffff1c;
}
.transport button svg {
    display:block;
    width:18px;
    height:18px;
    fill:currentColor;
}
.transport .primary {
    width:46px;
    height:46px;
    color:#1b0e04;
    background:linear-gradient(145deg,#ffb066,#ff7a2a);
    border:0;
    box-shadow:0 4px 14px #ff7a2a55;
}
.transport .primary svg {
    width:21px;
    height:21px;
}
#resumeRow {
    display:flex;
    gap:6px;
    width:278px;
    margin-top:8px;
}
#resume {
    flex:1;
    height:32px;
    min-width:0;
    padding:0 10px;
    border-radius:16px;
    font-size:11px;
    background:#ffffff16;
    border:1px solid #ffffff14;
    overflow:hidden;
    text-overflow:ellipsis;
    white-space:nowrap;
    backdrop-filter:blur(10px);
}
#homeStop {
    width:46px;
    height:32px;
    padding:0;
    display:grid;
    place-items:center;
    border-radius:16px;
    background:#c9374c99;
    border:1px solid #ff7a8c44;
}
#homeStop svg {
    width:12px;
    height:12px;
    fill:#fff;
}
#slot {
    position:absolute;
    inset:43px 10px 59px;
    border-radius:26px;
    background:#101116;
    display:grid;
    place-items:center;
    color:#b4b6cb;
    overflow:hidden;
    font-size:13px;
}
/* ========================================================= */
/* НАВИГАЦИЯ iOS */
/* ========================================================= */
#webbar {
    position:absolute;
    left:12px;
    right:12px;
    bottom:23px;
    height:32px;
    display:flex;
    gap:6px;
    z-index:25;
}
#webbar button {
    height:32px;
    padding:0 8px;
    border-radius:16px;
    font-size:11px;
    font-weight:600;
    background:#ffffff1c;
    border:1px solid #ffffff14;
    backdrop-filter:blur(10px);
}
#webbar #back {
    flex:0 0 40px;
    padding:0;
    display:grid;
    place-items:center;
}
#webbar #back svg,
.navBtn svg {
    width:16px;
    height:16px;
}
#webbar #homeButton {
    flex:1;
}
#webbar #barPlay {
    flex:1.1;
}
#webbar #stop {
    flex:1;
    background:#c9374c99;
    border-color:#ff7a8c44;
}
#strip {
    position:absolute;
    left:0;
    right:0;
    bottom:0;
    height:22px;
    z-index:30;
    cursor:pointer;
    touch-action:none;
}
#strip i {
    position:absolute;
    left:50%;
    bottom:6px;
    transform:translateX(-50%);
    width:112px;
    height:4px;
    border-radius:4px;
    background:#ffffffd9;
    transition:width .15s,background .15s;
}
#strip:hover i {
    width:128px;
    background:#fff;
}
#edge {
    position:absolute;
    left:0;
    top:64px;
    bottom:24px;
    width:14px;
    z-index:28;
    touch-action:none;
}
#toast {
    position:fixed;
    bottom:15px;
    left:79px;
    max-width:min(480px,calc(100vw - 100px));
    padding:12px 17px;
    color:white;
    background:#11141df7;
    border:1px solid #ffffff25;
    border-radius:14px;
    font-size:13px;
    pointer-events:none;
    box-shadow:0 8px 32px #0006;
}
/* ========================================================= */
/* PIONEER */
/* ========================================================= */
#pioneer {
    position:absolute;
    inset:40px 8px 26px;
    display:flex;
    flex-direction:column;
    background:
        radial-gradient(
            ellipse at top right,
            #3b1b1b,
            transparent 45%
        ),
        linear-gradient(160deg,#1a1c21,#0b0c10);
    border:1px solid #ffffff14;
    border-radius:26px;
    overflow:hidden;
}
.pHead {
    padding:15px 15px 12px;
    display:flex;
    justify-content:space-between;
    align-items:center;
}
.pLeft {
    display:flex;
    align-items:center;
    gap:10px;
}
.navBtn {
    width:30px;
    height:30px;
    padding:0;
    display:grid;
    place-items:center;
    border-radius:50%;
    background:#ffffff14;
}
.brand {
    font-size:24px;
    font-style:italic;
    letter-spacing:-1.5px;
    font-weight:900;
}
.model {
    color:#a0a0a9;
    font-size:10px;
    letter-spacing:1.5px;
}
#connection {
    color:#ffb076;
    font-size:10px;
    font-weight:650;
    max-width:105px;
    text-align:right;
}
.pContent {
    flex:1;
    overflow-y:auto;
    min-height:0;
    padding:0 14px 13px;
}
.sectionTitle {
    margin:15px 0 11px;
    font-weight:700;
    color:#ff826f;
    font-size:11px;
    letter-spacing:1.6px;
    text-transform:uppercase;
}
.lcd {
    padding:15px;
    border-radius:16px;
    background:
        linear-gradient(160deg,#15202a,#080e13);
    border:1px solid #a4c4e42b;
    box-shadow:inset 0 3px 15px #0009;
    color:#d7edff;
}
.lcdTop {
    display:flex;
    justify-content:space-between;
    color:#9db4c9;
    font-size:11px;
}
#track {
    margin:15px 0;
    min-height:44px;
    max-height:70px;
    overflow:hidden;
    overflow-wrap:anywhere;
    font-size:17px;
    line-height:22px;
    font-weight:650;
    color:#e1ecf5;
}
#meter {
    display:flex;
    gap:3px;
    height:14px;
    margin:9px 0 12px;
}
#meter i {
    flex:1;
    border-radius:2px;
    background:#ffffff0e;
}
#meter i.lit {
    background:#b7deff;
    box-shadow:0 0 5px #77bfff55;
}
#meter i.hold {
    background:#ff815e;
}
#position {
    width:100%;
    accent-color:#c0d9ee;
}
.times {
    display:flex;
    justify-content:space-between;
    font-size:10px;
    color:#aec6da;
    margin-top:6px;
}
.largeControls {
    display:flex;
    gap:10px;
    margin:15px 0;
}
.largeControls button {
    height:47px;
    flex:1;
    font-size:20px;
    border-radius:14px;
}
.largeControls .primary {
    background:linear-gradient(145deg,#ff6546,#d62928);
    flex:1.5;
}
.volumeBox {
    padding:13px;
    background:#ffffff08;
    border:1px solid #ffffff0f;
    border-radius:14px;
}
.rowTitle {
    display:flex;
    justify-content:space-between;
    font-size:12px;
    margin-bottom:10px;
}
#volume {
    width:100%;
}
#masterInfo {
    margin-top:6px;
    font-size:10px;
    color:#aaaab5;
}
.sources {
    display:flex;
    gap:6px;
}
.sources button {
    flex:1;
    font-weight:650;
    height:35px;
    font-size:11px;
    border:1px solid transparent;
}
.sources button.active {
    background:#ff543721;
    border-color:#ff624b;
    color:#ff9d8a;
}
#sourceInfo {
    margin-top:12px;
    color:#a1a2b0;
    font-size:11px;
    line-height:16px;
}
.tabs {
    display:flex;
    border-top:1px solid #ffffff12;
    background:#0b0c10;
    padding:8px 6px 10px;
    gap:3px;
}
.tabs button {
    padding:6px 2px;
    flex:1;
    display:flex;
    flex-direction:column;
    align-items:center;
    background:none;
    color:#92939e;
    font-size:10px;
    gap:3px;
}
.tabs button b {
    font-size:19px;
    font-weight:500;
}
.tabs button.active {
    color:#ff6b53;
    background:#ff5e3e11;
}
.action {
    width:100%;
    min-height:39px;
    padding:9px;
    margin-top:8px;
    font-size:12px;
    font-weight:600;
}
.red {
    background:linear-gradient(145deg,#f45e42,#c62a26);
}
#libraryList {
    margin-top:12px;
}
.libraryRow {
    display:flex;
    gap:6px;
    margin-bottom:6px;
}
.libraryRow .song {
    flex:1;
    min-width:0;
    text-align:left;
    overflow:hidden;
    text-overflow:ellipsis;
    white-space:nowrap;
    padding:10px;
    font-size:12px;
}
.libraryRow .remove {
    width:34px;
    color:#ff8377;
}
.libraryRow.active .song {
    background:#ff553325;
    color:#ff9e8b;
}
#libraryCount,
#libraryNotice {
    margin:11px 0;
    color:#a9aab8;
    font-size:11px;
}
.tuning {
    padding:12px;
    background:#ffffff07;
    border:1px solid #ffffff0e;
    border-radius:14px;
    margin-bottom:10px;
}
.tuneRow {
    margin-bottom:17px;
}
.tuneRow:last-child {
    margin-bottom:0;
}
.tuneTop {
    display:flex;
    justify-content:space-between;
    align-items:center;
    margin-bottom:7px;
    font-size:12px;
}
.tuneTop output {
    color:#ff8a75;
    font-weight:650;
}
.tuneRow input {
    width:100%;
}
.presetButtons {
    display:grid;
    grid-template-columns:1fr 1fr;
    gap:7px;
}
.presetButtons button {
    height:37px;
    padding:5px;
    font-size:11px;
}
.note {
    color:#a5a5b3;
    font-size:11px;
    margin:12px 0;
    line-height:16px;
}
#dspNotice {
    font-size:11px;
    color:#ffbc80;
    margin-bottom:9px;
    line-height:16px;
}
#diagnostic {
    margin-top:12px;
    color:#80818e;
    font-size:10px;
    line-height:16px;
}
</style>
<button id="launcher" aria-label="Телефон — F8">
    <svg class="ic ic-phone" viewBox="0 0 24 24">
        <rect
            x="6.5"
            y="2.5"
            width="11"
            height="19"
            rx="3"
            fill="none"
            stroke="currentColor"
            stroke-width="1.7"
        />
        <path
            d="M10 5.3h4"
            stroke="currentColor"
            stroke-width="1.5"
            stroke-linecap="round"
        />
        <path
            d="M10.5 18.6h3"
            stroke="currentColor"
            stroke-width="1.5"
            stroke-linecap="round"
        />
    </svg>
    <svg class="ic ic-close" viewBox="0 0 24 24">
        <path
            d="M6 6l12 12M18 6L6 18"
            stroke="currentColor"
            stroke-width="2.2"
            stroke-linecap="round"
            fill="none"
        />
    </svg>
    <span class="tip"><b>F8</b>MUSIC SYSTEM</span>
</button>
<div id="phone" hidden>
    <div class="wallpaper">
        <svg
            class="scene"
            viewBox="0 0 328 668"
            preserveAspectRatio="xMidYMid slice"
            aria-hidden="true"
        >
            <defs>
                <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stop-color="#04060e"/>
                    <stop offset=".35" stop-color="#0b1330"/>
                    <stop offset=".65" stop-color="#1d2650"/>
                    <stop offset="1" stop-color="#40335c"/>
                </linearGradient>
                <linearGradient id="ground" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stop-color="#2b3556"/>
                    <stop offset="1" stop-color="#0d1122"/>
                </linearGradient>
                <linearGradient id="road" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stop-color="#1d243c"/>
                    <stop offset="1" stop-color="#070a14"/>
                </linearGradient>
                <radialGradient id="horizon" cx=".5" cy=".5" r=".5">
                    <stop offset="0" stop-color="#ff9a4a" stop-opacity=".38"/>
                    <stop offset="1" stop-color="#ff9a4a" stop-opacity="0"/>
                </radialGradient>
                <radialGradient id="tail" cx=".5" cy=".5" r=".5">
                    <stop offset="0" stop-color="#ff4a2a" stop-opacity=".75"/>
                    <stop offset="1" stop-color="#ff4a2a" stop-opacity="0"/>
                </radialGradient>
                <path
                    id="pine"
                    d="M0 -64 L11 -44 L6 -44 L15 -26 L8 -26 L19 -6 L3 -6 L3 0 L-3 0 L-3 -6 L-19 -6 L-8 -26 L-15 -26 L-6 -44 L-11 -44 Z"
                />
            </defs>
            <rect width="328" height="412" fill="url(#sky)"/>
            <g fill="#fff">
                <circle cx="26" cy="58" r=".9" opacity=".8"/>
                <circle cx="64" cy="112" r=".7" opacity=".6"/>
                <circle cx="102" cy="40" r="1" opacity=".85"/>
                <circle cx="148" cy="92" r=".7" opacity=".6"/>
                <circle cx="196" cy="48" r=".9" opacity=".8"/>
                <circle cx="236" cy="130" r=".7" opacity=".55"/>
                <circle cx="274" cy="70" r="1" opacity=".85"/>
                <circle cx="302" cy="150" r=".7" opacity=".5"/>
                <circle cx="40" cy="190" r=".6" opacity=".45"/>
                <circle cx="124" cy="176" r=".7" opacity=".5"/>
                <circle cx="256" cy="216" r=".6" opacity=".45"/>
                <circle cx="176" cy="22" r=".8" opacity=".7"/>
            </g>
            <ellipse cx="164" cy="412" rx="180" ry="52" fill="url(#horizon)"/>
            <rect y="410" width="328" height="258" fill="url(#ground)"/>
            <ellipse cx="164" cy="418" rx="150" ry="14" fill="#9fb2e6" opacity=".08"/>
            <path d="M160 410 L168 410 L296 668 L32 668 Z" fill="url(#road)"/>
            <path
                d="M160 410 L32 668 M168 410 L296 668"
                stroke="#8a9bc8"
                stroke-opacity=".32"
                stroke-width="2"
                fill="none"
            />
            <path
                d="M163 410 L112 668 M165 410 L216 668"
                stroke="#4a5778"
                stroke-opacity=".35"
                stroke-width="1.5"
                fill="none"
            />
            <g fill="#050811">
                <use href="#pine" transform="translate(6 416) scale(1.5)"/>
                <use href="#pine" transform="translate(30 422) scale(1.9)"/>
                <use href="#pine" transform="translate(54 414) scale(1.3)"/>
                <use href="#pine" transform="translate(78 413) scale(1)"/>
                <use href="#pine" transform="translate(100 412) scale(.8)"/>
                <use href="#pine" transform="translate(120 411) scale(.65)"/>
                <use href="#pine" transform="translate(138 411) scale(.5)"/>
                <use href="#pine" transform="translate(322 416) scale(1.5)"/>
                <use href="#pine" transform="translate(298 422) scale(1.9)"/>
                <use href="#pine" transform="translate(274 414) scale(1.3)"/>
                <use href="#pine" transform="translate(250 413) scale(1)"/>
                <use href="#pine" transform="translate(228 412) scale(.8)"/>
                <use href="#pine" transform="translate(208 411) scale(.65)"/>
                <use href="#pine" transform="translate(190 411) scale(.5)"/>
                <use href="#pine" transform="translate(2 604) scale(2.8)"/>
                <use href="#pine" transform="translate(326 612) scale(3)"/>
            </g>
            <ellipse cx="164" cy="602" rx="92" ry="32" fill="url(#tail)"/>
            <ellipse cx="164" cy="644" rx="46" ry="22" fill="url(#tail)" opacity=".35"/>
            <g transform="translate(164 600)">
                <ellipse cx="0" cy="23" rx="46" ry="5" fill="#000" opacity=".55"/>
                <path
                    d="M-38 21 L-38 -2 Q-38 -8 -32 -9 L32 -9 Q38 -8 38 -2 L38 21 Z"
                    fill="#090b13"
                />
                <path
                    d="M-27 -9 L-22 -26 Q-21 -28 -18 -28 L18 -28 Q21 -28 22 -26 L27 -9 Z"
                    fill="#0c0f18"
                />
                <path
                    d="M-22 -10 L-18.5 -24.5 L18.5 -24.5 L22 -10 Z"
                    fill="#1b2440"
                />
                <rect x="-36" y="-5" width="22" height="7" rx="2" fill="#ff3b2a"/>
                <rect x="14" y="-5" width="22" height="7" rx="2" fill="#ff3b2a"/>
                <rect x="-14" y="-3" width="28" height="2" fill="#7a1a14"/>
                <rect x="-10" y="6" width="20" height="7" rx="1" fill="#c9c9c9" opacity=".75"/>
                <rect x="-35" y="17" width="10" height="6" rx="1" fill="#04050a"/>
                <rect x="25" y="17" width="10" height="6" rx="1" fill="#04050a"/>
            </g>
        </svg>
        <div class="snow"></div>
        <div class="vignette"></div>
    </div>
    <div class="notch">
        <div class="speaker"></div>
        <div class="camera"></div>
    </div>
    <div id="clock">00:00</div>
    <div class="status">
        <svg class="sig" viewBox="0 0 18 12">
            <rect x="0" y="8" width="3" height="4" rx=".8" fill="#fff"/>
            <rect x="5" y="5.5" width="3" height="6.5" rx=".8" fill="#fff" opacity=".28"/>
            <rect x="10" y="3" width="3" height="9" rx=".8" fill="#fff" opacity=".28"/>
            <rect x="15" y="0" width="3" height="12" rx=".8" fill="#fff" opacity=".28"/>
        </svg>
        <svg class="bat" viewBox="0 0 27 12">
            <rect
                x=".5"
                y=".5"
                width="22"
                height="11"
                rx="3.2"
                fill="none"
                stroke="#fff"
                opacity=".45"
            />
            <rect x="2" y="2" width="17" height="8" rx="2" fill="#fff"/>
            <path
                d="M24.5 4v4c.9-.3 1.5-1.1 1.5-2s-.6-1.7-1.5-2z"
                fill="#fff"
                opacity=".5"
            />
        </svg>
    </div>
    <div id="home">
        <div class="temperature">−34°</div>
        <div class="subtitle">MUSIC SYSTEM</div>
        <div class="env">
            <span class="chip">
                <svg viewBox="0 0 16 16">
                    <path
                        d="M6.5 9.4V3a1.5 1.5 0 0 1 3 0v6.4a3 3 0 1 1-3 0z"
                        fill="none"
                        stroke="#ffb066"
                        stroke-width="1.4"
                    />
                    <circle cx="8" cy="11.5" r="1.3" fill="#ffb066"/>
                </svg>
                −24° за бортом
            </span>
            <span class="chip dim">
                <svg viewBox="0 0 16 16">
                    <rect x="1.5" y="9" width="2.4" height="4.5" rx=".6" fill="#fff" opacity=".7"/>
                    <rect x="6" y="6.5" width="2.4" height="7" rx=".6" fill="#fff" opacity=".3"/>
                    <rect x="10.5" y="4" width="2.4" height="9.5" rx=".6" fill="#fff" opacity=".3"/>
                    <path
                        d="M2 2.5l12 11"
                        stroke="#ff8f7a"
                        stroke-width="1.4"
                        stroke-linecap="round"
                    />
                </svg>
                Нет сети
            </span>
        </div>
        <div class="apps">
            <button class="app" data-service="sp">
                <div class="icon sp">
                    <svg viewBox="0 0 60 60">
                        <g
                            fill="none"
                            stroke="#092015"
                            stroke-linecap="round"
                        >
                            <path
                                d="M10 19 Q33 11 50 22"
                                stroke-width="6"
                            />
                            <path
                                d="M13 30 Q33 24 47 33"
                                stroke-width="5"
                            />
                            <path
                                d="M16 41 Q32 36 44 43"
                                stroke-width="4"
                            />
                        </g>
                    </svg>
                </div>
                Spotify
            </button>
            <button class="app" data-service="sc">
                <div class="icon sc">
                    <svg viewBox="0 0 24 24">
                        <path
                            fill="#fff"
                            d="M19.35 10.04A7.49 7.49 0 0 0 12 4C9.11 4 6.6 5.64 5.35 8.04A5.994 5.994 0 0 0 0 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-4.65-4.96z"
                        />
                    </svg>
                </div>
                SoundCloud
            </button>
            <button class="app" data-service="yt">
                <div class="icon yt">
                    <svg viewBox="0 0 48 34">
                        <rect width="48" height="34" rx="10" fill="#ff0000"/>
                        <path d="M19 9l14 8-14 8z" fill="#fff"/>
                    </svg>
                </div>
                YouTube
            </button>
            <button class="app" data-service="ytm">
                <div class="icon ytm">
                    <svg viewBox="0 0 48 48">
                        <circle cx="24" cy="24" r="22" fill="#f01826"/>
                        <circle
                            cx="24"
                            cy="24"
                            r="14"
                            fill="none"
                            stroke="#fff"
                            stroke-width="2.5"
                        />
                        <path d="M20 17.5l11 6.5-11 6.5z" fill="#fff"/>
                    </svg>
                </div>
                YouTube Music
            </button>
            <button class="app" data-service="ym">
                <div class="icon ym">
                    <svg viewBox="0 0 48 48">
                        <defs>
                            <linearGradient id="ymg" x1="0" y1="0" x2="1" y2="1">
                                <stop offset="0" stop-color="#ffdb4d"/>
                                <stop offset="1" stop-color="#ff3b30"/>
                            </linearGradient>
                        </defs>
                        <circle cx="24" cy="24" r="22" fill="url(#ymg)"/>
                        <circle cx="20" cy="32" r="5" fill="#111"/>
                        <rect x="24" y="12" width="3" height="20" fill="#111"/>
                        <path d="M27 12c7 1 9 5 8 10-2-3-5-4-8-4z" fill="#111"/>
                    </svg>
                </div>
                Яндекс Музыка
            </button>
            <button class="app" data-service="radio">
                <div class="icon radio">
                    <svg viewBox="0 0 48 48">
                        <rect x="7" y="16" width="34" height="23" rx="5" fill="#fff"/>
                        <path
                            d="M14 16L34 7"
                            stroke="#fff"
                            stroke-width="2.5"
                            stroke-linecap="round"
                        />
                        <circle cx="17" cy="27.5" r="6" fill="#6b3fe0"/>
                        <rect x="27" y="22" width="9" height="2.5" rx="1.2" fill="#6b3fe0"/>
                        <rect x="27" y="27" width="9" height="2.5" rx="1.2" fill="#6b3fe0"/>
                        <rect x="27" y="32" width="9" height="2.5" rx="1.2" fill="#6b3fe0"/>
                    </svg>
                </div>
                Онлайн-радио
            </button>
            <button class="app" id="pioneerApp">
                <div class="icon pioneerIcon">Pioneer</div>
                Pioneer
            </button>
        </div>
        <div id="widget">
            <button id="widgetTitle">
                Pioneer MVH-150UB
            </button>
            <div id="widgetSource">
                USB · Нет воспроизведения
            </div>
            <div class="transport">
                <button data-command="prev">
                    <svg viewBox="0 0 24 24">
                        <path d="M6 5h2v14H6zM20 5v14L9.5 12z"/>
                    </svg>
                </button>
                <button
                    class="primary"
                    id="widgetPlay"
                    data-command="toggle"
                    data-icon="play"
                >
                    <svg viewBox="0 0 24 24">
                        <path d="M8 5v14l11-7z"/>
                    </svg>
                </button>
                <button data-command="next">
                    <svg viewBox="0 0 24 24">
                        <path d="M16 5h2v14h-2zM4 5v14l10.5-7z"/>
                    </svg>
                </button>
            </div>
        </div>
        <div id="resumeRow" hidden>
            <button id="resume">Вернуться</button>
            <button id="homeStop" aria-label="Стоп">
                <svg viewBox="0 0 12 12">
                    <rect width="12" height="12" rx="2"/>
                </svg>
            </button>
        </div>
    </div>
    <div id="slot" hidden>
        Загрузка приложения…
    </div>
    <div id="pioneer" hidden>
        <div class="pHead">
            <div class="pLeft">
                <button
                    id="pioneerHome"
                    class="navBtn"
                    aria-label="Домой"
                >
                    <svg viewBox="0 0 24 24">
                        <path
                            d="M15 5l-7 7 7 7"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="2.4"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                        />
                    </svg>
                </button>
                <div>
                    <div class="brand">Pioneer</div>
                    <div class="model">MVH-150UB</div>
                </div>
            </div>
            <div id="connection">
                ПОДКЛЮЧЕНИЕ
            </div>
        </div>
        <div class="pContent" id="pContent">
            <section id="player">
                <div class="lcd">
                    <div class="lcdTop">
                        <span id="source">USB</span>
                        <span id="gainDisplay">45%</span>
                    </div>
                    <div id="track">
                        Нет выбранного трека
                    </div>
                    <div id="meter"></div>
                    <input
                        id="position"
                        type="range"
                        min="0"
                        max="1000"
                        value="0"
                    >
                    <div class="times">
                        <span id="elapsed">0:00</span>
                        <span id="duration">0:00</span>
                    </div>
                </div>
                <div class="largeControls">
                    <button data-command="prev">⏮</button>
                    <button
                        class="primary"
                        id="playerPlay"
                        data-command="toggle"
                    >▶</button>
                    <button data-command="next">⏭</button>
                </div>
                <div class="volumeBox">
                    <div class="rowTitle">
                        <span>🔊 Громкость Pioneer</span>
                        <span id="volumeText">45%</span>
                    </div>
                    <input
                        id="volume"
                        type="range"
                        min="0"
                        max="100"
                        step="1"
                        value="45"
                    >
                    <div id="masterInfo">
                        Общая громкость игры: 80%
                    </div>
                </div>
                <div class="sectionTitle">
                    Источник
                </div>
                <div class="sources">
                    <button id="usb">USB</button>
                    <button id="aux">AUX</button>
                    <button id="radioSource">RADIO</button>
                </div>
                <div id="sourceInfo"></div>
            </section>
            <section id="library" hidden>
                <div class="sectionTitle">
                    Локальная музыка
                </div>
                <button id="addMusic" class="action red">
                    ＋ Добавить музыку
                </button>
                <div id="libraryCount"></div>
                <div id="libraryList"></div>
                <div id="libraryNotice"></div>
                <div class="note">
                    Используется оригинальная библиотека
                    PioneerLocal.
                </div>
            </section>
            <section id="equalizer" hidden>
                <div class="sectionTitle">
                    Эквалайзер
                </div>
                <div id="dspNotice"></div>
                <div class="tuning" id="eqControls"></div>
                <div class="sectionTitle">
                    Пресеты
                </div>
                <div class="presetButtons">
                    <button id="factory">
                        Заводской
                    </button>
                    <button id="custom">
                        Мой звук
                    </button>
                    <button id="bassBoost">
                        Bass Boost
                    </button>
                    <button id="phonk">
                        Phonk
                    </button>
                    <button id="electronic">
                        Electronic
                    </button>
                    <button id="rock">
                        Rock
                    </button>
                </div>
                <button id="compare" class="action">
                    Сравнить с оригиналом
                </button>
                <button id="savePreset" class="action red">
                    Сохранить настройки
                </button>
                <div class="note" id="presetNotice"></div>
            </section>
            <section id="cabin" hidden>
                <div class="sectionTitle">
                    Сабвуфер в багажнике
                </div>
                <div class="tuning" id="subControls"></div>
                <div class="sectionTitle">
                    Акустика салона
                </div>
                <div class="tuning" id="cabinControls"></div>
                <button id="saveCabin" class="action red">
                    Сохранить настройки
                </button>
                <div class="note">
                    Регулировки используют оригинальную
                    аудиосистему Minus 34.
                </div>
                <div id="diagnostic">
                    Music Phone 4.1
                </div>
            </section>
        </div>
        <div class="tabs">
            <button data-tab="player" class="active">
                <b>▶</b>
                Плеер
            </button>
            <button data-tab="library">
                <b>☷</b>
                Музыка
            </button>
            <button data-tab="equalizer">
                <b>≋</b>
                EQ
            </button>
            <button data-tab="cabin">
                <b>◉</b>
                Салон
            </button>
        </div>
    </div>
    <div id="webbar" hidden>
        <button id="back" aria-label="Назад">
            <svg viewBox="0 0 24 24">
                <path
                    d="M15 5l-7 7 7 7"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2.4"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                />
            </svg>
        </button>
        <button id="homeButton">Меню</button>
        <button id="barPlay">Пауза</button>
        <button id="stop">Стоп</button>
    </div>
    <div id="edge" hidden></div>
    <div id="strip"><i></i></div>
</div>
<div id="toast" hidden></div>
`;
    // ========================================================
    // 4. ОБЩИЕ ФУНКЦИИ
    // ========================================================
    const get = id => shadow.getElementById(id);
    const phone = get('phone');
    const launcher = get('launcher');
    const slot = get('slot');
    m34Ipc.slot = slot;
    const meter = get('meter');
    const lights = Array.from(
        { length: 28 },
        () => meter.appendChild(
            document.createElement('i')
        )
    );
    function notify(text, duration = 4000) {
        clearTimeout(toastTimer);
        get('toast').textContent = String(text);
        get('toast').hidden = false;
        toastTimer = setTimeout(() => {
            get('toast').hidden = true;
        }, duration);
    }
    function updateClock() {
        const now = new Date();
        get('clock').textContent =
            String(now.getHours()).padStart(2, '0') +
            ':' +
            String(now.getMinutes()).padStart(2, '0');
    }
    updateClock();
    setInterval(updateClock, 1000);
    function formatTime(value) {
        const seconds = Math.max(
            0,
            Math.floor(Number(value) || 0)
        );
        return Math.floor(seconds / 60) +
            ':' +
            String(seconds % 60).padStart(2, '0');
    }
    function originalRoot() {
        return document.getElementById(
            'pioneer-player'
        )?.shadowRoot || null;
    }
    function original(id) {
        return originalRoot()?.getElementById(id) || null;
    }
    function originalClick(id) {
        const button = original(id);
        if (!button || button.disabled) {
            return false;
        }
        button.click();
        requestState();
        return true;
    }
    function originalRange(id, value) {
        const input = original(id);
        if (!input || input.disabled) {
            return false;
        }
        const number = Number(value);
        if (!Number.isFinite(number)) {
            return false;
        }
        input.value = String(number);
        input.dispatchEvent(
            new Event('input', {
                bubbles: true,
                composed: true
            })
        );
        return true;
    }
    function setWidgetPlay(playing) {
        const button = get('widgetPlay');
        const key = playing ? 'pause' : 'play';
        if (button.dataset.icon === key) return;
        button.dataset.icon = key;
        button.innerHTML = ICONS[key];
    }
    function pulseLauncher() {
        launcher.classList.remove('tap');
        void launcher.offsetWidth;
        launcher.classList.add('tap');
        setTimeout(() => {
            launcher.classList.remove('tap');
        }, 600);
    }
    function updateLauncher() {
        const playing = Boolean(
            media.playing || local.playing
        );
        if (playing === launcherPlaying) return;
        launcherPlaying = playing;
        launcher.classList.toggle('playing', playing);
    }
    // ========================================================
    // 5. СИММЕТРИЧНАЯ СВЯЗЬ С ОРИГИНАЛЬНЫМ PIONEER
    // ========================================================
    function requestState() {
        document.dispatchEvent(
            new Event('m34-pioneer-request')
        );
    }
    function pauseLocal() {
        document.dispatchEvent(
            new Event('m34-pioneer-pause-local')
        );
    }
    function updateMixer() {
        const mix = {
            volume: Math.max(
                0,
                Math.min(1, Number(local.volume) || 0)
            ),
            muted: Boolean(local.muted)
        };
        const signature = JSON.stringify(mix);
        if (signature === lastMix) return;
        lastMix = signature;
        ipcRenderer.send('m34:mix', mix);
    }
    function updateFace() {
        const face = {
            active: Boolean(service && auxActive),
            title:
                media.title ||
                applications[service] ||
                'PHONE AUX',
            playing: Boolean(media.playing),
            muted: Boolean(local.muted)
        };
        const signature = JSON.stringify(face);
        if (signature === lastFace) return;
        lastFace = signature;
        document.dispatchEvent(
            new CustomEvent('m34-pioneer-face', {
                detail: signature
            })
        );
    }
    function installOriginalUIHiding() {
        if (!patchReady || !connected) return;
        const player = originalRoot();
        if (!player) return;
        document.documentElement.setAttribute(
            'data-m34-pioneer-ready',
            '1'
        );
        if (!player.getElementById('m34-hide-original')) {
            const style = document.createElement('style');
            style.id = 'm34-hide-original';
            style.textContent = `
                #open {
                    display:none!important;
                }
            `;
            player.appendChild(style);
        }
        if (!document.getElementById('m34-hide-menu')) {
            const style = document.createElement('style');
            style.id = 'm34-hide-menu';
            style.textContent = `
                html[data-m34-pioneer-ready]
                [data-m34-original-pioneer="1"] {
                    display:none!important;
                }
            `;
            document.head.appendChild(style);
        }
    }
    document.addEventListener(
        'm34-pioneer-state',
        event => {
            try {
                const state = JSON.parse(event.detail);
                if (!state || typeof state !== 'object') {
                    return;
                }
                local = state;
                connected = true;
                installOriginalUIHiding();
                updateMixer();
                updateFace();
                if (phoneOpen) {
                    updatePlayer();
                }
            } catch {}
        }
    );
    document.addEventListener(
        'm34-pioneer-local-playing',
        () => {
            if (service) {
                ipcRenderer.send('m34:stop');
                service = null;
                auxActive = false;
                resetMedia();
                if (screen === 'web') {
                    screen = 'pioneer';
                    tab = 'player';
                }
                render();
            }
            requestState();
        }
    );
    document.addEventListener(
        'm34-open-pioneer',
        () => {
            if (phoneOpen && screen === 'pioneer') {
                hidePhone();
            } else {
                openPioneer();
            }
        }
    );
    // ========================================================
    // 6. МАСШТАБИРОВАНИЕ И АНИМАЦИЯ ТЕЛЕФОНА
    // ========================================================
    function updatePhoneScale() {
        const scale = Math.max(
            0.1,
            Math.min(
                1,
                (window.innerHeight - 88) / 680,
                (window.innerWidth - 30) / 340
            )
        );
        phone.style.transform = 'scale(' + scale + ')';
    }
    function getRect() {
        const r = slot.getBoundingClientRect();
        return {
            x: r.left,
            y: r.top,
            width: r.width,
            height: r.height,
            viewportWidth: window.innerWidth,
            viewportHeight: window.innerHeight,
            radius: 26 * r.width /
                Math.max(1, slot.offsetWidth)
        };
    }
    function syncLayout(force = false) {
        if (
            !phoneOpen ||
            phoneAnimating ||
            screen !== 'web' ||
            !service
        ) {
            return;
        }
        const rect = getRect();
        if (rect.width < 20 || rect.height < 20) {
            return;
        }
        const signature = JSON.stringify(rect);
        if (!force && signature === lastRect) return;
        lastRect = signature;
        ipcRenderer.send('m34:layout', rect);
    }
    function scheduleLayout() {
        if (layoutFrame !== null) return;
        layoutFrame = requestAnimationFrame(() => {
            layoutFrame = null;
            updatePhoneScale();
            syncLayout();
        });
    }
    function showWebNow() {
        if (
            !phoneOpen ||
            screen !== 'web' ||
            !service
        ) {
            return;
        }
        lastRect = '';
        ipcRenderer.send(
            'm34:show',
            service,
            getRect()
        );
        requestAnimationFrame(() => {
            syncLayout(true);
        });
    }
    function cancelPhoneAnim() {
        if (phoneAnim) {
            try {
                phoneAnim.cancel();
            } catch {}
            phoneAnim = null;
        }
    }
    function finishOpen(token) {
        if (token !== animToken || !phoneAnimating) {
            return;
        }
        phoneAnimating = false;
        cancelPhoneAnim();
        updatePhoneScale();
        showWebNow();
    }
    function finishClose(token) {
        if (token !== animToken || !phoneAnimating) {
            return;
        }
        phoneAnimating = false;
        phone.hidden = true;
        cancelPhoneAnim();
    }
    function playOpen() {
        const token = ++animToken;
        cancelPhoneAnim();
        phone.style.pointerEvents = '';
        phone.hidden = false;
        phoneAnimating = true;
        if (typeof phone.animate !== 'function') {
            phoneAnimating = false;
            return;
        }
        try {
            phoneAnim = phone.animate(
                [
                    {
                        opacity: 0,
                        translate: '0 64px',
                        rotate: '-2deg',
                        scale: '0.92'
                    },
                    {
                        opacity: 1,
                        translate: '0 0',
                        rotate: '0deg',
                        scale: '1'
                    }
                ],
                {
                    duration: OPEN_MS,
                    easing: 'cubic-bezier(.22,1,.36,1)'
                }
            );
            phoneAnim.onfinish = () => finishOpen(token);
        } catch {
            phoneAnimating = false;
            return;
        }
        setTimeout(() => finishOpen(token), OPEN_MS + 140);
    }
    function playClose() {
        const token = ++animToken;
        cancelPhoneAnim();
        phone.style.pointerEvents = 'none';
        phoneAnimating = true;
        if (typeof phone.animate !== 'function') {
            finishClose(token);
            return;
        }
        try {
            phoneAnim = phone.animate(
                [
                    {
                        opacity: 1,
                        translate: '0 0',
                        rotate: '0deg',
                        scale: '1'
                    },
                    {
                        opacity: 0,
                        translate: '0 64px',
                        rotate: '-2deg',
                        scale: '0.92'
                    }
                ],
                {
                    duration: CLOSE_MS,
                    easing: 'cubic-bezier(.4,0,.6,1)',
                    fill: 'forwards'
                }
            );
            phoneAnim.onfinish = () => finishClose(token);
        } catch {
            finishClose(token);
            return;
        }
        setTimeout(() => finishClose(token), CLOSE_MS + 140);
    }
    // ========================================================
    // 7. ОРИГИНАЛЬНЫЕ ПОЛЗУНКИ PIONEER
    // ========================================================
    const tuneDefinitions = [
        ['bass', '80 Гц — глубокий бас', 'eqControls'],
        ['low', '250 Гц — теплота', 'eqControls'],
        ['mid', '1000 Гц — середина', 'eqControls'],
        ['voice', '3150 Гц — вокал', 'eqControls'],
        ['air', '10000 Гц — высокие', 'eqControls'],
        ['sub', 'Мощность сабвуфера', 'subControls'],
        ['rattle', 'Дребезг обшивки', 'subControls'],
        ['threshold', 'Порог дребезга', 'subControls'],
        ['body', 'Резонанс кузова', 'cabinControls'],
        ['space', 'Отражения', 'cabinControls'],
        ['rear', 'Перед / Зад', 'cabinControls'],
        ['pan', 'Баланс L / R', 'cabinControls']
    ];
    const toneNames = [
        'bass',
        'low',
        'mid',
        'voice',
        'air'
    ];
    const tuningControls = new Map();
    for (const [id, title, container] of tuneDefinitions) {
        const row = document.createElement('div');
        row.className = 'tuneRow';
        const top = document.createElement('div');
        top.className = 'tuneTop';
        const label = document.createElement('span');
        label.textContent = title;
        const output = document.createElement('output');
        output.textContent = '—';
        const range = document.createElement('input');
        range.type = 'range';
        range.disabled = true;
        top.append(label, output);
        row.append(top, range);
        get(container).appendChild(row);
        tuningControls.set(id, {
            range,
            output
        });
        range.addEventListener('input', () => {
            const value = Number(range.value);
            if (originalRange('tune-' + id, value)) {
                output.textContent = formatTune(id, value);
                requestState();
            }
        });
        range.addEventListener('dblclick', () => {
            const target = original('tune-' + id);
            if (!target || target.disabled) return;
            target.dispatchEvent(
                new MouseEvent('dblclick', {
                    bubbles: true
                })
            );
            requestState();
        });
    }
    function formatTune(id, value) {
        if (toneNames.includes(id)) {
            return (
                (value > 0 ? '+' : '') +
                value +
                ' дБ'
            );
        }
        if (id === 'pan') {
            if (value === 0) return 'Центр';
            return (
                (value < 0 ? 'L ' : 'R ') +
                Math.abs(value) +
                '%'
            );
        }
        if (
            (id === 'sub' || id === 'rattle') &&
            value === 0
        ) {
            return 'Выкл.';
        }
        return value + '%';
    }
    function syncTuning() {
        for (const [id, control] of tuningControls) {
            const input = original('tune-' + id);
            if (!input) {
                control.range.disabled = true;
                continue;
            }
            control.range.min = input.min;
            control.range.max = input.max;
            control.range.step = input.step;
            control.range.disabled = input.disabled;
            if (shadow.activeElement !== control.range) {
                control.range.value = input.value;
            }
            control.output.textContent = formatTune(
                id,
                Number(input.value)
            );
        }
        get('custom').disabled =
            !original('customCab') ||
            original('customCab').disabled;
        get('compare').textContent = local.bypass
            ? 'Вернуть обработку Pioneer'
            : 'Сравнить с оригиналом';
        get('savePreset').disabled = Boolean(local.bypass);
        get('saveCabin').disabled = Boolean(local.bypass);
        get('presetNotice').textContent =
            original('feedback')?.textContent || '';
        get('dspNotice').textContent =
            auxActive
                ? 'AUX DIRECT: настройки DSP применяются к USB.'
                : local.bypass
                    ? 'Обработка Pioneer временно отключена.'
                    : 'Оригинальный эквалайзер Minus 34.';
    }
    const presets = {
        bassBoost: {
            bass: 6,
            low: 2,
            mid: 0,
            voice: 1,
            air: 1
        },
        phonk: {
            bass: 7,
            low: 2.5,
            mid: -1.5,
            voice: 1,
            air: 2
        },
        electronic: {
            bass: 4.5,
            low: 1.5,
            mid: -1,
            voice: 1.5,
            air: 3
        },
        rock: {
            bass: 3,
            low: 1,
            mid: 2,
            voice: 3,
            air: 1.5
        }
    };
    function applyPreset(name) {
        if (!connected) return;
        const preset = presets[name];
        if (!preset) return;
        for (const [id, value] of Object.entries(preset)) {
            originalRange('tune-' + id, value);
        }
        requestState();
        notify('Пресет применён.', 1800);
    }
    Object.keys(presets).forEach(name => {
        get(name).onclick = () => applyPreset(name);
    });
    get('factory').onclick = () => {
        originalClick('defaultCab');
    };
    get('custom').onclick = () => {
        originalClick('customCab');
    };
    get('compare').onclick = () => {
        originalClick('compare');
    };
    function savePreset() {
        if (!originalClick('keep')) {
            notify('Сохранение сейчас недоступно.');
            return;
        }
        notify(
            original('feedback')?.textContent ||
            'Команда сохранения отправлена.',
            2500
        );
    }
    get('savePreset').onclick = savePreset;
    get('saveCabin').onclick = savePreset;
    // ========================================================
    // 8. БИБЛИОТЕКА USB
    // ========================================================
    function updateLibrary(force = false) {
        const list = original('list');
        if (!list) return;
        const rows = Array.from(
            list.querySelectorAll('li')
        );
        const signature = JSON.stringify([
            local.index,
            rows.map(row =>
                row.querySelector('button')?.textContent || ''
            )
        ]);
        get('libraryNotice').textContent =
            original('notice')?.textContent || '';
        get('libraryCount').textContent =
            'Композиции: ' + rows.length;
        if (!force && signature === lastLibrary) {
            return;
        }
        lastLibrary = signature;
        const target = get('libraryList');
        target.replaceChildren();
        if (!rows.length) {
            const empty = document.createElement('div');
            empty.className = 'note';
            empty.textContent =
                'Плейлист пуст. Добавь MP3, WAV, FLAC ' +
                'или другой поддерживаемый аудиофайл.';
            target.appendChild(empty);
            return;
        }
        rows.forEach((row, index) => {
            const buttons = row.querySelectorAll('button');
            const song = buttons[0];
            const remove = buttons[1];
            if (!song) return;
            const item = document.createElement('div');
            item.className = 'libraryRow';
            item.classList.toggle(
                'active',
                index === local.index
            );
            const play = document.createElement('button');
            play.className = 'song';
            play.textContent =
                (
                    index === local.index &&
                    local.playing
                        ? '▶ '
                        : String(index + 1)
                            .padStart(2, '0') + '  '
                ) +
                song.textContent;
            play.title = song.textContent;
            play.onclick = () => {
                useUSB();
                const currentRows = original('list')
                    ?.querySelectorAll('li');
                currentRows?.[index]
                    ?.querySelector('button')
                    ?.click();
                requestState();
                setTimeout(() => {
                    updateLibrary(true);
                }, 150);
            };
            item.appendChild(play);
            if (remove) {
                const del = document.createElement('button');
                del.className = 'remove';
                del.textContent = '×';
                del.title = 'Удалить из плейлиста';
                del.onclick = () => {
                    const currentRows = original('list')
                        ?.querySelectorAll('li');
                    currentRows?.[index]
                        ?.querySelectorAll('button')[1]
                        ?.click();
                    requestState();
                    setTimeout(() => {
                        updateLibrary(true);
                    }, 120);
                };
                item.appendChild(del);
            }
            target.appendChild(item);
        });
    }
    get('addMusic').onclick = () => {
        if (!originalClick('add')) {
            notify('Оригинальный проигрыватель ещё не готов.');
        }
    };
    // ========================================================
    // 9. ИСТОЧНИКИ И ВОСПРОИЗВЕДЕНИЕ
    // ========================================================
    function resetMedia() {
        media = {
            title: '',
            playing: false,
            time: 0,
            duration: 0
        };
        lastFace = '';
        updateFace();
    }
    function useUSB() {
        if (service) {
            ipcRenderer.send('m34:stop');
            service = null;
        }
        auxActive = false;
        resetMedia();
        requestState();
        render();
    }
    function sendCommand(command, value) {
        if (service && auxActive) {
            ipcRenderer.send(
                'm34:command',
                command,
                value
            );
            return;
        }
        if (!connected) {
            notify('Pioneer ещё не подключён.');
            return;
        }
        if (command === 'toggle') {
            if (!local.count) {
                openPioneer('library');
                notify('Сначала добавь музыку.', 2200);
                return;
            }
            originalClick('toggle');
        }
        if (command === 'next') {
            originalClick('next');
        }
        if (command === 'prev') {
            originalClick('back');
        }
        if (command === 'pause') {
            pauseLocal();
        }
        if (command === 'seek') {
            originalRange(
                'seek',
                Math.round(value * 1000)
            );
        }
        requestState();
    }
    function activateAux() {
        if (!service) return;
        auxActive = true;
        if (local.playing) {
            pauseLocal();
        }
        updateFace();
        if (phoneOpen) {
            updatePlayer();
        }
    }
    function updatePlayer() {
        const remote = Boolean(service && auxActive);
        const state = remote ? media : local;
        const source = remote
            ? service === 'radio'
                ? 'RADIO'
                : 'AUX'
            : 'USB';
        const title = state.title ||
            (
                remote
                    ? applications[service]
                    : 'Нет выбранного трека'
            );
        const live = remote && service === 'radio';
        get('source').textContent = remote
            ? source + ' • ' + applications[service]
            : source;
        get('track').textContent = title;
        get('widgetTitle').textContent =
            state.title ||
            (
                remote
                    ? applications[service]
                    : 'Pioneer MVH-150UB'
            );
        get('widgetSource').textContent =
            source +
            ' · ' +
            (
                local.muted
                    ? 'Звук выключен'
                    : state.playing
                        ? 'Воспроизведение'
                        : 'Пауза'
            ) +
            ' · ' +
            local.gain +
            '%';
        setWidgetPlay(Boolean(state.playing));
        get('playerPlay').textContent =
            state.playing ? 'Ⅱ' : '▶';
        get('barPlay').textContent =
            service && media.playing ? 'Пауза' : 'Играть';
        get('gainDisplay').textContent =
            local.muted ? 'MUTE' : local.gain + '%';
        get('volumeText').textContent = local.gain + '%';
        if (shadow.activeElement !== get('volume')) {
            get('volume').value = String(local.gain);
        }
        get('volume').disabled = !connected;
        get('masterInfo').textContent =
            local.muted
                ? 'Общий звук выключен • M'
                : 'Общая громкость игры: ' +
                    Math.round(local.master * 100) +
                    '%';
        const duration = Number(state.duration) || 0;
        const time = Number(state.time) || 0;
        get('elapsed').textContent =
            live ? 'LIVE' : formatTime(time);
        get('duration').textContent =
            live ? 'ЭФИР' : formatTime(duration);
        get('position').disabled =
            live ||
            !duration ||
            !Number.isFinite(duration);
        if (!seeking && shadow.activeElement !== get('position')) {
            get('position').value =
                duration > 0
                    ? String(
                        Math.round(
                            1000 * Math.min(1, time / duration)
                        )
                    )
                    : '0';
        }
        const level = remote ? 0 : local.level;
        const peak = remote ? 0 : local.peak;
        lights.forEach((light, index) => {
            light.className =
                index < level
                    ? 'lit'
                    : index + 1 === peak
                        ? 'hold'
                        : '';
        });
        get('usb').classList.toggle(
            'active',
            source === 'USB'
        );
        get('aux').classList.toggle(
            'active',
            source === 'AUX'
        );
        get('radioSource').classList.toggle(
            'active',
            source === 'RADIO'
        );
        if (!connected) {
            get('connection').textContent = 'НЕТ СВЯЗИ';
            get('connection').style.color = '#ff796b';
        } else if (remote) {
            get('connection').textContent = 'AUX DIRECT';
            get('connection').style.color = '#ffbd75';
        } else if (local.bypass) {
            get('connection').textContent = 'BYPASS';
            get('connection').style.color = '#ffbd75';
        } else if (local.graph === 'running') {
            get('connection').textContent = '● DSP';
            get('connection').style.color = '#74eca3';
        } else {
            get('connection').textContent = '● USB READY';
            get('connection').style.color = '#74eca3';
        }
        get('sourceInfo').textContent = remote
            ? 'Интернет-источник. Громкость — через Pioneer. ' +
                'Обработка салона для этого источника ' +
                'не подключена.'
            : local.error
                ? local.error
                : 'Оригинальная аудиосистема Minus 34.';
        if (screen === 'pioneer') {
            if (tab === 'library') {
                updateLibrary();
            }
            if (tab === 'equalizer' || tab === 'cabin') {
                syncTuning();
            }
        }
    }
    get('volume').addEventListener('input', () => {
        const value = Number(get('volume').value);
        get('volumeText').textContent = value + '%';
        originalRange('gain', value);
        requestState();
    });
    get('position').addEventListener('input', () => {
        seeking = true;
    });
    get('position').addEventListener('change', () => {
        seeking = false;
        sendCommand(
            'seek',
            Number(get('position').value) / 1000
        );
    });
    get('position').addEventListener('blur', () => {
        seeking = false;
    });
    shadow.querySelectorAll('[data-command]')
        .forEach(button => {
            button.onclick = () => {
                sendCommand(button.dataset.command);
            };
        });
    get('usb').onclick = () => {
        useUSB();
        if (!local.count) {
            switchTab('library');
        }
    };
    get('aux').onclick = () => {
        if (service && service !== 'radio') {
            openService(service);
        } else {
            goHome();
            notify(
                'В браузере доступно Онлайн-радио ' +
                '(USB-плеер — в приложении Pioneer).',
                3500
            );
        }
    };
    get('radioSource').onclick = () => {
        openService('radio');
    };
    // ========================================================
    // 10. НАВИГАЦИЯ
    // ========================================================
    function switchTab(nextTab) {
        const tabs = [
            'player',
            'library',
            'equalizer',
            'cabin'
        ];
        if (!tabs.includes(nextTab)) return;
        tab = nextTab;
        tabs.forEach(id => {
            get(id).hidden = id !== tab;
        });
        shadow.querySelectorAll('[data-tab]')
            .forEach(button => {
                button.classList.toggle(
                    'active',
                    button.dataset.tab === tab
                );
            });
        get('pContent').scrollTop = 0;
        if (tab === 'library') {
            updateLibrary(true);
        }
        if (tab === 'equalizer' || tab === 'cabin') {
            syncTuning();
        }
        requestState();
        updatePlayer();
    }
    shadow.querySelectorAll('[data-tab]')
        .forEach(button => {
            button.onclick = () => {
                switchTab(button.dataset.tab);
            };
        });
    function updateFocusState() {
        document.documentElement.toggleAttribute(
            'data-m34-phone-web',
            Boolean(
                phoneOpen &&
                screen === 'web' &&
                service
            )
        );
        document.documentElement.toggleAttribute(
            'data-m34-phone-open',
            phoneOpen
        );
    }
    function render() {
        updateFocusState();
        if (phoneOpen && !shown) {
            shown = true;
            playOpen();
        } else if (!phoneOpen && shown) {
            shown = false;
            playClose();
        }
        launcher.classList.toggle('open', phoneOpen);
        get('home').hidden = screen !== 'home';
        get('pioneer').hidden = screen !== 'pioneer';
        slot.hidden = screen !== 'web';
        get('webbar').hidden = screen !== 'web';
        get('edge').hidden = screen !== 'pioneer';
        get('stop').disabled =
            !service && !local.playing;
        get('resumeRow').hidden = !service;
        if (service) {
            get('resume').textContent =
                'Вернуться: ' +
                applications[service];
        }
        lastRect = '';
        updatePhoneScale();
        ipcRenderer.send('m34:phone-state', phoneOpen);
        if (phoneOpen && screen === 'web' && service) {
            if (!phoneAnimating) {
                showWebNow();
            }
        } else {
            ipcRenderer.send('m34:hide');
        }
        if (phoneOpen) {
            requestState();
            updatePlayer();
        }
    }
    function showPhone() {
        phoneOpen = true;
        render();
    }
    function hidePhone() {
        phoneOpen = false;
        render();
    }
    function togglePhone() {
        if (phoneOpen) hidePhone();
        else showPhone();
    }
    function goHome() {
        screen = 'home';
        render();
    }
    function openPioneer(nextTab = 'player') {
        phoneOpen = true;
        screen = 'pioneer';
        render();
        switchTab(nextTab);
        if (!connected) {
            notify(
                'Ожидание подключения штатной магнитолы.',
                3000
            );
        }
    }
    function openService(nextService) {
        if (
            !Object.prototype.hasOwnProperty.call(
                applications,
                nextService
            )
        ) {
            return;
        }
        if (service !== nextService) {
            service = nextService;
            auxActive = !local.playing;
            resetMedia();
        }
        screen = 'web';
        phoneOpen = true;
        if (nextService === 'radio') {
            if (!m34Ipc.hasRadioFrame()) {
                slot.textContent = 'Загрузка ' + applications[service] + '…';
            }
        } else if (!m34Ipc.hasAppFrame(nextService)) {
            slot.textContent = 'Загрузка ' + applications[service] + '…';
        }
        render();
        if (nextService === 'sp') {
            notify(
                'Вставьте ссылку Spotify — плеер откроется прямо в телефоне.',
                4200
            );
        }
    }
    function stopService() {
        if (service) {
            ipcRenderer.send('m34:stop');
            service = null;
            auxActive = false;
            resetMedia();
            if (screen === 'web') {
                screen = 'home';
            }
        } else {
            pauseLocal();
        }
        render();
        notify('Воспроизведение остановлено.', 1800);
    }
    function minimizePhone() {
        if (screen !== 'home') goHome();
        else hidePhone();
    }
    function navigateBack() {
        if (screen === 'web') {
            ipcRenderer.send('m34:back');
        } else if (screen === 'pioneer') {
            if (tab !== 'player') switchTab('player');
            else goHome();
        }
    }
    function bindSwipe(element, handlers) {
        let startX = 0;
        let startY = 0;
        let pointer = null;
        element.addEventListener('pointerdown', event => {
            if (event.button !== 0) return;
            pointer = event.pointerId;
            startX = event.clientX;
            startY = event.clientY;
            try {
                element.setPointerCapture(pointer);
            } catch {}
        });
        element.addEventListener('pointerup', event => {
            if (event.pointerId !== pointer) return;
            pointer = null;
            const dx = event.clientX - startX;
            const dy = event.clientY - startY;
            if (
                dx > 36 &&
                Math.abs(dx) > Math.abs(dy) * 1.3
            ) {
                handlers.back?.();
            } else if (
                dy < -22 &&
                Math.abs(dy) > Math.abs(dx)
            ) {
                handlers.up?.();
            } else if (
                Math.abs(dx) < 10 &&
                Math.abs(dy) < 10
            ) {
                handlers.tap?.();
            }
        });
        element.addEventListener('pointercancel', () => {
            pointer = null;
        });
    }
    bindSwipe(get('strip'), {
        tap: minimizePhone,
        up: minimizePhone,
        back: navigateBack
    });
    bindSwipe(get('edge'), {
        back: navigateBack
    });
    launcher.onclick = () => {
        pulseLauncher();
        togglePhone();
    };
    get('homeButton').onclick = goHome;
    get('pioneerHome').onclick = goHome;
    get('pioneerApp').onclick = () => openPioneer();
    get('widgetTitle').onclick = () => openPioneer();
    get('stop').onclick = stopService;
    get('homeStop').onclick = stopService;
    get('back').onclick = () => {
        ipcRenderer.send('m34:back');
    };
    get('barPlay').onclick = () => {
        if (service) {
            ipcRenderer.send('m34:command', 'toggle');
        }
    };
    get('resume').onclick = () => {
        if (service) openService(service);
    };
    shadow.querySelectorAll('[data-service]')
        .forEach(button => {
            button.onclick = () => {
                openService(button.dataset.service);
            };
        });
    // ========================================================
    // 11. ИЗОЛЯЦИЯ ИНТЕРФЕЙСА ОТ ИГРЫ
    // ========================================================
    for (const type of [
        'click',
        'dblclick',
        'mousedown',
        'mouseup',
        'pointerdown',
        'pointerup',
        'wheel',
        'contextmenu'
    ]) {
        root.addEventListener(type, event => {
            event.stopPropagation();
        });
    }
    shadow.addEventListener('click', event => {
        const button = event.target.closest?.('button');
        if (button) button.blur();
    });
    // ========================================================
    // 12. УПРАВЛЕНИЕ С КЛАВИАТУРЫ
    // ========================================================
    window.addEventListener(
        'keydown',
        event => {
            if (
                event.ctrlKey ||
                event.altKey ||
                event.metaKey ||
                event.isComposing
            ) {
                return;
            }
            if (
                /^(INPUT|TEXTAREA|SELECT)$/.test(
                    event.target?.tagName || ''
                ) ||
                event.target?.isContentEditable
            ) {
                return;
            }
            if (!connected || !patchReady) return;
            if (local.busy) return;
            const code = event.code;
            if (code === 'KeyO') {
                event.preventDefault();
                event.stopImmediatePropagation();
                if (event.repeat) return;
                if (phoneOpen && screen === 'pioneer') {
                    hidePhone();
                } else {
                    openPioneer();
                }
                return;
            }
            if (!service || !auxActive) {
                return;
            }
            const commands = {
                KeyK: 'toggle',
                BracketLeft: 'prev',
                BracketRight: 'next'
            };
            if (
                !Object.prototype.hasOwnProperty.call(
                    commands,
                    code
                )
            ) {
                return;
            }
            event.preventDefault();
            event.stopImmediatePropagation();
            if (!event.repeat) {
                sendCommand(commands[code]);
            }
        },
        true
    );
    // ========================================================
    // 13. IPC
    // ========================================================
    ipcRenderer.on('m34:toggle', () => {
        pulseLauncher();
        togglePhone();
    });
    ipcRenderer.on('m34:escape', () => {
        hidePhone();
    });
    ipcRenderer.on(
        'm34:native-window-blur',
        () => {
            window.dispatchEvent(
                new Event('m34-native-window-blur')
            );
        }
    );
    ipcRenderer.on('m34:request-layout', () => {
        updatePhoneScale();
        syncLayout(true);
        scheduleLayout();
    });
    ipcRenderer.on('m34:message', (_, text) => {
        notify(text, 5500);
    });
    ipcRenderer.on('m34:service-closed', () => {
        service = null;
        auxActive = false;
        resetMedia();
        if (screen === 'web') screen = 'home';
        render();
    });
    ipcRenderer.on('m34:media-start', (_, name) => {
        if (name !== service) return;
        media.playing = true;
        activateAux();
    });
    ipcRenderer.on('m34:media', (_, info) => {
        if (!info || info.service !== service) {
            return;
        }
        media = {
            title: String(info.title || ''),
            playing: Boolean(info.playing),
            time: Number(info.time) || 0,
            duration: Number(info.duration) || 0
        };
        if (media.playing) {
            activateAux();
        }
        updateFace();
        updateLauncher();
        if (phoneOpen) {
            updatePlayer();
            get('stop').disabled = false;
        }
    });
    ipcRenderer.on('m34:version', (_, info) => {
        if (!info || typeof info !== 'object') {
            return;
        }
        patchReady = Boolean(info.pioneer);
        get('diagnostic').textContent =
            'Music Phone ' +
            info.version +
            ' • ' +
            info.electron +
            ' • Pioneer: ' +
            (info.pioneer ? 'ON' : 'OFF') +
            ' • No Pause: ' +
            (info.noPause ? 'ON' : 'OFF');
        if (!info.noPause) {
            notify(
                'No Pause не подключён. Проверь версию игры.',
                7500
            );
        }
        if (!info.pioneer) {
            notify(
                'Не найден совместимый код Pioneer. ' +
                'Штатное окно сохранено.',
                7500
            );
        }
        requestState();
        installOriginalUIHiding();
    });
    // ========================================================
    // 14. ИЗМЕНЕНИЕ РАЗМЕРА
    // ========================================================
    window.addEventListener('resize', scheduleLayout);
    window.addEventListener(
        'gamefullscreenchange',
        scheduleLayout
    );
    document.addEventListener(
        'fullscreenchange',
        scheduleLayout
    );
    if (window.visualViewport) {
        window.visualViewport.addEventListener(
            'resize',
            scheduleLayout
        );
    }
    if (typeof ResizeObserver !== 'undefined') {
        const observer = new ResizeObserver(scheduleLayout);
        observer.observe(phone);
        observer.observe(slot);
    }
    // ========================================================
    // 15. СИНХРОНИЗАЦИЯ
    // ========================================================
    setInterval(() => {
        if (!root.isConnected && document.documentElement) {
            document.documentElement.appendChild(root);
        }
        requestState();
        updateLauncher();
        if (phoneOpen) {
            get('stop').disabled =
                !service && !local.playing;
        }
    }, 250);
    // ========================================================
    // 16. ЗАПУСК
    // ========================================================
    ipcRenderer.send('m34:ready');
    requestState();
    render();
    console.log(
        '[M34 MUSIC] Pioneer Edition 4.1 loaded.'
    );
}
/* ===== END | Телефон iPhone XS: UI, стили, приложения, Pioneer-вкладки ===== */

  createMusicPhone();
  if (!window.m34api) {
    try {
      window.m34api = {
        version: '4.1-browser',
        browser: true,
        toggle: function () { m34Ipc.emit('m34:toggle'); },
        escape: function () { m34Ipc.emit('m34:escape'); },
        send: function (channel) { return m34Ipc.send.apply(m34Ipc, arguments); }
      };
    } catch (e) {}
  }
});
