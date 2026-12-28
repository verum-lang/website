---
sidebar_position: 4
title: Verum Studio
description: Ruang kerja grafis berbasis peramban untuk penyuntingan Verum lokal dan simpul jarak jauh, penelusuran kesalahan VBC interaktif, Proof Infoview, promosi CBGR, titik pemeriksaan, dan kolaborasi agen yang ditinjau.
locale: "id"
canonicalId: "tooling/studio"
canonicalSha256: "87516fbf362d7ece"
slug: "/id/docs/tooling/studio"
---

# Verum Studio {#verum-studio}

Verum Studio membuka ruang kerja di peramban Anda. Sunting kode sumber Verum, jalankan
skrip, periksa modul, atau periksa teorema maupun kontrak fungsi berhingga sambil menjaga kode sumber
dan hasilnya tetap terlihat bersamaan. Untuk tur visual dengan tangkapan layar tema Gelap dan Terang
berdampingan, lihat **[ikhtisar Verum Studio](/id/studio)**.

<StudioShot view="workspace" hydrate="visible" locale="id" />

## Tur Studio 5 menit {#five-minute-studio-tour}

Baru menggunakan Verum Studio? Ikuti lima langkah berikut untuk melangkah dari peluncuran hingga penelusuran kesalahan langsung dan inspeksi bukti:

1. **Luncurkan:** jalankan `verum studio ./my-project` (atau `verum-studio --workspace ./my-project` mandiri) dan buka URL bertoken `http://127.0.0.1:<port>/#<token>` yang dicetak ke terminal Anda.
2. **Sunting & periksa:** buka berkas `.vr` mana saja di pohon ruang kerja; diagnostik, tipe hover, dan pelengkapan berjalan terhadap kompilator dan indeks LSP bersama.
3. **Jalankan atau telusuri kesalahan VBC:** picu Run untuk mengalirkan stdout/stderr di panel keluaran, atau pasang breakpoint di tepi editor (*gutter*) dan mulai penelusur kesalahan VBC interaktif untuk menginspeksi bingkai dan variabel lokal.
4. **Inspeksi bukti & CBGR:** letakkan kursor pada kontrak `theorem`, `requires`/`ensures`, atau referensi untuk melihat kewajiban Proof Infoview dan petunjuk promosi tingkat CBGR secara berdampingan.
5. **Titik pemeriksaan & tinjauan:** ambil titik pemeriksaan ruang kerja sebelum pemfaktoran ulang besar atau suntingan agen yang ditinjau, lalu bandingkan (*diff*) atau pulihkan langsung dari panel titik pemeriksaan.

## Memulai ruang kerja {#start-a-workspace}

Bangun host Studio mandiri dan pekerja pembuktian sumber (source proof worker) dari repositori
Verum:

```bash
cargo build --release -p verum_workbench -p verum_source_proof
mkdir -p experiments
target/release/verum-studio --workspace ./experiments \
  --verum /path/to/verum \
  --proof ./target/release/verum-source-replay
```

Buka URL yang dicetak oleh proses tersebut. URL tersebut memuat kredensial
sesi; jaga kerahasiaannya. Aset editor sudah dibundel, sehingga penyuntingan dan
eksekusi lokal tidak memerlukan CDN atau layanan Node.js yang berjalan. Untuk menghosting Studio
pada simpul pengembangan, pembangunan, atau GPU jarak jauh, berikan `--host` dan `--port` (lihat
[Hosting lokal dan simpul jarak jauh](#local-and-remote-node-hosting) di bawah ini).

Tanpa token, Studio menampilkan halaman koneksi. Ruang kerja baru terbuka setelah
server menerima kredensial tersebut; tombol Escape tidak melewati langkah ini. Token
disimpan di tab peramban saat ini dan diperiksa pada setiap permintaan API. Akses sesi yang
ditolak akan mengunci kembali ruang kerja sambil mempertahankan draf editor Anda.

Build CLI yang menyertakan Studio juga menyediakan `verum studio [WORKSPACE]`, dengan
`verum playground` sebagai alias. Gunakan `--codex` atau `--agy` untuk memilih
eksekutabel penyedia lokal dan `--proof` untuk memilih pekerja pembuktian sumber. Studio
mencari nama eksekutabel bawaan pada `PATH`.

### Hosting lokal dan simpul jarak jauh {#local-and-remote-node-hosting}

Baik `verum studio [WORKSPACE]` (alias `verum playground`) maupun `verum-studio`
mandiri mendukung sesi lokal host tunggal serta hosting pada server
pengembangan, pembangunan, atau GPU jarak jauh:

| Flag CLI | Variabel lingkungan | Bawaan | Tujuan |
| --- | --- | --- | --- |
| `--host <IP_OR_HOST>` | `VERUM_STUDIO_HOST` | `127.0.0.1` | Alamat IP atau nama host antarmuka pengikatan (`127.0.0.1`, `::1`, `0.0.0.0`, `::`, atau IP LAN / WireGuard / Tailscale tertentu). |
| `--port <PORT>` | — | `0` | Port dengar TCP eksplisit untuk simpul jarak jauh, reverse proxy, atau kontainer (`0` memilih port yang tersedia). |
| `--public-origin <ORIGIN>` (dapat diulang) | `VERUM_STUDIO_PUBLIC_ORIGIN` (dipisahkan koma) | *(tidak ada)* | Mengikat header `Host` dan `Origin` yang diizinkan di balik reverse proxy HTTPS (mis. `https://studio.node1.example.com`). |
| `--token <TOKEN>` | `VERUM_STUDIO_TOKEN` | *(dihasilkan)* | Token sesi pra-berbagi opsional (`>= 24` karakter non-spasi yang dapat dicetak). Jika diabaikan, Studio menghasilkan token CSPRNG 256-bit baru saat memulai. |

Secara bawaan, Studio mengikat ke `127.0.0.1` dengan perlindungan DNS-rebinding yang ketat dan
menerima baik `127.0.0.1:<port>` maupun `localhost:<port>`, yang bekerja langsung
melalui penerusan port SSH.

**1. Penerusan port SSH (ikatan loopback bawaan):**

```bash
# Pada simpul jarak jauh
verum studio /srv/project --port 7788

# Pada mesin lokal Anda
ssh -L 7788:127.0.0.1:7788 user@remote-node
```

Buka URL `http://127.0.0.1:7788/...` (atau `http://localhost:7788/...`) yang dicetak
di peramban lokal Anda.

**2. Ikatan antarmuka WireGuard atau Tailscale langsung:**

```bash
verum studio /srv/project \
  --host 100.64.0.12 \
  --port 7788
```

Saat diikat ke IP non-loopback tertentu tanpa `--public-origin`, Studio mengunci
`Host` ke antarmuka tersebut dan mengharuskan header `Origin` peramban cocok dengan host
dan port yang sama.

**3. Reverse proxy HTTPS (nginx, Caddy, Traefik, Tailscale Serve):**

```bash
verum studio /srv/project \
  --host 127.0.0.1 \
  --port 7788 \
  --public-origin https://studio.node1.example.com \
  --token "$VERUM_STUDIO_TOKEN"
```

Studio mengunci baik `Host` maupun `Origin` ke asal publik yang dideklarasikan dan mengirim
`X-Accel-Buffering: no` secara otomatis pada aliran Server-Sent Events miliknya
(`GET /events`) sehingga reverse proxy mengirimkan pembaruan langsung tanpa buffering.

**4. Ikatan antarmuka wildcard (`0.0.0.0` atau `::`) untuk kontainer atau simpul jarak jauh:**

```bash
verum studio /srv/project \
  --host 0.0.0.0 \
  --port 7788 \
  --token "$VERUM_STUDIO_TOKEN"
```

Saat diikat ke alamat wildcard tanpa `--public-origin`, Studio menerima header `Host` apa pun
yang valid secara sintaksis asalkan `Origin` peramban cocok dengan host dan port yang
sama. Tambahkan `--public-origin` kapan pun Anda ingin membatasi `Host` dan
`Origin` ke titik akhir publik tertentu. Saat memulai, Studio mencetak URL akses
bertoken (`http://<bind>/#<token>`, atau `<public-origin>/#<token>` bersama
`Listening on: http://<bind>`) dan mengeluarkan pengingat transport mode jarak jauh ketika
diikat melampaui loopback.

:::caution{title="Batas keamanan dan eksekusi"}
Autentikasi token Bearer waktu-konstan wajib ada pada setiap permintaan `/api` dan
`/events`, dan permintaan CSRF lintas-asal ditolak. Studio berbicara menggunakan
HTTP biasa pada pendengar yang terikat: selalu akhiri enkripsi transport melalui
reverse proxy HTTPS, WireGuard, Tailscale, atau terowongan SSH saat mengekspos
Studio melampaui loopback. Program yang dikirimkan dieksekusi dengan izin sistem operasi
akun host jarak jauh—buka dan eksekusi hanya kode yang Anda percayai.
Anggaran waktu-dinding (wall-time) dan keluaran luar merupakan batas sumber daya, bukan
kotak pasir (sandbox) sistem operasi. Penyuntingan kolaboratif multipengguna tidak didukung.
:::

## Mengatur ruang kerja Anda {#arrange-your-workspace}

Panah pada header panel menciutkan Explorer dan Collaborator menjadi rel
sempit berisi status berkas dan agen, serta menciutkan Results menjadi bilah ringkasan. Pilih
rel atau panah Results untuk memulihkannya. Seret pembagi untuk mengubah ukuran panel;
saat pembagi difokuskan, gunakan tombol panah, Home atau End, atau Enter untuk menciutkan.
Ukuran panel dan preferensi penciutan disimpan di peramban ini.
Header menyediakan palet perintah, tombol panel, peralihan tema, dan Settings.
Arahkan kursor ke ikon tindakan atau fokuskan dengan papan ketik untuk melihat labelnya. Tombol tema
beralih langsung antara System, Light, dan Dark; System mengikuti preferensi
sistem operasi Anda.

Studio mempertahankan ruang untuk editor saat jendela menyempit. Memperluas satu panel
sisi memberinya prioritas ketika kedua panel sisi tidak muat sekaligus. Pada layar kecil,
gunakan navigasi bawah untuk berpindah panel. Pada jendela yang pendek, memperluas Results
menggunakan area tengah; menciutkannya kembali ke editor. Bilah gulir tetap
halus saat diam dan muncul saat berinteraksi.

Editor mendukung **bilah multi-tab** untuk menjaga beberapa berkas ruang kerja tetap terbuka
secara bersamaan, bersama kontrol **ukuran font** dan **ligatur pemrograman**
di **Settings** (disimpan per peramban bersama tata letak panel dan pilihan tema).

## Perintah papan ketik {#keyboard-commands}

<StudioShot view="commands" hydrate="visible" locale="id" />

Buka **Command palette** dengan Command/Ctrl + Shift + P atau ikon headernya.
Cari berdasarkan nama perintah yang diterjemahkan atau pengidentifikasi perintah yang stabil, gunakan Atas/Bawah untuk
memilih, dan Enter untuk mengeksekusi. Escape menutup palet dan mengembalikan fokus.
Perintah yang tidak tersedia tetap terlihat tetapi tidak dapat dieksekusi. Perintah palet dan
tombol bilah alat menggunakan tindakan serta pemeriksaan ketersediaan yang sama.

| Tindakan | Pintasan bawaan |
| --- | --- |
| Palet perintah (Command palette) | Command/Ctrl + Shift + P |
| Pintasan papan ketik (Keyboard shortcuts) | F1 |
| Pengaturan (Settings) | Command/Ctrl + Comma |
| Cari berkas proyek | Command/Ctrl + P |
| Alihkan Explorer | Command/Ctrl + B |
| Alihkan Collaborator | Command/Ctrl + Shift + B |
| Alihkan Results | Command/Ctrl + J |
| Fokus ke editor / collaborator / results | Alt + 1 / 2 / 3 |
| Simpan kode sumber | Command/Ctrl + S |
| Jalankan kode sumber, saat editor difokuskan | Command/Ctrl + Enter |
| Periksa modul, saat editor difokuskan | Command/Ctrl + Shift + Enter |
| Periksa deklarasi, saat editor difokuskan | Alt + Shift + Enter |
| Cari di kode sumber | Command/Ctrl + F |
| Pencarian Ruang Kerja (Workspace Search) | Command/Ctrl + Shift + F |
| Pergi ke baris | Alt + G |
| Pergi ke definisi | F12 |
| Intip definisi | Alt + F12 |
| Pergi ke implementasi | Alt + Shift + F12 |
| Cari semua referensi | Shift + F12 |
| Simbol dokumen / Simbol ruang kerja | Command/Ctrl + Shift + O / Alt + Shift + O |
| Hierarki pemanggilan | Alt + Shift + H |
| Tampilkan tipe dan dokumentasi | Command/Ctrl + Shift + Space |
| Navigasi mundur / maju | Ctrl + F12 / Ctrl + Shift + F12 |
| Diagnostik berikutnya / sebelumnya di editor | F8 / Shift + F8 |
| Ganti nama simbol lintas berkas | F2 |
| Format dokumen | Alt + Shift + F |
| Minta pelengkapan kode (completion) | Ctrl + Space |
| Alihkan titik henti (breakpoint) | F9 |
| Debugger lanjutkan / lewati langkah / masuk ke langkah / keluar dari langkah / hentikan | F5 / F10 / F11 / Shift + F11 / Shift + F5 |
| Buka Proof Infoview & Peta Panas CBGR | Alt + Shift + P |
| Periksa analisis pelolosan CBGR | Alt + Shift + E |
| Promosikan referensi CBGR yang aman (`&T` → `&checked T`) | Alt + Shift + C |
| Kirim pesan agen, saat penyusun pesan difokuskan | Command/Ctrl + Enter |

**Tampilkan tipe dan dokumentasi** membuka hover LSP yang sama seperti yang digunakan tetikus,
termasuk tanda tangan (signature) terformat dan dokumentasi. Tekan Escape
untuk menutupnya. Memindahkan kursor atau menyunting dokumen akan menutup sembulan
papan ketik tersebut. Perintah ini juga tersedia di palet dan dapat dipetakan ulang.

**Format dokumen** menggunakan operasi pemformatan LSP Verum bersama dan
eksekutabel Verum yang dikonfigurasi. Perintah ini menyunting buffer saat ini tanpa menyimpan dan
membuat satu langkah urungkan (undo). Jika dokumen berubah saat pemformatan berlangsung, Studio menolak
hasil yang usang. Rentang yang tidak valid, penyuntingan yang tumpang tindih, dan penyuntingan yang membelah karakter
Unicode ditolak sebelum perubahan apa pun diterapkan. Pemformat menjaga
komentar tetap melekat pada token kode yang sama dan mempertahankan ejaan literal.
Pengurutan impor dilewati dalam berkas yang berisi komentar atau token multibaris.
Kegagalan pemformatan melaporkan penyebabnya dan membiarkan buffer tidak berubah.

Buka **Settings → Keyboard shortcuts** atau tekan F1 untuk mencari, menyunting, atau mengatur ulang
ikatan pintasan. Masukkan kombinasi seperti `Mod+Shift+K` atau `F6`, lalu tekan Enter
di kolom tersebut atau pilih ikon Apply-nya. `Mod` mengikuti platform: Command pada
macOS dan Ctrl di sistem lain. `Ctrl` dan `Meta` memilih pengubah eksplisit;
`Alt` dan `Shift` dapat mengkualifikasi tombol. Tanda baca menggunakan nama tombol fisik seperti
`Slash` atau `Comma`. Ikatan mengikuti posisi tombol di seluruh tata letak papan ketik.
Ikatan kosong menonaktifkan pintasan; pengaturan ulang mengembalikan bawaannya. Kombinasi asli
Studio tetap dicadangkan setelah pemetaan ulang agar tidak secara tidak terduga
memanggil tindakan peramban seperti Save Page.

Ikatan Studio yang berkonflik dalam konteks yang tumpang tindih akan ditolak. Editor
dan penyusun pesan agen dapat berbagi pintasan karena konteks masukannya
terpisah. Perintah editor inti, termasuk undo, redo, pencarian, dan pelengkapan kode,
berpartisipasi dalam registri ini; ikatan sebelumnya berhenti dikirim setelah
pemetaan ulang. Pemilihan teks asli, pergerakan kursor, dan pintasan penyuntingan editor
lainnya tetap berfungsi. Ikatan kustom lebih diutamakan daripada bawaan editor
tersebut. Reservasi peramban dan sistem operasi tetap dapat mencegah
beberapa kombinasi mencapai halaman.

Preferensi disimpan di peramban ini. Tooltip dan petunjuk pintasan aksesibilitas
mencerminkan ikatan yang aktif. Dialog dan komposisi metode masukan (IME) menangguhkan
pengiriman perintah ruang kerja. Tab berpindah antar kontrol; gunakan tombol panah di pohon berkas,
tab hasil, dan pembagi yang difokuskan. Escape diikuti Tab memungkinkan Anda meninggalkan
editor tanpa menyisipkan indentasi. Kontrol pohon lokal dan palet juga
menghormati komposisi metode masukan serta pengubah tombol yang tepat. Menahan Enter tidak
berulang kali membuka berkas atau mengeksekusi perintah palet; navigasi panah dapat
berulang. Di pohon berkas, Alt + Enter membuka tinjauan berkas yang berubah dan tidak melakukan apa pun
untuk berkas yang tidak berubah.

## Menavigasi proyek dan meninjau perubahan {#navigate-a-project-and-review-changes}

Navigasi kode sumber menyimpan lokasi berkas dan pilihan untuk sesi ini. Gunakan ikon
Back/Forward atau perintah papan ketiknya untuk kembali dari definisi,
diagnostik, dan tautan arsitektur. Penyuntingan memetakan ulang lokasi di dalam buffer
saat ini. Membatalkan peralihan berkas mempertahankan draf dan tujuan riwayat.
Jika berkas yang disimpan berubah secara eksternal, Studio membuka kode sumber saat ini dan melaporkan
bahwa Studio tidak memulihkan pilihan yang usang. Perintah-perintah ini dapat dipetakan ulang
di **Settings → Keyboard shortcuts**.

Explorer memuat direktori saat Anda memperluasnya dan mendukung pengelolaan berkas ruang kerja
(**buat**, **ganti nama**, dan **hapus** berkas dan folder, dengan
konfirmasi dan validasi keamanan jalur). Subpohon yang tertutup tidak memerlukan
pemindaian rekursif awal. Status perluasan folder diingat per ruang kerja. Gunakan
tombol panah untuk bernavigasi, Kiri/Kanan untuk menciutkan atau memperluas, Enter untuk membuka berkas,
dan Home/End untuk mencapai entri pertama atau terakhir yang terlihat. Mengetik awalan nama berkas
memindahkan fokus di dalam pohon yang terlihat. **Collapse folders** memulihkan tampilan akar.

Filter berkas mencari jalur di seluruh proyek, termasuk folder yang tertutup.
Setelah Command/Ctrl + P, ketik sebuah jalur dan tekan Enter untuk membuka berkas pertama yang
cocok. Bawah/Atas memindahkan fokus ke entri pohon pertama/terakhir yang terlihat untuk navigasi
papan ketik lebih lanjut. Hasil mempertahankan hierarki foldernya. Pencarian berhenti setelah 200 kecocokan atau 50.000
entri yang dikunjungi dan melaporkan pemotongan; persempit kueri untuk mempersempit hasil.
Satu direktori dapat berisi paling banyak 10.000 entri yang terekspos. Jalur tersembunyi,
symlink, `target`, `node_modules`, dan `llvm` dikecualikan dari navigasi.

**Changes** memfilter pohon ke perubahan Git, termasuk berkas yang dihapus dan belum dilacak
(untracked). Hitungan folder merangkum turunan yang berubah. Lencana dua karakter mempertahankan
status indeks Git dan pohon kerja secara terpisah: `M` berarti dimodifikasi, `A` ditambahkan,
`D` dihapus, `R` diganti nama, dan `??` belum dilacak; titik berarti tidak berubah di sisi tersebut.
Status konflik tetap terlihat. Catatan kaki membedakan cabang Git, ruang kerja
tanpa Git, dan inspeksi Git yang tidak tersedia.

Pilih lencana perubahan atau tekan Alt+Enter pada berkas yang berubah untuk meninjaunya.
**Staged** membandingkan indeks dengan HEAD; **Working tree** membandingkan berkas yang disimpan
dengan indeks. Berkas yang belum dilacak menampilkan teks tersimpan lengkapnya. Draf editor yang belum disimpan
memiliki titik terpisah dan bukan merupakan bagian dari kedua perbandingan Git tersebut. Dari tampilan
perubahan, Studio mendukung **staging** (`workspace.git_stage`),
**unstaging** (`workspace.git_unstage`), dan **committing**
(`workspace.git_commit`) perubahan yang telah ditinjau secara langsung; operasi reset dan
discard yang bersifat destruktif tetap berada di luar Studio.
Status disegarkan secara otomatis melalui peristiwa ruang kerja langsung saat halaman
terlihat; **Refresh files** meminta pembaruan segera.
Penyegaran mempertahankan baris berkas yang ada, fokus papan ketik, dan tombol tinjauan perubahan.
Jika berkas yang difokuskan menghilang, fokus berpindah ke induk yang masih ada atau baris
tetangga; pohon yang kosong mengembalikan fokus ke filter berkas.
Status dan patch Git mendeskripsikan waktu pembacaannya, bukan snapshot repositori atomik.

### Titik pemeriksaan dan pencarian ruang kerja {#checkpoints-and-workspace-search}

**Workspace Search** (`Command/Ctrl + Shift + F`) membuka panel pencarian yang dapat disematkan
untuk mencari di seluruh berkas ruang kerja yang tersimpan dengan pencocokan ekspresi reguler,
pencocokan kata utuh, tombol kepekaan huruf besar/kecil, serta filter jalur
sertakan/kecualikan. Memilih kecocokan akan langsung melompat ke berkas dan baris tersebut.

**Titik pemeriksaan (Checkpoints)** mengambil snapshot status berkas ruang kerja di bawah
`.verum-studio/checkpoints/` sehingga Anda dapat bereksperimen dengan aman sebelum penyuntingan luas atau
refaktor:

- `checkpoint.create` menangkap snapshot bernama dari berkas ruang kerja yang dilacak.
- `checkpoint.list` menelusuri titik pemeriksaan yang tersimpan beserta stempel waktu dan jumlah berkas.
- `checkpoint.diff` menampilkan pratinjau unified diff langsung antara titik pemeriksaan dan ruang kerja saat ini.
- `checkpoint.restore` mengembalikan berkas ke titik pemeriksaan dan memuat ulang tab editor terbuka yang terdampak secara bersih.

Penyuntingan multi-berkas (seperti ganti nama `F2` lintas berkas dan set penyuntingan agen yang terverifikasi)
membuat titik pemeriksaan pra-penerapan otomatis sebelum menulis perubahan ke disk.

Studio juga memelihara pemantau sistem berkas (filesystem watcher) yang terhubung ke server bahasa
(`didChangeWatchedFiles`) dan mendorong diagnostik langsung, peristiwa pemantau, pembaruan Git,
serta notifikasi debug/uji ke tab yang terhubung melalui aliran
Server-Sent Events terautentikasi (`GET /events`).

Alat agen yang ditinjau `verum_files` dan `verum_changes` menggunakan layanan direktori,
pencarian jalur, dan Git yang sama ini. Penemuan sistem berkas tidak menetapkan analisis
kompilator atau cakupan pembuktian. Proposal kode sumber Verum mempertahankan kemampuan
khusus sumber dan pemeriksaan revisinya.

Membuka, memuat ulang, atau membuat dokumen memeriksa bahwa draf saat ini tidak
berubah saat pembacaan atau konfirmasi sedang tertunda. Jika Anda terus mengetik,
Studio mempertahankan draf tersebut dan mengumumkan bahwa transisi harus dicoba ulang.
Menyimpan draf juga mempertahankan penyuntingan yang dibuat saat permintaan simpan sedang berjalan.

## Meninjau lint proyek {#review-project-lint}

<StudioShot view="diagnostics" hydrate="visible" locale="id" />

Buka **Results → Diagnostics** dan pilih **Project lint**. Studio memindai kode sumber
Verum yang tersimpan di seluruh ruang kerja dan menerapkan konfigurasi lint dari setiap
paket. Cari berdasarkan jalur berkas, aturan, pesan, atau saran. Pilih tingkat keparahan
untuk mempersempit hasil. Tab menampilkan jumlah kecocokan dan total ketika
filter aktif. Ringkasan juga menampilkan berapa banyak kecocokan yang ada di layar dan
berapa banyak berkas yang diterima parser. Pilih temuan untuk membuka lokasi
kode sumbernya.

Gunakan tanda kutip ganda untuk mencari frasa persis dalam satu bidang. Anda dapat
menggabungkan frasa dengan kata terpisah. Misalnya, `main.vr "unused import"`
mencocokkan jalur dan frasa dalam temuan yang sama. Pencocokan mengabaikan huruf besar/kecil.
Tanda kutip pembuka mengelompokkan sisa teks saat Anda mengetik.

Tekan **Enter** di bidang pencarian proyek untuk membuka temuan pertama yang
ditampilkan. **Shift + Enter** membuka temuan terakhir yang ditampilkan. Pilih **Show
more findings** untuk menyertakan grup berikutnya dalam navigasi papan ketik.

Gunakan **Copy visible diagnostics** di samping filter proyek untuk menyalin
temuan yang ditampilkan secara berurutan. **Show more findings** menambahkan kecocokan berikutnya
ke laporan. Setiap entri mencakup tingkat keparahan, aturan, jalur relatif ruang kerja,
dan pesan, ditambah baris dan kolom berbasis satu serta **Suggested action**
bila tersedia. Laporan mengecualikan payload suntingan, hash sumber, dan
perubahan yang belum disimpan. Segarkan inspeksi setelah mengubah sumber yang tersimpan.

Perluas **Files that could not be parsed** untuk membuka berkas apa pun yang terdampak, bahkan
saat temuannya disaring atau berada di halaman berikutnya. Jika berkas gagal
diurai dan laporan tidak memiliki diagnostik parser untuknya, Studio menghitung satu
kesalahan untuk berkas tersebut. Aturan yang memindai teks masih dapat melaporkan temuan lain.

**Suggested action** menampilkan saran linter di bawah pesan. Saat
linter juga menyediakan suntingan, pilih **Review suggested edit** untuk memeriksa
teks persis yang akan diubah oleh aturan tersebut. **Apply to editor** membuat satu
suntingan yang dapat diurungkan. Simpan berkas saat perubahan sudah siap. Jika kode sumber berubah
setelah inspeksi, segarkan laporan sebelum menerapkan suntingan.

Palet perintah mengekspos **Inspect project with linter**. Agen menggunakan
`verum_lint` dan klien baris perintah menggunakan `verum lint --inspect`. Setiap laporan
mencakup SHA-256 sumber dan rentang suntingan UTF-16 untuk setiap berkas yang terdampak.
Dalam laporan JSON, bidang opsional `finding.suggestion` menyimpan teks biasa.
Sebuah temuan dapat memiliki saran tanpa suntingan yang dapat diterapkan secara mesin.
Server bahasa menyertakan saran tersebut pada baris terpisah dari pesan
diagnostik.

### Pelari Uji Asli (Native Test Runner) {#native-test-runner}

Studio mengintegrasikan **Native Test Runner** di panel Results untuk menemukan
dan menjalankan rangkaian `@test` di seluruh ruang kerja tanpa meninggalkan editor.
Filter pengujian berdasarkan nama atau modul, periksa status lulus/gagal/dilewati serta diagnostik
kegagalan per pengujian, dan lompat langsung ke asersi yang gagal. Agen memanggil
pelari yang sama melalui `verum_test`.

## Memilih bahasa antarmuka {#choose-an-interface-language}

Buka **Settings** untuk memilih bahasa Inggris atau Rusia serta memeriksa jalur ruang kerja,
alamat server, dan status koneksi.
Pada awalnya Studio mengikuti bahasa peramban yang didukung dan mengingat pilihan
eksplisit. Peralihan memperbarui antarmuka, label aksesibilitas, dan pencarian editor
tanpa memuat ulang ruang kerja atau membuang draf, riwayat urung, maupun operasi
yang aktif. Kode sumber, diagnostik kompilator, laporan pembuktian, dan respons agen
mempertahankan teks aslinya.

## Memeriksa build pustaka standar {#inspect-a-standard-library-build}

Di **Settings → Standard library report**, pilih log build lokal dengan satu
baris `[stdlib-unavailable]` atau berkas JSON yang berisi laporan dari
baris tersebut. Peramban membaca berkas yang dipilih secara lokal. Totalnya mendeskripsikan
build yang menghasilkan laporan tersebut. Daftar yang kosong membuat perilaku runtime
tidak teruji.

Filter berdasarkan bagian mana pun dari nama modul, fungsi, atau operasi. Pencarian mengabaikan
huruf besar/kecil. Grup yang cocok akan diperluas dan jumlah terfilter muncul terpisah
dari total build. Setiap entri memberikan offset byte dalam kode sumber modul
yang digunakan untuk build tersebut. **Clear filter** memulihkan grup sebelumnya. Memilih
laporan saat ini yang lain akan menghapus pencarian.

Untuk membandingkan build, pilih berkas yang lebih lama di bawah **Previous report (optional)**.
Studio mencantumkan operasi mana yang muncul, mana yang menghilang, dan mana yang tetap ada.
Studio mengelompokkan pemanggilan berulang berdasarkan modul, fungsi, dan operasi. Memindahkan pemanggilan
ke offset byte yang berbeda membuat hitungannya tidak berubah.

Perbandingan mencakup kedua laporan lengkap. Bidang pencarian hanya memfilter
laporan saat ini. Pilih **Remove previous report** untuk kembali ke satu
build. Suatu pemanggilan dapat menghilang ketika modul keluar dari build, jadi gunakan pengujian
runtime terpisah untuk memastikan bahwa suatu fitur berfungsi.

## Menjelajahi skrip {#explore-a-script}

Eksperimen pemula adalah skrip Verum yang lengkap:

```verum
#!/usr/bin/env verum
let answer = 6 * 7;
print(answer);
```

Pilih **Run** untuk mengeksekusinya melalui entri skrip stdin CLI.
Keluarannya adalah `42`. Buffer yang dikirimkan dieksekusi meskipun belum
disimpan. Mode skrip menggunakan implementasi bahasa dan pustaka standar yang sama
dengan CLI; Studio tidak menerjemahkan eksperimen ke dalam
bahasa lain.

Buka **Execution options** untuk memilih **Source mode**, anggaran waktu-dinding, dan
izin skrip. **Source declarations** mempertahankan sintaks modul dan mengenali
header skrip. **Script entry** secara eksplisit mengizinkan pernyataan tingkat atas dalam
dokumen saat ini. Pilihan ini berlaku untuk analisis editor, Run, dan Check secara bersamaan;
pilihan ini tidak mengubah cara berkas yang diimpor diurai. Pilihan bertahan untuk
tab peramban saat ini. Gunakan header skrip ketika maksudnya harus mengikuti
berkas. Operasi pembuktian memerlukan **Source declarations**.

**Source / CLI defaults** mempertahankan kebijakan frontmatter CLI; tanpa
kebijakan eksplisit, eksekusi bisa tidak terbatas. **Deny all grants** meneruskan
`--deny-all`, menghapus semua izin (grants) termasuk yang ada di frontmatter. **Allow all grants**
meneruskan `--allow-all`. Ini adalah kontrol kebijakan interpreter, bukan isolasi
sistem operasi: cakupannya bergantung pada operasi runtime dan tidak membatasi setiap
jalur FFI atau eksekusi bersarang. Eksekusi hanya kode tepercaya.

**Inspect run plan** menampilkan hash sumber, eksekutabel, anggaran, dan mode yang dipilih
tanpa memulai proses. Menyunting kode sumber atau pengaturan eksekusi membatalkan
rencana yang ditampilkan. Setiap eksekusi menyimpan kontrak yang sama dalam tanda terimanya (receipt); tanda terima
yang lebih lama tanpa mode izin yang tercatat ditampilkan sebagai **Not recorded**. Pemeriksaan modul
dan pembuktian menolak penimpaan izin skrip alih-alih mengabaikannya secara diam-diam.
Alat agen menggunakan perencana dan peluncur yang sama: `verum_plan` memeriksa sebuah
permintaan, sementara eksekusi tetap mengikuti alur tinjauan manusia yang ada.

**Check module** menjalankan `verum check` pada snapshot sumber. Gunakan ini untuk kode sumber
modul, seperti:

```verum
fn main() {
    print(42);
}
```

Header skrip memilih penguraian skrip untuk CLI, LSP, dan Studio. Pernyataan
tingkat atas polos memerlukan **Script entry** di Studio. Mengalihkan mode
membatalkan analisis dan rencana meskipun byte sumber tidak berubah.
Tanda terima mencatat modenya: mode yang berbeda, atau tanda terima yang lebih lama tanpa
mode yang tercatat, tidak dapat disajikan sebagai bukti untuk dokumen saat ini.

Studio mengurutkan penyimpanannya sendiri dan membandingkan revisi disk dengan
revisi yang Anda buka sebelum mengganti berkas. Suntingan eksternal yang terdeteksi
menolak penyimpanan dan membiarkan draf Anda tersedia untuk ditinjau. Ini adalah
deteksi konflik optimistis: penulis independen masih dapat berpacu dengan
penggantian sistem berkas. Hindari penulisan bersamaan saat menerapkan perubahan.
Editor juga membuka dan menyimpan berkas teks proyek UTF-8 biasa hingga 512 KiB.
Run, Check, dan Prove berlaku untuk sumber `.vr`; teks pendukung menggunakan penyuntingan
teks biasa tanpa diagnostik Verum. Jalur tersembunyi, traversal induk, konten
biner, dan symlink ditolak.

## Debugger VBC interaktif {#interactive-vbc-debugger}

Studio menyertakan **debugger interaktif VBC Tingkat 0** terintegrasi untuk menelusuri
program Verum langkah demi langkah langsung dari editor:

- **Titik henti (Breakpoints)**: Klik gutter editor atau tekan **F9** untuk mengalihkan titik henti pada baris yang dapat dieksekusi.
- **Kontrol eksekusi**: Mulai atau lanjutkan dengan **F5**, lewati langkah (step over) dengan **F10**, masuk ke langkah (step into) dengan **F11**, keluar dari langkah (step out) dengan **Shift + F11**, hentikan dengan **Shift + F5**, atau jeda sesi yang berjalan (`debug.pause`).
- **Tumpukan pemanggilan, variabel, dan register**: Periksa frame tumpukan aktif, ikatan lokal, dan register VBC di setiap titik henti. Referensi CBGR merender **pil referensi CBGR** sebaris yang menampilkan tingkat (`&T`, `&checked T`, `&unsafe T`), jenis referensi, generasi, epoch, kapabilitas, dan status keaktifan (liveness).
- **Konsol & evaluator ekspresi**: Periksa keluaran `stdout` dan `stderr` yang ditangkap secara langsung bersama **evaluator ekspresi** (`debug.evaluate`) untuk mengkueri nilai di frame aktif.
- **Penghitung telemetri CBGR**: Lacak jumlah pemeriksaan CBGR langsung, rincian tingkat, dan jumlah kegagalan di bilah telemetri debugger selama eksekusi.

## Memeriksa diagnostik runtime {#inspect-runtime-diagnostics}

Pilih **Run with runtime diagnostics** di palet perintah, atau aktifkan
**Record runtime diagnostics** di Execution options. Perintah ini dapat memiliki
ikatannya sendiri di Keyboard shortcuts. Alat agen yang ditinjau `verum_run`
menerima opsi `runtime_diagnostics: true` yang sama dan mengembalikan tanda terima yang sama.
Gunakan eksekutabel Verum yang mendukung `--runtime-report`.

**Method dispatch measurements** mencatat pengiriman VBC `CallM` yang dieksekusi di
interpreter ini. Setiap baris mengidentifikasi instans modul, pemanggil, posisi bytecode,
pemilih metode, dan hasil, dengan jumlah pemanggilan dan waktu handler total/maksimum dalam
nanodetik. Baris diurutkan berdasarkan total waktu handler. Ini adalah waktu di dalam
handler pengiriman metode: pemanggilan yang memasuki frame fungsi lain tidak
menyertakan eksekusi fungsi tersebut selanjutnya. Pemanggilan bersarang sinkron dapat tumpang tindih,
sehingga menjumlahkan semua baris tidak menghasilkan total waktu program. Penangkapan terbatas menyimpan
hingga 64 baris situs/hasil yang berbeda dan melaporkan pemanggilan yang dijatuhkan secara eksplisit.
Pemanggilan yang diselesaikan secara statis dan instruksi lain tidak dihitung sebagai `CallM`.

Operasi ini menyimpan laporan terbatas atas kesalahan CBGR yang dikembalikan oleh
dispatcher tabel interpreter tersebut. Periksa jenis kegagalan, register atau alamat
buram (opaque), nilai generasi atau epoch bila tersedia, fungsi, dan lokasi
bytecode. Penghitung tetap berupa string desimal sehingga pembaca JSON tidak membulatkannya.
Laporan menyatakan apakah pemeriksaan CBGR diaktifkan saat penangkapan dimulai.
Paling banyak 256 pengamatan pengiriman disimpan; penangkapan penuh melaporkan pengamatan yang
dijatuhkan secara eksplisit. Satu kegagalan dapat muncul di beberapa batas pemanggilan.

**Task queue** menampilkan snapshot hingga 64 tugas kooperatif terbaru, termasuk
tugas yang handle-nya dibuang. Setiap baris menyimpan ID tugasnya, status
penjadwal saat ini, dan fungsi entri aktual saat sebuah frame dimasuki.
Tugas yang gagal menampilkan kesalahan interpreter tercatat yang sama dengan yang diterima
pemanggil yang menunggu (awaiting caller). Teks kesalahan dibatasi hingga 2048 byte UTF-8; pemotongan dan
tugas lama yang dihilangkan bersifat eksplisit. Tugas yang selesai dapat mengembalikan nilai kesalahan
aplikasi. Penyelesaian tidak membuktikan kebenaran.

Snapshot dikumpulkan saat eksekusi CLI selesai; ini bukan telemetri langsung
dari server yang berjalan. Pekerjaan nursery dan utas pekerja asli berada di luar
penangkapan ini. Eksekutabel yang lebih lama mungkin mengabaikan pengamatan tugas sepenuhnya; ketiadaan
tidak berarti bahwa nol tugas yang berjalan. Penangkapan tidak mengubah penjadwalan, menyebarkan
kegagalan terlepas ke induk, atau memperpendek masa hidup handle tugas.

Laporan JSON terserialisasi memiliki batas bersama **1 MiB**. Pelolosan JSON (JSON escaping) dihitung
terhadap batas tersebut. Jika perlu, ekspor menghapus seluruh pengamatan dan melaporkan
hitungan terpisah untuk catatan CBGR, situs metode, dan hasil tugas yang dihilangkan. Ini
merupakan tambahan dari hitungan pemanggilan yang dijatuhkan dan tugas lama pada penangkapan. Kesalahan
dan pengukuran yang dipertahankan tidak ditulis ulang agar muat. Identitas sumber dan eksekusi tetap
utuh. Catatan CBGR dan metode mempertahankan awalan aslinya; catatan tugas mempertahankan
entri terbaru. Bagian yang kosong dengan penghilangan tidak membuktikan bahwa tidak ada
kegagalan yang terjadi.

Amplop `verum.runtime-report/2` mewajibkan akuntansi `export_loss`, termasuk
hitungan nol. Studio juga membaca laporan versi 1, yang ketiadaan akuntansi ekspornya
tidak menetapkan jaminan anggaran byte. Konsumen yang hanya memahami
versi 1 harus menolak versi 2 alih-alih mengabaikan metadata kehilangannya secara diam-diam.

Laporan harus cocok dengan ID operasi maupun hash sumber yang dikirimkan.
Laporan yang hilang, cacat bentuk, atau tidak cocok tetap tidak tersedia. Laporan tersebut tidak dapat berubah
menjadi penangkapan sukses yang kosong. Ini adalah catatan diagnostik dari proses lokal
tepercaya, bukan sertifikat tahan perusakan untuk program yang bermusuhan.

**Reveal source line** membuka berkas ruang kerja yang tercatat ketika entri peta sumber
yang persis mengidentifikasinya. Studio memeriksa revisi sumber sebelum memilih
baris dan memperhitungkan header skrip sintetis CLI. Untuk dependensi dan
bytecode cache tanpa peta sumber yang cocok, laporan menampilkan lokasi
bytecode.

Penangkapan ini tidak melacak masa hidup alokasi, pemeriksaan referensi yang berhasil,
instans interpreter lain, atau eksekusi asli/AOT. Penangkapan CBGR yang kosong
tanpa penghilangan penangkapan atau ekspor berarti tidak ada kesalahan CBGR tercakup yang diamati;
ini bukan bukti keamanan memori.

## Memeriksa bukti pembuktian {#inspect-proof-evidence}

<StudioShot view="proof" hydrate="visible" locale="id" />

Buka contoh identitas. Di **Execution options**, pilih **Logical theorem**
di bawah **Proof scope**, pilih `identity` di bawah **Proof declaration**, dan pilih
**Check a declaration**:

```verum
theorem identity(A: Type, x: A): A proof = x;
```

Pekerja sumber memeriksa deklarasi ini menggunakan
[profil logis `verum-source-pi-id/1`](./native-proof-replay.md) eksplisit.
Pemilih deklarasi berasal dari analisis kompilator saat ini. Pemilih ini menawarkan
teorema logis, lema, dan korolari untuk cakupan logis, serta fungsi
dengan pascakondisi (postconditions) untuk cakupan berhingga. Aksioma dan nama duplikat yang ambigu
tidak ditawarkan. Penemuan tidak menyiratkan bahwa sebuah deklarasi didukung atau
terbukti; pemverifikasi yang dipilih memeriksanya secara independen.

Studio mengingat cakupan pembuktian dan pilihan secara terpisah untuk setiap dokumen
di dalam sesi yang terhubung. Target tunggal yang tidak ambigu dipilih pada penggunaan
pertama. Penyuntingan membatalkan tindakan pembuktian hingga analisis baru tiba. Menghapus
atau mengganti nama deklarasi yang dipilih mengharuskan pemilihan target saat ini; Studio
tidak menggantinya dengan deklarasi lain. Mengunci sesi akan menghapus pilihan.

Mengubah term pembuktian dari `x` menjadi `A` menghasilkan penolakan. Ini adalah
penilaian pembuktian logis; ini tidak menetapkan korespondensi implementasi runtime
atau kegunaan empiris.

Untuk memeriksa badan fungsi biasa beserta kontraknya, pilih **Finite function
contract** dan pilih fungsi tersebut.
[Profil sumber berhingga](./native-proof-replay.md#finite-source-function-contracts)
memeriksa fungsi Boolean dan varian tanpa bidang, termasuk pemanggilan terjaga ke
pembantu berkontrak. Hasil yang berhasil mencantumkan kontrak fungsi yang diperiksa
dan kewajiban pemanggilan (call obligations) beserta pemilik dan pihak yang dipanggilnya (callees). Perluas **Full checker
report** untuk memeriksa rentang sumber persis dan bundel pembuktian.

Untuk kontrak berhingga, aktifkan **Check for admissible inputs** untuk meminta pembuktian terpisah bahwa beberapa argumen memenuhi `requires`. Jika domain kosong, Studio menandai pemeriksaan ini sebagai gagal bahkan ketika implikasinya valid. Jalankan pemeriksaan lagi untuk mengonfirmasi hasil yang tersimpan.

Gunakan **Reveal proof location** di samping deklarasi, kewajiban, atau diagnostik berlokasi
untuk memilih sumber persisnya. Kewajiban pemanggilan mengungkapkan situs pemanggilan;
kontrak fungsi mengungkapkan deklarasinya. Navigasi dapat membuka kembali berkas yang tercatat. Studio memverifikasi hash sumber
dan rentang, mempertahankan batas karakter Unicode, dan memeriksa revisi editor
lagi sebelum memindahkan pilihan.

Setiap hasil mencatat profil, deklarasi, dan revisi sumber yang dipilihnya.
Menyunting buffer menandai hasil yang lebih lama sebagai milik revisi yang berbeda.
Studio memvalidasi respons pekerja terhadap permintaan tersebut, identitas
elaborator sumber dan pemeriksa asli saat ini, serta bukti asli yang lengkap dan konsisten.
Rentang deklarasi dan dependensi harus di-hash ke sumber yang ditangkap;
rentang pemanggilan harus berada di dalam deklarasi pemilik yang ditangkap dan merujuk ke
pihak yang dipanggil yang ditangkap. Kode keluar nol atau bidang status `verified` saja tidak cukup.
Keberhasilan yang dipertahankan tanpa pengikatan ini, termasuk bukti dari versi
pemeriksa lain, menjadi tidak meyakinkan (inconclusive) saat dipulihkan. Pekerja yang dikonfigurasi dan
penyimpanan bukti lokal tetap tepercaya; pemeriksaan konsistensi ini bukan tanda tangan
digital atau bukti independen dari implementasi pekerja.

Konstruk sumber yang tidak didukung tetap terpisah dari kontrak yang ditolak. Kecelakaan pekerja,
laporan yang tidak cocok, atau laporan yang hilang bersifat tidak meyakinkan; menghabiskan batas sumber daya
bukan merupakan teorema yang ditolak. Artefak pembuktian memiliki anggaran keluaran pekerja
sumber, terpisah dari teks proses biasa, sehingga bundel terperiksa yang lengkap tidak
terpotong hingga batas aliran konsol. Studio mendekode laporan pekerja
(`SourceReport::decode_for`) dan tanda terima pekerjaan pembuktian yang dipersistensikan
(`decode_bounded_json` dengan `RECEIPT_JSON_NESTING_LIMIT` dan anggaran struktural
`AdmissionLimits`) melalui pemeriksaan amplop JSON iteratif terbatas pada tumpukan biasa,
sehingga laporan pembuktian mendalam yang melampaui 128 kontainer JSON tervalidasi dengan bersih
baik secara langsung maupun di seluruh pemuatan ulang mulai ulang (restart).

### Proof Infoview dan peta panas CBGR {#proof-infoview-and-cbgr-heatmap}

Bersama pemutaran ulang bukti yang terikat sumber, Studio menyediakan dua panel metode formal langsung
yang digerakkan oleh analisis kompilator:

- **Proof Infoview Interaktif** (**Alt + Shift + P**): Mengikuti kursor di dalam
  teorema, lema, dan fungsi berkontrak untuk menampilkan tujuan pembuktian (proof goals) terbuka,
  hipotesis, dan saran taktik yang agnostik terhadap solver. Sebuah **REPL uji taktik**
  sebaris memungkinkan Anda menguji kandidat taktik terhadap tujuan saat ini tanpa
  mengubah buffer, sementara spanduk kejujuran memunculkan peringatan **aksioma transitif**
  atau **dependensi tak terbukti** (`admit` / `sorry` / pemanggil tak terverifikasi)
  apa pun yang memengaruhi deklarasi tersebut.
- **Analisis Pelolosan & Peta Panas Referensi CBGR** (**Alt + Shift + E** untuk analisis pelolosan; **Alt + Shift + P** untuk Proof Infoview & Peta Panas CBGR): Melapiskan tingkat analisis pelolosan
  (escape analysis) langsung di editor sehingga Anda dapat membedakan referensi bawaan `&T` (Tingkat 0),
  `&checked T` yang dibuktikan kompilator (Tingkat 1), dan `&unsafe T` (Tingkat 2)
  sekilas. Untuk referensi yang terbukti aman dari pelolosan oleh kompilator, tekan
  **Alt + Shift + C** (atau gunakan tindakan kode sebaris) untuk promosi aman sekali klik
  dari `&T` ke `&checked T`.

## Bekerja dengan agen {#work-with-an-agent}

Di Collaborator, pilih penyedia, lalu **Connect**. Codex menggunakan
Codex CLI lokal dengan app-server v2 dan alat dinamis. Antigravity menggunakan
`agy` CLI lokal yang mendukung Agent Client Protocol (ACP) melalui `agy acp`.
Menghubungkan memeriksa protokol dan sesi penyedia yang tersimpan. **Sign in** menggunakan alur akun
penyedia sendiri, ChatGPT untuk Codex atau Google untuk Antigravity. Studio menyimpan profil
terpisah untuk setiap penyedia di direktori data aplikasi lokal sistem operasi
di bawah `VerumStudio`. Batasan akses akun dan langganan berlaku.

Antigravity menerima teks yang Anda kirim dan menggunakan model bawaan akun tersebut.
Ia berjalan di direktori kerja privat. Studio memeriksa pembatasan alat
profil sebelum meneruskan prompt. Karakter `/` di awal memanggil sintaks perintah CLI,
sehingga Studio menolak masukan tersebut dalam percakapan teks.

Pilih peran sebelum mengirim pesan pertama. **Author** Codex menerima
buffer editor yang dipilih, termasuk suntingan yang belum disimpan, serta revisi tersimpannya.
Ia dapat mengusulkan penggantian sumber atau meminta eksekusi, pemeriksaan, atau pembuktian Verum.
Tinjau proposal persisnya sebelum menerimanya. Penggantian memerlukan revisi disk
yang diharapkan.

Untuk `verum_run`, `verum_check`, dan `verum_proof`, host membangun rencana
dari permintaan persis yang menunggu persetujuan pada giliran aktif author. Perluas
**Inspect exact source** untuk membaca teks yang dikirimkan. Tinjau jalur dan
SHA-256-nya, eksekutabel, mode penguraian, dan batas waktunya. Eksekusi juga menampilkan
mode izin skrip dan pengaturan diagnostik runtime. Pemeriksaan pembuktian menampilkan
deklarasi dan profil pembuktian. Pratinjau membiarkan permintaan tetap tertunda.
Jika gagal, **Decline** adalah satu-satunya tindakan yang tersedia.
Saat operasi selesai, respons alatnya menyertakan tanda terima lengkap dan
melaporkan keberhasilan hanya untuk status `succeeded`. Baca laporan pemeriksa
untuk penilaian pembuktian. Tanda terima mencatat koneksi, percakapan, dan
giliran, ditambah `review_id` yang diterbitkan host untuk permintaan yang disetujui. Pilih
**Open operation receipt** pada permintaan yang selesai untuk melihat tanda terimanya di
**Results**. Melampirkan operasi ke paket bukti menyertakan pengidentifikasi ini
sebagaimana tercatat. Untuk tanda terima agen yang lebih lama tanpa ID tinjauan, giliran adalah
pengidentifikasi paling spesifik yang tersedia.

Gunakan **Reviewer** Codex untuk penilaian segar. Berikan pertanyaan, perilaku yang
diharapkan, dan ID eksekusi mana pun yang harus diperiksa. Studio mengirimkan jalur yang dipilih dan
revisi tersimpan bersama tugas tersebut. Reviewer dapat memeriksa kode tersimpan, perubahan
Git, diagnostik kompilator, definisi, dan tanda terima operasi yang dipertahankan.
Host membatasi peran ini pada pembacaan yang ditinjau sepanjang percakapan.
Untuk menjalankan tinjauan independen saat author bekerja, pilih **New conversation**,
pilih **Reviewer**, dan kirim pertanyaan tinjauan. Gunakan pemilih **Conversation**
atau perintah papan ketik **Switch conversation** untuk berpindah di antara keduanya.
Setiap percakapan menyimpan draf, transkrip, dan riwayat peristiwanya sendiri.
Permintaan tinjauan latar belakang muncul di panel collaborator. Beralihlah ke
percakapannya untuk memeriksa dan menyetujuinya. **Stop** menginterupsi giliran yang dipilih.
Percakapan ini termasuk dalam tab peramban dan sesi penyedia saat ini.

Gunakan **Forward message…** pada balasan agen yang selesai untuk membagikannya ke
percakapan lain. Pilih penerima dan tinjau teks persisnya. Studio mengidentifikasi
pengirim dan penerima melalui koneksi penyedia dan ID percakapan, memilih
balasan berdasarkan nomor urutan peristiwanya, dan memeriksa SHA-256 dari teks
UTF-8-nya. **Send to inbox** menyimpan pesan yang disetujui di kotak surat proyek.
Buka **Shared messages** untuk membaca teks yang terkirim. **Entire project**
memungkinkan operator menemukan transfer setelah sesi penyedia aslinya
berakhir. Pengiriman menyerahkan giliran penerima berikutnya kepada operator.

Author Codex dapat mengusulkan transfer dengan `verum_handoff`. Operator
meninjau pesan yang sama sebelum pengiriman. Author atau reviewer Codex dapat
meminta `verum_inbox` untuk membaca kotak suratnya sendiri. Untuk percakapan Antigravity,
buka **Shared messages** dan sisipkan kutipan yang diterima ke dalam draf sebelum
mengirimnya.

Perluas **Action order** di Collaborator untuk memeriksa percakapan yang dipilih.
Host mengikuti setiap ID tinjauan di seluruh pemanggilan yang disisipkan. Host memeriksa bahwa
persetujuan mendahului pengiriman dan bahwa hasilnya milik alat, giliran,
dan tinjauan yang sama. Menolak permintaan menghentikannya sebelum pengiriman. Urutan **checked**
dapat mencakup pemanggilan yang gagal atau penolakan sebelum pengiriman. Host
menyimpan hingga 128 langkah per percakapan. **Incomplete** mengidentifikasi keputusan
yang tertunda, pemanggilan yang belum selesai, langkah yang dihilangkan, atau eksekusi selesai yang kehilangan
tanda terima atau identitas tinjauannya. **Violation** mengidentifikasi pengamatan pertama
yang berkonflik.

Author dan reviewer Codex dapat meminta `verum_action_sequence` tanpa argumen
untuk memeriksa percakapan mereka sendiri. Snapshot yang dikembalikan mengecualikan pembacaan yang
sedang berlangsung tersebut dan menamai ID tinjauannya di `inspecting_review`. Panel
operator menyertakan pembacaan tersebut dalam urutan tindakan percakapan.

Dari tampilan arsitektur, pilih **Inspect document evidence** atau tombol
bukti di samping deklarasi. Paket menampilkan revisi sumber persisnya,
cakupan analisis kompilator, jumlah diagnostik dokumen, dan kontrak atau bidang
deklarasi yang dipilih. Perluas **Machine-readable evidence** untuk
memeriksa paket lengkap, atau gunakan **Copy packet** untuk menyerahkannya kepada reviewer.

Alat `verum_evidence` yang ditinjau menerima jalur ruang kerja dan
`expected_source_hash`. Gunakan ID deklarasi dan revisi proyek dari
`verum_analyze` untuk mengunci pilihan yang sama. `operation_id` opsional melampirkan
operasi yang dipertahankan ke dokumen masukan persisnya. Untuk melampirkannya ke
deklarasi tertentu, laporan pemeriksa juga harus mengidentifikasi deklarasi tersebut berdasarkan nama,
rentang byte UTF-8, dan intisari (digest). Revisi proyek sebuah eksekusi tidak dicatat.
Paket melaporkan revisi proyek kompilator secara terpisah. Gunakan
**Inspect operation evidence** di Results ketika editor cocok dengan
masukan operasi.

Sebagai contoh, minta reviewer memeriksa sebuah eksekusi dengan `verum_receipt`. Berikan
ID eksekusi persisnya dan, saat mengevaluasi sumber tertentu,
`expected_source_hash`-nya. Hash yang tidak cocok akan ditolak. Eksekusi skrip yang berhasil
menetapkan hasil yang diamati untuk pemanggilan tersebut. Untuk sebuah teorema,
periksa deklarasi, profil pembuktian, dan hasil pemeriksa. Untuk klaim tentang
eksekusi asli, periksa bukti tambahan yang menautkan model ke
implementasi tersebut.

### Gerbang verifikasi sinkron dan perangkat agen {#synchronous-verify-gate-and-agent-toolset}

Sebelum set suntingan yang diusulkan agen disajikan untuk diterima, Studio menjalankan
**gerbang verifikasi sinkron** atas revisi kandidat dan menandai pelanggaran kebijakan serta
arsitektural langsung pada proposal tersebut:

- **Kejujuran aturan arsitektur (`ARH-001`..`ARH-009`)** dan **pemeriksaan anti-pola
  ATS-V (`ATS-V-AP-043`)** yang menjaga terhadap kontrak kosong (vacuous contracts), kebocoran
  aksioma atau `admit` secara diam-diam, serta batas arsitektural yang rusak.
- **Pemeriksaan regresi CBGR (`CBGR-REG-001`, `CBGR-REG-002`)** yang mendeteksi
  penurunan tingkat referensi Tingkat-1 ke Tingkat-0 yang tidak disengaja atau pengenalan
  `unsafe` yang tidak diperiksa.
- **Pemeriksaan eskalasi kapabilitas (`CAP-ESC-001`)** yang menandai kapabilitas
  konteks `using` yang baru ditambahkan yang memperluas otoritas deklarasi.

Selain `verum_files`, `verum_changes`, `verum_lint`, `verum_plan`,
`verum_run`, `verum_check`, `verum_proof`, `verum_analyze`, `verum_project`,
`verum_format`, `verum_evidence`, `verum_receipt`, `verum_handoff`,
`verum_inbox`, dan `verum_action_sequence`, Studio mengekspos alat agen
yang ditinjau berikut ini:

| Alat | Tujuan |
| --- | --- |
| `verum_test` | Menjalankan Pelari Uji Asli (Native Test Runner) ruang kerja dengan filter nama/modul opsional dan mengembalikan diagnostik lulus/gagal terstruktur. |
| `verum_grep` | Mencari berkas ruang kerja yang tersimpan dengan filter regex, kata utuh, huruf besar/kecil, dan jalur. |
| `verum_cbgr` | Memeriksa tingkat analisis pelolosan (escape analysis) CBGR dan kandidat promosi `&T` → `&checked T` yang aman untuk sebuah berkas. |
| `verum_proof_view` | Mengkueri status tujuan (goal) Proof Infoview, hipotesis, saran taktik, dan peringatan aksioma transitif/dependensi tak terbukti pada posisi kursor. |
| `verum_verify_proposal` | Menjalankan gerbang verifikasi sinkron (`ARH-001`..`009`, `CBGR-REG-001/002`, `CAP-ESC-001`, `ATS-V-AP-043`) terhadap set suntingan kandidat sebelum tinjauan. |
| `verum_explain` | Mencari penjelasan terstruktur dan panduan perbaikan untuk kode diagnostik kompilator, linter, dan verifikasi. |

Klien lokal menggunakan protokol penyedia yang terdokumentasi.
[Autentikasi dan alat Codex app-server](https://learn.chatgpt.com/docs/app-server) ·
[Antigravity CLI dan ACP](https://antigravity.google/docs/cli/acp).
Integrasi langganan Claude tidak disediakan:
[dokumentasi Claude Agent SDK](https://code.claude.com/docs/en/agent-sdk/overview)
mensyaratkan persetujuan Anthropic untuk produk pihak ketiga yang menawarkan login
langganan Claude. Studio tidak menggantikan persyaratan tersebut dengan alur kunci API.

## Menjaga eksperimen tetap dapat diperiksa {#keep-an-experiment-inspectable}

Studio menyimpan setiap kode sumber yang dikirimkan dan tanda terima eksekusi di bawah
`.verum-studio/runs/` di ruang kerja. Tanda terima mencatat operasi,
hash sumber, jalur eksekutabel, anggaran waktu, keluaran, informasi keluar (exit), dan
laporan pembuktian bila tersedia. Hasil terbaru dipulihkan setelah mulai ulang (restart);
eksekusi yang terinterupsi oleh penutupan (shutdown) bersifat tidak meyakinkan.

Hal ini mengikat hasil ke sumber entri, bukan ke salinan beku dari semua
dependensi proyek, biner kompilator, atau sistem operasi.
Berkas yang diimpor dapat berubah secara independen. Simpan artefak tersebut secara terpisah
ketika klaim keseluruhan proyek yang dapat direproduksi memerlukannya.

Paling banyak dua operasi berjalan bersamaan. Setiap aliran keluaran dibatasi;
batas waktu-dinding luar dapat dikonfigurasi hingga lima menit. Pembatalan
menghentikan proses anak; di Unix ia juga menghentikan grup prosesnya.
Pekerja pembuktian juga memberlakukan batas penerimaan dan prosesnya sendiri.
Batas-batas ini tidak membuktikan bahwa setiap operasi aritmetika internal dapat
diinterupsi atau dibebankan pada anggaran kerja semantik.

## Memeriksa analisis bahasa dan struktur proyek {#inspect-language-analysis-and-project-structure}

<StudioShot view="architecture" hydrate="visible" locale="id" />

Studio menjalankan layanan LSP yang sama yang digunakan oleh `verum lsp` pada pekerja
analisis khusus dengan **antrean prioritas cepat/lambat**: kueri interaktif (hover,
pelengkapan kode, bantuan tanda tangan, navigasi, dan token semantik) tetap responsif di
jalur cepat sementara pemeriksaan ruang kerja penuh dan verifikasi berjalan di jalur lambat,
dan pemantau sistem berkas menyebarkan perubahan berkas eksternal melalui
`didChangeWatchedFiles`. Diagnostik merujuk ke buffer saat ini, termasuk
suntingan yang belum disimpan.

Di editor, server bahasa menggerakkan **penyorotan token semantik**
(secara visual membedakan simbol `&checked`, `&unsafe`, `deprecated`, dan `async`),
**pelipatan kode LSP**, **Signature Help** dengan pelacakan `activeParameter`
langsung, **Inlay Hints** (tipe yang disimpulkan dan nama parameter), **Call
Hierarchy** (**Alt + Shift + H**), **Type Hierarchy**, **Go to Type
Definition**, **Go to Implementation** (**Alt + Shift + F12**; **Alt + F12**
membuka **Peek Definition**), **Document and
Workspace Symbols** (**Command/Ctrl + Shift + O** / **Alt + Shift + O**), dan
**Find All References** (**Shift + F12**).
Pilih indikator analisis di bilah status editor untuk membuka **Diagnostics**.
Diagnostik dari deklarasi yang diimpor menampilkan berkas dependensi dan rentang
sumbernya sendiri. Diagnostik tersebut tidak menggarisbawahi teks di berkas pengimpor. Memilih salah satunya
membuka dependensi tersebut dan memeriksa hash sumber serta revisi proyeknya sebelum
memilih rentangnya; sumber yang berubah memerlukan analisis baru.

Di **Current file**, cari berdasarkan kode diagnostik, pesan, atau jalur. Pencarian
mencakup catatan kompilator dan lokasi terkait. Masukkan beberapa kata untuk mensyaratkan
semuanya, dalam urutan apa pun. Seperti di lint proyek, tanda kutip ganda menyatukan frasa.
Misalnya, `E400 "type mismatch"` mensyaratkan baik kode maupun frasa tersebut.
Pilih tingkat keparahan untuk mempersempit hasil lebih lanjut.
Hitungan tab menampilkan temuan yang cocok dan totalnya, termasuk dependensi.

Di bidang pencarian diagnostik, tekan **Enter** untuk membuka kecocokan pertama yang
ditampilkan atau **Shift + Enter** untuk membuka yang terakhir. Kedua pintasan tersebut dapat membuka
dependensi. Pencarian tetap di tempatnya saat Anda kembali ke daftar.

**F8** dan **Shift + F8** berpindah di antara temuan yang cocok di berkas yang terbuka.
Ketika satu-satunya kecocokan sudah dipilih, kedua tombol tersebut membuka tooltip-nya.
Pilih temuan dependensi di daftar untuk membuka sumbernya. Gunakan **Reset filters**
atau tekan **Escape** di kontrol filter untuk menampilkan semua temuan lagi.
**Project lint** menyimpan pengaturan pencarian dan tingkat keparahannya sendiri. Saat tampilan tersebut
terbuka, **F8** dan **Shift + F8** menavigasi semua diagnostik di berkas saat ini.
Beralih kembali ke **Current file** untuk melanjutkan penggunaan filternya.

Pilih diagnostik untuk bernavigasi ke rentang sumbernya. Perluas **Compiler details**
di samping temuan untuk membaca catatan kompilator dan tindakan yang disarankan. Editor
menampilkan rincian yang sama di tooltip diagnostiknya. Untuk kesalahan di dalam fungsi,
catatan menamai deklarasi pelingkupnya ketika kompilator dapat menemukannya.
Alat analisis agen menerima catatan dan saran tersebut bersama diagnostiknya.

Operasi yang tersimpan dapat memiliki pesan di **Diagnostics / standard error**.
Studio menawarkan pencarian untuk masing-masing dari delapan kode berbeda pertama dalam
baris kesalahan dan peringatan terformat. Pilih kode untuk membaca penjelasannya.
Setelah operasi selesai, pilih lokasi seperti `src/main.vr:2:19` untuk
membuka baris dan kolom yang sesuai. Studio mencantumkan hingga delapan lokasi
berbeda dalam berkas Verum di dalam ruang kerja. Untuk **Check**, nama berkas sementara
dipetakan kembali ke berkas yang Anda periksa. Untuk **Check** maupun **Run**,
berkas masukan harus tetap cocok dengan sumber yang tercatat, termasuk suntingan yang belum disimpan.
Jika kompilator menandai ekspresi dengan tanda sisipan (caret) dan seluruh baris sumber
cocok, Studio memilih ekspresi tersebut. Misalnya, ketika diagnostik
menggarisbawahi kedua digit `42`, tautan tersebut memilih kedua digit. Jika garis bawah
tidak ada atau ambigu, tautan menempatkan kursor di kolom yang dilaporkan.
Lokasi di dalam dependensi merujuk ke buffer yang terbuka atau versi di disk.

Sebuah program dapat mencetak teks dalam format ini juga. Studio mempertahankan keluaran
asli dan status operasi. Membuka lokasi atau penjelasan membiarkan kode sumber
tidak berubah.

Pilih **Quick fix / Code actions** di samping temuan di berkas yang terbuka untuk
meminta tindakan hanya bagi temuan tersebut. Editor mempertahankan pilihannya.
Untuk temuan di dalam dependensi, buka dependensi tersebut terlebih dahulu.

Saat kompilator menyediakan suntingan teks, **Compiler details** menampilkan judulnya.
Anda dapat mencari judul tersebut di filter diagnostik. Pilih judul di
berkas yang terbuka untuk mempratinjau suntingan. Studio meminta layanan bahasa untuk tindakan
saat ini dan memeriksa bahwa berkas, rentang, dan penggantiannya masih cocok. Jika
tindakan telah berubah atau beberapa tindakan cocok, pilih kembali temuan saat ini.

Sebagai contoh, kompilator dapat menawarkan untuk mengoreksi bidang yang salah eja ketika
ada satu kecocokan dekat tunggal di antara bidang yang terlihat. Untuk penginisialisasi singkat
(shorthand initializer), periksa bahwa pratinjau mempertahankan variabel asli di sebelah kanan titik dua.

Untuk konteks yang tidak dikenal di dalam daftar `using`, **F8** memilih nama tersebut. Tekan
**Ctrl + .** (**Cmd + .** di macOS) untuk meminta tindakan kode untuk pilihan tersebut.
Studio mengirimkan diagnostik pada pilihan tersebut ke layanan bahasa.
Pemfaktoran ulang (refactorings) juga dapat muncul di daftar tersebut.

Pilih suntingan teks untuk meninjau lokasi, teks yang dihapus, dan teks yang disisipkan.
**F2** membuka pratinjau diff multi-berkas terpadu setelah Anda memasukkan nama simbol
baru. Untuk suntingan satu berkas, **Apply to editor** memperbarui buffer saat ini sehingga
Anda dapat menyimpan saat siap; **Cancel** membiarkan buffer tidak tersentuh.

Ganti nama `F2` multi-berkas dan pemfaktoran ulang lintas berkas menggunakan penerapan
compare-and-swap atomik (`workspace.apply_edits`): Studio memverifikasi revisi yang
diharapkan dari setiap berkas target, membuat titik pemeriksaan pra-penerapan otomatis di bawah
`.verum-studio/checkpoints/`, menerapkan semua suntingan secara bersamaan, dan membatalkan kembali
(roll back) dengan bersih jika ada ketidakcocokan revisi sehingga ganti nama parsial tidak pernah mendarat di disk. Jika Anda
menyunting buffer target saat menunggu, minta tindakan tersebut lagi.

Di **Diagnostics**, pilih **Current file** dan pilih **Copy visible
diagnostics** di samping filter untuk menyalin laporan dalam urutan tampilan. Untuk
mengumpulkan hanya kesalahan dalam suatu dependensi, pilih **Error** dan masukkan
jalurnya di kotak pencarian. Anda juga dapat memfokuskan tombol salin dan menekan
**Enter**. Penyalinan tersedia selama analisis saat ini memiliki setidaknya
satu temuan yang cocok. Tampilan ini menyertakan diagnostik dependensi. Untuk
sumber tersimpan di seluruh ruang kerja, lihat [Meninjau lint proyek](#review-project-lint).

Gunakan **Copy diagnostic** di samping satu temuan di **Current file** untuk menyiapkan
laporan bug. Teksnya mencakup tingkat keparahan, kode bila tersedia, berkas, serta
baris dan kolom berbasis satu. Teks tersebut mencakup pesan lengkap, catatan, tindakan yang
disarankan, dan lokasi terkait, bahkan ketika **Compiler details** diciutkan.
Lokasi berkas menggunakan jalur relatif ruang kerja. Jika Studio tidak dapat menyelesaikan jalur
di ruang kerja, Studio mempertahankan baris dan kolom serta menghilangkan jalurnya.

Studio memeriksa bahwa analisis masih mutakhir sebelum menyalin. Jika peramban Anda
memblokir papan klip, izinkan akses papan klip dan coba lagi. Tinjau laporan
sebelum membagikannya. Studio tidak melampirkan buffer editor, tetapi pesan kompilator
dapat mengutip kode sumber Anda.

Ketika suatu penulisan akan membatalkan saksi dependen (dependent witness), diagnostik utama
memilih target penulisan atau nama metode yang memutasi. Lokasi terkaitnya
memilih proyeksi bidang sebelumnya yang menetapkan tipe saksi tersebut. Kedua rentang
melacak suntingan pada buffer saat ini.

Pelengkapan kode dan hover menggunakan server bahasa, dan **F12** menavigasi ke
definisi. Navigasi ke berkas lain mempertahankan alur tinjauan yang ada untuk perubahan
yang belum disimpan.

**Structure** memproyeksikan deklarasi, persyaratan konteks, prakondisi, dan
pascakondisi dari AST terurai milik server bahasa. Pilih deklarasi atau
klausa untuk kembali ke rentang sumber persisnya. Kartu teorema, lema, dan korolari
menyediakan tindakan pembuktian logis; fungsi dengan pascakondisi menyediakan tindakan
kontrak berhingga. Tindakan ini menggunakan model deklarasi saat ini yang sama dengan
pemilih pembuktian. Pemeriksa proyek menggabungkan inventaris berkas ruang kerja dengan
snapshot dokumen yang dianalisis. Setiap snapshot membawa versi dokumen,
hash sumber, dan hash generasi proyeknya. Dependensi tertutup dapat ditandai sebagai
**Indexed source**: deklarasinya tersedia untuk impor, sementara badannya
belum menerima pemeriksaan buffer terbuka. Berkas lain ditandai sebagai tidak dianalisis.
Revisi sumber yang tidak valid atau tertunda tidak menampilkan struktur yang lebih lama sebagai struktur saat ini.

Buka **Project files** di bawah **Source architecture** untuk menelusuri sumber ruang kerja
berdasarkan urutan jalur. **Load more source files** menambahkan halaman berikutnya dan tetap
membuat berkas sebelumnya tersedia. Alat agen `verum_project` menggunakan inventaris yang sama.
Teruskan `workspace.next` sebagai `after` untuk melanjutkan. Kursor null menandai halaman terakhir.

**Structure** juga menampilkan deklarasi [`@arch_module`](../architecture-types/index.md)
pada modul atau item pemiliknya. **Declared architecture** berarti
atribut ditafsirkan oleh parser kernel yang sama dengan yang digunakan oleh kompilator. Ini
tidak berarti batasan yang dideklarasikan telah diperiksa atau modul telah dibuktikan.
Argumen eksplisit, seperti `foundation`, `stratum`, dan `lifecycle`, mempertahankan ejaan
sumbernya. Pilih nilai argumen atau nama atribut untuk bernavigasi ke
rentang persisnya dalam revisi yang ditangkap.

Perluas **Kernel interpretation and defaults** untuk memeriksa bentuk kanonisnya,
termasuk nilai yang disediakan oleh parser. Nilai bawaan tersebut terpisah dari
argumen sumber eksplisit. Sebuah **Invalid architecture declaration** mempertahankan
argumennya dan melaporkan kesalahan penafsiran tanpa menyajikan bentuk
kanonis. Jika berkas tidak dapat diurai, deklarasi arsitektur tidak tersedia;
ketiadaan anotasi tidak menetapkan kebenaran arsitektural.

Analisis agen dan permintaan bukti menerima status deklarasi, argumen,
dan rentang sumber yang sama ini dalam snapshot yang terikat revisi. Diagnostik kompilator,
eksekusi, dan hasil pembuktian tetap menjadi bukti terpisah; anotasi siklus hidup
tidak dapat menggantikan pemeriksaan pembuktian yang berhasil.

Layanan bersama menyelesaikan impor jalur modul terhadap sumber proyek yang ditangkap
dan dependensi jalur lokal, menggunakan registri modul kompilator serta persiapan
deklarasi. **Structure** menampilkan ikatan impor yang diselesaikan dan tipe deklarasi yang
disimpulkan; definisi yang diimpor bernavigasi ke sumber pendeklarasiannya, termasuk melalui
alias dan ekspor ulang (re-exports). Suntingan dependensi yang mengubah antarmuka yang diekspor
memeriksa ulang konsumen yang terdampak, sementara suntingan badan saja menggunakan kembali pemeriksaan
konsumen yang di-cache melalui sidik jari antarmuka yang tidak peka rentang dan menyegarkan rentang definisi
di tempat. Gunakan kontrol penyegaran proyek setelah perubahan eksternal; mengembalikan fokus
juga menyegarkan analisis sumber saat ini.

Buka **Source architecture** pada berkas proyek yang tersimpan untuk memeriksa modul yang
dipilih. **Imported by** mencantumkan modul yang mengimpor ikatan darinya, termasuk
berkas yang tertutup di editor. **Imports from** mengelompokkan nama yang diselesaikan dari
modul terpilih berdasarkan penyedia. Perluas modul untuk melihat `mount` aslinya
dan nama lokalnya. Pilih `mount` untuk mengunjungi rentang sumbernya, atau nama
dengan definisi ruang kerja untuk mengunjungi deklarasinya.

**Indirect import dependents** mencantumkan modul yang dapat dijangkau melalui dua atau lebih
impor yang diselesaikan, diurutkan berdasarkan jarak terpendek. Perluas modul untuk memeriksa satu
rantai terpendek dan pilih `mount` untuk mengunjungi sumbernya. Tampilan menggunakan sisi
penyelesai (resolver) terikat revisi yang sama yang terekspos ke alat agen; tampilan ini tidak menyimpulkan tautan
dari pencocokan teks atau konvensi penamaan. Siklus tidak mengulang modul. Ini adalah
keterjangkauan impor, bukan bukti bahwa suatu suntingan mengubah perilaku. Impor yang belum
diselesaikan dan sumber di luar indeks dapat menyembunyikan jalur tambahan.

Baris cakupan menampilkan modul yang diperiksa terhadap sumber terindeks, impor yang belum
diselesaikan, dan sumber yang tidak dapat diperiksa. Perluas baris tersebut untuk melihat celah penguraian atau
pendaftaran modul serta kegagalan penyelesai, termasuk berkas tertutup. Filter
daftar dan tampilkan entri tambahan tanpa merender seluruh indeks
sekaligus. Pilih sumber atau `mount` untuk mengunjungi lokasinya. Daftar sisi yang
diselesaikan yang kosong tidak menetapkan isolasi ketika cakupan tidak lengkap.
Modul yang dipilih juga menampilkan kegagalannya sendiri beserta pesan penyelesainya. Konfigurasi menentukan impor mana yang aktif. Hubungan tersebut
mendeskripsikan resolusi nama untuk revisi proyek yang ditampilkan. Untuk membuktikan
apakah suatu jalur berjalan atau kontrak berlaku, jalankan eksekusi atau
pembuktian yang sesuai. Alat agen menerima hubungan yang sama di `import_topology` dari
`verum_project`. Topologi mengidentifikasi cakupannya sebagai `indexed-source-mounts`,
membawa revisi proyek, dan melampirkan identitas sumber yang ditangkap ke setiap
hubungan atau kegagalan. Studio menolak menggabungkan hasil ini dengan revisi
proyek atau hash sumber yang berbeda. Versi editor disegarkan bahkan
ketika byte sumber tetap tidak berubah. Ini adalah hubungan impor; hubungan ini tidak
mengklaim aliran data, urutan runtime, atau cakupan pembuktian.

Manifes proyek memilih tata letak proyek: `src/` adalah akar sumber ketika
direktori tersebut ada. Tanpa manifes, direktori ruang kerja adalah
akar sumber; `src/` bersarang tetap menjadi namespace modul biasa dan tidak
menyembunyikan skrip di sebelahnya.

Entri baru yang belum disimpan tetap dapat menggunakan impor proyek, tipe, dan navigasi
definisi, termasuk ketika jalurnya berada di luar `src/` tetapi di dalam ruang kerja.
Identitas modul dan buffer editornya ditangkap bersama-sama. Entri di luar
tata letak sumber berpartisipasi melalui sesi dokumennya tanpa memerlukan
berkas di disk. Pemilik modul yang berkonflik didiagnosis alih-alih dipilih berdasarkan
urutan berkas. Aturan yang sama berlaku untuk mode skrip yang dideklarasikan sumber dan eksplisit.

`verum studio` menggunakan metadata pustaka standar tertanam milik kompilator rilis.
Server mandiri menerima `--stdlib-metadata /path/to/runtime.core_metadata`
dari rilis yang cocok. Editor, tampilan Structure, dan alat agen yang ditinjau
berbagi identitas metadata dan analisis tipe yang sama. Tipe deklarasi yang diekspor
mempertahankan modul pendeklarasiannya melalui impor yang diganti namanya, termasuk referensi bersarang
dan argumen generik. Ejaan impor privat suatu pustaka tidak menciptakan tipe
publik baru. Ekspor ulang publik mempertahankan pemilik deklarasi sumbernya
alih-alih modul arsip yang berisi deskriptor salinan; deklarasi yang tidak terkait
dengan nama yang sama tidak menetapkan suatu identitas. Simbol pustaka tanpa teks
sumber menampilkan tipe dan modul pendeklarasiannya tanpa target navigasi.
Di **Diagnostics**, cakupan analisis mengidentifikasi berkas sumber dan informasi pustaka yang digunakan untuk revisi saat ini. Ketika Studio menggunakan metadata rilis, perluas cakupan untuk melihat versi skema dan intisari SHA-256-nya. Menyunting dokumen menghapus cakupan sebelumnya hingga analisis selesai.

Cog biner terpasang dan penyemaian protokol selimut (blanket protocol seeding) khusus sumber tetap berada di luar
jalur editor ini. Penerimaan pembangunan dan pembuktian seluruh proyek tetap memerlukan
operasi CLI yang sesuai. Permintaan analisis memiliki anggaran bersama 30 detik,
termasuk waktu antrean. Permintaan yang kedaluwarsa atau ditinggalkan memberi sinyal pembatalan
kooperatif ke analisis kompilator; permintaan kedaluwarsa yang mengantre dilewati. Titik
pemeriksaan kompilator menghentikan pekerjaan yang terinterupsi tanpa menerbitkan putusan sukses atau
mempertahankan informasi tipe parsial. Ini adalah pembatalan kooperatif, bukan
jaminan eksekusi waktu nyata (real-time). Membuka sumber tersimpan lain yang tidak berubah menggunakan kembali analisis yang valid untuk dokumen
yang sudah terbuka. Suntingan yang tidak terkait juga menggunakan kembali pemeriksaan yang selesai ketika masukan
modul yang diamatinya masih cocok; suntingan badan saja pada dependensi menggunakan kembali pemeriksaan
konsumen yang di-cache melalui sidik jari antarmuka yang tidak peka rentang dan menyegarkan
rentang definisi tanpa memeriksa ulang tipe konsumen yang tidak berubah, sementara perubahan
antarmuka memicu pemeriksaan ulang terhadap tanggungan yang terdampak. Analisis yang kehabisan waktu bukan merupakan
pemeriksaan yang berhasil.
Tampilan deklarasi/konteks adalah proyeksi
sumber untuk mengeksplorasi Architecture as Type; tampilan ini bukan bukti korespondensi
implementasi runtime. Lihat [cakupan analisis LSP](./lsp.md#diagnostics)
untuk batas penangkapan sumber dan cakupan dependensi.
Analisis langsung dan perencana operasi berbagi mode sumber yang dipilih.
Permintaan agen menerima `source_mode: "source"` atau `source_mode: "script"`,
dengan bawaan `source`; paket bukti mensyaratkan mode yang sama dalam
analisis dan operasi yang dipertahankannya.

Alat agen yang ditinjau `verum_analyze` dan `verum_project` menggunakan layanan dan
format snapshot yang sama ini. Analisis dapat memeriksa sumber yang dikirimkan tanpa
menuliskannya ke disk; mengabaikan sumber akan menganalisis berkas yang tersimpan. Inspeksi bahasa
tidak dapat mengeksekusi perintah LSP sembarang atau melewati pembatasan jalur ruang kerja.
Alat `verum_format` yang ditinjau mengembalikan suntingan terikat revisi melalui pemformat
yang sama tanpa menulis berkas; menerapkan proposal tetap menjadi tinjauan terpisah.

Transport MCP, grafik arsitektur lintas modul yang lengkap, impor artefak
kasus asli, dan kelanjutan percakapan yang tahan lama tidak terintegrasi ke dalam Studio.
Alat terminal yang ada tetap menjadi kapabilitas terpisah.
