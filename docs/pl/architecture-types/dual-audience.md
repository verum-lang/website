---
sidebar_position: 14
title: "Powierzchnia dla dwóch odbiorców"
description: "Każdy artefakt ATS-V jest renderowany jednocześnie dla dwóch grup odbiorców: zwięzła ergonomia dla programistów oraz wyczerpująca, czytelna maszynowo powierzchnia dla audytorów."
slug: "/pl/docs/architecture-types/dual-audience"
locale: "pl"
canonicalId: "architecture-types/dual-audience"
canonicalSha256: "ae6f1fd3082d99af"
---

# Powierzchnia dla dwóch odbiorców {#dual-audience-surface}

ATS-V obsługuje dwie grupy odbiorców o istotnie różnych potrzebach:

- **Programiści** — oczekują zwięzłej, ergonomicznej składni,
  jednowierszowej informacji zwrotnej i szybkiej iteracji. Czytają
  i piszą kod setki razy dziennie.
- **Audytorzy** — oczekują wyczerpującego, czytelnego maszynowo
  JSON-a, wyliczalnych twierdzeń ze stabilnymi identyfikatorami
  oraz raportów jakości archiwalnej. Przeglądają ten sam kod
  podczas formalnego zatwierdzania w odstępie tygodni lub miesięcy.

Pojedyncza powierzchnia adnotacji spełniająca obie potrzeby byłaby
albo zbyt rozwlekła do codziennego użytku, albo zbyt uboga do
formalnego zatwierdzenia. ATS-V rozwiązuje tę asymetrię, renderując
*każdy artefakt dla obu odbiorców z tego samego źródła*. Ta strona
dokumentuje tę dyscyplinę.

## 1. Dwa widoki tego samego Shape {#1-two-views-of-the-same-shape}

Cog deklaruje swój `Shape` raz. Zestaw narzędzi renderuje ten Shape
oraz wywnioskowaną powierzchnię uprawnień w dwóch widokach:

### 1.1 Widok programisty — kod źródłowy {#1-1-developer-view-the-source}

```verum
@arch_module(
    lifecycle:              Lifecycle.Theorem("v3.2"),
    foundation:             Foundation.ZfcTwoInacc,
    exposes:                [Capability.Network(NetProtocol.Grpc, NetDirection.Outbound)],
    composes_with:          ["payment.fraud", "payment.audit"],
    cve_closure_C:          "payment.settlement.settle",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E:          "verum build",
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "settlement coordinator",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    },
    strict: true,
)
module payment.settlement;
```

Adnotacja jest tym, co programista czyta podczas edycji. Każde
pole ma nazwę, dla pominiętych pól opcjonalnych wartości domyślne
są niejawne, a tryb ścisły (`strict`) sprawdza obecność domknięcia
CVE oraz deklaracji CVE-AH.

### 1.2 Widok audytora — JSON {#1-2-auditor-view-the-json}

Przykładowa znormalizowana projekcja JSON tego samego skompilowanego
`Shape` (bieżący kontrakt JSON dla jednopikowego zapytania o
uprawnienia jest emitowany przez `verum arch query --at FILE --json`
i udokumentowany w [kontrakcie zapytań ATS-V-2](./ats-v2-direction.md#what-ships-today)):

```json
{
  "schema_version":  2,
  "verum_version":   "0.x.y",
  "cog":             "payment.settlement",
  "shape": {
    "lifecycle": {
      "variant":     "Theorem",
      "since":       "v3.2",
      "rank":        6,
      "cve_glyph":   "T",
      "tag":         "theorem"
    },
    "foundation":     "ZfcTwoInacc",
    "stratum":        "LFnd",
    "at_tier":        "MultiTier",
    "exposes": [
      {
        "kind":      "Network",
        "protocol":  "Grpc",
        "direction": "Outbound"
      }
    ],
    "requires":       [],
    "preserves":      [],
    "consumes":       [],
    "composes_with":  ["payment.fraud", "payment.audit"],
    "cve_closure": {
      "constructive":        "payment.settlement.settle",
      "verifiable_strategy": "Certified",
      "executable":          "verum build"
    },
    "strict":         true
  }
}
```

JSON jest tym, co pobiera audytor. Każde pole jest jawne, każda
wartość domyślna zostaje zmaterializowana, a każdy wariant niesie
powiązane metadane (rangę, glif, stabilny znacznik).

## 2. Dwa widoki tej samej diagnostyki {#2-two-views-of-the-same-diagnostic}

Poniższe przykładowe reprezentacje pokazują informacje, jakie
diagnostyka uprawnień musi zachować. Aktualne, czytelne maszynowo
zapytanie o uprawnienia jest udokumentowane w
[kontrakcie zapytań](./ats-v2-direction.md#what-ships-today).

### 2.1 Widok programisty — komunikat {#2-1-developer-view-the-message}

```text
error: [ATS-V ATS-V-AP-001] CapabilityEscalation (in `payment.settlement`): Capability/ies not declared in @arch_module(requires): network
  --> src/payment.vr:42:5
   |
42 |     core.net.tcp.connect("fraud.svc:443")
   |     ^^^^^^^^^^^^^^^^^^^^ body opens outbound TCP, but cog
   |                          does not permit it in required capabilities.
   |
note: cog declares
        @arch_module(requires: [Capability.Read(ResourceTag.Database("ledger"))])
note: Suggested fix: Add to @arch_module(requires: [..., Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)])
note: docs: https://verum-lang.org/docs/architecture-types/anti-patterns/classical/#ap-001
```

Kompaktowy, wskazujący dokładny fragment kodu, ze wskazówką
naprawczą i stabilnym odnośnikiem do dokumentacji. Programista
naprawia go w kilka sekund.

### 2.2 Widok audytora — JSON {#2-2-auditor-view-the-json}

```json
{
  "diagnostic": {
    "code":     "ATS-V-AP-001",
    "name":     "CapabilityEscalation",
    "severity": "error",
    "phase":    "arch-check",
    "stable":   true,
    "occurrence": {
      "cog":          "payment.settlement",
      "file":         "src/payment.vr",
      "line":         42,
      "column":       5,
      "span_length":  20
    },
    "predicate": {
      "kind":      "capability_escalation",
      "exercised": "Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)",
      "required":  ["Capability.Read(ResourceTag.Database(\"ledger\"))"]
    },
    "remediation": [
      "add Capability.Network(NetProtocol.Tcp, NetDirection.Outbound) to requires",
      "factor the network call into a child cog"
    ]
  }
}
```

Każde pole jest wyliczalne. Audytorzy mogą filtrować po kodzie,
cogu lub fazie, wyliczać różnice między rewizjami oraz archiwizować
JSON jako trwały zapis.

## 3. Dwa widoki tej samej bramki audytu {#3-two-views-of-the-same-audit-gate}

Polecenie `verum audit --bundle` generuje oba widoki jednocześnie
(użyj `--format json`, aby wypisać ładunek pakietu JSON bezpośrednio
na standardowe wyjście).

### 3.1 Widok programisty — podsumowanie {#3-1-developer-view-the-summary}

```text
Required gate executions completed. No bound proof evidence is asserted.
```

Pojedynczy wiersz podsumowania wraz z wierszami zaliczeń/niepowodzeń
dla poszczególnych bramek do opisu żądania PR.

### 3.2 Widok audytora — pakiet raportów {#3-2-auditor-view-the-bundle}

`verum audit --bundle` zapisuje `bundle.json` i wywołuje bazowe
programy wykonawcze bramek w katalogu `target/audit-reports/`:

```text
target/audit-reports/
├── bridge-discharge.json
├── kernel-discharged-axioms.json
├── soundness-iou.json
├── apply-graph.json
├── cross-format-roundtrip/
│   └── cross-format-roundtrip.json
├── signatures.json
├── manifest-coverage.json
├── mls-coverage.json
├── kernel-v0-roster.json
├── foundation-profiles.json
├── codegen-attestation.json
├── differential-kernel.json
├── differential-kernel-fuzz.json
├── reflection-tower.json
├── arch-discharges.json
├── counterfactual.json
├── adjunctions.json
├── yoneda.json
├── arch-corpus.json
├── proof-term-library.json
└── bundle.json           # zbiorcze potwierdzenie wykonania
```

Samodzielne flagi audytu (takie jak `--arch-coverage`,
`--framework-axioms`, `--kernel-rules`, `--kernel-recheck` oraz
`--kernel-soundness`, które emituje pliki schematów Coq i Lean w
katalogu `kernel-soundness/`) zapisują dodatkowe raporty w tym samym
katalogu przy bezpośrednim wywołaniu.

Pakiet zawiera bieżące potwierdzenia wykonania zidentyfikowane przez
uruchomienie i bramkę. Pliki poszczególnych bramek są osobnymi
diagnostykami; pakiet nie odczytuje ich jako dowodów dowodowych,
ponieważ brakuje im ścisłego powiązania wejścia z uruchomieniem.
Jego pole `l4_load_bearing` ma wartość `false`. Granicę zaufania
opisuje [protokół audytu](./audit-protocol.md).

## 4. Dyscyplina — jedno źródło, dwie reprezentacje {#4-the-discipline-one-source-two-renderings}

Trzy zasady sprawiają, że powierzchnia dla dwóch odbiorców działa:

1. **Jedno źródło prawdy.** Oba widoki są wyliczane z *tego samego*
   skompilowanego `Shape` i podsumowań wnioskowania z rozwiązanymi
   wierszami. Nie ma równoległego „formatu programisty” i „formatu
   audytora”, które mogłyby się rozjechać.
2. **Stabilne kody.** Każda diagnostyka, każdy wariant `Lifecycle`,
   każde uprawnienie i każdy antywzorzec niesie stabilny kod RFC lub
   znacznik wariantu (`ATS-V-AP-001` .. `ATS-V-AP-046`). Kody
   przetrwają zmiany redakcyjne opisów; narzędzia polegają na nich
   jako na trwałych identyfikatorach.
3. **JSON z wersjonowanym schematem.** Każdy raport czytelny
   maszynowo zawiera pole `schema_version` (lub kontrakt typu
   append-only, jak w `verum arch query --at <FILE> --json`). Zmiany schematu są
   wersjonowane jawnie, zamiast po cichu psuć narzędzia konsumujące.

Rezultat: programiści czytają zwięzły tekst, audytorzy czytają
ustrukturyzowany JSON, a oba widoki opisują *ten sam* bazowy artefakt.

## 5. Mechanizmy renderujące {#5-the-renderers}

Kompilator i CLI udostępniają obie powierzchnie odbiorców nad tymi
samymi typami jądra (`verum_kernel::arch::Shape`,
`verum_kernel::arch_anti_pattern::AntiPatternViolation` oraz
`verum_compiler::arch_query::ArchQueryReport`):

- **Powierzchnia tekstowa / dla programisty** — diagnostyki
  kompilatora emitowane przez `phase_ats_v`, kanoniczne zapisy
  `Display` dla uprawnień (które przechodzą w obie strony
  bezpośrednio do `@arch_module(...)`) oraz wyjście `--format plain`
  poleceń `verum arch check` / `catalog` / `explain` i `verum audit`
  (`verum arch query --at FILE` domyślnie wypisuje zwykły tekst i do
  wyjścia JSON używa flagi `--json`, a nie `--format`).
- **Powierzchnia JSON / dla audytora** — `--format json` w
  `verum audit` oraz `verum arch check` / `catalog` / `explain`,
  a także `verum arch query --at FILE --json`.

Obie są czystymi projekcjami na skompilowany `Shape`, wywnioskowane
wiersze oraz struktury naruszeń. Nie ma współdzielonego zmiennego
stanu renderowania: korekta formatowania w wyjściu tekstowym nie
może zmienić schematu JSON i odwrotnie.

## 6. Wzorce integracji CI {#6-ci-integration-patterns}

Dwa zalecane wzorce CI wykorzystujące podwójną powierzchnię:

### 6.1 Opis PR otrzymuje widok programisty {#6-1-pr-description-gets-the-developer-view}

```yaml
- name: Run ATS-V audit
  run: verum audit --bundle | tee audit-summary.txt

- name: Comment on PR
  uses: peter-evans/commit-comment@v3
  with:
    body-path: audit-summary.txt
```

Opis PR otrzymuje wiersz podsumowania wraz z werdyktami dla
poszczególnych bramek. Recenzenci widzą werdykt od razu.

### 6.2 Kronika audytu otrzymuje widok audytora {#6-2-audit-chronicle-gets-the-auditor-view}

```yaml
- name: Archive bundle
  uses: actions/upload-artifact@v4
  with:
    name: bundle-${{ github.sha }}
    path: target/audit-reports/
```

Ustrukturyzowany JSON jest archiwizowany dla każdego commitu.
Kronika audytu tworzy chronologiczny rejestr werdyktów projektu;
audytorzy porównują rewizje, aby zobaczyć, jak ewoluowały
twierdzenia projektu.

## 7. Dlaczego nie jeden format? {#7-why-not-a-single-format}

Naturalny instynkt projektowy podpowiada: *„dlaczego nie jeden format
z opcjonalnymi flagami szczegółowości?”* Są ku temu dwa powody:

- **Różni odbiorcy.** Flaga `--verbose` w wyjściu dla programisty
  nadal renderowałaby tekst; audytorzy potrzebują JSON-a. Flaga
  `--format json` w wyjściu JSON nie zadowoliłaby programistów;
  JSON jest zbyt rozwlekły jak na diagnostyki śródwierszowe.
- **Różne gwarancje stabilności.** Format tekstowy jest
  zoptymalizowany pod kątem czytelności dla człowieka i może być
  przeformatowywany między wydaniami (typografia, kolory, styl
  wskaźników fragmentów kodu). Format JSON jest *zablokowany
  schematem* — pola są wersjonowane lub wyłącznie dopisywane
  (append-only) i nie można ich usuwać ani zmieniać ich nazw bez
  podbicia wersji schematu.

Te dwa formaty są celowo rozdzielone *pod względem gwarancji
stabilności*. Widok programisty ewoluuje swobodnie; widok audytora
ewoluuje wyłącznie wraz z jawnym wersjonowaniem schematu.

## 7.5. Granica strefy CVE {#7-5-the-cve-zone-boundary}

Powierzchnia dla dwóch odbiorców mechanizuje **przekazywalny,
artykułowalny kontur** każdego artefaktu. Każdy artefakt wiedzy ma
część, która przetrwa przekazanie między wykonawcami bez utraty
tożsamości (**strefa CVE**), oraz część, która powstaje wyłącznie w
pracy konkretnego mistrza i nie jest przekazywalna przez instrukcję
(**poza strefą CVE**); kanoniczne rozróżnienie przedstawia
[CVE — strefa CVE a obszar poza strefą CVE](./cve/overview.md#cve-zone).

| | Strefa CVE | Poza strefą CVE |
|---|------------|-----------------|
| **Substrat** | `AnalyticDecompositional` (domyślny); ponadto artykułowalny kontur wariantów `HolisticRelational`, `ActionCentric`, `TraditionTransmitting` | Nieartykułowalna powierzchnia tych substratów — gust estetyczny, indywidualny styl, niepowtarzalne decyzje w bezprecedensowych sytuacjach |
| **Co audytuje ATS-V** | Dyscyplina uprawnień, cykl życia (`lifecycle`), domknięcie CVE, zadeklarowany cel, zadeklarowany substrat, zadeklarowane zakotwiczenie | Nic — te aspekty są prawomocne, lecz z definicji pozostają poza audytem ATS-V |
| **Przekazywalność** | Drugi wykonawca może odtworzyć artefakt na podstawie zadeklarowanego `Shape` i udokumentowanej procedury | Odtworzenie wymaga pracy indywidualnego mistrzostwa; nie da się go wywieść z samego artefaktu |
| **Postawa dojrzałej praktyki** | Rozróżnia to, co przekazywalne (strefa CVE), od tego, co związane z mistrzostwem (poza strefą CVE), i nie miesza tych rejestrów | — |

Cog rzemieślniczy, którego zadeklarowany cykl życia to `[T]`
Theorem, musi mieć w pełni domkniętą strefę CVE (protokół,
mierzalne znaczniki, powierzchnia certyfikacji). Aspekty leżące poza
strefą CVE (indywidualne wyczucie czasu mistrza, unikalna kalibracja
estetyczna) są **prawomocne**, lecz nie podlegają audytowi ATS-V.
Powierzchnia dla dwóch odbiorców renderuje wyłącznie strefę CVE —
widok audytora nie jest ułomny, gdy pomija nieartykułowalne
mistrzostwo; jest poprawnie ograniczony.

Mieszanie obu rejestrów — deklarowanie `[T]`, gdy tożsamość
artefaktu faktycznie znajduje się poza strefą CVE — wyzwala
[`AP-038 ImplicitSubstrate`](./anti-patterns/articulation.md#ap-038)
(jeśli pominięto substrat) lub
[`AP-035 InterpretationInMatureCorpus`](./anti-patterns/articulation.md#ap-035)
(jeśli artefakt jest po cichu na poziomie `[I]` mimo deklaracji `[T]`).

## 8. Odsyłacze {#8-cross-references}

- [Protokół audytu](./audit-protocol.md) — mechanizm uruchamiający
  bramki i wytwarzający oba widoki.
- [Kontrakt zapytań ATS-V-2](./ats-v2-direction.md#what-ships-today) —
  czytelny maszynowo kontrakt `verum arch query --at <FILE> --json`.
- [Przegląd antywzorców](./anti-patterns/overview.md) — katalog
  46 wzorców, których diagnostyki są renderowane podwójnie.
- [Autoaplikacja](./self-application.md) — samozaświadczenie
  ATS-V, również renderowane podwójnie.
- [Przegląd CVE — ujawnienie substratu poznawczego](./cve/overview.md#substrate-disclosure)
  — prymityw specyfikacji wyznaczający granicę strefy CVE.
