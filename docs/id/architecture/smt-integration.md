---
sidebar_position: 8
title: Integrasi SMT
description: "Bagaimana verum_smt menerjemahkan kewajiban ke SMT-LIB, merutekan teori ke berbagai adaptor pemecah (solver), menjalankan portofolio, menyinggahkan hasil, dan menegakkan batas kepercayaan pemecah-ke-kernel."
locale: "id"
canonicalId: "architecture/smt-integration"
canonicalSha256: "357fe33febb3c9a9"
slug: "/id/docs/architecture/smt-integration"
---

# Integrasi SMT {#smt-integration}

`verum_smt` adalah jembatan antara pemeriksa tipe dan subsistem
SMT. Ia berjalan selama **Fase 3a** (verifikasi kontrak)
dan sub-langkah pemverifikasi penyempurnaan / dependen pada **Fase 4**
(analisis semantik) — lihat
**[pipeline verifikasi](/id/docs/architecture/verification-pipeline)**
untuk tahapan internal subsistem (5.1–5.7 di bawah merupakan penomoran
internal subsistem SMT itu sendiri, bukan fase kompilasi publik).

:::note{title="Tentang pilihan pemecah (solver)"}
Lapisan verifikasi Verum bersifat **agnostik terhadap backend** pada
tingkat bahasa. Kompiler mengirimkan kewajiban ke adaptor pemecah
di balik perute kapabilitas melalui trait adaptor `SmtBackend`.
Kontrak adaptor dengan bagian kompiler lainnya itulah yang menjadi penopang utama,
bukan satu pemecah eksternal tertentu.
:::

## Mulai cepat {#quick-start}

Jalankan teorema aritmetika yang dirutekan melalui penerjemah SMT Verum dan diselesaikan secara otomatis bersama kode yang dapat dieksekusi:

```verum
/// Arithmetic obligation routed through Verum's SMT translator and verified automatically.
theorem max_ge_both(a: Int, b: Int)
    ensures (if a >= b { a } else { b }) >= a && (if a >= b { a } else { b }) >= b
{
    proof by auto
}

fn max_int(a: Int, b: Int) -> Int {
    if a >= b { a } else { b }
}

fn main() {
    let m = max_int(17, 42);
    assert_eq(m, 42);
    print(f"smt-integration max_int(17, 42) = {m}");
}
```

## Arsitektur {#architecture}

```mermaid
flowchart TD
    IN[["Kewajiban (IR bertipe)"]]
    ES["expr_to_smtlib<br/><i>IR bertipe → SMT-LIB</i>"]
    RR["refinement_reflection<br/><i>suntikkan definisi terefleksi</i>"]
    CR["capability_router<br/><i>klasifikasikan teori → pilih adaptor</i>"]
    A1[["Adaptor A"]]
    A2[["Adaptor B"]]
    PF["portfolio_executor"]
    CACHE[["singgahan + telemetri"]]

    IN --> ES --> RR --> CR
    CR --> A1
    CR --> A2
    CR --> PF
    A1 --> CACHE
    A2 --> CACHE
    PF --> CACHE
```

Setiap kotak di hulu `CACHE` berada di dalam `verum_smt`. Batas
dengan bagian kompiler lainnya adalah trait adaptor `SmtBackend`
(`backend_trait.rs` + `solver.rs`), dengan `PortfolioSolver` di
`solver_adapters.rs` dan metadata kapabilitas di `solver_capability.rs`;
adaptor konkret berada di balik *feature flag* sehingga pipeline kompilasi yang sama
dapat ditautkan dengan himpunan pemecah yang berbeda tanpa
menyentuh pemverifikasi.

## Penerjemahan {#translation}

`expr_to_smtlib.rs` menelusuri ekspresi penyempurnaan / kontrak dan
memancarkan SMT-LIB:

```text
Verum: x > 0 && x < 100
SMT:   (and (> x 0) (< x 100))

Verum: forall i in 0..xs.len(). xs[i] < key
SMT:   (forall ((i Int))
         (=> (and (>= i 0) (< i (List.len xs)))
             (< (List.get xs i) key)))
```

Tipe data, generik, dan tipe penyempurnaan disandikan ke dalam
sistem tipe data / *sort* asli milik pemecah melalui API adaptor
abstrak — pemverifikasi tidak pernah menyematkan sintaks khusus-adaptor
ke dalam kodenya sendiri.

## Refleksi penyempurnaan {#refinement-reflection}

Fungsi yang direfleksikan menjadi sebuah deklarasi ditambah aksioma pendefinisi:

```text
(define-fun-rec is_sorted ((xs (List Int))) Bool
  (match xs
    ((nil) true)
    ((cons x rest)
      (match rest
        ((nil) true)
        ((cons y _) (and (<= x y) (is_sorted rest)))))))
```

Ini berarti definisi yang direfleksikan bersifat warga kelas satu dalam bahasa
kewajiban — predikat penyempurnaan dapat memanggilnya, dan adaptor SMT
melihat struktur rekursi yang sama dengan yang dilihat pemverifikasi.

## Perutean kapabilitas {#capability-routing}

`capability_router.rs` mengklasifikasikan setiap kewajiban berdasarkan teori
yang disentuhnya (aritmetika linear / nonlinear, vektor bit, larik,
string, model berhingga, tipe data rekursif, pergantian kuantor,
…). Klasifikasi dilakukan secara mekanis: perute menelusuri pohon
SMT-LIB, menandai setiap simpul dengan kontribusi teorinya, menggabungkan
tag-tag tersebut hingga tanda tangan kewajiban, lalu mencari tanda tangan itu
di tabel kapabilitas yang mengetahui adaptor mana mampu membuktikan apa.

Keluaran perute adalah daftar adaptor berperingkat per kewajiban, bukan
satu pilihan tunggal — eksekutor (di bawah) memutuskan apakah akan menjalankan
adaptor teratas saja, memperlombakan dua adaptor, atau menjalankan portofolio.

## Pengalih backend {#backend-switcher}

`backend_switcher.rs` mengimplementasikan empat strategi eksekutor di atas
pemeringkatan perute:

- **Manual** — adaptor tetap, mengabaikan pemeringkatan.
- **Auto** — adaptor peringkat teratas; bawaan untuk kewajiban yang
  murah.
- **Fallback** — coba adaptor teratas; saat batas waktu habis / *unknown*,
  turun menelusuri pemeringkatan.
- **Portfolio** — perlombakan beberapa adaptor secara paralel.

## Portofolio {#portfolio}

`portfolio_executor.rs`:

1. Jalankan setiap adaptor yang tersedia pada kewajiban yang sama.
2. Tunggu hasil konklusif pertama, atau hingga batas waktu habis.
3. Validasi silang:
   - semua adaptor mengembalikan `unsat` → diterima.
   - semua mengembalikan `sat` (contoh penyangkal) → ditolak, pengguna
     diperlihatkan satu contoh penyangkal.
   - adaptor tidak sepakat (satu `unsat`, lainnya `sat`) →
     **ketidaksepakatan** ditandai sebagai galat keras, tidak pernah diselesaikan
     secara diam-diam.
   - habis batas waktu ditangani sesuai kebijakan (lihat *Tombol konfigurasi* di bawah).

Digunakan untuk `@verify(thorough)` dan `@verify(certified)`. Suatu
ketidaksepakatan diperlakukan sebagai bug lapisan SMT, bukan putusan
verifikasi — kewajiban tidak melaju.

## Penyinggahan {#caching}

Setiap kewajiban memiliki sidik jari yang dikanonikalisasi menurut SMT-LIB
(SHA-256). Hasil pembuktian disinggahkan per proyek di bawah
`.verum/verify-cache`. Aturan invalidasi:

- **Cache hit**: validasi ulang hasil tersimpan terhadap sidik jari
  kewajiban saat ini; jika cocok, kewajiban dipintas
  dan hasilnya digunakan kembali.
- **Pembaruan adaptor**: sidik jari menyertakan versi adaptor,
  sehingga pembaruan adaptor menginvalidasi entri parsial sambil mempertahankan
  kewajiban mana pun yang adaptornya tidak dinaikkan versinya.
- **Pembaruan kompiler**: `config_hash` berpartisipasi dalam
  sidik jari, sehingga kenaikan versi kompiler membersihkan singgahan sebagai
  efek samping.

## Telemetri & statistik perutean {#telemetry-routing-statistics}

Setiap panggilan `check()` adaptor mencatat pilihan perutean, hasil
(SAT / UNSAT / *unknown*), waktu berlalu, dan kelas teori ke dalam
`Arc<RoutingStats>` bersama pada `Session`. CLI mengekspos data
ini:

```bash
verum build --smt-stats      # simpan statistik ke .verum/state/smt-stats.json
verum smt-stats              # cetak laporan yang mudah dibaca manusia
verum smt-stats --json       # JSON yang mudah dibaca mesin
verum smt-stats --reset      # bersihkan setelah mencetak
```

`Context` milik sesi (`verum_smt/context.rs`) mencatat otomatis pada
setiap panggilan `check()` ketika pengumpul statistik perutean dipasang
melalui `context.with_routing_stats(arc)`. Baik fase verifikasi kontrak
maupun pemverifikasi penyempurnaan memasang pengumpul milik sesi secara otomatis.

## Pencarian bukti {#proof-search}

`proof_search.rs` mengimplementasikan primitif taktik:

- `auto` — panggilan adaptor dengan konfigurasi bawaan.
- `omega` — fragmen bilangan bulat linear (Presburger).
- `ring` — penulisan ulang aksioma gelanggang (*ring*).
- `simp [rules]` — penulisan ulang penyederhanaan.
- `induction` — induksi struktural.
- `cases` — pemecahan kasus.

Taktik disusun melalui bahasa kombinator `tactics.rs`; pengguna
menulis skripnya melalui atribut `@verify` dan permukaan DSL bukti
yang didokumentasikan di
**[Verifikasi → pembuktian](/id/docs/verification/proofs)**.

## Batas ekstraksi dan pemutaran ulang bukti {#proof-extraction-and-replay-boundary}

`verum_smt::proof_extraction` meminta objek bukti pemecah dan inti *unsat*
dari respons `unsat`, menguraikannya menjadi log bukti diagnostik terstruktur,
dan mendukung ekspor struktur tersebut untuk inspeksi dan penyinggahan.

:::caution{title="Batas pemutaran ulang sertifikat SMT"}
Rekonstruksi istilah-bukti SMT aturan-demi-aturan secara penuh ke dalam kernel tepercaya
**belum** diimplementasikan. Di `verum_kernel`, `replay_smt_cert` dan
`replay_smt_cert_with_obligation` memvalidasi amplop `SmtCertificate`
(versi skema, tag backend yang dikenali, jejak tak-kosong, tag aturan, dan
hash kewajiban yang dipasok pemanggil) lalu **secara eksplisit menolak jejak pemecah
yang buram dengan `KernelError::UnsupportedSmtCertificate`**.

Inspeksi diagnostik atau struktural tanpa derivasi kernel yang diputar ulang
secara independen menghasilkan `VerificationVerdict::StructuralOnly` — bukan pelepasan
teorema. Akibatnya, **pemecah SMT tetap berada di dalam batas kepercayaan untuk
kewajiban yang dilepaskan oleh SMT**. Pengeluaran pemecah dari basis komputasi tepercaya
hanya berlaku bagi bukti yang diperiksa langsung sebagai term bukti asli tertutup di bawah
`verum_proof` (`verum-native/1`); lihat
**[Batas Kepercayaan Kernel](/id/docs/architecture/trusted-kernel)**.
:::

## Taktik kubikal {#cubical-tactic}

`cubical_tactic.rs` menangani kewajiban kubikal / HoTT yang tidak dapat
dilepaskan oleh SMT biasa:

- Reduksi jalur.
- Koherensi HIT.
- Normalisasi transpor.
- Penyederhanaan *glue* / *unglue*.
- Penulisan ulang teori kategori (asosiatifitas, hukum identitas, …).

Ia menguraikan kewajiban menjadi fragmen yang lebih kecil, mengirimkan
fragmen yang dapat diputuskan ke lapisan SMT, dan menerapkan sistem penulisan
ulang kubikal untuk sisanya.

## Karakteristik kinerja {#performance-characteristics}

Latensi pemecahan terutama bergantung pada teori yang disentuh oleh setiap kewajiban
serta anggaran batas waktu dan portofolio yang dikonfigurasi:

| Fragmen teori | Profil pemecah tipikal |
|---|---|
| Aritmetika bilangan bulat linear (`LIA`) dan vektor bit lebar-tetap (`BV`) | Fragmen dapat-diputuskan yang ditangani cepat pada jalur adaptor tunggal bawaan. |
| Larik + kuantor | Sensitif terhadap instansiasi pemicu dan kedalaman definisi terefleksi; dibatasi oleh batas waktu per kueri. |
| String dan aritmetika nonlinear (`NIA`) | Biaya pencarian jauh lebih tinggi; dirutekan ke adaptor khusus atau perlombaan portofolio. |
| Penulisan ulang kubikal / jalur | Diuraikan oleh `cubical_tactic.rs` sebelum menyerahkan sub-kewajiban yang dapat diputuskan ke SMT. |

Ukur campuran kewajiban dan pewaktuan pemecah aktual pada proyek Anda dengan
`verum build --smt-stats`, `verum smt-stats`, atau `[verify].enable_telemetry` /
`[verify].persist_stats` di `verum.toml`, lalu gunakan kembali putusan
kewajiban yang tidak berubah antar bangunan melalui `.verum/verify-cache`.

## Tombol konfigurasi {#configuration-knobs}

Pemverifikasi mengekspos parameter yang dapat disetel melalui struct konfigurasi
bertipe, masing-masing dengan `Default` yang cocok dengan bawaan spesifikasi. Bidang-bidang
yang dijelaskan di bawah ini adalah tombol **tingkat bahasa** — mereka
menggambarkan perilaku yang wajar dikonfigurasi oleh penulis proyek Verum,
bukan parameter pemecah internal-adaptor. Penyetelan khusus adaptor
berada di permukaan konfigurasi adaptor itu sendiri.

### `RefinementConfig` — verifikasi tipe penyempurnaan {#refinementconfig-refinement-type-verification}

Digunakan oleh `RefinementChecker::check_with_smt` dan
`verify_refinement_with_assumptions` untuk kueri subtiping penyempurnaan
(`T{φ1} <: T{φ2} iff φ1 ⇒ φ2`).

| Bidang           | Bawaan   | Efek |
|------------------|---------:|------|
| `enable_smt`     | `true`   | Menggerbangi jalur SMT; jika `false`, jatuh kembali ke subsumsi sintaktis saja. |
| `timeout_ms`     |   `100`  | Anggaran per kueri. |
| `enable_cache`   | `true`   | Menyinggahkan kondisi verifikasi berdasarkan sidik jari SHA-256. |
| `max_cache_size` | `10 000` | Batas ukuran peta singgahan; entri tertua digusur saat meluap. |

Batas waktu mencapai lapisan SMT melalui penyetel batas waktu bertipe
milik trait adaptor, bukan dengan menulis kunci parameter khusus-pemecah
dari pemverifikasi.

### `QEConfig` — eliminasi kuantor {#qeconfig-quantifier-elimination}

Digunakan oleh `QuantifierEliminator` untuk sintesis invarian,
komputasi prakondisi terlemah, dan proyeksi penyempurnaan.

| Bidang                 | Bawaan  | Efek |
|------------------------|--------:|------|
| `timeout_ms`           | `5 000` | Anggaran per kueri. |
| `use_qe_lite`          | `true`  | QE aritmetika linear jalur-cepat. |
| `use_qe_sat`           | `true`  | QE praproses-SAT untuk rumus padat-Boolean. |
| `use_model_projection` | `true`  | Proyeksi berbasis model untuk kasus nonlinear. |
| `use_skolemization`    | `true`  | Jatuh-balik Skolemisasi. |
| `simplify_level`       |     `2` | Rantai penyederhanaan bertingkat (`0` lewati, `1` sederhanakan, `2` sederhanakan + rambatkan, `3+` tambah penyederhanaan konteks). |

### `InterpolationConfig` — interpolasi Craig {#interpolationconfig-craig-interpolation}

Digunakan oleh `InterpolationEngine` untuk verifikasi komposisional dan
sintesis invarian induktif.

| Bidang                   | Bawaan       | Efek |
|--------------------------|--------------|------|
| `algorithm`              | `MBI`        | `McMillan` / `Pudlak` / `Dual` / `Symmetric` / `MBI` / `PingPong` / `Pogo`. |
| `strength`               | `Balanced`   | `Weakest` (Pudlák) / `Strongest` (McMillan) / `Balanced` / `ModelBased`. |
| `simplify`               | `true`       | Menjalankan penyederhana interpolan pada hasil. |
| `timeout_ms`             | `5 000`      | Anggaran per kueri. |
| `quantifier_elimination` | `true`       | Ketika `false`, proyeksi melewati QE — separuh `A ⇒ I` McMillan tetap kokoh (*sound*); separuh `I ∧ B ⇒ ⊥` menurun presisinya. |
| `max_projection_vars`    | `100`        | Menolak proyeksi MBI ketika himpunan eliminasi melebihi angka ini — eksponensial terhadap jumlah variabel untuk beberapa teori. |

### `StaticVerificationConfig` — verifikasi batas / keamanan {#staticverificationconfig-bounds-safety-verification}

Digunakan oleh `StaticVerifier` untuk eliminasi waktu-kompilasi atas
pemeriksaan waktu jalan.

| Bidang                   | Bawaan   | Efek |
|--------------------------|---------:|------|
| `timeout_ms`             | `30 000` | Waktu jam-dinding global untuk pemverifikasi. |
| `constraint_timeout_ms`  |    `100` | Anggaran per kendala. |
| `enable_proofs`          |  `true`  | Meminta pembangkitan bukti. |
| `enable_unsat_cores`     |  `true`  | Mengekstrak inti unsat minimal. |
| `minimize_cores`         |  `true`  | Beriterasi untuk menemukan inti minimal. |
| `enable_caching`         |  `true`  | Pencarian singgahan bukti. |
| `max_cache_size`         | `10 000` | Batas entri singgahan bukti. |
| `auto_tactics`           |  `true`  | Menggunakan pemilihan taktik otomatis milik adaptor. |
| `memory_limit_mb`        |  `4096`  | Batas atas memori lingkup-proses. |

### `SubsumptionConfig` — subtiping penyempurnaan {#subsumptionconfig-refinement-subtyping}

Digunakan secara internal oleh `SubsumptionChecker`.

| Bidang           | Bawaan   | Efek |
|------------------|---------:|------|
| `cache_size`     | `10 000` | Batas LRU pada singgahan hasil subsumsi. |
| Batas waktu kueri subsumsi | `100` ms | Anggaran per kueri pada `SubsumptionConfig`; diperbarui secara dinamis setiap kali `[verify].solver_timeout_ms` atau `RefinementConfig.timeout_ms` berubah. |

### `BisimulationConfig` — bisimulasi koinduktif {#bisimulationconfig-coinductive-bisimulation}

Digunakan oleh `BisimulationChecker` untuk pemeriksaan observasi berhingga. Batas pembukaan
(*unfolding*) atau penutup (*closure*) rekursif yang belum terselesaikan mengembalikan `Unknown`. Skema tipe tidak membangun
bukti titik-tetap-terbesar atau produktivitas. Untuk model bertipe eksplisit, lihat
[koinduksi tingkat model](../verification/solver-tuning.md#coinduction-over-a-typed-model).

| Bidang                      | Bawaan       | Efek |
|-----------------------------|--------------|------|
| `max_depth`                 |        `100` | Batas keras pembukaan destruktor rekursif. |
| `timeout_ms`                |     `30 000` | Anggaran per kueri. |
| `generate_counterexamples`  |       `true` | Jika `false`, membiarkan slot contoh penyangkal kosong guna menghemat kerja pemformatan. |
| `infinite_strategy`         | `BoundedUnfolding` | Salah satu dari `BoundedUnfolding` / `CoinductiveHypothesis` / `GreatestFixpoint` / `Hybrid`. |

### `SepLogicConfig` — logika pemisahan {#seplogicconfig-separation-logic}

Digunakan oleh `SepLogicEncoder` untuk verifikasi bentuk heap.

| Bidang                    | Bawaan  | Efek |
|---------------------------|--------:|------|
| `entailment_timeout_ms`   | `5 000` | Anggaran per *entailment*. |
| `max_unfolding_depth`     |    `10` | Batas pembukaan predikat rekursif. |
| `enable_frame_inference`  | `true`  | Menggerbangi `infer_frame`; jika `false`, mengembalikan kegagalan bertipe sehingga pemanggil yang hanya memerlukan validitas *entailment* melewati komputasi residu. |

### `UnsatCoreConfig` — ekstraksi inti unsat minimal {#unsatcoreconfig-minimal-unsat-core-extraction}

Digunakan oleh `UnsatCoreExtractor`.

| Bidang             | Bawaan    | Efek |
|--------------------|----------:|------|
| `minimize`         |    `true` | Beriterasi untuk menemukan inti minimal. |
| `quick_extraction` |   `false` | Menukar minimalitas dengan kecepatan. |
| `max_iterations`   |     `100` | Batas jumlah iterasi minimalisasi. |
| `timeout_ms`       |  `10 000` | Anggaran per ekstraksi. |
| `proof_based`      |   `false` | Menggunakan API bukti milik adaptor alih-alih pelacakan asumsi. |

### `ParallelConfig` — portofolio + cube-and-conquer {#parallelconfig-portfolio-cube-and-conquer}

Digunakan oleh `ParallelSolver` untuk pemecahan multi-strategi /
multi-utas.

| Bidang                        | Bawaan      | Efek |
|-------------------------------|-------------|------|
| `num_workers`                 | `cpus()`    | Jumlah utas. |
| `strategies`                  | `default_strategies()` | Daftar strategi per pekerja. |
| `timeout_ms`                  | `30 000`    | Batas waktu global. |
| `enable_sharing`              | `true`      | Gerbang induk untuk segala pertukaran lintas-pekerja. |
| `enable_lemma_exchange`       | `true`      | Gerbang per-fitur; hanya efektif jika `enable_sharing` juga bernilai `true`. |
| `race_mode`                   | `true`      | Pekerja konklusif pertama menghentikan pekerja lainnya. |
| `lemma_exchange_interval_ms`  |       `500` | Seberapa sering pekerja bertukar klausa yang dipelajari. |
| `max_lemmas_per_exchange`     |        `10` | Batas ukuran muatan per putaran pertukaran. |
| `enable_cube_and_conquer`     |     `false` | Partisi ruang pencarian. |
| `cubes_per_worker`            |         `4` | Target partisi. |

### `OptimizerConfig` — optimasi MaxSAT / Pareto {#optimizerconfig-maxsat-pareto-optimisation}

Digunakan oleh `SmtOptimizer` untuk optimasi kendala lunak.

| Bidang           | Bawaan             | Efek |
|------------------|--------------------|------|
| `incremental`    | `true`             | Menggerbangi manipulasi cakupan `push` / `pop`. Jika `false`, `push` / `pop` menjadi tanpa-operasi (berpasangan agar tumpukan tetap seimbang). |
| `max_solutions`  | `Some(100)`        | Batas pencacahan front Pareto — berbatas, bukan tak terhingga. |
| `timeout_ms`     | `30 000`           | Anggaran per kueri. |
| `enable_cores`   | `true`             | Mengekstrak inti unsat untuk awakutu kendala lunak. |
| `method`         | `Lexicographic`    | Salah satu dari `Lexicographic` / `Pareto` / `Independent` / `Box`. |

### `CacheConfig` — singgahan hasil verifikasi {#cacheconfig-verification-result-cache}

Digunakan oleh `VerificationCache` untuk penggunaan ulang hasil SMT lintas bangunan.

| Bidang                    | Bawaan        | Efek |
|---------------------------|---------------|------|
| `max_size`                | `2 000`       | Batas entri LRU. |
| `max_size_bytes`          | `500 MB`      | Batas memori. |
| `ttl`                     | `30 days`     | Kedaluwarsa hasil. |
| `statistics_driven`       | `true`        | Jika `false`, singgahkan semuanya; jika `true`, gerbangi penyisipan berdasarkan statistik kerja per-kueri (keputusan / konflik / waktu berlalu) agar kueri sepele tidak mengotori singgahan. |
| `min_decisions_to_cache`  | `1 000`       | Ambang untuk gerbang berbasis statistik. |
| `min_conflicts_to_cache`  | `100`         | Ambang untuk gerbang berbasis statistik. |
| `min_solve_time_ms`       | `100`         | Ambang untuk gerbang berbasis statistik. |

## Lapisan pengkabelan {#wiring-layers}

Setelan konseptual yang sama mungkin perlu dikabelkan pada beberapa
lapisan karena pemanggil dapat memilih keluar (*opt out*) secara independen. Pemverifikasi
mengikuti hierarki berikut saat mengalirkan parameter yang dapat disetel:

```text
maksud pemanggil (bendera CLI / verum.toml / atribut @verify)
    ↓
Opsi tingkat-sesi (CompilerOptions)
    ↓
Konfigurasi fase (mis. VerificationPhaseConfig)
    ↓
Konfigurasi subsistem (mis. RefinementConfig)
    ↓
Penyetel trait-adaptor (bertipe; tidak pernah kunci parameter pemecah mentah)
```

Ketika sebuah tombol didokumentasikan tetapi satu lapisan dalam rantai ini hilang,
bidang tersebut menjadi **lembam** (*inert*) — tampak dapat dikonfigurasi tetapi lapisan-lapisan di bawahnya
mengabaikan perubahannya. CI pemverifikasi mengunci setiap bidang konfigurasi
dengan cabang berpasangan tidak-terpicu / terpicu sehingga pengkabelan yang tidak
lengkap menjadi kegagalan pengujian keras, bukan opsi yang diabaikan secara diam-diam.

## Lihat juga {#see-also}

- **[Verifikasi → perutean SMT](/id/docs/verification/smt-routing)** —
  kebijakan perutean yang menghadap pengguna.
- **[Verifikasi → refleksi penyempurnaan](/id/docs/verification/refinement-reflection)**
  — fungsi mana yang direfleksikan, dan menjadi apa fungsi tersebut.
- **[Verifikasi → pembuktian](/id/docs/verification/proofs)** —
  DSL taktik.
- **[Referensi → verum.toml](/id/docs/reference/verum-toml)** —
  bagaimana bidang manifes dipetakan ke konfigurasi ini.
