/* LUUM landing: waitlist signup via FormSubmit */
(function () {
  var ENDPOINT = 'https://formsubmit.co/ajax/hello@wearluum.com';
  var TIMEOUT = 90000; /* FormSubmit can take 60-75s to answer */
  var FAIL = 'Sorry, something went wrong. Please try again in a moment.';
  var SLOW = 'That took longer than usual. Please try again.';
  var okEmail = function (v) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()); };
  var RM = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  function isAccepted(body) {
    if (!body || typeof body !== 'object') return false;
    var s = body.success;
    if (s === true || s === 'true') return true;
    /* Before the owner activates the form, FormSubmit replies success:"false" with
       "This form needs Activation…". The signup still reached FormSubmit, so the visitor sees a thank-you. */
    return /needs activation|activate form/i.test(String(body.message || ''));
  }

  [].forEach.call(document.querySelectorAll('[data-wl-form]'), function (f) {
    var busy = false;
    var below = f.closest('.ld__below') || f.parentNode;
    var thanks = below.querySelector('[data-wl-thanks]');
    var inp = f.querySelector('input[type=email]'), msg = f.querySelector('[data-wl-msg]'), btn = f.querySelector('button[type=submit]');
    var label = f.querySelector('[data-wl-btn-label]');

    function setBusy(on) {
      busy = on;
      f.classList.toggle('is-busy', on);
      f.setAttribute('aria-busy', on ? 'true' : 'false');
      if (btn) { btn.disabled = on; btn.setAttribute('aria-disabled', on ? 'true' : 'false'); }
      if (label) label.textContent = on ? 'Joining…' : 'Join the waitlist';
      msg.textContent = '';
    }

    function showThanks() {
      var reveal = function () {
        f.hidden = true;
        below.classList.remove('is-leaving');
        if (thanks) { thanks.hidden = false; try { thanks.focus({ preventScroll: true }); } catch (e) { thanks.focus(); } }
      };
      if (RM || !thanks) { reveal(); return; }
      below.classList.add('is-leaving');
      setTimeout(reveal, 550);
    }

    f.addEventListener('submit', function (e) {
      e.preventDefault();
      if (busy) return;
      if (!okEmail(inp.value)) {
        inp.classList.add('is-bad'); inp.setAttribute('aria-invalid', 'true');
        msg.textContent = 'That email doesn’t look right. Try again?'; inp.focus(); return;
      }
      inp.classList.remove('is-bad'); inp.removeAttribute('aria-invalid');

      var honey = f.querySelector('input[name=_honey]');
      if (honey && honey.value) { showThanks(); return; } /* bot filled the trap: no request */

      var data = {};
      new FormData(f).forEach(function (v, k) { data[k] = v; });
      data.email = inp.value.trim();

      setBusy(true);
      var ctrl = window.AbortController ? new AbortController() : null;
      var timedOut = false;
      var timer = setTimeout(function () { timedOut = true; if (ctrl) ctrl.abort(); }, TIMEOUT);

      fetch(f.getAttribute('action') || ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify(data),
        signal: ctrl ? ctrl.signal : undefined
      })
        .then(function (r) {
          return r.text().then(function (t) {
            var j = null; try { j = JSON.parse(t); } catch (e) {}
            return { ok: r.ok, body: j };
          });
        })
        .then(function (res) {
          clearTimeout(timer);
          if (isAccepted(res.body)) { showThanks(); return; } /* stays busy: form is gone */
          setBusy(false);
          msg.textContent = FAIL;
        })
        .catch(function () {
          clearTimeout(timer);
          setBusy(false);
          msg.textContent = timedOut ? SLOW : FAIL;
        });
    });
  });
})();
