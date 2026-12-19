---
sidebar_position: 15
title: "Selbstanwendung – ATS-V annotiert durch ATS-V"
description: "ATS-V typisiert sich selbst. Jedes Primitiv des Architektur-Typsystems ist in einem Verum-Cog deklariert, dessen eigener Shape von genau demselben Architektur-Typechecker geprüft wird."
slug: "/de/docs/architecture-types/self-application"
locale: "de"
canonicalId: "architecture-types/self-application"
canonicalSha256: "12837c3db477460e"
---

# Selbstanwendung – ATS-V annotiert durch ATS-V {#self-application-ats-v-annotated-by-ats-v}

Ein Korrektheitsanspruch in einem System, das andere klassifiziert, ist nur
dann tragend, wenn *das System seine eigene Klassifizierung übersteht*. Ein
Typsystem, das sich selbst nicht typisieren kann; ein Verifikations-Framework,
das seine eigene Korrektheit nicht verifizieren kann; ein Architektur-Typsystem,
das seine eigenen Primitive nicht annotieren kann – jedes davon ist durch
Konstruktion schwächer als die Artefakte, über die es zu herrschen
beansprucht.

ATS-V ist **selbstanwendbar**. Jedes Primitiv des Architektur-Typsystems –
`Capability`, `Boundary`, `Composition`, `Lifecycle`, `Foundation`, `Tier`,
`Stratum`, `Shape` – ist in einem Verum-Cog deklariert, dessen eigener
`Shape` von genau demselben Architektur-Typechecker geprüft wird.

Diese Seite dokumentiert die Selbstanwendung: welches Cog die Typen von
ATS-V deklariert, was sein Shape behauptet und warum die Selbstanwendung
mehr ist als Ästhetik – sie ist der *Test* dafür, dass die Primitive von
ATS-V hinreichend sind.

## 1. Das Cog, das ATS-V deklariert {#1-the-cog-that-declares-ats-v}

Die Primitive von ATS-V leben in `core.architecture.types`. Die eigene
`@arch_module(...)`-Annotation des Cogs lautet:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Theorem("v0.1"),
)
module core.architecture.types;

// `Bool`, `Int`, `Maybe`, `List` und `Text` sind eingebaut — es gibt
// kein `core.prelude`, aus dem sie per `mount` geladen werden müssten,
// und es ist kein `mount` erforderlich.

// =====================================================================
// Die acht Architektur-Primitive — hier deklariert, von ATS-V geprüft
// =====================================================================

public type Capability is
    | Read(ResourceTag)
    | Write(ResourceTag)
    | Exec(ExecTarget)
    | Escalate(PrivilegeRealm)
    | Spawn(TaskLifetime)
    | TimeBound(ExpirationPolicy)
    | Persist(PersistenceMedium)
    | Network(NetProtocol, NetDirection)
    | CustomCapability(Text);

public type Boundary is { ... };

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

// ... die übrigen Primitive ...
```

Das Cog deklariert sich selbst als `[T]`-Theorem, Fundierung
ZFC + 2-inacc, Stratum LFnd. Der Compiler verifiziert diese Behauptungen
gegen den Rumpf – genau so, wie er es für jedes andere annotierte Cog
täte.

## 2. Die Disziplin – kein privilegierter Ausweg {#2-the-discipline-no-privileged-escape}

Die entscheidende Disziplin: Es gibt **kein privilegiertes Schlupfloch**.
Der Architektur-Typechecker, der Anwendungscode validiert, *validiert auch*
`core.architecture.types`. Wenn das Architektur-Typsystem einen Shape
ablehnt, schließt das Shapes ein, die zu seiner eigenen Implementierung
gehören.

Drei konkrete Konsequenzen:

1. **Der `[T]`-Lifecycle des Cogs verlangt, dass jede öffentliche Funktion
   `@verify(...)` trägt.** Und das tun sie – die Typdefinitionen sind
   Deklarationen der `Definition`-Klasse, deren Entladung trivial ist.
2. **Die Deklaration `Foundation.ZfcTwoInacc` des Cogs wird gegen seine
   Importe geprüft.** Es bindet lediglich `core.prelude` ein (das selbst
   ZFC-fundiert ist), sodass die Fundierungsdisziplin gewahrt bleibt.
3. **Die `composes_with`-Disziplin des Cogs wird geprüft.** Das Cog wird
   von `core.architecture.checks` und vielen weiteren Cogs eingebunden;
   der Cog-übergreifende Graph achtet die Lifecycle-Ordnung und die
   Capability-Disziplin.

## 3. Warum Selbstanwendung mehr ist als Ästhetik {#3-why-self-application-is-more-than-aesthetics}

Ein Primitiv, das ATS-V selbst benötigt, aber in seiner eigenen Oberfläche
nicht ausdrücken kann, ist durch Konstruktion ein Primitiv, das *nicht*
in die kanonische Menge gehört. Selbstanwendung ist der *Test* dafür, dass
die Primitive hinreichend sind.

Drei Beispieltests:

### 3.1 Test: Kann ATS-V seinen eigenen Fundierungscharakter ausdrücken? {#3-1-test-can-ats-v-express-its-own-foundational-character}

Das Cog deklariert `Foundation.ZfcTwoInacc` und `MsfsStratum.LFnd`.
Diese Primitive genügen – es ist keine Erweiterung der `Foundation`- oder
`MsfsStratum`-Varianten nötig, um das Cog zu typisieren. ✓

### 3.2 Test: Kann ATS-V seine eigene Capability-Disziplin ausdrücken? {#3-2-test-can-ats-v-express-its-own-capability-discipline}

Das Cog besitzt ein leeres `exposes` und ein leeres `requires` – es stellt
nur Typdefinitionen bereit und *tut* nichts. Das `[]` (leere Liste) des
Capability-Primitivs genügt für diesen Fall. ✓

### 3.3 Test: Kann ATS-V seine eigenen Kompositionsregeln ausdrücken? {#3-3-test-can-ats-v-express-its-own-composition-rules}

Das Cog bindet `core.prelude` ein und wird von vielen nachgelagerten Cogs
eingebunden. Das `composes_with`-Primitiv (mit seinen Erhaltungsregeln
für Capabilities und Lifecycle) genügt, um den Importgraphen des Cogs zu
typisieren. ✓

Würde einer dieser Tests *fehlschlagen* – ließe sich das Cog nicht mit
seinen eigenen Primitiven typisieren –, wäre das ein Hinweis auf ein
fehlendes Primitiv. Verums Primitive sind im Laufe der Zeit genau aufgrund
solcher Tests gewachsen; die heutigen acht sind die *minimale hinreichende
Menge*.

## 4. Die durch `Lifecycle.Theorem` geerdete Rekursion {#4-the-recursion-grounded-by-lifecycle-theorem}

Ein potenzielles Anti-Pattern: ein infiniter Regress, bei dem die
Korrektheit des Typsystems von seiner eigenen Korrektheit abhängt.
Selbstanwendung ohne Erdung wäre zirkulär – die `Lifecycle.Theorem`-Behauptung
des Cogs hängt von der Korrektheit des Architektur-Typsystems ab, also
von genau dem, was das Cog definiert.

Die Rekursion wird durch zwei Faktoren *geerdet*:

1. **Der Lifecycle lautet `Theorem("v0.1")`** – eine *konkrete* Version.
   Künftige Versionen mögen `Theorem("v0.2")` usw. heißen, doch die
   Korrektheit der aktuellen Version hängt nicht von künftigen Versionen ab.
2. **Die vertrauenswürdige Basis ist unabhängig.** Die Primitive von ATS-V
   sind in Verum definiert, aber der *Checker* ist in Rust in
   `verum_kernel::arch` implementiert. Die Rust-Implementierung ist
   unabhängig auditierbar; die Verum-seitigen Primitive sind ein *Spiegel*,
   dessen Gleichlauf durch Kernel-seitige Tests festgeschrieben ist.

Die Rekursion ist daher eine Rekursion der *Testierung* (das Cog testiert
seinen eigenen Shape), nicht aber des *Bootstrappings* (der Checker läuft
nicht in genau jenem Verum-Code, den er prüft).

## 5. Die Perspektive der sieben CVE-Schichten {#5-the-cve-seven-layer-perspective}

Selbstanwendung ist eine CVE-L6-Frage: *Ist das Framework C-V-E, wenn es
auf sich selbst angewendet wird?* Siehe
[CVE – Artikulationshygiene](./cve/articulation-hygiene.md)
für die Disziplin des L6-Registerverbots.

Die Selbstanwendung von ATS-V beantwortet L6 positiv:

- **C:** Die Primitive sind als Verum-Typen realisiert – ✓.
- **V:** Das Cog wird vom Architektur-Typsystem typgeprüft – ✓.
- **E:** Die Typdefinitionen lassen sich trivial extrahieren – ✓.

Alle drei auf L6. Das Framework übersteht die Selbstanwendung.

## 6. Der Eintrag in der Audit-Chronik {#6-the-audit-chronicle-s-record}

`verum audit --arch-corpus` führt `core.architecture.types` in seinem
Inventar auf. Der Eintrag des Cogs:

```json
{
  "cog":         "core.architecture.types",
  "lifecycle":   { "variant": "Theorem", "since": "v0.1", "rank": 6 },
  "foundation":  "ZfcTwoInacc",
  "stratum":     "LFnd",
  "at_tier":     "Aot",
  "exposes":     [],
  "requires":    [],
  "composes_with": [],   // permissiver Standardwert
  "self_attesting": true
}
```

Das Feld `self_attesting: true` ist informativ – es markiert Cogs, die
zur eigenen Implementierung von ATS-V beitragen. Prüfer untersuchen
diese Cogs mit besonderer Sorgfalt, weil ihre Shapes für das übrige
Audit tragend sind.

## 7. Der Kernel-seitige Spiegel {#7-the-kernel-side-mirror}

Das Verum-seitige `core.architecture.types` besitzt einen Kernel-seitigen
Spiegel im Modul `arch` des vertrauenswürdigen Kernels. Beide werden
durch die Kernel-Testsuite synchron gehalten – jede auf der einen Seite
hinzugefügte Variante hat eine entsprechende Variante auf der anderen.

Dieser Spiegel ist selbst ein architektonisches Artefakt. Die Kernel-Seite
ist die *vertrauenswürdige Basis* (der Kernel, der die Prüfungen ausführt);
die Verum-Seite ist die *Selbstanwendungsoberfläche* (die Typdefinitionen,
die der Kernel untersucht). Ein Auseinanderlaufen der beiden manifestiert
sich als Fehlschlag eines Tests in der Kernel-Testsuite.

Diese Disziplin wurde über mehrere Revisionen hinweg ohne Abweichungen
ausgeliefert. Neue Primitive – als ATS-V von sechs auf acht Primitive
wuchs – wurden synchron auf beiden Seiten hinzugefügt, wobei die Testsuite
die Parität erzwang.

## 8. Der abschließende Ringschluss {#8-the-final-closure}

Selbstanwendung schließt das Framework. ATS-V besagt: *Jedes Cog deklariert
seinen Shape; der Shape wird geprüft; Defekte treten als RFC-kodierte
Diagnosen zutage*. Das Framework schließt sich selbst in dieses „jedes Cog“
ein – und es besteht die Prüfung.

Dieser Ringschluss macht ATS-V als Fundament statt bloßer Konvention
tauglich. Ein Framework, das von seiner eigenen Disziplin ausgenommen ist,
ist durch Konstruktion schwächer als seine eigene Disziplin. ATS-V ist
nicht ausgenommen.

## 9. Querverweise {#9-cross-references}

- [Architecture-as-Types – Übersicht](./index.md) – das Framework
  angewendet auf Benutzercode.
- [Die acht Architektur-Primitive](./primitives/overview.md)
  – die kanonische Menge, die durch die Selbstanwendung getestet wird.
- [CVE – Artikulationshygiene](./cve/articulation-hygiene.md) –
  die Disziplin des L6-Registerverbots, die durch die Selbstanwendung
  erfüllt wird.
- [Audit-Protokoll](./audit-protocol.md) – die Audit-Chronik, welche die
  Selbsttestierung aufzeichnet.
