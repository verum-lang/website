---
sidebar_position: 7
title: Pfadparameter validieren
description: Ganzzahl- und Text-Pfadparameter in Weft-Anfragen prüfen und bei fehlgeschlagener Validierung eine HTTP-400-Antwort zurückgeben.
locale: "de"
canonicalId: "stdlib/net/weft/refined_routes"
canonicalSha256: "ba5939185d1fb818"
slug: "/de/docs/stdlib/net/weft/refined_routes"
---

# `core.net.weft.refined_routes` {#core-net-weft-refinedroutes}

Ein Handler kann ein erfasstes URL-Segment mit `refined_path_int` oder
`refined_path_text` validieren. Beide Funktionen lesen einen benannten
Parameter aus `WeftRequest` aus und geben ein `Result` zurück. Der Router
befüllt diese Parameter, wenn er den Anfragepfad abgleicht.

## Ganzzahl- und Textregeln {#integer-and-text-rules}

| Fabrikfunktion | Akzeptierte Werte |
| --- | --- |
| `int_between(name, min, max)` | Vorzeichenbehaftete Dezimalganzzahlen zwischen `min` und `max`, einschließlich beider Endpunkte. |
| `text_one_of(name, allowed)` | Exakte Übereinstimmungen in der übergebenen `List<Text>`, einschließlich Unicode-Text. |
| `slug(name)` | Ein bis 64 ASCII-Buchstaben, Ziffern oder Bindestriche. |

Verwenden Sie `refined_path_int(&req, &rule)`, um ein `Int` zu erhalten.
Verwenden Sie `refined_path_text(&req, &rule)`, um einen eigenen (`owned`) `Text`
zu erhalten. Jeder Extraktor liest die Anfrage über eine geteilte Referenz.

```verum
mount core.net.weft.error.{ExtractRejection};
mount core.net.weft.handler.{WeftRequest};
mount core.net.weft.refined_routes.{int_between, refined_path_int};

fn user_id(req: &WeftRequest) -> Result<Int, ExtractRejection> {
    let rule = int_between("id", 2, 4);
    refined_path_int(req, &rule)
}
```

Für eine Erfassung namens `id` liefert `02` das Ergebnis `Result.Ok(2)`. Eine
fehlende Erfassung liefert `ExtractRejection.MissingParam`. Ungültige Syntax
und Werte außerhalb des Bereichs liefern `ExtractRejection.InvalidParam`. Beide
Abweisungen erzeugen HTTP-Status 400. Der Fehler bewahrt das ursprüngliche
Segment, sodass `0005` als `0005` in der von `public_message()`
zurückgegebenen Meldung erscheint.

## Benutzerdefinierte Prädikate {#custom-predicates}

`PathRefinement.new(name, expected, check)` speichert ein Prädikat vom Typ
`fn(T) -> Bool`. Der Extraktor übergibt dem Prädikat einen eigenen Wert. Ein
Text-Prädikat kann diesen Text behalten, und eine erfolgreiche Extraktion gibt
die ursprüngliche Schreibweise zurück. Geben Sie eine kurze
`expected`-Beschreibung für die öffentliche Fehlermeldung an.

```verum
mount core.net.weft.refined_routes.{PathRefinement};

fn even(n: Int) -> Bool { n % 2 == 0 }

fn even_id() -> PathRefinement<Int> {
    PathRefinement.new("id", "even integer", even)
}
```

Siehe den [Router](./router) für den Pfadabgleich und die
[Handler-Referenz](./handler) für gewöhnliche Pfad- und Query-Extraktoren.
