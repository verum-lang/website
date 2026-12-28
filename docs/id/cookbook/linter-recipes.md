---
sidebar_position: 36
title: Resep linter
description: "Dokumentasi Verum: Resep linter."
locale: "id"
canonicalId: "cookbook/linter-recipes"
canonicalSha256: "4ebb9511484db5e5"
slug: "/id/docs/cookbook/linter-recipes"
---

# Resep linter {#linter-recipes}

Cuplikan siap salin-tempel untuk memasukkan `verum lint` ke dalam alur kerja
pengembang sehari-hari. Untuk skema `[lint]` lihat
**[Referensi → Konfigurasi lint](/id/docs/reference/lint-configuration)**;
untuk semantik aturan individual lihat
**[Referensi → Aturan lint](/id/docs/reference/lint-rules)**.

## Mulai cepat {#quick-start}

Mulai dari modul Verum yang bersih dari peringatan lint yang menggunakan
penghalusan (*refinement*) eksplisit, pencabangan menyeluruh, serta nol ikatan
yang tidak terpakai sebelum menjalankan `verum lint`:

```verum
type LintScore is Int { 0 <= self && self <= 100 };

fn grade(score: LintScore) -> Text {
    if score >= 90 {
        "pass"
    } else if score >= 70 {
        "warn"
    } else {
        "fail"
    }
}

fn main() {
    let clean: LintScore = 98;
    let borderline: LintScore = 75;
    assert_eq(grade(clean), "pass");
    assert_eq(grade(borderline), "warn");
    print(f"linter ok: {grade(clean)}");
}
```

## Pemeriksaan lokal "apa yang bermasalah saat ini" {#local-what-s-broken-right-now}

```bash
verum lint                        # jalankan semua aturan bawaan pada tingkat keparahan default
verum lint --format human         # bergaris bawah span, berwarna, mudah dibaca manusia
verum lint --format json | jq .   # NDJSON untuk analisis ad-hoc
verum lint --explain todo-in-code # dokumentasi lengkap satu aturan
verum lint --explain todo-in-code --open  # buka halaman dokumentasi di peramban
verum lint --list-rules           # setiap aturan yang dikenali biner
verum lint --list-groups          # verum::strict / verum::nursery / verum::pedantic / ...
verum lint --watch                # lint ulang saat menyimpan (debounce 300 ms)
```

Format `--format human` adalah bentuk yang dikenali oleh pengguna rust /
clippy / ruff — kode aturan dalam tanda kurung siku, jalur berkas dengan
`--> `, baris sumber bergaris bawah caret, dan saran perbaikan. Tetapkan
`NO_COLOR=1` pada log CI.

## Mengadopsi mode ketat secara bertahap dengan baseline — `verum lint` {#adopting-strict-mode-incrementally-with-a-baseline}

Mengaktifkan preset lint yang lebih ketat pada korpus yang memiliki 200
peringatan lama adalah masalah klasik *"ide bagus, tak pernah terlaksana"*.
`--write-baseline` mengambil cuplikan keadaan saat ini ke berkas JSON yang
disimpan ke dalam repo; proses berikutnya hanya gagal pada masalah yang
*tidak* ada di dalam baseline.

```bash
# 1. Ambil cuplikan N masalah saat ini. Commit berkasnya.
verum lint --write-baseline
git add .verum/lint-baseline.json
git commit -m "chore: seed lint baseline"

# 2. Mulai sekarang, CI hanya gagal pada masalah BARU. 200 peringatan
#    yang sudah ada dibungkam sampai tim sempat menanganinya.
verum lint --severity warn --max-warnings 0
```

Ketika seseorang memperbaiki peringatan lama, aturan tersebut tidak lagi
terpicu, sehingga eksekusi `--write-baseline` berikutnya menghapusnya dari
baseline (entri yang tidak muncul pada eksekusi saat ini dipangkas secara
otomatis).

Kebijakan pencocokan:
- (rule, file, message_hash) harus cocok persis.
- Posisi baris diizinkan bergeser ±5 — memindahkan komentar TODO tiga baris
  ke bawah tidak akan mencairkan penekanan. Di luar ±5, masalah dianggap
  sebagai pemicuan baru.

Flag CLI:

| Flag | Efek |
|------|------|
| `--baseline FILE` | Baca penekanan dari FILE (bawaan `.verum/lint-baseline.json` jika ada). |
| `--no-baseline` | Nonaktifkan pencarian baseline untuk eksekusi ini. |
| `--write-baseline` | Ambil cuplikan kumpulan masalah eksekusi saat ini ke FILE; keluar 0 meskipun ada masalah. |

Jalur baseline bawaan terdeteksi otomatis — jika `.verum/lint-baseline.json`
ada, berkas itu digunakan tanpa flag apa pun. Jadi `verum lint` setelah
baseline dibuat sudah langsung melakukan hal yang tepat.

## Hook pre-commit {#pre-commit-hook}

Jalur cepat — satu perintah, tanpa salin-tempel:

```bash
verum hooks install
```

Perintah itu menulis `.git/hooks/pre-commit` yang menjalankan
`verum lint --since HEAD --severity error` dan `verum fmt --check`.
Skrip tersebut membawa penanda header sehingga `verum hooks uninstall` hanya
menghapus hook yang kita tulis — hook tulisan tangan tidak pernah ditimpa
diam-diam.

```bash
verum hooks status      # apakah hook terpasang? apakah milik kita?
verum hooks install --force   # timpa hook yang sudah ada
verum hooks uninstall   # hapus (hanya jika milik kita)
```

Saat Anda membutuhkan hook kustom (pemeriksaan tambahan, gerbang khusus
proyek), berikut resep manualnya:

```bash
#!/usr/bin/env bash
set -euo pipefail

# Keluar 0 dengan cepat jika tidak ada berkas .vr yang berubah
if ! git diff --cached --name-only | grep -q '\.vr$'; then
    exit 0
fi

# 1. Validasi skema — gagal cepat pada verum.toml yang rusak
verum lint --validate-config

# 2. Jalankan linter pada keparahan error saja — peringatan / info tidak
#    memblokir commit, tetapi tetap muncul di editor.
verum lint --severity error

# 3. Opsional: anggaran peringatan untuk pembersihan bertahap
verum lint --severity warn --max-warnings 50
```

Simpan sebagai `.git/hooks/pre-commit` dan jalankan `chmod +x` padanya.

## Mengunci proyek ke mode "strict" {#pin-a-project-to-strict-mode}

`verum.toml`:

```toml
[lint]
extends = "strict"

# Izinkan sejumlah kecil pengecualian untuk pola yang diketahui.
[lint.severity]
todo-in-code = "warn"        # jangan gagalkan CI karena TODO

[lint.per_file_overrides]
"tests/**"   = { allow = ["unused-result", "todo-in-code"] }
"benches/**" = { allow = ["redundant-clone"] }
```

`extends = "strict"` mempromosikan setiap peringatan Keselamatan / Verifikasi
menjadi galat (error). Penggantian per berkas mengecualikan `tests/` dan
`benches/` agar pola khusus pengujian tidak mematahkan build.

## Pelaporan masalah khusus PR {#pr-only-issue-reporting}

`--since GIT_REF` hanya me-lint berkas yang berubah sejak REF, tetapi melaporkan
*semua* masalah di berkas tersebut — masalah lama pun ikut muncul.
Untuk gerbang *"jaga PR ini tetap bersih"* biasanya Anda hanya menginginkan
masalah BARU yang diperkenalkan oleh diff. Itulah fungsi `--new-only-since`:

```yaml
# .github/workflows/lint-pr.yml
- name: Lint NEW issues only
  run: |
    git fetch origin "$GITHUB_BASE_REF":"$GITHUB_BASE_REF"
    verum lint --new-only-since "$GITHUB_BASE_REF" \
               --severity error \
               --format human
```

Cara kerjanya:

1. Me-lint HEAD (cabang PR) → himpunan A.
2. Menjalankan `git worktree add --detach <REF>` di direktori sementara,
   me-lint yang itu → himpunan B.
3. Melaporkan A − B (dicocokkan berdasarkan rule, file, line, message hash).
4. Membersihkan worktree.

Pendekatan worktree berarti area indeks / staging pengguna tidak pernah
terganggu, dan suntingan bersamaan pada pohon langsung tidak dapat mengubah
hasil di tengah eksekusi. Bersifat saling eksklusif dengan `--since`.

## Gerbang CI (GitHub Actions) {#ci-gate-github-actions}

```yaml
- name: Verify lint config
  run: verum lint --validate-config

- name: Run linter (annotations on PR)
  run: verum lint --format github-actions

- name: SARIF for code-scanning
  if: github.event_name == 'pull_request'
  run: verum lint --format sarif > target/lint.sarif
- uses: github/codeql-action/upload-sarif@v3
  if: github.event_name == 'pull_request'
  with: { sarif_file: target/lint.sarif }
```

`--format github-actions` memancarkan anotasi
`::error file=…,line=N,col=M,title=<rule>::<msg>` yang tampil *sebaris pada
diff PR* di UI GitHub — tidak diperlukan langkah pelapor tambahan.

## Gerbang CI (GitLab) {#ci-gate-gitlab}

```yaml
lint:
  script:
    - verum lint --validate-config
    - verum lint --format json > lint.json
  artifacts:
    when: always
    reports:
      codequality: lint.json
```

## Resep CI komprehensif (produksi) {#comprehensive-ci-recipe-production}

Pipeline ini menggabungkan setiap flag stabil dalam urutan yang disarankan
untuk CI produksi yang serius:

```yaml
- name: Validate the lint config itself
  run: verum lint --validate-config

- name: PR-only gate — fail on NEW issues only
  if: github.event_name == 'pull_request'
  run: |
    git fetch origin "$GITHUB_BASE_REF":"$GITHUB_BASE_REF"
    verum lint --new-only-since "$GITHUB_BASE_REF" \
               --severity error \
               --format human

- name: Full corpus warning budget
  run: |
    verum lint --severity warn \
               --max-warnings 50 \
               --baseline .verum/lint-baseline.json \
               --format human

- name: SARIF upload for code-scanning
  if: always() && github.event_name == 'pull_request'
  run: verum lint --format sarif > target/lint.sarif
- uses: github/codeql-action/upload-sarif@v3
  if: always() && github.event_name == 'pull_request'
  with: { sarif_file: target/lint.sarif }
```

Apa yang Anda peroleh dari setiap langkah:

- **validate-config** — gagal cepat pada `verum.toml` yang cacat. Murah.
- **--new-only-since** — gagalkan PR hanya pada masalah BARU agar baseline
  derau lama tidak menahan setiap perubahan.
- **--max-warnings + --baseline** — pemeriksaan seluruh korpus setelah gerbang
  PR. Baseline membungkam 200 peringatan lama; anggaran menjaga tim agar
  tidak menambah lagi.
- **Unggahan SARIF** — berjalan bahkan saat gagal (`if: always()`) sehingga
  GitHub Code Scanning mendapatkan laporan apa pun hasil build-nya.

## Memigrasikan basis kode lama {#migrating-a-legacy-codebase}

Langkah 1 — mulai dari `minimal` agar hanya galat keras yang muncul:

```toml
[lint]
extends = "minimal"
```

Langkah 2 — nyalakan aturan satu per satu:

```toml
[lint]
extends = "minimal"

[lint.severity]
unused-import         = "warn"        # tambahkan saat siap merapikan impor
deprecated-syntax     = "error"       # sudah menjadi error di minimal
empty-refinement-bound = "error"      # berbasis AST, nol positif palsu
```

Langkah 3 — setelah basis kode bersih, beralihlah ke `recommended`:

```toml
[lint]
extends = "recommended"
```

## Perbaikan otomatis untuk kemenangan mudah {#auto-fix-the-easy-wins}

```bash
verum lint --fix                  # terapkan setiap saran aturan yang dapat diperbaiki otomatis
verum lint --fix && git diff      # tinjau hasilnya
```

Sebagai contoh, `--fix` dapat mengganti `Vec<T>` dengan `List<T>`. Untuk
pemanggilan `Box::new(x)` bergaya Rust, diagnostik `deprecated-syntax`
menyarankan suntingan manual `Heap.new(x)`.

## Menekan satu masalah {#suppressing-one-issue}

Gunakan `@allow / @deny / @warn` di dalam kode sumber untuk kasus di titik
pemanggilan — ketika penekanan memang termasuk *bersama* kode yang
dijelaskannya, bukan di dalam berkas konfigurasi yang jauh:

```verum
@allow("unused-import", reason = "diperlukan oleh makro derive agar terlihat")
mount core.base.protocols.*;

@deny("todo-in-code")
public fn release_critical_path() { /* … */ }

@warn("deprecated-syntax")
fn experimental_path() { /* … */ }
```

Argumen pertama adalah **literal string** (nama aturan memakai kebab-case yang
tidak dapat diurai sebagai pengenal Verum). Cakupan penekanan adalah span
sumber item tersebut; kecocokan paling spesifik (terkecil) menang saat
tumpang tindih; atribut di dalam sumber selalu mengalahkan `[lint.severity]`
dan flag CLI. Lihat **[Referensi → Registri atribut → Penekanan lint](/id/docs/reference/attribute-registry#lint-suppression-promotion)**.

Anda juga dapat menekan pada tingkat aturan melalui konfigurasi:

```toml
[lint.severity]
unused-import = "off"       # secara global
```

…atau per berkas, ketika derau terkonsentrasi pada sekumpulan jalur yang
diketahui (modul lama, glue yang dihasilkan, pengujian integrasi):

```toml
[lint.per_file_overrides]
"src/legacy/**"  = { allow = ["unused-import", "deprecated-syntax"] }
"tests/**"       = { allow = ["unused-result", "todo-in-code"] }
"src/codegen/glue.vr" = { allow = ["unused-import"] }
```

Pola glob memahami `**`, `**/`, `/**`, `*` (satu segmen), dan `*` substring
umum. Ketika beberapa pola cocok dengan berkas yang sama, pola yang paling
spesifik (terpanjang) yang menang.

## Menangkap jebakan tipe penyempurnaan {#catching-refinement-type-traps}

Dua aturan berbasis AST menemukan bug yang tidak dilihat linter lain:

```verum
type Always is Int{ true };                  // petunjuk: redundant-refinement
type Empty  is Int{ it > 100 && it < 50 };   // GALAT: empty-refinement-bound
//                                              batas `101..=49` kosong
```

`Empty` tidak dapat dikonstruksi — setiap titik pemanggilan yang mengira
memiliki nilai bertipe `Empty` adalah kode mati. Menangkap hal ini saat lint
jauh lebih murah daripada saat runtime.

## Menulis aturan AST lokal proyek {#author-a-project-local-ast-rule}

Ingin melarang `.unwrap()` di kode produksi tanpa menulis pass Rust?
`[lint.custom.ast_match]` mendeskripsikan bentuk AST secara deklaratif:

```toml
# verum.toml
[[lint.custom]]
name        = "no-unwrap-in-prod"
description = "use `?` or `expect(\"why\")` instead of unwrap()"
severity    = "error"
paths       = ["src/"]
exclude     = ["src/legacy/"]
[lint.custom.ast_match]
kind   = "method_call"
method = "unwrap"
```

Bentuk lain yang tersedia langsung siap pakai:

```toml
# Larang setiap pemanggilan `panic(...)` langsung.
[[lint.custom]]
name        = "no-direct-panic"
severity    = "warn"
description = "panics belong behind a refinement-checked precondition"
[lint.custom.ast_match]
kind = "call"
path = "panic"

# Tampilkan setiap item `@deprecated` — berguna sebelum memotong rilis.
[[lint.custom]]
name        = "no-deprecated"
severity    = "warn"
description = "@deprecated items must be removed before release"
[lint.custom.ast_match]
kind = "attribute"
name = "deprecated"

# Larang setiap blok `unsafe { ... }` di lapisan aplikasi.
[[lint.custom]]
name        = "no-unsafe-blocks-in-app"
severity    = "error"
description = "unsafe is reserved for the runtime / FFI bridges"
paths       = ["src/app/"]
[lint.custom.ast_match]
kind = "unsafe_block"
```

Aturan pola-AST jauh lebih presisi daripada aturan regex — aturan ini berjalan
menelusuri modul yang sudah diurai melalui `verum_ast::visitor::Visitor`,
sehingga tidak akan terpicu oleh teks di dalam literal string atau komentar.
Perhatikan bahwa `paths` dan `exclude` pada `[[lint.custom]]` mencocokkan
substring jalur secara literal (seperti `"src/"` atau `"src/legacy/"`), berbeda
dengan `[lint.per_file_overrides]` yang menggunakan pola glob. Aturan kustom
ikut serta dalam `[lint.severity]`, penggantian per berkas, dan `@allow(...)`
persis seperti aturan bawaan.

## Membaca keluaran lint secara terprogram {#reading-lint-output-programmatically}

```bash
verum lint --format json \
  | jq -c 'select(.event == "lint" and .level == "error")' \
  | jq -s '. | length'   # jumlah galat
```

Skemanya stabil antar rilis — lihat bagian
[konfigurasi lint § format keluaran](/id/docs/reference/lint-configuration#severity-output-fix-policy).

## Lihat juga {#see-also}

- **[Referensi → Konfigurasi lint](/id/docs/reference/lint-configuration)** — skema lengkap.
- **[Referensi → Aturan lint](/id/docs/reference/lint-rules)** — setiap aturan + contoh.
- **[Arsitektur → Mesin lint](/id/docs/architecture/lint-engine)** — internal (pemindaian teks + AST).
- **[Perkakas → CLI](/id/docs/tooling/cli)** — referensi cepat `verum lint`.
