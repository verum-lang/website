---
sidebar_position: 1
title: "Verifikasi Bertahap"
description: "Dokumentasi Verum: Verifikasi Bertahap."
locale: "id"
canonicalId: "verification/gradual-verification"
canonicalSha256: "8dbc1463e5fae95b"
slug: "/id/docs/verification/gradual-verification"
---

# Verifikasi Bertahap {#gradual-verification}

> Satu program menjangkau seluruh spektrum verifikasi — pemeriksaan runtime
> untuk prototipe, analisis statis untuk kode biasa, bukti formal
> untuk invarian kritis, dan bukti tersertifikasi yang tervalidasi silang untuk
> kernel.

Verifikasi di Verum bersifat **semantik, bukan spesifik-backend**. Anda memilih
seberapa banyak yang ingin dibuktikan (*maksud*); kompiler memilih
tekniknya (*implementasi*). Hal ini memungkinkan pemecah (*solver*) internal
berkembang tanpa mengubah kode pengguna, dan memungkinkan satu proyek memadukan
strategi berkas demi berkas.

## Mulai cepat {#quick-start}

Padukan `@verify(static)` untuk fungsi pembantu biasa dengan `@verify(formal)` ketika
sebuah fungsi harus membuktikan pascakondisi (`ensures result >= 0`) melalui SMT:

```verum
@verify(static)
fn double_fast(n: Int) -> Int {
    n * 2
}

@verify(formal)
fn clamped_step(x: Int) -> Int
    where ensures result >= 0
{
    if x < 0 { 0 } else { x }
}

fn main() {
    assert_eq(double_fast(21), 42);
    assert_eq(clamped_step(-5), 0);
    assert_eq(clamped_step(11), 11);
    print(f"gradual ok: {clamped_step(11)}");
}
```

## Memilih strategi awal {#choosing-a-starting-strategy}

Sebagian besar proyek menaiki empat anak tangga berikut seiring matangnya kode:

| Tahap | Atribut | Yang Anda dapatkan | Penggunaan umum |
|---|---|---|---|
| 1. Prototipe | `@verify(runtime)` | Pemeriksaan asersi dinamis, tanpa overhead kompilasi SMT | Skrip eksplorasi dan cabang eksperimen |
| 2. Kode sehari-hari | `@verify(static)` | Pemeriksaan tipe, analisis CBGR, dan pemeriksaan struktural cepat | Bawaan untuk logika aplikasi |
| 3. Invarian inti | `@verify(formal)` | Pembuktian SMT terperute kapabilitas atas `requires`/`ensures` dan penyempurnaan (*refinement*) | Invarian domain, pengurai (*parser*), mesin keadaan |
| 4. Jaminan kritis | `@verify(thorough)` / `reliable` / `certified` | Perlombaan solver portofolio, kesepakatan lintas-solver, dan sertifikat yang diperiksa ulang oleh kernel | Primitif kripto, pengalokasi, kernel keselamatan |

## Arsitektur dua lapis {#two-layer-architecture}

Maksud verifikasi di Verum melewati **dua lapisan berbeda**.
Memahami keduanya adalah pembeda antara menulis anotasi yang
kebetulan terkompilasi dengan menulis anotasi yang mengarahkan kewajiban
ke tempat yang Anda inginkan.

### Lapisan 1 — gradien waktu kompilasi (`VerificationLevel`) {#layer-1-compile-time-gradient-verificationlevel}

Ini adalah sakelar kasar tiga arah `Runtime | Static | Proof` yang
mengarahkan keputusan *pipeline*: apakah lapisan SMT dipanggil,
apakah pemeriksaan asersi runtime dipancarkan, dan apakah sertifikat
bukti dihasilkan. Didefinisikan di `verum_verification::level`.

### Lapisan 2 — strategi operasional (`VerifyStrategy`) {#layer-2-operational-strategy-verifystrategy}

Ini adalah enum tiga-belas-strategi per kewajiban
`Runtime | Static | Fast | ComplexityTyped | Formal | Proof | Thorough | Reliable | Certified | CoherentStatic | CoherentRuntime | Coherent | Synthesize`
yang mengarahkan keputusan *solver dan verifikasi*: backend mana yang dipakai,
seberapa agresif batas waktunya (*timeout*), apakah menjalankan perlombaan
portofolio, apakah mewajibkan validasi silang, apakah menegakkan koherensi
operasional, atau apakah memperlakukan tujuan sebagai sintesis. Didefinisikan di
`verum_smt::verify_strategy`; pembantu pengalih sadar-strategi berada di
`verum_smt::backend_switcher::SmtBackendSwitcher::solve_with_strategy`.

Setiap atribut `@verify(strategy)` yang Anda tulis diproyeksikan ke
*kedua* lapisan — gradien kasar mengendalikan pipeline, sedangkan strategi halus
mengendalikan solver.

## Tiga belas strategi {#the-thirteen-strategies}

Produksi tata bahasa `verify_strategy` (lihat
[Referensi tata bahasa — Fungsi](../reference/grammar-ebnf.md#2-5-functions))
menerima tiga belas kata kunci kanonis, mencakup sembilan strategi inti, tiga
strategi *koherensi*, dan satu strategi *bertipe kompleksitas* (*complexity-typed*). Masing-masing memiliki
perilaku operasional yang **berbeda** (tanpa penyusutan alias `proof` ke dalam
`formal` atau `reliable` ke dalam `thorough`):

| Strategi            | Ordinal-ν      | Gradien  | Apa yang dilakukan | Kapan digunakan |
|---------------------|:--------------:|----------|--------------------|-----------------|
| `runtime`           | 0              | Runtime  | pemeriksaan asersi runtime saja; tanpa SMT | pembuatan prototipe, build pengembangan |
| `static`            | 1              | Static   | verifikasi tingkat-tipe statis; tanpa pemanggilan solver pada jalur cepat | jalur cepat bawaan |
| `fast`              | 2              | Proof    | perute kapabilitas (*capability router*) dengan batas waktu 0.3×; *unknown* tidak memblokir | pengembangan iteratif |
| `complexity_typed`  | 3              | Proof    | verifikasi aritmetika terbatas (V_0 / V_1 / S^1_2 / V_NP / V_PH / IΔ_0); waktu polinomial; anggaran CI ≤ 30 dtk | protokol kripto, waktu nyata, tertanam (*embedded*) |
| `formal`            | ω              | Proof    | verifikasi SMT penuh, perute kapabilitas memilih backend | bawaan produksi yang direkomendasikan |
| `proof`             | ω + 1          | Proof    | blok taktik yang disediakan pengguna; diperiksa ulang oleh kernel. Mengungguli SMT dan mendukung induksi. | teorema, lema fondasional |
| `thorough`          | ω · 2          | Proof    | perlombaan portofolio dengan batas waktu 2× — keberhasilan pertama menang; wajib `decreases` / `invariant` / `frame` | kewajiban yang sulit |
| `reliable`          | ω · 2 + 1      | Proof    | `thorough` + dua adaptor solver harus sama-sama mengembalikan UNSAT; setiap ketidaksepakatan → UNKNOWN | kode kritis, audit keamanan |
| `certified`         | ω · 2 + 2      | Proof    | `reliable` + validasi silang dan pemeriksaan pembentukan kernel (sertifikat asli menggunakan `.vproof` / `verum-native/1`) | kode kritis keamanan, audit tervalidasi silang |
| `coherent_static`   | ω · 2 + 3      | Proof    | sertifikat-α + klaim-ε simbolis; polinomial dalam `\|P\|·\|φ\|`; CI ≤ 60 dtk | koherensi lemah; cadangan produksi |
| `coherent_runtime`  | ω · 2 + 4      | Proof    | sertifikat-α + pemantau-ε runtime; terikat-jejak (*trace-bounded*); CI ≤ 5 mnt | koherensi hibrida; pemantauan runtime |
| `coherent`          | ω · 2 + 5      | Proof    | pemeriksaan dua arah α/ε melalui jembatan-108.T; eksponensial tunggal; CI ≤ 30 mnt | kode kritis-keselamatan yang membutuhkan koherensi operasional penuh |
| `synthesize`        | ≤ ω · 3 + 1    | Proof    | perlakukan tujuan sebagai masalah sintesis; perute kapabilitas mengirim ke adaptor yang mendukung sintesis (berbasis SyGuS) | sintesis program, pengisian lubang, pembuatan invarian |

**Monotonisitas ketat.** Ordinal-ν dipatok agar tangga strategi
bersifat monoton secara ketat:

```text
ν-rank:   0 < 1 < 2 < 3 < ω < ω+1 < ω·2 < ω·2+1 < ω·2+2 < ω·2+3 < ω·2+4 < ω·2+5 < ω·3+1
strategy: runtime < static < fast < complexity_typed < formal < proof < thorough <
          reliable < certified < coherent_static < coherent_runtime < coherent < synthesize
```

**Triplet koherensi.** Keluarga `coherent_*` merealisasikan Teorema
18.T1 (koherensi operasional): untuk program `P` dengan properti `φ`,
strategi `coherent` yang ketat memverifikasi BAIK sertifikat-α statis
MAUPUN pemantau-ε runtime untuk dual `T_108(φ)` dan menolak
vonis jika dan hanya jika salah satu sisi gagal atau keduanya tidak sepakat. Varian polinomial /
terikat-jejak memberikan cadangan praktis. Lihat
[Koherensi operasional](./coherence.md) untuk tipe pembawa stdlib dan
semantiknya.

**Strategi `complexity_typed`.** Mengarahkan tujuan melalui
stratum aritmetika terbatas (V_0 / V_1 / S^1_2 / V_NP / V_PH / IΔ_0
sesuai `core.math.frameworks.bounded_arithmetic`). Verifikasi bersifat
*waktu-polinomial* sesuai kelas kompleksitas sistem, dan hasil
weak-AFN-T (Teorema 137.T) menjamin bahwa tidak ada L_Abs yang dapat
direalisasikan di dalam stratum lemah — verifikasi aritmetika terbatas
secara ketat lebih lemah daripada verifikasi aritmetika penuh namun dengan anggaran
kinerja yang mudah ditangani (*tractable*).

Invarian-ν Diakrisis berada pada tingkat ordinal terhitung (*countable ordinals*);
enum `verum_smt::verify_strategy::NuOrdinal` milik Verum mengkodekan
ketiga belas strata secara persis sehingga pemeriksaan CI dapat menegaskan peringkat yang berbeda untuk
setiap strategi. Lihat
[halaman koordinat MSFS](msfs-coord.md#2-the-ordinal-type) untuk
pengkodean bentuk-normal-Cantor lengkap yang digunakan bagi koordinat tingkat-teorema.

**Ortogonalitas `synthesize`.** `synthesize` bersifat *ortogonal secara modal*
terhadap tangga linear: ia mengembalikan pasangan `(GoalShape, WitnessShape)`
alih-alih vonis Bool, sehingga nilai ν-nya adalah **batas atas**,
bukan nilai tetap. Sintesis yang berhasil menyusut menjadi
nilai ν strategi saksi (*witness-strategy*) (sesuai MSFS Thm 4.4).

`proof` adalah pilihan `verum verify` ketika tidak ada `--mode` yang diberikan;
`@verify` tanpa argumen secara bawaan menggunakan `formal` (pelepasan SMT penuh).

### Di mana pengiriman berada {#where-the-dispatch-lives}

Saat kompiler melihat `@verify(thorough)` pada sebuah fungsi, rantainya adalah:

1. `verum_verification::level::VerificationLevel::from_annotation("thorough") → Proof`
2. `verum_smt::verify_strategy::VerifyStrategy::from_attribute_value("thorough") → Thorough`
3. `verum_smt::backend_switcher::SmtBackendSwitcher::solve_with_strategy(&obligations, &Thorough)`
   (dipanggil oleh `verum_verification::ladder_dispatch::dispatch_via_smt_solver`
   ketika `ast_assertions` terstruktur diberikan; fase verifikasi kompiler
   produksi belum mengonstruksi `SmtBackendSwitcher` secara langsung)
   untuk sementara beralih ke `BackendChoice::Portfolio`, menjalankan setiap
   backend yang mampu secara paralel, menerima keberhasilan pertama, dan
   memulihkan backend pemanggil.

`certified` juga memasangkan eksekusi portofolio dengan
`verum_smt::portfolio_executor::solve_cross_validate`, yang menjalankan dua
teknik verifikasi ortogonal dan memunculkan kesalahan keras jika keduanya
tidak sepakat — menangkap ketidakcocokan solver atau pengkodean alih-alih
melipatnya ke dalam teorema yang diterima.

### Pemetaan tingkat proyek {#project-level-mapping}

Untuk konfigurasi tingkat proyek yang sesuai dan penimpaan per modul,
lihat skema `[verify]` / `[verify.modules."..."]` di bawah ini.

## Meminta sebuah strategi {#requesting-a-strategy}

```verum
@verify(runtime)    fn prototype()  { ... }
@verify(formal)     fn standard()   { ... }
@verify(proof)      fn critical()   { ... }
@verify(thorough)   fn invariant()  { ... }
@verify(certified)  fn audited()    { ... }
```

Pemanggilan CLI yang sesuai (termasuk mode penggerak CLI `compare`, `cubical`, dan
`dependent`):

```bash
verum verify --mode runtime      # asersi runtime saja
verum verify --mode proof        # SMT penuh (bawaan)
verum verify --mode thorough     # perlombaan portofolio + terminasi/invarian wajib
verum verify --mode certified    # tervalidasi silang + sertifikat diperiksa ulang kernel
verum verify --mode compare      # runtime + bukti berdampingan
verum verify --mode cubical      # bukti berfokus taktik kubikal
verum verify --mode dependent    # bukti berfokus tipe dependen
```

Di tingkat proyek, tetapkan bawaan di bagian `[verify]` pada `verum.toml`
(catatan: penimpaan per modul `[verify.modules."..."]` diurai oleh skema manifes sebagai kunci berorientasi masa depan dan belum terhubung ke pengiriman verifikasi):

```toml
[verify]
default_strategy  = "formal"
solver_timeout_ms = 10000
enable_telemetry  = true        # tulis .verum/state/smt-stats.json
persist_stats     = true

[verify.modules."crypto.signing"]
strategy          = "certified"
solver_timeout_ms = 60000
```

Pengali batas waktu khusus-strategi berlaku: `fast 0.3×`,
`thorough 2×`, `certified 3×`, `synthesize 5×`.

## Apa yang sebenarnya dilakukan setiap strategi {#what-each-strategy-actually-does}

### `runtime` {#runtime}

Penyempurnaan (*refinements*) menjadi pemanggilan `assert`. Klausa `ensures` menjadi
pemeriksaan pasca-pengembalian (*post-return*). Kegagalan akan membuat tugas (*task*) saat ini panik. Berguna untuk
iterasi cepat.

### `static` {#static}

- **Aliran data (*Dataflow*)**: mempersempit tipe berdasarkan alur kendali. `if x > 0 { ... }`
  memperkuat `x` di dalam cabang.
- **CBGR**: penghilangan pemeriksaan generasi (*generation-check elision*), analisis pelolosan (*escape analysis*), promosi
  tingkat referensi (didokumentasikan di
  **[internal cbgr](/id/docs/architecture/cbgr-internals#compile-time-analysis-suite)**).
- **Pengetikan penyempurnaan (*Refinement typing*)**: predikat diperiksa melalui aturan subtyping; tidak
  ada pemanggilan solver pada jalur cepat.

### `formal` {#formal}

Ketika penyempurnaan atau kontrak tidak dapat diselesaikan secara sintaktis,
kompiler menerjemahkannya ke SMT-LIB dan mengirimkannya melalui
**perute kapabilitas** (lihat **[Perutean SMT](/id/docs/verification/smt-routing)**).
Perute memilih adaptor berdasarkan campuran teori dari kewajiban tersebut.

Hasil disimpan dalam singgahan (*cache*) dengan kunci sidik jari SMT-LIB — sebuah bukti tetap
berlaku sampai fungsi atau dependensinya berubah. Waktu kompilasi
berskala secara linear terhadap jumlah kewajiban *baru*.

### `proof` {#proof}

Menggunakan blok taktik `proof { … }` / `proof by …` eksplisit yang diberikan
pengguna dan diperiksa oleh kernel pembuktian, mendukung induksi serta
langkah terstruktur di luar penuntasan SMT yang murni otomatis.

### `fast` {#fast}

Seperti `formal`, tetapi batas waktu solver dikurangi menjadi 30 % dari nilai dasar,
dan strategi non-trivial (portofolio, ekstraksi bukti) dilewati.
Tujuan yang memerlukan lebih dari beberapa ratus milidetik dikembalikan sebagai
"unknown" alih-alih memblokir build.

### `thorough` {#thorough}

Memperlombakan strategi yang tersedia secara paralel — SMT langsung, SMT dengan
petunjuk kuantor (*quantifier hints*), pencarian bukti, penutupan kongruensi (*congruence closure*) — dan menerima
keberhasilan pertama, sembari menegakkan spesifikasi `decreases`, `invariant`,
dan `frame` wajib. Batas waktunya adalah 2× nilai dasar.

### `reliable` {#reliable}

Menjalankan `thorough` dan mewajibkan adaptor solver independen untuk sepakat
pada `unsat`. Setiap ketidaksepakatan antar backend menjadi `unknown`
alih-alih menerima satu sisi secara diam-diam.

### `certified` {#certified}

Menjalankan `reliable` dengan validasi silang melalui teknik verifikasi
ortogonal (`solve_cross_validate`) dan pemeriksaan pembentukan kernel.
Ketidaksepakatan antara kedua pipeline merupakan kesalahan build keras.
Term bukti asli tertutup diperiksa melalui `verum check-proof` (`.vproof`)
dan pemeriksa `verum-native/1` portabel. Perhatikan bahwa `verum export`
mendukung `typed-ir` dan `owl2-fs` serta menolak format asisten pembuktian
eksternal (Lean, Coq, Agda, Dedukti, Metamath) dengan kode keluar `106`
sebelum menulis keluaran — lihat [Ekspor bukti](./proof-export.md).

### `synthesize` {#synthesize}

Memperlakukan tujuan sebagai *masalah sintesis*: diberikan sebuah spesifikasi,
hasilkan sebuah istilah (badan fungsi, saksi, taktik) yang memenuhinya.
Berguna untuk mengisi kewajiban bukti atau membuat kerangka kode (*stubbing*) terhadap
sebuah kontrak.

## Kewajiban bukti {#proof-obligations}

Ketika kompiler tidak dapat menyelesaikan suatu kewajiban secara sintaktis, ia
menghasilkan kewajiban yang tampak seperti berikut:

```
obligation binary_search/postcond at src/search.vr:25:5
  context:
    xs: List<Int>
    key: Int
    result: Maybe<Int>
  goal:
    result is Some(i) => xs[i] == key
```

Kewajiban tersebut dikirimkan melalui perute kapabilitas dan diteruskan
ke adaptor tunggal, eksekutor portofolio, atau evaluator taktik
berdasarkan strategi yang dipilih.

## Telemetri dan statistik {#telemetry-and-stats}

Telemetri bersifat *opt-out* melalui `[verify] enable_telemetry`. Setelah build
yang menyentuh verifikasi apa pun:

```bash
$ verum smt-stats
  Strategy                      Goals   Median (ms)   p95     Hit rate
  formal                        14221   34           210     92.4 %
  thorough                         68  2840         9210      —
  certified                         4  7500        16400     100 %
```

```bash
$ verum smt-stats --json        # dapat dibaca mesin
$ verum smt-stats --reset       # bersihkan setelah mencetak
```

Statistik disimpan secara persisten di `.verum/state/smt-stats.json` ketika
`[verify] persist_stats = true` (bawaan).

## Aksioma kerangka kerja — membuat batas kepercayaan terlihat {#framework-axioms-making-trusted-boundaries-visible}

Tidak setiap teorema dapat — atau sebaiknya — dibuktikan ulang dari prinsip
pertama. Beberapa hasil berasal dari cabang matematika lainnya:
Higher Topos Theory karya Lurie, Differential Cohesion karya Schreiber,
teorema rekonstruksi Connes, klasifikasi Petz atas metrik kuantum
monoton, bentuk normal katastrofe Arnold–Mather, koherensi trikategori
Baez–Dolan, dan sebagainya. Verum memungkinkan Anda *mempostulatkan*
hasil-hasil ini sebagai aksioma sembari menjaga batasnya sepenuhnya eksplisit.

### Mendeklarasikan aksioma kerangka kerja {#declaring-a-framework-axiom}

```verum
@framework(lurie_htt, "HTT 6.2.2.7")
axiom sheafification_is_topos(c: Int) -> Bool
    ensures c >= 0;

@framework(connes_reconstruction, "Connes 2008 axiom (vii)")
axiom first_order_condition(m: Int) -> Bool
    ensures m >= 0;
```

`@framework(identifier, "citation-string")` adalah atribut bertipe. Pengidentifikasi
tersebut adalah nama kerangka kerja singkat yang dapat dibaca mesin (secara konvensi
cocok dengan berkas di bawah `core/math/frameworks/<name>.vr`); sitasinya
adalah referensi berbentuk bebas yang dapat dibaca manusia ke hasil spesifik yang
dipostulatkan.

### Mendaftar batas kepercayaan {#enumerating-the-trusted-boundary}

Sebelum menerima korpus bukti, setiap peninjau eksternal ingin melihat
himpunan persis hasil tepercaya yang menjadi sandarannya. Verum menampilkan himpunan tersebut sesuai
permintaan:

```bash
$ verum audit --framework-axioms

Framework-axiom trusted boundary
────────────────────────────────────────
  Parsed 42 .vr file(s), skipped 0 unparseable file(s).
  Found 12 marker(s) across 4 framework(s):

  ▸ connes_reconstruction (1 marker)
    · axiom first_order_condition  —  Connes 2008 axiom (vii)  (src/physics.vr)
  ▸ lurie_htt (5 markers)
    · axiom sheafification_is_topos  —  HTT 6.2.2.7      (src/category.vr)
    · axiom presentable_localization —  HTT 5.5.4.15     (src/category.vr)
    …
  ▸ petz_classification (2 markers)
    …
  ▸ schreiber_dcct (4 markers)
    …
```

Atribut `@framework(...)` yang tidak valid (bentuk argumen salah) membuat
perintah keluar dengan kode bukan nol, sehingga CI menerapkan gerbang "tanpa aksioma tersembunyi".

### Penandaan teorema terstratifikasi {#stratified-theorem-tags}

Untuk korpus yang membedakan teorema ketat (*rigorous*), bersyarat kerangka kerja, dan
terstratifikasi (formalisasi Unitary Holonomic Monism merupakan contoh
kanonisnya), konvensinya adalah menandai alasan setiap aksioma pada
baris `@framework` dan menggunakan keluaran `verum audit --framework-axioms`
sebagai jejak audit kanonis — basis kepercayaan setiap teorema dapat ditemukan cukup dengan
`grep` berkas sederhana.

## Kernel tepercaya — `verum_kernel` {#the-trusted-kernel-verumkernel}

Seluruh perangkat pembuktian di atas (elaborasi di `verum_types`, taktik
di `verum_verification`, pengiriman SMT di `verum_smt`, NbE kubikal,
registri aksioma kerangka kerja) menghasilkan istilah bukti dalam **kalkulus
bertipe eksplisit**. Sebuah crate terpisah — `verum_kernel`, yang dijaga pada
anggaran audit peninjau tunggal / sesi tunggal — adalah **satu-satunya
pemeriksa tepercaya**. Jika kernel menerima suatu istilah, teorema
dianggap terbukti; jika ia menolaknya, tidak ada tahapan hilir mana pun yang dapat
menyelamatkannya.

Kernel memaparkan tiga titik masuk:

| Titik masuk         | Peran |
|---------------------|-------|
| `infer`             | Diberikan sebuah `CoreTerm` dan registri aksioma, mengembalikan tipe tersimpulkan dari istilah tersebut atau `KernelError` bertipe. |
| `verify_full`       | Diberikan sebuah `CoreTerm` dan tipe yang *diharapkan*, mengonfirmasi bahwa `infer` sesuai dengan tipe yang diharapkan tersebut. |
| `replay_smt_cert`   | Memvalidasi amplop `SmtCertificate` (versi skema, backend yang dikenal, jejak tak-kosong, tag aturan, hash kewajiban) lalu mengembalikan `Err(KernelError.UnsupportedSmtCertificate)` karena jejak solver yang buram tidak direkonstruksi atau dipercaya secara independen di dalam kernel. (`replay_smt_cert_with_obligation` juga memverifikasi hash kewajiban yang diharapkan sebelum memanggil `replay_smt_cert`.) |

Masing-masing menerima konteks pengetikan dan registri aksioma sebagai
masukan baca-saja.

Dua sifat batas langsung mengikuti:

1. **Sertifikat SMT tidak dipercaya oleh kernel.** Karena `replay_smt_cert`
   tanpa syarat menolak jejak solver yang buram dengan
   `Err(KernelError.UnsupportedSmtCertificate)` setelah pemeriksaan amplop,
   hasil SMT tidak dapat secara diam-diam diubah menjadi term bukti yang
   diperiksa kernel. Kewajiban yang dituntaskan semata-mata oleh SMT
   (`fast`, `formal`, `thorough`, `reliable`, dan pemeriksaan `certified` yang
   didukung SMT) tetap mempertahankan kepercayaan pada solver SMT dan pipeline
   translasinya; penerimaan kernel independen mensyaratkan term bukti asli
   tertutup (`.vproof` / `verum-native/1`) yang diperiksa melalui `infer` dan
   `verify_full`.

2. **Taktik berada di luar TCB.** Setiap taktik yang membangun `CoreTerm`
   mengajukan term tersebut ke kernel untuk pemeriksaan tipe. Taktik yang
   bermasalah dapat menolak untuk membangun, atau membangun term yang tidak
   bertipe baik, tetapi ia tidak akan pernah bisa membujuk `verum_kernel` untuk
   menerima derivasi yang tidak bertipe baik.

Untuk verifikasi term bukti asli, basis komputasi tepercaya (*trusted computing base*) yang eksplisit adalah:

- kompiler host beserta dependensi tertautnya (tak terelakkan),
- kalang `verum_kernel::{check, infer, verify_full}` dan
  sub-rutinnya (`substitute`, `structural_eq`, aturan semesta/*universe rules*), serta
- aksioma yang didaftarkan melalui `AxiomRegistry::register` (masing-masing
  membawa atribusi `FrameworkId`-nya).

Untuk kewajiban yang dituntaskan oleh SMT alih-alih `CoreTerm` asli, backend
solver SMT dan lintasan translasi `verum_smt::translate` merupakan bagian dari
batas kepercayaan untuk kewajiban tersebut. Lihat
[Arsitektur → kernel tepercaya](/id/docs/architecture/trusted-kernel) untuk
perhitungan batas kepercayaan selengkapnya.

## Menaiki tangga verifikasi {#moving-up-the-ladder}

Tidak ada hari peralihan serentak (*flag-day*) — fungsi ditingkatkan secara independen:

1. Tulis pada `@verify(runtime)`.
2. Anotasikan invarian; kompiler melaporkan apa yang dibuktikannya pada
   `@verify(static)`.
3. Isi `ensures` / tipe penyempurnaan untuk invarian yang Anda pedulikan,
   lalu tambahkan `@verify(formal)`.
4. Untuk invarian yang sulit dibuktikan, eskalasikan ke `@verify(thorough)` atau
   `@verify(reliable)`.
5. Untuk 0,01 % bagian yang kritis, gunakan `@verify(certified)` untuk
   pemeriksaan tervalidasi silang, periksa ulang term bukti asli tertutup
   dengan `verum check-proof`, dan audit asumsi dengan `verum audit`.

## Permukaan stdlib `core.verify` {#the-core-verify-stdlib-surface}

Kode pustaka yang perlu bernalar mengenai postur verifikasinya sendiri
menggunakan cerminan yang menghadap pengguna dari tipe kebijakan
internal yang dipaparkan di bawah `core.verify`:

| Modul                       | Permukaan                                                                                 |
|-----------------------------|-------------------------------------------------------------------------------------------|
| `core.verify.level`         | [Strategi `VerificationLevel`](../stdlib/verify.md#verification-levels) + `parse_level` / `to_annotation` / `requires_smt` / `allows_runtime_fallback` |
| `core.verify.attempt`       | `ProofAttempt { Proven \| Failed(Text) \| Unattempted }` + `VerificationOutcome { ElideCheck \| EmitRuntimeCheck \| FallbackWithWarning(Text) \| HardFail(Text) }` + pengiriman kebijakan `evaluate_attempt` |
| `core.verify.certificate`   | `CertificateSummary` (tampilan baca-saja dari bidang amplop `verum_kernel::SmtCertificate`) + `validate_schema` + `get_metadata` |
| `core.verify.coherence`     | Protokol `CoherenceCert`, `CoherenceVerdict { Decidable \| SemiDecidable \| Undecidable }`, `RoundTripWitness`, `IdentityCoherenceCert`, dan `verify_alpha_epsilon_correspondence` (lihat [Koherensi operasional](./coherence.md)) |

Modul verifikasi meta-teoretis di bawah `core.verify`
(`kernel_soundness`, `kernel_v0`, `kernel_self_soundness`,
`codegen_soundness`, `separation_soundness`) di-mount melalui jalur
berkualifikasi alih-alih diekspor ulang pada payung `core.verify.*`.

Pemanggil yang menginginkan semantik "buktikan atau mundur (*fall-back*)" yang sama dengan yang
diterapkan kompiler melewati `evaluate_attempt(level, attempt)
-> outcome`. Tabel hasilnya:

| Tingkat | `Proven`     | `Failed(r)`                  | `Unattempted`                  |
|---------|--------------|------------------------------|--------------------------------|
| Runtime | `EmitRuntimeCheck` | `EmitRuntimeCheck`     | `EmitRuntimeCheck`             |
| Static  | `ElideCheck`       | `FallbackWithWarning(r)` | `FallbackWithWarning(…)`   |
| Semua strategi lain, termasuk `Fast` dan mode koheren | `ElideCheck` | `HardFail(r)` | `HardFail(…)` |

API sumber dan kompiler menggunakan kebijakan ini untuk setiap strategi.
`allows_runtime_fallback` bernilai benar hanya untuk `Runtime` dan `Static`;
peringkat ordinal saja tidak menentukan cadangan (*fallback*). `Failed(r)` mempertahankan
alasannya, sedangkan `Unattempted` menghasilkan diagnostik upaya-hilang (*missing-attempt*).
Memanggil `evaluate_attempt` memetakan hasil yang diberikan ke suatu hasil keluaran (*outcome*); fungsi ini
tidak menjalankan solver atau membangun bukti.

Konstruksi sertifikat nyata tetap berada di sisi
kernel; `CertificateSummary` adalah tampilan khusus inspeksi, sehingga
kode pengguna tidak dapat memalsukan byte jejak. Amplopnya membawa bidang
`schema_version` dan daftar kunci-nilai `metadata` berbentuk bebas
untuk konteks diagnostik; `validate_schema` menolak setiap
sertifikat yang versinya melampaui `CERTIFICATE_SCHEMA_VERSION`
kernel saat ini.

## Lihat juga {#see-also}

- **[Refleksi penyempurnaan](/id/docs/verification/refinement-reflection)**
  — membuat predikat terefleksi tersedia bagi solver.
- **[Perutean SMT](/id/docs/verification/smt-routing)** — cara perute
  kapabilitas memilih di antara backend SMT yang tersedia.
- **[Kontrak](/id/docs/verification/contracts)** — `requires`,
  `ensures`, `invariant`.
- **[Bukti](/id/docs/verification/proofs)** — DSL taktik.
- **[Kubikal & HoTT](/id/docs/verification/cubical-hott)** — penalaran
  ekuasional tingkat lanjut.
- **[Referensi → verum.toml](/id/docs/reference/verum-toml#verify-formal-verification)**
  — skema `[verify]` lengkap.
- **[Arsitektur → pipeline verifikasi](/id/docs/architecture/verification-pipeline)**
  — internal di sisi solver.
- **[Arsitektur → kernel tepercaya](/id/docs/architecture/verification-pipeline#trusted-kernel)**
  — jalur pemeriksaan bernama dan portabel, batas kepercayaannya,
  serta batas cakupan saat ini.
