---
sidebar_position: 31
title: Penyetelan Solver
description: "Referensi lengkap untuk menyetel mesin verifikasi formal Verum — anggaran agnostik-solver, strategi, profil, penimpaan per modul, parameter subsistem, dan resep alur kerja."
locale: "id"
canonicalId: "verification/solver-tuning"
canonicalSha256: "38ffdd2eb3b541f7"
slug: "/id/docs/verification/solver-tuning"
---

# Penyetelan Solver {#solver-tuning}

Halaman ini adalah **panduan operator** untuk mesin verifikasi
agnostik-solver milik Verum: anggaran, strategi, profil, penimpaan per
modul, serta kenop penyetelan subsistem untuk eliminasi kuantor,
interpolasi, verifikasi statik, logika pemisahan, inti tak-terpenuhi
(unsat core), portofolio paralel, dan caching hasil.

Jika Anda hanya ingin menaikkan anggaran per fungsi, gunakan
`@verify(thorough)` dan berhenti membaca di sini. Jika Anda perlu
membatasi memori di CI, menyetel eliminasi kuantor atau interpolasi,
atau mendebug bukti yang macet, halaman ini adalah tempat yang tepat
untuk ditandai.

Implementasi solver yang mendasarinya merupakan komponen internal
kompilator; manifes publik dan flag CLI mengekspos kontrol tingkat
strategi dan tingkat subsistem alih-alih tabel backend khusus vendor.

## Resep cepat — gejala ke kenop {#symptom-to-knob}

| Gejala | Kenop pertama yang disesuaikan | Di mana |
|---|---|---|
| Satu fungsi berat kehabisan waktu | `@verify(thorough)` (batas waktu 2× + balapan portofolio) | Atribut fungsi |
| Memeriksa kueri solver yang dihasilkan atau pewaktuan per klausa | `verum verify --dump-smt <DIR>` / `--profile-obligation` | Flag CLI |
| Build CI menghabiskan waktu terlalu lama untuk memverifikasi | `--timeout <SECS>` atau `[verify] total_budget` | CLI / `verum.toml` |
| Loop kuantor / `forall` mengembalikan `Unknown` | Setel batas eliminasi kuantor / MBQI / E-matching | `[verify.solver.qe]` |
| Bukti tingkat audit yang memerlukan pemeriksaan silang | `@verify(certified)` atau `verum verify --mode certified` | Atribut / CLI |
| Iterasi cepat selama pembuatan prototipe | `@verify(runtime)` atau `verum verify --mode runtime` | Atribut / CLI |

---

## Mulai cepat {#quick-start}

Jaga tujuan pembuktian tetap berada dalam aritmetika bilangan bulat linear yang dapat diputuskan (`QF_LIA`) agar solver SMT menyelesaikannya dalam hitungan milidetik di bawah anggaran solver bawaan:

```verum
/// Linear integer arithmetic (QF_LIA) discharges in milliseconds under default budgets.
fn clamp_u16(x: Int) -> Int
    ensures result >= 0 && result <= 65535
{
    if x < 0 { 0 } else if x > 65535 { 65535 } else { x }
}

theorem clamped_shift_bounded(x: Int)
    requires x >= 0 && x <= 100
    ensures x + 1 >= 1 && x + 1 <= 101
{
    proof by auto
}

fn main() {
    assert_eq(clamp_u16(-5), 0);
    assert_eq(clamp_u16(70000), 65535);
    assert_eq(clamp_u16(443), 443);
    print(f"solver-tuning clamp_u16(443) = {clamp_u16(443)}");
}
```

## Cara membaca halaman ini {#how-to-read-this-page}

Setiap subbagian membahas **satu struct konfigurasi** dalam tumpukan
verifikasi. Untuk masing-masingnya, Anda akan melihat:

- **Pemilik** — subsistem mana yang memiliki struct tersebut.
- **Tempat pengaturan** — bagian manifes, flag CLI, atau atribut
  `@verify`.
- **Bawaan** — nilai yang Anda dapatkan dari `Default::default()`.
- **Efek** — apa yang sebenarnya dilakukan saat nilainya diubah.
- **Cakupan pengkabelan** — cakupan parameter adaptor-solver mana
  (global, Config, atau Solver) yang dijangkau oleh bidang tersebut;
  lihat [disiplin cakupan](#parameter-scope-discipline) untuk mengetahui
  mengapa hal ini penting.

Setiap bidang yang tercantum mengontrol pemanggilan solver yang sesuai.

:::info{title="Konfigurasi manifes"}
`[verify.solver]` dan sub-tabelnya melakukan deserialisasi dengan
`deny_unknown_fields`: kunci atau tabel yang salah eja akan menggagalkan
penguraian dan menyebutkan nama yang bermasalah. Tabel parsial
diperbolehkan — setiap bidang memiliki nilai bawaan, sehingga menyetel
satu kunci akan membiarkan saudara-saudaranya dan tabel lainnya tetap
utuh.

Nama sub-tabel mengikuti subsistem verifikasi: `[verify.solver.qe]`,
`[verify.solver.interpolation]`, `[verify.solver.static]`,
`[verify.solver.bisimulation]`, `[verify.solver.sep_logic]`,
`[verify.solver.unsat_core]`, `[verify.solver.optimizer]`,
`[verify.solver.parallel]`, dan `[verify.solver.cache]`.

Anggaran verifikasi tingkat atas (`solver_timeout_ms`,
`default_strategy`, `total_budget`, `slow_threshold`), profil bernama
`[verify.profiles.<name>]`, dan penimpaan `[verify.modules."<path>"]`
berada langsung di bawah `[verify]`. Dua struct internal pada halaman
ini — `RefinementConfig` dan `SubsumptionConfig` — mewarisi anggarannya
dari `[verify]` alih-alih mengekspos tabel manifes khusus.
:::

---

## Tiga lapisan penyetelan {#three-layers-of-tuning}

Saat Anda menyetel solver, nilainya mengalir melalui tiga lapisan
bersarang:

```
verum.toml [verify.*]            ← kebijakan proyek persisten
   ↓
Flag CLI (--solver, --timeout)   ← penimpaan per pemanggilan
   ↓
Atribut @verify(strategy)        ← penimpaan per fungsi
```

Lapisan yang **paling spesifik** menang. Urutan prioritas terencana yang
lengkap (tertinggi → terendah; perhatikan bahwa `[verify.modules."<path>"]`
dan `fail_on_divergence` saat ini diurai sebagai kunci manifes yang
berorientasi masa depan dan belum dihubungkan ke pengiriman verifikasi):

1. Flag CLI (`verum verify --timeout 60`, dalam bilangan bulat detik)
2. Profil manifes aktif (`[verify.profiles.<name>]` saat
   `--verify-profile <name>`)
3. Penimpaan manifes per modul (`[verify.modules."<path>"]`)
4. `[verify]` / `[verify.solver]` tingkat atas
5. Atribut `@verify(strategy)` pada fungsi
6. Bawaan bawaan-sistem

Di dalam lapisan 4 (manifes), struct di bawah ini merupakan skema yang
otoritatif.

---

## Anggaran verifikasi, profil, dan penimpaan modul {#verification-budgets-profiles-and-module-overrides}

Sebagian besar proyek hanya memerlukan pengaturan tingkat atas `[verify]`,
profil bernama yang dipilih dengan `verum verify --verify-profile <name>`,
dan penimpaan per modul:

```toml
[verify]
default_strategy      = "formal"     # bawaan @verify (CLI `verum verify` secara bawaan memakai `--mode proof`)
solver_timeout_ms     = 10_000       # anggaran dasar; fast=0.3x, thorough=2x, certified=3x, synthesize=5x
total_budget          = "120s"
slow_threshold        = "5s"
fail_on_divergence    = true         # kunci manifes yang berorientasi masa depan

[verify.modules."crypto.signing"]    # kunci penimpaan per modul yang berorientasi masa depan
strategy              = "certified"
solver_timeout_ms     = 60_000

[verify.profiles.ci]
default_strategy      = "fast"
solver_timeout_ms     = 3_000
total_budget          = "60s"

[verify.profiles.release]
default_strategy      = "certified"
solver_timeout_ms     = 300_000
fail_on_divergence    = true
```

---

## RefinementConfig — subtiping tipe penyempurnaan {#refinementconfig-refinement-type-subtyping}

**Pemilik**: `verum_types::refinement::RefinementChecker`.

**Tempat pengaturan**: `[verify]` tingkat atas (`solver_timeout_ms`) dan
penimpaan per modul (`[verify.modules."<path>"]`).

**Digunakan saat**: setiap kali pemeriksa tipe membuktikan subtiping
tipe penyempurnaan `T{φ1} <: T{φ2}` — yaitu di mana pun tipe
penyempurnaan muncul, termasuk argumen fungsi, tipe kembalian, dan
ikatan `let`.

| Bidang | Bawaan | Efek |
|-------|--------:|--------|
| `enable_smt` | `true` | Ketika `false`, kembali ke subsumpsi sintaktik-saja — cepat tetapi konservatif (menolak program valid yang memerlukan pemecahan formal). |
| `timeout_ms` | `100` | Anggaran verifikasi per kueri. Spesifikasi mewajibkan 10–500 ms untuk pemeriksaan penyempurnaan; nilai di luar rentang tersebut memicu peringatan saat pemeriksaan tipe. |
| `enable_cache` | `true` | Mememoisasi kondisi verifikasi berdasarkan sidik jari SHA-256-nya. Menonaktifkan menambah ~30% ke total waktu verifikasi. |
| `max_cache_size` | `10 000` | Batas LRU. Setiap entri berukuran ~512 B, sehingga 10 rb entri ≈ 5 MB. |

**Resep — umpan balik IDE cepat**:

```toml
[verify.profiles.dev]
default_strategy  = "fast"
solver_timeout_ms = 2_000

[verify.solver.cache]
max_size          = 50_000   # cache lebih besar = lebih banyak penggunaan ulang
```

**Resep — CI ketat**:

```toml
[verify.profiles.ci]
default_strategy  = "thorough"
solver_timeout_ms = 15_000   # longgar; CI mengutamakan kebenaran, bukan latensi
```

---

## QEConfig — eliminasi kuantor {#qeconfig-quantifier-elimination}

**Pemilik**: `verum_smt::quantifier_elim::QuantifierEliminator`.

**Digunakan oleh**: sintesis invarian, komputasi prakondisi terlemah,
proyeksi penyempurnaan.

| Bidang | Bawaan | Efek |
|-------|--------:|--------|
| `timeout_ms` | `5 000` | Anggaran solver per pemanggilan QE. |
| `max_iterations` | `10` | Direservasi untuk eliminasi kuantor iteratif (saat ini belum digunakan). |
| `use_qe_lite` | `true` | Coba taktik `qe-light` solver terlebih dahulu — cepat untuk aritmetika linear. |
| `use_qe_sat` | `true` | Praproses SAT pada formula yang sarat Boolean sebelum QE. |
| `use_model_projection` | `true` | Proyeksi berbasis model untuk kasus non-linear. |
| `use_skolemization` | `true` | Fallback fungsi-fungsi Skolem ketika QE-lite + proyeksi gagal. |
| `simplify_level` | `2` | Lihat tabel rantai di bawah. |

`simplify_level` dipetakan ke rantai taktik solver yang bertingkat:

| Tingkat | Rantai |
|-------|-------|
| `0` | `skip` (identitas — tanpa penulisan ulang) |
| `1` | `simplify` |
| `2` (bawaan) | `simplify` ∘ `propagate-values` |
| `3+` | `simplify` ∘ `propagate-values` ∘ `ctx-simplify` |

Tingkat yang lebih tinggi menghasilkan invarian yang lebih kecil /
lebih mudah dibaca tetapi menghabiskan lebih banyak waktu. `0` berguna
ketika Anda ingin mengumpankan hasil QE langsung ke penulis ulang hilir
yang memiliki penyederhananya sendiri.

---

## InterpolationConfig — interpolasi Craig {#interpolationconfig-craig-interpolation}

**Pemilik**: `verum_smt::interpolation::InterpolationEngine`.

**Digunakan oleh**: verifikasi komposisional (memecah tujuan sulit
menjadi A ⇒ I, I ∧ B ⇒ ⊥), sintesis invarian-induktif (menggunakan
interpolan sebagai kandidat invarian).

| Bidang | Bawaan | Efek |
|-------|---------|--------|
| `algorithm` | `MBI` | Pilih: `McMillan` (berbasis bukti, terkuat), `Pudlak` (dual, terlemah), `Dual` (menggabungkan), `Symmetric` (menghindari bias McMillan/Pudlak), `MBI` (berbasis model, asli solver), `PingPong` / `Pogo` (khusus). |
| `strength` | `Balanced` | `Weakest` (Pudlák) / `Strongest` (McMillan) / `Balanced` / `ModelBased`. |
| `simplify` | `true` | Jalankan `simplify` pada hasil sebelum mengembalikan. |
| `timeout_ms` | `Some(5 000)` | Anggaran solver per interpolasi; `None` = tanpa batas (hanya untuk eksekusi luring). |
| `proof_based` | `false` | Direservasi untuk fallback berbasis bukti. |
| `model_based` | `true` | Direservasi untuk petunjuk fallback MBI. |
| `quantifier_elimination` | `true` | Ketika `false`, `project_onto_shared` milik MBI melewati QE dan mengembalikan formula asli. Kebenaran McMillan (`A ⇒ I`) dipertahankan; paruh `I ∧ B ⇒ ⊥` menurun. |
| `max_projection_vars` | `100` | Tolak proyeksi MBI ketika himpunan eliminasi lebih besar — bersifat eksponensial pada beberapa teori. |

**Resep — heap besar**:

```toml
[verify.solver.interpolation]
algorithm            = "MBI"
quantifier_elimination = false   # ~30% pengurangan encoder
max_projection_vars  = 50        # berhenti lebih awal saat pembengkakan
```

---

## StaticVerificationConfig — batas / keamanan {#staticverificationconfig-bounds-safety}

**Pemilik**: `verum_smt::static_verification::StaticVerifier`.

**Digunakan oleh**: eliminasi pemeriksaan runtime pada waktu kompilasi
(dikontrol secara internal melalui `CompilerOptions` / `VerificationPhaseConfig.enable_bounds_elimination`).

| Bidang | Bawaan | Efek |
|-------|--------:|--------|
| `timeout_ms` | `30 000` | Waktu dinding global untuk keseluruhan pass pemverifikasi. |
| `constraint_timeout_ms` | `100` | Anggaran solver per kendala — memicu degradasi anggun (kendala tetap berada di CFG runtime alih-alih dieliminasi). |
| `enable_proofs` | `true` | Minta pembuatan bukti dari solver. |
| `enable_unsat_cores` | `true` | Ekstrak inti tak-terpenuhi minimal untuk diagnostik. |
| `minimize_cores` | `true` | Beriterasi untuk menemukan inti *minimal* (lebih mahal). |
| `enable_caching` | `true` | Pencarian cache bukti lintas eksekusi. |
| `max_cache_size` | `10 000` | Batas LRU pada cache bukti. |
| `enable_parallel` | `false` | Direservasi — konteks adaptor-solver saat ini belum bersifat Send/Sync. |
| `num_workers` | `cpus().max(4)` | Direservasi. Dibawah-batasi pada 4, sehingga mesin 2-inti tetap mencatat 4. |
| `auto_tactics` | `true` | Gunakan pemilihan taktik otomatis solver saat mengonstruksi solver. |
| `memory_limit_mb` | `Some(4096)` | Plafon memori tingkat-proses — lihat [disiplin cakupan parameter](#parameter-scope-discipline) untuk mengetahui mengapa ini bersifat global, bukan per solver. |

---

## Mesin titik tetap — klausa Horn dan relasi rekursif {#fixedpoint-engine-horn-clauses-and-recursive-relations}

API integrasi Rust `verum_smt::fixedpoint::FixedPointEngine` memecahkan
klausa Horn terkendala (CHC) dan relasi rekursif di atas solver titik
tetap internal kompilator. Mendaftarkan suatu relasi memindahkan
deklarasinya ke mesin dan mengembalikan handle bersama. Deklarasi
tersebut mempertahankan tipe argumennya secara persis, termasuk lebar
bitvector dan sort bernama. Fakta mempertahankan nilai literal; klausa
Horn mengikat variabel yang dideklarasikan secara universal dan
mempertahankan kendalanya. `RecursivePredicate.vars`,
`DatalogRule.vars`, dan `CHC.vars` mendeklarasikan pengikat tersebut
secara eksplisit; konstanta simbolik yang tidak dideklarasikan ditolak.
Setiap premis dan penjaga rekursif berpartisipasi dalam implikasi.
Definisi rekursif divalidasi sepenuhnya sebelum aturannya dipasang.
Mendaftarkan relasi saja tidak menambahkan fakta apa pun. Oleh karena
itu, siklus rekursif tanpa benih tidak menurunkan apa pun dalam titik
tetap terkecil.

Untuk kueri keterterunan, `Sat` berarti atom yang dikuerikan mengikuti
dari aturan terdaftar, dan `Unsat` berarti tidak. `Unknown` bersifat
tidak konklusif; ia tidak boleh menyelesaikan kewajiban pembuktian. Atur
batas mesin dan sumber daya melalui parameter mesin agnostik-solver
yang diteruskan ke `set_params`. Jawaban solver bukanlah sertifikat bukti
yang diperiksa oleh kernel.

`validate_solution` memeriksa interpretasi usulan yang lengkap terhadap
setiap aturan asli, asersi latar belakang, dan properti global yang
diberikan. Setiap relasi memiliki parameter simbolik yang eksplisit dan
berbeda dalam urutan argumennya yang terdaftar. Tubuhnya harus berupa
formula teori bebas-kuantor di atas parameter tersebut; referensi
predikat rekursif, simbol tak terikat, dan definisi fungsi tersembunyi
ditolak. Interpretasi yang hilang atau tidak dikenal serta tipe argumen
yang tidak cocok merupakan kesalahan. Asersi latar belakang yang bernilai
false diperiksa sebagai kewajiban, bukan diasumsikan untuk membuat
setiap bukti menjadi hampa.

Validasi menggunakan solver baru dan hanya menerima ketika setiap
kewajiban yang dinegasikan bersifat tidak dapat terpenuhi.
`validate_solution_with_config` menerima `ContextConfig` untuk
pemeriksaan ini; hasil unknown mempertahankan alasannya sebagai
kesalahan. Penerimaan menetapkan overaproksimasi induktif, bukan titik
tetap terkecil maupun kebenaran program sumber. Jawaban kueri mentah
diekspos secara terpisah dan tidak dikonversi menjadi solusi kosong.
Tubuh predikat seperti `x >= 0` adalah properti dari keadaan relasi
tersebut, bukan invarian global tanpa syarat.

`RecursiveProgramVerifier.verify_recursive_program` memeriksa
`RecursiveProgram` eksplisit: deklarasi relasi, aturan Horn, dan nilai
`VerificationCondition` yang dikuantifikasi secara universal. Setiap
kondisi mengikat masukan, keluaran, dan variabel perantaranya, menentukan
hipotesis relasi yang dapat dijangkau serta kendala jalur, dan
menyatakan asersi yang diperlukan. Semua relasi didaftarkan sebelum
aturan, memungkinkan rekursi timbal balik. Definisi atau kondisi
keamanan yang hilang, relasi tak dikenal, variabel tak terikat, dan tipe
yang tidak cocok merupakan kesalahan; relasi yang sengaja dikosongkan
memerlukan aturan berpenjaga false yang eksplisit.

Pemverifikasi menurunkan negasi setiap asersi ke relasi pelanggaran baru.
Ia mengembalikan `Verified` hanya ketika setiap pelanggaran tidak dapat
dijangkau, atau `Refuted` beserta indeks kondisi yang gagal dan jawaban
backend mentah apa pun. Hasil unknown adalah kesalahan, termasuk
kehabisan sumber daya. Setiap pemanggilan menggunakan mesin baru sehingga
model sebelumnya dan pendaftaran yang gagal tidak dapat memengaruhi
pemeriksaan berikutnya. `verify_recursive_program_with_params` menerima
parameter mesin titik tetap dan sumber daya; pemanggilan bawaan
menggunakan algoritma CHC SPACER dan batas waktu verifikasi standar.

Ini adalah kebenaran parsial dari model yang diberikan. Pemanggil harus
membuktikan bahwa aturannya mencakup program aktual dan bahwa kondisinya
menyatakan kontrak yang dimaksud. Terminasi adalah pemeriksaan terpisah
di atas model pemanggilan-diri eksplisit dan fungsi peringkat; kedua
hasil tidak menetapkan kesesuaian sumber maupun menyediakan sertifikat
yang diperiksa oleh kernel.

Ini adalah API integrasi solver Rust, bukan anotasi sumber Verum.

---

## SubsumptionConfig — internal subtiping penyempurnaan {#subsumptionconfig-refinement-subtyping-internals}

**Pemilik**: `verum_smt::subsumption::SubsumptionChecker`.

| Bidang | Bawaan | Efek |
|-------|--------:|--------|
| `cache_size` | `10 000` | Batas LRU pada cache hasil. |
| Batas waktu per kueri | `100` ms | Anggaran verifikasi per kueri pada `SubsumptionConfig`. **Diperbarui secara dinamis** kapan pun `RefinementConfig.timeout_ms` atau `[verify].solver_timeout_ms` berubah sehingga anggaran baru segera berlaku. |

Ini adalah struct internal; Anda biasanya tidak mengonfigurasinya secara
langsung — `[verify].solver_timeout_ms` dan `RefinementConfig.timeout_ms`
merambat ke sini.

---

## Fungsi peringkat di atas transisi berpenjaga {#ranking-functions-over-guarded-transitions}

`verum_smt::ranking::RankingFunction::verify` menerima parameter simbolik
eksplisit, predikat domain, argumen penerus berpenjaga, dan
`ContextConfig`. Ia membuktikan bahwa domain mengimplikasikan peringkat
bilangan bulat non-negatif sekaligus kendala tambahan kandidat. Untuk
setiap transisi, domain dan penjaga jalur harus mengimplikasikan bahwa
argumen penerus simultan tetap berada di dalam domain dan secara ketat
menurunkan peringkat. Kendala tambahan tersebut dibuktikan, tidak pernah
diasumsikan untuk menyembunyikan contoh penyangkal.

Hanya `Unsat` dari setiap kewajiban yang dinegasikan yang dihitung
sebagai keberhasilan. `false` menyangkal peringkat kandidat; ia tidak
membuktikan nonterminasi. Solver `Unknown` dan model yang cacat
mengembalikan kesalahan. Parameter harus berupa konstanta simbolik yang
berbeda, dan setiap penerus harus memiliki sort yang persis sesuai.
Pengaturan sumber daya berlaku untuk setiap kewajiban.

`RecursiveProgramVerifier::verify_termination` menggunakan pemeriksa
yang sama dengan parameter eksplisit fungsi dan pemanggilan-diri
berpenjaga. Ini adalah API model Rust; keduanya tidak mensertifikasi
tubuh sumber arbitrer, sisi rekursif yang dihilangkan, rekursi timbal
balik, semantik luapan integer, atau pemutaran ulang kernel. Adaptor
sumber harus menyediakan setiap transisi yang relevan dan
memperhitungkan eksekusi di antaranya.


### Memeriksa tubuh perulangan terstruktur {#checking-structured-loop-bodies}

`verify_loop_invariant_with_precondition` memeriksa predikat masuk
eksplisit, invarian, tubuh, kondisi keluar, dan paskakondisi.
Inisialisasi harus mengikuti dari predikat masuk dan tipe skalar yang
dideklarasikan. Pelestarian memeriksa invarian pada keadaan penerus
aktual, dan kecukupan keluar memeriksa paskakondisi.
`verify_termination_in_domain` menggunakan penurunan tubuh yang sama dan
pemverifikasi peringkat bersama untuk membuktikan nonnegativitas,
ketertutupan domain, dan penurunan ketat. Pemanggil juga harus
membuktikan masuk ke domain yang diberikan.

Tubuh yang didukung terdiri atas ekspresi `Int` dan `Bool`, penugasan
sekuensial, ikatan lokal bercakupan polos, blok, dan cabang bersyarat.
Setiap penugasan membaca keadaan sebelumnya. Cabang bergabung melalui
ekspresi bersyarat bertipe, mempertahankan kedua jalur tanpa
mengenumerasi kombinasi jalur; ekor blok dan ikatan yang dibayangi
mempertahankan makna leksikalnya. Penjumlahan, pengurangan, perkalian,
dan negasi yang dieksekusi harus tetap berada dalam batas 64-bit
bertanda pada setiap langkah perantara. Kondisi cabang dan hubung-singkat
Boolean menjaga kewajiban keamanan ini. Term spesifikasi menggunakan
aritmetika bilangan bulat matematis di atas keadaan sumber yang
dibatasi.

Nama yang tidak dikenal, tipe yang tidak kompatibel, dan efek yang tidak
didukung mengembalikan kesalahan. Pemanggilan, mutasi referensi atau
agregat, perulangan bersarang, transfer kendali dini, penjaga pola,
pembagian, sisa bagi, dan operasi bitwise memerlukan semantik tambahan
dan ditolak. API warisan `verify_loop_invariant` tidak menyediakan
asumsi masuk di luar tipe; `verify_termination` tidak menyediakan
pembatasan domain maupun kondisi keluar. Keduanya tidak menyimpulkan
asumsi yang hilang dari kandidat invarian atau peringkat. API Rust ini
memverifikasi fragmen AST yang didukung; mereka tidak mensertifikasi
keluaran kompilator arbitrer atau menghasilkan sertifikat kernel.


### Kondisi bingkai skalar {#scalar-frame-conditions}

`verify_frame_condition_with_precondition` menggunakan transisi sumber
terperiksa yang sama untuk membuktikan bahwa setiap variabel keadaan di
luar daftar `modifies` memiliki nilai aslinya saat kembali. Ia memeriksa
keseluruhan tubuh, termasuk blok bersarang, cabang, variabel lokal
bercakupan, dan keamanan aritmetika perantara. API kenyamanan
`verify_frame_condition` hanya mengasumsikan tipe yang dideklarasikan
saat masuk. Nama yang tidak dikenal dalam daftar `modifies` adalah
kesalahan, dan membiarkan setiap variabel berubah tidak melewati
validasi tubuh. Hanya kewajiban yang terbukti yang berhasil; contoh
penyangkal dan hasil solver yang tidak konklusif adalah kesalahan.

Ini adalah bingkai paskakeadaan untuk fragmen skalar yang didukung.
Penulisan sementara yang diikuti pemulihan dapat memenuhinya. Ini bukan
jaminan jejak penulisan, aliasing heap, atau interferensi konkuren;
pemanggilan dan efek memori memerlukan semantik terperiksa tersendiri
sebelum API ini dapat menerimanya.

---

## BisimulationConfig — ekuivalensi koinduktif {#bisimulationconfig-coinductive-equivalence}

**Pemilik**: `verum_smt::coinductive::BisimulationChecker`.

**Cakupan**: pemeriksa observasi tingkat-ekspresi Rust. Skema tipe
sumber saja tidak dapat menetapkan titik tetap terbesar atau
produktivitas.

| Bidang | Bawaan | Efek |
|-------|--------:|--------|
| `max_depth` | `100` | Batas keras pada pembukaan destruktor rekursif. Kehabisan mengembalikan `Unknown`. |
| `timeout_ms` | `30 000` | Anggaran solver per kueri. |
| `generate_counterexamples` | `true` | Ketika `false`, biarkan slot contoh penyangkal sebagai `None` untuk menghemat pekerjaan pemformatan — berguna bila Anda hanya memerlukan jawaban boolean. |
| `infinite_strategy` | `BoundedUnfolding` | `BoundedUnfolding` memeriksa observasi berhingga; kehabisan bersifat tidak konklusif. `CoinductiveHypothesis` tidak dapat menyelesaikan observasi rekursif yang belum terselesaikan. `GreatestFixpoint` memerlukan model yang terselesaikan dan mengembalikan hasil unknown pada API ekspresi-saja. `Hybrid` mempertahankan keterbatasan ini. |

### Koinduksi di atas model bertipe {#coinduction-over-a-typed-model}

`verum_smt::coinductive::CoinductionModel` memeriksa relasi kandidat
`R` di atas keadaan simbolik berpasangan. Representasi keadaan kiri dan
kanan boleh memiliki sort yang berbeda; setiap keadaan awal dan penerus
harus mempertahankan sort sisinya. Setiap pasangan observasi harus
memiliki sort yang cocok.

Model menyediakan keadaan awal, pasangan observasi, dan pasangan penerus.
`verify(ContextConfig)` menyelesaikan kewajiban-kewajiban ini:

1. Pasangan awal termasuk dalam `R`.
2. Setiap pasangan di `R` memiliki observasi yang sama, untuk **setiap**
   pasangan observasi.
3. Setiap pasangan penerus dari setiap pasangan di `R` termasuk dalam `R`.

Bersama-sama, dua kewajiban terakhir menyatakan `R ⊆ F(R)`, di mana `F`
mengonjungsikan kesamaan observasi dengan keanggotaan semua pasangan
penerus dalam argumen relasinya. Argumen tersebut hanya muncul secara
positif, sehingga `F` bersifat monoton. Koinduksi kemudian memberikan
keanggotaan pasangan awal dalam titik tetap terbesar dari `F`. Ekspresi
dapat bergantung pada kedua keadaan simbolik: ini adalah model dari
perilaku gabungan keduanya, bukan asumsi implementasi yang independen.

Setiap kewajiban diperiksa dengan menanyakan apakah negasinya dapat
terpenuhi. Hanya `Unsat` yang menyelesaikannya. `CandidateRefuted`
mengidentifikasi kewajiban yang gagal dan menyertakan contoh penyangkal
solver bila tersedia; kandidat yang gagal tidak membuktikan bahwa
keadaan awal tidak ekuivalen. `Unknown` tetap tidak konklusif, dan
kebijakan sumber daya yang dikonfigurasi berlaku pada setiap kueri
solver.

Hal ini menetapkan suatu teorema tentang model yang diberikan.
Menghubungkan observasi dan penerus ke eksekusi sumber aktual,
membuktikan produktivitas, dan memutar ulang bukti di kernel pembuktian
Verum adalah kewajiban terpisah. Pemeriksa ekspresi-saja tidak membangun
korespondensi tersebut secara otomatis.

---

## SepLogicConfig — logika pemisahan {#seplogicconfig-separation-logic}

**Pemilik**: `verum_smt::separation_logic::SepLogicEncoder`.

**Digunakan oleh**: verifikasi bentuk heap (linked list, pohon,
predikat graf).

| Bidang | Bawaan | Efek |
|-------|--------:|--------|
| `entailment_timeout_ms` | `5 000` | Anggaran solver per entailment. |
| `max_unfolding_depth` | `10` | Batas pada pembukaan predikat rekursif (`ListSeg`, `TreePred`). |
| `enable_frame_inference` | `true` | Menggerbangi `infer_frame`; ketika `false`, mengembalikan kegagalan bertipe sehingga pemanggil yang hanya memerlukan validitas entailment melewati komputasi residual (~30% pengurangan encoder pada heap besar). |
| `enable_symbolic_execution` | `true` | Direservasi — fitur belum diaktifkan secara bawaan di encoder. |
| `enable_caching` | `true` | Direservasi — infrastruktur cache pengodean sudah ada tetapi belum dibaca. |

---

## UnsatCoreConfig — ekstraksi inti minimal {#unsatcoreconfig-minimal-core-extraction}

**Pemilik**: `verum_smt::unsat_core::UnsatCoreExtractor`.

**Digunakan oleh**: pelaporan kesalahan tipe penyempurnaan (klausa mana
yang bertentangan?), debugging pencarian bukti.

| Bidang | Bawaan | Efek |
|-------|--------:|--------|
| `minimize` | `true` | Beriterasi untuk menemukan inti *minimal*. |
| `quick_extraction` | `false` | Tukar minimalitas demi kecepatan — kembalikan inti tak-terpenuhi pertama yang ditemukan solver. |
| `max_iterations` | `100` | Batas pada jumlah iterasi minimalisasi. |
| `timeout_ms` | `Some(10 000)` | Anggaran solver per ekstraksi — digabungkan ke dalam `Params` yang sama yang menyetel `unsat_core: true`. |
| `proof_based` | `false` | Gunakan API bukti solver alih-alih pelacakan asumsi — lebih lambat tetapi lebih presisi. |

---

## ParallelConfig — portofolio + cube-and-conquer {#parallelconfig-portfolio-cube-and-conquer}

**Pemilik**: `verum_smt::parallel::ParallelSolver`.

**Digunakan oleh**: mode `@verify(thorough)` dan `@verify(certified)` —
beberapa worker solver berlomba untuk menyelesaikan tujuan yang sama.

| Bidang | Bawaan | Efek |
|-------|--------:|--------|
| `num_workers` | `cpus()` | Jumlah utas worker. |
| `strategies` | `default_strategies()` | Daftar strategi per worker (logika, taktik, seed). |
| `timeout_ms` | `Some(30 000)` | Batas waktu global. |
| `enable_sharing` | `true` | **Gerbang lebih luas** — harus bernilai true untuk *segala* pertukaran lintas-worker. |
| `enable_lemma_exchange` | `true` | Gerbang per fitur; efektif hanya ketika `enable_sharing` juga bernilai true. |
| `race_mode` | `true` | Yang pertama selesai menghentikan yang lain. |
| `lemma_exchange_interval_ms` | `500` | Seberapa sering worker bertukar klausa yang dipelajari. |
| `max_lemmas_per_exchange` | `10` | Batas ukuran muatan per putaran. |
| `enable_cube_and_conquer` | `false` | Pemartisian ruang pencarian. |
| `cubes_per_worker` | `4` | Target partisi. |

**Resep — verifikasi deterministik**:

```toml
[verify.solver.parallel]
enable_sharing  = false   # tanpa pertukaran silang
race_mode       = false   # semua worker selesai; hasil stabil
num_workers     = 1       # utas tunggal untuk keterulangan penuh
```

---

## OptimizerConfig — MaxSAT / Pareto {#optimizerconfig-maxsat-pareto}

**Pemilik**: `verum_smt::optimizer::MaxSATSolver` / `verum_smt::optimizer::ParetoOptimizer` (subsistem optimization-modulo-theories).

**Digunakan oleh**: optimization-modulo-theories (penyempurnaan
upaya-terbaik, pemecahan kendala-lunak berbobot).

| Bidang | Bawaan | Efek |
|-------|---------|--------|
| `incremental` | `true` | Menggerbangi manipulasi cakupan `push` / `pop`. Ketika `false`, push/pop menjadi tanpa-operasi (berpasangan sehingga tumpukan tetap seimbang). |
| `max_solutions` | `Some(100)` | Batas untuk enumerasi front Pareto. Tidak tanpa batas — front yang lebih lebar dari 100 akan dipotong. |
| `timeout_ms` | `Some(30 000)` | Anggaran solver per kueri. |
| `enable_cores` | `true` | Ekstrak inti tak-terpenuhi untuk debugging kendala lunak. |
| `method` | `Lexicographic` | `Lexicographic` (terprioritas) / `Pareto` (frontier) / `Independent` / `Box` (kotak pembatas). |

---

## CacheConfig — cache hasil verifikasi {#cacheconfig-verification-result-cache}

**Pemilik**: `verum_smt::verification_cache::VerificationCache`.

**Digunakan oleh**: penggunaan ulang hasil SMT lintas build (`.verum/verify-cache`).

| Bidang | Bawaan | Efek |
|-------|--------:|--------|
| `max_size` | `2 000` | Batas entri. |
| `max_size_bytes` | `524_288_000` (`500 MB`) | Batas memori (`u64` byte). |
| `ttl` | `{ secs = 2_592_000, nanos = 0 }` (`30 days`) | Kedaluwarsa hasil (tabel TOML `std::time::Duration`). |
| `statistics_driven` | `true` | Ketika `false`, cache semuanya. Ketika `true`, gerbangi penyisipan berdasarkan statistik solver. |
| `min_decisions_to_cache` | `1 000` | ≥ sekian keputusan SMT → cache. |
| `min_conflicts_to_cache` | `100` | ≥ sekian konflik → cache. |
| `min_solve_time_ms` | `100` | ≥ sekian waktu berlalu → cache. |
| `distributed_cache` | `None` | Tabel `DistributedCacheConfig` opt-in (`{ s3_url, cache_dir, trust, verify_signatures }`); untuk string URL langsung gunakan `[verify].distributed_cache` tingkat atas. |

Caching berbasis statistik hanya aktif untuk pemanggil yang melewati
`VerificationCache::insert_with_stats`. Jalur bawaan `get_or_verify`
menggunakan `insert` tanpa syarat, sehingga ambang statistik di atas
hanya berlaku ketika pemanggil secara eksplisit menyediakan statistik.

---

## Disiplin cakupan parameter {#parameter-scope-discipline}

Lapisan SMT memiliki tiga cakupan parameter berbeda yang **tidak dapat
dipertukarkan** — bahkan untuk kunci parameter yang sama:

| Cakupan | Mekanisme | Persistensi |
|-------|-----------|-------------|
| Global | Parameter runtime global-proses | Seluruh proses; pemanggilan terbaru menang. |
| Konteks | Opsi konstruksi konteks verifikasi | Diterapkan saat konteks baru diinisialisasi. |
| Kueri | Parameter solver per kueri | Tercakup dalam satu pemanggilan pemeriksaan tunggal. |

Penempatan cakupan terverifikasi per kontrol verifikasi:

| Kontrol | Global | Konteks | Kueri |
|---------|:------:|:-------:|:-----:|
| Plafon memori (`memory_limit_mb`) | Didukung | Diabaikan | Salah merutekan kueri |
| Seed keterulangan | Didukung | Parsial | Didukung |
| Pemilihan taktik otomatis (`auto_tactics`) | Didukung | Didukung | Tidak didukung |
| Pembuatan bukti (`enable_proofs`) | Didukung | Didukung | Tidak didukung |
| Batas waktu (`timeout_ms`) | Parsial | Didukung | Didukung |
| Ekstraksi inti tak-terpenuhi (`enable_unsat_cores`) | Tidak didukung | Didukung | Didukung — harus digabungkan ke dalam batch parameter yang sama dengan batas waktu |
| Strategi kuantor | t/a | t/a | Didukung (opsi per kueri) |

:::warning{title="Jangan percaya intuisi Anda"}
Parameter yang terlihat dapat disetel di cakupan mana pun sering kali
sebenarnya tidak bisa. Perilaku abai-diam adaptor berarti pilihan yang
keliru menghasilkan mode kegagalan "konfigurasi tampak bekerja" yang
baru muncul di bawah beban berat (`memory_max_size` adalah contoh
kanoniknya: menyetelnya pada `Config` membiarkan build berhasil tetapi
adaptor mengabaikan batasnya; menyetelnya pada `Solver` membuat adaptor
salah merutekan kueri yang mudah).

Jika Anda menambahkan parameter baru ke pemverifikasi, **verifikasi
secara empiris** di setiap cakupan sebelum melakukan commit. Rangkaian
pengujian kesesuaian pemverifikasi mencakup pengujian regresi untuk
setiap parameter yang telah dikabelkan dengan cara ini.
:::

### Pemanggilan parameter solver bersifat destruktif {#solver-parameter-calls-are-destructive}

Jebakan halus di batas adaptor: menerapkan suatu himpunan parameter ke
instans solver yang sedang berjalan akan *mengganti* status parameternya
saat ini. Pemverifikasi menggabungkan setiap setelan per solver ke dalam
satu penerapan batch per kueri, sehingga dua pemanggilan yang berdekatan
tidak dapat secara tidak sengaja menghapus pengaturan satu sama lain.
Rangkaian pengujian kesesuaian memiliki pengujian regresi yang mengunci
perilaku penggabungan ini.

---

## Alur kerja umum {#common-workflows}

### Sensitif latensi (IDE / saat mengetik) {#latency-sensitive-ide-on-type}

```toml
[verify.profiles.dev]
default_strategy  = "fast"
solver_timeout_ms = 2_000

[verify.solver.qe]
timeout_ms        = 500
simplify_level    = 1        # lebih murah

[verify.solver.cache]
max_size          = 100_000  # jendela penggunaan ulang lebih besar
ttl               = { secs = 604_800, nanos = 0 }  # 7 hari (tabel std::time::Duration; atau setel [verify].cache_ttl = "7d")
```

### Build CI / produksi {#ci-production-builds}

```toml
[verify.profiles.ci]
default_strategy  = "thorough"
solver_timeout_ms = 15_000
total_budget      = "120s"

[verify.solver.static]
auto_tactics      = false    # hilangkan non-determinisme heuristik
memory_limit_mb   = 16_384

[verify.solver.parallel]
enable_sharing    = false    # determinisme
race_mode         = false
num_workers       = 1
```

### Debugging bukti mendalam {#deep-proof-debugging}

```toml
[verify.solver.unsat_core]
minimize          = true
proof_based       = true     # lambat tetapi presisi
timeout_ms        = 60_000

[verify.solver.optimizer]
incremental       = false    # tanpa penggunaan ulang cakupan — status bersih per kueri
```

### Ultra-konservatif (rilis / artefak bersertifikat) {#ultra-conservative-release-certified-artefacts}

```toml
[verify]
default_strategy   = "certified"
solver_timeout_ms  = 60_000
fail_on_divergence = true

[verify.solver.static]
enable_proofs      = true

[verify.solver.parallel]
enable_sharing     = false
race_mode          = false

[verify.solver.unsat_core]
proof_based        = true
```

---

## Telemetri & inspeksi {#telemetry-inspection}

Setelah build dengan `verum build --smt-stats` atau eksekusi `verum verify`,
periksa apa yang sebenarnya dicapai oleh setiap pengaturan:

```bash
verum smt-stats              # mudah dibaca manusia
verum smt-stats --json       # mudah dibaca mesin
verum smt-stats --reset
```

Keluarannya mencakup total tujuan, waktu penyelesaian rata-rata dan total,
hasil, jumlah pengiriman strategi, kesehatan validasi silang, serta jumlah
tujuan per teori, persentase terselesaikan, dan milidetik rata-rata. Gunakan
itu untuk memvalidasi bahwa perubahan penyetelan memberikan efek yang
diharapkan sebelum melakukan commit pada manifes.

---

## Lihat juga {#see-also}

- **[Arsitektur → Integrasi SMT](/id/docs/architecture/smt-integration)** —
  bagaimana konfigurasi mengalir dari sesi ke solver.
- **[Referensi → verum.toml](/id/docs/reference/verum-toml)** —
  skema `[verify]` lengkap.
- **[Verifikasi → Perutean SMT](./smt-routing.md)** —
  logika pemilihan backend per teori.
- **[Verifikasi → Kinerja](./performance.md)** —
  pertukaran biaya / kelengkapan di seluruh strategi.
- **[Verifikasi → Alur kerja CLI](./cli-workflow.md)** —
  penimpaan per pemanggilan dan manajemen anggaran.
