---
sidebar_position: 9
title: "Shape — nośnik zagregowany"
description: "Rekord Shape: agregat wszystkich prymitywów architektonicznych deklarowanych przez cog. Odczytywanie i zapisywanie kształtów za pomocą @arch_module."
slug: "/pl/docs/architecture-types/primitives/shape"
locale: "pl"
canonicalId: "architecture-types/primitives/shape"
canonicalSha256: "e7692aa3c7b09818"
---

# Shape — nośnik zagregowany {#shape-aggregate-carrier}

**Shape** w ATS-V to nośnik zagregowany — 13-polowy rekord przechowujący
*każdy* prymityw architektoniczny deklarowany przez cog, spakowany jako
pojedyncza typowana wartość. Shape jest tym, co odczytuje architektoniczny
kontroler typów, co pobierają bramki audytowe oraz o czym wnioskuje algebra
kompozycji projektu.

Jeśli czytasz tylko jedno szczegółowe omówienie ATS-V, to właśnie to
domyka wszystkie pozostałe — wiąże każdy prymityw w jedną całość.

## 1. Rekord Shape {#1-the-shape-record}

Nośnikiem w bibliotece standardowej jest `core.architecture.types.ModuleShape`.
Kompilator używa `verum_kernel::arch::Shape`. Oba przechowują obecność pól
uprawnień oddzielnie od zapisanych list uprawnień i przenoszą wszystkie 13
pól w pełnej synchronizacji:

| Pole | Typ | Co przenosi |
|------|-----|-------------|
| `exposes` | `List<Capability>` | Uprawnienia oferowane innym komponentom |
| `requires` | `List<Capability>` | Wymagane uprawnienia ograniczane względem wnioskowania użycia w ciele |
| `capability_fields` | `CapabilityFieldPresence` | Czy `requires` i `exposes` zostały podane przez autora, wliczając listy puste |
| `preserves` | `List<BoundaryInvariant>` | Niezmienniki granicy, których przestrzeganie deklaruje cog |
| `consumes` | `List<Text>` | Wpisy ograniczonego zużycia zasobów (`<resource>/<positive_int> <unit>`) |
| `at_tier` | `Tier` | Miejsce wykonania |
| `foundation` | `Foundation` | Profil metateoretyczny |
| `stratum` | `MsfsStratum` | Warstwa dopuszczalności logicznej |
| `cve_closure` | `CveClosure` | Trójka realizacji C / V / E |
| `lifecycle` | `Lifecycle` | Status dojrzałości w 7-symbolowej taksonomii CVE |
| `composes_with` | `List<Text>` | Nazwy wychodzących równorzędnych cogów kompozycji |
| `strict` | `Bool` | Czy obowiązują reguły parsowania i antywzorców trybu ścisłego |
| `declarations` | `Maybe<ShapeDeclarations>` | Opcjonalne deklaracje CVE (`purpose`, `substrate`, `anchoring`, `e_sense`, `self_reference`) |

Ósmy prymityw ATS-V — *Boundary* (`core.architecture.types.Boundary`) —
łączy `preserves` w `ModuleShape` z typami komunikatów coga
(`messages_in`, `messages_out`), `capability_handoff`, `wire_encoding`
oraz `physical_layer`.

## 2. Trójka CveClosure {#2-the-cveclosure-triple}

`ModuleShape.cve_closure` podsumowuje cytowania realizacji osi CVE coga
jako rekord:

```verum
public type CveClosure is {
    constructive:        Maybe<Text>,
    verifiable_strategy: Maybe<VerifyStrategy>,
    executable:          Maybe<Text>,
};
```

Trzy pola, każde typu `Maybe`:

- **`constructive`** — `Maybe.Some(path)` wskazujące funkcję lub
  konstruktor wytwarzający konstruktywnego świadka; `Maybe.None` w razie braku.
- **`verifiable_strategy`** — `Maybe.Some(strategy)` wybierające jeden z
  dziewięciu uporządkowanych szczebli `VerifyStrategy` (`Runtime`, `Static`,
  `Fast`, `Formal`, `Proof`, `Thorough`, `Reliable`, `Certified`,
  `Synthesize`) z
  [drabiny weryfikacji](../../verification/gradual-verification.md);
  `Maybe.None` w przeciwnym razie.
- **`executable`** — `Maybe.Some(entry_or_command)` wskazujące wykonywalny
  punkt wejścia lub polecenie budowania/audytu; `Maybe.None` w przeciwnym razie.

Wewnątrz `@arch_module(...)` funkcja `verum_kernel::arch_parse::parse_arch_module`
akceptuje zarówno zapis rekordowy `cve_closure: CveClosure { ... }`, jak i
trzy płaskie pola `cve_closure_C`, `cve_closure_V_strategy` oraz
`cve_closure_E`. Funkcje pomocnicze `cve_closure_degree(cve) -> Int` (0..=3)
i `cve_closure_is_fully_closed(cve) -> Bool` badają tę trójkę bezpośrednio.
Brak którejkolwiek osi w trybie `strict: true` lub na cogu z
`Lifecycle.Theorem(...)` wyzwala
[`AP-010 CveIncomplete`](../anti-patterns/classical.md#ap-010).

## 3. Flaga strict {#3-the-strict-flag}

`ModuleShape.strict: Bool` steruje ścisłym egzekwowaniem reguł
architektonicznych. Wartość domyślna: `false`.

W trybie `strict: true`:

- **Domknięcie CVE w czasie parsowania**: `parse_arch_module` wymaga
  wszystkich trzech pól domknięcia CVE (`cve_closure_C`,
  `cve_closure_V_strategy`, `cve_closure_E` lub kompletnego
  `cve_closure: CveClosure { ... }`); pominięcie któregokolwiek zgłasza
  `ArchParseError.MissingRequired`.
- **Zabroniony status przejściowy**: `Lifecycle.Interpretation` jest
  odrzucane przez
  [`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035).
- **Obowiązkowe deklaracje CVE**: pominięcie `declarations.purpose` wyzwala
  [`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037);
  dla `Lifecycle.Theorem(...)` pominięcie `declarations.substrate` wyzwala
  [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038).
- **Awans dotkliwości**: cztery kontrole, które w trybie łagodnym emitują
  `Warning` — `AP-001 CapabilityEscalation`,
  `AP-034 HypothesisWithoutMaturationPlan`, `AP-039 AnchoringOverextension`
  oraz `AP-040 SelfReferenceWithoutOperator` — eskalują do poziomu `Error`.

`strict: true` jest zalecanym ustawieniem dla dojrzałych cogów
produkcyjnych; bazy kodu mogą włączać je przyrostowo po jednym cogu naraz.

## 4. Atrybut `@arch_module(...)` — pełna powierzchnia {#4-the-archmodule-attribute-full-surface}

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    lifecycle:     Lifecycle.Theorem("v3.2"),
    at_tier:       Tier.Aot,
    exposes:       [
        Capability.Write(ResourceTag.Database("settlement")),
    ],
    requires:      [
        Capability.Read(ResourceTag.Database("ledger")),
        Capability.Write(ResourceTag.Database("settlement")),
        Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
        Capability.Read(ResourceTag.Logger),
    ],
    preserves:     [
        BoundaryInvariant.AllOrNothing,
        BoundaryInvariant.AuthenticatedFirst,
        BoundaryInvariant.BackpressureHonoured,
    ],
    consumes:      ["randomness/16 bytes"],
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

W trybie łagodnym każde pole jest opcjonalne i przyjmuje wartość z
`shape_default_for_unannotated()` (po stronie jądra `verum_kernel::arch::Shape::default_for_unannotated()`):

| Pole | Wartość domyślna |
|------|------------------|
| `foundation` | `Foundation.ZfcTwoInacc` |
| `stratum` | `MsfsStratum.LFnd` |
| `lifecycle` | `Lifecycle.Plan("unspecified")` |
| `at_tier` | `Tier.MultiTier([Tier.Interp, Tier.Aot])` |
| `exposes` | Pominięte ograniczenie (`capability_fields.exposes == false`); zapisana lista `[]` |
| `requires` | Pominięte ograniczenie (`capability_fields.requires == false`); zapisana lista `[]` |
| `preserves` | `[]` |
| `consumes` | `[]` |
| `composes_with` | `[]` (nie zadeklarowano wychodzących równorzędnych cogów kompozycji) |
| `cve_closure` | wszystkie pola `Maybe.None` |
| `strict` | `false` |
| `declarations` | `Maybe.None` |

`core.architecture.parse.arch_module_canonical_fields()` utrwala 13 bazowych
nazw pól atrybutu (`exposes`, `requires`, `preserves`, `consumes`,
`at_tier`, `foundation`, `stratum`, `lifecycle`, `cve_closure_C`,
`cve_closure_V_strategy`, `cve_closure_E`, `composes_with`, `strict`), a
`parse_arch_module` dodatkowo akceptuje pola rekordowe `cve_closure` oraz
`declarations`. Powtórzenie nazwy pola lub dołączenie dwóch atrybutów
`@arch_module` do jednej granicy modułu kończy się w `parse_arch_module`
błędem `ArchParseError.DuplicateDeclaration` (błąd parsera po stronie jądra).

Parser zapamiętuje, czy każde z pól uprawnień było obecne. Jawne
`requires: []` ogranicza wymagane uprawnienia do zbioru pustego; pominięcie
tego pola nie formułuje takiego wymagania. Pole `exposes` ma własną flagę
obecności. Nośnik `ModuleShape` w Verum przechowuje obie flagi w
`capability_fields`; wywnioskowana lista nie staje się intencją autora.

Cog pozbawiony `@arch_module(...)` przechodzi kontrole architektoniczne
pusto (vacuously), a `verum audit --arch-coverage` raportuje go jako lukę
w pokryciu adnotacjami.

## 5. Jak sprawdzany jest Shape {#5-how-the-shape-is-checked}

Faza ATS-V (`crates/verum_compiler/src/pipeline/ats_v_phase.rs` wywołująca
`verum_kernel::arch_phase::run_arch_phase_one_with`) weryfikuje Shape
względem ciała coga i rejestru równorzędnych modułów w pięciu etapach:

1. **Parsowanie atrybutu.** `parse_arch_module` waliduje każdą nazwę pola
   (`UnknownField` z podpowiedzią pisowni), postać wartości (`InvalidValue`),
   pisownię wariantu (`UnknownVariant`), unikalność (`DuplicateDeclaration`)
   oraz obecność CVE w trybie ścisłym (`MissingRequired`).
2. **Ciało względem Shape.** Przechodnie wnioskowanie uprawnień oparte na
   wierszach porównuje wywnioskowane uprawnienia ciała z jawnie podanym
   ograniczeniem `requires` (`AP-001 CapabilityEscalation`). Pominięte
   `requires` pozostaje nieograniczone; `exposes` opisuje oferowaną
   powierzchnię i nigdy nie poszerza uprawnień ciała. Nierozwiązane
   wywołania pozostają widoczne zamiast być zgadywane. AT-5 waliduje format
   `consumes` (`<resource>/<positive_int> <unit>` dla
   `unit ∈ {bytes, ops, ms, ns}`, w przeciwnym razie `AP-025 DeclarationDrift`),
   a kolektory uczciwości dowodów sprawdzają `AP-041`..`AP-046`.
3. **Kontrole równorzędne i przechodnie między cogami.** Rozwiązani
   równorzędni partnerzy z `composes_with` oraz rejestr kształtów sesji
   zasilają kontrole `AP-004` (mieszanie poziomów), `AP-005` / `AP-019`
   (bezpośrednia i przechodnia zgodność fundamentów), `AP-009` / `AP-024`
   (bezpośrednie i przechodnie uporządkowanie cyklu życia), `AP-026`
   (konstrukcje w ciele z obcego fundamentu w `phase_ats_v`) oraz
   `AP-033` (wycofane cytowania). Wykrywanie cykli (`AP-003`) działa w
   `verum audit --arch-corpus` po rozwiązanych krawędziach `mount`
   (niepodpięte jeszcze do `phase_ats_v`).
4. **Domknięcie CVE i higiena artykulacji.** `AP-010` sprawdza kompletność
   domknięcia CVE (bezwarunkowo dla `Lifecycle.Theorem` oraz dla wszystkich
   cogów `strict: true`); w `phase_ats_v` bezpośrednio uruchamiają się
   `AP-034` (obecnie wyzwalane dla każdego `Lifecycle.Hypothesis`, ponieważ
   `@plan` nie jest podpięty), `AP-035` (`strict: true`), `AP-037`
   (`Purpose`) oraz `AP-038` (`CognitiveSubstrate`), natomiast `AP-036`
   (`observer_role_register_mismatches`), `AP-039` (fundamenty spoza CHL)
   oraz `AP-040` (`self_module_path`) znajdują się w
   `verum_kernel::arch_anti_pattern` i nie są jeszcze wypełniane przez
   `phase_ats_v`.
5. **Warstwa i uczciwość dowodów.** `AP-011` odrzuca `MsfsStratum.LAbs`,
   a `AP-041`..`AP-046` odrzucają puste kontrakty (vacuous contracts),
   ciche przyjęcia (`admit`), gołych świadków `Bool`, brakujących świadków
   niepustości (non-vacuity), niecertyfikowane aksjomaty oraz brakujące
   kontrole negatywne.

Każde naruszenie niesie stabilny kod RFC `ATS-V-AP-NNN`, czytelny dla
człowieka komunikat oraz sugerowaną poprawkę.

## 6. Odczytywanie kształtów Shape w projekcie {#6-reading-a-project-s-shapes}

Cztery interfejsy CLI badają obiekty Shape w poszczególnych plikach i całych
korpusach:

- **`verum arch query --at FILE [--json]`** — wypisuje wywnioskowane wiersze
  uprawnień, przypięcie `requires` podane przez autora, `exposes`, eskalacje,
  martwe uprawnienia (`dead_rights`) oraz nierozwiązane wywołania lokalne.
- **`verum arch check FILE [--strict] [--format json]`** — uruchamia fazę
  ATS-V dla pliku `.vr`.
- **`verum audit --arch-coverage`** — raportuje gęstość adopcji
  `@arch_module(...)` w plikach `.vr` do pliku
  `target/audit-reports/arch-coverage.json`.
- **`verum audit --arch-corpus [--format json]`** — przechodzi każdy
  opatrzony adnotacją cog, uruchamia analizę międzycogową i zapisuje
  `target/audit-reports/arch-corpus.json`:

```text
$ verum audit --arch-corpus

ATS-V whole-corpus cross-cog architectural analysis
─────────────────────────────────────────────────────
  N annotated cogs walked; 0 cross-cog violations.

  Cog                                       Foundation      Stratum   Mounts   Violations
  ────────────────────────────────────────  ──────────────  ────────  ───────  ──────────
  payment.settlement                        zfc_two_inacc   l_fnd     3        0
  payment.fraud                             zfc_two_inacc   l_fnd     1        0
  ...

✓ ATS-V whole-corpus analysis: 0 anti-pattern violations across N cogs.

Report: target/audit-reports/arch-corpus.json
```

## 7. Dostęp programistyczny {#7-programmatic-access}

Obie strony udostępniają wyrównane akcesory (utrwalone przez
[`cross-side-pin`](../cross-side-pin.md)):

**Po stronie jądra (`verum_kernel::arch::Shape`):**

- `Shape::default_for_unannotated()` — konstruuje bazowy kształt bez
  adnotacji.
- `shape.required_capability_constraint() -> Maybe<&[Capability]>` —
  `Some(&[])`, gdy jawnie podano `requires: []`; `None` w przypadku pominięcia.
- `shape.exposed_capability_constraint() -> Maybe<&[Capability]>` —
  podane przez autora ograniczenie `exposes` (nigdy nie nadaje użycia w
  ciele).
- `shape.lifecycle.meta()`, `.cve_glyph()`, `.tag()`, `.rank()`,
  `.is_mature_corpus_forbidden()` — projekcje cyklu życia.

**Po stronie Verum (`core.architecture.types`):**

- `shape_default_for_unannotated() -> ModuleShape`
- `lifecycle_tag`, `lifecycle_cve_glyph`, `lifecycle_rank`,
  `lifecycle_is_mature_corpus_forbidden`
- `cve_closure_degree`, `cve_closure_is_fully_closed`
- `capability_tag`, `foundation_tag`, `stratum_tag`, `tier_tag`

Narzędzia przetwarzające raporty audytu powinny korzystać z tych
akcesorów zamiast samodzielnie odtwarzać napisów znaczników lub rang.

## 8. Wymazywanie Shape i inspekcja manifestu AOT {#8-shape-erasure-and-aot-manifest-inspection}

`ModuleShape` jest sprawdzany statycznie w czasie kompilacji — **nie istnieje
reprezentacja czasu wykonania na poziomie wywołań**, a narzut dyspozycji w
czasie wykonania na wywołaniach funkcji wynosi zero.

Na potrzeby audytu łańcucha dostaw bez plików źródłowych generator kodu AOT
(`verum_codegen`) osadza w dedykowanej sekcji skompilowanych binariów AOT
manifest JSON tylko do odczytu `VERUM_SHAPE_MANIFEST_v1` (`schema_version`,
`tool_version`, przypięte moduły oraz wywnioskowana powierzchnia uprawnień).
Każde skompilowane binarium AOT można zbadać bezpośrednio za pomocą:

```bash
verum inspect ./target/release/my_app
verum inspect ./target/release/my_app --json
```

Pozwala to audytorom zweryfikować, co skompilowany artefakt zadeklarował i
jakie uprawnienia z niego wywnioskowano, bez potrzeby posiadania oryginalnych
źródeł `.vr`, przy zachowaniu zerowego narzutu wykonania na wywołaniach.

## 9. Odsyłacze {#9-cross-references}

- [Capability](./capability.md) · [Boundary](./boundary.md) ·
  [Composition](./composition.md) · [Lifecycle](./lifecycle.md) ·
  [Foundation](./foundation.md) · [Tier](./tier.md) ·
  [Stratum](./stratum.md) — siedem typowanych prymitywów agregowanych przez
  Shape.
- [Prymitywy CVE](./cve.md) — `ShapeDeclarations` oraz `CveClosure`.
- [Prymitywy Corpus](./corpus.md) — niezmienniki międzycogowe nad obiektami
  Shape.
- [Przegląd CVE](../cve/overview.md) — ramy leżące u podstaw trójki
  `CveClosure`.
- [Przegląd antywzorców](../anti-patterns/overview.md) — 46 wzorców
  (`AP-001`..`AP-046`), które korzystają z obiektów Shape.
- [Protokół audytu](../audit-protocol.md) — program uruchamiający bramki.
- [Trzy osie ortogonalne](../orthogonality.md) — uprawnienie a własność a
  kontekst.
