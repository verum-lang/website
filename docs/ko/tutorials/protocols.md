---
sidebar_position: 11
title: "프로토콜"
description: "작은 Serialize/Deserialize 프레임워크를 직접 구현하며 Verum의 인터페이스 시스템을 익힙니다."
locale: "ko"
canonicalId: "tutorials/protocols"
canonicalSha256: "33dc0835eb1dad6f"
slug: "/ko/docs/tutorials/protocols"
---

# 튜토리얼: 프로토콜 {#tutorial-protocols}

프로토콜은 Verum의 인터페이스 시스템으로, Rust의 트레이트(trait)나
Haskell의 타입 클래스(type class)에 해당합니다. 이 튜토리얼에서는 처음부터
**작은 직렬화 프레임워크**를 직접 만들어 봅니다. 프로토콜을 정의하고,
핵심 타입에 대해 구현하며, 사용자 타입에 대해 파생(derive)하고, 제네릭과
프로토콜 바운드가 어떻게 합성되는지 살펴봅니다.

**소요 시간: 45분.**

**선수 지식:** 제네릭([언어 둘러보기](/ko/docs/getting-started/tour)), 기본적인 패턴 매칭.

## 1단계 — 프로토콜 정의하기 {#step-1-define-the-protocol}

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

`Serialize` 구현체가 할 일은 오직 자신의 바이트를 버퍼에 기록하는 것뿐입니다.
단순함을 위해 버퍼 API는 구체 타입(출력에 대한 제네릭 없음)으로 두었습니다.
실제 프레임워크라면 `Write` 프로토콜을 사용할 것이며, 곧 그 방향으로
확장할 수 있습니다.

## 2단계 — 기본 타입에 대해 구현하기 {#step-2-implement-for-primitives}

```verum
// src/impls.vr
mount self.serialize.*;

implement Serialize for Int {
    fn write(&self, out: &mut SerializeBuf) {
        let bytes = self.to_le_bytes();       // 리틀 엔디안, 8바이트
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
        (len as Int).write(out);              // 길이 접두사
        out.push_bytes(bytes);
    }
}
```

각 구현체는 하나의 직렬화 레시피입니다. `Text`에서의 재귀 호출을
눈여겨보십시오 — `(len as Int).write(out)`은 `Int` 구현체를 호출합니다.

## 3단계 — 튜플에 대해 구현하기 {#step-3-implement-for-a-tuple}

프로토콜은 제네릭과 자연스럽게 합성됩니다:

```verum
implement<A: Serialize, B: Serialize> Serialize for (A, B) {
    fn write(&self, out: &mut SerializeBuf) {
        self.0.write(out);
        self.1.write(out);
    }
}
```

이제 `(42, "hello")`, `(true, false)`는 물론, 각 구성 요소가 `Serialize`를
구현하는 모든 순서쌍이 자동으로 동작합니다.

## 4단계 — 프로토콜 사용하기 {#step-4-use-the-protocol}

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

## 5단계 — `List<T>`에 대해 구현하기 {#step-5-implement-for-list}

```verum
implement<T: Serialize> Serialize for List<T> {
    fn write(&self, out: &mut SerializeBuf) {
        (self.len() as Int).write(out);        // 길이 접두사
        for item in self.iter() {
            item.write(out);
        }
    }
}
```

이 구현을 추가하면 `List<Int>`, `List<Text>`, `List<(Bool, Int)>`가 모두
직렬화됩니다. 컴파일러가 올바른 구현 체인을 자동으로 조합해 줍니다.

## 6단계 — 사용자 타입에 대해 파생(derive)하기 {#step-6-derive-for-user-types}

`src/serialize.vr`의 커스텀 `Serialize` 프로토콜을 레코드에 구현할 때는 선언 순서대로 필드 구현을 합성합니다:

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

모든 레코드마다 이러한 보일러플레이트를 손으로 작성하는 것은 번거롭습니다. 표준 라이브러리의 `core.base.serde.Serialize` 프로토콜을 위해서는 컴파일러가 내장 `@derive(Serialize)` 매크로를 제공합니다:

```verum
mount core.base.serde.{Serialize as StdSerialize, Serializer};

@derive(Serialize)
type ApiUser is {
    id:    Int,
    name:  Text,
    admin: Bool,
};
```

내장 `@derive(Serialize)`는 `core.base.serde.Serialize`를 대상으로 하며 다음 코드를 생성합니다:

```verum
// 내장 @derive(Serialize)에 의해 확장됨:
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

합 타입의 경우 내장 `@derive(Serialize)`는 직렬화기 인터페이스를 통해 배리언트 태그와 페이로드를 방출합니다. 이는 커스텀 `write(&mut SerializeBuf)` 메서드가 아니라 `core.base.serde.Serialize`를 대상으로 하므로, 1~5단계에서 작성한 것과 같은 *커스텀* 와이어 프로토콜을 파생하려면 사용자 정의 `@derive_macro("Name")` 핸들러를 사용합니다.

직접 derive 매크로를 작성하는 방법은 [cookbook/write-a-derive](/ko/docs/cookbook/write-a-derive)를
참고하십시오. 내부적으로 동일한 메커니즘을 사용합니다.

## 7단계 — 두 번째 프로토콜(`Deserialize`) 추가하기 {#step-7-add-a-second-protocol-deserialize}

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

왕복(round-trip) 구현은 다음과 같습니다:

```verum
implement Deserialize for Int {
    fn read(input: &mut DeserializeBuf) -> Result<Self, DeserializeError> {
        let b = input.read_bytes(8)?;
        Result.Ok(Int.from_le_bytes([b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7]]))
    }
}
```

## 8단계 — 프로토콜 확장 (`extends`) {#step-8-protocol-extension-extends}

`extends`로 여러 프로토콜을 결합합니다:

```verum
public type Serde is protocol extends Serialize + Deserialize {};

// `extends`는 상위 슈퍼프로토콜 요구 사항을 선언하며, 이 포괄(blanket)
// 구현은 두 프로토콜을 모두 구현하는 모든 타입에 `Serde`를 부여합니다.
implement<T: Serialize + Deserialize> Serde for T {}

fn roundtrip<T: Serde>(value: &T) -> Result<T, DeserializeError> {
    let mut out = SerializeBuf.new();
    value.write(&mut out);
    let mut input = DeserializeBuf.new(out.into_bytes());
    T.read(&mut input)
}
```

`Serde`는 **마커 프로토콜(marker protocol)**입니다. 메서드를 새로 추가하지는
않지만, 위의 포괄 구현과 결합되어 `Serialize`와 `Deserialize`를 모두 구현한
모든 타입이 `T: Serde`를 만족합니다. 경계(boundary)에서 전체 왕복 능력을
요구할 때 유용합니다.

## 9단계 — 연관 타입 (Associated types) {#step-9-associated-types}

특정 타입을 결과로 산출하는 프로토콜의 경우입니다:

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

시그니처의 `Self.Output`은 구현체가 선택한 타입을 가리킵니다.
`IntParser.parse(&"42")`를 호출하면 `Result<Int, IntParseError>`를 얻게 되며,
타입 시스템이 이 선택을 그대로 전파합니다.

## 10단계 — 제네릭 연관 타입 (GAT) {#step-10-generic-associated-types-gats}

연관 타입 자체가 매개변수를 받을 수도 있습니다. 그러면 구현체는 단일 타입이
아니라 타입 *생성자(constructor)*를 제공하게 됩니다:

```verum
public type Wrapper is protocol {
    type Wrapped<T>;
    fn wrap<T>(&self, x: T) -> Self.Wrapped<T>;
};
```

구현에서는 동일한 개수의 매개변수로 바인딩해야 합니다.
즉, `type Wrapped = List<Int>;`가 아니라 `type Wrapped<T> = List<T>;`여야 합니다.

GAT는 고계(higher-kinded) 추상화를 위한 도구입니다. 참고로 여기서는
수명(lifetime)이 매개변수로 취급되지 **않습니다**. `type Iter<'a>`는
파싱은 되지만 검사기(checker)가 수명 표기를 버리므로, 그 표기는
매개변수가 전혀 없는 연관 타입을 선언한 셈이 됩니다. 자세한 내용은
[language/protocols](/ko/docs/language/protocols#generic-associated-types-gats)를
참고하십시오.

## 11단계 — 특수화 (Specialisation) {#step-11-specialisation}

더 구체적인 구현이 훨씬 빠른 타입의 경우 `@specialize`를 사용합니다:

```verum
@specialize
implement Serialize for List<Byte> {
    fn write(&self, out: &mut SerializeBuf) {
        (self.len() as Int).write(out);
        out.push_bytes(self.as_slice());    // 원소별 호출 없이 단일 memcpy
    }
}
```

제네릭 `implement<T: Serialize> Serialize for List<T>`는 `List<Int>`나 `List<Text>`에
대해서는 여전히 그대로 동작하며, 컴파일러는 `List<Byte>`에 대해서만
특수화된 버전을 사용합니다.

## 완성한 것 {#what-you-built}

작지만 실제 동작하는 직렬화 프레임워크를 완성했습니다:

- 구체적인 바이트 버퍼를 위한 `Serialize` / `Deserialize` 프로토콜.
- 기본 타입, 튜플, `List<T>` 및 사용자 레코드에 대한 구현, 그리고 내장 `@derive(Serialize)`가 `core.base.serde.Serialize`를 대상으로 동작하는 방식.
- 두 프로토콜을 확장하는 마커 프로토콜 `Serde`.
- 연관 타입(`Parser.Output`).
- `List<Byte>`에 대한 특수화.

또한 그 과정에서 다음 개념들을 익혔습니다:

- 프로토콜 정의와 구현.
- 프로토콜로 바운드된 제네릭 매개변수.
- `extends`를 사용한 프로토콜 확장.
- 재귀적 프로토콜 호출(`Text`가 `Int` 구현체를 호출).
- `@derive(...)`를 통한 파생 메커니즘.

## 다음으로 읽을거리 {#what-to-read-next}

- **[language/protocols](/ko/docs/language/protocols)** — GAT, 부정 바운드,
  특수화, 일관성(coherence).
- **[language/generics](/ko/docs/language/generics)** — 타입 매개변수,
  바운드, 고계 타입(HKT).
- **[cookbook/write-a-derive](/ko/docs/cookbook/write-a-derive)** — 직접
  `@derive(...)` 매크로를 작성하는 방법.
- **[language/metaprogramming](/ko/docs/language/meta/overview)** —
  derive의 기반이 되는 `meta fn` / `quote`.
- **[`stdlib/base`](/ko/docs/stdlib/base)** — 표준 라이브러리가 제공하는
  프로토콜(Eq, Ord, Hash, Clone, Display, Debug, Default 등).
