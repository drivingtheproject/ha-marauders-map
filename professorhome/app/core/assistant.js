/* The voice assistant (core/assistant.js): ask out loud or type, and Home Assistant's Assist answers, switches
 * devices and tells you how things are. Off until a parent turns it on in 🔑 → 🎙 Assistant.
 *
 * settings.assistant = { on, name, pipeline, listen, nightOff, speak, kids, followUp }
 *   on       : shows the assistant button (bottom corner) on every screen
 *   name     : what the button and answers are called on screen (the spoken wake word is set in Home Assistant)
 *   pipeline : which Home Assistant voice assistant (Settings → Voice assistants) answers; '' = HA's preferred one
 *   listen   : listening mode: screens with a microphone listen for the wake word all the time (HA's wake word
 *              engine, e.g. openWakeWord "alexa"). A screen can opt out: localStorage ph.assistListen = 'off'
 *   nightOff : stop listening during the night hours (🌙 Night & bedtime)
 *   speak    : read answers out loud (HA's text-to-speech); otherwise they only show on screen
 *   kids     : kids' profiles can use it too (device control included)
 *   followUp : when the answer is a question back, listen again straight away
 *
 * How: the screen talks to HA over the app's existing connection (the server's relay, token kept on the server).
 * Voice = assist_pipeline/run from 'wake_word' or 'stt' to 'stt' with the microphone streamed as 16 kHz 16-bit PCM;
 * the text then goes through a few app commands (show a page, add to the shopping list) and otherwise to
 * assist_pipeline/run 'intent' → 'tts' (HA's conversation agent: built-in Assist for devices, or an AI agent
 * such as Claude for any question). Spoken answers play through the server (/api/hass/tts/…) so https screens can
 * play them. The microphone needs https (or localhost); typing works everywhere.
 * Nothing is kept: no recordings, no transcripts, only app changes go in the log. */
(function () {
  'use strict';
  var PH = window.PH, U = PH.util;
  var A = PH.assistant = { state: 'off', last: null, conversation: null };
  var RATE = 16000;

  function App() { return PH.App; }
  function settings() { var a = App(); return (a && a.store && a.store.config && a.store.config.settings) || {}; }
  function cfg() { return settings().assistant || {}; }
  function conn() { var a = App(); return a && a.hass && a.hassStatus === 'connected' ? a.hass : null; }
  function me() { var a = App(); return a && a.ctx && a.ctx.me; }
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} return null; }
  A.name = function () { return (cfg().name || '').trim() || 'Assistant'; };
  A.enabled = function () { return !!cfg().on; };
  A.allowed = function () { var m = me(); return A.enabled() && !(m && m.role === 'kid' && cfg().kids === false); };
  A.canHear = function () { return !!(window.isSecureContext !== false && navigator.mediaDevices && navigator.mediaDevices.getUserMedia); };
  A.screenListen = function (v) { if (v === undefined) return ls('ph.assistListen') !== 'off'; ls('ph.assistListen', v ? null : 'off'); A.sync(); return v; };
  function night() { return !!(PH.sound && PH.sound.isNight && PH.sound.isNight()); }
  A.wantsListening = function () {
    var c = cfg();
    return !!(c.listen && A.allowed() && conn() && A.canHear() && A.screenListen() && !A.paused && !document.hidden &&
      !(c.nightOff && night()) && !(PH.lock && PH.lock.el) && !A.mock());
  };
  A.mock = function () { var a = App(); return !!(a && a.mock); };

  // ── the microphone: whatever the browser gives (the kiosk's USB mic on the frame), as 16 kHz 16-bit chunks ──
  var mic = { stream: null, ac: null, proc: null, sink: null, level: 0, opening: null };
  function micOpen() {
    if (mic.stream) return Promise.resolve();
    if (mic.opening) return mic.opening;
    var id = ls('ph.micId') || '';
    function get(c) { return navigator.mediaDevices.getUserMedia(c); }
    mic.opening = get(id ? { audio: { deviceId: { exact: id } } } : { audio: true })
      .catch(function (e) { if (id) { ls('ph.micId', null); return get({ audio: true }); } throw e; })
      .then(function (s) {
        var C = window.AudioContext || window.webkitAudioContext, ac = new C();
        var src = ac.createMediaStreamSource(s), proc = ac.createScriptProcessor(4096, 1, 1);
        var ratio = ac.sampleRate / RATE, pos = 0;
        proc.onaudioprocess = function (e) {
          var inp = e.inputBuffer.getChannelData(0), n = inp.length, peak = 0;
          // average down to 16 kHz (keeps the fraction between chunks)
          var outN = Math.floor((n - pos) / ratio), out = new Int16Array(Math.max(0, outN));
          for (var j = 0; j < outN; j++) {
            var a = pos + j * ratio, b = a + ratio, i0 = Math.floor(a), i1 = Math.min(n, Math.floor(b)), sum = 0, cnt = 0;
            for (var i = i0; i < i1; i++) { sum += inp[i]; cnt++; }
            var v = cnt ? sum / cnt : inp[i0] || 0;
            if (v > peak) peak = v; else if (-v > peak) peak = -v;
            out[j] = Math.max(-32768, Math.min(32767, Math.round(v * 32767)));
          }
          pos = pos + outN * ratio - n; if (pos < 0) pos = 0;
          mic.level = mic.level * 0.6 + peak * 0.4;
          if (mic.sink && out.length) mic.sink(out);
        };
        src.connect(proc); proc.connect(ac.destination);         // Chrome only runs a processor that is connected
        if (ac.state === 'suspended') ac.resume();
        mic.stream = s; mic.ac = ac; mic.proc = proc; mic.opening = null;
      }, function (e) { mic.opening = null; throw e; });
    return mic.opening;
  }
  function micClose() {
    mic.sink = null;
    if (mic.proc) { try { mic.proc.disconnect(); } catch (e) {} mic.proc.onaudioprocess = null; }
    if (mic.ac) { try { mic.ac.close(); } catch (e) {} }
    if (mic.stream) mic.stream.getTracks().forEach(function (t) { t.stop(); });
    mic.stream = mic.ac = mic.proc = null; mic.level = 0;
  }
  function micWhy(e) {
    var n = e && e.name;
    if (window.isSecureContext === false) return 'The microphone needs the app on https (https://' + location.hostname + ':8443/). Typing works here.';
    return n === 'NotFoundError' ? 'No microphone found. Plug one in (a USB microphone works on the frame).'
      : n === 'NotAllowedError' || n === 'SecurityError' ? 'The microphone was not allowed on this screen.'
      : n === 'NotReadableError' ? 'The microphone is busy or not working. Unplug it and plug it back in.'
      : 'Could not use the microphone' + (e && e.message ? ': ' + e.message : '.');
  }

  // ── one voice run: (wake word →) speech → text ──
  var run = null;     // { kind: 'wake'|'ptt', h: stream handle, handler, ended }
  function endAudio() {
    var c = conn();
    if (!run || run.ended) return;
    run.ended = true;
    mic.sink = null;
    if (c && run.handler != null) c.sendBinary(run.handler, null);   // just the handler byte = no more audio
  }
  function stopRun(cancel) {
    if (!run) return;
    var r = run; run = null;
    clearTimeout(r.timer);
    if (!r.ended && conn() && r.handler != null) conn().sendBinary(r.handler, null);
    mic.sink = null;
    r.h.close(cancel);
  }
  function voiceRun(kind) {
    var c = conn();
    if (!c) return Promise.reject(new Error('Home Assistant is not connected'));
    return micOpen().then(function () {
      if (run) stopRun(true);
      var r = { kind: kind, handler: null, ended: false, heard: false };
      var msg = { type: 'assist_pipeline/run', start_stage: kind === 'wake' ? 'wake_word' : 'stt', end_stage: 'stt',
        input: { sample_rate: RATE } };
      if (kind === 'wake') { msg.input.timeout = 1800; msg.timeout = 1800; }
      if (cfg().pipeline) msg.pipeline = cfg().pipeline;
      run = r;
      r.h = c.stream(msg, function (ev) { if (run === r) onVoiceEvent(r, ev); });
      if (kind === 'ptt') { setState('hearing'); r.timer = setTimeout(function () { if (run === r) endAudio(); }, 12000); }
      else setState('ready');
    });
  }
  function onVoiceEvent(r, ev) {
    var d = ev.data || {};
    switch (ev.type) {
      case 'run-start':
        r.handler = d.runner_data && d.runner_data.stt_binary_handler_id;
        if (r.handler == null) return;
        mic.sink = function (pcm) { if (run === r && !r.ended && conn()) conn().sendBinary(r.handler, pcm); };
        break;
      case 'wake_word-end':
        if (!d.wake_word_output || !Object.keys(d.wake_word_output).length) return;
        A.wakeWord = d.wake_word_output.wake_word_phrase || A.wakeWord;
        earcon(true);
        setState('hearing');
        clearTimeout(r.timer);
        r.timer = setTimeout(function () { if (run === r) endAudio(); }, 12000);
        break;
      case 'stt-vad-start': r.heard = true; break;
      case 'stt-vad-end': endAudio(); setState('thinking'); break;
      case 'stt-end':
        endAudio();
        stopRun();
        var text = ((d.stt_output || {}).text || '').trim();
        if (!text) { say('Sorry, I didn’t catch that.', { quiet: true }); return; }
        handle(text, true);
        break;
      case 'error':
        stopRun();
        var code = d.code || '';
        if (code === 'wake-word-timeout' || code === 'connection-lost') { setState('idle'); return; }   // the loop starts again
        if (code === 'stt-no-text-recognized' || code === 'stt-stream-failed' && r.kind === 'ptt') { say('Sorry, I didn’t catch that.', { quiet: true }); return; }
        if (/^wake-(engine|provider)-missing|wake-word-not-supported|wake_word/.test(code)) {
          A.listenProblem = 'This Home Assistant voice assistant has no wake word set up. In Home Assistant: Settings → Voice assistants → ' +
            '(your assistant) → Streaming wake word engine, e.g. openWakeWord, with the word “alexa” or “hey jarvis”.';
          setState('idle'); showPanel(); bubble('err', A.listenProblem); return;
        }
        if (/^stt-/.test(code)) A.listenProblem = 'Home Assistant can’t turn speech into text: pick a Speech-to-text engine for this voice assistant in Home Assistant (Whisper, or Home Assistant Cloud).';
        problem(d.message || code || 'Something went wrong');
        break;
      case 'run-end':
        if (run === r) stopRun();
        if (A.state === 'ready' || A.state === 'hearing') setState('idle');
        break;
    }
  }

  // ── what to do with the words ──
  function norm(t) { return String(t || '').toLowerCase().replace(/[.!?,]+$/g, '').replace(/^(hey |ok |okay )?(please )?/, '').trim(); }
  // the app's own commands (they change the app, not Home Assistant)
  function local(text) {
    var t = norm(text), m, a = App();
    if (/^(stop|cancel|never ?mind|nothing|that'?s all|thank you|thanks)$/.test(t)) return { say: t.indexOf('thank') === 0 ? 'You’re welcome!' : 'Okay.', close: true };
    m = t.match(/^(?:show|open|go to|switch to)(?: me)?(?: the)? (.+?)(?: page)?$/);
    if (m && a && a.pageDefs) {
      var want = m[1].trim(), hit = -1;
      a.pageDefs.forEach(function (p, i) {
        var title = String(p.title || '').toLowerCase().replace(/[^\w\s']/g, '').trim();
        if (hit < 0 && title && (title === want || title.indexOf(want) >= 0 || want.indexOf(title) >= 0)) hit = i;
      });
      if (hit >= 0) { a.show(hit); return { say: 'Here’s ' + (a.pageDefs[hit].title || 'that page') + '.' }; }
    }
    m = t.match(/^(?:add|put) (.+?) (?:to|on) (?:the |my |our )?shopping(?: list)?$/);
    if (m && PH.lists && a && a.ctx) {
      var listId = settings().shoppingList || 'shopping';
      if (PH.lists.get(a.ctx, listId)) {
        var who = (me() && me().name) || 'Someone';
        var items = m[1].split(/\s*(?:,|\band\b)\s*/).map(function (x) { return x.trim(); }).filter(Boolean);
        items.forEach(function (x) { PH.lists.add(a.ctx, listId, x.charAt(0).toUpperCase() + x.slice(1), who + ' (🎙 ' + A.name() + ')'); });
        return { say: 'Added ' + listText(items) + ' to the shopping list.' };
      }
    }
    return null;
  }
  function listText(xs) { return xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1]; }

  A.ask = function (text) { if (A.allowed()) handle(String(text || '').trim(), false); };
  function handle(text, spoken) {
    if (!text) return;
    showPanel();
    bubble('me', text);
    var mine = local(text);
    if (mine) { say(mine.say, { close: mine.close }); return; }
    var c = conn();
    if (!c) { problem('Home Assistant is not connected, so I can only do app things (show a page, add to the shopping list).'); return; }
    setState('thinking');
    var wantSpeech = cfg().speak !== false && (spoken || cfg().speakTyped);
    var msg = { type: 'assist_pipeline/run', start_stage: 'intent', end_stage: wantSpeech ? 'tts' : 'intent', input: { text: text } };
    if (cfg().pipeline) msg.pipeline = cfg().pipeline;
    if (A.conversation && Date.now() - A.conversation.at < 5 * 60000) msg.conversation_id = A.conversation.id;
    var answer = null, again = false, done = false;
    var h = c.stream(msg, function (ev) {
      var d = ev.data || {};
      if (ev.type === 'intent-end') {
        var out = d.intent_output || {}, resp = out.response || {}, sp = resp.speech || {};
        answer = (sp.plain && sp.plain.speech) || (sp.ssml && sp.ssml.speech) || '';
        if (out.conversation_id) A.conversation = { id: out.conversation_id, at: Date.now() };
        again = !!out.continue_conversation;
        bubble(resp.response_type === 'error' ? 'err' : 'ai', answer || 'Done.');
        if (!wantSpeech) finish();
      } else if (ev.type === 'tts-end') {
        var url = ((d.tts_output || {}).url) || '';
        finish(url);
      } else if (ev.type === 'error') {
        if (answer != null && /^tts/.test(d.code || '')) { finish(); return; }   // answered, just couldn't speak it
        done = true; h.close();
        problem(d.message || d.code || 'Home Assistant could not answer');
      } else if (ev.type === 'run-end') { if (!done) finish(); }
    });
    function finish(url) {
      if (done) return;
      done = true; h.close();
      if (url) play(url, function () { afterAnswer(again && spoken); });
      else afterAnswer(again && spoken);
    }
  }
  function afterAnswer(listenAgain) {
    if (listenAgain && cfg().followUp !== false && A.canHear()) { A.talk(); return; }
    setState('idle');
    closeSoon();
  }

  // speak something the app made up itself (HA's text-to-speech when there is one)
  function say(text, o) {
    o = o || {};
    showPanel();
    bubble('ai', text);
    var c = conn();
    if (!c || cfg().speak === false || o.quiet) { setState('idle'); closeSoon(o.close ? 1500 : null); return; }
    setState('thinking');
    var msg = { type: 'assist_pipeline/run', start_stage: 'tts', end_stage: 'tts', input: { text: text } };
    if (cfg().pipeline) msg.pipeline = cfg().pipeline;
    var done = false;
    var h = c.stream(msg, function (ev) {
      if (done) return;
      if (ev.type === 'tts-end' || ev.type === 'error' || ev.type === 'run-end') {
        done = true; h.close();
        var url = ev.type === 'tts-end' && ((ev.data || {}).tts_output || {}).url;
        var after = function () { setState('idle'); closeSoon(o.close ? 1500 : null); };
        if (url) play(url, after); else after();
      }
    });
  }

  // read something out loud for another part of the app (the morning briefing, a message, bin night): Home
  // Assistant's text-to-speech when it is connected (the assistant need not be on), else the browser's own voice.
  // Resolves when it has finished (or could not speak).
  A.read = function (text) {
    return new Promise(function (resolve) {
      text = String(text || '').trim();
      if (!text) { resolve(); return; }
      var c = conn(), over = false;
      function done() { if (!over) { over = true; if (A.state === 'speaking') setState('idle'); resolve(); } }
      if (!c || A.mock()) { mockSpeak(text, done); return; }
      var msg = { type: 'assist_pipeline/run', start_stage: 'tts', end_stage: 'tts', input: { text: text } };
      if (cfg().pipeline) msg.pipeline = cfg().pipeline;
      var got = false, h = c.stream(msg, function (ev) {
        if (got) return;
        if (ev.type === 'tts-end' || ev.type === 'error' || ev.type === 'run-end') {
          got = true; h.close();
          var url = ev.type === 'tts-end' && ((ev.data || {}).tts_output || {}).url;
          if (url) play(url, done); else mockSpeak(text, done);
        }
      });
      setTimeout(function () { if (!got) { got = true; try { h.close(); } catch (e) {} mockSpeak(text, done); } }, 10000);
    });
  };
  A.hush = function () { stopPlay(); if (A.state === 'speaking') setState('idle'); };

  // ── playing the answer ──
  var player = null;
  function ttsUrl(url) {
    var c = conn(), m = /\/api\/tts_proxy\/([\w.-]+)/.exec(url || '');
    var shared = !!((settings().hass || {}).shared) && !(PH.Auth && PH.Auth.data);
    if (m && (shared || A.mock())) return '/api/hass/tts/' + m[1];
    return c ? c.resolveUrl(url) : url;
  }
  function play(url, then) {
    stopPlay();
    setState('speaking');
    if (/^mock:/.test(url)) { mockSpeak(url.slice(5), then); return; }
    var a = player = new Audio(ttsUrl(url));
    var lv = PH.sound ? PH.sound.level() / 100 : 0.7;
    a.volume = PH.sound && PH.sound.hasDevice() && cfg().deviceVolume !== false ? 1 : Math.max(0.05, Math.min(1, lv * lv));
    var over = false, end = function () { if (over) return; over = true; if (player === a) player = null; then(); };
    a.onended = end; a.onerror = end;
    var p = a.play(); if (p && p.catch) p.catch(end);
    setTimeout(function () { if (!over && a.paused && !a.currentTime) end(); }, 15000);   // never stuck "speaking"
  }
  // the demo (?mock): the browser's own voice, if it has one
  function mockSpeak(text, then) {
    var ss = window.speechSynthesis, over = false, end = function () { if (!over) { over = true; then(); } };
    if (!ss || !window.SpeechSynthesisUtterance) { setTimeout(end, 1200); return; }
    var u = new SpeechSynthesisUtterance(text);
    u.onend = u.onerror = end;
    try { ss.cancel(); ss.speak(u); } catch (e) { end(); }
    setTimeout(end, 2000 + text.length * 90);
  }
  function stopPlay() {
    if (window.speechSynthesis) try { window.speechSynthesis.cancel(); } catch (e) {} if (player) { var a = player; player = null; try { a.onended = a.onerror = null; a.pause(); } catch (e) {} } }

  // a short rising (or falling) two-note sound when it starts or stops listening
  function earcon(up) {
    var ac = PH.sound && PH.sound.ac && PH.sound.ac();
    if (!ac || !(PH.sound.level() > 0)) return;
    var now = ac.currentTime, out = PH.sound.out();
    [0, 0.09].forEach(function (dt, i) {
      var o = ac.createOscillator(), g = ac.createGain();
      o.type = 'sine'; o.frequency.value = (up ? [660, 990] : [880, 587])[i];
      g.gain.setValueAtTime(0, now + dt); g.gain.linearRampToValueAtTime(0.25, now + dt + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, now + dt + 0.14);
      o.connect(g); g.connect(out); o.start(now + dt); o.stop(now + dt + 0.16);
    });
  }

  // ── push to talk ──
  A.talk = function () {
    if (!A.allowed()) return;
    stopPlay();
    showPanel();
    if (!conn()) { problem('Home Assistant is not connected. You can still type: “show the calendar”, “add milk to the shopping list”.'); return; }
    if (!A.canHear()) { problem(micWhy()); focusType(); return; }
    earcon(true);
    voiceRun('ptt').catch(function (e) { problem(micWhy(e)); focusType(); });
  };
  A.stop = function () {
    stopPlay();
    if (run) stopRun(true);
    if (!A.wantsListening()) micClose();
    setState('idle');
  };
  // tap on the button: start, or stop whatever it is doing
  A.tap = function () {
    if (A.state === 'hearing' && run && run.kind === 'ptt') { endAudio(); setState('thinking'); return; }
    if (A.state === 'speaking' || A.state === 'thinking' || A.state === 'hearing') { A.stop(); hidePanel(); return; }
    A.talk();
  };
  // a voice note (or anything else) needs the microphone: let go of it until resume
  A.pause = function (on) { A.paused = !!on; if (on) { if (run && run.kind === 'wake') stopRun(true); if (!run) micClose(); } A.sync(); };

  // ── the button and the answer panel (on document.body, so they stay across page changes) ──
  var orb = null, panel = null, log = null, input = null, closeT = 0;
  function build() {
    if (orb) return;
    orb = U.el('button', 'ph-ast-orb');
    orb.innerHTML = '<span class="ph-ast-ring"></span><span class="ph-ast-ic">🎙</span>';
    var held = 0, longT = 0;
    orb.addEventListener('pointerdown', function () { held = 0; longT = setTimeout(function () { held = 1; showPanel(); focusType(); }, 600); });
    orb.addEventListener('pointerup', function () { clearTimeout(longT); });
    orb.addEventListener('pointerleave', function () { clearTimeout(longT); });
    orb.addEventListener('click', function (e) { e.stopPropagation(); if (held) return; A.tap(); });
    document.body.appendChild(orb);
    panel = U.el('div', 'ph-ast-panel');
    var head = U.el('div', 'ph-ast-head');
    A._title = U.el('b', null, A.name());
    A._sub = U.el('span', 'ph-ast-sub', '');
    var x = U.el('button', 'ph-ast-x', '✕'); x.onclick = function () { A.stop(); hidePanel(); };
    head.appendChild(A._title); head.appendChild(A._sub); head.appendChild(x);
    log = U.el('div', 'ph-ast-log');
    var form = U.el('form', 'ph-ast-type');
    input = U.el('input'); input.placeholder = 'Type a question or a command'; input.enterKeyHint = 'send';
    var send = U.el('button', 'ph-btn', 'Ask'); send.type = 'submit';
    var micb = U.el('button', 'ph-ast-mic', '🎙'); micb.type = 'button'; micb.title = 'Talk';
    micb.onclick = function () { A.tap(); };
    form.appendChild(input); form.appendChild(send); form.appendChild(micb);
    form.onsubmit = function (e) { e.preventDefault(); var t = input.value.trim(); if (!t) return; input.value = ''; input.blur(); A.ask(t); };
    input.addEventListener('focus', function () { clearTimeout(closeT); });
    panel.appendChild(head); panel.appendChild(log); panel.appendChild(form);
    panel.addEventListener('pointerdown', function () { clearTimeout(closeT); });
    document.body.appendChild(panel);
    setState(A.state === 'off' ? 'idle' : A.state);
  }
  function destroy() {
    A.stop(); micClose();
    if (orb) orb.remove(); if (panel) panel.remove();
    orb = panel = log = input = null;
    A.state = 'off';
  }
  function focusType() { if (input) setTimeout(function () { input.focus(); }, 50); }
  function showPanel() { build(); clearTimeout(closeT); panel.classList.add('open'); }
  function hidePanel() { clearTimeout(closeT); if (panel) panel.classList.remove('open'); }
  function closeSoon(ms) {
    clearTimeout(closeT);
    closeT = setTimeout(function () {
      if (input && document.activeElement === input) return;
      if (A.state === 'idle' || A.state === 'ready') hidePanel();
    }, ms || 9000);
  }
  function bubble(kind, text) {
    build();
    var b = U.el('div', 'ph-ast-b ' + kind);
    if (kind === 'ai' || kind === 'err') b.appendChild(U.el('small', null, kind === 'err' ? '⚠️ ' + A.name() : A.name()));
    b.appendChild(U.el('p', null, text));
    log.appendChild(b);
    while (log.children.length > 6) log.removeChild(log.firstChild);
    log.scrollTop = log.scrollHeight;
    A.last = { kind: kind, text: text, at: Date.now() };
    A.listeners.forEach(function (fn) { try { fn('said', A.last); } catch (e) { console.error(e); } });
  }
  function problem(text) { setState('idle'); showPanel(); bubble('err', text); closeSoon(12000); }

  var SUB = { idle: 'Tap 🎙 to talk', ready: 'Listening for the wake word', hearing: 'Listening…', thinking: 'Thinking…', speaking: 'Speaking…' };
  A.listeners = [];
  A.on = function (fn) { A.listeners.push(fn); return function () { var i = A.listeners.indexOf(fn); if (i >= 0) A.listeners.splice(i, 1); }; };
  function setState(s) {
    if (s === 'idle' && A.wantsListening()) s = 'ready';
    A.state = s;
    if (orb) {
      orb.className = 'ph-ast-orb ' + s + (conn() ? '' : ' nohass');
      orb.title = A.name() + ': ' + (SUB[s] || '');
    }
    if (A._sub) A._sub.textContent = s === 'ready' && A.wakeWord ? 'Say “' + A.wakeWord + '”' : SUB[s] || '';
    if (A._title) A._title.textContent = A.name();
    A.listeners.forEach(function (fn) { try { fn('state', s); } catch (e) { console.error(e); } });
    if (s === 'idle' || s === 'ready') setTimeout(A.sync, 300);    // back to listening for the wake word
  }

  // what the voice assistant in HA is set up with (for the wake word on screen and the settings tab)
  A.pipelines = function () {
    var c = conn();
    if (!c) return Promise.reject(new Error('Home Assistant is not connected'));
    return c.send({ type: 'assist_pipeline/pipeline/list' });
  };
  function learnWakeWord() {
    if (A._wwAsked || !conn()) return;
    A._wwAsked = true;
    A.pipelines().then(function (r) {
      var id = cfg().pipeline || (r && r.preferred_pipeline), p = ((r && r.pipelines) || []).filter(function (x) { return x.id === id; })[0];
      if (p && p.wake_word_id) A.wakeWord = String(p.wake_word_id).replace(/_v[\d.]+$/, '').replace(/_/g, ' ');
      if (p && !p.wake_word_entity && cfg().listen) A.listenProblem = 'No wake word engine is chosen for “' + p.name + '” in Home Assistant (Settings → Voice assistants).';
      setState(A.state);
    }, function () { A._wwAsked = false; });
  }

  // keep everything in step with the settings, Home Assistant, the profile and the screen (every 2 s, like the lock)
  A.sync = function () {
    if (!App() || !App().store || !App().store.config) return;
    if (!A.allowed()) { if (orb) destroy(); return; }
    build();
    learnWakeWord();
    var want = A.wantsListening();
    if (want && !run && (A.state === 'idle' || A.state === 'ready' || A.state === 'off') && !player) {
      if (Date.now() < (A._retryAt || 0)) return;
      voiceRun('wake').catch(function (e) {
        A._retryAt = Date.now() + 60000;                    // no microphone: try again in a minute
        A.listenProblem = micWhy(e);
      });
    } else if (!want && run && run.kind === 'wake' && A.state === 'ready') {
      stopRun(true); micClose(); setState('idle');
    } else if (orb) {
      orb.classList.toggle('nohass', !conn());
    }
  };
  document.addEventListener('visibilitychange', function () { setTimeout(A.sync, 100); });
  setInterval(A.sync, 2000);
  setTimeout(A.sync, 800);
})();
