---
sidebar_position: 3
title: Perutean SMT
description: "Dokumentasi Verum: Perutean SMT."
locale: "id"
canonicalId: "verification/smt-routing"
canonicalSha256: "0bf38a8e3dedd8c4"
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

## Mulai cepat {#quick-start}

Buktikan perhitungan titik tengah yang aman dari luapan (`bounded_mid`) di bawah `@verify(formal)`
menggunakan aritmetika bilangan bulat linear yang dirutekan secara otomatis ke backend SMT:

```verum
@verify(formal)
fn bounded_mid(lo: Int, hi: Int { self >= lo }) -> Int
    where ensures result >= lo,
          ensures result <= hi
{
    lo + (hi - lo) / 2
}

fn main() {
    assert_eq(bounded_mid(10, 20), 15);
    assert_eq(bounded_mid(5, 5), 5);
    print(f"smt-routing ok: mid={bounded_mid(10, 20)}");
}
```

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

Menjalankan `thorough` dan selain itu memeriksa ulang kewajiban yang dihasilkan
dengan teknik ortogonal (`solve_cross_validate`). Ketidaksepakatan menjadi
galat build keras. Term bukti asli tertutup diperiksa melalui `verum check-proof`
(`.vproof` / `verum-native/1`). Perhatikan bahwa `verum export` mendukung
`typed-ir` dan `owl2-fs` serta menolak format asisten pembuktian eksternal
(Lean, Coq, Agda, Dedukti, Metamath) dengan kode keluar `106` sebelum menulis
keluaran apa pun — lihat [Ekspor bukti](./proof-export.md). Pengali batas waktu: 3×.

### `@verify(synthesize)` — sintesis {#verify-synthesize-synthesis}

Memperlakukan kewajiban sebagai *masalah sintesis* — diberikan sebuah
spesifikasi, pemverifikasi harus menghasilkan sebuah term yang
memenuhinya alih-alih memeriksa term yang disediakan. Perute
mengirimkan ke backend yang profil kapabilitasnya mencakup
permukaan sintesis. Kewajiban harus membawa spesifikasi target sintesis
`SyGuSProblem` eksplisit; permintaan sintesis tanpa tanda tangan
fungsi target ditolak dengan galat yang jelas alih-alih
secara diam-diam dirutekan melalui pemenuhan (*satisfiability*). Digunakan untuk
pembuatan invarian, pengisian lubang, dan pencarian taktik.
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

Periksa keputusan perutean agregat dan statistik per teori dengan
`verum smt-stats` (atau `verum smt-stats --json`):

```text
  Strategy dispatch
    Single-engine routing:     3783  ( 98.8%)
    Parallel (thorough):         47  (  1.2%)
    Cross-validated:              0  (  0.0%)

  Per-theory breakdown
    LIA        3281 goals,  100.0% solved,    12.00 ms avg
    String      502 goals,   98.4% solved,    34.00 ms avg
```

## Cadangan (Fallback) {#fallback}

Verum memperlakukan backend sekunder bukan sebagai "pilihan kedua" melainkan sebagai
**portofolio prosedur keputusan komplementer**. Backend yang berbeda
memiliki kekuatan yang saling lepas: ketika satu mengembalikan `unknown` pada
sebuah kewajiban, backend lain sering kali memutuskannya, demikian pula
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

- `Unsat` dari backend mana pun → sasaran valid; catatan bukti
  mencatat profil backend mana yang memutuskannya.
- `Sat` → contoh penyangkal, ditolak.
- Semua `Unknown` → `SmtTimeout`, berlanjut ke taktik berikutnya
  atau dilaporkan sebagai belum terbukti.

Telemetri dan metadata amplop mempertahankan tag backend pemutus sehingga
auditor mengetahui prosedur keputusan mana yang menyelesaikan suatu kewajiban.

### Pemicu cadangan {#fallback-triggers}

```
primary Unknown    →  complementary backend (same obligation, new context)
complementary Tmo  →  primary (symmetric — less common in practice)
```

Dapat dikonfigurasi melalui `verum.toml` (`[verify.modules."..."]` diurai dalam skema manifes sebagai kunci penimpaan per modul yang berorientasi masa depan):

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

- bersifat per-proyek (`.verum/verify-cache`, dapat dikonfigurasi melalui `[verify].cache_dir`);
- bertahan melewati pembaruan backend jika SMT-LIB kewajiban tersebut
  identik;
- diinvalidasi ketika versi backend berubah dengan cara yang
  dapat mengubah semantik (teori yang ditambal, prosedur keputusan
  baru).

Periksa statistik perutean atau hapus putusan yang ditembolokkan:

```bash
$ verum smt-stats              # cetak statistik perutean teragregasi
$ verum smt-stats --reset      # hapus telemetri .verum/state/smt-stats.json
$ rm -rf .verum/verify-cache   # hapus tembolok putusan SMT untuk memaksa verifikasi ulang
```

## Telemetri {#telemetry}

Aktifkan statistik perutean persisten dengan `verum build --smt-stats` atau
`[verify].enable_telemetry = true` / `[verify].persist_stats = true` di
`verum.toml`. Jumlah dan pewaktuan teragregasi ditulis ke
`.verum/state/smt-stats.json` (atau `$VERUM_STATE_DIR/smt-stats.json`) dan
diperiksa melalui `verum smt-stats [--json] [--reset]`.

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
tidak memasukkan hasil pemecah ke dalam kernel bukti minimal. Amplop
`SmtCertificate` membawa byte jejak pemecah opak, tag backend, tag aturan,
dan hash kewajiban. Di dalam `verum_kernel`, `replay_smt_cert` memvalidasi
bidang-bidang amplop tersebut (versi skema, backend yang dikenali, jejak
tidak kosong, tag aturan, dan hash kewajiban) lalu tanpa syarat
mengembalikan `Err(KernelError.UnsupportedSmtCertificate)` — jejak pemecah
SMT **tidak** direkonstruksi secara independen maupun dipercaya oleh kernel
bukti.

Akibatnya, kewajiban yang diselesaikan oleh SMT tetap menyisakan kepercayaan
pada backend pemecah yang dirutekan dan lapisan terjemahan
`verum_smt::translate` (validasi silang di bawah `@verify(reliable)` /
`@verify(certified)` memitigasi cacat pemecah tunggal dengan mewajibkan
kesepakatan independen, alih-alih memutar ulang langkah pemecah di dalam
kernel). Penerimaan kernel independen berlaku bagi term bukti asli tertutup
(`.vproof` / `verum-native/1`) yang diperiksa oleh `verum check-proof` dan
`verum_proof`. Lihat
**[Arsitektur → kernel tepercaya](/id/docs/architecture/trusted-kernel)**
untuk perhitungan batas kepercayaan selengkapnya.

## Permukaan keputusan `SolverChoice` {#the-solverchoice-decision-surface}

Secara internal, `verum_smt::capability_router::SolverChoice` mengklasifikasikan
setiap hasil pengiriman ke dalam empat kategori perutean:

| Kategori | Kapan perute memilihnya |
|---|---|
| Backend primer tunggal (`confidence`, `reason`) | Kewajiban cocok dengan profil yang ditangani secara efisien oleh backend primer (LIA, vektor bit, larik, MaxSMT, interpolasi). |
| Backend komplementer tunggal (`confidence`, `reason`) | String, sekuens, pencarian model hingga, sintesis, penalaran abduktif, atau non-linear-dengan-kuantor di mana backend komplementer lebih diutamakan. |
| `Portfolio { timeout_ms, tie_breaker }` | Kedua backend berjalan paralel dan jawaban definitif pertama menang; `tie_breaker` (`TieBreaker`) mengurutkan hasil yang kembali bersamaan. |
| `CrossValidate { strictness, timeout_ms }` | `@verify(reliable)` dan `@verify(certified)` — kedua backend harus sepakat secara independen sesuai `CrossValidationStrictness` (`ResultOnly`, `WithModel`, atau `WithProof`). |

Bidang `confidence` (`[0.0, 1.0]`) dan `reason` dicatat pada struct internal
`SolverChoice` untuk diagnostik perutean dan pencatatan log. Pada CLI,
hitungan perutean agregat (mesin tunggal, portofolio paralel, tervalidasi
silang) serta statistik per teori diperiksa dengan `verum smt-stats` dan
`verum smt-stats --json` (serta dibersihkan dengan `verum smt-stats --reset`).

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
  — batas kepercayaan yang memisahkan pemeriksaan term bukti asli dari validasi
  amplop SMT (`Err(KernelError.UnsupportedSmtCertificate)`).
