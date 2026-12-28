---
sidebar_position: 6
title: "CVE — Artikulationshygiene (L6)"
description: "Die Disziplin, die das CVE-Framework vor antiphilosophischen Fallen schützt: Registerverbote, Selbstanwendungsaudit und die Ebene L6, auf der das Framework gegen sich selbst geprüft wird."
slug: "/de/docs/architecture-types/cve/articulation-hygiene"
locale: "de"
canonicalId: "architecture-types/cve/articulation-hygiene"
canonicalSha256: "98d532ff264ec4eb"
---

# CVE — Artikulationshygiene (L6) {#cve-articulation-hygiene-l6}

## CVE-Selbstanwendung des Dokuments {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "CVE-L6 articulation-hygiene discipline — register prohibitions + self-reference operator",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring: Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:   Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.Some(SelfReferenceWitness {
        operator:       "the CVE-L6 hygiene check applied to this very page",
        fixed_point:    "this page surviving its own three register prohibitions",
        fixpoint_class: fixpoint_class_custom_fixpoint(
            "CVE §6.10 self-application — the framework survives its own articulation hygiene"
        ),
    }),
}
```

`Lifecycle`: `[T]` Theorem des L6-Selbstüberlebens (das auf sich selbst
angewandte Framework erfüllt die drei Registerverbote —
siehe §4 unten). Das Feld `self_reference` ist nicht `None`,
da diese Seite genau die Prüfung dokumentiert, die sie auditiert.

Das CVE-Framework ist rekursiv auf sich selbst anwendbar: Es stellt
dieselben drei Fragen an *sich selbst*, die es an jedes andere
Artefakt stellt. Diese rekursive Anwendung verleiht dem Framework
seinen tragenden Status — ein Rahmen, der sich nicht in seinem
eigenen Vokabular artikulieren kann, ist konstruktionsbedingt
schwächer als die Artefakte, die er zu klassifizieren beansprucht.

**Artikulationshygiene** ist die Disziplin, die die
Selbstanwendung vor einer kleinen, aber wohlbekannten Klasse
philosophischer Fallen schützt. Die Hygiene wirkt auf CVE-Ebene **L6**
— der Ebene, auf der das Framework gegen sich selbst geprüft wird.

Diese Seite dokumentiert die Registerverbote, das
Selbstanwendungsaudit und wie Verum Verstöße sichtbar macht.

## 1. Warum eine Artikulationsdisziplin? {#1-why-an-articulation-discipline}

Der CVE-Rahmen ist eine Metadisziplin. Er gilt für:

- gewöhnlichen Code (L0),
- Beweisterme (L1),
- Beweismethoden (L2),
- Metatheorien (L3),
- Architektur-Shapes (L4),
- Auditberichte (L5),
- den Rahmen selbst (L6).

Auf L6 wird der Rahmen *auf* den Rahmen selbst angewendet. Diese
Rekursion lässt bekannte Anti-Patterns aus der Sprachphilosophie zu:

- **Selbstreferenz ohne Operator.** Die Behauptung „dieser Satz
  ist konstruktiv“, ohne anzugeben, *in welchem Register* die
  Behauptung lebt.
- **Registerkollision.** Das Vermischen von Objektebenen- und
  Metaebenen-Vokabular in einer einzigen Behauptung.
- **Unfundierte Universalität.** Die Behauptung „jede Aussage ist
  C-typisiert“, ohne anzugeben, für welche Ebene die Universalität
  gilt.

Diese Fallen sind subtil. Sie treten während der Entwicklung nicht
als offensichtliche Fehler zutage; sie zeigen sich als *logische
Inkonsistenz in der Auditchronik*. Artikulationshygiene fängt sie
ab, bevor es dazu kommt.

## 2. Die Disziplin der Registerverbote {#2-the-register-prohibition-discipline}

Verums Artikulationshygiene setzt auf L6 drei Registerverbote
durch:

### 2.1 Verbot 1 — keine Selbstreferenz ohne Operator {#2-1-prohibition-1-no-self-reference-without-operator}

Jede CVE-Aussage in der Auditchronik MUSS die Ebene angeben, auf
die sie sich bezieht. Eine Aussage der Form „dieses Artefakt ist
C-V-E“ ist nur zulässig, wenn die Ebene explizit ist:

- Gültig: „Auf CVE-L0 ist `add(2, 3) = 5` C-V-E.“
- Gültig: „Auf CVE-L4 ist das Shape von `payment.checkout` C-V-E.“
- Ungültig: „X ist C-V-E.“ (welche Ebene? Objekt? Beweis? Rahmen?)

Registervermischungen sowie Fehlanpassungen zwischen Beobachter und
Register werden auf Typsystemebene durch
[`AP-006 RegisterMixing`](../anti-patterns/classical.md#ap-006)
und
[`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036)
abgefangen, während selbstreferenzielle Shapes ohne expliziten
Operator-Zeugen
[`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)
auslösen.

### 2.2 Verbot 2 — keine Vermischung von Objektebene und Metaebene {#2-2-prohibition-2-no-mixing-object-level-and-meta-level}

Innerhalb einer einzelnen Behauptung müssen alle Terme derselben
Ebene angehören. Ein Satz, der L0-Vokabular mit L4-Vokabular
kombiniert, ist eine Registerkollision:

- Gültig: „Die Funktion `f` (L0) hat den Verfeinerungstyp `Int { self > 0 }`.“
- Gültig: „Das Cog `payment.checkout` (L4) hat den Lifecycle `Theorem`.“
- Ungültig: „Die Funktion `f` hat den Lifecycle `Theorem`.“ — `f` ist L0;
  `Lifecycle` ist L4. Die Aussage ist eine Registerkollision.

### 2.3 Verbot 3 — keine unfundierte Universalität {#2-3-prohibition-3-no-ungrounded-universality}

Allquantifizierungen (∀, „jedes“, „immer“) müssen die Ebene angeben,
über die sie laufen:

- Gültig: „Jedes annotierte Cog (L4) trägt einen Lifecycle.“
- Gültig: „Jede Kernel-Regel (L1/L2) ist auf der Stufe BoundedByOneInaccessible des MSFS-Reflexionsturms zulässig (L3).“
- Ungültig: „Jede Aussage ist C-typisiert.“ (über welche Ebene? nur L0? alle
  Ebenen?)

Unfundierte Universalität ist das subtilste der drei Verbote: Die
unfundierte Aussage *könnte* auf jeder Ebene wahr sein, aber das
Audit kann sie nicht mechanisch verifizieren, weil der
Quantifizierungsbereich undefiniert ist.

## 3. Das L6-Audit-Gate {#3-the-l6-audit-gate}

Dies sind Prüfkriterien für Auditbehauptungen. Das aktuelle `verum audit --bundle`
implementiert keine universelle L6-Selbstanwendungsprüfung über alle Diagnosen,
Zitate und Berichtsfelder. Es gibt Ausführungsdiagnosen mit
`l4_load_bearing: false` aus; dies darf nicht als Beweis dafür dargestellt werden,
dass jede Artikulationsregel geprüft wurde. Siehe das [Auditprotokoll](../audit-protocol.md).

Strukturierte Prädikate auf Typebene im CVE-Artikulationshygiene-Band
(`AP-033`..`AP-040`) sind in
`crates/verum_kernel/src/arch_anti_pattern.rs` implementiert. Während der
ATS-V-Phase des Compilers (`phase_ats_v`) sind `AP-033`, `AP-035` (über
`strict: true`), `AP-037` und `AP-038` direkt gegen geparste
`@arch_module`-Shapes verdrahtet; `has_plan_attribute` (`AP-034`),
`in_mature_corpus` (`AP-035`-Korpus-Flag),
`observer_role_register_mismatches` (`AP-036`) und `self_module_path`
(`AP-040`) werden von `phase_ats_v` noch nicht befüllt (und
`parse_foundation` akzeptiert nur die sechs CHL-Grundlagen, sodass
`AP-039` derzeit über programmatische Kernel-Kontexte sowie
Unit-/Probe-Tests ausgeführt wird).

## 4. Selbstanwendung — überlebt der Rahmen? {#4-self-application-does-the-frame-survive}

Der entscheidende Test der Artikulationshygiene ist, ob der CVE-Rahmen,
wenn er auf sich selbst angewendet wird, die drei Registerverbote
*erfüllt*. Die Antwort lautet **ja** — per Konstruktion.

Die Selbstanwendung des Frameworks:

- *„Ist das CVE-Framework konstruktiv?“* — Ja, auf CVE-L6. Das
  Framework ist in Form von Verum-Typen und Audit-Dispatchern
  realisiert.
- *„Ist das CVE-Framework verifizierbar?“* — Ja, auf CVE-L6. Das
  Manifest der Zuordnung von CVE-Glyphen zu Regeln ist aufzählbar
  und auditiert.
- *„Ist das CVE-Framework ausführbar?“* — Ja, auf CVE-L6. Jedes
  Audit-Gate ist ein ausführbarer Unterbefehl.

Jede Antwort gibt ihre Ebene an (CVE-L6). Das Vokabular jeder Antwort
bleibt innerhalb von L6. Die Universalität ist in der konkreten
Ebene fundiert.

Das Framework *überlebt* daher seine eigene Artikulationshygiene.
Dies ist die Eigenschaft, die CVE als Fundament statt bloßer
Konvention geeignet macht.

## 5. Warum die Verbote notwendig sind {#5-why-the-prohibitions-are-necessary}

Ein naheliegender Einwand: *„Wenn das Framework durch sorgfältige
Anwendung überlebt, warum die Verbote explizit sichtbar machen?“*

Die Antwort: Die Verbote schützen nicht die *vorgesehene* Verwendung
des Frameworks; sie schützen vor seiner *unbeabsichtigten*
Verwendung. Eine Codebasis, die CVE übernimmt, kann Auditberichte
erzeugen, deren Prosa gegen die Hygienedisziplin verstößt. Ohne
L6-Prüfkriterien pflanzen sich Registerverstöße stillschweigend in
die Auditchronik fort.

Die Verbote sind daher *Qualitätskriterien für die Auditchronik* —
analog dazu, wie der Typechecker ein Qualitäts-Gate für den
Quellcode ist. Beide verhindern, dass stillschweigend fehlerhafte
Artefakte in die Produktion gelangen.

## 6. Häufige Auslöser für L6-Registerverbote {#6-common-l6-register-prohibition-triggers}

Drei Muster verstoßen am häufigsten gegen die L6-Prüfkriterien:

**Auslöser 1.** Eine Diagnosemeldung, die Objektebenen-Vokabular
verwendet, um ein Architekturkonzept zu beschreiben:

- Ungültig: „Diese *Funktion* hat den Lifecycle Theorem.“
- Gültig: „Dieses *Cog* hat den Lifecycle Theorem.“

**Auslöser 2.** Eine Auditzusammenfassung, die über Ebenen hinweg
aggregiert, ohne die Ebene anzugeben:

- Ungültig: „Gesamtzahl konstruktiver Artefakte: 1024.“
- Gültig: „Gesamtzahl konstruktiver CVE-L0-Artefakte: 1024.
  Gesamtzahl konstruktiver CVE-L4-Artefakte: 64.“

**Auslöser 3.** Eine Framework-Zitierung, die ein Resultat anhebt,
ohne den Ebenenübergang zu dokumentieren:

- Ungültig: „Zitiert unter `@framework(joux_2009, "Theorem 4.2")`.“
- Gültig: „Zitiert unter `@framework(joux_2009, "Theorem 4.2 — generic group lower bound")`.“
  (die Zitierung gibt an, *welche Art* von Theorem auf *welcher Ebene*)

Die Korrekturen für jeden Auslöser sind beim Chronik-Review und beim
Verfassen von Diagnosen mechanisch.

## 7. Die Verbindung L6 ↔ CVE-AH {#7-the-l6-cve-ah-connection}

Die Artikulationshygiene auf L6 verbindet sich über vier tragende
Anti-Patterns mit dem CVE-Band für Artikulationshygiene:

- [`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036)
  — die Beobachterrolle passt nicht zum Register des
  Behauptungsinhalts. Zu unterscheiden von MTACs
  [`AP-029 MissedAdjoint`](../anti-patterns/mtac.md#ap-029):
  `AP-029` greift bei Architekturentscheidungen (ein Refactoring, das
  ohne seinen inversen Adjungierten behauptet wird); `AP-036` greift
  bei Prosa in der Auditchronik, bei der Beobachterregister und
  Behauptungsinhalt auseinanderfallen.
- [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)
  — `[T]`-Cog im Strict-Modus ohne deklariertes `CognitiveSubstrate`.
  Die Selbstoffenlegung des Substrats ist Teil der L6-Hygiene; siehe
  [Übersicht §4.1 Substrat-Offenlegung](./overview.md#substrate-disclosure).
- [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
  — `[T]`-Cog unter einem Nicht-CHL-Fundament (`CustomFoundation`) ohne
  deklariertes `FormalAnchoring`. Das Architekturgesetz erstreckt sich
  nur dann über Domänen hinweg, wenn die parallele Verankerung explizit
  benannt wird; siehe
  [Übersicht §4.2 Grenze der formalen Verankerung](./overview.md#anchoring-disclosure).
- [`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)
  — selbstreferenzielles `Shape`-Muster ohne deklarierten
  `SelfReferenceWitness`. Operationalisiert die unten stehende
  [Selbstreferenz-Disziplin](#self-reference-spec)
  („niemals Selbst-X, immer Operator + Fixpunkt“). Schließt die
  offene Architekturrevisions-Invariante **R4**.

Zusammen decken die L6-Chronik-Prüfregeln Registerkollisionen auf
Prosaebene ab, während `AP-036`, `AP-038`, `AP-039` und `AP-040`
Registerkollisionen auf Typsystemebene sowie unbezeugte
selbstreferenzielle Konstruktionen abfangen.

## 8. Selbstreferenz: Operator + Fixpunkt als Typsystem-Disziplin {#self-reference-spec}

> **Abschnittsdeklarationen.**
> `FormalAnchoring`: `CurryHowardLawvere` — Banach / Tarski / Adamek
> leben alle innerhalb der CHL-Verankerung (kategoriale Fixpunktsätze).
> `Substrate`: `AnalyticDecompositional`. `Lifecycle`:
> `[T]` Theorem des Architekturgesetzes (operationalisiert über
> [`AP-040`](../anti-patterns/articulation.md#ap-040)).

Das Prinzip der Artikulationshygiene ist eine Spezialisierung des
CVE-Abschlusses auf **selbstreferenzielle Konstrukte**, formuliert
auf CVE-L4 (Architekturgesetz) und operationalisiert auf CVE-L0 durch
[`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040):

> **Prinzip (CVE-L4).** Für jedes auf CVE-L0 zugelassene
> selbstreferenzielle Konstrukt $X$ ist die Identität des Konstrukts
> nicht die bloße Behauptung „$X$ ist $X$“, sondern der Fixpunkt
> $\mathrm{Fix}(\mathcal{T}_X)$ eines explizit benannten Operators
> $\mathcal{T}_X$ unter einem auf CVE-L4 zitierten Fixpunktsatz.

Die CVE-Zerlegung:

| Achse | Realisierung |
|---|---|
| **C** | der Operator $\mathcal{T}_X$ wird **konstruktiv** angegeben — eine explizite Transformationsregel auf dem Argument |
| **V** | die Existenz des Fixpunkts wird über einen Fixpunktsatz **bewiesen**: Banach für kontrahierende Operatoren, Tarski–Knaster für monotone, Adamek für stetige Funktoren auf kovollständigen Kategorien |
| **E** | der Fixpunkt wird **berechnet** — Iterationen $x_{n+1} = \mathcal{T}_X(x_n)$, $x = \lim x_n$ sind ein Programm |

Das Prinzip gilt in jeder Domäne, in der Selbstreferenz auftritt:

| Domäne | Die Selbst-X-Form | Artikulationshygiene |
|---|---|---|
| Mathematik | „die Menge aller Mengen, die sich nicht selbst enthalten“ | Operator + Fixpunkt in einer Kategorie, in der ein solcher Punkt existiert und eindeutig ist |
| Softwaretechnik | selbstmodifizierender Code | typsichere Metaprogrammierungsumgebung; zuerst den Transformationsoperator konstruieren, dann den stabilen Punkt finden |
| Rechtssystem | eine Verfassung, die ihre eigene Änderung regelt | ein formales Änderungsverfahren (Operator) + der Fixpunkt als stabile Verfassung, die Iterationen von Änderungen übersteht |
| KI-Architektur | ein selbstmodifizierender Trainingsprozess | Meta-Lern-Operator + Fixpunkt als stabile Architektur, die Meta-Training übersteht |
| Organisationsstruktur | eine Organisation, die sich selbst umstrukturiert | formales Umstrukturierungsverfahren (Operator) + Fixpunkt als stabile Struktur |

Die Technik der Artikulationshygiene ist die **konstruktive
Umgehung** der Familie der No-Go-Theoreme (Russell, Gödel, Tarski,
Lawvere und deren Verallgemeinerungen). Diese Sätze zeigen: In
einem vollständigen System führt jede „Selbst-X“-Formulierung zu
einem Paradoxon. Die Hygiene bietet einen operationalen Weg, mit
selbstreferenziellen Konstrukten zu arbeiten, **ohne** in ein
Paradoxon zu geraten: statt „Selbst-X“ ein Operator und sein
Fixpunkt in einer geeigneten Kategorie. Dies ist nicht nur in der
Mathematik anwendbar, sondern in jeder Domäne, in der Analoga
dieser No-Go-Theoreme wirken (Softwaresysteme über die
Berechenbarkeitstheorie, Rechtssysteme über No-Go-Theoreme zur
vollständigen Selbstvalidierung usw.).

Die operationale Lesart: **Auf CVE-L0 (Objektebene) ist eine
selbstreferenzielle Behauptung nur dann zulässig, wenn sie als
Fixpunkt eines explizit benannten Operators unter einem
CVE-L4-Fixpunktklassensatz neu artikuliert wird.** Jede
selbstreferenzielle `Shape`-Deklaration auf CVE-L0 ohne expliziten
`SelfReferenceWitness` ist operational nicht von einer
Russell-Paradoxon-Konstruktion zu unterscheiden; die bloße Behauptung
„X ist X“ (oder ihre CVE-L0-Analoga — ein Cog, das sich selbst in
`composes_with` zitiert, eine Capability, die auf das eigene Holon
des Cogs zielt, eine Verfassung, die ihr eigenes Änderungsverfahren
ratifiziert) löst
[`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)
aus (`Error` im Strict-Modus, sonst `Warning`).

Verum operationalisiert diese Disziplin durch zwei erstklassige
Typen und ein dediziertes Anti-Pattern.

### 8.1 Die zwei erstklassigen Typen {#8-1-the-two-new-types}

#### Klassifikator der universellen Eigenschaft {#fixpoint-class-universal}

Kategorientheoretisch ist ein Fixpunktsatz die Aussage, dass für
eine gewählte Kategorie $\mathcal{C}$ und eine gewählte Klasse von
Endomorphismen $\mathcal{E} \subseteq \mathrm{End}(\mathcal{C})$
jedes $\mathcal{T} \in \mathcal{E}$ einen Fixpunkt
$\mathrm{Fix}(\mathcal{T})$ besitzt — und, sofern anwendbar, der
Fixpunkt eindeutig ist. Der Typ der Fixpunktzeugen wird daher durch
das Tripel $(\mathcal{C}, \mathcal{E}, \mathrm{Theorem})$ indiziert:

$$
\mathrm{FixpointClass} \;\cong\;
  \sum_{\mathcal{C} : \mathrm{Cat}}
    \sum_{\mathcal{E} : \mathrm{Sub}(\mathrm{End}(\mathcal{C}))}
      \mathrm{Theorem}\bigl(\forall\, \mathcal{T} \in \mathcal{E}.\;
        \exists\, \mathrm{Fix}(\mathcal{T})\bigr).
$$

Der Verum-seitige `FixpointClass`
(`core.architecture.types.FixpointClass`, gespiegelt durch
`verum_kernel::arch::FixpointClass`) bewohnt diesen universellen
Klassifikator direkt: Er ist der Record-Typ
$(\mathrm{category}, \mathrm{endomorphism\_class}, \mathrm{theorem})$,
wobei jede Komponente ein eigenes Enum ist:

```verum
public type FixpointCategory is
    | CompleteMetricSpace
    | CompleteLattice
    | CocompleteCategory
    | CustomCategory(Text);

public type EndomorphismClass is
    | Contracting
    | Monotone
    | ContinuousFunctor
    | CustomEndomorphismClass(Text);

public type FixpointTheorem is
    | Banach
    | Tarski
    | Adamek
    | Custom(Text);

public type FixpointClass is {
    category: FixpointCategory,
    endomorphism_class: EndomorphismClass,
    theorem: FixpointTheorem,
};
```

Die drei benannten Sätze — Banach, Tarski–Knaster, Adamek — werden
durch **Smart Constructors** erzeugt, die die kanonischen Tripel
$(\mathcal{C}, \mathcal{E}, \mathrm{Theorem})$ festlegen:

| Smart Constructor | $(\mathcal{C}, \mathcal{E}, \mathrm{Theorem})$ | Eindeutigkeit |
|---|---|---|
| `fixpoint_class_banach()` | (`CompleteMetricSpace`, `Contracting`, `Banach`) | eindeutig |
| `fixpoint_class_tarski()` | (`CompleteLattice`, `Monotone`, `Tarski`) | Existenz garantiert; Eindeutigkeit bedingt |
| `fixpoint_class_adamek()` | (`CocompleteCategory`, `ContinuousFunctor`, `Adamek`) | eindeutig bis auf kanonischen Isomorphismus (Initialalgebra) |
| `fixpoint_class_custom_fixpoint(citation)` | (`CustomCategory(citation)`, `CustomEndomorphismClass(citation)`, `Custom(citation)`) | wie zitiert |

Ein Zeuge wird ergonomisch durch Aufruf von `fixpoint_class_banach()`
konstruiert (entsprechend
`verum_kernel::arch::FixpointClass::banach()` auf der Kernel-Seite),
während Kategorie und Endomorphismenklasse als erstklassige abfragbare
Felder exponiert bleiben, statt in einem flachen Tag verborgen zu sein.

Das Tripel ist **offen**: Weitere benannte Sätze (Verbandsvariante
nach Knaster–Tarski, Kleene-Fixpunktsatz auf dcpos, Brouwer für
stetige Selbstabbildungen kompakter konvexer Mengen, Lefschetz für
algebraisch-topologische Abbildungen, …) werden über
`fixpoint_class_custom_fixpoint(citation)` mit einer
`@framework(...)`-Zitierung zugelassen und lassen sich über
`verum audit --framework-axioms` aufzählen. Werden dem
Framework-Register eines Projekts neue Fixpunktsätze hinzugefügt,
erweitert sich der universelle Klassifikator, ohne dass ein Enum
geändert werden muss.

Seitenübergreifende Parität: Jeder Smart Constructor sowie jede
Variantenkomponente der Enums wird durch
`pin_fixpoint_class_four_canonical` in
`crates/verum_kernel/tests/k_arch_v_alignment.rs` pin-getestet.

**`SelfReferenceWitness`**
(`core.architecture.types.SelfReferenceWitness`) verpackt das
Paar aus Operator + Fixpunkt zuzüglich der zitierten Fixpunktklasse:

```verum
public type SelfReferenceWitness is {
    operator: Text,        // path to the cog implementing T_X
    fixed_point: Text,     // path to the cog implementing Fix(T_X)
    fixpoint_class: FixpointClass,
};
```

Der Zeuge liegt in `ShapeDeclarations.self_reference:
Maybe<SelfReferenceWitness>`
(`core.architecture.types.ShapeDeclarations`) neben
`purpose`, `substrate`, `anchoring` und `e_sense`. Das Prädikat
`check_self_reference_without_operator` von `AP-040` in
`crates/verum_kernel/src/arch_anti_pattern.rs` erzwingt, dass
jedes Cog, dessen `Shape` ein Selbst-X-Muster aufweist, einen
Zeugen ungleich `None` trägt.

### 8.2 Die Erkennungsregel (AP-040) {#8-2-the-detection-rule-ap-040}

In `verum_kernel::arch_anti_pattern::check_self_reference_without_operator`
(ausgeführt durch Kernel-Unit-Tests und `arch_probe`;
`ctx.self_module_path` wird von `phase_ats_v` oder
`verum audit --arch-corpus` noch nicht befüllt) weist das `Shape` eines
Cogs ein **Selbst-X-Muster** auf, wenn `self_path` nicht leer ist und
mindestens eine der folgenden Bedingungen erfüllt ist:

1. Der eigene Modulpfad des Cogs (`self_path`) erscheint in
   `composes_with` (die häufigste Variante).
2. Ein Eintrag `Capability.Read` oder `Capability.Write` in `exposes`
   oder `requires` zielt auf eine Ressource, deren Tag-Zeichenkette
   `self_path` enthält (zum Beispiel
   `Capability.Read(ResourceTag.Database("synarc.governance.constitution"))`
   aus dem Cog `synarc.governance.constitution`).
3. Eine `Capability.CustomCapability(tag)` in `exposes` oder `requires`,
   deren Tag `self_path` enthält (zum Beispiel `synarc:holon/<self>`).

Liegt Selbst-X vor, löst `AP-040` aus (`Error` im Strict-Modus, sonst
`Warning`), sofern `Shape.declarations.self_reference` keinen expliziten
Zeugen trägt.

### 8.3 Ausgearbeitetes Beispiel — ein Cog für Verfassungsänderungen {#8-3-worked-example-a-constitution-amendment-cog}

**Ohne Zeugen (löst AP-040 aus, wenn `self_module_path` angegeben ist):**

```verum
@arch_module(
    foundation:             Foundation.ZfcTwoInacc,
    stratum:                MsfsStratum.LFnd,
    lifecycle:              Lifecycle.Theorem("v1.0"),
    composes_with:          ["synarc.governance.constitution"],  // SELF
    strict:                 true,
    cve_closure_C:          "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E:          "verum audit --arch-discharges",
    // declarations omitted: strict mode triggers AP-037/AP-038, and AP-040
    // rejects the unwitnessed self-reference when self_module_path is checked
)
module synarc.governance.constitution;
```

Das Cog zitiert sich selbst in `composes_with` (die
Russell-Paradoxon-Form: „die Verfassung setzt sich aus der
Verfassung zusammen“). Unter `check_self_reference_without_operator`
weist der Strict-Modus die Deklaration mit dem Schweregrad `Error`
zurück.

**Mit Zeugen (von AP-037, AP-038 und AP-040 zugelassen):**

```verum
@arch_module(
    foundation:             Foundation.ZfcTwoInacc,
    stratum:                MsfsStratum.LFnd,
    lifecycle:              Lifecycle.Theorem("v1.0"),
    composes_with:          ["synarc.governance.constitution"],  // SELF, witnessed
    strict:                 true,
    cve_closure_C:          "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E:          "verum audit --arch-discharges",
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Constitutional amendment ratification fixed point",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "synarc.governance.amendment_operator",
            fixed_point:    "synarc.governance.constitution",
            fixpoint_class: fixpoint_class_banach(),
        }),
        ..shape_declarations_empty()
    },
)
module synarc.governance.constitution;
```

Der Zeuge artikuliert das bloße Selbst-X neu als: *Die Verfassung
ist der eindeutige Fixpunkt des Änderungsoperators unter dem Satz
von Banach*. `AP-040` lässt das Cog zu, weil `self_reference` vorhanden
ist; jeder benutzerdefinierte Fixpunktsatz, der über
`fixpoint_class_custom_fixpoint(citation)` angegeben wird, wird mit
einem `@framework(...)`-Marker gekoppelt, sodass
`verum audit --framework-axioms` die zitierte Basis aufzählt.

### 8.4 Anwendung der Disziplin auf bestehende Chain-Funktionen {#8-4-the-discipline-applied-to-existing-chain-features}

Mehrere Konzepte auf Chain-Ebene, die wie Selbstreferenz aussehen,
sind als Operator + Fixpunkt artikuliert. Die folgenden Pfade
benennen Module im **Chain**-Projekt, nicht im Verum-Compiler-/Stdlib-Baum
— keiner davon löst sich unter `core/` oder `crates/` auf, und sie dienen
als illustrative externe Beispiele:

| Konzept | Operator | Fixpunkt | Klasse |
|---|---|---|---|
| Rotation des Validatoren-Sets (§A2.6) | `synarc.consensus.rotation_operator` | aktives Validatoren-Set | `fixpoint_class_tarski()` (monoton auf einsatzgewichtetem Verband) |
| Koinduktive Bewachtheit von Holons (§L6) | `synarc.cognition.holon_operator` | selbstähnliches Holon in Tiefe N | `fixpoint_class_adamek()` (stetiger Funktor auf Koalgebra) |
| Kanonische Diakrisis-Artikulation (§A1.1) | `core.math.diakrisis.canonicalize` | eindeutige kanonische Form | `fixpoint_class_banach()` (kontrahierend auf Bures-Metrik) |
| Selbstanwendung des Audit-Bundles (§L4) | `chain.audit.self_audit` | Audit-Cog mit `[T]`-Status | `fixpoint_class_custom_fixpoint("CVE chronicle self-application")` |

Jedes dieser Beispiele ist eine legitime Selbstreferenz, weil das
Cog den Operator und den Fixpunkt explizit deklariert. `AP-040` fängt
Cogs ab, die Selbstreferenz aufweisen, ohne einen Zeugen zu deklarieren.

## 9. Die angewandte Disziplin — ein Chronik-Review-Beispiel {#8-the-discipline-applied-a-real-example}

Ein kurzes ausgearbeitetes Beispiel für ein L6-Review an Chronik-Prosa.
Angenommen, eine Notiz in der Auditchronik enthält:

```text
gate: counterfactual
verdict: "every counterfactual scenario is HoldsBoth"
```

Die Prüfung gegen Verbot 3 markiert *unfundierte Universalität* —
über welche Szenarien? Alle möglichen Szenarien, die Standard-Testbatterie
mit fünf Einträgen oder benutzerdefinierte Paare?

Mit explizitem Geltungsbereich umgeschrieben:

```text
gate: counterfactual
verdict: "the identity_holds_both entry in the five-entry default battery reports HoldsBoth"
```

Die eingegrenzte Aussage benennt den exakten Eintrag und Urteilsarm,
sodass ein Auditor die Behauptung direkt anhand von
`target/audit-reports/counterfactual.json` verifizieren kann.

## 10. Querverweise {#9-cross-references}

Beziehungsmarker gemäß der in
[Drei Achsen §5](./three-axes.md#5-cross-references) eingeführten
Konvention:

- *Rahmen:* [CVE-Übersicht](./overview.md) — universelles
  CVE-Architekturgesetz (diese Seite operationalisiert L6).
- *Rahmen:* [Drei Achsen](./three-axes.md) — C/V/E-Achsen, deren
  L6-Selbstanwendung diese Seite auditiert.
- *Rahmen:* [Sieben Ebenen](./seven-layers.md) — wo L6 in der
  Schichtung sitzt.
- *Operationalisierung:* [`AP-006 RegisterMixing`](../anti-patterns/classical.md#ap-006)
  und [`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036)
  — Typsystem-Gegenstücke für Registerkollisionen.
- *Operationalisierung:* [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)
  — Substrat-Selbstoffenlegung (siehe
  [Übersicht §4.1](./overview.md#substrate-disclosure)).
- *Operationalisierung:* [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
  — Grenze der formalen Verankerung (siehe
  [Übersicht §4.2](./overview.md#anchoring-disclosure)).
- *Operationalisierung:* [`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)
  — Disziplin aus Operator+Fixpunkt für Selbstreferenz (siehe
  [§8 oben](#self-reference-spec)).
- *Operationalisierung:* [Auditprotokoll](../audit-protocol.md)
  — Gate-Runner und Geltungsbereich von `--bundle`-Diagnosen.
