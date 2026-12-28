---
sidebar_position: 6
title: "Kubische Typentheorie & HoTT"
description: "Verum-Dokumentation: Kubische Typentheorie & HoTT."
locale: "de"
canonicalId: "verification/cubical-hott"
canonicalSha256: "9efc95f8a7766588"
slug: "/de/docs/verification/cubical-hott"
---

# Kubische Typentheorie und HoTT {#cubical-type-theory-and-hott}

Verums Typsystem enthält ein **kubisches** Fragment — Pfadtypen,
höher-induktive Typen und rechnerische Univalenz. Dies ermöglicht
Gleichheitsbeweise, die schlichtes SMT nicht ausdrücken kann.

:::caution{title="Ausführung der Pfadoperationen"}

Der Bytecode-Interpreter wertet einen reflexiven Pfad an beiden
Intervall-Endpunkten aus. Für einen Ganzzahl-Punkt gibt diese Funktion `54`
zurück.

```verum
mount core.math.hott.refl;

public fn probe_scalar_point() -> Int {
    @builtin_path_app(refl(54), @builtin_i0)
}
```

Ist der Punkt selbst eine Funktion, löst der Aufruf des Ergebnisses der
Pfadanwendung im Interpreter
`callable ownership requires a declared function carrier` aus. Beim nativen
AOT-Lowering (`crates/verum_codegen/src/llvm/instruction.rs`) wird
`CubicalSubOpcode::PathRefl` direkt zu nativer IR abgesenkt
(`lower_value_identity`), während `CubicalSubOpcode::PathApp` während des
LLVM-Lowerings explizit mit `LlvmLoweringError::unsupported` fehlschlägt,
anstatt unaufgelöste Link-Symbole zu emittieren.

Der Quellprüfer untersucht die Operanden von `@builtin_*`-Ausdrücken,
einschließlich Closure-Rümpfen. Er verfolgt Borrows, die ein Ergebnis aus dem
Aufrufer heraustragen kann. Beispielsweise wird die Rückgabe von
`@builtin_refl(&x)` als Referenz auf eine lokale Variable `x` zurückgewiesen.

Der Quellprüfer kann dennoch eine Eingabe vom Typ `HottPath<Int>(2, 5)` als
Ergebnis vom Typ `HottPath<Int>(5, 2)` akzeptieren. Ein Symmetriebeweis
erfordert das Umkehren des Pfades.
:::

Die Funktion `core.math.hott.happly<A: Copy, B>(f, g, p, x)` nimmt einen Pfad
zwischen zwei Funktionen und wendet ihn an einem Punkt `x` vom Typ `A` an. Die
Auswertung des Pfades kann diesen Punkt mehrfach verwenden. Die `Copy`-Schranke
verhindert, dass eine exklusive Referenz über die Ergebnisse dupliziert wird.

Die Argumente von `core.math.cubical.Square<A>` beginnen mit den vier Ecken
`a00, a01, a10, a11`. Die obere Kante verläuft von `a00` nach `a01`, die untere
von `a10` nach `a11`, die linke von `a00` nach `a10` und die rechte von `a01`
nach `a11`. Der Quellprüfer akzeptiert an dieser Grenze eine umgekehrte Kante.

## Schnellstart {#quick-start}

Konstruieren Sie einen Reflexivitätspfad (`refl(x)`), der `HottPath<T>(x, x)`
aus `core.math.hott` bezeugt:

```verum
mount core.math.hott.{HottPath, refl};

fn identity_path<T>(x: T) -> HottPath<T>(x, x) {
    refl(x)
}

fn main() {
    let _p = identity_path(42);
    assert_eq(42, 42);
    print("cubical ok");
}
```

## Warum kubisch {#why-cubical}

Traditionelle Gleichheit ist entweder:
- **Propositional**: `a == b` ist eine Aussage; Beweise leben in einem
  separaten Universum.
- **Definitional**: `a ≡ b`, wenn sie auf dieselbe Normalform reduzieren; zu
  grob.

**Pfadgleichheit** ist besser: `HottPath<A>(a, b)` ist ein _stetiger Pfad_ von
`a` nach `b` im Typ `A`. Pfade lassen sich komponieren, invertieren und
transportieren Werte — und sie sind rechnerisch, das heißt, `transport refl x`
reduziert tatsächlich zu `x`.

## Pfadtypen {#path-types}

`core/math/hott.vr` in der Stdlib deklariert den Typ und seine
Einführungs-/Eliminationsformen. Dies sind die kanonischen Signaturen — der
Compiler bindet jedes `@builtin_*` über die Zweige `@builtin_refl` /
`@builtin_transport` / `@builtin_sym` / `@builtin_trans` in
`verum_vbc::codegen::expressions::try_compile_builtin` an eine
`CubicalExtended`-VBC-Unteroperation.

```verum
// Pfad im Typ A von a nach b. Konzeptuell eine Funktion vom
// Intervall [0, 1] nach A, sodass p(i0) = a und p(i1) = b.
public type HottPath<A>(a: A, b: A) is @builtin_path;

// Reflexivität
public pure fn refl<A>(x: A) -> HottPath<A>(x, x) {
    @builtin_refl(x)
}

// Inverse (Symmetrie)
public pure fn sym<A>(a: A, b: A, p: HottPath<A>(a, b)) -> HottPath<A>(b, a) {
    @builtin_sym(p)
}

// Konkatenation (Transitivität)
public pure fn trans<A>(a: A, b: A, c: A, p: HottPath<A>(a, b), q: HottPath<A>(b, c)) -> HottPath<A>(a, c) {
    @builtin_trans(p, q)
}
```

Eine `@builtin_path`-Deklaration bindet einen Trägertyp und zwei Endpunkte.
Beide Endpunkttypen müssen sich im deklarierenden Modul auf diesen Träger
auflösen lassen. Ein transparenter Typalias kann den Träger benennen.

Beide Formen erreichen ihre Codegen-Zweige und emittieren die entsprechende
`CubicalExtended`-Unteroperation. Der Typprüfer akzeptiert den Namensraum
`builtin_`; das Lowering muss die gewählte Operation bewahren.

## Das Intervall `I` {#the-interval-i}

`core.math.hott` stellt die beiden geschlossenen Endpunkte `i0` und `i1`
bereit. Umkehrung vertauscht sie. Meet wählt den unteren Endpunkt und Join wählt
den oberen Endpunkt. Jede dieser Operationen nimmt Koordinaten vom Typ `I`
entgegen.

```verum
mount core.math.hott.{I, i0, i1};
mount core.math.cubical.{interval_eq, join as interval_join, meet, rev};

fn endpoint_laws() -> Bool {
    interval_eq(rev(i0), i1) && interval_eq(meet(i1, i0), i0)
        && interval_eq(interval_join(i0, i1), i1)
}
```

`interval_eq` vergleicht zwei Endpunkte und gibt `Bool` zurück.

## Transport {#transport}

Transport verschiebt einen Wert entlang eines Pfades auf Typebene:

```verum
public pure fn transport<A, B>(p: HottPath<Type>(A, B), x: A) -> B {
    @builtin_transport(p, x)
}
```

Schlüsseleigenschaft: `transport(refl(A), x) ≡ x` reduziert definitional. Der
Transport entlang eines Nicht-refl-Pfades führt die im Pfad kodierte Berechnung
aus — bei Univalenz-Pfaden ist dies die Äquivalenzfunktion.

## Höher-induktive Typen {#higher-inductive-types}

HITs erlauben Pfadkonstruktoren:

```verum
// Kreis: ein Punkt und eine nicht-triviale Schleife.
type Circle is
    | Base
    | Loop() = Base..Base;

// Intervall: zwei Endpunkte und ein Pfad zwischen ihnen.
type Interval is
    | Zero
    | One
    | Seg() = Zero..One;

// Propositionale Stutzung: Je zwei Elemente sind pfadgleich.
type Truncate<A> is
    | inj(A)
    | squash(x: Truncate<A>, y: Truncate<A>) = x..y;
```

Pattern-Matching auf einem HIT muss sowohl Wert- als auch Pfadkonstruktoren
behandeln; der Compiler prüft die Kohärenz.

```verum
fn circle_map<B>(base: B, loop_proof: HottPath<B>(base, base), c: Circle) -> B {
    match c {
        Circle.Base   => base,
        Circle.Loop() => loop_proof,
    }
}
```

## Rechnerische Univalenz {#computational-univalence}

Das Univalenz-Axiom besagt: _Typäquivalenz impliziert Typgleichheit_. Verums
kubischer Normalisierer implementiert dies rechnerisch. `ua` ist in
`core/math/hott.vr` als Verum-Axiom deklariert:

```verum
public axiom ua<A, B>(e: Equiv<A, B>) -> HottPath<Type>(A, B)
    ensures forall x: A. transport(result, x) == (e.forward)(x);
```

Da `ua` in `core/math/hott.vr` ohne ein `@framework(...)`-Attribut deklariert
ist, wird es von `verum audit --framework-axioms` (das mit `@framework`
annotierte Deklarationen aufzählt) nicht gemeldet. Mit einer konkreten
Äquivalenz reduziert der Transport entlang `ua(e)` nach den Regeln des
kubischen Normalisierers (implementiert in `verum_smt/src/cubical_tactic.rs`):

```verum
let p = ua(int_to_nat_equiv);
let n: Nat = transport(p, 42);
// 1. transport(refl, x)        ↦ x
// 2. transport(ua(e), x)       ↦ e.fwd(x)
// 3. transport(sym(ua(e)), x)  ↦ e.bwd(x)
// 4. hcomp(base, refl(sides))  ↦ base
// 5. (λi. body) @ endpoint     ↦ body[i := endpoint]
// 6. refl(x) @ _               ↦ x
// 7. sym(refl(x))              ↦ refl(x)
// 8. ua(id_equiv)              ↦ refl(Type)
```

Der benannte Kernel implementiert gewöhnlichen `Transport` über Reflexivität
und reflexive `PathOver`-Reduktion in
`crates/verum_kernel/src/support.rs::normalize_core`. Diese Regeln stellen
nicht die vollständigen Kan-Faserungs-Verpflichtungen her.

Rohe benannte `CoreTerm::HComp` und `CoreTerm::Glue` werden mit einem
`UnsupportedCubical`-Fehler zurückgewiesen. Ihre Syntax bleibt für Diagnosen
erhalten, doch weder Typisierung noch Normalisierung interpretieren
Variablennamen als Seitenflächen-Evidenz oder weisen beliebigen
`CoreTerm::HComp`- oder `CoreTerm::Glue`-Termen allgemeine Regeln zu. Ein
abstraktes exportiertes Regelschema oder ein Katalogeintrag begründet keine
Akzeptanz durch den benannten Kernel.

Die Seitenflächen-Algebra in `crates/verum_kernel/src/cofibration.rs` liefert
kanonische endliche Joins, Meets, Implikation und Endpunkt-Einschränkung. Ihre
unveränderlichen Normalformen entfernen Widersprüche, doppelte Klauseln und
absorbierte Klauseln. Der Verifikationsparser senkt in diese gemeinsame Algebra
erst ab, nachdem alle erwähnten Dimensionen gegen einen expliziten
Geltungsbereich geprüft wurden, einschließlich Dimensionen, deren Vorkommen
bei der Vereinfachung verschwinden. Dies prüft die Seitenflächen-Formel; es
entlädt nicht die verbleibenden Verpflichtungen des kubischen Terms.
Insbesondere ist `(i = 0) ∨ (i = 1)` nicht das gesamte Intervall.

`crates/verum_kernel/src/interval.rs` stellt eine separate
De-Morgan-Intervallalgebra bereit: Endpunkte, Dimensionen, Meet, Join,
Involution und Substitution. Ihre kanonischen Ausdrücke bewahren
`i ∧ ~i ≠ 0` und `i ∨ ~i ≠ 1`; Intervalle als boolesche Werte zu behandeln
würde kubisches Schließen ungültig machen. Die Endpunktprojektion bildet einen
Intervallausdruck in die gemeinsame Seitenflächen-Algebra ab.
`Context::extend_dimension` und `Context::check_interval` prüfen einen
separaten Dimensions-Namensraum in `crates/verum_kernel/src/ctx.rs`.
`Context::assume_face` fügt bereichsgebundene Seitenflächen-Annahmen hinzu;
`entails_face` prüft Überdeckung und `intervals_equal` prüft Intervallgleichheit
unter jedem Disjunkt der Annahme. Freie Dimensionen behalten ihre vollständige
De-Morgan-Struktur: Übereinstimmung an ihren Endpunkten allein reicht nicht aus.
Bereichsfehler werden selbst unter widersprüchlichen Annahmen zurückgewiesen.
Allgemeine Intervallsubstitution auf Seitenflächen kommutiert mit der
Endpunktprojektion.

Unabhängig vom rohen `CoreTerm::Glue` stellt
`crates/verum_kernel/src/total_glue.rs` **abgeleitete strikte Glue-Regeln**
über dem beschränkten `Pi`/`Sigma`/`Path`-Fragment bereit (höchstens 256
AST-Knoten und Schachtelungstiefe 16 je Eingabe, leere Axiom-Registry sowie
übereinstimmende geschlossene Universumsstufen):

- **Totale Seitenfläche (`GlueIndex` / `TotalGlue`):** `GlueIndex::introduce`
  prüft einen strikten Isomorphismus (`f : T → A`, `g : A → T`, definitorische
  Sektion, Retraktion und Dreieckskohärenz) auf einer implizierten Seitenfläche
  in einem widerspruchsfreien `Context` und liefert einen geprüften
  `Sigma`-Graph-Zeugen, dessen `TotalGlue::unglue` und
  `GlueIndex::unglue_function` über gewöhnliche `Pi`/`Sigma`/`Path`-Urteile
  per Replay geprüft werden. `GlueIndex::unglue_from_equivalence` validiert
  jedes Feld einer spezialisierten `GlueEquivalence` (`forward`, `backward`,
  `fwd`, `bwd` sowie den verschachtelten `GlueHalfAdjoint`-`proof`) gegen
  strikte definitorische Pfade, bevor `T → A` abgeleitet wird.
- **Endliche partielle Überdeckung (`GlueCover` / `PartialGlue`):**
  `GlueCover::introduce` prüft einen globalen Träger und eine globale Basis
  mit einem endlichen System von Wänden, das eine bereichsgebundene
  Seitenfläche überdeckt (insgesamt höchstens 8 Klauseln und 16 Literale je
  Klausel), verifiziert die exakte Wandüberdeckung sowie paarweise
  Überlappungsübereinstimmung auf Fasern, beiden Abbildungen und Punkten über
  jeden nichtleeren Wandschnitt hinweg und unterstützt globale Projektion
  (`project`), Einzelwand-Einschränkung (`restrict`), Intervall-Umindizierung
  (`reindex`), Parameterabstraktion (`unglue_function`) sowie
  Terminstanziierung (`instantiate`) mit replay-fähigen `GlueAgreement`-Pfaden.

Intervallausdrücke sind keine gewöhnlichen Terme in einem fasernden Universum.
Diese abgeleiteten strikten Glue-Regeln decken nur strikte Isomorphismen im
beschränkten `Pi`/`Sigma`/`Path`-Fragment ab; sie stellen weder allgemeine
kubische Pfadbinder, allgemeine `HComp`-Kan-Komposition, beliebige abhängige
Äquivalenzen noch Typisierungs- und Reduktionsregeln für rohes `CoreTerm::Glue`
oder VBC-Laufzeitwerte bereit.

Der benannte Term `Transport(p, x)` erfordert `p : Path(Type(u), A, B)` und
`x : A` und gibt einen Term von `B` zurück. Er reduziert nur dann zu `x`, wenn
`p` zu `Refl(A)` normalisiert. Neutrale Pfade bleiben explizit. Lokale Namen
wie `i1`, `true` oder `1` tragen keinerlei rechnerische Autorität. Der
serialisierte benannte Term verwendet das `Transport`-Tag mit den Feldern
`path` und `value`; veraltete `Transp`-Nutzdaten mit einem
Regularitätsargument werden zurückgewiesen.

Diese Operation implementiert kein verallgemeinertes kubisches `transp`. Jene
Operation erfordert ein getyptes Intervall und ein Konstanzurteil auf der
angegebenen Seitenfläche, wie in den
[Transportregeln von Cubical Agda](https://agda.readthedocs.io/en/latest/language/cubical.html#transport)
beschrieben. Der benannte Kernel stellt dieses Urteil nicht bereit.
Seine Reflexivitätsregel gehört zur gewöhnlichen Identitätselimination und darf
nicht als definitorische Gleichheit von Cubical Agda dargestellt werden.

Für `PathOver(M, p, x, y)` erfordert der benannte Kernel Evidenz
`p : Path(B, a, b)`, eine Familie `M : B → U` und Endpunkte `x : M(a)` sowie
`y : M(b)`. Eine Pfadtyp-Annotation kann keine Pfad-Evidenz ersetzen.
`PathOver(M, Refl(a), x, y)` reduziert zum homogenen Pfad `Path(M(a), x, y)`.
Übereinstimmende Endpunkte einer ansonsten neutralen Schleife autorisieren
diese Reduktion nicht. Dies ist der reflexive Fall abhängiger Pfade, wie er
in [A Cubical Approach to Synthetic Homotopy Theory](https://dlicata.wescreates.wesleyan.edu/pubs/lb15cubicalsynth/lb15cubicalsynth.pdf)
beschrieben ist. Höher-induktive Elimination bleibt zurückgewiesen, bis ihre
Pfadkohärenz-Evidenz geprüft ist; siehe
[aktuelle Einschränkungen](/de/docs/architecture/verification-pipeline#current-limitations).

## Cubical-Agda-Bestandsaufnahme {#cubical-agda-inventory}

Das exportierte `verification/external/agda/KernelSoundness.agda` beschreibt
Syntax und listet unterstützte Regelnamen sowie Auslassungen auf. Agdas
kubischer Modus kann diese Deklarationen prüfen. Das Artefakt enthält keine
Herleitung von Transport, Komposition oder Verklebung für Verums Prüfer. Der
native Prüfer weist `HComp` und `Glue` zurück, wo Rand-Evidenz erforderlich
wäre. Das CLI-Replay führt Lean, Coq und Isabelle aus.
[Verifikation mit externen Beweisern](/de/docs/architecture/external-prover-verification)

Anwendungsfälle:
- **Quotiententypen**: `Q = A / R` als HIT ausdrücken, die universelle
  Eigenschaft beweisen, sie rechnerisch nutzen.
- **Effekt-Kodierungen**: freie Monaden und Effect-Handler als Äquivalenzen
  zwischen Programmfragmenten.
- **Formalisierung der Mathematik**: Gruppen, Ringe, Kategorien, bei denen
  „äquivalent“ und „gleich“ nicht auseinanderfallen sollen.

## Beweistilgung {#proof-erasure}

Die kubische Maschinerie wird während der VBC-Codegenerierung **getilgt**
(`verum_compiler::phases::proof_erasure`). Pfade, Transporte und HIT-Pfadfälle
werden zu Identitäts- bzw. Durchreichoperationen kompiliert. Ihr Code läuft mit
voller Geschwindigkeit; die Typen sind ein Compile-Zeit-Werkzeug.

## `Equiv<A, B>` {#equiv}

Eine Äquivalenz ist eine Funktion `A → B`, gepaart mit einer zweiseitigen
Inversen sowie dem vollständigen HoTT-Kohärenzpaket. `core/math/hott.vr` in
der Stdlib deklariert den Typ als:

```verum
public type Equiv<A, B> is {
    forward:  pure fn(A) -> B,
    backward: pure fn(B) -> A,
    fwd:      pure fn(A) -> B,
    bwd:      pure fn(B) -> A,
    proof:    IsEquiv<A, B>,
};
```

Der Record speichert vier separate reine Funktionswerte. Innerhalb von
`core.math.hott` wendet `(e.forward)(a)` die in `e.forward` gespeicherte
Funktion auf `a` an. Ein importierendes Modul kann diese privaten Felder nicht
lesen. Das Feld `proof` trägt den Quasi-Inversen-Zeugen `IsEquiv<A, B>`.

```verum
public type IsEquiv<A, B> is {
    forward:    pure fn(A) -> B,
    inverse:    pure fn(B) -> A,
    section:    pure fn(b: B) -> HottPath<B>(forward(inverse(b)), b),
    retraction: pure fn(a: A) -> HottPath<A>(inverse(forward(a)), a),
    coherence:  /* HoTT-Kohärenz — die beiden Arten zu zeigen, dass
                   f(g(f(a))) = f(a), stimmen überein */
};
```

Die Konstruktion innerhalb von `core.math.hott` liefert alle vier Funktionen und
den Beweis-Record. Die Feldtypen erlauben es, die vier Funktionen unabhängig
voneinander bereitzustellen.

## Taktiken für Kubisches {#tactics-for-cubical}

Die Grammatik stellt drei kubisch-spezifische Taktiken in ihrer Produktion
`tactic_name` bereit: `cubical`, `category_simp` und `category_law`, sowie den
Abstiegs-Verifizierer `descent_check`.

```verum
theorem circle_loop_squared_is_refl():
    HottPath<Circle>(trans(Base, Base, Base, Loop, Loop), refl(Base))
{
    proof by cubical
}
```

`by cubical` dispatcht an den kubischen Normalisierer
(`verum_smt::cubical_tactic`), der `lhs == rhs`-Gleichheiten über `CubicalNorm`
normalisiert — einschließlich Pfadreduktion (die acht oben aufgezählten Regeln)
und Transportnormalisierung entlang `refl` / `ua(e)` / `sym(ua(e))`. Eine
allgemeine HIT-Pfadfall-Kohärenzprüfung sowie `Glue`-/`Unglue`-Reduktionen
sind in `verum_smt::cubical_tactic` nicht implementiert (strikte abgeleitete
Glue-Regeln liegen separat in `verum_kernel::total_glue`).

Siehe `verum_smt/src/cubical_tactic.rs` für das Routing.

## Einschränkungen {#limitations}

- **Entscheidbare Gleichheit** im kubischen Fragment ist nicht universell;
  manche Pfadziele erfordern Beweisterme statt `by auto`.
- **HIT-Pattern-Matching** erfordert Kohärenzbeweise für Zweige auf
  Pfadkonstruktoren — der Compiler emittiert sie, wenn die Verpflichtung
  syntaktisch ist, und fragt andernfalls den Benutzer.
- **Performanz**: Kubische Reduktion kann zur Compile-Zeit bei stark
  quotiententypisiertem Code teuer sein. Caching mildert dies ab.
- **Die ausgelieferte Stdlib-Schnittstelle meldet `Unit`.** Die obigen
  Deklarationen funktionieren, wenn Sie sie selbst ausschreiben — ein lokales
  `type MyPath<A>(a, b) is @builtin_path;` mit seinem
  `@builtin_refl`-Konstruktor kompiliert und läuft. Der Aufruf der
  ARCHIVIERTEN Varianten hingegen nicht: `mount core.math.hott.{refl}; let x:
  Int = refl(7);` antwortet mit `expected 'Int', found 'Unit'`, das Archiv hat
  also den deklarierten Rückgabetyp von `refl` nicht bewahrt. Alles andere auf
  dieser Seite — das Axiom, der Normalisierer, die Unteroperationen — ist
  vorhanden und geprüft.

## Wann man es einsetzt {#when-to-use}

- Formalisierung algebraischer Strukturen (Gruppen, Monoide, Ringe).
- Quotiententypen, die tatsächlich rechnen müssen.
- Effekt-/Programm-Äquivalenzen, die Sie als Umschreiberegeln nutzen möchten.
- Forschung — HoTT-Anwendungen in Ihrer Domäne.

Für den Großteil von Verum-Code — CRUD, Protokolle, Systemlogik — genügen
Verfeinerungs- und abhängige Typen. Das kubische System steht bereit, wenn Sie
es brauchen.

## Siehe auch {#see-also}

- **[Abhängige Typen](/de/docs/language/dependent-types)** — Σ, Π, Pfade an der
  Oberfläche; wie sie mit dem Rest der Sprache zusammenspielen.
- **[Beweise](/de/docs/verification/proofs)** — Taktik-DSL und die Rolle des
  Kernels bei der Nachprüfung jedes kubischen Beweisterms.
- **[Framework-Axiome](/de/docs/verification/framework-axioms)** —
  Postulierung externer HoTT-naher Resultate (Lurie-HTT-∞-Topoi,
  Baez–Dolan-Kohärenz, Schreiber-DCCT-Superkohäsion), deren Maschinisierung
  außerhalb des Rahmens liegt.
- **[Architektur → SMT-Integration](/de/docs/architecture/smt-integration)** —
  Dispatch der kubischen Taktik.
- **[Architektur → Vertrauenswürdiger Kernel](/de/docs/architecture/trusted-kernel)**
  — unterstützte Pfadregeln und die Grenzen der nativen Beweisakzeptanz.
