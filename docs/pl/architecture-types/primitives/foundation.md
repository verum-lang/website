---
sidebar_position: 6
title: "Foundation — profil metateoretyczny"
description: "Prymityw Foundation: ZfcTwoInacc, Hott, Cubical, Cic, Mltt, Eff i CustomFoundation — każdy cog deklaruje profil podstawowy, na którym opiera się jego korpus dowodowy."
slug: "/pl/docs/architecture-types/primitives/foundation"
locale: "pl"
canonicalId: "architecture-types/primitives/foundation"
canonicalSha256: "aef57ac7ef4c4b2b"
---

# Foundation — profil metateoretyczny {#foundation-meta-theoretic-profile}

**Foundation** (fundament) w ATS-V to profil metateoretyczny, na
którym opiera się korpus dowodowy coga. Aparat weryfikacyjny Verum
dopuszcza wiele fundamentów i nie każda para jest automatycznie
zgodna — złożenie dwóch cogów, których fundamenty są sprzeczne, bez
jawnego mostu funktorialnego wyzwala
[`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005).

Prymityw Foundation odpowiada na pytanie: *„w jakim uniwersum
matematycznym żyje korpus dowodowy tego coga?”*. Cytowania
międzyfundamentowe oraz profile fundamentów są audytowalne za pomocą
`verum audit --framework-axioms`, `verum audit --foundation-profiles`,
`verum audit --framework-conflicts` oraz `verum audit --arch-corpus`.

## 1. Wariant Foundation {#1-the-foundation-variant}

```verum
public type Foundation is
    | ZfcTwoInacc
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);   // (nazwa, korpus_ram)
```

Sześć profili kanonicznych oraz niestandardowa furtka (odzwierciedlona
po stronie jądra jako `verum_kernel::arch::Foundation::Custom { name,
framework_corpus }`):

| Foundation | Znacznik (`foundation_tag`) | Interpretacja | Typowe użycie |
|------------|------------------------|---------|-------------|
| **`ZfcTwoInacc`** | `"zfc_two_inacc"` | Teoria mnogości Zermela-Fraenkla + 2 silnie nieosiągalne liczby kardynalne | Wartość domyślna. Reguły jądra Verum są poprawne w ramach tego profilu. |
| **`Hott`** | `"hott"` | Homotopijna teoria typów (podstawy uniwalentne) | Wyższe typy indukcyjne, równoważności jako równość. |
| **`Cubical`** | `"cubical"` | Kubiczna teoria typów | Obliczeniowa interpretacja typów ścieżek HoTT. |
| **`Cic`** | `"cic"` | Rachunek konstrukcji indukcyjnych (Calculus of Inductive Constructions) | Zależna indukcyjna teoria typów w stylu Coq/Rocq. |
| **`Mltt`** | `"mltt"` | Teoria typów Martina-Löfa | Intuicjonistyczny rdzeń zależnej teorii typów. |
| **`Eff`** | `"eff"` | Topos efektywny | Topos realizowalności Hylanda (konstruktywna semantyka realizowalności). |
| **`CustomFoundation(name, framework_corpus)`** | `"custom"` | Specyficzny dla projektu | Fundament zdefiniowany przez użytkownika z odwołaniem do zarejestrowanego korpusu ram. |

## 2. Wartość domyślna — `ZfcTwoInacc` {#2-the-default-zfctwoinacc}

Gdy `@arch_module(...)` nie określa fundamentu, kompilator przyjmuje
domyślnie `Foundation.ZfcTwoInacc`. Jest to fundament, w ramach którego:

- Reguły jądra Verum mają udowodnioną poprawność.
- Hierarchia uniwersów jądra bazy zaufanej jest interpretowalna.
- Skończona diagnostyka refleksji wieży refleksyjnej rozstrzyga się pozytywnie.

### Konwencja użycia znaczników {#tag-usage-convention}

Typ wariantowy `Foundation` ma siedem konstruktorów, przy czym
`ZfcTwoInacc` jest standardowym znacznikiem w całym `core/` — w tym w
`core/math/hott.vr` oraz `core/math/cubical.vr`. Moduły te
*udostępniają* prymitywy HoTT i kubiczne, lecz ich kod źródłowy `.vr`
jest sam w sobie zaimplementowany w standardowej metateorii ZFC języka
Verum.

Warianty kanoniczne inne niż ZFC (`Hott`, `Cubical`, `Cic`, `Mltt`,
`Eff`) są zarezerwowane dla cogów, których własna semantyka `.vr`
wymaga aksjomatów tego fundamentu dla zachowania poprawności. W
`verum_kernel::arch_anti_pattern` deklarowanie fundamentu, który przeczy
cytowanym aksjomatom, odpowiada
[`AP-023 FoundationForgery`](../anti-patterns/articulation.md#ap-023)
(obecnie ćwiczone w testach/sondach jądra; `foundation_forgeries` nie jest
jeszcze wypełniane przez `phase_ats_v` ani `verum audit --arch-corpus`).

## 3. Tabela zgodności fundamentów {#3-foundation-compatibility-table}

Funkcja `foundation_directly_subsumed_by(src, target)` (odzwierciedlająca
`verum_kernel::arch::Foundation::directly_subsumed_by`) rozpoznaje
wyłącznie identyczność oraz dwie asymetryczne kanoniczne inkluzje bez
jawnego mostu:

| `src` | `target` | Uzasadnienie |
|-------|----------|---------------|
| `F` | `F` (dowolny kanoniczny `F`) | Identyczność (zwrotność) |
| `Mltt` | `Cic` | CIC zawiera teorię typów Martina-Löfa (MLTT + rodziny indukcyjne) |
| `Hott` | `Cubical` | Kubiczna teoria typów zawiera książkową HoTT |

`foundation_directly_subsumed_by` jest celowo **asymetryczne**:
`foundation_directly_subsumed_by(Cic, Mltt)` daje `false`, oraz
`foundation_directly_subsumed_by(Cubical, Hott)` daje `false` (przypięte
przez `foundation_canonical_inclusions_hold()` w `core.architecture.types`).

Podczas składania dwóch cogów `A` i `B`, `check_foundation_drift`
(`AP-005`), `compose(A, B)` oraz `CorpusInvariant.FoundationConsistency`
akceptują parę wtedy i tylko wtedy, gdy `A.foundation == B.foundation`
lub zachodzi bezpośrednie zawieranie w jednym z kierunków
(`Mltt ↔ Cic`, `Hott ↔ Cubical`). Wszystkie pary międzyparadygmatyczne
— takie jak `ZfcTwoInacc ↔ Hott`, `ZfcTwoInacc ↔ Cic`,
`ZfcTwoInacc ↔ Mltt` czy dowolna para obejmująca `CustomFoundation` —
wymagają jawnego mostu funktorialnego.

## 4. Łączenie fundamentów mostem — `@framework(bridge_corpus, ...)` i `@arch_corpus` {#4-bridging-foundations-framework-bridgecorpus-and-archcorpus}

Gdy dwa cogi w niezgodnych fundamentach muszą zostać złożone, ATS-V
dokumentuje styk międzyfundamentowy poprzez dwie powierzchnie atrybutów:

1. **Znacznik cytowania na aksjomacie lub twierdzeniu mostkującym** za
   pomocą `@framework(bridge_corpus, "...")`:

```verum
@framework(bridge_corpus, "Voevodsky 2014 — simplicial set model of UF (Hott → ZfcTwoInacc)")
public axiom lift_hott_to_zfc() -> Bool;
```

2. **Deklaracja mostu na poziomie korpusu** poprzez
   `@arch_corpus(foundation_bridges: [...])` (parsowana przez
   `verum_kernel::arch_parse::parse_arch_corpus`, która obecnie nie ma
   wywołań w kompilatorze ani CLI poza testami jednostkowymi jądra):

```verum
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
    foundation_bridges: [
        ("my_app.research.eq_proofs", "hott_to_zfc_simplicial_bridge"),
    ],
)
module my_app.root;
```

Uwaga dotycząca obecnego podpięcia mechanizmu sprawdzającego:

- `@framework(bridge_corpus, "...")` ujawnia się w
  `verum audit --framework-axioms` oraz
  `verum audit --foundation-profiles` jako część maszynowo czytelnej
  granicy zaufania projektu, czyniąc twierdzenie interpretacyjne jawnym
  dla audytorów.
- Ani `check_foundation_drift` (`AP-005`), ani
  `check_foundation_consistency` (`CorpusInvariant.FoundationConsistency`)
  nie tłumią obecnie niezgodnych par fundamentów na podstawie
  `foundation_bridges` lub `@framework(bridge_corpus, ...)`; automatyczne
  tłumienie świadome mostów nie jest jeszcze podpięte w kompilatorze ani CLI.

## 5. Dlaczego fundamenty mają znaczenie — konsekwencje dla poprawności {#5-why-foundations-matter-soundness-consequences}

Dwa powody, dla których ATS-V śledzi fundamenty jawnie, zamiast
dopuszczać dowolne składanie międzyfundamentowe:

### 5.1 Różne fundamenty mają niezgodne aksjomaty {#5-1-different-foundations-have-incompatible-axioms}

Aksjomat uniwalencji Voevodsky'ego obowiązuje w `Hott` i `Cubical`, ale
jest niezgodny z UIP (jednoznacznością dowodów identyczności) w
klasycznych ustawieniach `MlttUip` / `Cic`. Złożenie coga zależnego od
uniwalencji z cogiem zależnym od UIP bez izolacji lub jawnego mostu
prowadzi do sprzeczności.

Prymityw Foundation zapobiega cichej kompozycji międzyparadygmatycznej,
wyłapując bezpośrednie krawędzie za pomocą
[`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005), a
wieloskokowe łańcuchy (`depth ≥ 2`) za pomocą
[`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019).

### 5.2 Różne fundamenty mają różne hierarchie uniwersów {#5-2-different-foundations-have-different-universe-hierarchies}

`ZfcTwoInacc` modeluje uniwersa za pomocą dwóch silnie nieosiągalnych
liczb kardynalnych (`κ₁ < κ₂`), podczas gdy `Cic`, `Mltt` oraz `Hott`
stosują odmienne dyscypliny kumulatywności i polimorfizmu uniwersów.
Mieszanie założeń o uniwersach pomiędzy fundamentami bez jawnej
interpretacji prowadzi do niepoprawnego rozumowania na poziomie uniwersów.

## 6. Audyt fundamentów i cytowań ram {#6-auditing-foundations-and-framework-citations}

Cztery flagi `verum audit` badają powierzchnię fundamentalną projektu:

- **`verum audit --framework-axioms`** — wylicza każdy znacznik
  `@framework(name, "citation")` przypięty do deklaracji `axiom`,
  `theorem`, `lemma` i `corollary`, pogrupowany według nazwy ram:

```text
$ verum audit --framework-axioms

Framework-axiom trusted boundary
────────────────────────────────────────
  Parsed 42 .vr file(s), skipped 0 unparseable file(s).

  Found 4 marker(s) across 2 framework(s):

  ▸ bridge_corpus (1 marker)
    · axiom lift_hott_to_zfc  —  Voevodsky 2014 — simplicial set model of UF  (src/bridges/hott_to_zfc.vr)

  ▸ lurie_htt (3 markers)
    · axiom sheafification_is_topos  —  HTT 6.2.2.7  (src/category.vr)
    · axiom adjoint_functor_thm      —  HTT 5.5.2.9  (src/category.vr)
    · axiom accessible_inf_cat       —  HTT 5.4.2    (src/category.vr)
```

- **`verum audit --foundation-profiles`** — klasyfikuje każde cytowanie
  `@framework(...)` do leżącego u jego podstaw fundamentu logicznego
  (`FoundationProfile` w `verum_kernel::foundation_profile`), wypisuje
  liczności dla poszczególnych fundamentów oraz nierozwiązane nazwy ram,
  sygnalizuje niezgodne pary (takie jak UIP ⊥ uniwalencja) i zapisuje
  `target/audit-reports/foundation-profiles.json`.
- **`verum audit --framework-conflicts`** — sprawdza odrębne cytowane
  nazwy ram względem znanej macierzy niezgodności i kończy się kodem
  niezerowym w przypadku konfliktów.
- **`verum audit --arch-corpus`** — raportuje zadeklarowany znacznik
  `@arch_module(foundation: ...)` każdego adnotowanego coga wraz z
  naruszeniami międzycogowymi `AP-005` / `AP-019` w pliku
  `target/audit-reports/arch-corpus.json`.

## 7. Niestandardowe fundamenty {#7-custom-foundations}

Projekty wymagające fundamentu spoza sześciu profili kanonicznych
konstruują `Foundation.CustomFoundation(name, framework_corpus)` po
stronie Verum (odzwierciedlając `verum_kernel::arch::Foundation::Custom
{ name, framework_corpus }`):

```verum
mount core.architecture.types.{Foundation, foundation_tag};

public fn lambda_pi_foundation() -> Foundation {
    Foundation.CustomFoundation(
        "lambda_pi_modulo",
        "Cousineau-Dowek 2007 — lambda-Pi calculus modulo",
    )
}
```

Niestandardowe fundamenty:

- Przenoszą zarówno czytelną dla człowieka nazwę `name`, jak i cytowanie
  `framework_corpus`, oraz zwracają znacznik `"custom"` przez
  `foundation_tag`.
- Są **nieprzezroczyste** dla `foundation_directly_subsumed_by` — każda
  kompozycja z innym fundamentem wymaga jawnego mostu.
- Wyzwalają
  [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
  w połączeniu z `Lifecycle.Theorem(...)` bez jawnego pola
  `declarations.anchoring` (ponieważ niestandardowe fundamenty leżą poza
  sześcioma profilami dziedziny CHL).

**Ograniczenie parsera:** `verum_kernel::arch_parse::parse_foundation`
akceptuje sześć kanonicznych gołych wariantów (`ZfcTwoInacc`, `Hott`,
`Cubical`, `Cic`, `Mltt`, `Eff`) w `@arch_module(foundation: ...)`.
Cogi działające pod niestandardowym fundamentem cytują swój zewnętrzny
korpus za pomocą `@framework(<corpus>, "<citation>")` obok programowej
wartości `Foundation.CustomFoundation(...)`.

## 8. Antywzorce fundamentów {#8-foundation-anti-patterns}

Cztery antywzorce egzekwują dyscyplinę fundamentów w deklaracjach,
ciałach modułów i grafach międzycogowych:

| Antywzorzec | Zakres | Wyzwalacz |
|--------------|-------|---------|
| [`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005) | Bezpośrednia kompozycja | Złożenie dwóch cogów, których fundamenty nie są ani równe, ani bezpośrednio zawierane (`Mltt → Cic`, `Hott → Cubical`) bez mostu |
| [`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019) | Wieloskokowe (`depth ≥ 2`) | Przechodni łańcuch `composes_with` dociera do niezgodnego fundamentu bez mostu |
| [`AP-023 FoundationForgery`](../anti-patterns/articulation.md#ap-023) | Deklaracja ↔ cytowanie | Zadeklarowany `Shape.foundation` przeczy cytowanym aksjomatom ram (predykat jądra ćwiczony przez testy/sondy; `foundation_forgeries` niepodpięte jeszcze w kompilatorze/CLI) |
| [`AP-026 FoundationContentMismatch`](../anti-patterns/articulation.md#ap-026) | Deklaracja ↔ ciało | Ciało cytuje konstrukcje z obcego fundamentu niepodlegającego bezpośredniemu zawieraniu przez `Shape.foundation` |

Ponadto [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
wymaga, aby każdy cog `[T]` `Theorem` spoza sześciu fundamentów
dziedziny CHL jawnie deklarował `declarations.anchoring`.

## 9. Przykład praktyczny — projekt wielofundamentowy {#9-worked-example-multi-foundation-project}

Projekt łączący produkcyjny cog oparty na ZFC, badawczy cog oparty na
HoTT oraz jawny most korpusowy:

```verum
// Cog produkcyjny — oparty na ZFC
@arch_module(
    lifecycle:  Lifecycle.Definition,
    foundation: Foundation.ZfcTwoInacc,
)
module my_app.production.payment;

// Cog badawczy — oparty na HoTT
@arch_module(
    lifecycle:  Lifecycle.Conditional(["univalence axiom admitted"]),
    foundation: Foundation.Hott,
)
module my_app.research.eq_proofs;

// Cog mostkujący — jawne cytowanie ram
@arch_module(
    lifecycle:  Lifecycle.Postulate("Voevodsky 2014 · simplicial set model"),
    foundation: Foundation.ZfcTwoInacc,
)
module my_app.bridges.hott_to_zfc;

@framework(bridge_corpus, "Voevodsky 2014 — simplicial set model (Hott → ZfcTwoInacc)")
public axiom interpret_hott_in_zfc() -> Bool;
```

`verum audit --arch-corpus` wylicza zadeklarowany fundament każdego coga
(oznaczając niezmostkowane równorzędne cogi międzyfundamentowe przez `AP-005` / `AP-019`),
podczas gdy `verum audit --framework-axioms` oraz
`verum audit --foundation-profiles` ujawniają nośne cytowanie
`@framework(bridge_corpus, ...)`. (`@arch_corpus(foundation_bridges: ...)`
jest parsowane przez `verum_kernel::arch_parse::parse_arch_corpus` w testach
jądra i nie jest jeszcze podpięte do tłumienia `AP-005` w CLI.)

## 10. Odsyłacze {#10-cross-references}

- [Prymityw Lifecycle](./lifecycle.md) — 7-symbolowa taksonomia CVE
  składająca się obok Foundation.
- [Prymityw Stratum](./stratum.md) — warstwa dopuszczalności logicznej
  parowana z Foundation.
- [Shape](./shape.md) — zagregowany nośnik.
- [Antywzorzec AP-005 FoundationDrift](../anti-patterns/classical.md#ap-005).
- [Antywzorzec AP-019 FoundationDowngrade](../anti-patterns/articulation.md#ap-019).
- [Antywzorzec AP-023 FoundationForgery](../anti-patterns/articulation.md#ap-023).
- [Antywzorzec AP-026 FoundationContentMismatch](../anti-patterns/articulation.md#ap-026).
- [Weryfikacja → aksjomaty ram](../../verification/framework-axioms.md)
  — mechanizm cytowania i inwentaryzacji `@framework(...)`.
- [Weryfikacja → wieża refleksyjna](../../verification/reflection-tower.md)
  — metateoretyczna hierarchia, w której uczestniczy Foundation.
