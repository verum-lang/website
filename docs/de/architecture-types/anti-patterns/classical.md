---
sidebar_position: 2
title: "Capability- und Kompositionskern (AP-001 .. AP-010)"
description: "Die ersten zehn ATS-V-Anti-Patterns: Capability-Disziplin, Kompositionsalgebra, Lifecycle-Ordnung, Fundament-Drift, Register-Vermischung, Transaktions-/Ressourcenüberspannung, Vollständigkeit der CVE-Closure."
slug: "/de/docs/architecture-types/anti-patterns/classical"
locale: "de"
canonicalId: "architecture-types/anti-patterns/classical"
canonicalSha256: "0d81ed9a9e7166f5"
---

# Capability- und Kompositionskern (AP-001 .. AP-010) {#capability-composition-core-ap-001-ap-010}

Band 1 deckt die architektonischen Defekte ab, die unmittelbar aus den
acht [ATS-V-Primitiven](../primitives/overview.md) und der Disziplin der
[CVE-Closure](../cve/overview.md) folgen. Jedes Pattern in diesem Band
löst während der Phase **arch-check** aus (Cog für Cog, bevor Komposition
betrachtet wird), und für jedes gibt es eine Behebung, die keine
Neugestaltung der umgebenden Architektur erfordert.

Diese Seite ist die operationale Referenz: Jeder Eintrag enthält ein
präzises Prädikat, paraphrasiert aus dem kanonischen Anti-Pattern-Katalog
und seinen Prädikaten pro Pattern, ein ausgearbeitetes Beispiel, die vom
Compiler ausgegebene Diagnose sowie die kanonische Behebung.

Für die Gesamtstruktur des Katalogs siehe
[Anti-Pattern-Übersicht](./overview.md). Für die Formalisierung auf
Prädikatebene siehe
[Verifikation → Soundness-Gates](../../verification/soundness-gates.md).

---

## AP-001 — CapabilityEscalation {#ap-001}

**Schweregrad:** Fehler im Strict-Modus, Warnung im Soft-Modus · **Phase:** arch-check · **Stabil seit:** v0.1

**Prädikat.** `forall c ∈ inferred_used_capabilities(cog).
c ∈ Shape.requires`. Der Rumpf des Cogs darf keine Capability aufrufen,
die nicht in `@arch_module(requires: [...])` deklariert ist.

**Warum das wichtig ist.** Capability-Deklarationen sind der Audit-Trail
der Architektur: Ein Cog, das etwas *verwendet*, was es nicht
*deklariert* hat, ist eine nicht auditierte Angriffsfläche. Ein Auditor,
der das Attribut `@arch_module` liest, würde das Cog für harmlos halten;
die Laufzeitumgebung würde dem widersprechen.

**Diagnose.**
```text
ATS-V-AP-001 [error] in cog `my_app.checkout`:
  Capability/ies not declared in @arch_module(requires): network, persist
  Cog uses 2 capability/ies that are not declared in its
  @arch_module(requires). Add them to the requires list, or remove the usage.
```

**Behebung.** Fügen Sie die abgeleiteten Capabilities der `requires`-Liste
hinzu oder entfernen Sie die Verwendung im Rumpf.

```verum
// Vorher — Rumpf verwendet Database, Attribut deklariert es nicht.
@arch_module(requires: [Logger])
module my_app.checkout;
fn process() -> Bool using [Database, Logger] { ... }

// Nachher — Deklaration stimmt mit der abgeleiteten Oberfläche überein.
@arch_module(requires: [Database, Logger])
module my_app.checkout;
```

---

## AP-002 — CapabilityLeak {#ap-002}

**Schweregrad:** Fehler · **Phase:** arch-check · **Stabil seit:** v0.1

**Prädikat.** `forall c : Linear ∈ uses(cog). c.scope ⊆ cog.scope`.
Lineare / affine Capabilities (unter `@quantity(1)`) müssen innerhalb des
ausstellenden Geltungsbereichs genau einmal konsumiert werden.

**Warum das wichtig ist.** Lineare Capabilities kodieren Ressourcen, die
nicht dupliziert werden dürfen (ein Einmal-Token, ein Datei-Handle, das
geschlossen werden muss, eine Autorisierung, die ausgeübt werden muss).
Lässt man eine solche Capability ihrem ausstellenden Geltungsbereich
entkommen, bricht der Multiplizitätsvertrag — der Aufrufer könnte sie
versehentlich doppelt ausgeben.

**Diagnose.**
```text
ATS-V-AP-002 [error] in cog `my_app.payment`:
  3 linear/affine capability/ies escape their scope
  A capability marked linear or affine via @quantity(1) was passed beyond
  its declared scope. Linear capabilities must be consumed exactly once
  within their issuing scope.
```

**Behebung.** Konsumieren Sie die Capability innerhalb des
Geltungsbereichs oder ändern Sie `@quantity(1)` in `@quantity(omega)`,
wenn Duplikation zulässig ist.

---

## AP-003 — DependencyCycle {#ap-003}

**Schweregrad:** Fehler · **Phase:** post-arch · **Stabil seit:** v0.1

**Prädikat.** `acyclic(composes_with_graph)`. Das Cog darf an keinem
Zyklus von `@arch_module(composes_with: [...])`-Deklarationen beteiligt
sein.

**Warum das wichtig ist.** Architektonische Komposition ist ein Wald,
kein allgemeiner Graph. Ein Zyklus bedeutet, dass die Architektur keine
wohlfundierte Konstruktionsordnung besitzt — die Cogs hängen gegenseitig
ohne Basisfall voneinander ab. Dies deutet häufig auf eine fehlende
Protokollgrenze hin, die den Zyklus aufbrechen sollte.

**Erkennung.** Nach Tarjan: Jeder Zyklus, an dem das Cog beteiligt ist
(Selbstschleife oder zwei oder mehr Cogs, die eine stark
zusammenhängende Komponente bilden), löst den Fehler aus. Reine
Erreichbarkeit einer *nachgelagerten* zyklischen Komponente löst
hingegen **nicht** aus — die Frage lautet „Ist dieses Cog an einem
Zyklus beteiligt?“, nicht „Beobachtet es einen Zyklus stromabwärts?“.

**Diagnose.**
```text
ATS-V-AP-003 [error] in cog `my_app.alpha`:
  Cog my_app.alpha participates in a dependency cycle
  Cog my_app.alpha appears in a cycle of @arch_module(composes_with)
  declarations. Architectural composition graphs must be acyclic.
```

**Behebung.** Brechen Sie den Zyklus auf, indem Sie eine Protokollgrenze
einführen (ein `type ... is protocol { ... }`, das beide Cogs verwenden)
oder den gemeinsamen Belang in ein drittes Cog extrahieren.

---

## AP-004 — TierMixing {#ap-004}

**Schweregrad:** Fehler · **Phase:** arch-check · **Stabil seit:** v0.1

**Prädikat.** `forall callee_tier. caller.at_tier.compatible_with(callee_tier)`.
Stufenkompatibilität (gemäß `Tier::compatible_with`):

- Kompositionen derselben Stufe sind immer kompatibel.
- Ein `MultiTier { allowed }` ist mit jeder Stufe in `allowed`
  kompatibel.
- Die Stufe `Check` ist mit jeder tatsächlichen Laufzeitstufe
  inkompatibel (sie dient nur der Typprüfung — es läuft nichts).
- Unterschiedliche Stufen ohne `@arch_tier_bridge` sind inkompatibel.

**Warum das wichtig ist.** Stufe 0 (Interpreter), Stufe 1 (AOT) und
Stufe 2 (GPU) haben unterschiedliche Ausführungssemantiken,
Aufrufkonventionen und Laufzeitinvarianten. Das Überschreiten von
Stufen ohne Brücke erzeugt stillschweigend undefiniertes Verhalten.

**Behebung.** Ändern Sie entweder `at_tier` in `MultiTier` unter Einschluss
der aufgerufenen Stufen oder führen Sie eine explizite
`@arch_tier_bridge`-Annotation ein, die den Erhaltungsvertrag der Brücke
beschreibt.

---

## AP-005 — FoundationDrift {#ap-005}

**Schweregrad:** Fehler · **Phase:** post-arch · **Stabil seit:** v0.1

**Prädikat.**
`forall (A, B) ∈ composes. A.foundation = B.foundation ∨ A.foundation ⊑ B.foundation ∨ B.foundation ⊑ A.foundation`.
Zwei Cogs dürfen nur dann komponieren, wenn ihre Fundamente identisch
sind oder eines *direkt* vom anderen *subsumiert* wird (nur kanonische
Inklusionen: CIC ⊃ MLTT, Cubical ⊃ HoTT). Paradigmenübergreifende
Komposition erfordert eine explizite Funktor-Brücke, zitiert über
`@framework(bridge_corpus, ...)`.

**Warum das wichtig ist.** Fundamente tragen metatheoretische
Stärkeannahmen. Das Komponieren eines HoTT-Cogs mit einem reinen ZFC-Cog
vermischt Universenaufstiegs-/Kumulativitätsdisziplinen, die nachweislich
verschieden sind; ohne Brücke können Theoreme, die in dem einen
Fundament bewiesen wurden, im anderen nicht zitiert werden.

**Behebung.** Gleichen Sie entweder die Fundamente an (verschieben Sie
das komponierende Cog in dasselbe Fundament) oder fügen Sie eine
Funktor-Brücken-Deklaration hinzu, die Prädikate treu übersetzt.

---

## AP-006 — RegisterMixing {#ap-006}

**Schweregrad:** Fehler · **Phase:** arch-check · **Stabil seit:** v0.2

**Prädikat.** `forall citation ∈ proof_body(cog). citation.register ∉ Forbidden`.
Gemäß CVE §6.7 (antiphilosophische Invariante L6) dürfen formale
Theoreme keine autoritätsberufenden, phänomenologischen, traditionellen,
interpretativen oder ontologisch-deklarierenden Quellen als tragende
Rechtfertigung zitieren. Die Taxonomie verbotener Register ist
[`ForbiddenRegisterKind`](../../reference/glossary).

**Warum das wichtig ist.** Die tragende Rechtfertigung eines formalen
Beweises muss strukturell / vom Kernel entlastet / formal zitiert sein.
Ein Autoritätsargument („X hat das gesagt“) ist ein architektonischer
Defekt auf Beweisebene: Es komponiert nicht unter transitiver
Zitationsdisziplin.

**Behebung.** Ersetzen Sie das Zitat aus einem verbotenen Register durch
eine strukturelle / vom Kernel entlastete / formal zitierte Referenz. Der
Bericht `verum audit --arch-discharges` des Auditors enthält den exakten
Zitationsort.

---

## AP-007 — TxStraddling {#ap-007}

**Schweregrad:** Fehler · **Phase:** arch-check · **Stabil seit:** v0.2

**Prädikat.** `forall tx : Affine. !crosses_async(tx)`. Eine affine
Transaktion (gehalten unter `@quantity(1)`) darf ihren asynchronen
Geltungsbereich nicht überdauern.

**Warum das wichtig ist.** Eine Transaktion, die über einen `await`-Punkt
hinweg gehalten wird, wird mehrdeutig — hält der pausierte Task noch die
Sperre der Transaktion? Unterschiedliche Async-Laufzeitsysteme geben
darauf unterschiedliche Antworten; die Architekturregel beseitigt diese
Mehrdeutigkeit durch strukturelles Verbot.

**Behebung.** Führen Sie vor dem `await`-Punkt entweder Commit / Rollback
aus oder strukturieren Sie den transaktionsführenden Block innerhalb
eines `nursery { ... }`, sodass strukturierte Nebenläufigkeit den
Geltungsbereich erzwingt.

---

## AP-008 — ResourceStraddling {#ap-008}

**Schweregrad:** Fehler · **Phase:** arch-check · **Stabil seit:** v0.2

**Prädikat.** `forall h : LinearResource. !escapes_scope(h)`.
Datei-Handles, Datenbankverbindungen, Mutexe — jede lineare Ressource
muss innerhalb ihres ausstellenden Geltungsbereichs freigegeben werden
(entweder explizit geschlossen oder beim Verlassen des Geltungsbereichs
verworfen).

**Warum das wichtig ist.** Lineare Ressourcen besitzen Invarianten, die
das Typsystem verfolgt: Ein geschlossenes Datei-Handle darf nicht lesbar
sein, ein freigegebener Mutex darf nicht zweimal gehalten werden. Lässt
man eine Ressource ihrem Geltungsbereich entkommen, sickern diese
Invarianten in einen Kontext, der sie nicht durchsetzen kann.

**Behebung.** Kapseln Sie die Ressource in `using { ... }` (Verums
RAII-Form) oder strukturieren Sie so um, dass jeder erfolgreiche Pfad
sie freigibt.

---

## AP-009 — LifecycleRegression {#ap-009}

**Schweregrad:** Fehler · **Phase:** post-arch · **Stabil seit:** v0.1

**Prädikat.** `forall (citing, cited) ∈ citations. citing.lifecycle.rank() ≥ cited.lifecycle.rank()`.
Ein reiferes Artefakt darf kein weniger reifes Artefakt zitieren. Die
Rangordnung ist fest (gemäß `Lifecycle::rank`):
`[T] > [D] = [C] > [P] > [H] > [I] > [✗] > Obsolete`.

**Warum das wichtig ist.** Zitation transportiert tragende Stärke: Ein
Theorem `[T]`, das eine Hypothese `[H]` zitiert, macht das Theorem nur
so stark wie die Hypothese. Dokumente, die beanspruchen, ein reifer
Korpus zu sein, dürfen sich nicht stillschweigend durch
Rückwärtszitation schwächen.

**Diagnose.**
```text
ATS-V-AP-009 [error] in cog `my_app.checkout`:
  Lifecycle regression: Theorem("v1.0") cites Hypothesis(Medium)
  cited cog `my_app.experimental.zk_proof` lifecycle is below citing.
  Maturity rank diff = 4 (Theorem ranks 6, Hypothesis ranks 2).
```

**Behebung.** Bringen Sie das zitierte Artefakt mindestens auf den Rang
des zitierenden Artefakts oder stufen Sie das zitierende Artefakt
explizit herab. Die Audit-Chronik zeichnet jede bewusste Herabstufung
auf.

---

## AP-010 — CveIncomplete {#ap-010}

**Schweregrad:** Fehler im Strict-Modus und für `Lifecycle.Theorem`, Warnung im Soft-Modus · **Phase:** arch-check · **Stabil seit:** v0.2

**Prädikat.** `Shape.strict ⇒ Shape.cve_closure.is_fully_closed()`,
sowie bedingungslos
`Shape.lifecycle = Theorem(…) ⇒ Shape.cve_closure.is_fully_closed()`.
Ein Cog unter einer dieser beiden Prämissen muss alle drei
CVE-Closure-Achsen deklarieren:

- **C** — Konstruktiver Zeuge (Funktions- oder Konstruktorpfad).
- **V** — Verifikationsstrategie (eine der neun Stufen der
  `@verify(...)`-Leiter).
- **E** — Ausführbares Artefakt (Einstiegspunkt oder Audit-Befehl).

Cogs im Soft-Modus dürfen fehlende Achsen aufweisen (Warnung) — **sofern
sie nicht** `Lifecycle.Theorem(…)` deklarieren. Der Status `[T]` ist per
Definition eine CVE⁺-Verpflichtung (siehe
[Lifecycle §4.1](../primitives/lifecycle.md)); daher ist ein Theorem mit
jeder fehlenden Achse ein **Fehler unabhängig vom `strict`-Flag** (der
[AT-2-Red-Team-Abschluss](../red-team.md)). Eine tragende Behauptung,
die auf fehlenden Fundamenten ruht, ist genau das, was die Prüfung
zurückweisen soll; ein Cog, das noch nicht so weit ist, drückt dies
stattdessen über `Definition`, `Conditional(…)` oder `Postulate(…)` aus.

**Warum das wichtig ist.** Die CVE-Closure ist der operationale
Ingenieurvertrag: Jede Behauptung hat einen konstruktiven Zeugen, einen
Verifikationsmechanismus und ein ausführbares Artefakt. Fehlt eine
Achse, komponiert die Behauptung nicht unter der CVE-Disziplin.

**Behebung.** Fügen Sie die fehlenden Achsen hinzu — entweder in der
Record-Schreibweise

```verum
@arch_module(
    cve_closure: CveClosure {
        constructive:        Maybe.Some("explicit_constructor_path"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum extract --target=rust"),
    },
)
module my_app.checkout;
```

oder mit den flachen Feldern `cve_closure_C: "…", cve_closure_V_strategy:
Certified, cve_closure_E: "…"` (beide Schreibweisen speisen dasselbe
Tripel) — **oder** stufen Sie den Lifecycle auf den ehrlichen Status
herab (`Definition` / `Conditional` / `Postulate` / `Plan` /
`Hypothesis`); für Nicht-Theorem-Cogs, die absichtlich partiell sind,
hält `strict: false` das Warnregime aufrecht.

---

## Siehe auch {#see-also}

- [Übersicht des Anti-Pattern-Katalogs](./overview.md) — die
  Übersichtsseite mit der vollständigen 32-Einträge-Tabelle.
- [Grenz-/Lifecycle-/Capability-Ontologie (AP-011..AP-026)](./articulation.md)
- [Modal-temporale Anti-Patterns (AP-027..AP-032)](./mtac.md)
- [Dreiachsige CVE-Closure](../cve/overview.md)
- [ATS-V-Primitive — Capability, Fundament, Stufe, Lifecycle](../primitives/overview.md)
