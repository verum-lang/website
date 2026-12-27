---
sidebar_position: 18
title: REPL Bukti
description: "Dokumentasi Verum: REPL Bukti."
locale: "id"
canonicalId: "tooling/proof-repl"
canonicalSha256: "008b0170a7937cc2"
slug: "/id/docs/tooling/proof-repl"
---

# `verum proof-repl` — REPL bukti langsung dengan umpan balik bertahap {#verum-proof-repl-live-proof-repl-with-stepwise-feedback}

`verum proof-repl` adalah penggerak batch non-interaktif untuk mesin
status REPL bukti. Terapkan taktik, bernavigasi dengan *undo* / *redo*,
minta petunjuk, dan hasilkan pohon bukti sebagai Graphviz DOT — semua
dari shell, dengan umpan balik tingkat kernel penuh pada setiap
langkah.

Alat ini dirancang untuk tiga audiens:

- **Matematikawan** yang menyusun bukti langkah demi langkah dalam
  berkas skrip dan memutarnya ulang secara deterministik.
- **Integrasi IDE / TUI** (konsumen produksi alaminya) yang menyematkan
  mesin status yang sama dan menampilkannya sebagai panel.
- **Skrip CI** yang mengunci transkrip bukti sebagai pengujian regresi.

## Mulai cepat {#quick-start}

Lema aritmetika kecil dan pemeriksaan yang dapat dijalankan yang siap ditelusuri langkah demi langkah di `verum proof-repl`:

```verum
/// A small arithmetic lemma suitable for stepwise replay in `verum proof-repl`.
lemma add_comm_int(a: Int, b: Int)
    ensures a + b == b + a
{
    proof by auto
}

fn sum_pair(a: Int, b: Int) -> Int {
    a + b
}

fn main() {
    let lhs = sum_pair(13, 29);
    let rhs = sum_pair(29, 13);
    assert_eq(lhs, rhs);
    print(f"proof-repl lemma checked: {lhs} == {rhs}");
}
```

## Model mental {#mental-model}

Sebuah sesi REPL memiliki tiga hal:

1. Sebuah **teorema** (nama + proposisi yang difokuskan) dan sebuah
   **cakupan lema** yang digunakan pemeriksa kernel untuk memvalidasi
   langkah `apply NAME`.
2. Sebuah **tumpukan riwayat** taktik yang diterima — setiap `apply`
   mendorong (*push*) saat berhasil. `undo` mengeluarkan (*pop*) yang
   teratas ke tumpukan *redo*; `apply` baru setelah `undo` mengosongkan
   tumpukan *redo*.
3. Sebuah **pohon bukti** — graf asiklik berarah dari langkah-langkah
   yang diterima, cocok untuk visualisasi sebagai Graphviz DOT.

Setiap perintah menghasilkan respons bertipe yang membawa cuplikan
status baru beserta putusan langkah (`Accepted` / `Rejected` dengan
penyebab / `NoOp` / `Hints` / `Tree`). Langkah yang ditolak **tidak
mengubah status** — kontrak gagal-tertutup (*fail-closed*) LCF tetap
terjaga.

Sesi CLI batch (`DefaultReplSession`) memvalidasi setiap langkah taktik
melalui `PatternKernelChecker` (memeriksa bentuk taktik kanonis dan
memecahkan `apply NAME` terhadap cakupan `--lemma` yang diberikan).
Penyelesaian bukti semantik penuh dilakukan oleh `verum verify` dan
`verum elaborate-proof`.

## Referensi subperintah {#subcommand-reference}

```bash
verum proof-repl batch --theorem <T> --goal <G> [--lemma ...]
                       [--commands <FILE>] [--cmd <LINE>]…
                       [--format plain|json]

verum proof-repl tree  --theorem <T> --goal <G> [--lemma ...]
                       [--apply <STEP>]…
```

### `batch` {#batch}

Jalankan urutan perintah REPL secara non-interaktif. Perintah berasal
dari berkas (`--commands`) dan/atau bendera `--cmd` berulang; kedua
aliran digabungkan dalam urutan CLI (berkas terlebih dahulu, lalu
sebaris).

#### Sintaks skrip perintah {#command-script-syntax}

Satu perintah per baris. Baris kosong dan komentar `#` dilewati.

| Baris | Perintah |
|---|---|
| `apply <tactic>` (atau `<tactic>` langsung) | Terapkan sebuah taktik. |
| `undo` | Batalkan langkah terakhir yang diterima. |
| `redo` | Terapkan kembali langkah yang baru saja dibatalkan. |
| `status` | Cetak cuplikan tujuan terbuka. |
| `show-goals` | Sama dengan `status` (alias). |
| `show-context` | Sama dengan `status` (hipotesis + lema dalam cakupan). |
| `visualise` (atau `visualize`) | Render pohon bukti saat ini sebagai DOT. |
| `hint` | Hingga 5 saran langkah berikutnya yang diperingkat. |
| `hint <N>` | Hingga `N` saran. |
| `# anything` | Komentar, dilewati. |

Baris tanpa kata kunci diperlakukan sebagai `apply <line>` demi
ergonomi — `intro` dan `apply intro` adalah setara.

#### Keluaran teks biasa {#plain-output}

```bash
$ verum proof-repl batch \
    --theorem succ_pos \
    --goal "succ(x) > 0" \
    --lemma "succ_pos_lemma:::forall x. x > 0 -> succ(x) > 0" \
    --cmd "intro h" \
    --cmd "apply succ_pos_lemma" \
    --cmd "auto" \
    --cmd visualise
REPL transcript (4 command(s) executed):

  [  1] ✓ apply  intro h  (0ms)  history=1
  [  2] ✓ apply  apply succ_pos_lemma  (0ms)  history=2
  [  3] ✓ apply  auto  (0ms)  history=3
  [  4] visualise:
         digraph proof_tree { ... }

Summary:
  Accepted      3
  Tree          1

Final state:
  history_depth : 3
  redo_depth    : 0
  applied_steps : 3 step(s)
```

#### Keluaran JSON {#json-output}

Muatan terstruktur cocok untuk konsumsi IDE / CI:

```json
{
  "schema_version": 1,
  "count": 4,
  "responses": [
    { "kind": "Accepted", "tactic": "intro h", "elapsed_ms": 0,
      "snapshot": { "theorem_name": "succ_pos", "goals": [...], "focused_goal_id": 0,
        "focused_proposition": "succ(x) > 0", "open_goals": ["succ(x) > 0"],
        "applied_steps": ["intro h"], "history_depth": 1, "redo_depth": 0 } },
    { "kind": "Accepted", "tactic": "apply succ_pos_lemma", "elapsed_ms": 0, ... },
    { "kind": "Accepted", "tactic": "auto", "elapsed_ms": 0, ... },
    { "kind": "Tree", "dot": "digraph proof_tree {\n  ...\n}" }
  ],
  "summary": { "Accepted": 3, "Tree": 1 },
  "final_state": { "theorem_name": "succ_pos", "goals": [], "focused_goal_id": null,
    "focused_proposition": "", "open_goals": [],
    "applied_steps": ["intro h", "apply succ_pos_lemma", "auto"],
    "history_depth": 3, "redo_depth": 0 }
}
```

#### Kode keluar {#exit-code}

`batch` keluar dengan kode bukan nol pada **penolakan kernel apa pun** —
ini adalah kontrak ramah-CI: regresi yang merusak transkrip yang
sebelumnya `Accepted` akan menggagalkan build.

### `tree` {#tree}

Terapkan urutan bendera `--apply <STEP>` dan hasilkan pohon bukti yang
dihasilkan sebagai Graphviz DOT. Serupa secara konsep dengan `batch` di
mana semua perintah berupa `apply`, diikuti `visualise` terakhir, namun
hanya mengeluarkan DOT saja — tanpa transkrip, tanpa ringkasan. Salurkan
ke Graphviz:

```bash
verum proof-repl tree \
    --theorem succ_pos --goal "succ(x) > 0" \
    --lemma "succ_pos_lemma:::forall x. x > 0 -> succ(x) > 0" \
    --apply "intro h" \
    --apply "apply succ_pos_lemma" \
    --apply auto \
| dot -Tsvg -oproof.svg
```

Keluar bukan nol pada penolakan kernel apa pun.

## Kontrak validasi — `verum proof-repl batch` {#validation-contract}

| Aturan | Kesalahan |
|---|---|
| `--theorem` kosong | `--theorem must be non-empty` |
| `--goal` kosong | `--goal must be non-empty` |
| `--format` bukan `plain`/`json` | `--format must be 'plain' or 'json', got '<value>'` |
| `--lemma` salah format (tanpa `:::`) | ``--lemma must be `name:::signature[:::lineage]`, got `<value>` `` |
| `--lemma` nama atau tanda tangan kosong | `--lemma name + signature must be non-empty` |
| `apply` telanjang tanpa taktik | `line <N>: apply: tactic must be non-empty` |
| Kesalahan sintaks skrip perintah | `line <N>: <error>` |
| Penolakan apa pun saat `batch` | keluar bukan nol, ``REPL rejected `<tactic>`: <reason>`` |
| Penolakan apa pun saat `tree` | keluar bukan nol, ``tree: kernel rejected `<tactic>`: <reason>`` |

## Cakupan lema {#lemma-scope}

Bendera `--lemma name:::signature[:::lineage]` mencerminkan antarmuka
**[penyusunan bukti](/id/docs/tooling/proof-drafting)**: setiap lema
dalam cakupan dikenali oleh pemeriksa kernel sebagai target `apply NAME`
yang valid. Silsilah bawaannya adalah `repl`.

```bash
--lemma "succ_pos:::forall x. x > 0 -> succ(x) > 0:::core"
--lemma "add_comm:::∀ a b. a + b = b + a:::corpus"
```

## Format DOT pohon bukti {#the-proof-tree-dot-format}

Setiap langkah yang diterima menjadi sebuah simpul; sisi merangkai
penerusnya:

```dot
digraph proof_tree {
  rankdir=TB;
  node [shape=box, style=rounded];
  goal_root [label="goal: succ(x) > 0", style="rounded,filled", fillcolor=lightblue];
  step_1 [label="1: intro h\n(0ms)"];
  step_2 [label="2: apply succ_pos_lemma\n(0ms)"];
  step_3 [label="3: auto\n(0ms)"];
  goal_root -> step_1;
  step_1 -> step_2;
  step_2 -> step_3;
}
```

Salurkan ke `dot -Tsvg` / `dot -Tpng` untuk visualisasi; graf yang
dirender dapat disematkan ke dalam keluaran auto-paper (lihat
**[Generator makalah otomatis](/id/docs/tooling/auto-paper)**).

## Penggunaan CI {#ci-usage}

Kunci transkrip bukti agar perubahan mendatang pada korpus segera
terlihat:

```bash
# .github/workflows/proof-regression.yml
verum proof-repl batch \
    --theorem ring_add_comm \
    --goal "forall a b. a + b = b + a" \
    --commands proofs/ring_add_comm.repl
```

Regresi tingkat kernel apa pun atau penggantian nama target `apply`
menghasilkan kode keluar bukan nol, menggagalkan build. Berkas `.repl`
adalah skrip bukti yang dapat dibaca manusia — mudah di-diff, mudah
ditinjau.

## Ringkasan model mental {#mental-model-summary}

- Sesi REPL menelusuri tumpukan tujuan terbuka dari teorema awal hingga
  tumpukan kosong, satu `apply` pada satu waktu.
- Setiap perintah menghasilkan respons bertipe (`Accepted` / `Rejected` /
  `Undone` / `Redone` / `NoOp` / `Hints` / `Tree` / `Status` / `Error`).
- Tumpukan riwayat (dengan dukungan *redo*) membuat eksplorasi
  interaktif murah: batalkan langkah yang salah, coba yang lain.
- Pohon bukti mencatat setiap langkah yang diterima untuk visualisasi +
  dokumentasi.
- `batch` adalah penggerak non-interaktif; TUI interaktif adalah konsumen
  terpisah dari mesin status yang sama.

## Referensi silang {#cross-references}

- **[Katalog taktik](/id/docs/tooling/tactic-catalogue)** — antarmuka
  kombinator yang harus dipatuhi setiap taktik.
- **[Penyusunan bukti](/id/docs/tooling/proof-drafting)** — ketika
  macet pada suatu tujuan, perintah `hint` milik REPL menggunakan mesin
  saran yang sama.
- **[Perbaikan bukti](/id/docs/tooling/proof-repair)** — ketika suatu
  langkah gagal, mesin perbaikan menghasilkan perbaikan terstruktur
  berperingkat.
- **[Protokol taktik LLM](/id/docs/tooling/llm-tactic)** — loop
  gagal-tertutup bergaya LCF yang memungkinkan LLM mengusulkan taktik;
  pemeriksa kernel REPL berada pada antarmuka yang sama.
- **[Generator makalah otomatis](/id/docs/tooling/auto-paper)** —
  setiap teorema yang dirender dapat menyematkan pohon buktinya (DOT)
  untuk draf makalah.
