---
sidebar_position: 10
title: "Corpus — prymitywy międzycogowe"
description: "Strona korpusowa ATS-V: warianty CorpusInvariant, deklaracje @arch_corpus, przechodni przeszukiwacz sąsiadów (AP-019 / AP-024) oraz mosty między fundamentami. Prymityw architektoniczny żyjący o jeden poziom wyżej niż Shape pojedynczego coga."
slug: "/pl/docs/architecture-types/primitives/corpus"
locale: "pl"
canonicalId: "architecture-types/primitives/corpus"
canonicalSha256: "9cfd290d8d8a4f87"
---

# Corpus — prymitywy międzycogowe {#corpus-cross-cog-primitives}

Osiem prymitywów poziomu coga ([Capability](./capability.md),
[Boundary](./boundary.md), [Composition](./composition.md),
[Lifecycle](./lifecycle.md), [Foundation](./foundation.md),
[Tier](./tier.md), [Stratum](./stratum.md), [Shape](./shape.md))
opisuje intencję architektoniczną *pojedynczego coga*. Niektóre defekty
architektoniczne nie dotyczą pojedynczego coga: ujawniają się dopiero wtedy, gdy dwa lub więcej cogów
komponuje się ze sobą. **Prymitywy korpusu** stanowią mechanizm dla tych
sprawdzeń międzycogowych.

Niniejsza strona zamyka katalog prymitywów. Podczas gdy prymitywy poziomu
coga odpowiadają na pytanie „jak wygląda *ten* cog?”, prymitywy
korpusu odpowiadają na pytanie „jak *cały graf cogów* wygląda
razem?”

## 1. Dlaczego osobny prymityw {#1-why-a-separate-primitive}

Sprawdzenia `@arch_module(...)` na poziomie coga uruchamiają się podczas kompilacji
danego coga — kontrolują dyscyplinę uprawnień, integralność cyklu życia oraz
katalog 46 wzorców (`AP-001`..`AP-046`) defektów architektonicznych. Jednak
pojedynczy cog nie jest w stanie sam wiedzieć takich rzeczy, jak:

- Czy jego łańcuch `composes_with` tworzy wieloetapowy cykl.
- Czy deklarowany przez niego fundament jest *spójny* z każdym
  cogiem, do którego dociera przechodnio.
- Czy uprawnienia, których `requires` wymaga, są *udostępniane* (`exposes`) przez jakiś
  cog w innej części korpusu (lub zarejestrowane jako zewnętrzne).
- Czy jakiś cog odległy o dwa lub więcej kroków nie cofa cyklu życia poniżej
  rangi deklarowanej przez ten cog.

Każda z tych cech jest własnością emergentną całego grafu kompozycji.
ATS-V modeluje je za pomocą schematu atrybutu `@arch_corpus(...)` oraz
`verum_kernel::arch_corpus::verify_corpus` (ćwiczonych przez testy jądra
oraz `verum audit --arch-discharges` przez `arch_probe`), obok
przechodzącego cały korpus narzędzia CLI `verum audit --arch-corpus`. (Obecnie
`parse_arch_corpus` nie ma jeszcze wywołań w kompilatorze ani CLI, a
`verum audit --arch-corpus` uruchamia silnik antywzorców per cog na
opatrzonych adnotacją modułach zamiast wywoływać `verify_corpus` bezpośrednio.) Powierzchnia
po stronie Verum znajduje się w
[`core.architecture.corpus`](https://github.com/verum-lang/verum/blob/main/core/architecture/corpus.vr);
implementacja po stronie jądra znajduje się w
[`crates/verum_kernel/src/arch_corpus.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/arch_corpus.rs).

## 2. Cztery kanoniczne niezmienniki korpusu {#2-the-four-canonical-corpus-invariants}

```verum
public type CorpusInvariant is
    | NoCircularDependencies
    | FoundationConsistency
    | NoLAbsClaim
    | CapabilityClosure;
```

Rozmiar zestawu jest przypięty na dokładnie **4** (egzekwowany przez
`corpus_invariant_roster_size_invariant()` po stronie Verum oraz
`architectural_pin_4_invariants_in_canonical_list` w jądrze; zobacz
[testy zgodności krzyżowej](../cross-side-pin.md)).

### 2.1 `NoCircularDependencies` {#2-1-nocirculardependencies}

Przechodnie domknięcie krawędzi `composes_with` jest skierowanym grafem acyklicznym (DAG). Jest
to cecha całego korpusu, a nie pojedynczego coga, ponieważ wykrywanie cykli
wymaga pełnego grafu: lokalna deklaracja coga `A`, że
komponuje się z `B`, nie niesie informacji o tym, czy `B` (lub przechodnie
domknięcie `B`) dociera do `A`.

Jądro uruchamia wykrywanie cykli w głąb (`check_no_circular_dependencies`)
na grafie `composes_with`, zaczynając od każdego coga, i zgłasza
`CorpusViolation` wymieniające każdy cog uczestniczący w cyklu w
`affected_cogs` (obejmując zarówno bezpośrednie pętle własne, jak i wieloetapowe pierścienie).

**Uwaga**: defekt na poziomie coga [`AP-003 DependencyCycle`](../anti-patterns/classical.md#ap-003)
sprawdza udział w cyklu dla pojedynczego coga względem dostarczonego
`composes_graph`; `NoCircularDependencies` agreguje wszystkie cykliczne cogi
w całym korpusie w jeden raport na poziomie korpusu.

### 2.2 `FoundationConsistency` {#2-2-foundationconsistency}

Każda para cogów `(A, B)` w korpusie musi zamieszkiwać zgodne
fundamenty:

- Jeśli `A.foundation == B.foundation`, para jest trywialnie spójna.
- Jeśli `A.foundation` jest bezpośrednio podporządkowane przez `B.foundation` (lub odwrotnie)
  na mocy kanonicznych inkluzji `Mltt → Cic` oraz
  `Hott → Cubical`, para jest spójna bez mostu.
- W przeciwnym razie `check_foundation_consistency` zgłasza `CorpusViolation`
  (sprawdza równość i bezpośrednie podporządkowanie w kształtach korpusu
  bez uwzględniania `foundation_bridges` ani znaczników `@framework(...)`;
  jawne mosty dokumentują granicę na potrzeby audytów prowadzonych przez ludzi
  oraz audytów aksjomatów ram).

Bez mostu uściślenia poprawne w fundamencie `A` mogą ewaluować się
niezgodnie w fundamencie `B`. Bezpośrednie niezgodności między równorzędnymi cogami wyzwalają
[`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005);
łańcuchy wieloetapowe wyzwalają
[`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019)
poprzez przechodniego przeszukiwacza sąsiadów (§5).

### 2.3 `NoLAbsClaim` {#2-3-nolabsclaim}

Żaden cog w korpusie nie może deklarować `stratum: MsfsStratum.LAbs`. `LAbs` to
pusta granica absolutna wykluczona przez AFN-T α (twierdzenie MSFS 5.1) —
nigdy niedopuszczalna do zadeklarowania przez produktywny cog. Defekt na poziomie coga
[`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
wychwytuje deklarację lokalną; `NoLAbsClaim` jest jego siatką bezpieczeństwa
na bramce korpusowej dla każdego coga w rejestrze.

### 2.4 `CapabilityClosure` {#2-4-capabilityclosure}

Dla każdego coga `A` w korpusie każdy wpis w `A.requires`
musi spełniać co najmniej jeden z poniższych warunków:

- Jakiś cog `B` w korpusie udostępnia pasujące uprawnienie
  (`B.exposes` je zawiera).
- Uprawnienie jest uprawnieniem własnym, którego tag pojawia się w
  bazowej kanonicznej ontologii uprawnień
  [`core.architecture.capability_ontology`](https://github.com/verum-lang/verum/blob/main/core/architecture/capability_ontology.vr)
  (`ATS_V_CANONICAL_CAPABILITIES`, 7 bazowych wpisów: `logger`,
  `metrics`, `tracing`, `config_read`, `config_admin`,
  `supervisor_spawn`, `kernel_intrinsic`, z których `config_admin` oraz
  `kernel_intrinsic` ustawiają `transfers_privilege: true`).

Bez domknięcia korpus ma *niespełnione wymagania* — cog żąda
uprawnienia, którego ani żaden równorzędny cog nie udostępnia, ani bazowa ontologia
nie rejestruje jako zewnętrznego.

## 3. Ustrukturyzowane typy diagnostyczne {#3-the-structured-diagnostic-types}

```verum
public type CorpusViolation is {
    kind:           CorpusInvariant,
    summary:        Text,
    human_message:  Text,
    affected_cogs:  List<Text>,
};

public type CorpusReport is {
    total_cogs: Int,
    violations: List<CorpusViolation>,
};
```

Po stronie jądra w Rust (`verum_kernel::arch_corpus::CorpusViolation`)
pierwsze pole nazywa się `invariant: CorpusInvariant`. `CorpusReport` jest
wynikiem zbiorczym. Pusta lista `violations` oznacza, że korpus
przeszedł wszystkie cztery niezmienniki:

```verum
public fn corpus_report_is_load_bearing(r: CorpusReport) -> Bool {
    r.violations.len() == 0
}
```

Towarzyszące funkcje pomocnicze operujące na czystych danych w `core.architecture.corpus` obejmują
`corpus_invariant_tag`, `corpus_invariant_name`,
`corpus_invariant_full_list`, `corpus_invariant_roster_size_invariant`
oraz `corpus_report_empty`. W interfejsie CLI polecenie `verum audit --arch-corpus` uruchamia
analizę międzycogową całego korpusu i kończy się niezerowym kodem wyjścia w razie wykrycia
naruszeń.

## 4. Adnotacja — `@arch_corpus(...)` {#4-the-annotation-archcorpus}

Podczas gdy `@arch_module(...)` opatruje adnotacją pojedynczy cog, `@arch_corpus(...)`
jest schematem atrybutu na poziomie korzenia dla wielocogowego pliku binarnego lub biblioteki.
Parser jądra (`verum_kernel::arch_parse::parse_arch_corpus` —
obecnie ćwiczony przez testy jednostkowe jądra i jeszcze niepodpięty do
sterownika kompilatora ani CLI) parsuje dwa opcjonalne nazwane pola do
`verum_kernel::arch::ArchCorpusAttr`:

- **`invariants`** — `List<CorpusInvariant>` wybierająca, które niezmienniki
  mają być sprawdzane (pominięcie pola lub przekazanie `[]` domyślnie wybiera wszystkie cztery
  bazowe niezmienniki).
- **`foundation_bridges`** — lista dwuelementowych krotek `(peer_cog,
  framework_corpus_label)` autoryzujących kompozycję między fundamentami
  dla wskazanego równorzędnego coga.

```verum
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
    foundation_bridges: [
        ("my_app.external_oidc", "zfc_to_cic_bridge"),
    ],
)
module my_app.root;
```

Przekazanie nierozpoznanych nazw pól do `@arch_corpus(...)` powoduje
błąd `ArchParseError.UnknownField`. Gdy `invariants` zostanie pominięte, domyślnie
obowiązuje pełny kanoniczny zestaw 4 niezmienników.

## 5. Przechodni przeszukiwacz sąsiadów (AP-019 / AP-024) {#5-transitive-peer-walker-ap-019-ap-024}

Dwa antywzorce w katalogu 46 wzorców wykonują **wieloetapową** analizę
korpusu — uruchamiają się, gdy łańcuch `composes_with` o długości `≥ 2`
dociera do coga naruszającego predykat, uzupełniając sprawdzenia jednoetapowe
`AP-005` i `AP-009`:

| Antywzorzec | Predykat (głębokość ≥ 2) | Mechanizm rozwiązujący |
|---|---|---|
| AP-019 `FoundationDowngrade` | `start.foundation ≠ peer.foundation` i żaden bezpośrednio nie podporządkowuje drugiego | `resolve_transitive_foundation_downgrades` |
| AP-024 `TransitiveLifecycleRegression` | `peer.lifecycle.rank() < start.lifecycle.rank()` wzdłuż łańcucha | `resolve_transitive_lifecycle_regressions` |

Współdzielony prymityw teorii grafów znajduje się w
[`crates/verum_kernel/src/arch_transitive.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/arch_transitive.rs)
jako przeszukiwacz w głąb udostępniający `for_each_transitive_peer`:

| Parametr | Rola |
|----------|------|
| `start`    | Nazwa coga początkowego (`&str`). |
| `registry` | Rejestr kształtów cogów (`&BTreeMap<String, Shape>`), indeksowany po nazwie. |
| `visit`    | Wywołanie zwrotne wywoływane raz dla każdego osiągalnego równorzędnego coga, zwracające `ControlFlow<()>`. |

Przeszukiwacz emituje `PeerVisit { path, shape }` dla każdego osiągalnego coga na
głębokości `≥ 1` (sam `start` nie jest emitowany), przy czym `path` zapisuje
łańcuch od `start` do odwiedzonego coga włącznie. Mechanizmy rozwiązujące dla poszczególnych AP filtrują
po warunku `visit.depth() >= 2` (równoważnym `path.len() >= 3`, ponieważ głębokość 1
jest już objęta przez `AP-005` i `AP-009`).

### 5.1 Dlaczego wspólny przeszukiwacz {#5-1-why-a-shared-walker}

Skonsolidowanie przechodzenia DFS, deduplikacji cykli oraz ograniczania głębokości
w jednym module jądra zapobiega rozbieżnościom między sprawdzeniami wieloetapowymi:

- **Spójna semantyka cykli** — każdy mechanizm sprawdzania przechodniego współdzieli tę
  samą deduplikację za pomocą zbioru odwiedzonych wierzchołków.
- **Wspólne ograniczenie głębokości** — jedna stała `MAX_TRANSITIVE_DEPTH` ogranicza
  wszystkie przejścia przechodnie.
- **Jeden punkt ponownego użycia** — dodatkowe sprawdzenia wieloetapowe (takie jak
  wieloetapowa analiza `AP-022 CapabilityLaundering`) opierają się na
  `for_each_transitive_peer`, zamiast powielać logikę DFS.

### 5.2 Zapobieganie cyklom {#5-2-cycle-prevention}

Grafy `composes_with` powinny być acykliczne (`AP-003` oraz
`NoCircularDependencies` wymuszają acykliczność). Przeszukiwacz mimo to zabezpiecza
się przed cyklami, gdy `AP-003` jeszcze nie zadziałał lub rejestr jest
wypełniony częściowo: nazwa każdego odwiedzonego coga jest zapisywana w
`BTreeSet<String>`, a ponowna wizyta dowolnego widzianego już coga przerywa dalsze schodzenie.

### 5.3 Ograniczenie głębokości {#5-3-depth-bound}

`MAX_TRANSITIVE_DEPTH = 32` ogranicza głębokość rekurencji na grafach
adwersarialnych lub zdegenerowanych. Gdy `path.len() >= MAX_TRANSITIVE_DEPTH`, przeszukiwacz
przestaje schodzić głębiej w tej gałęzi i kontynuuje pozostałe
przejście bez emitowania głębszych odwiedzin.

## 6. Mosty między fundamentami — `@framework(...)` {#6-cross-foundation-bridges-framework}

Gdy korpus miesza fundamenty, które nie pozostają w kanonicznej
relacji podporządkowania (na przykład `Foundation.ZfcTwoInacc` oraz
`Foundation.Cic`), cytowanie mostu zapisuje się przy deklaracji
mostującej za pomocą `@framework(bridge_corpus, "...")`, natomiast przejścia między
poziomami wykonania używają dedykowanego atrybutu `@bridge_tier(from: ..., to: ...)`:

```verum
@framework(bridge_corpus, "ZfcTwoInacc → Cic via Curry-Howard interpretation")
public axiom bridge_zfc_to_cic() -> Bool;

@framework(ats_v, "ATS-V kernel discharge citation for corpus verification")
@kernel_discharge("kernel_arch_corpus_verify")
public axiom kernel_arch_corpus_verify() -> Bool;

@bridge_tier(from: Tier.Aot, to: Tier.Interp)
public fn inspect_in_interpreter() -> ();
```

| Atrybut / odmiana | Wyładowuje / oznacza | Uwagi |
|---|---|---|
| `@framework(bridge_corpus, "...")` | Cytowanie mostu fundamentów | Wyliczane przez `verum audit --framework-axioms`; wskazuje cytowany funktor interpretacji bez ponownego dowodzenia go w jądrze (nie tłumi `AP-005` / `FoundationConsistency`) |
| `@arch_corpus(foundation_bridges: [...])` | Lista mostów `(peer_cog, corpus_label)` na poziomie korpusu | Parsowane przez `verum_kernel::arch_parse::parse_arch_corpus` (testowane jednostkowo w jądrze; niepodpięte jeszcze do sprawdzeń kompilatora/CLI) |
| `@bridge_tier(from: Tier.X, to: Tier.Y)` | Adnotacja wywołania międzypoziomowego | Parsowane przez `verum_kernel::arch_parse::parse_bridge_tier` (niekonsultowane jeszcze przez `check_tier_mixing`) |
| `@framework(ats_v, "...")` | Cytowanie wyładowania jądrowego ATS-V | Dokumentuje kontrakt wyładowania po stronie jądra |

Znaczniki `@framework(...)` przejrzyście rejestrują zaufaną granicę, aby
audytorzy (lub zewnętrzne artefakty dowodowe w
[`verification/external/`](https://github.com/verum-lang/verum/blob/main/verification/external/))
mogli przejrzeć każde zobowiązanie międzyfundamentowe za pomocą
`verum audit --framework-axioms` oraz `verum audit --foundation-profiles`.

## 7. Dyscyplina na poziomie coga domykająca korpus {#7-per-cog-discipline-that-closes-the-corpus}

Kilka adnotacji ATS-V na poziomie coga ma znaczenie konstrukcyjnie nośne dla sprawdzeń
korpusu, mimo że deklarują fakty dotyczące pojedynczego coga:

| Deklaracja na poziomie coga | Domknięcie korpusu, które z niej korzysta |
|---|---|
| `composes_with: [...]` | Krawędź grafu `NoCircularDependencies` + przechodni przeszukiwacz sąsiadów |
| `foundation: F` | Sprawdzenie parami `FoundationConsistency` + `AP-019` |
| `stratum: S` | Filtr `NoLAbsClaim` (odrzuca `LAbs`) |
| `requires: [...]` / `exposes: [...]` | Parowanie producent/konsument w `CapabilityClosure` |
| `lifecycle: L` | Analiza łańcucha przechodniej regresji cyklu życia `AP-024` |

Na tym polega dźwignia ATS-V: każde twierdzenie na poziomie coga zasila bezpośrednio
niezmienniki na poziomie korpusu. Poszczególne cogi deklarują jedynie swój lokalny
`ModuleShape`; mechanizm sprawdzający korpus wyprowadza własności międzycogowe z
rejestru.

## 8. Kompozycja z @arch_module {#8-composition-with-archmodule}

Każdy cog w wielocogowym korpusie deklaruje swoją intencję dla pojedynczego coga przez
`@arch_module(...)`; korzeń korpusu deklaruje dyscyplinę międzycogową przez
`@arch_corpus(...)`. Oba składają się *przez agregację*:

```verum
// poziom coga (posiada go każdy cog w korpusie)
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LCls,
    lifecycle:  Lifecycle.Definition,
    exposes:    [Capability.Read(ResourceTag.Database("postgres"))],
    requires:   [],
)
module my_app.persistence.users;

// korzeń korpusu (jeden na plik binarny / bibliotekę)
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
)
module my_app.root;
```

Podczas kompilacji faza ATS-V uruchamia
`verum_kernel::arch_phase::run_arch_phase_one_with(...)` dla każdego modułu,
tworząc komunikaty diagnostyczne `AntiPatternViolation` opatrzone stabilnymi
kodami `ATS-V-AP-NNN`. Na poziomie korpusu jądra
`verum_kernel::arch_corpus::verify_corpus(...)` (ćwiczone przez
`arch_probe` pod `verum audit --arch-discharges` oraz testy jednostkowe
jądra) ewaluuje wszystkie cztery sprawdzenia `CorpusInvariant` względem
rejestru kształtów i emituje ustrukturyzowane rekordy `CorpusViolation`
z tagiem niezmiennika (`"no_circular_dependencies"`, `"foundation_consistency"`,
`"no_l_abs_claim"` lub `"capability_closure"`).

## 9. Integracja z pakietem audytowym {#9-audit-bundle-integration}

Zarówno sprawdzenia na poziomie pojedynczego coga, jak i sprawdzenia międzycogowe są dostępne poprzez `verum audit`:

- **`verum audit --arch-corpus`** przechodzi każdy opatrzony adnotacją plik `.vr`,
  agreguje rozwiązane krawędzie `mount` do `composes_graph`, uruchamia mechanizm
  sprawdzający antywzorce z zamontowanymi cogami równorzędnymi, ich poziomami wykonania / fundamentami / cyklami życia
  oraz przechodnim rozwiązywaniem równorzędnych cogów (nie wywołuje `verify_corpus` ani
  nie wypełnia niepodpiętych pól z przejścia ciała), a następnie zapisuje
  `target/audit-reports/arch-corpus.json`.
- **`verum audit --arch-discharges`** wywołuje 20 intrynsyków wyładowań jądrowych ATS-V
  (w tym `kernel_arch_corpus_verify`, który uruchamia `verify_corpus` przez
  `arch_probe`) i zapisuje `target/audit-reports/arch-discharges.json`.
- **`verum audit --bundle`** uruchamia zestaw bramek audytowych i zapisuje
  diagnostykę powiązaną z uruchomieniem w `target/audit-reports/bundle.json`.

Czysty raport `CorpusReport` (`corpus_report_is_load_bearing(r) == true`) oraz
zero naruszeń w `verum audit --arch-corpus` ustanawiają sprawdzone
międzycogowe własności architektoniczne.

## 10. Samozastosowanie — korpus typuje sam siebie {#10-self-application-the-corpus-types-itself}

Sam cog `core.architecture.corpus` deklaruje
`@arch_module(foundation: Foundation.ZfcTwoInacc, stratum:
MsfsStratum.LFnd, lifecycle: Lifecycle.Definition)`. Korpus, który
zawiera mechanizm sprawdzający korpus, jest sprawdzany przez ten właśnie mechanizm. Na tym polega
dyscyplina [samozastosowania](../self-application.md): ATS-V typuje
swoją własną implementację tą samą maszynerią, którą udostępnia kodowi użytkownika. Cztery
kanoniczne niezmienniki odnoszą się do `core.architecture.corpus` w takim samym stopniu, jak
do dowolnego coga użytkownika:

- **`NoCircularDependencies`** — `core.architecture.corpus` nie
  komponuje się z niczym, co przechodnio reimportuje go z powrotem.
- **`FoundationConsistency`** — każdy przechodni równorzędny cog
  `core.architecture.corpus` używa `ZfcTwoInacc`.
- **`NoLAbsClaim`** — `core.architecture.corpus` deklaruje `LFnd`, a nie
  `LAbs`.
- **`CapabilityClosure`** — `core.architecture.corpus` nie wymaga żadnego
  niewytworzonego uprawnienia.

## 11. Odsyłacze {#11-cross-reference}

- [Przegląd katalogu antywzorców](../anti-patterns/overview.md)
- [Prymityw Capability — ontologia AT-1](./capability.md)
- [Testy zgodności krzyżowej](../cross-side-pin.md)
- [Powierzchnia operacjonalizacji](../operationalisation.md)
- [Samozastosowanie](../self-application.md)
- [Modelowanie zagrożeń adwersarialnych](../red-team.md)
