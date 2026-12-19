---
sidebar_position: 9
title: "Shape – Aggregatträger"
description: "Der Shape-Record: das Aggregat sämtlicher von einem Cog deklarierten Architektur-Primitive. Shapes über @arch_module lesen und schreiben."
slug: "/de/docs/architecture-types/primitives/shape"
locale: "de"
canonicalId: "architecture-types/primitives/shape"
canonicalSha256: "cff9692f130384a9"
---

# Shape – Aggregatträger {#shape-aggregate-carrier}

Ein **Shape** in ATS-V ist der Aggregatträger – der Record, der *jedes*
Architektur-Primitiv hält, das ein Cog deklariert, gebündelt als ein
einziger typisierter Wert. Der Shape ist das, was der Architektur-Typechecker
liest, was die Audit-Gates konsumieren und worüber die Kompositionsalgebra
des Projekts Schlüsse zieht.

Wenn Sie nur eine ATS-V-Vertiefung lesen, rundet diese die anderen ab –
sie verknüpft jedes Primitiv miteinander.

## 1. Der Shape-Record {#1-the-shape-record}

Der Träger der Standardbibliothek ist `core.architecture.types.ModuleShape`.
Der Compiler verwendet `verum_kernel::arch::Shape`. Beide halten das
Vorhandensein von Capability-Feldern getrennt von den gespeicherten Listen
fest. Ihre Felder umfassen:

| Feld | Typ | Was es trägt |
|-------|------|-----------------|
| `exposes` | `List<Capability>` | Anderen Komponenten angebotene Capabilities |
| `requires` | `List<Capability>` | Erforderliche Capabilities, die gegen die Rumpf-Nutzungsinferenz geprüft werden |
| `capability_fields` | `CapabilityFieldPresence` | Ob `requires` und `exposes` explizit angegeben wurden, einschließlich leerer Listen |
| `preserves` | `List<BoundaryInvariant>` | Die Invarianten der Boundary, die das Cog einhält |
| `consumes` | `List<Text>` | Erneuerbare / einmalige Laufzeitressourcen |
| `at_tier` | `Tier` | Ausführungsplatzierung |
| `foundation` | `Foundation` | Metatheoretisches Profil |
| `stratum` | `MsfsStratum` | MSFS-Moduli-Stratum |
| `cve_closure` | `CveClosure` | C / V / E-Tripel-Zusammenfassung |
| `lifecycle` | `Lifecycle` | CVE-7-Symbol-Status |
| `composes_with` | `List<Text>` | Kompositions-Allowlist |
| `strict` | `Bool` | Ob Anti-Patterns im Strict-Modus angewendet werden sollen |

Das achte ATS-V-Primitiv – *Boundary* – ist kein einzelnes Shape-Feld;
es wird *synthetisiert* aus `preserves` + den öffentlichen Funktionssignaturen
des Cogs + der projektweiten Wire-Kodierung + dem aus dem Deployment-Ziel
abgeleiteten Standardwert für `physical_layer`.

## 2. Das CveClosure-Tripel {#2-the-cveclosure-triple}

`Shape.cve_closure` fasst die Haltung des Cogs entlang der CVE-Achsen als
Record zusammen:

```verum
public type CveClosure is {
    constructive:        Maybe<Text>,
    verifiable_strategy: Maybe<VerifyStrategy>,
    executable:          Maybe<Text>,
};
```

Drei Felder, jeweils mit `Maybe` typisiert:

- **`constructive`** – `Some(description)`, falls das Cog einen
  Konstruktor mitliefert, mit einer frei formulierten Beschreibung; `None`,
  falls das Cog rein deskriptiv ist.
- **`verifiable_strategy`** – `Some(strategy)`, falls der Inhalt des Cogs
  eine Verifikationsstrategie aus der
  [Verifikationsleiter](../../verification/gradual-verification.md)
  zulässt; andernfalls `None`.
- **`executable`** – `Some(extraction_command)`, falls der Inhalt des
  Cogs extrahiert werden kann; `None`, falls das Cog nur auf dem Papier
  existiert.

`CveClosure` ist zwar *redundant* zum Lifecycle (der den C/V/E-Zustand
bereits kodiert), liefert aber feinkörnigere Informationen für
Audit-Berichte. Beide müssen konsistent sein; eine Abweichung löst
[`AP-015 DeclarationBodyDrift`](../anti-patterns/articulation.md#ap-015) aus.

## 3. Das strict-Flag {#3-the-strict-flag}

`Shape.strict: Bool` steuert, wie streng der Architektur-Typechecker
vorgeht. Standardwert: `false`.

Im Modus `strict: true`:

- Lifecycle ist verpflichtend. Ein Cog ohne `lifecycle: ...` wird
  abgelehnt.
- `Lifecycle.Interpretation` ist verboten
  ([`AP-017`](../anti-patterns/articulation.md#ap-017)).
- Alle Warnungen werden zu Fehlern hochgestuft.
- Hinweise aus der Capability-Inferenz werden zu verpflichtenden
  Deklarationen aufgewertet.

`strict: true` ist die empfohlene Einstellung für produktive Cogs.
Ausgereifte Codebasen aktivieren den Strict-Modus für jedes annotierte
Cog; die Disziplin ist inkrementell – schalten Sie den Strict-Modus für
ein Cog nach dem anderen ein, sobald es heranreift.

## 4. Das Attribut `@arch_module(...)` – vollständige Oberfläche {#4-the-archmodule-attribute-full-surface}

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    lifecycle:     Lifecycle.Theorem("v3.2"),
    at_tier:       Tier.Aot,
    exposes:       [
        Capability.Read(ResourceTag.Database("ledger")),
        Capability.Write(ResourceTag.Database("settlement")),
        Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
    ],
    requires:      [
        Capability.Read(ResourceTag.Logger),
        Capability.Read(ResourceTag.Clock),
    ],
    preserves:     [
        BoundaryInvariant.AllOrNothing,
        BoundaryInvariant.AuthenticatedFirst,
        BoundaryInvariant.BackpressureHonoured,
    ],
    consumes:      ["randomness/16 bytes per call"],
    composes_with: ["payment.fraud", "payment.audit"],
    cve_closure:   CveClosure {
        constructive:        Some("explicit_settlement_constructor"),
        verifiable_strategy: Some(VerifyStrategy.Certified),
        executable:          Some("verum extract --target=rust"),
    },
    strict:        true,
)
module payment.settlement;
```

Jedes Feld ist optional. Die Standardwerte sind praxisnah:

| Feld | Standardwert |
|-------|---------|
| `foundation` | `Foundation.ZfcTwoInacc` |
| `stratum` | `MsfsStratum.LFnd` |
| `lifecycle` | `Lifecycle.Plan("unspecified")` (im nicht-strikten Modus) |
| `at_tier` | `Tier.Aot` |
| `exposes` | Weggelassene Einschränkung; gespeicherte Liste ist leer |
| `requires` | Weggelassene Einschränkung; gespeicherte Liste ist leer |
| `preserves` | `[]` |
| `consumes` | `[]` |
| `composes_with` | (permissiver Standardwert – Importe erlaubt) |
| `cve_closure` | alle `None` |
| `strict` | `false` |

Der Parser hält fest, ob das jeweilige Capability-Feld vorhanden war.
Ein explizites `requires: []` schränkt die erforderlichen Capabilities auf
die leere Menge ein; das Weglassen des Feldes erhebt keine solche Aussage.
`exposes` besitzt ein eigenes Präsenz-Flag. Der Verum-Träger `ModuleShape`
speichert beide Flags in `capability_fields`; eine inferierte Liste wird
nicht zu einer explizit verfassten Absicht.

Ein Cog mit vollständig standardmäßigem Shape trägt über seine reine
Existenz hinaus keine architektonischen Informationen. Der Compiler lehnt
es nicht ab, aber die Audit-Chronik markiert es als `unannotated` und
`verum audit --arch-coverage` meldet es als Abdeckungslücke.

## 5. Wie der Shape geprüft wird {#5-how-the-shape-is-checked}

Der Architektur-Typechecker verifiziert den Shape gegen den Cog-Rumpf in
fünf Phasen:

1. **Feldvalidierung.** Der Typ jedes Feldes wird unabhängig geprüft.
   Ungültige Werte (`Foundation.UnknownProfile(...)` ohne Zitat) werden
   abgelehnt.
2. **Rumpf gegen Shape.** Inferierte Rumpf-Capabilities werden mit einer
   explizit deklarierten `requires`-Einschränkung verglichen. Eine
   Capability außerhalb dieser Einschränkung löst `AP-001` aus. Eine
   weggelassene Anforderung bleibt uneingeschränkt. `exposes` beschreibt
   eine angebotene Oberfläche und kann die Berechtigungen des Rumpfes
   nicht erweitern. Unaufgelöste Aufrufe bleiben sichtbar; ein Teilergebnis
   kann nicht belegen, dass ungenutzte deklarierte Capabilities unnötig
   sind.
3. **Cog-übergreifender Graph.** Die `composes_with`-Kanten werden
   projektweit durchlaufen. Zyklen lösen `AP-003` aus. Die
   Lifecycle-Ordnung löst `AP-009` / `AP-026` aus. Die
   Foundation-Kompatibilität löst `AP-005` aus.
4. **Konsistenz des CVE-Abschlusses.** Lifecycle und CveClosure werden
   gegenseitig auf Konsistenz geprüft. Abweichungen lösen `AP-015` aus.
5. **Strengheitsprüfungen.** Wenn `strict: true` gilt, werden die Regeln
   aus §3 angewendet.

Jede Phase emittiert eigene Diagnosen mit stabilen RFC-Codes.

## 6. Die Shapes eines Projekts auslesen {#6-reading-a-project-s-shapes}

`verum audit --arch-corpus` durchläuft jedes annotierte Cog und gibt ein
strukturiertes Inventar aus:

```text
$ verum audit --arch-corpus

corpus: 267 annotated cogs

  by lifecycle:
    Theorem        : 89
    Definition     : 121
    Conditional    : 31
    Postulate      : 17
    Plan           : 4
    Hypothesis     : 4
    Interpretation : 0
    Retracted      : 1
    Obsolete       : 0

  by tier:
    Aot    : 213
    Interp : 38
    Gpu    : 12
    Check  : 4

  by foundation:
    ZfcTwoInacc       : 256
    Hott              : 8
    Cubical           : 1
    CustomFoundation  : 2

  by stratum:
    LFnd     : 256
    LCls     : 8
    LClsTop  : 1

  strict mode: 121 cogs (45%)
  composes_with cycles: 0

  audit duration: 1.4s
```

Das Inventar eignet sich zur Archivierung. Die `arch-corpus.json` einer
Revision ist Bestandteil der Audit-Chronik.

## 7. Programmatischer Zugriff {#7-programmatic-access}

Der Typ `verum_kernel::arch::Shape` stellt folgende Zugriffsmethoden
bereit, die von der Audit-Pipeline genutzt werden:

- `Shape::lifecycle.cve_glyph()` – kanonische CVE-Glyphe als `&str`.
- `Shape::lifecycle.tag()` – einwertiges Lifecycle-Tag.
- `Shape::lifecycle.rank()` – ganzzahliger Rang.
- `Shape::lifecycle.is_mature_corpus_forbidden()` – genau dann wahr, wenn
  der Lifecycle in ausgereiften Korpora verboten ist (`Interpretation`).

Werkzeuge, die Audit-Berichte verarbeiten – IDEs, Code-Review-Bots –,
sollten diese Zugriffsmethoden verwenden, statt die Werte erneut
abzuleiten.

## 8. Shape-Löschung {#8-shape-erasure}

`Shape` existiert *nur zur Compile-Zeit*. Nachdem die ATS-V-Phase
abgeschlossen ist, löscht der Compiler den Shape und emittiert keine
Laufzeit-Metadaten. Die Architekturinformation ist in Produktions-Binaries
*nicht* vorhanden.

Zwei Ausnahmen:

1. **`@embed_shape(...)`** – Opt-in-Attribut, das die serialisierte Form
   des Shapes als Konstante in das Binary einbettet, für Laufzeit-Introspektion
   (selten, genutzt für selbstbeschreibende Dienste).
2. **Capability-Übergaben** – Capabilities, die über Netzwerkgrenzen
   fließen, werden als Teil des Wire-Formats serialisiert; die
   Laufzeitprüfung auf der Empfängerseite erzwingt die Invariante der
   Capability. Dies ist *nicht* der Shape selbst, sondern ein
   Capability-Wert.

Standardmäßig erfolgt die vollständige Löschung. Produktions-Binaries sind
weder größer noch langsamer noch speicherhungriger, als sie es ohne
ATS-V-Annotationen wären.

## 9. Querverweise {#9-cross-references}

- [Capability](./capability.md) · [Boundary](./boundary.md) ·
  [Composition](./composition.md) · [Lifecycle](./lifecycle.md) ·
  [Foundation](./foundation.md) · [Tier](./tier.md) ·
  [Stratum](./stratum.md) – die sieben typisierten Primitive, die Shape
  aggregiert.
- [CVE-Übersicht](../cve/overview.md) – der zugrunde liegende Rahmen des
  CveClosure-Tripels.
- [Anti-Pattern-Übersicht](../anti-patterns/overview.md) – die 32
  Muster, die Shapes auswerten.
- [Audit-Protokoll](../audit-protocol.md) – der Gate-Runner.
- [Drei orthogonale Achsen](../orthogonality.md) – Capability vs.
  Eigenschaft vs. Kontext.
