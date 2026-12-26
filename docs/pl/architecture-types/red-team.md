---
sidebar_position: 91
title: "Adwersarialne modelowanie zagrożeń — zamknięte wektory ataku"
description: "Dziesięć jawnych wektorów ataku na architektoniczny system typów ATS-V (5 na powierzchnię + 5 na pasmo CVE-AH), aksjomaty domknięcia, które je neutralizują, oraz dyscyplina adwersarialnego modelowania zagrożeń stojąca za katalogiem."
slug: "/pl/docs/architecture-types/red-team"
locale: "pl"
canonicalId: "architecture-types/red-team"
canonicalSha256: "38ef85c6c9fc530c"
---

# Adwersarialne modelowanie zagrożeń — zamknięte wektory ataku {#adversarial-threat-modelling-closed-attack-vectors}

System typów wyłapujący uczciwe pomyłki jest konieczny, ale niewystarczający.
Adwersarz piszący deklaracje `@arch_module(...)` będzie sondował granice:
które kontrole są rozstrzygalne na podstawie samej powierzchni, które zależą
od stanu jądra, a których po cichu brakuje. Ta strona dokumentuje dziesięć
kanonicznych wektorów ataku na ATS-V — pięć wymierzonych w powierzchnię
kanoniczną (AT-1..AT-5) oraz pięć wymierzonych w nośne pojęcia
[architektury CVE](./cve/overview.md) (AT-6..AT-10) — aksjomaty domknięcia,
które je neutralizują, oraz dyscyplinę modelowania zagrożeń stosowaną przy
wyliczaniu nowych wektorów.

## Wektor ataku AT-1 — Fałszowanie ontologii uprawnień {#attack-vector-at-1-capability-ontology-forgery}

**Konfiguracja.** Złośliwy cog deklaruje niezarejestrowane własne uprawnienie:

```verum
@arch_module(
    exposes: [
        Capability.Custom("admin"),
    ],
)
module evil.cog;
```

W `core.architecture.types` własne uprawnienia używają
`Capability.CustomCapability(Text)`, odzwierciedlonego po stronie jądra jako
`verum_kernel::arch::Capability::Custom { tag, schema }` z rekordem `CapabilitySchema`
(`description`, `transfers_privilege`, `subsumed_by`). W czasie parsowania
`@arch_module(...)` parsuje `Capability.Custom("admin")` (oraz dowolne
nierozpoznane wyrażenie uprawnienia) do `verum_kernel::arch::Capability::Custom` z
konserwatywnymi wartościami domyślnymi schematu (`transfers_privilege: false`).

**Dlaczego zadziałałby bez domknięcia.** Parser jądra wypełnia schemat
konserwatywnymi wartościami domyślnymi, gdy źródło podaje własny znacznik,
jednak nie waliduje `tag` względem rejestru. Ponieważ kontrole kompozycji
`B.requires ⊆ A.exposes` dopasowują własne uprawnienia po nazwie znacznika,
cog niższego rzędu wymagający tego samego niezarejestrowanego znacznika
`"admin"` skomponowałby się bez sprzeciwu, pozwalając dowolnym nazwom
własnych uprawnień ominąć przegląd ontologii.

**Domknięcie.** Aksjomat `kernel_arch_capability_ontology_check` w
`core.architecture.anti_patterns` (implementowany przez
`check_capability_ontology_v` w `verum_kernel::arch_anti_pattern`) wymaga,
aby każdy znacznik własnego uprawnienia występował w
`core.architecture.capability_ontology.ATS_V_CANONICAL_CAPABILITIES` (lub w
dostarczonym rejestrze rozszerzonym przez korpus). Niezarejestrowane
znaczniki pojawiają się jako `AP-001 CapabilityEscalation` (`ATS-V-AP-001`,
`Severity.Error`) podczas fazy ATS-V, niezależnie od `strict`.

## Wektor ataku AT-2 — Twierdzenie bez CVE {#attack-vector-at-2-theorem-without-cve}

**Konfiguracja.** Cog deklaruje:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    strict: false,            // soft mode
    // cve_closure_C, cve_closure_V_strategy, cve_closure_E omitted
)
module honest_looking.cog;
```

Status `[T]` Theorem komunikuje każdemu recenzentowi oraz każdemu cogowi
cytującemu ten moduł „w pełni udowodniony, nośny” (`AP-009` traktuje
`Theorem` jako najwyższą rangę, co oznacza, że cogi o niższej randze mogą
na nim bezpiecznie polegać).

**Dlaczego zadziałałby bez domknięcia.** Bazowa kontrola `AP-010
CveIncomplete` emituje twardy błąd tylko przy `strict: true`. W trybie
łagodnym brakujące osie CVE pozostałyby w przeciwnym razie ostrzeżeniami i
pozwoliłyby na przejście kompilacji. Recenzent przeoczający ostrzeżenia trybu
łagodnego widzi zielone budowanie ze stwierdzeniem `[T]`, którego trzy osie
CVE — świadek konstruktywny, strategia weryfikowalna oraz artefakt
wykonywalny — są nieobecne.

**Domknięcie.** Aksjomat `kernel_arch_theorem_cve_required` (implementowany
przez `check_theorem_cve_required_v`) podnosi `AP-010 CveIncomplete` do
`Severity.Error` dla każdej deklaracji `Lifecycle.Theorem(...)` pozbawionej
pełnej trójki domknięcia CVE (`closure_degree < 3`), niezależnie od flagi
`strict`. Ograniczenie semantyczne — `Theorem` implikuje pełne domknięcie
CVE+ — nadrzędnie nadpisuje przełącznik ścisłości.

## Wektor ataku AT-3 — Fałszowanie równoważności Yonedy {#attack-vector-at-3-yoneda-equivalence-forgery}

**Konfiguracja.** Cog przedkłada werdykt Yonedy twierdzący, że dwa kształty
są równoważne, na podstawie pojedynczej wyselekcjonowanej zgodności:

```verum
fn forged_verdict(auditor_view: ShapeObservation) -> YonedaVerdict {
    YonedaVerdict {
        schema_version: 1,
        agreements: [
            ObserverAgreement {
                observer: Observer.Auditor("compliance"),
                status: AgreementStatus.Agree,
                base_observation: auditor_view,
                alt_observation: auditor_view,
            },
        ],
        equivalent: true,
        disagreement_count: 0,
    }
}
```

Obserwator `Auditor` rzutuje pełny kształt, więc jego zgodność jest
strukturalnie silna — a jednak wyselekcjonowana lista z jednym obserwatorem
wciąż pomija niezależne kontrole ze strony pozostałych obserwatorów
(`EndUser`, `PeerCog`, `Stakeholder`, `Adversary`).

**Dlaczego zadziałałby bez domknięcia.** Rekord `YonedaVerdict` dopuszcza
dowolną listę wpisów `ObserverAgreement`. Pusta lista daje `equivalent: false`
(egzekwowane przez `yoneda_verdict_equivalent_predicate`), ale jednoelementowa
lista z `equivalent: true` jest strukturalnie poprawnie typowana.

**Domknięcie.** Aksjomat `kernel_arch_yoneda_canonical_roster_complete`
(implementowany przez `check_yoneda_canonical_roster_complete_v`) wymaga,
aby każdy deklarowany werdykt równoważności obejmował pełną kanoniczną
listę 5 obserwatorów (`end_user`, `peer_cog`, `stakeholder`, `auditor`,
`adversary`). Niekompletne listy pojawiają się jako
`AP-032 YonedaInequivalentRefactor` (`ATS-V-AP-032`, `Severity.Error`).
Współdziała to z `observer_full_canonical_roster()` w `core.architecture.mtac`.

## Wektor ataku AT-4 — Przekroczenie ścieżki kompozycji {#attack-vector-at-4-composition-path-traversal}

**Konfiguracja.** Cog deklaruje:

```verum
@arch_module(
    composes_with: ["./../some-cog"],
)
module sus.cog;
```

Pole `composes_with` ma typ `List<Text>` bez ograniczenia składni ścieżki
wewnątrz rekordu kształtu. Adwersarz podaje napisy w stylu przekraczania
ścieżki (path traversal), badając, czy rozwiązywanie nazw ucieka poza
zamierzoną hierarchię modułów.

**Dlaczego mógłby zadziałać bez domknięcia.** Sam ATS-V traktuje
`composes_with` jako nieprzezroczyste nazwy modułów i sprawdza kompozycję
względem rozwiązanych kształtów. Rozwiązywanie ścieżek odbywa się w
modułowym programie ładującym, poza granicą typów architektonicznych.

**Status domknięcia.** Poza zakresem właściwego ATS-V. Rozwiązywanie modułów
oraz utwardzanie przed przekroczeniem ścieżki znajdują się w programie
ładującym moduły (`verum_modules`). Faza ATS-V traktuje każdy wpis w
`composes_with` jako nazwę do wyszukania; ograniczenie wyszukiwań do grafu
modułów jest obowiązkiem programu ładującego. Udokumentowano tutaj dla
kompletności modelu zagrożeń.

## Wektor ataku AT-5 — Wstrzyknięcie w pole `consumes` {#attack-vector-at-5-consumes-field-injection}

**Konfiguracja.** Cog deklaruje:

```verum
@arch_module(
    consumes: ["'; DROP TABLE--", "very_legitimate"],
)
module exploit.cog;
```

Pole `consumes: List<Text>` przenosi wpisy zużycia zasobów. Dalsze
mechanizmy rozliczania gazu i odbiorcy audytu oczekują ustrukturyzowanych
wpisów `<resource>/<N> <unit>` zamiast dowolnych napisów.

**Dlaczego zadziałałby bez domknięcia.** Bez egzekwowania formatu dla
elementów `List<Text>` moduł `arch_parse` akceptuje dowolny literał napisowy
i przekazuje go dalej.

**Domknięcie.** Aksjomat `kernel_arch_consumes_format_check` (implementowany
przez `check_consumes_format_v`) wymaga, aby każdy wpis pasował do wzorca
`<resource_kind>/<positive_integer> <unit>`, gdzie `<positive_integer>` jest
ściśle dodatnią liczbą całkowitą dziesiętną bez zer wiodących, a `<unit>`
należy do zamkniętego zbioru `{bytes, ops, ms, ns}`. Naruszenia formatu
pojawiają się jako `AP-025 DeclarationDrift` (`ATS-V-AP-025`,
`Severity.Error`) w fazie ATS-V, zanim jakikolwiek dalszy odbiorca
przetworzy wartość.

## Wektor ataku AT-6 — Pranie wycofanych cytowań {#attack-vector-at-6-retracted-citation-laundering}

**Konfiguracja.** Złośliwy cog cytuje wycofany kod biblioteczny `[✗] Retracted`:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    composes_with: ["legacy.crypto.des_v1"],  // declared Retracted
)
module evil.payment;
```

Według CVE cog cytujący ma status `[T]` Theorem, podczas gdy cytowany cog
ma status `[✗]` Retracted z zapisanym powodem wycofania.

**Dlaczego zadziałałby bez domknięcia.** `AP-009 LifecycleRegression`
wyzwala się ogólnie przy regresji rangi (`[✗]` ma rangę 0), co mogłoby
skusić autora do uciszenia różnicy rang poprzez obniżenie rangi coga
cytującego do niższego poziomu cyklu życia, takiego jak `[H]`, zamiast
usunięcia zależności od wycofanego modułu.

**Domknięcie.** [`AP-033 RetractedCitationUse`](./anti-patterns/articulation.md#ap-033)
(realizacja w jądrze `kernel_arch_retracted_citation_check`, implementowana
przez `check_retracted_citation_use`) sprawdza `cited_lifecycles` i odrzuca
z dotkliwością `Severity.Error`, ilekroć jakikolwiek niewycofany cog cytuje
cog `Lifecycle.Retracted(...)` — niezależnie od własnej rangi coga
cytującego. Diagnostyka nazywa cytowany wycofany cog i nakazuje usunięcie
lub migrację do jego zadeklarowanego zamiennika (jedynie inny cog
`Lifecycle.Retracted(...)` może wskazywać na wycofany wpis kroniki).

## Wektor ataku AT-7 — Hipoteza jako cichy naruszyciel CVE {#attack-vector-at-7-hypothesis-as-silent-cve-violator}

**Konfiguracja.** Cog badawczy deklaruje `[H]` bez planu dojrzewania:

```verum
@arch_module(
    lifecycle: Lifecycle.Hypothesis(ConfidenceLevel.High),
    // no @plan(...) attribute
)
module my_app.experimental.zk_proof;

public fn prove(witness: List<Byte>) -> List<Byte> {
    witness
}
```

Cog niższego rzędu cytuje `my_app.experimental.zk_proof`. `AP-009
LifecycleRegression` odrzuca cytowanie `[H]` przez `[T]`, jednak autor może
propagować `[H]` przez moduły niższego rzędu, nigdy nie dostarczając
ścieżki dojrzewania w stronę weryfikowalnego artefaktu.

**Dlaczego zadziałałby bez domknięcia.** Zgodnie z
[taksonomią siedmiu symboli CVE](./cve/seven-symbols.md#3-5-h-hypothesis-speculative-with-a-plan)
`[H]` Hypothesis niesie **zobowiązanie strukturalne** do wyartykułowanej
ścieżki dojrzewania. Bez `@plan(...)` cog jest operacyjnie interpretacją
`[I]` Interpretation (naruszycielem CVE), prezentując się składniowo jako `[H]`.

**Domknięcie.** [`AP-034 HypothesisWithoutMaturationPlan`](./anti-patterns/articulation.md#ap-034)
(realizacja w jądrze `kernel_arch_hypothesis_plan_check`, implementowana
przez `check_hypothesis_without_maturation_plan`) sprawdza każdy cog
`Lifecycle.Hypothesis(...)` względem `DiagnosticContext.has_plan_attribute`,
emitując `Severity.Error` przy `strict: true` oraz `Severity.Warning` przy
`strict: false`, wymagając albo jawnego atrybutu `@plan(...)`, albo jawnej
degradacji do `Lifecycle.Interpretation("...")`.

## Wektor ataku AT-8 — Nieskończone dopracowywanie audytu {#attack-vector-at-8-audit-infinite-polish}

**Konfiguracja.** Cog deklaruje `strict: true`, aby wywołać bramkę audytu
trybu ścisłego bez zadeklarowania `Purpose`:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    strict: true,
    cve_closure_C: "scratch_witness",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "scratch_main",
    // declarations omitted (Maybe.None)
)
module my_app.scratch;
```

Bez zadeklarowanego kryterium zakończenia kolejne przebiegi audytu nie
mają ograniczonego celu określającego, kiedy cog jest gotowy do zamknięcia.

**Dlaczego zadziałałby bez domknięcia.** Zgodnie z
[dyscypliną zakończenia audytu CVE](./cve/overview.md#purpose-disclosure)
zoperacjonalizowaną w [protokole audytu §0](./audit-protocol.md#purpose-termination),
audyt bez zadeklarowanego `Purpose` nie ma kryterium zatrzymania i wyradza
się w otwartą bez końca krytykę.

**Domknięcie.** [`AP-037 BoundlessAudit`](./anti-patterns/articulation.md#ap-037)
(realizacja w jądrze `kernel_arch_boundless_audit_check`, implementowana
przez `check_boundless_audit`) wyzwala się z dotkliwością `Severity.Error`
w trybie ścisłym przeciwko każdemu `ModuleShape` (jądrowemu `Shape`),
którego `declarations` lub `declarations.purpose` ma wartość `Maybe.None`.
Naprawa wymaga zadeklarowania `Purpose { role, k_min, v_min, e_min }`, aby
audyt zakończył się po spełnieniu skonfigurowanych progów K/V/E.

## Wektor ataku AT-9 — Przebranie uniwersalnego substratu {#attack-vector-at-9-universal-substrate-disguise}

**Konfiguracja.** Cog rości sobie status prawa architektonicznego w trybie
ścisłym bez ujawnienia, w ramach jakiego substratu poznawczego działa:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    foundation: Foundation.ZfcTwoInacc,
    strict: true,
    cve_closure_C: "law_witness",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "law_main",
    // declarations.substrate omitted
)
module my_app.universal_law;
```

Bez jawnego ujawnienia substratu ścisłe stwierdzenie `[T]` prezentuje się
jako uniwersalnie stosowalne w dziedzinach, w których analityczno-dekompozycyjny
tryb CVE nie ma natywnie zastosowania.

**Dlaczego zadziałałby bez domknięcia.** Zgodnie z
[ujawnieniem substratu poznawczego CVE](./cve/overview.md#substrate-disclosure)
pominięcie `substrate` ukrywa tryb operacyjny, w którym stwierdzenie jest
oceniane, umożliwiając błędne stosowanie między rejestrami.

**Domknięcie.** [`AP-038 ImplicitSubstrate`](./anti-patterns/articulation.md#ap-038)
(realizacja w jądrze `kernel_arch_implicit_substrate_check`, implementowana
przez `check_implicit_substrate`) wyzwala się z dotkliwością
`Severity.Error` na każdym cogu `Lifecycle.Theorem(...)` w trybie ścisłym,
którego `declarations.substrate` wynosi `Maybe.None`. Zadeklarowanie
`CognitiveSubstrate` jawnie ogranicza stwierdzenie do jego wskazanego trybu
operacyjnego.

## Wektor ataku AT-10 — Nadmierne rozszerzenie zakotwiczenia {#attack-vector-at-10-anchoring-overextension}

**Konfiguracja.** Cog formalizuje dziedzinę spoza CHL (taką jak procedura
zarządzania instytucjonalnego) jako `[T]` Theorem w ramach własnego,
nie-CHL-owego fundamentu bez zadeklarowania jego równoległego
`FormalAnchoring`:

```verum
fn institutional_shape() -> ModuleShape {
    let mut s = shape_default_for_unannotated();
    s.lifecycle = Lifecycle.Theorem("v1.0");
    s.foundation = Foundation.CustomFoundation("institutional_design", "governance-rfc");
    s.declarations = Maybe.None;    // no FormalAnchoring declared
    s
}
```

Sześć wbudowanych fundamentów CHL (`ZfcTwoInacc`, `Cic`, `Mltt`, `Hott`,
`Cubical`, `Eff`) zamieszkuje zakotwiczenie Curry'ego–Howarda–Lawvere'a
(logika ↔ typy ↔ kategorie). Dziedziny zakotwiczone poza CHL — takie jak
`InstitutionalDesign`, `ControlTheory`, `AutomataTheory` czy
`DistributedProtocols` — mają odmienne granice zakotwiczenia formalnego.

**Dlaczego zadziałałby bez domknięcia.** Zgodnie z
[granicą zakotwiczenia formalnego CVE](./cve/overview.md#anchoring-disclosure)
metodologiczne CVE stosuje się przed ustanowieniem formalnego zakotwiczenia
w dziedzinie, a zakotwiczone formalne CVE — po nim. Bez jawnego
`FormalAnchoring` własny artefakt `[T]` spoza CHL po cichu rościłby sobie
semantykę zakotwiczonego formalnego CVE bez wskazania swojej tradycji
zakotwiczenia.

**Domknięcie.** [`AP-039 AnchoringOverextension`](./anti-patterns/articulation.md#ap-039)
(realizacja w jądrze `kernel_arch_anchoring_overextension_check`,
implementowana przez `check_anchoring_overextension`) wyzwala się na
dowolnym kształcie `Lifecycle.Theorem(...)`, którego fundament leży poza
sześcioma wbudowanymi wariantami CHL (`ZfcTwoInacc`, `Cic`, `Mltt`, `Hott`,
`Cubical`, `Eff`) — to jest `Foundation.CustomFoundation(...)` — gdy
`declarations.anchoring` ma wartość `Maybe.None` (`Severity.Error` przy
`strict: true`, `Severity.Warning` przy `strict: false`). Warto zauważyć, że
`verum_kernel::arch_parse::parse_foundation` parsuje obecnie wyłącznie sześć wbudowanych
wariantów CHL w `@arch_module(...)`; `AP-039` egzekwuje tę granicę, ilekroć
kształt `verum_kernel::arch::Foundation::Custom` trafia do jądrowej kontroli antywzorców.

## Jak dodawane są nowe wektory {#how-new-vectors-get-added}

Kanoniczny katalog w `core.architecture.anti_patterns` obejmuje 46
antywzorców (`AP-001..AP-046`), w tym domknięcie samoodniesienia
(`AP-040 SelfReferenceWithoutOperator`) oraz pasmo uczciwości dowodów
(`AP-041..AP-046`). Nowy wektor zagrożenia trafia do katalogu, gdy:

1. Recenzent lub badacz wykaże ścieżkę fałszerstwa, obejścia lub eskalacji,
   której bieżące kontrole nie obejmują.
2. Test regresyjny wykaże błąd na niezałatanej kompilacji.
3. Do `core.architecture.anti_patterns` zostanie dodany aksjomat domknięcia
   o stabilnej nazwie (`kernel_arch_*_check`) i oznaczony odsyłaczem
   pod kodem wektora (`AT-N`).
4. Jądro zaimplementuje kontrolę w `verum_kernel::arch_anti_pattern` oraz
   zarejestruje mostek dyspozycji mechanizmu wbudowanego (intrinsic).
5. Test przypięcia obu stron (`crates/verum_kernel/tests/k_arch_v_alignment.rs`)
   zostanie rozszerzony o nowy aksjomat i kod antywzorca.

## Odsyłacze {#cross-reference}

- [Przegląd katalogu antywzorców](./anti-patterns/overview.md)
- [Powierzchnia operacjonalizacji](./operationalisation.md)
- [Ontologia uprawnień](./primitives/capability.md)
