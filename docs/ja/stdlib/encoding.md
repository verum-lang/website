---
sidebar_position: 34
title: encoding
description: "データエンコーディングおよびシリアライズ（JSON、JSONB、BSON、CBOR、MessagePack、Base64/32/58、hex、PEM、JCS、JSON Pointer、JSON Patch、varint、DER）"
status: partial
status_detail: "Varint はインタプリタ下で stable であり、hex、base64、base32、base58、json、jsonb、value、jcs、json_pointer、json_patch、bson、cbor、msgpack、および der は部分的なインタプリタカバレッジを持ちます。pem は未検証のままであり、ネイティブ AOT パリティは別途追跡されています。"
locale: "ja"
canonicalId: "stdlib/encoding"
canonicalSha256: "dfcd1da064828510"
slug: "/ja/docs/stdlib/encoding"
---

# `core.encoding` {#core-encoding}

**Ring 2（`data`） — 純粋 Verum によるデータエンコーディングおよびシリアライズ**

`core.encoding` は、C FFI 依存なしでテキスト、バイナリ、および暗号用ワイヤフォーマットを扱う純粋 Verum 製のエンコーダ、デコーダ、および正規化ユーティリティを提供します。すべてのデコーダは悪意ある入力を防ぐために明示的なネスト深度、長さ、またはサイズ上限を強制します。

## フォーマットの選択 {#choosing-a-format}

| 用途 | サブモジュール | 注記 |
|------|----------------|------|
| 人間が読める設定、REST API、ログ | `core.encoding.json` | 有界な `parse_strict` および `decode_bytes_strict` を備えた厳格な RFC 8259 パーサー |
| コーデック間のフォーマット非依存の相互変換 | `core.encoding.value` | 明示的な非可逆／可逆変換を備えた汎用 `Value` ADT |
| 署名やハッシュ化のための決定論的 JSON | `core.encoding.jcs` | RFC 8785 準拠の UTF-16 キー順ソートおよびコンパクト出力 |
| JSON サブツリーの指定またはパッチ適用 | `core.encoding.json_pointer`, `core.encoding.json_patch` | RFC 6901 ポインタおよびアトミックな RFC 6902 パッチ適用 |
| PostgreSQL バイナリ JSONB ワイヤペイロード | `core.encoding.jsonb` | バージョン接頭辞付き UTF-8 JSON エンベロープ（`0x01`）；SQLite JSONB とは別物 |
| ドキュメントストア、ObjectId、型付きバイナリ文書 | `core.encoding.bson` | 挿入順エンコーダおよび正規エンコーダを備えた BSON v1.1 |
| コンパクトな自己記述型バイナリ、COSE、WebAuthn | `core.encoding.cbor` | RFC 8949 定長／不定長デコードおよび §4.2 決定論的エンコード |
| コンパクトなバイナリ JSON 代替（RPC、キャッシュ） | `core.encoding.msgpack` | `Ext` を含む完全な MessagePack ワイヤ型 |
| URL セーフまたは標準のバイト対テキスト転送 | `core.encoding.base64`, `core.encoding.hex` | `Text` / `&Text` を入出力に使用 |
| TOTP シークレット、DNSSEC NSEC3、Bitcoin/IPFS ID | `core.encoding.base32`, `core.encoding.base58` | `&[Byte]` / `List<Byte>` を入出力に使用 |
| X.509 証明書、鍵、PKIX 構造 | `core.encoding.pem`, `core.encoding.der` | RFC 7468 PEM フレーミングおよび厳格な X.690 DER カーソル／エンコーダ |
| コンパクトな整数ワイヤフレーミング | `core.encoding.varint` | SQLite の 1〜9 バイト varint および QUIC の 1/2/4/8 バイト varint |

**LEB128**（Protocol Buffers のリトルエンディアン varint）は、ここで重複実装するのではなく、そのワイヤフォーマットとともに `core.protobuf.wire` に配置されています。

## クイックスタート {#quick-start}

```verum
mount core.encoding.json.{parse_strict, stringify, JsonError};
mount core.encoding.jcs.{canonicalize_value, JcsError};
mount core.encoding.base64.{encode_url};
mount core.hash.crypto.sha256.{Sha256};

fn canonical_digest_token(raw: &Text) -> Result<Text, JcsError> {
    let parsed = match parse_strict(raw, 65_536) {
        Result.Ok(v) => v,
        Result.Err(e) => return Result.Err(JcsError.JsonParseFailed(e)),
    };
    let canonical = canonicalize_value(&parsed)?;
    let digest = Sha256.digest(canonical.as_bytes());
    Result.Ok(encode_url(&digest))
}

fn main() {
    let a = canonical_digest_token(&"{\"b\":1,\"a\":2}").unwrap();
    let b = canonical_digest_token(&"{ \"a\": 2, \"b\": 1 }").unwrap();
    assert_eq(a, b);
}
```

## サブモジュール {#submodules}

| サブモジュール | 用途 | 仕様 |
|----------------|------|------|
| `encoding.json` | JSON の `JsonValue` へのパースおよびシリアライズ | RFC 8259 |
| `encoding.value` | 汎用スキーマレス `Value` ADT および JSON 変換 | `core.encoding.value` |
| `encoding.jsonb` | PostgreSQL バージョン接頭辞付きバイナリ JSONB エンベロープ | PostgreSQL wire v1 |
| `encoding.jcs` | JSON Canonicalization Scheme（署名向けの決定的表現） | RFC 8785 |
| `encoding.json_pointer` | JSON サブ値参照用のパス構文 | RFC 6901 |
| `encoding.json_patch` | アトミックな JSON Patch ドキュメント変換 | RFC 6902 |
| `encoding.bson` | 正規エンコーディングを備えたバイナリ JSON ドキュメントコーデック | BSON v1.1 |
| `encoding.cbor` | Concise Binary Object Representation | RFC 8949 |
| `encoding.msgpack` | MessagePack バイナリエンコーダおよびデコーダ | MessagePack spec |
| `encoding.base64` | Base64 標準および URL セーフコーデック（`Text`） | RFC 4648 §4 / §5 |
| `encoding.base32` | Base32 Standard および ExtendedHex コーデック（`List<Byte>`） | RFC 4648 §6 / §7 |
| `encoding.base58` | Bitcoin 形式 Base58 および Base58Check（`List<Byte>`） | Base58 / Base58Check |
| `encoding.hex` | 小文字／大文字 hex エンコーダおよびデコーダ（`Text`） | RFC 4648 §8 |
| `encoding.pem` | DER ブロブ用 PEM テキストエンベロープ | RFC 7468 |
| `encoding.varint` | SQLite 1〜9 バイト varint および QUIC 1/2/4/8 バイト varint | SQLite / RFC 9000 §16 |
| `encoding.der` | ASN.1 Distinguished Encoding Rules リーダーおよびエンコーダ | X.690 |

アンブレラモジュール `core.encoding` は、各サブモジュールにまたがる主要型とエラー定義を再エクスポートします。具体的には `JsonValue`、`JsonError`、`JsonErrorKind`、`parse`、`parse_value`、`stringify`、`stringify_pretty`、`Value`、`ConvertError`、`JsonbValue`、`JsonbError`、`JSONB_VERSION_1`、`BsonValue`、`BsonDocument`、`BsonDocumentBuilder`、`BsonObjectId`、`BsonBinary`、`BsonRegex`、`BsonTimestamp`、`BsonError`、`CborValue`、`CborError`、`MAX_CBOR_NESTING`、`Base64Error`、`Base64ErrorKind`、`Base32Error`、`Base58Error`、`HexError`、`HexErrorKind`、`VarintError`、`VarintErrorKind`、`QUIC_VARINT_MAX`、`DerReader`、`DerError`、`DerErrorKind`、`Tag`、`TagClass`、`BitString`、および `Time`（`DerTime` の再エクスポート）が含まれます。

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

public type JsonError is {
    public kind: JsonErrorKind,
    public line: Int,
    public column: Int,
    public byte_offset: Int,
    public message: Text,
};

public type JsonErrorKind is
      UnexpectedEof
    | UnexpectedChar
    | InvalidEscape
    | InvalidNumber
    | InvalidUnicode
    | DepthLimit
    | StringTooLong
    | ArrayTooLarge
    | ObjectTooLarge
    | TrailingGarbage
    | DuplicateKey
    | DocumentTooLarge
    | InvalidLimit;
```

### 関数、アクセサ、およびビルダー {#functions-accessors-and-builders}

| 項目 | シグネチャ | 注記 |
|------|------------|------|
| `parse` / `decode` | `fn(&Text) -> Result<JsonValue, JsonError>` | 完全なドキュメント。末尾トークンを拒否。重複キーは後の値が優先 |
| `parse_strict` | `fn(&Text, max_bytes: Int) -> Result<JsonValue, JsonError>` | メモリ確保前にバイト上限を強制し、デコード後の重複キーを拒否（`DuplicateKey`） |
| `decode_bytes` | `fn(&[Byte]) -> Result<JsonValue, JsonError>` | `Text.from_utf8_lossy` で非厳密な UTF-8 変換を行った後、`parse` を実行 |
| `decode_bytes_strict` | `fn(&[Byte], max_bytes: Int) -> Result<JsonValue, JsonError>` | 不正な UTF-8 を正確なバイト位置で拒否（`InvalidUnicode`）し、`max_bytes` を強制し、重複キーを拒否 |
| `parse_value` | `fn(&Text) -> Result<JsonValue, JsonError>` | 先頭の JSON 値を 1 つパースし、後続の入力を無視 |
| `stringify` / `encode` | `fn(&JsonValue) -> Text` | マップ反復順でのコンパクトなシリアライズ |
| `stringify_pretty` | `fn(&JsonValue) -> Text` | 2 スペースインデントのシリアライズ |
| `JsonValue` アクセサ | `is_null`, `as_bool`, `as_int`, `as_float`, `as_string`, `as_array`, `as_array_mut`, `as_object`, `as_object_mut` | 型付き抽出のために `Bool` または `Maybe<...>` を返す |
| ビルダー | `json_null`, `json_bool`, `json_int`, `json_number`, `json_float`, `json_string`, `json_array`, `json_object` | `JsonValue` 用の自由関数コンストラクタ |

### セマンティクスと組み込み上限 {#semantics-and-built-in-limits}

`JsonValue` は `PartialEq` を実装し、`Clone` を導出します（`CborValue`、`Base32Alphabet`、および `DerTime` も `Clone` を導出し、すべての `core.encoding` エラー型は `Display`、`Debug`、`PartialEq`、および `Eq` を実装します）。配列は先頭から要素ごとに比較され、オブジェクトは挿入順序に関係なくキーと対応する値によって比較され、文字列は Unicode の内容によって比較されます。`JsonInt` と `JsonFloat` は、数学的に厳密に同一の数値を表す場合に等しいと判定されます（`9007199254740993` は `9007199254740992.0` と異なります）。直接構築された `JsonFloat(Float.nan())` は、配列やオブジェクトの内部にある場合を含め、自身と等しくないと判定されます。

すべてのパーサーエントリポイントは内部の安全上限を強制します：ネスト深度 256（`DepthLimit`）、単一文字列長 32 MiB（`StringTooLong`）、配列長 1,000,000 要素（`ArrayTooLarge`）、およびオブジェクトサイズ 1,000,000 キー（`ObjectTooLarge`）。さらに `parse_strict` と `decode_bytes_strict` は、負の上限（`InvalidLimit`）、`max_bytes` を超える入力（`DocumentTooLarge`）、および Unicode エスケープによる表記違い（`"name"` と `"\u006eame"` など）を含む重複キーを拒否します。

`JsonError` は 1 始まりの `line`、1 始まりの UTF-8 バイト列単位の `column`、および 0 始まりの `byte_offset` を記録します。パースは所有権付きの値ツリー（`Text`、`List`、`Map`）を構築し、常に `JsonValue` を生成します。明示的なフィールド検証については [JSON クックブック](/ja/docs/cookbook/json)を参照してください。`stringify` または `stringify_pretty` を呼び出す前に、浮動小数点数が有限値であることを検証してください。

## `value` {#value}

`core.encoding.value` は、変換および検証パイプラインが単一のワイヤ表現に固定されないよう、エンコーダ間で共有される汎用スキーマレス `Value` ADT を定義しています。

```verum
mount core.encoding.value.*;

public type Value is
      VNull
    | VBool(Bool)
    | VInt(Int)
    | VFloat(Float)
    | VText(Text)
    | VBytes(List<Byte>)
    | VArray(List<Value>)
    | VMap(List<(Text, Value)>)
    | VTimestamp(Int)
    | VUuid(List<Byte>)
    | VDecimal(List<Byte>)
    | VExtension { tag: Int, payload: List<Byte> };

public type ConvertError is
      CeUnsupportedVariant(Text)
    | CeIntegerOutOfRange { value: Int, target: Text }
    | CeBytesNotUuid(Int)
    | CeBytesNotDecimal(Int)
    | CeDuplicateMapKey(Text)
    | CeMapKeyNotText
    | CeExtensionUnsupported(Int);
```

| 項目 | シグネチャ | 動作 |
|------|------------|------|
| コンストラクタ | `Value.null`, `bool_`, `int_`, `float_`, `text`, `bytes`, `array`, `map`, `timestamp_ms`, `extension` | `Value` バリアントを直接構築 |
| 検証付きコンストラクタ | `Value.uuid(List<Byte>) -> Maybe<Value>`, `Value.decimal128(List<Byte>) -> Maybe<Value>` | 厳密に 16 バイトを要求。それ以外は `Maybe.None` を返す |
| 検査 | `is_null(&self) -> Bool`, `is_scalar(&self) -> Bool`, `type_name(&self) -> Text` | スカラー判定は `VArray` と `VMap` で false |
| `value_equals` | `fn(&Value, &Value) -> Bool` | 構造的等価性。浮動小数点数は IEEE-754 ビットパターン（`to_bits()`）で比較し、`VMap` はエントリ順で比較 |
| `from_json` | `fn(&JsonValue) -> Value` | 可逆変換。`JsonObject` エントリはソースマップの反復順を保持 |
| `to_json` | `fn(&Value) -> Result<JsonValue, ConvertError>` | 重複する `VMap` キー（`CeDuplicateMapKey`）、`VBytes`/`VTimestamp`/`VUuid`/`VDecimal`（`CeUnsupportedVariant`）、および `VExtension`（`CeExtensionUnsupported`）を拒否 |
| `to_json_lossy` | `fn(&Value) -> JsonValue` | 重複マップキーは最後の値を保持。`VTimestamp` はミリ秒の `JsonInt` に写像し、バイナリバリアントは `bytes:`、`uuid:`、`decimal:`、または `ext(tag):` を接頭辞とする小文字 16 進文字列として出力 |

たとえば、`VBytes([0_u8, 15_u8, 160_u8, 255_u8])` は `to_json_lossy` によって `JsonString("bytes:000fa0ff")` になります。

## `jsonb` {#jsonb}

`core.encoding.jsonb` は **PostgreSQL** のバイナリ JSONB ワイヤエンベロープ（1 バイトのバージョン接頭辞 `0x01` に続く UTF-8 JSON テキスト）を実装します。これは `core.database.postgres.wire.codec` から直接利用されます。

:::note{title="PostgreSQL JSONB と SQLite JSONB の違い"}
PostgreSQL JSONB と SQLite JSONB は名前こそ同じですが、ワイヤフォーマットは異なります。SQLite のバイナリ JSONB はバージョン接頭辞を持たないタグ付きニブルヘッダを使用しており、`core.database.sqlite.native.jsonb_binary_format` に配置されています。`core.encoding.jsonb` は PostgreSQL のバージョン接頭辞付きワイヤレイアウト専用として使用してください。
:::

```verum
mount core.encoding.jsonb.*;

public const JSONB_VERSION_1: Int = 1;

public type JsonbValue is {
    public version: Int,
    public json_text: Text,
};

public type JsonbError is
      JbeEmpty
    | JbeUnsupportedVersion(Int)
    | JbeBadUtf8
    | JbeBadJson(JsonError)
    | JbeBadValue(ConvertError);
```

| 項目 | シグネチャ | 動作 |
|------|------------|------|
| `JsonbValue.new` | `fn(json_text: Text) -> JsonbValue` | `JSONB_VERSION_1` 付きでテキストをラップ |
| `JsonbValue` メソッド | `version(&self) -> Int`, `as_text(&self) -> &Text`, `parse(&self) -> Result<JsonValue, JsonError>`, `equals(&self, &JsonbValue) -> Bool` | エンベロープフィールドへのアクセスやペイロードのパース |
| `encode` | `fn(json_text: &Text) -> List<Byte>` | JSON テキストを再パース・再フォーマットせず先頭に `0x01` を付加 |
| `decode` | `fn(bytes: &[Byte]) -> Result<JsonbValue, JsonbError>` | バージョンバイト（`1`）および UTF-8 を検証し、JSON パースは遅延 |
| `encode_json` / `decode_json` | `fn(&JsonValue) -> List<Byte>` / `fn(&[Byte]) -> Result<JsonValue, JsonbError>` | `JsonValue` と直接ラウンドトリップ |
| `encode_value` / `decode_value` | `fn(&Value) -> Result<List<Byte>, JsonbError>` / `fn(&[Byte]) -> Result<Value, JsonbError>` | `core.encoding.value.Value` 経由でラウンドトリップ。`ConvertError` は `JbeBadValue` 内にラップ |

```verum
mount core.encoding.jsonb.{encode, decode_json, JsonbError};

fn round_trip_jsonb() -> Result<Bool, JsonbError> {
    let raw = "{\"role\":\"admin\",\"level\":3}";
    let wire = encode(&raw);
    let doc = decode_json(wire.as_slice())?;
    Result.Ok(doc.as_object().is_some())
}
```

## `jcs` — JSON Canonicalization Scheme (RFC 8785) {#jcs-json-canonicalization-scheme-rfc-8785}

```verum
mount core.encoding.jcs.{canonicalize, canonicalize_value, canonicalize_str, JcsError};

public type JcsError is
      JsonParseFailed(JsonError)
    | UnsupportedValue(Text);

public fn canonicalize(v: &JsonValue) -> Result<List<Byte>, JcsError>;
public fn canonicalize_value(v: &JsonValue) -> Result<Text, JcsError>;
public fn canonicalize_str(input: &Text) -> Result<Text, JcsError>;
```

`core.encoding.jcs` は暗号署名（JWS-on-JSON、W3C Verifiable Credentials、DID、Matrix イベント、および署名付きビルドマニフェスト）向けの決定論的 JSON を生成します。`canonicalize` は正規の UTF-8 バイト列を直接出力し、`canonicalize_value` はそのバイト列を `Text` としてラップし、`canonicalize_str` は正規化の前に `parse_strict` を実行して（Unicode エスケープ表記違いを含め）重複キーを拒否します。

| 規則 | RFC 8785 | 効果 |
|------|----------|------|
| オブジェクトキーを UTF-16 コード単位でソート | §3.2.3 | `{"b":1,"a":2}` は `{"a":2,"b":1}` になる（`O(n log n)` マージソート） |
| トークン間の空白なし | §3.2.4 | コンパクト出力 |
| 安全な整数範囲内の整数値浮動小数点数を縮約 | §3.2.2.1 | `1.0` は `1` になる |
| 最小限の文字列エスケープ | §3.2.1 | `"`、`\`、および制御文字 U+0000..U+001F のみをエスケープ |

追加面（アストラルプレーン）のコードポイント（U+10000 以降）はキー比較前に UTF-16 サロゲートペアへ展開されるため、順序付けは標準の ECMAScript UTF-16 ソートと一致します。非有限の浮動小数点数（`NaN`、±Inf）は `JcsError.UnsupportedValue` を返します。

```verum
mount core.encoding.jcs.{canonicalize_str, JcsError};
mount core.hash.crypto.sha256.{Sha256};

fn hash_canonical(raw_json: &Text) -> Result<[Byte; 32], JcsError> {
    let canonical = canonicalize_str(raw_json)?;
    Result.Ok(Sha256.digest(canonical.as_bytes()))
}
```

## `json_pointer` — JSON Pointer (RFC 6901) {#jsonpointer-json-pointer-rfc-6901}

```verum
mount core.encoding.json_pointer.{
    JsonPointer, JsonPointerError, MAX_JSON_POINTER_BYTES,
    parse, format_json_pointer, resolve,
};

public const MAX_JSON_POINTER_BYTES: Int = 64 * 1024;

public type JsonPointer is {
    tokens: List<Text>,
};

public type JsonPointerError is
      Malformed(Text)
    | InvalidEscape(Text)
    | PointerTooLong { public limit_bytes: Int };

public fn parse(s: &Text) -> Result<JsonPointer, JsonPointerError>;
public fn format_json_pointer(p: &JsonPointer) -> Text;
public fn resolve(p: &JsonPointer, doc: &JsonValue) -> Maybe<JsonValue>;
```

| トークン構文 | 意味 |
|--------------|------|
| `""` | ドキュメントのルート |
| `"/foo"` | プロパティ `"foo"` |
| `"/foo/0"` | 配列 `"foo"` のインデックス `0` |
| `"/a~1b"` | プロパティ `"a/b"`（`~1` は `/` にアンエスケープ） |
| `"/m~0n"` | プロパティ `"m~n"`（`~0` は `~` にアンエスケープ） |

`JsonPointer` は不変な構築および検査メソッド `root()`、`from_tokens(&[Text])`、`is_root(&self) -> Bool`、`depth(&self) -> Int`、`push(&self, token: Text) -> JsonPointer`、および `parent(&self) -> JsonPointer` を提供します。

RFC 6901 §4 に従い、配列インデックストークンでは先頭のゼロ（`"0"` 自体を除く）を禁止し、読み取り時の `"-"` を拒否し（`resolve` は `Maybe.None` を返す）、64 ビット整数オーバーフローを防ぎます。`MAX_JSON_POINTER_BYTES`（64 KiB）を超えるポインタは `JsonPointerError.PointerTooLong` を返します。

```verum
mount core.encoding.json_pointer.{JsonPointer, format_json_pointer};

let p = JsonPointer.root()
    .push("users")
    .push("0")
    .push("name");
let text = format_json_pointer(&p); // "/users/0/name"
```

## `json_patch` — JSON Patch (RFC 6902) {#jsonpatch-json-patch-rfc-6902}

`core.encoding.json_patch` は、RFC 6901 JSON Pointer を用いて RFC 6902 パッチ配列をパースし、アトミックに適用します。

```verum
mount core.encoding.json_patch.{
    JsonPatch, JsonPatchOp, JsonPatchError, parse, apply,
};

public type JsonPatchOp is
      Add     { path: JsonPointer, value: JsonValue }
    | Remove  { path: JsonPointer }
    | Replace { path: JsonPointer, value: JsonValue }
    | Move    { from: JsonPointer, path: JsonPointer }
    | Copy    { from: JsonPointer, path: JsonPointer }
    | Test    { path: JsonPointer, value: JsonValue };

public type JsonPatch is {
    ops: List<JsonPatchOp>,
};

public type JsonPatchError is
      Malformed(Text)
    | BadPointer(Text)
    | MissingField(Text)
    | TargetNotFound(Text)
    | TestFailed(Text)
    | InvalidOp(Text);

public fn parse(patch_text: &Text) -> Result<JsonPatch, JsonPatchError>;
public fn apply(doc: &mut JsonValue, patch: &JsonPatch) -> Result<(), JsonPatchError>;
```

| 操作 | 必須フィールド | 動作 |
|------|----------------|------|
| `add` | `path`, `value` | オブジェクトメンバーの設定、ルート `""` の置換、または配列要素の書き込み／末尾追記（`"-"`） |
| `remove` | `path` | 既存のオブジェクトキーまたは配列要素を削除。存在しない場合は `TargetNotFound` で失敗 |
| `replace` | `path`, `value` | 既存のターゲットを置換。存在しない場合は `TargetNotFound` で失敗 |
| `move` | `from`, `path` | `from` を読み取って削除した後、`path` に書き込み |
| `copy` | `from`, `path` | `from` を読み取ってそのコピーを `path` に書き込み |
| `test` | `path`, `value` | `JsonValue` の `PartialEq` を用いて等価性を検証。不一致の場合は `TestFailed` で失敗 |

**アトミック性（RFC 6902 §5）：** `apply` は一連の操作を実行する前に `doc` をディープクローンします。いずれかの操作がエラーを返した場合、`*doc` はパッチ適用前のスナップショットへ復元されるため、呼び出し側はパッチ全体が成功した場合にのみ変更を観測します。

```verum
mount core.encoding.json.{parse as parse_json, stringify};
mount core.encoding.json_patch.{parse as parse_patch, apply, JsonPatchError};

fn patch_config(doc_text: &Text, patch_text: &Text) -> Result<Text, JsonPatchError> {
    let mut doc = match parse_json(doc_text) {
        Result.Ok(v) => v,
        Result.Err(_) => return Result.Err(JsonPatchError.Malformed("invalid target document")),
    };
    let patch = parse_patch(patch_text)?;
    apply(&mut doc, &patch)?;
    Result.Ok(stringify(&doc))
}
```

## `bson` — バイナリ JSON（BSON v1.1） {#bson-binary-json-bson-v1-1}

`core.encoding.bson` は、すべての正規要素型、リトルエンディアンフレーミング、フルーエントなドキュメント構築、およびコンテンツハッシュ化向けの決定論的キー順ソートエンコーディングをサポートする、純粋 Verum 製の BSON v1.1 バイナリドキュメントコーデックを実装します。

```verum
mount core.encoding.bson.*;

public const MAX_BSON_DOCUMENT_BYTES: Int = 16_777_216;
public const MAX_BSON_NESTING: Int = 100;
public const MAX_BSON_FIELDS: Int = 1_000_000;

public type BsonObjectId is { public bytes: List<Byte> };
public type BsonBinary is { subtype: Byte, data: List<Byte> };
public type BsonRegex is { pattern: Text, options: Text };
public type BsonTimestamp is { increment: UInt32, seconds: UInt32 };
public type BsonDocument is { public fields: List<(Text, BsonValue)> };
public type BsonDocumentBuilder is { fields: List<(Text, BsonValue)> };

public type BsonValue is
      BsonV_Double(Float)
    | BsonV_String(Text)
    | BsonV_Document(Heap<BsonDocument>)
    | BsonV_Array(List<BsonValue>)
    | BsonV_Binary(BsonBinary)
    | BsonV_ObjectId(BsonObjectId)
    | BsonV_Bool(Bool)
    | BsonV_Datetime(Int)
    | BsonV_Null
    | BsonV_Regex(BsonRegex)
    | BsonV_Code(Text)
    | BsonV_Int32(Int)
    | BsonV_Timestamp(BsonTimestamp)
    | BsonV_Int64(Int)
    | BsonV_Decimal128(List<Byte>)
    | BsonV_MinKey
    | BsonV_MaxKey;

public type BsonError is
      BsonE_Truncated(Int)
    | BsonE_BadType(Byte)
    | BsonE_BadLength(Int)
    | BsonE_BadUtf8
    | BsonE_NestingTooDeep
    | BsonE_TooManyFields(Int)
    | BsonE_DocumentTooLarge(Int)
    | BsonE_BadDecimal128
    | BsonE_TrailingBytes(Int)
    | BsonE_MissingDocumentTerminator;
```

### 関数と型 {#functions-and-types}

| 項目 | シグネチャ / メソッド | 注記 |
|------|-----------------------|------|
| `encode` | `fn(doc: &BsonDocument) -> List<Byte>` | フィールドの挿入順を保持 |
| `encode_canonical` | `fn(doc: &BsonDocument) -> List<Byte>` | コンテンツ決定論的ハッシュ化のため、生の UTF-8 バイト列の辞書順でドキュメントキーをソート |
| `decode` | `fn(bytes: &[Byte]) -> Result<BsonValue, BsonError>` | `BsonV_Document(Heap<BsonDocument>)` を返す。末尾の余分なバイト列を拒否（`BsonE_TrailingBytes`） |
| `bson_value_equals` | `fn(&BsonValue, &BsonValue) -> Bool` | 構造的等価性。浮動小数点数は `to_bits()` で比較 |
| `BsonObjectId` | `from_bytes(List<Byte>) -> Maybe<BsonObjectId>`, `as_bytes(&self)`, `timestamp_seconds(&self) -> Int`, `compare(&self, &BsonObjectId) -> Int`, `equals(&self, &BsonObjectId) -> Bool` | 12 バイトの ObjectId。先頭 4 バイトはビッグエンディアンのエポック秒 |
| `BsonDocument` | `empty()`, `from_pairs(List<(Text, BsonValue)>)`, `len(&self) -> Int`, `get(&self, key: &Text) -> Maybe<&BsonValue>`, `equals(&self, &BsonDocument) -> Bool` | 順序に依存するフィールドリスト |
| `BsonDocumentBuilder` | `new()`, `with_capacity(n: Int)`, `add(mut self, key: Text, value: BsonValue)`, 型付きヘルパー `add_double`, `add_string`, `add_int32`, `add_int64`, `add_bool`, `add_null`, `add_datetime`, `add_object_id`, `add_binary`, `add_document`, `add_array`, `add_regex`, `add_code`, `add_min_key`, `add_max_key`, および `build(self) -> BsonDocument` | フルーエントなドキュメント構築 |
| ワイヤ定数 | 型タグ `BSON_DOUBLE`（`0x01`）〜 `BSON_MAX_KEY`（`0x7F`）および `BSON_MIN_KEY`（`0xFF`）；バイナリサブタイプ `BSON_BIN_GENERIC`（`0x00`）〜 `BSON_BIN_SENSITIVE`（`0x08`） | BSON v1.1 ワイヤ仕様に準拠 |

非推奨のワイヤタグ（`0x06` Undefined、`0x0C` DBPointer、`0x0E` Symbol、`0x0F` Code-with-scope）は `decode` 時に受理され、現代的な置換表現（`BsonV_Null`、`BsonV_String`、またはスコープを落とした `BsonV_Code`）にマップされます。再エンコード時は常に正規の置換タグを出力します。`BsonDocument.equals` は順序に依存します。キー順序に依存しない等価性比較を行う場合は、`encode_canonical` が生成するバイト列を比較してください。

```verum
mount core.encoding.bson.{
    BsonDocumentBuilder, BsonValue, BsonError,
    encode_canonical, decode,
};

fn round_trip_bson() -> Result<Bool, BsonError> {
    let doc = BsonDocumentBuilder.with_capacity(3)
        .add_string("user", "alice")
        .add_int64("seq", 42)
        .add_bool("active", true)
        .build();
    let wire = encode_canonical(&doc);
    let decoded = decode(wire.as_slice())?;
    Result.Ok(decoded is BsonValue.BsonV_Document(_))
}
```

## `cbor` — Concise Binary Object Representation (RFC 8949) {#cbor-concise-binary-object-representation-rfc-8949}

```verum
mount core.encoding.cbor.*;

public const MAX_CBOR_NESTING: Int = 128;
public const MAX_CBOR_ARRAY_ITEMS: Int = 1_000_000;
public const MAX_CBOR_MAP_ENTRIES: Int = 1_000_000;

public type CborValue is
      CborUint(UInt64)
    | CborNint(UInt64)
    | CborBytes(List<Byte>)
    | CborText(Text)
    | CborArray(List<CborValue>)
    | CborMap(List<(CborValue, CborValue)>)
    | CborTag { tag: UInt64, value: Heap<CborValue> }
    | CborBool(Bool)
    | CborNull
    | CborUndefined
    | CborF64(Float);

public type CborError is
      Truncated(Int)
    | InvalidHeader(Byte)
    | InvalidUtf8
    | InvalidIndefinite
    | NestingTooDeep
    | ArrayTooLarge
    | MapTooLarge
    | TrailingBytes(Int);

public fn from_signed(v: Int) -> CborValue;
public fn encode(v: &CborValue) -> List<Byte>;
public fn decode(bytes: &[Byte]) -> Result<CborValue, CborError>;
public fn encode_canonical(v: &CborValue) -> List<Byte>;
```

COSE（RFC 9052）、CWT（RFC 8392）、WebAuthn アテステーション、および CoAP ペイロードで使用されるコンパクトな自己記述型バイナリ形式です。`from_signed(v)` は、非負の値を `CborUint`（メジャータイプ 0）として、負の値を `CborNint((-1 - v) as UInt64)`（メジャータイプ 1、ペイロード `0` が `-1` を表す）としてエンコードします。

`CborValue` は `Maybe` を返す読み取りアクセサを公開しています：

| メソッド | 戻り値型 | 注記 |
|----------|----------|------|
| `as_int(&self)` | `Maybe<Int>` | 値が符号付き `Int` に収まる場合、`CborUint` と `CborNint` の両方を処理 |
| `as_text(&self)` | `Maybe<Text>` | `CborText` をクローン |
| `as_map(&self)` | `Maybe<List<(CborValue, CborValue)>>` | `CborMap` エントリを取り出す |
| `as_array(&self)` | `Maybe<List<CborValue>>` | `CborArray` 要素を取り出す |
| `as_bytes(&self)` | `Maybe<List<Byte>>` | `CborBytes` をクローン |
| `as_bool(&self)` | `Maybe<Bool>` | `CborBool` を取り出す |

デコーダは定長形式および不定長形式の両方を受理し、エンコーダは常に RFC 8949 §4.1 に従って定長エンコーディングを出力します。半精度（`f16`）および単精度（`f32`）のペイロードは、ビット単位で正確な変換によって `CborF64` へ拡張されます。不正な UTF-8 テキスト文字列（マルチバイト Unicode スカラーがチャンク境界をまたいで分割された不定長チャンクを含む）は `CborError.InvalidUtf8` を返します。`encode_canonical` は決定論的署名のために RFC 8949 §4.2 に従ってマップキーをエンコード済みバイト順でソートします。

## `msgpack` — MessagePack {#msgpack-messagepack}

```verum
mount core.encoding.msgpack.*;

public const MAX_MSGPACK_NESTING: Int = 128;
public const MAX_MSGPACK_ARRAY_ITEMS: Int = 1_000_000;
public const MAX_MSGPACK_MAP_ENTRIES: Int = 1_000_000;
public const MAX_MSGPACK_STRING_BYTES: Int = 32 * 1024 * 1024;
public const MAX_MSGPACK_BIN_BYTES: Int = 32 * 1024 * 1024;
public const MAX_MSGPACK_EXT_BYTES: Int = 32 * 1024 * 1024;

public type MsgPackValue is
      Nil
    | Bool(Bool)
    | PositiveInt(UInt64)
    | NegativeInt(Int)
    | Float32(Float)
    | Float64(Float)
    | Str(Text)
    | Bin(List<Byte>)
    | Array(List<MsgPackValue>)
    | Map(List<(MsgPackValue, MsgPackValue)>)
    | Ext { type_id: Int, data: List<Byte> };

public type MsgPackError is
      Truncated(Int)
    | InvalidPrefix(Byte)
    | InvalidUtf8
    | NestingTooDeep
    | ArrayTooLarge { declared: Int, limit: Int }
    | MapTooLarge { declared: Int, limit: Int }
    | StringTooLong { declared: Int, limit: Int }
    | BinTooLong { declared: Int, limit: Int }
    | ExtTooLong { declared: Int, limit: Int }
    | TrailingBytes(Int);

public fn encode(v: &MsgPackValue) -> List<Byte>;
public fn decode(bytes: &[Byte]) -> Result<MsgPackValue, MsgPackError>;
```

エンコーダは各整数およびコンテナに対して最小のワイヤ表現を自動的に選択します。デコーダはすべての固定長、8 ビット、16 ビット、および 32 ビット長バリアントを処理し、`Str` に対して厳格な UTF-8 検証（`InvalidUtf8`）を行いつつ `Bin` と `Ext` 内の任意のバイト列を保持し、ルート値の後に残る余分なバイト列を拒否します（`TrailingBytes`）。6 つの `MAX_MSGPACK_*` 上限すべてが、信頼できない入力に対するメモリ割り当ておよび再帰深度を制限します。

## `base64` — RFC 4648 §4 / §5 {#base64-rfc-4648-4-5}

```verum
mount core.encoding.base64.*;

public type Base64Error is {
    public kind: Base64ErrorKind,
    public position: Int,
    public message: Text,
};

public type Base64ErrorKind is
      InvalidChar
    | InvalidLength
    | InvalidPadding;

public fn encode(input: &[Byte]) -> Text;
public fn encode_url(input: &[Byte]) -> Text;
public fn encode_url_no_pad(input: &[Byte]) -> Text;
public fn decode(input: &Text) -> Result<List<Byte>, Base64Error>;
public fn decode_url(input: &Text) -> Result<List<Byte>, Base64Error>;
public fn decode_url_no_pad(input: &Text) -> Result<List<Byte>, Base64Error>;
```

`encode` は `=` パディング付きの標準 `+`/`/` アルファベットを使用します。`encode_url`（およびその明示的エイリアス `encode_url_no_pad`）は JOSE/JWT 規約に合わせ、パディングなしの URL セーフ `-`/`_` アルファベットを使用します。`decode_url_no_pad` は `decode_url` のエイリアスです。

### 正規性 {#canonicality}

どちらのデコーダも RFC 4648 §3.5 を強制します：最終文字の重要でない末尾ビットはゼロでなければなりません（そうでなければ `Base64ErrorKind.InvalidPadding`）。また、トークンやフィンガープリント検査で異なるエンコード文字列が同じバイトペイロードを指すエイリアスにならないよう、どちらも非正規のパディング形状を拒否します：

| `n % 4` | 標準 `decode` | URL セーフ `decode_url` |
|---------|---------------|-------------------------|
| 0 | 受理（パディング数 0、1、または 2 と末尾グループ一致を検証） | 受理（`=` が存在する場合は同じ規則） |
| 1 | `Base64ErrorKind.InvalidLength` | `Base64ErrorKind.InvalidLength`（余剰文字） |
| 2 | `==` が必須（`AABB==`）；`AA` は拒否（`InvalidLength`） | `AA`（パディングなし）または `AA==` を受理；`AA=` は拒否（`InvalidLength`） |
| 3 | `=` が必須（`AAA=`）；`AAA` は拒否（`InvalidLength`） | `AAA`（パディングなし）または `AAA=` を受理；`AAA==` は拒否（`InvalidLength`） |

4 の倍数の文字列内の不正なパディング（3 個以上の `=` 文字、`A===`、または非ゼロの末尾ビットなど）は `Base64Error { kind: Base64ErrorKind.InvalidPadding, position, message }` を報告します。

## `base32` — RFC 4648 §6 / §7 {#base32-rfc-4648-6-7}

:::note{title="バイトスライス API（&[Byte] / List<Byte>）"}
`Text` にエンコードし `&Text` からデコードする `core.encoding.base64` や `core.encoding.hex` とは異なり、**`core.encoding.base32` と `core.encoding.base58` は `&[Byte]` 上で動作し `List<Byte>` を返します**。`Text` と相互運用する場合は `.as_bytes()` または `Text.from_utf8(...)` で変換してください。
:::

```verum
mount core.encoding.base32.{
    Base32Alphabet, Base32Error,
    encode, decode, decode_no_pad,
    encode_hex, decode_hex, decode_hex_no_pad,
};

public type Base32Alphabet is
      Standard
    | ExtendedHex;

public type Base32Error is
      InvalidCharacter(Byte)
    | InvalidLength(Int)
    | TrailingBits;

public fn encode(src: &[Byte]) -> List<Byte>;
public fn decode(src: &[Byte]) -> Result<List<Byte>, Base32Error>;
public fn decode_no_pad(src: &[Byte]) -> Result<List<Byte>, Base32Error>;
public fn encode_hex(src: &[Byte]) -> List<Byte>;
public fn decode_hex(src: &[Byte]) -> Result<List<Byte>, Base32Error>;
public fn decode_hex_no_pad(src: &[Byte]) -> Result<List<Byte>, Base32Error>;
```

`Standard` アルファベット（`A-Z`、`2-7`）は TOTP/HOTP シークレットや onion v3 アドレスで使用されます。`ExtendedHex` アルファベット（`0-9`、`A-V`）はバイト単位のソート順を保持し、DNSSEC NSEC3 のハッシュ済みオーナー名で使用されます。エンコーダは 8 バイトの倍数になるよう `=` パディングを付けた大文字を出力し、デコーダは大文字・小文字を区別しません。

### 正規性 {#canonicality-1}

最終 5 文字グループ内の未使用下位ビットはゼロでなければなりません（`Base32Error.TrailingBits`）。RFC 4648 の正規パディング数 `{0, 1, 3, 4, 6}` のみが受理され、非正規のパディング数は `Base32Error.InvalidLength(pad)` で失敗します：

| `pad` | 有効 | エンコードされるバイト数 |
|-------|------|--------------------------|
| 0 | 可 | 5（完全ブロック） |
| 1 | 可 | 4 |
| 2 | 不可 | 非正規 |
| 3 | 可 | 3 |
| 4 | 可 | 2 |
| 5 | 不可 | 非正規 |
| 6 | 可 | 1 |
| 7, 8 | 不可 | 非正規 |

`decode_no_pad` および `decode_hex_no_pad` は ASCII 空白を無視し、同じ正規性および末尾ビット検査を適用する前にパディングなしの入力（認証アプリ QR シークレットなど）を受理します。

## `base58` — Bitcoin 形式 Base58 および Base58Check {#base58-bitcoin-style-base58-and-base58check}

`base32` と同様に、`core.encoding.base58` は `Text` ではなく `&[Byte]` 入力を扱い `List<Byte>` 出力を返します。

```verum
mount core.encoding.base58.{
    BASE58_ALPHABET, MAX_BASE58_INPUT_BYTES, Base58Error,
    encode, decode, encode_check, decode_check,
};

public const BASE58_ALPHABET: [Byte; 58] = ...;
public const MAX_BASE58_INPUT_BYTES: Int = 64 * 1024;

public type Base58Error is
      InvalidCharacter(Byte)
    | ChecksumMismatch
    | TruncatedChecksum
    | InputTooLong { public len: Int, public limit: Int };

public fn encode(input: &[Byte]) -> List<Byte>;
public fn decode(input: &[Byte]) -> Result<List<Byte>, Base58Error>;
public fn encode_check(payload: &[Byte]) -> List<Byte>;
public fn decode_check(input: &[Byte]) -> Result<List<Byte>, Base58Error>;
```

アルファベット `123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz` は、視覚的な転記ミスを避けるため `0`、`O`、`I`、および `l` を除外しています。先頭の `0x00` バイトは先頭の `'1'` バイトに 1 対 1 で対応します。`encode_check` / `decode_check` は 4 バイトの二重 SHA-256 末尾チェックサムを付加および検証します。

基数 58 変換はデコード計算量 `O(N^2)` の多倍長整数演算を用いるため、`decode` は `MAX_BASE58_INPUT_BYTES`（64 KiB）を強制し、それより大きい入力を `Base58Error.InputTooLong` で拒否します。大きなバイナリペイロードには `base64` を使用してください。

## `hex` — RFC 4648 §8 {#hex-rfc-4648-8}

```verum
mount core.encoding.hex.*;

public type HexError is {
    public kind: HexErrorKind,
    public position: Int,
    public message: Text,
};

public type HexErrorKind is
      InvalidChar
    | InvalidLength;

public fn encode(input: &[Byte]) -> Text;
public fn encode_upper(input: &[Byte]) -> Text;
public fn decode(input: &Text) -> Result<List<Byte>, HexError>;
```

`encode` は小文字の 16 進数（`0-9`、`a-f`）、`encode_upper` は大文字（`0-9`、`A-F`）を出力します。`decode` は大文字・小文字の両方を受理し、奇数長の入力を `HexError { kind: HexErrorKind.InvalidLength, position, message }` で、不正な文字を `HexErrorKind.InvalidChar` で拒否します。

## `pem` — RFC 7468 {#pem-rfc-7468}

```verum
mount core.encoding.pem.*;

public const PEM_MAX_BODY_BYTES: Int = 16 * 1024 * 1024;
public const PEM_MAX_INPUT_BYTES: Int = 64 * 1024 * 1024;
public const PEM_MAX_LABEL_BYTES: Int = 256;

public type PemBlock is {
    public label: Text,
    public contents: List<Byte>,
};

public type PemError is
      NoBlockFound
    | MismatchedLabels(Text)
    | Base64Failed
    | Malformed(Text)
    | TooLarge(Int);

public type PemReader is { ... };

public fn encode_block(label: &Text, contents: &[Byte]) -> Text;
public fn encode_bundle(blocks: &List<PemBlock>) -> Text;
public fn decode_one(input: &Text) -> Result<PemBlock, PemError>;
public fn decode_all(input: &Text) -> Result<List<PemBlock>, PemError>;
```

`encode_block` と `encode_bundle` は、64 文字ごとに折り返された Base64 を含む正規の `-----BEGIN <LABEL>-----` / `-----END <LABEL>-----` エンベロープを出力します。`decode_all` は RFC 7468 §2 に従ってブロック間のプリアンブルテキストをスキップしながら全ブロックを順に検証します（ブロックが存在しない場合は空の `List` を返します）。`decode_one` はバンドル全体を検証して最初のブロック（または `PemError.NoBlockFound`）を返します。バンドルの残りを走査せずにインクリメンタルにストリーミング処理するには、`PemReader.new(&text)?` で `PemReader` を構築し、`Maybe.None` になるまで `reader.next_block()` を呼び出してください。

## `varint` — SQLite および QUIC varint {#varint-sqlite-and-quic-varints}

```verum
mount core.encoding.varint.*;

public const QUIC_VARINT_MAX: UInt64 = 0x3FFFFFFFFFFFFFFF_u64;

public type VarintError is {
    kind: VarintErrorKind,
    position: Int,
    message: Text,
};

public type VarintErrorKind is
      Truncated
    | Overflow;
```

### SQLite 1〜9 バイト varint {#sqlite-1-9-byte-varints}

```verum
public fn sqlite_encoded_len(value: Int64) -> Int;
public fn sqlite_encode_into(out: &mut List<Byte>, value: Int64) -> Int;
public fn sqlite_encode(value: Int64) -> List<Byte>;
public fn sqlite_decode(buf: &[Byte], start: Int) -> Result<(Int64, Int), VarintError>;
public fn sqlite_decode_first(buf: &[Byte]) -> Result<(Int64, Int), VarintError>;
public fn sqlite_skip(buf: &[Byte], start: Int) -> Result<Int, VarintError>;
```

SQLite ファイルフォーマットで使用されるビッグエンディアンの 1〜9 バイトエンコーディングです：第 1〜8 バイトは 7 データビットと MSB 継続ビットを運び、第 9 バイト（到達した場合）は継続ビットなしの 8 データビットを運びます。符号付き `Int64` の全範囲がカバーされます。負の値はビット 63 が立っているため常に 9 バイト形式を使用します。

### QUIC 1/2/4/8 バイト varint (RFC 9000 §16) {#quic-1-2-4-8-byte-varints-rfc-9000-16}

```verum
public fn quic_encoded_len(value: UInt64) -> Int;
public fn quic_encode_into(out: &mut List<Byte>, value: UInt64) -> Int;
public fn quic_encode(value: UInt64) -> List<Byte>;
public fn quic_try_encode_into(out: &mut List<Byte>, value: UInt64) -> Result<Int, VarintError>;
public fn quic_decode(buf: &[Byte], start: Int) -> Result<(UInt64, Int), VarintError>;
public fn quic_decode_first(buf: &[Byte]) -> Result<(UInt64, Int), VarintError>;
public fn quic_skip(buf: &[Byte], start: Int) -> Result<Int, VarintError>;
```

先頭バイトの上位 2 ビットがワイヤ幅を選択します：`00` = 1 バイト（6 ビット、`< 64`）、`01` = 2 バイト（14 ビット、`< 16,384`）、`10` = 4 バイト（30 ビット、`< 1,073,741,824`）、`11` = 8 バイト（62 ビット、上限 `QUIC_VARINT_MAX = 2^62 - 1`）。エンコーダは最短形式を出力し、デコーダは RFC 9000 §16 で有効な任意の幅を受理します。

:::warning{title="タプル戻り値規約とオーバーフロー動作"}
- `sqlite_decode(buf, start)` は `(value, bytes_consumed)`（1..9）を返すのに対し、`quic_decode(buf, start)` は `(value, next_pos)`（`start + len`）を返します。`sqlite_skip` と `quic_skip` はどちらも次のカーソル位置 `start + len` を返します。
- `quic_encode_into` と `quic_encode` は `value > QUIC_VARINT_MAX` の場合に**パニック**します。信頼できないプロトコル境界では、`Result.Err(VarintError { kind: VarintErrorKind.Overflow, ... })` を返す `quic_try_encode_into` を使用してください。
:::

## `der` — ASN.1 Distinguished Encoding Rules (X.690) {#der-asn-1-distinguished-encoding-rules-x-690}

```verum
mount core.encoding.der.*;

public type TagClass is Universal | Application | ContextSpecific | Private;

public type Tag is {
    public class_: TagClass,
    public constructed: Bool,
    public number: UInt32,
};

public type DerErrorKind is
      UnexpectedEndOfInput
    | MalformedDer
    | UnexpectedTag
    | LengthOverflow
    | TrailingBytes
    | InvalidOid
    | InvalidBoolean
    | InvalidInteger
    | InvalidBitString
    | InvalidTime;

public type DerError is {
    public kind: DerErrorKind,
    public position: Int,
    public message: Text,
};
```

ユニバーサルタグ定数は X.509/PKIX セットを網羅しています：`TAG_BOOLEAN`（`0x01`）、`TAG_INTEGER`（`0x02`）、`TAG_BIT_STRING`（`0x03`）、`TAG_OCTET_STRING`（`0x04`）、`TAG_NULL`（`0x05`）、`TAG_OID`（`0x06`）、`TAG_UTF8_STRING`（`0x0C`）、`TAG_SEQUENCE`（`0x10`）、`TAG_SET`（`0x11`）、`TAG_PRINTABLE_STRING`（`0x13`）、`TAG_T61_STRING`（`0x14`）、`TAG_IA5_STRING`（`0x16`）、`TAG_UTC_TIME`（`0x17`）、`TAG_GENERALIZED_TIME`（`0x18`）、`TAG_VISIBLE_STRING`（`0x1A`）、`TAG_UNIVERSAL_STRING`（`0x1C`）、および `TAG_BMP_STRING`（`0x1E`）。

### `DerReader` とエンコーダ {#derreader-and-encoders}

| カテゴリ | API | 注記 |
|----------|-----|------|
| 構築とカーソル | `DerReader.new(input: &[Byte])`, `remaining()`, `is_at_end()`, `position()`, `skip_to_end()`, `expect_end()` | `new` は入力を所有された `List<Byte>` にコピー |
| ピークとスパン | `peek_tag()`, `peek_is_context(tag: UInt32)`, `peek_element_span() -> Result<(Tag, Int, Int, Int), DerError>`, `buffer_copy_region(start, end)` | カーソルを進めずに後続要素を検査したり、生の TBS バイト列を抽出 |
| フレーミング | `read_tag_length()`, `skip_element()`, `read_universal(tag, constructed)`, `read_sequence()`, `read_set()`, `read_explicit(context_tag)` | `read_sequence`/`read_set`/`read_explicit` は境界付きサブリーダーを返す |
| プリミティブ | `read_boolean()`, `read_integer_raw()`, `read_int64()`, `read_null()`, `read_octet_string()`, `read_bit_string() -> Result<BitString, DerError>`, `read_oid() -> Result<List<UInt32>, DerError>` | 厳格な DER チェック（正規ブール値 `0x00`/`0xFF`、最小長整数、有効な未使用ビット `0..=7`） |
| 文字列と時刻 | `read_printable_string()`, `read_utf8_string()`, `read_ia5_string()`, `read_utc_time()`, `read_generalized_time()` | `DerTime.unix_seconds()` は符号付き `Int64` UTC エポック秒を返す（UTCTime `50..=99` → 1950〜1999、`00..=49` → 2000〜2049） |
| エンコーダ | `encode_sequence(elements: &[Byte])`, `encode_bit_octets(bits: &[Byte])`, `encode_oid(arcs: &[UInt32]) -> Result<List<Byte>, DerError>` | 正規の DER TLV 要素を出力 |

`BitString.into_parts(self)` はビット文字列を消費し、ペイロードオクテットと末尾の未使用ビット数を含む `(List<Byte>, UInt8)` を返します。X.509 の呼び出し側は `core.security.x509` の `CertValidity.unix_bounds()` を通じて有効期間を検査できます。

## 関連項目 {#see-also}

- [`core.hash`](/ja/docs/stdlib/hash) — JCS、Base58Check、および BSON 正規化と組み合わされる暗号学的／非暗号学的ダイジェスト
- [`core.security.auth-primitives`](/ja/docs/stdlib/security/auth-primitives) — JWT（URL セーフ Base64 + JSON）および COSE（CBOR 正規エンコーディング）
- [`core.database.postgres`](/ja/docs/stdlib/database-postgres) — `core.encoding.jsonb` を使用する PostgreSQL ドライバ
- [JSON クックブック](/ja/docs/cookbook/json) — `JsonValue` 上のスキーマ検証および型付き抽出パターン
