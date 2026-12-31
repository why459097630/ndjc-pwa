// This runs before React. Keep the script independent of the app bundle and
// collect only fixed event names and timings when diagnostics are enabled.
export const showcaseBootEarlyScript = String.raw`
(function () {
  if (!/^\/pwa\/[^/]+\/?$/.test(location.pathname)) return;
  try { performance.mark('ndjc.boot.html-parsed') } catch (_) {}
  try {
    var parts = location.pathname.split('/');
    var store = parts[1] === 'pwa' && parts[2] && (parts.length === 3 || (parts.length === 4 && !parts[3])) ? parts[2] : '';
    var enabled = new URLSearchParams(location.search).get('ndjc_boot_debug') === '1';
    if (!enabled && store) {
      try { enabled = localStorage.getItem('ndjc:boot-diagnostics:' + decodeURIComponent(store)) === '1' } catch (_) {}
    }
    if (!enabled) return;
    var traceKey = 'ndjc:previous-document-boot-trace';
    var previous = [];
    try {
      var saved = JSON.parse(sessionStorage.getItem(traceKey) || '[]');
      if (Array.isArray(saved)) previous = saved;
      sessionStorage.removeItem(traceKey);
    } catch (_) {}
    var state = { events: [], previous: previous, scriptErrors: 0 };
    window.__ndjcBootEarly = state;
    function record(name) {
      if (state.events.length >= 20) state.events.shift();
      state.events.push({ name: name, time: performance.now() });
    }
    function save() {
      try { sessionStorage.setItem(traceKey, JSON.stringify(state.events)); } catch (_) {}
    }
    state.record = function (name) {
      if (name !== 'launch-queue' && name !== 'app-update-reload') return;
      record(name);
      if (name === 'app-update-reload') save();
    };
    record('html-script');
    record(document.visibilityState === 'visible' ? 'initial-visible' : 'initial-hidden');
    document.addEventListener('visibilitychange', function () {
      record(document.visibilityState === 'visible' ? 'visible' : 'hidden');
    });
    window.addEventListener('pageshow', function (event) { record(event.persisted ? 'pageshow-restored' : 'pageshow') });
    window.addEventListener('pagehide', function () { record('pagehide'); save(); });
    window.addEventListener('error', function (event) {
      if (event.target && event.target.tagName === 'SCRIPT') state.scriptErrors++;
    }, true);
    try { performance.setResourceTimingBufferSize(1000) } catch (_) {}
  } catch (_) {}
})();
`
