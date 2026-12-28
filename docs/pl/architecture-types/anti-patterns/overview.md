---
sidebar_position: 1
title: "Katalog antywzorców — przegląd"
description: "Czterdzieści sześć kanonicznych defektów architektonicznych wykrywanych przez ATS-V w pięciu pasmach: rdzeń, ontologia, MTAC, higiena artykulacji CVE oraz uczciwość dowodowa."
slug: "/pl/docs/architecture-types/anti-patterns"
locale: "pl"
canonicalId: "architecture-types/anti-patterns/overview"
canonicalSha256: "99c69018e900d95e"
---

# Katalog antywzorców — przegląd {#anti-pattern-catalog-overview}

Architektoniczny System Typów dla Verum (ATS-V) utrzymuje **kanoniczny
katalog 46 defektów architektonicznych**, z których każdy jest
zarejestrowany jako predykat sprawdzany w
`crates/verum_kernel/src/arch_anti_pattern.rs` i odzwierciedlony w
`core/architecture/anti_patterns.vr`. Ta strona indeksuje katalog,
dokumentuje pasmo uczciwości dowodowej (`AP-041` .. `AP-046`) i odsyła
do stron referencyjnych poszczególnych pasm.

Zamknięte wyliczenie `AntiPatternCode` stanowi jedyne źródło prawdy;
dokumentacja bezpośrednio podąża za katalogiem. Katalog jest
*wyliczalny* poprzez `verum audit --arch-discharges` oraz *wyłącznie
dopisywany (append-only)*: przyszłe wersje mogą dopisywać nowe kody,
natomiast istniejące kody nigdy nie są przenumerowywane ani używane
ponownie.

## Diagnozowanie i naprawa naruszenia `AP-001` {#diagnose-and-fix-ap-001}

Załóżmy, że `src/fetcher.vr` otwiera wychodzące połączenie TCP bez zadeklarowania `Capability.Network` na liście `requires` swojego atrybutu `@arch_module`:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
    requires:   [],
)
module app.fetcher;
```

1. **Sprawdź moduł:** uruchom `verum arch query --at src/fetcher.vr --json`, aby porównać powierzchnię uprawnień wywnioskowaną z ciała modułu z przypiętą deklaracją `@arch_module(...)`, lub uruchom `verum check` / `verum build` (`phase_ats_v`), aby wyemitować diagnostyki czasu kompilacji `ATS-V-AP-NNN` (`verum arch check src/fetcher.vr` sprawdza wyłącznie spójność atrybutu `@arch_module(...)`, bez wnioskowania uprawnień z ciała).
2. **Odczytaj diagnostykę:** ATS-V zgłasza **`AP-001` (`CapabilityEscalation`)**, ponieważ wywnioskowane ciało używa `Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)`, którego brakuje w `requires`.
3. **Napraw na jeden z dwóch sposobów:**
   - **Autoryzuj uprawnienie**, dodając `Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)` do `requires: [...]` (oraz `BoundaryInvariant.AuthenticatedFirst` do `preserves: [...]`, jeśli przekracza granicę sieciową, aby uniknąć `AP-014`).
   - **Usuń niezamierzone wywołanie** (na przykład wstrzyknij kontekst atrapy tylko do odczytu w testach), aby ciało było zgodne z `requires: []`.
4. **Uruchom ponownie** `verum arch query --at src/fetcher.vr --json` oraz `verum check` (a także `verum audit --arch-discharges` dla samosprawdzenia katalogu/operacji wbudowanych), aby potwierdzić brak naruszeń.

## 1. Pięć pasm {#1-the-four-bands}

46 wzorców dzieli się na pięć pasm odpowiadających
`verum_kernel::arch_anti_pattern::AntiPatternBand`:

| Pasmo | Zakres | Przedmiot | Strona |
|---|---|---|---|
| **Rdzeń uprawnień / kompozycji** (`Core`) | AP-001 .. AP-010 | Dyscyplina uprawnień, algebra kompozycji, porządek cyklu życia, dryf fundamentów, mieszanie rejestrów, przekraczanie granic transakcji / zasobów, kompletność domknięcia CVE | [classical](./classical.md) |
| **Ontologia granic / cyklu życia / uprawnień** (`Base`) | AP-011 .. AP-026 | Dopuszczalność warstw, niezmienniki graniczne, deklaracje komunikatów, uwierzytelnianie, dyscyplina `@deterministic`, odmiany uprawnień liniowych / afinicznych / istotnych, kontrakty trwałości i ograniczeń czasowych, przechodni cykl życia, dryf deklaracji względem ciała, wyrównanie fundamentu i treści | [ontology](./articulation.md) |
| **Modalno-temporalny rachunek architektoniczny** (`Mtac`) | AP-027 .. AP-032 | Stabilność temporalna, kruchość kontrfaktyczna, sprzężenia refaktoryzacyjne, jednoznaczność własności uniwersalnej, spełnialność wyzwalaczy ewolucji, niezmienniczość funktora obserwatora Yonedy | [mtac](./mtac.md) |
| **Higiena artykulacji CVE** (`CveAh`) | AP-033 .. AP-040 | Operacjonalizuje prymitywy [architektury CVE](../cve/overview.md): użycie wycofanego cytowania, hipoteza bez planu dojrzewania, interpretacja w dojrzałym korpusie, podszywanie się pod obserwatora, nieograniczony audyt, niejawny substrat, nadmierne rozciągnięcie zakotwiczenia, samoodniesienie bez operatora i punktu stałego | [cve-ah](./articulation.md#cve-articulation-hygiene-band-ap-033--ap-040) |
| **Uczciwość dowodowa i przeciwdziałanie manipulacji nagrodą** (`ProofHonesty`) | AP-041 .. AP-046 | Operacjonalizuje niezmienniki uczciwości dowodowej: puste kontrakty, ciche wycieki `admit`/`sorry`, gołe pola świadków `bool`, brakujące świadectwa niepustości, niecertyfikowane wbudowane operacje/aksjomaty, brakujące semantyczne kontrole negatywne | [proof-honesty](#proof-honesty-band-ap-041--ap-046) |

Pasma `Core` i `Base` obejmują defekty statycznej architektury
rozstrzygalne na podstawie kształtów poszczególnych cogów oraz grafów
współpracy między cogami. Pasmo `Mtac` obejmuje powierzchnię
modalno-temporalną (nieliniową kratę czasu, pary kontrfaktyczne,
sprzężenia refaktoryzacyjne, obserwatory Yonedy). Pasmo `CveAh`
egzekwuje reguły ujawniania i artykulacji CVE (zadeklarowane `Purpose`,
`CognitiveSubstrate`, `FormalAnchoring`, `SelfReferenceWitness` oraz
higienę cyklu życia `[I]` / `[H]` / `[✗]`). Pasmo `ProofHonesty`
chroni przed pustymi specyfikacjami, nieśledzonymi przyjęciami bez
dowodu oraz niefalsyfikowalnymi twierdzeniami weryfikacyjnymi.

## 2. Katalog w skrócie {#2-the-catalog-at-a-glance}

| Kod | Nazwa | Pasmo | Wyzwalane przez |
|---|---|---|---|
| AP-001 | CapabilityEscalation | core | ciało używa uprawnienia niezadeklarowanego w autorskim `requires` |
| AP-002 | CapabilityLeak | core | uprawnienie liniowe / afiniczne przekazane poza zadeklarowany zakres |
| AP-003 | DependencyCycle | core | graf `composes_with` zawiera cykl |
| AP-004 | TierMixing | core | cog poziomu N wywołuje niezgodny poziom M bez mostu |
| AP-005 | FoundationDrift | core | komponowanie cogów o niezgodnych fundamentach bez mostu |
| AP-006 | RegisterMixing | core | dowód / rozliczenie cytuje niedozwolony rejestr |
| AP-007 | TxStraddling | core | transakcja afiniczna przekracza granicę `await` bez zakresu |
| AP-008 | ResourceStraddling | core | zasób liniowy (uchwyt pliku, połączenie z bazą danych) żyje dłużej niż jego zakres |
| AP-009 | LifecycleRegression | core | bezpośrednie cytowanie cofa się do ściśle niższej rangi cyklu życia |
| AP-010 | CveIncomplete | core | cog w trybie ścisłym lub `Lifecycle.Theorem` pomija oś domknięcia CVE |
| AP-011 | AbsoluteBoundaryAttempt | ontology | cog deklaruje `MsfsStratum.LAbs` (naruszenie AFN-T α) |
| AP-012 | InvariantViolation | ontology | zadeklarowany `BoundaryInvariant` w `preserves` nie jest respektowany |
| AP-013 | DanglingMessageType | ontology | międzymodułowy typ komunikatu niezadeklarowany w `messages_in` / `messages_out` |
| AP-014 | UnauthenticatedCrossing | ontology | granica sieciowa bez `BoundaryInvariant.AuthenticatedFirst` |
| AP-015 | DeterministicViolation | ontology | funkcja `@deterministic` wywołuje prymitywy niedeterministyczne |
| AP-016 | CapabilityDuplication | ontology | uprawnienie liniowe (`@quantity(1)`) zużyte więcej niż raz |
| AP-017 | OrphanCapability | ontology | uprawnienie istotne zadeklarowane w `requires`, ale nigdy nie użyte |
| AP-018 | MissingHandoff | ontology | partner w `composes_with` wymaga uprawnienia nieobecnego w `exposes` |
| AP-019 | FoundationDowngrade | ontology | silny fundament zdegradowany do słabszego bez mostu |
| AP-020 | TimeBoundLeakage | ontology | `Capability.TimeBound` użyte po upływie zadeklarowanego TTL |
| AP-021 | PersistenceMismatch | ontology | `Capability.Persist` zadeklarowane dla operacji nietrwałej |
| AP-022 | CapabilityLaundering | ontology | wieloskokowy łańcuch eskalacji uprawnień (`chain_length >= 2`) |
| AP-023 | FoundationForgery | ontology | zadeklarowany fundament przeczy cytowanemu korpusowi `@framework` |
| AP-024 | TransitiveLifecycleRegression | ontology | wieloskokowe przechodnie cytowanie dociera do niższej rangi cyklu życia |
| AP-025 | DeclarationDrift | ontology | zadeklarowany kształt `@arch_module` odbiega od wywnioskowanego kształtu (lub źle sformułowane `consumes`) |
| AP-026 | FoundationContentMismatch | ontology | ciało kodu używa konstrukcji z obcego fundamentu bez mostu |
| AP-027 | TemporalInconsistency | mtac | fundament dryfuje pomiędzy próbkowanymi punktami czasowymi |
| AP-028 | CounterfactualBrittleness | mtac | `CounterfactualPair` pomija `stability_invariants` |
| AP-029 | MissedAdjoint | mtac | refaktoryzacja zadeklarowana bez swojego odwrotnego odpowiednika sprzężonego |
| AP-030 | UniversalPropertyViolation | mtac | twierdzenie o jednoznaczności własności uniwersalnej bez `uniqueness_witness` |
| AP-031 | PhantomEvolution | mtac | zadeklarowana `ArchEvolution` ma pusty wyzwalacz lub wyzwalacz `"never"` |
| AP-032 | YonedaInequivalentRefactor | mtac | refaktoryzacja zmienia kanoniczną projekcję obserwatora lub pomija kanonicznych obserwatorów |
| AP-033 | RetractedCitationUse | cve-ah | aktywny cog cytuje artefakt `[✗]` `Lifecycle.Retracted` |
| AP-034 | HypothesisWithoutMaturationPlan | cve-ah | cog `[H]` `Lifecycle.Hypothesis` bez `@plan(...)` |
| AP-035 | InterpretationInMatureCorpus | cve-ah | `[I]` `Lifecycle.Interpretation` w trybie ścisłym lub w dojrzałym korpusie |
| AP-036 | ObserverImpersonation | cve-ah | rola obserwatora nie pasuje do rejestru twierdzeń w prozie kroniki |
| AP-037 | BoundlessAudit | cve-ah | cog w trybie ścisłym bez zadeklarowanego kryterium zakończenia `Purpose` |
| AP-038 | ImplicitSubstrate | cve-ah | ścisły cog `[T]` `Lifecycle.Theorem` bez zadeklarowanego `CognitiveSubstrate` |
| AP-039 | AnchoringOverextension | cve-ah | cog `[T]` pod fundamentem innym niż CHL bez zadeklarowanego `FormalAnchoring` |
| AP-040 | SelfReferenceWithoutOperator | cve-ah | samoodnoszący się `Shape` bez zadeklarowanego `SelfReferenceWitness` |
| AP-041 | VacuousContract | proof-honesty | kontrakt, twierdzenie lub aksjomat jest pusty (`ensures true`), powtarza założenie (`requires == ensures`) albo ma niespełnialne przesłanki |
| AP-042 | SilentAdmitLeak | proof-honesty | cel dowodowy zamknięty przez `admit` / `sorry` bez odnotowania niekompletności dowodu |
| AP-043 | BareBoolWitnessField | proof-honesty | gołe pole świadka `Bool` użyte zamiast sprawdzonego termu dowodowego jądra |
| AP-044 | MissingNonVacuityWitness | proof-honesty | specyfikacja lub bramka weryfikacyjna nie ma świadka spełnialności (niepustości) |
| AP-045 | UncertifiedBuiltinOrAxiom | proof-honesty | niecertyfikowana operacja wbudowana, prymityw lub aksjomat użyty jako autorytet dowodowy bez odtworzenia w jądrze |
| AP-046 | MissingNegativeControl | proof-honesty | twierdzenie weryfikacyjne lub zestaw testów nie ma semantycznej kontroli negatywnej dowodzącej falsyfikowalności |

## Pasmo uczciwości dowodowej i przeciwdziałania manipulacji nagrodą (AP-041 .. AP-046) {#proof-honesty-band-ap-041--ap-046}

Wzorce `AP-041` .. `AP-046` wymuszają uczciwość weryfikacji maszynowej
w specyfikacjach, termach dowodowych oraz bramkach weryfikacyjnych.
Wszystkie sześć uruchamia się na poziomie ważności `Error` podczas
analizy `arch-check` / `ats_v_phase` (zobacz także
[Audyt uczciwości dowodowej](../../verification/proof-honesty.md)).

### AP-041 — VacuousContract {#ap-041}

**Ważność:** error · **Faza:** arch-check · **Pasmo:** proof-honesty

**Predykat.** `DiagnosticContext.vacuous_contracts.is_empty()`. Oznacza
kontrakty, twierdzenia lub aksjomaty, których warunek końcowy jest
trywialnie prawdziwy (`ensures true`, `x == x`, `x - x == 0`), powtarza
własny warunek początkowy (`requires == ensures`) albo zakłada
niespełnialny warunek początkowy (`requires false`, `P && !P`).

**Naprawa.** Zastąp puste klauzule merytoryczną specyfikacją wiążącą
wejścia, stan przed wywołaniem oraz wyjścia i zweryfikuj spełnialność
warunku początkowego.

### AP-042 — SilentAdmitLeak {#ap-042}

**Ważność:** error · **Faza:** arch-check · **Pasmo:** proof-honesty

**Predykat.** `DiagnosticContext.silent_admit_leaks.is_empty()`. Oznacza
zobowiązania dowodowe rozliczone za pomocą `admit` lub `sorry` bez
zapisania niekompletności dowodu w wyniku weryfikacji ani na powierzchni
audytu.

**Naprawa.** Ukończ ciało dowodu bez `admit`/`sorry` albo upewnij się,
że ewaluator działa z `allow_admits = false` i jawnie rejestruje
nieukończone cele.

### AP-043 — BareBoolWitnessField {#ap-043}

**Ważność:** error · **Faza:** arch-check · **Pasmo:** proof-honesty

**Predykat.** `DiagnosticContext.bare_bool_witness_fields.is_empty()`.
Oznacza struktury dowodowe lub kategoryjne świadków niosące
niesprawdzone flagi `Bool` (takie jak `has_universal_property: Bool`)
zamiast termów dowodowych zweryfikowanych przez jądro.

**Naprawa.** Zastąp gołe boolowskie pola świadków typowanym termem
dowodowym możliwym do sprawdzenia przez jądro albo sklasyfikuj moduł
jawnie jako
`verum_kernel::mechanisation_roadmap::MechanisationStatus::SkeletonOnly`.

### AP-044 — MissingNonVacuityWitness {#ap-044}

**Ważność:** error · **Faza:** arch-check · **Pasmo:** proof-honesty

**Predykat.** `DiagnosticContext.missing_non_vacuity_witnesses.is_empty()`.
Oznacza specyfikacje, warunki początkowe lub bramki weryfikacyjne, którym
brakuje świadectwa niepustości wykazującego, że ich przesłanki są łącznie
spełnialne.

**Naprawa.** Dostarcz konkretny model lub świadka spełnialności
pokazującego, że podane warunki początkowe dopuszczają co najmniej
jednego poprawnego reprezentanta.

### AP-045 — UncertifiedBuiltinOrAxiom {#ap-045}

**Ważność:** error · **Faza:** arch-check · **Pasmo:** proof-honesty

**Predykat.** `DiagnosticContext.uncertified_builtins_or_axioms.is_empty()`.
Oznacza operacje wbudowane, mechanizmy wewnętrzne jądra lub aksjomaty
frameworków, na których oparto autorytet dowodowy bez weryfikacji
powiązanej ze zdaniem ani odtworzenia w jądrze.

**Naprawa.** Odtwórz term dowodowy przez `verum_kernel::verify_full` albo
zapisz zależność jawnie jako niezweryfikowane cytowanie zamiast
`verum_kernel::intrinsic_dispatch::Evidence::Computed`.

### AP-046 — MissingNegativeControl {#ap-046}

**Ważność:** error · **Faza:** arch-check · **Pasmo:** proof-honesty

**Predykat.** `DiagnosticContext.missing_negative_controls.is_empty()`.
Oznacza twierdzenia weryfikacyjne, mechanizmy sprawdzające antywzorce
lub zestawy testów pozbawione semantycznej kontroli negatywnej, która
dowodzi, że niepoprawne lub puste dane wejściowe są odrzucane.

**Naprawa.** Połącz kontrole pozytywne z falsyfikującym testem
kontrprzykładu, który potwierdza, że mechanizm sprawdzający odrzuca
niepoprawne lub puste wejście.

## 3. Anatomia antywzorca {#3-the-anatomy-of-an-anti-pattern}

Każdy wpis w katalogu ma identyczną strukturę. Każdy wzorzec jest
predykatem na poziomie uściślenia, a każda diagnostyka jest
ustrukturyzowanym kontrprzykładem.

```text
┌─ AP-NNN — name ──────────────────────────────────────────────────┐
│                                                                   │
│  Severity:    error / warning / hint                              │
│  Band:        core | ontology | mtac | cve-ah | proof-honesty     │
│  Phase:       arch-check | post-arch | bundle                     │
│  Stable:      yes (RFC-locked)                                    │
│                                                                   │
│  Predicate:   forall Shape s, DiagnosticContext ctx.              │
│               P(s, ctx) → defect                                  │
│                                                                   │
│  Diagnostic:  [summary + human_message + auto_fix_suggestion]     │
│                                                                   │
│  Remediation: [canonical fix recipe]                              │
│                                                                   │
│  Probe:       smallest synthetic Shape + ctx counterexample       │
│                                                                   │
└───────────────────────────────────────────────────────────────────┘
```

Trzy własności są nośne (load-bearing):

1. **Kod RFC jest stabilny.** `ATS-V-AP-001` zawsze identyfikuje
   `CapabilityEscalation`. Narzędzia przetwarzające raporty audytu
   mogą polegać na tym kodzie jako trwałym identyfikatorze.
2. **Predykat jest opublikowany.** Każde sprawdzenie wywoływane przez
   `check_all_anti_patterns` odwzorowuje się na zarejestrowany wpis w
   `verum_kernel::arch_anti_pattern::AntiPatternCode::full_list()`.
3. **Każdy wzorzec ma wykonywalną sondę (probe).** `verum_kernel::arch_probe`
   łączy każdy kod zarówno z naruszającym kontrprzykładem (kontrola
   pozytywna), jak i z czystym stanem bazowym (kontrola negatywna),
   zapobiegając cichemu usunięciu sprawdzenia lub bezkrytycznemu
   uruchamianiu.

## 4. Poziomy ważności {#4-severity-levels}

`Severity` definiuje trzy poziomy diagnostyczne:

- **Error** — twarde naruszenie zgłaszane jako błąd kompilatora/audytu.
- **Warning** — nieblokująca diagnostyka wyświetlana przez kompilator
  i `verum audit`. Stosowana przy eskalacjach w trybie miękkim
  (`AP-001`, `AP-034`, `AP-039`, `AP-040`, gdy `strict: false`) oraz
  sprawdzeniach doradczych (`AP-017`, `AP-021`, `AP-025`, `AP-028`,
  `AP-029`, `AP-031`).
- **Hint** — zdefiniowany w `Severity` dla sugestii o niskim
  priorytecie (`Error | Warning | Hint`).

Wybór ważności jest zakodowany w poszczególnych funkcjach `check_*` w
`verum_kernel::arch_anti_pattern`. Cztery sprawdzenia (`AP-001`,
`AP-034`, `AP-039`, `AP-040`) eskalują z `Warning` do `Error`, gdy
ustawiono `@arch_module(strict: true)`. `AP-010` (`CveIncomplete`) jest
dodatkowo klasyfikowany jako niespełnione zobowiązanie poprzez
`verum_kernel::arch_anti_pattern::AntiPatternCode::is_unmet_obligation()`:
zwykła kompilacja wyświetla go jako ostrzeżenie z tym samym stabilnym
kodem, dzięki czemu zaległy dług dowodowy nie rozlewa się kaskadowo po
modułach zależnych, natomiast `verum arch check --strict` i `verum audit`
traktują go jako błąd kończący się niepowodzeniem.

## 5. Fazy {#5-phases}

Wzorce uruchamiają się w trzech fazach sprawdzania architektury:

- **arch-check** — podczas `phase_ats_v`
  (`verum_compiler::pipeline::ats_v_phase`, wywoływanej po sparsowaniu
  każdego modułu przez `on_module_parsed` i przed generowaniem
  kodu/wykonaniem), cog po cogu. Uruchamiają się tu podstawowe sprawdzenia
  uprawnień/CVE, sprawdzenia ontologii, lokalne sprawdzenia CVE-AH oraz
  sprawdzenia uczciwości dowodowej.
- **post-arch** — podczas przechodzenia rejestru partnerów między cogami
  oraz grafu zależności przechodnich (`AP-003`, `AP-005`, `AP-009`,
  `AP-012`, `AP-018`, `AP-019`, `AP-022`, `AP-023`, `AP-024`, `AP-033`,
  `AP-036`).
- **bundle** — w czasie audytu, gdy `verum audit --bundle` przetwarza
  ogólnoprojektowe wejścia modalno-temporalne (`AP-027` .. `AP-032`
  poprzez pola `verum_kernel::arch_anti_pattern::DiagnosticContext`:
  `temporal_samples`, `counterfactual_pairs`,
  `refactorings_without_adjoint`, `claimed_universal_property`,
  `declared_evolutions` oraz `yoneda_observer_diff`).

## 6. Jawne mosty i świadkowie (brak cichego tłumienia) {#6-suppressions-and-exceptions}

ATS-V nie ma globalnej flagi tłumienia ani furtki `@allow(...)`;
defekty architektoniczne pozostają widoczne w wyjściu kompilatora
i audytu. Tam, gdzie przekroczenie granicy lub wzorzec strukturalny
jest zamierzony, autor deklaruje odpowiedni typowany most lub świadka
zamiast uciszać diagnostykę:

- **Kompozycja między fundamentami** (`AP-005`, `AP-019`, `AP-023`, `AP-026`)
  — zadeklaruj most poprzez `@framework(bridge_corpus, ...)` lub
  `@arch_corpus(foundation_bridges: [...])`.
- **Wywołania międzypoziomowe** (`AP-004`) — zadeklaruj `@bridge_tier(from: Tier.X, to: Tier.Y)`
  albo wymień dozwolone poziomy w `at_tier: Tier.MultiTier([...])`.
- **Zamierzone samoodniesienie** (`AP-040`) — dostarcz
  `SelfReferenceWitness` wewnątrz `@arch_module(declarations: ShapeDeclarations { ... })`.
- **Stopniowe wdrażanie** — pomiń `strict: true` podczas dostosowywania
  coga do zgodności, dzięki czemu sprawdzenia eskalowane w trybie ścisłym
  (`AP-001`, `AP-034`, `AP-039`, `AP-040`) emitują ostrzeżenia zamiast błędów.

## 7. Rozwój katalogu {#7-catalog-growth}

Katalog jest wyłącznie dopisywany (append-only):

- Nowe wzorce dopisywane są pod kolejnym wolnym kodem RFC (`ATS-V-AP-NNN`).
- Istniejące kody nigdy nie są używane ponownie; usunięcie lub wycofanie
  wzorca wymaga cyklu wycofywania (deprecation) trwającego co najmniej
  dwa wydania podrzędne.
- Dodanie kodu wymaga zaktualizowania w tej samej zmianie
  `verum_kernel::arch_anti_pattern::AntiPatternCode`, jego funkcji
  `check_*`, jego sondy w `verum_kernel::arch_probe`,
  `core/architecture/anti_patterns.vr` oraz testu zgodności między
  stronami `crates/verum_kernel/tests/k_arch_v_alignment.rs`.

## 8. Bramka audytu {#8-the-audit-gate}

`verum audit --arch-discharges` wywołuje operacje wewnętrzne rozliczenia
jądra ATS-V, wylicza
`verum_kernel::arch_anti_pattern::AntiPatternCode::full_list()` i zapisuje
`target/audit-reports/arch-discharges.json`:

```json
{
  "schema_version": 1,
  "kernel_version": "0.1.0",
  "discipline": "ats_v_architectural_type_system",
  "spec": "ats-v spec",
  "load_bearing": true,
  "intrinsics": [
    {
      "intrinsic": "kernel_arch_capability_discipline",
      "description": "Capability discipline (AP-001 + AP-002)",
      "holds": true,
      "reason": "..."
    }
  ],
  "anti_pattern_catalog": {
    "patterns": [
      {
        "code": "ATS-V-AP-001",
        "name": "CapabilityEscalation",
        "docs_url": "https://verum-lang.org/docs/architecture-types/anti-patterns/classical/#ap-001",
        "is_mtac": false,
        "stability": "v1.0"
      }
    ]
  }
}
```

Przekaż `--format json`, aby wypisać raport JSON bezpośrednio na stdout.
Polecenie kończy się niezerowym kodem wyjścia, jeśli jakakolwiek
wymieniona operacja wewnętrzna jądra nie powiedzie się podczas dyspozycji.

## 9. Domyślne poziomy ważności w skrócie {#9-default-severity-at-a-glance}

W trybie `strict: true` 46 funkcji `check_*` w
`crates/verum_kernel/src/arch_anti_pattern.rs` rozkłada się następująco:

| Ważność | Liczba | Wzorce |
|---|---|---|
| Error | 40 | `AP-001`..`AP-010` (core), `AP-011`..`AP-016`, `AP-018`..`AP-020`, `AP-022`..`AP-024`, `AP-026` (ontology), `AP-027`, `AP-030`, `AP-032` (mtac), `AP-033`..`AP-040` (cve-ah), `AP-041`..`AP-046` (proof-honesty) |
| Warning | 6 | `AP-017` (`OrphanCapability`), `AP-021` (`PersistenceMismatch`), `AP-025` (`DeclarationDrift`, z wyjątkiem źle sformułowanego `consumes` AT-5, które emituje `Error`), `AP-028` (`CounterfactualBrittleness`), `AP-029` (`MissedAdjoint`), `AP-031` (`PhantomEvolution`) |
| Hint | 0 | `Severity.Hint` jest zdefiniowane w wyliczeniu; żadne z 46 domyślnych sprawdzeń nie emituje `Hint` |

Gdy `strict: false`, cztery błędy trybu ścisłego (`AP-001`, `AP-034`,
`AP-039`, `AP-040`) łagodnieją do `Warning`, a `AP-010` (`CveIncomplete`)
uruchamia się tylko wtedy, gdy `lifecycle` ma wartość `Lifecycle.Theorem(...)`
(poprzez sprawdzenie domknięcia AT-2).

## 10. Powierzchnia po stronie Verum {#10-verum-side-surface}

46-wzorcowy katalog jest udostępniony po stronie Verum jako pierwszoklasowy
typ sumaryczny w `core.architecture.anti_patterns`:

```verum
public type AntiPatternCode is
    | CapabilityEscalation       // AP-001
    | CapabilityLeak             // AP-002
    // ... 43 more variants
    | MissingNegativeControl;    // AP-046

public fn anti_pattern_code_str(c: AntiPatternCode) -> Text;      // "ATS-V-AP-NNN"
public fn anti_pattern_name(c: AntiPatternCode) -> Text;          // "PascalCase"
public fn anti_pattern_full_roster() -> List<AntiPatternCode>;    // all 46
public fn anti_pattern_roster_size_invariant() -> Bool;           // pin: == 46
public fn anti_pattern_is_proof_honesty(c: AntiPatternCode) -> Bool;
```

Cogi Verum mogą iterować po `anti_pattern_full_roster()`, aby budować
przebiegi w czasie uruchomienia. Rozmiar wykazu jest przypięty przez
`crates/verum_kernel/tests/k_arch_v_alignment.rs`
(`pin_anti_pattern_code_count_canonical`) oraz przez wykonywalne sondy w
`verum_kernel::arch_probe` (`every_roster_code_has_a_probe` odrzuca każdy
wpis wykazu, którego nie da się sfalsyfikować).

Typy towarzyszące:

```verum
public type Severity is | Error | Warning | Hint;
public fn severity_tag(s: Severity) -> Text;

public type AntiPatternViolation is {
    code: AntiPatternCode,
    severity: Severity,
    summary: Text,
    human_message: Text,
    auto_fix_suggestion: Maybe<Text>,
};

public type DiagnosticContext is {
    cog_name: Text,
    parent_module: Maybe<Text>,
};

public fn diagnostic_context_default() -> DiagnosticContext;
```

`AntiPatternViolation` przenosi ładunek dla dwóch odbiorców — zarówno
czytelne dla człowieka wyjaśnienie, jak i czytelny maszynowo kod RFC —
udostępniany przez fazę ATS-V jako ustrukturyzowana diagnostyka kompilatora.

## 11. Stan implementacji {#11-implementation-status}

Każdy kod w kanonicznym 46-wzorcowym wykazie ma odpowiadającą implementację
`pub fn check_*` w `crates/verum_kernel/src/arch_anti_pattern.rs`:

| Kod AP | Funkcja sprawdzająca | Pasmo |
|---|---|---|
| AP-001 | `check_capability_escalation` | core |
| AP-002 | `check_capability_leak` | core |
| AP-003 | `check_dependency_cycle` | core |
| AP-004 | `check_tier_mixing` | core |
| AP-005 | `check_foundation_drift` | core |
| AP-006 | `check_register_mixing` | core |
| AP-007 | `check_tx_straddling` | core |
| AP-008 | `check_resource_straddling` | core |
| AP-009 | `check_lifecycle_regression` | core |
| AP-010 | `check_cve_incomplete` | core |
| AP-011 | `check_stratum_admissible` | ontology |
| AP-012 | `check_invariant_violation` | ontology |
| AP-013 | `check_dangling_message_type` | ontology |
| AP-014 | `check_unauthenticated_crossing` | ontology |
| AP-015 | `check_deterministic_violation` | ontology |
| AP-016 | `check_capability_duplication` | ontology |
| AP-017 | `check_orphan_capability` | ontology |
| AP-018 | `check_missing_handoff` | ontology |
| AP-019 | `check_foundation_downgrade` | ontology |
| AP-020 | `check_time_bound_leakage` | ontology |
| AP-021 | `check_persistence_mismatch` | ontology |
| AP-022 | `check_capability_laundering` | ontology |
| AP-023 | `check_foundation_forgery` | ontology |
| AP-024 | `check_transitive_lifecycle_regression` | ontology |
| AP-025 | `check_declaration_drift` | ontology |
| AP-026 | `check_foundation_content_mismatch` | ontology |
| AP-027 | `check_temporal_inconsistency` | mtac |
| AP-028 | `check_counterfactual_brittleness` | mtac |
| AP-029 | `check_missed_adjoint` | mtac |
| AP-030 | `check_universal_property_violation` | mtac |
| AP-031 | `check_phantom_evolution` | mtac |
| AP-032 | `check_yoneda_inequivalent_refactor` | mtac |
| AP-033 | `check_retracted_citation_use` | cve-ah |
| AP-034 | `check_hypothesis_without_maturation_plan` | cve-ah |
| AP-035 | `check_interpretation_in_mature_corpus` | cve-ah |
| AP-036 | `check_observer_impersonation` | cve-ah |
| AP-037 | `check_boundless_audit` | cve-ah |
| AP-038 | `check_implicit_substrate` | cve-ah |
| AP-039 | `check_anchoring_overextension` | cve-ah |
| AP-040 | `check_self_reference_without_operator` | cve-ah |
| AP-041 | `check_vacuous_contract` | proof-honesty |
| AP-042 | `check_silent_admit_leak` | proof-honesty |
| AP-043 | `check_bare_bool_witness_field` | proof-honesty |
| AP-044 | `check_missing_non_vacuity_witness` | proof-honesty |
| AP-045 | `check_uncertified_builtin_or_axiom` | proof-honesty |
| AP-046 | `check_missing_negative_control` | proof-honesty |

Każde sprawdzenie zwraca `Option<AntiPatternViolation>` — `None` oznacza,
że predykat zachodzi (brak naruszenia), a `Some(v)` niesie ustrukturyzowaną
diagnostykę. `check_all_anti_patterns` uruchamia wszystkie 46 mechanizmów
sprawdzających wraz z czterema sprawdzeniami domknięcia adwersarialnego
i agreguje naruszenia. Test zgodności
`crates/verum_kernel/tests/k_arch_v_alignment.rs::pin_all_canonical_codes_have_check_function`
weryfikuje, że każdy wariant w `AntiPatternCode` ma swoją odpowiadającą
implementację `pub fn check_*`.

## 12. Jak wzorzec jest rozliczany {#12-how-a-pattern-is-discharged}

Cytowanie `@kernel_discharge("kernel_arch_…")` wywołuje sondę jądra
dla tego wzorca w `verum_kernel::arch_probe`. Jądro wykonuje kanoniczny
kontrprzykład wzorca względem działającego sterownika
`check_all_anti_patterns` z obiema kontrolami:

- naruszający kontrprzykład musi zostać zgłoszony z kodem tego wzorca,
  dzięki czemu usunięte, niepodłączone lub puste sprawdzenie kończy się
  niepowodzeniem (`CheckerSilent`);
- czysty stan bazowy
  (`verum_kernel::arch::Shape::default_for_unannotated()` z pustym
  `verum_kernel::arch_anti_pattern::DiagnosticContext`) musi pozostać cichy,
  dzięki czemu bezkrytyczne sprawdzenie kończy się niepowodzeniem
  (`CheckerIndiscriminate`).

Wszystkie 46 wzorców to zatem osobno falsyfikowalne sondy diagnostyczne.
Werdykt odróżnia *obliczone* sprawdzenia diagnostyczne od formalnego
odtwarzania dowodów — zobacz
[uczciwość dowodową](/pl/docs/verification/proof-honesty#evidence-not-just-a-count),
aby poznać sposób rejestrowania i audytowania rodzajów dowodów.

### Aksjomaty domknięcia adwersarialnego {#adversarial-closure-axioms}

Poza 46 wzorcami deklaratywnymi `core.architecture.anti_patterns`
deklaruje aksjomaty rozliczenia jądra zamykające znane wektory ataku
na powierzchnię deklaratywną:

- `kernel_arch_capability_ontology_check` (AT-1) — walidacja rejestru
  dla `Capability.CustomCapability(Text)` (`core/architecture/types.vr`).
- `kernel_arch_theorem_cve_required` (AT-2) — `Lifecycle.Theorem(...)`
  wymaga pełnego domknięcia CVE niezależnie od `strict`.
- `kernel_arch_yoneda_canonical_roster_complete` (AT-3) — werdykty
  równoważności Yonedy muszą obejmować wszystkich pięciu kanonicznych
  obserwatorów.
- `kernel_arch_consumes_format_check` (AT-5) — wpisy `consumes` muszą
  pasować do `<resource>/<positive_int> <unit>`.

Pasmo higieny artykulacji CVE (`AP-033` .. `AP-040`) udostępnia
indywidualne punkty końcowe rozliczenia: `kernel_arch_retracted_citation_check`,
`kernel_arch_hypothesis_plan_check`,
`kernel_arch_interpretation_in_mature_check`,
`kernel_arch_observer_impersonation_check`,
`kernel_arch_boundless_audit_check`,
`kernel_arch_implicit_substrate_check`,
`kernel_arch_anchoring_overextension_check` oraz
`kernel_arch_self_reference_check`.

Zobacz [modelowanie zagrożeń adwersarialnych](../red-team.md), aby
zapoznać się z analizą wektorów ataku.

## 13. Odsyłacze krzyżowe {#13-cross-references}

- [Rdzeń uprawnień / kompozycji (AP-001 .. AP-010)](./classical.md)
- [Ontologia granic / cyklu życia / uprawnień + higiena artykulacji CVE (AP-011 .. AP-026 + AP-033 .. AP-040)](./articulation.md)
- [Antywzorce modalno-temporalne (AP-027 .. AP-032)](./mtac.md)
- [Pełny indeks wzorców (AP-001 .. AP-046)](./coherence.md)
- [Audyt uczciwości dowodowej](../../verification/proof-honesty.md) —
  syntaktyczny audyt ciał dowodów i klasyfikacja dowodów.
- [Protokół audytu](../audit-protocol.md) — uruchamianie bramek.
- [Modelowanie zagrożeń adwersarialnych](../red-team.md) — wektory
  ataku i ich aksjomaty domknięcia.
- [Powierzchnia operacjonalizacji](../operationalisation.md) — katalog
  pomocników czystych danych, w tym wyliczalna powierzchnia antywzorców.
- [Testy przypięcia między stronami](../cross-side-pin.md) — dyscyplina
  zgodności jądro ↔ Verum przypinająca wykaz 46 wzorców.
- [Trzy ortogonalne osie](../orthogonality.md) — dlaczego `AP-001` wykrywa
  inną klasę defektów niż system własności obliczeniowych.
