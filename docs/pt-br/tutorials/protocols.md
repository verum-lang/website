---
sidebar_position: 11
title: Protocolos
description: Construa um pequeno framework Serialize/Deserialize e aprenda na prática o sistema de interfaces de Verum.
locale: "pt-br"
canonicalId: "tutorials/protocols"
canonicalSha256: "33dc0835eb1dad6f"
slug: "/pt-br/docs/tutorials/protocols"
---

# Tutorial: Protocolos {#tutorial-protocols}

Protocolos são as interfaces de Verum — equivalentes às traits de Rust ou
às type classes de Haskell. Este tutorial constrói um **pequeno framework
de serialização** do zero: defina o protocolo, implemente-o para tipos
fundamentais, derive-o para tipos do usuário e veja como genéricos +
restrições de protocolo se compõem.

**Tempo: 45 minutos.**

**Pré-requisitos:** genéricos (do
[tour pela linguagem](/pt-br/docs/getting-started/tour)), correspondência de padrões básica.

## Passo 1 — Defina o protocolo {#step-1-define-the-protocol}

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

O único trabalho de uma implementação de `Serialize` é escrever seus bytes
no buffer. A API do buffer é concreta (sem parâmetro genérico sobre a saída)
por simplicidade; um framework real usaria um protocolo `Write`. Chegaremos
lá.

## Passo 2 — Implemente para primitivos {#step-2-implement-for-primitives}

```verum
// src/impls.vr
mount self.serialize.*;

implement Serialize for Int {
    fn write(&self, out: &mut SerializeBuf) {
        let bytes = self.to_le_bytes();       // little-endian, 8 bytes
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
        (len as Int).write(out);              // prefixo de tamanho
        out.push_bytes(bytes);
    }
}
```

Cada implementação é uma receita. Observe a recursão em `Text` —
`(len as Int).write(out)` chama a implementação de `Int`.

## Passo 3 — Implemente para uma tupla {#step-3-implement-for-a-tuple}

Protocolos se compõem com genéricos:

```verum
implement<A: Serialize, B: Serialize> Serialize for (A, B) {
    fn write(&self, out: &mut SerializeBuf) {
        self.0.write(out);
        self.1.write(out);
    }
}
```

Agora `(42, "hello")`, `(true, false)` e qualquer par cujos componentes
sejam eles próprios `Serialize` funcionam automaticamente.

## Passo 4 — Use o protocolo {#step-4-use-the-protocol}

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

## Passo 5 — Implemente para `List<T>` {#step-5-implement-for-list}

```verum
implement<T: Serialize> Serialize for List<T> {
    fn write(&self, out: &mut SerializeBuf) {
        (self.len() as Int).write(out);        // prefixo de tamanho
        for item in self.iter() {
            item.write(out);
        }
    }
}
```

Com isso, `List<Int>`, `List<Text>` e `List<(Bool, Int)>` todos serializam —
o compilador constrói a cadeia de implementações correta.

## Passo 6 — Derive para tipos do usuário {#step-6-derive-for-user-types}

Para o nosso protocolo personalizado `Serialize` em `src/serialize.vr`,
implementá-lo para um registro compõe as implementações dos campos na
ordem de declaração:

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

Escrever esse código repetitivo manualmente para cada registro seria
tedioso. Para o protocolo `core.base.serde.Serialize` da biblioteca padrão,
o compilador inclui uma macro embutida `@derive(Serialize)`:

```verum
mount core.base.serde.{Serialize as StdSerialize, Serializer};

@derive(Serialize)
type ApiUser is {
    id:    Int,
    name:  Text,
    admin: Bool,
};
```

O `@derive(Serialize)` embutido tem como alvo `core.base.serde.Serialize`
— ele gera:

```verum
// Expandido pelo @derive(Serialize) embutido:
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

Para tipos soma, o `@derive(Serialize)` embutido emite a etiqueta da
variante e a carga útil por meio da interface do serializador. Como ele tem
como alvo `core.base.serde.Serialize` (e não um método personalizado
`write(&mut SerializeBuf)`), derivar um protocolo de transmissão
*personalizado* como o dos Passos 1–5 usa um manipulador
`@derive_macro("Name")` definido pelo usuário.

Veja [cookbook/write-a-derive](/pt-br/docs/cookbook/write-a-derive) para
saber como escrever sua própria macro derive — é o mesmo mecanismo.

## Passo 7 — Adicione um segundo protocolo (`Deserialize`) {#step-7-add-a-second-protocol-deserialize}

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

E a ida e volta (round-trip):

```verum
implement Deserialize for Int {
    fn read(input: &mut DeserializeBuf) -> Result<Self, DeserializeError> {
        let b = input.read_bytes(8)?;
        Result.Ok(Int.from_le_bytes([b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7]]))
    }
}
```

## Passo 8 — Extensão de protocolo (`extends`) {#step-8-protocol-extension-extends}

Combine protocolos com `extends`:

```verum
public type Serde is protocol extends Serialize + Deserialize {};

// `extends` declara o requisito ascendente de superprotocolo; esta implementação
// genérica (blanket) concede `Serde` a todo tipo que implemente ambos.
implement<T: Serialize + Deserialize> Serde for T {}

fn roundtrip<T: Serde>(value: &T) -> Result<T, DeserializeError> {
    let mut out = SerializeBuf.new();
    value.write(&mut out);
    let mut input = DeserializeBuf.new(out.into_bytes());
    T.read(&mut input)
}
```

`Serde` é um **protocolo marcador** — ele não adiciona métodos e, combinado
com a implementação genérica acima, qualquer tipo que implemente tanto
`Serialize` quanto `Deserialize` satisfaz `T: Serde`. Útil para exigir a
ida e volta completa em uma fronteira.

## Passo 9 — Tipos associados {#step-9-associated-types}

Para um protocolo que produz um tipo específico:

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

`Self.Output` na assinatura referencia o tipo escolhido pelo implementador.
Chamar `IntParser.parse(&"42")` fornece `Result<Int, IntParseError>` — o
sistema de tipos propaga a escolha.

## Passo 10 — Tipos associados genéricos (GATs) {#step-10-generic-associated-types-gats}

Um tipo associado pode ele próprio receber parâmetros, de modo que o
implementador fornece um *construtor* de tipos em vez de um único tipo:

```verum
public type Wrapper is protocol {
    type Wrapped<T>;
    fn wrap<T>(&self, x: T) -> Self.Wrapped<T>;
};
```

A implementação deve vinculá-lo com o mesmo número de parâmetros —
`type Wrapped<T> = List<T>;`, e não `type Wrapped = List<Int>;`.

GATs são a ferramenta para abstrações de ordem superior. Observe que um
tempo de vida (lifetime) **não** é um parâmetro aqui: `type Iter<'a>` faz
o parsing, mas anotações de lifetime são descartadas pelo verificador, de
forma que essa escrita declara um tipo associado sem parâmetro algum. Veja
[language/protocols](/pt-br/docs/language/protocols#generic-associated-types-gats).

## Passo 11 — Especialização {#step-11-specialisation}

Para tipos nos quais uma implementação mais específica é mais rápida, use
`@specialize`:

```verum
@specialize
implement Serialize for List<Byte> {
    fn write(&self, out: &mut SerializeBuf) {
        (self.len() as Int).write(out);
        out.push_bytes(self.as_slice());    // único memcpy, sem chamada por item
    }
}
```

O `implement<T: Serialize> Serialize for List<T>` genérico continua funcionando para
`List<Int>` ou `List<Text>`; o compilador usa a versão especializada apenas
para `List<Byte>`.

## O que você construiu {#what-you-built}

Um framework de serialização minimalista, porém real:

- Protocolos `Serialize` / `Deserialize` para um buffer concreto de bytes.
- Implementações para primitivos, tuplas, `List<T>` e registros de usuário, além de como o `@derive(Serialize)` embutido tem como alvo `core.base.serde.Serialize`.
- `Serde` como um protocolo marcador que estende ambos.
- Tipos associados (`Parser.Output`).
- Especialização para `List<Byte>`.

E ao longo do caminho, você viu:

- Definições e implementações de protocolos.
- Parâmetros genéricos restritos por protocolos.
- Extensão de protocolo com `extends`.
- Chamadas recursivas de protocolo (`Text` chama a implementação de `Int`).
- Mecanismo de derivação via `@derive(...)`.

## O que ler a seguir {#what-to-read-next}

- **[language/protocols](/pt-br/docs/language/protocols)** — GATs,
  restrições negativas, especialização, coerência.
- **[language/generics](/pt-br/docs/language/generics)** — parâmetros de
  tipo, restrições, HKTs.
- **[cookbook/write-a-derive](/pt-br/docs/cookbook/write-a-derive)** — como
  escrever sua própria macro `@derive(...)`.
- **[language/metaprogramming](/pt-br/docs/language/meta/overview)** —
  a base `meta fn` / `quote` de derive.
- **[`stdlib/base`](/pt-br/docs/stdlib/base)** — os protocolos que a
  biblioteca padrão inclui (Eq, Ord, Hash, Clone, Display, Debug, Default, etc.).
