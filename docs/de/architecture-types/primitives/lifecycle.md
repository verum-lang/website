---
sidebar_position: 5
title: "Lifecycle — CVE-7-Symbol-Taxonomie"
description: "Wie Verum die Reife jedes Architekturartefakts kodiert: neun Varianten, abgebildet auf die sieben kanonischen CVE-Glyphen."
slug: "/de/docs/architecture-types/primitives/lifecycle"
locale: "de"
canonicalId: "architecture-types/primitives/lifecycle"
canonicalSha256: "c7cc88da55b2c27d"
---

# Lifecycle — CVE-7-Symbol-Taxonomie {#lifecycle-cve-7-symbol-taxonomy}

Jedes Verum-Cog deklariert sein `Shape.lifecycle` — die Position des
Artefakts in der
[Sieben-Symbol-Taxonomie von CVE](../cve/seven-symbols.md). Die
Deklaration wird von der Audit-Maschinerie, vom Linter, vom
Anti-Pattern-Katalog des Compilers sowie von der dualen
Ausgabeoberfläche gelesen, die sowohl entwicklerorientierte als auch
prüferorientierte Ansichten erzeugt.

Diese Seite ist die operative Referenz. Für die konzeptionelle
Idee hinter den sieben Symbolen lesen Sie
[CVE — Konstruktiv / Verifizierbar / Ausführbar](../cve/overview.md);
für die kanonische Glyphentabelle lesen Sie
[CVE — sieben kanonische Symbole](../cve/seven-symbols.md). Diese
Seite setzt beides voraus.

## 1. Die Lifecycle-Variante {#1-the-lifecycle-variant}

```verum
public type ConfidenceLevel is
    | Low | Medium | High;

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

Neun Varianten — sieben davon sind die kanonischen CVE-Glyphen; zwei
(`Plan` und `Obsolete`) sind ATS-V-Legacy-Varianten, die aus
Gründen der Abwärtskompatibilität beibehalten werden.

| Variante | CVE-Glyphe | Rang | In reifem Korpus zulässig? |
|----------|------------|------|----------------------------|
| `Theorem(since)` | `[T]` | 6 | ja |
| `Definition` | `[D]` | 5 | ja |
| `Conditional(conditions)` | `[C]` | 5 | ja |
| `Postulate(citation)` | `[P]` | 4 | ja |
| `Plan(target_completion)` | (Legacy) | 3 | nicht empfohlen |
| `Hypothesis(confidence)` | `[H]` | 2 | nur mit `@plan(...)` |
| `Interpretation(reason)` | `[I]` | 1 | nein — im Strict-Modus beanstandet |
| `Retracted(reason, repl)` | `[✗]` | 0 | nein — Zitation erzeugt Fehler |
| `Obsolete(reason, repl)` | (Legacy) | 0 | nein — vor Entfernung ersetzen |

## 2. Deklarationsorte {#2-declaration-sites}

Ein Cog deklariert `Lifecycle` exakt einmal, im Attribut
`@arch_module(...)` auf seiner Anweisung `module …;`:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Theorem("v1.0"),
)
module my_app.checkout;
```

Zwei Folgerungen:

1. **Ein Lifecycle pro Cog.** Lifecycle ist kein funktionsbezogenes
   Attribut. Granularität auf Funktionsebene wird über
   `@verify(strategy)` (die Verifikationsleiter) sowie über die Makros
   `@plan(...)` / `@retracted(...)` ausgedrückt, die Deklarationen
   innerhalb eines ansonsten reifen Cogs umschließen.
2. **Lifecycle ist in Cogs mit `strict: true` verpflichtend.** Ein
   Cog, das `strict: true` setzt, *muss* einen Lifecycle deklarieren.
   Der Standardwert (wenn `strict` weggelassen wird oder `false` ist)
   behandelt einen fehlenden Lifecycle als
   `Lifecycle.Plan("unspecified")` — ein permissiver Standardwert,
   der für laufende Entwicklung geeignet ist.

## 3. Lifecycle-Ordnung und Zitationsdisziplin {#3-lifecycle-ordering-and-citation-discipline}

Die Halbordnung auf `Lifecycle` ist im Typsystem *tragend*. Das
Anti-Pattern
[`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009)
erzwingt eine einzige Regel:

> Ein Cog mit einem Lifecycle vom Rang R darf nur Cogs mit einem
> Lifecycle vom Rang ≥ R zitieren.

Mit anderen Worten: Ein `[T]` Theorem-Cog darf `[T]`-, `[D]`-,
`[C]`- und `[P]`-Cogs zitieren — aber *keine* `[H]`-, `[I]`- oder
`[✗]`-Cogs. Diese Disziplin stellt sicher, dass „reife Artefakte von
reifen Artefakten abhängen“; ein `[T]`-Cog, das ein `[H]`
Hypothesis-Cog zitiert, ist faktisch nur so stark wie ein `[H]`, der
Entwickler behauptet aber, es sei `[T]` — der Typprüfer weist die
Inkonsistenz zurück.

Ein häufiger Fallstrick: *transitive* Lifecycle-Regression. Ein
`[T]`-Cog importiert ein `[D]` Definition-Cog, das selbst ein `[H]`
Hypothesis-Cog importiert. Die direkte Beziehung ist zulässig
(`[T] → [D]`, beide Rang ≥ 5), aber die transitive Kette offenbart,
dass das `[T]` letztlich auf einem `[H]` ruht. Das Anti-Pattern
[`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024)
durchläuft den Importgraphen und meldet die Kette.

## 4. Operativer Leitfaden nach Variante {#4-variant-by-variant-operational-guide}

Jede Variante besitzt eine empfohlene Disziplin dafür, *wann sie
einzusetzen ist*, *welche zusätzlichen Attribute hinzuzufügen sind*
und *wie sie reift*.

### 4.1 `Theorem(since: Text)` — `[T]` {#4-1-theorem-since-text-t}

**Wann:** Das Cog ist vollständig bewiesen, jede öffentliche Funktion
trägt `@verify(certified)` (oder stärker), und der Beweiskorpus wurde
durch den vertrauenswürdigen Kernel erneut geprüft.

**Begleitattribute:** `@verify(certified)` auf jeder öffentlichen
Funktion; optional `@framework(...)`-Marker für zitierte Axiome. Im
**Strict-Modus** MUSS das Cog außerdem deklarieren:

- `declarations.purpose: Some(Purpose { ... })` — deklarierte
  Schwellenwerte, die das Audit begrenzen
  ([`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)).
- `declarations.substrate: Some(CognitiveSubstrate.AnalyticDecompositional)` —
  Offenlegung des kognitiven Substrats
  ([`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)).
- `declarations.anchoring: Some(FormalAnchoring.CurryHowardLawvere)` —
  nur erforderlich, wenn `Foundation` **außerhalb** der CHL-Domäne
  `{ZfcTwoInacc, Cic, Mltt, Hott, Cubical, Eff}` liegt
  ([`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)).

**Der Sinn der E-Achse.** Ein `[T]` Theorem erfordert E im Sinne von
**`StructuralReadiness`**, gemäß
[cve-architecture spec §2.3.0](../cve/three-axes.md#three-senses).
„Läuft aktuell in der Produktion“ und „lief in der Vergangenheit“ sind
benachbarte, aber verschiedene Konzepte; sie zu vermischen ist eine
Registerkollision.

**Durchsetzung.** Das Deklarieren von `Theorem(…)` ohne ein
vollständig abgeschlossenes CVE-Tripel ist **unabhängig vom
`strict`-Flag ein Compile-Fehler** — [`AP-010
CveIncomplete`](../anti-patterns/classical.md#ap-010) greift auf
Fehlerstufe, weil `[T]` eine unbedingte CVE⁺-Verpflichtung ist.
Deshalb verwenden die Header der Standardbibliothek selbst
standardmäßig `Definition`: Ein Modul, das seine Schnittstelle
definiert und keinen Beweis beansprucht, erklärt dies auch so und
steigt nur gemeinsam mit den Nachweisen, die der Status benennt, auf
`Postulate` / `Conditional` / `Theorem` auf.

**Reifepfad:** keiner — `[T]` ist der Endstatus. Um ein `[T]`
*zurückzuziehen*, wechseln Sie zu
`Retracted("reason", Some(replacement))`.

**Beispiel:**

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v2.1"),
    strict: true,
    declarations: ShapeDeclarations {
        purpose: Some(Purpose {
            role: "AEAD primitive: integrity + confidentiality for the payment cog graph",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate: Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring: Some(FormalAnchoring.CurryHowardLawvere),
        e_sense: Some(ExecutabilitySense.StructuralReadiness),
    },
)
module my_app.crypto.poly1305;

@verify(certified)
public fn mac(key: Key32, msg: &Bytes) -> Tag16
    where ensures (verify_mac(key, msg, result) == true)
{ … }
```

### 4.2 `Definition` — `[D]` {#4-2-definition-d}

**Wann:** Das Cog legt eine *Grenze* fest — Typen, Einträge der
Capability-Ontologie, Konfigurationskonstanten. Es gibt kein Theorem
zu beweisen; die Definitionen SIND der Inhalt.

**Begleitattribute:** `@derive(...)` für Trait-Ableitungen, `@repr(C)`
für FFI-relevante Records.

**Reifepfad:** keiner — `Definition` ist terminal. Wenn die Grenze
eines Beweises bedarf (z. B. Erfüllbarkeit von Verfeinerungen), steigt
das Cog zu `Theorem` auf, sobald die Beweise hinzugefügt wurden.

**Beispiel:**

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.config.types;

public type DatabaseUrl is Text { self.starts_with("postgres://") };
public type Port        is Int { 1 <= self && self <= 65535 };
public type MaxRetries  is Int { 0 <= self && self <= 100 };
```

### 4.3 `Conditional(conditions: List<Text>)` — `[C]` {#4-3-conditional-conditions-list-c}

**Wann:** Das Cog ist *unter den aufgeführten Annahmen* vollständig
bewiesen. Außerhalb dieser Annahmen ist das Cog undefiniert. Nützlich,
wenn sich der Beweis auf externe Invarianten stützt (OS-Garantien,
Hardwareverhalten, kryptographische Standards).

**Begleitattribute:** `@verify(formal)` ist typisch;
`@condition(...)`-Marker können einzelne Bedingungen an Aufrufstellen
heften.

**Reifepfad:** die Bedingungen entlasten (Übergang zu `[T]`) oder auf
`[H]` herabstufen, falls die Bedingungen nicht erfüllt werden können.

**Beispiel:**

```verum
@arch_module(
    lifecycle: Lifecycle.Conditional([
        "host platform is POSIX-compliant",
        "fs.realpath returns a canonical path",
        "process has CWD permissions on the target tree",
    ]),
)
module my_app.fs.canonical;
```

### 4.4 `Postulate(citation: Text)` — `[P]` {#4-4-postulate-citation-text-p}

**Wann:** Das Cog wird *ohne* internen Beweis angenommen, gestützt auf
eine externe Zitation: ein begutachtetes Paper, ein veröffentlichter
Beweiskorpus oder ein Kernel-Entlastungsaxiom.

**Begleitattribute:** `@framework(name, "citation")` oder
`@kernel_discharge` sind verpflichtend; das Audit-Gate listet sie
auf.

**Reifepfad:** typischerweise terminal. Um ein Postulat zu
„internalisieren“ (externes Vertrauen durch einen internen Beweis zu
ersetzen), steigen Sie zu `[C]` oder `[T]` auf und entfernen die
Framework-Zitation.

**Beispiel:**

```verum
@arch_module(
    lifecycle: Lifecycle.Postulate(
        "Joux 2009 · 'Algorithmic Cryptanalysis' · Theorem 4.2"
    ),
)
@framework(joux_2009, "Theorem 4.2 — generic group lower bound")
module my_app.crypto.security_arguments;
```

### 4.5 `Plan(target_completion: Text)` — *(Legacy)* {#4-5-plan-targetcompletion-text-legacy}

**Wann:** zugesagte Arbeit, noch nicht implementiert. Unterscheidet
sich von `[P]` Postulate (das eine belegende Zitation trägt).

**Warum beibehalten.** Cogs im bestehenden Korpus zitieren bereits
`Plan(...)`-Lifecycle-Einträge; das Entfernen der Variante würde diese
Zitationen brechen. Sie wird als Legacy-Form beibehalten, bis ein
künftiges RFC `Plan` in `Hypothesis(...)` plus das Attribut
`@plan(...)` überführt.

**Ersetzungsempfehlung.** Neuer Code SOLLTE
`Hypothesis(ConfidenceLevel.X)` plus `@plan(target: "...",
milestones: [...])` bevorzugen — dieselbe Absicht („zugesagt, aber
nicht implementiert“), ausgedrückt über das kanonische Reifungspaar.

**Behandlung im Audit.** Lint-Warnung, kein Fehler. Das Audit-Gate
kennzeichnet `Plan(...)`-Deklarationen in der Ausgabe des
Audit-Bundles als „legacy“, blockiert aber kein Release. Für Cogs mit
dokumentiertem Migrationsplan existiert ein cog-bezogenes Opt-out
`@suppress("legacy_lifecycle")`.

**Begleitattribute:** `@plan(target: "...", milestones: [...])`.

### 4.6 `Hypothesis(confidence: ConfidenceLevel)` — `[H]` {#4-6-hypothesis-confidence-confidencelevel-h}

**Wann:** Spekulation. Das Cog befindet sich im aktiven Entwurf, noch
keine Implementierung, kein Beweis, keine Tests. MUSS einen
Reifungsplan tragen; eine Hypothese ohne `@plan(...)`-Attribut ist
[`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034).

**Begleitattribute:** `@plan(target: ..., milestones: [...])`.

**Reifepfad:** Wenn das Cog reift, Übergang zu:

- `Conditional(...)`, sobald der Beweis unter Hypothesen vorliegt, oder
- `Theorem(...)`, sobald der Beweis unbedingt vorliegt, oder
- `Retracted(...)`, falls sich die Annahme nicht bestätigt.

**Beispiel:**

```verum
@arch_module(lifecycle: Lifecycle.Hypothesis(ConfidenceLevel.Medium))
@plan(
    target:     "v0.5",
    milestones: ["spec drafted", "POC built", "verified", "shipped"],
)
module my_app.experimental.zk_proof;
```

### 4.7 `Interpretation(reason: Text)` — `[I]` {#4-7-interpretation-reason-text-i}

**Wann:** Das Cog wurde niedergeschrieben, aber weder realisiert,
noch geprüft, noch extrahiert. *Nur für den Übergang*. Ein reifer
Korpus enthält null `[I]`-Einträge — jede Interpretation muss
entweder in einen höheren Status reifen oder vor Auslieferung des
Korpus entfernt werden.

Im Modus `strict: true` löst eine `Interpretation`-Annotation
[`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035)
aus.

**Reifepfad:** Herauswechseln, sobald das Artefakt C-, V- oder
E-Inhalt gewinnt.

**Warum es sie überhaupt gibt:** Während der Exploration werden manche
Artefakte niedergeschrieben, bevor irgendetwas von C/V/E realisiert
ist. Den Status `[I]` statt „todo“ oder „draft“ zu benennen, erzwingt
einen expliziten Übergang statt stillen Verfalls.

### 4.8 `Retracted(reason: Text, replacement: Maybe<Text>)` — `[✗]` {#4-8-retracted-reason-text-replacement-maybe}

**Wann:** Das Artefakt wurde bewusst zurückgezogen — widerlegt,
als veraltet markiert, aus dem Geltungsbereich entfernt. Der Eintrag
wird als *Negativbeispiel* in der Audit-Chronik aufbewahrt.

Das Zitieren eines `[✗]`-Cogs erzeugt einen Compile-Zeit-Fehler
([`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033)).

**Begleitattribute:** `@retracted_as_of(date: "YYYY-MM-DD")` pinnt
optional das Rückzugsdatum für die Audit-Chronologie.

**Beispiel:**

```verum
@arch_module(
    lifecycle: Lifecycle.Retracted(
        "weak primitive — deprecated by NIST SP 800-131A",
        Some("my_app.crypto.aes256_gcm"),
    ),
)
@retracted_as_of(date: "2024-03-15")
module my_app.crypto.des_legacy;
```

### 4.9 `Obsolete(reason: Text, replacement: Maybe<Text>)` — *(Legacy)* {#4-9-obsolete-reason-text-replacement-maybe-legacy}

**Wann:** zur Entfernung vorgemerkt. *Weniger* streng als `[✗]`
`Retracted`: Das Artefakt funktioniert noch, soll aber ersetzt
werden.

**Warum beibehalten.** Eine gestufte Entfernungs-Lifecycle-Phase ist
tatsächlich nützlich — `Retracted` heißt „nicht zitieren“, `Obsolete`
heißt „noch aufrufbar, aber künftig den Ersatz zitieren“. Bestehende
Cogs nutzen `Obsolete` für sanfte Migrationspfade, bei denen es
unpraktikabel wäre, Aufrufer in einem einzigen Release zu brechen.
Beibehalten, bis ein künftiges RFC `Obsolete` in `Retracted` mit
einer `@migration_window(release: "...")`-Annotation überführt.

**Ersetzungsempfehlung.** Neuer Code SOLLTE für explizite Rückzüge
`Retracted(reason, Some(replacement))` bevorzugen. Für
Migrationspfade, bei denen das Artefakt vor der endgültigen
Entfernung für einen oder mehrere Release-Zyklen aufrufbar bleiben
muss, dokumentieren Sie das Fenster explizit im Feld `reason` und
verwenden `Retracted(...)` mit dem Zeiger auf den Ersatz — die
meisten Konsumenten lesen `reason` und migrieren.

**Behandlung im Audit.** Lint-Warnung, kein Fehler. Cogs, die
`Obsolete(...)` deklarieren, werden im Abschnitt `legacy_status` des
Audit-Bundles aufgeführt; das Audit-Gate gibt eine Warnung aus,
blockiert das Release jedoch nicht. Das Zitieren eines
`Obsolete(...)`-Cogs ist zur Compile-Zeit erlaubt (anders als
`Retracted`, das AP-033 auslöst).

## 5. Zusammenfassung der Compile-Zeit-Prüfungen {#5-compile-time-checks-summary}

Der Verum-Compiler erzwingt die folgenden Lifecycle-bezogenen
Prüfungen:

| Prüfung | Anti-Pattern | Wann sie greift |
|---------|--------------|-----------------|
| Zitierendes Cog hat niedrigeren Rang als zitiertes | [`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009) | direkte Zitation |
| Zitationskette legt ein Glied mit niedrigem Rang frei | [`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024) | transitiver Durchlauf |
| Zitieren eines `[✗]`-Cogs | [`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033) | direkte Zitation |
| `[H]` Hypothesis ohne `@plan` | [`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034) | Deklarationsort |
| `[I]` Interpretation bei `strict: true` | [`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035) | Deklarationsort |
| Lifecycle fehlt bei `strict: true`-Cog | `ATS-V-LIFECYCLE-MISSING` (Deklarationsfehler) | Deklarationsort |
| `Lifecycle.Theorem`-Cog, dessen Rumpf `@verify(...)` fehlt | `ATS-V-LIFECYCLE-UNDERSPECIFIED` | Deklarationsort |

Alle diese Prüfungen werden zur *Compile-Zeit* ausgegeben. Es
entstehen keine Laufzeitkosten.

## 6. Auflistung zur Audit-Zeit {#6-audit-time-enumeration}

`verum audit --arch-corpus` listet jedes annotierte Cog mit seiner
CVE-Glyphe, seinem Rang und seinem Zitationsgraphen auf. Die Ausgabe
eignet sich zur Archivierung in Audit-Chroniken:

```
$ verum audit --arch-corpus

corpus: 267 annotated cogs
  [T] Theorem        : 89   (33%)
  [D] Definition     : 121  (45%)
  [C] Conditional    : 31   (11%)
  [P] Postulate      : 17   (6%)
  Plan (legacy)      : 4    (1%)
  [H] Hypothesis     : 4    (1%)
  [I] Interpretation : 0    (0%)  ✓ mature corpus
  [✗] Retracted      : 1    (0%)
  Obsolete (legacy)  : 0    (0%)

regression edges: 0   (✓ Lifecycle poset honoured)
retracted citations: 0   (✓ no [✗] cited)

audit duration: 1.4s
```

Das Abzeichen „mature corpus“ erscheint, wenn die Anzahl von `[I]`
null beträgt. Eine `[I]`-Anzahl ungleich null führt im Modus `strict`
zu einem Build-Fehler; im permissiven Modus ist sie ein Hinweis.

## 7. Programmatischer Zugriff {#7-programmatic-access}

Die Variante `Lifecycle` stellt zwei Methoden bereit, die von der
Audit-Pipeline und vom Tooling genutzt werden:

- `lifecycle.tag()` — gibt eine stabile Zeichenkette mit einem
  einzelnen Token zurück (`"theorem"`, `"definition"`,
  `"conditional"`, `"postulate"`, `"plan"`, `"hypothesis"`,
  `"interpretation"`, `"retracted"`, `"obsolete"`).
- `lifecycle.cve_glyph()` — gibt die kanonische Glyphe als
  Zeichenkette zurück (`"T"`, `"D"`, `"C"`, `"P"`, `"Plan"`, `"H"`,
  `"I"`, `"✗"`, `"O"`).
- `lifecycle.rank()` — gibt den ganzzahligen Rang zurück, der von
  `LifecycleRegression` verwendet wird.

Tooling, das Audit-Ausgaben verarbeitet, sollte diese
Zugriffsmethoden bevorzugen, statt die Werte aus dem Variant-Tag
erneut abzuleiten.

## 8. Querverweise {#8-cross-references}

- [CVE-Überblick](../cve/overview.md) — der universelle
  Korrektheitsrahmen.
- [CVE — sieben kanonische Symbole](../cve/seven-symbols.md) — die
  Glyphenreferenz.
- [CVE — sieben Schichten](../cve/seven-layers.md) — wo `Lifecycle`
  in der geschichteten Anwendung von CVE sitzt.
- [Shape](./shape.md) — der Aggregatträger, von dem `Lifecycle` ein
  Feld ist.
- [Anti-Pattern AP-009 LifecycleRegression](../anti-patterns/classical.md#ap-009)
- [Anti-Pattern AP-033 RetractedCitationUse](../anti-patterns/articulation.md#ap-033)
- [Anti-Pattern AP-034 HypothesisWithoutMaturationPlan](../anti-patterns/articulation.md#ap-034)
- [Anti-Pattern AP-035 InterpretationInMatureCorpus](../anti-patterns/articulation.md#ap-035)
- [Anti-Pattern AP-024 TransitiveLifecycleRegression](../anti-patterns/articulation.md#ap-024)
