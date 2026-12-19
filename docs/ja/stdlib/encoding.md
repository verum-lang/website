---
title: encoding
description: "データエンコーディングおよびシリアライズ（JSON、JSONB、BSON、CBOR、MessagePack、Base64/32/58、hex、PEM、JCS、JSON Pointer、JSON Patch、varint、DER）"
status: regression-only
locale: "ja"
canonicalId: "stdlib/encoding"
canonicalSha256: "2f519de453f15bb4"
slug: "/ja/docs/stdlib/encoding"
---

# `core.encoding` {#core-encoding}

**レイヤー 4.7 — データエンコーディングおよびシリアライズ**

本番コードで通常必要となるあらゆるワイヤーフォーマットに対応した、純粋な Verum 製エンコーダおよびデコーダです。テキスト形式のエンコーディング（JSON、Base64/32/58、hex、PEM）、バイナリワイヤーフォーマット（CBOR、MessagePack、DER、varint）、およびそれらの上に構築される相互運用性に不可欠な「正規化（canonical）」／「ポインタ（pointer）」サブフォーマットを網羅しています。

## サブモジュール {#submodules}

| サブモジュール | 用途 | 参照仕様 |
|-----------|---------|-----------|
| `encoding.json` | JSON の `JsonValue` へのパースおよびシリアライズ | RFC 8259 |
| `encoding.jsonb` | バージョン接頭辞付きバイナリ JSON エンベロープ | `core.encoding.jsonb` |
| `encoding.value` | JSON と共有 `Value` 型との相互変換 | `core.encoding.value` |
| `encoding.jcs` | JSON Canonicalization Scheme（署名向けの決定的表現） | RFC 8785 |
| `encoding.json_pointer` | JSON サブ値参照用のパス構文 | RFC 6901 |
| `encoding.json_patch` | JSON Patch ドキュメント変換 | RFC 6902 |
| `encoding.bson` | バイナリ JSON ドキュメントコーデック | BSON v1.1 |
| `encoding.cbor` | Concise Binary Object Representation | RFC 8949 |
| `encoding.msgpack` | MessagePack バイナリエンコーダ／デコーダ | spec.md |
| `encoding.base64` | Base64（および URL セーフバリアント） | RFC 4648 §4 / §5 |
| `encoding.base32` | Base32（大文字小文字を区別しない、末尾ビット検証付き） | RFC 4648 §6 |
| `encoding.base58` | Bitcoin 形式 Base58 + Base58Check | Satoshi |
| `encoding.hex` | 小文字 16 進エンコーダ + デコーダ | RFC 4648 §8 |
| `encoding.pem` | DER ブロブ用 PEM テキストエンベロープ | RFC 7468 |
| `encoding.varint` | SQLite の 1〜9 バイト varint および QUIC の 1/2/4/8 バイト varint | sqlite.org / RFC 9000 §16 |
| `encoding.der` | ASN.1 Distinguished Encoding Rules | X.690 |

**LEB128**（Protocol Buffers 形式、リトルエンディアン）は、ここで重複実装するのではなく、そのワイヤーフォーマットと合わせて `core.protobuf.wire` に配置されています。

## `json` {#json}

```verum
mount core.encoding.json.*;

public type JsonValue is
      JsonNull
    | JsonBool(Bool)
    | JsonInt(Int)
    | JsonFloat(Float)
    | JsonString(Text)
    | JsonArray(List<JsonValue>)
    | JsonObject(Map<Text, JsonValue>);

public type JsonMap is Map<Text, JsonValue>;

public fn parse(source: &Text) -> Result<JsonValue, JsonError>;
public fn parse_strict(source: &Text, max_bytes: Int) -> Result<JsonValue, JsonError>;
public fn parse_value(source: &Text) -> Result<JsonValue, JsonError>;
public fn decode_bytes(source: &[Byte]) -> Result<JsonValue, JsonError>;
public fn stringify(value: &JsonValue) -> Text;
public fn stringify_pretty(value: &JsonValue) -> Text;
```

`JsonValue` は `PartialEq` を実装します。配列は先頭から要素ごとに比較されます。オブジェクトは挿入順序に関係なく、キーと対応する値によって比較されます。文字列は Unicode の内容によって比較されます。JSON Patch の `test` 操作も同じ比較を使用します。[RFC 6902 §4.6](https://www.rfc-editor.org/rfc/rfc6902#section-4.6)

`JsonInt` と `JsonFloat` は、同じ数値を表す場合に等しいと判定されます。たとえば、整数 `9007199254740993` は binary64 値 `9007199254740992.0` と異なります。直接構築された `JsonFloat(Float.nan())` は、配列やオブジェクトの内部にある場合を含め、自身と等しくないと判定されます。JSON 値を比較するジェネリックコードでは `PartialEq` を要求できます。

`parse` は完全なドキュメントを読み取り、末尾の余分な内容、コメント、末尾のカンマ、およびシングルクォート文字列を拒否します。重複したオブジェクトキーでは最後の値が保持されます。`decode` は `parse` のエイリアスであり、`encode` は `stringify` のエイリアスです。

`parse_strict` は呼び出し側が指定するバイト数上限を追加し、同じオブジェクト内の `"name"` と `"\u006eame"` のような表記揺れを含め、デコード後に重複するキーを `DuplicateKey` で拒否します。この規則はネストされたオブジェクトにも適用されますが、別々のオブジェクトにおける同一キーは許可されます。上限は JSON 文字列やコンテナを構築する前に、空白やエスケープを含む UTF-8 ソース全体に対してカウントされます。上限を超えたドキュメントは `DocumentTooLarge` を返し、負の上限は `InvalidLimit` を返します。上限 0 では空でないドキュメントはいずれも受理されません。

どちらの完全ドキュメントパーサーも、パーサーのネスト深度、文字列長、およびコレクション上限を保持します。`parse_value` は 1 つの値を読み取り、後続の余分な内容を許容しますが、残りの入力もオフセットも返しません。これはインクリメンタルイベントパーサーではありません。

パースは所有権付きの値ツリーを構築します。文字列には `Text` ストレージが、配列とオブジェクトには `List` と `Map` ストレージが使用されます。このパーサーにゼロアロケーション保証はありません。戻り値は常に `JsonValue` であり、レコードアノテーションや `@derive(Deserialize)` によってパーサーの戻り値型が変わることはありません。明示的なフィールド検証については [JSON クックブック](/ja/docs/cookbook/json)を参照してください。

`decode_bytes` は `parse` を呼び出す前に `Text.from_utf8_lossy` でテキストを構築します。不正な UTF-8 を拒否する必要がある場合は、`Text.from_utf8` でバイト列を検証してそのエラーを処理してから `parse_strict` を呼び出してください。

`stringify` はコンパクトな出力を `Text` に構築します。`stringify_pretty` は固定の 2 スペースインデントを使用します。いずれもライターシンクやフォーマットオプションを受け取りません。オブジェクトメンバーはマップの反復順序に従い、正規のキーソートは行いません。シリアライズ前に浮動小数点数が有限値であることを確認してください。シリアライザは検証エラー結果を返さず、`Text` を返します。

`JsonError` は `kind`、`message`、`line`、`column`、および `byte_offset` を公開します。パーサーの行番号と列番号は 1 から始まります。列番号はその行の先頭からの UTF-8 バイト数をカウントします。バイトオフセットは 0 から始まり、入力全体の先頭からカウントされます。重複キーの診断は、重複したキーの開き引用符を指します。入力末尾でのエラーでは、オフセットが入力長と等しくなることがあります。

呼び出し側はこれらの診断レコードを構築および更新できます。アプリケーションのフィールド検証では、独自の規則に対して別の診断を使用できます。公開シグネチャとパーサーの動作は [`core/encoding/json.vr`](https://github.com/verum-lang/verum/blob/main/core/encoding/json.vr) で定義されています。

## `value` {#value}

`from_json(&json)` は JSON オブジェクトをソースマップの反復順序で `VMap` エントリへ変換します。ネストされたオブジェクトと配列はその内容を保持します。`to_json(&value)` は `Result` を返し、バイト列、UUID、decimal128 値、タイムスタンプ、および拡張値に対して変換エラーを報告します。

`VMap` 内でオブジェクト名が重複している場合、`to_json` は `CeDuplicateMapKey(name)` を返します。JSONB の `encode_value` 関数はこのエラーを `JbeBadValue` 内に保持します。`to_json_lossy` は重複した各名前について最後の値を保持します。`to_json_lossy(&value)` はタイムスタンプを整数ミリ秒として表現します。バイナリデータは `bytes:`、`uuid:`、`decimal:`、または `ext(tag):` の接頭辞を付けた小文字 16 進文字列として書き出します。たとえば、バイト列 `[0_u8, 15_u8, 160_u8, 255_u8]` は JSON 文字列 `"bytes:000fa0ff"` を生成します。

## `base64` {#base64}

```verum
mount core.encoding.base64.*;

public fn encode(input: &[Byte]) -> Text;              // RFC 4648 §4
public fn encode_url(input: &[Byte]) -> Text;          // §5 URL セーフアルファベット
public fn decode(input: &Text) -> Result<List<Byte>, Base64Error>;
public fn decode_url(input: &Text) -> Result<List<Byte>, Base64Error>;
```

デフォルトのエンコーダは `=` パディングを出力します。URL セーフバリアントは `+/` の代わりに `-_` を使用し、パディングを省略します（Web 親和性の高い形式）。

### 正規性 {#canonicality}

どちらのデコーダも RFC 4648 §3.5 の末尾ビット規則を強制します。すなわち、最終文字の未使用下位ビットはゼロでなければなりません。また、どちらも非正規のパディング形状を拒否します — 複数の異なる入力が同じバイト列にデコードされることは JWT やケイパビリティトークンの等値性検査における可鍛性（malleability）の攻撃面となるため、デコーダは非正規パディングを `Base64Error.InvalidPadding` として扱います。

| `n % 4` | 標準 `decode` | URL セーフ `decode_url` |
|---------|-------------------|------------------------|
| 0 | 受理（完全ブロック） | 受理 |
| 1 | `InvalidLength` | `InvalidLength`（余剰末尾文字） |
| 2 | `==` が必須（`AABB==`）；`AA` は拒否 | `AA`（パディングなし）**または** `AA==` を受理；`AA=`（中途半端な形式）は拒否 |
| 3 | `=` が必須（`AAA=`）；`AAA` は拒否 | `AAA`（パディングなし）**または** `AAA=` を受理；`AAA==` は拒否 |

不正なパディング形状（`AA=` や `AAA==` など）を持つ URL セーフ入力は `InvalidPadding` で拒否されます。

## `hex` {#hex}

```verum
mount core.encoding.hex.*;

public fn encode(input: &[Byte]) -> Text;                 // 小文字
public fn decode(input: &Text) -> Result<List<Byte>, HexError>;
```

大文字・小文字を区別しないデコーダ、小文字エンコーダ（RFC 4648 §8 に準拠）です。

## `varint` — SQLite 形式 {#varint-sqlite-style}

```verum
mount core.encoding.varint.*;

public fn sqlite_encoded_len(value: Int64) -> Int;
public fn sqlite_encode_into(out: &mut List<Byte>, value: Int64) -> Int;
public fn sqlite_encode(value: Int64) -> List<Byte>;
public fn sqlite_decode(buf: &[Byte], start: Int) -> Result<(Int64, Int), VarintError>;
public fn sqlite_decode_first(buf: &[Byte]) -> Result<(Int64, Int), VarintError>;
public fn sqlite_skip(buf: &[Byte], start: Int) -> Result<Int, VarintError>;
```

SQLite ファイルフォーマット全体で使用されているビッグエンディアン 1〜9 バイト形式です（[sqlite.org/fileformat2.html](https://www.sqlite.org/fileformat2.html) の "Varint" を参照）。バイト 1〜8 は MSB に継続ビット、下位に 7 データビットを持ち、バイト 9（存在する場合）は継続ビットなしで残りの 8 ビットを保持します。符号付き i64 の全範囲がカバーされます — 先にジグザグエンコードする LEB128 とは異なり、負の値は最上位ビットが常にセットされているため 9 バイト形式を使用します。

エラー（`VarintErrorKind`）:

| 種別 | 発生条件 |
|------|------|
| `Truncated` | 入力バッファが varint の途中またはバイト 9 より前で終了した |
| `Overflow` | 将来の拡張向けに予約；i64 のいかなる入力でも発生しません |

## `jcs` — JSON Canonicalization Scheme（RFC 8785） {#jcs-json-canonicalization-scheme-rfc-8785}

`canonicalize_str` は一意な JSON メンバー名を要求します。片方の表記が Unicode エスケープを使用していても、重複キーは拒否されます。正規化されたオブジェクトは、ネストされたオブジェクトを含め、メンバー名を UTF-16 コード単位順にソートします。

```verum
mount core.encoding.jcs.{canonicalize_value, canonicalize_str};

public fn canonicalize_value(v: &JsonValue) -> Result<Text, JcsError>;
public fn canonicalize_str(input: &Text) -> Result<Text, JcsError>;
```

署名ワークフローで必要とされる決定的な JSON シリアライズです — マップキーの挿入順序に関係なくバイト単位で同一の出力を生成するため、署名者と検証者が同じ入力を得られます。

| 規則 | § | 効果 |
| ---- | --- | ------ |
| キーを UTF-16 コード単位でソート | 3.2.3 | `{"b":1,"a":2}` → `{"a":2,"b":1}` |
| 空白なし | 3.2.4 | コンパクト形式 |
| 整数値の浮動小数点数を整数表記に折りたたむ | 3.2.2.1 | `1.0` → `1` |
| 最小限の文字列エスケープ | 3.2.1 | `"`、`\`、`U+0000..U+001F` のみ |

JWS-on-JSON、W3C Verifiable Credentials、DID、Matrix ルームイベント、署名付きビルドマニフェストなどで使用されます。

```verum
let canonical = jcs.canonicalize_str(&raw_json)?;
let digest = sha256(canonical.as_bytes());
```

追加面文字（U+10000 以降）は比較前に UTF-16 サロゲートペアへデコードされるため、ソート順序は他の JCS 実装が使用する `JSON.stringify(sorted)` 形式と一致します。`NaN` / ±Inf 値は `UnsupportedValue` を返します — JSON はそれらを表現できません。

## `json_pointer` — JSON Pointer（RFC 6901） {#jsonpointer-json-pointer-rfc-6901}

```verum
mount core.encoding.json_pointer.{
    JsonPointer, parse, format_json_pointer, resolve,
};

public fn parse(s: &Text) -> Result<JsonPointer, JsonPointerError>;
public fn format_json_pointer(p: &JsonPointer) -> Text;
public fn resolve(p: &JsonPointer, doc: &JsonValue) -> Maybe<JsonValue>;
```

JSON ドキュメント内部の特定のサブ値を参照するためのパス構文です。JSON Patch（RFC 6902）、OpenAPI `$ref`、JSON Schema トラバーサル、および CRDT 操作変換の基盤となる構成要素です。

| トークン | 例 | 意味 |
| ----- | ------- | ------- |
| `""` | ルート | ドキュメント全体 |
| `"/foo"` | `document["foo"]` | 名前によるプロパティ指定 |
| `"/foo/0"` | `document["foo"][0]` | 配列インデックス |
| `"/a~1b"` | `document["a/b"]` | `/` のエスケープ |
| `"/m~0n"` | `document["m~n"]` | `~` のエスケープ |

プログラムから構築するためのビルダー API です。

```verum
let p = JsonPointer.root()
    .push(Text.from("users"))
    .push(Text.from("0"))
    .push(Text.from("name"));
let s = json_pointer.format_json_pointer(&p);   // "/users/0/name"
```

## `cbor` — Concise Binary Object Representation（RFC 8949） {#cbor-concise-binary-object-representation-rfc-8949}

`CborValue.as_int()` は、デコードされた値が `Int` に収まる場合、いずれの CBOR 整数メジャー型に対しても `Maybe.Some(Int)` を返します。その他の値型および範囲外の整数は `Maybe.None` を返します。負整数のペイロード 0 は −1 を表します。

```verum
mount core.encoding.cbor.{CborValue, encode, decode, encode_canonical};

public fn encode(v: &CborValue) -> List<Byte>;
public fn decode(bytes: &[Byte]) -> Result<CborValue, CborError>;
public fn encode_canonical(v: &CborValue) -> List<Byte>;   // §4.2
```

COSE（RFC 9052）、CWT（RFC 8392）、WebAuthn アテステーション、IoT / CoAP ペイロード、および Verum 自身の標準ライブラリディスクキャッシュヘッダで使用されるコンパクトな自己記述型バイナリ形式です。

型カバレッジ: 符号なし／負の整数、バイト列、テキスト文字列、配列、マップ、タグ付き値、bool/null/undefined、半精度／単精度／倍精度浮動小数点数。デコーダは確定長形式および不定長形式の両方を受理し、エンコーダは（§4.1 の推奨に従い）確定長形式のみを出力します。f16/f32 ペイロードはビット単位の厳密な手動変換によって f64 へ拡張されます — float キャスト組み込み関数への依存はありません。

不正な形式のテキスト文字列は `CborError.InvalidUtf8` を返します。不定長テキスト文字列の各チャンクには完全な Unicode スカラーが含まれていなければなりません。1 つのスカラーのバイト列をチャンク間で分割した場合もこのエラーを返します。

`encode_canonical` は決定的な署名のためにマップキーをエンコード済みバイト列の辞書順でソートします（COSE で要求される形式です）。

## `msgpack` — MessagePack {#msgpack-messagepack}

```verum
mount core.encoding.msgpack.{MsgPackValue, encode, decode};
```

Redis RESP3、Pinterest MySQL アダプタ、PyPy、および Erlang / Ruby / Python の msgpack ライブラリなどで使われる JSON のバイナリ代替形式です。完全な型カバレッジを備えています: nil / bool / int（最小コンテナエンコーディングを用いた u64 / i64 範囲）/ float32 / float64 / str / bin / array / map / ext。エンコーダは各値に対して最もコンパクトなワイヤー形式を自動選択し、デコーダはすべての固定長および 8/16/32 ビット長バリアントを処理します。

ネスト深度は `MAX_MSGPACK_NESTING = 128` で保護されており、病的な入力はスタックオーバーフローを起こす代わりに `NestingTooDeep` を返します。完全な値の後に続く余分なバイトは `TrailingBytes` を返します — 暗黙の部分パースは行いません。

不正な形式の文字列ペイロードをデコードすると `MsgPackError.InvalidUtf8` を返します。バイナリペイロードは `0xFF` を含む任意のバイトをそのまま保持します。

## `base32` — RFC 4648 §6 / §7 {#base32-rfc-4648-6-7}

```verum
mount core.encoding.base32.{
    encode, decode, decode_no_pad,                    // §6 標準アルファベット
    encode_hex, decode_hex, decode_hex_no_pad,        // §7 ExtendedHex アルファベット
};
```

標準アルファベットは `A-Z` + `2-7` で、デコード時は大文字・小文字を区別せず、8 文字の倍数になるよう `=` でパディングされます。ExtendedHex アルファベットは `0-9` + `A-V` です（NSEC3 ハッシュ化オーナー名で使用され、元のバイト列とソート順序が一致します）。

### 正規性 {#canonicality-1}

末尾ビット検証: 最後のクインテット（5 ビット組）の未使用下位ビットはゼロでなければなりません（非ゼロの場合は `TrailingBits`）。さらに、デコーダは非正規のパディング文字数を拒否します。RFC 4648 §6 は `pad ∈ {0, 1, 3, 4, 6}`（それぞれ 5 / 4 / 3 / 2 / 1 バイトをエンコード）を定めています。他の文字数を許すと、攻撃者が未使用の実文字を書き換えて同一の TOTP シークレットやオニオンアドレスに対して複数の異なるエンコーディングを偽造できてしまいます。デコーダはこれらを `Base32Error.InvalidLength(pad)` として報告します。

| pad | 有効 | エンコードされるバイト数 |
|-----|-------|---------------|
| 0 | yes | 5（完全ブロック） |
| 1 | yes | 4 |
| 2 | **no** | 非正規 |
| 3 | yes | 3 |
| 4 | yes | 2 |
| 5 | **no** | 非正規 |
| 6 | yes | 1 |
| 7, 8 | **no** | 非正規 |

`decode_no_pad` / `decode_hex_no_pad` はパディングを省略した QR コード形式の入力を受理します — TOTP シークレットの共有（Google Authenticator）で使用されます。合成されるパディングは常に正規の集合に収まるため、同じ検証ゲートが適用されます。

## `base58` — Bitcoin 形式 {#base58-bitcoin-style}

```verum
mount core.encoding.base58.{
    encode, decode, encode_check, decode_check, BASE58_ALPHABET,
};
```

アルファベットは `123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz` です（コピー＆ペースト時の人間による見間違いを防ぐため `0`、`O`、`I`、`l` を除外しています）。先頭のゼロバイトは先頭の `1` にマップされます（従来の Bitcoin 規則）。`encode_check` / `decode_check` は 4 バイトの二重 SHA256 サフィックスを付与します — 1 文字の誤りが検証を通過する確率は 2^-32 です。

Bitcoin レガシーアドレス（P2PKH / P2SH）、Solana 公開鍵、Stellar StrKey、IPFS v0 CID、Monero サブアドレスなどで使用されます。

## `pem` — RFC 7468 {#pem-rfc-7468}

`core.encoding.pem` はラベル付きブロックをエンコードおよびデコードします。各 `PemBlock` はそのラベルとデコード済みバイト列を公開します。`encode_block` および `encode_bundle` は Base64 を 64 文字ごとに折り返します。

`decode_all` はバンドルを検証し、すべてのブロックを入力順で返します。`decode_one` もバンドルを検証し、最初のブロックを返します。インクリメンタルに読み取るには、`PemReader.new(&text)` で `PemReader` を作成します。`next_block()` を呼び出すたびに、ブロック、入力の終端、または `PemError` のいずれかが返されます。リーダーは各ブロックを読み取る際にプリアンブルテキストをスキップし、ラベルの一致、Base64 データ、およびサイズ上限を検証します。

## `der` {#der}

`DerReader.peek_tag()` はカーソルを進めずに次の ASN.1 タグを返します。`read_tag_length()` はタグとペイロード長を返し、最初のペイロードバイトの位置へ進みます。`Tag` リテラルは 3 つの公開フィールドを持ちます。`class_` は `TagClass` を保持し、`constructed` は構造化ビット、そして `number` はデコードされた `UInt32` タグ番号です。

`DerReader.new(input)` は入力スライスを所有権付きのバイトリストへコピーします。リーダーの現在のバイトオフセットを確認するには `position()` を使用してください。他モジュールのパーサーは `kind`、`position`、および `message` を持つ `DerError` レコードを構築でき、デコーダがエラーを返した際にこれらのフィールドを読み取ることができます。

`read_utc_time()` および `read_generalized_time()` はグレゴリオ暦の日付、時刻、および末尾の UTC マーカーを検査します。パースされた `DerTime` は `unix_seconds()` を公開します。UTCTime の年 50〜99 は 1950〜1999 年を、年 00〜49 は 2000〜2049 年を指します。1970 年より前の日付は負の Unix タイムスタンプを生成します。X.509 の呼び出し側は `CertValidity.unix_bounds()` を使用して両端（両端を含む）の境界値を読み取ることができます。

`DerReader.skip_element()` は完全な 1 つのタグ、長さ、およびペイロードを消費します。途中で途切れた要素は `DerError` を返します。デコードされた `BitString` には、バイト列と最終バイト内の未使用ビット数を返す `into_parts()` メソッドがあります。

## 例 — JSON のラウンドトリップ {#example-json-round-trip}

```verum
mount core.encoding.json.{parse, stringify, JsonValue, JsonError};

fn round_trip() -> Result<Text, JsonError> {
    let raw = "{\"id\": 42, \"tags\": [\"a\", \"b\"]}";
    let value = parse(&raw)?;
    Result.Ok(stringify(&value))
}
```

## 例 — Bearer トークンのエンコード {#example-bearer-token-encoding}

```verum
mount core.encoding.base64.encode_url;
mount core.hash.crypto.sha256.Sha256;

fn bearer_from_secret(secret: &[Byte]) -> Text {
    let digest = Sha256.digest(secret);
    encode_url(&digest)
}
```
