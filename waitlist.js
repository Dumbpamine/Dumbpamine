/* Waitlist form for a static site.
   Set data-endpoint on #wl-form to a form-service URL that accepts JSON POST,
   or data-mailto to an address as a fallback. With neither, the form says it opens soon. */
(() => {
  const f = document.getElementById('wl-form');
  if (!f) return;
  const note = document.getElementById('wl-note');
  const endpoint = f.dataset.endpoint.trim(), mailto = f.dataset.mailto.trim();
  const say = (t, cls) => { note.textContent = t; note.className = 'note' + (cls ? ' ' + cls : ''); };
  if (!endpoint && !mailto) say('Waitlist segera dibuka.');
  f.addEventListener('submit', async e => {
    e.preventDefault();
    const email = f.email.value.trim(), minat = f.minat.value;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return say('Email belum valid.', 'err');
    if (endpoint) {
      const btn = f.querySelector('button'); btn.disabled = true; say('Mengirim…');
      try {
        const r = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ email, minat }) });
        if (!r.ok) throw new Error(r.status);
        f.reset(); say('Terima kasih, kamu sudah masuk waitlist.', 'ok');
      } catch { say('Gagal mengirim. Coba lagi sebentar lagi.', 'err'); }
      btn.disabled = false;
    } else if (mailto) {
      location.href = 'mailto:' + mailto + '?subject=' + encodeURIComponent('Waitlist Dumbpamine') + '&body=' + encodeURIComponent('Email: ' + email + '\nMinat: ' + minat);
      say('Aplikasi email kamu akan terbuka untuk mengirim pendaftaran.', 'ok');
    } else {
      say('Waitlist segera dibuka. Coba lagi nanti ya.', 'err');
    }
  });
})();
