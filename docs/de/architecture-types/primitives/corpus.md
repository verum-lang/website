---
sidebar_position: 10
title: "Corpus — Cog-übergreifende Primitive"
description: "Die Korpus-Seite von ATS-V: CorpusInvariant-Varianten, @arch_corpus- / @framework-Deklarationen, transitiver Peer-Walker (AP-019 / AP-024), bridge_corpus- + bridge_tier-Framework-Zitationen. Das Architektur-Primitiv eine Ebene über dem einzelnen Cog-Shape."
slug: "/de/docs/architecture-types/primitives/corpus"
locale: "de"
canonicalId: "architecture-types/primitives/corpus"
canonicalSha256: "b31e69b2e5a6a3b0"
---

# Corpus — Cog-übergreifende Primitive {#corpus-cross-cog-primitives}

Die acht Cog-bezogenen Primitive ([Capability](./capability.md),
[Boundary](./boundary.md), [Composition](./composition.md),
[Lifecycle](./lifecycle.md), [Foundation](./foundation.md),
[Tier](./tier.md), [Stratum](./stratum.md), [Shape](./shape.md))
beschreiben die architektonische Absicht eines *einzelnen Cogs*.
Manche Architekturdefekte sind nicht auf ein einzelnes Cog beschränkt:
Sie manifestieren sich erst, wenn zwei oder mehr Cogs miteinander
komponiert werden. Die **Corpus-Primitive** bilden die Maschinerie
für diese Cog-übergreifenden Prüfungen.

Diese Seite vervollständigt den Katalog der Primitive. Während die
Cog-bezogenen Primitive beantworten: „Wie sieht *dieses* Cog aus?“,
beantworten die Corpus-Primitive: „Wie sieht der *gesamte Graph der
Cogs* zusammen aus?“

## 1. Warum ein separates Primitiv {#1-why-a-separate-primitive}

Cog-bezogene `@arch_module(...)`-Prüfungen greifen während der
eigenen Kompilierung des Cogs — Capability-Disziplin,
Lifecycle-Integrität, der 40-Muster-Katalog für Einzel-Cog-Defekte.
Ein Cog kann jedoch von sich aus Dinge nicht wissen wie:

- Ob seine `composes_with`-Kette einen Zyklus bildet.
- Ob die Foundation, die es beansprucht, mit jedem Cog *konsistent*
  ist, das es transitiv erreicht.
- Ob die Privilegien, die es über `requires` anfordert, von einem
  anderen Cog irgendwo im Korpus *bereitgestellt* werden können.
- Ob ein drei Hops entferntes Cog den Lifecycle unter den Rang
  herabstuft, den dieses Cog beansprucht.

Jede dieser Fragen betrifft eine emergente Eigenschaft des gesamten
Kompositionsgraphen. ATS-V behandelt sie mit einer separaten
Annotation `@arch_corpus(...)`, die am Cog-Wurzelmodul `mod.vr` der
obersten Binärdatei oder Bibliothek angebracht wird. Die Verum-seitige
Oberfläche liegt in
[`core.architecture.corpus`](https://github.com/verum-lang/verum/blob/main/core/architecture/corpus.vr);
die Kernel-seitige Implementierung liegt in
[`crates/verum_kernel/src/arch_corpus.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/arch_corpus.rs).

## 2. Die vier kanonischen Korpus-Invarianten {#2-the-four-canonical-corpus-invariants}

```verum
public type CorpusInvariant is
    | NoCircularDependencies
    | FoundationConsistency
    | NoLAbsClaim
    | CapabilityClosure;
```

Die Größe des Katalogs ist fest auf exakt **4** gepinnt. Das
Hinzufügen einer fünften Variante erfordert RFC ATS-V-008 + eine
Erhöhung des Kernel-seitigen Enums + eine Anpassung des Pin-Tests
(siehe [Cross-Side-Pin](../cross-side-pin.md)).

### 2.1 `NoCircularDependencies` {#2-1-nocirculardependencies}

Der transitive Abschluss der `composes_with`-Kanten ist ein DAG.
Dies ist eine Korpus- und keine Einzel-Cog-Eigenschaft, weil die
Zykluserkennung den vollständigen Graphen erfordert: Die lokale
Deklaration von Cog A, dass es mit B komponiert, enthält keine
Information darüber, ob B (oder der transitive Abschluss von B)
wieder A erreicht.

Der Kernel berechnet die starken Zusammenhangskomponenten (SCCs) des
Kompositionsgraphen und meldet für jede SCC der Größe ≥ 2 eine
`CorpusViolation`. Jede Verletzung führt den vollständigen Zyklus in
`affected_cogs` auf.

**Hinweis**: Der Einzel-Cog-Defekt AP-003 `DependencyCycle` greift,
wenn die *direkten* Peers eines einzelnen Cogs einen Zyklus bilden
(a → b → a, beide Kanten aus a's Deklaration sichtbar). Diese
Korpus-Invariante erfasst den Mehrsprung-Fall (a → b → c → a), bei
dem keine einzelne Cog-Deklaration den vollständigen Ring sieht.

### 2.2 `FoundationConsistency` {#2-2-foundationconsistency}

Für jedes Paar von Cogs `(A, B)`, das durch eine `composes_with`-Kante
verbunden ist:

- Wenn `A.foundation == B.foundation`, ist das Paar trivial
  konsistent.
- Wenn `A.foundation ≠ B.foundation`, muss irgendwo im Korpus eine
  explizite `@framework(bridge_corpus, "A → B", ...)`-Deklaration
  existieren, die einen Funktor benennt, der die Wahrheitswerte von
  Verfeinerungsprädikaten erhält.

Ohne diese Brücke ist der Korpus *kein* kohärentes Beweisuniversum —
Verfeinerungen, die in `A`'s Foundation gültig sind, können sich in
`B`'s Foundation unsinnig auswerten. Der Einzel-Cog-Defekt AP-005
`FoundationDrift` erfasst direkte Kanten; die Korpus-Invariante
erfasst den transitiven Fall über den Peer-Walker (§5).

### 2.3 `NoLAbsClaim` {#2-3-nolabsclaim}

Kein Cog im Korpus darf `stratum = LAbs` deklarieren. `LAbs` ist die
absolute Grenze des Moduli-Raums der Modular-Stratified Foundation —
ein Stratum, das der AFN-T-α-Grenze selbst vorbehalten ist und
niemals von einem produktiven Cog beansprucht werden darf. Der
Einzel-Cog-Defekt AP-011 `AbsoluteBoundaryAttempt` erfasst die lokale
Deklaration; diese Korpus-Invariante ist ihr Sicherheitsnetz-Spiegel
am Korpus-Gate und stellt sicher, dass kein künftiges Refactoring ein
solches Stratum einführen kann, ohne beide Alarme auszulösen.

### 2.4 `CapabilityClosure` {#2-4-capabilityclosure}

Für jedes Cog `A` im Korpus muss jeder Eintrag in `A.requires`
mindestens eine der folgenden Bedingungen erfüllen:

- Ein anderes Cog `B` exponiert die passende Capability (`B.exposes`
  enthält sie).
- Die Capability ist in
  [`core.architecture.capability_ontology`](https://github.com/verum-lang/verum/blob/main/core/architecture/capability_ontology.vr)
  mit `transfers_privilege: true` registriert (die
  AT-1-Abschluss-Registry — derzeit 7 kanonische Einträge: `logger`,
  `metrics`, `tracing`, `config_read`, `config_admin`,
  `supervisor_spawn`, `kernel_intrinsic`).

Ohne Abschluss weist der Korpus *unerfüllte requires* auf — ein Cog
fordert etwas an, das ihm niemand bereitstellt, sodass keine
Ausführung zur Laufzeit tatsächlich die Vorbedingungen von `A`
erfüllt. Die Einzel-Cog-AT-1-Abschlussprüfung sieht nur A's eigene
`requires`; die Korpus-Invariante verifiziert die Cog-übergreifende
Erzeugerseite.

## 3. Die strukturierten Diagnosetypen {#3-the-structured-diagnostic-types}

```verum
public type CorpusViolation is {
    kind:           CorpusInvariant,
    summary:        Text,
    human_message:  Text,
    affected_cogs:  List<Text>,
};

public type CorpusReport is {
    total_cogs: Int,
    violations: List<CorpusViolation>,
};
```

`CorpusReport` ist das aggregierte Ergebnis. Eine leere
`violations`-Liste bedeutet, dass der Korpus jede Invariante bestanden
hat; das Audit-Gate wertet `corpus_report_is_load_bearing(r) == true`
als grünes Licht für die Freigabe eines Release-Builds.

Die einzige Hilfsfunktion:

```verum
public fn corpus_report_is_load_bearing(r: CorpusReport) -> Bool {
    r.violations.len() == 0
}
```

ist das, was `verum audit --gate` prüft, bevor eine
Produktivbereitstellung zugelassen wird.

## 4. Die Annotation — `@arch_corpus(...)` {#4-the-annotation-archcorpus}

Wo `@arch_module(...)` ein einzelnes Cog annotiert, annotiert
`@arch_corpus(...)` die *Wurzel* einer aus mehreren Cogs bestehenden
Binärdatei oder Bibliothek. Die Annotation steht an der
Einstiegs-Deklaration `module ...;` am Kopf der Cog-Wurzel `mod.vr`:

```verum
@arch_corpus(
    bridge_tier:   [],                   // BridgeTier-Liste — siehe §6
    bridge_corpus: ["app → external_oidc"],   // Foundation-Brücken
    invariants:    [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
)
module my_app.root;
```

Wird sie weggelassen, wendet der Kernel den vollständigen kanonischen
Katalog von 4 Invarianten auf jedes Cog im Korpus an — dies ist der
empfohlene Standardwert. Das explizite Auflisten der Invarianten ist
nur dann sinnvoll, wenn der Korpus bewusst auf eine Invariante
*verzichtet* (z. B. ein Korpus in früher Exploration, der noch nicht
zur Foundation-Konsistenz konvergiert ist); das Audit-Bundle
protokolliert den Verzicht und weist ihn als explizite Warnung aus.

## 5. Transitiver Peer-Walker (AP-019 / AP-024) {#5-transitive-peer-walker-ap-019-ap-024}

Zwei der 40 Anti-Patterns erfordern eine **Mehrsprung**-Korpusanalyse
— sie greifen nur, wenn eine Kette der Länge ≥ 2 ein Cog erreicht,
das das Prädikat verletzt, nicht bei direkten Peers (diese werden von
den Einsprung-Mustern AP-005 / AP-009 abgedeckt).

| Anti-Pattern | Prädikat (Tiefe ≥ 2) | Resolver |
|---|---|---|
| AP-019 `FoundationDowngrade` | `self.foundation > terminal.foundation` entlang der Kette | `resolve_transitive_foundation_downgrades` |
| AP-024 `TransitiveLifecycleRegression` | `self.lifecycle.rank > terminal.lifecycle.rank` entlang der Kette | `resolve_transitive_lifecycle_regressions` |


Das gemeinsame graphentheoretische Primitiv liegt in
[`crates/verum_kernel/src/arch_transitive.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/arch_transitive.rs)
als Tiefensuch-Walker:

Der Walker stellt einen einzigen Einstiegspunkt
`for_each_transitive_peer` bereit. Eingaben:

| Parameter | Rolle |
|-----------|-------|
| `registry`| Die vollständige Cog-Registry, nach Namen geschlüsselt. |
| `start`   | Das Start-Cog. |
| `visit`   | Ein Callback, der einmal pro erreichbarem Peer aufgerufen wird. |

Der Walker verwendet eine feste maximale transitive Tiefe von `32`,
entsprechend der an anderer Stelle dieses Abschnitts dokumentierten
Tiefengrenze des Audit-Korpus.

Der Walker emittiert `PeerVisit { path, shape }` für jedes
erreichbare Cog in Tiefe `≥ 1`, wobei `path` die vollständige Kette
aufzeichnet. Die jeweiligen AP-Resolver konsumieren den
Besuchs-Stream und wenden ihr eigenes Prädikat an, wobei sie nach
`path.len() ≥ 3` filtern (= Tiefe ≥ 2 zwischen Start und Endpunkt, da
`path` beide Endpunkte einschließt).

### 5.1 Warum ein gemeinsamer Walker {#5-1-why-a-shared-walker}

Vor dem Walker hätte jedes transitive AP seine eigene Tiefensuche mit
eigener Zyklenvermeidung und Tiefengrenze neu implementiert. Das
schuf drei Probleme:

- **Quadratischer Aufwand** — N transitive APs durchlaufen denselben
  Graphen N-mal.
- **Drift-Risiko** — verschiedene Walker könnten sich über
  Zyklensemantik oder Tiefengrenzen uneinig sein.
- **Korrektheitslücken** — Neuimplementierungen könnten Randfälle
  übersehen, die der kanonische Walker abdeckt.

Das einmalige Bereitstellen des Primitivs bedeutet, dass jedes
künftige transitive AP (z. B. AP-018 `CompositionPathDeception`,
geplant, Tiefe ≥ 2) auf `for_each_transitive_peer` aufbaut, statt
eine eigene Suche zu implementieren.

### 5.2 Zyklenvermeidung {#5-2-cycle-prevention}

`composes_with`-Graphen SOLLTEN azyklisch sein (AP-003 erzwingt
direkte Zyklen, die Korpus-Invariante `NoCircularDependencies`
erzwingt transitive Zyklen). Dennoch schützt sich der Walker gegen
Zyklen für den Fall, dass AP-003 noch nicht gegriffen hat oder die
Registry gerade befüllt wird. Jeder besuchte Cog-Name wird zu einem
`BTreeSet<&str>` hinzugefügt; ein erneuter Besuch bricht sofort ab.

### 5.3 Tiefengrenze {#5-3-depth-bound}

`MAX_TRANSITIVE_DEPTH = 32` — ein Cog-Graph mit 32 Hops Tiefe ist
entweder pathologisch oder befindet sich mitten im Ladevorgang. Die
Grenze verhindert einen Stack-Überlauf bei adversariellen Eingaben;
legitime Korpora haben eine Tiefe `≪ 32` (typisch: Tiefe 4–8 für
mittelgroße Bibliotheken, Tiefe 1–3 für Anwendungen). Wenn der Walker
an der Tiefengrenze abschneidet, wird die Kappung im Besuchs-Stream
gemeldet, sodass Aufrufer sie kennzeichnen können (typischerweise als
Warnung).

## 6. Foundation-übergreifende Brücken — `@framework(...)` {#6-cross-foundation-bridges-framework}

Wenn ein Korpus tatsächlich Foundations mischen muss (z. B. eine
Anwendung, die gegen `Foundation.ZfcTwoInacc` geschrieben ist und ein
kryptographisches Primitiv an ein gegen `Foundation.Cic` geschriebenes
Cog delegiert), wird die Brücke über das Attribut `@framework(...)`
deklariert. Drei Varianten:

```verum
@framework(bridge_corpus, "ZfcTwoInacc → Cic via Curry-Howard")
@framework(bridge_tier,   "Aot → Interp via thin-wrapper FFI")
@framework(ats_v,         "<descriptive citation for AT-discharge>")
```

| Variante | Entlastet | Hinweise |
|---|---|---|
| `bridge_corpus` | `FoundationConsistency` für die benannte Kante | Benennt den Funktor; der Kernel prüft nicht die Korrektheit des Funktors — er prüft nur, dass die Zitation existiert |
| `bridge_tier`   | Tier-übergreifende Komposition (Aot ↔ Interp ↔ Gpu) | Unterscheidet sich von einer Foundation-Brücke — gleiche Foundation, andere Laufzeit |
| `ats_v`         | Das eigene AT-N-Kernel-Entlastungsaxiom des Cogs | Opaker Text — der Prüfer liest ihn |

Der Kernel zeichnet die Zitation auf, verifiziert die Brücke jedoch
nicht mathematisch — diese Verantwortung liegt beim Prüfer (oder bei
einem eigenen Beweisartefakt in
[`verification/external/`](https://github.com/verum-lang/verum/blob/main/verification/external/)).
Die Annotation ist ein *Verpflichtungsmarker*: Der Korpus-Autor hat
sich auf eine bestimmte Brücke festgelegt, und das Audit-Bundle
protokolliert, welche Brücken deklariert wurden und welche Funktoren
sie entlasten.

## 7. Cog-bezogene Disziplin, die den Korpus abschließt {#7-per-cog-discipline-that-closes-the-corpus}

Mehrere Cog-bezogene ATS-V-Annotationen sind für Korpus-Prüfungen
tragend, obwohl sie Cog-bezogene Fakten deklarieren:

| Cog-bezogene Deklaration | Korpus-Abschluss, der sie konsumiert |
|---|---|
| `composes_with: [...]` | `NoCircularDependencies`-Graphkante |
| `foundation: F` | `FoundationConsistency`-Paarprüfung |
| `stratum: S` | `NoLAbsClaim`-Filter (muss `LAbs` ablehnen) |
| `requires: [...]` / `exposes: [...]` | `CapabilityClosure`-Erzeuger/Verbraucher-Paarung |
| `lifecycle: L` | AP-024 transitive Regressionskettenanalyse |

Dies ist die „Hebelwirkung“ von ATS-V: Jede Cog-bezogene Behauptung
fließt direkt in eine Korpus-Invariante ein. Kein Cog muss den Korpus
kennen — der Korpus-Prüfer leitet alles aus der Registry der
Cog-bezogenen `Shape`s ab.

## 8. Komposition mit @arch_module {#8-composition-with-archmodule}

Ein Cog, das an einem Multi-Cog-Korpus teilnimmt, deklariert seine
Cog-bezogene Absicht über `@arch_module(...)`; die Korpus-Wurzel
deklariert die Cog-übergreifende Disziplin über `@arch_corpus(...)`.
Beide komponieren *durch Aggregation*, nicht durch Vererbung:

```verum
// pro Cog (jedes Cog im Korpus besitzt eines)
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LCls,
    lifecycle:  Lifecycle.Theorem("v0.1"),
    exposes:    [Capability.Read(ResourceTag.Database("postgres"))],
    requires:   [],
)
module my_app.persistence.users;

// Korpus-Wurzel (exakt einmal pro Binärdatei/Bibliothek)
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
)
module my_app.root;
```

Wenn der Kernel `arch_phase_one_with(...)` ausführt, durchläuft er
jedes `@arch_module(...)`, um ein Cog-bezogenes `Shape` aufzubauen,
und lässt dann die Korpus-Invarianten über die vollständige Registry
laufen. Ein Fehler in einer der beiden Phasen erzeugt einen
strukturierten `ArchitecturalDefect` mit stabilem RFC-Code (pro Cog:
`ATS-V-AP-NNN`; Korpus: `ATS-V-CORPUS-<name>`).

## 9. Integration in das Audit-Bundle {#9-audit-bundle-integration}

Sowohl Cog-bezogene als auch Korpus-bezogene Prüfungen fließen in den
Aggregator `verum audit --bundle` ein. Das Bundle-JSON enthält:

- Pro Cog: jeden durch AP-001..AP-040 erzeugten
  `ArchitecturalDefect`
- Pro Korpus: jede `CorpusViolation` aus den vier kanonischen
  Invarianten
- Katalogzusammenfassungen: Lifecycle-Verteilung, AP-Häufigkeit,
  Framework-Zitationsgraph
- Entlastungsbeweise: das Verdikt jedes `kernel_arch_*`-Axioms pro
  Cog und insgesamt

Der Korpus-Teil des Bundles ist das, was das Audit-Gate bei der
Freigabe eines Releases inspiziert. Eine leere
`CorpusReport.violations`-Liste ist das tragende Prädikat — siehe die
Hilfsfunktion in §3.

## 10. Selbstanwendung — der Korpus typisiert sich selbst {#10-self-application-the-corpus-types-itself}

Das Cog `core.architecture.corpus` deklariert *selbst*
`@arch_module(foundation: ZfcTwoInacc, stratum: LFnd, lifecycle:
Theorem("v0.1"))`. Der Korpus, der den Korpus-Prüfer enthält, wird vom
Korpus-Prüfer geprüft. Dies ist die Disziplin der
[Selbstanwendung](../self-application.md): ATS-V typisiert seine
eigene Implementierung mit derselben Maschinerie, die es dem
Benutzercode anbietet. Die vier kanonischen Invarianten gelten für
`core.architecture.corpus` ebenso wie für jedes Benutzer-Cog:

- **NoCircularDependencies** — `core.architecture.corpus` komponiert
  mit nichts, was es transitiv re-importiert.
- **FoundationConsistency** — jeder transitive Peer von
  `core.architecture.corpus` ist `ZfcTwoInacc`.
- **NoLAbsClaim** — `core.architecture.corpus` deklariert `LFnd`,
  nicht `LAbs`.
- **CapabilityClosure** — `core.architecture.corpus` benötigt kein
  Privileg jenseits des standardmäßigen Kernel-Entlastungs-Intrinsics.

Dieser Abschluss macht die Korpus-Seite von ATS-V vertrauenswürdig:
Der Verifier des Verifiers ist derselbe wie der Verifier.

## 11. Querverweise {#11-cross-reference}

- [Überblick über den Anti-Pattern-Katalog](../anti-patterns/overview.md)
- [Capability-Ontologie — AT-1-Abschluss](../primitives/capability.md)
- [Cross-Side-Pin-Tests](../cross-side-pin.md)
- [Operationalisierungsoberfläche](../operationalisation.md)
- [Selbstanwendung](../self-application.md)
- [Adversarielle Bedrohungsmodellierung](../red-team.md)
