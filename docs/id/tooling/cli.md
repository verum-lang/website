---
sidebar_position: 1
title: CLI
description: "Dokumentasi Verum: CLI."
locale: "id"
canonicalId: "tooling/cli"
canonicalSha256: "c0f543a9ad0b272e"
slug: "/id/docs/tooling/cli"
---

# `verum` — Antarmuka baris perintah {#verum-command-line-interface}

Biner `verum` bersifat mandiri: kompilator, interpreter, linker,
manajer paket, server LSP, dan pemformat dalam satu berkas eksekusi. Biner
ini menyediakan subperintah berikut.

## Mulai cepat — tugas ke perintah {#task-to-command}

| Tujuan | Perintah |
|---|---|
| Membuat proyek baru | `verum new my_app` (atau `--template cli-app` / `web-api` / `library`) |
| Menjalankan satu berkas `.vr` dengan cepat (interpreter Tingkat 0) | `verum run --interp src/main.vr` |
| Pemeriksaan tipe tanpa membangun biner | `verum check` |
| Menuntaskan penyempurnaan & kontrak dengan SMT | `verum verify` (`--mode proof` secara bawaan) |
| Menjalankan uji unit & properti di bawah `tests/` | `verum test` (atau `verum test --interp --filter <substr>`) |
| Membangun biner AOT native yang teroptimasi (Tingkat 1) | `verum build --release` |
| Memformat dan melakukan lint kode di CI | `verum fmt --check && verum lint --deny-warnings` |
| Meluncurkan Studio IDE visual | `verum studio` |

### Target CLI yang dapat dijalankan {#runnable-cli-target}

Simpan berkas ini sebagai `src/main.vr` (atau kirimkan langsung ke `verum run --interp`) untuk uji cepat `verum check`, `verum run --interp`, `verum build`, dan `verum test`:

```verum
/// Minimal runnable target for `verum check`, `verum run --interp`, `verum build`, and `verum test`.
fn greeting(tool: &Text, tier: Int) -> Text {
    f"{tool} ready on tier {tier}"
}

fn main() {
    let tool = "verum";
    let msg = greeting(&tool, 0);
    assert_eq(msg, "verum ready on tier 0");
    print(msg);
}
```

## Siklus hidup proyek {#project-lifecycle}

```bash
verum new <name> [--profile application|systems|research] [--template binary|library|web-api|cli-app] [--lib]
verum init --profile application|systems|research [--template ...] [--lib] [--force] [--name NAME]
verum deps add <pkg> [--version X] [--dev] [--build]
verum deps remove <pkg> [--dev] [--build]
verum deps update [<pkg>]
verum deps list [--tree]
```

## Bangun, jalankan, uji {#build-run-test}

```bash
verum build [--release] [--target TRIPLE] [--lto thin|full] [--timings]
verum run [PATH] [-e EXPR] [--timings] [--interp | --aot | --tier interpret|aot] \
          [--allow SCOPE]... [--allow-all | --deny-all] [-- args...]
verum check [PATH] [--workspace] [--parse-only] [--script]
verum test  [--filter STR] [--exact] [--skip PAT] [--include-ignored] \
            [--ignored] [--list] [--interp | --aot] \
            [--format pretty|terse|json|junit|tap|sarif] \
            [--test-threads N] [--nocapture] [--coverage]
verum bench [--filter STR] [--interp | --aot] \
            [--warm-up-time SECS] [--measurement-time SECS] \
            [--min-samples N] [--max-samples N] [--sample-size N] \
            [--save-baseline NAME | --baseline NAME] \
            [--noise-threshold PCT] [--format table|json|csv|markdown]
verum watch [<command|script.vr>] [--clear] [--aot] [-- args...]
```

`verum run app.vr` secara bawaan menggunakan interpreter. Menjalankan proyek dengan
`verum run` atau `verum run ./my-project` menggunakan `[codegen].tier` dari
manifesnya, yang bawaannya adalah `"aot"`. Berikan `--interp` atau `--aot` untuk memilih
backend secara eksplisit; `--tier interpret` dan `--tier aot` adalah pemilih bernamanya
yang setara. `--release` mengubah pengaturan build tanpa menimpa
backend yang dipilih. Lihat [mode eksekusi](/id/docs/architecture/runtime-tiers#selecting-the-execution-mode)
untuk prioritas dan konfigurasi.

Berkas terinterpretasi yang ditentukan secara eksplisit memilih titik masuknya sendiri, termasuk
ketika kompilator menggunakan ulang bytecode yang tersimpan di tembolok. Jika beberapa modul dalam suatu
proyek mendeklarasikan `main`, tentukan berkas yang berisi fungsi yang akan dijalankan.
Lihat [titik masuk](/id/docs/getting-started/project-structure#entry-points).

### Pemanggilan skrip {#script-invocation}

**Skrip berkas tunggal** menggunakan baris shebang `#!` atau blok metadata `// /// script`
sebaris untuk mengaktifkan pernyataan tingkat atas tanpa pembungkus `fn main()`.
Pemanggilan polos `verum file.vr` (tanpa subperintah `run`) dan eksekusi langsung `./file.vr` memerlukan
shebang `#!` pada byte 0 dan secara bawaan memakai interpreter. Untuk mengompilasi skrip
ke kode native, gunakan `verum run --aot file.vr` (atau atur `[profile] tier = 1` dalam
frontmatter `// /// script`); tajuk skrip tetap mengaktifkan penguraian skrip.
Untuk perintah satu baris cepat dan pipeline shell, gunakan `verum -e '<code_or_expr>'` atau
salurkan sumber melalui pipe ke `verum -`.

```bash
$ cat hello.vr
#!/usr/bin/env verum
print("hello");
$ ./hello.vr                    # eksekusi shebang tingkat OS (chmod +x lebih dulu)
$ verum hello.vr                # pemanggilan polos, tanpa `run` (memerlukan #!)
$ verum -e '21 * 2'             # ekspresi sebaris (otomatis mencetak 42)
$ echo 'print(42);' | verum -   # skrip dari masukan standar
```

Berkas `.vr` yang tidak memiliki shebang harus menggunakan bentuk eksplisit `verum
run` — bentuk singkat polos akan memunculkan saran yang dapat ditindaklanjuti
yang merujuk kembali ke `verum run`. Kontrak lengkap, skema frontmatter, dan propagasi kode
keluar tersedia di **[Memulai → Mode
skrip](/id/docs/getting-started/script-mode)**.

#### Flag izin {#permission-flags}

Gunakan bentuk eksplisit `verum run` untuk mengatur flag izin bagi suatu
skrip. Flag ini melengkapi deklarasi frontmatter:

```bash
verum run --allow=<scope>[=<target>] script.vr  # tambah satu pemberian izin
verum run --allow-all script.vr               # himpunan izin universal
verum run --deny-all script.vr                # himpunan izin kosong
```

`--allow` dapat diulang: `--allow=net=api.example.com:443
--allow=fs:read=./data` memasang keduanya. `--allow-all` dan
`--deny-all` saling eksklusif dan menimpa flag `--allow`
yang diulang.

Argumen setelah berkas pada pemanggilan polos `verum script.vr ...`
diteruskan ke skrip. Gunakan `verum run` saat mengatur flag runner.

Flag izin eksplisit memasang kebijakan bahkan tanpa frontmatter. Array izin
kosong eksplisit dan `--deny-all` memilih izin kosong yang diberlakukan; pengabaian
baik deklarasi maupun flag mempertahankan eksekusi tanpa batas warisan. Mode
izin dan pemberian izin berkontribusi pada identitas tembolok VBC dan AOT.

Izin sistem berkas `fs:read` dan `fs:write` diberlakukan secara terpisah dengan normalisasi
jalur leksikal, izin `env` mengawal pembacaan, penulisan, dan enumerasi `env.vars()`,
serta izin `net` mendukung subdomain wildcard `*.domain`.
Simbol FFI mentah tak terklasifikasi di luar tabel batas runtime masih melewati gerbang
FFI, dan kontrol runtime ini tidak menggantikan isolasi tingkat OS untuk
kode yang tidak tepercaya. Lihat
[Izin skrip dan batas pemberlakuan](/id/docs/getting-started/script-mode#enforcement-limits).

`verum test` dan `verum bench` membentuk permukaan pengujian yang menghadap
pengembang — pengujian berbasis properti dengan penyusutan terintegrasi,
pengujian terparameter, pemutaran ulang benih deterministik, format keluaran CI
(JUnit / TAP / SARIF), serta tolok ukur anggaran waktu bergaya Criterion.
Panduan lengkap di **[Perkakas → Pengujian](/id/docs/tooling/testing)**;
pendalaman PBT di **[Perkakas → Pengujian properti](/id/docs/tooling/property-testing)**.

## Kompilasi pustaka standar {#standard-library-compilation}

Untuk memeriksa modul individual selama pengembangan, berikan nama berkas-modul yang terkualifikasi. Kompilator menyelesaikan impor terhadap seluruh pohon sumber yang dipilih oleh target dan memeriksa tipe isi modul yang disebutkan.

```bash
verum stdlib check --stdlib-path ./core core.cli.error core.cli.config
```

Secara bawaan, pemeriksaan menggunakan platform host. Gunakan `--target` untuk memilih deklarasi dan isi fungsi yang diaktifkan oleh `@cfg` untuk platform lain. Misalnya, Anda dapat memeriksa sumber Linux di macOS.

```bash
verum stdlib check --stdlib-path ./core --target x86_64-unknown-linux-gnu core.sys.linux
```

Modul yang dikecualikan oleh target akan gagal diperiksa. Pemeriksaan sumber tidak menerbitkan arsip maupun menjalankan kode target.

Untuk memeriksa setiap modul serta menghasilkan arsip dan metadatanya, jalankan build penuh.

```bash
verum stdlib precompile --stdlib-path ./core --out ./build/runtime.vbca --threads 4
```

`--threads N` membatasi jumlah pekerja penerimaan sumber independen.
Gunakan `1` untuk penerimaan berurutan; abaikan opsi ini untuk memakai nilai bawaan
paralelisme yang tersedia pada kompilator. Hitungan nol dan non-bilangan bulat ditolak.
Anggaran pekerja tidak memparalelkan setiap fase kompilasi. Setiap pekerja
memiliki keadaan inferensinya sendiri, sementara deklarasi dibagikan melalui cuplikan
proyek yang tidak dapat diubah. Diagnostik sumber mempertahankan urutan aslinya dan menunjuk
ke berkas pada pohon sumber yang dipilih. Ketika satu metode gagal, kompilator
terus memeriksa metode aktif lainnya dalam implementasi yang sama.
Setiap diagnostik menunjuk ke metode yang menyebabkannya.

Ketika beberapa modul melaporkan rentang sumber terkait yang sama, ringkasan
kegagalan mencantumkan berkas, baris, kode diagnostik jika tersedia, serta jumlah
modul yang terdampak. Misalnya, beberapa galat akses bidang dapat
mengarah ke deklarasi visibilitas yang sama. Setiap galat individual tetap
mengidentifikasi penggunaan yang ditolak oleh kompilator.

Kegagalan penerimaan sumber apa pun mencegah penerbitan arsip. Pemanggilan produksi
yang berhasil menuliskan arsip, metadata tipe, graf simbol, dan tanda terima
validasinya. `--target`, bila diberikan, harus cocok dengan target build
pembuat arsip.

`Modules with unavailable operations` menghitung modul sumber berbeda di mana
kompilator menemukan intrinsik atau fungsi-meta yang tidak tersedia. Satu anggota arsip
dapat berisi beberapa modul sumber. Build dapat menerbitkan arsip
dengan hitungan bukan nol. Mencapai operasi yang dilaporkan memicu panic.

Dengan `--verbose`, `verum stdlib precompile` menulis baris laporan ke galat
standar setelah penerbitan. Hapus awalan `[stdlib-unavailable] `, termasuk
spasi di belakangnya, dan urai sisa baris sebagai JSON. Bidang
`affected_modules` memberikan hitungan di atas. Setiap entri dalam `operations`
mengidentifikasi `module` sumber, `offset` byte berbasis nol dalam berkas sumbernya,
`function` yang melingkupi (atau `<top-level>`), dan `operation`.
Array kosong berarti kompilator tidak menemukan situs semacam itu pada build ini.
Jalankan proyek untuk memeriksa jalur kode yang digunakannya.

Saat membangun toolchain Rust, atur `VERUM_PRECOMPILE_THREADS` ke hitungan
pekerja positif yang sama untuk mengendalikan kompilasi pustaka standar otomatis. Pengaturan
penjadwalan ini tidak membuat arsip basi menjadi valid atau menonaktifkan pemeriksaan semantik apa pun.

## Kueri arsitektur & identitas tingkat {#architecture-queries-tier-identity}

```bash
verum arch query --at FILE [--json]   # apa yang boleh dilakukan kode ini?
verum diff-tiers FILE [--json]        # apakah kedua tingkat sepakat tentang hal itu?
```

**`verum arch query`** menjawab pertanyaan berorientasi mesin dari
disiplin berprioritas-inferensi ATS-V-2: permukaan kapabilitas *terinferensi*
modul tersebut (terselesaikan secara baris/row dan transitif — `Network` milik helper
mencapai permukaan modul melalui graf panggilan, dan pemanggil yang di-mount
terselesaikan lintas batas modul), *pin* `@arch_module`
jika dideklarasikan, serta penilaian dua arah di antara keduanya —
**eskalasi** (kode melampaui pin) dan **hak mati** (dipasang pin,
tidak pernah digunakan). Ringkasan per fungsi membawa variabel baris
terbukanya (parameter pembawa kapabilitas bernama), dan panggilan lokal yang belum terselesaikan
*dimunculkan, tidak pernah ditebak*. `--json` memancarkan skema mesin hanya-tambah
yang dikonsumsi agen pengodean dalam siklus tanya → tambal → selisih;
setiap atom membawa asal-usulnya (`computed`, atau sumber sitasi
untuk pin eksternal dan deklarasi `@max_shape` protokol).

**`verum diff-tiers`** menjalankan program dua kali. Gunakan masukan yang sama dan pisahkan operasi penulisan. Hasilnya `identical` hanya jika kedua jalur eksekusi terkonfirmasi, kedua proses keluar dengan kode `0`, dan `stdout` sama persis hingga setiap byte. Jika tidak, perintah menghasilkan `DIVERGENT` dan kode keluar `3`. Laporan `--json` menampilkan alasan di `reason` dan jalur setiap eksekusi di `route`. Jika keluaran berbeda, laporan menunjukkan baris pertama yang berbeda dan posisi byte.

## Manifes bentuk biner {#binary-shape-manifests}

```bash
verum inspect BINARY [--json]         # apa yang diklaim dapat dilakukan biner ini?
```

Setiap biner AOT menyematkan **manifes bentuk**: blok JSON bertanda ajaib
yang membawa versi skema, toolchain pembangun, dan
permukaan kapabilitas program (terpasang pin dan terinferensi) sebagaimana dinilai
kompilator. `verum inspect` membacanya kembali **tanpa kompilator** —
dari biner Verum mana pun, di mana pun — sehingga artefak terpasang dapat menjawab
"apa yang boleh Anda lakukan?" bertahun-tahun setelah dibangun. Biner non-Verum
ditolak dengan diagnosis (keluar 1), tidak pernah ditebak.

## Verifikasi & analisis {#verification-analysis}

```bash
verum verify FILE [--mode runtime|proof|thorough|certified|compare|cubical|dependent] \
                  [--function NAME] [--profile-obligation] [--export PATH] \
                  [--solver auto|portfolio|capability] [--timeout SECONDS] \
                  [--smt-proof-preference FORMAT] [--show-cost] [--profile] \
                  [--dump-smt DIR] [--solver-protocol]
verum verify FILE --lsp-mode
verum verify --check-smt-formula FILE
verum verify [--mode runtime|proof|thorough|certified|compare|cubical|dependent] \
             [--verify-profile NAME] [--budget DURATION] [--export PATH] [--diff GIT_REF] \
             [--solver auto|portfolio|capability] [--timeout SECONDS] [--profile] \
             [--compare-modes] [--interactive] [--interactive-tactic] \
             [--distributed-cache URL] [--closure-cache] [--closure-cache-root PATH]
verum verify --ladder [--ladder-format plain|json]
verum analyze [--escape] [--context] [--refinement] [--all]
verum audit [--details] [--direct-only] [--framework-axioms] \
             [--kernel-rules] [--epsilon] [--coord] [--no-coord] \
             [--hygiene] [--hygiene-strict] [--owl2-classify] \
             [--framework-conflicts] [--accessibility] \
             [--round-trip] [--coherent] [--proof-honesty] \
             [--framework-soundness] [--coord-consistency] \
             [--format plain|json]
verum lint [--fix] [--deny-warnings] [--profile NAME] [--explain RULE] \
            [--list-rules] [--validate-config] [--since GIT_REF] \
            [--severity error|warn|info|hint] \
            [--format pretty|json|sarif|github-actions|tap]
verum fmt [--check]
```

`verum lint` menjalankan dua mesin yang bekerja sama: jalur pemindaian teks cepat
(20 aturan — gaya Rust, deklarasi konteks yang hilang, jalur panas CBGR, …)
dan jalur berbasis AST (aturan tipe penyempurnaan dan aturan unik Verum lainnya
yang buktinya bersifat struktural). Lihat **[Referensi →
Aturan lint](/id/docs/reference/lint-rules)** untuk himpunan aturan bawaan,
**[Arsitektur → Mesin lint](/id/docs/architecture/lint-engine)**
untuk desainnya, dan **[Buku panduan → Resep linter](/id/docs/cookbook/linter-recipes)**
untuk resep pra-komit / CI / migrasi.

Mode verifikasi memetakan ke strategi yang didokumentasikan dalam **[Verifikasi →
verifikasi bertahap](/id/docs/verification/gradual-verification)**.

### Subperintah audit — `verum audit` {#audit-subcommands}

`verum audit` adalah perkakas batas-kepercayaan di seluruh proyek. Perintah ini menyediakan
**52 gerbang** (51 gerbang individual yang disusun dalam sembilan pita ditambah
agregator `--bundle`), bersama pengubah gerbang (`--no-coord`, `--docker`,
`--backend`, dan `--strict`).
Setiap gerbang memancarkan keluaran terbaca manusia maupun JSON terstruktur
(di bawah `target/audit-reports/*.json`); JSON tersebut disematkan `schema_version`
untuk keperluan pengarsipan. Untuk formalisasi tingkat predikat lihat
[Verifikasi → gerbang kesahihan](../verification/soundness-gates.md);
untuk alur kerja lihat
[ATS-V → protokol audit](../architecture-types/audit-protocol.md).

#### Pita kesahihan kernel (13 gerbang) {#kernel-soundness-band-13-gates}

| Flag | Memverifikasi |
|------|---------------|
| `--kernel-rules` | Daftar aturan inferensi basis tepercaya (satu baris per aturan beserta sitasi) |
| `--kernel-recheck` | Memeriksa ulang setiap teorema dalam proyek terhadap basis tepercaya |
| `--kernel-soundness` | Memeriksa inventaris aturan abstrak dan memancarkan berkas skema Lean serta Coq. Laporan mencantumkan operasi yang tidak didukung dan penilaian model yang hilang. Eksekusi perkakas eksternal dan korespondensi Rust memiliki bukti terpisah. |
| `--trust-extension-report` | Mencantumkan status skema tiap aturan, referensi kerangka kerja belum terverifikasi, pengakuan eksplisit, penolakan eksekusi, atau penilaian model yang hilang. [Aksioma kerangka kerja](/id/docs/verification/framework-axioms#the-iou-axiom-registry-kernel-rule-trust-extension) |
| `--external-prover-replay` | Menjalankan Lean, Coq, dan Isabelle pada ekspornya masing-masing. Lean dan Coq memeriksa skema aturan yang didukung. Isabelle mencakup fragmen struktural. Hasil `SchemaElaborated` berarti perkakas menerima skema yang dihasilkannya. `--backend` memilih pembukti dan `--strict` mewajibkan setiap pembukti yang dipilih tersedia. [Verifikasi pembukti eksternal](/id/docs/architecture/external-prover-verification) |
| `--differential-lean-checker` | Menjalankan baterai sertifikat kanonik melalui Rust dan berkas eksekusi Lean serta membandingkan keputusan terima/tolak untuk setiap masukan. [Pemeriksa Lean diferensial](/id/docs/architecture/differential-lean-checker) |
| `--kernel-v0-roster` | Manifes kernel_v0 yang di-host mandiri oleh Verum vs sistem berkas |
| `--kernel-intrinsics` | Registri intrinsik kernel — setiap entri pengiriman `kernel_*` |
| `--kernel-discharged-axioms` | Inventaris bukti intrinsik; `structural_only`, nol pelunasan bukti, bukan nol untuk kewajiban belum terverifikasi |
| `--differential-kernel` | Gerbang kesepakatan N-arah atas baterai 24-sertifikat kanonik. Menjalankan setiap sertifikat melalui registri kernel bawaan — Slot A (bidireksional + WHNF), Slot B (Normalisasi melalui Evaluasi dengan closure + quote terindeks tingkat), Slot C (pemverifikasi meta-kesahihan berbasis manifes) — dan menegaskan terima/tolak secara bulat. Saling melengkapi dengan `--differential-lean-checker`: gerbang tersebut membandingkan kernel basis tepercaya terhadap implementasi ulang Lean independen lintas bahasa; gerbang ini membandingkan tiga algoritma berbeda secara struktural dalam proses yang sama pada baterai yang sama. Lihat [diferensial tiga-kernel](/id/docs/architecture/three-kernel-differential). |
| `--differential-kernel-fuzz` | Fuzzing mutasi berbasis properti atas daftar benih baterai-kanonik. Setiap iterasi memilih satu benih, mengambil sampel rantai mutasi (panjang 1–3 dari tata bahasa 11-varian — pengangkatan semesta, pertukaran subsuku, penulisan ulang domain pengikat, injeksi aplikasi, substitusi variabel bebas), menerapkannya, lalu menjalankan mutan melalui registri kernel bawaan (Slot A / B / C). Ketidaksepakatan disusutkan otomatis ke kasus gagal minimal melalui penghapusan 1-elemen serakah. Laporan audit membawa hitungan kena per mutasi + hitungan kena per benih + distribusi panjang rantai sehingga bias pengambilan sampel terlihat saat gerbang lolos. Lihat [fuzz properti](/id/docs/architecture/property-fuzz). |
| `--reflection-tower` | Jejak yang dideklarasikan dan sampel refleksi terbatas; diagnostik struktural, bukan bukti teorema |
| `--codegen-attestation` | Status pelunasan kernel pembuatan kode per lintasan |

#### Pita ATS-V (tipe arsitektural) (6 gerbang) {#ats-v-architectural-types-band-6-gates}

| Flag | Memverifikasi |
|------|---------------|
| `--arch-discharges` | Katalog anti-pola 46-pola (`ATS-V-AP-001`..`ATS-V-AP-046`) |
| `--arch-coverage` | Kepadatan anotasi + laporan Shape yang hilang |
| `--arch-corpus` | Inventaris per Siklus Hidup dari cog beranotasi |
| `--counterfactual` | Baterai skenario non-destruktif atas Shape |
| `--adjunctions` | Deteksi adjoin arsitektural (4 pasangan kanonik) |
| `--yoneda` | Pemeriksa ekuivalensi Yoneda sesuai spesifikasi ATS-V §20.7 |

#### Pita kerangka kerja + sitasi (10 gerbang) {#framework-citation-band-10-gates}

| Flag | Memverifikasi |
|------|---------------|
| `--framework-axioms` | setiap penanda `@framework(name, "citation")`, dikelompokkan |
| `--framework-conflicts` | pasangan kerangka kerja yang diketahui tidak kompatibel |
| `--framework-soundness` | klasifikasi K-FwAx per aksioma (`sound` / `trivial-placeholder`) |
| `--foundation-profiles` | Inventaris fondasi per cog |
| `--accessibility` | enact / EpsilonOf tanpa `@accessibility(λ)` |
| `--soundness-iou` | Mencantumkan aturan yang belum terselesaikan menurut kategori, membedakan pengakuan eksplisit, referensi belum terverifikasi, operasi tak didukung, dan pemeriksaan native di luar model. |
| `--dependent-theorems <axiom>` | penelusur graf aplikasi untuk dampak hilir |
| `--apply-graph` | Resolusi kebergantungan dan inventaris teorema belum terverifikasi; resolusi tidak membuktikan aplikasi |
| `--bridge-discharge` | Menelusuri panggilan `apply kernel_*_strict(args)` dalam badan bukti dan memutar ulang panggilan berargumen literal melalui `verum_kernel::dispatch_intrinsic` |
| `--bridge-admits` | pengakuan penanda jembatan + IOU sitasinya |

#### Pita higienitas + koherensi (7 gerbang) {#hygiene-coherence-band-7-gates}

| Flag | Memverifikasi |
|------|---------------|
| `--hygiene` | klasifikasi bentuk permukaan swarujuk (laporan faktorisasi) |
| `--hygiene-strict` | tolak `self` mentah dalam fungsi bebas (gerbang CI) |
| `--coord` | koordinat MSFS `(Framework, ν, τ)` per teorema (mode coord-only, melewati audit kebergantungan) |
| `--coord-consistency` | gerbang supremum-dari-koordinat-tersitasi per teorema |
| `--coherent` | status `@verify(coherent*)` α-cert ⟺ ε-cert per teorema |
| `--epsilon` | setiap penanda `@enact(epsilon = …)` dikelompokkan menurut primitif-ε |
| `--proof-honesty` | klasifikasi bentuk isi bukti per teorema |

#### Pita lintas format + ekspor (3 gerbang) {#cross-format-export-band-3-gates}

| Flag | Memverifikasi |
|------|---------------|
| `--round-trip` | status bolak-balik 108.T per teorema (Decidable / SemiDecidable / Undecidable) |
| `--cross-format` | matriks cakupan lintas format (Lean / Coq / Dedukti / Metamath / Isabelle) |
| `--owl2-classify` | ketertutupan subkelas OWL 2 + pelanggaran siklus / ketakterpisahan |

#### Pita mekanisasi + cakupan (6 gerbang) {#mechanisation-coverage-band-6-gates}

| Flag | Memverifikasi |
|------|---------------|
| `--htt-roadmap` | status cakupan mekanisasi Lurie HTT |
| `--ar-roadmap` | status cakupan mekanisasi Adámek-Rosický |
| `--manifest-coverage` | Mengaudit setiap bidang manifes `verum.toml` dan melaporkan status penyambungan kompilatornya (`load-bearing` / `partial` / `forward-looking`) |
| `--mls-coverage` | Mengaudit cakupan Multi-Level Security di seluruh sumber `.vr` (batas `@declassify`, fungsi dan parameter terklasifikasi, serta konsumen konteks-sink) |
| `--verify-ladder` | enumerasi tangga strategi verifikasi per cog |
| `--ladder-monotonicity` | pemeriksaan monotonisitas ordinal-ν pada tangga verifikasi |

#### Pita perkakas (2 gerbang) {#tooling-band-2-gates}

| Flag | Memverifikasi |
|------|---------------|
| `--proof-term-library` | inventaris contoh suku bukti kanonik |
| `--signatures` | audit tanda tangan bolak-balik lintas format |

#### Bendera pengubah gerbang {#gate-modifier-flags}

Bendera-bendera ini memodifikasi mode audit tertentu alih-alih bertindak sebagai gerbang audit mandiri:

| Bendera | Memodifikasi | Efek |
|---------|--------------|------|
| `--no-coord` | `verum audit` polos | Melewati lintasan coord per teorema yang aktif secara bawaan yang dijalankan `verum audit` polos bersama pengauditan kebergantungan; diabaikan saat bendera gerbang audit spesifik mana pun disetel. |
| `--docker` | `--cross-format-roundtrip` | Menjalankan perkakas bukti asing di dalam citra kontainer alih-alih biner `PATH` host (setara dengan `VERUM_FOREIGN_TOOL_BACKEND=docker`). |
| `--backend <lean\|coq\|isabelle\|all>` | `--external-prover-replay` | Memilih backend pembukti mana yang dipanggil (dapat diulang; bawaan `all`). |
| `--strict` | `--external-prover-replay` | Menggagalkan gerbang pada pembukti yang tidak tersedia maupun galat keras. |

#### Pita pustaka standar prakompilasi + registri (4 gerbang) {#precompiled-stdlib-registry-band-4-gates}

| Flag | Memverifikasi |
|------|---------------|
| `--stdlib-layers` | klasifikasi lapisan runtime / proof / meta atas arsip pustaka standar tersemat |
| `--proof-archive` | mendekode tabel `theorems` arsip tersemat dan memeriksa ulang tiap tanda terima pelunasan |
| `--cross-format-roundtrip` | ekspor Coq / Lean 4 per teorema dan pemeriksaan bolak-balik perkakas eksternal |
| `--attribute-registry` | mengekspor setiap atribut yang dikenali kompilator beserta target dan aritasnya |

#### Pita pengirim khusus domain {#domain-specific-dispatcher-band}

Pengirim terfokus merutekan bentuk predikat tertentu melalui infrastruktur
perute-kapabilitas yang ada (tanpa permukaan FFI baru) dan menghasilkan luaran
terstruktur yang dipetakan ke putusan verifikasi. Pengirim ini berjalan secara
otomatis alih-alih di balik flag CLI `verum audit` terpisah (tidak ada
opsi `--count-o-dispatch` pada `verum audit`):

| Pengirim | Merutekan |
|----------|-----------|
| `verum_smt::count_o_dispatch` | Predikat OWL 2 `count_o_unbounded` di dalam konteks berbatas penyempurnaan → SMT Finite Model Finding (lihat [Verifikasi → OWL 2 §5](../verification/owl2.md#5-the-counto-quantifier-of-quantity)). |

#### Agregator (1 gerbang) {#aggregator-1-gate}

| Flag | Memverifikasi |
|------|---------------|
| `--bundle` | Mengagregasikan audit yang dikonfigurasi; ringkasan bukanlah sertifikat bagi setiap teorema korpus |

`--format plain` (bawaan) memancarkan keluaran terbaca manusia. `--format json`
memancarkan skema stabil yang dapat diurai mesin dan sesuai untuk dasbor CI
serta pengarsipan `audit-reports/*.json`. Setiap subperintah dapat diberikan
secara individual (mis. `verum audit --framework-axioms`); periksa laporan bundel
untuk gerbang yang benar-benar disertakan.

Gerbang bukti intrinsik, refleksi, dan graf aplikasi melaporkan bukti
struktural secara terpisah dari status bukti. Gerbang tersebut mengembalikan nilai bukan nol ketika
kewajiban belum terverifikasi masih tersisa. Baik diagnostik positif maupun entri bibliografi
tidak menyediakan suku bukti native. Lihat [Audit kejujuran bukti](../verification/proof-honesty.md).

### Pemrofilan & anggaran verifikasi — `verum verify` {#verification-profiling--budgets}

Bawaannya adalah `--mode proof`. Gunakan `thorough` atau `certified` untuk memilih strategi yang sesuai. Untuk satu berkas, `compare`, `cubical`, dan `dependent` juga memilih jalur bukti. Mode `runtime` proyek menjalankan pemeriksaan tanpa membuktikan kontrak. Lihat [alur kerja verifikasi](../verification/cli-workflow.md) untuk laporan berkas dan kode keluar.

| Flag | Tujuan |
|------|--------|
| `--profile` | Menampilkan berapa lama waktu yang dihabiskan analisis, persiapan bukti, dan verifikasi masing-masing. |
| `--profile-obligation` | Mengaktifkan `--profile` dan mencantumkan hingga sepuluh pemeriksaan terlambat, termasuk percobaan yang gagal. |
| `--budget DURATION` | Menetapkan anggaran waktu proyek (`120s`, `2m`, `1h`, atau jumlah detik). Dengan `FILE`, CLI memperingatkan dan mengabaikan anggaran. Saat memeriksa proyek dengan `--mode runtime` tanpa perbandingan, CLI menghasilkan teks biasa dan mengabaikan `--budget` dan `--export`. |
| `--export PATH` | Mengaktifkan `--profile` dan menyimpan laporan JSON. Untuk berkas tunggal, gunakan `verum verify src/main.vr --export report.json`. Laporan proyek mencatat hasil setiap berkas dalam `files[].status`. Strategi pembuktian tercantum dalam `mode`. Jika `mode` bernilai `compare`, strategi tercantum dalam `comparison_strategy`. |
| `--distributed-cache URL` | Tembolok bukti bersama S3 / Redis (mis. `s3://bucket/verify-cache`). |
| `--verify-profile NAME` | Untuk proyek, memilih profil dari `[verify.profiles]` di `verum.toml`. |
| `--diff GIT_REF` | Daftar berkas berubah dari `--diff` tidak menjamin bahwa hanya berkas-berkas tersebut yang akan diverifikasi. Berikan jalur spesifik ke perintah bila isolasi diperlukan. |
| `--dump-smt DIR` | Mencurahkan setiap kueri SMT-LIB ke `DIR/<function>-<idx>.smt2`. |
| `--check-smt-formula FILE` | Mengirim berkas `.smt2` mentah ke solver yang dikonfigurasi; mencetak `sat/unsat/unknown`. Mengabaikan argumen `FILE`. |
| `--solver-protocol` | Mencatat setiap kirim/terima solver pada stderr, diawali `[→]` / `[←]`. |
| `--lsp-mode` | `--lsp-mode` atau `VERUM_LSP_MODE` menghasilkan satu diagnostik JSON per baris. `--export` dan kode keluar biasa tetap berlaku. |
| `--interactive-tactic` | Membuka sesi proyek yang sama seperti `--interactive`. Abaikan `FILE`. |
| `--smt-proof-preference FORMAT` | Memvalidasi format yang dipilih (`verum-native` secara bawaan, `canonical`, atau `alethe`). Opsi ini tidak menulis sertifikat. |
| `--closure-cache` | Dalam mode proyek, `--closure-cache` meminta penyimpanan tembolok teorema. `--closure-cache-root PATH` memilih direktori dan juga meminta penyimpanan tembolok. Bandingkan proses dengan [masukan](../tooling/incremental-cache.md) yang sama dan periksa temuan tembolok aktual sebelum mengaitkan percepatan pada penggunaan ulang. |
| `--closure-cache-root PATH` | Meminta direktori bagi tembolok teorema proyek dan menyiratkan `--closure-cache`. |
| `--ladder` | [`verum verify --ladder --ladder-format json`](../verification/cli-workflow.md#ladder-dispatch-ladder) menjalankan pengirim proyek secara terpisah. Baca `theorems[].verdict`. `open` dan `timeout` menggagalkan proses. `dispatch_pending` adalah kegagalan untuk `thorough` dan `certified` serta bersifat anjuran untuk lainnya. Hanya `closed` yang berarti pengirim menutup kewajiban tersebut. Teorema yang tertunda dihitung sekali dalam `pending_strict` jika ada strategi yang dideklarasikan sebagai `thorough` atau `certified`. Dalam `totals`, `dispatch_pending` mencakup `pending_strict`. Jika `hard_failures` positif, kode keluar bernilai `105`. `hard_failures = open + timeout + pending_strict`. |
| `--ladder-format plain\|json` | Format keluaran untuk `--ladder`. JSON cocok untuk konsumsi CI / IDE. |

Padanan manifes di `[verify]`: `total_budget`, `slow_threshold`,
`distributed_cache`, `cache_dir`, `cache_max_size`, `cache_ttl`,
`profile_slow_functions`, `profile_threshold`, `profiles.<name>.*`.
Flag CLI selalu menimpa manifes.

## Katalog taktik {#tactic-catalogue}

```bash
verum tactic list    [--category identity|composition|control|focus|forward] [--format plain|json]
verum tactic explain <name> [--format plain|json]
verum tactic laws    [--format plain|json]
```

Menampilkan katalog 15-kombinator kanonik + 12 hukum aljabar.
Digunakan oleh pelengkapan IDE, generator dokumentasi, dan penyematan bentuk CI.
Panduan lengkap di **[Perkakas → Katalog taktik](/id/docs/tooling/tactic-catalogue)**.

## Penyusunan draf bukti {#proof-drafting}

```bash
verum proof-draft --theorem <T> --goal <G> \
                  [--lemma name:::signature[:::lineage]]… \
                  [--max <N>] [--format plain|json]
```

Saran taktik langkah berikutnya yang diperingkat untuk keadaan bukti terfokus.
Menggerakkan panel layang LSP / REPL.
Panduan lengkap di **[Perkakas → Penyusunan draf bukti](/id/docs/tooling/proof-drafting)**.

## Perbaikan bukti {#proof-repair}

```bash
verum proof-repair --kind <K> [--field key=value]… \
                   [--max <N>] [--format plain|json]
```

Dengan `<K>` berupa salah satu dari: `refine-depth`, `positivity`, `universe`,
`fwax-not-prop`, `adjunction`, `type-mismatch`, `unbound-name`,
`apply-mismatch`, `tactic-open`.

Mesin saran perbaikan terstruktur untuk kegagalan bukti / kernel
bertipe. Panduan lengkap di **[Perkakas → Perbaikan bukti](/id/docs/tooling/proof-repair)**.

## Tembolok inkremental closure-hash {#closure-hash-incremental-cache}

```bash
verum cache-closure stat   [--root <P>] [--format plain|json]
verum cache-closure list   [--root <P>] [--format plain|json]
verum cache-closure get    <theorem> [--root <P>] [--format plain|json]
verum cache-closure clear  [--root <P>] [--format plain|json]
verum cache-closure decide <theorem> --signature <s> --body <s> \
                           [--cite <c>]… [--kernel-version <v>] \
                           [--root <P>] [--format plain|json]
```

Permukaan pemeriksa / kontrol untuk tembolok closure-hash per teorema
(`target/.verum_cache/closure-hashes/`). Flag `verum verify
--closure-cache` adalah pembaca/penulis produksinya; subperintah ini
ditujukan untuk inspeksi ad-hoc + skrip CI. Panduan lengkap di
**[Perkakas → Tembolok inkremental](/id/docs/tooling/incremental-cache)**.

## Impor teorema sistem asing {#foreign-system-theorem-import}

```bash
verum foreign-import --from <coq|lean4|mizar|isabelle> <FILE> \
                     [--out <PATH>] [--format skeleton|json|summary]
```

Membaca berkas sumber Coq / Lean 4 / Mizar / Isabelle dan memancarkan
kerangka `.vr` Verum dengan satu deklarasi yang diizinkan `proof by axiom;`
per teorema yang diimpor, diatribusikan kembali ke sumbernya melalui
`@framework(<system>, "<source>:<line>")`. Perhatikan bahwa `verum export`
saat ini menolak target bukti asing (`coq`, `lean`, `dedukti`, `agda`,
`metamath`); lihat **[Perkakas → Impor sistem
asing](/id/docs/tooling/foreign-import)** untuk alur kerja lengkap dan
catatan tentang kerangka `axiom`.

## Protokol taktik LLM {#llm-tactic-protocol}

```bash
verum llm-tactic propose --theorem <T> --goal <G> [--lemma ...]
                         [--hyp ...] [--history ...] [--model <ID>]
                         [--hint <TEXT>] [--persist] [--audit <PATH>]
                         [--format plain|json]
verum llm-tactic audit-trail [--audit <PATH>] [--format plain|json]
verum llm-tactic models [--format plain|json]
```

Pengusul bukti LLM bergaya LCF yang gagal-tertutup. Sebuah LLM dapat mengusulkan
rangkaian taktik untuk sasaran terfokus tetapi kernel memeriksa ulang setiap
langkah sebelum melakukan komit — penolakan apa pun membuang usulan tersebut.
Setiap pemanggilan direkam dalam jejak audit hanya-tambah yang dikunci
berdasarkan id model + hash prompt + hash penyelesaian sehingga bukti
dapat diulang kembali dari log. Panduan lengkap di **[Perkakas → Protokol
taktik LLM](/id/docs/tooling/llm-tactic)**.

## REPL bukti {#proof-repl}

```bash
verum proof-repl batch --theorem <T> --goal <G> [--lemma ...]
                       [--commands <FILE>] [--cmd <LINE>]…
                       [--format plain|json]
verum proof-repl tree  --theorem <T> --goal <G> [--lemma ...]
                       [--apply <STEP>]…
```

Penggerak batch non-interaktif untuk mesin keadaan REPL bukti.
Terapkan taktik, navigasi dengan `undo` / `redo`, minta petunjuk, dan
pancarkan pohon bukti sebagai Graphviz DOT — semua dari shell, dengan
umpan balik tingkat kernel penuh pada setiap langkah. Keluar bukan nol pada
setiap penolakan kernel (ramah CI). Panduan lengkap di **[Perkakas →
REPL bukti](/id/docs/tooling/proof-repl)**.

## Registri distribusi cog {#cog-distribution-registry}

```bash
verum cog-registry publish    --manifest <FILE> [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry lookup     --name <N> --version <V> [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry search     [--name SUB] [--paper-doi DOI] [--framework TAG] [--theorem NAME]
                              [--require-attestation KIND] [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry verify     --name <N> --version <V> [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry consensus  --name <N> --version <V> --mirror <DIR> [--mirror <DIR>]… [--output ...]
verum cog-registry seed-demo  [--output ...]
```

Perintah-perintah ini memelihara katalog lokal manifes verifikasi JSON.
`publish` dan `verify` menghitung ulang hash rantai dari string hash yang tersimpan
di amplop. Keduanya tidak melakukan hash terhadap berkas sumber atau keluaran build,
mengautentikasi atestasi, ataupun membuktikan keterulangan.

Pada nama dan versi yang sudah ada, hash rantai tercatat yang berbeda ditolak.
Hash rantai yang sama diterima sebagai tanpa-operasi (no-op), membiarkan manifes tersimpan
tidak berubah meskipun deskripsi, tag, atau atestasi yang dikirimkan berbeda.
`consensus` membandingkan hash rantai tercatat lintas akar sistem berkas.

Lihat [registri manifes cog lokal](/id/docs/tooling/cog-registry) untuk perintah-perintah
ini dan batasannya. Penerbitan arsip sumber menggunakan
[alur kerja paket cog](/id/docs/tooling/cog-packages) yang terpisah.

## Pemutaran ulang sertifikat SMT {#smt-certificate-replay}

```bash
verum cert-replay replay      --backend <B> [--cert FILE | --format F --theory T --conclusion C --body B]
                              [--output plain|json|markdown]
verum cert-replay cross-check [--backend <B>]… [--cert FILE | --format F …]
                              [--require-consensus] [--output ...]
verum cert-replay formats     [--output ...]
verum cert-replay backends    [--output ...]
```

Inspeksi sertifikat SMT dan laporan adaptor. Adaptor khusus-kernel memeriksa
integritas dan struktur; adaptor tersebut tidak membuktikan keabsahan logis maupun mengeluarkan solver
dari basis komputasi tepercaya. Adaptor pemutaran ulang inferensi eksternal tidak
didukung. Kedua perintah pemutaran ulang memancarkan laporannya dan gagal ketika otoritas bukti
tidak ada, termasuk pemeriksaan silang tanpa `--require-consensus`. Lihat
[Inspeksi sertifikat SMT](/id/docs/tooling/cert-replay) untuk arti hasil dan batasannya.

## Tolok ukur berkelanjutan {#continuous-benchmarking}

```bash
verum benchmark run     --system <S> --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]
verum benchmark compare [--system <S>]… --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]
verum benchmark metrics [--format plain|json|markdown|csv]
```

Permukaan perbandingan langsung terhadap Coq / Lean4 / Isabelle / Agda
lintas sembilan metrik kanonik (LOC kernel, kecepatan kompilasi,
puncak memori, cakupan ekspor lintas format, cakupan pustaka taktik,
diversifikasi kepercayaan, penerimaan taktik LLM, dll.).
Keluaran Markdown menyorot sel terunggul untuk setiap metrik.
Panduan lengkap di **[Perkakas → Tolok ukur berkelanjutan](/id/docs/tooling/benchmarking)**.

## Dokumentasi auto-paper {#auto-paper-documentation}

```bash
verum doc-render render     [--format md|markdown|tex|latex|html] \
                            [--out <PATH>] [--public]
verum doc-render graph      [--format dot|json] [--public]
verum doc-render check-refs [--format plain|json] [--public]
```

Menelusuri setiap deklarasi `theorem`, `lemma`, `corollary`, dan `axiom`
dalam proyek (atau hanya deklarasi `public` ketika `--public` diteruskan)
serta merender Markdown / LaTeX / HTML langsung dari korpus. Menghilangkan
masalah sumber ganda (`paper.tex` + korpus Verum): korpus ADALAH draf
makalah itu sendiri. Panduan lengkap di
**[Perkakas → Generator auto-paper](/id/docs/tooling/auto-paper)**.

## Pemrofilan — `verum profile` {#profiling}

```bash
verum profile --compilation
verum profile --all --json -o profile.json src/main.vr
verum profile --memory --functions main src/main.vr
```

Perintah pertama mengukur waktu pemeriksaan cog saat ini. Perintah kedua memeriksa satu
berkas dan menyimpan laporan yang sama dengan yang dicetaknya. Perintah terakhir membatasi model
biaya statis ke fungsi yang disebutkan. Laporan proyek mengkualifikasikan nama fungsi
dengan modulnya sehingga dua fungsi dengan nama yang sama tetap
dapat dibedakan.

Gunakan pengaturan waktu kompilator untuk menyelidiki pemeriksaan yang lambat. Gunakan model CBGR untuk
menginspeksi referensi dan memilih apa yang akan diukur tolok ukurnya. Eksekusi runtime dan
verifikasi bukti memiliki pengukurannya masing-masing.

## Dokumentasi & diagnostik {#docs-diagnostics}

```bash
verum doc [--open] [--document-private-items] [--format html|markdown|json]
verum explain <code> [--no-color]      # mis. verum explain E400
verum info [--features] [--llvm] [--all]
verum smt-info [--json]                # backend verifikasi
verum smt-stats [--json] [--reset]     # telemetri perutean sesi terakhir
```

`verum explain` menerima kode persis seperti yang dicetak diagnostik —
`E400` dalam `error<E400>: type mismatch`. Huruf `E` di awal bersifat opsional, jadi
`verum explain 400` juga berfungsi. Kode dikelompokkan ke dalam pita berdasarkan jenis kesalahannya:

| Pita | Arti | Contoh |
|------|------|--------|
| `E0xx` | penguraian (parse) | `E001` token tak terduga |
| `E1xx` | resolusi nama | `E100` variabel tak terdefinisi, `E102` aritas salah |
| `E2xx` | modul | `E201` impor melingkar |
| `E3xx` | memori dan masa hidup | `E305` nilai belum diinisialisasi, `E310` penggunaan setelah pemindahan |
| `E4xx` | tipe | `E400` ketidakcocokan tipe, `E404` anggota tidak dikenal, tipe belum terselesaikan, atau implementasi protokol tidak ada |
| `E5xx` | verifikasi | `E502` predikat penyempurnaan salah |
| `E6xx` | konteks | `E600` konteks tidak disediakan |
| `E8xx` | FFI | `E800` konvensi pemanggilan asing |
| `E9xx` | internal | `E900` galat kompilator internal |

Jalankan `verum explain E404` untuk melihat cara memperbaiki bidang rekaman dan cara
memberikan tipe elemen pada daftar kosong. Untuk bidang rekaman yang salah eja,
diagnostik menunjuk ke label tersebut. Kompilator mempertimbangkan bidang yang terlihat pada
tipe yang dipilih dan menghilangkan saran suntingan ketika beberapa nama sama dekatnya.

Saat Anda menjalankan draf dari masukan standar dengan `--stdin-filepath`,
diagnostik menampilkan teks yang diperiksa kompilator. Berkas di disk tetap
tidak berubah. Jika suatu lokasi dapat merujuk ke beberapa revisi berbeda dalam
sesi yang sama, kompilator mencetak lokasi tanpa cuplikan sumber.

Pemeriksaan proyek yang gagal mencetak satu ringkasan. Dua galat pada baris berbeda
tetap memiliki lokasi terpisah, bahkan ketika pesannya sama.

Pesan seperti `source dependencies changed while loading` menamai
deklarasi yang pemeriksaan tipe sebelumnya bergantung pada registri modul
yang berbeda. Periksa pencarian, alias modul, atau katalog yang berubah pada
pesan tersebut. Deklarasi yang berkonflik berarti dua definisi diajukan
di bawah satu nama terkualifikasi. Deklarasi pemanggil yang berkonflik melaporkan kedua
lokasi sumber fisik `file:line:column` baik pada `--interp` (Tingkat 0) maupun
`--aot` (Tingkat 1) lintas keluaran diagnostik terbaca manusia (`pretty`) dan terstruktur
(`--format json`), mengutip nama pemanggil yang berkonflik satu kali
tanpa mengekspos pengenal fungsi internal. Kompilator menolak untuk menggunakan ulang
salah satu hasil yang tidak konsisten tersebut. Jika hal ini terjadi pada proyek bersih, sertakan
impor, target, versi CLI, dan diagnostik persisnya dalam laporan bug.

Pertahankan angka nol di awal. `verum explain E0801` menjelaskan kegagalan saat
menspesialisasikan kode generik untuk build native. Periksa pesan pertama untuk
tipe konkret dan protokol apa pun yang disyaratkan. Jika melaporkan rentang bytecode
tidak valid, bangun ulang pustaka yang terdampak dengan kompilator saat ini. `E801` merujuk
pada ketidakcocokan ABI, dan `E613` mengidentifikasi persyaratan konteks yang belum dideklarasikan.

Jika kompilasi native gagal saat memeriksa tipe runtime atau membuang suatu
nilai, pesan dapat mengidentifikasi fungsi, instruksi VBC, dan
register. Indeks instruksi dimulai dari nol di dalam fungsi tersebut.
Sebagai contoh, `IsType` menguji identitas nilai saat runtime. Identitas yang hilang
berarti kompilator tidak dapat menentukan cara melakukan pengujian
tersebut pada target. Sertakan seluruh pesan dan target dalam
laporan Anda. Gunakan lokasi sumber untuk navigasi bila tersedia.

Untuk callback bertipe, `CallClosureTyped` mengidentifikasi situs pemanggilan dan
register yang menyimpan callback. Jika kompilator memilih fungsi tertentu
untuk panggilan tersebut, pesan juga dapat menamainya sebagai produsen. Tanda tangan yang belum
terselesaikan berarti kompilator tidak dapat menetapkan tipe lengkap
callback untuk kode native. Sertakan deklarasi callback dan tipe yang digunakan
pada situs pemanggilan saat melaporkan galat ini.

## Laporan kerusakan {#crash-reports}

Toolchain menangkap panic dan sinyal fatal ke laporan terstruktur
di bawah `~/.verum/crashes/`. Lihat
**[Perkakas → Diagnostik kerusakan](/id/docs/tooling/diagnostics)** untuk
alur kerja lengkap; perintahnya sendiri adalah:

```bash
verum diagnose list [--limit N]
verum diagnose show [REPORT] [--json] [--scrub-paths]
verum diagnose bundle [-o OUT] [--recent N] [--scrub-paths]
verum diagnose submit [--repo owner/name] [--recent N] [--dry-run]
verum diagnose env [--json]
verum diagnose clean [--yes]
```

## Interaktif {#interactive}

```bash
verum repl [--preload FILE] [--skip-verify]
verum studio [WORKSPACE] [--host IP_OR_HOST] [--port PORT] \
             [--public-origin ORIGIN]... [--token TOKEN] \
             [--codex PATH] [--agy PATH] [--proof PATH]
```

`verum studio` (alias `verum playground`) secara bawaan memakai `--host 127.0.0.1` dan
`--port 0` (port efemeral). Untuk hosting node jarak jauh, LAN/VPN, atau reverse-proxy
HTTPS, konfigurasikan `--host` (`VERUM_STUDIO_HOST`), `--port`, `--public-origin`
(`VERUM_STUDIO_PUBLIC_ORIGIN`), dan `--token` pra-berbagi opsional
(`VERUM_STUDIO_TOKEN`, minimal 24 karakter dapat-cetak bukan spasi). Autentikasi token
bearer selalu diwajibkan; akhiri TLS melalui reverse proxy HTTPS,
WireGuard/Tailscale, atau penerusan port SSH saat mengikat di luar loopback.
Lihat **[Verum Studio — Hosting lokal dan node jarak jauh](./studio.md#local-and-remote-node-hosting)**.

## Pemaketan {#packaging}

```bash
verum package publish [--dry-run] [--allow-dirty]
verum package search <query> [--limit 10]
verum package install <name> [--version X]
verum tree [--duplicates] [--depth N]
```

## Prakompilasi & keterulangan cog (`verum cog`) {#cog-precompilation-reproducibility-verum-cog}

```bash
verum cog precompile [--cog-dir DIR] [-o|--out FILE] [--target TRIPLE] [--verbose]
verum cog reproduce  [SPEC] [--source-dir DIR | --source-tar TARBALL] \
                     [--reference-vbca FILE] [--registry URL] \
                     [--keep-workdir] [--verbose]
```

`verum cog precompile` mengompilasi pohon sumber cog lokal (dari
`--cog-dir` atau `Verum.toml` direktori saat ini) menjadi arsip `.vbca` di
`<cog>/target/cog-vbca/<name>-<version>-verum-<compiler>.vbca` kecuali
ditimpa dengan `--out`.

`verum cog reproduce` memverifikasi bahwa arsip `.vbca` rujukan identik
secara bita dengan hasil prakompilasi sumbernya secara lokal. Perintah ini
beroperasi dalam tiga mode: pohon sumber lokal (`--source-dir` +
`--reference-vbca`), tarball sumber lokal (`--source-tar` +
`--reference-vbca`), atau spesifikasi registri jarak jauh
(`<name>@<version> [--registry URL]`). Teruskan `--keep-workdir` untuk
mempertahankan direktori build sementara setelah perbandingan selesai.

## Ruang kerja {#workspace}

```bash
verum workspace list
verum workspace add <path>
verum workspace remove <name>
verum workspace exec -- <command> [args...]
```

## Sistem tipe arsitektural (`verum arch`) {#architectural-type-system-verum-arch}

```bash
verum arch query   --at <path> [--json]
verum arch explain <cog> [--format plain|json]
verum arch catalog [--format plain|json] [--mtac-only] [--season <n>]
verum arch check   <file.vr> [--format plain|json] [--strict]
```

Perintah-perintah ini menyediakan permukaan terstruktur yang dapat dibaca mesin bagi
agen pengodean di samping keluaran CLI yang ramah manusia (desain
audiens ganda):

| Subperintah | Apa yang ditampilkan |
|---|---|
| `query`   | "Apa yang boleh dilakukan kode pada jalur ini?" — permukaan kapabilitas terinferensi (terselesaikan secara baris, transitif), pin `@arch_module`, serta penilaian di antara keduanya. `--json` adalah kontrak mesin hanya-tambah. |
| `explain` | Informasi tipe arsitektural terstruktur untuk sebuah cog: `Shape` + pelanggaran anti-pola + saran. |
| `catalog` | Katalog anti-pola dengan kode stabil `ATS-V-AP-NNN`. 46 entri (`ATS-V-AP-001`..`ATS-V-AP-046`). Setara dengan `verum audit --arch-discharges` yang disaring ke tabel katalog. |
| `check`   | Invarian ATS-V pada satu berkas `.vr`: mengurainya, menelusuri setiap deklarasi modul, membaca `@arch_module(...)`, menjalankan katalog, dan melaporkan pelanggaran. Modul tanpa anotasi lolos secara vakum. |

Untuk inventaris aturan inferensi kernel, gunakan `verum audit --kernel-rules`.
Untuk katalognya sendiri lihat
**[Arsitektur-sebagai-Tipe → ikhtisar anti-pola](/id/docs/architecture-types/anti-patterns)**.

## Primitif Cubical / HoTT (`verum cubical`) {#cubical-hott-primitives-verum-cubical}

```bash
verum cubical primitives  [--output plain|json] [--category CAT]
verum cubical explain <name> [--output plain|json]
verum cubical rules       [--output plain|json]
verum cubical face <formula> [--output plain|json]
```

Inventaris primitif cubical / HoTT bertipe (Path / Refl /
J / Transp / Coe / Hcomp / Comp / Glue / Equiv / Univalence + 7
lainnya), registri aturan komputasi, dan validator rumus
muka. Fondasi arsitektural untuk teori tipe cubical netral-fondasi
di Verum. Lihat
**[Perkakas → Cubical](/id/docs/tooling/cubical)**.

## Impor basis pengetahuan (`verum import`) {#knowledge-base-import-verum-import}

```bash
verum import --from owl2-fs <FILE> [--output PATH]
```

Kebalikan dari `verum export`. Membaca format basis pengetahuan
eksternal dan memancarkan berkas `.vr` dengan atribut bertipe yang
sesuai. Mendukung Sintaks Gaya-Fungsional OWL 2;
bolak-balik dengan `verum export --to owl2-fs`.

Untuk impor teorema Coq / Lean4 / Mizar / Isabelle lihat
`verum foreign-import` di atas.

## Ekstraksi program (`verum extract`) {#program-extraction-verum-extract}

```bash
verum extract [INPUT] [--output DIR]
```

Menelusuri proyek untuk deklarasi yang ditandai `@extract` /
`@extract_witness` / `@extract_contract`, mengirim masing-masing ke
pipeline ekstraksi program pada `ExtractTarget` milik atribut tersebut,
serta memancarkan berkas per target di `<output>/<decl>.{vr,ml,lean,v}`.
Direktori keluaran bawaan adalah `extracted/`. Lihat
**[Verifikasi → ekstraksi program](/id/docs/verification/program-extraction)**.

## Verifikasi suku bukti {#proof-term-verification}

```bash
verum check-proof     <FILE.vproof> [--meta-mode | --meta-lift N]
verum elaborate-proof <FILE> [--output-dir DIR] [--allow-empty]
```

`check-proof` memverifikasi ulang sertifikat JSON `.vproof`
(`{ term, claimed_type, metadata }`) melalui pemeriksa native portabel
(`proof_checker`). Keluar 0 jika dan hanya jika suku memiliki tipe yang
diklaim. Pemeriksa mengimplementasikan 17 aturan pengetikan dan konversi
(`T-Var`..`T-Conv`, ditambah `T-Data`, `T-Construct`, `T-Induct`, dan
`T-Let`, yang mencakup Π, Σ, Id, induktif orde-pertama, dan definisi
lokal transparan dengan polimorfisme semesta). Teruskan `--meta-mode`
(setara dengan `--meta-lift 1`) atau `--meta-lift N` untuk memeriksa ulang
sertifikat dengan setiap `Universe(n)` digeser ke `Universe(n + N)`.

`elaborate-proof` menelusuri setiap `theorem`, `lemma`, dan `corollary`
dalam `<FILE>` dan memancarkan berkas `<theorem-name>.vproof` per deklarasi
yang dielaborasi ke `<output-dir>` (bawaan: `<source-dir>/elaborated/`).
Keluaran ini dapat dikonsumsi oleh `check-proof`. Tanpa `--allow-empty`,
eksekusi yang melewati semuanya dan menghasilkan nol sertifikat keluar
dengan kode bukan nol.

## Tembolok mode skrip (`verum cache`) {#script-mode-cache-verum-cache}

```bash
verum cache path                 # tampilkan akar tembolok
verum cache list                 # entri menurut hash
verum cache show <ENTRY>         # detail entri
verum cache gc [--max-size BYTES]  # singkirkan LRU hingga di bawah ukuran
verum cache clear                # bersihkan seluruhnya
```

Tembolok VBC mode skrip berada di `~/.verum/script-cache/`. Kuncinya
mencakup byte sumber, ringkasan isi berkas eksekusi, identitas pustaka
standar, versi kompilator, dan flag eksekusi. Pencarian tembolok juga memvalidasi
kebergantungan sumber yang tercatat. Mengubah byte kompilator membatalkan entri
meskipun versi, ukuran berkas, dan stempel waktunya tetap sama; menyalin
berkas eksekusi yang identik mempertahankan identitasnya. Berkas eksekusi harus tetap
tidak berubah saat berjalan. Jika identitas isinya tidak dapat dibaca, eksekusi
skrip melaporkan galat alih-alih menggunakan ulang kunci hanya-versi.

`gc` menyingkirkan entri yang paling jarang diakses baru-baru ini hingga di bawah anggaran; `clear`
menghapus semuanya.

## Kesehatan & diagnostik (`verum doctor`) {#health-diagnostics-verum-doctor}

```bash
verum doctor [--json] [--strict]
```

Survei pemeriksaan kesehatan atas instalasi Verum. Memverifikasi direktori
home dapat ditulisi, mensurvei tembolok skrip dan penyimpanan konten,
mengurai `verum.lock` apa pun di cwd, dan memeriksa permukaan
tata bahasa izin. `--json` memancarkan NDJSON untuk skrip;
`--strict` keluar bukan nol pada peringatan maupun kegagalan.

Untuk laporan kerusakan panic / sinyal fatal lihat keluarga perintah
[`verum diagnose`](#crash-reports) di atas.

## Inspeksi arsip VBC (`verum vbc-version`) {#vbc-archive-inspection-verum-vbc-version}

```bash
verum vbc-version <FILE.vbc> [--raw]
verum vbc-version <ARCHIVE.vbca> --dump-fn <SUBSTRING>
verum vbc-version <ARCHIVE.vbca> --string <ID>
verum vbc-version <ARCHIVE.vbca> --find-strings <TEXT>
```

Untuk modul `.vbc` tunggal, perintah bawaan membaca tajuk tetap
dan melaporkan magic, versi, offset bagian, hash, serta kompatibilitasnya
dengan toolchain ini. Gunakan `--raw` untuk satu baris bidang `key=value`.
Pemeriksaan tajuk tidak memvalidasi isi fungsi.

Untuk arsip `.vbca`, pilih satu kueri. Setiap kueri membaca modul-modul
dalam urutan arsip dan mendukung anggota terkompresi maupun tidak terkompresi.

- `--dump-fn` mencetak byte dan instruksi terdekode dari setiap fungsi
  yang namanya mengandung substring tersebut. Deklarasi tanpa bytecode
  ditandai `EMPTY BODY`.
- `--string` mencari ID string numerik di setiap modul. ID bersifat lokal
  bagi suatu modul. Saat membaca ID metode dari pembongkaran (disassembly), gunakan baris
  untuk modul yang memuat fungsi tersebut.
- `--find-strings` mencari substring peka huruf besar-kecil di setiap tabel
  string, termasuk literal dan pesan diagnostik. Laporan JSON
  memuat `is_stdlib`, `module_count`, `modules_scanned`, `string_count`,
  `match_count`, dan array `matches`. Setiap kecocokan memiliki `module`, `id`, dan
  `text`. Pencarian yang berhasil tanpa kecocokan mengembalikan array kosong
  pada `matches`.
  Bidang `archive_blake3` mengidentifikasi byte persis dari seluruh arsip, termasuk kompresi apa pun. Bandingkan dengan `archive=` pada tanda terima pemanggangan kompilator.

Kueri string memvalidasi seluruh bytecode. `--dump-fn` memeriksa hash
anggota dan mendekode hanya isi fungsi yang cocok. Pemeriksaan yang gagal membuat
perintah keluar dengan galat. Periksa status keluar sebelum menggunakan baris mana pun
yang sudah tercetak. Laporan JSON ditulis hanya setelah pemindaian
selesai.

## Git hooks (`verum hooks`) {#git-hooks-verum-hooks}

```bash
verum hooks install   [--force]
verum hooks uninstall
verum hooks status
```

Mengelola git hooks untuk proyek saat ini. Subperintah `install`
menghubungkan
`verum lint --since HEAD --severity error` + `verum fmt --check`
ke `.git/hooks/pre-commit`. Setiap hook yang dihasilkan membawa
penanda tajuk sehingga `uninstall` hanya menyentuh berkas yang kami tulis, dan
`status` melaporkan apakah hook terpasang dan apakah itu milik
kami.

## Pelengkapan shell (`verum completions`) {#shell-completions-verum-completions}

```bash
verum completions <bash|elvish|fish|powershell|zsh> > <DEST>
```

Memancarkan skrip pelengkapan shell untuk shell yang disebutkan. Letakkan ke
jalur pelengkapan shell (mis. `~/.zsh/completions/_verum`)
untuk mengaktifkan pelengkapan tab bagi setiap subperintah dan flag `verum`.

## Layanan {#services}

```bash
verum lsp --transport stdio|socket|pipe [--port N]
verum dap --transport stdio|socket [--port N]
verum serve --agent
```

`verum serve --agent` melayani Agent Protocol berorientasi mesin melalui stdio
menggunakan JSON-RPC dengan pembingkaian `Content-Length` (`stdout` memancarkan bingkai protokol
saja).

## Konfigurasi {#configuration}

```bash
verum config show [--json] [-Z key=val] [--tier interpret|aot]
verum config validate [-Z key=val]    # periksa salah ketik verum.toml

verum export --to typed-ir source.vr [-o PATH]
verum export --to owl2-fs [-o PATH] [--with-provenance]
verum export-proofs --to typed-ir source.vr [-o PATH]  # alias

verum clean [--all]
verum version [--verbose]
```

`config show` menyelesaikan `verum.toml` + penimpaan CLI dan mencetak
konfigurasi efektif — sumber kebenaran untuk "apa yang sebenarnya
dikompilasi". Lihat **[Referensi → verum.toml](/id/docs/reference/verum-toml)**
untuk skema manifes.

`typed-ir` mengekspor AST bertipe berversi untuk satu berkas sumber. `owl2-fs`
mengekspor ontologi proyek; file penyerta asal-usul opsionalnya mencatat
atribusi alih-alih sertifikasi teorema.

Format bukti asing `lean`, `coq`, `dedukti`, `agda`, dan `metamath`
dikenali namun ditolak sebelum membuat atau mengganti berkas: pengekspornya
tidak mempertahankan pernyataan sumber dan bukti yang persis sama. `export-proofs` memiliki
pembatasan yang sama. Lihat
**[Verifikasi → ekspor bukti](/id/docs/verification/proof-export)** untuk jalur
sertifikasi native yang terpisah.

## Flag kompilasi global dan bersama {#global-and-shared-compilation-flags}

```
--verbose / -v          # keluaran rinci (global)
--quiet / -q            # tekan keluaran non-esensial (global)
--color auto|always|never
--tier interpret|aot|check  # timpa tingkat eksekusi
--cbgr managed|checked|mixed|unsafe
-Z <key=value>          # penimpaan manifes / fitur bahasa
-D <lint>               # tolak lint (`verum build`)
-W <lint>               # peringatkan lint (`verum build`)
-A <lint>               # izinkan lint (`verum build`)
-F <lint>               # larang lint (`verum build`)
```

`--tier`, `--cbgr`, dan `-Z` diterima oleh subperintah kompilasi dan konfigurasi
(`build`, `run`, `test`, `bench`, `check`, `fmt`, `lint`, `doc`,
`repl`, `lsp`, `dap`, `config show`, `config validate`). `-D`, `-W`, `-A`,
dan `-F` mengendalikan tingkat lint pada `verum build`.

## Variabel lingkungan {#environment-variables}

```
VERUM_HOME=~/.verum               # akar toolchain
VERUM_LOG=debug                   # tingkat log
VERUM_REGISTRY_TOKEN=...          # token bearer untuk penerbitan paket
```

Statistik perutean SMT diaktifkan melalui `verum build --smt-stats` atau
`[verify].enable_telemetry` / `[verify].persist_stats` di `verum.toml`
(disimpan ke `.verum/state/smt-stats.json`), bukan melalui variabel
lingkungan.

`verum package publish` membaca `VERUM_REGISTRY_TOKEN` sebelum berkas
kredensialnya. Lihat [Paket cog](/id/docs/tooling/cog-packages#publishing) untuk persyaratan
autentikasi dan penerbitan.

## Berkas konfigurasi {#configuration-files}

- **`verum.toml`** — manifes proyek (lihat [verum.toml](/id/docs/reference/verum-toml)).
- **`target/.verum-cache/core/`** — tembolok stdlib core prakompilasi.
- **`target/.verum-check-cache/v1.bin`** — tembolok pemeriksaan tipe inkremental.
- **`target/aot-object-cache/`** — tembolok berkas objek AOT.
- **`target/.verum_cache/closure-hashes/`** — tembolok verifikasi closure-hash.
- **`.verum/verify-cache`** — tembolok verifikasi SMT persisten.

## Lihat juga {#see-also}

- **[Sistem build](/id/docs/tooling/build-system)** — bagaimana pemanggilan
  memasok pipeline.
- **[Paket cog](/id/docs/tooling/cog-packages)** — alur `verum package`.
- **[Referensi → Perintah CLI](/id/docs/reference/cli-commands)** — referensi lengkap
  per perintah beserta semua flag.
