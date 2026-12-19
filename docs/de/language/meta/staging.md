---
sidebar_position: 5
title: Mehrstufiges Quoting
description: "Meta-Funktionen ausführen, die Meta-Funktionen erzeugen – stufenübergreifende Referenzen, `lift` und der `$$`-Escape."
locale: "de"
canonicalId: "language/meta/staging"
canonicalSha256: "5b83b5d2ca73bf6e"
slug: "/de/docs/language/meta/staging"
---

# Mehrstufiges Quoting {#multi-stage-quoting}

In der gewöhnlichen Metaprogrammierung erzeugt eine `meta fn` auf
**Stufe 1** Code, der auf **Stufe 0** (dem eigentlichen Programm) läuft.
Das genügt für Derives, einfache DSLs und den Großteil der
Kompilierzeit-Codegenerierung. Manchmal genügt es jedoch nicht.

Verum unterstützt **N-stufiges Quoting** – eine Meta-Funktion kann
selbst eine Meta-Funktion erzeugen, die wiederum eine weitere erzeugt
usw. Jede zusätzliche Stufe eröffnet neue Möglichkeiten,
Kompilierzeit-Arbeit zu strukturieren, erhöht aber auch die konzeptionelle
Komplexität. Diese Seite behandelt, wann Sie mehr als eine Stufe
benötigen, wie Sie die zusätzliche Buchführung handhaben und wie der
Compiler Referenzen verfolgt, die Stufengrenzen überschreiten.

## Stufen auf einen Blick {#stages-at-a-glance}

| Stufe | Was wo läuft                                                          |
|:-----:|-----------------------------------------------------------------------|
| 0     | Laufzeit – das Programm, das der Benutzer ausführt                    |
| 1     | Kompilierzeit – Meta-Funktionen, Derive-Expansionen, Attribut-Makros  |
| 2     | Meta-Meta – eine Meta-Funktion, die eine Meta-Funktion generiert      |
| 3     | Meta-Meta-Meta – selten benötigt; vorbehalten für Erweiterungsautoren |

Eine gewöhnliche `meta fn` befindet sich auf Stufe 1. Ihr Rumpf kann
`quote { ... }`-Blöcke enthalten, die auf Stufe 0 abzielen. Wenn die
Meta-Funktion zurückkehrt, wird der zurückgegebene `TokenStream` in
Stufe-0-Code eingefügt.

Eine `meta(2) fn` befindet sich auf Stufe 2. Ihr Rumpf kann
`quote(2) { ... }`-Blöcke enthalten, die auf Stufe 1 abzielen.
Innerhalb eines Stufe-2-Quotes können Sie ein Stufe-1-Quote
verschachteln – genau so bauen Sie eine Meta-Funktion, die eine
Meta-Funktion erzeugt.

## Wann sich Mehrstufigkeit lohnt {#when-multi-stage-is-worth-it}

Die meisten Metaprogrammierungsaufgaben benötigen genau eine Stufe.
Greifen Sie nur dann zu `meta(2)`, wenn ein echter zweistufiger
Codegenerierungsbedarf vorliegt:

- **Makro-generierende Bibliotheken** – eine Bibliothek, die eine
  `@declare_codec<Proto>()`-Meta-Funktion exportiert, mit der Benutzer
  ihr eigenes, auf dieses Protokoll spezialisiertes
  `@derive(Codec)`-ähnliches Makro definieren können.
- **Abgestufte Auswertung für Performance** – zur Kompilierzeit eine
  spezialisierte `meta fn` erzeugen, die selbst in einer späteren
  Build-Phase weiter ausgearbeitet wird (üblich in ML-Frameworks:
  Kernel jetzt auf die Form spezialisieren, Pässe später fusionieren).
- **Beweisskripte, die Taktiken erzeugen** – eine `meta(2) fn` generiert
  einen Taktik-Kombinator, den die Beweis-Engine auf Stufe 1 gegen ein
  konkretes Ziel ausführt.

Wenn Sie keinen dieser Anwendungsfälle benennen können, wollen Sie
wahrscheinlich eine einstufige `meta fn`. Mehrstufiges Quoting hat
einen realen kognitiven Preis.

## Eine mehrstufige Funktion deklarieren {#declaring-a-multi-stage-function}

```verum
meta(2) fn generator_for<T>() -> TokenStream
    using [TypeInfo, AstAccess]
{
    let name = TypeInfo.name_of<T>();

    quote(2) {
        // Dies ist Stufe 2 und erzeugt Stufe 1.
        meta fn inner() -> TokenStream
            using [TypeInfo, Hygiene]
        {
            // Dies ist Stufe 1 und erzeugt Stufe 0.
            quote {
                fn make_${lift(name)}() -> ${lift(name)} {
                    ${lift(name)} { ... }
                }
            }
        }
    }
}
```

Von außen nach innen gelesen:

1. `meta(2) fn generator_for<T>` läuft zur Kompilierzeit.
2. Sie gibt ein `quote(2)` zurück – Tokens, die nach dem Einfügen zu
   einer `meta fn` (Stufe 1) werden.
3. Diese `meta fn` gibt beim Aufruf zur Kompilierzeit ein Quote zurück,
   das nach dem Einfügen zu einer Stufe-0-Funktion wird.

## Stufenübergreifende Referenzen {#cross-stage-references}

Die interessante Buchführung betrifft die Frage, wie ein auf Stufe N
gebundener Wert innerhalb eines Stufe-(N − 1)-Quotes verfügbar wird. Die
Regel:

> Eine Stufe-N-Bindung ist innerhalb eines Stufe-(N − 1)-Quotes
> **unsichtbar**, sofern Sie sie nicht explizit über die Stufengrenze
> transportieren.

Zwei Operationen transportieren Werte über Stufen hinweg:

### `lift(value)` – Wert-in-Tokens {#lift-value-value-into-tokens}

`lift` wandelt einen Kompilierzeit-Wert in ein Literal-Token um. Der Wert
muss `Quotable` implementieren.

```verum
meta fn staged() -> TokenStream {
    let x = compute_at_compile_time();   // Bindung auf Stufe 1
    quote {
        let y = ${lift(x)};              // der Wert von x wird als
                                         //   Stufe-0-Literal eingebrannt
    }
}
```

`${lift(x)}` und `${x}` sind für die meisten Typen äquivalent; `lift`
macht den Grenzübergang explizit. Bevorzugen Sie `lift` in
mehrstufigem Code, um die Grenze lesbar zu halten.

### `$(stage N){ expr }` – stufenübergreifender Auswertungs-Splice {#stage-n-expr-cross-stage-evaluation-splice}

Die allgemeine Form. `$(stage N){ expr }` wertet `expr` auf Stufe N aus
und fügt das Ergebnis in das umschließende Quote ein. Kurzform: `${expr}`,
wenn die Stufe eindeutig ist (üblicherweise die nächsthöhere Stufe).

```verum
meta(2) fn outer() -> TokenStream {
    let fields = compute_fields();   // Bindung auf Stufe 2

    quote(2) {
        meta fn generated() -> TokenStream {
            let f_list = $(stage 2){ lift(fields) };
                                     // wertet auf Stufe 2 aus und fügt
                                     // das Literal f_list in den Rumpf
                                     // der Stufe-1-Meta-Funktion ein
            quote {
                $[for f in f_list { ${f.to_tokens()} }]
            }
        }
    }
}
```

### `$$var` – rohe Tokens über eine Stufengrenze hinweg {#var-raw-tokens-across-one-stage-boundary}

Wenn Sie einen **Token-Baum** (keinen Wert) aus einer äußeren Stufe in
ein inneres Quote einfügen wollen, führt `$$var` ein einmaliges
Ent-Escapen der Stufe durch. Jedes zusätzliche `$` streift eine Stufe ab.

```verum
meta(2) fn replicate(body: TokenStream) -> TokenStream {
    quote(2) {
        meta fn inner() -> TokenStream {
            quote {
                $$body          // diese Tokens kommen von Stufe 2
                                //   wörtlich nach Stufe 0
            }
        }
    }
}
```

Ein häufiger Fehler ist es, `$body` innerhalb eines doppelt
verschachtelten Quotes zu schreiben und Tokens zu erwarten – Sie
erhalten einen Fehler, weil `$body` nach einer Stufe-1-Bindung sucht,
nicht nach einer auf Stufe 2.

## Stufenkonflikt-Fehler {#stage-mismatch-errors}

Der Compiler verfolgt die Stufe jeder Bindung und jedes Splice.
Konflikte werden als `MacroError` mit einer Diagnose gemeldet, die die
Bindungen auf beiden Seiten benennt. Die häufigsten Formen:

| Fehler                                                     | Lösung                                              |
|------------------------------------------------------------|-----------------------------------------------------|
| Referenz auf einen Stufe-2-Wert als `${x}` aus Stufe 0     | `${lift(x)}` oder `$(stage 2){ x }` verwenden       |
| Einfügen von Stufe-1-Tokens mit `$x` in Stufe 0            | `$$x` verwenden oder auf Stufe 1 berechnen und `lift` nutzen |
| Aufruf von `TypeInfo.…` auf Stufe 0 aus einem Quote heraus | Den Aufruf vor das `quote { ... }` verschieben      |
| Verwendung von `$expr`, wenn `expr` nicht `Quotable` ist   | `Quotable` für den Typ implementieren oder `lift` verwenden |

## Grenzen von `lift` {#lift-limits}

Nicht jeder Wert kann geliftet werden. Der Compiler verlangt eine
`Quotable`-Implementierung – die für alle eingebauten Literal-Typen,
`TokenStream`, `Ident` sowie jedes `List<T: Quotable>` existiert –,
nicht jedoch für Dinge ohne kanonische Token-Form. Sie können nicht
liften:

- Einen Funktionszeiger oder eine Closure (keine Quelltextform).
- Ein `&T` oder `&checked T` (eine Referenz hat keinen Kompilierzeit-Wert).
- Ein opakes Handle (Dateideskriptor, Mutex usw.).

Fehlgeschlagene Lifts äußern sich als `MacroError`, der auf den
fehlerhaften `lift(...)`-Aufruf zeigt und den Typ benennt, dem eine
`Quotable`-Implementierung fehlt. Die Lösung besteht fast immer darin,
vor dem Liften die relevante serialisierbare Information zu extrahieren –
beispielsweise die numerische ID eines Typs statt des Typs selbst.

## Staging und Hygiene {#staging-and-hygiene}

Jede Stufe besitzt ihren eigenen Hygienekontext. Ein in einem
Stufe-1-Quote eingeführter Bezeichner ist von Stufe 0 aus unsichtbar,
sofern er nicht explizit durch Splicing am Stufenübergang transportiert
wird.

```verum
meta(2) fn cross_hygiene() -> TokenStream {
    let outer_name = Hygiene.gensym("outer");

    quote(2) {
        meta fn inner() -> TokenStream using [Hygiene] {
            let inner_name = Hygiene.gensym("inner");
            quote {
                let ${lift(outer_name)} = 1;   // äußere Stufe 2
                let $inner_name = 2;           // innere Stufe 1
                // ${outer_name} und $inner_name
                // sind garantiert zwei verschiedene Bindungen.
            }
        }
    }
}
```

## Debuggen von mehrstufigem Code {#debugging-multi-stage-code}

Staging-Fehler sind berüchtigt schwer zu durchschauen; der Compiler
gibt Ihnen drei Werkzeuge an die Hand:

1. **`verum build --show-expansions`** gibt den Quelltext nach der
   Expansion jedes Quotes im Build aus und bewahrt dabei die
   Stufeninformation, sodass Sie genau sehen, wo ein Splice eine Grenze
   überschreitet. *(Nicht implementiert – das Flag wird als unerwartetes
   Argument abgelehnt.)*

2. **`StageInfo.current_stage()` / `StageInfo.quote_target_stage()`**
   liefern die aktuelle Stufe und die Stufe, in die ein umschließendes
   Quote eingefügt wird. Rufen Sie sie aus dem Rumpf einer Meta-Funktion
   auf und geben Sie das Ergebnis mit `CompileDiag.emit_note(...)` aus,
   um Ihren aktuellen Standort zu prüfen. Beide existieren tatsächlich –
   `StageInfo` ist ein `context`, der neben `TypeInfo`, `AstAccess`,
   `Hygiene` und `CompileDiag` deklariert ist und vierundzwanzig Methoden
   trägt – darunter `max_stage()`, `quote_depth()`,
   `is_valid_transition(from, to)`, `stage_unique_ident(base)`,
   `generation_chain()` sowie die vier Stufenlimits
   (`stage_iteration_limit`, `stage_recursion_limit`,
   `stage_memory_limit`, `stage_timeout_ms`). Die kürzeren Namen
   `current()` und `target()` stehen nicht zur Verfügung.

3. **Stufenkonflikt-Diagnosen** nennen die Stufe, in der Sie sich
   befinden, die Stufe, die Sie zu generieren versucht haben, die
   erwartete Stufe und einen Hinweis. Der Eintrag hier versprach früher
   **vier Spans** – den Splice, die Bindung, die jeweilige Stufe und
   einen Lösungsvorschlag. Die Diagnose trägt **einen** optionalen Span;
   die drei Stufenzahlen und der Hinweis stehen in ihrem Meldungstext,
   nicht in separaten Spans.

## Praxisbeispiel – eine stufenweise Spezialisierung {#practical-example-a-staged-specialisation}

Eine Bibliothek für neuronale Netze stellt ein
`@specialise_for(shape)`-Attribut bereit, das zur Kompilierzeit eine
typspezialisierte Version einer Forward-Pass-Funktion erzeugt. Das Makro
selbst nimmt einen Form-Parameter entgegen und erzeugt dann eine
Meta-Funktion, die beim Laufzeit-Build weiter spezialisiert werden kann:

```verum
@proc_macro_attribute(specialise_for)
pub meta(2) fn specialise_for(
    shape: List<Int>,
    f: FnAst
) -> TokenStream
    using [TypeInfo, AstAccess, Hygiene]
{
    quote(2) {
        // Auf diese Form spezialisierte Stufe-1-Meta-Funktion.
        meta fn generated_for_shape() -> TokenStream
            using [TypeInfo, Hygiene]
        {
            let tile = pick_tile_size($(stage 2){ lift(shape) });
            quote {
                fn specialised_forward(input: ${lift_type(shape)})
                    -> ${lift_type(shape)}
                {
                    // Formspezifischer Kernel mit tile = $tile.
                    ${lift(expand_kernel(shape, tile))}
                }
            }
        }

        // Die generierte Meta-Funktion sofort aufrufen.
        @generated_for_shape
    }
}
```

Verwendung:

```verum
@specialise_for([32, 64, 64, 256])
fn forward(input: Tensor) -> Tensor { ... }
```

Zur Kompilierzeit erzeugt `specialise_for` eine Stufe-1-Meta-Funktion
`generated_for_shape`, die ihrerseits sofort expandiert wird und eine
für die gewählte Kachelgröße (Tile Size) eingebrannte Stufe-0-Funktion
`specialised_forward` liefert. Das ursprüngliche `forward` bleibt als
Referenzimplementierung für Korrektheitstests erhalten; die
spezialisierte Variante ist jene, die in Produktion läuft.

## Siehe auch {#see-also}

- **[Kompilierungsmodell](./compilation-model)** – wie sich Stufen in
  die Mehrpass-Kompilierungspipeline einfügen.
- **[Quote und Hygiene](./quote-and-hygiene)** – einstufiges Quoting
  (der Regelfall).
- **[Token-Stream-API](./token-api)** – die Typen, mit denen Sie Werte
  zwischen Stufen transportieren.
- **[Diagnosen](./error-codes)** – Diagnosen bei Stufenkonflikten und
  fehlgeschlagenen Lifts.
