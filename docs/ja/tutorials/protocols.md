---
sidebar_position: 11
title: "プロトコル"
description: "小さな Serialize/Deserialize フレームワークを構築し、Verum のインターフェースシステムを実践的に学びます。"
locale: "ja"
canonicalId: "tutorials/protocols"
canonicalSha256: "33dc0835eb1dad6f"
slug: "/ja/docs/tutorials/protocols"
---

# チュートリアル: プロトコル {#tutorial-protocols}

プロトコルは Verum のインターフェースであり、Rust のトレイトや Haskell の型クラスに相当します。このチュートリアルでは、**小さなシリアライズフレームワーク**をゼロから構築します。プロトコルを定義し、コア型に対して実装し、ユーザー定義型に導出し、ジェネリクスとプロトコル境界がどのように合成されるかを確認します。

**所要時間: 45 分。**

**前提知識:** ジェネリクス（[言語ツアー](/ja/docs/getting-started/tour)参照）、基本的なパターンマッチング。

## ステップ 1 — プロトコルを定義する {#step-1-define-the-protocol}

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

`Serialize` 実装の唯一の役割は、そのバイト列をバッファに書き込むことです。簡潔さのためバッファ API は具象型（出力先についてジェネリックでない）にしていますが、本格的なフレームワークでは `Write` プロトコルを使用することになります。そちらも後ほど触れます。

## ステップ 2 — プリミティブ型に対して実装する {#step-2-implement-for-primitives}

```verum
// src/impls.vr
mount self.serialize.*;

implement Serialize for Int {
    fn write(&self, out: &mut SerializeBuf) {
        let bytes = self.to_le_bytes();       // リトルエンディアン、8 バイト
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
        (len as Int).write(out);              // 長さプレフィックス
        out.push_bytes(bytes);
    }
}
```

各実装は 1 つのレシピです。`Text` の再帰に注目してください。`(len as Int).write(out)` が `Int` の実装を呼び出しています。

## ステップ 3 — タプルに対して実装する {#step-3-implement-for-a-tuple}

プロトコルはジェネリクスと合成できます。

```verum
implement<A: Serialize, B: Serialize> Serialize for (A, B) {
    fn write(&self, out: &mut SerializeBuf) {
        self.0.write(out);
        self.1.write(out);
    }
}
```

これで `(42, "hello")`、`(true, false)`、および各要素が `Serialize` である任意のペアが自動的に動作するようになります。

## ステップ 4 — プロトコルを使用する {#step-4-use-the-protocol}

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

## ステップ 5 — `List<T>` に対して実装する {#step-5-implement-for-list}

```verum
implement<T: Serialize> Serialize for List<T> {
    fn write(&self, out: &mut SerializeBuf) {
        (self.len() as Int).write(out);        // 長さプレフィックス
        for item in self.iter() {
            item.write(out);
        }
    }
}
```

これにより、`List<Int>`、`List<Text>`、`List<(Bool, Int)>` がすべてシリアライズ可能になります。コンパイラが適切な実装チェーンを構築します。

## ステップ 6 — ユーザー定義型に導出する {#step-6-derive-for-user-types}

`src/serialize.vr` 内の独自の `Serialize` プロトコルをレコードに対して実装する場合、宣言順に各フィールドの実装を組み合わせます。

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

すべてのレコードに対してその定型コードを手書きするのは退屈です。標準ライブラリの `core.base.serde.Serialize` プロトコルに対しては、コンパイラに組み込みの `@derive(Serialize)` マクロが同梱されています。

```verum
mount core.base.serde.{Serialize as StdSerialize, Serializer};

@derive(Serialize)
type ApiUser is {
    id:    Int,
    name:  Text,
    admin: Bool,
};
```

組み込みの `@derive(Serialize)` は `core.base.serde.Serialize` を対象とし、次を生成します。

```verum
// 組み込みの @derive(Serialize) によって展開されるコード:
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

直和型に対しては、組み込みの `@derive(Serialize)` はシリアライザインターフェースを介してバリアントタグとペイロードを出力します。これは（独自の `write(&mut SerializeBuf)` メソッドではなく）`core.base.serde.Serialize` を対象としているため、ステップ 1〜5 のような*独自*のワイヤプロトコルを導出するには、ユーザー定義の `@derive_macro("Name")` ハンドラを使用します。

独自の derive マクロの書き方については [cookbook/write-a-derive](/ja/docs/cookbook/write-a-derive) を参照してください。同じ仕組みが使われています。

## ステップ 7 — 2 つ目のプロトコル（`Deserialize`）を追加する {#step-7-add-a-second-protocol-deserialize}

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

そしてラウンドトリップ用の実装です。

```verum
implement Deserialize for Int {
    fn read(input: &mut DeserializeBuf) -> Result<Self, DeserializeError> {
        let b = input.read_bytes(8)?;
        Result.Ok(Int.from_le_bytes([b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7]]))
    }
}
```

## ステップ 8 — プロトコル拡張（`extends`） {#step-8-protocol-extension-extends}

`extends` でプロトコルを組み合わせます。

```verum
public type Serde is protocol extends Serialize + Deserialize {};

// `extends` は上位スーパープロトコル要件を宣言します。このブランケット実装により、
// 両方を実装するすべての型に `Serde` が付与されます。
implement<T: Serialize + Deserialize> Serde for T {}

fn roundtrip<T: Serde>(value: &T) -> Result<T, DeserializeError> {
    let mut out = SerializeBuf.new();
    value.write(&mut out);
    let mut input = DeserializeBuf.new(out.into_bytes());
    T.read(&mut input)
}
```

`Serde` は**マーカープロトコル**です。メソッドを 1 つも追加せず、上記のブランケット実装と組み合わせることで、`Serialize` と `Deserialize` の両方を実装する任意の型が `T: Serde` を満たします。境界でラウンドトリップ全体を要求したい場合に便利です。

## ステップ 9 — 関連型 {#step-9-associated-types}

特定の型を生成するプロトコルでは関連型を使用します。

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

シグネチャ内の `Self.Output` は実装側が選択した型を参照します。`IntParser.parse(&"42")` を呼び出すと `Result<Int, IntParseError>` が得られます。型システムがその選択を伝播します。

## ステップ 10 — ジェネリック関連型（GAT） {#step-10-generic-associated-types-gats}

関連型自体がパラメーターを取ることもでき、実装側は単一の型ではなく型*コンストラクタ*を提供できます。

```verum
public type Wrapper is protocol {
    type Wrapped<T>;
    fn wrap<T>(&self, x: T) -> Self.Wrapped<T>;
};
```

実装側は同じ数のパラメーターで束縛する必要があります。`type Wrapped = List<Int>;` ではなく、`type Wrapped<T> = List<T>;` と記述します。

GAT は高カインド抽象化のための手段です。なお、ここではライフタイムはパラメーター**ではない**点に注意してください。`type Iter<'a>` は構文解析こそ通りますが、ライフタイム注釈はチェッカーによって破棄されるため、この表記はパラメーターがまったくない関連型を宣言することになります。詳細は [language/protocols](/ja/docs/language/protocols#generic-associated-types-gats) を参照してください。

## ステップ 11 — 特殊化 {#step-11-specialisation}

より限定的な実装の方が高速に動作する型に対しては、`@specialize` を使用します。

```verum
@specialize
implement Serialize for List<Byte> {
    fn write(&self, out: &mut SerializeBuf) {
        (self.len() as Int).write(out);
        out.push_bytes(self.as_slice());    // 要素ごとの呼び出しなしで単一の memcpy
    }
}
```

ジェネリックな `implement<T: Serialize> Serialize for List<T>` は引き続き `List<Int>` や `List<Text>` に対して機能し、コンパイラは `List<Byte>` に対してのみ特殊化版を使用します。

## 構築したもの {#what-you-built}

最小限でありながら実用的なシリアライズフレームワークを構築しました。

- 具象バイトバッファ向けの `Serialize` / `Deserialize` プロトコル。
- プリミティブ型、タプル、`List<T>`、およびユーザー定義レコードに対する実装、ならびに組み込みの `@derive(Serialize)` が `core.base.serde.Serialize` を対象とする仕組み。
- 両者を拡張するマーカープロトコルとしての `Serde`。
- 関連型（`Parser.Output`）。
- `List<Byte>` 向けの特殊化。

また、この過程で次の概念を学びました。

- プロトコルの定義と実装。
- プロトコルで境界付けされたジェネリックパラメーター。
- `extends` によるプロトコル拡張。
- 再帰的なプロトコル呼び出し（`Text` が `Int` の実装を呼び出す）。
- `@derive(...)` による導出機構。

## 次に読むべきドキュメント {#what-to-read-next}

- **[language/protocols](/ja/docs/language/protocols)** — GAT、否定境界、特殊化、コヒーレンス。
- **[language/generics](/ja/docs/language/generics)** — 型パラメーター、境界、HKT。
- **[cookbook/write-a-derive](/ja/docs/cookbook/write-a-derive)** — 独自の `@derive(...)` マクロの書き方。
- **[language/metaprogramming](/ja/docs/language/meta/overview)** — derive の基盤となる `meta fn` / `quote`。
- **[`stdlib/base`](/ja/docs/stdlib/base)** — 標準ライブラリが提供するプロトコル（Eq、Ord、Hash、Clone、Display、Debug、Default など）。
