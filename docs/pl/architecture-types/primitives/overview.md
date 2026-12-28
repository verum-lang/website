---
sidebar_position: 1
title: "Osiem prymitywów architektonicznych"
description: "Capability, Boundary, Composition, Lifecycle, Foundation, Tier, Stratum, Shape — osiem natywnych prymitywów języka Verum, na których zbudowany jest system ATS-V."
slug: "/pl/docs/architecture-types/primitives"
locale: "pl"
canonicalId: "architecture-types/primitives/overview"
canonicalSha256: "879facd600e53d30"
---

# Prymitywy architektoniczne {#the-architectural-primitives}

Architektoniczny system typów dla Verum (ATS-V) nie importuje żadnych obcych
pojęć. Każde twierdzenie architektoniczne — uprawnienie, granica, cykl życia,
dyscyplina kompozycji — jest wyrażane w *istniejącej składni języka Verum*:
za pomocą wariantów, rekordów, atrybutów oraz protokołów. Wymienione poniżej
prymitywy stanowią kanoniczne słownictwo systemu.

Pierwsze osiem (prymitywy pojedynczego coga) opisuje zamysł architektoniczny
jednego coga. Dziewiąty (CVE) określa, jak cog poświadcza własną realizację
w wymiarach Konstruktywnym / Weryfikowalnym / Wykonywalnym (Constructive /
Verifiable / Executable). Dziesiąty (Corpus) obejmuje własności międzycogowe,
których żaden pojedynczy cog nie jest w stanie poświadczyć samodzielnie.

Ta strona jest przewodnikiem przeglądowym. Każdy prymityw ma własne
szczegółowe omówienie podlinkowane z tabeli; osoby stykające się z ATS-V
po raz pierwszy powinny przeczytać tę stronę po kolei, a następnie przejść
do szczegółowych omówień w kolejności odpowiadającej własnej pracy.

## 1. Przegląd prymitywów {#1-the-primitives-at-a-glance}

### Prymitywy pojedynczego coga {#per-cog-primitives}

| # | Prymityw | Powierzchnia w Verum | Pytanie, na które odpowiada | Szczegółowe omówienie |
|---|----------|----------------------|-----------------------------|-----------------------|
| 1 | **Capability** | `type Capability is …` (wariant) | Co ten cog może *robić*? | [szczegóły](./capability.md) |
| 2 | **Boundary** | `type Boundary is { … }` (rekord) | Co przekracza krawędź coga i w jaki sposób? | [szczegóły](./boundary.md) |
| 3 | **Composition** | `composes_with: List<Text>` | Z jakimi równorzędnymi cogami komponuje się ten cog? | [szczegóły](./composition.md) |
| 4 | **Lifecycle** | `type Lifecycle is …` (wariant) | Na którym etapie CVE znajduje się ten artefakt? | [szczegóły](./lifecycle.md) |
| 5 | **Foundation** | `type Foundation is …` (wariant) | Który profil metateoretyczny podtrzymuje korpus dowodowy? | [szczegóły](./foundation.md) |
| 6 | **Tier** | `type Tier is …` (wariant) | Gdzie wykonywany jest ten kod? | [szczegóły](./tier.md) |
| 7 | **Stratum** | `type MsfsStratum is …` (wariant) | Jaką warstwę dopuszczalności logicznej zajmuje? | [szczegóły](./stratum.md) |
| 8 | **Shape** | `type ModuleShape is { … }` (jądrowe `Shape`) | Nośnik zagregowany — `ModuleShape` *jest* architektonicznym odciskiem palca. | [szczegóły](./shape.md) |

### Prymityw poświadczenia realizacji {#discharge-attestation-primitive}

| # | Prymityw | Powierzchnia w Verum | Pytanie, na które odpowiada | Szczegółowe omówienie |
|---|----------|----------------------|-----------------------------|-----------------------|
| 9 | **CVE** | `type ShapeDeclarations is { … }` + `Purpose` / `CognitiveSubstrate` / `FormalAnchoring` / `ExecutabilitySense` / `SelfReferenceWitness` | Jak cog poświadcza realizację w wymiarach Konstruktywnym / Weryfikowalnym / Wykonywalnym? | [szczegóły](./cve.md) |

### Prymityw międzycogowy {#cross-cog-primitive}

| # | Prymityw | Powierzchnia w Verum | Pytanie, na które odpowiada | Szczegółowe omówienie |
|---|----------|----------------------|-----------------------------|-----------------------|
| 10 | **Corpus** | `type CorpusInvariant is …` + `@arch_corpus(...)` | Jak wygląda *cały graf cogów* rozpatrywany łącznie? | [szczegóły](./corpus.md) |

## 2. Agregat — `Shape` {#2-the-aggregate-shape}

Każdy cog deklaruje swój zamysł architektoniczny za pomocą atrybutu
`@arch_module(...)`. Kompilator wczytuje ten atrybut do nośnika jądrowego
`verum_kernel::arch::Shape`, odzwierciedlonego w bibliotece standardowej jako
`core.architecture.types.ModuleShape` — 13-polowy rekord łączący prymitywy
pojedynczego coga, flagi obecności zadeklarowanych uprawnień, trójkę domknięcia
CVE, opcjonalne deklaracje CVE oraz flagę ścisłości:

```verum
public type CapabilityFieldPresence is {
    requires: Bool,
    exposes:  Bool,
};

public type ModuleShape is {
    exposes:           List<Capability>,
    requires:          List<Capability>,
    capability_fields: CapabilityFieldPresence,
    preserves:         List<BoundaryInvariant>,
    consumes:          List<Text>,
    at_tier:           Tier,
    foundation:        Foundation,
    stratum:           MsfsStratum,
    cve_closure:       CveClosure,
    lifecycle:         Lifecycle,
    composes_with:     List<Text>,
    strict:            Bool,
    declarations:      Maybe<ShapeDeclarations>,
};
```

`ModuleShape` to typ architektoniczny coga. Dwa cogi o kompatybilnych
kształtach komponują się bezpośrednio w ramach `A ⊗ B`; cogi, których
fundamenty lub poziomy wykonania są rozbieżne, wymagają jawnego mostka
(zob. [kompozycja](./composition.md)).

## 3. Jak `@arch_module` przekłada się na `Shape` {#3-how-archmodule-reads-onto-shape}

Adnotacja przyjmuje nazwane argumenty w dowolnej kolejności — w trybie
łagodnym każde pole jest opcjonalne i przyjmuje wartość domyślną z
`shape_default_for_unannotated()`. Minimalna adnotacja ma postać:

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.checkout;
```

…co tworzy kształt z pominiętymi ograniczeniami `exposes` / `requires`
(`capability_fields: CapabilityFieldPresence { requires: false, exposes: false }`),
`Tier.MultiTier([Tier.Interp, Tier.Aot])`, `Foundation.ZfcTwoInacc` (wartość
domyślna), `MsfsStratum.LFnd`, `strict: false` oraz `declarations: Maybe.None`.

Pełna deklaracja `Theorem` w trybie ścisłym dostarcza domknięcie CVE oraz
`ShapeDeclarations`:

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    lifecycle:     Lifecycle.Theorem("v1.0"),
    exposes:       [Capability.Read(ResourceTag.File("./config")),
                    Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
    requires:      [Capability.Read(ResourceTag.File("./config")),
                    Capability.Network(NetProtocol.Tcp, NetDirection.Outbound),
                    Capability.Read(ResourceTag.Logger),
                    Capability.Read(ResourceTag.Random)],
    preserves:     [BoundaryInvariant.AllOrNothing,
                    BoundaryInvariant.AuthenticatedFirst],
    composes_with: ["my_app.crypto", "my_app.config"],
    at_tier:       Tier.Aot,
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("my_app.fetcher.fetch"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Authenticated outbound configuration fetcher",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict:        true,
)
module my_app.fetcher;
```

Kompilator waliduje każde pole indywidualnie podczas parsowania, a następnie
sprawdza kształt względem ciała coga oraz rejestru równorzędnych modułów.
Zadeklarowanie w `requires` uprawnienia, którego ciało nie wykorzystuje, jest
zachowaniem konserwatywnym (po zamknięciu grafu wywołań jest ujawniane jako
`dead_rights` przez `verum arch query` lub sygnalizowane ostrzeżeniem przez
`AP-017 OrphanCapability` dla istotnych uprawnień); sytuacja odwrotna —
wykorzystywanie przez ciało rozpoznanego uprawnienia spoza jawnej listy
`requires` — stanowi
[`AP-001 CapabilityEscalation`](../anti-patterns/classical.md#ap-001).

## 4. Dyscyplina „bez nowej gramatyki” {#4-the-discipline-of-no-new-grammar}

Każdy prymityw wykorzystuje jedną z trzech wcześniej istniejących form
gramatycznych języka Verum:

- **Typy wariantowe** (`type X is A | B(T) | …`) przenoszą wyliczenia:
  `Capability`, `Lifecycle`, `Foundation`, `Tier`, `MsfsStratum`,
  `BoundaryInvariant`, `WireEncoding` itd.
- **Typy rekordowe** (`type X is { … }`) przenoszą agregaty: `Boundary`,
  `ModuleShape`, `CveClosure`, `ShapeDeclarations`, `Purpose`.
- **Atrybuty** (`@arch_module(...)`, `@arch_corpus(...)`,
  `@bridge_tier(...)`, `@deterministic`, `@mtac_decision(...)`,
  `@framework(...)`, `@verify(...)`) przenoszą adnotacje dołączane do
  deklaracji.

Nie ma słowa kluczowego `architecture`. Nie ma słowa kluczowego `capability`.
Nie ma żadnej specjalnej formy deklaracji `module …` dla cogów
architektonicznych. Dyscyplina jest *ścisła*: rozszerzenie wymagające nowej
produkcji gramatycznej byłoby dowodem na to, że dany prymityw nie należy do
zestawu kanonicznego.

Przynosi to trzy korzyści:

1. **Ponowne użycie narzędzi.** LSP, formater, parser, kontroler typów
   oraz ekspander makr działają na kodzie ATS-V przy zerowej liczbie
   specjalnych reguł gramatycznych.
2. **Ergonomia migracji.** Baza kodu może przyjmować ATS-V przyrostowo —
   adnotując po jednym cogu naraz — bez dni przełączeniowych, rozwidleń
   wersji parsera ani aktualizacji serwera języka.
3. **Samoaplikacja.** Własny cog ATS-V `core.architecture.types` jest
   opatrzony adnotacją `@arch_module(...)`. Ten sam kontroler typów, który
   waliduje kod aplikacji, waliduje również własne prymitywy ATS-V. Nie
   istnieje żadna uprzywilejowana furtka ewakuacyjna.

## 5. Czytanie prymitywów bez kontekstu {#5-reading-primitives-without-context}

Szczegółowe omówienie każdego prymitywu jest samowystarczalne. Można
przeczytać o [uprawnieniach](./capability.md) bez uprzedniej lektury
[granicy](./boundary.md). Wszystkie odsyłacze w szczegółowych omówieniach
wskazują inne dokumenty w tej kategorii oraz powiązane typy biblioteki
standardowej `core/` — nigdy wewnętrzne specyfikacje.

Czytelnik wchodzący w system bez wcześniejszego kontaktu z typowaniem
architektonicznym uzyska najwięcej korzyści, czytając w następującej kolejności:

1. **[Lifecycle](./lifecycle.md)** — taksonomia 7 symboli CVE.
   Cykl życia jest najprostszym prymitywem i tym, który najczęściej pojawia
   się w przeglądzie kodu.
2. **[Capability](./capability.md)** — pierwszoklasowy typ „pozwolenia”.
   Uprawnienia są jednostką władzy architektonicznej i podlegają zasadzie
   zachowania przy kompozycji.
3. **[Shape](./shape.md)** — agregat. Gdy Lifecycle i Capability są już
   znane, pozostałe pola `ModuleShape` stają się od razu czytelne.
4. **[Foundation](./foundation.md)** — profil metateoretyczny.
   Szczególnie istotny dla zespołów łączących różne korpusy dowodowe.
5. **[Tier](./tier.md)** + **[Stratum](./stratum.md)** —
   miejsce wykonania oraz pozycjonowanie w dopuszczalności logicznej.
   Większość cogów korzysta z wartości domyślnych (`MultiTier([Interp, Aot])`
   lub `Aot`, `LFnd`); stają się one istotne głównie przy mostkach między
   poziomami i stratyfikacji korpusów dowodowych.
6. **[Boundary](./boundary.md)** + **[Composition](./composition.md)** —
   dyscyplina ruchu między cogami. Większość cogów używa rozsądnych ustawień
   domyślnych; nabierają one znaczenia nośnego w projektach wielocogowych.

## 6. Dyscyplina na przykładzie {#6-the-discipline-by-example}

Krótki opracowany przykład pokazuje, jak prymitywy zazębiają się ze sobą.
Mamy cog rozliczeń płatności, którego zamysł architektoniczny to:

- Artefakt klasy *Theorem* (nośny, z pełnym domknięciem CVE oraz
  zadeklarowanymi `Purpose` / `CognitiveSubstrate`).
- Wymaga odczytów bazy danych księgi głównej, zapisów rozliczeń,
  wychodzącego gRPC do detektora nadużyć oraz odczytów loggera i konfiguracji,
  a jednocześnie udostępnia trwały zapis rozliczeń wywołującym modułom
  nadrzędnym.
- Komponuje się z `payment.fraud` i `payment.audit`.
- Działa na Poziomie 1 AOT w fundamencie ZFC + 2-inacc i warstwie `LFnd`.

```verum
@arch_module(
    lifecycle:     Lifecycle.Theorem("v3.2"),
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    at_tier:       Tier.Aot,
    requires:      [
        Capability.Read(ResourceTag.Database("ledger")),
        Capability.Write(ResourceTag.Database("settlement")),
        Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
        Capability.Read(ResourceTag.Logger),
        Capability.Read(ResourceTag.Config("settlement")),
    ],
    exposes:       [
        Capability.Write(ResourceTag.Database("settlement")),
    ],
    preserves:     [
        BoundaryInvariant.AllOrNothing,
        BoundaryInvariant.AuthenticatedFirst,
        BoundaryInvariant.BackpressureHonoured,
    ],
    composes_with: ["payment.fraud", "payment.audit"],
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("payment.settlement.settle"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Payment settlement ledger commit and fraud-check coordinator",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict:        true,
)
module payment.settlement;
```

Faza ATS-V odczytuje to jako osiem powiązanych zobowiązań:

1. **Lifecycle** — deklaruje `[T]` Theorem; pełne domknięcie CVE jest
   obowiązkowe (`AP-010`), a w trybie ścisłym wymagane są również `Purpose`
   (`AP-037`) i `CognitiveSubstrate` (`AP-038`).
2. **Foundation** — korpus dowodowy używa `ZfcTwoInacc`; obce odwołania
   do HoTT lub Cubical wymagają mostka funktorowego (`AP-005`, `AP-026`).
3. **Stratum** — lokuje się w `LFnd`; zadeklarowanie `LAbs` jest
   bezwarunkowo odrzucane (`AP-011 AbsoluteBoundaryAttempt`).
4. **Tier** — ciało celuje w Poziom 1 AOT; niezgodne poziomy
   równorzędnych cogów wyzwalają `AP-004 TierMixing` (parser
   `@bridge_tier(...)` istnieje w `verum_kernel::arch_parse`, jednak
   `check_tier_mixing` nie uwzględnia jeszcze `@bridge_tier` w celu
   tłumienia niezgodności).
5. **Capability `requires`** — przypina to, co ciało może wykonywać
   (odczyty księgi głównej, zapisy rozliczeń, wychodzące gRPC, logger,
   konfiguracja). Każde rozpoznane uprawnienie w ciele spoza `requires`
   wyzwala `AP-001 CapabilityEscalation`.
6. **Capability `exposes`** — deklaruje powierzchnię oferowaną
   komponującym się równorzędnym cogom (`B.requires ⊆ A.exposes`,
   egzekwowane przez `AP-018 MissingHandoff` w
   `verum_kernel::arch_composition` i sondach jądra; jeszcze
   niepodłączone w `phase_ats_v`); nie rozszerza ono uprawnień
   samego ciała.
7. **Boundary invariants** — deklaruje semantykę wszystko-albo-nic,
   obsługę po uprzednim uwierzytelnieniu oraz poszanowanie przeciwciśnienia
   (backpressure) (`AP-012 InvariantViolation` oraz
   `AP-014 UnauthenticatedCrossing` znajdują się w
   `verum_kernel::arch_anti_pattern` i są obecnie sprawdzane przez
   `arch_probe` / testy jednostkowe, a nie wypełniane z przejść po ciele
   w `phase_ats_v`).
8. **Composition** — deklaruje wychodzące krawędzie równorzędne do
   `payment.fraud` i `payment.audit` na potrzeby uporządkowania cyklu
   życia równorzędnych cogów (`AP-009` / `AP-024`) oraz zgodności
   fundamentów (`AP-005` / `AP-019`); wykrywanie cykli (`AP-003`) działa
   w `verum audit --arch-corpus` na rozwiązanych krawędziach `mount`
   (jeszcze niepodłączone z `composes_with` w `phase_ats_v`).

Zobowiązania te żyją w systemie typów. Faza ATS-V wystawia dla każdego
naruszenia stabilną diagnostykę `ATS-V-AP-NNN` równolegle ze zwykłymi
błędami typów.

## 7. Gdzie każdy prymityw łączy się z resztą systemu {#7-where-each-primitive-plumbs-into-the-rest-of-the-system}

| Prymityw | Łączy się z … |
|----------|---------------|
| **Capability** | systemem własności (`PropertySet`), systemem kontekstów (`using [...]`), wnioskowaniem uprawnień opartym na wierszach (`verum arch query`) oraz [Trzema osiami ortogonalnymi](../orthogonality.md). |
| **Boundary** | kodowaniem przewodowym (`core.encoding`), przeciwciśnieniem (`core.runtime`) oraz uwierzytelnianiem (`core.security`). |
| **Composition** | systemem modułów (`mount`), `core.architecture.composition` oraz zależnościami pakietów cogów (`verum package`). |
| **Lifecycle** | CVE ([siedmioma symbolami](../cve/seven-symbols.md)), raportami audytu oraz dojrzewaniem korpusu dowodowego. |
| **Foundation** | inwentarzem aksjomatów ramowych (`verum audit --framework-axioms`), klasyfikacją fundamentów (`verum audit --foundation-profiles`) oraz eksportem dowodów. |
| **Tier** | potokiem kodu bajtowego VBC + LLVM AOT + GPU; `verum run --interp` vs `--aot`. |
| **Stratum** | dopuszczalnością logiczną (`AP-011`) oraz dyscypliną [współrzędnej MSFS](../../verification/msfs-coord.md). |
| **Shape** | nośnikiem zagregowanym — używanym przez `verum arch check`, `verum arch query`, `verum inspect` oraz każdą bramkę audytową ATS-V. |

Każde połączenie jest udokumentowane w odpowiednim szczegółowym omówieniu.

## 8. Czym adnotacja ATS-V *nie* jest {#8-what-ats-v-annotation-is-not}

Kilka wyjaśnień zapobiegających częstym nieporozumieniom.

- **`@arch_module(...)` nie jest systemem uprawnień czasu wykonania.** Jest to
  *typ* — statyczna specyfikacja architektoniczna sprawdzana względem ciała
  i grafu równorzędnych cogów. Łączenie zależności w czasie wykonania to
  zadanie [systemu kontekstów](../../language/context-system.md).
- **`ModuleShape` nie ma reprezentacji czasu wykonania na poziomie wywołań.**
  Kompilator sprawdza `Shape` statycznie w czasie kompilacji przy zerowym
  narzucie wywołań w czasie wykonania. Na potrzeby audytu łańcucha dostaw
  bez kodu źródłowego binaria AOT osadzają manifest JSON tylko do odczytu
  `VERUM_SHAPE_MANIFEST_v1`, możliwy do odczytania przez
  `verum inspect <binary> [--json]`.
- **Nadmierne deklarowanie `requires` jest konserwatywne, a nie stanowi błędu
  eskalacji.** *Niedodeklarowanie* (ciało używa X spoza jawnej listy
  `requires`) wyzwala `AP-001`. Nadmiernie zadeklarowane, nieużywane wpisy
  pojawiają się jako `dead_rights` w `verum arch query` po domknięciu grafu
  wywołań (a istotne nieużywane uprawnienia emitują ostrzeżenie za pomocą
  `AP-017`).
- **`requires: []` to nie to samo, co pominięcie `requires`.** Jawna pusta
  lista ogranicza ciało do zera wymaganych uprawnień
  (`capability_fields.requires == true`); pominięcie `requires` pozostawia
  ciało bez ograniczeń (`capability_fields.requires == false`). Dla
  kontrastu `composes_with: []` po prostu nie deklaruje żadnych wychodzących
  równorzędnych cogów kompozycji.

## 9. Odsyłacze {#9-cross-references}

- [Capability — pierwszoklasowa możliwość](./capability.md)
- [Boundary — typowany ruch międzycogowy](./boundary.md)
- [Composition — algebra kompozycji cogów](./composition.md)
- [Lifecycle — taksonomia 7 symboli CVE](./lifecycle.md)
- [Foundation — profil metateoretyczny](./foundation.md)
- [Tier — miejsce wykonania](./tier.md)
- [Stratum — warstwa dopuszczalności logicznej](./stratum.md)
- [Shape — nośnik zagregowany](./shape.md)
- [CVE — prymitywy Constructive / Verifiable / Executable](./cve.md)
- [Corpus — prymitywy międzycogowe](./corpus.md)
- [Trzy osie ortogonalne](../orthogonality.md) — uprawnienie a własność
  a kontekst.
- [Przegląd antywzorców](../anti-patterns/overview.md) — czterdzieści sześć
  kanonicznych defektów wykrywanych przez ATS-V w pięciu pasmach
  (`AP-001`..`AP-046`).
- [Protokół audytu](../audit-protocol.md) — jak uruchamiać bramki
  audytowe korzystające z obiektów Shape.
