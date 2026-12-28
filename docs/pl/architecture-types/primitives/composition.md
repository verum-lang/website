---
sidebar_position: 4
title: "Composition — algebra kompozycji cogów"
description: "Prymityw Composition: sposób komponowania cogów, prawa zachowania oraz dyscyplina pola composes_with."
slug: "/pl/docs/architecture-types/primitives/composition"
locale: "pl"
canonicalId: "architecture-types/primitives/composition"
canonicalSha256: "f08de1201b04dbe2"
---

# Composition — algebra kompozycji cogów {#composition-cog-composition-algebra}

**Kompozycja** w ATS-V to typowana relacja między dwoma cogami, w
której jeden komponuje się z drugim (montuje / cytuje go). Na deklaratywnej
powierzchni `ModuleShape` Composition pojawia się jako pojedyncze pole listowe:

```verum
composes_with: List<Text>,    // nazwy równorzędnych cogów, z którymi ten cog się komponuje
```

Za tym polem kryje się typowana **algebra kompozycji** `A ⊗ B`
zaimplementowana w `verum_kernel::arch_composition` i odzwierciedlona w
`core.architecture.composition`: które cogi mogą się legalnie komponować, jak
uprawnienia i metadane łączą się na granicy oraz jakie
niezmienniki musi spełniać wynikowy graf.

## 1. Pole composes_with {#1-the-composeswith-field}

Każdy cog deklaruje równorzędne cogi, z którymi się komponuje, za pomocą
`@arch_module(composes_with: [...])`:

```verum
@arch_module(
    composes_with: ["my_app.crypto", "my_app.config"],
)
module my_app.payment.checkout;
```

Polem `composes_with` rządzą dwa tryby:

- **`composes_with: ["a", "b", "c"]`** — jawna lista równorzędnych cogów. Faza ATS-V
  oraz mechanizmy sprawdzania międzycogowego rozwiązują `"a"`, `"b"` i `"c"` w
  rejestrze kształtów sesji, aby zweryfikować bezpośrednią i przechodnią zgodność
  fundamentów (`AP-005` / `AP-019`), porządek cyklu życia
  (`AP-009` / `AP-024`), zgodność poziomów wykonania (`AP-004`) oraz użycie wycofanych
  cytowań (`AP-033`). Acykliczność (`AP-003` /
  `CorpusInvariant.NoCircularDependencies`) znajduje się w
  `verum_kernel::arch_anti_pattern` oraz `verum_kernel::arch_corpus`
  (nie jest jeszcze podpięta do `phase_ats_v` na podstawie `composes_with`).
- **`composes_with: []` (lub pominięte)** — brak zadeklarowanych wychodzących
  powiązań kompozycji (`shape_default_for_unannotated()` inicjalizuje
  `composes_with` jako `[]`). Na poziomie audytu korpusu polecenie
  `verum audit --arch-corpus` buduje swój `composes_graph` dla `AP-003`
  z rozwiązanych krawędzi `mount` w plikach `.vr` (zamiast z deklaracji
  `composes_with` i bez wywoływania `verify_corpus`).

## 2. Graf kompozycji {#2-the-composition-graph}

W skali całego projektu deklaracje `composes_with` sterują sprawdzeniami
równorzędnych cogów, podczas gdy `verum audit --arch-corpus` buduje graf cykli
`AP-003` z rozwiązanych krawędzi `mount` w plikach `.vr`. Razem modelują one
skierowany graf zależności: krawędź od coga `A` do coga `B` oznacza, że
`A` zależy od `B` lub komponuje się z `B`.

Graf ten stanowi *szkielet architektoniczny* projektu. Istotne są trzy
własności:

1. **Acykliczność.** Graf musi być skierowanym grafem acyklicznym (DAG). Cog uczestniczący w
   cyklu wyzwala
   [`AP-003 DependencyCycle`](../anti-patterns/classical.md#ap-003), a
   sprawdzenie na poziomie korpusu
   [`CorpusInvariant.NoCircularDependencies`](./corpus.md#2-1-nocirculardependencies)
   wykrywa wieloetapowe cykle w całym grafie.
2. **Dyscyplina przekazywania uprawnień.** W kompozycji parami `A ⊗ B`
   każde uprawnienie w `B.requires` musi być zaspokojone przez `A.exposes`
   (`B.requires ⊆ A.exposes`); każde brakujące uprawnienie wyzwala
   [`AP-018 MissingHandoff`](../anti-patterns/articulation.md#ap-018).
   Zobacz [prymityw Capability](./capability.md#3-capability-conservation-across-composition).
3. **Domknięcie względem porządku cyklu życia.** Jeśli `A` cytuje `B`, a
   `Lifecycle` coga `A` ma rangę `R`, to `Lifecycle` coga `B` musi mieć rangę `≥ R`
   (bezpośrednio: `AP-009`; przechodnio: `AP-024`). Zobacz
   [prymityw Lifecycle](./lifecycle.md#3-lifecycle-ordering-and-citation-discipline).

Sprawdzenia te tworzą strukturalną dyscyplinę *algebry kompozycji*.

## 3. Cztery kanoniczne ruchy kompozycji {#3-the-four-canonical-composition-moves}

[Analizator sprzężeń (adjunction analyzer)](../adjunctions.md) (`core.architecture.adjunction`,
odzwierciedlający `verum_kernel::arch_adjunction`) klasyfikuje refaktoryzacje
architektoniczne na cztery kanoniczne pary sprzężone `F ⊣ G` (plus
`CustomAdjunction(Text)`):

| Para sprzężona (`CanonicalAdjunction`) | W przód (`F`) / Wstecz (`G`) | Rozpoznawacz delty kształtu |
|----------------------------------------|------------------------------|-----------------------------|
| **`InlineExtract`** | `Inline ⊣ Extract` | Stopień kompozycji maleje / rośnie |
| **`SpecialiseGeneralise`** | `Specialise ⊣ Generalise` | Fundament i warstwa pozostają stabilne podczas specjalizacji / generalizacji |
| **`DecomposeCompose`** | `Decompose ⊣ Compose` | `composes_with` rośnie / maleje w miarę dzielenia lub łączenia coga wzdłuż szwu |
| **`StrengthenWeaken`** | `Strengthen ⊣ Weaken` | `preserves` rośnie / maleje |

Każdy ruch niesie manifest pokrycia zachowania/zysku weryfikowany przez
`analyze_refactoring` i opisany w dokumencie [Sprzężenia](../adjunctions.md).

## 4. Przepływ uprawnień między cogami {#4-cross-cog-capability-flow}

Gdy `compose(A, B)` (`A ⊗ B`) ewaluuje dwa kształty w
`verum_kernel::arch_composition`, wymusza przekazywanie uprawnień i
deterministycznie oblicza złożone pola `ModuleShape`:

```text
   A exposes:  [Cap1, Cap2]         A requires: [Cap0]
   B exposes:  [Cap3]               B requires: [Cap1]
                        │
                        │ A ⊗ B  (requires B.requires ⊆ A.exposes)
                        ▼
   Composed (A ⊗ B):
     exposes  = (A.exposes ∪ B.exposes) \ (B.requires ∩ A.exposes) = [Cap2, Cap3]
     requires = A.requires ∪ (B.requires \ A.exposes)              = [Cap0]
```

W szczególności `compose(A, B)` stosuje następujące reguły scalania:

- **`exposes`**: suma zbiorów `A.exposes` i `B.exposes`, pomniejszona o uprawnienia
  z `A.exposes`, które zostały skonsumowane przez `B.requires` (stają się one
  wewnętrznymi przekazaniami i nie są już eksponowane na zewnątrz).
- **`requires`**: `A.requires` wraz z ewentualnymi uprawnieniami z `B.requires`
  niezaspokojonymi przez `A.exposes` (gdy reguła 1 kończy się powodzeniem, każde
  uprawnienie z `B.requires` jest zaspokojone przez `A.exposes`, więc `requires` równa się `A.requires`).
- **`preserves`**, **`consumes`**, **`composes_with`**: suma mnogościowa
  obu stron (scalone wpisy `preserves` pozostają deklaracjami i same w
  sobie nie dowodzą zachowania behawioralnego).
- **`foundation`**: bardziej specyficzny fundament w relacji
  `directly_subsumed_by` (`Mltt ⊑ Cic`, `Hott ⊑ Cubical`).
- **`at_tier`**: przecięcie poziomów (`compose_tiers`); konkretny poziom
  zawęża zbiór `MultiTier`, a dwa zbiory `MultiTier` ulegają przecięciu.
- **`stratum`**: kres dolny w porządku `LFnd < LCls < LClsTop` (`LAbs` jest odrzucane).
- **`lifecycle`**: cykl życia o niższej randze (`min(A.rank, B.rank)` —
  kompozycja jest tylko tak dojrzała, jak jej najsłabszy składnik).
- **`cve_closure`**: kres dolny po osiach (każda oś jest domknięta tylko wtedy, gdy obie
  strony ją domykają; `verifiable_strategy` przyjmuje strategię o niższej randze).
- **`strict`**: koniunkcja logiczna (`A.strict && B.strict`).
- **`capability_fields`**: `CapabilityFieldPresence { requires: false,
  exposes: false }`, ponieważ kompozycja wylicza wartości zamiast
  tworzyć nową deklarację źródłową.

Każde uprawnienie w `B.requires` nieobecne w `A.exposes` odrzuca `A ⊗ B`
błędem [`AP-018 MissingHandoff`](../anti-patterns/articulation.md#ap-018).
Na poziomie ciała coga i wieloetapowym
[`AP-001 CapabilityEscalation`](../anti-patterns/classical.md#ap-001) oraz
[`AP-022 CapabilityLaundering`](../anti-patterns/articulation.md#ap-022)
chronią przed niezadeklarowanym użyciem w ciele i wieloetapową eskalacją uprawnień.

## 5. Prawo łączności {#5-the-associativity-law}

Kompozycja architektoniczna z założenia ma być **łączna** dla trójek zgodnych
parami:

```text
   (A ⊗ B) ⊗ C   ≡   A ⊗ (B ⊗ C)
```

Różne nawiasowanie zgodnej trójki musi dawać identyczne wynikowe pola
kształtu (`foundation`, `stratum`, `tier`, `strict`,
`lifecycle`). Ma to szczególne znaczenie, gdy makra lub wielocogowe potoki
budowania składają kompozycje w sposób mechaniczny.

Po stronie Verum `core.architecture.composition` deklaruje
most wyładowania jądrowego `kernel_arch_composition_associative`; po
stronie jądra testy jednostkowe i testy własności w `verum_kernel::arch_composition`
bezpośrednio weryfikują algebrę metadanych (testy własności walidują
zachowanie metadanych algebry, a nie dowodzą behawioralnego uściślenia
skomponowanych implementacji). Niepowodzenie nie stanowi osobnego kodu `AP-NNN`
w kanonicznym katalogu 46 wzorców (`AP-001`..`AP-046`) — powoduje bezpośrednio
niepowodzenie zestawu testów kompozycji jądra.

## 6. Element neutralny {#6-the-identity-element}

Trywialnym kształtem jednostkowym jest `shape_default_for_unannotated()`
(`verum_kernel::arch::Shape::default_for_unannotated()`):

- `exposes: []`, `requires: []`, `preserves: []`, `consumes: []`,
  `composes_with: []`
- `at_tier: Tier.MultiTier([Tier.Interp, Tier.Aot])`
- `foundation: Foundation.ZfcTwoInacc`
- `stratum: MsfsStratum.LFnd`
- `strict: false`, `declarations: Maybe.None`

Kompozycja dwóch domyślnych kształtów kończy się trywialnym powodzeniem (`compose(u, u)` zwraca
`CompositionResult.Composed(...)`), a skomponowanie nieopatrzonego adnotacją coga
z dowolnym kompatybilnym kształtem ZFC/LFnd nie dodaje żadnych nowych wymagań
ani udostępnień uprawnień.

## 7. Kompozycja pakietów cogów a kompozycja w drzewie źródeł {#7-cog-package-composition-vs-source-tree-composition}

Pole `composes_with` opiera się na *nazwie coga*, a nie na ścieżce
pliku. Te same reguły kompozycyjne obowiązują niezależnie od tego, czy komponowany
cog znajduje się w:

- tym samym drzewie źródeł (cog lokalny),
- zależności przestrzeni roboczej (cog równorzędny),
- pakiecie coga pobranym z rejestru (cog zdalny).

Narzędzie sprawdzania architektonicznego przechodzi po grafie nazw cogów niezależnie od
fizycznego układu plików, utrzymując deklaracje kompozycji niezmienniczymi względem
przenoszenia plików lub repozytoriów.

## 8. Dyscyplina kompozycji przechodniej {#8-the-transitive-composition-discipline}

Subtelne pytanie: *jeśli `A` komponuje się z `B`, a `B` komponuje się z
`C`, jak `C` wpływa na `A`?*

Działają tu dwa odrębne mechanizmy:

- **Powierzchnia uprawnień**: w `A ⊗ B` uprawnienia z `A.exposes`
  skonsumowane przez `B.requires` stają się wewnętrznymi przekazaniami i znikają ze
  złożonej listy `exposes`; uprawnienia, których `B` ponownie nie udostępnia, pozostają
  zhermetyzowane za granicą `Boundary` coga `B` (`messages_in` / `messages_out`).
- **Dyscyplina przechodnich sąsiadów**: przechodni przeszukiwacz sąsiadów
  (`verum_kernel::arch_transitive::for_each_transitive_peer`, ograniczony do
  głębokości `32`) nadal przechodzi ścieżkę `A → B → C` wzdłuż krawędzi `composes_with`, aby
  wykrywać wieloetapowe regresje cyklu życia
  ([`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024))
  oraz wieloetapowe obniżenia fundamentu
  ([`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019)).

Hermetyzacja ukrywa wewnętrzne uprawnienia przed wywołującymi z góry stosu, ale
nigdy nie ukrywa słabszych fundamentów ani nieudowodnionych cykli życia przed
przechodnim przeszukiwaczem audytowym.

## 9. composes_with a cykl życia CVE {#9-composeswith-and-cve-lifecycle}

Zadeklarowanie równorzędnego coga w `composes_with` działa jak cytowanie w
sensie [CVE](../cve/overview.md). Wynikają z tego trzy bezpośrednie i przechodnie
konsekwencje:

1. **Porządek cyklu życia** — ranga `Lifecycle` każdego bezpośredniego równorzędnego coga `B`
   musi spełniać `≥` rangi `A` (w przeciwnym razie `AP-009 LifecycleRegression`), a każdy
   przechodnio osiągalny równorzędny cog na głębokości `≥ 2` musi podobnie spełniać
   `rank ≥ A.rank` (w przeciwnym razie `AP-024 TransitiveLifecycleRegression`).
   Cytowanie wycofanego coga `[✗]` `Retracted` z dowolnego aktywnego cyklu życia wyzwala
   `AP-033 RetractedCitationUse`.
2. **Zgodność fundamentów** — `Foundation` coga `B` musi być równe `Foundation`
   coga `A` lub bezpośrednio powiązane z nim relacją podporządkowania
   (w przeciwnym razie `AP-005 FoundationDrift` bezpośrednio lub
   `AP-019 FoundationDowngrade` przechodnio).
3. **Dopuszczalność warstwy** — żadna ze stron nie może deklarować
   `MsfsStratum.LAbs` (`AP-011 AbsoluteBoundaryAttempt`).

Algebra kompozycji *nie* jest więc wolnym monoidem — jest
ograniczona regułami dopuszczalności dla poszczególnych osi.

## 10. Silnik operacyjny — `core.architecture.composition` {#10-the-operational-engine-core-architecture-composition}

Powyższe omówienie dotyczy powierzchni *deklaratywnej* — pola
`composes_with`, reguł dopuszczalności oraz praw zachowania.
ATS-V udostępnia także powierzchnię *operacyjną* jako cog po stronie Verum
`core.architecture.composition`, który odzwierciedla moduł jądra
`verum_kernel::arch_composition`.

Powierzchnia operacyjna udostępnia:

```verum
public type CompositionResult is
    | Composed(ModuleShape)
    | Rejected(List<AntiPatternViolation>);

public fn composition_result_is_composed(r: CompositionResult) -> Bool;
public fn composition_result_tag(r: CompositionResult) -> Text;
public fn composition_result_violation_count(r: CompositionResult) -> Int;

@kernel_discharge("kernel_arch_composition_engine")
public axiom kernel_arch_composition_engine() -> Bool;

@kernel_discharge("kernel_arch_composition_associative")
public axiom kernel_arch_composition_associative() -> Bool;
```

Silnik jądra `verum_kernel::arch_composition::compose` jest wywoływany
dla wielomodułowych łańcuchów przez `verify_composition_chain` w
`verum_kernel::arch_phase` (odzwierciedlane przez
[`core.architecture.phase`](../operationalisation.md#2-6-core-architecture-phase)).
Dla każdego kroku `(A, B)` w łańcuchu `compose(A, B)` ewaluuje cztery
reguły metadanych parami:

1. Przepływ uprawnień (`B.requires ⊆ A.exposes`, w przeciwnym razie `AP-018 MissingHandoff`).
2. Zgodność fundamentów (`directly_subsumed_by`, w przeciwnym razie `AP-005 FoundationDrift`).
3. Zgodność poziomów wykonania (`tier_compatible_with`, w przeciwnym razie `AP-004 TierMixing`).
4. Dopuszczalność warstwy (żadna ze stron nie jest `LAbs`, w przeciwnym razie `AP-011 AbsoluteBoundaryAttempt`).

Acykliczność (`AP-003 DependencyCycle` oraz
`CorpusInvariant.NoCircularDependencies`) jest egzekwowana na poziomie grafu i
korpusu, gdzie dostępny jest pełny graf `composes_with`. W przypadku
powodzenia `compose` zwraca `CompositionResult.Composed(merged_shape)`;
w przypadku błędu zwraca `CompositionResult.Rejected(violations)` zawierające
stabilne kody z kanonicznego katalogu 46 wzorców (`AP-001`..`AP-046`).

`compose` sprawdza dostarczone metadane architektoniczne; nie
analizuje ciał implementacji, nie dowodzi behawioralnego uściślenia ani nie ustala
odpowiedniości własności w czasie wykonania.

## 11. Odsyłacze {#11-cross-references}

- [Prymityw Capability](./capability.md) — co przepływa przez
  kompozycję.
- [Prymityw Lifecycle](./lifecycle.md) — dyscyplina rang, której
  kompozycja musi przestrzegać.
- [Prymityw Foundation](./foundation.md) — profil metateoretyczny, którego
  kompozycja musi przestrzegać.
- [Prymityw Stratum](./stratum.md) — warstwa dopuszczalności logicznej, której
  kompozycja musi przestrzegać.
- [Prymityw Boundary](./boundary.md) — dyscyplina ruchu na granicy,
  gdzie zachodzi tranzyt kompozycji.
- [Shape](./shape.md) — nośnik zbiorczy.
- [Corpus](./corpus.md) — niezmienniki międzycogowe oraz przechodni
  przeszukiwacz sąsiadów.
- [Sprzężenia](../adjunctions.md) — cztery kanoniczne pary sprzężone na
  grafie refaktoryzacji.
- [Powierzchnia operacjonalizacji](../operationalisation.md) — pełny
  katalog funkcji pomocniczych operujących na czystych danych oraz przypięć poprawności (soundness pins).
- [Testy zgodności krzyżowej](../cross-side-pin.md) — dyscyplina
  wyrównania.
- [Antywzorzec AP-003 DependencyCycle](../anti-patterns/classical.md#ap-003).
- [Antywzorzec AP-008 ResourceStraddling](../anti-patterns/classical.md#ap-008).
- [Antywzorzec AP-009 LifecycleRegression](../anti-patterns/classical.md#ap-009).
- [Antywzorzec AP-018 MissingHandoff](../anti-patterns/articulation.md#ap-018).
