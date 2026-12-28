---
sidebar_position: 15
title: "Autoaplikacja — ATS-V opatrzony adnotacjami ATS-V"
description: "ATS-V typuje sam siebie. Każdy prymityw architektonicznego systemu typów jest zadeklarowany w cogu języka Verum, którego własny ModuleShape jest sprawdzany przez ten sam architektoniczny mechanizm sprawdzania typów."
slug: "/pl/docs/architecture-types/self-application"
locale: "pl"
canonicalId: "architecture-types/self-application"
canonicalSha256: "a4b641d7a7935b9e"
---

# Autoaplikacja — ATS-V opatrzony adnotacjami ATS-V {#self-application-ats-v-annotated-by-ats-v}

Twierdzenie o poprawności w systemie klasyfikującym inne byty jest
mocniejsze, gdy *system przechodzi pomyślnie własną klasyfikację*.
Architektoniczny system typów, który nie potrafi opatrzyć adnotacjami
własnych prymitywów, jest słabszy niż artefakty, którymi ma zarządzać.

ATS-V jest **autoaplikatywny**. Każdy prymityw architektonicznego
systemu typów — `Capability`, `Boundary`, `Composition`, `Lifecycle`,
`Foundation`, `Tier`, `MsfsStratum` oraz `CveClosure`, zagregowane w
`ModuleShape` (odzwierciedlający strukturę jądra
`verum_kernel::arch::Shape`) — jest zadeklarowany w modułach języka
Verum, których własne kształty `@arch_module(...)` są sprawdzane
przez ten sam architektoniczny mechanizm sprawdzania typów.

Niniejsza strona dokumentuje tę autoaplikację: który cog deklaruje
typy ATS-V, co stwierdza jego kształt, w jaki sposób rekurencja jest
ugruntowana bez błędnego koła oraz co rejestruje polecenie
`verum audit --arch-corpus`.

## 1. Cog deklarujący ATS-V {#1-the-cog-that-declares-ats-v}

Prymitywy ATS-V znajdują się w `core.architecture.types`. Jego
faktyczna deklaracja `@arch_module(...)` oraz instrukcje `mount` w
`core/architecture/types.vr`:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum: MsfsStratum.LFnd,
    lifecycle: Lifecycle.Definition
)
module core.architecture.types;

mount core.prelude.{Maybe, List, Text};
mount core.io.{File};

public type Capability is
    | Read(ResourceTag)
    | Write(ResourceTag)
    | Exec(ExecTarget)
    | Escalate(PrivilegeRealm)
    | Spawn(TaskLifetime)
    | TimeBound(ExpirationPolicy)
    | Persist(PersistenceMedium)
    | Network(NetProtocol, NetDirection)
    | CustomCapability(Text);

public type Boundary is {
    messages_in: List<MessageType>,
    messages_out: List<MessageType>,
    capability_handoff: List<Capability>,
    invariants: List<BoundaryInvariant>,
    wire_encoding: WireEncoding,
    physical_layer: BoundaryPhysicalLayer,
};

public type Lifecycle is
    | Hypothesis(ConfidenceLevel)
    | Plan(Text)
    | Postulate(Text)
    | Definition
    | Conditional(List<Text>)
    | Theorem(Text)
    | Interpretation(Text)
    | Retracted(Text, Maybe<Text>)
    | Obsolete(Text, Maybe<Text>);
```

`core.architecture.types` — podobnie jak pokrewne moduły w
`core/architecture/` (`mod`, `types`, `capability_ontology`, `mtac`,
`counterfactual`, `adjunction`, `yoneda`, `composition`, `corpus`,
`phase`, `parse`) — deklaruje się jako `Lifecycle.Definition`,
`Foundation.ZfcTwoInacc` oraz `MsfsStratum.LFnd` (`anti_patterns`
zapisuje `@arch_module(lifecycle = Lifecycle.Definition)` i dziedziczy
domyślne `Foundation.ZfcTwoInacc` oraz `MsfsStratum.LFnd` z
`Shape::default_for_unannotated()`). Ta dyscyplina samoatestacji obejmuje całą bibliotekę
standardową: **100%** plików `.vr` zawierających moduły w katalogu `core/`
posiada deklaracje `@arch_module(...)`, co jest egzekwowane strukturalnie
przez `pin_universal_arch_module_coverage_in_core` w
`crates/verum_kernel/tests/k_arch_v_alignment.rs`. Kompilator weryfikuje
te deklaracje względem każdego modułu dokładnie tak samo, jak sprawdza
każdy inny cog opatrzony adnotacjami.

## 2. Dyscyplina — brak uprzywilejowanego obejścia {#2-the-discipline-no-privileged-escape}

Nie ma tu **żadnej uprzywilejowanej furtki**. Architektoniczny mechanizm
sprawdzania typów, który waliduje kod aplikacyjny, waliduje również
`core.architecture.types` oraz pokrewne moduły `core.architecture.*`.
Każde naruszenie kształtu w modułach ATS-V biblioteki standardowej
trafia do tego samego potoku diagnostycznego co kod użytkownika.

Trzy konkretne konsekwencje:

1. **Uczciwość cyklu życia na poziomie definicji.** Ponieważ
   `core.architecture.types` definiuje typy oraz czyste funkcje
   pomocnicze operujące na danych, zamiast zgłaszać samodzielne
   twierdzenie oparte na zewnętrznym ciele dowodu, deklaruje
   `Lifecycle.Definition` (`[D]`) — co odpowiada taksonomii CVE, w
   której definicje są konstruktywne i wykonywalne z trywialną
   weryfikacją.
2. **Spójność fundamentu względem instrukcji `mount`.** Jego deklaracja
   `Foundation.ZfcTwoInacc` jest sprawdzana względem zamontowanego
   odpowiednika (`core.io`), który również należy do `ZfcTwoInacc`.
3. **Dyscyplina grafu między cogami.** Moduły zależne w
   `core.architecture` — w tym `anti_patterns`, `composition`,
   `corpus`, `phase`, `mtac`, `counterfactual`, `adjunction` oraz
   `yoneda` — montują `core.architecture.types` czysto, bez cykli
   (`AP-003`) ani regresji cyklu życia (`AP-009`).

## 3. Dlaczego autoaplikacja to coś więcej niż estetyka {#3-why-self-application-is-more-than-aesthetics}

Prymityw, którego wymaga sam ATS-V, lecz nie potrafi go wyrazić na
własnej powierzchni, sygnalizowałby niekompletne słownictwo.
Autoaplikacja testuje, czy kanoniczne prymitywy wystarczają do opisania
własnych modułów ATS-V.

Trzy konkretne sprawdzenia:

### 3.1 Test: czy ATS-V potrafi wyrazić swój własny charakter fundamentalny? {#3-1-test-can-ats-v-express-its-own-foundational-character}

`core.architecture.types` deklaruje `Foundation.ZfcTwoInacc` oraz
`MsfsStratum.LFnd`. Do typowania własnych modułów ATS-V nie jest
wymagany żaden specjalny wariant fundamentu ani warstwy (stratum).

### 3.2 Test: czy ATS-V potrafi wyrazić własną dyscyplinę uprawnień? {#3-2-test-can-ats-v-express-its-own-capability-discipline}

`core.architecture.types` definiuje czyste typy danych oraz totalne
funkcje pomocnicze (`tier_tag`, `tier_compatible_with`,
`lifecycle_rank`, `stratum_is_admissible`,
`foundation_directly_subsumed_by` oraz kotwice poprawności) bez
ujawniania ani wymagania uprawnień otoczenia. Pominięcie pól
`exposes` i `requires` (przyjmujących domyślnie puste listy z
niezadeklarowanymi flagami obecności w `CapabilityFieldPresence`)
wyraża to bezpośrednio.

### 3.3 Test: czy ATS-V potrafi wyrazić własne reguły kompozycji? {#3-3-test-can-ats-v-express-its-own-composition-rules}

`core.architecture.types` montuje `core.io` i jest montowany przez
pozostałe podmoduły `core.architecture.*`. Standardowy acykliczny graf
kompozycji, zgodność fundamentów oraz reguły porządku cyklu życia
typują te relacje bez żadnych wyjątków.

## 4. Ugruntowanie rekurencji bez błędnego koła {#4-the-recursion-grounded-by-lifecycle-theorem}

Autoaplikacja tworzyłaby błędne koło, gdyby poprawność mechanizmu
sprawdzającego zależała od wykonywania dokładnie tych definicji języka
Verum, które są właśnie sprawdzane. Rekurencja jest ugruntowana przez
dwie granice strukturalne:

1. **`Lifecycle.Definition` zapobiega kołowym twierdzeniom dowodowym.**
   `core.architecture.types` deklaruje definicję `[D]` Definition zamiast
   nieugruntowanego, samoodnoszącego twierdzenia `[T]` Theorem. Jego
   czyste kotwice poprawności oparte na danych
   (`lifecycle_rank_strict_order_holds`,
   `stratum_l_abs_unique_inadmissible`,
   `foundation_canonical_inclusions_hold`, `tier_check_runs_nothing`)
   są rozstrzygalnymi funkcjami totalnymi nad tymi definicjami.
2. **Zaufana baza sprawdzająca jest niezależna.** Typy powierzchniowe
   ATS-V żyją w języku Verum (`core/architecture/*.vr`), natomiast parser
   architektoniczny, algebra kompozycji i mechanizm sprawdzania
   antywzorców są zaimplementowane w języku Rust w
   `crates/verum_kernel/src/arch*.rs`. Jądro w języku Rust podlega
   niezależnemu audytowi, a moduły Verum stanowią lustrzane odbicie jego
   typów.

Rekurencja polega zatem na *autoopisie* (powierzchniowe moduły ATS-V
noszą poprawne adnotacje ATS-V sprawdzane przez kompilator), a nie na
kołowym *bootstrappingu* (jądro nie polega na swoim odbiciu w języku
Verum, aby zweryfikować samego siebie).

## 5. Perspektywa siedmiu warstw CVE {#5-the-cve-seven-layer-perspective}

Autoaplikacja jest pytaniem na poziomie CVE-L6: *czy rama spełnia
dyscyplinę C-V-E, gdy jest stosowana do samej siebie?* Zobacz
[CVE — higiena artykulacji](./cve/articulation-hygiene.md),
aby poznać reguły zakazów rejestrowych poziomu L6.

Dla `core.architecture.types` na poziomie `[D]` Definition:

- **C (Constructive — konstruktywna):** prymitywy oraz czyste funkcje
  pomocnicze operujące na danych są zrealizowane bezpośrednio jako typy
  i funkcje języka Verum.
- **V (Verifiable — weryfikowalna):** moduł jest sprawdzany przez ATS-V
  podczas kompilacji i przypięty do jądra Rust za pomocą testów
  zgodności.
- **E (Executable — wykonywalna):** typy i czyste funkcje pomocnicze
  kompilują się oraz wykonują jako standardowy kod biblioteki
  standardowej Verum.

## 6. Zapis w kronice audytu {#6-the-audit-chronicle-s-record}

Polecenie `verum audit --arch-corpus` przechodzi przez każdy plik `.vr`
opatrzony adnotacjami w projekcie oraz w `core/`, buduje globalny graf
montowań między cogami, uruchamia `check_all_anti_patterns` dla
każdego coga i zapisuje wynik w `target/audit-reports/arch-corpus.json`.
Każdy wpis coga w `cogs` ma schemat emitowany przez
`audit_arch_corpus_with_format`:

```json
{
  "cog": "core.architecture.types",
  "foundation": "zfc_two_inacc",
  "stratum": "l_fnd",
  "lifecycle_tag": "definition",
  "mount_count": 2,
  "annotated_mount_count": 1,
  "violation_count": 0,
  "violations": []
}
```

Nadrzędny raport rejestruje pola `schema_version`, `kernel_version`,
`discipline` (`"ats_v_arch_corpus"`), `load_bearing` (`true` wtedy i
tylko wtedy, gdy `total_violation_count == 0`), `annotated_cog_count`,
`total_violation_count`, `violations_by_code` oraz `cogs`. Raport
korpusu traktuje `core.architecture.types` według dokładnie tego
samego schematu i tych samych sprawdzeń naruszeń co każdy inny cog
opatrzony adnotacjami — nie istnieje żadna specjalna flaga wyłączenia.

## 7. Odbicie lustrzane po stronie jądra {#7-the-kernel-side-mirror}

Moduły `core.architecture.*` po stronie Verum są lustrzanym odbiciem
modułów Rust w `crates/verum_kernel/src/arch*.rs` (`arch`, `arch_parse`,
`arch_anti_pattern`, `arch_composition`, `arch_corpus`, `arch_phase`,
`arch_mtac`, `arch_counterfactual`, `arch_adjunction`, `arch_yoneda`).
Międzystronny zestaw testów zgodności w
`crates/verum_kernel/tests/k_arch_v_alignment.rs` weryfikuje wykazy
wariantów, funkcje pomocnicze, wpisy ontologii uprawnień oraz nazwy
aksjomatów rozładowania jądra po obu stronach.

Strona jądra stanowi *zaufaną bazę*, która wykonuje sprawdzanie
architektoniczne; strona Verum to *powierzchnia autoaplikacji* dostępna
dla bibliotek Verum i narzędzi audytowych. Każda rozbieżność między
obiema stronami ujawnia się jako błąd w `k_arch_v_alignment`.

## 8. Ostateczne domknięcie {#8-the-final-closure}

Autoaplikacja domyka dyscyplinę ramy: każdy cog opatrzony adnotacjami
deklaruje swój `ModuleShape`, jądro sprawdza ten kształt względem
katalogu antywzorców, a naruszenia są zgłaszane jako diagnostyki z
kodami RFC (`ATS-V-AP-NNN`). ATS-V obejmuje tym sprawdzaniem własne
moduły biblioteki standardowej, zamiast je z niego wyłączać.

## 9. Odsyłacze {#9-cross-references}

- [Przegląd Architecture-as-Types](./index.md) — rama zastosowana do
  kodu użytkownika.
- [Osiem prymitywów architektonicznych](./primitives/overview.md) —
  kanoniczny zestaw używany przez autoaplikację.
- [CVE — higiena artykulacji](./cve/articulation-hygiene.md) —
  dyscyplina zakazów rejestrowych poziomu L6 spełniana przez
  autoaplikację.
- [Protokół audytu](./audit-protocol.md) — przepływ pracy audytu oraz
  raporty korpusu.
