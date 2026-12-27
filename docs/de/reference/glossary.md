---
sidebar_position: 7
title: Glossar
description: "Verum-Dokumentation: Glossar."
locale: "de"
canonicalId: "reference/glossary"
canonicalSha256: "5308b8cb49b0c233"
slug: "/de/docs/reference/glossary"
---

# Glossar {#glossary}

Begriffe, die in der gesamten Verum-Dokumentation vorkommen, mit präzisen
Bedeutungen.

## Schnellstart {#quick-start}

Sehen Sie vier grundlegende Verum-Begriffe zusammen in einem ausführbaren Beispiel:
einen Verfeinerungstyp (`Score`), einen Summentyp (`Outcome`), einen Mustertest
(`is`) und einen reinen Auswerter:

```verum
type Score is Int { 0 <= self && self <= 100 };

type Outcome is Pass(Score) | Retry;

fn evaluate(raw: Score) -> Outcome {
    if raw >= 60 { Outcome.Pass(raw) } else { Outcome.Retry }
}

fn main() {
    let s: Score = 88;
    assert(evaluate(s) is Outcome.Pass(_));
    let low: Score = 40;
    assert(evaluate(low) is Outcome.Retry);
    print(f"glossary ok: score={s}");
}
```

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

**Capability** — (1) Im Kontextsystem eine deklarierte Laufzeitabhängigkeit oder
Berechtigung (wie `Database` oder `Database with [Read]`), die über `provide`
bereitgestellt und über `using [...]` angefordert wird. (2) In CBGR eines von
acht Bits, die die erlaubten Operationen einer Referenz angeben (`READ`, `WRITE`,
`EXECUTE`, `DELEGATE`, `REVOKE`, `BORROWED`, `MUTABLE`, `NO_ESCAPE`) und einer
monotonen Abschwächung unterliegen.

**CBGR** — Capability-basierte Generationenreferenzen (Capability-Based
Generational References). Verums standardmäßiger Speichersicherheitsmechanismus,
der auf `< 15 ns` Laufzeitprüfungs-Overhead pro Dereferenzierung abzielt.

**Cog** — Ein Verum-Paket. Verteilbares Archiv, das VBC, Metadaten und
optionale Beweiszertifikate enthält.

**Berechnungseigenschaft (Computational Property)** — Eine vom Typprüfer
inferierte Kompilierzeit-Klassifizierung von Seiteneffekten (`Pure`, `IO`,
`Async`, `Fallible`, `Mutates`, `Divergent`) ohne Laufzeit-Overhead.
Unterschieden von Laufzeit-Kontexten (`using [...]`); Verum besitzt keine
algebraischen Effekte.

**Context (Kontext)** — Eine deklarierte Schnittstelle für
Laufzeitabhängigkeiten, die über `using [...]` angefordert und über `provide`
bereitgestellt wird. Ersetzt globale Variablen und Thread-Locals.

**Contract (Vertrag)** — Eine Funktions- oder Schleifenspezifikation:
`requires`, `ensures` (oder `where ensures`), Schleifen-`invariant` und
`decreases`.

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

**Ausführungsstufe (Execution Tier)** — Eine der beiden Kompilierungs- und
Ausführungsstufen von Verum: **Stufe 0** (direkter VBC-Bytecode-Interpreter)
und **Stufe 1** (kompilierte native Binärdatei über LLVM-AOT). Unabhängig von
der Referenzstufe. Siehe **[Laufzeitstufen](/de/docs/architecture/runtime-tiers)**.

## F {#f}

**FatRef** — 32-Byte-Referenz für Typen ohne statisch bekannte Größe
(Slices, `dyn`).

**FFI** — Foreign Function Interface. Vertragsbehaftete `ffi Name { ... }`-Blöcke
und `@extern(...)`-Deklarationen mit Unterstützung für die Aufrufkonventionen
`"C"`, `"stdcall"`, `"fastcall"`, `"sysv64"`, `"system"`, `"interrupt"` und
`"naked"`. Siehe **[Sprache → FFI](/de/docs/language/ffi)**.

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

**Metafunktion** — `meta fn` — eine Funktion, die zur Compile-Zeit
ausgeführt wird.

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
oder Interface bezeichnen. Deklariert als `type P is protocol { ... };`.

## R {#r}

**Referenzstufe (Reference Tier)** — Eine der drei
CBGR-Referenzsicherheitsstufen von Verum: **Stufe 0** (`&T` / `&mut T`,
standardmäßige verwaltete CBGR-Referenz mit dem Validierungsziel `< 15 ns`),
**Stufe 1** (`&checked T` / `&checked mut T`, vom Compiler als escape-sicher
bewiesene Referenz mit `0 ns` Laufzeitprüfung) und **Stufe 2** (`&unsafe T` /
`&unsafe mut T`, ungeprüfte Referenz mit `0 ns` Overhead, die einen manuellen
Sicherheitsbeweis erfordert). Unabhängig von der Ausführungsstufe.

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
nicht auf einen bestimmten SMT-Solver fest; die Implementierung leitet
Verifikationspflichten an Solver-Adapter hinter dem Capability-Router weiter.

**SSA** — Static Single Assignment Form. Verwendet von der CBGR-Analyse.

**Strukturierte Nebenläufigkeit** — Nebenläufigkeit, die in lexikalischen
Gültigkeitsbereichen (Nurseries) organisiert ist, welche die Lebensdauern
ihrer Tasks besitzen.

## T {#t}

**Task** — Eine Einheit asynchroner Ausführung. Gestartet mit `spawn`;
zusammengeführt über ein `JoinHandle`.

**Theorem** — Eine bewiesene Aussage, deklariert mit dem Schlüsselwort
`theorem`.

**Theorie-Interoperabilität** — `core.theory_interop`, das
forschungsorientierte Standardbibliotheksmodul, das formal repräsentierte
Theorien als Objekte in einem ∞-Topos organisiert, mittels Kan-Erweiterungen
zwischen ihnen übersetzt und die Kohärenz über Abstiegsbedingungen (Descent
Conditions) prüft.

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
