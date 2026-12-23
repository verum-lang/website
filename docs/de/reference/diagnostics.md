---
title: Diagnosecodes
description: Die Diagnosecodes, denen Sie am ehesten begegnen werden, was sie bedeuten und was sie normalerweise auslöst.
locale: "de"
canonicalId: "reference/diagnostics"
canonicalSha256: "824d8c73cf220b0c"
slug: "/de/docs/reference/diagnostics"
---

# Diagnosecodes {#diagnostic-codes}

Jede Compiler-Diagnose trägt einen stabilen Code:

```
error<E400>: Type mismatch: expected 'Int', found 'List<Int>'
  --> src/main.vr:5:18
   │
 5 │     let y: Int = xs;
   │                  ^^
```

Diese Seite behandelt die Codes, denen Sie am ehesten begegnen werden,
nicht alle — das eigene Verzeichnis des Compilers enthält erheblich mehr,
und `verum explain <code>` gibt die Beschreibung für jeden Code aus, ob
hier aufgeführt oder nicht.

Codes sind nach Kategorien gruppiert, und der Zahlenbereich verrät Ihnen,
welche Phase das Programm zurückgewiesen hat. Das genügt oft, um zu wissen,
wo man suchen muss: Ein `E1xx` bedeutet, dass der Compiler einen Namen nicht
finden konnte, also liegt das Problem bei einem `mount` oder der Schreibweise;
ein `E4xx` bedeutet, dass er alles gefunden hat, die Typen jedoch nicht
übereinstimmen.

| Bereich | Kategorie | Phase |
|-------|----------|-------|
| `E0xx` | Parse | Lexing und Parsing |
| `E1xx` | Namensauflösung | Binden von Namen an Deklarationen |
| `E2xx` | Modul | `mount`-Auflösung und Sichtbarkeit |
| `E3xx` | Speicher | CBGR: Moves, Ausleihen (Borrows), Lebensdauern |
| `E4xx` | Typ | Inferenz, Unifikation, Protokolle |
| `E5xx` | Verifikation | Verträge, Verfeinerungen, SMT |
| `E6xx` | Kontext | Das `using [...]`-Abhängigkeitssystem |
| `E7xx` | Async | Futures, Tasks, Abbruch |
| `E8xx` | FFI | Fremdgrenze und ABI |
| `E9xx` | Intern | Compiler-Fehler — bitte melden |

## Vierstellige Codes folgen einem anderen Schema {#four-digit-codes-are-a-different-scheme}

Ein Code mit VIER Ziffern nach dem `E` folgt nicht der obigen Tabelle, und
ihn so zu lesen, als täte er es, schickt Sie in die falsche Phase: `E0101`
ist ein **Speicher**-Fehler, kein Parse-Fehler.

    error<E0101>: use-after-free detected          ← Speicher, nicht E0xx Parse
    error<E0900>: denied lint: unstable intrinsic  ← Lint, eine Kategorie, für die die
                                                     dreistellige Tabelle überhaupt keinen
                                                     Bereich hat

| Bereich | Kategorie | Codes | Beispiel |
|-------|----------|-------|---------|
| `E00xx` | Parse / Intern | 11 | `E0001` Funktionsrumpf oder Semikolon erwartet |
| `E01xx` | Speicher | 3 | `E0101` Use-after-Free erkannt |
| `E02xx` | Typ | 5 | `E0203` Fehlertyp des `?`-Operanden lässt sich nicht konvertieren |
| `E03xx` | Typ / Kontext / Verifikation | 19 | `E0307` erweiterte Protokollbedingung nicht erfüllt |
| `E04xx` | Modul / Name / Parse / Typ | 9 | `E0401` Stdlib-Bootstrap konnte eine Moduloberfläche nicht auflösen |
| `E05xx` | Lint / Verifikation | 2 | `E0500` untersagter Lint (allgemein) |
| `E06xx` | Typ | 2 | `E0601` nicht-erschöpfende Muster |
| `E07xx` | Kontext / Intern | 3 | `E0700` VBC-Codegen erhielt die falsche Eingabeform |
| `E08xx` | Kontext / Intern | 4 | `E0800` VBC-Monomorphisierung erhielt die falsche Eingabeform |
| `E09xx` | Lint | 7 | `E0900` untersagter Lint: instabiles Intrinsic |
| `E10xx` | Lint | 6 | `E1000` untersagter Lint: ungenutzte Stage |

## Die Parse-Familie ist hexadezimal {#the-parse-family-is-hexadecimal}

Achtundvierzig Codes tragen einen BUCHSTABEN, wo Sie eine Ziffer erwarten —
`E0A0` bis `E0E2`. Das sind keine Tippfehler. Die Parse-Familie ist
HEXADEZIMAL nummeriert und war es schon immer: `E010` ist Parse-Fehler 16,
nicht 10, und `E0E2` ist Parse-Fehler 226. Unterhalb von `E0A0` wird jeder
Code nur mit Ziffern geschrieben, sodass nichts auf der Seite die Basis
verrät — weshalb sich die Familie bis genau dahin dezimal liest, bis sie
es plötzlich nicht mehr tut.

Jeder der 48 ist ein Parse-Fehler, sodass die `E0xx`-Zeile der ersten Tabelle
weiterhin der richtige Ort zum Nachschlagen ist.

    error<E0E2>: Parse error: 'assert!' is Rust macro syntax, not valid in Verum
      help: did you mean `assert(...) (without !)`?

| Bereich | Anzahl | Erster | Letzter |
|-------|-------|-------|------|
| `E0Axx` | 13 | `E0A0` throw ohne Ausdruck | `E0AC` ungültiges yield |
| `E0Bxx` | 16 | `E0B0` generische Typargumente mit ungeschlossener spitzer Klammer | `E0BF` ungültiger unärer Operator |
| `E0Cxx` | 10 | `E0C0` Tagged Literal ohne Zeichenkette | `E0C9` ungültiges let-Muster |
| `E0Dxx` | 6 | `E0D0` nachgestelltes Trennzeichen | `E0D5` leere Shape-Parameter |
| `E0Exx` | 3 | `E0E0` Rust-Schlüsselwort verwendet | `E0E2` Rust-Makrosyntax |

Der Bereich `E0Exx` ist der Bereich für Rust-Migrationen und genau drei
Codes breit — ein Rust-Schlüsselwort (`E0E0`), ein Rust-Typname (`E0E1`),
ein `name!(...)`-Makroaufruf (`E0E2`). Es sind die einzigen drei Codes im
gesamten Verzeichnis, deren Beschreibung Rust überhaupt erwähnt.

Das Verzeichnis enthält insgesamt 361 Codes — 202 dreistellige, 111
vierstellige, 48 hexadezimale. Die folgenden Abschnitte behandeln die
dreistelligen Familien, auf die gewöhnliche Programme treffen; für jeden
Code in einem der drei Schemata gibt `verum explain <code>` seinen Eintrag
aus, und für `E0E2` die gesamte Rust-zu-Verum-Zuordnungstabelle.

## Parse — `E0xx` {#parse-e0xx}

| Code | Bedeutung | Ausgelöst? |
|------|---------|----------|
| `E001` | nicht abgeschlossenes Zeichenliteral | ja |
| `E002` | ungültige Escape-Sequenz | ja |
| `E003` | ungültiges Zahlenliteral | ja |
| `E004` | leeres Zeichenliteral | ja |
| `E005` | ungültige Interpolationssyntax | ja |
| `E006` | unbekanntes Token/Zeichen | ja |
| `E007` | ungültiges Gleitkommaliteral | **nein** |

`E007` ist ein Verzeichniseintrag ohne Auslösestelle: Ein fehlerhaftes
Gleitkommaliteral wird durch den Code für Ganzzahlliterale oder durch `E001`
auf dem darauffolgenden Token gemeldet. Hier aufgeführt, weil der Code
existiert und ein Leser, der danach sucht, dies erfahren sollte, statt sich
zu fragen, warum er niemals erscheint.

Ein Parse-Fehler, der eine gesonderte Erwähnung verdient, weil er sich beim
ersten Mal seltsam liest: Setzt man ein Record-Literal direkt als Prüfling
(Scrutinee) in ein `match`, hält der Parser das `{` des Literals für den
Match-Rumpf.

```verum
match Shape.Rect { w: 3, h: 4 } { ... }   // E087 / E018
let s = Shape.Rect { w: 3, h: 4 };        // zuerst binden
match s { ... }
```

## Namensauflösung — `E1xx` {#name-resolution-e1xx}

| Code | Bedeutung | Ausgelöst? |
|------|---------|----------|
| `E100` | undefinierte Variable | ja |
| `E101` | Typ nicht gefunden — im Gültigkeitsbereich gibt es keine Deklaration dieses Namens | ja |
| `E102` | falsche Anzahl von Argumenten für eine Funktion oder Methode | ja |
| `E103` | Feld auf Typ nicht gefunden | ja |
| `E104` | doppelte Definition | **nein** |
| `E105` | mehrdeutiger Name — er könnte sich auf mehrere Protokolle beziehen oder aus mehr als einem Modul importiert worden sein | ja |
| `E106` | unaufgelöster Typ-Platzhalter | ja |

`E104` hat keine Auslösestelle — eine Neudeklaration wird durch die Typcodes
gemeldet. `E106` fehlte in dieser Tabelle und wird tatsächlich ausgelöst:
Man erhält ihn, wenn ein Typ *referenziert, aber nie definiert* wurde, im
Unterschied zu `E101` (undefinierter Typ an einer Verwendungsstelle).

`E102` deckt auch den Aufruf einer Funktion mit zu wenigen Argumenten ab —
die Meldung nennt die Stelligkeit:

```
error<E102>: Function requires at least 5 arguments, got 4 (calling `verify_pss_prehashed`)
```

`E103` sollte man genau lesen, wenn ein Feldname richtig *aussieht*. Er
bedeutet, dass der Typ kein solches Feld besitzt — meist eine Umbenennung,
der die Aufrufstelle nicht gefolgt ist (`pre_release` vs. `prerelease`,
`peer_addr` vs. `peer`).

## Modul — `E2xx` {#module-e2xx}

| Code | Bedeutung | Ausgelöst? |
|------|---------|----------|
| `E200` | Import nicht gefunden | **nein** — siehe unten |
| `E201` | zirkulärer Import | ja |
| `E202` | Sichtbarkeitsfehler — das benannte Element ist von diesem Modul aus nicht sichtbar | ja |
| `E203` | Modul nicht gefunden | **nein** — siehe unten |
| `E204` | zirkuläre Konstantenabhängigkeit | ja |

:::note{title="Fehlende Importe und Module werden unter E401 und E402 gemeldet"}
`E201` (zirkulärer Import), `E202` (Sichtbarkeitsfehler — setzt Modul- und
Feldsichtbarkeit durch) und `E204` (zirkuläre Konstantenabhängigkeit) werden
vom Typprüfer aktiv ausgelöst.

`E200` und `E203` sind Verzeichniseinträge ohne Auslösestelle. Fehlende Module
und fehlende importierte Symbole werden stattdessen über die `E4xx`-Typcodes
gemeldet:

```verum
mount core.zzz.nothing;                      // error<E402>: module `core.zzz` not found
mount core.collections.list.{NoSuchSymbol};  // error<E401>: cannot find `NoSuchSymbol` in module …
```

Wenn Sie `E402` für ein fehlendes Modul oder `E401` für ein fehlendes Symbol in
einer `mount`-Anweisung sehen, schlagen Sie in der `E4xx`-Tabelle unten nach —
diese Codes tragen neben Modulauflösungsfehlern mehrere Bedeutungen.
:::

Bei `E202` für ein [Record-Feld](/de/docs/language/types#field-visibility) verwenden
Sie die öffentliche Fabrikfunktion oder die Zugriffsmethoden des Typs. Fehlen
[Metadaten zur Sichtbarkeit](/de/docs/architecture/vbc-bytecode#archive-compatibility-and-field-visibility),
erstellen Sie den deklarierenden Cog aus dem Quellcode neu.

## Speicher — `E3xx` {#memory-e3xx}

| Code | Bedeutung |
|------|---------|
| `E310` | Ausleihkonflikt (Borrow Conflict); auch Verwendung nach Move, ein ungültiger Index und eine `&checked`-Referenz, die entkommen könnte |
| `E311` | Feld bereits ausgeliehen — kann nicht ausleihen, während ein Feld davon ausgeliehen ist |
| `E312` | Lebensdauerfehler |
| `E313` | Wert kann nicht verschoben werden, während er ausgeliehen ist |
| `E314` | Ausleihkonflikt |
| `E302` | affiner Wert in einer Schleife verwendet |
| `E303` | linearer Wert nicht genau einmal verbraucht |
| `E304` | affiner Wert mehr als einmal verwendet |
| `E305` | Verwendung eines nicht initialisierten oder teilweise initialisierten Wertes |
| `E306` | Capability-Verletzung |
| `E320` | Stack-Allokation überschreitet das sichere Limit |
| `E321` | unbeschränkte Rekursion erkannt |
| `E370` | Positivitätsverletzung in einem rekursiven Typ |

Siehe [CBGR](../language/cbgr.md) für das dreistufige Referenzmodell, das
diese Diagnosen durchsetzen.

## Typ — `E4xx` {#type-e4xx}

Vier dieser Codes tragen mehr als eine Bedeutung. Die Tabelle gibt den
eigenen Wortlaut des Verzeichnisses wieder, da die zweite Bedeutung
gewöhnlich jene ist, der Sie begegnen werden:

| Code | Bedeutung |
|------|---------|
| `E400` | Typfehlanpassung |
| `E401` | ein Name wird im benannten Modul nicht gefunden; außerdem eine ungültige Zuweisung oder Typumwandlung |
| `E402` | **Modul nicht gefunden**; außerdem `Send` nicht implementiert und gemischte `Int`/`Float`-Arithmetik |
| `E403` | unendlicher (selbstreferenzieller) Typ; außerdem `Sync` nicht implementiert und undefinierte Funktion |
| `E404` | inferierter Typ ist nicht vollständig bestimmt — annotieren Sie ihn; außerdem eine fehlende Protokoll-Implementierung sowie ein unbekanntes Feld oder eine unbekannte Methode |
| `E405` | Protokollmethode nicht implementiert |
| `E406` | Fehlschlag der Typinferenz |
| `E407` | rekursiver Typ ohne Indirektion |
| `E408` | Fehlanpassung der Stelligkeit abhängiger Wertargumente |
| `E412` | Wert ist keine Funktion |
| `E413` | Fehlanpassung eines konstanten generischen Parameters |
| `E414` | mehrdeutiger Typ: ohne weiteren Kontext nicht inferierbar |
| `E415` | Name ist kein Typ |
| `E416` | `?` außerhalb einer Funktion verwendet |
| `E417` | Zyklus zwischen Typdefinitionen |
| `E418` | existenzieller Typ verlässt seinen Gültigkeitsbereich |
| `E419` | existenzielle Schranke nicht erfüllt |
| `E420` | Kind-Fehlanpassung |
| `E421` | Fehlanpassung der Stelligkeit eines Typkonstruktors |
| `E422` | assoziierter Typ kann nicht aufgelöst werden |
| `E423` | mehrdeutiger assoziierter Typ |
| `E424` | negative Schranke verletzt |
| `E425` | Überlappung von Spezialisierungen |
| `E426` | Schranke höherer Art (Higher-Kinded Bound) nicht erfüllt |
| `E429` | ein widerlegbares (refutables) Muster an einer Stelle, die immer passen muss |

`E400` umfasst Typfehlanpassungen bei Werten, Referenzberechtigungen und Aufrufeigenschaften sowie fehlende Methoden und unaufgelöste Empfängertypen bei der Typprüfung von Methodenaufrufen.

### `E429` — das Muster muss passen {#e429-the-pattern-has-to-match}

Drei Positionen binden genau einmal an genau einen Wert, sodass ein dort
verwendetes Muster jedes Mal passen muss: ein Funktionsparameter (abgeglichen
mit dem, was der Aufrufer übergibt), ein einfaches `let` sowie die
`let`-Klausel einer Comprehension (einmal pro Zeile gebunden).

```verum
let n = 5;
let 7 = n;                       // E429: ein Literal passt nur auf einen von vielen Werten
let 1..=9 = n;                   // E429: ein Bereich, derselbe Einwand
let 1 | 2 = n;                   // E429: ein Oder-Muster, eine Alternative kann fehlschlagen

set{ y for x in xs let 7 = x }   // E429: die Klausel bindet einmal pro Zeile
```

Der widerlegbare Fall hat seine eigene Form — `let … else { … }` — und
eine Comprehension filtert mit einer `if`-Klausel, BEVOR sie bindet:

```verum
let Maybe.Some(x) = v else { return; };            // in Ordnung

set{ pair.1
     for email in addresses
     if email.split_once(&"@") is Maybe.Some(_)    // zuerst filtern
     let pair = email.split_once(&"@").unwrap() }  // dann binden
```

:::caution{title="Ein Variantenmuster wird noch nicht abgefangen"}
`let Maybe.Some(x) = v;` ohne `else` wird weiterhin akzeptiert und bindet
eine ungeprüfte Nutzlast — das Lesen eines Feldes von `x` dereferenziert
dann null. Die Entscheidung über die Widerlegbarkeit einer Variante erfordert
den aufgelösten Typ, und die Prüfung, die `E429` auslöst, arbeitet auf
der Syntax des Musters: ein einvariantiger Newtype, der namentlich
destrukturiert wird (`let UserId(n) = id;`), passt immer und muss zulässig
bleiben. Bis diese Hälfte implementiert ist, schreiben Sie `let … else`,
wann immer der Typ mehr als eine Variante hat.
:::

Ein Code mit drei Bedeutungen lässt sich nicht so nachschlagen, wie diese
Seite gedacht ist — Sie lesen die Meldung, nicht die Nummer. Diese
Überladung ist der Grund, warum `E200`/`E203` oben tot sind: Ihre Bedingungen
wurden in `E401`/`E402` zusammengeführt, während der Modul-Namensraum
stehen blieb.

Bei `E400` lesen Sie die Meldung, um festzustellen, welche Typinformationen
verfügbar sind.

**Der Compiler kann den Empfängertyp nicht inferieren.** In `item.consume()`
ist `item` der Empfänger. Prüfen Sie seine Definition auf einen früheren
Fehler. Falls ein Aufruf im Initialisierer fehlgeschlagen ist, beheben Sie
zuerst diesen Aufruf und prüfen Sie erneut. Wenn der Empfänger ein
uneingeschränkter Closure-Parameter ist, geben Sie seinen Typ an. Nennt
die Meldung einen konkreten Typ und eine fehlende Methode, überprüfen Sie
die Schreibweise der Methode und die im Gültigkeitsbereich befindlichen
Protokolle.

**Eine Typfehlanpassung** nennt den erwarteten Typ und den Typ, den der
Ausdruck geliefert hat. Zu den häufigen Fällen zählen die folgenden.

**Ein Container ist nicht sein Element.**

```verum
let mut xs: List<Int> = List.new();
let y: Int = xs;
// error<E400>: Type mismatch: expected 'Int', found 'List<Int>'
```

Indexierung liefert das Element — `let y: Int = xs[0];` — und `xs.len()`
liefert eine Anzahl. Eine Sammlung steht niemals stellvertretend für eine
Ganzzahl. Siehe [Koerzionsmarker](../language/coercion-markers.md) dafür,
welche Typen für welche stehen dürfen und warum Container ausgeschlossen sind.

**Ein Summentyp ist nicht seine Nutzlast.**

```verum
let m: Maybe<Int> = xs.first();
let z: Int = m;
// error<E400>: Type mismatch: expected 'Int', found 'None(Unit) | Some(Int)'
```

Entpacken Sie ihn bewusst — `match`, `unwrap_or`, `?` — damit der Fall
der Abwesenheit eine Antwort hat.

**Ein doppelt verpacktes `Maybe`.**

```verum
fn head(xs: &List<Int>) -> Maybe<Int> {
    Maybe.Some(xs.first())   // xs.first() ist BEREITS Maybe<Int>
}
// error<E400>: Type mismatch: expected 'Int', found 'Maybe<Int>'
```

Die Lösung besteht darin, `xs.first()` direkt zurückzugeben.

**Ein indirekter Aufruf benötigt eine aufgelöste Signatur.**

Wenn der Compiler den Typ einer gespeicherten Funktion nicht bestimmen kann,
identifiziert die Diagnose einen Parameter anhand seiner einsbasierten
Position oder verweist auf den Rückgabetyp. Prüfen Sie die Typargumente,
die beim Konstruieren oder Aufrufen der Funktion angegeben wurden. Bei einem
unaufgelösten assoziierten Typ prüfen Sie, welche Protokoll-Implementierung
ihn bereitstellt. Ein Typverschachtelungs- oder Größenlimit bedeutet, dass
der Compiler die Prüfung der Signatur nicht abschließen konnte.

**Nativer Array-Zugriff benötigt ein bekanntes Speicherlayout.**

Ein Array fester Größe kann gepackte Speicherung oder eine Listendarstellung
verwenden. Um seine Länge zu lesen oder auf ein Element zuzugreifen, muss
der native Compiler wissen, welches Layout diese Operation erreicht. Prüfen
Sie die Rückgabewerte in jedem Zweig und die Argumente, die an die in der
Diagnose genannte Funktion übergeben werden.

Bei einem Fehler innerhalb einer Funktion ist die VBC-Instruktionsnummer
eine nullbasierte Position im Bytecode der Funktion. Eine Meldung, die
stattdessen Parameterprüfung erwähnt, verweist auf das eingehende
Argumentlayout. Geben Sie beim Melden eines Fehlers den Funktionsnamen und
die vollständige Diagnose an.

**Eine Schranke für Aufrufbare ist getrennt von ihren beobachteten Eigenschaften.**

Wenn Eigenschaftsschranken für Aufrufbare nicht übereinstimmen, zeigt die
Diagnose sowohl die geforderte Schranke als auch die verfügbaren
Rumpfinformationen. Beispielsweise verspricht `bound: excludes {Async}`
synchrone Ausführung, während `bound: unrestricted` kein solches Versprechen
gibt. `observed: unknown` bedeutet, dass keine endliche Menge von
Rumpfeigenschaften festgestellt wurde; es bedeutet nicht, dass die Funktion
bekanntermaßen asynchron oder synchron ist. Eine obere Schranke wie
`bound: at most {Async}` erlaubt diese Eigenschaft, ohne zu behaupten,
dass sie beobachtet wurde. Ein bekanntes `observed: {Async}` wird mit dem
Präfix `async fn` angezeigt, und ein bekanntes `observed: Pure` besitzt
keine asynchrone Eigenschaft.

Diese eingeklammerten Annotationen sind diagnostische Belege, keine
Quelltextsyntax. Ein Callback mit unbekannten Eigenschaften kann dennoch
keine Schranke erfüllen, die `Async` ausschließt. Siehe
[Funktionen](../language/functions.md) für Annotationen Aufrufbarer.

`E407` bedeutet, dass ein Typ sich selbst ohne Indirektion enthält — ein
Wert davon bräuchte unendliche Größe. Fügen Sie `Heap<T>` ein, wodurch das
rekursive Vorkommen hinter einer Allokation liegt:

```verum
type Tree is Leaf(Int) | Node { left: Heap<Tree>, right: Heap<Tree> };

let left: Tree = Tree.Leaf(1);
let right: Tree = Tree.Leaf(2);
let t = Tree.Node { left: Heap.new(left), right: Heap.new(right) };
match t {
    Leaf(v)             => print(v),
    Node { left, right } => print(0),
}
```

Beachten Sie, dass ein rekursiver *Durchlauf* über einen solchen Baum
verlangt, dass der `Heap` geöffnet wird, bevor das Kind weitergegeben
wird — die Übergabe von `left`, wo ein `&Tree` erwartet wird, ist ein
`E400`, kein `E407`.

## Verifikation — `E5xx` {#verification-e5xx}

| Code | Bedeutung |
|------|---------|
| `E500` | Vertrag verletzt |
| `E501` | ungültiges Verfeinerungsprädikat; außerdem: eine als rein deklarierte Metafunktion hat Seiteneffekte |
| `E502` | eine Metafunktion verwendet Laufzeitkontexte, die zur Compile-Zeit nicht verfügbar sind |
| `E503` | eine reine Funktion hat Seiteneffekte |
| `E504` | `.await` außerhalb eines asynchronen Kontexts verwendet |
| `E505` | korekursive Funktion ist nicht produktiv |
| `E506` | Meta-Argument verletzt seine Verfeinerung |

`E501` **ist** eine Zurückweisung Ihres Programms, und dieser Absatz
behauptete früher das Gegenteil — dass dem Solver das Budget ausgegangen
sei. Das war der Wortlaut des Verzeichnisses, nicht der des Compilers. Der
Code besitzt genau zwei Auslösestellen, und keine davon erwähnt ein Timeout:

```
grep -rn 'invalid refinement predicate' crates/verum_types/src/lib.rs
grep -rn 'must be pure but has side effects' crates/verum_types/src/lib.rs
```

Nach dem Code selbst zu suchen ist der naheliegende und der falsche Befehl:
`.code("E501")` und die getragene Meldung stehen auf verschiedenen Zeilen,
sodass eine zeilenorientierte Suche Ihnen den Code ohne Text oder den Text
ohne Code zeigt. Die beiden obigen Meldungen sind das, was die
Auslösestellen erzeugen.

Lesen Sie es daher als „das Prädikat selbst ist keine gültige Verfeinerung“
oder als Reinheitsverletzung in einer Metafunktion. Siehe
[Verfeinerungstypen](../language/refinement-types.md).

`E504` wurde im selben Durchlauf und aus demselben Grund korrigiert. Das
Verzeichnis nennt ihn „Nachbedingung nicht nachgewiesen“; sein einziger
Erzeuger im Typechecker meldet

> `` `.await` can only be used inside an async context (async fn, async
> block, or async closure) ``

was ein Leser tatsächlich zu sehen bekommt. Dieser Fall ist für das
Fehlercode-Gate der Website unsichtbar, weil die Meldung als
`format!("E504: {}", message)` zusammengesetzt wird, wobei der Text von
anderswo stammt — gut zu wissen, falls Sie sich darauf verlassen, dass
dieses Gate diese Klasse abfängt.

## Kontext — `E6xx` {#context-e6xx}

| Code | Bedeutung | Ausgelöst? |
|------|---------|----------|
| `E600` | Kontext nicht bereitgestellt | ja |
| `E601` | Kontextkonflikt | **nein** |
| `E602` | Kontextzyklus | **nein** |
| `E603` | Kontextfehlanpassung | ja |
| `E604` | Kontext hier nicht zulässig | ja |
| `E605` | undefinierter Kontext | ja |
| `E606` | Kontext besitzt keine solche Methode | ja |
| `E607` | ungültiger Unterkontext | ja |
| `E608` | ausgeschlossener Kontext verwendet | ja |
| `E609` | transitive Negativkontext-Verletzung | ja |
| `E610` | Nicht-Kontext-Protokoll in einer `using`-Klausel | ja |
| `E611` | direkte Negativkontext-Verletzung | ja |
| `E612` | Kontextalias-Konflikt | ja |
| `E613` | Kontext verwendet, aber nicht in der Funktionssignatur deklariert | ja |

`E600` bedeutet, dass eine mit `using [Database]` deklarierte Funktion
aus einem Gültigkeitsbereich ohne ein `provide` dafür aufgerufen wurde.
Siehe [Kontextsystem](../language/context-system.md).

`E601` und `E602` sind eher reserviert als aktiv. Beide wurden früher
ausgelöst — jedoch für Bedingungen, die zu anderen Kategorien gehören:
`E601` meldete eine Sichtbarkeitsverletzung und `E602` einen mehrdeutigen
Namen, wobei keines von beiden ein Kontextfehler ist. Sie melden nun unter
den Codes, die sie bereits bedeuteten, [`E202`](#module-e2xx) und
[`E105`](#name-resolution-e1xx), sodass der Bereichsvertrag, mit dem diese
Seite beginnt — `E1xx` ein Name, `E6xx` das Kontextsystem — auch für sie
gilt. Nichts löst heute `E601` oder `E602` aus.

## Async — `E7xx`, FFI — `E8xx`, Intern — `E9xx` {#async-e7xx-ffi-e8xx-internal-e9xx}

:::warning{title="Keiner dieser neun besitzt eine Auslösestelle"}
Jeder unten aufgeführte Code ist ein Verzeichniseintrag, den kein Teil des
Compilers erzeugt. Drei ganze Kategorien sind eher reserviert als aktiv.

| Code | Bedeutung | Ausgelöst? |
|------|---------|----------|
| `E700` | Future unerwartet abgebrochen | nein |
| `E701` | Verletzung der Async-Grenze | nein |
| `E702` | Task-Join-Fehler | nein |
| `E800` | unsichere FFI-Verletzung | nein |
| `E801` | ABI-Fehlanpassung | nein |
| `E802` | Nullzeiger-Dereferenzierung in FFI | nein |
| `E803` | ungültiger Typ für einen Inline-Assembly-Const-Operanden | ja |
| `E804` | Inline-Assembly-Ausgabeoperand ist kein Lvalue | ja |
| `E808` | doppeltes `provide` für einen Kontext | ja |
| `E900` | interner Compiler-Fehler | nein |
| `E901` | Compiler-Assertion fehlgeschlagen | nein |
| `E902` | unerwarteter Compiler-Zustand | nein |

Sie sind aufgeführt, weil das Verzeichnis sie enthält und `verum --explain`
für sie antwortet — nicht, weil ein Programm einen davon provozieren kann.
Ein Async-Missbrauch oder ein FFI-Fehler tritt heute als gewöhnlicher
`E4xx`-Typfehler auf, und ein interner Fehler als Panik mit einem Backtrace
statt als codierte Diagnose.

`make check-doc-error-codes` hält dies bei vierzehn zitierten, aber nicht
ausgelösten Codes, sodass die Liste nicht stillschweigend wachsen kann.
:::

Ein `E9xx`, falls jemals einer erscheint, ist ein Compiler-Fehler und
niemals ein Problem Ihres Programms. Melden Sie ihn mit der kleinsten
Eingabe, die ihn reproduziert.

## Eine Diagnose lesen {#reading-a-diagnostic}

Drei Gewohnheiten zahlen sich aus:

1. **Beginnen Sie mit dem frühesten fehlschlagenden Ausdruck.** Vergleichen
   Sie bei einer Typfehlanpassung `expected` mit `found`. Entweder die
   Annotation oder der Ausdruck muss geändert werden. Wenn ein späterer
   Methodenaufruf keinen inferierten Empfängertyp hat, prüfen Sie ihn
   erneut, nachdem der frühere Ausdruck behoben wurde.
2. **Vertrauen Sie dem Caret mehr als der Zeile.** Kontextzeilen werden zur
   Orientierung angezeigt; das `^^^^` markiert den Teilausdruck, der
   fehlgeschlagen ist.
3. **Ein `E1xx` vor einem `E4xx` erklärt dieses meist.** Ein Name, den der
   Compiler nicht auflösen konnte, beeinträchtigt alles Nachfolgende.
   Beheben Sie die erste Diagnose und führen Sie erneut aus, bevor Sie
   den Rest lesen.
