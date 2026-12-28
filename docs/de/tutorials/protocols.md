---
sidebar_position: 11
title: Protokolle
description: "Bauen Sie ein kleines Serialize/Deserialize-Framework und lernen Sie das Schnittstellensystem von Verum praxisnah kennen."
locale: "de"
canonicalId: "tutorials/protocols"
canonicalSha256: "33dc0835eb1dad6f"
slug: "/de/docs/tutorials/protocols"
---

# Tutorial: Protokolle {#tutorial-protocols}

Protokolle sind die Schnittstellen von Verum — vergleichbar mit Traits in Rust oder
Typklassen in Haskell. Dieses Tutorial baut ein **kleines Serialisierungs-Framework**
von Grund auf: Definieren Sie das Protokoll, implementieren Sie es für Kerntypen,
leiten Sie es für benutzerdefinierte Typen ab und erleben Sie, wie Generics + Protokoll-Bounds
zusammenspielen.

**Zeitaufwand: 45 Minuten.**

**Voraussetzungen:** Generics (aus der
[Sprachtour](/de/docs/getting-started/tour)), grundlegendes Pattern Matching.

## Schritt 1 — Das Protokoll definieren {#step-1-define-the-protocol}

```verum
// src/serialize.vr
public type Serialize is protocol {
    fn write(&self, out: &mut SerializeBuf);
};

public type SerializeBuf is { bytes: List<Byte> };

implement SerializeBuf {
    public fn new() -> Self {
        Self { bytes: List.new() }
    }

    public fn push_byte(&mut self, b: Byte) {
        self.bytes.push(b);
    }

    public fn push_bytes(&mut self, b: &[Byte]) {
        self.bytes.extend_from_slice(b);
    }

    public fn into_bytes(self) -> List<Byte> {
        self.bytes
    }
}
```

Die einzige Aufgabe einer `Serialize`-Implementierung besteht darin, ihre Bytes in
den Puffer zu schreiben. Die Puffer-API ist der Einfachheit halber konkret (nicht generisch
über die Ausgabe); ein echtes Framework würde ein `Write`-Protokoll verwenden. Dort kommen
wir noch hin.

## Schritt 2 — Für primitive Typen implementieren {#step-2-implement-for-primitives}

```verum
// src/impls.vr
mount self.serialize.*;

implement Serialize for Int {
    fn write(&self, out: &mut SerializeBuf) {
        let bytes = self.to_le_bytes();       // Little-Endian, 8 Bytes
        out.push_bytes(&bytes[..]);
    }
}

implement Serialize for Bool {
    fn write(&self, out: &mut SerializeBuf) {
        out.push_byte(if *self { 1 } else { 0 });
    }
}

implement Serialize for Text {
    fn write(&self, out: &mut SerializeBuf) {
        let bytes = self.as_bytes();
        let len = bytes.len();
        (len as Int).write(out);              // Längenpräfix
        out.push_bytes(bytes);
    }
}
```

Jede Implementierung ist ein Rezept. Beachten Sie die Rekursion bei `Text` —
`(len as Int).write(out)` ruft die `Int`-Implementierung auf.

## Schritt 3 — Für ein Tupel implementieren {#step-3-implement-for-a-tuple}

Protokolle setzen sich mit Generics zusammen:

```verum
implement<A: Serialize, B: Serialize> Serialize for (A, B) {
    fn write(&self, out: &mut SerializeBuf) {
        self.0.write(out);
        self.1.write(out);
    }
}
```

Nun funktionieren `(42, "hello")`, `(true, false)` und jedes Paar, dessen Komponenten
selbst `Serialize` implementieren, automatisch.

## Schritt 4 — Das Protokoll verwenden {#step-4-use-the-protocol}

```verum
// src/main.vr
mount self.serialize.*;
mount self.impls.*;

fn main() {
    let mut out = SerializeBuf.new();
    42.write(&mut out);
    "hello".write(&mut out);
    (true, 100).write(&mut out);

    let bytes = out.into_bytes();
    print(f"wrote {bytes.len()} bytes: {bytes:?}");
}
```

```bash
$ verum run
wrote 30 bytes: [42, 0, 0, 0, 0, 0, 0, 0, 5, 0, 0, 0, 0, 0, 0, 0, 104, 101, 108, 108, 111, 1, 100, 0, 0, 0, 0, 0, 0, 0]
```

## Schritt 5 — Für `List<T>` implementieren {#step-5-implement-for-list}

```verum
implement<T: Serialize> Serialize for List<T> {
    fn write(&self, out: &mut SerializeBuf) {
        (self.len() as Int).write(out);        // Längenpräfix
        for item in self.iter() {
            item.write(out);
        }
    }
}
```

Damit werden `List<Int>`, `List<Text>` und `List<(Bool, Int)>` alle
serialisiert — der Compiler baut die passende Implementierungskette auf.

## Schritt 6 — Für benutzerdefinierte Typen ableiten {#step-6-derive-for-user-types}

Für unser eigenes `Serialize`-Protokoll in `src/serialize.vr` setzt die
Implementierung für einen Record die Feld-Implementierungen in
Deklarationsreihenfolge zusammen:

```verum
type User is {
    id:    Int,
    name:  Text,
    admin: Bool,
};

implement Serialize for User {
    fn write(&self, out: &mut SerializeBuf) {
        self.id.write(out);
        self.name.write(out);
        self.admin.write(out);
    }
}

fn main() {
    let u = User { id: 42, name: "Alice", admin: true };
    let mut out = SerializeBuf.new();
    u.write(&mut out);
    print(f"{out.into_bytes().len()} bytes");
}
```

Diesen Boilerplate für jeden Record von Hand zu schreiben, wäre mühsam.
Für das `core.base.serde.Serialize`-Protokoll der Standardbibliothek liefert
der Compiler ein eingebautes `@derive(Serialize)`-Makro mit:

```verum
mount core.base.serde.{Serialize as StdSerialize, Serializer};

@derive(Serialize)
type ApiUser is {
    id:    Int,
    name:  Text,
    admin: Bool,
};
```

Das eingebaute `@derive(Serialize)` zielt auf `core.base.serde.Serialize` ab —
es generiert:

```verum
// Erweitert durch eingebautes @derive(Serialize):
implement StdSerialize for ApiUser {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S.Ok, S.Error> {
        let mut state = serializer.serialize_struct("ApiUser", 3)?;
        state.serialize_field("id", &self.id)?;
        state.serialize_field("name", &self.name)?;
        state.serialize_field("admin", &self.admin)?;
        state.end()
    }
}
```

Bei Summentypen gibt das eingebaute `@derive(Serialize)` das Varianten-Tag und
die Nutzlast über die Serializer-Schnittstelle aus. Da es auf
`core.base.serde.Serialize` abzielt (und nicht auf eine eigene Methode
`write(&mut SerializeBuf)`), verwendet das Ableiten eines *eigenen*
Wire-Protokolls wie in den Schritten 1–5 einen benutzerdefinierten
`@derive_macro("Name")`-Handler.

Siehe [cookbook/write-a-derive](/de/docs/cookbook/write-a-derive) für eine Anleitung, wie
Sie Ihr eigenes Derive-Makro schreiben — es nutzt dieselbe Maschinerie.

## Schritt 7 — Ein zweites Protokoll hinzufügen (`Deserialize`) {#step-7-add-a-second-protocol-deserialize}

```verum
public type Deserialize is protocol {
    fn read(input: &mut DeserializeBuf) -> Result<Self, DeserializeError>;
};

public type DeserializeBuf is {
    bytes: List<Byte>,
    pos:   Int,
};

implement DeserializeBuf {
    public fn new(bytes: List<Byte>) -> Self {
        Self { bytes, pos: 0 }
    }

    public fn read_byte(&mut self) -> Result<Byte, DeserializeError> {
        if self.pos >= self.bytes.len() {
            return Result.Err(DeserializeError.Eof);
        }
        let b = self.bytes[self.pos];
        self.pos += 1;
        Result.Ok(b)
    }

    public fn read_bytes(&mut self, n: Int) -> Result<&[Byte], DeserializeError> {
        if self.pos + n > self.bytes.len() {
            return Result.Err(DeserializeError.Eof);
        }
        let slice = &self.bytes[self.pos..self.pos + n];
        self.pos += n;
        Result.Ok(slice)
    }
}

type DeserializeError is Eof | InvalidData(Text);
```

Und der Round-Trip:

```verum
implement Deserialize for Int {
    fn read(input: &mut DeserializeBuf) -> Result<Self, DeserializeError> {
        let b = input.read_bytes(8)?;
        Result.Ok(Int.from_le_bytes([b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7]]))
    }
}
```

## Schritt 8 — Protokollerweiterung (`extends`) {#step-8-protocol-extension-extends}

Kombinieren Sie Protokolle mit `extends`:

```verum
public type Serde is protocol extends Serialize + Deserialize {};

// `extends` deklariert die aufwärts gerichtete Superprotokoll-Anforderung; diese
// Blanket-Implementierung verleiht `Serde` jedem Typ, der beide implementiert.
implement<T: Serialize + Deserialize> Serde for T {}

fn roundtrip<T: Serde>(value: &T) -> Result<T, DeserializeError> {
    let mut out = SerializeBuf.new();
    value.write(&mut out);
    let mut input = DeserializeBuf.new(out.into_bytes());
    T.read(&mut input)
}
```

`Serde` ist ein **Marker-Protokoll** — es fügt keine Methoden hinzu, und in
Verbindung mit der obigen Blanket-Implementierung erfüllt jeder Typ, der sowohl
`Serialize` als auch `Deserialize` implementiert, `T: Serde`. Nützlich, um an
einer Schnittstellengrenze den vollständigen Round-Trip zu verlangen.

## Schritt 9 — Assoziierte Typen {#step-9-associated-types}

Für ein Protokoll, das einen bestimmten Typ erzeugt:

```verum
public type IntParseError is InvalidInt(Text);

public type Parser is protocol {
    type Output;
    fn parse(&self, input: &Text) -> Result<Self.Output, IntParseError>;
};

type IntParser is ();

implement Parser for IntParser {
    type Output = Int;
    fn parse(&self, input: &Text) -> Result<Int, IntParseError> {
        input.trim().parse_int().map_err(|e| IntParseError.InvalidInt(e.message))
    }
}
```

`Self.Output` in der Signatur verweist auf den vom Implementierer gewählten
Typ. Der Aufruf `IntParser.parse(&"42")` liefert `Result<Int, IntParseError>`
— das Typsystem propagiert diese Wahl.

## Schritt 10 — Generische assoziierte Typen (GATs) {#step-10-generic-associated-types-gats}

Ein assoziierter Typ kann selbst Parameter annehmen, sodass der Implementierer
einen Typ-*Konstruktor* statt eines einzelnen Typs bereitstellt:

```verum
public type Wrapper is protocol {
    type Wrapped<T>;
    fn wrap<T>(&self, x: T) -> Self.Wrapped<T>;
};
```

Die Implementierung muss ihn mit derselben Anzahl von Parametern binden —
`type Wrapped<T> = List<T>;`, nicht `type Wrapped = List<Int>;`.

GATs sind das Werkzeug für höherstufige Abstraktionen. Beachten Sie, dass eine Lebensdauer
hier **kein** Parameter ist: `type Iter<'a>` wird zwar geparst, aber
Lebensdauer-Annotationen werden vom Checker verworfen, sodass diese Schreibweise einen
assoziierten Typ ganz ohne Parameter deklariert. Siehe
[language/protocols](/de/docs/language/protocols#generic-associated-types-gats).

## Schritt 11 — Spezialisierung {#step-11-specialisation}

Für Typen, bei denen eine spezifischere Implementierung schneller ist, verwenden Sie
`@specialize`:

```verum
@specialize
implement Serialize for List<Byte> {
    fn write(&self, out: &mut SerializeBuf) {
        (self.len() as Int).write(out);
        out.push_bytes(self.as_slice());    // einzelnes memcpy, kein Aufruf pro Element
    }
}
```

Das generische `implement<T: Serialize> Serialize for List<T>` funktioniert weiterhin für
`List<Int>` oder `List<Text>`; der Compiler verwendet die spezialisierte
Version nur für `List<Byte>`.

## Was Sie gebaut haben {#what-you-built}

Ein minimales, aber echtes Serialisierungs-Framework:

- `Serialize`- / `Deserialize`-Protokolle für einen konkreten Bytepuffer.
- Implementierungen für primitive Typen, Tupel, `List<T>` und Benutzer-Records sowie wie eingebautes `@derive(Serialize)` auf `core.base.serde.Serialize` abzielt.
- `Serde` als Marker-Protokoll, das beide erweitert.
- Assoziierte Typen (`Parser.Output`).
- Spezialisierung für `List<Byte>`.

Und nebenbei haben Sie gesehen:

- Protokolldefinitionen und -implementierungen.
- Generische Parameter, die durch Protokolle beschränkt sind.
- Protokollerweiterung mit `extends`.
- Rekursive Protokollaufrufe (`Text` ruft die `Int`-Implementierung auf).
- Derive-Maschinerie über `@derive(...)`.

## Was Sie als Nächstes lesen sollten {#what-to-read-next}

- **[language/protocols](/de/docs/language/protocols)** — GATs, negative
  Bounds, Spezialisierung, Kohärenz.
- **[language/generics](/de/docs/language/generics)** — Typparameter,
  Bounds, HKTs.
- **[cookbook/write-a-derive](/de/docs/cookbook/write-a-derive)** — wie
  Sie Ihr eigenes `@derive(...)`-Makro schreiben.
- **[language/metaprogramming](/de/docs/language/meta/overview)** —
  die `meta fn` / `quote`-Grundlage von Derive.
- **[`stdlib/base`](/de/docs/stdlib/base)** — die Protokolle, welche die
  Standardbibliothek mitliefert (Eq, Ord, Hash, Clone, Display, Debug, Default usw.).
