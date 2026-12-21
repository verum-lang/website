---
sidebar_position: 7
title: Pfadparameter validieren
description: Ganzzahl- und Text-Pfadparameter in Weft-Anfragen prüfen und bei fehlgeschlagener Validierung eine HTTP-400-Antwort zurückgeben.
locale: "de"
canonicalId: "stdlib/net/weft/refined_routes"
canonicalSha256: "c2b2a858cfc1b3e9"
slug: "/de/docs/stdlib/net/weft/refined_routes"
---

# `core.net.weft.refined_routes` {#core-net-weft-refinedroutes}

Ein Handler kann ein erfasstes URL-Segment mit `refined_path_int` oder `refined_path_text` validieren. Beide Funktionen lesen einen benannten Parameter aus `WeftRequest` und geben ein `Result<T, ExtractRejection>` zurück. Der Router befüllt diese Parameter, wenn er den Anfragepfad zuordnet.

Alle öffentlichen Elemente aus `core.net.weft.refined_routes` werden auch aus dem Dachmodul `core.net.weft` re-exportiert.

## Ganzzahl- und Textregeln {#integer-and-text-rules}

| Factory | Signatur | Akzeptierte Werte |
| --- | --- | --- |
| `int_between` | `int_between(name: Text, min: Int, max: Int) -> PathRefinement<Int>` | Vorzeichenbehaftete Dezimalzahlen zwischen `min` und `max`, einschließlich beider Endpunkte. |
| `text_one_of` | `text_one_of(name: Text, allowed: List<Text>) -> PathRefinement<Text>` | Exakte Übereinstimmungen in der übergebenen `List<Text>`, einschließlich Unicode-Text. |
| `slug` | `slug(name: Text) -> PathRefinement<Text>` | Ein bis 64 ASCII-Buchstaben, Ziffern oder Bindestriche (`[0-9a-zA-Z-]`). |

Verwenden Sie `refined_path_int(&req, &rule)`, um ein `Int` zu erhalten. Verwenden Sie `refined_path_text(&req, &rule)`, um einen eigenen `Text` zu erhalten. Jeder Extraktor liest die Anfrage über eine geteilte Referenz.

```verum
mount core.net.weft.error.{ExtractRejection};
mount core.net.weft.handler.{WeftRequest};
mount core.net.weft.refined_routes.{int_between, refined_path_int, slug, refined_path_text};

fn user_id(req: &WeftRequest) -> Result<Int, ExtractRejection> {
    let rule = int_between("id", 2, 4);
    refined_path_int(req, &rule)
}

fn article_slug(req: &WeftRequest) -> Result<Text, ExtractRejection> {
    let rule = slug("slug");
    refined_path_text(req, &rule)
}
```

Für eine Erfassung namens `id` gibt `02` `Result.Ok(2)` zurück. Eine fehlende Erfassung liefert `ExtractRejection.MissingParam(name)`. Ungültige Ganzzahlsyntax und Werte, die das Prädikat nicht erfüllen, liefern `ExtractRejection.InvalidParam { name, value, expected }`. Beide Abweisungen implementieren `IntoResponse` und erzeugen HTTP-Status 400. Der Fehler behält die ursprüngliche Schreibweise des Segments bei, sodass `0005` in der von `public_message()` zurückgegebenen Meldung als `0005` erscheint.

## Benutzerdefinierte Prädikate {#custom-predicates}

`PathRefinement.new(name: Text, expected: Text, check: fn(T) -> Bool)` speichert ein Prädikat vom Typ `fn(T) -> Bool`. Der Extraktor übergibt dem Prädikat einen besessenen Wert. Ein Textprädikat kann diesen Text behalten, und eine erfolgreiche Extraktion gibt die ursprüngliche Schreibweise zurück. Geben Sie eine kurze Beschreibung `expected` für die öffentliche Fehlermeldung an.

```verum
mount core.net.weft.refined_routes.{PathRefinement};

fn even(n: Int) -> Bool { n % 2 == 0 }

fn even_id() -> PathRefinement<Int> {
    PathRefinement.new("id", "even integer", even)
}
```

Siehe den [Router](./router) für das Pfad-Matching und die [Handler-Referenz](./handler) für reguläre Pfad- und Query-Extraktoren.
