---
sidebar_position: 14
title: "Zwei-Zielgruppen-Oberfläche"
description: "Jedes ATS-V-Artefakt wird gleichzeitig für zwei Zielgruppen aufbereitet: knappe Entwicklerergonomie und erschöpfende maschinenlesbare Auditoren-Oberfläche."
slug: "/de/docs/architecture-types/dual-audience"
locale: "de"
canonicalId: "architecture-types/dual-audience"
canonicalSha256: "ae6f1fd3082d99af"
---

# Zwei-Zielgruppen-Oberfläche {#dual-audience-surface}

ATS-V bedient zwei Zielgruppen mit grundlegend verschiedenen Anforderungen:

- **Entwickler** — wünschen sich eine knappe, ergonomische Syntax,
  einzeiliges Feedback und schnelle Iteration. Sie lesen und schreiben
  Code hunderte Male am Tag.
- **Auditoren** — wünschen sich erschöpfendes, maschinenlesbares JSON,
  aufzählbare Aussagen mit stabilen Bezeichnern und archivierungsfähige
  Berichte. Sie prüfen denselben Code bei Abnahme-Ereignissen im Abstand
  von Wochen oder Monaten.

Eine einzige Annotationsoberfläche, die beiden Bedürfnissen gerecht
wird, wäre für den täglichen Gebrauch entweder zu ausführlich oder für
eine Abnahme zu dünn. ATS-V löst diese Asymmetrie, indem *jedes Artefakt
aus derselben Quelle für beide Zielgruppen aufbereitet wird*. Diese Seite
dokumentiert diese Disziplin.

## 1. Zwei Sichten auf dasselbe Shape {#1-two-views-of-the-same-shape}

Ein Cog deklariert sein `Shape` genau einmal. Die Toolchain bereitet das
Shape und seine inferierte Capability-Oberfläche in zwei Sichten auf:

### 1.1 Entwicklersicht — der Quelltext {#1-1-developer-view-the-source}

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

Diese Annotation ist es, was der Entwickler beim Bearbeiten liest. Jedes
Feld ist benannt, für ausgelassene optionale Felder gelten implizite
Standardwerte, und der Strict-Modus prüft, ob CVE-Closure- und
CVE-AH-Deklarationen vorhanden sind.

### 1.2 Auditorensicht — das JSON {#1-2-auditor-view-the-json}

Eine illustrative normalisierte JSON-Projektion desselben kompilierten
`Shape` (der produktive JSON-Vertrag der Einzeldatei-Capability-Abfrage
wird über `verum arch query --at FILE --json` ausgegeben und ist im
[ATS-V-2-Abfragevertrag](./ats-v2-direction.md#what-ships-today)
dokumentiert):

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

Dieses JSON konsumiert der Auditor. Jedes Feld ist explizit, jeder
Standardwert wird materialisiert, und jede Variante trägt ihre
zugehörigen Metadaten (Rang, Glyphe, stabiles Tag).

## 2. Zwei Sichten auf dieselbe Diagnose {#2-two-views-of-the-same-diagnostic}

Die folgenden illustrativen Darstellungen zeigen die Informationen, die
eine Capability-Diagnose bewahren muss. Die aktuelle maschinenlesbare
Capability-Abfrage ist im [Abfragevertrag](./ats-v2-direction.md#what-ships-today)
dokumentiert.

### 2.1 Entwicklersicht — die Meldung {#2-1-developer-view-the-message}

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

Kompakt, mit präziser Span-Markierung, Behebungshinweis und stabilem
Dokumentationslink. Der Entwickler behebt das Problem in Sekunden.

### 2.2 Auditorensicht — das JSON {#2-2-auditor-view-the-json}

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

Jedes Feld ist aufzählbar. Auditoren können nach Code, nach Cog oder
nach Phase filtern, Deltas über Revisionen hinweg berechnen und das
JSON als dauerhaften Beleg archivieren.

## 3. Zwei Sichten auf dasselbe Audit-Gate {#3-two-views-of-the-same-audit-gate}

`verum audit --bundle` erzeugt beide Sichten gleichzeitig (verwenden Sie
`--format json`, um die JSON-Bundle-Nutzlast direkt auf stdout auszugeben).

### 3.1 Entwicklersicht — die Zusammenfassung {#3-1-developer-view-the-summary}

```text
Required gate executions completed. No bound proof evidence is asserted.
```

Eine einzige Zusammenfassungszeile neben den Pass/Fail-Zeilen pro Gate
für die PR-Beschreibung.

### 3.2 Auditorensicht — das Bundle {#3-2-auditor-view-the-bundle}

`verum audit --bundle` schreibt `bundle.json` und ruft die
zugrundeliegenden Gate-Runner unter `target/audit-reports/` auf:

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
└── bundle.json           # aggregierter Ausführungsbeleg
```

Eigenständige Audit-Flags (wie `--arch-coverage`, `--framework-axioms`,
`--kernel-rules`, `--kernel-recheck` sowie `--kernel-soundness`, das
Coq- und Lean-Schemadateien unter `kernel-soundness/` ausgibt) schreiben
bei direktem Aufruf zusätzliche Berichte in dasselbe Verzeichnis.

Das Bundle enthält aktuelle Ausführungsbelege, identifiziert nach Lauf
und Gate. Einzelne Gate-Dateien sind separate Diagnosen; das Bundle liest
sie nicht als Beweisevidenz, da ihnen eine exakte Eingabe-/Laufbindung
fehlt. Sein Feld `l4_load_bearing` ist `false`. Siehe das
[Audit-Protokoll](./audit-protocol.md) für die Vertrauensgrenze.

## 4. Die Disziplin — eine Quelle, zwei Darstellungen {#4-the-discipline-one-source-two-renderings}

Drei Prinzipien lassen die Zwei-Zielgruppen-Oberfläche funktionieren:

1. **Eine Quelle der Wahrheit.** Beide Sichten werden aus *demselben*
   kompilierten `Shape` und denselben zeilenaufgelösten
   Inferenzzusammenfassungen berechnet. Es gibt kein paralleles
   „Entwicklerformat“ und „Auditorenformat“, die auseinanderdriften
   könnten.
2. **Stabile Codes.** Jede Diagnose, jeder `Lifecycle`, jede Capability
   und jedes Anti-Pattern trägt einen stabilen RFC-Code oder ein
   Varianten-Tag (`ATS-V-AP-001` .. `ATS-V-AP-046`). Die Codes überdauern
   Umformulierungen der Prosa; Werkzeuge stützen sich auf sie als
   dauerhafte Bezeichner.
3. **Schemaversioniertes JSON.** Jeder maschinenlesbare Bericht trägt ein
   Feld `schema_version` (oder einen Append-only-Vertrag wie in
   `verum arch query --at <FILE> --json`). Schemaänderungen werden explizit
   versioniert, statt nachgelagerte Konsumenten stillschweigend zu brechen.

Das Ergebnis: Entwickler lesen knappen Text, Auditoren lesen
strukturiertes JSON, und beide Sichten beschreiben *dasselbe*
zugrundeliegende Artefakt.

## 5. Die Renderer {#5-the-renderers}

Compiler und CLI stellen beide Zielgruppenoberflächen über denselben
Kernel-Typen bereit (`verum_kernel::arch::Shape`,
`verum_kernel::arch_anti_pattern::AntiPatternViolation` und
`verum_compiler::arch_query::ArchQueryReport`):

- **Plain- / Entwickleroberfläche** — von `phase_ats_v` ausgegebene
  Compilerdiagnosen, kanonische `Display`-Schreibweisen für Capabilities
  (die sich direkt wieder in `@arch_module(...)` einfügen lassen) sowie
  die Ausgabe mit `--format plain` von `verum arch check` / `catalog` /
  `explain` und `verum audit` (`verum arch query --at FILE` gibt
  standardmäßig Plain-Text aus und verwendet `--json`, nicht `--format`,
  für die JSON-Ausgabe).
- **JSON- / Auditorenoberfläche** — `--format json` in `verum audit`
  sowie `verum arch check` / `catalog` / `explain`, zuzüglich
  `verum arch query --at FILE --json`.

Beide sind reine Projektionen über dem kompilierten `Shape`, inferierten
Zeilen und Verstoß-Strukturen. Es gibt keinen gemeinsam genutzten
veränderlichen Darstellungszustand: Eine Formatierungsanpassung in der
Plain-Ausgabe kann das JSON-Schema nicht verändern und umgekehrt.

## 6. CI-Integrationsmuster {#6-ci-integration-patterns}

Zwei empfohlene CI-Muster, welche die duale Oberfläche nutzen:

### 6.1 Die PR-Beschreibung erhält die Entwicklersicht {#6-1-pr-description-gets-the-developer-view}

```yaml
- name: Run ATS-V audit
  run: verum audit --bundle | tee audit-summary.txt

- name: Comment on PR
  uses: peter-evans/commit-comment@v3
  with:
    body-path: audit-summary.txt
```

Die PR-Beschreibung erhält die Zusammenfassungszeile sowie die Urteile
pro Gate. Gutachter erfassen das Gesamturteil auf einen Blick.

### 6.2 Die Audit-Chronik erhält die Auditorensicht {#6-2-audit-chronicle-gets-the-auditor-view}

```yaml
- name: Archive bundle
  uses: actions/upload-artifact@v4
  with:
    name: bundle-${{ github.sha }}
    path: target/audit-reports/
```

Das strukturierte JSON wird pro Commit archiviert. Die Audit-Chronik
bildet eine chronologische Aufzeichnung der Projekturteile; Auditoren
vergleichen Revisionen, um nachzuvollziehen, wie sich die Aussagen des
Projekts entwickelt haben.

## 7. Warum kein einheitliches Format? {#7-why-not-a-single-format}

Ein naheliegender Entwurfsinstinkt lautet: *„Warum nicht ein einziges
Format mit optionalen Ausführlichkeits-Flags?“* Dafür gibt es zwei Gründe:

- **Unterschiedliche Konsumenten.** Ein Flag `--verbose` bei der
  Entwicklerausgabe würde weiterhin Text ausgeben; Auditoren benötigen
  JSON. Ein Flag `--format json` bei der JSON-Ausgabe würde Entwickler
  nicht zufriedenstellen; das JSON ist für Inline-Diagnosen zu ausführlich.
- **Unterschiedliche Stabilitätsgarantien.** Das Textformat ist auf
  menschliche Lesbarkeit optimiert und kann zwischen Releases neu
  formatiert werden (Typografie, Farben, Stil der Span-Markierungen). Das
  JSON-Format ist *schemagebunden* — Felder sind versioniert oder
  append-only und können nicht ohne Erhöhung der Schemaversion entfernt
  oder umbenannt werden.

Die beiden Formate sind bewusst *in ihren Stabilitätsgarantien* getrennt.
Die Entwicklersicht entwickelt sich frei weiter; die Auditorensicht
entwickelt sich ausschließlich über explizite Schemaversionierung.

## 7.5. Die Grenze der CVE-Zone {#7-5-the-cve-zone-boundary}

Die Zwei-Zielgruppen-Oberfläche mechanisiert die **übertragbare
artikulierbare Kontur** jedes Artefakts. Jedes Wissensartefakt besitzt
einen Teil, der die Übertragung zwischen Ausführenden ohne
Identitätsverlust übersteht (die **CVE-Zone**), und einen Teil, der nur
im Schaffen eines einzelnen Meisters entsteht und nicht durch Anweisung
übertragbar ist (**außerhalb der CVE-Zone**); siehe
[CVE — CVE-Zone vs. außerhalb der CVE-Zone](./cve/overview.md#cve-zone)
für die kanonische Unterscheidung.

| | CVE-Zone | Außerhalb der CVE-Zone |
|---|----------|------------------------|
| **Substrat** | `AnalyticDecompositional` (Standard); sowie die artikulierbare Kontur von `HolisticRelational`, `ActionCentric`, `TraditionTransmitting` | Die nicht artikulierbare Oberfläche dieser Substrate — ästhetisches Gespür, idiosynkratischer Stil, einmalige Entscheidungen in präzedenzlosen Situationen |
| **Was ATS-V auditiert** | Capability-Disziplin, Lifecycle, CVE-Closure, deklarierter Zweck, deklariertes Substrat, deklarierte Verankerung | Nichts — diese Aspekte sind legitim, liegen aber konstruktionsbedingt außerhalb des ATS-V-Audits |
| **Übertragbarkeit** | Ein zweiter Ausführender kann das Artefakt aus dem deklarierten `Shape` und dem dokumentierten Verfahren reproduzieren | Die Reproduktion erfordert individuelle Meisterschaftsarbeit; nicht allein aus dem Artefakt ableitbar |
| **Haltung reifer Praxis** | Weiß, was übertragbar ist (CVE-Zone) und was meisterschaftsgebunden ist (außerhalb der CVE-Zone), und vermengt die Register nicht | — |

Ein Handwerks-Cog, dessen deklarierter Lifecycle `[T]` Theorem lautet,
muss seine CVE-Zone vollständig geschlossen haben (das Protokoll, die
messbaren Marker, die Zertifizierungsoberfläche). Aspekte außerhalb der
CVE-Zone (das idiosynkratische Timing des Meisters, die einzigartige
ästhetische Kalibrierung) sind **legitim**, unterliegen aber nicht dem
ATS-V-Audit. Die Zwei-Zielgruppen-Oberfläche stellt ausschließlich die
CVE-Zone dar — die Auditorensicht ist nicht mangelhaft, wenn sie
nicht artikulierbare Meisterschaft ausspart; sie ist korrekt begrenzt.

Die Vermengung beider Register — `[T]` zu beanspruchen, obwohl die
Identität des Artefakts tatsächlich außerhalb der CVE-Zone liegt — löst
[`AP-038 ImplicitSubstrate`](./anti-patterns/articulation.md#ap-038)
(falls das Substrat weggelassen wurde) oder
[`AP-035 InterpretationInMatureCorpus`](./anti-patterns/articulation.md#ap-035)
(falls das Artefakt trotz des `[T]`-Anspruchs stillschweigend `[I]` ist)
aus.

## 8. Querverweise {#8-cross-references}

- [Audit-Protokoll](./audit-protocol.md) — der Gate-Runner, der beide
  Sichten erzeugt.
- [ATS-V-2-Abfragevertrag](./ats-v2-direction.md#what-ships-today) —
  der maschinenlesbare Vertrag von `verum arch query --at <FILE> --json`.
- [Anti-Pattern-Übersicht](./anti-patterns/overview.md) — der
  46-Muster-Katalog, dessen Diagnosen dual aufbereitet werden.
- [Selbstanwendung](./self-application.md) — die Selbstattestierung von
  ATS-V, ebenfalls dual aufbereitet.
- [CVE-Übersicht — Offenlegung des kognitiven Substrats](./cve/overview.md#substrate-disclosure)
  — das Spezifikationsprimitiv, das die CVE-Zone begrenzt.
