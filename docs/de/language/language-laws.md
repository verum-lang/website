---
sidebar_position: 34
title: Sprachgesetze
description: "Wohlgeformtheitsregeln, die ganze Fehlerklassen unausdrückbar machen – Sichtbarkeitshorizont von Konstruktoren und Klarheit bei boolescher Gleichheit."
locale: "de"
canonicalId: "language/language-laws"
canonicalSha256: "5d32b3ddcc851c82"
slug: "/de/docs/language/language-laws"
---

# Sprachgesetze {#language-laws}

Verums Designphilosophie besagt, dass die wertvollsten Garantien jene
sind, deren Verletzung die Sprache **unausdrückbar** macht – nicht von
einem Linter abgefangen, nicht vom Compiler repariert, sondern schlicht
nicht Teil der Sprache. Diese Seite dokumentiert die *Sprachgesetze*:
Wohlgeformtheitsregeln, die auf der Grammatik aufsetzen. Präzedenz und
Parsing werden von keinem Gesetz verändert – ein Gesetz weist lediglich
Programme zurück, deren Bedeutung stillschweigend überraschend wäre.

Gesetze werden in drei Stufen eingeführt: **warn** (der Standard –
Verstöße kompilieren mit einer Diagnose), **strict**
(`VERUM_LANGUAGE_LAWS=strict` – Verstöße sind Fehler) und schließlich
standardmäßig strikt mit einer dokumentierten Legacy-Ausstiegsklausel.
`VERUM_LANGUAGE_LAWS=legacy` schaltet sie vollständig stumm.

:::caution{title="Der Modus wird ausschließlich über eine Umgebungsvariable gesteuert"}
Es gibt kein `--language-laws`-Flag. `verum check --language-laws=strict`
beendet sich mit `error: unexpected argument '--language-laws' found`; die
Variable wird einmal pro Prozess eingelesen, setzen Sie sie also beim
Befehl:

```bash
VERUM_LANGUAGE_LAWS=strict verum check my_file.vr
```
:::

**Warn bedeutet, dass das Programm noch kompiliert und die fragwürdige
Auflösung weiterhin stattfindet.** Genau das ist der Zweck dieser Stufe,
und es lohnt sich, das vor dem Lesen der Gesetze unten zu sehen. Diese
Datei deklariert nichts und erwähnt einen Konstruktor, der zu einem
Stdlib-Typ gehört, den sie niemals einbindet (`mount`):

```verum
fn main() {
    let x = AdjointReversible;
    print("built");
}
```

```
$ verum check probe.vr
warning<E430>: bare constructor 'AdjointReversible' resolves outside
               this file's mount horizon to 'Reversibility'

$ VERUM_LANGUAGE_LAWS=strict verum check probe.vr
error<E100>: unbound variable: AdjointReversible
error: compilation failed with 1 error
```

Beachten Sie, was der strikte Modus tut und was nicht: Er zieht die
Auflösung außerhalb des Horizonts zurück, sodass der Name an nichts mehr
gebunden ist und die Zurückweisung als gewöhnliche **ungebundene
Variable** erscheint. Sie erscheint nicht als `E430` und enthält keinen
der „Qualifizieren oder mounten“-Hinweise des Gesetzes. Schauen Sie in
den Warnungstext, wenn Sie wissen müssen, *warum* ein Name im strikten
Modus ungebunden geworden ist.

## Gesetz 1 – Sichtbarkeitshorizont von Konstruktoren {#law-1-constructor-visibility-horizon}

Ein nackter (unqualifizierter) Variantenkonstruktor ist nur dann zulässig,
wenn sein besitzender Summentyp im *Mount-Horizont* der Datei liegt:

* der Typ wird **in derselben Datei deklariert**, oder
* der Typ wird **durch ein explizites `mount` der Datei benannt**
  (direkt oder über eine geschweifte Liste – das Einbinden eines
  Variantennamens bringt seinen besitzenden Typ in den Horizont), oder
* der Typ ist einer der drei **Prelude-Träger**: `Maybe`, `Result`,
  `Ordering` – deren Konstruktoren (`Some`, `None`, `Ok`, `Err`, `Less`,
  `Equal`, `Greater`) überall unqualifiziert zulässig sind.

Außerhalb des Horizonts schreiben Sie den Konstruktor qualifiziert:
`Type.Variant`. Glob-Mounts (`mount m.*`) importieren Typen und
Funktionen, erweitern aber **nicht** den Horizont unqualifizierter
Konstruktoren.

```verum
mount core.database.sqlite.native.hooks_api.op.{UpdateOp, UoInsert};

fn ok() -> UpdateOp {
    UoInsert                    // im Horizont: explizit eingebunden
}

fn also_ok() -> core.database.sqlite.native.hooks_api.op.UpdateOp {
    UpdateOp.UoInsert           // qualifiziert: immer zulässig
}

fn flagged() -> SomeOtherEnum {
    StrayCase                   // E430: nackter Konstruktor außerhalb des
                                // Mount-Horizonts seines Typs — schreiben
                                // Sie `SomeOtherEnum.StrayCase` oder
                                // binden Sie ihn per `mount` ein. Auf der
                                // Standardstufe eine WARNUNG: diese Funktion
                                // kompiliert, und `StrayCase` bindet an
                                // das, was die Eigentümerauflösung gewählt
                                // hat. Ein Fehler nur unter
                                // `VERUM_LANGUAGE_LAWS=strict`.
}
```

### Warum {#why}

Zwei verschiedene Bibliotheksmodule können legitimerweise dieselben
Variantenschreibweisen wiederverwenden (`UoInsert` als Update-Hook-Op
*und* als Audit-Ereignis; ein Dutzend Typen, die eine Variante `IoError`
nennen). Ohne Horizontregel erfordert das Auflösen eines nackten
Konstruktors globale Heuristiken zur Entscheidungsfindung – und jede
Heuristik wählt manchmal *stillschweigend* den falschen Eigentümer und
konstruiert einen Wert des falschen Typs oder mit dem falschen Tag. Der
Horizont macht den Eigentümer zu einer **lokalen, deterministischen
Tatsache der Datei**: Entweder deklariert genau ein eingebundener Typ
den Namen, oder das Programm sagt es explizit.

Diagnosen: `E430` (außerhalb des Horizonts, mit einer Liste möglicher
Eigentümer als Vorschlag) und `E431` (zwei Horizonttypen deklarieren
denselben Konstruktor – zur Eindeutigkeit qualifizieren).

:::warning{title="`E431` existiert noch nicht"}
`E431` steht in keinem Registry-Eintrag und an keiner Ausgabe-Stelle,
während `E430` und `E432` – an derselben Stelle in dieser Registry
genannt – beide vorhanden sind.

Die beschriebene Situation wird überhaupt nicht diagnostiziert und löst
sich stillschweigend nach Quellreihenfolge auf:

```verum
public type A is Pending | Done;
public type B is Pending | Failed;

let x = Pending;      // kompiliert sauber; bindet an B, den LETZTEN Deklarierer
```

Dieses `x` an eine Funktion zu übergeben, die `A` erwartet, wird
abgelehnt; `B` wird akzeptiert. Tauschen Sie die beiden Deklarationen,
und das Ergebnis tauscht mit.

Bis die Diagnose eintrifft, qualifizieren Sie den Konstruktor – `A.Pending`
–, sobald mehr als ein Typ im Horizont den Namen deklariert. Die auf
dieser Seite genannte Regel ist die beabsichtigte; der Compiler erzwingt
sie noch nicht.
:::

## Gesetz 2 – Klarheit bei boolescher Gleichheit {#law-2-boolean-equality-clarity}

Innerhalb einer nackten `&&`- / `||`-Kette muss ein `==` oder `!=`,
dessen **beide Operanden `Bool` sind**, geklammert werden, wenn sein
benachbarter Konjunkt ebenfalls ein boolesches Atom ist:

```verum
fn law(a: Bool) -> Bool
    ensures (a && a) == a       // explizit: in Ordnung
{
    a
}

fn vacuous(a: Bool) -> Bool
    ensures a && a == a         // E432: parst als `a && (a == a)`,
                                // was einfach `a` ist — mit Bool-Operanden
                                // bestehen BEIDE Lesarten die Typprüfung,
                                // sodass das Fehl-Parsing still bleibt
{
    a
}
```

Gewöhnliche Vergleiche bleiben unberührt – `x == a || x == b` und
`n >= 0 && flag == true` bleiben genau so, wie sie sind.

### Warum {#why-1}

`==` bindet in Verum stärker als `&&`, wie in den meisten Sprachen, und
das ändert sich nicht – eine Präzedenzänderung würde bestehende
Programme stillschweigend neu parsen, das einzige Migrationsrisiko, das
schlimmer ist als jeder Fehler. Das Problem ist enger gefasst: Wenn die
Operanden boolesch sind, bestehen *beide* Lesarten die Typprüfung, sodass
Ihnen nichts sagt, dass das Programm etwas anderes bedeutet als das, was
dasteht. In `requires`/`ensures`-Klauseln ist dies der denkbar
schlimmste Fehlermodus – ein falsch formuliertes boolesches Gesetz kann
zur Tautologie werden und *leer (vakuos) bewiesen* werden. Das Gesetz
verwandelt diese stille Abweichung in `E432`, das das tatsächliche
Parsing neben beiden geklammerten Lesarten ausgibt.

## Gesetz 3 – Unwiderlegbare Bindung {#law-3-irrefutable-binding}

Drei Positionen binden genau einmal an genau einen Wert, sodass ein
Muster an jeder dieser Stellen jedes Mal passen muss: ein
**Funktionsparameter** (abgeglichen gegen das, was der Aufrufer
übergibt), ein einfaches **`let`** und die **`let`-Klausel einer
Comprehension** (einmal pro Zeile gebunden).

```verum
let n = 5;
let 7 = n;                       // E429: ein Literal passt auf einen Wert von vielen
let 1..=9 = n;                   // E429: ein Bereich, derselbe Einwand
let 1 | 2 = n;                   // E429: eine Alternative kann fehlschlagen

set{ y for x in xs let 7 = x }   // E429: die Klausel bindet einmal pro Zeile
```

Der widerlegbare Fall hat seine eigene Produktion – `let … else { … }` –
und eine Comprehension filtert mit einer `if`-Klausel, *bevor* sie
bindet:

```verum
let Maybe.Some(x) = v else { return; };

set{ pair.1
     for email in addresses
     if email.split_once(&"@") is Maybe.Some(_)
     let pair = email.split_once(&"@").unwrap() }
```

### Warum {#why-2}

Ein Muster, das nicht passt, bindet nichts, und nichts weist darauf hin.
Der Parameterfall wurde zuerst gemessen: `fn handle(Event.Keypress(code):
Event)`, aufgerufen mit `Event.Click(999)`, gab ein rohes Varianten-Handle
aus einer Funktion zurück, die als Rückgabetyp `Int` deklarierte – keine
Panic, nicht die Nutzlast, sondern ein falscher Wert des falschen Typs.
Der Comprehension-Fall ist schlimmer, weil seine Absenkung eine
unbedingte Bindung ohne Match-Test ist: Die Bindung hält einen
ungeprüften Nutzlast-Slot und der erste Feldlesezugriff darauf
dereferenziert `null`.

Anders als Gesetz 1 und 2 ist dieses nicht gestuft – `E429` ist an
allen drei Positionen ein Fehler ohne Warnmodus, da es keine Lesart
gibt, unter der das Programm funktionieren sollte.

:::caution{title="Die Varianten-Hälfte wird noch nicht erzwungen"}
`let Maybe.Some(x) = v;` ohne `else` wird weiterhin akzeptiert und bindet
weiterhin eine ungeprüfte Nutzlast. Die Entscheidung über die
Widerlegbarkeit einer Variante benötigt den aufgelösten Typ – `let
UserId(n) = id;` auf einem einvariantigen Newtype passt immer und muss
zulässig bleiben –, während die Prüfung, die `E429` auslöst, die Syntax
des Musters liest. Im Quellbaum gibt es überhaupt kein qualifiziertes
`let Type.Variant(…)` ohne `else`, und die fünf Stellen, die eine
destrukturieren, verwenden bereits `let … else`. Die Zählung ist eine
Zeile lang, und die Zahl, die sie ausgibt, ist die entscheidende:

```bash
grep -rnE '^\s*let\s+[A-Z][A-Za-z0-9_]*\.[A-Z][A-Za-z0-9_]*\(' \
     --include='*.vr' core vcs core-tests tests \
  | tee /dev/stderr | grep -vc else
```

Fünf Zeilen auf `stderr` und `0` – keine davon ohne `else`. Schreiben
Sie es immer so, sobald der Typ mehr als eine Variante hat.
:::

## Zusammenspiel mit der Verifikation {#interaction-with-verification}

Gesetz 1 und 2 existieren in erster Linie für die Beweisoberfläche. Ein
leeres (vakuoses) `ensures` ist schlimmer als ein fehlschlagendes; ein
an den falschen Eigentümer gebundener Konstruktor stellt eine
Verpflichtung über den falschen Typ auf. Unter `@verify(thorough)` und
dem deterministischen Profil ist der strikte Modus dieser Gesetze
impliziert. Gesetz 3 benötigt keine Abstufung – eine Bindung, die nicht
stattgefunden hat, kann keine Beweisverpflichtung über ihren eigenen
Wert tragen.
