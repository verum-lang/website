---
sidebar_position: 3
title: Perutean SMT
description: "Dokumentasi Verum: Perutean SMT."
locale: "id"
canonicalId: "verification/smt-routing"
canonicalSha256: "287184286f30d7a5"
slug: "/id/docs/verification/smt-routing"
---

# Perutean SMT {#smt-routing}

Lapisan verifikasi Verum mengirimkan setiap kewajiban melalui
**perute kapabilitas** (*capability router*) yang mengklasifikasikan kewajiban
berdasarkan teori dan memilih backend yang sesuai. Halaman ini
mendokumentasikan kebijakan perutean tersebut.

:::note{title="Detail implementasi vs kontrak bahasa"}
Bahasa itu sendiri **tidak membuat komitmen terhadap backend
verifikasi tertentu**. Rilis saat ini membundel beberapa
backend SMT di belakang perute karena kombinasi tersebut mencakup
teori yang dibutuhkan oleh lapisan verifikasi Verum. Di mana pun
profil backend tertentu disebutkan di bawah ini, perlakukan sebagai catatan
mengenai implementasi saat ini — kontrak perute inilah yang
menjadi penopang utama. Revisi di masa mendatang dapat mengganti
solver yang mendasarinya sepenuhnya dengan pemverifikasi asli Verum;
kontrak di atas halaman ini tidak berubah.
:::

## Mengapa lebih dari satu backend {#why-more-than-one-backend}

Tidak ada satu prosedur keputusan pun yang unggul di setiap teori.
Secara empiris, teori-teori mengelompok ke dalam profil kapabilitas, dan
perute mengklasifikasikan kewajiban ke dalam salah satu profil berikut sebelum
mengirimkannya:

| Teori                                     | Profil kapabilitas |
|-------------------------------------------|--------------------|
| Aritmetika bilangan bulat linear (LIA)    | `arith-core` |
| Vektor bit (*Bitvectors*)                 | `bv` |
| Larik (*Arrays*)                          | `array` |
| Kuantor (umum, bergaya MBQI)              | `quantifier-mbqi` |
| String                                    | `strings` |
| Aritmetika bilangan riil non-linear       | `nlra` |
| Pencarian model hingga (*Finite model finding*) | `fmf` |
| Sintesis (SyGuS)                          | `synthesis` |
| Penalaran abduktif                        | `abduction` |
| Optimasi (MaxSMT)                         | `optimisation` |
| Interpolasi                               | `interpolation` |

**Perute kapabilitas** Verum mengklasifikasikan setiap kewajiban berdasarkan
teori yang digunakannya dan mengirimkan ke backend yang profilnya
mencakup teori tersebut.

## Cara meminta perutean {#how-you-request-routing}

Anda tidak memilih backend secara langsung. Perute kapabilitas
memilih backend berdasarkan campuran teori kewajiban; Anda
memilih *strateginya* (seberapa besar upaya yang dikeluarkan). Strategi
yang menyentuh lapisan SMT:

### `@verify(formal)` — backend tunggal melalui perute (bawaan) {#verify-formal-single-backend-via-the-router-default}

Perute memeriksa setiap kewajiban. Kewajiban yang mencampur
teori klasik (LIA + vektor bit + larik) mengambil jalur
`arith-core`; kewajiban yang melibatkan string, aritmetika
non-linear, atau pencarian model hingga mengambil jalur
`strings`/`nlra`/`fmf`. Kewajiban campuran menuju profil mana pun yang
mencakup semua teori yang terlibat.

### `@verify(fast)` — backend tunggal, batas waktu ketat {#verify-fast-single-backend-tight-timeout}

Keputusan perute yang sama, tetapi backend mendapat 30 % dari batas
waktu dasar dan teknik mahal (portofolio, ekstraksi bukti)
dilewati. Kewajiban yang tidak terselesaikan dengan cepat kembali
sebagai `unknown` dan jatuh ke pemeriksaan runtime.

### `@verify(thorough)` / `@verify(reliable)` — portofolio {#verify-thorough-verify-reliable-portfolio}

Setiap kewajiban dikirim ke **beberapa backend** ditambah
pencarian bukti berbasis taktik, semuanya secara paralel. `unsat` pertama
menang:

- Keduanya `unsat`: diterima.
- Keduanya `sat` dengan contoh penyangkal yang cocok: ditolak beserta
  contoh penyangkalnya.
- `unsat` dari satu backend, `sat` dari backend lain: **ketidaksepakatan backend**
  — sasaran ditandai dan memerlukan peninjauan manual (sangat jarang).
- Batas waktu habis: ditangani sesuai kebijakan `[verify]`.

Pengali batas waktu: 2× dasar. Direkomendasikan untuk kode
kritis-keselamatan (*safety-critical*).

### `@verify(certified)` — portofolio plus validasi silang ortogonal {#verify-certified-portfolio-plus-orthogonal-cross-validation}

Menjalankan `thorough` dan selain itu memeriksa ulang bukti yang dihasilkan
dengan teknik ortogonal. Ketidaksepakatan menjadi galat build
keras. Term bukti yang dihasilkan disematkan ke dalam arsip VBC
sebagai sertifikat yang dapat diekspor (Coq / Lean / Dedukti / Metamath).
Pengali batas waktu: 3×.

### `@verify(synthesize)` — sintesis {#verify-synthesize-synthesis}

Memperlakukan kewajiban sebagai *masalah sintesis* — diberikan sebuah
spesifikasi, pemverifikasi harus menghasilkan sebuah term yang
memenuhinya alih-alih memeriksa term yang disediakan. Perute
mengirimkan ke backend yang profil kapabilitasnya mencakup
permukaan sintesis. Kewajiban harus membawa setidaknya satu
deklarasi `synth-fun` (melalui `@synth_fun` atau konstruksi
`SyGuSProblem` eksplisit); permintaan sintesis tanpa tanda tangan
fungsi target ditolak dengan galat yang jelas alih-alih
secara diam-diam dirutekan melalui pemenuhan (*satisfiability*). Digunakan untuk
pembuatan invarian, pengisian lubang, dan penulisan taktik.
Pengali batas waktu: 5×.

## Klasifikasi {#classification}

Perute kapabilitas mengklasifikasikan setiap kewajiban dengan menelusuri
AST-nya:

1. Telusuri AST kewajiban.
2. Tandai setiap simpul dengan teorinya:
   - aritmetika (LIA / NIA)
   - vektor bit
   - larik
   - string
   - sekuens
   - tipe data
   - kuantor
3. Hitung gabungan teori (*theory union*).
4. Cari `(theory-set, preference) → backend profile` dalam
   tabel kapabilitas.

Statistik mengenai keputusan perutean akhir dipancarkan saat
`--report smt`:

```
profile                obligations   avg-ms   p95-ms   cache-hit
arith-core                   3,281      12       48     88.2%
strings + nlra                  502     34      120     76.1%
portfolio                        47     56      210     50.0%
```

## Cadangan (Fallback) {#fallback}

Verum memperlakukan backend sekunder bukan sebagai "pilihan kedua" melainkan sebagai
**portofolio prosedur keputusan komplementer**. Backend yang berbeda
memiliki kekuatan yang saling lepas: ketika satu mengembalikan `unknown` pada
sebuah kewajiban, backend lain memiliki peluang besar untuk memutuskannya
(diukur di seluruh rangkaian verifikasi stdlib), demikian pula
sebaliknya. Cadangan ini otomatis dan transparan — pengguna tidak pernah
memilih backend secara manual.

### Dua tingkat perutean {#two-levels-of-routing}

**Tingkat 1 — perute kapabilitas tingkat atas.** Memeriksa
campuran teori kewajiban dan memilih profil backend yang *diutamakan*
di awal. Inilah yang digunakan `@verify(formal)`: satu
backend per kewajiban, diputuskan oleh klasifikasi teori (lihat
tabel di atas).

**Tingkat 2 — cadangan penyelesaian jalur bukti.** Aktif di dalam
jalur pipa pembuktian teorema (`proof by auto`, `proof by smt`,
pengiriman SMT tingkat taktik). Jalur pipa mengirimkan sasaran ke
backend primer terlebih dahulu. Pada `Unknown`, cadangan
mengirim ulang *kewajiban yang sama* ke backend komplementer
dengan prosedur keputusan yang berbeda. Hasil:

- `Unsat` dari backend mana pun → sasaran valid; term bukti
  mencatat backend mana yang memutuskannya.
- `Sat` → contoh penyangkal, ditolak.
- Semua `Unknown` → `SmtTimeout`, berlanjut ke taktik berikutnya
  atau dilaporkan sebagai belum terbukti.

Konsumen sertifikat (`verum audit --framework-axioms`,
pemutaran ulang LCF, ekspor Coq/Lean) melihat tag backend pada setiap
term `SmtProof` sehingga mereka mengetahui kesahihan prosedur keputusan mana
yang mereka andalkan.

### Pemicu cadangan {#fallback-triggers}

```
primary Unknown    →  complementary backend (same obligation, new context)
complementary Tmo  →  primary (symmetric — less common in practice)
```

Dapat dikonfigurasi melalui `verum.toml`:

```toml
[verify]
default_strategy  = "formal"
solver_timeout_ms = 5000

[verify.modules."crypto.signing"]
strategy          = "certified"
solver_timeout_ms = 60000
```

## Penembolokan (Caching) {#caching}

Setiap kewajiban memiliki sidik jari SMT-LIB. Hasil bukti
(mengabaikan provenans) ditembolokkan lintas build. Tembolok tersebut:

- bersifat per-proyek (`target/smt-cache/`);
- bertahan melewati pembaruan backend jika SMT-LIB kewajiban tersebut
  identik;
- diinvalidasi ketika versi backend berubah dengan cara yang
  dapat mengubah semantik (teori yang ditambal, prosedur keputusan
  baru).

Periksa:

```bash
$ verum smt-stats
$ verum smt-stats --reset      # paksa verifikasi ulang penuh
```

## Telemetri {#telemetry}

Ketika `VERUM_SMT_TELEMETRY=1` disetel, kompiler mencatat setiap
keputusan perutean ke `.verum/telemetry/routing.jsonl`:

```json
{"obligation": "binary_search/invariant#3", "theories": ["lia"], "routed": "arith-core", "ms": 8}
{"obligation": "parse/postcond#1", "theories": ["lia","string"], "routed": "strings", "ms": 72}
```

Digunakan oleh tim Verum untuk menyetel perute; dianonimkan ketika
dikirimkan sebagai umpan balik.

## Menulis kewajiban yang ramah terhadap solver {#writing-solver-friendly-obligations}

- **Hindari kuantor tak terbatas** sebisa mungkin.
  `forall i: Int. P(i)` adalah pilihan terakhir;
  `forall i in 0..n. P(i)` biasanya sudah cukup.
- **Jaga non-linearitas tetap lokal**. `a * b * c` tidak masalah;
  `(a * b * c) / (d * e * f)` mengundang kelambatan.
- **Utamakan predikat bernama** (melalui refleksi) daripada formula
  sebaris (*inlined*) — pemverifikasi dapat menggunakan kembali fragmen bukti.

## Keterbatasan {#limitations}

- Pembaruan backend diuji terhadap seluruh rangkaian kesesuaian
  VCS, tetapi perilaku backend tidak dapat direproduksi secara bit-per-bit
  lintas versi.
- Perute disetel terhadap himpunan tolok ukur; beban kerja yang tidak biasa
  mungkin mengalami perutean suboptimal. Tingkatkan strateginya
  (`@verify(thorough)`) alih-alih memaksakan backend — perute
  selalu memilih dengan tepat jika diberi cukup waktu.

## Perute, kernel, dan TCB {#the-router-the-kernel-and-the-tcb}

Perute kapabilitas memilih backend *mana* yang akan dikirimi; ia
tidak memutuskan *apakah* hasilnya dapat dipercaya. Setiap keberhasilan SMT
menghasilkan `SmtCertificate` — jejak bukti netral-backend
yang dinormalisasi oleh lapisan ekstraksi bukti. Fungsi kernel
`replay_smt_cert` merekonstruksi saksi `CoreTerm` dari
sertifikat tersebut, dan rekonstruksi itu berjalan di dalam kernel
tepercaya.

Inilah sebabnya setiap backend yang menjadi tujuan pengiriman perute berada
**di luar** basis komputasi tepercaya Verum. Bug pada backend yang
dirutekan yang menghasilkan `unsat` palsu akan gagal pada pemutaran ulang
kernel; ia tidak dapat menerima teorema palsu. Lihat
**[Arsitektur → kernel tepercaya](/id/docs/architecture/trusted-kernel)**
untuk jaminan struktural selengkapnya.

## Permukaan keputusan `SolverChoice` {#the-solverchoice-decision-surface}

Putusan perute adalah nilai `SolverChoice` bertipe. Variannya
mencakup setiap hasil pengiriman:

| Varian | Kapan perute memilihnya |
|--------|-------------------------|
| `Primary { confidence, reason }` | kewajiban cocok dengan profil yang ditangani secara efisien oleh satu backend primer (mis. LIA, vektor bit, larik, MaxSMT, interpolasi) |
| `Complementary { confidence, reason }` | string, FMF, sintesis, penalaran abduktif, non-linear-dengan-kuantor — profil di mana backend komplementer lebih diutamakan |
| `Portfolio { timeout_ms, tie_breaker }` | kedua backend diluncurkan secara paralel, `unsat` pertama menang; `tie_breaker` mengurutkan hasil yang kembali bersamaan |
| `CrossValidate { strictness, ... }` | `@verify(reliable)` dan `@verify(certified)` — kedua backend harus sepakat secara independen, `strictness` mengontrol tingkat ketatnya |

Bidang `confidence` adalah skalar `[0.0, 1.0]` yang ditampilkan di
`verum smt-stats --explain` sehingga pengguna dapat melihat alasan perute
mengambil keputusan tersebut. `reason` adalah penjelasan berbentuk bebas yang
dapat dibaca manusia yang dikirimkan ke dalam kronik audit.

`TieBreaker` dan `CrossValidationStrictness` disebutkan dalam
keluaran `--explain`; gerbang audit
`verum smt-stats --routing-protocol` menyebutkan jumlah pengiriman
per varian `SolverChoice`.

## Backend khusus di luar kumpulan serbaguna {#specialised-backends-beyond-the-general-purpose-pool}

Tiga backend tambahan didaftarkan:

| Backend | Tujuan |
|---------|--------|
| `dependent_backend` | kewajiban Π/Σ yang tidak dapat diselesaikan langsung oleh lapisan SMT umum |
| `exhaustiveness_backend` | bukti kelengkapan (*exhaustiveness*) pencocokan pola |
| `refinement_backend` | pemeriksaan subsumpsi tipe penyempurnaan |

Perute mengklasifikasikan setiap kewajiban ke dalam backend *tersempit*
yang dapat memutuskannya; backend serbaguna yang lebih luas menjadi
cadangan ketika backend khusus menolak. Hal ini menjaga jalur khusus yang cepat
tetap cepat dan jalur umum yang lambat hanya digunakan saat diperlukan.

## Pengirim khusus domain {#domain-specific-dispatchers}

Di luar backend serbaguna, Verum menyertakan *pengirim* (*dispatchers*)
terfokus — satu per konsep bahasa Verum yang memiliki prosedur keputusan
tingkat verifikasi. Setiap pengirim menggunakan kembali infrastruktur
perute kapabilitas yang ada (tanpa permukaan FFI baru) dan menghasilkan
hasil terstruktur yang dipetakan oleh pemverifikasi ke tingkat diagnostik.

| Pengirim | Tujuan |
|---|---|
| `count_o_dispatch` | OWL 2 `count_o_unbounded` → Pencarian Model Hingga (*Finite Model Finding*) ketika tipe penyempurnaan di sekitarnya membawa batas kardinalitas. Lihat [OWL 2 §5](./owl2.md#5-the-counto-quantifier-of-quantity). |
| `count_o_recognizer` | Pra-fase penelusur AST yang dipanggil dari `RefinementVerifier::verify_refinement`. Mendeteksi bentuk konjungtif `count_o_unbounded` kanonis, membangun `CountOQuery`, dan merutekan melalui pengirim di atas — menjadikan kerangka kerja yang diperluas ini penopang beban nyata, bukan sekadar berdiri sendiri. |

Contoh `count_o_dispatch` mengilustrasikan polanya:

1. Pemeriksaan penyempurnaan di sisi Verum menemukan
   `count_o_unbounded(None, P)` dalam konteks seperti
   `{x : Int | x ≤ K ∧ x = count_o(_, P)}`.
2. Pengirim membangun `CountOQuery` (badan predikat dalam
   SMT-LIB, nama sort individu, batas kardinalitas).
3. Bendera perute kapabilitas menandakan "pencarian model hingga
   diperlukan", merutekan kueri ke backend yang profilnya
   mencakup FMF.
4. Pengirim memancarkan `FmfQuery` atas sort tak terinterpretasi
   dengan kardinalitas ≤ K, memanggil backend FMF, dan
   mengekstrak hitungannya dari model yang ditemukan.
5. `CountOResult` 4-varian (`Decided` / `BoundExceeded` /
   `Unsupported` / `Timeout`) dipetakan ke naikkan-ke-galat /
   cadangan-senyap / gagal-lunak (*fail-soft*) sesuai tingkat diagnostik.

Dalam mode *stub* (backend FMF tidak ditautkan), pengirim
mengembalikan `Unsupported` dan cadangan V1 `Maybe.None` milik pemanggil
berjalan — menjaga jalur build tetap terbuka tanpa
bergantung keras pada solver eksternal tertentu.

## Lihat juga {#see-also}

- **[Verifikasi bertahap](/id/docs/verification/gradual-verification)**
  — permukaan 13-strategi dan arsitektur pengiriman dua lapis.
- **[Refleksi penyempurnaan](/id/docs/verification/refinement-reflection)**
  — cara predikat yang direfleksikan memperluas kosakata pemverifikasi
  tanpa memperbesar TCB.
- **[Aksioma kerangka kerja](/id/docs/verification/framework-axioms)** —
  postulat eksplisit (Lurie HTT, Connes, Petz, ...) untuk hasil yang
  tidak dapat diselesaikan oleh backend SMT mana pun.
- **[Arsitektur → integrasi SMT](/id/docs/architecture/smt-integration)**
  — penanganan internal kewajiban oleh kompiler.
- **[Arsitektur → kernel tepercaya](/id/docs/architecture/trusted-kernel)**
  — cara pemutaran ulang `SmtCertificate` menjaga setiap backend SMT berada di luar
  TCB.
