---
sidebar_position: 13
title: Perbaikan bukti
description: "Dokumentasi Verum: Perbaikan bukti."
locale: "id"
canonicalId: "tooling/proof-repair"
canonicalSha256: "b8a03c61c26099a3"
slug: "/id/docs/tooling/proof-repair"
---

# `verum proof-repair` — Saran perbaikan terstruktur {#verum-proof-repair-structured-repair-suggestions}

Ketika kernel menolak sebuah suku (*term*) atau pemeriksa tipe gagal pada
suatu kewajiban, perkakas hilir (IDE / REPL / CLI) membutuhkan lebih dari
sekadar pesan kesalahan — perkakas tersebut membutuhkan **saran perbaikan
yang dapat ditindaklanjuti** yang diperingkat berdasarkan kemungkinan,
dilengkapi petunjuk teorema terkait, tautan dokumentasi mendalam, dan
bidang terstruktur yang cocok untuk tindakan kode (*code-action*) IDE.

`verum proof-repair` adalah antarmuka CLI untuk mesin tersebut.

## Mulai cepat {#quick-start}

Fungsi terverifikasi yang memperlihatkan prakondisi yang diperkuat yang disarankan oleh `verum proof-repair` ketika kontrak pengurangan gagal diverifikasi:

```verum
/// A bounded counter illustrating a contract obligation that `verum proof-repair`
/// diagnoses when a guard is missing and verifies once strengthened.
fn safe_decrement(n: Int) -> Int
    requires n > 0
    ensures result >= 0
{
    n - 1
}

fn main() {
    let after = safe_decrement(5);
    assert_eq(after, 4);
    print(f"repaired contract holds: safe_decrement(5) = {after}");
}
```

## Model mental {#mental-model}

Kegagalan bukti / kernel diklasifikasikan ke dalam salah satu dari
sembilan **jenis kegagalan** (*failure kind*) bertipe:

| Jenis | Penyebab |
|---|---|
| `refine-depth`  | K-Refine ditolak: komprehensi ketat-kedalaman gagal memenuhi `dp(P) < dp(A) + 1`. |
| `positivity`    | K-Pos ditolak: pelanggaran positivitas ketat dalam tipe induktif. |
| `universe`      | K-Univ ditolak: ketidakkonsistenan tingkat semesta (*universe level*). |
| `fwax-not-prop` | K-FwAx ditolak: badan aksioma kerangka tidak berada di `Prop`. |
| `adjunction`    | K-Adj-Unit / K-Adj-Counit ditolak: kegagalan bolak-balik (*round-trip*). |
| `type-mismatch` | Unifikasi tipe gagal. |
| `unbound-name`  | Referensi nama tidak terikat. |
| `apply-mismatch`| Tanda tangan target `apply` tidak cocok dengan tujuan. |
| `tactic-open`   | Taktik mengembalikan `Open` — tidak dapat menutup kewajiban. |

Untuk setiap jenis, mesin menghasilkan 1–4 **saran perbaikan**
berperingkat. Setiap saran membawa:

- `snippet` — fragmen kode siap pakai (diterapkan IDE sebagai tindakan kode).
- `rationale` — justifikasi satu baris.
- `applicability` — `machine_applicable` / `maybe_incorrect` /
  `has_placeholders` / `speculative`.
- `score` — tingkat kemungkinan dalam `[0, 1]`.
- `doc_link` — URI referensi simbolik opsional (`null` bila dihilangkan).

## Subperintah {#subcommand}

```bash
verum proof-repair --kind <K> [--field key=value]… \
                   [--max <N>] [--format plain|json]
```

`--field` dapat diulang. Bidang wajib untuk tiap jenis divalidasi di
awal dan pesan kesalahan menyebutkan kunci yang hilang.

### Skema bidang per jenis {#field-schema-per-kind}

| Jenis | Kunci `--field` wajib |
|---|---|
| `refine-depth`  | `refined_type`, `predicate_depth` |
| `positivity`    | `type_name`, `constructor`, `position` |
| `universe`      | `source_universe`, `expected_universe` |
| `fwax-not-prop` | `axiom_name`, `body_sort` |
| `adjunction`    | `side` (harus `unit` atau `counit`) |
| `type-mismatch` | `expected`, `actual` |
| `unbound-name`  | `name` |
| `apply-mismatch`| `lemma_name`, `actual_conclusion`, `goal` |
| `tactic-open`   | `tactic`, `reason` |

### Contoh {#examples}

```bash
$ verum proof-repair --kind apply-mismatch \
    --field lemma_name=add_comm \
    --field actual_conclusion="a + b == b + a" \
    --field goal="x + 0 == x"
Failure kind: apply-mismatch
Suggestions (2):

  1. [0.78 | has_placeholders] // `add_comm` concludes:  a + b == b + a
     ↪ applied lemma's conclusion does not unify with the current goal
  2. [0.35 | maybe_incorrect] apply auto;
     ↪ fall back to the auto tactic — automated proof search may discharge the goal automatically
```

```bash
$ verum proof-repair --kind refine-depth \
    --field refined_type=CategoricalLevel \
    --field predicate_depth=ω·2 \
    --format json
```

```json
{
  "schema_version": 1,
  "kind": "refine-depth",
  "suggestion_count": 2,
  "suggestions": [
    { "snippet": "// reduce the predicate's modal depth ...",
      "rationale": "K-Refine kernel rule requires the refinement predicate's depth to be strictly below the carrier-type's depth + 1",
      "applicability": "has_placeholders",
      "score": 0.85,
      "doc_link": "https://docs.verum.lang/kernel/k-refine" },
    { "snippet": "@require_extension(vfe_7) ...",
      "rationale": "Opt into the K-Refine-omega rule (ordinal-valued depth) when finite-depth refinement is too restrictive",
      "applicability": "speculative",
      "score": 0.45,
      "doc_link": "https://docs.verum.lang/kernel/k-refine-omega" }
  ]
}
```

:::note{title="URI doc_link penanda"}
String `doc_link` yang dipancarkan oleh `DefaultRepairEngine` (misalnya
`https://docs.verum.lang/kernel/k-refine`) merupakan URI referensi aturan
simbolik alih-alih URL web aktif di situs ini. Untuk dokumentasi langsung
mengenai aturan kernel Verum, lihat
[Verifikasi → Kernel tepercaya](/id/docs/verification/trusted-kernel).
:::

## Kontrak validasi — `verum proof-repair` {#validation-contract}

| Aturan | Pesan kesalahan |
|---|---|
| `--kind` tidak dikenal | `unknown --kind 'X' (valid: refine-depth, positivity, …)` |
| `--field` wajib tidak ada | `--kind X requires --field <key>=<value>` |
| `--field` salah format (tanpa `=`) | `--field must be 'key=value', got '...'` |
| `--field` kunci kosong | `--field key must be non-empty` |
| `adjunction --field side=garbage` | `--field side must be 'unit' or 'counit'` |
| `--max 0` | `--max must be > 0` |
| `--format` bukan `plain`/`json` | `--format must be 'plain' or 'json'` |

## Kontrak pemeringkatan {#ranking-contract}

Saran diurutkan berdasarkan skor menurun; seri diputuskan berdasarkan
urutan sumber. Setiap jenis menghasilkan ≥ 1 saran sehingga konsumen IDE
tidak pernah melihat daftar kosong.

## Katalog saran per jenis {#per-kind-suggestion-catalogue}

### `refine-depth` {#refine-depth}

K-Refine menolak tipe penyempurnaan ketat-kedalaman ketika kedalaman modal
predikat tidak berada secara ketat di bawah kedalaman tipe pembawa + 1.
Perbaikan menawarkan:

1. **Kurangi kedalaman predikat** (skor 0.85, `has_placeholders`) —
   perbaikan berprinsip; rumuskan ulang predikat sehingga memenuhi
   `dp(P) < dp(A) + 1`.
2. **Aktifkan K-Refine-omega** (skor 0.45, `speculative`) — ketika
   kedalaman hingga benar-benar terlalu membatasi, minta aturan
   kedalaman bernilai ordinal melalui `@require_extension(vfe_7)`.

### `positivity` {#positivity}

K-Pos menolak rekursi yang tidak positif secara ketat (Berardi 1998
menurunkan `False` dari kemunculan negatif apa pun).

1. **Posisikan ulang referensi rekursif** (skor 0.9,
   `has_placeholders`) — pindahkan tipe rekursif ke posisi positif
   secara ketat (di sebelah kanan setiap panah, jangan pernah di dalam
   argumen bertipe fungsi).
2. **Deklarasikan tipe sebagai koinduktif** (skor 0.35, `speculative`) —
   jika Anda menginginkan referensi diri yang produktif (bukan berdasar baik /
   *well-founded*), gunakan kata kunci `coinductive`
   (`type T is coinductive { ... };`) alih-alih deklarasi induktif.

### `universe` {#universe}

K-Univ mensyaratkan semesta sumber ≤ yang diharapkan.

1. **Tambahkan kenaikan semesta eksplisit** (skor 0.8) — bungkus dalam
   `Lift<T>(_)` atau beri anotasi pada tipe untuk menaikkan tingkat
   semesta.

### `fwax-not-prop` {#fwax-not-prop}

K-FwAx hanya menerima badan aksioma kerangka bertipe `Prop`. Apa pun
selain itu memungkinkan pengguna mempostulatkan fungsi komputabel
sembarang.

1. **Rumuskan ulang sebagai predikat bernilai `Prop`**, atau
2. **Gunakan pengikatan definisional biasa** (`fn`, `const`, atau `type`)
   alih-alih deklarasi `axiom` jika Anda menginginkan definisi yang dapat
   dikomputasi. (Catatan: cuplikan komentar mentah yang dipancarkan oleh
   `DefaultRepairEngine` menggunakan `@def` sebagai prosa ringkas; Verum
   tidak memiliki atribut `@def`.)

### `adjunction` {#adjunction}

K-Adj-Unit / K-Adj-Counit menegakkan identitas bolak-balik α ⊣ ε.

1. **Periksa identitas bolak-balik** (skor 0.7) — verifikasi
   `alpha_of(epsilon(α)) ≡ α` (atau dualnya di sisi kounit) hingga
   ekuivalensi ukuran (*gauge equivalence*).

### `type-mismatch` {#type-mismatch}

Tipe yang disimpulkan dan tipe yang diharapkan berbeda.

1. **Tambahkan konversi / koersi eksplisit** (skor 0.75) atau perbaiki
   suku di sekitarnya.

### `unbound-name` {#unbound-name}

Pengenal yang dirujuk tidak terpecahkan dalam cakupan saat ini.

1. **Tambahkan `mount`** (skor 0.8) — `mount <module>.{name};`.
2. **Kueri `verum proof-draft`** (skor 0.5, `speculative`) untuk kandidat
   lema/taktik berperingkat menggunakan
   `verum proof-draft --theorem <T> --goal <G> --lemma <name:::signature>`
   (catatan: cuplikan komentar mentah yang dipancarkan oleh
   `DefaultRepairEngine` mencetak petunjuk penanda `verum proof-draft --suggest`,
   yang bukan bendera CLI yang valid; lihat
   [Penyusunan draf bukti](/id/docs/tooling/proof-drafting)).

### `apply-mismatch` {#apply-mismatch}

Kesimpulan lema yang diterapkan tidak berunifikasi dengan tujuan saat ini.

1. **Instansiasi lema dengan argumen eksplisit** (skor 0.78,
   `has_placeholders`) — lihat `apply X with [a, b]`.
2. **Beralih ke `apply auto;`** (skor 0.35, `maybe_incorrect`) —
   pencarian SMT portofolio dapat menyelesaikan tujuan secara otomatis.

### `tactic-open` {#tactic-open}

Taktik tidak dapat menutup tujuan; rangkai alternatif atau masuk ke
pembuktian manual.

1. **Rangkai strategi yang lebih ketat** (skor 0.55, `speculative`) —
   `apply <tactic> || apply auto || apply lia`.

## Integrasi IDE tipikal {#typical-ide-integration}

```bash
# Ketika pemanggilan verify gagal dengan penolakan aturan kernel, IDE
# memanggil CLI dengan data kegagalan terstruktur dan menampilkan saran
# teratas sebagai code-action.
verum proof-repair --kind unbound-name --field name=foo_lemma --format json \
| jq '.suggestions[0]'
```

Setiap saran membawa bidang `doc_link` (`null` atau URI referensi aturan
simbolik) bersama `snippet`, `rationale`, `applicability`, dan `score` untuk
perenderan tindakan kode IDE.

## Menyusun mesin perbaikan kustom {#composing-custom-repair-engines}

Mesin lokal proyek terpasang berdampingan dengan katalog bawaan —
adaptor perbaikan LLM, adaptor sadar-korpus MSFS, katalog pintasan
lokal proyek. Antarmuka CLI tetap sama; saran yang digabungkan
diperingkat ulang berdasarkan skor dengan seri diputuskan oleh urutan
sumber.

## Cakupan pemanggilan {#future-integration}

`verum proof-repair` menerima masukan `--kind` dan `--field key=value`
terstruktur secara eksplisit di baris perintah dan menghasilkan saran
perbaikan berperingkat dalam teks biasa atau JSON berversi
(`schema_version: 1`). Integrasi IDE dan skrip otomatisasi memanggil
perintah ini secara langsung menggunakan metadata kegagalan yang
diekstrak dari diagnostik kompilator atau verifikasi, alih-alih proyeksi
sebaris otomatis di dalam `verum verify`.

## Referensi silang {#cross-references}

- **[Verifikasi → contoh penyangkal](/id/docs/verification/counterexamples)**
  — ketika SMT mengembalikan SAT, modelnya adalah detail kegagalan;
  mesin perbaikan ini adalah pelengkap *konstruktif*-nya.
- **[Katalog taktik](/id/docs/tooling/tactic-catalogue)** — banyak
  cuplikan perbaikan mengutip pemanggilan taktik (`apply auto;`,
  `mount X;`); katalog adalah sumber kebenaran untuk bentuk taktik.
- **[Referensi → glosarium](/id/docs/reference/glossary)** —
  tautan silang ke deskripsi kode kesalahan.
