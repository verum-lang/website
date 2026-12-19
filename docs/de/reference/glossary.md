---
sidebar_position: 7
title: Glossar
description: "Verum-Dokumentation: Glossar."
locale: "de"
canonicalId: "reference/glossary"
canonicalSha256: "8d873b8bdabc6455"
slug: "/de/docs/reference/glossary"
---

# Glossar {#glossary}

Begriffe, die in der gesamten Verum-Dokumentation vorkommen, mit präzisen
Bedeutungen.

## A {#a}

**Affiner Typ** — Ein Typ, dessen Werte höchstens einmal verwendet werden
dürfen; der Compiler verbietet das Duplizieren, erlaubt jedoch das Verwerfen.
Deklariert mit `type affine T is ...`.

**AOT** — Ahead-of-Time-Kompilierung. Verums LLVM-Backend, das native
Binärdateien erzeugt. Stufe 1 des zweistufigen Ausführungsmodells.

**Aliasing** — Mehrere Referenzen auf denselben Wert. Verums Regeln:
beliebig viele unveränderliche (`&T`) oder genau eine veränderliche
Referenz (`&mut T`).

**Attribut** — Eine Compile-Zeit-Annotation mit dem Präfix `@`, wie etwa
`@derive(Clone)` oder `@verify(formal)`.

## C {#c}

**Capability** — (1) Im Kontextsystem eine typisierte Wirkung (Effekt) wie
`Database` oder `Logger`. (2) In CBGR eines von acht Bits, die die
erlaubten Operationen einer Referenz angeben (`READ`, `WRITE`, `EXECUTE`,
`DELEGATE`, `REVOKE`, `BORROWED`, `MUTABLE`, `NO_ESCAPE`) und einer
monotonen Abschwächung unterliegen.

**CBGR** — Capability-basierte Generationenreferenzen (Capability-Based
Generational References). Verums standardmäßiger Speichersicherheitsmechanismus:
1,2–1,7 ns Laufzeitprüfung pro Dereferenzierung (≤ 15 ns Entwurfsziel).

**Cog** — Ein Verum-Paket. Verteilbares Archiv, das VBC, Metadaten und
optionale Beweiszertifikate enthält.

**Context (Kontext)** — Eine typisierte Capability, die über `using [...]`
angefordert und über `provide` bereitgestellt wird. Ersetzt globale
Variablen und Thread-Locals.

**Contract (Vertrag)** — Eine Funktionsspezifikation: `where requires`,
`where ensures`, Schleifen-`invariant`, `decreases`.

**Cubical (Kubische Typentheorie)** — Verums Grundlage für Pfadtypen und
höhere induktive Typen mit berechenbarer Univalenz.

## D {#d}

**Dependent Type (Abhängiger Typ)** — Ein Typ, der von einem Wert abhängt.
Π-Typen (Funktionstypen, deren Rückgabetyp von einem Argument abhängt),
Σ-Typen (Paare, deren zweites Element vom ersten abhängt), Pfadtypen.

**Derive** — Automatische Generierung von Protokoll-Implementierungen über
`@derive(P)`.

## E {#e}

**Epoche** — Eine zusätzliche Version, die in CBGR-Referenz-Snapshots gegen
Allokationsmetadaten geprüft wird. Epochen schreiten durch explizite
Operationen voran, nicht durch einen periodischen Taktgeber. Die
Erschöpfung von Allokationsgenerationen wird gesondert behandelt. Siehe
[Speicherverwaltung](/de/docs/stdlib/mem).

**Escape-Analyse** — Compile-Zeit-Inferenz, ob eine Referenz den
Gültigkeitsbereich überleben kann, der sie erzeugt hat. Wird verwendet,
um `&T` zu `&checked T` hochzustufen.

**Ausführungsmodus** — Interpreter (direkte VBC-Interpretation, sofortiger
Start) oder AOT (VBC über LLVM für CPU abgesenkt oder MLIR für
`@device(gpu)`-Code). Verum besitzt keine JIT-Stufe.
Siehe **[Laufzeitstufen](/de/docs/architecture/runtime-tiers)**.

**Ausführungsstufe** — Die CBGR-Sicherheitsstufe, die jeder Referenz
zugeordnet ist: `Tier0_Full` (≤ 15 ns Entwurfsziel; 1,2–1,7 ns),
`Tier1_Epoch` (1,2–1,7 ns), `Tier2_Gen` (< `Tier1_Epoch`),
`Tier3_Unchecked` (0 ns). Unabhängig vom Ausführungsmodus.

## F {#f}

**FatRef** — 32-Byte-Referenz für Typen ohne statisch bekannte Größe
(Slices, `dyn`).

**FFI** — Foreign Function Interface. `extern "C"`-Blöcke; ausschließlich
C-ABI.

## G {#g}

**Generation** — Ein 32-Bit-Zähler im CBGR-Header einer Allokation, der
bei der Freigabe inkrementiert wird. Eine Referenz mit veralteter Generation
wird zurückgewiesen.

**Generic (Generikum)** — Ein Typ oder eine Funktion, parametrisiert über
Typen, Konstantenwerte, Lebensdauern, Kinds oder Kontexte.

## H {#h}

**HIT** — Höherer induktiver Typ (Higher-Inductive Type). Ein Summentyp
mit Pfadkonstruktoren — also Konstruktoren, die Gleichheiten statt nur
Werte erzeugen.

**HoTT** — Homotopie-Typentheorie (Homotopy Type Theory). Die Familie von
Typentheorien, in denen Pfadtypen und Univalenz erstklassig sind. Verum
implementiert ein kubisches Fragment.

## I {#i}

**Inkrementelle Kompilierung** — Erneutes Kompilieren nur derjenigen
Funktionen, deren Quellcode oder Abhängigkeiten sich geändert haben.
Verums Standardmodus.

**Invariante** — Eine Eigenschaft, die bei jeder Iteration einer Schleife
gilt, angegeben durch eine `invariant`-Klausel.

**`is`** — Reserviertes Schlüsselwort. Verwendet in `type T is ...` sowie
als Muster- bzw. Typtest-Operator.

## L {#l}

**Linearer Typ** — Ein Typ, dessen Werte genau einmal verwendet werden
müssen. Stärker als affin.

**LSP** — Language Server Protocol. `verum lsp` implementiert LSP 3.17.

## M {#m}

**Theorie-Interoperabilität** — `core.theory_interop`, das
forschungsorientierte Standardbibliotheksmodul, das formal repräsentierte
Theorien als Objekte in einem ∞-Topos organisiert, mittels Kan-Erweiterungen
zwischen ihnen übersetzt und die Kohärenz über Abstiegsbedingungen (Descent
Conditions) prüft.

**Metafunktion** — `meta fn` — eine Funktion, die zur Compile-Zeit
ausgeführt wird.

**MIR** — Mid-level IR, die während Optimierungsphasen zwischen AST und
VBC verwendet wird.

**Modul** — Eine `.vr`-Datei oder ein Verzeichnis mit `mod.vr`. Importiert
mit `mount`.

## N {#n}

**Nursery** — Ein Bereich für strukturierte Nebenläufigkeit. Besitzt eine
Menge von Tasks; kehrt erst zurück, wenn alle gejoint oder abgebrochen
wurden.

## O {#o}

**Verifikationspflicht (Obligation)** — Eine vom Verifier erzeugte
Beweisanforderung, etwa „beweise, dass `xs[i]` innerhalb der Grenzen liegt“
oder „beweise, dass die Nachbedingung gilt“.

**Orphan-Regel** — Cog-übergreifende Kohärenz von Protokoll-Implementierungen:
ein `implement P for T` ist nur gültig, wenn `P` oder `T` aus dem
definierenden Cog stammt.

## P {#p}

**Pfadtyp** — `Path<A>(a, b)` — ein Beweis dafür, dass `a` und `b` im Typ
`A` gleich sind, behandelt als Daten, die transportiert werden können.

**Portfolio (Verifikation)** — Parallele Ausführung mehrerer
Solver-Adapter auf derselben Verifikationspflicht mit gegenseitiger
Validierung.

**Protokoll** — Verums Bezeichnung für das, was andere Sprachen als Trait
oder Interface bezeichnen. Deklariert als `type P is protocol { ... }`.

## R {#r}

**Verfeinerungstyp** — Ein Typ plus ein Prädikat, das jeder Wert erfüllen
muss: `Int { self > 0 }`.

**Verfeinerungsreflexion (Refinement Reflection)** — Erweiterung des
Verfeinerungsvokabulars, indem reine Benutzerprädikate als
SMT-Definitionen verfügbar gemacht werden.

## S {#s}

**Semantische Ehrlichkeit** — Verums Regel, dass Typnamen die Bedeutung
beschreiben, nicht die Implementierung: `List` (nicht `Vec`), `Text`
(nicht `String`).

**SMT** — Satisfiability Modulo Theories. Die Klasse von Solvern, an die
Verums Verifikations-Backend delegiert. Verum legt sich auf Sprachebene
nicht auf einen bestimmten SMT-Solver fest; die aktuelle Implementierung
bündelt Solver-Adapter hinter dem Capability-Router, und ein Verum-nativer
Solver steht auf der Roadmap.

**SSA** — Static Single Assignment Form. Verwendet von der CBGR-Analyse.

**Strukturierte Nebenläufigkeit** — Nebenläufigkeit, die in lexikalischen
Gültigkeitsbereichen (Nurseries) organisiert ist, welche die Lebensdauern
ihrer Tasks besitzen.

## T {#t}

**Task** — Eine Einheit asynchroner Ausführung. Gestartet mit `spawn`;
zusammengeführt über ein `JoinHandle`.

**Theorem** — Eine bewiesene Aussage, deklariert mit dem Schlüsselwort
`theorem`.

**ThinRef** — 16-Byte-Referenz für Typen mit statisch bekannter Größe.

**Stufe (Tier)** — Siehe „Ausführungsstufe“ und „Referenzstufe“.

**Transport** — Verschieben eines Wertes entlang eines Pfades auf
Typebene. Zentrale Operation in der kubischen Typentheorie.

## U {#u}

**Univalenz** — Das Axiom „Typäquivalenz ist Typgleichheit“. Verum
implementiert es berechenbar in seinem kubischen Fragment.

## V {#v}

**V-LLSI** — Verum Low-Level System Interface. Zero-FFI-Kernelschicht.

**VBC** — Verum Bytecode. Die einheitliche Zwischendarstellung des
Compilers. Jede Stufe läuft auf VBC.

**VCS** — Verum Conformance Suite. Die umfassende Sprach-Testsuite
unter `vcs/`.
