---
sidebar_position: 11
title: Protokoły
description: Zbuduj niewielki framework Serialize/Deserialize i poznaj system interfejsów Verum w praktyce.
locale: "pl"
canonicalId: "tutorials/protocols"
canonicalSha256: "33dc0835eb1dad6f"
slug: "/pl/docs/tutorials/protocols"
---

# Samouczek: Protokoły {#tutorial-protocols}

Protokoły to interfejsy Verum — odpowiednik cech (traits) w Ruście lub
klas typów (type classes) w Haskellu. W tym samouczku zbudujemy od
podstaw **niewielki framework serializacji**: zdefiniujemy protokół,
zaimplementujemy go dla typów podstawowych, wygenerujemy przez derive
dla typów użytkownika i zobaczymy, jak komponują się typy generyczne +
ograniczenia protokołów.

**Czas: 45 minut.**

**Wymagania wstępne:** typy generyczne (z
[przeglądu języka](/pl/docs/getting-started/tour)), podstawowe
dopasowywanie wzorców.

## Krok 1 — Definicja protokołu {#step-1-define-the-protocol}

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

Jedynym zadaniem implementacji `Serialize` jest zapisanie swoich bajtów
do bufora. API bufora jest konkretne (nie generyczne względem wyjścia)
dla prostoty; prawdziwy framework używałby protokołu `Write`. Jeszcze do
tego dojdziemy.

## Krok 2 — Implementacja dla typów prymitywnych {#step-2-implement-for-primitives}

```verum
// src/impls.vr
mount self.serialize.*;

implement Serialize for Int {
    fn write(&self, out: &mut SerializeBuf) {
        let bytes = self.to_le_bytes();       // little-endian, 8 bajtów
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
        (len as Int).write(out);              // prefiks długości
        out.push_bytes(bytes);
    }
}
```

Każda implementacja to przepis. Zwróć uwagę na rekurencję w `Text` —
`(len as Int).write(out)` wywołuje implementację dla `Int`.

## Krok 3 — Implementacja dla krotki {#step-3-implement-for-a-tuple}

Protokoły komponują się z typami generycznymi:

```verum
implement<A: Serialize, B: Serialize> Serialize for (A, B) {
    fn write(&self, out: &mut SerializeBuf) {
        self.0.write(out);
        self.1.write(out);
    }
}
```

Teraz `(42, "hello")`, `(true, false)` oraz dowolna para, której składniki
same implementują `Serialize`, działają automatycznie.

## Krok 4 — Użycie protokołu {#step-4-use-the-protocol}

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

## Krok 5 — Implementacja dla `List<T>` {#step-5-implement-for-list}

```verum
implement<T: Serialize> Serialize for List<T> {
    fn write(&self, out: &mut SerializeBuf) {
        (self.len() as Int).write(out);        // prefiks długości
        for item in self.iter() {
            item.write(out);
        }
    }
}
```

Dzięki temu `List<Int>`, `List<Text>` i `List<(Bool, Int)>` wszystkie
się serializują — kompilator buduje właściwy łańcuch implementacji.

## Krok 6 — Generowanie przez derive dla typów użytkownika {#step-6-derive-for-user-types}

Dla naszego własnego protokołu `Serialize` w `src/serialize.vr`
implementacja dla rekordu składa implementacje pól w kolejności
deklaracji:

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

Ręczne pisanie takiego kodu powtarzalnego dla każdego rekordu byłoby
żmudne. Dla protokołu `core.base.serde.Serialize` z biblioteki
standardowej kompilator dostarcza wbudowane makro `@derive(Serialize)`:

```verum
mount core.base.serde.{Serialize as StdSerialize, Serializer};

@derive(Serialize)
type ApiUser is {
    id:    Int,
    name:  Text,
    admin: Bool,
};
```

Wbudowane `@derive(Serialize)` celuje w `core.base.serde.Serialize` —
generuje:

```verum
// Rozwinięte przez wbudowane @derive(Serialize):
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

Dla typów sumarycznych wbudowane `@derive(Serialize)` emituje znacznik
wariantu i ładunek poprzez interfejs serializatora. Ponieważ celuje ono w
`core.base.serde.Serialize` (a nie we własną metodę
`write(&mut SerializeBuf)`), wygenerowanie *własnego* protokołu
przewodowego takiego jak ten w krokach 1–5 wykorzystuje zdefiniowaną
przez użytkownika procedurę obsługi `@derive_macro("Name")`.

Zobacz [cookbook/write-a-derive](/pl/docs/cookbook/write-a-derive), jak
napisać własne makro derive — to ten sam mechanizm.

## Krok 7 — Dodanie drugiego protokołu (`Deserialize`) {#step-7-add-a-second-protocol-deserialize}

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

Oraz pełny cykl (round-trip):

```verum
implement Deserialize for Int {
    fn read(input: &mut DeserializeBuf) -> Result<Self, DeserializeError> {
        let b = input.read_bytes(8)?;
        Result.Ok(Int.from_le_bytes([b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7]]))
    }
}
```

## Krok 8 — Rozszerzanie protokołów (`extends`) {#step-8-protocol-extension-extends}

Łącz protokoły za pomocą `extends`:

```verum
public type Serde is protocol extends Serialize + Deserialize {};

// `extends` deklaruje wymaganie nadrzędnego superprotokołu; ta ogólna
// implementacja (blanket implementation) nadaje `Serde` każdemu typowi implementującemu oba protokoły.
implement<T: Serialize + Deserialize> Serde for T {}

fn roundtrip<T: Serde>(value: &T) -> Result<T, DeserializeError> {
    let mut out = SerializeBuf.new();
    value.write(&mut out);
    let mut input = DeserializeBuf.new(out.into_bytes());
    T.read(&mut input)
}
```

`Serde` to **protokół znacznikowy** — nie dodaje żadnych metod, a w
połączeniu z powyższą ogólną implementacją każdy typ implementujący zarówno
`Serialize`, jak i `Deserialize` spełnia ograniczenie `T: Serde`.
Przydatne, gdy na granicy modułu wymagamy całego cyklu serializacji i deserializacji.

## Krok 9 — Typy powiązane {#step-9-associated-types}

Dla protokołu wytwarzającego konkretny typ:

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

`Self.Output` w sygnaturze odwołuje się do typu wybranego przez
implementującego. Wywołanie `IntParser.parse(&"42")` daje
`Result<Int, IntParseError>` — system typów propaguje ten wybór.

## Krok 10 — Generyczne typy powiązane (GAT) {#step-10-generic-associated-types-gats}

Typ powiązany może sam przyjmować parametry, dzięki czemu implementujący
dostarcza *konstruktor* typu zamiast pojedynczego typu:

```verum
public type Wrapper is protocol {
    type Wrapped<T>;
    fn wrap<T>(&self, x: T) -> Self.Wrapped<T>;
};
```

Implementacja musi powiązać go z taką samą liczbą parametrów —
`type Wrapped<T> = List<T>;`, a nie `type Wrapped = List<Int>;`.

GAT-y to narzędzie do abstrakcji wyższego rodzaju. Zwróć uwagę, że czas
życia (lifetime) **nie** jest tutaj parametrem: `type Iter<'a>` parsuje
się poprawnie, ale adnotacje czasu życia są odrzucane przez moduł
sprawdzania typów, więc taki zapis deklaruje typ powiązany bez żadnych
parametrów. Zobacz
[language/protocols](/pl/docs/language/protocols#generic-associated-types-gats).

## Krok 11 — Specjalizacja {#step-11-specialisation}

Dla typów, w których bardziej szczegółowa implementacja jest szybsza,
użyj `@specialize`:

```verum
@specialize
implement Serialize for List<Byte> {
    fn write(&self, out: &mut SerializeBuf) {
        (self.len() as Int).write(out);
        out.push_bytes(self.as_slice());    // pojedyncze memcpy, bez wywołania dla każdego elementu
    }
}
```

Ogólne `implement<T: Serialize> Serialize for List<T>` nadal działa dla `List<Int>`
lub `List<Text>`; kompilator używa wyspecjalizowanej wersji wyłącznie
dla `List<Byte>`.

## Co zbudowałeś {#what-you-built}

Minimalny, ale prawdziwy framework serializacji:

- Protokoły `Serialize` / `Deserialize` dla konkretnego bufora bajtów.
- Implementacje dla typów prymitywnych, krotek, `List<T>` i rekordów użytkownika, a także sposób, w jaki wbudowane `@derive(Serialize)` celuje w `core.base.serde.Serialize`.
- `Serde` jako protokół znacznikowy rozszerzający oba powyższe.
- Typy powiązane (`Parser.Output`).
- Specjalizacja dla `List<Byte>`.

A po drodze poznałeś:

- Definicje i implementacje protokołów.
- Parametry generyczne ograniczone protokołami.
- Rozszerzanie protokołów przez `extends`.
- Rekurencyjne wywołania protokołów (`Text` wywołuje impl dla `Int`).
- Mechanizm derive przez `@derive(...)`.

## Co przeczytać dalej {#what-to-read-next}

- **[language/protocols](/pl/docs/language/protocols)** — GAT-y,
  ograniczenia negatywne, specjalizacja, spójność (coherence).
- **[language/generics](/pl/docs/language/generics)** — parametry typowe,
  ograniczenia, HKT.
- **[cookbook/write-a-derive](/pl/docs/cookbook/write-a-derive)** — jak
  napisać własne makro `@derive(...)`.
- **[language/metaprogramming](/pl/docs/language/meta/overview)** —
  podstawy `meta fn` / `quote` stojące za derive.
- **[`stdlib/base`](/pl/docs/stdlib/base)** — protokoły dostarczane
  przez bibliotekę standardową (Eq, Ord, Hash, Clone, Display, Debug,
  Default itd.).
