---
sidebar_position: 5
title: "Lifecycle — CVE-7-Symbol-Taxonomie"
description: "Wie Verum die Reife jedes architektonischen Artefakts kodiert: neun Varianten, abgebildet auf die sieben kanonischen CVE-Glyphen."
slug: "/de/docs/architecture-types/primitives/lifecycle"
locale: "de"
canonicalId: "architecture-types/primitives/lifecycle"
canonicalSha256: "0c6d6c7dab331a46"
---

# Lifecycle — CVE-7-Symbol-Taxonomie {#lifecycle-cve-7-symbol-taxonomy}

Jedes Verum-Cog deklariert sein `ModuleShape.lifecycle` (Kernel
`Shape.lifecycle`) — die Position des Artefakts in der
[CVE-Sieben-Symbol-Taxonomie](../cve/seven-symbols.md). Die Deklaration
wird von der Audit-Maschinerie, vom Linter, vom Anti-Pattern-Katalog des
Compilers und von der Dual-Audience-Oberfläche gelesen, die sowohl
entwickler- als auch auditorgerechte Ansichten ausgibt.

Diese Seite ist die operative Referenz. Für den konzeptionellen Hintergrund
der sieben Symbole lesen Sie
[CVE — Constructive / Verifiable / Executable](../cve/overview.md); für die
kanonische Glyphentabelle lesen Sie
[CVE — sieben kanonische Symbole](../cve/seven-symbols.md). Diese Seite
setzt beides voraus.

## 1. Die `Lifecycle`-Variante {#1-the-lifecycle-variant}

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

Neun Varianten — sieben davon entsprechen den kanonischen CVE-Glyphen; zwei
(`Plan` und `Obsolete`) sind aus Gründen der Rückwärtskompatibilität
beibehaltene ATS-V-Legacy-Varianten.

| Variante | CVE-Glyphe (`lifecycle_cve_glyph`) | Tag (`lifecycle_tag`) | Rang (`lifecycle_rank`) | Im reifen Korpus zulässig? |
|----------|------------------------------------|-----------------------|-------------------------|----------------------------|
| `Theorem(since)` | `[T]` (`"T"`) | `"theorem"` | 6 | ja (erfordert vollständige CVE-Closure) |
| `Definition` | `[D]` (`"D"`) | `"definition"` | 5 | ja |
| `Conditional(conditions)` | `[C]` (`"C"`) | `"conditional"` | 5 | ja |
| `Postulate(citation)` | `[P]` (`"P"`) | `"postulate"` | 4 | ja |
| `Plan(target_completion)` | `"Plan"` (Legacy) | `"plan"` | 3 | Legacy-Standard ohne Annotation |
| `Hypothesis(confidence)` | `[H]` (`"H"`) | `"hypothesis"` | 2 | Kernel verlangt `@plan(...)` (`AP-034`, löst im Compiler/CLI derzeit bedingungslos aus) |
| `Interpretation(reason)` | `[I]` (`"I"`) | `"interpretation"` | 1 | nein — bei `strict: true` verboten (`AP-035`; Korpus-Flag nicht verdrahtet) |
| `Retracted(reason, repl)` | `[✗]` (`"✗"`) | `"retracted"` | 0 | nein — Zitieren löst `AP-033` aus |
| `Obsolete(reason, repl)` | `[O]` (`"O"`, Legacy) | `"obsolete"` | 0 | nein — vor Entfernung ersetzen |

## 2. Deklarationsstellen {#2-declaration-sites}

Ein Cog deklariert seinen Lifecycle einmalig im Attribut
`@arch_module(...)` an seiner `module …;`-Anweisung:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
)
module my_app.checkout;
```

Zwei Folgerungen:

1. **Ein Lifecycle pro Cog.** Lifecycle ist eine Aussage auf Modulebene,
   kein Funktionsattribut. Verifikationsgranularität auf Funktionsebene
   wird über `@verify(strategy)` (die Verifikationsleiter) ausgedrückt.
   (In `verum_kernel::arch_parse::parse_lifecycle` normalisiert
   `Hypothesis(...)` derzeit zu `ConfidenceLevel.Medium`,
   `Conditional(...)` normalisiert seine Bedingungsliste auf leer und
   `Retracted(...)` normalisiert `replacement` auf `Maybe.None`;
   `@plan(...)` wird noch nicht in
   `DiagnosticContext.has_plan_attribute` geparst.)
2. **Standardwerte und Strenge.** Wird `lifecycle` in `@arch_module(...)`
   ausgelassen, setzt `shape_default_for_unannotated()` den Standardwert
   `Lifecycle.Plan("unspecified")`. Ist `strict: true` gesetzt, verlangt
   der Parser eine vollständige CVE-Closure (`cve_closure` oder die drei
   flachen `cve_closure_*`-Felder), `AP-035` weist
   `Lifecycle.Interpretation` zurück, `AP-037` verlangt
   `declarations.purpose`, und für `Lifecycle.Theorem(...)` verlangt
   `AP-038` `declarations.substrate`.

## 3. Lifecycle-Ordnung und Zitationsdisziplin {#3-lifecycle-ordering-and-citation-discipline}

Die Halbordnung auf `Lifecycle` ist im Architekturprüfer *tragend*.
[`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009) setzt
für jedes direkte Zitat eine einzige strenge Rangungleichung durch:

> Ein Cog mit einem Lifecycle vom Rang `R` darf nur Cogs mit einem
> Lifecycle vom Rang `≥ R` zitieren (ein Verstoß wird immer ausgelöst, wenn
> `citing.lifecycle.rank() > cited.lifecycle.rank()`).

Die Rangordnung lautet:

```text
Theorem(6) > {Definition, Conditional}(5) > Postulate(4) > Plan(3)
  > Hypothesis(2) > Interpretation(1) > {Retracted, Obsolete}(0)
```

Konsequenzen dieser Ranghalbordnung:

- Ein `[T]`-`Theorem`-Cog (Rang 6) darf `[T]`-Cogs (Rang 6) zitieren; das
  Zitieren jedes strikt rangniedrigeren Cogs (etwa `[D]`/`[C]` mit 5,
  `[P]` mit 4 oder `[H]` mit 2) löst `AP-009` aus.
- Ein `[D]`-`Definition`- oder `[C]`-`Conditional`-Cog (Rang 5) darf `[T]`
  (6), `[D]` (5) oder `[C]` (5) zitieren, jedoch nicht `[P]` (4), `Plan`
  (3), `[H]` (2), `[I]` (1) oder `[✗]`/`[O]` (0).
- Ein `[P]`-`Postulate`-Cog (Rang 4) darf Rang `≥ 4` zitieren und so weiter
  die Halbordnung hinab.

Eine häufige Falle ist die *transitive* Lifecycle-Regression: Cog `A`
(Rang 6) zitiert Cog `B` (Rang 6), das wiederum Cog `C` (Rang 2 `[H]`)
zitiert. Die direkte Kante `A → B` genügt `AP-009`, doch die zweistufige
Kette `A → B → C` löst über
`verum_kernel::arch_transitive::resolve_transitive_lifecycle_regressions`
[`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024)
aus.

## 4. Operativer Leitfaden Variante für Variante {#4-variant-by-variant-operational-guide}

Für jede Variante gilt eine empfohlene Disziplin: *wann sie einzusetzen
ist*, *welche Begleitattribute hinzuzufügen sind* und *wie sie reift*.

### 4.1 `Theorem(since: Text)` — `[T]` {#4-1-theorem-since-text-t}

**Wann:** Das Cog ist vollständig bewiesen, seine Verifikationsaussagen
entladen sich auf der deklarierten `VerifyStrategy`, und alle drei
CVE-Achsen (Constructive, Verifiable, Executable) sind geschlossen.

**Begleitattribute:** `@verify(certified)` (oder eine andere starke
Strategie) an öffentlichen Funktionen, vollständige `cve_closure` (entweder
als Record `cve_closure: CveClosure { ... }` oder flach über
`cve_closure_C` / `cve_closure_V_strategy` / `cve_closure_E`) sowie
optional `@framework(...)`-Marker für zitierte externe Ergebnisse. Im
**Strict-Modus** muss das Cog außerdem deklarieren:

- `declarations.purpose: Maybe.Some(Purpose { ... })` — deklarierte
  Schwellenwerte, die das Audit begrenzen
  ([`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037));
- `declarations.substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional)` —
  Offenlegung des kognitiven Substrats
  ([`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038));
- `declarations.anchoring: Maybe.Some(...)` — erforderlich, wann immer
  `Foundation` **außerhalb** der sechs Profile der CHL-Domäne
  `{ZfcTwoInacc, Cic, Mltt, Hott, Cubical, Eff}` liegt
  ([`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)).

**Bedeutung der E-Achse.** Ein `[T]`-Theorem erfordert E im Sinne von
**`StructuralReadiness`** gemäß
[CVE — drei Achsen §3.0](../cve/three-axes.md#three-senses). „Läuft
gegenwärtig in Produktion“ (`CurrentExecution`) und „lief in der
Vergangenheit“ (`PostFactumChronicle`) sind getrennte Konzepte; sie mit
struktureller Bereitschaft zu vermengen ist eine Registerkollision.

**Durchsetzung.** Das Deklarieren von `Lifecycle.Theorem(...)` ohne
vollständig geschlossenes CVE-Tripel löst
[`AP-010 CveIncomplete`](../anti-patterns/classical.md#ap-010) mit
Schweregrad `Error` in `verum_kernel::arch_anti_pattern` aus — **unabhängig
vom `strict`-Flag** (AT-2-Abschluss `check_theorem_cve_required_v`). Da
`CveIncomplete` als unerfüllte Verpflichtung eingestuft ist
(`verum_kernel::arch_anti_pattern::AntiPatternCode::is_unmet_obligation()`), meldet die reguläre
Kompilierung es als Warnung mit `ATS-V-AP-010`, damit Beweisschulden nicht
über abhängige Module kaskadieren, während `verum arch check --strict` und
`verum audit` es als Fehlschlag behandeln (und `strict: true` alle drei
CVE-Felder bereits zur Parse-Zeit fordert). Deshalb setzen
Standardbibliotheks-Header standardmäßig `Lifecycle.Definition`: Ein Modul,
das seine Oberfläche definiert, ohne ein Theorem zu beanspruchen, erklärt
dies ehrlich und steigt gemeinsam mit seiner CVE-Closure zu `Theorem` auf.

**Reifungspfad:** keiner — `[T]` ist der Endzustand. Um ein `[T]`
*zurückzuziehen*, erfolgt der Übergang zu
`Lifecycle.Retracted(reason, Maybe.Some(replacement))`.

**Beispiel:**

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v2.1"),
    cve_closure: CveClosure {
        constructive:        Maybe.Some("my_app.crypto.poly1305.mac"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role: "AEAD primitive: integrity + confidentiality for the payment cog graph",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict: true,
)
module my_app.crypto.poly1305;

@verify(certified)
public fn mac(key: Key32, msg: &Bytes) -> Tag16
    where ensures (verify_mac(key, msg, result) == true);
```

### 4.2 `Definition` — `[D]` {#4-2-definition-d}

**Wann:** Das Cog etabliert eine *Grenze* — Typen,
Capability-Ontologie-Einträge, Konfigurationskonstanten. Es gibt kein zu
beweisendes Theorem; die Definitionen selbst sind der Inhalt.

**Begleitattribute:** `@derive(...)` für Protokollableitungen, `@repr(C)`
für FFI-relevante Records.

**Reifungspfad:** keiner — `Definition` ist terminal. Erhält die Grenze
später Theoreme, die formal entladen werden müssen, erfolgt der Aufstieg zu
`Conditional` oder `Theorem` zusammen mit vollständiger CVE-Closure.

**Beispiel:**

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.config.types;

public type DatabaseUrl is Text { self.starts_with("postgres://") };
public type Port        is Int { 1 <= self && self <= 65535 };
public type MaxRetries  is Int { 0 <= self && self <= 100 };
```

### 4.3 `Conditional(conditions: List<Text>)` — `[C]` {#4-3-conditional-conditions-list-c}

**Wann:** Das Cog ist *unter aufgeführten Annahmen* bewiesen. Außerhalb
dieser Annahmen gelten die Aussagen des Cogs nicht. Nützlich, wenn Beweise
auf externen Invarianten (OS-Garantien, Hardwareverhalten oder expliziten
Protokollvorbedingungen) aufbauen.

**Begleitattribute:** `@verify(formal)` (oder stärker) an Funktionen,
welche die bedingten Eigenschaften entladen.

**Reifungspfad:** Bedingungen entladen (Übergang zu `[T]`) oder auf `[H]`
zurückstufen, falls sich Bedingungen nicht erfüllen lassen.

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

*(Hinweis: `parse_lifecycle` akzeptiert `Lifecycle.Conditional(...)`
derzeit und speichert im geparsten `Shape` eine leere Bedingungsliste.)*

### 4.4 `Postulate(citation: Text)` — `[P]` {#4-4-postulate-citation-text-p}

**Wann:** Das Cog wird *ohne* internen Beweis kraft eines externen Zitats
akzeptiert: ein begutachteter Fachartikel, ein veröffentlichtes
Beweiskorpus oder ein Kernel-Entladungsaxiom.

**Begleitattribute:** `@framework(name, "citation")` oder
`@kernel_discharge("...")` an postulierten Axiomen, sodass
`verum audit --framework-axioms` und `verum audit --arch-discharges` sie
aufzählen.

**Reifungspfad:** typischerweise terminal. Um ein Postulat zu
internalisieren (externes Vertrauen durch einen internen Beweis zu
ersetzen), erfolgt der Übergang zu `[C]` oder `[T]` unter Entfernung des
Framework-Axiom-Zitats.

**Beispiel:**

```verum
@arch_module(
    lifecycle: Lifecycle.Postulate(
        "Joux 2009 · 'Algorithmic Cryptanalysis' · Theorem 4.2"
    ),
)
module my_app.crypto.security_arguments;

@framework(joux_2009, "Theorem 4.2 — generic group lower bound")
public axiom generic_group_lower_bound() -> Bool;
```

### 4.5 `Plan(target_completion: Text)` — *(Legacy)* {#4-5-plan-targetcompletion-text-legacy}

**Wann:** Zugesagte, noch nicht implementierte Arbeit. Unterscheidet sich
von `[P]` Postulate (das durch ein externes Zitat gedeckt ist). Dient
außerdem als Standard-`lifecycle` in `shape_default_for_unannotated()`
(`Lifecycle.Plan("unspecified")`).

**Warum beibehalten.** Bestehende
`@arch_module(lifecycle: Lifecycle.Plan(...))`-Deklarationen bleiben aus
Gründen der Rückwärtskompatibilität unterstützt.

**Ersetzungsempfehlung.** Neuer Code sollte
`Lifecycle.Hypothesis(ConfidenceLevel.Medium)` gepaart mit einem
expliziten Reifungsplan (wobei zu beachten ist, dass `@plan(...)` noch
nicht in `DiagnosticContext.has_plan_attribute` verdrahtet ist) für noch
nicht formalisierte Absichten bevorzugen, `Postulate` für zitierte
Annahmen und `Conditional` für bedingte Beweise.

**Audit-Behandlung.** `Plan` trägt Rang `3` (über `Hypothesis` mit 2 und
unter `Postulate` mit 4) sowie das Tag `"plan"` / die Glyphe `"Plan"`. Es
löst für sich genommen keinen Fehler aus, doch ranghöhere Cogs (`Theorem`,
`Definition`, `Conditional`, `Postulate`) können kein `Plan`-Cog zitieren,
ohne `AP-009 LifecycleRegression` auszulösen.

### 4.6 `Hypothesis(confidence: ConfidenceLevel)` — `[H]` {#4-6-hypothesis-confidence-confidencelevel-h}

**Wann:** Spekulation oder laufender Entwurf noch ohne Beweis oder Tests.
Im Kernel-Prädikat `check_hypothesis_without_maturation_plan` löst ein
`[H]`-Cog ohne `ctx.has_plan_attribute`
[`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034)
aus (`Error` im Strict-Modus, `Warning` im Soft-Modus). Im aktuellen
Compiler- und CLI-Durchlauf wird `@plan(...)` noch nicht in
`has_plan_attribute` geparst, sodass `AP-034` bei jedem
`Lifecycle.Hypothesis`-Cog auslöst (und `parse_lifecycle` normalisiert
die geparste Konfidenzstufe auf `ConfidenceLevel.Medium`).

**Begleitattribute:** `@plan(target: "...", milestones: [...])`
(Dokumentationskonvention bis zur Verdrahtung in `has_plan_attribute`).

**Reifungspfad:** Mit zunehmender Reife des Cogs erfolgt der Übergang zu:

- `Conditional(...)`, sobald ein Beweis unter expliziten Hypothesen
  existiert,
- `Theorem(...)`, sobald ein unbedingter Beweis mit vollständiger
  CVE-Closure existiert, oder
- `Retracted(...)`, falls die Hypothese aufgegeben oder widerlegt wird.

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

**Wann:** Das Cog wurde niedergeschrieben, während alle drei CVE-Achsen
fehlen und kein Reifungsplan vorliegt. *Nur für den Übergang.* Ein reifes
Korpus enthält null `[I]`-Einträge — jede Interpretation muss vor der
Auslieferung entweder in einen höheren Status reifen oder entfernt werden.

Im Modus `strict: true` (oder wenn `ctx.in_mature_corpus` in
Kernel-Prüfungen gesetzt ist — `phase_ats_v` und
`verum audit --arch-corpus` belassen `in_mature_corpus` derzeit bei
`false`, sodass auf dem Compiler-/CLI-Pfad nur `strict: true` auslöst)
löst das Deklarieren von `Lifecycle.Interpretation(...)`
[`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035)
(`Error`) aus, und `lifecycle_is_mature_corpus_forbidden` liefert
ausschließlich für `Interpretation` den Wert `true`.

**Reifungspfad:** beweisen (`→ [T]` / `[C]`), mit Plan zurückstufen
(`→ [H]` + `@plan(...)`) oder löschen.

### 4.8 `Retracted(reason: Text, replacement: Maybe<Text>)` — `[✗]` {#4-8-retracted-reason-text-replacement-maybe}

**Wann:** Das Artefakt wurde absichtlich zurückgezogen — widerlegt,
veraltet oder aus dem Geltungsbereich entfernt. Der Datensatz bleibt als
*Negativbeispiel* in der Audit-Chronik erhalten.

Das Zitieren eines `[✗]`-Cogs aus irgendeinem nicht zurückgezogenen
Lifecycle löst
[`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033)
mit Schweregrad `Error` unabhängig vom Rang des zitierenden Cogs aus. (Ein
`[✗]`-Cog, das ein anderes `[✗]`-Cog zitiert, ist zur Chronik-Verknüpfung
zulässig.)

**Beispiel:**

```verum
@arch_module(
    lifecycle: Lifecycle.Retracted(
        "weak primitive — deprecated by NIST SP 800-131A",
        Maybe.Some("my_app.crypto.aes256_gcm"),
    ),
)
module my_app.crypto.des_legacy;
```

*(Hinweis: `parse_lifecycle` erfasst derzeit das erste String-Argument als
`reason` und setzt `replacement` auf `Maybe.None`.)*

### 4.9 `Obsolete(reason: Text, replacement: Maybe<Text>)` — *(Legacy)* {#4-9-obsolete-reason-text-replacement-maybe-legacy}

**Wann:** Veraltet und zur Entfernung vorgesehen. Weniger strikt als
`[✗]` Retracted: Das Artefakt funktioniert weiterhin, während Aufrufer
migrieren, und das Zitieren löst kein `AP-033` aus (obwohl ranghöhere Cogs,
die ein `Obsolete`-Cog mit Rang 0 zitieren, weiterhin
`AP-009 LifecycleRegression` auslösen).

**Ersetzungsempfehlung.** Neuer Code sollte
`Lifecycle.Retracted(reason, Maybe.Some(replacement))` für explizite
Rückzüge und `Lifecycle.Definition` für `[D]`-Grenzmodule bevorzugen.

## 5. Zusammenfassung der Kompilierzeit-Prüfungen {#5-compile-time-checks-summary}

Der architektonische Typprüfer erzwingt in
`verum_kernel::arch_anti_pattern` und `verum_kernel::arch_parse` die
folgenden Lifecycle-bezogenen Prüfungen:

| Prüfung | Code / Fehler | Wann sie auslöst |
|---------|---------------|------------------|
| Zitierendes Cog hat strikt höheren Rang als zitiertes Cog | [`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009) (`ATS-V-AP-009`) | direktes Zitat |
| Transitive Kette (`Tiefe ≥ 2`) erreicht ein rangniedrigeres Cog | [`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024) (`ATS-V-AP-024`) | transitiver Peer-Durchlauf |
| `Lifecycle.Theorem(...)` ohne vollständige CVE-Closure (oder `strict: true` mit fehlenden CVE-Achsen) | [`AP-010 CveIncomplete`](../anti-patterns/classical.md#ap-010) (`ATS-V-AP-010`) / `ArchParseError.MissingRequired` | Deklaration / Arch-Prüfung |
| Aktives Cog zitiert ein `[✗]`-`Retracted`-Cog | [`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033) (`ATS-V-AP-033`) | direktes Zitat |
| `[H]`-`Hypothesis` ohne `has_plan_attribute` | [`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034) (`ATS-V-AP-034`) | Deklarationsstelle (`@plan` unverdrahtet, löst daher derzeit bei allen `Hypothesis`-Cogs aus) |
| `[I]`-`Interpretation` bei `strict: true` (oder Kernel-`in_mature_corpus`) | [`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035) (`ATS-V-AP-035`) | Deklarationsstelle (`strict: true` im Compiler/CLI) |
| Striktes `[T]`-`Theorem` ohne `declarations.substrate` | [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038) (`ATS-V-AP-038`) | Deklarationsstelle |
| `[T]`-`Theorem` unter einer Nicht-CHL-Foundation ohne `declarations.anchoring` | [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039) (`ATS-V-AP-039`) | Deklarationsstelle |

Alle diese Prüfungen laufen statisch zur Kompilier- oder Audit-Zeit ohne
Laufzeit-Overhead.

## 6. Aufzählung zur Audit-Zeit {#6-audit-time-enumeration}

`verum audit --arch-corpus` durchläuft jedes annotierte Cog, führt alle 46
Anti-Pattern-Prüfungen über das gesamte Korpus aus, gibt eine Tabelle pro
Cog aus und schreibt `target/audit-reports/arch-corpus.json` (mit
`lifecycle_tag`, `foundation`, `stratum`, `mount_count` und `violations`
für jedes Cog):

```text
$ verum audit --arch-corpus

ATS-V whole-corpus cross-cog architectural analysis
─────────────────────────────────────────────────────
  N annotated cogs walked; 0 cross-cog violations.

  Cog                                       Foundation      Stratum   Mounts   Violations
  ────────────────────────────────────────  ──────────────  ────────  ───────  ──────────
  my_app.crypto.poly1305                    zfc_two_inacc   l_fnd     2        0
  my_app.config.types                       zfc_two_inacc   l_fnd     1        0
  ...

✓ ATS-V whole-corpus analysis: 0 anti-pattern violations across N cogs.

Report: target/audit-reports/arch-corpus.json
```

Übergeben Sie `--format json`, um die strukturierte JSON-Nutzlast für
nachgelagerte Archivierung oder Lifecycle-Verteilungsabfragen direkt auf
stdout auszugeben.

## 7. Programmatischer Zugriff {#7-programmatic-access}

Beide Seiten exponieren abgeglichene reine Datenzugriffsfunktionen, die
durch den [seitenübergreifenden Pin](../cross-side-pin.md) fixiert sind:

**Verum-Seite (`core.architecture.types`):**

- `lifecycle_tag(lc: Lifecycle) -> Text` — Einzel-Token-Tag
  (`"theorem"`, `"definition"`, `"conditional"`, `"postulate"`, `"plan"`,
  `"hypothesis"`, `"interpretation"`, `"retracted"`, `"obsolete"`).
- `lifecycle_cve_glyph(lc: Lifecycle) -> Text` — kanonische Glyphe
  (`"T"`, `"D"`, `"C"`, `"P"`, `"Plan"`, `"H"`, `"I"`, `"✗"`, `"O"`).
- `lifecycle_rank(lc: Lifecycle) -> Int` — ganzzahliger Rang `0..=6`,
  verwendet von `AP-009` und `AP-024`.
- `lifecycle_is_mature_corpus_forbidden(lc: Lifecycle) -> Bool` — `true`
  genau dann, wenn `Interpretation(_)`.

**Kernel-Seite (`verum_kernel::arch::Lifecycle`):**

- `lifecycle.meta() -> LifecycleMeta` — alleinige Wahrheitsquelle, die
  `{ tag, cve_glyph, rank }` zurückgibt.
- `lifecycle.tag()`, `lifecycle.cve_glyph()`, `lifecycle.rank()` und
  `lifecycle.is_mature_corpus_forbidden()` — Projektionen auf `meta()`.

## 8. Querverweise {#8-cross-references}

- [CVE-Überblick](../cve/overview.md) — der universelle
  Korrektheitsrahmen.
- [CVE — sieben kanonische Symbole](../cve/seven-symbols.md) — die
  Glyphenreferenz.
- [CVE — sieben Schichten](../cve/seven-layers.md) — wo Lifecycle in der
  geschichteten Anwendung von CVE verortet ist.
- [Shape](./shape.md) — der aggregierende Träger, dessen eines Feld
  Lifecycle ist.
- [Anti-Pattern AP-009 LifecycleRegression](../anti-patterns/classical.md#ap-009)
- [Anti-Pattern AP-010 CveIncomplete](../anti-patterns/classical.md#ap-010)
- [Anti-Pattern AP-024 TransitiveLifecycleRegression](../anti-patterns/articulation.md#ap-024)
- [Anti-Pattern AP-033 RetractedCitationUse](../anti-patterns/articulation.md#ap-033)
- [Anti-Pattern AP-034 HypothesisWithoutMaturationPlan](../anti-patterns/articulation.md#ap-034)
- [Anti-Pattern AP-035 InterpretationInMatureCorpus](../anti-patterns/articulation.md#ap-035)
