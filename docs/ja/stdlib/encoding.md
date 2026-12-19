---
title: "encoding"
description: "データのエンコードおよびシリアライズ（JSON、CBOR、MessagePack、Base64/関連サブセット、hex、PEM、JCS、JSON Pointer、varint、DER）"
status: regression-only
locale: "ja"
canonicalId: "stdlib/encoding"
canonicalSha256: "469ac231d84ef5d5"
slug: "/ja/docs/stdlib/encoding"
---

# `core.encoding` {#core-encoding}

**レイヤ 4.7 — データのエンコードとシリアライズ**

本番コードで一般的に利用されるあらゆるワイヤフォーマットに向けた、純粋 Verum 製のエンコーダおよびデコーダです。このモジュールは、テキストエンコーディング（JSON、Base64/32/58、hex、PEM）、バイナリワイヤフォーマット（CBOR、MessagePack、DER、varint）、およびそれらの上に構築される相互運用性に不可欠な「正規化（canonical）」／「ポインタ（pointer）」サブフォーマットを網羅しています。

## サブモジュール {#submodules}

| サブモジュール | 用途 | 参照仕様 |
|---|---|---|
| `encoding.json` | `JsonValue` への JSON パースとシリアライズ | RFC 8259 |
| `encoding.value` | JSON と共通の `Value` 型との相互変換 | `core.encoding.value` |
| `encoding.jcs` | JSON Canonicalization Scheme（署名向けの決定的表現） | RFC 8785 |
| `encoding.json_pointer` | JSON 部分値を参照するためのパス構文 | RFC 6901 |
| `encoding.cbor` | Concise Binary Object Representation | RFC 8949 |
| `encoding.msgpack` | MessagePack バイナリエンコーダ／デコーダ | spec.md |
| `encoding.base64` | Base64（および URL セーフ変種） | RFC 4648 §4 / §5 |
| `encoding.base32` | Base32（大文字・小文字を区別しない、末尾ビット検証付き） | RFC 4648 §6 |
| `encoding.base58` | Bitcoin 形式の Base58 および Base58Check | Satoshi |
| `encoding.hex` | 小文字の 16 進数エンコーダおよびデコーダ | RFC 4648 §8 |
| `encoding.pem` | DER バイナリデータ向けの PEM テキストエンベロープ | RFC 7468 |
| `encoding.varint` | SQLite 形式の 1〜9 バイト varint | sqlite.org |
| `encoding.der` | ASN.1 識別符号化規則（Distinguished Encoding Rules） | X.690 |

隣接する 2 つの可変長整数エンコーディングは標準ライブラリ内でそれらを必要とするワイヤフォーマットのすぐ近くに配置されており、ここには重複配置されていません。**LEB128** は `core.protobuf.wire`（Protocol Buffers 形式、リトルエンディアン）に、**QUIC varint** は `core.net.http3.frame`（1/2/4/8 バイト長プレフィックス付き、RFC 9000 §16）に配置されています。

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

`JsonValue` は `PartialEq` を実装しています。配列は要素を先頭から順に比較します。オブジェクトは挿入順に関わらず、キーと対応する値を比較します。文字列は Unicode の内容で比較します。JSON Patch の `test` 操作も同じ比較規則に従います（[RFC 6902 §4.6](https://www.rfc-editor.org/rfc/rfc6902#section-4.6)）。

`JsonInt` と `JsonFloat` は同じ数値を表す場合に等しいと判定されます。たとえば、整数 `9007199254740993` は binary64 値 `9007199254740992.0` とは異なります。直接構築された `JsonFloat(Float.nan())` は、配列やオブジェクトの内部にある場合も含め、自分自身と等しくないと判定されます。JSON 値を比較するジェネリックコードでは `PartialEq` を要求できます。

`parse` はドキュメント全体を読み取り、末尾の余分なデータ、コメント、末尾カンマ、およびシングルクォート文字列を拒否します。オブジェクトのキーが重複した場合は最後の値が保持されます。`decode` は `parse` のエイリアスであり、`encode` は `stringify` のエイリアスです。

`parse_strict` は呼び出し側が指定するバイト数上限を追加し、同じオブジェクト内の `"name"` と `"\u006eame"` のような表記も含め、デコード後のキーが重複している場合に `DuplicateKey` で拒否します。この規則はネストされたオブジェクトにも適用されますが、別々のオブジェクト間で同じキーを使うことは許可されます。この上限は、JSON 文字列やコンテナを構築する前に、空白やエスケープを含む UTF-8 ソース全体のバイト数をカウントします。サイズ超過のドキュメントは `DocumentTooLarge` を返し、負の上限値は `InvalidLimit` を返します。上限がゼロの場合、空でないドキュメントはすべて拒否されます。

どちらのドキュメント全体パーサも、パーサ固有のネスト深さ・文字列・コレクションの上限を維持します。`parse_value` は 1 つの値を読み取り、後続の余分な入力を許容しますが、残りの入力やオフセットは返しません。これはインクリメンタルなイベントパーサではありません。

パースは所有権のある値ツリーを構築します。文字列には `Text` ストレージが、配列とオブジェクトには `List` と `Map` のストレージが使用されます。このパーサにはゼロアロケーション保証はありません。戻り値は常に `JsonValue` であり、レコードのアノテーションや `@derive(Deserialize)` によってパーサの戻り値の型が変わることはありません。明示的なフィールド検証については [JSON クックブック](/ja/docs/cookbook/json)を参照してください。

`decode_bytes` は `parse` を呼び出す前に `Text.from_utf8_lossy` でテキストを構築します。不正な UTF-8 を拒否する必要がある場合は、`parse_strict` を呼び出す前に `Text.from_utf8` でバイト列を検証し、そのエラーを処理してください。

`stringify` はコンパクトな出力を `Text` として構築し、`stringify_pretty` は固定の 2 スペースインデントを使用します。どちらもライターシンクや整形オプションを受け取りません。オブジェクトのメンバは正規のキーソートを行わず、マップの反復順に従います。シリアライザは検証エラーの `Result` を返さず `Text` を返すため、浮動小数点数が有限値であるかはシリアライズ前に確認してください。

`JsonError` は `kind`、`message`、`line`、`column`、および `byte_offset` を公開します。パーサの行番号と列番号は 1 から始まります。列番号はその行の先頭からの UTF-8 バイト数をカウントします。バイトオフセットは 0 から始まり、入力全体の先頭からのバイト数をカウントします。重複キーの診断は、重複したキーの開始引用符を指します。入力末尾でのエラーでは、オフセットが入力長と等しくなることがあります。

呼び出し側はこれらの診断レコードを構築および更新できます。アプリケーション固有のフィールド検証では、独自の規則に対して別の診断情報を使用できます。公開シグネチャとパーサの振る舞いは [`core/encoding/json.vr`](https://github.com/verum-lang/verum/blob/main/core/encoding/json.vr) で定義されています。

## `value` {#value}

`from_json(&json)` は JSON オブジェクトを元のマップの反復順で `VMap` エントリに変換します。ネストされたオブジェクトや配列はその内容を保持します。`to_json(&value)` は `Result` を返し、バイト列、UUID、decimal128 値、タイムスタンプ、および拡張値に対しては変換エラーを報告します。

`VMap` 内でオブジェクト名が重複している場合、`to_json` は `CeDuplicateMapKey(name)` を返します。JSONB の `encode_value` 関数はこのエラーを `JbeBadValue` に包んで返します。`to_json_lossy` は重複した各名前について最後の値を保持します。`to_json_lossy(&value)` はタイムスタンプを整数ミリ秒として表現します。バイナリデータは、`bytes:`、`uuid:`、`decimal:`、または `ext(tag):` のプレフィックスを付けた小文字の 16 進文字列として書き出します。たとえば、バイト列 `[0_u8, 15_u8, 160_u8, 255_u8]` は JSON 文字列 `"bytes:000fa0ff"` を生成します。

## `base64` {#base64}

```verum
mount core.encoding.base64.*;

public fn encode(input: &[Byte]) -> Text;              // RFC 4648 §4
public fn encode_url(input: &[Byte]) -> Text;          // §5 URL セーフアルファベット
public fn decode(input: &Text) -> Result<List<Byte>, Base64Error>;
public fn decode_url(input: &Text) -> Result<List<Byte>, Base64Error>;
```

標準エンコーダは `=` パディングを出力します。URL セーフ変種は `+/` の代わりに `-_` を使用し、Web 向けにパディングを省略します。

### 正規性 {#canonicality}

どちらのデコーダも RFC 4648 §3.5 の末尾ビット規則を強制し、最終文字の未使用下位ビットがゼロであることを要求します。また、どちらも非正規なパディング形状を拒否します。同じバイト列にデコードされる複数の異なる入力が存在すると、JWT やケイパビリティトークンの等値性検査において可鍛性（malleability）の攻撃面となるため、デコーダは非正規なパディングを `Base64Error.InvalidPadding` として扱います。

| `n % 4` | 標準 `decode` | URL セーフ `decode_url` |
|---|---|---|
| 0 | 受理（完全ブロック） | 受理 |
| 1 | `InvalidLength` | `InvalidLength`（余剰の末尾） |
| 2 | `==` が必須（`AABB==`）。`AA` は拒否 | `AA`（パディングなし）**または** `AA==` を受理。`AA=`（中間形状）は拒否 |
| 3 | `=` が必須（`AAA=`）。`AAA` は拒否 | `AAA`（パディングなし）**または** `AAA=` を受理。`AAA==` は拒否 |

同じバイトにデコードされる形状（例：`AA`、`AA=`、`AA==`）を混在させた URL セーフ入力は、現在ではいずれのパディングが存在する場合も `InvalidPadding` で拒否されます（修正前は URL セーフデコーダが 3 通りすべてを受理していました）。

## `hex` {#hex}

```verum
mount core.encoding.hex.*;

public fn encode(input: &[Byte]) -> Text;                 // 小文字
public fn decode(input: &Text) -> Result<List<Byte>, HexError>;
```

大文字・小文字を区別しないデコーダと、小文字出力のエンコーダです（RFC 4648 §8 準拠）。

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

SQLite ファイルフォーマット全体で使用されているビッグエンディアン 1〜9 バイト形式です（[sqlite.org/fileformat2.html](https://www.sqlite.org/fileformat2.html) の「Varint」の節を参照）。1〜8 バイト目は 7 ビットのデータと MSB の継続ビットを保持し、9 バイト目（存在する場合）は継続ビットなしで残りの 8 ビットを保持します。最初にジグザグ符号化を行う LEB128 とは異なり、負の値は常に最上位ビットが立っているため 9 バイト形式となり、符号付き i64 の全範囲がカバーされます。

エラー（`VarintErrorKind`）：

| 種別 | 発生条件 |
|---|---|
| `Truncated` | 入力バッファが varint の途中または 9 バイト目より前で終了した場合 |
| `Overflow` | 将来の拡張用に予約済み。i64 入力では発生しません |

## `jcs` — JSON Canonicalization Scheme (RFC 8785) {#jcs-json-canonicalization-scheme-rfc-8785}

`canonicalize_str` は一意な JSON メンバ名を要求します。一方の表記が Unicode エスケープを使用していても、キーが重複していれば拒否されます。正規化されたオブジェクトは、ネストされたオブジェクトを含め、メンバ名を UTF-16 コード単位順でソートします。

```verum
mount core.encoding.jcs.{canonicalize_value, canonicalize_str};

public fn canonicalize_value(v: &JsonValue) -> Result<Text, JcsError>;
public fn canonicalize_str(input: &Text) -> Result<Text, JcsError>;
```

署名ワークフローで求められる決定的な JSON シリアライズです。マップのキー挿入順に関わらずバイト単位で同一の出力を生成するため、署名者と検証者が同じ入力を得られます。

| 規則 | § | 効果 |
|---|---|---|
| UTF-16 コード単位によるキーソート | 3.2.3 | `{"b":1,"a":2}` → `{"a":2,"b":1}` |
| 空白なし | 3.2.4 | コンパクト形式 |
| 整数値の浮動小数点数を縮約 | 3.2.2.1 | `1.0` → `1` |
| 最小限の文字列エスケープ | 3.2.1 | `"`、`\`、U+0000..U+001F のみ |

JWS-on-JSON、W3C Verifiable Credentials、DID、Matrix ルームイベント、署名付きビルドマニフェストなどで使用されます。

```verum
let canonical = jcs.canonicalize_str(&raw_json)?;
let digest = sha256(canonical.as_bytes());
```

追加面文字（U+10000 以降）は比較前に UTF-16 サロゲートペアへデコードされるため、ソート順は他の JCS 実装が用いる `JSON.stringify(sorted)` 形式と一致します。`NaN` や ±Inf 値は JSON で表現できないため `UnsupportedValue` を返します。

## `json_pointer` — JSON Pointer (RFC 6901) {#jsonpointer-json-pointer-rfc-6901}

```verum
mount core.encoding.json_pointer.{
    JsonPointer, parse, format_json_pointer, resolve,
};

public fn parse(s: &Text) -> Result<JsonPointer, JsonPointerError>;
public fn format_json_pointer(p: &JsonPointer) -> Text;
public fn resolve(p: &JsonPointer, doc: &JsonValue) -> Maybe<JsonValue>;
```

JSON ドキュメント内の特定の部分値を参照するためのパス構文です。JSON Patch（RFC 6902）、OpenAPI の `$ref`、JSON Schema トラバーサル、および CRDT 操作変換の基盤となるビルディングブロックです。

| トークン | 例 | 意味 |
|---|---|---|
| `""` | ルート | ドキュメント全体 |
| `"/foo"` | `document["foo"]` | 名前によるプロパティ参照 |
| `"/foo/0"` | `document["foo"][0]` | 配列インデックス |
| `"/a~1b"` | `document["a/b"]` | `/` のエスケープ |
| `"/m~0n"` | `document["m~n"]` | `~` のエスケープ |

プログラムから構築するためのビルダー API：

```verum
let p = JsonPointer.root()
    .push(Text.from("users"))
    .push(Text.from("0"))
    .push(Text.from("name"));
let s = json_pointer.format_json_pointer(&p);   // "/users/0/name"
```

## `cbor` — Concise Binary Object Representation (RFC 8949) {#cbor-concise-binary-object-representation-rfc-8949}

`CborValue.as_int()` は、デコードされた値が `Int` に収まる場合、どちらの CBOR 整数メジャー型に対しても `Maybe.Some(Int)` を返します。その他の値の型や範囲外の整数は `Maybe.None` を返します。負の整数のペイロード 0 は −1 を表します。

```verum
mount core.encoding.cbor.{CborValue, encode, decode, encode_canonical};

public fn encode(v: &CborValue) -> List<Byte>;
public fn decode(bytes: &[Byte]) -> Result<CborValue, CborError>;
public fn encode_canonical(v: &CborValue) -> List<Byte>;   // §4.2
```

COSE（RFC 9052）、CWT（RFC 8392）、WebAuthn アテステーション、IoT / CoAP ペイロード、および Verum 自身の標準ライブラリディスクキャッシュヘッダで使用される、コンパクトで自己記述的なバイナリフォーマットです。

対応型：符号なし／負の整数、バイト列、テキスト文字列、配列、マップ、タグ付き値、真偽値／null／undefined、半精度／単精度／倍精度浮動小数点数。デコーダは確定長形式と不定長形式の両方を受理し、エンコーダは確定長形式のみを出力します（§4.1 の推奨に準拠）。f16/f32 ペイロードは、浮動小数点キャストの組込み関数に依存せず、ビット単位で厳密な手動変換によって f64 へ拡張されます。

不正なテキスト文字列は `CborError.InvalidUtf8` を返します。不定長テキスト文字列のすべてのチャンクは完全な Unicode スカラ値を含んでいなければなりません。1 つのスカラ値のバイト列をチャンク間で分割した場合もこのエラーを返します。

`encode_canonical` は決定的な署名（COSE で要求される形式）のために、エンコード後のバイト辞書順でマップキーをソートします。

## `msgpack` — MessagePack {#msgpack-messagepack}

```verum
mount core.encoding.msgpack.{MsgPackValue, encode, decode};
```

Redis RESP3、Pinterest MySQL アダプタ、PyPy、および Erlang / Ruby / Python の msgpack ライブラリなどで使用される、JSON のバイナリ代替フォーマットです。すべての型に対応しています：nil / bool / int（最小コンテナエンコーディングによる u64 / i64 範囲） / float32 / float64 / str / bin / array / map / ext。エンコーダは各値に対して最もコンパクトなワイヤ形式を自動選択し、デコーダはすべての固定長および 8/16/32 ビット長バリアントを処理します。

ネストの深さは `MAX_MSGPACK_NESTING = 128` で保護されており、病的な入力に対してスタックオーバーフローを起こす代わりに `NestingTooDeep` を返します。完全な値の後に余分なバイトが続く場合は、暗黙の部分パースを行わずに `TrailingBytes` を返します。

不正な文字列ペイロードをデコードすると `MsgPackError.InvalidUtf8` を返します。バイナリペイロードは `0xFF` を含む任意のバイトを保持します。

## `base32` — RFC 4648 §6 / §7 {#base32-rfc-4648-6-7}

```verum
mount core.encoding.base32.{
    encode, decode, decode_no_pad,                    // §6 標準アルファベット
    encode_hex, decode_hex, decode_hex_no_pad,        // §7 ExtendedHex アルファベット
};
```

標準アルファベットは `A-Z` + `2-7` で、デコード時は大文字・小文字を区別せず、8 文字の倍数になるよう `=` でパディングされます。ExtendedHex アルファベットは `0-9` + `A-V` です（NSEC3 のハッシュ化オーナー名などで使用され、元のバイト列とソート順が一致します）。

### 正規性 {#canonicality-1}

末尾ビット検証：最後のクインテット（5 ビット組）の未使用下位ビットは必ずゼロでなければなりません（非ゼロの場合は `TrailingBits`）。さらに、デコーダは非正規なパディング文字数も拒否します。RFC 4648 §6 は `pad ∈ {0, 1, 3, 4, 6}`（それぞれ 5 / 4 / 3 / 2 / 1 バイトを符号化）を規定しており、それ以外のパディング数では、攻撃者が未使用の実文字を切り替えることで同一の TOTP シークレットや onion アドレスに対して複数の異なるエンコーディングを偽造できてしまいます。デコーダはこれらを `Base32Error.InvalidLength(pad)` として報告します。

| pad | 有効 | 符号化バイト数 |
|---|---|---|
| 0 | はい | 5（完全ブロック） |
| 1 | はい | 4 |
| 2 | **いいえ** | 非正規 |
| 3 | はい | 3 |
| 4 | はい | 2 |
| 5 | **いいえ** | 非正規 |
| 6 | はい | 1 |
| 7, 8 | **いいえ** | 非正規 |

`decode_no_pad` / `decode_hex_no_pad` は、パディングを省略した QR コード形式の入力を受け付けます（Google Authenticator などの TOTP シークレット共有で使用）。合成されるパディング長は常に正規集合に収まるため、同じ検証ゲートが適用されます。

## `base58` — Bitcoin 形式 {#base58-bitcoin-style}

```verum
mount core.encoding.base58.{
    encode, decode, encode_check, decode_check, BASE58_ALPHABET,
};
```

アルファベット `123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz`（コピー＆ペースト時の人的誤認を防ぐため `0`、`O`、`I`、`l` を除外しています）。先頭のゼロバイトは先頭の `1` に写像されます（古典的な Bitcoin 規則）。`encode_check` / `decode_check` は 4 バイトの二重 SHA-256 サフィックスを付与します。1 文字の誤りが検証を通過する確率は 2^-32 です。

Bitcoin レガシーアドレス（P2PKH / P2SH）、Solana 公開鍵、Stellar StrKey、IPFS v0 CID、Monero サブアドレスで使用されます。

## `pem` — RFC 7468 {#pem-rfc-7468}

`core.encoding.pem` はラベル付きブロックをエンコードおよびデコードします。各 `PemBlock` はそのラベルとデコードされたバイト列を公開します。`encode_block` と `encode_bundle` は Base64 を 64 文字ごとに折り返します。

`decode_all` はバンドル全体を検証し、入力順ですべてのブロックを返します。`decode_one` もバンドルを検証し、最初のブロックを返します。逐次読み取りを行う場合は、`PemReader.new(&text)` で `PemReader` を作成してください。`next_block()` を呼び出すたびに、1 つのブロック、入力の終端、または `PemError` のいずれかが返されます。リーダーは各ブロックを読み取る際にプリアンブルテキストをスキップし、対応するラベルの一致、Base64 データ、およびサイズ上限を検査します。

## `der` {#der}

`DerReader.peek_tag()` はカーソルを進めずに次の ASN.1 タグを返します。`read_tag_length()` はタグとペイロード長を返し、ペイロードの最初のバイトへカーソルを進めます。`Tag` リテラルには 3 つの公開フィールドがあります。`class_` は `TagClass` を保持し、`constructed` は構造化ビット、`number` はデコードされた `UInt32` タグ番号です。

`DerReader.new(input)` は入力スライスを所有権のあるバイトリストにコピーします。現在のバイトオフセットを確認するには `position()` を使用します。他モジュールのパーサは `kind`、`position`、`message` を持つ `DerError` レコードを構築でき、デコーダがエラーを返した際にこれらのフィールドを読み取ることができます。

`read_utc_time()` と `read_generalized_time()` はグレゴリオ暦の日付、時刻、および末尾の UTC マーカーを検証します。パースされた `DerTime` は `unix_seconds()` を公開します。UTCTime の年 50〜99 は 1950〜1999 年を、00〜49 は 2000〜2049 年を表します。1970 年より前の日付は負の Unix タイムスタンプを生成します。X.509 の呼び出し側は `CertValidity.unix_bounds()` を使用して両端（両端含む）の時刻を読み取ることができます。

`DerReader.skip_element()` は完全な 1 つのタグ、長さ、およびペイロードを読み飛ばします。途中で途切れた要素は `DerError` を返します。デコードされた `BitString` には `into_parts()` メソッドがあり、そのバイト列と最終バイト内の未使用ビット数を返します。

## 例 — JSON の往復変換 {#example-json-round-trip}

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
