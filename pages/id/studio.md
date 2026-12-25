---
id: "page:/id/studio"
slug: "/id/studio"
title: "Verum Studio"
description: "Ruang kerja grafis berbasis peramban untuk penyuntingan Verum lokal dan node jarak jauh, diagnostik LSP langsung, debugging VBC interaktif, Proof Infoview, promosi CBGR, checkpoint, dan kolaborasi agen yang ditinjau."
locale: "id"
canonicalId: "page:/studio"
canonicalSha256: "283c9e3d59756c0a"
---

# Verum Studio {#verum-studio}

**Verum Studio** adalah ruang kerja grafis berbasis peramban yang dibangun langsung ke dalam platform Verum (`verum_workbench`), baik untuk stasiun kerja lokal maupun node pengembangan atau build jarak jauh. Alat ini menyatukan penyuntingan kode sumber multi-tab, diagnostik peladen bahasa langsung, pencarian dan linting di seluruh proyek, checkpoint, debugging VBC Tingkat 0 interaktif, eksekusi pengujian native, Proof Infoview dan promosi CBGR, pemutaran ulang bukti yang terikat pada sumber, inspeksi arsitektur ATS-V, serta sesi agen yang ditinjau ke dalam satu antarmuka yang koheren—dengan tema **Dark** dan **Light** penuh serta tanpa dependensi CDN.

<StudioGallery hydrate="load" locale="id" />

## Mengapa Studio ada {#why-studio-exists}

Verum mencakup pemrograman sistem, verifikasi bertahap, tipe arsitektural, dan alur kerja agen lokal. Membaca galat kompilator, menjalankan skrip, memutar ulang sertifikat teorema melalui `verum-source-replay`, dan meninjau diff yang diusulkan oleh agen semuanya bergantung pada revisi kode sumber yang tepat.

Studio menjaga buffer editor, analisis kompilator, tanda terima eksekusi, dan bukti pembuktian tetap terikat pada digest SHA-256 sumber dan revisi proyek yang sama. Menyunting satu baris akan membatalkan keabsahan rencana yang usang dan menandai tanda terima lama secara eksplisit, alih-alih membiarkan pemeriksaan yang sudah kedaluwarsa menyamar sebagai bukti terkini.

## Kemampuan inti {#core-capabilities}

| Permukaan ruang kerja | Apa yang diinspeksi dan dieksekusi | Referensi |
| --- | --- | --- |
| **Explorer, Search & Git** | Pohon direktori malas (lazy directory tree) dengan CRUD berkas, filter jalur (`Cmd/Ctrl+P`), Workspace Search yang dapat ditambatkan (`Cmd/Ctrl+Shift+F`, filter regex/seluruh-kata/kapitalisasi/jalur), lencana Git (`M`, `A`, `D`, `R`, `??`), peninjauan diff, staging, unstaging, dan commit | [Menavigasi proyek](/id/docs/tooling/studio#navigate-a-project-and-review-changes) |
| **Editor LSP bersama** | Editor multi-tab yang didukung oleh `verum lsp` dengan antrean prioritas cepat/lambat, penyorotan semantik (`&checked`/`&unsafe`/`deprecated`/`async`), pelipatan kode (folding), inlay hint, bantuan tanda tangan (signature help), hierarki panggilan/tipe, simbol, referensi, perbaikan cepat (`Cmd/Ctrl+.`), dan pengubahan nama multi-berkas atomik (`F2`) | [Analisis bahasa](/id/docs/tooling/studio#inspect-language-analysis-and-project-structure) |
| **Checkpoint & push langsung** | Checkpoint ruang kerja (`.verum-studio/checkpoints/`) dengan pratinjau diff, pemulihan multi-tab, dan cuplikan pra-penerapan otomatis bersama pembaruan langsung SSE terautentikasi (`GET /events`) | [Checkpoint dan pencarian ruang kerja](/id/docs/tooling/studio#checkpoints-and-workspace-search) |
| **Lint proyek & pengujian native** | Linter seluruh ruang kerja dengan pencarian frasa, filter tingkat keparahan, dan pratinjau suntingan yang dapat dibatalkan sekaligus, ditambah Native Test Runner terintegrasi | [Meninjau lint proyek](/id/docs/tooling/studio#review-project-lint) |
| **Proof Infoview & peta panas CBGR** | Proof Infoview interaktif (`Alt+Shift+P`) dengan saran taktik yang agnostik terhadap solver, REPL taktik sebaris, dan peringatan aksioma/dependensi, ditambah Peta Panas Referensi CBGR (`Alt+Shift+E`) dengan promosi aman sekali klik (`&T → &checked T`, `Alt+Shift+C`) | [Proof Infoview dan peta panas CBGR](/id/docs/tooling/studio#proof-infoview-and-cbgr-heatmap) |
| **Debugger VBC interaktif** | Debugger Tingkat 0 dengan breakpoint di gutter (`F9`), stepping (`F5`/`F10`/`F11`/`Shift+F11`), tumpukan panggilan langsung, variabel dan register dengan pil referensi CBGR, evaluator ekspresi, konsol yang ditangkap, dan telemetri CBGR | [Debugger VBC interaktif](/id/docs/tooling/studio#interactive-vbc-debugger) |
| **Pemutaran ulang bukti terikat sumber** | Menjalankan `verum-source-replay` pada teorema logis (`verum-source-pi-id/1`) dan kontrak fungsi berhingga, menampilkan rentang kewajiban dan bundel pemeriksa | [Memeriksa bukti pembuktian](/id/docs/tooling/studio#inspect-proof-evidence) |
| **Struktur & ATS-V** | Pohon deklarasi AST dengan konteks `using`, klausa `requires`/`ensures`, interpretasi kernel & bawaan `@arch_module`, gerbang verifikasi sinkron, dan paket bukti dokumen yang dapat dibaca mesin | [Struktur proyek](/id/docs/tooling/studio#inspect-language-analysis-and-project-structure) |
| **Eksekusi & diagnostik runtime** | Menjalankan skrip dan modul melalui CLI dengan anggaran waktu dinding yang dapat dikonfigurasi, mode izin, cuplikan dispatch metode/CBGR/tugas `verum.runtime-report/2`, dan tanda terima `.verum-studio/runs/` yang disimpan persisten | [Diagnostik runtime](/id/docs/tooling/studio#inspect-runtime-diagnostics) |
| **Kolaborator agen yang ditinjau** | Menghubungkan penyedia Codex atau Antigravity (`agy acp`) dengan peran Author/Reviewer terpisah, verifikasi proposal sinkron, inspeksi rencana eksplisit sebelum pengiriman, serah terima kotak surat (mailbox handoff), dan jejak urutan tindakan terverifikasi | [Bekerja dengan agen](/id/docs/tooling/studio#work-with-an-agent) |
| **Hosting lokal & node jarak jauh** | Default loopback `127.0.0.1` yang aman dengan penerowongan SSH, pengikatan langsung LAN/Tailscale/WireGuard (`--host`, `--port`), penyematan asal reverse proxy HTTPS (`--public-origin`), dan autentikasi token Bearer waktu-konstan wajib (`--token`) | [Hosting lokal dan node jarak jauh](/id/docs/tooling/studio#local-and-remote-node-hosting) |
| **Berbasis papan ketik & tema ganda** | Palet perintah (`Cmd/Ctrl+Shift+P`), registri pintasan yang dapat dipetakan ulang (`F1`), kontrol ukuran font dan ligatur, tema System / Light / Dark, dan peralihan antarmuka bahasa Inggris / Rusia secara langsung tanpa membuang draf | [Perintah papan ketik](/id/docs/tooling/studio#keyboard-commands) |

## Mulai cepat {#quick-start}

Bangun host Studio mandiri dan pekerja pembuktian sumber native dari repositori Verum:

```bash
cargo build --release -p verum_workbench -p verum_source_proof
mkdir -p experiments
target/release/verum-studio \
  --workspace ./experiments \
  --verum /path/to/verum \
  --proof ./target/release/verum-source-replay
```

Buka URL yang tercetak di peramban Anda. Secara bawaan Studio mengikat ke `127.0.0.1` dengan kredensial sesi CSPRNG 256-bit baru yang diperiksa pada setiap permintaan `/api` dan `/events`. Build CLI yang menyertakan Studio juga menyediakan `verum studio [WORKSPACE]` (alias `verum playground`).

Baik `verum studio` maupun `verum-studio` mandiri juga mendukung hosting pada node pengembangan, build, atau GPU jarak jauh melalui `--host` (`VERUM_STUDIO_HOST`), `--port`, `--public-origin` (`VERUM_STUDIO_PUBLIC_ORIGIN`), dan `--token` (`VERUM_STUDIO_TOKEN`, minimal 24 karakter):

```bash
# Di balik reverse proxy HTTPS pada node jarak jauh
verum studio ./project \
  --host 127.0.0.1 \
  --port 7788 \
  --public-origin https://studio.node1.example.com
```

Lihat [Hosting lokal dan node jarak jauh](/id/docs/tooling/studio#local-and-remote-node-hosting) untuk penerusan port SSH, pengikatan langsung WireGuard/Tailscale, dan penyiapan reverse proxy.

:::note{title="Batas keamanan & eksekusi"}
Verum Studio mengikat ke `127.0.0.1` secara bawaan dengan perlindungan DNS-rebinding yang ketat dan mewajibkan autentikasi token Bearer waktu-konstan pada setiap permintaan `/api` dan `/events`, sambil menolak CSRF lintas asal (cross-origin). Saat di-host pada node jarak jauh, akhiri TLS melalui reverse proxy HTTPS, WireGuard, Tailscale, atau terowongan SSH. Program Verum yang dikirimkan dijalankan dengan izin akun OS host; anggaran waktu dinding dan aliran (stream) merupakan batas sumber daya, bukan sandbox sistem operasi. Buka dan jalankan hanya kode yang Anda percaya.
:::

## Kesetaraan tema Light dan Dark {#light-and-dark-theme-parity}

Setiap panel di Verum Studio—Explorer, editor CodeMirror, Diagnostics, Proof Evidence, Structure, Diff Review, Command Palette, dan Settings—dirancang di atas satu tabel token CSS semantik yang mendukung mode **System**, **Light**, dan **Dark**. Gunakan tombol **Compare both** pada galeri tangkapan langsung di atas untuk memeriksa kesetaraan Light dan Dark secara berdampingan, atau klik tangkapan mana pun untuk memeriksanya dalam layar penuh.

## Bacaan lanjutan {#continue-reading}

- [Manual Referensi Lengkap Verum Studio](/id/docs/tooling/studio) — pintasan, kontrak pemutaran ulang bukti, diagnostik runtime, peran agen, dan perbandingan build stdlib
- [Pemutaran Ulang Bukti Native (`verum-native/1`)](/id/docs/tooling/native-proof-replay) — aturan kernel substitusi ganda + NbE yang tepat yang digunakan oleh pekerja pembuktian
- [Language Server Protocol (`verum lsp`)](/id/docs/tooling/lsp) — layanan analisis kompilator bersama
- [CLI & Perkakas](/id/docs/tooling/cli) — alur kerja build, check, verify, dan kesetaraan tingkat melalui baris perintah
