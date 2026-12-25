---
sidebar_position: 11
title: Protocolli
description: Crea un piccolo framework Serialize/Deserialize e impara sul campo il sistema di interfacce di Verum.
locale: "it"
canonicalId: "tutorials/protocols"
canonicalSha256: "5c46c5452d3eeac2"
slug: "/it/docs/tutorials/protocols"
---

# Tutorial: Protocolli {#tutorial-protocols}

I protocolli sono le interfacce di Verum — equivalenti ai trait di Rust
o alle type class di Haskell. Questo tutorial costruisce da zero un
**piccolo framework di serializzazione**: definiremo il protocollo, lo
implementeremo per i tipi core, lo deriveremo per i tipi utente e
vedremo come i generici e i vincoli sui protocolli si compongono tra
loro.

**Tempo: 45 minuti.**

**Prerequisiti:** generici (dal
[tour del linguaggio](/it/docs/getting-started/tour)), pattern matching
di base.

## Passo 1 — Definire il protocollo {#step-1-define-the-protocol}

```verum
// src/serialize.vr
public type Serialize is protocol {
    fn write(&self, out: &mut SerializeBuf);
}

public type SerializeBuf is { bytes: List<Byte> };

implement SerializeBuf {
    public fn new() -> Self {
        Self { bytes: List.new() }
    }

    public fn push_byte(&mut self, b: Byte) {
        self.bytes.push(b);
    }

    public fn push_bytes(&mut self, b: &[Byte]) {
        self.bytes.extend(b);
    }

    public fn into_bytes(self) -> List<Byte> {
        self.bytes
    }
}
```

L'unico compito di un'implementazione di `Serialize` è scrivere i propri
byte nel buffer. Per semplicità l'API del buffer è concreta (non
generica sull'output); un framework reale userebbe un protocollo `Write`.
Ci arriveremo.

## Passo 2 — Implementare per i tipi primitivi {#step-2-implement-for-primitives}

```verum
// src/impls.vr
mount .self.serialize.*;

implement Serialize for Int {
    fn write(&self, out: &mut SerializeBuf) {
        let bytes = self.to_le_bytes();       // little-endian, 8 byte
        out.push_bytes(&bytes);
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
        (len as Int).write(out);              // prefisso di lunghezza
        out.push_bytes(bytes);
    }
}
```

Ogni implementazione è una ricetta. Nota la ricorsione in `Text`:
`(len as Int).write(out)` chiama l'implementazione per `Int`.

## Passo 3 — Implementare per una tupla {#step-3-implement-for-a-tuple}

I protocolli si compongono con i generici:

```verum
implement<A: Serialize, B: Serialize> Serialize for (A, B) {
    fn write(&self, out: &mut SerializeBuf) {
        self.0.write(out);
        self.1.write(out);
    }
}
```

Ora `(42, "hello")`, `(true, false)` e qualsiasi coppia i cui componenti
implementino a loro volta `Serialize` funzionano automaticamente.

## Passo 4 — Usare il protocollo {#step-4-use-the-protocol}

```verum
// src/main.vr
mount .self.serialize.*;
mount .self.impls.*;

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
wrote 26 bytes: [42, 0, 0, 0, 0, 0, 0, 0, 5, 0, 0, 0, 0, 0, 0, 0, 104, 101, 108, 108, 111, 1, 100, 0, 0, 0, 0, 0, 0, 0]
```

## Passo 5 — Implementare per `List<T>` {#step-5-implement-for-list}

```verum
implement<T: Serialize> Serialize for List<T> {
    fn write(&self, out: &mut SerializeBuf) {
        (self.len() as Int).write(out);        // prefisso di lunghezza
        for item in self.iter() {
            item.write(out);
        }
    }
}
```

In questo modo `List<Int>`, `List<Text>` e `List<(Bool, Int)>` vengono
tutti serializzati: il compilatore costruisce la catena di
implementazioni corretta.

## Passo 6 — Derivare per i tipi utente {#step-6-derive-for-user-types}

Scrivere `Serialize` per ogni record sarebbe noioso. Usa
`@derive(Serialize)` per farlo generare dal compilatore:

```verum
@derive(Serialize)
type User is {
    id:    Int,
    name:  Text,
    admin: Bool,
};

fn main() {
    let u = User { id: 42, name: "Alice", admin: true };
    let mut out = SerializeBuf.new();
    u.write(&mut out);
    print(f"{out.into_bytes().len()} bytes");
}
```

`@derive(Serialize)` sintetizza l'implementazione ovvia: scrive ogni
campo nell'ordine di dichiarazione. Per le varianti, la derivazione
scrive anche un byte di tag per il discriminante.

Consulta [cookbook/write-a-derive](/it/docs/cookbook/write-a-derive) per
vedere come scrivere una propria macro derive — il meccanismo è lo
stesso.

## Passo 7 — Aggiungere un secondo protocollo (`Deserialize`) {#step-7-add-a-second-protocol-deserialize}

```verum
public type Deserialize is protocol {
    fn read(input: &mut DeserializeBuf) -> Result<Self, DeserializeError>;
}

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

E il percorso inverso (round-trip):

```verum
implement Deserialize for Int {
    fn read(input: &mut DeserializeBuf) -> Result<Self, DeserializeError> {
        let bytes = input.read_bytes(8)?;
        Result.Ok(Int.from_le_bytes(bytes.try_into().unwrap()))
    }
}
```

## Passo 8 — Estensione dei protocolli (`extends`) {#step-8-protocol-extension-extends}

Combina i protocolli con `extends`:

```verum
public type Serde is protocol extends Serialize + Deserialize {
    // Qualsiasi tipo che implementa sia Serialize sia Deserialize
    // implementa automaticamente anche Serde.
}

fn roundtrip<T: Serde>(value: &T) -> Result<T, DeserializeError> {
    let mut out = SerializeBuf.new();
    value.write(&mut out);
    let mut input = DeserializeBuf.new(out.into_bytes());
    T.read(&mut input)
}
```

`Serde` è un **protocollo marcatore** (marker protocol): non aggiunge
metodi, ma qualsiasi tipo che implementi sia `Serialize` sia
`Deserialize` lo ottiene gratuitamente. Utile per richiedere l'intero
ciclo di andata e ritorno a un confine di API.

## Passo 9 — Tipi associati {#step-9-associated-types}

Per un protocollo che produce un tipo specifico:

```verum
public type Parser is protocol {
    type Output;
    fn parse(&self, input: &Text) -> Result<Self.Output, ParseError>;
}

type IntParser is ();

implement Parser for IntParser {
    type Output = Int;
    fn parse(&self, input: &Text) -> Result<Int, ParseError> {
        input.trim().parse_int().ok_or(ParseError.InvalidInt)
    }
}
```

`Self.Output` nella firma fa riferimento al tipo scelto da chi
implementa il protocollo. Usando `IntParser.parse("42")` ottieni
`Result<Int, ParseError>`: il sistema di tipi propaga la scelta.

## Passo 10 — Tipi associati generici (GAT) {#step-10-generic-associated-types-gats}

Un tipo associato può a sua volta accettare parametri, cosicché chi
implementa fornisce un *costruttore* di tipo anziché un singolo tipo:

```verum
public type Wrapper is protocol {
    type Wrapped<T>;
    fn wrap<T>(&self, x: T) -> Self.Wrapped<T>;
};
```

L'implementazione deve vincolarlo con lo stesso numero di parametri:
`type Wrapped<T> = List<T>;`, non `type Wrapped = List<Int>;`.

I GAT sono lo strumento per le astrazioni higher-kinded. Nota che un
lifetime **non** è un parametro in questo contesto: `type Iter<'a>` viene
accettato dal parser, ma le annotazioni di lifetime vengono scartate dal
type checker, quindi quella sintassi dichiara un tipo associato privo di
parametri. Consulta
[language/protocols](/it/docs/language/protocols#generic-associated-types-gats).

## Passo 11 — Specializzazione {#step-11-specialisation}

Per i tipi in cui un'implementazione più specifica è più veloce, usa
`@specialize`:

```verum
@specialize
implement Serialize for List<Byte> {
    fn write(&self, out: &mut SerializeBuf) {
        (self.len() as Int).write(out);
        out.push_bytes(self.as_slice());    // singola memcpy, nessuna chiamata per elemento
    }
}
```

La versione generica `implement<T: Serialize> for List<T>` continua a
funzionare per `List<Int>` o `List<Text>`; il compilatore usa la
versione specializzata solo per `List<Byte>`.

## Cosa hai costruito {#what-you-built}

Un framework di serializzazione minimale ma concreto:

- Protocolli `Serialize` / `Deserialize`.
- Implementazioni per primitivi, tuple, `List<T>`.
- `@derive(Serialize)` sui tipi utente.
- `Serde` come protocollo marcatore che estende entrambi.
- Tipi associati (`Parser.Output`).
- Specializzazione per `List<Byte>`.

E lungo il percorso hai visto:

- Definizioni e implementazioni di protocolli.
- Parametri generici vincolati da protocolli.
- Estensione di protocolli con `extends`.
- Chiamate ricorsive di protocolli (`Text` chiama l'impl per `Int`).
- Meccanismo di derivazione tramite `@derive(...)`.

## Cosa leggere dopo {#what-to-read-next}

- **[language/protocols](/it/docs/language/protocols)** — GAT, vincoli
  negativi, specializzazione, coerenza.
- **[language/generics](/it/docs/language/generics)** — parametri di
  tipo, vincoli, HKT.
- **[cookbook/write-a-derive](/it/docs/cookbook/write-a-derive)** — come
  scrivere una propria macro `@derive(...)`.
- **[language/metaprogramming](/it/docs/language/meta/overview)** —
  le basi `meta fn` / `quote` della derivazione.
- **[`stdlib/base`](/it/docs/stdlib/base)** — i protocolli forniti dalla
  libreria standard (Eq, Ord, Hash, Clone, Display, Debug, Default, ecc.).
