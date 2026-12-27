---
sidebar_position: 2
title: Verfeinerungsreflexion
description: "Reine Funktionen werden zu SMT-Definitionen, sodass Verfeinerungen und Theoreme dasselbe Vokabular verwenden können wie Ihr Programm."
locale: "de"
canonicalId: "verification/refinement-reflection"
canonicalSha256: "a1d0957597ec9ee6"
slug: "/de/docs/verification/refinement-reflection"
---

# Verfeinerungsreflexion {#refinement-reflection}

Verfeinerungsprädikate und Theoremziele können Ihre eigenen Funktionen aufrufen —
aber die Verifikations-Engine weiß nur dann, was ein Aufruf *bedeutet*, wenn die
Funktion in die SMT-Logik **reflektiert** wurde. Reflexion ist die Art und Weise,
wie Verum das Verfeinerungsvokabular um die Prädikate erweitert, die ein Programm
bereits definiert.

Diese Seite erklärt, was reflektiert wird, worin eine reflektierte Funktion
übersetzt wird und wo die Reflexionsgrenze verläuft.

## Schnellstart {#quick-start}

Definieren Sie ein reines, kontextfreies Prädikat (`is_even`) und verwenden Sie
es direkt in einer `@verify(formal)`-Nachbedingung (`where ensures is_even(result)`):

```verum
public pure fn is_even(n: Int) -> Bool {
    n % 2 == 0
}

@verify(formal)
fn make_even(n: Int) -> Int
    where ensures is_even(result)
{
    if is_even(n) { n } else { n + 1 }
}

fn main() {
    assert(is_even(make_even(7)));
    assert_eq(make_even(7), 8);
    assert_eq(make_even(10), 10);
    print(f"reflection ok: {make_even(7)}");
}
```

## Das Problem {#the-problem}

Die Verfeinerungssprache ist bewusst entscheidbar: Arithmetik, Boolesche Werte,
Vergleiche. Deshalb braucht `self.len() > 0` keine zusätzlichen Annotationen.

Realistische Invarianten erfordern Domänenprädikate. Ist ein Zeuge vollständig?
Ist ein Baum balanciert? Erfüllt eine Konfiguration ihre Schichtbedingungen?
Diese gehören Ihnen; die Verifikations-Engine kennt sie nicht, solange sie ihr
nicht mitgeteilt werden.

Entscheidend ist, *wie* sie mitgeteilt werden. Ein unreflektiertes `p(w)` erreicht
die Verifikations-Engine als opake Anwendung ohne definierendes Axiom: Ziele, die
es erwähnen, sind weder wahr noch falsch, sondern unbeschränkt — was sich als
unbewiesenes Ziel zeigt, selbst wenn die Tatsache wörtlich als Hypothese vorliegt.

## Was reflektiert wird {#what-gets-reflected}

Reflexion geschieht automatisch — es muss kein Attribut geschrieben werden. Jede
Funktion im Modul wird dem Reflektor angeboten und erhält genau dann ein
definierendes Axiom, wenn sie folgende Bedingungen erfüllt:

- **Kontextfrei** — deklariert keine Kontexte (`using [...]` macht eine Funktion
  ungeeignet; ihr Ergebnis könnte von injiziertem Zustand abhängen).
- **Parametrisiert mit einem Rumpf** — nullstellige Funktionen sind Konstanten
  statt entfalteter Definitionen, und Deklarationen ohne Rumpf haben nichts zu
  entfalten.
- **Zu einem einzelnen Ausdruck faltbar** — der Rumpf ist ein einzelner Ausdruck
  oder ein Block, der in einem Endausdruck endet und dessen Anweisungen aus
  `let`-Bindungen, einfachen `=`-Neuzuweisungen an lokal eingeführte Variablen,
  Early-Return-Guards (`if c { return e; }`) sowie `while`-Schleifen mit
  konstanter Durchlaufzahl bestehen (entrollt innerhalb der Faltungsbudgets von
  256 Anweisungen und der Knotenanzahl `VERUM_FOLD_TERM_BUDGET`, standardmäßig
  200.000 Knoten).
- **Ausdrückbar** — der gefaltete Rumpf lässt sich in das unten stehende
  SMT-LIB-Fragment übersetzen.

Wenn eine als `pure` deklarierte Funktion (die nicht `async`, kein Generator,
nicht `extern` und nicht `throws` ist) einen Rumpf besitzt, der nicht gefaltet
oder übersetzt werden kann — zum Beispiel eine Schleife mit dynamischer Schranke
oder ein nicht unterstützter Operator —, gibt die Reflexion eine **opake
Deklaration** `(declare-fun f (S…) R)` ohne definierendes Axiom aus. Das erhält
die Kongruenz (`f(x) == f(x)`) und hält Ziele, die `f` nennen, wohlgeformt, ohne
ein inkorrektes Axiom zu riskieren. Nicht-`pure`, nullstellige, rumpflose oder
kontextbehaftete Funktionen werden vollständig abgelehnt. Es wird niemals ein
falsches Axiom ausgegeben — der Übersetzer lehnt ab oder bleibt opak, statt zu
approximieren.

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
| `& \| ^` auf Ganzzahlen | 64-Bit-vorzeichenbehafteter `int2bv` / `bv2nat`-Roundtrip |
| `== != < <= > >=` | `= (not (= …)) < <= > >=` |
| `&& \|\| ! =>` | `and or not =>` |
| `if c { t } else { e }` | `(ite c t e)` |
| `f(a, b)` | `(f a b)` |
| `match k { K.A => …, K.B => … }` über nullstellige Varianten | von rechts nach links aufgebaute `ite`-Kette, bewacht durch `(= k path_K.A)` |
| `match r { K.A(x) => … }` mit Payload-Bindung | bewacht durch `(Verum!is!K!A r)`, wobei `x` an `(Verum!payload!K!A!0 r)` gebunden wird |
| `let x = e; …` und einfache lokale Neuzuweisung `x = e;` | in das Folgende eingesetzt |
| `if c { return t; } rest` | `(ite c t rest)` |
| `while`-Schleife mit konstanter Durchlaufzahl | entrollt durch Konstantenfaltung der Bedingung gegen die aktuellen Bindungen |
| `w.field` | `(Verum!proj!W!field w)` |
| `a.0` (Positionszugriff auf Tupel oder Newtype) | `(Verum!tuple!Verum!<T>!0 a)` |
| `xs[i]` (Indizierung) | `(Verum!index!<Sort> xs i)` |
| `p.method(args)`, einschließlich Ketten | `(Verum!method!P!method p args…)` |
| `e as T` (erweiternder Cast) | übersetzt `e` direkt |

Ein Konstruktor mit Payload ist keine Konstante, sodass sein Zweig nicht auf
Gleichheit mit einer solchen prüfen kann. Er erhält eine **Diskriminante** — ein
Prädikat auf dem Scrutinee — und jede Payload-Position erhält eine **Projektion**,
zusammen mit drei Fakten: Irgendein Konstruktor gilt, keine zwei gelten zusammen,
und die Diskriminante eines nullstelligen Konstruktors ist genau die Gleichheit
mit seiner Konstante. Letzteres sorgt dafür, dass ein `match`, das beide
Zweigarten mischt, mit sich selbst konsistent bleibt.

Die Zeilen für Records, Positionszugriffe, Indizierungen und Methoden ermöglichen
es überhaupt erst, ein Prädikat über einen **Record-Zeugen**, ein **Newtype**
oder einen **Protokoll-Empfänger** zu reflektieren. Sie werden zu
uninterpretierten Projektionssymbolen über der Sorte des Empfängers abgesenkt:
Die Verifikations-Engine erfährt nichts über den *Wert* des Feldes, sondern nur,
dass ein Empfänger immer auf genau einen Wert projiziert — und genau das brauchen
ein Feldkonjunktionskörper und eine Hypothese über denselben Empfänger, um
zusammenzufinden.

Alles außerhalb dieses Fragments — `while`-Schleifen mit nicht-konstanter
Durchlaufzahl, zusammengesetzte Zuweisungen (`+=`), Schreibzugriffe auf Felder
oder Indizes, destrukturierende `let`-Muster, bewachte `match`-Zweige, ein `if`,
dessen Block mehr tut als einen Wert zurückzugeben, oder ein Rumpf, der die
Faltungsbudgets überschreitet — fällt auf eine opake Deklaration zurück (bei
`pure`-Funktionen) oder lehnt die Reflexion ab, statt falsch zu übersetzen.
Starten Sie mit `VERUM_LOG=debug`, um zu sehen, an welchem Gate eine Funktion
gelandet ist:

```text
reflection declared `dynamic_sum` OPAQUE: body has a statement that is neither a `let`, an assignment to a local, nor an early-return guard — signature only, no body axiom
```

Die Zeilen für `let`, lokale Neuzuweisung und Guards sind Substitutionen in einen
Rumpf, dem die Verifikations-Engine danach vertraut; ihre REIHENFOLGE ist daher
Teil des Vertrags: Ein Guard wird mit den zuvor geschriebenen Bindungen gefaltet
und mit keiner der nachfolgenden, weil eine Bindung nach einem Guard nur erreicht
wird, wenn der Guard nicht gegriffen hat — was genau dem `else`-Zweig entspricht,
zu dem dieser Guard wird.

## Sorten {#sorts}

Eine reflektierte Signatur muss dieselben Sorten benennen wie die Zielseite, sonst
geben beide widersprüchliche Symbole aus und die Verifikations-Engine behandelt
sie als zusammenhanglos. Beide Übersetzer antworten daher aus einer einzigen
Autorität:

| Verum-Typ | Sorte |
|---|---|
| `Int` und die Ganzzahlfamilie | `Int` |
| `Float`-Familie | `Real` |
| `Bool` | `Bool` |
| `Text` | `String` |
| `&T`, `&checked T`, `&unsafe T` | die Sorte von `T` — alle drei Referenzstufen tragen die Fakten ihres Referenten |
| verfeinerte Typen `T{ ... }` | die Sorte von `T` |
| ein Record, eine Variante, ein Newtype oder eine generische Instanziierung (`Witness`, `Hash<32>`, `List<T>`) | `Verum!<Name>`, uninterpretiert |
| eine Variantenkonstante `K.A` | `Verum!K` — dieselbe Sorte, die ihre Parameter tragen |
| der eigene bare Typparameter `T` der Funktion in `fn f<T>(x: T)` | `Int` |
| jeder andere unbenannte strukturelle Typ | `Verum!<Tag>` — gemeinsames Form-Tag mit dem Zielübersetzer |

Ein vom Programm deklarierter Typ ist **unter seinem eigenen Namen** opak, niemals
ein Skalar. Diese Unterscheidung ist tragend: `Int` für einen Record einzusetzen,
macht eine Projektion zu Arithmetik ohne Bedeutung, und eine Entlade-Engine kann
dann unzusammenhängende Dinge darüber „beweisen“. Generische Instanziierungen
wie `Hash<32>` oder `List<Authority>` teilen die opake Sorte ihres
Basiskonstruktors (`Verum!Hash`, `Verum!List`), sodass Feld- und
Methodenprojektionen über Instanziierungen hinweg aufgelöst werden.

Der eigene bare Typparameter einer Funktion (`T` in `fn ident<T>(x: T) -> T`) ist
die andere Hälfte: Er steht für den Typ des Aufrufers statt für einen im Modul
deklarierten nominalen Typ, sodass sowohl die reflektierte Signatur als auch die
Zielseite ihn auf `Int` abbilden und beide an jeder Aufrufstelle übereinstimmen.

Typen, die ein Modul über `mount` einbindet, zählen als deklariert: Die Formen
stammen aus jedem Modul, das die Prüfung geladen hat, nicht nur aus der gerade
verifizierten Datei.

## Was aus einer reflektierten Funktion wird {#what-a-reflected-function-becomes}

Zwei Zeilen pro Funktion, plus die Deklarationen, die ihr Rumpf benötigt:

```smt2
; Deklarationen, von denen der Rumpf abhängt
(declare-sort Verum!Witness 0)
(declare-fun Verum!proj!Witness!pnt_asymptotic (Verum!Witness) Bool)

; die Funktion selbst
(declare-fun pnt_predicate (Verum!Witness) Bool)
(assert (forall ((w Verum!Witness))
  (= (pnt_predicate w) (Verum!proj!Witness!pnt_asymptotic w))))
```

Sortendeklarationen werden vor den Funktionen ausgegeben, die sie verwenden, und
identische Deklarationen aus mehreren Funktionen werden einmalig ausgegeben. Eine
opake `pure`-Funktion gibt nur ihre `(declare-fun …)`-Zeile sowie alle
erforderlichen `(declare-sort …)`-Zeilen aus, ohne `(assert (forall …))`-Axiom.

## Das Abschluss-Gate {#the-closure-gate}

Ein Rumpf, der ein Symbol nennt, das der Block nie deklariert, lässt die
Verifikations-Engine den **gesamten** Block zurückweisen — jede Reflexion im
Modul, nicht nur die fehlerhafte. Die Registry schließt sich daher unter ihrem
Aufrufgraphen ab: Ein Eintrag, dessen Rumpf etwas referenziert, das weder
deklariert noch reflektiert ist, wird verworfen, und dies iteriert bis zu einem
Fixpunkt, weil das Verwerfen eines Eintrags dessen Aufrufer öffnen kann.

Jedes Verwerfen wird gemeldet, niemals stillschweigend vollzogen:

```text
warning: refinement reflection: skipping `chain_predicate` — its body
references `helper`, which is neither a parameter nor another reflected
function; reflecting it would invalidate the module's entire SMT block.
Other reflections are unaffected.
```

Diese Warnung als „das Aggregat ist nicht reflektierbar“ zu lesen, ist die falsche
Schlussfolgerung — sie nennt das *Blatt*, das gescheitert ist. Machen Sie das
Blatt reflektierbar (oder markieren Sie es als `pure`, sodass es eine opake
Deklaration erhält), und das Aggregat folgt.

## Sehen, was geschehen ist {#seeing-what-happened}

Wenn sich ein Ziel nicht schließen lässt, erklärt der Beweiser sich selbst:

```bash
$ VERUM_TRACE_PROOFS=1 verum verify src/witness.vr
[proof-trace] apply_with lemma=`grounding` args=["w"] goal=`pnt_predicate(w)`
[proof-trace] instantiate_lemma `grounding` args=["w"] targets=["w"]: premises=0 conclusion=`pnt_predicate(w)`
[proof-trace] apply_with unified; emitting 0 premise subgoal(s)
[proof-trace] tactic Apply { … } on `pnt_predicate(w)` -> OK, 0 subgoal(s)
```

Der Trace nennt die Taktik, das Ziel vor ihr, wie ein Lemma instanziiert wurde
und — wenn die Unifikation fehlschlägt — beide Seiten des Fehlschlags. Siehe
**[Beweisaufrichtigkeit](/de/docs/verification/proof-honesty)** für die umfassendere
Disziplin, zu der dies gehört.

## Reflexionsgrenze {#current-boundary}

Reflexion ist **nicht-rekursiv**: Eine Funktion, deren Rumpf sich selbst aufruft,
wird nicht entfaltet, und es gibt keine durch `decreases` geprüfte rekursive
Kodierung. Strukturelle Prädikate über rekursiven Daten (Baumbalance,
Sortiertheit einer Cons-Liste) werden daher als Protokollmethoden oder
Record-Felder formuliert und über ihre Projektionen statt durch Entfaltung
untersucht.

Schleifen mit nicht-konstanter Durchlaufzahl, bewachte `match`-Zweige,
zusammengesetzte Zuweisungen, Schreibzugriffe auf Felder oder Indizes sowie
verengende Ganzzahl-Casts liegen ebenfalls außerhalb des entfalteten Fragments.
Wo ein Prädikat diese benötigt, lassen Sie die Funktion unreflektiert (oder opak
unter `pure`) und formulieren Sie die von ihr garantierten Fakten als explizite
`requires`- / `ensures`-Verträge an der Funktion oder dem Theorem, das sie
verwendet.

## Verwandtes {#related}

- **[Graduelle Verifikation](/de/docs/verification/gradual-verification)** —
  die dreizehn Strategien und wo die SMT-Schicht auf der Leiter steht.
- **[SMT-Routing](/de/docs/verification/smt-routing)** — wie das
  Verifikations-Routing eine Verpflichtung verteilt und warum.
- **[Beweisaufrichtigkeit](/de/docs/verification/proof-honesty)** — was ein Urteil
  beanspruchen darf und wie es angeben muss, woher es stammt.
