---
sidebar_position: 20
title: "Współrzędna MSFS (Framework, ν, τ)"
description: "Dokumentacja Verum: współrzędna MSFS (Framework, ν, τ)."
locale: "pl"
canonicalId: "verification/msfs-coord"
canonicalSha256: "c10ad16c124fab5f"
slug: "/pl/docs/verification/msfs-coord"
---

# Współrzędna MSFS — krata `(Framework, ν, τ)` dla twierdzeń {#msfs-coordinate-framework-ν-τ-lattice-for-theorems}

> Każde twierdzenie w Verum ma kanoniczną współrzędną MSFS
> `(Framework, ν, τ)`: od jakich podstaw Rich zależy, w jakiej
> ν-warstwie Diakrisis żyje oraz czy jego dowód jest
> intensjonalny (τ=1), czy ekstensjonalny (τ=0). Współrzędna jest
> obliczana w czasie audytu i rzutuje twierdzenie w
> klasyfikujący 2-stos `𝔐` z MSFS.


---

## Szybki start {#quick-start}

Reprezentuj trójkę współrzędnych skończonych liczb porządkowych i porównuj pozycje warstw MSFS leksykograficznie:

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

## 1. Klasyfikator MSFS {#1-the-msfs-classifier}

`𝔐` jest przestrzenią moduli systemów formalnych — klasyfikującym
2-stosem MSFS ([Sereda 2026,
DOI 10.5281/zenodo.19755781](https://doi.org/10.5281/zenodo.19755781)):
jego punktami są klasy równoważności Mority *podstaw Rich*
(teorii formalnych spełniających (R1)–(R5)), a jego k-morfizmami są
wierne interpretacje oraz dowodliwe równoważności naturalne.

Twierdzenie T ma *współrzędną* `(Fw, ν, τ)` w `𝔐`:

- **Fw** — ślad ramy pojęciowej (framework footprint): zbiór aksjomatów
  `@framework(name, citation)`, od których zależy T. Obliczany przez
  przejście `CoreTerm` twierdzenia T i wydobycie każdego węzła `FrameworkAxiom`.
- **ν** — liczba porządkowa stratyfikacji głębokości Diakrisis: jak
  głęboko M-iterowane jest rozumowanie T. Skończona dla zwykłych
  dowodów indukcyjnych; ω dla dowodów odwołujących się do infrastruktury
  ∞-kategorialnej; ω·n+k dla dowodów składających wiele zależności
  ω-warstwy.
- **τ** — flaga intensjonalności: `true` (intensjonalna, przekrój MLTT)
  dla dowodów respektujących równość intensjonalną; `false`
  (ekstensjonalna, przekrój ETT) dla dowodów zależnych od redukcji
  operatorowo-algebraicznej lub definicyjnej (np. rekonstrukcja Connesa,
  klasyfikacja Petza).

Współrzędna jest obliczana i udostępniana za pomocą:

```bash
verum audit --coord               # zwykłe wyjście
verum audit --coord --format json # przyjazne dla CI
```

Polecenie przechodzi każdy plik `.vr` w bieżącym katalogu manifestu projektu
(pozycyjny argument ścieżki nie jest przyjmowany).

---

## 2. Typ Ordinal {#2-the-ordinal-type}

ν jest *przeliczalną liczbą porządkową*; `core.theory_interop.coord` dostarcza
kodowanie obejmujące wszystko poniżej ε₀ — znacznie więcej, niż
potrzebuje standardowy sześciopak. Kodowanie to kanoniczny prefiks
postaci normalnej Cantora poniżej ε₀:

```verum
@derive(Clone)
public type Ordinal is {
    omega_coefficient: Int,   // 0 ⇒ skończona; 1 ⇒ ω; 2 ⇒ ω·2; …
    finite_offset:     Int,   // addytywna reszta
};
```

Para `(omega_coefficient, finite_offset)` koduje liczbę porządkową
`ω·omega_coefficient + finite_offset`, zatem:

| Liczba porządkowa | `omega_coefficient` | `finite_offset` |
|---|---|---|
| 0 | 0 | 0 |
| 1, 2, 3, … | 0 | 1, 2, 3, … |
| ω | 1 | 0 |
| ω + 1, ω + 2 | 1 | 1, 2 |
| ω·2 | 2 | 0 |
| ω·2 + 1 | 2 | 1 |
| ω·n + k | n | k |

Konstruktory:

```verum
ord_zero()                   // 0
ord_finite(n)                // n
ord_omega()                  // ω
ord_omega_plus(k)            // ω + k
ord_omega_times(n)           // ω · n
ord_omega_times_plus(n, k)   // ω·n + k
```

Porównanie `ord_lt(a, b)` jest leksykograficzne na parze —
ściśle wierne relacji porządkowej `<` aż do ε₀:
`ω·a₁ + b₁ < ω·a₂ + b₂  ⇔  a₁ < a₂ ∨ (a₁ = a₂ ∧ b₁ < b₂)`.
`ord_max` zwraca maksimum leksykograficzne; `ord_eq` to równość strukturalna.

To samo kodowanie znajduje się w `crates/verum_cli/src/commands/audit.rs`
(`CliOrdinal`), dzięki czemu biblioteka standardowa `.vr` i CLI
zgadzają się co do bajtu w renderowaniu ν. Wspólne kodowanie stanowi
jedyne źródło prawdy.

---

## 3. Standardowa tabela ν dla sześciopaku {#3-the-standard-six-pack-ν-table}

`core.theory_interop.coord.coord_for_framework` (konsumowane przez
`core.theory_interop.coord.coord_of`) dostarcza starannie dobraną
tabelę `(framework, ν, τ)` dla standardowych pakietów fundamentalnych
([powierzchnia weryfikacji](framework-axioms.md)) oraz `owl2_fs` i neutralnej
artykulacji Actic:

| Framework | ν | Uzasadnienie |
|---|---|---|
| `actic.raw` | 0 | Brak podstawy logicznej; element neutralny kraty. |
| `lurie_htt` | ω | Uzupełnienia ∞-kategorialne, infrastruktura ω-warstwy. |
| `schreiber_dcct` | ω + 2 | Spójny ∞-topos rozszerza `lurie_htt` o `∫ ⊣ ♭ ⊣ ♯` (dwie dodatkowe modalności). |
| `connes_reconstruction` | ω | Operatorowo-algebraiczna ∞-prezentacja; ta sama głębokość co Lurie HTT. |
| `petz_classification` | 2 | Metryki macierzowe skończonego wymiaru; analiza ograniczona. |
| `arnold_catastrophe` | 2 | Klasyfikator postaci normalnych o kowymiarze ≤ 4; ograniczony kowymiar. |
| `baez_dolan` | ω + 1 | n-kategorie z hipotezą stabilizacji. |
| `owl2_fs` | 1 | Rozstrzygalny fragment SROIQ DL; logika pierwszego rzędu o ograniczonej głębokości modalnej. |

Nieznane lub definiowane przez użytkownika ramy pojęciowe odwzorowywane są na
`MsfsCoordOrigin.Unregistered` (a `"diakrisis"` na `MsfsCoordOrigin.MetaClassifier`),
dla których `coord_label()` zwraca `Maybe.None` zamiast domyślnej krotki
`(0, intensional)`. Kuratorowany katalog w `core/theory_interop/coord.vr`
obejmuje obecnie 28 wpisów ram pojęciowych oraz `"diakrisis"`.

---

## 4. Flaga τ {#4-the-τ-flag}

τ rozdziela podstawy *intensjonalne* (Per Martin-Löf — typy
są zdaniami, równość jest ścieżką) od podstaw *ekstensjonalnych*
(Bishop — typy są zbiorami, równość jest rozstrzygalna). Jądro Verum
ma τ=1 (intensjonalne, kubiczna baza CCHM); pakiet aksjomatów
ramowych ma τ=1, jeśli jego ciało mówi o strukturze intensjonalnej
(równoważność, ścieżki, homotopia), oraz τ=0, jeśli mówi o strukturze
ekstensjonalnej (algebry operatorów, rzuty na przestrzenie Hilberta,
ograniczone metryki macierzowe).

| Framework | τ | Uwagi |
|---|---|---|
| `actic.raw` | ekstensjonalny | Trywialnie ekstensjonalny — brak podstawy logicznej. |
| `lurie_htt` | intensjonalny | Quasi-kategorie, ∞-kategorialna równoważność. |
| `schreiber_dcct` | intensjonalny | Prymitywy spójnego ∞-toposu są ścieżkami. |
| `connes_reconstruction` | ekstensjonalny | Definicyjne zapadnięcie trójki spektralnej. |
| `petz_classification` | ekstensjonalny | Funkcje monotoniczne na operatorach rozstrzygane z dokładnością do równości definicyjnej. |
| `arnold_catastrophe` | intensjonalny | Topologiczne postaci normalne katastrof. |
| `baez_dolan` | intensjonalny | Infrastruktura n-kategorialna jest intensjonalna. |
| `owl2_fs` | intensjonalny | Drzewo składniowe DL niesie intensjonalną informację o ścieżkach. |

Funkcja `coord_of(α)` zwraca `MsfsCoord { framework: Text, origin: MsfsCoordOrigin }`,
gdzie `origin` ma postać `Catalogue(Ordinal, Bool) | Supplied(Ordinal, Bool) | Unregistered | MetaClassifier`;
wywołaj `coord_label(c)`, aby wyprojektować `Maybe<MsfsLabel>` (`{ ordinal, tau }`).

---

## 5. Projekcja `theorem_coord` {#5-the-theoremcoord-projection}

Twierdzenie zwykle zależy od **wielu** aksjomatów ramowych.
`theorem_coord` składa listę współrzędnych MSFS do wartości
`MsfsTheoremCoord`:

```verum
public type MsfsLabel is {
    public ordinal: Ordinal,
    public tau:     Bool,      // true = intensjonalne, false = ekstensjonalne
};

public type MsfsTheoremCoord is {
    dependencies:   List<MsfsCoord>,
    dependency_max: Maybe<MsfsLabel>,
};

public fn theorem_coord(coords: List<MsfsCoord>) -> MsfsTheoremCoord;
public fn dependency_coords(t: MsfsTheoremCoord) -> List<MsfsCoord>;
public fn dependency_label(t: MsfsTheoremCoord) -> Maybe<MsfsLabel>;
```

Semantyka teorii krat:

- **`dependencies`** (`dependency_coords`) — zachowuje w kolejności każdą
  wejściową wartość `MsfsCoord` wraz z jej `MsfsCoordOrigin`.
- **`dependency_max.ordinal`** — supremum (maksimum leksykograficzne)
  liczb porządkowych poszczególnych aksjomatów, gdy każda zależność ma
  prawidłową etykietę. Twierdzenie odwołujące się do `lurie_htt` (ω) oraz
  `petz_classification` (2) ma ν = ω; twierdzenie odwołujące się do
  `schreiber_dcct` (ω+2) oraz `lurie_htt` (ω) ma ν = ω+2.
- **`dependency_max.tau`** — *koniunkcyjne*: twierdzenie jest intensjonalne
  wyłącznie wtedy, gdy każda zależność jest intensjonalna. Pojedyncza zależność
  ekstensjonalna przełącza całe twierdzenie na ekstensjonalne — ekstensjonalność
  jest elementem *pochłaniającym* koniunkcji τ.

Puste dane wejściowe — lub dowolna lista wejściowa zawierająca wpis
`Unregistered`, `MetaClassifier` albo nieprawidłową liczbę porządkową —
zwracają `dependency_max: Maybe.None` (`"Empty inputs have no maximum"`).

### 5.1 Przykład praktyczny {#5-1-worked-example}

```verum
mount core.action.articulation;
mount core.theory_interop.coord;

let mut deps: List<MsfsCoord> = List.new();
deps.push(coord_of(articulation_new("lurie_htt", "Lurie 2009", "yoneda")));
deps.push(coord_of(articulation_new("schreiber_dcct", "Schreiber 2013", "shape")));
deps.push(coord_of(articulation_new("petz_classification", "Petz 1996", "monotone")));

let agg: MsfsTheoremCoord = theorem_coord(deps);

// sup dla { ω, ω+2, 2 } = ω+2, a petz_classification jest ekstensjonalne (tau = false)
match dependency_label(agg.clone()) {
    Maybe.Some(label) => {
        assert(ord_eq(label.ordinal, ord_omega_plus(2)));
        assert(!label.tau);
    },
    Maybe.None => panic("expected complete dependency label"),
}

// Zarejestrowano trzy zależności.
assert(dependency_coords(agg).len() == 3);
```

---

## 6. Interfejs CLI `verum audit --coord` {#6-the-verum-audit-coord-cli}

Polecenie `verum audit --coord` przechodzi po każdym znaczniku
`@framework(name, "citation")` w projekcie (twierdzeniach, lematach,
wnioskach, aksjomatach) i rzutuje każdą unikalną ramę pojęciową na jej
współrzędną `(Framework, ν, τ)`. Zwykłe wyjście grupuje wyniki według ram
wraz z sekcją podsumowania dla każdego twierdzenia; wyjście JSON
(`schema_version: 3`) emituje pola `parsed_files`, `skipped_files`,
`frameworks` (każde z polem `origin` oraz ustrukturyzowaną parą
`ordinal_omega_coefficient` / `ordinal_finite_offset`), `per_theorem`,
`malformed` oraz `invalid_verify`:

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

Wyjście JSON (skrócone):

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

Ustrukturyzowana para `(ordinal_omega_coefficient, ordinal_finite_offset)`
pozwala panelom analitycznym poprawnie sortować `{ω, ω+2, 2, 0}` bez
parsowania glifów Unicode.

---

## 7. Trzy operacje interoperacyjności teorii {#7-the-three-theory-interop-operations}

`core.theory_interop.core` dostarcza trzy podstawowe operacje interoperacyjności teorii:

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

### 7.1 `load_theory` — zanurzenie Yonedy {#7-1-loadtheory-yoneda-embedding}

Rejestruje nazwaną teorię `Theory` (twierdzenia i graf zależności) w rejestrze
`TheoryRegistry` i zwraca `Maybe.Some(LoadedTheory)` z monotonicznym uchwytem
rejestru (zwraca `Maybe.None`, jeśli nazwa jest pusta lub już zarejestrowana).

### 7.2 `translate` — rozszerzenie Kana {#7-2-translate-kan-extension}

Oblicza konserwatywne/optymistyczne granice twierdzeń oraz stopień przeszkody
`Obs(F) ∈ [0, 1]` na podstawie częściowego odwzorowania indeksów twierdzeń
`partial_map` pomiędzy `source` i `target`, zwracając
`Maybe.Some(TranslationResult)` (lub `Maybe.None` dla nieprawidłowych indeksów
albo zduplikowanych źródeł).

Progowanie werdyktów §10.2 (w `core.theory_interop.coord.TranslationVerdict`):

| Zakres | Werdykt | Dopuszcza? |
|---|---|---|
| `Obs(F) == 0` | Świadek równoważności Mority | tak |
| `(0, 0.05]` | Silna translacja | tak |
| `(0.05, 0.20]` | Umiarkowana translacja | tak |
| `(0.20, 0.50]` | Słaba translacja | tak |
| `(0.50, 1]` | Nieprzetłumaczalna (odrzucenie) | nie |

```verum
let verdict: TranslationVerdict = verdict_of(0.10);
match verdict {
    TranslationVerdict.Moderate => print("translation admitted with caveats"),
    _                           => panic("expected Moderate"),
}
assert(verdict_admits(TranslationVerdict.Moderate));
assert(!verdict_admits(TranslationVerdict.Untranslatable));
```

### 7.3 `check_coherence` — zejście Čecha {#7-3-checkcoherence-čech-descent}

Sprawdza zarejestrowane translacje parami wymienione w `translation_pairs`
względem `registry` i weryfikuje spójność trójkątów/złożenia na przekryciach,
zwracając `CoherenceResult` z zarejestrowanymi naruszeniami i stopniem
przeszkody.

Jest to **operacja zejścia**, która pozwala *sieci* translacji teorii
utworzyć globalnie spójny obraz: translacje zgadzają się na potrójnych
przekryciach, dzięki czemu sklejają się w pojedyncze globalne cięcie.

---

## 8. Gdzie szukać w bazie kodu {#8-where-to-look-in-the-codebase}

| Powierzchnia | Źródło |
|--------------|--------|
| §10.1 `load_theory` | `core/theory_interop/core.vr` |
| §10.2 `translate` i `TranslationVerdict` | `core/theory_interop/core.vr`, `core/theory_interop/coord.vr` |
| §10.3 `check_coherence` | `core/theory_interop/core.vr` |
| §10.4 `coord_of(α)` i `msfs_coord(...)` | `core/theory_interop/coord.vr` |
| §10.4 `theorem_coord` kres górny dla wielu ram | `core/theory_interop/coord.vr` |
| `verum audit --coord` wyjście zwykłe + JSON | `crates/verum_cli/src/commands/audit.rs` |
| Ustrukturyzowany typ `Ordinal` (postać normalna Cantora) | `core/theory_interop/coord.vr` |
| Pomocniki zachowania automatycznie indukowanego ε(α) | `core/theory_interop/coord.vr` (`auto_induced_epsilon_coord`, `auto_induced_epsilon_coord_preserves`) |

---

## 9. Dalsza lektura {#9-further-reading}

- [Aksjomaty ramowe](framework-axioms.md) — system `@framework(name, citation)`,
  który wytwarza konsumowane tutaj artykulacje (`Articulation`).
- [Dualna biblioteka standardowa OC / DC](actic-dual.md) — strona dualności
  zorientowana na zależności; źródło typów `Articulation` oraz `Enactment`.
- [Higiena artykulacji](articulation-hygiene.md) — higiena powierzchniowa
  dla konstrukcji autoreferencyjnych wchodzących w interakcję z warstwą
  aksjomatów ramowych.
- [Zaufane jądro](trusted-kernel.md) — reguły jądra (`K-FwAx`, `K-Refine`),
  które konsumują aksjomaty ramowe.
- Specyfikacja MSFS — definiuje 2-stos moduli `𝔐` oraz projekcję
  `(Fw, ν, τ)`, za którymi podąża API tego modułu. Dokument nadrzędny
  (preprint Seredy, MSFS) jest normatywnym źródłem odniesienia dla czterech
  warstw `L_Fnd ⊋ L_Cls ⊋ L_Cls_top ⊋ L_Abs` oraz dowodu AFN-T, że `L_Abs == ∅`.
