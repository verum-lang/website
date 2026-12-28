---
sidebar_position: 20
title: "Koordinat MSFS (Framework, ν, τ)"
description: "Dokumentasi Verum: Koordinat MSFS (Framework, ν, τ)."
locale: "id"
canonicalId: "verification/msfs-coord"
canonicalSha256: "c10ad16c124fab5f"
slug: "/id/docs/verification/msfs-coord"
---

# Koordinat MSFS — Kisi `(Framework, ν, τ)` untuk Teorema {#msfs-coordinate-framework-ν-τ-lattice-for-theorems}

> Setiap teorema dalam Verum memiliki koordinat MSFS kanonik
> `(Framework, ν, τ)`: fondasi Rich mana yang menjadi ketergantungannya, pada
> stratum-ν Diakrisis mana ia berada, dan apakah buktinya
> intensional (τ=1) atau ekstensional (τ=0). Koordinat tersebut
> dihitung pada waktu audit dan memproyeksikan teorema ke dalam
> 2-stack pengklasifikasi `𝔐` milik MSFS.


---

## Mulai cepat {#quick-start}

Representasikan tripel koordinat ordinal berhingga dan bandingkan posisi stratum MSFS secara leksikografis:

```verum
/// Finite ordinal coordinate triple modeling an MSFS stratum position.
type Coord is { foundation: Int, stratum: Int, level: Int };

fn coord_le(a: &Coord, b: &Coord) -> Bool {
    if a.foundation != b.foundation { return a.foundation < b.foundation; }
    if a.stratum != b.stratum { return a.stratum < b.stratum; }
    a.level <= b.level
}

fn main() {
    let c0 = Coord { foundation: 0, stratum: 1, level: 0 };
    let c1 = Coord { foundation: 0, stratum: 2, level: 1 };
    assert(coord_le(&c0, &c1));
    print(f"msfs-coord ordered: ({c0.foundation},{c0.stratum},{c0.level}) <= ({c1.foundation},{c1.stratum},{c1.level})");
}
```

## 1. Pengklasifikasi MSFS {#1-the-msfs-classifier}

`𝔐` adalah ruang moduli sistem formal — 2-stack pengklasifikasi
dari MSFS ([Sereda 2026,
DOI 10.5281/zenodo.19755781](https://doi.org/10.5281/zenodo.19755781)):
titik-titiknya adalah kelas ekuivalensi-Morita dari *fondasi Rich*
(teori formal yang memenuhi (R1)–(R5)), dan k-morfismanya adalah
interpretasi setia dan ekuivalensi alami yang dapat dibuktikan.

Suatu teorema T memiliki *koordinat* `(Fw, ν, τ)` dalam `𝔐`:

- **Fw** — jejak kerangka kerja (framework footprint): himpunan aksioma
  `@framework(name, citation)` yang menjadi ketergantungan T. Dihitung dengan menelusuri
  CoreTerm milik T dan mengekstrak setiap simpul `FrameworkAxiom`.
- **ν** — ordinal stratifikasi-kedalaman Diakrisis: seberapa
  teriterasi-M penalaran T tersebut. Berhingga untuk bukti induktif
  biasa; ω untuk bukti yang memanggil infrastruktur ∞-kategoris;
  ω·n+k untuk bukti yang mengomposisikan beberapa ketergantungan stratum-ω.
- **τ** — penanda intensional: `true` (intensional, irisan-MLTT)
  untuk bukti yang menghormati kesamaan intensional; `false`
  (ekstensional, irisan-ETT) untuk bukti yang bergantung pada keruntuhan
  operator-aljabar atau definisional (misalnya rekonstruksi Connes,
  klasifikasi Petz).

Koordinat dihitung dan dimunculkan melalui:

```bash
verum audit --coord               # keluaran polos
verum audit --coord --format json # ramah-CI
```

Perintah ini menelusuri setiap berkas `.vr` di bawah direktori manifes proyek saat ini
(tidak menerima argumen jalur posisional).

---

## 2. Tipe Ordinal {#2-the-ordinal-type}

ν adalah *ordinal terhitung*; `core.theory_interop.coord` mengirimkan
pengkodean yang mencakup segala hal di bawah ε₀ — jauh lebih banyak daripada yang dibutuhkan
enam-paket standar. Pengkodean tersebut adalah prefiks bentuk-normal-Cantor
kanonik di bawah ε₀:

```verum
@derive(Clone)
public type Ordinal is {
    omega_coefficient: Int,   // 0 ⇒ berhingga; 1 ⇒ ω; 2 ⇒ ω·2; …
    finite_offset:     Int,   // sisa aditif
};
```

Pasangan `(omega_coefficient, finite_offset)` mengkodekan ordinal
`ω·omega_coefficient + finite_offset`, sehingga:

| Ordinal | `omega_coefficient` | `finite_offset` |
|---|---|---|
| 0 | 0 | 0 |
| 1, 2, 3, … | 0 | 1, 2, 3, … |
| ω | 1 | 0 |
| ω + 1, ω + 2 | 1 | 1, 2 |
| ω·2 | 2 | 0 |
| ω·2 + 1 | 2 | 1 |
| ω·n + k | n | k |

Konstruktor:

```verum
ord_zero()                   // 0
ord_finite(n)                // n
ord_omega()                  // ω
ord_omega_plus(k)            // ω + k
ord_omega_times(n)           // ω · n
ord_omega_times_plus(n, k)   // ω·n + k
```

Perbandingan `ord_lt(a, b)` bersifat leksikografis pada pasangan tersebut —
setia secara ketat terhadap relasi `<` ordinal hingga ε₀:
`ω·a₁ + b₁ < ω·a₂ + b₂  ⇔  a₁ < a₂ ∨ (a₁ = a₂ ∧ b₁ < b₂)`.
`ord_max` mengembalikan lex-max; `ord_eq` adalah kesamaan struktural.

Pengkodean yang sama berada di `crates/verum_cli/src/commands/audit.rs`
(`CliOrdinal`) sehingga stdlib `.vr` dan CLI sepakat byte-demi-byte pada
perenderan-ν. Pengkodean bersama tersebut merupakan sumber kebenaran tunggal.

---

## 3. Tabel-ν enam-paket standar {#3-the-standard-six-pack-ν-table}

`core.theory_interop.coord.coord_for_framework` (dikonsumsi oleh
`core.theory_interop.coord.coord_of`) menyediakan pencarian `(framework, ν, τ)`
terkurasi untuk paket fondasional standar
([permukaan verifikasi](framework-axioms.md)) beserta `owl2_fs` dan
artikulasi Actic netral:

| Kerangka Kerja | ν | Justifikasi |
|---|---|---|
| `actic.raw` | 0 | Tidak ada fondasi; elemen netral kisi. |
| `lurie_htt` | ω | Pelengkapan ∞-kat, infrastruktur stratum-ω. |
| `schreiber_dcct` | ω + 2 | ∞-topos kohesif memperluas `lurie_htt` dengan `∫ ⊣ ♭ ⊣ ♯` (dua modalitas tambahan). |
| `connes_reconstruction` | ω | ∞-presentasi operator-aljabar; kedalaman yang sama dengan Lurie HTT. |
| `petz_classification` | 2 | Metrik matriks berdimensi-hingga; analisis berbatas. |
| `arnold_catastrophe` | 2 | Pengklasifikasi bentuk-normal kodim ≤ 4; kodim berbatas. |
| `baez_dolan` | ω + 1 | n-kategori dengan hipotesis stabilisasi. |
| `owl2_fs` | 1 | Fragmen terputuskan-SROIQ DL; orde-pertama dengan kedalaman modal berbatas. |

Kerangka kerja yang tidak dikenal / didefinisikan pengguna dipetakan ke `MsfsCoordOrigin.Unregistered`
(dan `"diakrisis"` dipetakan ke `MsfsCoordOrigin.MetaClassifier`), yang mana
`coord_label()` mengembalikan `Maybe.None` alih-alih tupel baku `(0, intensional)`.
Katalog terkurasi di `core/theory_interop/coord.vr` saat ini
mencakup 28 entri kerangka kerja ditambah `"diakrisis"`.

---

## 4. Penanda-τ {#4-the-τ-flag}

τ memisahkan fondasi *intensional* (Per Martin-Löf — tipe
adalah proposisi, kesamaan adalah jalur) dari fondasi *ekstensional*
(Bishop — tipe adalah himpunan, kesamaan terputuskan). Kernel Verum
adalah τ=1 (intensional, garis dasar kubikal CCHM); sebuah paket aksioma
kerangka kerja bernilai τ=1 jika badannya membahas struktur intensional
(ekuivalensi, jalur, homotopi) dan τ=0 jika membahas struktur
ekstensional (aljabar operator, proyeksi ruang-Hilbert,
metrik matriks berbatas).

| Kerangka Kerja | τ | Catatan |
|---|---|---|
| `actic.raw` | ekstensional | Ekstensional secara trivial — tanpa fondasi. |
| `lurie_htt` | intensional | Kuasi-kategori, ekuivalensi ∞-kategoris. |
| `schreiber_dcct` | intensional | Primitif ∞-topos kohesif adalah jalur. |
| `connes_reconstruction` | ekstensional | Keruntuhan definisional rangkap-tiga spektral. |
| `petz_classification` | ekstensional | Fungsi monoton-operator diputuskan hingga kesamaan definisional. |
| `arnold_catastrophe` | intensional | Bentuk normal bencana topologis. |
| `baez_dolan` | intensional | Infrastruktur n-kategoris bersifat intensional. |
| `owl2_fs` | intensional | Pohon sintaks DL membawa informasi jalur intensional. |

Fungsi `coord_of(α)` mengembalikan `MsfsCoord { framework: Text, origin: MsfsCoordOrigin }`
dengan `origin` berupa `Catalogue(Ordinal, Bool) | Supplied(Ordinal, Bool) | Unregistered | MetaClassifier`;
panggil `coord_label(c)` untuk memproyeksikan `Maybe<MsfsLabel>` (`{ ordinal, tau }`).

---

## 5. Proyeksi `theorem_coord` {#5-the-theoremcoord-projection}

Sebuah teorema biasanya bergantung pada **beberapa** aksioma kerangka kerja.
`theorem_coord` melipat daftar koordinat MSFS menjadi sebuah
`MsfsTheoremCoord`:

```verum
public type MsfsLabel is {
    public ordinal: Ordinal,
    public tau:     Bool,      // true = intensional, false = ekstensional
};

public type MsfsTheoremCoord is {
    dependencies:   List<MsfsCoord>,
    dependency_max: Maybe<MsfsLabel>,
};

public fn theorem_coord(coords: List<MsfsCoord>) -> MsfsTheoremCoord;
public fn dependency_coords(t: MsfsTheoremCoord) -> List<MsfsCoord>;
public fn dependency_label(t: MsfsTheoremCoord) -> Maybe<MsfsLabel>;
```

Semantik teori-kisi:

- **`dependencies`** (`dependency_coords`) — mempertahankan setiap masukan
  `MsfsCoord` secara berurutan beserta `MsfsCoordOrigin`-nya.
- **`dependency_max.ordinal`** — supremum (lex max) dari ordinal per aksioma
  ketika setiap ketergantungan memiliki label yang valid. Teorema yang memanggil
  `lurie_htt` (ω) dan `petz_classification` (2) memiliki ν = ω; yang memanggil
  `schreiber_dcct` (ω+2) dan `lurie_htt` (ω) memiliki ν = ω+2.
- **`dependency_max.tau`** — *konjungtif*: teorema bersifat intensional
  hanya jika setiap ketergantungannya intensional. Satu ketergantungan
  ekstensional saja membalik seluruh teorema menjadi ekstensional — ekstensionalitas adalah
  elemen *penyerap* dari konjungsi-τ.

Masukan kosong — atau daftar masukan apa pun yang berisi entri `Unregistered`,
`MetaClassifier`, atau ordinal tidak valid — mengembalikan
`dependency_max: Maybe.None` (`"Empty inputs have no maximum"`).

### 5.1 Contoh pengerjaan {#5-1-worked-example}

```verum
mount core.action.articulation;
mount core.theory_interop.coord;

let mut deps: List<MsfsCoord> = List.new();
deps.push(coord_of(articulation_new("lurie_htt", "Lurie 2009", "yoneda")));
deps.push(coord_of(articulation_new("schreiber_dcct", "Schreiber 2013", "shape")));
deps.push(coord_of(articulation_new("petz_classification", "Petz 1996", "monotone")));

let agg: MsfsTheoremCoord = theorem_coord(deps);

// sup atas { ω, ω+2, 2 } = ω+2, dan petz_classification bersifat ekstensional (tau = false)
match dependency_label(agg.clone()) {
    Maybe.Some(label) => {
        assert(ord_eq(label.ordinal, ord_omega_plus(2)));
        assert(!label.tau);
    },
    Maybe.None => panic("expected complete dependency label"),
}

// Tiga ketergantungan tercatat.
assert(dependency_coords(agg).len() == 3);
```

---

## 6. CLI `verum audit --coord` {#6-the-verum-audit-coord-cli}

`verum audit --coord` menelusuri setiap penanda `@framework(name, "citation")`
dalam proyek (teorema, lema, korolari, aksioma) dan
memproyeksikan setiap kerangka kerja unik ke koordinat `(Framework, ν, τ)`
miliknya. Keluaran polos mengelompokkan berdasarkan kerangka kerja dengan bagian ringkasan
per-teorema; keluaran JSON (`schema_version: 3`) memancarkan `parsed_files`,
`skipped_files`, `frameworks` (masing-masing dengan `origin` serta pasangan terstruktur
`ordinal_omega_coefficient` / `ordinal_finite_offset`),
`per_theorem`, `malformed`, dan `invalid_verify`:

```bash
$ verum audit --coord
         --> Computing MSFS coordinate (Framework, ν, τ) per theorem

Declared MSFS framework labels (Framework, ν, τ)
──────────────────────────────────────────────────
  Parsed 1 .vr file(s), skipped 0 unparseable file(s).

  Found 4 theorem-level marker(s) across 4 framework(s):

  ▸ connes_reconstruction  ν=ω  τ=extensional  (1 marker)
    · axiom spectral_reconstruction  —  Connes-Chamseddine 2008  (src/lib.vr)

  ▸ lurie_htt  ν=ω  τ=intensional  (1 marker)
    · axiom yoneda_full  —  Lurie 2009 — HTT 6.2.2.7  (src/lib.vr)

  ▸ petz_classification  ν=2  τ=extensional  (1 marker)
    · axiom monotone_metrics  —  Petz 1996  (src/lib.vr)

  ▸ schreiber_dcct  ν=ω+2  τ=intensional  (1 marker)
    · axiom cohesive_modalities  —  Schreiber arXiv:1310.7930  (src/lib.vr)
```

Keluaran JSON (terpotong):

```json
{
  "schema_version": 3,
  "parsed_files": 1,
  "skipped_files": 0,
  "frameworks": [
    {
      "framework": "lurie_htt",
      "origin": "catalogue",
      "ordinal": "ω",
      "ordinal_omega_coefficient": 1,
      "ordinal_finite_offset": 0,
      "tau": true,
      "usages": [
        {
          "item_kind": "axiom",
          "item_name": "yoneda_full",
          "citation": "Lurie 2009 — HTT 6.2.2.7",
          "file": "src/lib.vr"
        }
      ]
    }
  ],
  "per_theorem": [],
  "malformed": [],
  "invalid_verify": []
}
```

Pasangan terstruktur `(ordinal_omega_coefficient,
ordinal_finite_offset)` memungkinkan dasbor mengurutkan
`{ω, ω+2, 2, 0}` dengan benar tanpa mengurai glif Unicode.

---

## 7. Tiga operasi interoperabilitas teori {#7-the-three-theory-interop-operations}

`core.theory_interop.core` menyediakan tiga operasi interoperabilitas teori inti:

```verum
public fn load_theory(
    registry: &mut TheoryRegistry,
    theory: Theory,
) -> Maybe<LoadedTheory>;                                    // §10.1

public fn translate(
    source: &LoadedTheory,
    target: &LoadedTheory,
    partial_map: &List<(Int, Int)>,
) -> Maybe<TranslationResult>;                               // §10.2

public fn check_coherence(
    registry: &TheoryRegistry,
    translation_pairs: &List<(Text, Text)>,
) -> CoherenceResult;                                        // §10.3
```

### 7.1 `load_theory` — penyematan Yoneda {#7-1-loadtheory-yoneda-embedding}

Mendaftarkan `Theory` bernama (klaim dan graf kebergantungan) ke dalam
`TheoryRegistry` dan mengembalikan `Maybe.Some(LoadedTheory)` dengan pegangan
registri monotonik (mengembalikan `Maybe.None` jika namanya kosong atau
sudah terdaftar).

### 7.2 `translate` — perluasan Kan {#7-2-translate-kan-extension}

Menghitung batas klaim konservatif/optimistis serta tingkat keparahan obstruksi
`Obs(F) ∈ [0, 1]` dari pemetaan indeks klaim parsial `partial_map` antara
`source` dan `target`, lalu mengembalikan `Maybe.Some(TranslationResult)`
(atau `Maybe.None` jika indeks tidak valid atau sumber terduplikasi).

Penentuan ambang keputusan §10.2 (dalam
`core.theory_interop.coord.TranslationVerdict`):

| Rentang | Keputusan | Menerima? |
|---|---|---|
| `Obs(F) == 0` | Saksi ekuivalensi-Morita | ya |
| `(0, 0.05]` | Terjemahan kuat | ya |
| `(0.05, 0.20]` | Terjemahan sedang | ya |
| `(0.20, 0.50]` | Terjemahan lemah | ya |
| `(0.50, 1]` | Tidak dapat diterjemahkan (tolak) | tidak |

```verum
let verdict: TranslationVerdict = verdict_of(0.10);
match verdict {
    TranslationVerdict.Moderate => print("translation admitted with caveats"),
    _                           => panic("expected Moderate"),
}
assert(verdict_admits(TranslationVerdict.Moderate));
assert(!verdict_admits(TranslationVerdict.Untranslatable));
```

### 7.3 `check_coherence` — penurunan Čech {#7-3-checkcoherence-čech-descent}

Memeriksa terjemahan berpasangan terdaftar yang tercantum dalam
`translation_pairs` terhadap `registry` dan memverifikasi koherensi
segitiga/komposisi lintas tumpang tindih, lalu mengembalikan `CoherenceResult`
beserta pelanggaran tercatat dan tingkat keparahan obstruksinya.

Ini adalah **operasi penurunan** yang memungkinkan suatu *jaringan* terjemahan
teori membentuk gambaran yang konsisten secara global: terjemahan-terjemahan tersebut
sepakat pada tumpang tindih rangkap tiga, sehingga merekat menjadi satu bagian global tunggal.

---

## 8. Tempat mencari dalam basis kode {#8-where-to-look-in-the-codebase}

| Permukaan | Sumber |
|---------|--------|
| §10.1 `load_theory` | `core/theory_interop/core.vr` |
| §10.2 `translate` dan `TranslationVerdict` | `core/theory_interop/core.vr`, `core/theory_interop/coord.vr` |
| §10.3 `check_coherence` | `core/theory_interop/core.vr` |
| §10.4 `coord_of(α)` dan `msfs_coord(...)` | `core/theory_interop/coord.vr` |
| §10.4 `theorem_coord` batas atas multi-kerangka-kerja | `core/theory_interop/coord.vr` |
| `verum audit --coord` keluaran polos + JSON | `crates/verum_cli/src/commands/audit.rs` |
| Tipe `Ordinal` terstruktur (bentuk normal Cantor) | `core/theory_interop/coord.vr` |
| Pembantu pelestarian `ε(α)` terinduksi otomatis | `core/theory_interop/coord.vr` (`auto_induced_epsilon_coord`, `auto_induced_epsilon_coord_preserves`) |

---

## 9. Bacaan lanjutan {#9-further-reading}

- [Aksioma kerangka kerja](framework-axioms.md) — sistem `@framework(name,
  citation)` yang menghasilkan Articulation yang dikonsumsi di sini.
- [Stdlib ganda OC / DC](actic-dual.md) — sisi berpusat-ketergantungan
  dari dualitas tersebut; sumber dari `Articulation` dan `Enactment`.
- [Kebersihan Artikulasi](articulation-hygiene.md) — kebersihan permukaan
  untuk konstruksi rujukan-diri yang berinteraksi dengan
  lapisan aksioma-kerangka-kerja.
- [Kernel tepercaya](trusted-kernel.md) — aturan kernel
  (`K-FwAx`, `K-Refine`) yang mengonsumsi aksioma kerangka kerja.
- Spesifikasi MSFS — mendefinisikan 2-stack moduli `𝔐` dan
  proyeksi `(Fw, ν, τ)` yang diikuti oleh API modul ini. Dokumen
  hulu (pracetak Sereda, MSFS) adalah referensi normatif
  untuk keempat strata `L_Fnd ⊋ L_Cls ⊋ L_Cls_top ⊋ L_Abs`
  dan bukti AFN-T bahwa `L_Abs == ∅`.
