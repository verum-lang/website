---
sidebar_position: 11
title: 協定
description: 建構小型 Serialize/Deserialize 框架，動手學習 Verum 的介面系統。
locale: "zh-tw"
canonicalId: "tutorials/protocols"
canonicalSha256: "33dc0835eb1dad6f"
slug: "/zh-tw/docs/tutorials/protocols"
---

# 教學：協定 {#tutorial-protocols}

協定（Protocol）是 Verum 的介面機制 — 相當於 Rust 的 Trait 或 Haskell 的 Type Class。本教學將從頭建構一個**小型序列化框架**：定義協定、為核心型別實作它、為使用者自訂型別自動衍生它，並觀察泛型與協定約束如何複合運作。

**時間：45 分鐘。**

**先備知識：**泛型（來自[語言導覽](/zh-tw/docs/getting-started/tour)）、基本模式比對。

## 步驟 1 — 定義協定 {#step-1-define-the-protocol}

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

`Serialize` 實作的唯一職責就是將其位元組寫入緩衝區。為了保持簡潔，此緩衝區 API 採用具體型別（未對輸出端進行泛型抽象）；真實世界的框架則會使用 `Write` 協定。我們稍後會逐步看到進階用法。

## 步驟 2 — 為基本型別實作 {#step-2-implement-for-primitives}

```verum
// src/impls.vr
mount self.serialize.*;

implement Serialize for Int {
    fn write(&self, out: &mut SerializeBuf) {
        let bytes = self.to_le_bytes();       // 小端序（little-endian），8 位元組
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
        (len as Int).write(out);              // 長度前綴
        out.push_bytes(bytes);
    }
}
```

每一個實作都像一份操作配方。請注意 `Text` 中的遞迴呼應 — `(len as Int).write(out)` 會呼叫 `Int` 的實作。

## 步驟 3 — 為元組實作 {#step-3-implement-for-a-tuple}

協定可以與泛型複合使用：

```verum
implement<A: Serialize, B: Serialize> Serialize for (A, B) {
    fn write(&self, out: &mut SerializeBuf) {
        self.0.write(out);
        self.1.write(out);
    }
}
```

現在 `(42, "hello")`、`(true, false)`，以及任何元素本身皆實作 `Serialize` 的配對都能自動運作。

## 步驟 4 — 使用協定 {#step-4-use-the-protocol}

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

## 步驟 5 — 為 `List<T>` 實作 {#step-5-implement-for-list}

```verum
implement<T: Serialize> Serialize for List<T> {
    fn write(&self, out: &mut SerializeBuf) {
        (self.len() as Int).write(out);        // 長度前綴
        for item in self.iter() {
            item.write(out);
        }
    }
}
```

有了這個實作後，`List<Int>`、`List<Text>` 與 `List<(Bool, Int)>` 都能進行序列化 — 編譯器會自動組裝出正確的實作鏈。

## 步驟 6 — 為使用者型別自動衍生 {#step-6-derive-for-user-types}

對於 `src/serialize.vr` 中自訂的 `Serialize` 協定，為記錄型別實作它時會依宣告順序組合各欄位的實作：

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

為每個記錄型別手動撰寫這類樣板程式碼會相當繁瑣。針對標準程式庫的 `core.base.serde.Serialize` 協定，編譯器內建了 `@derive(Serialize)` 巨集：

```verum
mount core.base.serde.{Serialize as StdSerialize, Serializer};

@derive(Serialize)
type ApiUser is {
    id:    Int,
    name:  Text,
    admin: Bool,
};
```

內建的 `@derive(Serialize)` 以 `core.base.serde.Serialize` 為目標——它會展開產生如下程式碼：

```verum
// 由內建 @derive(Serialize) 展開產生：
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

對於和型別（sum types），內建 `@derive(Serialize)` 會透過序列化器介面輸出變體標籤與酬載。由於它的目標是 `core.base.serde.Serialize`（而非自訂的 `write(&mut SerializeBuf)` 方法），若要衍生像步驟 1–5 那樣的*自訂*線路協定，則需使用使用者自訂的 `@derive_macro("Name")` 處理器。

請參閱 [cookbook/write-a-derive](/zh-tw/docs/cookbook/write-a-derive) 了解如何撰寫您自己的衍生巨集 — 它們使用的是同一套機制。

## 步驟 7 — 加入第二個協定（`Deserialize`） {#step-7-add-a-second-protocol-deserialize}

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

接著是往返（round-trip）反序列化實作：

```verum
implement Deserialize for Int {
    fn read(input: &mut DeserializeBuf) -> Result<Self, DeserializeError> {
        let b = input.read_bytes(8)?;
        Result.Ok(Int.from_le_bytes([b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7]]))
    }
}
```

## 步驟 8 — 協定擴展（`extends`） {#step-8-protocol-extension-extends}

使用 `extends` 結合多個協定：

```verum
public type Serde is protocol extends Serialize + Deserialize {};

// `extends` 宣告了向上的超協定（superprotocol）要求；這個覆蓋式實作（blanket
// implementation）會為每個同時實作兩者的型別賦予 `Serde`。
implement<T: Serialize + Deserialize> Serde for T {}

fn roundtrip<T: Serde>(value: &T) -> Result<T, DeserializeError> {
    let mut out = SerializeBuf.new();
    value.write(&mut out);
    let mut input = DeserializeBuf.new(out.into_bytes());
    T.read(&mut input)
}
```

`Serde` 是一個**標記協定**（marker protocol）— 它沒有新增任何方法，搭配上述的覆蓋式實作後，任何同時實作 `Serialize` 與 `Deserialize` 的型別皆可滿足 `T: Serde`。當您需要在邊界處要求完整往返能力時，這非常有用。

## 步驟 9 — 關聯型別 {#step-9-associated-types}

針對會產出特定型別的協定：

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

簽章中的 `Self.Output` 會參考實作端所選擇的型別。呼叫 `IntParser.parse(&"42")` 會得到 `Result<Int, IntParseError>` — 型別系統會自動傳播這項型別選擇。

## 步驟 10 — 泛型關聯型別（GATs） {#step-10-generic-associated-types-gats}

關聯型別本身也能接受參數，因此實作端提供的是一個型別*建構子*，而不僅是單一型別：

```verum
public type Wrapper is protocol {
    type Wrapped<T>;
    fn wrap<T>(&self, x: T) -> Self.Wrapped<T>;
};
```

實作時必須以相同數量的參數進行繫結 — 應寫成 `type Wrapped<T> = List<T>;`，而非 `type Wrapped = List<Int>;`。

GAT 是實現高階種類抽象（higher-kinded abstractions）的利器。請注意，在此處生命週期**並非**參數：`type Iter<'a>` 雖可通過語法剖析，但型別檢查器會捨棄生命週期標註，因此該寫法實際上宣告的是一個不帶任何參數的關聯型別。請參閱 [language/protocols](/zh-tw/docs/language/protocols#generic-associated-types-gats)。

## 步驟 11 — 特化 {#step-11-specialisation}

對於存在更快特定實作的型別，請使用 `@specialize`：

```verum
@specialize
implement Serialize for List<Byte> {
    fn write(&self, out: &mut SerializeBuf) {
        (self.len() as Int).write(out);
        out.push_bytes(self.as_slice());    // 單次 memcpy，無需逐一項目呼叫
    }
}
```

泛型的 `implement<T: Serialize> Serialize for List<T>` 仍會處理 `List<Int>` 或 `List<Text>`；編譯器只會針對 `List<Byte>` 選用此特化版本。

## 您建構了什麼 {#what-you-built}

一個精簡但貨真價實的序列化框架：

- 用於具體位元組緩衝區的 `Serialize` / `Deserialize` 協定。
- 基本型別、元組、`List<T>` 與使用者記錄型別的實作，以及內建 `@derive(Serialize)` 如何以 `core.base.serde.Serialize` 為目標。
- 作為延伸兩者的標記協定 `Serde`。
- 關聯型別（`Parser.Output`）。
- 針對 `List<Byte>` 的特化實作。

在此過程中，您也見識了：

- 協定定義與實作。
- 受協定約束的泛型參數。
- 使用 `extends` 進行協定擴展。
- 遞迴協定呼叫（`Text` 呼叫 `Int` 的實作）。
- 透過 `@derive(...)` 運作的衍生機制。

## 接下來該讀什麼 {#what-to-read-next}

- **[language/protocols](/zh-tw/docs/language/protocols)** — GAT、負向約束、特化、一致性（coherence）。
- **[language/generics](/zh-tw/docs/language/generics)** — 型別參數、約束、HKT。
- **[cookbook/write-a-derive](/zh-tw/docs/cookbook/write-a-derive)** — 如何撰寫您自己的 `@derive(...)` 巨集。
- **[language/metaprogramming](/zh-tw/docs/language/meta/overview)** — 支撐衍生機制的 `meta fn` / `quote` 基礎。
- **[`stdlib/base`](/zh-tw/docs/stdlib/base)** — 標準程式庫內建的各種協定（Eq、Ord、Hash、Clone、Display、Debug、Default 等）。
