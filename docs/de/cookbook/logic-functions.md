---
title: "Reflexionsfreundliche Prädikate"
description: "Reine Funktionen schreiben, die der Solver entfalten kann – und was zu tun ist, wenn ein Prädikat aus dem Fragment fällt."
locale: "de"
canonicalId: "cookbook/logic-functions"
canonicalSha256: "c402ad6b2a1f970e"
slug: "/de/docs/cookbook/logic-functions"
---

# Reflexionsfreundliche Prädikate {#reflection-friendly-predicates}

Verfeinerungstypen und Theoremziele sind deutlich nützlicher, wenn sie
Prädikate aufrufen können, die Ihr Programm bereits definiert. Das
funktioniert, wenn das Prädikat **reflektiert** wird — also in eine
SMT-Definition übersetzt wird, die der Solver entfaltet. Reflexion
erfolgt automatisch: Es muss kein Attribut angegeben werden. Was Sie
steuern, ist, ob sich eine Funktion *qualifiziert*.

Der Mechanismus, das exakt übersetzte Fragment und das ausgegebene
SMT-LIB sind in
**[Verifikation → Verfeinerungsreflexion](/de/docs/verification/refinement-reflection)**
dokumentiert. Auf dieser Seite geht es darum, Code zu schreiben, der auf
der richtigen Seite dieser Grenze landet.

## Schnellstart {#quick-start}

Definieren Sie reine, kontextfreie Prädikate, die sich für die SMT-Verfeinerungsreflexion
qualifizieren, und werten Sie sie direkt zur Laufzeit aus:

```verum
public pure fn is_positive(n: Int) -> Bool {
    n > 0
}

public pure fn in_bounds(lo: Int, hi: Int, x: Int) -> Bool {
    lo <= x && x <= hi
}

fn main() {
    assert(is_positive(42));
    assert(!is_positive(0));
    assert(in_bounds(1, 65535, 443));
    assert(!in_bounds(1, 65535, 70000));
    print("logic-functions ok");
}
```

## Die Form, die sich qualifiziert {#the-shape-that-qualifies}

```verum
public pure fn is_positive(n: Int) -> Bool {
    n > 0
}
```

Vier Anforderungen, allesamt mechanisch geprüft:

- **Kontextfrei** — keine `using [...]`-Kontexte. Eine Funktion, deren
  Ergebnis von injiziertem Zustand abhängen kann, hat keine feste
  Bedeutung, die sich axiomatisieren ließe.
- **Parametrisiert mit Rumpf** — eine nullstellige Funktion ist eher eine
  Konstante als eine zu entfaltende Definition, und eine rumpflose
  Deklaration hat nichts zu entfalten.
- **Auf einen Ausdruck faltbar** — der Rumpf ist ein einzelner Ausdruck
  oder ein Block mit abschließendem Ausdruck, dessen Anweisungen aus
  geradlinigen `let`-Bindungen, einfachen `=`-Neuzuweisungen an lokal
  eingeführte Variablen, Early-Return-Wächtern (`if c { return e; }`) und
  `while`-Schleifen mit konstanter Durchlaufzahl bestehen (abgerollt
  innerhalb der begrenzten Anweisungs- und Knotenbudgets der Faltung).
- **Innerhalb des Fragments** — Arithmetik, bitweise 64-Bit-Integer-Operationen
  (`&`, `|`, `^`), Vergleiche, boolesche Junktoren, `if`/`else`, Aufrufe
  anderer reflektierter Funktionen, unbewachte `match`-Ausdrücke über
  nullstellige und nutzlasttragende Varianten, erweiternde Casts,
  Record-Feldzugriffe, Positionszugriffe auf Tupel/Newtypes (`a.0`),
  Indizierung (`xs[i]`) sowie Protokoll-/Impl-Methodenaufrufe.

Eine als `pure` deklarierte Funktion (ohne `async`, Generator, `extern`
oder `throws`), die Parameter und einen Rumpf außerhalb dieses Fragments
besitzt, wird nicht abgelehnt — sie erhält eine **opake Deklaration**
`(declare-fun f …)` ohne definierendes Axiom, sodass Kongruenz
(`f(x) == f(x)`) weiterhin gilt und Ziele, die sie nennen, wohlgeformt
bleiben, ihr Rumpf jedoch nicht entfaltet wird. Nicht-`pure`, nullstellige,
rumpflose oder kontextbehaftete Funktionen werden vollständig abgewiesen.
Auf genau diese Stille gilt es zu achten.

Geradlinige `let`-Bindungen und Early-Return-Wächter werden automatisch
in den abschließenden Ausdruck eingefaltet:

```verum
public pure fn doubled_differs(n: Int) -> Bool {
    let d = n + n;
    d != n + 1
}
```

## Prädikate über Records {#predicates-over-records}

Feldzugriffe werden reflektiert, sodass das Prädikat eines
Zeugen-Records eine gewöhnliche Funktion ist:

```verum
type Witness is { pnt_asymptotic: Bool, zeta_bridge: Bool };

public pure fn pnt_predicate(w: &Witness) -> Bool {
    w.pnt_asymptotic
}

public pure fn chain_predicate(w: &Witness) -> Bool {
    pnt_predicate(w) && w.zeta_bridge
}
```

Beide werden reflektiert: die erste über eine Feldprojektion, die zweite
über diese Projektion zuzüglich eines Aufrufs der ersten.

## Prädikate über Protokollempfängern {#predicates-over-protocol-receivers}

Auch Methodenaufrufe werden reflektiert, einschließlich Ketten — der
Empfängertyp eines äußeren Aufrufs ist der Rückgabetyp des inneren:

```verum
public pure fn admissible(c: &Candidate) -> Bool {
    c.cond_F_S().has_phi_X()
}
```

## Komposition {#composing}

Komponieren Sie frei; jede reflektierte Funktion ist eine eigenständige
Definition, und eine Komposition ist aus Sicht des Solvers einfach ein
Aufruf.

```verum
public pure fn layer_predicate(p: &RefinedPrimitive) -> Bool {
    base_layer(p) && realisation_layer(p) && extension_layer(p)
}
```

Halten Sie Blätter klein. Ein Blatt, das aus dem Fragment fällt, zieht
seine Aufrufer mit hinunter — siehe unten.

## Wenn ein Blatt fehlschlägt, wird das Aggregat gemeldet {#when-a-leaf-fails-the-aggregate-is-reported}

Die Reflexions-Registry bildet den Abschluss über ihren Aufrufgraphen:
Ist ein Blatt nicht reflektierbar, wird jede Funktion, die es aufruft,
ebenfalls verworfen, weil ein Block mit einem nicht deklarierten Symbol
dazu führt, dass der Solver den gesamten Block zurückweist. Die Warnung
nennt das **Blatt**:

```
warning: refinement reflection: skipping `chain_predicate` — its body
references `helper`, which is neither a parameter nor another reflected
function; reflecting it would invalidate the module's entire SMT block.
Other reflections are unaffected.
```

Lesen Sie dies als Hinweis auf `helper`, nicht als Urteil über
`chain_predicate`. Sorgen Sie dafür, dass sich das Blatt qualifiziert,
und das Aggregat folgt automatisch.

## Rekursion {#recursion}

Rekursive Prädikate werden derzeit **nicht** reflektiert: Es gibt noch
keine `decreases`-geprüfte rekursive Kodierung, sodass eine Funktion, die
sich selbst aufruft, uninterpretiert bleibt. Strukturelle Eigenschaften
über rekursiven Daten (Sortiertheit einer Cons-Liste, Baumbalance)
werden daher als Protokollmethoden oder Record-Felder ausgedrückt und
über ihre Projektionen verifiziert.

Wo eine rekursive Formulierung erforderlich ist, lassen Sie die Funktion
unreflektiert und geben Sie ihre Garantien als explizites `requires` /
`ensures` am verbrauchenden Theorem an. Das ist ehrlich: Die
Verpflichtung wandert an eine für Leser sichtbare Stelle, statt sich auf
eine Entfaltung zu verlassen, die nie stattfindet.

## Wenn sich ein Ziel nicht schließen lässt {#when-a-goal-will-not-close}

Fragen Sie den Beweiser, was er getan hat:

```bash
$ VERUM_TRACE_PROOFS=1 verum verify path/to/file.vr
```

Der Trace nennt jede Taktik, das jeweilige Ziel, wie ein Lemma
instanziiert wurde, sowie beide Seiten einer fehlgeschlagenen
Unifikation. Zwei Fehler sehen von außen gleich aus, sind innen aber
gegensätzlich: ein Prädikat, das nie reflektiert wurde (Ziel
uneingeschränkt), und eine Prämisse, die tatsächlich nicht unter den
Hypothesen vorkommt. Führen Sie den Befehl mit `VERUM_LOG=debug` aus, um
zu sehen, welches Reflexions-Gate eine Funktion abgewiesen oder als opak
deklariert hat.

## Fallstricke {#pitfalls}

- **Die Laufzeitfunktion und die Definition sind dasselbe.** Da die
  Reflexion automatisch erfolgt und den von Ihnen geschriebenen Rumpf
  liest, können sie nicht auseinanderlaufen — das bedeutet aber auch,
  dass das Bearbeiten einer `pure fn` ein Axiom verändert. Behandeln
  Sie solche Änderungen als beweisrelevant.
- **Prädikate höherer Ordnung.** Eine reflektierte Funktion kann kein
  Funktionsargument entgegennehmen; spezialisieren Sie sie.
- **Unbeschränkte Existenzquantoren in negativer Position.** `!exists x:
  Int. P(x)` verlangt vom Solver, die Abwesenheit über alle ganzen
  Zahlen hinweg zu beweisen; schränken Sie die Suche ein oder liefern Sie
  einen Beweis.
- **Nichtlineare Arithmetik unter Quantoren.** Eskalieren Sie die
  Strategie — siehe
  **[Graduelle Verifikation](/de/docs/verification/gradual-verification)**
  für die Stufenleiter und die Kosten jeder Stufe.

## Siehe auch {#see-also}

- **[Verifikation → Verfeinerungsreflexion](/de/docs/verification/refinement-reflection)**
  — das Fragment, die Sorten, das ausgegebene SMT-LIB, das Closure-Gate.
- **[Beweis-Ehrlichkeit](/de/docs/verification/proof-honesty)** — was
  ein Urteil beanspruchen darf und wie es seine Herkunft angeben muss.
- **[proof](/de/docs/stdlib/proof#refinement-reflection-reflection-vr)** —
  die internen Datentypen.
