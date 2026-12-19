---
title: core.protobuf — Protocol Buffers ワイヤフォーマットコーデック
description: 正規 Protocol Buffers ワイヤフォーマット（Google の google.protobuf）向けの低レベルエンコーダ / デコーダ。ストリーミング Cursor リーダーおよびゼロコピービューヘルパを備えたタグ / varint / 固定長 / 長さ区切りエンコーディング。
status: regression-only
locale: "ja"
canonicalId: "stdlib/protobuf"
canonicalSha256: "8a65d14896bc9c90"
slug: "/ja/docs/stdlib/protobuf"
---

# `core.protobuf` — Protocol Buffers ワイヤフォーマットコーデック {#core-protobuf-protocol-buffers-wire-format-codec}

正規 Protocol Buffers ワイヤフォーマット向けの低レベルエンコーダ / デコーダです。gRPC や Connect のクライアント／サーバ向けにメッセージレイアウトを手組みしたり、protobuf を話す外部サービスと連携したり、varint / 長さ区切りフレーミング語彙を再利用するアドホックなバイナリプロトコルを実装したりするのに十分な機能を備えています。

（`.proto` ファイルからの）スキーマ駆動コード生成は、メタプログラミングによる別個のフォローアップ課題です。このモジュールは意図的にワイヤ層に留めることで、呼び出し側が任意の ADT と自由に組み合わせられるようにしています。

## 仕様との整合性 {#spec-alignment}

| 関心事 | 典拠 |
|---------|-----------|
| ワイヤフォーマット | [Google Protocol Buffers Wire-Format Spec](https://protobuf.dev/programming-guides/encoding/) |
| Varint エンコーディング | リトルエンディアン base-128；MSB = 継続ビット |
| ZigZag 符号付き整数エンコーディング | `(n << 1) ^ (n >> 31)`（32 ビット）、`(n << 1) ^ (n >> 63)`（64 ビット） |
| Fixed32 / Fixed64 | `float` / `double` 用の IEEE 754 `bitcast`；リトルエンディアン |
| 長さ区切り（Length-delimited） | Varint 長さプレフィックスに続いて `len` バイトの生データ |
| グループワイヤ型（3, 4） | 拒否 — proto2 専用であり、仕様により非推奨 |

## モジュール構成 {#module-layout}

| サブモジュール | 目的 |
|-----------|---------|
| `core.protobuf.wire` | `WireType`、varint / ZigZag / 固定長 / 長さ区切りコーデック、`Cursor` |
| `core.protobuf.error` | `ProtobufError`、`DecodeResult<T> = Result<T, ProtobufError>` |

## ワイヤ型 {#wire-types}

| ワイヤ値 | バリアント | 用途 |
|------------|---------|----------|
| 0 | `WireType.Varint` | `int32`、`int64`、`uint32`、`uint64`、`bool`、`enum`、`sint32`、`sint64` |
| 1 | `WireType.Fixed64` | `fixed64`、`sfixed64`、`double` |
| 2 | `WireType.LengthDelim` | `string`、`bytes`、埋め込みメッセージ、packed repeat |
| 3 | *（バリアントなし — 拒否）* | proto2 グループ開始；`WireType` はモデル化せず、`WireType.from_u8` は `ProtobufError.UnsupportedGroup` を返す |
| 4 | *（バリアントなし — 拒否）* | proto2 グループ終了；同上 |
| 5 | `WireType.Fixed32` | `fixed32`、`sfixed32`、`float` |

```verum
public type WireType is
    | Varint
    | Fixed64
    | LengthDelim
    | Fixed32;
```

## タグエンコーディング {#tag-encoding}

タグは `(field_number << 3) | wire_type` に等しい varint です。

```verum
public fn tag_value(field_number: UInt32, wire_type: WireType) -> UInt32;
public fn write_tag(out: &mut List<Byte>, field_number: UInt32, wire_type: WireType);
```

フィールド番号 `0` は予約されています（デコード時は `ProtobufError.InvalidFieldNumber(0)` で拒否されます）。

## エンコーダ API {#encoder-api}

```verum
public fn write_varint(out: &mut List<Byte>, value: UInt64);

public fn write_sint32(out: &mut List<Byte>, value: Int32);   // ZigZag + varint
public fn write_sint64(out: &mut List<Byte>, value: Int64);

public fn write_fixed32(out: &mut List<Byte>, value: UInt32);
public fn write_fixed64(out: &mut List<Byte>, value: UInt64);

public fn write_float32(out: &mut List<Byte>, value: Float);
public fn write_float64(out: &mut List<Byte>, value: Float);

public fn write_bool(out: &mut List<Byte>, value: Bool);

public fn write_string(out: &mut List<Byte>, value: &Text);
public fn write_bytes(out: &mut List<Byte>, value: &[Byte]);
```

規則：

- `write_string` / `write_bytes` は長さの varint を前置し、その後に生バイト列を追加します（書き込み時の UTF-8 再検証は行いません — `Text` サーフェスが構築時に UTF-8 を保証するためです）。
- `write_float32` / `write_float64` は `to_bits` + `write_fixed32 / _64` を介して IEEE 754 ビットパターンを出力します — エイリアシングはゼロで、`Text` を経由する往復もありません。
- 完全なメッセージの組み立ては厳密に「タグの後にペイロード」となります：

```verum
// message M { int32 f1 = 1; string f2 = 2; fixed64 f3 = 3; }
let mut out: List<Byte> = [];
write_tag(&mut out, 1, WireType.Varint);       write_varint(&mut out, 150_u64);
write_tag(&mut out, 2, WireType.LengthDelim);  write_string(&mut out, &"hello");
write_tag(&mut out, 3, WireType.Fixed64);      write_fixed64(&mut out, 0xDEAD_BEEF_u64);
```

## ZigZag 符号付き varint エンコーディング {#zigzag-signed-varint-encoding}

```text
encoded = (n << 1) ^ (n >> 31)     // sint32
encoded = (n << 1) ^ (n >> 63)     // sint64
```

4 つの純粋ヘルパによって実装されます：

```verum
public fn encode_zigzag_32(n: Int32) -> UInt32;
public fn encode_zigzag_64(n: Int64) -> UInt64;
public fn decode_zigzag_32(n: UInt32) -> Int32;
public fn decode_zigzag_64(n: UInt64) -> Int64;
```

`write_sint32` / `write_sint64` は `encode_zigzag_*` と `write_varint` を合成し、`read_sint32` / `read_sint64` はその逆操作を合成します。

## デコーダ API（低レベル） {#decoder-api-low-level}

```verum
public fn read_varint(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>;
public fn read_sint32(buf: &[Byte], pos: Int) -> Result<(Int32, Int), ProtobufError>;
public fn read_sint64(buf: &[Byte], pos: Int) -> Result<(Int64, Int), ProtobufError>;
public fn read_fixed32(buf: &[Byte], pos: Int) -> Result<(UInt32, Int), ProtobufError>;
public fn read_fixed64(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>;
```

各関数は `(decoded_value, new_pos)` を返すため、呼び出し側は明示的な位置変数を管理せずに同じバッファから読み取りを連鎖できます。`new_pos - pos` が消費されたバイト数です。

## ストリーミングリーダー — `Cursor` {#streaming-reader-cursor}

```verum
public type Cursor is {
    buf: &[Byte],
    pos: Int,
};

let mut cursor = Cursor.new(&buf);
while !cursor.at_end() {
    let (field, wire_type) = cursor.read_tag()?;
    match (field, wire_type) {
        (1, WireType.Varint)      => handle_f1(cursor.read_varint()?),
        (2, WireType.LengthDelim) => handle_f2(cursor.read_string()?),
        (3, WireType.Fixed64)     => handle_f3(cursor.read_fixed64()?),
        (_, wt)                   => cursor.skip(wt)?,   // 未知のフィールドを転送
    }
}
```

Cursor メソッドリファレンス：

| メソッド | 戻り値 |
|--------|---------|
| `read_tag()` | `(field_number: UInt32, wire_type: WireType)` |
| `read_varint()` / `read_sint32` / `read_sint64` | デコードされた整数 |
| `read_fixed32` / `read_fixed64` | リトルエンディアンでデコードされた値 |
| `read_bool()` | varint からの `Bool`（`0` ↔ `false`、非ゼロ ↔ `true`） |
| `read_string()` | UTF-8 検証済みの `Text`（不正な入力では `InvalidUtf8` を生成） |
| `read_bytes()` | 所有権を持つ `List<Byte>` |
| `read_length_delim_view()` | `(offset: Int, len: Int)` — `buf` へのゼロコピービュー |
| `skip(wire_type)` | 未知の形状を持つフィールドをスキップして進める |
| `at_end()` | `Bool` — `pos == buf.len()` のとき true |

`read_length_delim_view` の形式はゼロコピーな gRPC / Connect デコーダにおけるパフォーマンス上の重要パスです。呼び出し側は新しい `List<Byte>` を割り当てるのではなく、ソースバッファへ直接スライスします。

## エラーモデル {#error-model}

```verum
public type ProtobufError is
    | UnexpectedEof
    | VarintOverflow
    | InvalidWireType(UInt8)
    | InvalidLength { declared: Int, available: Int }
    | InvalidUtf8
    | InvalidFieldNumber(UInt64)
    | LengthTooLarge { declared: Int, limit: Int }
    | UnsupportedGroup;

public type DecodeResult<T> is Result<T, ProtobufError>;
```

| バリアント | 発生条件 |
|---------|------|
| `UnexpectedEof` | リーダーがフィールド途中でバッファ末尾に到達した |
| `VarintOverflow` | varint の継続連鎖が 10 バイトを超えた（仕様上限） |
| `InvalidWireType { bits }` | 下位 3 ビットが `{0,1,2,3,4,5}` 以外だった |
| `InvalidLength { declared, available }` | 長さ区切りプレフィックス > 残りバッファ長 |
| `InvalidUtf8` | `read_string` が Unicode スカラ値の検証に失敗した |
| `InvalidFieldNumber(0)` | フィールド番号 0（仕様により予約済み） |
| `UnsupportedGroup` | ワイヤ型 3 または 4（非推奨の proto2 グループ） |

## パフォーマンス上の注意 {#performance-notes}

- varint の読み書きは 10 バイト（`UInt64` オーバーフローを防ぐ仕様上限）で抑えられたタイトなループです。悪意ある入力が 10 バイトを超えて継続ビットを立て続けた場合、`VarintOverflow` が発生します。
- 固定幅の読み書きは単一のリトルエンディアンロード／ストアです。x86-64 では単一の `MOV`（AOT パス）または 4/8 バイトの memcpy（インタープリタ）にコンパイルされます。
- `read_length_delim_view` は `(offset, len)` のペアを返すため、呼び出し側はコピーなしで入力バッファへスライスできます — これがゼロコピー gRPC のホットパスです。
- `read_string` における UTF-8 検証は `core.text.text.from_utf8` と同じ DFA を使用し、有効な ASCII に対しては高速パスを通ります。

## 未知フィールドの転送 {#unknown-field-forwarding}

スキーマバージョン N を実装する gRPC サーバは、受信リクエスト内の未知フィールドを変更せずに上流サービスへ転送しなければなりません。`Cursor.skip(wire_type)` 呼び出しはペイロードを検査せずに任意のフィールドを読み飛ばします。これと現在バッファ範囲のキャプチャを組み合わせることで、呼び出し側は生の未知バイト列をレスポンスに再出力できます。

```verum
fn forward_unknown(cursor: &mut Cursor, out: &mut List<Byte>, field: UInt32, wt: WireType) -> DecodeResult<()> {
    let start = cursor.pos;
    cursor.skip(wt)?;
    let raw = &cursor.buf[start..cursor.pos];
    write_tag(out, field, wt);
    for b in raw { out.push(*b); }
    Ok(())
}
```

## 関連項目 {#see-also}

- [`stdlib/encoding`](/ja/docs/stdlib/encoding) — ワイヤフォーマットが protobuf ではない場合の JSON / CBOR / MessagePack / Base64 / varint コーデック。
- [`stdlib/http2`](/ja/docs/stdlib/http2) — gRPC / Connect が利用するトランスポート。
- `.proto` スキーマ規約については Google の [protobuf 言語ガイド](https://protobuf.dev/programming-guides/proto3/) を参照してください。
