/* ProfessorHome kiosk: microphone fixes, injected into every page.
 * - The frame's web engine records the "phone call" mic path, which Android sends to a fake built-in mic (silence),
 *   and lists 3 unnamed mics. Here the page sees ONE mic, named after the USB mic.
 * - "Record through the kiosk" (default): audio-only getUserMedia is served by the app itself (Android MIC source,
 *   forced to the USB mic), handed over as PCM and turned into a normal MediaStream, so MediaRecorder,
 *   level meters etc. work unchanged.
 * - Otherwise the request goes to the web engine without echo cancellation / noise suppression / auto gain
 *   (plain MIC source) and without a device id. */
(function () {
  var md = navigator.mediaDevices, K = window.ProfessorHomeKiosk;
  if (!md || !K || md.__phKiosk) return;
  md.__phKiosk = 1;
  var gum = md.getUserMedia.bind(md), enumerate = md.enumerateDevices.bind(md);

  function call(fn, def) { try { return K[fn] ? K[fn]() : def; } catch (e) { return def; } }

  function nativeStream() {
    return new Promise(function (resolve, reject) {
      var rate = call('nativeMicStart', 0);
      if (!rate) { reject(new DOMException('Could not start the microphone', 'NotReadableError')); return; }
      var ac = new AudioContext({ sampleRate: rate });
      var dest = ac.createMediaStreamDestination();
      var at = 0, stopped = false, timer;
      function pump() {
        var b = call('nativeMicRead', null);
        if (b === null) { end(); return; }
        if (!b) return;
        var bin = atob(b), n = bin.length >> 1;
        if (!n) return;
        var buf = ac.createBuffer(1, n, rate), ch = buf.getChannelData(0);
        for (var i = 0; i < n; i++) {
          var v = bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8);
          if (v & 0x8000) v -= 0x10000;
          ch[i] = v / 32768;
        }
        var src = ac.createBufferSource();
        src.buffer = buf;
        src.connect(dest);
        var now = ac.currentTime;
        if (at < now + 0.02) at = now + 0.1;   // keep ~100 ms ahead so there are no gaps
        src.start(at);
        at += n / rate;
      }
      function end() {
        if (stopped) return;
        stopped = true;
        clearInterval(timer);
        call('nativeMicStop');
        try { ac.close(); } catch (e) {}
      }
      timer = setInterval(pump, 40);
      var stream = dest.stream, track = stream.getAudioTracks()[0], stop = track.stop.bind(track);
      track.stop = function () { end(); stop(); };
      ac.resume().then(function () { resolve(stream); }, function () { resolve(stream); });
    });
  }

  md.getUserMedia = function (c) {
    try {
      if (c && c.audio && !c.video && call('nativeMicEnabled', false)) return nativeStream();
      if (c && c.audio) {
        var a = c.audio === true ? {} : Object.assign({}, c.audio);
        if (a.echoCancellation === undefined) a.echoCancellation = false;
        if (a.noiseSuppression === undefined) a.noiseSuppression = false;
        if (a.autoGainControl === undefined) a.autoGainControl = false;
        delete a.deviceId;
        c = Object.assign({}, c, { audio: a });
      }
    } catch (e) {}
    return gum(c);
  };

  // Voice notes play from the NAS (https, self-signed). The frame's media player can refuse that certificate even
  // though the page itself was allowed, so new Audio(url) first fetches the file and plays it from memory.
  var waiting = {}, seq = 0;
  window.__phFetched = function (id, err, type, b64) {
    var w = waiting[id]; delete waiting[id];
    if (!w) return;
    if (err) { w.no(new Error(err)); return; }
    var bin = atob(b64), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    w.ok(new Blob([bytes], { type: (type || '').split(';')[0] || 'audio/webm' }));
  };
  // the kiosk downloads it (accepts the NAS certificate); the page's own fetch as a fallback
  function load(src) {
    var url = new URL(src, location.href).href;
    var viaKiosk = K.fetchNative ? new Promise(function (ok, no) {
      var id = 'f' + (++seq);
      waiting[id] = { ok: ok, no: no };
      try { K.fetchNative(id, url); } catch (e) { delete waiting[id]; no(e); }
    }) : Promise.reject(new Error('no bridge'));
    return viaKiosk.catch(function () {
      return fetch(url, { credentials: 'include' }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.blob(); });
    });
  }

  var A = window.Audio;
  if (A && !A.__phKiosk) {
    var Wrapped = function (src) {
      // only files on the server: blob:/data: sounds the page made itself (test sound, pips) play as they are
      if (!src || !/^https:/i.test(new URL(src, location.href).href)) return src === undefined ? new A() : new A(src);
      var a = new A();
      var ready = load(src).then(function (b) { a.src = URL.createObjectURL(b); }, function () { a.src = src; });
      var play = a.play.bind(a);
      a.play = function () { return ready.then(function () { return play(); }); };
      return a;
    };
    Wrapped.prototype = A.prototype;
    Wrapped.__phKiosk = 1;
    window.Audio = Wrapped;
  }

  md.enumerateDevices = function () {
    return enumerate().then(function (list) {
      var out = [], first = null;
      list.forEach(function (d) { if (d.kind !== 'audioinput') out.push(d); else if (!first) first = d; });
      if (first || call('nativeMicEnabled', false)) out.unshift({ deviceId: 'default', groupId: (first && first.groupId) || '', kind: 'audioinput',
        label: call('getMicName', '') || (first && first.label) || 'Microphone', toJSON: function () { return this; } });
      return out;
    });
  };
})();
