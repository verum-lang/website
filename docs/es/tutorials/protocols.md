---
sidebar_position: 11
title: Protocolos
description: Construye un pequeño marco Serialize/Deserialize y aprende de forma práctica el sistema de interfaces de Verum.
locale: "es"
canonicalId: "tutorials/protocols"
canonicalSha256: "33dc0835eb1dad6f"
slug: "/es/docs/tutorials/protocols"
---

# Tutorial: Protocolos {#tutorial-protocols}

Los protocolos son las interfaces de Verum — equivalentes a los traits de Rust o
a las clases de tipos de Haskell. Este tutorial construye un **pequeño marco de
serialización** desde cero: define el protocolo, impleméntalo para tipos básicos,
derívalo para tipos de usuario y observa cómo se componen los genéricos y las restricciones
de protocolo.

**Tiempo: 45 minutos.**

**Prerrequisitos:** genéricos (del
[recorrido por el lenguaje](/es/docs/getting-started/tour)), coincidencia de patrones básica.

## Paso 1 — Define el protocolo {#step-1-define-the-protocol}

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

La única tarea de una implementación de `Serialize` es escribir sus bytes en
el búfer. La API del búfer es concreta (sin genérico sobre la salida) por
simplicidad; un marco real usaría un protocolo `Write`. Llegaremos a
eso.

## Paso 2 — Implementa para tipos primitivos {#step-2-implement-for-primitives}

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
        (len as Int).write(out);              // prefijo de longitud
        out.push_bytes(bytes);
    }
}
```

Cada implementación es una receta. Observa la recursión en `Text`:
`(len as Int).write(out)` llama a la implementación de `Int`.

## Paso 3 — Implementa para una tupla {#step-3-implement-for-a-tuple}

Los protocolos se componen con genéricos:

```verum
implement<A: Serialize, B: Serialize> Serialize for (A, B) {
    fn write(&self, out: &mut SerializeBuf) {
        self.0.write(out);
        self.1.write(out);
    }
}
```

Ahora `(42, "hello")`, `(true, 100)` y cualquier par cuyos componentes
implementen `Serialize` funcionan automáticamente.

## Paso 4 — Usa el protocolo {#step-4-use-the-protocol}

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

## Paso 5 — Implementa para `List<T>` {#step-5-implement-for-list}

```verum
implement<T: Serialize> Serialize for List<T> {
    fn write(&self, out: &mut SerializeBuf) {
        (self.len() as Int).write(out);        // prefijo de longitud
        for item in self.iter() {
            item.write(out);
        }
    }
}
```

Con esto, `List<Int>`, `List<Text>` y `List<(Bool, Int)>` se serializan todos:
el compilador construye la cadena de implementaciones adecuada.

## Paso 6 — Deriva para tipos de usuario {#step-6-derive-for-user-types}

Para nuestro protocolo personalizado `Serialize` en `src/serialize.vr`,
implementarlo para un registro compone las implementaciones de los campos en
orden de declaración:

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

Escribir ese código repetitivo a mano para cada registro sería tedioso. Para
el protocolo `core.base.serde.Serialize` de la biblioteca estándar, el
compilador incluye una macro integrada `@derive(Serialize)`:

```verum
mount core.base.serde.{Serialize as StdSerialize, Serializer};

@derive(Serialize)
type ApiUser is {
    id:    Int,
    name:  Text,
    admin: Bool,
};
```

La macro integrada `@derive(Serialize)` apunta a `core.base.serde.Serialize`
— genera:

```verum
// Expandido por la macro integrada @derive(Serialize):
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

Para tipos suma, la macro integrada `@derive(Serialize)` emite la etiqueta de
variante y la carga útil mediante la interfaz del serializador. Como apunta a
`core.base.serde.Serialize` (y no a un método personalizado
`write(&mut SerializeBuf)`), derivar un protocolo de cable *personalizado* como
el de los Pasos 1–5 usa un manejador `@derive_macro("Name")` definido por el usuario.

Consulta [cookbook/write-a-derive](/es/docs/cookbook/write-a-derive) para ver cómo
escribir tu propia macro de derivación: es la misma maquinaria.

## Paso 7 — Añade un segundo protocolo (`Deserialize`) {#step-7-add-a-second-protocol-deserialize}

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

Y el viaje de ida y vuelta:

```verum
implement Deserialize for Int {
    fn read(input: &mut DeserializeBuf) -> Result<Self, DeserializeError> {
        let b = input.read_bytes(8)?;
        Result.Ok(Int.from_le_bytes([b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7]]))
    }
}
```

## Paso 8 — Extensión de protocolos (`extends`) {#step-8-protocol-extension-extends}

Combina protocolos con `extends`:

```verum
public type Serde is protocol extends Serialize + Deserialize {};

// `extends` declara el requisito ascendente de superprotocolo; esta
// implementación general otorga `Serde` a todo tipo que implemente ambos.
implement<T: Serialize + Deserialize> Serde for T {}

fn roundtrip<T: Serde>(value: &T) -> Result<T, DeserializeError> {
    let mut out = SerializeBuf.new();
    value.write(&mut out);
    let mut input = DeserializeBuf.new(out.into_bytes());
    T.read(&mut input)
}
```

`Serde` es un **protocolo marcador**: no añade métodos y, junto con la
implementación general anterior, cualquier tipo que implemente tanto `Serialize`
como `Deserialize` satisface `T: Serde`. Resulta útil para exigir todo el ciclo
de ida y vuelta en una frontera.

## Paso 9 — Tipos asociados {#step-9-associated-types}

Para un protocolo que produce un tipo específico:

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

`Self.Output` en la firma hace referencia al tipo elegido por el implementador.
Llamar a `IntParser.parse(&"42")` te da `Result<Int, IntParseError>`:
el sistema de tipos propaga la elección.

## Paso 10 — Tipos asociados genéricos (GAT) {#step-10-generic-associated-types-gats}

Un tipo asociado puede tomar parámetros a su vez, de modo que el implementador
proporciona un *constructor* de tipos en lugar de un único tipo:

```verum
public type Wrapper is protocol {
    type Wrapped<T>;
    fn wrap<T>(&self, x: T) -> Self.Wrapped<T>;
};
```

La implementación debe vincularlo con el mismo número de parámetros:
`type Wrapped<T> = List<T>;`, no `type Wrapped = List<Int>;`.

Los GAT son la herramienta para abstracciones de orden superior. Ten en cuenta que una duración de vida
**no** es un parámetro aquí: `type Iter<'a>` se analiza sintácticamente, pero las anotaciones
de duración de vida son descartadas por el verificador, por lo que esa escritura declara un
tipo asociado sin ningún parámetro. Consulta
[language/protocols](/es/docs/language/protocols#generic-associated-types-gats).

## Paso 11 — Especialización {#step-11-specialisation}

Para tipos en los que una implementación más específica resulta más rápida, usa
`@specialize`:

```verum
@specialize
implement Serialize for List<Byte> {
    fn write(&self, out: &mut SerializeBuf) {
        (self.len() as Int).write(out);
        out.push_bytes(self.as_slice());    // un solo memcpy, sin llamada por elemento
    }
}
```

El `implement<T: Serialize> Serialize for List<T>` genérico sigue funcionando para
`List<Int>` o `List<Text>`; el compilador usa la versión especializada
solo para `List<Byte>`.

## Lo que construiste {#what-you-built}

Un marco de serialización minimalista pero real:

- Protocolos `Serialize` / `Deserialize` para un búfer de bytes concreto.
- Implementaciones para primitivos, tuplas, `List<T>` y registros de usuario, además de cómo apunta `@derive(Serialize)` integrado a `core.base.serde.Serialize`.
- `Serde` como protocolo marcador que extiende a ambos.
- Tipos asociados (`Parser.Output`).
- Especialización para `List<Byte>`.

Y en el camino viste:

- Definiciones e implementaciones de protocolos.
- Parámetros genéricos acotados por protocolos.
- Extensión de protocolos con `extends`.
- Llamadas recursivas a protocolos (`Text` llama a la implementación de `Int`).
- Maquinaria de derivación mediante `@derive(...)`.

## Qué leer a continuación {#what-to-read-next}

- **[language/protocols](/es/docs/language/protocols)** — GAT, restricciones
  negativas, especialización, coherencia.
- **[language/generics](/es/docs/language/generics)** — parámetros de tipo,
  restricciones, HKT.
- **[cookbook/write-a-derive](/es/docs/cookbook/write-a-derive)** — cómo
  escribir tu propia macro `@derive(...)`.
- **[language/metaprogramming](/es/docs/language/meta/overview)** —
  la base de `meta fn` / `quote` para `derive`.
- **[`stdlib/base`](/es/docs/stdlib/base)** — los protocolos que incluye la
  biblioteca estándar (Eq, Ord, Hash, Clone, Display, Debug, Default, etc.).
