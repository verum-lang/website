---
sidebar_position: 2
title: Verfeinerungsreflexion
description: "Reine Funktionen werden zu SMT-Definitionen, sodass Verfeinerungen und Theoreme dasselbe Vokabular verwenden können wie Ihr Programm."
locale: "de"
canonicalId: "verification/refinement-reflection"
canonicalSha256: "7f76ea8b58aa56e3"
slug: "/de/docs/verification/refinement-reflection"
---

# Verfeinerungsreflexion {#refinement-reflection}

Verfeinerungsprädikate und Theoremziele können Ihre eigenen Funktionen aufrufen —
aber der Solver weiß nur dann, was ein Aufruf *bedeutet*, wenn die Funktion in die
SMT-Logik **reflektiert** wurde. Reflexion ist die Art und Weise, wie Verum das
Verfeinerungsvokabular um die Prädikate erweitert, die ein Programm bereits definiert.

Diese Seite erklärt, was reflektiert wird, worin eine reflektierte Funktion
übersetzt wird und wo die Grenze derzeit verläuft.

## Das Problem {#the-problem}

Die Verfeinerungssprache ist bewusst entscheidbar: Arithmetik, Boolesche Werte,
Vergleiche. Deshalb braucht `self.len() > 0` keine Kunstgriffe.

Realistische Invarianten erfordern Domänenprädikate. Ist ein Zeuge vollständig? Ist
ein Baum balanciert? Erfüllt eine Konfiguration ihre Schichtbedingungen? Diese gehören
Ihnen; der Solver kennt sie nicht, solange sie ihm nicht mitgeteilt werden.

Entscheidend ist, *wie* sie mitgeteilt werden. Ein unreflektiertes `p(w)` erreicht den
Solver als opake Anwendung ohne definierendes Axiom: Ziele, die es erwähnen, sind
weder wahr noch falsch, sondern unbeschränkt — was sich als unbewiesenes Ziel zeigt,
selbst wenn die Tatsache wörtlich als Hypothese vorliegt.

## Was reflektiert wird {#what-gets-reflected}

Reflexion geschieht automatisch — es muss kein Attribut geschrieben werden. Jede
Funktion im Modul wird dem Reflektor angeboten und aufgenommen, wenn sie folgende
Bedingungen erfüllt:

- **Rein (Pure)** — deklariert keine Kontexte (`using [...]` macht eine Funktion
  ungeeignet; ihr Ergebnis könnte von injiziertem Zustand abhängen).
- **Geradlinig (Straight-line)** — der Körper ist ein einzelner Ausdruck oder ein
  Block aus `let`-Bindungen und Early-Return-Guards, der in einem Endausdruck endet.
  Alles andere — eine Schleife, ein `match` mit Payload-Mustern, eine Mutation —
  lehnt die gesamte Reflexion ab, statt nur einen Teil davon zu reflektieren.
- **Parametrisiert** — nullstellige Funktionen sind Konstanten, keine Definitionen,
  deren Entfaltung sich lohnt.
- **Ausdrückbar** — der Körper lässt sich in das unten stehende SMT-Fragment übersetzen.

Eine Funktion, die eine dieser Bedingungen nicht erfüllt, wird einfach nicht
reflektiert: Sie bleibt ein uninterpretiertes Symbol. Es wird niemals ein falsches
Axiom ausgegeben — der Übersetzer lehnt lieber ab, als zu approximieren.

```verum
// Reflektiert: rein, ein Ausdruck, parametrisiert.
public pure fn is_positive(n: Int) -> Bool {
    n > 0
}

// Reflektiert: `let`-Bindungen werden in den Endausdruck eingefaltet.
public pure fn doubled_differs(n: Int) -> Bool {
    let d = n + n;
    d != n + 1
}

// Reflektiert: Early-Return-Guards werden zu verschachtelten `if … else`,
// genau so, wie ein lexikographischer Vergleich geschrieben wird.
public pure fn older(a: &Version, b: &Version) -> Bool {
    if a.major != b.major {
        return a.major < b.major;
    }
    if a.minor != b.minor {
        return a.minor < b.minor;
    }
    a.patch < b.patch
}

// Reflektiert: Feldzugriff über einen Record-Zeugen.
public pure fn pnt_predicate(w: &Witness) -> Bool {
    w.pnt_asymptotic
}

// Reflektiert: ein Aggregat über andere reflektierte Funktionen.
public pure fn chain_predicate(w: &Witness) -> Bool {
    pnt_predicate(w) && w.zeta_bridge
}
```

## Was der Übersetzer ausdrückt {#what-the-translator-expresses}

`verum_smt::expr_to_smtlib` deckt ab:

| Verum | SMT-LIB |
|---|---|
| Ganzzahl- / Boolesche / Gleitkomma-Literale | `42`, `true`, `3.5` |
| Parameter und Variablen | bloße Symbole |
| `+ - * / %` | `+ - * div mod` |
| `== != < <= > >=` | `= (not (= …)) < <= > >=` |
| `&& \|\| ! =>` | `and or not =>` |
| `if c { t } else { e }` | `(ite c t e)` |
| `f(a, b)` | `(f a b)` |
| `match k { K.A => …, K.B => … }` über nullstellige Varianten | von rechts nach links aufgebaute `ite`-Kette, bewacht durch `(= k path_K.A)` |
| `match r { K.A(x) => … }` mit Payload-Bindung | bewacht durch `(Verum!is!K!A r)`, wobei `x` an `(Verum!payload!K!A!0 r)` gebunden wird |
| `let x = e; …` | in das Folgende eingesetzt |
| `if c { return t; } rest` | `(ite c t rest)` |
| `w.field` | `(Verum!proj!W!field w)` |
| `p.method(args)`, einschließlich Ketten | `(Verum!method!P!method p args…)` |

Ein Konstruktor mit Payload ist keine Konstante, sodass sein Zweig nicht auf
Gleichheit mit einer solchen prüfen kann. Er erhält eine **Diskriminante** — ein
Prädikat auf dem Scrutinee — und jede Payload-Position erhält eine **Projektion**,
zusammen mit drei Fakten: Irgendein Konstruktor gilt, keine zwei gelten zusammen, und
die Diskriminante eines nullstelligen Konstruktors ist genau die Gleichheit mit seiner
Konstante. Letzteres sorgt dafür, dass ein `match`, das beide Zweigarten mischt, mit
sich selbst konsistent bleibt.

Die Record-Zeilen unten ermöglichen es überhaupt erst, ein Prädikat über einen
**Record-Zeugen** oder einen **Protokoll-Empfänger** zu reflektieren. Beide werden zu
uninterpretierten Projektionssymbolen über der Sorte des Empfängers abgesenkt: Der
Solver erfährt nichts über den *Wert* des Feldes, sondern nur, dass ein Empfänger immer
auf genau einen Wert projiziert — und genau das brauchen ein Feldkonjunktionskörper
und eine Hypothese über denselben Empfänger, um zusammenzufinden.

Alles andere — Schleifen, bewachte `match`-Zweige, ein `if`, dessen Block mehr tut
als einen Wert zurückzugeben, ein `..`-Restmuster — lässt die Funktion unreflektiert,
statt sie falsch zu übersetzen. Starten Sie mit `VERUM_LOG=debug`, um zu sehen, an
welchem Gate eine Funktion gescheitert ist:

```text
reflection declined `a_guard`: body does not translate: field access
on a value whose named type is unknown to reflection: .None
```

Die `let`- und Guard-Zeilen sind Substitutionen in einen Körper, dem der Solver danach
vertraut; ihre REIHENFOLGE ist daher Teil des Vertrags: Ein Guard wird mit den zuvor
geschriebenen Bindungen gefaltet und mit keiner der nachfolgenden, weil eine Bindung
nach einem Guard nur erreicht wird, wenn der Guard nicht gegriffen hat — was genau
dem `else`-Zweig entspricht, zu dem dieser Guard wird.

## Sorten {#sorts}

Eine reflektierte Signatur muss dieselben Sorten benennen wie die Zielseite, sonst
geben beide widersprüchliche Symbole aus und der Solver behandelt sie als
zusammenhanglos. Beide Übersetzer antworten daher aus einer einzigen Autorität:

| Verum-Typ | Sorte |
|---|---|
| `Int` und die Ganzzahlfamilie | `Int` |
| `Float`-Familie | `Real` |
| `Bool` | `Bool` |
| `Text` | `String` |
| `&T` | die Sorte von `T` — eine Referenz trägt die Fakten ihres Referenten |
| ein im Programm deklarierter Record- oder Variantentyp | `Verum!<Name>`, uninterpretiert |
| eine Varianten-KONSTANTE `K.A` | `Verum!K` — dieselbe Sorte, die ihre Parameter tragen |
| alles andere, einschließlich eines Generics wie `List<T>` | `Int` |

Ein vom Programm deklarierter Typ ist **unter seinem eigenen Namen** opak, niemals ein
Skalar. Diese Unterscheidung ist tragend: `Int` für einen Record einzusetzen, macht
eine Projektion zu Arithmetik ohne Bedeutung, und ein Solver kann dann Dinge darüber
„beweisen“.

Die letzte Zeile ist die andere Hälfte. `List<Authority>` ist kein Name, für den der
Verifizierer eine Form kennt, und jeder generische Typ würde in dieselbe opake Sorte
kollabieren, wenn er eine bekäme — daher bleibt er `Int`, was die Zielseite einem
solchen Wert gibt, und beide stimmen überein.

Typen, die ein Modul über `mount` einbindet, zählen als deklariert: Die Formen stammen
aus jedem Modul, das die Prüfung geladen hat, nicht nur aus der gerade verifizierten
Datei.

## Was aus einer reflektierten Funktion wird {#what-a-reflected-function-becomes}

Zwei Zeilen pro Funktion, plus die Deklarationen, die ihr Körper benötigt:

```smt2
; Deklarationen, von denen der Körper abhängt
(declare-sort Verum!Witness 0)
(declare-fun Verum!proj!Witness!pnt_asymptotic (Verum!Witness) Bool)

; die Funktion selbst
(declare-fun pnt_predicate (Verum!Witness) Bool)
(assert (forall ((w Verum!Witness))
  (= (pnt_predicate w) (Verum!proj!Witness!pnt_asymptotic w))))
```

Sortendeklarationen werden vor den Funktionen ausgegeben, die sie verwenden, und
identische Deklarationen aus mehreren Funktionen werden einmalig ausgegeben.

## Das Abschluss-Gate {#the-closure-gate}

Ein Körper, der ein Symbol nennt, das der Block nie deklariert, lässt den Solver den
**gesamten** Block zurückweisen — jede Reflexion im Modul, nicht nur die fehlerhafte.
Die Registry schließt sich daher unter ihrem Aufrufgraphen ab: Ein Eintrag, dessen
Körper etwas referenziert, das weder deklariert noch reflektiert ist, wird verworfen,
und dies iteriert bis zu einem Fixpunkt, weil das Verwerfen eines Eintrags dessen
Aufrufer öffnen kann.

Jedes Verwerfen wird gemeldet, niemals stillschweigend vollzogen:

```
warning: refinement reflection: skipping `chain_predicate` — its body
references `helper`, which is neither a parameter nor another reflected
function; reflecting it would invalidate the module's entire SMT block.
Other reflections are unaffected.
```

Diese Warnung als „das Aggregat ist nicht reflektierbar“ zu lesen, ist die falsche
Schlussfolgerung — sie nennt das *Blatt*, das gescheitert ist. Machen Sie das Blatt
reflektierbar, und das Aggregat folgt.

## Sehen, was geschehen ist {#seeing-what-happened}

Wenn sich ein Ziel nicht schließen lässt, erklärt der Beweiser sich selbst:

```bash
$ VERUM_TRACE_PROOFS=1 verum verify src/witness.vr
[proof-trace] apply_with lemma=`grounding` args=["w"] goal=`pnt_predicate(w)`
[proof-trace] instantiate_lemma `grounding` args=["w"] targets=["w"]: premises=0 conclusion=`pnt_predicate(w)`
[proof-trace] apply_with unified; emitting 0 premise subgoal(s)
[proof-trace] tactic Apply { … } on `pnt_predicate(w)` -> OK, 0 subgoal(s)
```

Der Trace nennt die Taktik, das Ziel vor ihr, wie ein Lemma instanziiert wurde und —
wenn die Unifikation fehlschlägt — beide Seiten des Fehlschlags. Siehe
**[Beweisaufrichtigkeit](/de/docs/verification/proof-honesty)** für die umfassendere
Disziplin, zu der dies gehört.

## Aktuelle Grenze {#current-boundary}

Reflexion ist heute **nicht-rekursiv**: Eine Funktion, deren Körper sich selbst
aufruft, wird nicht aufgenommen, und es gibt keine durch `decreases` geprüfte rekursive
Kodierung. Strukturelle Prädikate über rekursiven Daten (Baumbalance, Sortiertheit
einer Cons-Liste) werden daher als Protokollmethoden oder Record-Felder formuliert und
über ihre Projektionen statt durch Entfaltung untersucht.

Körper mit mehreren Anweisungen, Schleifen und Variantenmuster mit Payload liegen
ebenfalls außerhalb des Fragments. Wo ein Prädikat diese benötigt, ist es die ehrliche
Form, die Funktion unreflektiert zu lassen und die von ihr garantierten Fakten als
explizite `requires` / `ensures` am Theorem zu formulieren, das sie verwendet.

## Verwandtes {#related}

- **[Graduelle Verifikation](/de/docs/verification/gradual-verification)** —
  die dreizehn Strategien und wo die SMT-Schicht auf der Leiter steht.
- **[SMT-Routing](/de/docs/verification/smt-routing)** — welcher Solver
  eine Verpflichtung erhält und warum.
- **[Beweisaufrichtigkeit](/de/docs/verification/proof-honesty)** — was ein Urteil
  beanspruchen darf und wie es angeben muss, woher es stammt.
