---
sidebar_position: 11
title: Konfigurasi Lint
description: "Dokumentasi Verum: Konfigurasi Lint."
locale: "id"
canonicalId: "reference/lint-configuration"
canonicalSha256: "4485597efed66d56"
slug: "/id/docs/reference/lint-configuration"
---

# Konfigurasi `[lint]` {#lint-configuration}

`verum lint` membaca kebijakannya dari blok `[lint]` di `verum.toml`,
atau — jika Anda lebih suka menjaga manifes tetap bersih — dari berkas
khusus `.verum/lint.toml`. Skemanya mencerminkan bagian lain dari manifes
(`[verify]`, `[linker]`, `[codegen]`), sehingga langsung terasa familier
begitu Anda pernah mengonfigurasi hal lain di Verum.

Yang membedakannya dari linter yang pernah Anda gunakan sebelumnya
adalah bahwa aturan-aturannya bersifat **sadar bahasa** (*language-aware*)
dengan cara yang tidak dapat dilakukan oleh penjelajah AST generik:

- **Sadar penyempurnaan** — aturan dapat membaca bentuk predikat
  (`Int{ x > 0 }`) dan bereaksi terhadap kendala yang redundan atau hilang.
- **Sadar kapabilitas** — aturan `[lint.capability_policy]` dikonfigurasi
  untuk anotasi kapabilitas eksplisit (catatan: `@cap(...)` saat ini belum
  terdaftar di validator atribut dan memancarkan `W0400`; lihat
  [registri atribut](/id/docs/reference/attribute-registry)).
- **Sadar konteks** — klausa `using [Database, Logger]` merupakan
  masukan aturan kelas satu.
- **Sadar tingkat CBGR** — referensi terkelola `&` (~15 ns) vs
  `&checked` (0 ns) vs `&unsafe` muncul dalam diagnostik, dengan aturan
  anggaran yang menegakkan batas biaya per modul.

Referensi di bawah ini mendokumentasikan skema konfigurasi `verum lint`
secara lengkap.

## Mulai cepat {#quick-start}

Nilai bawaannya sudah masuk akal — proyek tanpa blok `[lint]`
menggunakan preset `recommended`. Untuk menyesuaikan:

```toml
# verum.toml
[lint]
extends = "recommended"           # atau "minimal" | "strict" | "relaxed"

# sesuaikan tingkat keparahan per aturan
[lint.severity]
todo-in-code        = "off"
deprecated-syntax   = "error"

# pengaturan khusus aturan
[lint.rules.large-copy]
size-threshold-bytes = 256
exempt-types         = ["UserId", "Hash"]

# penimpaan per berkas
[lint.per_file_overrides]
"tests/**" = { allow = ["unused-result", "todo-in-code"] }
```

Selesai. Bagian-bagian berikutnya menunjukkan setiap opsi yang tersedia.

### Contoh bersih-lint yang dapat dijalankan {#runnable-lint-clean-example}

Simpan berkas berikut dan jalankan `verum lint` bersama `verum run` untuk memastikan bahwa tipe penyempurnaan, parameter pinjaman, dan asersi eksplisit lolos preset `recommended` dan `strict` dengan bersih:

```verum
/// Clean refined code that passes the `recommended` and `strict` `[lint]` profiles
/// without redundant refinements, unused bindings, or unchecked borrows.
type NonEmptyPort is Int{>= 1 && <= 65535};

fn format_bind(host: &Text, port: NonEmptyPort) -> Text {
    f"{host}:{port}"
}

fn main() {
    let host = "127.0.0.1";
    let endpoint = format_bind(&host, 8080);
    assert_eq(endpoint, "127.0.0.1:8080");
    print(f"lint-clean endpoint: {endpoint}");
}
```

## `[lint]` tingkat atas {#top-level-lint}

```toml
[lint]
extends  = "recommended"          # preset dasar (§ Preset)
disabled = []                     # aturan yang dibungkam (sinonim: severity = "off")
denied   = ["deprecated-syntax"]  # aturan yang dipaksa ke keparahan error
allowed  = []                     # aturan yang dibungkam (kata kerja kelas lint "allow")
warned   = []                     # aturan yang dipaksa ke warn

include  = ["src/**/*.vr", "tests/**/*.vr"]
exclude  = ["target/**", "vendor/**", "**/*.generated.vr"]
```

| Kunci | Tipe | Bawaan | Makna |
|-------|------|--------|-------|
| `extends` | string | `"recommended"` | Preset bawaan yang diwarisi. Lihat [§ Preset](#presets). |
| `disabled` | daftar string | `[]` | Aturan yang dinonaktifkan sepenuhnya. Efeknya sama dengan `severity.<rule> = "off"`. |
| `denied` | daftar string | `[]` | Paksa keparahan menjadi `error`. |
| `warned` | daftar string | `[]` | Paksa keparahan menjadi `warn`. |
| `allowed` | daftar string | `[]` | Bungkam (sinonim untuk `disabled`; konvensi libtest). |
| `include` | daftar glob | `["src/**/*.vr", "tests/**/*.vr", "benches/**/*.vr"]` | Berkas yang ditelusuri linter. |
| `exclude` | daftar glob | `["target/**", "vendor/**"]` | Dikurangkan dari `include`. |

## Keparahan per aturan {#per-rule-severity}

Timpa tingkat bawaan suatu aturan tanpa menonaktifkannya:

```toml
[lint.severity]
unused-import      = "warn"
deprecated-syntax  = "error"
cbgr-hotspot       = "info"
todo-in-code       = "off"        # setara dengan disabled = ["todo-in-code"]
```

Nilai yang diterima: `error | warn | info | hint | off`.

Daftar nama aturan divalidasi saat pemuatan — salah ketik akan muncul
sebagai `error: unknown lint rule 'unbounded-cahnnel' — did you mean 'unbounded-channel'?`.

## Konfigurasi per aturan {#per-rule-configuration}

Aturan dengan parameter berada di bawah `[lint.rules.<rule_name>]`:

```toml
[lint.rules.cbgr-hotspot]
loop-iteration-threshold = 1000
hot-deref-threshold      = 50
exempt-fn-attribute      = "@hot"

[lint.rules.large-copy]
size-threshold-bytes = 256
exempt-types         = ["UserId", "Hash", "Span"]

[lint.rules.max-fn-lines]
soft-limit          = 80
hard-limit          = 200
exempt-fn-attribute = "@long_fn_ok"

[lint.rules.max-cognitive-complexity]
threshold           = 15
exempt-fn-attribute = "@complex_ok"

[lint.rules.todo-in-code]
exempt-tags         = ["TODO(release)"]
require-issue-link  = true              # wajibkan bentuk TODO dengan tautan isu

[lint.rules.unbounded-channel]
exempt-modules      = ["test.fixtures", "core.runtime.*"]

[lint.rules.shadow-binding]
allow-shadow-of-loop-var = true
allow-mut-shadow         = false

[lint.rules.unused-import]
report-glob-imports      = true         # `mount foo.*` yang tidak cocok apa pun

[lint.rules.missing-error-context]
required-fns        = ["?", "Result.context"]

[lint.rules.public-must-have-doc]
require-since-tag    = false
require-example-block = false
```

Setiap aturan mendokumentasikan opsinya di `verum lint --explain
<rule>`. Kunci yang tidak dikenal di dalam bagian aturan yang dikenal
adalah galat.

## Penimpaan per berkas {#per-file-overrides}

Pencocokan glob (atau substring) terhadap jalur relatif:

```toml
[lint.per_file_overrides]
"tests/**"          = { allow = ["unused-result", "todo-in-code"] }
"core/intrinsics/*" = { allow = ["deprecated-syntax"], deny = ["unsafe-ref-in-public"] }
"benches/**"        = { allow = ["redundant-clone"] }
```

Setiap penimpaan menerima kunci yang sama dengan tingkat atas: `allow`,
`deny`, `warn`, `disable`, `include` (menggantikan induk), `exclude`.

## Profil {#profiles}

Profil bernama dipilih melalui `verum lint --profile <name>` (atau
variabel lingkungan `VERUM_LINT_PROFILE`). Profil mewarisi secara bawaan
dan dapat menimpa kunci tingkat atas mana pun:

```toml
[lint.profiles.ci]
extends                  = "strict"
auto_fix                 = "off"
treat_warnings_as_errors = true
output.format            = "sarif"

[lint.profiles.dev]
extends                  = "recommended"
auto_fix                 = "safe-only"

[lint.profiles.legacy]
extends                  = "relaxed"
include                  = ["src/legacy/**/*.vr"]
public_must_have_doc     = false
```

Ini mencerminkan `[verify.profiles.<name>]`.

## Arsitektur / pelapisan {#architecture-layering}

Pelapisan (*layering*) dan daftar larangan mengubah batasan impor modul
menjadi aturan yang ditegakkan secara mekanis:

```toml
[lint.architecture]
strict_layering = true                 # galat pada setiap impor yang dilarang
report_metrics  = true                 # tampilkan petunjuk fan-in / fan-out

[lint.architecture.layers]
core    = { allow_imports = ["core"] }
domain  = { allow_imports = ["core", "domain"] }
adapter = { allow_imports = ["core", "domain", "adapter"] }
ui      = { allow_imports = ["core", "domain", "adapter", "ui"] }

[lint.architecture.bans]
# sadar arah: "X tidak dapat mengimpor dari Y"
"app.ui"      = ["app.persistence", "app.network"]
"core.crypto" = ["core.testing"]
```

Resolusi: setiap `mount X.Y.Z` dicocokkan terhadap aturan lapisan berkas
pengimpor ditambah larangan eksplisit apa pun. Pelanggaran muncul
sebagai temuan lint `architecture-violation`.

## Konvensi penamaan {#naming-conventions}

```toml
[lint.naming]
fn        = "snake_case"
type      = "PascalCase"
const     = "SCREAMING_SNAKE_CASE"
variant   = "PascalCase"
field     = "snake_case"
module    = "snake_case"
generic   = "PascalCase"

[lint.naming.exempt]
fn   = ["__init", "drop_impl"]
type = ["I32", "F64"]                  # tipe FFI mengikuti konvensi asing
```

Nilai yang dikenali: `snake_case`, `kebab-case`, `PascalCase`,
`camelCase`, `SCREAMING_SNAKE_CASE`, `lowercase`, `UPPERCASE`.
Nilai yang tidak dikenali merupakan galat pemuatan konfigurasi.

## Blok kebijakan unik Verum {#verum-unique-policy-blocks}

Blok-blok ini adalah fitur unggulan linter — tidak ada bahasa lain yang
memilikinya karena tidak ada bahasa lain yang mengekspos tipe
penyempurnaan, sistem konteks, kapabilitas, dan model memori bertingkat
pada level tipe.

### `[lint.refinement_policy]` {#lint-refinementpolicy}

```toml
[lint.refinement_policy]
public_api_must_refine_int        = true   # fn publik: Int → Int{ … }
public_api_must_refine_text       = false
require_verify_on_refined_fn      = true   # parameter tersaring mengimplikasikan @verify
disallow_redundant_refinements    = true   # `Int{ true }` dll.
disallow_post_hoc_refinement      = false
```

### `[lint.capability_policy]` {#lint-capabilitypolicy}

:::note{title="Status atribut @cap(...) yang berorientasi masa depan"}
Kunci skema `[lint.capability_policy]` di bawah ini diurai di `verum.toml`,
tetapi `@cap(...)` belum terdaftar di validator atribut kompilator
(menggunakan `@cap(...)` saat ini memancarkan `W0400`; lihat
[Referensi → Registri atribut](/id/docs/reference/attribute-registry)).
:::

```toml
[lint.capability_policy]
require_cap_for_unsafe   = true            # `unsafe { … }` ⇒ deklarasi @cap
require_cap_for_ffi      = true
require_cap_for_io       = false
unauthorised_cap_use     = "error"
allowed_caps             = ["fs.read", "fs.write", "net.outbound"]
```

### `[lint.context_policy]` {#lint-contextpolicy}

```toml
[lint.context_policy]
allow_io_in_pure_modules = false

[lint.context_policy.modules]
"core.*"        = { forbid = ["Database", "Logger", "Clock"] }
"core.math.*"   = { forbid_all = true }
"app.handlers"  = { allow = ["Database", "Logger", "Tracing", "Auth"] }
```

Kunci `forbid`, `allow`, `forbid_all` mencerminkan daftar eksplisit
bergaya VPN. Resolusi mengikuti presedensi glob bagian manifes (jalur
yang lebih spesifik menang).

### `[lint.cbgr_budgets]` {#lint-cbgrbudgets}

```toml
[lint.cbgr_budgets]
default_check_ns = 15
measurements     = "target/cbgr-profile.json"

[lint.cbgr_budgets.modules]
"app.handlers.*" = { max_check_ns = 30 }
"core.runtime.*" = { max_check_ns = 0 }    # 0 ⇒ &checked / &unsafe wajib
```

Dibaca oleh `cbgr-budget-exceeded`. Ketika berkas profil yang valid dikonfigurasi
melalui `measurements`, lint membandingkan nilai `deref_ns_p99` yang tercatat
dengan anggaran; jika tidak, lint kembali ke estimasi statis 15 ns per dereferensi.

### `[lint.verification_policy]` {#lint-verificationpolicy}

```toml
[lint.verification_policy]
public_must_have_verify       = true       # fn publik ⇒ @verify(...) wajib
default_strategy_for_lint     = "fast"     # mode yang digunakan saran otomatis
```

## Kebijakan dokumentasi {#documentation-policy}

```toml
[lint.documentation]
public_must_have_doc      = true
public_must_have_example  = false          # beban berat — aktifkan secara eksplisit
example_must_compile      = true           # blok /// @example harus lolos `verum check`
```

## Kebijakan gaya di luar penamaan {#style-policy-beyond-naming}

```toml
[lint.style]
max_line_length             = 100
max_fn_lines                = 80
max_fn_params               = 5
max_match_arms              = 12
max_cognitive_complexity    = 15
trailing_whitespace         = "error"
```

## Kebijakan keparahan / keluaran / perbaikan {#severity-output-fix-policy}

```toml
[lint.policy]
auto_fix                  = "safe-only"    # off | safe-only | all | manual
max_issues_per_file       = 50
treat_warnings_as_errors  = false
sort_issues_by            = "severity"     # severity | path | rule
group_by                  = "rule"         # rule | file | layer
emit_disabled_summary     = true
error_on_unknown_rule     = true           # penjaga salah ketik

[lint.output]
format     = "pretty"        # pretty | human | json | sarif | github-actions | tap
colour     = "auto"
file       = ""              # "" = stdout
```

Tingkat `auto_fix`:

- `off` — jangan pernah terapkan, hanya sarankan di keluaran.
- `safe-only` (bawaan) — terapkan aturan yang terbukti secara formal
  tidak mengubah semantik (spasi, klon redundan, impor glob menjadi
  eksplisit).
- `all` — terapkan setiap aturan yang memiliki bidang `suggestion`.
  Dapat memformat ulang demi keterbacaan; tinjau diff-nya.
- `manual` — keluarkan diff terpadu ke `target/lint/fixes.diff` untuk
  diterapkan oleh pengguna.

## Skema keluaran {#output-schemas}

Setiap `--format` menghasilkan aliran yang stabil dan terdokumentasi —
skrip CI dan dasbor dapat mengandalkan bentuknya tetap sama di seluruh
rilis tambalan (*patch release*).

### `--format human` — diagnostik bergaris bawah rentang {#format-human-span-underlined-diagnostics}

Bentuk yang dikenali setiap pengembang Rust / Python / JS: kode aturan
dalam tanda kurung siku, jalur berkas dengan `--> `, baris sumber yang
bermasalah, garis bawah tanda sisipan (`^`) pada kolom tempat masalah
menunjuk, dan baris bantuan ketika aturan menyediakan saran. Untuk
`Box::new(5)`, diagnostik alokasi muncul pada kolom 13. Diagnostik
kedua menunjuk ke pemisah `::` pada kolom 16.

```text
error[deprecated-syntax]: Use 'Heap.new(x)' instead of 'Box::new(x)'
  --> src/main.vr:2:13
     |
 2 |     let x = Box::new(5);
     |             ^^^
   = help: Use 'Heap.new(x)' instead of 'Box::new(x)'
```

Panjang tanda sisipan menelusuri token mirip pengidentifikasi mulai dari
kolom tersebut, dibatasi hingga 80 karakter agar baris yang sangat
panjang tidak memenuhi layar. Warna ANSI ditambahkan melalui jalur
sadar-`--color` yang ada; menyetel `NO_COLOR=1` menghasilkan diagnostik
yang sama dalam monokrom — berguna untuk log CI yang menghapus ANSI.

Format ini merupakan bawaan yang direkomendasikan bagi pembaca manusia.
Format `pretty` tetap tersedia (dan menjadi bawaan) demi kompatibilitas
dengan skrip yang sudah ada yang mengurai keluarannya.

### `--format json` — JSON dipisahkan baris baru {#format-json-newline-delimited-json}

Satu isu per baris. Setiap baris membawa `schema_version` sehingga
konsumen dapat memastikan bahwa ia memahami bentuknya sebelum mengurai
bidang. Penambahan bidang baru bersifat tidak memutus kompatibilitas;
penggantian nama atau penghapusan bidang menaikkan versinya. Diagnostik
alokasi di bawah ini diperluas agar mudah dibaca.

```json
{
  "event": "lint",
  "schema_version": 1,
  "rule": "deprecated-syntax",
  "level": "error",
  "file": "src/main.vr",
  "line": 2,
  "column": 13,
  "message": "Use 'Heap.new(x)' instead of 'Box::new(x)'",
  "fixable": false,
  "suggestion": "Use 'Heap.new(x)' instead of 'Box::new(x)'"
}
```

| Bidang | Tipe | Catatan |
|--------|------|---------|
| `event` | string | Selalu `"lint"` untuk baris diagnostik |
| `schema_version` | integer | `1` |
| `rule` | string | Nama aturan dalam format kebab-case |
| `level` | string | `error` \| `warning` \| `info` \| `hint` \| `off` |
| `file` | string | Jalur relatif terhadap direktori pemanggilan |
| `line` | integer | Berindeks 1 |
| `column` | integer | Berindeks 1 |
| `message` | string | Ringkasan yang mudah dibaca manusia |
| `fixable` | boolean | `true` jika `--fix` mengetahui cara memperbaiki isu ini |
| `suggestion` | string | Teks pengganti / petunjuk. Hadir jika `fixable` bernilai `true`; dapat juga muncul pada isu yang tidak dapat diperbaiki otomatis sebagai petunjuk tindakan manual |
| `fix.edits` | array | Suntingan terstruktur bergaya LSP ketika perbaikan otomatis tersedia. Hadir hanya pada isu `fixable` yang memiliki penggantian presisi. Setiap elemen: `{start_line, start_column, end_line, end_column, new_text}`, semuanya berindeks 1. Penambahan bidang ini tidak memutus kompatibilitas — `schema_version` tetap 1; konsumen yang tidak memahami `fix` mengabaikannya |

#### Streaming + pengurutan {#streaming-ordering}

`--format json` berjalan dalam **mode streaming** ketika eksekusi
tidak menggunakan `--baseline` (baca atau `--write-baseline`) maupun
`--fix`. Diagnostik langsung dikirim ke stdout saat fase per-berkas
setiap berkas selesai, dengan temuan lintas berkas dikeluarkan di akhir
fase lintas berkas. Waktu ke byte pertama turun dari "latensi seluruh
korpus" menjadi "latensi satu berkas" — berguna bagi konsumen IDE / CI
yang ingin menampilkan isu pertama sementara berkas berikutnya masih
dianalisis.

Konsekuensi: **urutannya tidak diurutkan berdasarkan berkas**. Urutan
streaming mengikuti penyelesaian thread pekerja, yang bersifat
non-deterministik di bawah paralelisme rayon. Identitas stabil-skema
suatu diagnostik adalah `(rule, file, line, column)` — konsumen yang
memerlukan daftar terurut harus mengurutkan setelah menerima berdasarkan
kunci tersebut.

Ketika salah satu dari `--baseline` / `--write-baseline` / `--fix`
berlaku, pelaksana kembali ke jalur non-streaming: setiap diagnostik
disangga, diurutkan, disaring, dan dikeluarkan sebagai satu blok tunggal.
Skema dan himpunan bidangnya identik; hanya urutannya yang berubah.

### `--format sarif` — SARIF 2.1.0 {#format-sarif-sarif-2-1-0}

Satu dokumen JSON per eksekusi, sesuai dengan skema OASIS SARIF 2.1.0.
Digunakan oleh GitHub Code Scanning, Azure DevOps, dan sebagian besar
agregator analisis statis. Kosakata tingkat dipetakan sebagai berikut:

| Tingkat Verum | Tingkat SARIF |
|---------------|---------------|
| error | error |
| warning | warning |
| info, hint | note |
| off | (dihilangkan) |

### `--format tap` — TAP v13 {#format-tap-tap-v13}

`TAP version 13` diikuti oleh rencana `1..N` dan satu baris `ok` /
`not ok` per isu. Galat dan peringatan menghasilkan `not ok`; info dan
petunjuk menghasilkan `ok ... # SKIP info` agar konsumen TAP yang ketat
tidak gagal pada isu non-pemblokir. Setiap `not ok` membawa blok
diagnostik YAML berisi aturan, tingkat, berkas, baris, dan kolom.

### `--format github-actions` {#format-github-actions}

Satu baris anotasi alur kerja per isu:
`::error file=path,line=N,col=M,title=<rule><message>`. Baris baru dalam
pesan dienkode sebagai `%0A` agar pesan multibaris tetap utuh pada
parser anotasi berbasis baris milik GitHub.

## Atribut dalam kode sumber {#in-source-attributes}

Timpa untuk satu item tanpa menyentuh `verum.toml`. Nama aturan dalam format
kebab-case harus diapit sebagai literal string (tanpa tanda kutip, `unused-import`
diurai sebagai pengurangan `unused - import`):

```verum
@allow("unused-import", reason = "needed by derive macro")
mount core.base.protocols.*;

@deny("todo-in-code")
public fn ship_critical() { /* ... */ }

@warn("deprecated-syntax")
fn experiment() { /* ... */ }
```

`reason = "..."` diwajibkan ketika `require_allow_reason = true`
(bawaan dalam preset `strict`). Alasan tersebut berakhir di keluaran
`--format json` sehingga peninjau melihat *mengapa* suatu lint dibungkam.

Cakupan atribut:

- pada sebuah `fn` → mencakup rentang sumber fungsi tersebut
- pada sebuah `type` → mencakup rentang sumber deklarasi tipe tersebut
- pada sebuah `theorem`, `lemma`, `corollary`, atau `axiom` → mencakup rentang sumber deklarasi tersebut
- pada tingkat modul (berkas) → mencakup setiap baris dalam berkas
## Penghentian bertahap & migrasi aturan {#rule-deprecations-migration}

Ketika sebuah aturan diganti namanya (atau dijadwalkan untuk dihapus),
aturan tersebut tidak langsung menghilang — hal itu akan merusak setiap
konfigurasi yang merujuknya. Sebaliknya, aturan tersebut berpindah ke
status *Deprecated*: ia tidak lagi memicu diagnostiknya sendiri, tetapi
referensi ke aturan tersebut (`[lint.severity]`, `@allow / @deny / @warn`,
flag CLI) tetap berfungsi selama satu rilis minor dan memancarkan petunjuk
yang mengarah ke penggantinya.

Siklus penghentian bertahap (*deprecation*):

1. **Tandai sebagai usang.** Aturan dipindahkan ke peta samping
   `DEPRECATED_RULES` dengan `since: "<version>"` dan
   `replacement: Some(...)`. `--list-rules` menganotasikannya:
   `[DEPRECATED — use new-name]`.
2. **Masa tenggang satu rilis.** Selama jendela ini kedua nama
   berfungsi; penekanan pada nama lama tetap berlaku untuk pemicuan nama
   baru.
3. **Penghapusan.** Rilis minor berikutnya menghapus entri tersebut dari
   katalog maupun peta usang. Konfigurasi yang masih merujuk nama lama
   akan gagal pada `--validate-config`.

Daftar aturan usang tetap kosong sampai ada aturan yang diganti namanya
atau dipensiunkan melalui alur kerja penghentian bertahap ini.

## Kelompok lint {#lint-groups}

`extends` menerima keempat preset bawaan *dan* pegangan `verum::<group>`
untuk keluarga aturan opsional (*opt-in*). Gunakan kelompok ketika Anda
ingin mengaktifkan sekumpulan aturan bernama tanpa menyebutkan setiap
nama di `[lint.severity]`.

```toml
[lint]
extends = "verum::strict"
```

Kelompok yang tersedia:

| Kelompok | Anggota |
|----------|---------|
| `verum::correctness` | setiap aturan tingkat error. Gerbang minimum yang menangkap bug nyata. |
| `verum::strict` | setiap aturan keamanan + verifikasi, ditambah setiap aturan tingkat error. Setara standar CI. |
| `verum::pedantic` | setiap aturan tingkat hint. Mode refaktorisasi basis kode. |
| `verum::nursery` | aturan eksperimental (`inconsistent-public-doc`, `unused-public`, `mount-cycle-via-stdlib`). Mati secara bawaan di setiap preset lainnya. |
| `verum::deprecated` | aturan yang dijadwalkan untuk dihapus; kosong bila tidak ada aturan yang usang. |

Jalankan `verum lint --list-groups` untuk mencetak setiap kelompok
beserta aturan anggotanya saat ini — registri adalah sumber kebenaran,
sehingga perintah ini selalu sesuai dengan apa yang benar-benar
diterapkan oleh binari.

## Aturan kustom {#custom-rules}

Dua ragam: aturan **regex** (pemindaian teks — cepat, kabur, berguna
untuk menangkap konvensi string seperti format TODO) dan aturan
**pola AST** (sadar AST, jauh lebih presisi — aturan ini menelusuri
modul yang telah diurai sehingga tidak mungkin terpicu pada substring
di dalam literal string atau komentar). Sebuah aturan menyediakan tepat
satu dari `pattern` atau `[lint.custom.ast_match]`.

### Aturan regex {#regex-rules}

```toml
[[lint.custom]]
name        = "no-todo-without-issue"
pattern     = "\\bTODO(?!\\(#\\d+\\))"
message     = "TODO must reference an issue: TODO"
level       = "error"
paths       = ["src/**"]
exclude     = ["src/legacy/**"]
suggestion  = "TODO(#XXXX)"   # penggantian perbaikan otomatis (opsional)
```

### Aturan pola AST {#ast-pattern-rules}

```toml
# 1. Pencocokan pemanggilan metode: setiap pemanggilan `.method(...)`.
[[lint.custom]]
name        = "no-unwrap-in-prod"
description = "use `?` or `expect(\"why\")` instead of unwrap()"
severity    = "error"
paths       = ["src/**"]
[lint.custom.ast_match]
kind   = "method_call"
method = "unwrap"

# 2. Pencocokan pemanggilan bebas: callee jalur bertitik.
[[lint.custom]]
name        = "no-direct-panic"
description = "panics belong behind a refinement-checked precondition"
severity    = "warn"
[lint.custom.ast_match]
kind = "call"
path = "panic"

# 3. Pencocokan atribut: setiap item dengan @atribut ini.
[[lint.custom]]
name        = "no-deprecated"
description = "@deprecated items must be removed before release"
severity    = "warn"
[lint.custom.ast_match]
kind = "attribute"
name = "deprecated"

# 4. Pencocokan blok unsafe: setiap blok `unsafe { ... }`.
[[lint.custom]]
name        = "no-unsafe-blocks-in-app"
description = "unsafe is reserved for the runtime / FFI bridges"
severity    = "error"
paths       = ["src/app/**"]
[lint.custom.ast_match]
kind = "unsafe_block"
```

Keempat nilai `kind` mencakup secara menyeluruh bentuk AST yang
dibutuhkan sebagian besar tim — pemanggilan metode, pemanggilan bebas,
pemeriksaan atribut, dan blok `unsafe`. Setiap aturan menelusuri modul
yang telah diurai melalui `verum_ast.Visitor` dan mengeluarkan diagnostik
di bawah `name`-nya, sehingga `[lint.severity]`, penimpaan per berkas,
atribut `@allow(...)`, dan filter `--severity` yang sama dengan yang
digunakan aturan bawaan berlaku secara seragam pada aturan pengguna.

| Bidang | Wajib | Makna |
|--------|-------|-------|
| `name` | ya | nama aturan (kebab-case, tanpa konflik dengan aturan bawaan) |
| `pattern` | salah satu dari pattern / ast_match | regex bergaya PCRE |
| `ast_match.kind` | salah satu dari pattern / ast_match | `method_call \| call \| attribute \| unsafe_block` |
| `ast_match.method` | untuk `method_call` | nama metode (misalnya `"unwrap"`); kosong cocok dengan metode apa pun |
| `ast_match.path` | untuk `call` | jalur callee bertitik (misalnya `"core.unsafe.from_raw"`); kosong cocok dengan pemanggilan bebas apa pun |
| `ast_match.name` | untuk `attribute` | nama atribut tanpa `@` (misalnya `"deprecated"`) |
| `message` / `description` | ya | teks yang ditampilkan |
| `level` / `severity` | tidak | `error \| warn \| info \| hint`; bawaan `warn` |
| `paths` | tidak | penyertaan glob |
| `exclude` | tidak | pengecualian glob |
| `suggestion` | tidak | teks pengganti untuk `--fix` (hanya aturan regex) |

## Preset {#presets}

Nilai `extends` bawaan. Setiap preset mengisi peta keparahan dari tabel
di bawah; entri `[lint.severity]` eksplisit selalu mengalahkan pilihan
preset, sehingga `extends = "strict"` dan
`severity.deprecated-syntax = "warn"` tetap mempertahankan mode ketat di
mana-mana kecuali untuk satu aturan tersebut.

| Preset | Perilaku |
|--------|----------|
| `minimal` | Hanya aturan tingkat `Error` yang dipertahankan sebagai error; yang lainnya `Off`. Berguna saat memporting kode lama ke Verum tanpa banjir peringatan. |
| `recommended` *(bawaan)* | Setiap aturan mempertahankan tingkat bawaannya. Perilaku standar ketika tidak ada preset yang disetel. |
| `strict` | Setiap error tetap error; peringatan **Safety** dan **Verification** *dipromosikan menjadi error*; sisanya mempertahankan tingkatnya. Setara standar CI. |
| `relaxed` | Error tetap error; warning → info; info → hint. Berguna sebagai "mode saran" khusus IDE tanpa mematahkan build. |

Tabel berikut menunjukkan bagaimana preset memengaruhi aturan-aturan
umum. Gunakan `verum lint --list-rules` untuk katalog lengkap.

| Aturan | kategori | bawaan | minimal | recommended | strict | relaxed |
|--------|----------|--------|---------|-------------|--------|---------|
| `missing-context-decl` | safety | error | error | error | error | error |
| `deprecated-syntax` | style | error | error | error | error | error |
| `mutable-capture-in-spawn` | safety | error | error | error | error | error |
| `empty-refinement-bound` | verification | error | error | error | error | error |
| `unchecked-refinement` | verification | warn | off | warn | error | info |
| `unused-import` | style | warn | off | warn | warn | info |
| `missing-error-context` | safety | warn | off | warn | error | info |
| `large-copy` | performance | warn | off | warn | warn | info |
| `unused-result` | safety | warn | off | warn | error | info |
| `missing-cleanup` | safety | warn | off | warn | error | info |
| `unbounded-channel` | performance | warn | off | warn | warn | info |
| `missing-timeout` | safety | warn | off | warn | error | info |
| `redundant-clone` | performance | warn | off | warn | warn | info |
| `empty-match-arm` | style | warn | off | warn | warn | info |
| `todo-in-code` | style | warn | off | warn | warn | info |
| `unsafe-ref-in-public` | safety | warn | off | warn | error | info |
| `cbgr-hotspot` | performance | info | off | info | info | hint |
| `single-variant-match` | style | hint | off | hint | hint | hint |
| `missing-type-annotation` | style | hint | off | hint | hint | hint |
| `redundant-refinement` | verification | hint | off | hint | hint | hint |
| `shadow-binding` | style | info | off | info | info | hint |

Implementasi: lihat `LintPreset.level_for` di modul `lint`.

## Tumpukan presedensi {#precedence-stack}

Ketika `verum lint` menyelesaikan keparahan efektif untuk `(rule, file, item)`,
ia menerapkan aturan dalam urutan berikut — prioritas tertinggi lebih dulu:

1. **Atribut dalam kode sumber** — `@allow("rule")`, `@deny("rule")`,
   `@warn("rule")` pada item atau berkas melingkup (rentang baris terkecil
   yang cocok menang). `@allow` membuang diagnostik yang cocok sebelum
   pencarian keparahan konfigurasi berjalan; `@deny` dan `@warn` menyetel
   tingkat diagnostik item kecuali ditimpa oleh entri konfigurasi berkas atau
   aturan.
2. **Profil aktif** — dipilih melalui `--profile <name>` atau
   `$VERUM_LINT_PROFILE` (`[lint.profiles.<name>]`), digabungkan di atas
   konfigurasi dasar.
3. **Penimpaan per berkas** — `[lint.per_file_overrides]` (pola glob terpanjang
   yang cocok menang).
4. **Keparahan per aturan** — `[lint.severity]`.
5. **Daftar allow / deny / warn / disable** — `[lint]` tingkat atas
   (`disabled`, `allowed`, `denied`, `warned`).
6. **Preset atau kelompok extends** — `recommended` / `strict` / `minimal` /
   `relaxed` atau `verum::<group>`.
7. **Bawaan sistem** — tingkat intrinsik aturan tersebut.

Entri yang kosong atau tidak disetel diteruskan ke lapisan berikutnya.
`off` eksplisit (atau `allow` / `disable`) membungkam aturan pada lapisan
tersebut. Setelah keparahan per aturan diselesaikan, opsi runtime CLI
berlaku: `--severity <level>` menyaring keluaran ke diagnostik pada atau di
atas ambang tersebut, `--baseline` membungkam isu yang ada di baseline, serta
`--deny-warnings` / `--max-warnings <N>` mengendalikan status keluar.

## Antarmuka CLI {#cli-surface}

Selain `--fix` dan `--deny-warnings`:

```bash
verum lint --profile ci                  # profil aktif
verum lint --explain unused-import       # dokumentasi + contoh untuk suatu aturan
verum lint --list-rules                  # setiap aturan yang dikenal + kategori
verum lint --list-groups                 # setiap kelompok lint + aturan anggotanya
verum lint --validate-config             # validasi konfigurasi saja, keluar 0/non-0
verum lint --since origin/main           # hanya berkas yang berubah dibanding ref
verum lint --new-only-since origin/main  # hanya isu baru yang masuk dibanding ref
verum lint --severity error              # laporkan pada tingkat ini atau lebih tinggi
verum lint --format human                # keluaran manusia bergaris bawah rentang
verum lint --format sarif > x.sarif      # terbaca mesin
verum lint --format github-actions       # anotasi ::warning file=…::msg
verum lint --max-warnings 50             # gagal jika peringatan melebihi anggaran
verum lint --no-cache                    # lewati cache digest per berkas
verum lint --clean-cache                 # bersihkan target/lint-cache/ dan keluar
verum lint --watch                       # pantau perubahan, lint ulang saat disimpan
verum lint --threads 4                   # jumlah pekerja (0 = sekuensial)
```

`verum lint` **tidak** menerima flag `-D`, `-W`, `-A`, atau `-F` — flag
tersebut milik `verum build` untuk lint build kompilator (seperti
`missing_intrinsic`, `missing_docs`, `missing_param_docs`, dan
`doc_integrity`). Untuk menyesuaikan aturan `verum lint` satu per satu,
gunakan `[lint.severity]`, `[lint.per_file_overrides]`, `[lint.profiles.*]`,
atau atribut `@allow` / `@deny` / `@warn` dalam kode sumber.

### Anggaran `--max-warnings N` — `verum lint` {#--max-warnings-n-budget}

Menggagalkan eksekusi ketika lebih dari N peringatan dikeluarkan (setelah
setiap filter — severity_map, penimpaan per berkas, `--severity`,
baseline, `@allow`). Galat selalu menggagalkan eksekusi terlepas dari
N — anggaran ini hanya untuk wadah peringatan.

| Pemanggilan | Efek |
|-------------|------|
| `--max-warnings 0` | Peringatan apa pun gagal. Setara dengan `--deny-warnings`. |
| `--max-warnings 50` | Lolos selama peringatan ≤ 50, gagal jika > 50. |
| (dihilangkan) | Tanpa batas. Semantik `--deny-warnings` berlaku jika disetel. |

Gerbang CI yang umum digunakan selama pembersihan bertahap:

```bash
verum lint --severity warn --max-warnings 50
```

Saat tim memperbaiki peringatan, turunkan anggarannya. Build langsung
gagal begitu seseorang menambahkan peringatan ke-51, sehingga batasnya
tidak pernah mundur.

## Validasi {#validation}

Galat konfigurasi harus membantu. Pemuat memvalidasi, secara berurutan:

1. **Skema** — setiap kunci dikenali; kunci yang tidak dikenal
   mengeluarkan `error: unknown lint config key 'auto_ix' — did you mean 'auto_fix'?`.
2. **Nama aturan** — setiap aturan yang dirujuk harus merupakan aturan
   yang dikenal. Salah ketik menyertakan saran.
3. **Rentang ambang batas** — nilai negatif atau di luar rentang ditolak.
4. **Siklus profil** — siklus `extends` antarprofil ditangkap beserta
   jejak siklusnya.
5. **Referensi lapisan** — larangan yang merujuk lapisan yang belum
   dideklarasikan memunculkan peringatan.

`verum lint --validate-config` hanya menjalankan validator. Kode keluarnya
adalah 0 / bukan 0 — dapat digunakan di hook pra-komit dan CI.

## Contoh konfigurasi {#sample-configs}

### Pustaka kecil — konfigurasi minimal {#a-small-library-minimum-ceremony}

```toml
[lint]
extends = "recommended"

[lint.per_file_overrides]
"tests/**" = { allow = ["unused-result"] }
```

### Aplikasi produksi — ketat {#a-production-application-strict}

```toml
[lint]
extends = "strict"

[lint.severity]
cbgr-hotspot = "error"           # jalur panas harus dipromosikan tingkatnya

[lint.refinement_policy]
public_api_must_refine_int   = true
require_verify_on_refined_fn = true

[lint.capability_policy]
require_cap_for_unsafe = true
require_cap_for_ffi    = true

[lint.context_policy.modules]
"core.*"      = { forbid = ["Database", "Logger", "Clock"] }
"core.math.*" = { forbid_all = true }

[lint.architecture]
strict_layering = true
[lint.architecture.layers]
core    = { allow_imports = ["core"] }
domain  = { allow_imports = ["core", "domain"] }
adapter = { allow_imports = ["core", "domain", "adapter"] }

[lint.documentation]
public_must_have_doc     = true
public_must_have_example = false

[lint.profiles.ci]
treat_warnings_as_errors = true
output.format            = "sarif"
auto_fix                 = "off"
```

### Basis kode riset — saran khusus IDE {#a-research-codebase-ide-only-suggestions}

```toml
[lint]
extends = "relaxed"

[lint.severity]
todo-in-code = "off"

[lint.per_file_overrides]
"experiments/**" = { allow = ["redundant-clone", "shadow-binding"] }
```

## Lihat juga {#see-also}

- **[Referensi → Perintah CLI → verum lint](/id/docs/reference/cli-commands#verum-lint)** — setiap flag.
- **[Referensi → verum.toml](/id/docs/reference/verum-toml)** — skema manifes lengkap.
- **[Referensi → Registri atribut](/id/docs/reference/attribute-registry)** — `@allow` / `@deny` / `@warn`.
- **[Perkakas → CLI](/id/docs/tooling/cli)** — referensi cepat.
