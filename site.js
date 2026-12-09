/* LUUM landing: waitlist signup via FormSubmit */
(function () {
  var ENDPOINT = 'https://formsubmit.co/ajax/hello@wearluum.com';
  var OK = 'You’re on the list. We’ll be in touch before the doors open.';
  var FAIL = 'Sorry, something went wrong. Please try again in a moment.';
  var okEmail = function (v) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()); };

  [].forEach.call(document.querySelectorAll('[data-wl-form]'), function (f) {
    var busy = false;
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      if (busy) return;
      var inp = f.querySelector('input[type=email]'), msg = f.querySelector('[data-wl-msg]'), btn = f.querySelector('button[type=submit]');
      if (!okEmail(inp.value)) {
        inp.classList.add('is-bad'); inp.setAttribute('aria-invalid', 'true');
        msg.textContent = 'That email doesn’t look right. Try again?'; inp.focus(); return;
      }
      inp.classList.remove('is-bad'); inp.removeAttribute('aria-invalid');

      var data = {};
      new FormData(f).forEach(function (v, k) { data[k] = v; });
      data.email = inp.value.trim();

      busy = true; if (btn) btn.disabled = true; msg.textContent = '';
      fetch(f.getAttribute('action') || ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify(data)
      })
        .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, body: j }; }, function () { return { ok: false, body: {} }; }); })
        .then(function (res) {
          var s = res.body && res.body.success;
          if (res.ok && (s === true || s === 'true')) {
            f.classList.add('is-done');
            msg.textContent = OK;
          } else {
            msg.textContent = FAIL;
          }
        })
        .catch(function () { msg.textContent = FAIL; })
        .then(function () { busy = false; if (btn) btn.disabled = false; });
    });
  });
})();
