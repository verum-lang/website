---
sidebar_position: 15
title: Generator makalah otomatis
description: "Dokumentasi Verum: Generator makalah otomatis."
locale: "id"
canonicalId: "tooling/auto-paper"
canonicalSha256: "f516c0e3439fd1b5"
slug: "/id/docs/tooling/auto-paper"
---

# `verum doc-render` — Generator dokumentasi makalah otomatis {#verum-doc-render-auto-paper-documentation-generator}

Korpus Verum berfungsi sekaligus sebagai bukti formal dan draf makalah.
**`verum doc-render` menjadikan korpus `.vr` sebagai satu-satunya sumber kebenaran**:
perintah ini menelusuri setiap deklarasi `theorem`, `lemma`, `corollary`, dan `axiom`
dalam proyek (atau hanya deklarasi `public` dengan `--public`), memproyeksikan
setiap item menjadi `DocItem` bertipe, dan menghasilkan Markdown, LaTeX, atau HTML
secara langsung dari berkas `.vr` Anda.

## Mulai cepat {#quick-start}

Teorema mandiri dan fungsi pembantu yang dapat dieksekusi dalam sebuah berkas `.vr` yang diproyeksikan langsung oleh `verum doc-render` menjadi LaTeX, Markdown, HTML, atau graf sitasi:

```verum
/// Additivity of nonnegative sums — a theorem declaration projected by `verum doc-render`.
theorem add_zero_right(n: Int)
    ensures n + 0 == n
{
    proof by auto
}

fn sum_range(limit: Int) -> Int {
    let mut acc = 0;
    let mut i = 1;
    while i <= limit {
        acc = acc + i;
        i = i + 1;
    }
    acc
}

fn main() {
    let total = sum_range(5);
    assert_eq(total, 15);
    print(f"auto-paper corpus item verified: sum(1..=5) = {total}");
}
```

## Apa yang Anda dapatkan {#what-you-get}

- **LaTeX** — isi draf makalah yang kompatibel dengan templat arXiv / Zenodo.
  Setiap deklarasi menggunakan lingkungan kanonis
  `theorem` / `lemma` / `corollary` / `axiom` dengan
  `\label` yang dapat dirujuk silang. Aksioma tidak menghasilkan `\begin{proof}`.
- **Markdown** — keluaran web yang ramah CommonMark dengan daftar isi
  di bagian atas halaman, ID jangkar, daftar langkah pembuktian bernomor, serta
  callout hash penutupan (closure hash) opsional.
- **HTML** — elemen semantik `<article class="verum-item verum-{kind}">`
  per deklarasi, dilengkapi ID jangkar dan navigasi tingkat atas.
  Siap dimasukkan ke dalam generator situs statis.
- **Graf sitasi DOT / JSON** — seluruh sisi sitasi dari setiap deklarasi
  sebagai digraf Graphviz (atau JSON daftar sisi).
- **Audit referensi silang yang rusak** — gerbang CI yang memvalidasi sitasi
  korpus dan keluar dengan kode bukan nol jika terdapat referensi menggantung.

## Referensi subperintah {#subcommand-reference}

```bash
verum doc-render render     [--format md|markdown|tex|latex|html] \
                            [--out <PATH>] [--public]
verum doc-render graph      [--format dot|json] [--public]
verum doc-render check-refs [--format plain|json] [--public]
```

Alias format:

- `md` → `markdown`
- `tex` → `latex`

`--public` membatasi korpus hanya pada deklarasi dengan visibilitas publik
(bawaannya menghasilkan segala sesuatu yang dapat dijangkau, termasuk
lema internal proyek).

`--out <PATH>` menulis korpus yang dirender ke disk; tanpanya,
keluaran dikirim ke stdout.

### `render` {#render}

Merender seluruh korpus sebagai satu dokumen tunggal. Contoh keluaran
Markdown:

````markdown
# Verum corpus — formal statements

Auto-generated from 142 declaration(s).  Each statement carries a
kernel-cert hash; readers can re-check via `verum cache-closure decide`.

## Table of contents

- [theorem — yoneda_full_faithful](#theorem-yoneda-full-faithful)
- [lemma — succ_pos_lemma](#lemma-succ-pos-lemma)
- ...

---

## <a id="theorem-yoneda-full-faithful"></a>Theorem `yoneda_full_faithful`

The Yoneda embedding `Y : C -> [C^op, Set]` is fully faithful.

**Signature:**

```verum
theorem yoneda_full_faithful(...)
```

**Statement (ensures):**

- `forall (X Y: C). hom(X, Y) ≃ Nat(Y(X), Y(Y))`

**Proof:**

1. `intro`
2. `apply yoneda_lemma`
3. `auto`

**Cites:** [`yoneda_lemma`](#ref-yoneda-lemma)

**Framework citations:**

- *lurie_htt*: HTT 6.2.2.7

**Closure hash:** `7b2a90c4…` (re-check with `verum cache-closure decide yoneda_full_faithful …`)

*Source:* `src/categories/yoneda.vr:42`
````

Keluaran LaTeX untuk item yang sama:

```latex
\begin{theorem}[yoneda\_full\_faithful]
\label{theorem:yoneda\_full\_faithful}
The Yoneda embedding ...

\(\text{forall (X Y: C). hom(X, Y) ≃ Nat(Y(X), Y(Y))}\)
\end{theorem}
\begin{proof}
\begin{enumerate}
\item \texttt{intro}
\item \texttt{apply yoneda\_lemma}
\item \texttt{auto}
\end{enumerate}
\end{proof}
\textbf{Framework citations:} \emph{lurie\_htt}: HTT 6.2.2.7
\textit{Closure hash:} \texttt{7b2a90c4...}
```

Keluaran HTML menghasilkan blok `<article>` yang sesuai dengan atribut `id`
yang diturunkan dari `<kind>:<name>` (Markdown menormalisasi karakter non-alfanumerik
menjadi `-`, LaTeX meng-escape garis bawah pada `\label`, dan HTML mempertahankan
`<kind>:<name>`).

Dalam proyeksi CLI saat ini (`crates/verum_cli/src/commands/doc_render.rs`),
tanda tangan diformat sebagai `<kind> <name>(...)`, klausa `requires` / `ensures`
dan hingga 50 baris badan pembuktian diproyeksikan dari AST yang telah diurai,
atribut `@framework(...)` mengisi sitasi kerangka kerja, sedangkan `docstring`,
`closure_hash`, dan `source_line` secara bawaan bernilai kosong / `None` / `1` kecuali
diisi pada `DocItem` melalui API pustaka `verum_verification::doc_render`.

### `graph` {#graph}

Graf sitasi: `citing → cited`. Simpul diwarnai berdasarkan jenis
item:

- theorem → biru muda
- lemma → hijau muda
- corollary → kuning muda
- axiom → abu-abu muda

```bash
$ verum doc-render graph --format dot
digraph corpus_citations {
  rankdir=LR;
  node [shape=box, style=filled];
  "yoneda_full_faithful" [fillcolor=lightblue, label="yoneda_full_faithful (theorem)"];
  "yoneda_lemma" [fillcolor=lightgreen, label="yoneda_lemma (lemma)"];
  "yoneda_full_faithful" -> "yoneda_lemma";
}
```

Salurkan ke Graphviz untuk menghasilkan SVG / PNG:

```bash
verum doc-render graph --format dot | dot -Tsvg -ocitations.svg
```

Keluaran JSON berupa daftar sisi — berguna untuk perkakas
visualisasi khusus:

```json
{
  "schema_version": 1,
  "item_count": 142,
  "edges": [
    { "from": "yoneda_full_faithful", "to": "yoneda_lemma" },
    { "from": "yoneda_full_faithful", "to": "presheaf_completeness_lemma" }
  ]
}
```

### `check-refs` {#check-refs}

Memvalidasi referensi silang di seluruh korpus menggunakan
`DocCorpus::validate_cross_refs`: setiap target sitasi yang tidak cocok
dengan item korpus lain dilaporkan sebagai rusak dan keluar dengan kode bukan nol. Perlu dicatat
bahwa saat CLI membangun korpus dari berkas `.vr`, pengumpul AST dua-lintasannya
menyaring sitasi pembuktian terhadap daftar izin korpus yang diproyeksikan; pemanggil
yang menyusun atau mendeserialisasi `DocCorpus` secara langsung melalui
`verum_verification::doc_render` juga dapat memvalidasi daftar sitasi
sembarang.

```bash
$ verum doc-render check-refs
✗ Found 2 broken cross-reference(s):
  yoneda_full_faithful → presheaf_completeness_lemma
  msfs_theorem_10_4 → ac_oc_lemma
```

Keluaran JSON:

```json
{
  "schema_version": 1,
  "item_count": 142,
  "broken_count": 2,
  "broken": [
    { "citing_item": "yoneda_full_faithful",
      "broken_target": "presheaf_completeness_lemma" },
    { "citing_item": "msfs_theorem_10_4",
      "broken_target": "ac_oc_lemma" }
  ]
}
```

## Amplop reproduktibilitas {#reproducibility-envelope}

Setiap `DocItem` membawa **hash penutupan** (*closure hash*) opsional (`closure_hash`) —
format hash yang sama yang digunakan oleh [`verum cache-closure`](/id/docs/tooling/incremental-cache).
Ketika diisi pada item yang dirender, pembaca makalah hasil render dapat menjalankan:

```bash
verum cache-closure decide yoneda_full_faithful \
    --signature "<copied from paper>" \
    --body "<copied from paper>" \
    --cite framework_lurie_htt
```

untuk memeriksa pernyataan terhadap singgahan penutupan lokal. Proyeksi
`verum doc-render render` pada CLI saat ini membiarkan `closure_hash`
tidak disetel (`None`); isi `DocItem.closure_hash` melalui
`verum_verification::doc_render` ketika menyematkan hash penutupan ke dalam
keluaran yang dirender.

## Ekstraksi sitasi {#citation-extraction}

Ekstraksi sitasi berjalan dalam dua lintasan di atas AST yang telah diurai:

1. **Konstruksi daftar izin** (`build_citation_allowlist`) — mengumpulkan
   nama dasar dari setiap `theorem`, `lemma`, `corollary`, dan
   `axiom` yang diproyeksikan dalam korpus (tunduk pada `--public` jika diaktifkan).
2. **Penelusuran pembuktian AST** (`collect_proof_citations`) — mengunjungi setiap badan
   pembuktian di seluruh posisi taktik (`apply`, `rewrite`, `exact`, `simp`,
   `auto with [...]`, `unfold`, langkah terstruktur `have`/`show`/`suffices`/
   `calc`/`cases`, dan ekspresi), memproyeksikan jalur berkualifikasi ke
   segmen akhirnya, menyaring terhadap daftar izin korpus, serta membuang
   sitasi diri sendiri.

Karena ekstraksi beroperasi pada AST bertipe dan bukan heuristik penamaan
pengenal, deklarasi tidak memerlukan prefiks atau sufiks khusus
agar muncul di graf sitasi.

## Penyaringan visibilitas {#visibility-filtering}

`--public` membatasi keluaran pada deklarasi yang ditandai `public`.
Lema internal proyek tetap berada di dalam korpus (IDE Anda masih melihatnya)
tetapi tidak muncul di makalah yang diterbitkan.

```verum
public theorem add_comm(a: Int, b: Int)
    ensures a + b == b + a
{
    proof by omega
}

// Pembantu internal, dikecualikan saat --public diberikan.
lemma add_zero_right(a: Int)
    ensures a + 0 == a
{
    proof by omega
}
```

## Alur kerja CI tipikal {#typical-ci-workflow}

```bash
# Gerbang pra-penggabungan: sitasi yang rusak menggagalkan build.
verum doc-render check-refs

# Saat rilis: buat ulang artefak makalah.
verum doc-render render --format latex --out paper/sections/auto.tex --public
verum doc-render render --format html  --out site/theorems.html  --public
verum doc-render graph  --format dot   --public | dot -Tsvg -opaper/figs/citations.svg
```

Alur kerja rilis dapat dihubungkan ke pekerjaan yang sama dengan yang menjalankan
`verum verify --closure-cache` sehingga setiap eksekusi CI memverifikasi korpus
sebelum membuat ulang keluaran yang dirender.

## Referensi silang {#cross-references}

- **[Katalog taktik](/id/docs/tooling/tactic-catalogue)** — referensi untuk
  kombinator taktik yang digunakan di dalam badan pembuktian (perender bawaan menghasilkan
  langkah pembuktian sebagai item kode biasa).
- **[Singgahan inkremental](/id/docs/tooling/incremental-cache)** —
  hash penutupan yang mendukung amplop reproduktibilitas.
- **[Verifikasi → korpus pembuktian](/id/docs/verification/proof-corpora)**
  — konvensi tingkat korpus (tata letak berkas, atribusi kerangka kerja,
  kejujuran pembuktian).
- **[Verifikasi → ekspor pembuktian](/id/docs/verification/proof-export)**
  — status ekspor dan batas artefak (`verum export` saat ini
  mengaktifkan `typed-ir` dan `owl2-fs` serta menolak target bukti asing
  seperti Coq, Lean, Dedukti, Agda, dan Metamath sebelum menulis; gunakan
  [pemutaran ulang bukti natif](/id/docs/tooling/native-proof-replay)
  untuk suku bukti natif yang diperiksa).
