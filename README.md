# Dumbpamine

Situs resmi **Dumbpamine**: halaman perkenalan perusahaan dan pintu masuk ke terminal.

- Live: https://dumbpamine.github.io/Dumbpamine/
- Tombol utama mengarah ke [IDX Quant Terminal](https://dumbpamine.github.io/idx-quant-terminal/)

Situs statis murni (HTML + CSS, tanpa build). Deploy otomatis dari branch `main`.

## Waitlist

Form ada di `index.html` (`#wl-form`). Isi salah satu atribut:

- `data-endpoint="https://formspree.io/f/XXXXXXX"`: URL form service yang menerima POST JSON (email + minat).
- `data-mailto="halo@domainkamu.id"`: cadangan, membuka aplikasi email pengunjung.

Kalau keduanya kosong, form menampilkan "Waitlist segera dibuka".

## Domain sendiri (mis. dumbpamine.id)

1. Beli domain di registrar mana pun.
2. Di DNS registrar, tambahkan:
   - Domain utama (`dumbpamine.id`): 4 record **A** ke `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
     (opsional AAAA: `2606:50c0:8000::153`, `2606:50c0:8001::153`, `2606:50c0:8002::153`, `2606:50c0:8003::153`).
   - `www`: record **CNAME** ke `dumbpamine.github.io`.
3. Buat file `CNAME` di root repo ini berisi satu baris: `dumbpamine.id`.
4. Di Settings → Pages repo ini, isi Custom domain `dumbpamine.id`, tunggu cek DNS lolos, lalu centang **Enforce HTTPS**.
5. Ubah link internal yang masih `dumbpamine.github.io/...` bila terminal juga dipindah ke subdomain.
