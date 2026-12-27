---
sidebar_position: 12
title: Penyusunan bukti
description: "Dokumentasi Verum: Penyusunan bukti."
locale: "id"
canonicalId: "tooling/proof-drafting"
canonicalSha256: "5c97ea1bd813ebdb"
slug: "/id/docs/tooling/proof-drafting"
---

# `verum proof-draft` — Penyusunan bukti tanpa hambatan {#verum-proof-draft-zero-friction-proof-drafting}

`verum proof-draft` adalah antarmuka IDE / REPL / CI untuk
**mesin saran taktik berperingkat** milik Verum. Dengan memberikan nama
teorema + deskripsi tujuan yang sedang difokuskan + daftar lema yang
tersedia, alat ini menghasilkan saran taktik langkah berikutnya yang
diperingkat beserta alasan, skor, dan kategorinya — data persis yang
ditampilkan IDE Anda saat mengarahkan kursor ke tujuan bukti yang terbuka.

## Mulai cepat {#quick-start}

Berkas yang dapat dijalankan berisi lema terbatas dan teorema yang tujuan terbukanya dapat dimasukkan langsung ke `verum proof-draft`:

```verum
lemma succ_strictly_greater(n: Int)
    requires n >= 0 && n < 1000000
    ensures n + 1 > n
{
    proof by auto
}

theorem double_nonneg(n: Int)
    requires n >= 0 && n < 1000000
    ensures n + n >= 0
{
    proof by auto
}

fn clamp_nonneg(x: Int) -> Int {
    if x < 0 { 0 } else { x }
}

fn main() {
    let v = clamp_nonneg(7);
    assert(v + 1 > v);
    assert(v + v >= 0);
    print(f"proof-draft goal checked: v={v}");
}
```

## Model mental {#mental-model}

Status bukti yang sedang difokuskan memiliki:

- Sebuah **tujuan** — proposisi yang sedang Anda coba buktikan saat ini.
- Sebuah **nama teorema** — pemilik badan bukti, digunakan untuk
  atribusi diagnostik.
- Sekumpulan **lema yang tersedia** dalam cakupan, masing-masing dengan
  nama, tanda tangan, dan silsilah (`core` / `corpus` / lokal proyek).

Mesin saran memproyeksikan status ini menjadi daftar **saran** yang
diperingkat. Setiap saran membawa:

- `snippet` — pemanggilan taktik siap pakai (mis. `apply succ_pos`).
- `rationale` — justifikasi satu baris.
- `score` — tingkat kemungkinan dalam `[0, 1]`.
- `category` — `lemma` / `tactic` / `navigation` / `rewrite` / `llm`.

CLI bertindak sebagai lapisan transport: editor / skrip build / shell
Anda memanggilnya dan membaca keluaran terstruktur. Saran yang sama
muncul di panel hover IDE, daftar tindakan kode (*code-action*), dan
item pelengkapan otomatis.

## Subperintah {#subcommand}

```bash
verum proof-draft --theorem <T> --goal <G> \
                  [--lemma name:::signature[:::lineage]]… \
                  [--max <N>] [--format plain|json]
```

Bendera `--lemma` dapat diulang dan menggunakan `:::` sebagai pemisah
multi-komponen (dipilih untuk menghindari bentrokan dengan pengenal, tipe,
dan metakarakter shell umum lainnya):

```text
--lemma name:::signature[:::lineage]

  name      — pengenal stabil (nama yang Anda rujuk melalui `apply name`)
  signature — representasi tipe / proposisi yang dicetak rapi
  lineage   — tag asal-usul, bawaannya "corpus" jika tidak disertakan
```

Contoh:

```bash
$ verum proof-draft \
    --theorem thm \
    --goal "forall x. x > 0 -> succ(x) > 0" \
    --lemma "succ_pos:::forall x. x > 0 -> succ(x) > 0:::core" \
    --max 5
Goal: forall x. x > 0 -> succ(x) > 0
Theorem: thm
Suggestions (5):

  1. [1.00 | lemma] apply succ_pos;
     ↪ lemma succ_pos (core) — score 1.00, signature forall x. x > 0 -> succ(x) > 0
  2. [0.60 | navigation] intro h;
     ↪ goal is a Π-type / implication — introduce the hypothesis as `h`
  3. [0.20 | tactic] apply auto;
     ↪ automated formal verification + tactic-registry search (verify=formal)
  4. [0.18 | tactic] apply lia;
     ↪ linear-integer-arithmetic decision procedure (kernel-checkable witness)
  5. [0.16 | tactic] apply decide;
     ↪ boolean-tautology truth-table decision (kernel-checkable witness)
```

`--max` memotong daftar berperingkat (bawaan 5). `--format json`
menghasilkan muatan terstruktur yang cocok untuk integrasi IDE:

```json
{
  "schema_version": 1,
  "theorem": "thm",
  "goal": "forall x. x > 0 -> succ(x) > 0",
  "suggestion_count": 5,
  "suggestions": [
    { "snippet": "apply succ_pos;", "rationale": "lemma succ_pos (core) — score 1.00, signature forall x. x > 0 -> succ(x) > 0", "score": 1.0000, "category": "lemma" },
    { "snippet": "intro h;", "rationale": "goal is a Π-type / implication — introduce the hypothesis as `h`", "score": 0.6000, "category": "navigation" },
    { "snippet": "apply auto;", "rationale": "automated formal verification + tactic-registry search (verify=formal)", "score": 0.2000, "category": "tactic" },
    { "snippet": "apply lia;", "rationale": "linear-integer-arithmetic decision procedure (kernel-checkable witness)", "score": 0.1800, "category": "tactic" },
    { "snippet": "apply decide;", "rationale": "boolean-tautology truth-table decision (kernel-checkable witness)", "score": 0.1600, "category": "tactic" }
  ]
}
```

## Kontrak pemeringkatan {#ranking-contract}

Mesin bawaan mengikuti tiga aturan:

1. **Unifikasi langsung menang.** Lema yang kesimpulannya cocok secara
   struktural dengan tujuan memperoleh skor 1.0 dan diperingkat pertama.
2. **Tujuan berbentuk Π menawarkan `intro`.** Ketika tujuan berupa
   kuantifier atau implikasi, mesin memunculkan langkah navigasi yang
   sesuai (`intro h`, `witness e`, dll.) pada skor ≥ 0.6.
3. **Selalu tawarkan cadangan.** Bahkan ketika tidak ada kecocokan
   langsung, mesin menghasilkan kandidat taktik cadangan (`apply auto;`
   pada 0.20, `apply lia;` pada 0.18, dan `apply decide;` pada 0.16)
   sehingga pengguna tidak pernah dibiarkan dengan daftar kosong.

Saran berskor nol disaring: lema yang tanda tangannya tidak berbagi
elemen struktural apa pun dengan tujuan dibuang (tidak ada gangguan
`apply unrelated_lemma;`).

## Kontrak validasi — `verum proof-draft` {#validation-contract}

Penangan memvalidasi masukan di awal dan memunculkan kesalahan yang
dapat ditindaklanjuti:

| Aturan | Pesan kesalahan |
|---|---|
| `--theorem` kosong | `--theorem must be non-empty` |
| `--goal` kosong | `--goal must be non-empty` |
| `--max 0` | `--max must be > 0` |
| `--format` bukan `plain` / `json` | `--format must be 'plain' or 'json', got '<value>'` |
| `--lemma` salah format (tanpa `:::`) | ``--lemma must be `name:::signature[:::lineage]`, got `<value>` `` |
| `--lemma` `name` kosong | `--lemma name component must be non-empty` |
| `--lemma` `signature` kosong | `--lemma signature component must be non-empty` |

Setiap aturan menghasilkan kode keluar bukan nol sehingga alur kerja CI
dapat mengandalkan kontrak ini.

## Integrasi IDE tipikal {#typical-ide-integration}

Loop shell sederhana yang dipanggil dari hook "tampilkan saran" milik
editor mana pun:

```bash
verum proof-draft \
  --theorem "$THEOREM" \
  --goal "$FOCUSED_GOAL" \
  --lemma "$LEMMA1:::$SIG1:::$LINEAGE1" \
  --lemma "$LEMMA2:::$SIG2:::$LINEAGE2" \
  --format json \
| jq -r '.suggestions[] | "\(.score)\t\(.snippet)"'
```

Penembolokan (*caching*) per-IDE menjadi urusan konsumen; CLI itu
sendiri bersifat *stateless*.

## Menggunakan saran dalam bukti Anda {#using-suggestions-in-your-proofs}

Ketika IDE mengembalikan daftar berperingkat, alur kerja alaminya adalah
menerapkan saran teratas ke badan bukti yang terbuka dan mengulanginya:

```verum
@verify(formal)
theorem succ_strictly_positive(x: Int)
    requires x > 0
    ensures succ(x) > 0
    proof by {
        // saran #1: apply succ_pos;
        apply succ_pos
    };
```

Jika saran #1 tidak menutup tujuan, mesin berjalan pada status
**asli** — panggil ulang `verum proof-draft` pada tujuan baru yang
dihasilkan oleh bukti parsial tersebut. Sebagian besar integrasi IDE
memperbarui secara otomatis pada setiap ketikan tombol.

## Menyusun mesin saran kustom {#composing-custom-suggestion-engines}

CLI `verum proof-draft` menjalankan `DefaultSuggestionEngine`. Integrasi
pustaka dan IDE dapat mengimplementasikan serta menyusun backend
`verum_verification::proof_drafting::SuggestionEngine` tambahan — seperti
adaptor proposal atau pencocok samar (*fuzzy matcher*) pencarian
registri — menggabungkan dan memeringkat ulang daftar `Suggestion`
berdasarkan skor sebelum menyajikannya kepada pengguna.

## Referensi silang {#cross-references}

- **[Katalog taktik](/id/docs/tooling/tactic-catalogue)** — antarmuka
  kombinator dasar tempat setiap saran dibangun.
- **[Perbaikan bukti](/id/docs/tooling/proof-repair)** — ketika suatu
  tujuan *gagal*, mintalah mesin perbaikan untuk memberikan perbaikan
  terstruktur berperingkat.
- **[Verifikasi → DSL taktik](/id/docs/verification/tactic-dsl)** —
  sintaks skrip bukti yang menjadi hasil kompilasi saran.
- **[Verifikasi → bukti](/id/docs/verification/proofs)** — tata bahasa
  badan bukti lengkap dan model eksekusinya.
