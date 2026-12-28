---
sidebar_position: 1
title: "Architektura jako typy (ATS-V)"
description: "Architektoniczny system typów języka Verum — przekształcenie samej architektury w otypowany, sprawdzany przez kompilator artefakt. Osiem prymitywów, czterdzieści sześć antywzorców, powierzchnia dla dwóch odbiorców."
slug: "/pl/docs/architecture-types"
locale: "pl"
canonicalId: "architecture-types/index"
canonicalSha256: "79839accb5f42ce9"
---

# Architektura jako typy (ATS-V) {#architecture-as-types-ats-v}

**Architektoniczny system typów dla Verum (ATS-V)** to struktura,
która podnosi intencję architektoniczną — *kto co może robić, przez
jaką granicę i w ramach jakiej dyscypliny* — z poziomu prozy do
systemu typów. Diagram jest zrzutem stanu w czasie; `Shape` w ATS-V
to sprawdzane przez kompilator zobowiązanie, które podróżuje wraz
z kodem.

Ta strona stanowi koncepcyjny punkt wejścia. Przedstawia osiem
prymitywów, ich dyscyplinę kompozycji, kanoniczny katalog
46 antywzorców oraz powierzchnię dla dwóch odbiorców (ergonomia dla
programistów + rygor dla audytorów), którą udostępnia ATS-V.

## Szybki start {#quick-start}

Oznacz moduł adnotacją `@arch_module(...)`, a następnie zbadaj i sprawdź jego kształt architektoniczny z poziomu wiersza poleceń:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
    exposes:    [Capability.Read(ResourceTag.File("./config"))],
    requires:   [Capability.Read(ResourceTag.Logger)],
    at_tier:    Tier.Aot,
)
module my_app.config_loader;
```

```bash
verum arch query --at src/config_loader.vr --json  # wywnioskowane uprawnienia względem przypięcia @arch_module
verum arch check src/config_loader.vr              # uruchom katalog antywzorców względem @arch_module
verum arch explain [COG]                           # czytelne dla człowieka podsumowanie Shape (obecnie zaślepka domyślnego Shape)
verum arch catalog                                 # wyświetl kanoniczne kody ATS-V-AP-NNN
```

## 1. Problem rozjazdu {#1-the-drift-problem}

Każdy długowieczny system nosi w sobie dwa artefakty
architektoniczne:

- **Mapę** — diagramy (C4 / UML / ArchiMate), opisowe pliki README,
  szkice z tablicy.
- **Terytorium** — działający kod: sygnatury funkcji, granice
  modułów, uprawnienia czasu wykonania, wdrażane binaria.

Te dwa elementy rozjeżdżają się w chwili, gdy zespół wypuszcza
pierwszą wersję. Mapy pozostają w tyle za refaktoryzacjami;
refaktoryzacje łamią niezmienniki skodyfikowane na mapach; baza kodu
staje się jedynym autorytatywnym źródłem, lecz sama nie opowiada,
*dlaczego* ma taki właśnie kształt. Recenzenci muszą odtwarzać
intencję za pomocą `grep`, `git blame` i pamięci zespołowej.

ATS-V eliminuje rozjazd, **zwijając mapę w terytorium**. Intencja
architektoniczna jest wyrażana tą samą składnią powierzchniową co
zwykłe typy — warianty, rekordy, protokoły, atrybuty — i jest
sprawdzana przez ten sam kompilator, który sprawdza `Int + Int : Int`.
Istnieje dokładnie jedno źródło prawdy i jest nim kod.

## 2. Osiem prymitywów architektonicznych {#2-the-eight-architectural-primitives}

Każda adnotacja ATS-V jest budowana z ośmiu podstawowych prymitywów
przypisanych do coga (w parze z poświadczeniem CVE i powierzchniami
na poziomie korpusu), z których każdy jest wyrażany za pomocą
istniejącej składni Verum. Żaden z nich nie wprowadza nowej produkcji
gramatycznej: cały ciężar niosą warianty, rekordy, atrybuty i
protokoły już obecne w języku.

| Prymityw | Nośnik | Pytanie, na które odpowiada |
|----------|--------|-----------------------------|
| **[Capability](./primitives/capability.md)** | `type Capability is …` (wariant) | Co ten cog może *robić*? |
| **[Boundary](./primitives/boundary.md)** | `type Boundary is { … }` (rekord) | Co przekracza krawędź coga i w jakiej dyscyplinie? |
| **[Composition](./primitives/composition.md)** | `composes_with: List<Text>` | Które inne cogi mogą się z tym legalnie komponować? |
| **[Lifecycle](./primitives/lifecycle.md)** | `type Lifecycle is …` (wariant) | Na jakim etapie dojrzałości jest ten artefakt? |
| **[Foundation](./primitives/foundation.md)** | `type Foundation is …` (wariant) | W jakim profilu metateoretycznym osadzony jest korpus dowodowy? |
| **[Tier](./primitives/tier.md)** | `type Tier is …` (wariant) | Gdzie wykonuje się ten kod? |
| **[Stratum](./primitives/stratum.md)** | `type MsfsStratum is …` (wariant) | Które stratum dopuszczalności logicznej (konstruktywne → klasyczne → +refleksja → absolutne) zajmuje? |
| **[Shape](./primitives/shape.md)** | `type ModuleShape is { … }` (jądrowy `Shape`) | Zbiorczy nośnik — `Shape` *jest* otypowanym odciskiem architektonicznym. |

Cog (jednostka kompilacji) deklaruje swój `Shape` za pomocą atrybutu
`@arch_module(...)` na swojej instrukcji `module …;`.

### Forma minimalna {#minimal-form}

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
    exposes:    [Capability.Read(ResourceTag.File("./config")),
                 Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
    requires:   [Capability.Read(ResourceTag.Logger)],
    preserves:  [BoundaryInvariant.AllOrNothing,
                 BoundaryInvariant.AuthenticatedFirst],
    at_tier:    Tier.Aot,
)
module my_app.fetcher;
```

Kompilator traktuje to jako zobowiązanie. Każde zapisane przez
autora twierdzenie — *wymagam tych uprawnień, wystawiam tamte do
kompozycji, zachowuję te niezmienniki granicy, działam na tym
poziomie wykonania, mój korpus dowodowy opiera się na tym
fundamencie* — jest sprawdzane względem rzeczywistego ciała kodu
oraz względem otaczającego grafu cogów.

### Forma ścisła klasy produkcyjnej {#production-grade-strict-form}

Produkcyjne cogi w trybie ścisłym (`strict`) dostarczają pełne
domknięcie CVE wraz z [prymitywami CVE](./primitives/cve.md) pod
polem `declarations:`, używając kanonicznych konstruktorów
`Capability.<Variant>(...)` w atrybutach `@arch_module(...)`:

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LCls,
    lifecycle:     Lifecycle.Theorem("v3.0"),
    exposes: [
        Capability.Network(NetProtocol.Http2, NetDirection.Inbound),
        Capability.Network(NetProtocol.Http, NetDirection.Outbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("postgres")),
        Capability.Persist(PersistenceMedium.Disk("s3://verum-registry-prod/")),
        Capability.Spawn(TaskLifetime.ScopedToParent),
        Capability.TimeBound(ExpirationPolicy.AfterDuration(3_600_000)),
    ],
    requires:      [],
    composes_with: [
        "core.architecture.types",
        "core.architecture.anti_patterns",
    ],
    cve_closure_C:          "verum_registry.http.handlers.publish.handle",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E:          "verum build",
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:   "Registry publish-flow handler — Sigstore keyless pathway",
            k_min:  CveThresholdK.TypedSchema,
            v_min:  CveThresholdV.TypecheckPlusTests,
            e_min:  CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.ActionCentric),
        anchoring:      Maybe.Some(FormalAnchoring.DistributedProtocols),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "registry.publish(registry-cog)",
            fixed_point:    "the registry republishing itself",
            fixpoint_class: fixpoint_class_banach(),
        }),
    },
    strict: true,
)
module verum_registry.http.handlers.publish;
```

**Podsumowanie kluczowych pól** (szczegółowe omówienie znajduje się w
[primitives/overview](./primitives/overview.md)):

| Pole | Typ | Gdzie przeczytać |
|---|---|---|
| `foundation` / `stratum` / `lifecycle` / `at_tier` | prymitywy na poziomie coga | [foundation](./primitives/foundation.md), [stratum](./primitives/stratum.md), [lifecycle](./primitives/lifecycle.md), [tier](./primitives/tier.md) |
| `exposes` / `requires` / `preserves` / `consumes` | listy uprawnień + niezmienniki granicy | [capability](./primitives/capability.md), [boundary](./primitives/boundary.md) |
| `composes_with` | krawędzie grafu kompozycji | [composition](./primitives/composition.md) |
| `declarations: ShapeDeclarations` | powierzchnia poświadczeń CVE | [cve](./primitives/cve.md) |
| `cve_closure_C` / `cve_closure_V_strategy` / `cve_closure_E` (lub rekord `cve_closure`) | cytowania rozliczeń dla każdej osi (wymagane w trybie ścisłym) | [cve](./primitives/cve.md), [audit-protocol](./audit-protocol.md) |
| `strict: Bool` | czy cog wymusza pełną obecność domknięcia CVE i CVE-AH | [audit-protocol](./audit-protocol.md) |

## 3. Architektoniczne sprawdzanie typów — co robi kompilator {#3-architectural-type-checking-what-the-compiler-does}

Zwykły moduł sprawdzania typów pyta: *czy wartość wpływająca do tego
gniazda ma właściwy typ?* Architektoniczny moduł sprawdzania typów
zadaje to samo pytanie o poziom wyżej: *czy cog wpływający do tego
gniazda kompozycji ma właściwy Shape i czy ciało coga mieści się
w zadeklarowanym ograniczeniu uprawnień?*

Sprawdzanie ma charakter strukturalny, nie nominalny:

- **Ciało a `requires`** — oparte na wierszach przechodnie
  wnioskowanie o uprawnieniach wydobywa uprawnienia wykorzystywane
  przez rozpoznane wywołania w ciele coga i sprawdza je względem
  jawnie podanej listy `requires` (`AP-001 CapabilityEscalation`).
  Pominięcie `requires` nie nakłada żadnego ograniczenia;
  `requires: []` przypina ciało do zera wymaganych uprawnień.
- **Kompozycja (`B.requires ⊆ A.exposes`)** — jeśli `Shape.exposes`
  coga A zawiera `Capability.Read(ResourceTag.Database("ledger"))`,
  a `Shape.requires` coga B ma je na liście, strukturalne
  sprawdzenie kompozycji dopuszcza przekazanie; w przeciwnym razie
  kompozycja odrzuca je ze stabilnym kodem RFC (`AP-018 MissingHandoff`,
  `AP-005 FoundationDrift`, …), wskazując oba cogi po nazwie.

Wywnioskowane i przypięte powierzchnie można sprawdzić bezpośrednio
poleceniem `verum arch query --at FILE [--json]` albo zweryfikować
plik za pomocą `verum arch check FILE [--strict]` (zob.
[architektura inference-first ATS-V-2](./ats-v2-direction.md)).

Diagnostyki architektoniczne pojawiają się w ramach tej samej
infrastruktury diagnostycznej co zwykłe błędy typów — te same
wskaźniki fragmentów kodu, ta sama integracja z LSP, ten sam
przepływ pracy `verum check`. Architektura nie jest już osobnym
przebiegiem przeglądu; jest częścią kompilatora.

Faza ATS-V (`phase_ats_v`) działa na **każdej ścieżce parsującej
moduł** — `verum check`, `verum build`, `verum run`, tryb
pojedynczego pliku lub tryb projektu — w momencie, gdy istnieją
deklaracje modułu. Niepoprawnie sformułowane `@arch_module(...)` jest
samo w sobie błędem kompilacji, nigdy ciszą: nieznane pole
(`UnknownField`, z podpowiedzią pisowni), nieznana wartość wyliczenia
(`UnknownVariant` — np. stratum spoza `{LFnd, LCls, LClsTop, LAbs}`)
albo brakujący argument wymagany nazywają dokładnie to, czego parser
nie mógł przyjąć. Moduł bez żadnego `@arch_module(...)` przechodzi
pusto — adnotacja jest dobrowolna, ale ocena tego, co oznaczysz,
już nie.

## 4. Katalog czterdziestu sześciu antywzorców {#4-the-forty-six-anti-pattern-catalog}

Powyższe sprawdzenie jest fundamentem; na nim ATS-V nadbudowuje
kanoniczny katalog **czterdziestu sześciu** defektów
architektonicznych, z których każdy jest zarejestrowany jako
predykat w `verum_kernel::arch_anti_pattern` i odwzorowany w
`core.architecture.anti_patterns`. Katalog dzieli się na pięć pasm:

- **Rdzeń uprawnień / kompozycji (`AP-001` .. `AP-010`)** —
  eskalacja uprawnień, wyciek uprawnień, cykl zależności, mieszanie
  poziomów wykonania, dryf fundamentu, mieszanie rejestrów,
  rozpięcie między transakcjami / zasobami, regresja cyklu życia,
  kompletność domknięcia CVE. Zob.
  [klasyczne antywzorce](./anti-patterns/classical.md).

- **Ontologia granic / cyklu życia / uprawnień (`AP-011` .. `AP-026`)** —
  dopuszczalność stratum, niezmienniki granicy, wiszące typy
  komunikatów, nieuwierzytelnione przekroczenia sieciowe, dyscyplina
  `@deterministic`, liniowe / relewantne odmiany uprawnień, brakujące
  przekazania (handoffy), obniżenia fundamentu, kontrakty trwałości
  i ograniczeń czasowych, pranie uprawnień, przechodni cykl życia,
  rozjazd między deklaracją a ciałem, wyrównanie fundament–treść.
  Zob. [antywzorce ontologii granic / cyklu życia / uprawnień](./anti-patterns/articulation.md).

- **Modalno-temporalne (`AP-027` .. `AP-032`)** — niespójność
  temporalna, kruchość kontrfaktyczna, pominięta adjunkcja,
  naruszenie własności uniwersalnej, widmowa ewolucja,
  refaktoryzacja nierównoważna w sensie Yonedy. Zob.
  [antywzorce modalno-temporalne](./anti-patterns/mtac.md) oraz
  [zbiór prymitywów MTAC](./mtac.md).

- **Higiena artykulacji CVE (`AP-033` .. `AP-040`)** — operacjonalizuje
  nośne pojęcia [architektury CVE](./cve/overview.md): użycie
  wycofanego cytowania, hipoteza bez planu dojrzewania, interpretacja
  w dojrzałym korpusie, podszywanie się pod obserwatora,
  nieograniczony audyt, niejawny substrat, nadmierne rozciągnięcie
  zakotwiczenia, samoodniesienie bez operatora + punktu stałego. Zob.
  [pasmo higieny artykulacji CVE](./anti-patterns/articulation.md#cve-articulation-hygiene-band-ap-033--ap-040).

- **Uczciwość dowodowa i przeciwdziałanie obejściom weryfikacji (`AP-041` .. `AP-046`)** —
  puste kontrakty (`ensures true`, `requires == ensures`,
  niespełnialne przesłanki), ciche wycieki `admit`/`sorry`, gołe pola
  świadków typu `Bool`, brakujący świadkowie niepustości,
  niecertyfikowane wbudowane operacje lub aksjomaty oraz brakujące
  semantyczne kontrole negatywne. Zob.
  [pasmo uczciwości dowodowej](./anti-patterns/overview.md#proof-honesty-band-ap-041--ap-046).

Każdy antywzorzec publikuje:

1. **Stabilny kod RFC** (`ATS-V-AP-NNN`) — kod nigdy się nie
   zmienia, nawet gdy wyjaśnienie opisowe zostanie przepisane.
2. **Predykat sprawdzający** — warunek formalny, pod którym wzorzec
   zostaje wyzwolony.
3. **Wykonywalną sondę** — najmniejszy syntetyczny kontrprzykład
   `Shape` + `DiagnosticContext` sparowany z czystym punktem
   odniesienia w `verum_kernel::arch_probe`.
4. **Receptę naprawczą** — konkretną transformację kodu, która
   usuwa defekt.

Cały katalog można wyliczyć za pomocą `verum audit --arch-discharges`
oraz `verum arch catalog`, dzięki czemu stanowi on część
zewnętrznego interfejsu korpusu, a nie prywatną sprawę kompilatora.

## 5. Wyrównanie z CVE — Konstruktywne / Weryfikowalne / Wykonywalne {#5-the-cve-alignment-constructive-verifiable-executable}

Prymityw `Lifecycle` w ATS-V niesie **kanoniczną siedmiosymbolową
taksonomię CVE**:

| Glif | Wariant | Konstruktywne | Weryfikowalne | Wykonywalne |
|------|---------|---------------|---------------|-------------|
| `[T]` | `Theorem(since)` | tak | tak | tak |
| `[D]` | `Definition` | tak | trywialnie | tak |
| `[C]` | `Conditional(conds)` | warunkowo | warunkowo | warunkowo |
| `[P]` | `Postulate(citation)` | tak | zewnętrznie | tak |
| `[H]` | `Hypothesis(confidence)` | częściowo | brak | brak |
| `[I]` | `Interpretation(reason)` | brak | brak | brak |
| `[✗]` | `Retracted(reason, repl)` | nd. (wycofane) | — | — |

CVE to *uniwersalna rama poprawności*, którą Verum stosuje do
każdego zdania, nie tylko do architektury. Ciało funkcji jest
ostemplowane przez CVE: *czy niesie konstruktor (C), czy dopuszcza
sprawdzenie (V), czy redukuje się do wykonywalnego kodu (E)?*
Twierdzenie matematyczne jest ostemplowane przez CVE.
Architektoniczny `Shape` jest ostemplowany przez CVE. Siedem
symboli tworzy przekrojową taksonomię, która pozwala audytorowi
wyliczyć według glifu dokładnie te gniazda, które są dojrzałe
(`[T]`/`[D]`), oraz te, które wciąż mają dług rozliczeniowy
(`[H]`/`[I]`).

Pełna rama CVE — trzy osie, siedem konfiguracji, siedem warstw
L0..L6 — jest udokumentowana w:

- [CVE — trzy osie](./cve/three-axes.md) — Konstruktywność,
  Weryfikowalność i Wykonywalność jako wymiary ortogonalne.
- [CVE — siedem konfiguracji](./cve/seven-configurations.md) —
  semantyka tabeli prawdy nad trzema osiami i znaczenie każdej
  komórki.
- [CVE — siedem symboli](./cve/seven-symbols.md) — kanoniczna
  taksonomia glifów używana w `Lifecycle`, raportach audytu oraz
  powierzchni dla dwóch odbiorców.
- [CVE — siedem warstw](./cve/seven-layers.md) — L0 (obiekt) aż
  do L6 (antyfilozoficzna), oraz dlaczego wewnętrzne podwarstwy
  ATS-V L0..L7 zamieszkują wyłącznie CVE-L4.
- [Higiena artykulacji](./cve/articulation-hygiene.md) — dyscyplina
  zakazu mieszania rejestrów na poziomie CVE-L6.

## 6. Trzy osie ortogonalne — Capability, Property, Context {#6-three-orthogonal-axes-capability-property-context}

Verum zawiera trzy niezależne wymiary, które są nagminnie mylone.
ATS-V czyni tę ortogonalność jawną i sprawdzalną.

| Oś | Nośnik | Faza | Koszt | Co śledzi |
|----|--------|------|-------|-----------|
| **Capability** | `@arch_module(requires: …, exposes: …)`, wyliczenie `Capability` | architektoniczna czasu kompilacji | 0 ns | Co cog *ma prawo* robić |
| **Property** | `PropertySet` (`Pure` / `IO` / `Async` / `Fallible` / `Mutates` / …) | czasu kompilacji na typach funkcji | 0 ns | Co *ciało* funkcji faktycznie robi |
| **Context** | `using [Database, Logger, Clock]` | DI czasu wykonania | ~5–30 ns wyszukania | Których dostawców funkcja potrzebuje *teraz* |

Te trzy wymiary składają się swobodnie. Funkcja może jednocześnie:

- Należeć do coga ograniczonego przez
  `requires: [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)]`
  (ma architektoniczne pozwolenie na otwieranie wychodzących
  połączeń TCP).
- Nieść własności obliczeniowe `{Async, Fallible, IO}` (jej ciało
  faktycznie wykonuje asynchroniczne I/O, które może zawieść).
- Wymagać kontekstu czasu wykonania `using [Logger, MetricsSink]`
  (wywołujący musi dostarczyć te zależności przez `provide`).

Każdy błąd należy do własnej warstwy:

- Ciało wykorzystujące rozpoznane uprawnienie spoza podanej w cogu
  listy `requires` wyzwala
  [`AP-001 CapabilityEscalation`](./anti-patterns/classical.md#ap-001).
- Funkcja `pure fn` wywołująca operację `{IO}` lub `{Mutates}` nie
  przechodzi sprawdzania własności obliczeniowych (`E503`).
- Miejsce wywołania funkcji z `using [...]` bez obejmującego
  `provide` nie przechodzi sprawdzania kontekstów (`E600`).

Pełne omówienie znajduje się w [Trzy osie ortogonalne](./orthogonality.md).

## 7. Powierzchnia dla dwóch odbiorców {#7-the-dual-audience-surface}

ATS-V ma jednocześnie dwie grupy odbiorców, a każdy wytwarzany przez
niego artefakt jest renderowany dla obu:

**Powierzchnia programisty** — zwięzła, ergonomiczna, opcjonalna.

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.checkout;
```

Adnotację czyta się w kilka sekund. Gdy ciało jest zgodne,
kompilator nie emituje żadnych diagnostyk; programista nie jest
proszony o powtarzanie informacji, które da się już wywnioskować
z kodu.

**Powierzchnia audytora** — wyczerpująca, czytelna maszynowo, obowiązkowa.

```bash
$ verum arch query --at src/checkout.vr --json # wywnioskowane vs przypięte wiersze uprawnień
$ verum audit --arch-discharges                # 46 antywzorców + architektoniczne operacje wewnętrzne jądra
$ verum audit --counterfactual                 # co się zmieni, jeśli podmienimy decyzję?
$ verum audit --adjunctions                    # Inline ⊣ Extract / Specialise ⊣ Generalise / …
$ verum audit --differential-kernel            # sprawdzenie 3-slotowe: podstawienie + NbE + nakładka polityki kernel_v0
$ verum audit --reflection-tower               # strukturalna diagnostyka refleksji (structural_only; bez odtwarzania twierdzeń)
$ verum audit --bundle                         # bieżące diagnostyki wykonania bramek; bez zbiorczego roszczenia dowodowego
```

Audytor widzi stabilne kody RFC, cytowania, przechodnie zależności
grafu dowodów oraz spisy aksjomatów szkieletowych — z których
żadnych programista nie musiał ręcznie utrzymywać. To samo źródło
wytwarza oba widoki.

Szczegółowy układ znajduje się w [Powierzchnia dla dwóch odbiorców](./dual-audience.md);
bramki audytu są skatalogowane w [Protokół audytu](./audit-protocol.md).

## 8. Poza sprawdzeniami statycznymi — rozumowanie modalne i kontrfaktyczne {#8-beyond-the-static-checks-modal-counterfactual-reasoning}

ATS-V to nie tylko statyczny moduł sprawdzający kształty. Zawiera
trzy silniki rozumowania operujące na grafie architektonicznym:

- **[Modalno-temporalny rachunek architektoniczny (MTAC)](./mtac.md)** —
  prymitywy do mówienia o tym, *kiedy* podjęto decyzję
  architektoniczną (`TimePoint`: `Past`, `Now`, `Future`,
  `Counterfactual`), *kto* ją obserwuje i *w jakiej modalności*
  obowiązuje. Sześć operatorów modalnej logiki architektonicznej
  (`Necessity` □, `Possibility` ◇, `Eventually` ◇F, `Always` □G,
  `Until` U, `CounterfactualImpl` ⇨) składa się z pięcioma
  kanonicznymi obserwatorami Yonedy (`EndUser`, `PeerCog`,
  `Stakeholder`, `Auditor`, `Adversary`).

- **[Silnik rozumowania kontrfaktycznego](./counterfactual.md)** —
  niedestrukcyjny ewaluator odpowiadający na pytania *co by było,
  gdyby?* dotyczące grafu architektonicznego. Podmień decyzję,
  zmień `Foundation` albo zmodyfikuj zbiór uprawnień — silnik
  raportuje, które niezmienniki zachodzą w obu scenariuszach
  (`HoldsBoth` — stabilne), tylko w bazowym (`HoldsBaseOnly` —
  regresja), tylko w alternatywnym (`HoldsAltOnly` — ulepszenie)
  lub w żadnym (`HoldsNeither` — niestabilne). Raport kontrfaktyczny
  jest artefaktem pierwszej klasy; ma postać JSON z wersjonowanym
  schematem i nadaje się do długoterminowego przechowywania w
  kronikach audytu.

- **[Analizator adjunkcji](./adjunctions.md)** — rozpoznaje cztery
  kanoniczne adjunkcje w grafie projektu (`Inline ⊣ Extract`,
  `Specialise ⊣ Generalise`, `Decompose ⊣ Compose`,
  `Strengthen ⊣ Weaken`, oraz `CustomAdjunction`). Każda instancja
  zawiera manifest zachowania/zysku opisujący, które niezmienniki
  są zachowane podczas przejścia i jakie zobowiązania dochodzą.

## 9. Autoaplikacja — ATS-V typuje sam siebie {#9-self-application-ats-v-types-itself}

Zgodnie z dyscypliną *braku pojęć obcych* sam ATS-V jest cogiem
Verum: `core.architecture.types` deklaruje własną adnotację
`@arch_module(...)`. Definicje typów dla `Capability`, `Boundary`,
`Lifecycle`, `ModuleShape` itd. żyją w plikach `.vr`, które
waliduje ten sam moduł sprawdzania typów. Nie ma uprzywilejowanej
furtki awaryjnej. Jeśli system typów ATS-V odrzuci `Shape`, dotyczy
to również obiektów `Shape` należących do jego własnej implementacji.

To coś więcej niż estetyka. Autoaplikacja jest *testem* tego, że
prymitywy ATS-V są wystarczające. Prymityw, którego sam ATS-V
potrzebuje, lecz nie potrafi wyrazić na własnej powierzchni, z
konstrukcji nie należy do zbioru kanonicznego.

Formalne samozaświadczenie opisuje
[Autoaplikacja](./self-application.md).

## 10. Zawartość tej sekcji {#10-what-this-section-contains}

Ta kategoria rozgałęzia się z niniejszego przeglądu na następujące
obszerne dokumenty. Każdy z nich jest samowystarczalny — można
zacząć lekturę od dowolnego z nich i podążać wewnętrznymi
odsyłaczami do pozostałych.

```text
architecture-types/
├── index.md                         (ta strona)
│
├── primitives/
│   ├── overview.md                  · podsumowanie prymitywów
│   ├── capability.md                · pierwszoklasowa możliwość
│   ├── boundary.md                  · dyscyplina typowanego ruchu między cogami
│   ├── composition.md               · algebra kompozycji cogów
│   ├── lifecycle.md                 · 7-symbolowa taksonomia CVE
│   ├── foundation.md                · profil metateoretyczny
│   ├── tier.md                      · umiejscowienie wykonania
│   ├── stratum.md                   · stratum dopuszczalności logicznej
│   ├── shape.md                     · nośnik zbiorczy
│   ├── cve.md                       · deklaracje poświadczeń CVE
│   └── corpus.md                    · niezmienniki korpusu między cogami
│
├── cve/
│   ├── overview.md                  · uniwersalna rama poprawności
│   ├── three-axes.md                · wymiary C / V / E
│   ├── seven-configurations.md      · semantyka tabeli prawdy
│   ├── seven-symbols.md             · kanoniczna taksonomia glifów
│   ├── seven-layers.md              · stratyfikacja L0 .. L6
│   ├── articulation-hygiene.md      · dyscyplina autoaplikacji CVE-L6
│   └── architectural-revisions.md   · kronika rewizji L4
│
├── anti-patterns/
│   ├── overview.md                  · katalog 46 wzorców + AP-041 .. AP-046
│   ├── classical.md                 · AP-001 .. AP-010
│   ├── articulation.md              · AP-011 .. AP-026 + AP-033 .. AP-040
│   ├── coherence.md                 · pełny indeks wzorców AP-001 .. AP-046
│   └── mtac.md                      · AP-027 .. AP-032
│
├── orthogonality.md                 · Capability / Property / Context — trzy osie
├── mtac.md                          · modalno-temporalny rachunek architektoniczny
├── counterfactual.md                · silnik rozumowania kontrfaktycznego
├── adjunctions.md                   · kanoniczne adjunkcje architektoniczne
├── audit-protocol.md                · przepływ pracy audytu korpusu
├── dual-audience.md                 · powierzchnia programisty a powierzchnia audytora
├── self-application.md              · ATS-V oznaczony przez ATS-V
├── operationalisation.md            · pomocniki czysto-danowe i przypięcia poprawności
├── ats-v2-direction.md              · architektura inference-first i verum arch query
├── red-team.md                      · modelowanie zagrożeń — wektory ataku i domknięcia
└── cross-side-pin.md                · dyscyplina wyrównania jądro ↔ Verum
```

Biblioteka `core/architecture/` po stronie Verum zawiera jedenaście
plików podmodułów reeksportowanych przez `mod.vr`, które wystawiają
operacyjną warstwę ATS-V: `types.vr`, `capability_ontology.vr`,
`anti_patterns.vr`, `mtac.vr`, `counterfactual.vr`, `adjunction.vr`,
`yoneda.vr`, `composition.vr`, `corpus.vr`, `phase.vr` oraz
`parse.vr`. Każdy z nich dostarcza własne typy, funkcje pomocnicze
oraz mosty aksjomatyczne `@kernel_discharge(...)` do odpowiednika po
stronie jądra w `crates/verum_kernel/src/arch*.rs`. Zob.
[operacjonalizacja](./operationalisation.md) dla pełnego katalogu
oraz [przypięcie międzystronne](./cross-side-pin.md) dla gwarancji
wyrównania utrzymującej obie strony w ścisłej synchronizacji.

Czytelnik początkujący w typowaniu architektonicznym powinien
podążać ścieżką **[primitives/overview](./primitives/overview.md) →
[lifecycle](./primitives/lifecycle.md) →
[anti-patterns/overview](./anti-patterns/overview.md) →
[orthogonality](./orthogonality.md) → [audit-protocol](./audit-protocol.md)**.
Czytelnik wywodzący się z inżynierii weryfikacji może preferować
**[CVE/overview](./cve/overview.md) →
[primitives/foundation](./primitives/foundation.md) →
[mtac](./mtac.md) → [counterfactual](./counterfactual.md)**.

## 11. Gdzie ATS-V mieści się w szerszym obrazie Verum {#11-where-ats-v-fits-in-the-wider-verum-picture}

ATS-V jest jednym z trzech przecinających się wymiarów systemu
typów w Verum:

- **System typów wartości** — Hindley-Milner z typami uściślającymi,
  typami zależnymi, liniowością i polimorfizmem wierszowym.
  Udokumentowany w [Język → Typy](/pl/docs/language/types).
- **Drabina weryfikacji** — uporządkowane strategie semantyczne od
  `runtime` aż po `certified` i `synthesize` (z dziewięcioma
  uporządkowanymi poziomami `VerifyStrategy` w
  `core.architecture.types` i trzynastoma słowami kluczowymi
  gramatyki `@verify(...)`). Udokumentowana w
  [Weryfikacja](/pl/docs/category/verification).
- **Architektoniczny system typów** — to, co obejmuje *ta* kategoria.

Te trzy wymiary współdzielą ten sam kompilator, tę samą
infrastrukturę diagnostyczną i tę samą zaufaną granicę. Błąd w
mechanizmie weryfikacji nie może uczynić ATS-V niepoprawnym; błąd
w architektonicznym module sprawdzania nie może wstrzyknąć
fałszywych twierdzeń do korpusu dowodowego. Ortogonalność ma
charakter strukturalny, nie tylko stylistyczny.

Wizję wysokiego poziomu spajającą wszystkie trzy przedstawia
[Filozofia → Zasady](/pl/docs/foundations/principles).
