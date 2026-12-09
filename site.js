/* LUUM landing: waitlist signup via /api/waitlist (Resend) */
(function () {
  var ENDPOINT = 'https://luumstudio-api.vercel.app/api/waitlist'; /* fallback; the form's action attribute wins */
  var BEAT = 500; /* ms of "Joining…" before the thank-you */
  var okEmail = function (v) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()); };
  var RM = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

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

      var honey = f.querySelector('input[name=website]');
      if (honey && honey.value) { showThanks(); return; } /* bot filled the trap: no request */

      /* Thank-you shows after a short beat; the signup is sent in the background.
         Form-encoded body = simple CORS request (no preflight), and keepalive lets it finish. */
      var params = new URLSearchParams();
      params.set('email', inp.value.trim());
      params.set('website', honey ? honey.value : '');
      setBusy(true);
      try {
        fetch(f.getAttribute('action') || ENDPOINT, {
          method: 'POST',
          keepalive: true,
          headers: { 'Accept': 'application/json' },
          body: params
        }).catch(function () {});
      } catch (err) {}
      setTimeout(showThanks, BEAT);
    });
  });
})();
