---
sidebar_position: 6
title: Verum.toml
description: "Dokumentasi Verum: Verum.toml."
locale: "id"
canonicalId: "reference/verum-toml"
canonicalSha256: "60ae6bf3123cb333"
slug: "/id/docs/reference/verum-toml"
---

# `Verum.toml` — Referensi Manifes {#verum-toml-manifest-reference}

Manifes proyek kanonis adalah `Verum.toml`. CLI juga membaca ejaan lama
`verum.toml`, dan memprioritaskan berkas kanonis apabila keduanya ada.
Pembuatan kerangka proyek (*scaffolding*) masih menuliskan ejaan huruf kecil.
Simpan satu manifes per proyek.

Halaman ini menjelaskan skema CLI host.
[API `core.cog.manifest`](/id/docs/stdlib/cog#manifest) di sisi Verum
memiliki skema terpisah dan bukan merupakan pengurai yang digunakan oleh CLI host.

## Mulai cepat {#quick-start}

Modelkan pengaturan profil dev dan rilis dalam kode Verum di samping manifes
`Verum.toml` proyek Anda:

```verum
type BuildProfile is Dev | Release;

fn opt_level(profile: BuildProfile) -> Int {
    match profile {
        BuildProfile.Dev => 0,
        BuildProfile.Release => 3,
    }
}

fn main() {
    assert_eq(opt_level(BuildProfile.Dev), 0);
    assert_eq(opt_level(BuildProfile.Release), 3);
    print(f"verum-toml ok: release O{opt_level(BuildProfile.Release)}");
}
```

## Contoh minimal {#minimal-example}

```toml
[cog]
name    = "my-project"
version = "0.1.0"

[language]
profile = "application"
```

## `[cog]` — identitas paket {#cog-package-identity}

```toml
[cog]
name        = "my-project"           # wajib
version     = "0.1.0"                # wajib
authors     = ["Alice <a@example.com>"]
description = "Deskripsi singkat"
license     = "MIT OR Apache-2.0"
homepage    = "https://example.com"
repository  = "https://github.com/me/my-project"
keywords    = ["web", "async"]
categories  = ["network"]
```

Bagian `[cog]` hanya digunakan untuk metadata. `edition`, `profile`,
`rust-min`, `readme`, `documentation`, dan `verification` **bukan**
bidang yang dikenali — konsep yang bersangkutan berada di bagian-bagian
di bawah ini.

## `[language]` — profil bahasa {#language-language-profile}

```toml
[language]
profile = "application"          # application | systems | research
```

| Profil | Unsafe | Tipe dependen | Target pengguna |
|--------|--------|---------------|-----------------|
| `application` (bawaan) | ✗ | ikut serta (*opt-in*) | ~80% pengguna — tanpa `unsafe`, penyempurnaan + pemeriksaan runtime |
| `systems`              | ✓ | ✓ | alokator, penggerak (*driver*), kode OS |
| `research`             | ✗ | ✓ + verifikasi wajib | kode padat pembuktian (pembuktian formal, tanpa `unsafe`) |

## `[dependencies]`, `[dev_dependencies]`, `[build_dependencies]` {#dependencies-devdependencies-builddependencies}

```toml
[dependencies]
serde  = "1.4"
tokio  = { version = "2.0", features = ["rt"] }
mylib  = { path = "../mylib" }
data   = { git = "https://github.com/me/data", rev = "abc123" }

[dev_dependencies]
criterion = "0.5"

[build_dependencies]
codegen = "0.2"
```

Perhatikan ejaan menggunakan **garis bawah**: `dev_dependencies`, bukan
`dev-dependencies`.

Bidang dependensi terperinci: `version`, `path`, `git`, `branch`, `tag`,
`rev`, `features`, `optional`, dan `default-features` (alias `default_features`).
Bidang yang tidak dikenal akan ditolak, termasuk `ipfs`, `registry`, `package`,
dan `workspace`.

Untuk publikasi sumber, setiap entri di `[dependencies]` memerlukan persyaratan
versi yang eksplisit dan valid. Entri terperinci mempertahankan daftar fitur dan
kedua opsi Boolean. Bidang sumber (`path`, `git`, `branch`, `tag`, `rev`)
ditolak meskipun versi disertakan; publikasi tidak menulis ulang bidang-bidang
tersebut. Nilai `"*"` yang eksplisit diterima, sedangkan versi yang tidak ada
merupakan galat. Lihat
[Paket cog](/id/docs/tooling/cog-packages#dependencies).

### Persyaratan versi {#version-requirements}

Publikasi menerima persyaratan versi yang kompatibel dengan Cargo.

- `"1.4"` — `^1.4` (`>= 1.4.0, < 2.0.0`).
- `"=1.4.2"` — tepat 1.4.2.
- `"~1.4.2"` — `>= 1.4.2, < 1.5.0`.
- `">=1.4, <2.0"` — rentang eksplisit.
- `0` dan `^0` menerima versi `0.x` yang stabil. `^0.0` menerima versi `0.0.x` yang stabil.

Tentukan satu wildcard (`*`, `x`, atau `X`) atau hingga 32 perbandingan yang
dipisahkan oleh koma. Semua perbandingan harus terpenuhi. Spasi ASCII diizinkan
di sekitar operator dan koma. String kosong, `||`, dan `>=1.4 <2.0` tidak valid.
Lihat [pencocokan prarilis](/id/docs/stdlib/base#version-requirements).

## `[features]` {#features}

```toml
[features]
default = ["std", "tls"]
std     = []
tls     = ["openssl"]
gpu     = ["opencl"]
```

CLI menerima `verum build --features gpu` dan `--all-features`. Publikasi
mempertahankan deklarasi fitur dan opsi dependensi. Aktivasi dependensi
opsional di sisi konsumen, fitur bawaan, dan penyatuan fitur transitif belum
terintegrasi sepenuhnya; mendeklarasikan bidang-bidang ini tidak menjamin bahwa
semua sisi dependensi akan dipilih dengan benar.

## `[build]` — pengaturan build dasar {#build-basic-build-settings}

```toml
[build]
# Pengaturan aktif
windows_subsystem = "console"        # console | gui (hanya Windows PE; CLI --windows-subsystem menimpa)
strict_codegen    = false            # promosikan pelompatan longgar kelas-bug menjadi galat keras (--strict-codegen menimpa)

# Pengaturan prospektif (diurai & divalidasi, belum terhubung ke alur build)
target            = "native"         # kontrol aktif: [llvm].target_triple atau CLI --target
opt_level         = 2                # kontrol aktif: [profile.<dev|release>].opt_level
incremental       = true             # prospektif
lto               = false            # kontrol aktif: [linker].lto atau CLI --lto
codegen_units     = 16               # prospektif
panic             = "unwind"         # prospektif (unwind | abort)
```

:::note{title="Bidang [build] aktif vs. prospektif"}
Hanya `windows_subsystem` dan `strict_codegen` di bawah `[build]` yang terhubung
ke dalam alur build. Bidang lainnya (`target`, `opt_level`, `incremental`,
`lto`, `codegen_units`, dan `panic`) diurai serta divalidasi oleh pemuat manifes,
yang memancarkan diagnostik debug saat ditetapkan ke nilai non-bawaan, tetapi
belum memengaruhi pembuatan kode. Gunakan `[llvm].target_triple` / `--target`,
`[profile.<dev|release>].opt_level`, dan `[linker].lto` /
`--lto` untuk kontrol aktif.
:::

`windows_subsystem` mengontrol apakah berkas eksekusi Windows PE mengalokasikan
jendela konsol saat startup (`/SUBSYSTEM:CONSOLE` vs `/SUBSYSTEM:WINDOWS`) dan
diabaikan pada target non-Windows. Urutan prioritasnya adalah `--windows-subsystem`,
lalu `[build].windows_subsystem`, lalu atribut tingkat sumber `@gui` / `@console`
pada `fn main`, lalu `console`.

`strict_codegen = true` mempromosikan pelompatan longgar kelas-bug selama
penurunan VBC (bytecode Verum) menjadi galat build keras sambil tetap menoleransi
pelompatan yang tak tereduksi. Urutan prioritasnya adalah `VERUM_STRICT_CODEGEN=1`,
lalu `--strict-codegen`, lalu `[build].strict_codegen`, lalu `false`.

## `[profile.dev]`, `[profile.release]`, `[profile.test]`, `[profile.bench]` {#profile-dev-profile-release-profile-test-profile-bench}

Penimpaan per profil. Tersedia empat sub-tabel—`[profile.dev]`,
`[profile.release]`, `[profile.test]`, dan `[profile.bench]`—masing-masing memuat
sepuluh kunci opsional yang sama:

```toml
[profile.release]
tier             = "1"               # "0" interpreter | "1" aot (alias diterima)
verification     = "certified"       # lihat tabel "tingkat verifikasi" di bawah
opt_level        = 3                 # 0..3
debug            = false
debug_assertions = false
overflow_checks  = false
lto              = true
incremental      = false
codegen_units    = 1                 # abaikan untuk menggunakan pilihan kompilator
cbgr_checks      = "optimized"       # all | optimized | proven | audit-points
```

`tier` menerima string `"0"`, `"interpreter"`, `"interp"` untuk mode
interpreter dan `"1"`, `"aot"`, `"release"`, `"native"` untuk AOT.
`cbgr_checks` menggunakan kebab-case, selaras dengan
[model referensi tiga tingkat](/id/docs/language/cbgr):
`optimized` memungkinkan analisis pelolosan (*escape analysis*) menghilangkan
pemeriksaan yang dapat dibuktikan aman, `proven` hanya memeriksa hal yang tidak
dapat dibuktikan, dan `audit-points` membatasi pemeriksaan hanya pada titik
batas. Setiap kunci dan setiap sub-tabel bersifat opsional; ketiadaan
`[profile.release]` akan kembali menggunakan bawaan rilis kompilator.

### Tingkat verifikasi — tangga tiga belas strategi {#verification-levels-fourteen-strategy-ladder}

Bidang `verification` pada setiap sub-tabel `[profile.*]` menerima salah satu
dari empat belas string huruf kecil: tiga belas strategi verifikasi yang diterima
oleh tata bahasa ditambah sentinel `none` yang hanya ada di sisi perkakas. Strategi
diurutkan pada tangga ordinal-ν yang monoton ketat sehingga promosi selalu
diperiksa dalam satu arah (longgar → ketat).

Karena `VerificationLevel` dideserialisasi dengan nama varian huruf kecil
(tanpa garis bawah), `[profile.*].verification` mengeja ketiga strategi
multi-kata tanpa garis bawah (`complexitytyped`, `coherentstatic`,
`coherentruntime`), sedangkan atribut `@verify(...)` tingkat sumber
menggunakan ejaan bergaris bawah dari tata bahasa
(`complexity_typed`, `coherent_static`, `coherent_runtime`).
`[verify].default_strategy` memvalidasi terhadap sembilan strategi
pemecah/verifikasi (`runtime`, `static`, `formal`, `proof`, `fast`,
`thorough`, `reliable`, `certified`, `synthesize`) dan menolak
`complexity_typed`, `coherent_static`, `coherent_runtime`, serta `coherent`.

| `[profile.*].verification` | Ejaan `@verify(...)` | Ordinal-ν | Strategi | Kapan dipilih |
|----------------------------|----------------------|:---------:|----------|---------------|
| `none` | *(khusus perkakas)* | — | Tidak diperiksa (sentinel khusus perkakas — tidak berkorespondensi dengan atribut `@verify(...)`) | Tidak pernah dipilih otomatis; hanya lewat penimpaan eksplisit. |
| `runtime` | `runtime` | 0 | Asersi runtime; tanpa bukti formal | Bawaan untuk profil `application`. |
| `static` | `static` | 1 | Aliran data (*dataflow*) + CBGR | Penyempurnaan yang mudah diputuskan tanpa SMT. |
| `fast` | `fast` | 2 | Perute kapabilitas (*capability router*) dengan batas waktu diperpendek (≤ 100 ms / target) | Toleran terhadap UNKNOWN; pengembangan iteratif. |
| `complexitytyped` | `complexity_typed` | < ω (n) | Verifikasi aritmetika terbatas (V₀ / V₁ / S¹₂ / V_NP / V_PH / IΔ₀); waktu polinomial; CI ≤ 30 dtk | Protokol kripto, waktu nyata (*real-time*), terbenam (*embedded*). |
| `formal` | `formal` | ω | Verifikasi SMT penuh (strategi bawaan) | `dev` bawaan untuk profil `research`. |
| `proof` | `proof` | ω + 1 | Blok taktik pengguna + pemeriksaan ulang kernel (mendominasi SMT; mendukung induksi) | Teorema / lema fondasional. |
| `thorough` | `thorough` | ω · 2 | Perlombaan portofolio dengan batas waktu diperpanjang; wajib `decreases` / `invariant` / `frame` | Menangkap spesifikasi yang terlewat. |
| `reliable` | `reliable` | ω · 2 + 1 | `thorough` + kesepakatan lintas pemecah (*cross-solver*): dua adaptor harus sama-sama menghasilkan UNSAT | UNKNOWN jika tidak sepakat. |
| `certified` | `certified` | ω · 2 + 2 | `reliable` + materialisasi sertifikat + ekspor multi-format | `release` bawaan untuk profil `research`; wajib untuk ekspor `.verum-cert` (Coq / Lean / Dedukti / Metamath). |
| `coherentstatic` | `coherent_static` | ω · 2 + 3 | Koherensi operasional lemah — α-cert + klaim-ε simbolik; polinomial dalam `\|P\|·\|φ\|`; CI ≤ 60 dtk | Cadangan produksi untuk kode yang mewajibkan koherensi. |
| `coherentruntime` | `coherent_runtime` | ω · 2 + 4 | Koherensi operasional hibrida — α-cert + pemantau-ε runtime; dibatasi jejak; CI ≤ 5 mnt | Koherensi hibrida; pemantauan runtime dapat diterima. |
| `coherent` | `coherent` | ω · 2 + 5 | Koherensi operasional ketat — pemeriksaan dua arah α/ε; eksponensial tunggal; CI ≤ 30 mnt | Kode keselamatan kritis yang mewajibkan koherensi operasional penuh. |
| `synthesize` | `synthesize` | ≤ ω · 3 + 1 | Pencarian bukti terbalik (sintesis); lubang diisi adaptor SyGuS yang dikirim perute kapabilitas | Biaya tidak terbatas — hanya dengan ikut serta (*opt-in*). |

**Arah** — `@verify(proof)` pada fungsi yang dikompilasi di bawah
`@verify(runtime)` selalu diterima (longgar → ketat, monoton dalam
ordinal-ν). Kebalikannya memerlukan pembuktian ulang dan ditolak oleh
tahap inferensi tingkat (*level-inference pass*).

Lihat [Verifikasi bertahap](/id/docs/verification/gradual-verification)
untuk pengurutan koordinat-ν selengkapnya, tabel pengiriman perute kapabilitas,
serta kompromi biaya / kelengkapan tiap strategi.

## `[verify]` — verifikasi formal {#verify-formal-verification}

```toml
[verify]
# Perilaku dasar
default_strategy      = "formal"          # runtime | static | fast | formal |
                                          # proof | thorough | reliable | certified | synthesize
solver_timeout_ms     = 10_000
enable_telemetry      = true              # tulis .verum/state/smt-stats.json
persist_stats         = true
fail_on_divergence    = true              # prospektif: diurai & divalidasi, belum terhubung

# Pengaturan anggaran / pemrofilan — lihat `docs/verification/performance.md` dan
# `docs/verification/cli-workflow.md` untuk alur kerjanya.
total_budget            = "120s"          # gagalkan build bila melewati waktu jam-dinding ini
slow_threshold          = "5s"            # tandai fungsi yang lebih lambat dari ini
profile_slow_functions  = true            # aktifkan profiler bila --profile diberikan
profile_threshold       = "1s"            # hanya profilkan fungsi yang melewati batas ini

# Tembolok pada diska
cache_dir               = ".verum/verify-cache"
cache_max_size          = "500MB"
cache_ttl               = "30d"           # keluarkan entri yang lebih lama dari ini

# Tembolok CI bersama — S3 atau Redis, membaca + menulis bukti antar eksekusi.
distributed_cache       = "s3://my-bucket/verify-cache"
distributed_cache_trust = "signatures"    # all | signatures | signatures_and_expiry

# Penimpaan per modul prospektif (diurai & divalidasi, belum terhubung ke pengiriman).
[verify.modules."crypto.signing"]
strategy                = "certified"
solver_timeout_ms       = 60_000

# Profil bernama — dipilih melalui `verum verify --verify-profile <name>`.
# Pewarisan aktif: flag CLI > profil > [verify] > bawaan.
[verify.profiles.release]
default_strategy        = "certified"
solver_timeout_ms       = 300_000

[verify.profiles.ci]
default_strategy        = "fast"
solver_timeout_ms       = 3_000
total_budget            = "60s"
```

:::note{title="Bidang [verify] prospektif"}
`[verify.modules."<path>"]` dan `[verify].fail_on_divergence` diurai
serta divalidasi oleh pemuat manifes (memancarkan jejak debug saat ditetapkan),
tetapi belum terhubung ke dalam alur pengiriman verifikasi. Profil bernama
di bawah `[verify.profiles.<name>]`, `default_strategy`, `solver_timeout_ms`,
`enable_telemetry`, `persist_stats`, dan `[verify.solver.*]` bersifat aktif.
:::

Pengali batas waktu khusus strategi: `fast 0.3×`, `thorough 2×`,
`certified 3×`, `synthesize 5×`.

Prioritas aktif (tertinggi → terendah):

1. Flag CLI (`--solver`, `--timeout`, `--budget`, `--distributed-cache`, …).
2. `[verify.profiles.<name>]` aktif jika `--verify-profile <name>` ditetapkan.
3. `[verify]` tingkat atas.
4. Bawaan terpasang.

*(Tabel `[verify.modules."module.path"]` yang dicadangkan diurai tetapi belum
dikonsultasikan selama pengiriman.)*

Durasi yang mudah dibaca manusia: akhiran `s`, `m`, `h`, `d` (atau bilangan bulat
polos = detik).

### `[verify.solver]` — penyetelan mesin verifikasi {#verify-solver-verification-engine-tuning}

Tabel konfigurasi agnostik-pemecah untuk subsistem verifikasi formal Verum
(eliminasi kuantor, interpolasi, eliminasi batas statis, bisimulasi, logika
pemisahan, ekstraksi inti unsat, optimasi, portofolio paralel, dan tembolok
verifikasi lintas build). Lihat
[Arsitektur → Integrasi SMT → Tombol konfigurasi](/id/docs/architecture/smt-integration#configuration-knobs)
untuk matriks lengkap dan cakupan parameter. Mesin pemecah yang mendasarinya
merupakan komponen internal kompilator dan tidak dikonfigurasi melalui bagian
manifes khusus vendor.

:::info{title="Kunci yang salah eja di sini adalah GALAT, bukan diabaikan"}
`[verify.solver]` dan sub-tabelnya dideserialisasi dengan
`deny_unknown_fields`. Menulis `[verify.solver.sep-logic]` (tanda hubung) atau
`max_unfoldng_depth` akan menggagalkan penguraian manifes dan menyebutkan kunci
yang salah, alih-alih mengabaikannya.

Dua konsekuensi yang perlu diketahui:

* **Tabel parsial tidak masalah.** Setiap bidang memiliki nilai bawaan, sehingga
  `[verify.solver.qe] simplify_level = 0` membiarkan enam kunci lain pada tabel
  tersebut — dan tabel saudaranya — tetap sebagaimana adanya.
* **Nilai dibaca sekali di awal.** `verum build` dan `verum verify` memasang
  blok ini sebelum pekerjaan verifikasi apa pun dimulai; lapisan verifikasi
  menolak pemasangan berikutnya daripada membiarkan satu komponen berjalan
  dengan manifes dan komponen lain berjalan dengan nilai bawaan.
:::

```toml
[verify.solver]
# Mode pengiriman strategi
backend                 = "auto"          # auto | portfolio | capability (alias: capability-based, smart)

# Eliminasi kuantor
[verify.solver.qe]
timeout_ms              = 5_000
simplify_level          = 2               # 0=skip | 1=simplify | 2=+propagate-values | 3=+ctx-simplify
use_qe_lite             = true
use_qe_sat              = true
use_model_projection    = true
use_skolemization       = true

# Interpolasi
[verify.solver.interpolation]
algorithm               = "MBI"           # McMillan | Pudlak | Dual | Symmetric | MBI | PingPong | Pogo
strength                = "Balanced"      # Weakest | Balanced | Strongest | ModelBased (PascalCase)
simplify                = true
timeout_ms              = 5_000
quantifier_elimination  = true            # jika false, project_onto_shared mengembalikan masukan apa adanya
max_projection_vars     = 100             # MBI berhenti jika himpunan eliminasi melebihi batas ini

# Verifikasi statis (eliminasi batas)
[verify.solver.static]
timeout_ms              = 30_000          # global
constraint_timeout_ms   = 100             # per kendala
enable_proofs           = true
enable_unsat_cores      = true
minimize_cores          = true
enable_caching          = true
max_cache_size          = 10_000
auto_tactics            = true
memory_limit_mb         = 4_096

# Bisimulasi
[verify.solver.bisimulation]
max_depth               = 100
timeout_ms              = 30_000
generate_counterexamples = true
infinite_strategy       = "BoundedUnfolding"  # BoundedUnfolding | CoinductiveHypothesis | GreatestFixpoint | Hybrid (PascalCase)

# Logika pemisahan
[verify.solver.sep_logic]
entailment_timeout_ms   = 5_000
max_unfolding_depth     = 10
enable_frame_inference  = true            # setel false untuk melewatkan komputasi residual (~30% pengurangan encoder)

# Ekstraksi inti unsat
[verify.solver.unsat_core]
minimize                = true
quick_extraction        = false
max_iterations          = 100
timeout_ms              = 10_000
proof_based             = false

# Pengoptimal (MaxSAT, Pareto)
[verify.solver.optimizer]
incremental             = true            # jika false, push/pop menjadi no-op
max_solutions           = 100             # batas front Pareto; bidangnya adalah
                                          # `Maybe<usize>`, sehingga sentinel negatif
                                          # tidak dapat diurai — abaikan kunci ini
                                          # untuk nilai bawaan, yaitu 100
                                          # (`unwrap_or(100)`), BUKAN tak terbatas
timeout_ms              = 30_000
enable_cores            = true
method                  = "Lexicographic" # Lexicographic | Pareto | Independent | Box (PascalCase)

# Portofolio paralel
[verify.solver.parallel]
num_workers             = 8
timeout_ms              = 30_000
enable_sharing          = true            # gerbang lebih luas atas enable_lemma_exchange
enable_lemma_exchange   = true            # efektif hanya jika enable_sharing juga true
race_mode               = true
lemma_exchange_interval_ms = 500
max_lemmas_per_exchange = 10
enable_cube_and_conquer = false
cubes_per_worker        = 4

# Tembolok verifikasi (penggunaan ulang hasil verifikasi lintas build)
[verify.solver.cache]
max_size                = 2_000           # entri
max_size_bytes          = 524_288_000     # byte bilangan bulat (u64)
ttl                     = { secs = 2_592_000, nanos = 0 } # tabel std::time::Duration (30 hari)
statistics_driven       = true            # hanya simpan kueri yang mahal ke tembolok
min_decisions_to_cache  = 1_000
min_conflicts_to_cache  = 100
min_solve_time_ms       = 100
```

:::tip{title="Disiplin cakupan parameter verifikasi"}
Setiap setelan pada bagian ini terhubung ke cakupan spesifik di dalam
lapisan verifikasi (global-proses, per konteks, atau per kueri). Pemetaan
tersebut tidak dapat dipertukarkan — menetapkan parameter pada cakupan yang
salah dapat diam-diam menjadi *no-op*. Verifikator memilih cakupan yang tepat
untuk setiap kunci, dan panduan operator di
[Verifikasi → Penyetelan pemecah → Disiplin cakupan parameter](/id/docs/verification/solver-tuning#parameter-scope-discipline)
mendokumentasikan setiap tombol yang diekspos oleh manifes.
:::

### Ringkasan: bagaimana manifes mencapai verifikator {#recap-how-the-manifest-reaches-the-verifier}

Rantai lengkap saat Anda menetapkan nilai di `verum.toml`:

```
Verum.toml [verify.solver.<sub>]
    ↓ (VerifyConfig.solver — verum_cli::config)
verum_smt::config::install(…)   ← sekali, sebelum pekerjaan verifikasi apa pun
    ↓ (verum_smt::config::effective)
Konstruktor subsistem (QuantifierEliminator::new, StaticVerifier,
                       SeparationLogic::new, SepLogicEncoder::new)
    ↓ (dikonsultasikan oleh metode verifikator)
Konfigurasi mesin verifikasi internal
    ↓ (penghubungan per panggilan pada setiap konteks kueri baru)
Parameter verifikator per kueri
```

`Default::default()` sengaja TIDAK dialihkan melalui konfigurasi yang
terpasang — hanya konstruktor `new()` yang merujuk kepadanya. Pengujian atau
pemanggil yang meminta nilai bawaan literal tetap mendapatkannya, apa pun yang
dikatakan manifes di tempat lain.

## `[workspace]` {#workspace}

```toml
[workspace]
members = ["core", "api", "cli"]
exclude = ["vendor/*"]
```

## `[registry]` {#registry}

```toml
[registry]
index = "https://registry.example.com"
```

Berikan URL dasar registri Anda tanpa `/api/v1`; perintah paket akan
menambahkan jalur API tersebut. `publish`, `search`, dan `install` membaca
pengaturan ini dari manifes aktif. Tetapkan secara eksplisit karena nilai
bawaan tanpa proyek dan yang didukung manifes berbeda. Manifes yang tidak valid
dilaporkan alih-alih memilih registri cadangan.
Lihat [Paket cog](/id/docs/tooling/cog-packages#configure-a-registry) untuk
alur kerja publikasi beserta batasannya.

## Bagian fitur bahasa {#language-feature-sections}

Sembilan bagian ortogonal masing-masing mengatur satu subsistem. Setiap bidang
memiliki nilai bawaan yang wajar; sertakan hanya bidang yang ingin Anda ubah.

### `[types]` {#types}

```toml
[types]
dependent              = true
refinement             = true
cubical                = true
higher_kinded          = true
universe_polymorphism  = false       # ikut serta (opt-in); jarang & mahal
coinductive            = true
quotient               = true
instance_search        = true
coherence_check_depth  = 16
```

### `[runtime]` {#runtime}

```toml
[runtime]
cbgr_mode            = "mixed"       # managed | checked | unsafe | mixed
async_scheduler      = "work_stealing"  # single_threaded | multi_threaded | work_stealing
async_worker_threads = 0             # 0 = jumlah CPU logis
futures              = true
nurseries            = true
task_stack_size      = 0             # 0 = bawaan OS
heap_policy          = "adaptive"    # aggressive | conservative | adaptive
panic                = "unwind"      # unwind | abort
```

### `[codegen]` {#codegen}

```toml
[codegen]
tier                    = "aot"      # interpret | aot | check
mlir_gpu                = false      # jalur MLIR untuk kode @device(GPU)
gpu_backend             = "auto"     # auto | metal | cuda | rocm | vulkan
monomorphization_cache  = true
proof_erasure           = true
debug_info              = "line"     # none | line | full
tail_call_optimization  = true
vectorize               = true
inline_depth            = 3
```

Dalam kompilasi native, `debug_info` di `[codegen]` lebih diutamakan daripada `debug` di profil yang dipilih. Jika `debug_info` tidak diatur, secara bawaan `dev` mengaktifkan informasi debug dan `release` menonaktifkannya. `none` menonaktifkannya secara eksplisit. `line` dan `full` mengaktifkan informasi debug LLVM yang sama. `debug_assertions` berlaku secara terpisah.

### `[meta]` {#meta}

```toml
[meta]
compile_time_functions  = true
quote_syntax            = true
macro_recursion_limit   = 128
reflection              = true
derive                  = true
max_stage_level         = 2          # 0=runtime, 1=meta fn, 2+=multi-tahap
```

### `[protocols]` {#protocols}

```toml
[protocols]
coherence                 = "strict"       # strict | lenient | unchecked
resolution_strategy       = "most_specific" # most_specific | first_declared | error
blanket_impls             = true
higher_kinded_protocols   = true
associated_types          = true
generic_associated_types  = true
```

### `[context]` {#context}

```toml
[context]
enabled              = true
unresolved_policy    = "error"       # error | warn | allow
negative_constraints = true
propagation_depth    = 32
```

### `[safety]` {#safety}

```toml
[safety]
unsafe_allowed       = true
ffi                  = true
ffi_boundary         = "strict"      # strict | lenient
capability_required  = false
mls_level            = "public"      # public | secret | top_secret
forbid_stdlib_extern = false
```

Perintah berkas (`check`, `build`, `run`, dan `verify`) menggunakan manifes
yang memiliki berkas sumber tersebut, lalu menerapkan penimpaan CLI eksplisit.
Perintah-perintah tersebut menggunakan batas proyek yang sama dengan pemuatan
modul: direktori manifes, direktori anak langsungnya, dan pohon `src`-nya.
Berkas mandiri yang tidak terkait menggunakan pengaturan bawaan bahkan ketika
perintah dijalankan dari direktori proyek.

`unsafe_allowed = false` juga berlaku di dalam *closure*, pekerjaan tertunda,
dan deklarasi bersarang. `ffi = false` menolak deklarasi eksternal;
`ffi_boundary = "strict"` memancarkan peringatan untuk deklarasi eksternal tanpa
`unsafe`, sedangkan `"lenient"` meniadakan peringatan tersebut.

`mls_level` yang dinaikkan mengaktifkan pemeriksaan klasifikasi pada deklarasi
dan batas konteks yang dikonfigurasi. Ini bukanlah bukti keamanan aliran
informasi di seluruh graf pemanggilan (*call graph*); lihat
[batas klasifikasi](/id/docs/stdlib/security/capabilities#compiler-classification-annotations).

### `[test]` {#test}

```toml
[test]
differential     = false             # VBC vs LLVM AOT harus sepakat
property_testing = true
proptest_cases   = 256
property_seed    = "0x40bcc236d2644c70" # benih pemutaran ulang heksa 64-bit opsional (-Z test.property_seed=<hex>)
fuzzing          = false
timeout_secs     = 60
parallel         = true
coverage         = false
deny_warnings    = false
```

### `[debug]` {#debug}

Konfigurasi Debug Adapter Protocol (DAP) untuk integrasi IDE.

```toml
[debug]
dap_enabled        = true
step_granularity   = "statement"     # statement | line | instruction
inspect_depth      = 8
port               = 0              # 0 = pilih otomatis; digunakan saat --transport socket
show_erased_proofs = false
```

`verum dap` menolak untuk dimulai apabila `dap_enabled = false`.

## `[linker]` — penautan asli {#linker-native-linking}

Kontrol penaut (*linker*) penuh (diurai oleh `verum_compiler`):

```toml
[linker]
output            = "executable"     # executable | shared | static | object
lto               = "thin"           # none | thin | full
use_lld           = true             # bawaan true di semua platform
pic               = true
strip             = false
strip_debug_only  = false
debug_info        = true
static_link       = false
entry_point       = "main"
target            = "native"
library_paths     = ["/usr/local/lib"]
libraries         = ["ssl", "crypto"]
exports           = ["verum_init"]
extra_flags       = ["-Wl,--gc-sections"]

[linker.linux]
library_paths     = ["/opt/local/lib"]
libraries         = ["dl"]

[linker.macos]
extra_flags       = ["-framework", "CoreFoundation"]

[linker.windows]
libraries         = ["kernel32", "user32"]
```

Penimpaan cakupan profil:

```toml
[profile.release.linker]
lto               = "full"
strip             = true
```

## `[llvm]`, `[optimization]`, `[lto]`, `[pgo]`, `[cross_compile]` {#llvm-optimization-lto-pgo-crosscompile}

Konfigurasi backend LLVM dan bagian build asli prospektif.
Hanya `[llvm]` yang dikonsumsi secara aktif oleh pembuatan kode; `[optimization]`,
`[lto]`, `[pgo]`, dan `[cross_compile]` diurai serta divalidasi oleh
pemuat manifes, tetapi belum terhubung ke dalam alur build.

```toml
# Aktif: dikonsumsi oleh backend LLVM
[llvm]
target_triple    = "x86_64-unknown-linux-gnu"   # target triple untuk codegen LLVM
target_cpu       = "native"                     # "native" | "generic" | "znver3" | …
target_features  = "+avx2,+fma"                 # dipisah koma, diawali `+`/`-`

# Prospektif: diurai & divalidasi, belum terhubung ke codegen
[optimization]
level    = 3           # kontrol aktif: [profile.<dev|release>].opt_level
size_opt = false
inline   = true

[lto]
enabled = true         # kontrol aktif: [linker].lto = "thin" | "full" atau --lto
mode    = "thin"

[pgo]
enabled      = true    # belum terhubung ke backend LLVM/MLIR
profile_path = "target/pgo/default.profdata"

[cross_compile]
target  = "aarch64-apple-darwin"                # kontrol aktif: [llvm].target_triple atau --target
sysroot = "/opt/xcode-sdks/MacOSX.sdk"          # belum terhubung
linker  = "clang"                               # belum terhubung
```

:::warning{title="Bagian prospektif: [optimization], [lto], [pgo], dan [cross_compile]"}
Pemuat manifes mengurai dan memvalidasi `[optimization]`, `[lto]`,
`[pgo]`, dan `[cross_compile]` (mencatat diagnostik bila nilai non-bawaan
hadir), tetapi keempat bagian ini belum ada yang mengalir ke dalam alur
build atau penaut. Gunakan kontrol aktif sebagai gantinya:

- **Target triple / kompilasi silang:** `[llvm].target_triple` atau
  `--target <TRIPLE>` (lihat
  [Instalasi → Kompilasi silang program Verum](/id/docs/getting-started/installation#cross-compiling-verum-programs)).
- **Tingkat optimasi:** `[profile.<dev|release>].opt_level`. Nilai bawaan adalah `0` untuk `dev` dan `3` untuk `release`. Jika `debug_assertions` tidak ditetapkan, asersi debug hanya aktif pada tingkat `0`.
- **LTO:** `[linker].lto = "thin" | "full"` (atau
  `[profile.release.linker].lto`) atau `--lto thin|full`.
- **PGO, sysroot khusus, dan penggerak penaut khusus:** teruskan flag
  platform melalui `[linker].extra_flags` atau penaut sistem Anda secara langsung.
:::

Kontrol manifes aktif beserta padanan CLI-nya (waktu build):

| Bidang TOML aktif | Flag CLI |
|-------------------|----------|
| `[llvm].target_triple` | `--target TRIPLE` |
| `[profile.release]` | `--release` memilih profil ini dan mempertahankan nilai `opt_level` yang ditetapkan secara eksplisit, termasuk `0`. |
| `[linker].lto` / `[profile.release.linker].lto` | `--lto thin\|full` |
| `[linker].static_link` | `--static-link` |
| `[linker].strip` / `[linker].strip_debug_only` | `--strip` / `--strip-debug` |
| keluaran artefak | `--emit-asm`, `--emit-llvm`, `--emit-bc`, `--emit-types`, `--emit-vbc` |

Flag CLI **selalu menimpa** kontrol manifes aktif untuk build saat ini;
nilai `Verum.toml` menjelaskan garis dasar proyek.

## `[lint]` — kebijakan linter {#lint-linter-policy}

Bagian `[lint]` mengendalikan `verum lint`. Bagian ini mendukung tingkat
keparahan per aturan, profil, penimpaan per berkas, lapisan arsitektur bernama,
penegakan konvensi penamaan, serta kebijakan penyempurnaan / kapabilitas /
konteks / tingkat-CBGR / verifikasi yang unik bagi Verum.

```toml
[lint]
extends  = "recommended"          # minimal | recommended | strict | relaxed
disabled = []
denied   = ["deprecated-syntax"]

[lint.severity]
unused-import     = "warn"
deprecated-syntax = "error"

[lint.rules.unused-public]
enabled = true

[lint.rules.inconsistent-public-doc]
enabled = true

[lint.per_file_overrides]
"tests/**" = { allow = ["unused-result", "todo-in-code"] }

[lint.architecture.layers]
core   = { allow_imports = ["core"] }
domain = { allow_imports = ["core", "domain"] }

[lint.refinement_policy]
public_api_must_refine_int   = true
require_verify_on_refined_fn = true

[lint.context_policy.modules]
"core.*" = { forbid = ["Database", "Logger", "Clock"] }
```

Skema lengkap, setiap tombol pengaturan, setiap prasetel, dan tumpukan prioritas:
**[Referensi → Konfigurasi lint](/id/docs/reference/lint-configuration)**.

## `[lsp]` {#lsp}

```toml
[lsp]
enable_cost_hints = true             # tampilkan petunjuk biaya tingkat CBGR / penyempurnaan secara sebaris
validation_mode   = "incremental"    # incremental | batch
auto_import       = true
format_on_save    = false
```

## `Verum.lock` {#verum-lock}

Dihasilkan secara otomatis. Mengunci versi pasti dari semua dependensi
transitif. Lakukan *commit* untuk proyek biner; opsional untuk pustaka.

## Penimpaan CLI (`-Z`) {#cli-overrides-z}

Setiap nilai manifes dapat ditimpa melalui baris perintah tanpa menyunting
berkasnya:

```bash
verum build -Z codegen.tier=interpret -Z safety.unsafe_allowed=false
verum run --no-cubical -Z runtime.cbgr_mode=unsafe
verum test -Z test.parallel=false -Z test.timeout_secs=120
```

Urutan prioritas (rendah → tinggi):

1. Bawaan terpasang
2. Nilai `verum.toml`
3. Flag CLI tingkat tinggi (`--tier`, `--no-cubical`, `--cbgr`, `--gpu`)
4. Penimpaan `-Z KEY=VALUE`

Kunci yang tidak valid menghasilkan galat deskriptif yang mencantumkan semua
awalan yang valid. Salah ketik memicu saran "maksud Anda" (*did you mean*)
melalui jarak sunting (*edit distance*).

## Memeriksa & memvalidasi {#inspecting-validating}

```bash
verum config show              # himpunan fitur terselesaikan yang mudah dibaca manusia
verum config show --json       # JSON yang dapat dibaca mesin
verum config validate          # keluar dengan kode 0 jika valid, bukan nol disertai diagnostik
```

`verum config show` memvalidasi `verum.toml` setelah menerapkan opsi baris perintah. Perintah ini menampilkan nilai eksplisit `debug_info` setelah memperhitungkan perubahan melalui `-Z codegen.debug_info=<MODE>`. Jika nilai tidak ditetapkan, perintah ini menggunakan `[profile.dev].debug` dan menampilkan `line` untuk `true` serta `none` untuk `false`. Nama kolom JSON adalah `features.codegen.debug_info`.

## Lihat juga {#see-also}

- **[Paket cog](/id/docs/tooling/cog-packages)** — alur distribusi.
- **[Sistem build](/id/docs/tooling/build-system)** — bagaimana manifes
  mengendalikan kompilator.
- **[Perintah CLI](/id/docs/reference/cli-commands)** — subperintah `verum`
  yang mengonsumsi pengaturan ini.
