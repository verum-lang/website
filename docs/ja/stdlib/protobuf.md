---
sidebar_position: 36
title: "core.protobuf — Protocol Buffers ワイヤフォーマットコーデック"
description: "varint、ZigZag、固定長、および有界の長さ区切りプリミティブを備えた、低レベル Protocol Buffers ワイヤフォーマットエンコーダとストリーミング ProtobufCursor デコーダ。"
status: partial
status_detail: "インタープリタ下で core-tests/protobuf/wire は stable であり、core-tests/protobuf/error は部分的なカバレッジを持ちます。完全なネイティブ AOT パリティは引き続き追跡されています。"
locale: "ja"
canonicalId: "stdlib/protobuf"
canonicalSha256: "c976ed9b284d7204"
slug: "/ja/docs/stdlib/protobuf"
---

# `core.protobuf` — Protocol Buffers ワイヤフォーマットコーデック {#core-protobuf-protocol-buffers-wire-format-codec}

`core.protobuf` は **Ring 5（domain）** において [Protocol Buffers ワイヤフォーマット](https://protobuf.dev/programming-guides/encoding/)向けの低レベルエンコーダとストリーミングデコーダを提供します。コード生成を引き込むことなく、gRPC/Connect エンベロープの構築、外部 protobuf サービスとの相互運用、あるいはカスタムバイナリプロトコルのフレーミングに必要なワイヤプリミティブを備えています。

スキーマ駆動の `.proto` コード生成は意図的にこのモジュール外に置かれています — `core.protobuf` を通常の Verum 型と直接組み合わせてください。

## クイックスタート：メッセージのエンコードとデコード {#quick-start}

この例では、varint、ZigZag 符号付き整数、文字列、および fixed64 フィールドを持つメッセージをエンコードし、`Cursor`（`ProtobufCursor` の再エクスポートされたエイリアス）を用いて未知フィールドをスキップしながらデコードします。

```verum
mount core.protobuf.{
    Cursor, DecodeResult, WireType,
    write_fixed64, write_sint32, write_string, write_tag, write_varint,
};

type Event is {
    id: UInt64,
    delta: Int32,
    label: Text,
    trace_bits: UInt64,
};

fn encode_event(ev: &Event) -> List<Byte> {
    let mut out: List<Byte> = List.new();
    write_tag(&mut out, 1_u32, WireType.Varint);       write_varint(&mut out, ev.id);
    write_tag(&mut out, 2_u32, WireType.Varint);       write_sint32(&mut out, ev.delta);
    write_tag(&mut out, 3_u32, WireType.LengthDelim);  write_string(&mut out, &ev.label);
    write_tag(&mut out, 4_u32, WireType.Fixed64);      write_fixed64(&mut out, ev.trace_bits);
    out
}

fn decode_event(wire: &[Byte]) -> DecodeResult<Event> {
    let mut cursor = Cursor.new(wire);
    let mut ev = Event { id: 0_u64, delta: 0_i32, label: "", trace_bits: 0_u64 };
    while !cursor.at_end() {
        let (field, wt) = cursor.read_tag()?;
        match (field, wt) {
            (1_u32, WireType.Varint)      => { ev.id = cursor.read_varint()?; }
            (2_u32, WireType.Varint)      => { ev.delta = cursor.read_sint32()?; }
            (3_u32, WireType.LengthDelim) => { ev.label = cursor.read_string()?; }
            (4_u32, WireType.Fixed64)     => { ev.trace_bits = cursor.read_fixed64()?; }
            (_, other_wt)                 => { cursor.skip(other_wt)?; }
        }
    }
    Result.Ok(ev)
}

fn main() {
    let orig = Event { id: 42_u64, delta: -7_i32, label: "boot", trace_bits: 0xCAFE_u64 };
    let wire = encode_event(&orig);
    let back = decode_event(wire.as_slice()).unwrap();
    assert_eq(back.id, 42_u64);
    assert_eq(back.delta, -7_i32);
    assert_eq(back.label, "boot");
    assert_eq(back.trace_bits, 0xCAFE_u64);
}
```

## protobuf ワイヤプリミティブの選び方 {#choosing-a-protobuf-primitive}

| 用途 | ワイヤプリミティブ | 備考 |
| --- | --- | --- |
| 非負整数、真偽値、および列挙型（`uint32`/`uint64`/`bool`/`enum`） | `write_varint` / `read_varint` (`WireType.Varint`) | コンパクトな Base-128 varint（1〜10 バイト）。負の整数が多い場合は非推奨 |
| 負の値が頻繁に現れる符号付き整数（`sint32`/`sint64`） | `write_sint32` / `write_sint64` (`read_sint32` / `read_sint64`) | ZigZag エンコーディングを適用し、`-1`、`-2`、... を 10 バイトではなく 1 バイトでエンコード |
| 固定幅の 32/64 ビットハッシュ、ビットセット、または IEEE 浮動小数点数 | `write_fixed32` / `write_fixed64` / `write_float32` / `write_float64` | 一定の 4 バイトまたは 8 バイトのリトルエンディアン配置（`WireType.Fixed32` / `WireType.Fixed64`） |
| UTF-8 文字列、バイト列、埋め込みメッセージ、またはパック済み repeated フィールド | `write_string` / `write_bytes` (`WireType.LengthDelim`) | 長さプレフィックス付きペイロード（デコード時は `MAX_LENGTH_DELIM` で上限管理） |
| 未知フィールドを含む前方互換デコード | `cursor.skip(wire_type)` | 未知のフィールド番号をスキップ。非推奨の proto2 グループは `UnsupportedGroup` で拒否 |
| 人間が読める設定ファイルや JSON/Base64/16 進数ペイロード | [`core.configuration`](/ja/docs/stdlib/configuration) / [`core.encoding`](/ja/docs/stdlib/encoding) | バイナリワイヤのコンパクトさよりもスキーマレスな可読性を重視する場合はテキスト／設定コーデックを優先 |

## モジュール構成 {#module-layout}

| モジュール | エクスポート |
| --- | --- |
| `core.protobuf` | ルート再エクスポート：`WireType`, `Cursor` (`ProtobufCursor` のエイリアス), `tag_value`, `write_tag`, `write_varint`, `write_sint32`, `write_sint64`, `write_fixed32`, `write_fixed64`, `write_float32`, `write_float64`, `write_bool`, `write_string`, `write_bytes`, `read_varint`, `read_sint32`, `read_sint64`, `read_fixed32`, `read_fixed64`, `encode_zigzag_32`, `encode_zigzag_64`, `decode_zigzag_32`, `decode_zigzag_64`, `ProtobufError`, `DecodeResult`。 |
| `core.protobuf.wire` | `ProtobufCursor`, `WireType`, **`MAX_LENGTH_DELIM`**, およびすべてのエンコーダ/デコーダ関数の定義元モジュール。 |
| `core.protobuf.error` | `ProtobufError` および `DecodeResult<T> is Result<T, ProtobufError>`。 |

## ワイヤ型とタグ {#wire-types-and-tags}

`WireType` は 4 つの有効な protobuf ワイヤ型をモデル化し、非推奨の proto2 グループタグ（`3` および `4`）を明示的に拒否します。

| ワイヤ値 | `WireType` バリアント | Protobuf フィールド型 |
| --- | --- | --- |
| `0` | `WireType.Varint` | `int32`, `int64`, `uint32`, `uint64`, `bool`, `enum`, `sint32`, `sint64` |
| `1` | `WireType.Fixed64` | `fixed64`, `sfixed64`, `double` |
| `2` | `WireType.LengthDelim` | `string`, `bytes`, 埋め込みメッセージ, パック済み repeated フィールド |
| `3`, `4` | *(拒否)* | 非推奨の proto2 グループ開始/終了 — `WireType.from_u8` は `ProtobufError.UnsupportedGroup` を返す |
| `5` | `WireType.Fixed32` | `fixed32`, `sfixed32`, `float` |
| `6+` | *(拒否)* | `WireType.from_u8` は `ProtobufError.InvalidWireType(b)` を返す |

メソッドとタグヘルパー：

- `WireType.to_u8(&self) -> UInt8`
- `WireType.from_u8(b: UInt8) -> Result<WireType, ProtobufError>`
- `tag_value(field_number: UInt32, wire_type: WireType) -> UInt32` — `(field_number << 3) | wire_type.to_u8()` を計算します
- `write_tag(out: &mut List<Byte>, field_number: UInt32, wire_type: WireType)` — `tag_value` を varint として出力します

フィールド番号 `0` は protobuf 仕様によって予約されており、`read_tag` は `ProtobufError.InvalidFieldNumber(0)` で拒否します。

## エンコーダ API {#encoder-api}

すべてのエンコーダは `out: &mut List<Byte>` にリトルエンディアンバイト列を追記します。

| 関数 | シグネチャ | ワイヤエンコーディング |
| --- | --- | --- |
| `write_varint` | `fn write_varint(out: &mut List<Byte>, value: UInt64)` | 基数 128 符号なし varint（1–10 バイト）。 |
| `write_sint32` | `fn write_sint32(out: &mut List<Byte>, value: Int32)` | 32 ビット ZigZag + varint。 |
| `write_sint64` | `fn write_sint64(out: &mut List<Byte>, value: Int64)` | 64 ビット ZigZag + varint。 |
| `write_fixed32` | `fn write_fixed32(out: &mut List<Byte>, value: UInt32)` | 4 バイトのリトルエンディアン整数。 |
| `write_fixed64` | `fn write_fixed64(out: &mut List<Byte>, value: UInt64)` | 8 バイトのリトルエンディアン整数。 |
| `write_float32` | `fn write_float32(out: &mut List<Byte>, value: Float)` | `@intrinsic("f32_to_bits", value as Float32)` + `write_fixed32` 経由の IEEE 754 `f32` ビットパターン。 |
| `write_float64` | `fn write_float64(out: &mut List<Byte>, value: Float)` | `@intrinsic("f64_to_bits", value)` + `write_fixed64` 経由の IEEE 754 `f64` ビットパターン。 |
| `write_bool` | `fn write_bool(out: &mut List<Byte>, value: Bool)` | varint `1_u64` または `0_u64`。 |
| `write_string` | `fn write_string(out: &mut List<Byte>, value: &Text)` | varint バイト長 + 生 UTF-8 バイト列。 |
| `write_bytes` | `fn write_bytes(out: &mut List<Byte>, value: &[Byte])` | varint バイト長 + 生バイト列。 |

純粋な ZigZag 変換ヘルパーもエクスポートされています。

- `encode_zigzag_32(n: Int32) -> UInt32` および `decode_zigzag_32(n: UInt32) -> Int32`
- `encode_zigzag_64(n: Int64) -> UInt64` および `decode_zigzag_64(n: UInt64) -> Int64`

## ステートレスデコーダ関数 {#stateless-decoder-functions}

各低レベルデコーダは `buf: &[Byte]` とバイトオフセット `pos: Int` を受け取り、デコードされた値と更新されたカーソル位置を含む `Result<(T, Int), ProtobufError>` を返します。

| 関数 | シグネチャ | 検証 |
| --- | --- | --- |
| `read_varint` | `fn read_varint(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>` | 最大 10 バイトに制限。非正規エンコーディングが `UInt64` 値にエイリアスできないよう、10 バイト目のオーバーフロービット（`(b & 0x7F) > 1`）を `ProtobufError.VarintOverflow` で拒否します。 |
| `read_sint32` | `fn read_sint32(buf: &[Byte], pos: Int) -> Result<(Int32, Int), ProtobufError>` | varint + 32 ビット ZigZag デコード。 |
| `read_sint64` | `fn read_sint64(buf: &[Byte], pos: Int) -> Result<(Int64, Int), ProtobufError>` | varint + 64 ビット ZigZag デコード。 |
| `read_fixed32` | `fn read_fixed32(buf: &[Byte], pos: Int) -> Result<(UInt32, Int), ProtobufError>` | 4 バイトリトルエンディアン読み取り。残りが 4 バイト未満なら `UnexpectedEof`。 |
| `read_fixed64` | `fn read_fixed64(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>` | 8 バイトリトルエンディアン読み取り。残りが 8 バイト未満なら `UnexpectedEof`。 |

:::note{title="read_float32 / read_float64 ヘルパーは未提供"}
`core.protobuf.wire` は `write_float32` と `write_float64` を提供していますが、対になる `read_float32` および `read_float64` リーダーは現在提供されていません。IEEE 754 float/double フィールドをデコードするには、`read_fixed32` または `read_fixed64`（あるいは `Cursor.read_fixed32` / `Cursor.read_fixed64`）で生ビットパターンを読み取り、呼び出し側コードでビットを変換してください。
:::

## ストリーミングリーダー — `ProtobufCursor` (`Cursor`) {#streaming-reader-protobufcursor-cursor}

`ProtobufCursor`（`core.protobuf` で `Cursor` として再エクスポート）はコピーされた `buf: List<Byte>` を所有し、`pos: Int` を追跡します。**`buf` と `pos` はどちらも非公開です** — カーソルの進行状況は `position()` と `at_end()` で検査し、埋め込みスライスは `read_length_delim_view()` を通じて読み取ってください。

```verum
// core.protobuf.wire で定義（フィールドは非公開）：
public type ProtobufCursor is {
    buf: List<Byte>,
    pos: Int,
};
```

| メソッド | シグネチャ | 挙動 |
| --- | --- | --- |
| `ProtobufCursor.new` | `fn new(buf: &[Byte]) -> ProtobufCursor` | `pos = 0` から開始して `buf` を内部 `List<Byte>`（`List.from_slice(buf)`）にコピーします。 |
| `at_end` | `fn at_end(&self) -> Bool` | `position() >= buf.len()` のとき `true`。 |
| `position` | `fn position(&self) -> Int` | バッファ先頭からの現在のバイトオフセット。 |
| `read_tag` | `fn read_tag(&mut self) -> Result<(UInt32, WireType), ProtobufError>` | タグ varint をデコードし、ワイヤ型を検証し、フィールド番号 `0` を拒否します。 |
| `read_varint` | `fn read_varint(&mut self) -> Result<UInt64, ProtobufError>` | 符号なし 64 ビット varint を読み取ります。 |
| `read_sint32` / `read_sint64` | `fn read_sint32(&mut self) -> Result<Int32, ProtobufError>` / `-> Result<Int64, ProtobufError>` | ZigZag 符号付き varint を読み取ります。 |
| `read_fixed32` / `read_fixed64` | `fn read_fixed32(&mut self) -> Result<UInt32, ProtobufError>` / `-> Result<UInt64, ProtobufError>` | 4 バイトまたは 8 バイトのリトルエンディアン整数を読み取ります。 |
| `read_bool` | `fn read_bool(&mut self) -> Result<Bool, ProtobufError>` | varint を読み取ります（`0` は `false`、非ゼロは `true`）。 |
| `read_length_delim_view` | `fn read_length_delim_view(&mut self) -> Result<(Int, Int), ProtobufError>` | `MAX_LENGTH_DELIM` とバッファ境界に対して長さを検証し、`pos` を進め、コピーを割り当てずに `(start, len)` オフセットを返します。 |
| `read_string` | `fn read_string(&mut self) -> Result<Text, ProtobufError>` | 長さ区切りスライスを読み取り、UTF-8 を検証します（無効なバイト列では `InvalidUtf8`）。 |
| `read_bytes` | `fn read_bytes(&mut self) -> Result<List<Byte>, ProtobufError>` | 長さ区切りスライスを所有された `List<Byte>` に読み取ります。 |
| `skip` | `fn skip(&mut self, wire_type: WireType) -> Result<(), ProtobufError>` | 指定されたワイヤ型の 1 フィールド分だけ進めます。 |

### 悪意ある入力に対する安全上限（`MAX_LENGTH_DELIM`） {#hostile-input-safety-cap-maxlengthdelim}

`core.protobuf.wire.MAX_LENGTH_DELIM` は **`32 * 1024 * 1024`**（32 MiB）であり、`core.protobuf.wire` からマウントする必要があります（`core.protobuf` ルートでは再エクスポートされません）。`read_length_delim_view` は OOM および整数オーバーフロー攻撃を 3 層で防御します。

1. `Int.MAX` を超えるワイヤ長を拒否します（`declared: -1` および `limit: MAX_LENGTH_DELIM` で `LengthTooLarge` を返します）。
2. いかなる割り当ての前にも `MAX_LENGTH_DELIM` を超えるワイヤ長を拒否します（`LengthTooLarge` を返します）。
3. `pos + len` のラップアラウンドとバッファ境界を検査します（`InvalidLength` を返します）。

## 埋め込みメッセージと未知フィールドの転送 {#embedded-messages-and-unknown-field-forwarding}

`ProtobufCursor` のバッファおよびオフセットフィールドは非公開であるため、ネストされたメッセージをデコードしたり未知フィールドをバイト単位でそのまま保持したりする際は、元の `wire: &[Byte]` スライスを `cursor` と並べて保持してください。

```verum
mount core.protobuf.{Cursor, DecodeResult, WireType, write_tag};

/// スライスを先にコピーすることなく、ネストされた長さ区切りメッセージをデコードする。
fn decode_embedded(wire: &[Byte], cursor: &mut Cursor) -> DecodeResult<Cursor> {
    let (start, len) = cursor.read_length_delim_view()?;
    Result.Ok(Cursor.new(&wire[start..start + len]))
}

/// 未知フィールドを送信用の protobuf バッファにそのまま転送する。
fn forward_unknown(
    wire: &[Byte],
    cursor: &mut Cursor,
    out: &mut List<Byte>,
    field: UInt32,
    wt: WireType,
) -> DecodeResult<()> {
    let start = cursor.position();
    cursor.skip(wt)?;
    let end = cursor.position();
    write_tag(out, field, wt);
    out.extend_from_slice(&wire[start..end]);
    Result.Ok(())
}
```

## エラーモデル {#error-model}

`ProtobufError` は `Display`、`Debug`、`PartialEq`、および `Eq` を実装し、`DecodeResult<T>` は `Result<T, ProtobufError>` です。

```verum
public type ProtobufError is
    | UnexpectedEof
    | VarintOverflow
    | InvalidWireType(UInt8)
    | InvalidLength { public declared: Int, public available: Int }
    | LengthTooLarge { public declared: Int, public limit: Int }
    | InvalidUtf8
    | InvalidFieldNumber(UInt64)
    | UnsupportedGroup;
```

| バリアント | ペイロード | 返される条件 |
| --- | --- | --- |
| `UnexpectedEof` | *(なし)* | タグ、varint、または固定長フィールドの途中で入力が終了した。 |
| `VarintOverflow` | *(なし)* | varint が 10 バイトを超えたか、10 バイト目に無効な上位ビットを含んでいた。 |
| `InvalidWireType` | `(UInt8)` | タグの下位 3 ビットが `{0, 1, 2, 3, 4, 5}` の範囲外（具体的には `6` または `7`）だった。 |
| `InvalidLength` | `{ public declared: Int, public available: Int }` | 長さ区切りペイロードが残りのバッファバイト数を超えている。 |
| `LengthTooLarge` | `{ public declared: Int, public limit: Int }` | 宣言された長さが `MAX_LENGTH_DELIM`（32 MiB）または `Int.MAX` を超えている。 |
| `InvalidUtf8` | *(なし)* | `read_string` が無効な UTF-8 バイト列に遭遇した。 |
| `InvalidFieldNumber` | `(UInt64)` | タグが予約済みフィールド番号 `0` にデコードされた。 |
| `UnsupportedGroup` | *(なし)* | 非推奨の proto2 グループワイヤ型 `3` または `4`。 |

## ステータス {#status}

| ファイル | ステータス | 備考 |
| --- | --- | --- |
| `mod.vr` | **undocumented** | ルート再エクスポートのみ。 |
| `error.vr` | **partial** | [core-tests/protobuf/error](https://github.com/verum-lang/verum/tree/main/core-tests/protobuf/error) — `ProtobufError` バリアント、等価性マトリクス、`Display`、および `Debug`。 |
| `wire.vr` | **stable** | [core-tests/protobuf/wire](https://github.com/verum-lang/verum/tree/main/core-tests/protobuf/wire) — インタプリタ上での `WireType`、正規 10 バイト varint、ZigZag、固定幅、`ProtobufCursor`、`MAX_LENGTH_DELIM`、および `skip`。 |

## 関連項目 {#see-also}

- [`core.encoding`](/ja/docs/stdlib/encoding) — JSON、Base64、hex、およびスタンドアロン varint コーデック。
- [`core.net` / HTTP/2](/ja/docs/stdlib/http2) — gRPC と Connect の下層で使用される HTTP/2 フレーミング。
- [`core.compress`](/ja/docs/stdlib/compress) — gzip および Zstd メッセージ圧縮。
