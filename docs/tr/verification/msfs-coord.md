---
sidebar_position: 20
title: "MSFS Koordinatı (Framework, ν, τ)"
description: "Verum dokümantasyonu: MSFS Koordinatı (Framework, ν, τ)."
locale: "tr"
canonicalId: "verification/msfs-coord"
canonicalSha256: "c10ad16c124fab5f"
slug: "/tr/docs/verification/msfs-coord"
---

# MSFS Koordinatı — Teoremler için `(Framework, ν, τ)` Kafesi {#msfs-coordinate-framework-ν-τ-lattice-for-theorems}

> Verum'daki her teoremin kanonik bir MSFS koordinatı
> `(Framework, ν, τ)` vardır: hangi Zengin temellere bağımlı olduğu,
> hangi Diakrisis ν-katmanında yaşadığı ve kanıtının içlemsel (τ=1)
> mi yoksa kaplamsal (τ=0) mı olduğu. Koordinat denetim zamanında
> hesaplanır ve teoremi MSFS'nin sınıflandırıcı 2-yığını `𝔐` içine
> iz düşürür.


---

## Hızlı başlangıç {#quick-start}

Sonlu bir ordinal koordinat üçlüsünü temsil edin ve MSFS katman konumlarını sözlük sırasıyla karşılaştırın:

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

## 1. MSFS sınıflandırıcısı {#1-the-msfs-classifier}

`𝔐` biçimsel sistemlerin modül uzayıdır — MSFS'nin sınıflandırıcı
2-yığını ([Sereda 2026,
DOI 10.5281/zenodo.19755781](https://doi.org/10.5281/zenodo.19755781)):
noktaları *Zengin temellerin* ((R1)–(R5) koşullarını sağlayan biçimsel
kuramlar) Morita-eşdeğerlik sınıflarıdır ve k-morfizmaları sadık
yorumlar ile kanıtlanabilir doğal eşdeğerliklerdir.

Bir T teoremi `𝔐` içinde bir `(Fw, ν, τ)` *koordinatına* sahiptir:

- **Fw** — çerçeve ayak izi: T'nin bağımlı olduğu `@framework(name,
  citation)` aksiyomları kümesi. T'nin CoreTerm yapısı gezilerek
  ve her `FrameworkAxiom` düğümü çıkarılarak hesaplanır.
- **ν** — Diakrisis derinlik-katmanlaşma ordinali: T'nin akıl
  yürütmesinin ne kadar M-yinelenmiş olduğu. Sıradan tümevarımsal
  kanıtlar için sonlu; ∞-kategorik altyapıyı çağıran kanıtlar için ω;
  birden fazla ω-katmanı bağımlılığını birleştiren kanıtlar için ω·n+k.
- **τ** — içlemsel bayrak: içlemsel eşitliğe saygı duyan kanıtlar için
  `true` (içlemsel, MLTT dilimi); operatör-cebirsel veya tanımsal
  çökmeye bağlı kanıtlar için `false` (kaplamsal, ETT dilimi)
  (ör. Connes yeniden inşası, Petz sınıflandırması).

Koordinat şu komutlarla hesaplanır ve yüzeye çıkarılır:

```bash
verum audit --coord               # düz çıktı
verum audit --coord --format json # CI dostu
```

Komut, geçerli proje bildirim dizini altındaki tüm `.vr` dosyalarını tarar
(konumsal yol argümanı kabul edilmez).

---

## 2. Ordinal türü {#2-the-ordinal-type}

ν *sayılabilir bir ordinaldir*; `core.theory_interop.coord`,
ε₀ altındaki her şeyi kapsayan bir kodlama sunar — standart altılı
paketin ihtiyaç duyduğundan çok daha fazlasını. Kodlama, ε₀ altındaki
kanonik Cantor normal biçimi ön ekidir:

```verum
@derive(Clone)
public type Ordinal is {
    omega_coefficient: Int,   // 0 ⇒ sonlu; 1 ⇒ ω; 2 ⇒ ω·2; …
    finite_offset:     Int,   // toplamsal kalan
};
```

`(omega_coefficient, finite_offset)` çifti `ω·omega_coefficient + finite_offset`
ordinalini kodlar, dolayısıyla:

| Ordinal | `omega_coefficient` | `finite_offset` |
|---|---|---|
| 0 | 0 | 0 |
| 1, 2, 3, … | 0 | 1, 2, 3, … |
| ω | 1 | 0 |
| ω + 1, ω + 2 | 1 | 1, 2 |
| ω·2 | 2 | 0 |
| ω·2 + 1 | 2 | 1 |
| ω·n + k | n | k |

Kurucular:

```verum
ord_zero()                   // 0
ord_finite(n)                // n
ord_omega()                  // ω
ord_omega_plus(k)            // ω + k
ord_omega_times(n)           // ω · n
ord_omega_times_plus(n, k)   // ω·n + k
```

`ord_lt(a, b)` karşılaştırması çift üzerinde sözlükbilimseldir —
ε₀'a kadar ordinal `<` ilişkisine kesin olarak sadıktır:
`ω·a₁ + b₁ < ω·a₂ + b₂  ⇔  a₁ < a₂ ∨ (a₁ = a₂ ∧ b₁ < b₂)`.
`ord_max` sözlükbilimsel maksimumu döndürür; `ord_eq` yapısal eşitliktir.

Aynı kodlama `crates/verum_cli/src/commands/audit.rs` (`CliOrdinal`) içinde
de bulunur; böylece `.vr` standart kütüphanesi ve CLI, ν-gösterimi üzerinde
bayt-bayt uyuşur. Paylaşılan kodlama tek doğruluk kaynağıdır.

---

## 3. Standart altılı paket ν-tablosu {#3-the-standard-six-pack-ν-table}

`core.theory_interop.coord.coord_for_framework`
(`core.theory_interop.coord.coord_of` tarafından tüketilir), standart temel
paketler ([doğrulama yüzeyi](framework-axioms.md)) ile `owl2_fs` ve nötr
Actic eklemlemesi için derlenmiş `(framework, ν, τ)` arama tablosunu
sağlar:

| Çerçeve | ν | Gerekçe |
|---|---|---|
| `actic.raw` | 0 | Temel yok; kafesin nötr elemanı. |
| `lurie_htt` | ω | ∞-kat tamamlamaları, ω-katmanı altyapısı. |
| `schreiber_dcct` | ω + 2 | Kohezif ∞-topos `lurie_htt` çerçevesini `∫ ⊣ ♭ ⊣ ♯` ile genişletir (iki ekstra kip). |
| `connes_reconstruction` | ω | Operatör-cebirsel ∞-sunum; Lurie HTT ile aynı derinlik. |
| `petz_classification` | 2 | Sonlu boyutlu matris metrikleri; sınırlı analiz. |
| `arnold_catastrophe` | 2 | Codim ≤ 4 normal-biçim sınıflandırıcısı; sınırlı codim. |
| `baez_dolan` | ω + 1 | Kararlılaştırma hipotezli n-kategoriler. |
| `owl2_fs` | 1 | SROIQ DL-karar verilebilir parçası; sınırlı kip derinliğine sahip birinci-derece. |

Bilinmeyen / kullanıcı tanımlı çerçeveler `MsfsCoordOrigin.Unregistered`
değerine (ve `"diakrisis"`, `MsfsCoordOrigin.MetaClassifier` değerine)
eşlenir; bunlar için `coord_label()`, varsayılan bir `(0, intensional)`
demeti yerine `Maybe.None` döndürür. `core/theory_interop/coord.vr` içindeki
derlenmiş katalog şu anda 28 çerçeve girdisi ile `"diakrisis"` girdisini
kapsar.

---

## 4. τ-bayrağı {#4-the-τ-flag}

τ, *içlemsel* temelleri (Per Martin-Löf — türler önermelerdir, eşitlik
yoldur) *kaplamsal* temellerden (Bishop — türler kümelerdir, eşitlik
karar verilebilirdir) ayırır. Verum'un çekirdeği τ=1'dir (içlemsel, CCHM
kübik temel çizgisi); bir çerçeve aksiyom paketi, gövdesi içlemsel yapıdan
(eşdeğerlik, yollar, homotopi) söz ediyorsa τ=1, kaplamsal yapıdan
(operatör cebirleri, Hilbert uzayı izdüşümleri, sınırlı matris metrikleri)
söz ediyorsa τ=0'dır.

| Çerçeve | τ | Notlar |
|---|---|---|
| `actic.raw` | extensional | Aşikâr biçimde kaplamsal — temel yok. |
| `lurie_htt` | intensional | Yarı-kategoriler, ∞-kategorik eşdeğerlik. |
| `schreiber_dcct` | intensional | Kohezif ∞-topos ilkel öğeleri yollardır. |
| `connes_reconstruction` | extensional | Spektral-üçlü tanımsal çökmesi. |
| `petz_classification` | extensional | Tanımsal eşitliğe kadar karar verilen operatör-monoton işlevler. |
| `arnold_catastrophe` | intensional | Topolojik felaket normal biçimleri. |
| `baez_dolan` | intensional | n-kategorik altyapı içlemseldir. |
| `owl2_fs` | intensional | DL sözdizimi ağacı içlemsel yol bilgisi taşır. |

`coord_of(α)` işlevi bir `MsfsCoord { framework: Text, origin: MsfsCoordOrigin }`
döndürür; burada `origin`, `Catalogue(Ordinal, Bool) | Supplied(Ordinal, Bool) | Unregistered | MetaClassifier`
değeridir; `Maybe<MsfsLabel>` (`{ ordinal, tau }`) iz düşümünü almak için
`coord_label(c)` çağrısı yapın.

---

## 5. `theorem_coord` izdüşümü {#5-the-theoremcoord-projection}

Bir teorem tipik olarak **birden fazla** çerçeve aksiyomuna bağımlıdır.
`theorem_coord`, bir MSFS koordinatları listesini bir `MsfsTheoremCoord`
yapısına katlar:

```verum
public type MsfsLabel is {
    public ordinal: Ordinal,
    public tau:     Bool,      // true = intensional, false = extensional
};

public type MsfsTheoremCoord is {
    dependencies:   List<MsfsCoord>,
    dependency_max: Maybe<MsfsLabel>,
};

public fn theorem_coord(coords: List<MsfsCoord>) -> MsfsTheoremCoord;
public fn dependency_coords(t: MsfsTheoremCoord) -> List<MsfsCoord>;
public fn dependency_label(t: MsfsTheoremCoord) -> Maybe<MsfsLabel>;
```

Kafes-kuramsal semantik:

- **`dependencies`** (`dependency_coords`) — her girdi `MsfsCoord`
  öğesini `MsfsCoordOrigin` değeriyle birlikte sırayla korur.
- **`dependency_max.ordinal`** — her bağımlılık geçerli bir etikete
  sahip olduğunda aksiyom başına ordinallerin supremumu (sözlükbilimsel
  maksimum). `lurie_htt` (ω) ve `petz_classification` (2) çağıran bir
  teorem ν = ω değerine; `schreiber_dcct` (ω+2) ve `lurie_htt` (ω)
  çağıran bir teorem ν = ω+2 değerine sahiptir.
- **`dependency_max.tau`** — *tümelsel (ve-bağlaçlı)*: bir teorem
  yalnızca her bağımlılığı içlemsel ise içlemseldir. Tek bir kaplamsal
  bağımlılık tüm teoremi kaplamsala çevirir — kaplamsallık
  τ-ve-bağlacının *yutan* elemanıdır.

Boş girdiler — veya `Unregistered`, `MetaClassifier` ya da
geçersiz-ordinal girdisi içeren herhangi bir girdi listesi —
`dependency_max: Maybe.None` (`"Empty inputs have no maximum"`) döndürür.

### 5.1 Uygulamalı örnek {#5-1-worked-example}

```verum
mount core.action.articulation;
mount core.theory_interop.coord;

let mut deps: List<MsfsCoord> = List.new();
deps.push(coord_of(articulation_new("lurie_htt", "Lurie 2009", "yoneda")));
deps.push(coord_of(articulation_new("schreiber_dcct", "Schreiber 2013", "shape")));
deps.push(coord_of(articulation_new("petz_classification", "Petz 1996", "monotone")));

let agg: MsfsTheoremCoord = theorem_coord(deps);

// { ω, ω+2, 2 } üzerindeki sup = ω+2, ve petz_classification kaplamsaldır (tau = false)
match dependency_label(agg.clone()) {
    Maybe.Some(label) => {
        assert(ord_eq(label.ordinal, ord_omega_plus(2)));
        assert(!label.tau);
    },
    Maybe.None => panic("expected complete dependency label"),
}

// Üç bağımlılık kaydedildi.
assert(dependency_coords(agg).len() == 3);
```

---

## 6. `verum audit --coord` CLI {#6-the-verum-audit-coord-cli}

`verum audit --coord` projedeki her `@framework(name, "citation")`
işaretçisini (teoremler, lemmalar, sonuçlar, aksiyomlar) dolaşır ve
her benzersiz çerçeveyi `(Framework, ν, τ)` koordinatına iz düşürür.
Düz çıktı teorem başına özet bölümüyle birlikte çerçeveye göre gruplar;
JSON çıktısı (`schema_version: 3`) ise `parsed_files`, `skipped_files`,
`frameworks` (her biri `origin` ve yapılandırılmış
`ordinal_omega_coefficient` / `ordinal_finite_offset` çiftiyle birlikte),
`per_theorem`, `malformed` ve `invalid_verify` alanlarını yayar:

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

JSON çıktısı (kısaltılmış):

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

Yapılandırılmış `(ordinal_omega_coefficient, ordinal_finite_offset)`
çifti, panoların Unicode gliflerini ayrıştırmadan `{ω, ω+2, 2, 0}`
kümesini doğru biçimde sıralamasını sağlar.

---

## 7. Üç kuramlar-arası işlem {#7-the-three-theory-interop-operations}

`core.theory_interop.core` üç temel kuramlar-arası birlikte çalışabilirlik
işlemini sağlar:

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

### 7.1 `load_theory` — Yoneda gömmesi {#7-1-loadtheory-yoneda-embedding}

Adlandırılmış bir `Theory` (iddialar ve bağımlılık çizgesi) yapısını bir
`TheoryRegistry` içine kaydeder ve monotonik bir kayıt defteri tutamacıyla
`Maybe.Some(LoadedTheory)` döndürür (ad boşsa veya zaten kayıtlıysa
`Maybe.None` döndürür).

### 7.2 `translate` — Kan genişlemesi {#7-2-translate-kan-extension}

`source` ve `target` arasındaki kısmi bir iddia indisi eşlemesi olan
`partial_map` üzerinden tutucu/iyimser iddia sınırlarını ve
`Obs(F) ∈ [0, 1]` engel şiddetini hesaplayarak `Maybe.Some(TranslationResult)`
(geçersiz indislerde veya yinelenen kaynaklarda `Maybe.None`) döndürür.

`core.theory_interop.coord.TranslationVerdict` içindeki §10.2 karar
eşiklemesi:

| Aralık | Karar | Kabul eder mi? |
|---|---|---|
| `Obs(F) == 0` | Morita eşdeğerliği tanığı | evet |
| `(0, 0.05]` | Güçlü çeviri | evet |
| `(0.05, 0.20]` | Orta düzeyde çeviri | evet |
| `(0.20, 0.50]` | Zayıf çeviri | evet |
| `(0.50, 1]` | Çevrilemez (reddet) | hayır |

```verum
let verdict: TranslationVerdict = verdict_of(0.10);
match verdict {
    TranslationVerdict.Moderate => print("translation admitted with caveats"),
    _                           => panic("expected Moderate"),
}
assert(verdict_admits(TranslationVerdict.Moderate));
assert(!verdict_admits(TranslationVerdict.Untranslatable));
```

### 7.3 `check_coherence` — Čech inişi {#7-3-checkcoherence-čech-descent}

`registry` üzerinde `translation_pairs` içinde listelenen kayıtlı ikili
çevirileri inceler ve örtüşmeler boyunca üçgen/bileşim tutarlılığını
doğrulayarak kaydedilen ihlaller ve engel şiddetiyle bir `CoherenceResult`
döndürür.

Bu, bir kuram çevirileri *ağının* küresel olarak tutarlı bir tablo
oluşturmasını sağlayan **iniş işlemidir**: çeviriler üçlü örtüşmelerde
uzlaşır, dolayısıyla tek bir küresel kesite yapışırlar.

---

## 8. Kod tabanında nereye bakılmalı {#8-where-to-look-in-the-codebase}

| Yüzey | Kaynak |
|---------|--------|
| §10.1 `load_theory` | `core/theory_interop/core.vr` |
| §10.2 `translate` ve `TranslationVerdict` | `core/theory_interop/core.vr`, `core/theory_interop/coord.vr` |
| §10.3 `check_coherence` | `core/theory_interop/core.vr` |
| §10.4 `coord_of(α)` ve `msfs_coord(...)` | `core/theory_interop/coord.vr` |
| §10.4 `theorem_coord` çoklu çerçeve üst sınırı | `core/theory_interop/coord.vr` |
| `verum audit --coord` düz + JSON çıktısı | `crates/verum_cli/src/commands/audit.rs` |
| Yapılandırılmış `Ordinal` türü (Cantor normal biçimi) | `core/theory_interop/coord.vr` |
| Otomatik türetilen ε(α) koruma yardımcıları | `core/theory_interop/coord.vr` (`auto_induced_epsilon_coord`, `auto_induced_epsilon_coord_preserves`) |

---

## 9. İleri okuma {#9-further-reading}

- [Çerçeve aksiyomları](framework-axioms.md) — burada tüketilen
  Articulation nesnelerini üreten `@framework(name, citation)` sistemi.
- [OC / DC ikili standart kütüphanesi](actic-dual.md) — ikiliğin
  bağımlılık merkezli tarafı; `Articulation` ve `Enactment` kaynağı.
- [Eklemleme Hijyeni](articulation-hygiene.md) — çerçeve-aksiyom
  katmanıyla etkileşime giren öz-referanslı yapılar için yüzey hijyeni.
- [Güvenilir çekirdek](trusted-kernel.md) — çerçeve aksiyomlarını
  tüketen çekirdek kuralları (`K-FwAx`, `K-Refine`).
- MSFS belirtimi — bu modülün API'sinin izlediği modül 2-yığını `𝔐` ve
  `(Fw, ν, τ)` izdüşümünü tanımlar. Yukarı akış belgesi (Sereda ön baskısı,
  MSFS), dört katman `L_Fnd ⊋ L_Cls ⊋ L_Cls_top ⊋ L_Abs` ve `L_Abs == ∅`
  sonucunu veren AFN-T kanıtı için normatif referanstır.
