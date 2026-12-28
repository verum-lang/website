---
sidebar_position: 11
title: Протоколы
description: Создайте небольшой фреймворк Serialize/Deserialize и изучите систему интерфейсов Verum на практике.
locale: "ru"
canonicalId: "tutorials/protocols"
canonicalSha256: "33dc0835eb1dad6f"
slug: "/ru/docs/tutorials/protocols"
---

# Руководство: протоколы {#tutorial-protocols}

Протоколы — это интерфейсы Verum, аналогичные трейтам Rust или
классам типов Haskell. В этом руководстве мы с нуля создадим **небольшой
фреймворк сериализации**: объявим протокол, реализуем его для базовых
типов, выведем для пользовательских типов и посмотрим, как сочетаются обобщения и ограничения
протоколов.

**Время: 45 минут.**

**Предварительные требования:** обобщения (из
[обзора языка](/ru/docs/getting-started/tour)), базовое сопоставление с образцом.

## Шаг 1 — Объявите протокол {#step-1-define-the-protocol}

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

Единственная задача реализации `Serialize` — записать свои байты в
буфер. API буфера здесь конкретный (без обобщения над выводом) для
простоты; настоящий фреймворк использовал бы протокол `Write`. Мы до этого
дойдём.

## Шаг 2 — Реализуйте для примитивов {#step-2-implement-for-primitives}

```verum
// src/impls.vr
mount self.serialize.*;

implement Serialize for Int {
    fn write(&self, out: &mut SerializeBuf) {
        let bytes = self.to_le_bytes();       // little-endian, 8 байт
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
        (len as Int).write(out);              // префикс длины
        out.push_bytes(bytes);
    }
}
```

Каждая реализация — это рецепт. Обратите внимание на рекурсию в `Text`:
`(len as Int).write(out)` вызывает реализацию для `Int`.

## Шаг 3 — Реализуйте для кортежа {#step-3-implement-for-a-tuple}

Протоколы компонуются с обобщениями:

```verum
implement<A: Serialize, B: Serialize> Serialize for (A, B) {
    fn write(&self, out: &mut SerializeBuf) {
        self.0.write(out);
        self.1.write(out);
    }
}
```

Теперь `(42, "hello")`, `(true, false)` и любая пара, чьи компоненты
сами реализуют `Serialize`, работают автоматически.

## Шаг 4 — Используйте протокол {#step-4-use-the-protocol}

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

## Шаг 5 — Реализуйте для `List<T>` {#step-5-implement-for-list}

```verum
implement<T: Serialize> Serialize for List<T> {
    fn write(&self, out: &mut SerializeBuf) {
        (self.len() as Int).write(out);        // префикс длины
        for item in self.iter() {
            item.write(out);
        }
    }
}
```

Благодаря этому `List<Int>`, `List<Text>` и `List<(Bool, Int)>` успешно
сериализуются — компилятор выстраивает нужную цепочку реализаций.

## Шаг 6 — Автовывод для пользовательских типов {#step-6-derive-for-user-types}

Для нашего пользовательского протокола `Serialize` в `src/serialize.vr`
реализация для записи компонует реализации полей в порядке их объявления:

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

Писать этот шаблонный код вручную для каждой записи было бы утомительно.
Для протокола `core.base.serde.Serialize` из стандартной библиотеки
компилятор поставляет встроенный макрос `@derive(Serialize)`:

```verum
mount core.base.serde.{Serialize as StdSerialize, Serializer};

@derive(Serialize)
type ApiUser is {
    id:    Int,
    name:  Text,
    admin: Bool,
};
```

Встроенный `@derive(Serialize)` нацелен на `core.base.serde.Serialize` — он
генерирует следующий код:

```verum
// Раскрыто встроенным @derive(Serialize):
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

Для суммарных типов встроенный `@derive(Serialize)` выводит тег варианта и
полезную нагрузку через интерфейс сериализатора. Поскольку он нацелен на
`core.base.serde.Serialize` (а не на пользовательский метод
`write(&mut SerializeBuf)`), автовывод для *пользовательского* сетевого
протокола вроде описанного в шагах 1–5 выполняется с помощью
пользовательского обработчика `@derive_macro("Name")`.

О том, как написать собственный макрос автовывода, см. в
[cookbook/write-a-derive](/ru/docs/cookbook/write-a-derive) — там используется
тот же механизм.

## Шаг 7 — Добавьте второй протокол (`Deserialize`) {#step-7-add-a-second-protocol-deserialize}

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

И обратное чтение (round-trip):

```verum
implement Deserialize for Int {
    fn read(input: &mut DeserializeBuf) -> Result<Self, DeserializeError> {
        let b = input.read_bytes(8)?;
        Result.Ok(Int.from_le_bytes([b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7]]))
    }
}
```

## Шаг 8 — Расширение протоколов (`extends`) {#step-8-protocol-extension-extends}

Объединяйте протоколы с помощью `extends`:

```verum
public type Serde is protocol extends Serialize + Deserialize {};

// `extends` объявляет восходящее требование надпротокола; эта покрывающая
// реализация предоставляет `Serde` каждому типу, реализующему оба протокола.
implement<T: Serialize + Deserialize> Serde for T {}

fn roundtrip<T: Serde>(value: &T) -> Result<T, DeserializeError> {
    let mut out = SerializeBuf.new();
    value.write(&mut out);
    let mut input = DeserializeBuf.new(out.into_bytes());
    T.read(&mut input)
}
```

`Serde` — это **маркерный протокол**: он не добавляет методов, а в паре с
приведённой выше покрывающей реализацией любой тип, реализующий и `Serialize`,
и `Deserialize`, удовлетворяет ограничению `T: Serde`. Удобно, когда на границе
модуля нужно потребовать полную поддержку сериализации в обе стороны.

## Шаг 9 — Ассоциированные типы {#step-9-associated-types}

Для протокола, который порождает конкретный тип:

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

`Self.Output` в сигнатуре ссылается на тип, выбранный реализацией.
Вызов `IntParser.parse(&"42")` даёт `Result<Int, IntParseError>`
— система типов распространяет этот выбор дальше.

## Шаг 10 — Обобщённые ассоциированные типы (GAT) {#step-10-generic-associated-types-gats}

Ассоциированный тип сам может принимать параметры, позволяя реализации
предоставлять *конструктор* типов, а не один конкретный тип:

```verum
public type Wrapper is protocol {
    type Wrapped<T>;
    fn wrap<T>(&self, x: T) -> Self.Wrapped<T>;
};
```

Реализация должна связывать его с тем же количеством параметров —
`type Wrapped<T> = List<T>;`, а не `type Wrapped = List<Int>;`.

GAT — это инструмент для абстракций высшего порядка. Обратите внимание, что время жизни
**не** является здесь параметром: `type Iter<'a>` разбирается парсером, но аннотации
времени жизни отбрасываются проверяющим, поэтому такая запись объявляет
ассоциированный тип вообще без параметров. См.
[language/protocols](/ru/docs/language/protocols#generic-associated-types-gats).

## Шаг 11 — Специализация {#step-11-specialisation}

Для типов, где более конкретная реализация работает быстрее, используйте
`@specialize`:

```verum
@specialize
implement Serialize for List<Byte> {
    fn write(&self, out: &mut SerializeBuf) {
        (self.len() as Int).write(out);
        out.push_bytes(self.as_slice());    // один memcpy, без поштучных вызовов
    }
}
```

Обобщённая реализация `implement<T: Serialize> Serialize for List<T>` по-прежнему работает для
`List<Int>` или `List<Text>`; компилятор использует специализированную
версию только для `List<Byte>`.

## Что вы построили {#what-you-built}

Минимальный, но рабочий фреймворк сериализации:

- Протоколы `Serialize` / `Deserialize` для конкретного байтового буфера.
- Реализации для примитивов, кортежей, `List<T>` и пользовательских записей,
  а также как встроенный `@derive(Serialize)` работает с `core.base.serde.Serialize`.
- `Serde` как маркерный протокол, расширяющий оба.
- Ассоциированные типы (`Parser.Output`).
- Специализацию для `List<Byte>`.

И по пути вы познакомились со следующими возможностями:

- Определения и реализации протоколов.
- Обобщённые параметры, ограниченные протоколами.
- Расширение протоколов с помощью `extends`.
- Рекурсивные вызовы протоколов (`Text` вызывает реализацию для `Int`).
- Механизм автовывода через `@derive(...)`.

## Что читать дальше {#what-to-read-next}

- **[language/protocols](/ru/docs/language/protocols)** — GAT, отрицательные
  ограничения, специализация, когерентность.
- **[language/generics](/ru/docs/language/generics)** — параметры типов,
  ограничения, HKT.
- **[cookbook/write-a-derive](/ru/docs/cookbook/write-a-derive)** — как
  написать собственный макрос `@derive(...)`.
- **[language/metaprogramming](/ru/docs/language/meta/overview)** —
  основа автовывода на базе `meta fn` / `quote`.
- **[`stdlib/base`](/ru/docs/stdlib/base)** — протоколы, поставляемые в стандартной
  библиотеке (Eq, Ord, Hash, Clone, Display, Debug, Default и др.).
