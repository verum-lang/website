---
sidebar_position: 11
title: Протоколи
description: Створіть невеликий фреймворк Serialize/Deserialize й опануйте систему інтерфейсів Verum на практиці.
locale: "uk"
canonicalId: "tutorials/protocols"
canonicalSha256: "33dc0835eb1dad6f"
slug: "/uk/docs/tutorials/protocols"
---

# Посібник: Протоколи {#tutorial-protocols}

Протоколи — це інтерфейси у Verum, еквівалент трейтів у Rust або класів типів у Haskell. У цьому посібнику ми з нуля створимо **невеликий фреймворк серіалізації**: визначимо протокол, реалізуємо його для базових типів, виведемо для користувацьких типів і побачимо, як поєднуються узагальнення та обмеження протоколів.

**Час: 45 хвилин.**

**Передумови:** узагальнення (з [огляду мови](/uk/docs/getting-started/tour)), базове зіставлення зі зразком.

## Крок 1 — Визначте протокол {#step-1-define-the-protocol}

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

Єдине завдання реалізації `Serialize` — записати свої байти в буфер. API буфера є конкретним (без узагальнення щодо виводу) для простоти; справжній фреймворк використовував би протокол `Write`. Ми до цього дійдемо.

## Крок 2 — Реалізуйте для примітивів {#step-2-implement-for-primitives}

```verum
// src/impls.vr
mount self.serialize.*;

implement Serialize for Int {
    fn write(&self, out: &mut SerializeBuf) {
        let bytes = self.to_le_bytes();       // little-endian, 8 байтів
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
        (len as Int).write(out);              // префікс довжини
        out.push_bytes(bytes);
    }
}
```

Кожна реалізація — це рецепт. Зверніть увагу на рекурсію в `Text`: `(len as Int).write(out)` викликає реалізацію для `Int`.

## Крок 3 — Реалізуйте для кортежу {#step-3-implement-for-a-tuple}

Протоколи компонуються з узагальненнями:

```verum
implement<A: Serialize, B: Serialize> Serialize for (A, B) {
    fn write(&self, out: &mut SerializeBuf) {
        self.0.write(out);
        self.1.write(out);
    }
}
```

Тепер `(42, "hello")`, `(true, false)` і будь-яка пара, компоненти якої самі реалізують `Serialize`, працюють автоматично.

## Крок 4 — Використайте протокол {#step-4-use-the-protocol}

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

## Крок 5 — Реалізуйте для `List<T>` {#step-5-implement-for-list}

```verum
implement<T: Serialize> Serialize for List<T> {
    fn write(&self, out: &mut SerializeBuf) {
        (self.len() as Int).write(out);        // префікс довжини
        for item in self.iter() {
            item.write(out);
        }
    }
}
```

Після цього `List<Int>`, `List<Text>` і `List<(Bool, Int)>` усі серіалізуються — компілятор будує потрібний ланцюжок реалізацій.

## Крок 6 — Виведіть для користувацьких типів {#step-6-derive-for-user-types}

Для нашого власного протоколу `Serialize` у `src/serialize.vr` реалізація
для запису компонує реалізації полів у порядку оголошення:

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

Писати цей шаблонний код вручну для кожного запису було б утомливо.
Для протоколу `core.base.serde.Serialize` зі стандартної бібліотеки
компілятор постачає вбудований макрос `@derive(Serialize)`:

```verum
mount core.base.serde.{Serialize as StdSerialize, Serializer};

@derive(Serialize)
type ApiUser is {
    id:    Int,
    name:  Text,
    admin: Bool,
};
```

Вбудований `@derive(Serialize)` орієнтується на `core.base.serde.Serialize` —
він генерує:

```verum
// Розгорнуто вбудованим @derive(Serialize):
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

Для сумарних типів вбудований `@derive(Serialize)` випускає тег варіанта
й корисне навантаження через інтерфейс серіалізатора. Оскільки він
орієнтується на `core.base.serde.Serialize` (а не на власний метод
`write(&mut SerializeBuf)`), виведення *користувацького* мережевого
протоколу на кшталт того, що наведено в кроках 1–5, використовує
визначений користувачем обробник `@derive_macro("Name")`.

Дивіться [cookbook/write-a-derive](/uk/docs/cookbook/write-a-derive), щоб дізнатися, як написати власний макрос виведення — це той самий механізм.

## Крок 7 — Додайте другий протокол (`Deserialize`) {#step-7-add-a-second-protocol-deserialize}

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

І зворотне перетворення (round-trip):

```verum
implement Deserialize for Int {
    fn read(input: &mut DeserializeBuf) -> Result<Self, DeserializeError> {
        let b = input.read_bytes(8)?;
        Result.Ok(Int.from_le_bytes([b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7]]))
    }
}
```

## Крок 8 — Розширення протоколів (`extends`) {#step-8-protocol-extension-extends}

Об'єднуйте протоколи за допомогою `extends`:

```verum
public type Serde is protocol extends Serialize + Deserialize {};

// `extends` оголошує висхідну вимогу суперпротоколу; ця суцільна
// реалізація надає `Serde` кожному типу, що реалізує обидва.
implement<T: Serialize + Deserialize> Serde for T {}

fn roundtrip<T: Serde>(value: &T) -> Result<T, DeserializeError> {
    let mut out = SerializeBuf.new();
    value.write(&mut out);
    let mut input = DeserializeBuf.new(out.into_bytes());
    T.read(&mut input)
}
```

`Serde` — це **маркерний протокол**: він не додає жодних методів, і в поєднанні з наведеною вище суцільною реалізацією будь-який тип, що реалізує як `Serialize`, так і `Deserialize`, задовольняє `T: Serde`. Зручно, коли на межі інтерфейсу потрібно вимагати повне оборотне перетворення.

## Крок 9 — Асоційовані типи {#step-9-associated-types}

Для протоколу, що породжує певний тип:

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

`Self.Output` у сигнатурі посилається на тип, обраний реалізатором. Виклик `IntParser.parse(&"42")` дає вам `Result<Int, IntParseError>` — система типів поширює цей вибір.

## Крок 10 — Узагальнені асоційовані типи (GAT) {#step-10-generic-associated-types-gats}

Асоційований тип сам може приймати параметри, тож реалізатор надає *конструктор* типу, а не один конкретний тип:

```verum
public type Wrapper is protocol {
    type Wrapped<T>;
    fn wrap<T>(&self, x: T) -> Self.Wrapped<T>;
};
```

Реалізація повинна зв'язати його з тією самою кількістю параметрів: `type Wrapped<T> = List<T>;`, а не `type Wrapped = List<Int>;`.

GAT — це інструмент для абстракцій вищих родів. Зауважте, що час життя тут **не є** параметром: `type Iter<'a>` розбирається синтаксично, але анотації часу життя відкидаються перевіряльником, тож такий запис оголошує асоційований тип взагалі без параметрів. Дивіться [language/protocols](/uk/docs/language/protocols#generic-associated-types-gats).

## Крок 11 — Спеціалізація {#step-11-specialisation}

Для типів, де вужча реалізація працює швидше, використовуйте `@specialize`:

```verum
@specialize
implement Serialize for List<Byte> {
    fn write(&self, out: &mut SerializeBuf) {
        (self.len() as Int).write(out);
        out.push_bytes(self.as_slice());    // один memcpy, без виклику на кожен елемент
    }
}
```

Узагальнена реалізація `implement<T: Serialize> Serialize for List<T>` і далі працює для `List<Int>` чи `List<Text>`; компілятор використовує спеціалізовану версію лише для `List<Byte>`.

## Що ви побудували {#what-you-built}

Мінімальний, але справжній фреймворк серіалізації:

- Протоколи `Serialize` / `Deserialize` для конкретного буфера байтів.
- Реалізації для примітивів, кортежів, `List<T>` і користувацьких записів, а також як вбудований `@derive(Serialize)` орієнтується на `core.base.serde.Serialize`.
- `Serde` як маркерний протокол, що розширює обидва.
- Асоційовані типи (`Parser.Output`).
- Спеціалізація для `List<Byte>`.

І попутно ви побачили:

- Визначення та реалізації протоколів.
- Узагальнені параметри, обмежені протоколами.
- Розширення протоколів через `extends`.
- Рекурсивні виклики протоколів (`Text` викликає реалізацію `Int`).
- Механізм виведення через `@derive(...)`.

## Що почитати далі {#what-to-read-next}

- **[language/protocols](/uk/docs/language/protocols)** — GAT, негативні обмеження, спеціалізація, узгодженість.
- **[language/generics](/uk/docs/language/generics)** — параметри типів, обмеження, HKT.
- **[cookbook/write-a-derive](/uk/docs/cookbook/write-a-derive)** — як написати власний макрос `@derive(...)`.
- **[language/metaprogramming](/uk/docs/language/meta/overview)** — основа виведення на `meta fn` / `quote`.
- **[`stdlib/base`](/uk/docs/stdlib/base)** — протоколи, які постачаються стандартною бібліотекою (`Eq`, `Ord`, `Hash`, `Clone`, `Display`, `Debug`, `Default` тощо).
