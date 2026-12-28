---
sidebar_position: 18
title: "Artikulationshygiene"
description: "Verum-Dokumentation: Artikulationshygiene."
locale: "de"
canonicalId: "verification/articulation-hygiene"
canonicalSha256: "adb2182ea3755c0d"
slug: "/de/docs/verification/articulation-hygiene"
---

# Artikulationshygiene {#articulation-hygiene}

> Jede „Selbst-X“-Oberfläche in Verum faktorisiert als `(Φ, Φ^κ, t)`,
> wobei Φ ein expliziter Endofunktor, Φ^κ seine κ-Iteration und t ein
> terminales bzw. Fixpunkt-Objekt ist. Der Tiefenzeuge blockiert das
> Yanofsky-Paradoxon-Schema bereits zur Kompilierzeit, ohne dass
> Spezialtricks für einzelne Paradoxa nötig wären.

Artikulationshygiene ist das Gegenstück auf Ebene der Oberflächensyntax
zur Tiefenprüfung [`K-Refine`](trusted-kernel.md) des Kernels. Wo
`K-Refine` eine strikte M-Iterations-Tiefenstratifizierung auf Ebene der
CoreTerms durchsetzt, hebt die Artikulationshygiene dieselbe Disziplin
auf die Oberflächensyntax von Verum: Jeder rekursive Typ, jede
korekursive Beobachtung, jede HIT-Pfadzelle, jede rekursive Funktion
und jeder Protokollrumpf mit `self` muss eine `(Φ, κ, t)`-Faktorisierung
zulassen, wobei Φ ein expliziter Endofunktor und κ ein Tiefenzeuge ist.

Diese Seite ist normativ für
[VVA](../architecture/verification-pipeline.md) §13.

---

## Schnellstart {#quick-start}

Verwenden Sie getrennte nominale Wrapper-Typen, um konzeptionelle Grenzen zu wahren, statt unabhängige Schichten auf rohe Ganzzahlen kollabieren zu lassen:

```verum
/// Distinct domain types keep conceptual layers explicit instead of collapsing them to raw Ints.
type LayerRank is (Int);
type StratumRank is (Int);

fn describe_coordinate(layer: LayerRank, stratum: StratumRank) -> Text {
    f"L{layer.0}/S{stratum.0}"
}

fn main() {
    let coord = describe_coordinate(LayerRank(2), StratumRank(1));
    assert_eq(coord, "L2/S1");
    print(f"articulation-hygiene coordinate = {coord}");
}
```

## 1. Prinzip (NO-19) {#1-principle-no-19}

Das Hygieneprinzip besteht aus einem einzigen Umschreibungsgesetz:

> **NO-19.** Jede Verum-Oberflächenform, die sich reflexiv selbst
> benennt (`Self`, `This`, `Same`, `Own`, der eigene Typname in einem
> Konstruktorargument, `@recursive`- / `@corecursive`-Marker,
> Pfadzellen-Varianten von HITs, Quote-Syntax innerhalb von `meta`),
> muss auf ein Tripel `(Φ, Φ^κ, t)` reduzierbar sein, wobei:
>
> - **Φ** ein *expliziter* Endofunktor auf der Trägerkategorie ist;
> - **Φ^κ** seine κ-Iteration mit einer definiten Ordinalzahl κ
>   (1, ω, ω^op, …) ist;
> - **t** ein *benanntes* terminales oder Fixpunkt-Objekt ist, das
>   durch die Iteration erreicht wird.

Das Tripel ist ein *Tiefenzeuge*: Die Existenz von `(Φ, κ, t)`
bedeutet, dass die Selbstreferenz über eine definite Anzahl von
M-Iterationsschritten läuft, und der Kernel kann jede reflexive
Verwendung ablehnen, die `dp(self) ≥ dp(carrier) + 1` erzwingen
würde. Genau diese Ungleichung zeigt
[Yanofsky 2003](https://arxiv.org/abs/math/0305282) als notwendige
Voraussetzung für das universelle Paradoxon-Schema; sie bereits an der
Oberfläche zu blockieren schließt Russell, Curry, Cantor, Burali-Forti,
Tarski, Lawvere, Girard, Gödel-artige Diagonalen, Löb und
Grelling–Nelson allesamt auf einmal aus.

Verum nimmt hier eine Position zwischen zwei Extremen ein:

- **Coq / Lean / Agda**: verbieten Imprädikativität durch eine strikte
  Positivitätsprüfung auf induktiven Konstruktoren und flicken dann
  die verbleibenden Probleme fallweise (Coqs `Set`-impredicative-`Prop`-Schalter,
  Leans Korrektheitsbeweis für Quotientenaxiome, Agdas `--without-K`).
  Jedes System verinnerlicht eine *andere* Menge von Paradoxon-Blockern.
- **Haskell / OCaml**: blockieren Paradoxa überhaupt nicht (System F
  lässt Russell-Typisierung zu, sobald `forall a. a` bewohnt ist; die
  Korrektheit kommt aus der Laufzeitumgebung).

Verums Standpunkt: Eine einzige Regel (`K-Refine` + Artikulationshygiene
als deren Oberflächenhebung) schließt jedes Paradoxon-Schema
gleichzeitig, und der Implementierungsaufwand ist durch die Größe der
Faktorisierungstabelle in §13.2 beschränkt — acht Zeilen.

---

## 2. Die Hygienetabelle (§13.2) {#2-the-hygiene-table-13-2}

| Oberflächenform | Faktorisierung `(Φ, κ, t)` |
|---|---|
| `Self` (im Protokollrumpf) | `(Id, 1, receiver_object)` |
| `Self.Item` | `(AssocProj<Item>, 1, receiver_type)` |
| `@recursive fn f(... -> Self) ...` | `(unfold_f, ω, fix_f)` |
| Veränderliches `&mut self` | `(Id_via_write, 1, current)` |
| Induktives `Rec(...)` in `type T is Base \| Rec(T)` | `(T_succ, ω, least_fp)` |
| Koinduktives `type Stream<A> is coinductive { ... }` | `(T_prod_A, ω^op, greatest_fp)` |
| HIT `S1` mit `Loop() = Base..Base` | `(loop_action, ω, base)` |
| Quote `quote { expr }` (meta) | `(Meta_lift, 1, expr_ast)` |

**Lesart der Tripel.** Jedes Tripel ist so zu lesen: Die Oberflächenform
bezeichnet die κ-te Iteration von Φ angewendet auf t.

- `(Id, 1, receiver_object)` — die triviale Faktorisierung: `self` in
  einem Protokollrumpf ist der Empfänger nach einmaliger Anwendung des
  Identitätsfunktors.
- `(T_succ, ω, least_fp)` — der induktive Typ ist der kleinste Fixpunkt
  des *Nachfolgerfunktors* `T_succ(X) = Base + Rec(X)`, erreicht nach
  ω Iterationen ausgehend von `Base`.
- `(T_prod_A, ω^op, greatest_fp)` — der koinduktive Typ ist der
  *größte* Fixpunkt (ω^op = inverser Limes) von
  `T_prod_A(X) = A × X`.
- `(loop_action, ω, base)` — eine HIT-Pfadzellen-Variante `Loop() =
  Base..Base` bezeichnet die Wirkung einer Schleife `Loop : base = base`
  nach ω Iterationen.
- `(Meta_lift, 1, expr_ast)` — das Quoting eines Ausdrucks im
  Meta-System ist eine einmalige Anwendung von `Meta_lift`, dem
  Funktor zur Syntax-nach-AST-Anhebung.

Die Faktorisierungen sind an zwei Stellen wichtig: **als Dokumentation**
lassen sie den Leser die kategorielle Struktur jedes Konstrukts
verstehen; **als Compiler-Disziplin** liefern sie dem Kernel ein
definites κ zum Einsetzen in die `dp`-Berechnung von `K-Refine`.

---

## 3. Durchsetzung durch den Compiler {#3-compiler-enforcement}

Die Hygiene ist über zwei Schichten gestaffelt — einen *Reporter*, der
das Profil eines Korpus sichtbar macht, und einen verbindlichen
*Kernel-Pass*, der nicht faktorisierbare Selbstreferenzen in
Kompilierzeitfehler verwandelt.

### 3.1 Der Audit-Reporter {#3-1-the-audit-reporter}

```bash
verum audit --hygiene
verum audit --hygiene --format json   # CI-tauglich
```

Der Reporter durchwandert jede `.vr`-Datei im Verzeichnis des aktuellen
Projekt-Manifests (ein positionales Pfadargument wird nicht akzeptiert),
inspiziert Typ- und Funktionsdeklarationen und klassifiziert jede
selbstreferenzielle Oberflächenform gemäß der Tabelle in §13.2. Er ist nicht
verbindlich — sein Ziel ist es, das Hygieneprofil des Korpus offenzulegen,
sodass Autoren es prüfen können.

Erkannte Oberflächenformen:

| Erkannte Oberfläche | Hygieneklasse | Faktorisierung |
|---|---|---|
| `type T is Base \| Rec(T)` (Pfad-Selbstreferenz) | `inductive` | `(T_succ, ω, least_fp)` |
| `type Tree<A> is Branch(Tree<A>, Tree<A>)` (generische Selbstreferenz) | `inductive` | wie oben |
| `type Stream<A> is coinductive { ... }` | `coinductive` | `(T_prod, ω^op, greatest_fp)` |
| `type S1 is Base \| Loop() = Base..Base` (Pfadzellen-Variante) | `higher-inductive` | `(path_action, ω, base)` |
| `type X is (Y)` (Newtype-Rumpf) | `newtype` | `(Id, 1, base)` |
| `@recursive fn f(...) -> Self` | `recursive-fn` | `(unfold_f, ω, fix_f)` |
| `@corecursive fn g(...)` | `corecursive-fn` | `(corec_g, ω^op, fix_g)` |

Der Rekursions-Walker ist bewusst konservativ: Er steigt durch
`TypeKind::{Path, Generic, Tuple, Array, Slice, Function, Reference,
DependentApp, PathType}` ab, sodass Rekursion über jede verschachtelte
Typposition erkannt wird, folgt aber keinen Typaliasen.
Konservativität in dieser Richtung (Falsch-Negative) ist akzeptabel;
die umgekehrte Richtung (zu viele Warnungen) würde gültigen Code
blockieren.

**Beispielausgabe:**

```text
Articulation Hygiene factorisations 
──────────────────────────────────────────────────
  Parsed 1 .vr file(s), skipped 0 unparseable file(s).

  Found 7 self-referential surface(s) across 5 hygiene class(es):

  ▸ coinductive  factorisation=(T_prod, ω^op, greatest_fp)
    · Stream  —  src/lib.vr

  ▸ corecursive-fn  factorisation=(corec_g, ω^op, fix_g)
    · naturals  —  src/lib.vr

  ▸ higher-inductive  factorisation=(path_action, ω, base)
    · S1  —  src/lib.vr

  ▸ inductive  factorisation=(T_succ, ω, least_fp)
    · Nat  —  src/lib.vr
    · IntList  —  src/lib.vr
    · Tree  —  src/lib.vr

  ▸ recursive-fn  factorisation=(unfold_f, ω, fix_f)
    · ackermann  —  src/lib.vr
```

Die JSON-Ausgabe spiegelt dieselben Daten mit `schema_version: 1` für
eine deterministische Verarbeitung in der CI.

### 3.2 Das strikte Hygiene-Gate {#3-2-the-strict-hygiene-gate}

```bash
verum audit --hygiene-strict
verum audit --hygiene-strict --format json
```

Das strikte Gate stuft die Hygieneprüfung von einem beratenden Bericht zu
einem verbindlichen CI-Fehlschlag hoch. Es durchwandert jede `.vr`-Datei im
Verzeichnis des Projekt-Manifests und inspiziert Funktionsrümpfe:

1. Methoden mit einem `self`-Empfängerparameter (bei denen `self` und
   assoziierte Projektionen wie `Self.Item` oder `&mut self` legitim durch die
   umschließende Deklaration gebunden sind) sind zulässig.
2. Freie Funktionen werden rekursiv über ihre Ausdrucksbäume hinweg auf rohe,
   unfaktorisierte `self`-Vorkommen geprüft.
3. Jedes rohe `self` im Rumpf einer freien Funktion wird mit dem Code
   `E_HYGIENE_UNFACTORED_SELF` gemeldet und führt dazu, dass
   `verum audit --hygiene-strict` sich mit einem Exit-Code ungleich null beendet.

Wenn strikte Hygiene in der CI aktiviert ist, lassen unfaktorisierte
`self`-Referenzen den Build mechanisch fehlschlagen; `--hygiene` liefert das
begleitende beratende Profil über induktive, koinduktive, HIT-, Newtype-,
rekursive und korekursive Oberflächenformen hinweg.

---

## 4. Ausgearbeitete Beispiele {#4-worked-examples}

### 4.1 `Nat` — der kanonische induktive Typ {#4-1-nat-the-canonical-inductive}

```verum
public type Nat is Zero | Succ(Nat);
```

Reporter-Klassifikation: `inductive`, Faktorisierung `(T_succ, ω,
least_fp)`. Der Nachfolgerfunktor `T_succ(X) = 1 + X` hat seinen
kleinsten Fixpunkt nach ω Iterationen ausgehend von `Zero` — die
bekannte Konstruktion von ℕ als Initialalgebra der Maybe-Monade.

In `K-Refine`-Begriffen: `dp(Nat) = 1` (ein M-Iterationsschritt über
dem Universum seiner Konstruktoren), sodass jedes Prädikat über `Nat`
die Bedingung `dp(P) < 2` erfüllen muss — d. h., `P` lebt höchstens im
Universum ≤ 1. Ein Prädikat wie `Nat.eq` lebt im Universum 0 und
erfüllt die Ungleichung; das Diagonalprädikat `λ n. ¬(P_n n)` (nach
Russell) würde `dp(P)` über die Schwelle treiben und wird abgelehnt.

### 4.2 `Stream<A>` — der kanonische koinduktive Typ {#4-2-stream-the-canonical-coinductive}

```verum
public type Stream<A> is coinductive {
    fn head(&self) -> A;
    fn tail(&self) -> Stream<A>;
};
```

Reporter-Klassifikation: `coinductive`, Faktorisierung `(T_prod,
ω^op, greatest_fp)`. Der Funktor `T_prod_A(X) = A × X` hat seinen
größten Fixpunkt als inversen Limes — das kategorielle Dual des
induktiven Falls. Produktivität (jeder Beobachtungsschritt terminiert)
ist die Korekursionsseite von `K-Refine`.

### 4.3 `S1` — ein Kreis (HIT) {#4-3-s1-a-circle-hit}

```verum
public type S1 is Base | Loop() = Base..Base;
```

Reporter-Klassifikation: `higher-inductive`, Faktorisierung
`(path_action, ω, base)`. Die Pfadzellen-Variante `Loop() =
Base..Base` bezeichnet die Wirkung einer Schleife im Träger — den
homotopietheoretischen Gehalt, der einen HIT von einem gewöhnlichen
induktiven Typ unterscheidet. Die Faktorisierung κ = ω zeigt an, dass
beliebig viele Iterationen der Schleifenwirkung zulässig sind
(`Loop ∘ Loop ∘ Loop = Loop` in der Homotopie).

### 4.4 `@recursive`- und `@corecursive`-Funktionen {#4-4-recursive-and-corecursive-functions}

```verum
@recursive
public fn ackermann(m: Int, n: Int) -> Int { ... }

@corecursive
public fn naturals() -> Stream<Int> { ... }
```

`@recursive` faktorisiert als `(unfold_f, ω, fix_f)` — explizite
Entfaltung der Funktion bis zu ihrem Fixpunkt. `@corecursive`
faktorisiert dual als `(corec_g, ω^op, fix_g)`. Das Attribut ist der
Oberflächenmarker, den der Reporter klassifiziert; der Kernel-Pass
prüft zusätzlich Terminierung bzw. Produktivität im Rumpf.

---

## 5. Verhältnis zu anderen Systemen {#5-relation-to-other-systems}

| System | Wie es das Yanofsky-Paradoxon-Schema blockiert |
|---|---|
| Coq | Strikte Positivitätsprüfung auf `Inductive`; Schalter für imprädikatives `Prop`; Korrektheitsprüfung pro Axiom (`Acc` für wohlfundierte Rekursion). |
| Lean 4 | Strikte Positivität; Korrektheit des Quotientenaxioms fest im Kernel verankert; kein imprädikatives `Type`. |
| Agda | `--without-K`-Flag; Positivitätsprüfer; keine Imprädikativität; Sized Types als Opt-in. |
| Idris 2 | Quantitative Typtheorie; Totalitätsprüfer weist nicht-produktive Korekursion ab. |
| F* | Verfeinerungssubtypen mit SMT-Entlastung; keine eingebaute HIT-Unterstützung. |
| Verum (dieses System) | Einzelne Kernel-Regel `K-Refine` (`dp(P) < dp(A) + 1`) + Artikulationshygiene als deren Oberflächenhebung. Die §13.2-Tabelle ist die *vollständige* Aufzählung selbstreferenzieller Oberflächenformen; jede Form bildet auf ein Tripel ab, das der Kernel in die Tiefenprüfung einsetzen kann. |

Der Kompromiss, den Verum eingeht, ist *Einheitlichkeit vor Breite*:
Eine einzige Regel deckt alle Paradoxonformen ab — um den Preis, dass
jedes selbstreferenzielle Konstrukt einen Eintrag in §13.2 benötigt.
Neue selbstreferenzielle Konstrukte brauchen eine Erweiterung der
Hygienetabelle, bevor sie in der Oberflächensyntax zulässig sind.

---

## 6. Fundstellen in der Codebasis {#6-where-to-look-in-the-codebase}

| Oberfläche | Quelle |
|---------|--------|
| Reporter — `verum audit --hygiene` | `crates/verum_cli/src/commands/audit.rs` (`audit_hygiene_with_format`) |
| Striktes Gate — `verum audit --hygiene-strict` | `crates/verum_cli/src/commands/audit.rs` (`audit_hygiene_strict_with_format`), gegatet über `crates/verum_cli/src/commands/audit_gate.rs` |
| Diagnose `E_HYGIENE_UNFACTORED_SELF` | `crates/verum_cli/src/commands/audit.rs` |
| Regressionstest-Suite für Oberflächenformen | `vcs/specs/L1-core/hygiene/articulation_hygiene_classes.vr` |
| Kernel-seitige Primitive | `crates/verum_kernel/src/{factorisation,depth,truncation}.rs` |

---

## 7. Implementierungsoberfläche — die kernel-seitigen Primitive {#7-implementation-surface-the-kernel-side-primitives}

Die Disziplin der Artikulationshygiene lebt in drei Kernel-Modulen
(katalogisiert in [kernel-module-map](./kernel-module-map.md)):

| Modul | Rolle |
|--------|------|
| `verum_kernel::factorisation` | Datentypen `FactorisationSystem` + `Factorisation`, entscheidbares Prädikat `is_orthogonal`, algorithmischer Konstruktor `factorise`, `build_epi_mono_factorisation` (HTT 5.2.8.4), `build_n_truncation_factorisation` (HTT 5.2.8.16), `build_localisation_factorisation` (HTT 5.2.7.5), `factorisation_uniqueness`, `closure_under_composition` |
| `verum_kernel::depth` | `m_depth(term)` für endliche M-Iterationstiefe (Diakrisis T-2f*); `m_depth_omega(term) -> OrdinalDepth` für ordinalwertige Modaltiefe (Theorem 136.T transfinite Stratifizierung); Kernel-Regel-Einstiegspunkt `check_refine_omega`, der die Bildung von Verfeinerungstypen durch `md^ω(P) < md^ω(A) + 1` absichert |
| `verum_kernel::truncation` | n-Trunkierung `τ_{≤n}` (Lurie HTT 5.5.6), verwendet in der HIT-Pfadzellen-Faktorisierung `(loop_action, ω, base)` |

Das Tripel `(Φ, κ, t)` aus §1 entspricht direkt:
- `Φ` ↔ einem Klassengenerator `FactorisationSystem.left_class_name` / `Factorisation.left_factor`,
- `κ` ↔ einem `OrdinalDepth`-Wert in Cantor-Normalform,
- `t` ↔ einem `truncation::Truncation`-Datensatz (der `level: Ordinal` trägt).

Die CLI-Durchläufe `verum audit --hygiene` und `--hygiene-strict` sind
AST-Walker über Projektdeklarationen, die unbereinigte rohe
`self`-Referenzen mit `E_HYGIENE_UNFACTORED_SELF` ablehnen (getrennt von
den kernel-internen Primitiven `verum_kernel::{factorisation, depth, truncation}`).

## 8. Weiterführende Literatur {#8-further-reading}

- [Kernel-Modulkarte](./kernel-module-map.md) — vollständiges Inventar
  der für diese Disziplin verwendeten Kernel-Module.
- [Vertrauenswürdiger Kernel](./trusted-kernel.md) — die Regel
  `K-Refine` und ihre Metatheorie.
- [Cubical / HoTT-Einführung](./cubical-hott.md) — HIT-Pfadzellen, die
  Quelle der Faktorisierung `(loop_action, ω, base)`.
- [Framework-Axiome](./framework-axioms.md) — wie axiomgebundene
  Oberflächen mit der Hygieneprüfung zusammenspielen.
- [Reflexionsturm](./reflection-tower.md) — die MSFS-fundierte
  Metakorrektheitsschicht, unter der die Hygienedisziplin angesiedelt ist.
- Yanofsky N.S. 2003. *A Universal Approach to Self-Referential
  Paradoxes, Incompleteness and Fixed Points.* Bulletin of Symbolic
  Logic 9(3):362–386. <https://arxiv.org/abs/math/0305282>
