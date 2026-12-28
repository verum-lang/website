---
sidebar_position: 4
title: "CVE — Sieben kanonische Symbole"
description: "Die Sieben-Glyphen-Taxonomie, die jedes Verum-Artefakt klassifiziert: [T] [D] [C] [P] [H] [I] [✗]."
slug: "/de/docs/architecture-types/cve/seven-symbols"
locale: "de"
canonicalId: "architecture-types/cve/seven-symbols"
canonicalSha256: "3ae3b2ad64344617"
---

# CVE — Sieben kanonische Symbole {#cve-seven-canonical-symbols}

## CVE-Selbstanwendung des Dokuments {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "canonical glyph-by-glyph specification of the seven-symbol status taxonomy",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.None,
}
```

`Lifecycle`: `[D]` Definition (die sieben Glyphen werden hier definiert;
nachgelagerte Stellen verwenden diese Definitionen). Seitenübergreifender Pin:
`pin_lifecycle_variants_aligned` in
`crates/verum_kernel/tests/k_arch_v_alignment.rs`.

Jedes Verum-Artefakt trägt genau einen von sieben kanonischen
CVE-Statuswerten, der als kompakte Glyphe dargestellt wird. Die
Glyphen werden in Auditberichten, im ATS-V-Primitiv
[`Lifecycle`](../primitives/lifecycle.md) sowie in Diagnosen verwendet,
die vom Compiler, vom Linter und vom LSP ausgegeben werden.

Die sieben Symbole decken *jede* produktive Zelle der
[CVE-Wahrheitstabelle](./seven-configurations.md) ab. Konfigurationen,
die in der Tabelle nicht erscheinen, sind nicht ausgelassen — sie sind
übergangsweise oder in der Praxis unerreichbar (eine „verifizierbare,
aber nicht konstruktive“ Aussage ist nicht stabil).

## 1. Die Taxonomie im Überblick {#1-the-taxonomy-at-a-glance}

| Glyphe | Variantenname | C | V | E | Einzeilige Zusammenfassung |
|---|---|---|---|---|---|
| `[T]` | Theorem | vorhanden | vorhanden | vorhanden | Vollständiger Abschluss — bewiesen, ausführbar, die stärkste Aussage. |
| `[D]` | Definition | vorhanden | trivial | vorhanden | Durch Setzung gezogene Grenze; nichts zu beweisen. |
| `[C]` | Conditional | bed. | bed. | bed. | Unter aufgeführten Hypothesen bewiesen. |
| `[P]` | Postulate | vorhanden | extern | vorhanden | Durch externes Zitat akzeptiert. |
| `[H]` | Hypothesis | partiell | abwesend | abwesend | Spekulativ, mit einem Reifungsplan. |
| `[I]` | Interpretation | abwesend | abwesend | abwesend | Nur deskriptiv; Übergangsstatus. |
| `[✗]` | Retracted | n. a. | n. a. | n. a. | Zurückgezogen; Eintrag als Negativbeispiel erhalten. |

Ein separater Altstatus — `Obsolete` (von `lifecycle_cve_glyph` als
`"O"` dargestellt) — wird für „veraltet, zur Entfernung vorgesehen“
beibehalten. Er ist *weniger* streng als `[✗]` Retracted: Das Artefakt
funktioniert noch, soll aber ersetzt werden. Neuer Code sollte für
bewusste Rücknahmen `[✗]` bevorzugen.

### 1.1. Die drei Bedeutungen von E (Ausführbarkeit) {#three-senses-of-e}

Die CVE-E-Achse unterscheidet drei operational getrennte Bedeutungen von
„ausführbar“ — siehe [Drei Achsen §3.0](./three-axes.md#three-senses) für
die kanonische Begriffsklärung:

| Bedeutung | Erklärung | Kanonisch für E? |
|---|---|---|
| **Strukturelle Bereitschaft** | Das Artefakt lässt eine funktionsfähige Repräsentation zu, die in einer geeigneten Umgebung einsetzbar ist | Ja — DIES IST die E-Achse |
| **Aktuelle Ausführung** | Das Artefakt läuft derzeit produktiv | stärker — charakterisiert die L0-Reife, NICHT die E-Achse |
| **Nachträgliche Chronik** | Angesammelte Historie vergangener Ausführungen | Material für die §15-Antifragilitätschronik, NICHT die E-Achse |

Die Verum-seitige `ExecutabilitySense`-Enumeration
(`core.architecture.types.ExecutabilitySense`) stellt alle drei
bereit; der Korrektheits-Pin `executability_sense_canonical_unique`
(`core/architecture/types.vr`) erzwingt, dass genau eine
(`StructuralReadiness`) CVE-E verankert. Eine Vermischung dieser
Bedeutungen ist eine Registerkollision und erzeugt stille Defekte in der
Audit-Chronik (das Audit liest „ausführbar“, doch das Artefakt ist nicht
einsetzbar, oder umgekehrt).

Die Sieben-Symbole-Taxonomie behandelt E im **Sinn der strukturellen
Bereitschaft**: Ein `[T]` Theorem verlangt, dass das Artefakt einsetzbar
ist, nicht bloß, dass es „heute läuft“ oder „gestern lief“.

## 2. Die Lifecycle-Halbordnung {#2-the-lifecycle-poset}

Die sieben Symbole (zuzüglich der Altvarianten `Plan` und `Obsolete`)
bilden unter `rank` eine Halbordnung. Das Anti-Pattern
[`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009)
nutzt diese Ordnung, um Zitate zurückzuweisen, die von einem Artefakt
hohen Rangs auf ein zitiertes Artefakt strikt niedrigeren Rangs verweisen.

```text
  rank 6  [T] Theorem ─────────────────────────────────────┐
                                                            │
  rank 5  [D] Definition ── [C] Conditional ── (peers)     │
                                                            │
  rank 4  [P] Postulate                                    │
                                                            │
  rank 3  Plan (ATS-V legacy — committed but not built)    │
                                                            │
  rank 2  [H] Hypothesis                                   │
                                                            │
  rank 1  [I] Interpretation                               │
                                                            │
  rank 0  [✗] Retracted ── [O] Obsolete ── (peers)         │
                                                            │
   ↑ a high-rank artefact MAY cite a high-rank artefact ───┘
   ↓ a high-rank artefact MUST NOT cite a low-rank artefact
```

Die Halbordnung ist keine Totalordnung — `[D]` und `[C]` sind
gleichrangig (Rang 5), und `[✗]` und `[O]` sind gleichrangig (Rang 0).
Die Halbordnung bleibt über Importe, Mounts und `composes_with`-Kanten
hinweg erhalten. Ein `[T]`-Cog, das ein `[H]`-Cog zitiert, erzeugt zur
Kompilierzeit eine `LifecycleRegression`-Diagnose mit dem Namen des
zitierenden Cog, dem Namen des zitierten Cog und der Rangdifferenz.

## 3. Spezifikation Glyphe für Glyphe {#3-glyph-by-glyph-specification}

### 3.1 `[T]` Theorem — vollständiger CVE-Abschluss {#3-1-t-theorem-full-cve-closure}

**Variante:** `Lifecycle.Theorem(since)`

**CVE:** C ∧ V ∧ E — alle drei Achsen positiv.

**Konstruktor:** explizit, berechenbar, erstklassig.
**Prüfung:** algorithmisch, beschränkt, durch den Kernel prüfbar.
**Ausführbar:** extrahiert zu lauffähigem Code ohne
Laufzeit-Verifikationsfallback.

**Wann zu verwenden:** Das Artefakt ist vollständig bewiesen, der Beweis
wird vom vertrauenswürdigen Kernel erneut geprüft, und das
Laufzeitverhalten entspricht der Spezifikation. Die stärkste Aussage, die
Verum treffen kann. Ein `Theorem`-Cog *darf* aus jedem anderen Lifecycle
heraus zitiert werden, darf für jedes Ziel extrahiert werden und ist der
einzige Lifecycle, der sich für die Kennzeichnung „sicherheitskritisch“
eignet.

**Ausgearbeitetes Beispiel:**

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    cve_closure_C: "my_app.crypto.aead.encrypt",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum test",
)
@verify(certified)
module my_app.crypto.aead;

public fn encrypt(key: Key32, nonce: Nonce, plaintext: &Bytes)
    -> Bytes
    where ensures (decrypt(key, nonce, result) == Maybe.Some(plaintext))
{ … }
```

Die Dekoration `@verify(certified)` entlädt die Nachbedingung mit
kreuzvalidierten Verifikations-Engines, exportiert ein Beweiszertifikat
und prüft es erneut durch den Kernel. Die Annotation
`Lifecycle.Theorem("v1.0")` (zusammen mit ihren verpflichtenden
CVE-Abschlussfeldern gemäß AT-2 / `AP-010`) fixiert diesen Sachverhalt
auf der Architekturebene.

### 3.2 `[D]` Definition — Grenzziehung per Dekret {#3-2-d-definition-boundary-by-fiat}

**Variante:** `Lifecycle.Definition`

**CVE:** C ∧ trivial ∧ E — Konstruktor vorhanden, Prüfung trivial
(Definitionen haben keinen zu verifizierenden Inhalt), im trivialen Sinn
ausführbar (Definitionen reduzieren auf sich selbst).

**Wann zu verwenden:** Das Artefakt legt eine *Grenze* fest — eine
Typdeklaration, einen Eintrag in der Capability-Ontologie, eine
grundlegende Konstante. Es gibt kein Theorem zu beweisen; die Definition
*ist* der Inhalt.

**Ausgearbeitetes Beispiel:**

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.config.types;

public type DatabaseUrl is Text { self.starts_with("postgres://") };
```

`DatabaseUrl` definiert, was in dieser Codebasis als Datenbank-URL gilt.
Es gibt kein Theorem über die Definition selbst zu beweisen;
nachgelagerter Code, der eine `DatabaseUrl` erzeugt, muss die
Verfeinerung erfüllen, aber der CVE-Status der Definition ist `[D]`.

### 3.3 `[C]` Conditional — bewiesen unter Hypothesen {#3-3-c-conditional-proven-under-hypotheses}

**Variante:** `Lifecycle.Conditional(conditions: List<Text>)`

**CVE:** C ∧ V ∧ E — *relativ zu den aufgeführten Bedingungen*.
Außerhalb der Bedingungen ist das Artefakt undefiniert; innerhalb liest
es sich wie ein `[T]` Theorem.

**Wann zu verwenden:** Der Beweis stützt sich auf Annahmen, die das
Artefakt nicht selbst entlädt — typischerweise
Capability-Einschränkungen, Umgebungsinvarianten oder externe
Korrektheitsaussagen. Die Bedingungen werden wörtlich aufgeführt, damit
nachgelagerte Auditoren sie an der Aufrufstelle verifizieren können.

**Ausgearbeitetes Beispiel:**

```verum
@arch_module(
    lifecycle: Lifecycle.Conditional([
        "host platform is POSIX-compliant",
        "fs.realpath returns a canonical path",
    ]),
)
@verify(formal)
module my_app.fs.canonical;

public fn canonicalise(path: &Text) -> Result<Text, Error>
    where ensures (result is Result.Ok(c) => is_absolute(c) && no_dotdot(c))
{ … }
```

Die Korrektheit der Funktion ist bedingt dadurch, dass `fs.realpath`
einen kanonischen Pfad zurückgibt — eine Eigenschaft, die das umgebende
Betriebssystem dem Programm schuldet. Auditoren verifizieren die
Bedingungen extern; das Artefakt selbst ist `[C]`.

### 3.4 `[P]` Postulate — akzeptiert durch Zitat {#3-4-p-postulate-accepted-via-citation}

**Variante:** `Lifecycle.Postulate(citation: Text)`

**CVE:** C ∧ extern ∧ E — Konstruktor vorhanden, Prüfung an eine
externe vertrauenswürdige Basis delegiert, ausführbar.

**Wann zu verwenden:** Das Artefakt wird *ohne* internen Beweis auf
Grundlage eines externen Zitats akzeptiert: eines begutachteten Papers,
eines veröffentlichten Beweiskorpus oder eines Kernel-Entladungsaxioms.
Das Zitat ist verpflichtend und maschinenlesbar.

**Ausgearbeitetes Beispiel:**

```verum
@arch_module(
    lifecycle: Lifecycle.Postulate(
        "verum_internal · core/proof/kernel_bridge · K-Universe-Ascent"
    ),
)
module my_app.universe.bridge;

@framework(verum_internal_meta, "K-Universe-Ascent (kernel rule)")
public axiom k_universe_ascent_admitted() -> Bool;
```

Das Cog erklärt, dass sein Inhalt auf der Regel `K-Universe-Ascent` des
Kernels beruht, die ihrerseits von der vertrauenswürdigen Basis
akzeptiert wird. Beachten Sie, dass `@framework(...)` an `axiom`- /
`theorem`- / `lemma`- / `corollary`-Deklarationen innerhalb des Moduls
gebunden wird (nicht an den `module`-Header selbst), sodass
`verum audit --framework-axioms` jedes zitierte Element auflistet.

### 3.5 `[H]` Hypothesis — spekulativ mit Plan {#3-5-h-hypothesis-speculative-with-a-plan}

**Variante:** `Lifecycle.Hypothesis(confidence: ConfidenceLevel)`

**CVE:** C-partiell ∧ V-abwesend ∧ E-abwesend — eine Formulierung kann
vorhanden sein, aber keine Prüfung und keine ausführbare Form.

**Wann zu verwenden:** Das Artefakt ist eine *Wette*, die das Team
eingeht — formuliert, nach Konfidenz eingestuft (`Low` / `Medium` /
`High`), aber weder bewiesen noch implementiert. Ein `[H]`-Artefakt wird
mit einem Reifungsplan gepaart; im Kernel-Katalog löst eine Hypothese
ohne Plan [`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034)
aus. (Im aktuellen Parser-/Compiler-Durchlauf ist `@plan(...)` noch
nicht an `DiagnosticContext.has_plan_attribute` angebunden, sodass
`AP-034` derzeit bei jedem `Lifecycle.Hypothesis`-Cog auslöst;
`parse_lifecycle` normalisiert zudem `Hypothesis(...)` auf
`ConfidenceLevel.Medium`, `Conditional(...)` auf eine leere
Bedingungsliste und `Retracted(...)` auf `replacement: Maybe.None`.)

**Ausgearbeitetes Beispiel:**

```verum
@arch_module(lifecycle: Lifecycle.Hypothesis(ConfidenceLevel.Medium))
@plan(target: "v0.5", milestones: ["spec drafted", "POC built", "verified"])
module my_app.experimental.zk_proof;
```

Das Cog befindet sich in aktiver Entwurfsphase. Produktiver Code DARF es
NICHT zitieren: Das Zitieren von `[H]` (Rang 2) aus einem `[T]`-Theorem
(Rang 6) oder einem anderen Cog höheren Rangs löst
`AP-009 LifecycleRegression` aus (und Multi-Hop-Ketten lösen
`AP-024 TransitiveLifecycleRegression` aus).

### 3.6 `[I]` Interpretation — nur deskriptiv {#3-6-i-interpretation-descriptive-only}

**Variante:** `Lifecycle.Interpretation(reason: Text)`

**CVE:** C-abwesend ∧ V-abwesend ∧ E-abwesend — keine der drei Achsen
ist vorhanden. Das Artefakt existiert *ausschließlich* als deskriptive
Prosa.

**Wann zu verwenden:** *Übergangsstatus* — das Artefakt wurde
niedergeschrieben, aber noch nicht in einem der höheren Statuswerte neu
artikuliert. Reife Korpora MÜSSEN null `[I]`-Einträge enthalten.
[`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035)
markiert jede `[I]`-Annotation auf einem im Modus `strict: true` oder
innerhalb eines reifen Korpus deklarierten Cog; die Diagnose zwingt den
Autor entweder zum Upgrade (`[H]` mit Plan, `[C]` mit Bedingungen oder
höher) oder zum Entfernen der Annotation.

**Warum es überhaupt existiert:** Während früher Architektur-Explorationen
werden manche Artefakte niedergeschrieben, bevor irgendein Teil der
C/V/E-Maschinerie realisiert ist. Die Benennung des Status als `[I]`
statt „todo“ zwingt das Team, das Artefakt entweder explizit reifen zu
lassen oder explizit zurückzuziehen — es gibt keinen stillen Weg von
`[I]` nach „in Produktion“.

### 3.7 `[✗]` Retracted — zurückgezogen {#37-retracted--withdrawn}

**Variante:** `Lifecycle.Retracted(reason: Text, replacement: Maybe<Text>)`

**CVE:** nicht anwendbar — das Artefakt wurde zurückgezogen.

**Wann zu verwenden:** Ein zuvor deklariertes Artefakt wurde widerlegt,
als veraltet eingestuft oder ersetzt. Der Eintrag bleibt als
*Negativbeispiel* in der Audit-Chronik erhalten, aber kein aktives Cog
darf ein `[✗]` zitieren.

Eine `[✗]`-Annotation MUSS enthalten:

1. Ein `reason` — warum wurde es zurückgezogen? (widerlegt, ersetzt,
   Geltungsbereich entfernt usw.)
2. Ein optionales `replacement` — der kanonische Name des Artefakts, das
   es ablöst, falls vorhanden.

Das Zitieren eines `[✗]`-Cog aus einem aktiven Lifecycle heraus erzeugt
einen Kompilierfehler
([`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033)).

## 4. Die Altvarianten `Plan` und `Obsolete` {#4-the-legacy-plan-and-obsolete-variants}

Aus Gründen der Rückwärtskompatibilität existieren zwei weitere
`Lifecycle`-Varianten:

- **`Plan(target_completion: Text)`** — die ATS-V-Altvariante für
  „zugesagt, aber noch nicht implementiert“. Zu unterscheiden von `[P]`
  Postulate; `lifecycle_cve_glyph` gibt das Literal `"Plan"` zurück
  (außerhalb des Sieben-Symbole-Alphabets). Neuer Code SOLLTE `[H]`
  Hypothesis (begleitet von einem Reifungsplan; beachten Sie, dass
  `@plan(...)` noch nicht an `has_plan_attribute` angebunden ist) oder
  `[D]` Definition mit Stub-Implementierungen bevorzugen.
- **`Obsolete(reason: Text, replacement: Maybe<Text>)`** — die
  Altvariante für „veraltet, zur Entfernung vorgesehen“ (von
  `lifecycle_cve_glyph` als `"O"` dargestellt; Kernel-Feld
  `deprecation_reason`). Zu unterscheiden von `[✗]` Retracted: Das
  Artefakt funktioniert noch, soll aber ersetzt werden. Historische
  Artefakte behalten diese Variante; neue Abkündigungen sollten `[✗]`
  bevorzugen.

Die sieben kanonischen Glyphen sind die *primäre* Taxonomie; die
Altvarianten existieren für die Migration.

## 5. Darstellung der Glyphen über verschiedene Oberflächen {#5-glyph-rendering-across-surfaces}

| Oberfläche | Darstellung von `[T]` Theorem |
|---|---|
| Quellcode (Verum) | `Lifecycle.Theorem("v1.0")` |
| Diagnosemeldung | `[T]` |
| Kernel `verum_kernel::arch::Lifecycle::meta()` | `tag = "theorem"`, `cve_glyph = "T"`, `rank = 6` |
| Audit-Korpus-JSON (`--arch-corpus`) | `"lifecycle_tag": "theorem"` |
| LSP-Hover (`verum_lsp/src/hover.rs`) | Noch nicht gerendert (LSP-Hover zeigt derzeit Elementtypen/-Dokumentation, nicht `@arch_module`- / `Lifecycle`-Glyphen) |

`verum export` unterstützt ausschließlich `typed-ir` und `owl2-fs` und weist
den Export von Theoremen für externe Beweisassistenten (`coq`, `lean`, `agda`,
`dedukti`, `metamath`) fail-closed mit Exit-Code `106` zurück (lediglich der
abstrakte Kernel-Regel-Schemakatalog wird separat über
`verum audit --kernel-soundness` ausgegeben).

Die Darstellungen sind über Versionen hinweg stabil. Die kanonischen
Glyphen-Tokens sind `"T"`, `"D"`, `"C"`, `"P"`, `"H"`, `"I"`, `"✗"`
(Unicode-Kreuzzeichen, U+2717), zuzüglich `"O"` für die Altvariante
`Obsolete` und `"Plan"` für die Altvariante `Plan`.

## 6. Programmatischer Zugriff auf die CVE-Glyphe eines Cog {#6-programmatic-access-to-a-cog-s-cve-glyph}

Auf der **Rust-Kernel-Seite** exponiert `verum_kernel::arch::Lifecycle`
die Methoden `.cve_glyph() -> &'static str`, `.tag() -> &'static str`
und `.rank() -> u8` (alle schlanke Projektionen über
`verum_kernel::arch::Lifecycle::meta()`).

Auf der **Verum-Stdlib-Seite** exponiert `core.architecture.types` die
passenden reinen Datenfunktionen `lifecycle_cve_glyph`, `lifecycle_tag`
und `lifecycle_rank` über `ModuleShape.lifecycle`:

```verum
mount core.architecture.types.{lifecycle_cve_glyph, lifecycle_tag};

let lifecycle = shape.lifecycle;
print(f"status: {lifecycle_cve_glyph(lifecycle)} ({lifecycle_tag(lifecycle)})");
// status: T (theorem)
```

Werkzeuge und Verum-seitige Konsumenten sollten diese kanonischen
Zugriffsfunktionen aufrufen, statt Glyphen erneut aus Variantennamen
abzuleiten. Für die vollständige `Lifecycle`-Typdeklaration und das
Helfer-Roster siehe
[`core.architecture.types.Lifecycle`](../primitives/lifecycle.md).

## 7. Querverweise {#7-cross-references}

Relationsmarker gemäß der in
[Drei Achsen §5](./three-axes.md#5-cross-references) eingeführten
Konvention:

- *Rahmen:* [Drei Achsen](./three-axes.md) — orthogonale C/V/E-Achsen,
  deren Konfigurationen diese sieben Glyphen hervorbringen.
- *Rahmen:* [Sieben Konfigurationen](./seven-configurations.md) —
  Wahrheitstabellen-Semantik, die jeder Glyphe zugrunde liegt.
- *Verfeinerung:* [Sieben Schichten](./seven-layers.md) — geschichtete
  Anwendung des CVE-Rahmens über Objekt / Beweis / Methode / Fundament /
  Form / Kommunikation / Rahmen.
- *Verfeinerung:* [Artikulationshygiene](./articulation-hygiene.md) —
  CVE-L6-Registerverbote bei Selbstanwendung.
- *Operationalisierung:* [primitives/lifecycle](../primitives/lifecycle.md)
  — das ATS-V-Primitiv `Lifecycle`, das diese Glyphen trägt.
- *Operationalisierung:* [`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009)
  und [`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033)
  — Anti-Patterns, die die Lifecycle-Ordnung auswerten.
