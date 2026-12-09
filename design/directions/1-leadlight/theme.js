// Leadlight has two modes: day (the default) and night. This sets the mode before the page paints and
// runs the Day and Night switch in the direction bar. In the game the mode would follow the system
// setting, with a switch in the settings. A link can ask for a mode with ?theme=dark.
(function () {
  var root = document.documentElement, asked = new URLSearchParams(location.search).get('theme'), saved = null;
  try { saved = localStorage.getItem('leadlight-theme'); } catch (e) { /* storage is off for local files in some browsers */ }
  var mode = (asked || saved) === 'dark' ? 'dark' : 'light';
  root.dataset.theme = mode;

  function sync() {
    document.querySelectorAll('.modebtn').forEach(function (b) {
      var on = b.dataset.set === mode;
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
    });
    // the pages of this direction keep the mode from one to the next
    document.querySelectorAll('.dirbar a[href$=".html"], .dirbar a[href*=".html?"]').forEach(function (a) {
      var href = a.getAttribute('href').split('?')[0];
      if (href.indexOf('/') === -1) a.setAttribute('href', href + (mode === 'dark' ? '?theme=dark' : ''));
    });
    document.querySelectorAll('img[data-night]').forEach(function (img) { img.src = mode === 'dark' ? img.dataset.night : img.dataset.day; });
  }
  function set(next) {
    mode = next === 'dark' ? 'dark' : 'light';
    root.dataset.theme = mode;
    try { localStorage.setItem('leadlight-theme', mode); } catch (e) { /* see above */ }
    try { history.replaceState(null, '', location.pathname + (mode === 'dark' ? '?theme=dark' : '') + location.hash); } catch (e) { /* not allowed on some local pages */ }
    sync();
  }
  document.addEventListener('DOMContentLoaded', function () {
    document.querySelectorAll('.modebtn').forEach(function (b) { b.addEventListener('click', function () { set(b.dataset.set); }); });
    sync();
  });
})();
