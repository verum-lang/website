---
title: JSON のパースと検証
description: 実行時テキストを JsonValue にパースし、アプリケーションフィールドを検証して JSON 出力を構築します。
locale: "ja"
canonicalId: "cookbook/json"
canonicalSha256: "bfc9486a0adf8294"
slug: "/ja/docs/cookbook/json"
---

# JSON のパースと検証 {#parse-and-validate-json}

`core.encoding.json` は実行時のテキストを、null・真偽値・数値・文字列・配列・オブジェクトからなる明示的な木構造である `JsonValue` にパースします。必要なフィールドを確認しながら、その木構造をアプリケーションのレコードへとデコードしてください。

`parse` と `parse_strict` はジェネリックなデシリアライザではありません。どちらも型パラメータを受け取らず、型注釈によってレコードを返すこともありません。`Serialize` および `Deserialize` プロトコルは別のシリアライズ用インターフェースを定義するものであり、それらを導出（derive）しても `json.parse(&text)` がレコード変換になるわけではありません。

## クイックスタート {#quick-start}

バイトサイズ上限付きで JSON を厳密にパースし、`stringify` による往復シリアライズを確認するとともに、重複するオブジェクトキーが拒否されることを検証します：

```verum
mount core.encoding.json.{parse_strict, stringify};

fn main() {
    let raw = "{\"host\": \"127.0.0.1\", \"port\": 8080}";
    let parsed = parse_strict(&raw, 64 * 1024).unwrap();
    let compact = stringify(&parsed);
    assert(compact.contains(&"8080"));

    // Duplicate keys are rejected by parse_strict
    let dup = "{\"k\": 1, \"k\": 2}";
    assert(parse_strict(&dup, 64 * 1024).is_err());
    print(f"json ok: {compact}");
}
```

## ドキュメントのパース {#parse-a-document}

入力規約でドキュメントサイズの上限と重複オブジェクトキーの拒否が求められる場合は、`parse_strict` を使用してください：

```verum
mount core.encoding.json.{JsonError, parse_strict, stringify};

fn compact_json(source: &Text) -> Result<Text, JsonError> {
    let value = parse_strict(source, 64 * 1024)?;
    Result.Ok(stringify(&value))
}
```

この上限は、空白やエスケープシーケンスを含む UTF-8 ソース全体のバイト数をカウントします。パーサーは JSON の文字列やコンテナを構築する前に、サイズ超過のドキュメントを拒否します。ただし、`Text` を供給する前に入力層が行ったアロケーションまでは制限されません。

重複検出は各オブジェクト内のデコード済みキーを比較します。たとえば `{"name": 1, "\u006eame": 2}` は拒否されますが、2 つの兄弟オブジェクトに同じキーが含まれることは許可されます。ネストされたオブジェクトも同様にチェックされます。どちらの完全ドキュメント用エントリポイントも、後続の余分なコンテンツ、コメント、末尾カンマを拒否します。

互換用エントリポイントの `parse(source: &Text)` には呼び出し側が指定するドキュメントバイト上限がなく、キーが重複した場合は最後の値を採用します。`decode` も同じ挙動をとります。これらのエントリポイントはすべて、実装側のネスト深度・文字列長・コレクション要素数の制限を引き続き適用します。

`&[Byte]` として到着する上限付きワイヤー入力には、`decode_bytes_strict(bytes, max_bytes)` を使用してください — これは不正な UTF-8 を元のバイト位置で拒否し、`max_bytes` を強制して、重複するデコード済みオブジェクトキーを拒否します。`parse_strict` を呼び出す前に `Text.from_utf8(bytes)` で UTF-8 を事前検証することもできます。一方、`decode_bytes` は損失のある UTF-8 変換（lossy conversion）と互換パーサーを使用します。

## 型付きレコードを明示的にデコードする {#decode-a-typed-record-explicitly}

次のデコーダは、`host` が文字列であり、`port` が 1 以上 65535 以下の整数であることを要求します。構文エラーとスキーマエラーを分離して扱います。この例では追加のオブジェクトフィールドを無視しますが、入力規約で禁止する場合は許可キーのチェックを追加してください。

```verum
mount core.encoding.json.{JsonError, parse_strict};

type ServerConfig is {
    host: Text,
    port: Int,
};

type ConfigError is Syntax(JsonError) | Schema(Text);

fn parse_config(source: &Text) -> Result<ServerConfig, ConfigError> {
    let value = match parse_strict(source, 64 * 1024) {
        Result.Ok(value) => value,
        Result.Err(error) => return Result.Err(ConfigError.Syntax(error)),
    };
    let fields = match value.as_object() {
        Maybe.Some(fields) => fields,
        Maybe.None => return Result.Err(ConfigError.Schema("expected an object")),
    };
    let host = match fields.get("host") {
        Maybe.Some(item) => match item.as_string() {
            Maybe.Some(text) => text,
            Maybe.None => return Result.Err(ConfigError.Schema("host must be a string")),
        },
        Maybe.None => return Result.Err(ConfigError.Schema("host is required")),
    };
    let port = match fields.get("port") {
        Maybe.Some(item) => match item.as_int() {
            Maybe.Some(number) => number,
            Maybe.None => return Result.Err(ConfigError.Schema("port must be an integer")),
        },
        Maybe.None => return Result.Err(ConfigError.Schema("port is required")),
    };
    if port < 1 || port > 65535 {
        return Result.Err(ConfigError.Schema("port must be between 1 and 65535"));
    }
    Result.Ok(ServerConfig { host: host, port: port })
}
```

たとえば `{"host":"localhost","port":8080}` は期待される形状を持ちます。`{"host":"localhost","port":"8080"}` は整数チェックで失敗し、`port` が欠落している場合は別のスキーマエラーが生成されます。範囲チェックは `parse_config` 側の責務であり、JSON パーサーはアプリケーションのポート規約を知りません。

デフォルト値、キーのリネーム、ネストされたレコード、未知フィールドの扱いはデコーダ側で決定してください。JSON のパースが成功しただけでは、それらのポリシーは何も保証されません。

## 動的な値を読み取る {#read-dynamic-values}

実行時に形状が決まる場合は、値を `JsonValue` のまま保持してください。アクセサは `Maybe` を返し（`is_null()` は `Bool` を返します）、欠落や型の不一致を明示的に処理できます：

| アクセサ | 戻り値 |
|---|---|
| `is_null()` | `Bool` |
| `as_bool()` | `Maybe<Bool>` |
| `as_int()` | `Maybe<Int>`（整数バリアントのみ） |
| `as_float()` | `Maybe<Float>`（整数バリアントも変換） |
| `as_string()` | `Maybe<Text>`（文字列ペイロードをクローン） |
| `as_array()` | `Maybe<&List<JsonValue>>` |
| `as_object()` | `Maybe<&Map<Text, JsonValue>>` |

可変アクセサ `as_array_mut()` および `as_object_mut()` に加え、`Map<Text, JsonValue>` のエイリアスである `JsonMap` もエクスポートされています。

`core.base.data.parse_json(input: Text)` は `Result<Data, DataError>` を返す別のパーサーです。`Data` と `JsonValue` ではバリアントもアクセサも異なります。JSON パーサーは `Data.try_into<User>()` のようなレコード変換を提供していないため、上記の明示的なデコード手法または別途実装されたデシリアライザを使用してください。

## JSON 出力の構築 {#build-json-output}

`JsonValue` を構築し、`stringify`、`encode`（`stringify` のエイリアス）、または `stringify_pretty` に渡します。上記の `ServerConfig` の続きを示します：

```verum
mount core.collections.Map;
mount core.encoding.json.{JsonValue, json_int, json_string, json_object, stringify};

fn config_json(config: &ServerConfig) -> Text {
    let mut fields: Map<Text, JsonValue> = Map.new();
    fields.insert("host", json_string(config.host.clone()));
    fields.insert("port", json_int(config.port));
    let value = json_object(fields);
    stringify(&value)
}
```

ビルダー関数 `json_null`、`json_bool`、`json_int`、`json_float`、`json_string`、`json_array`、および `json_object` は、それぞれ対応する値バリアントをラップします。`json_number` は浮動小数点ビルダーの別名です。

どちらのシリアライザも完全な `Text` を返します。整形出力（pretty printing）は固定の 2 スペースインデントを使用し、ライターシンクやフォーマットオプションのパラメータはありません。返されたテキストは選択した I/O API を通じて書き出してください。

## パーサーエラーの処理 {#handle-parser-errors}

`JsonError` はレコード型です。診断メッセージには `line`、`column`、`byte_offset`、および `message` フィールドを読み取り、特定のポリシー分岐には `kind` でマッチさせてください。行および列の位置は 1 始まり（列番号はソースのバイト数をカウント）であり、`byte_offset` は入力の先頭からの 0 始まりです。

```verum
mount core.encoding.json.parse_strict;

fn inspect_json(source: &Text) {
    match parse_strict(source, 64 * 1024) {
        Result.Ok(_) => print("valid JSON document"),
        Result.Err(error) =>
            eprint(f"bad JSON at {error.line}:{error.column}: {error.message}"),
    }
}
```

厳格パーサー（`parse_strict`）は、共通の構文エラーおよび上限エラーに加えて次のエラー種別を追加します：

| 種別 | 意味 |
|---|---|
| `DuplicateKey` | 同じオブジェクト内でデコード済みキーが重複している |
| `DocumentTooLarge` | ソースのバイト長が `max_bytes` を超えている |
| `InvalidLimit` | `max_bytes` が負の値である |

空のドキュメントは依然としてパースに失敗します。バイト上限をゼロにすると、空でない JSON ドキュメントは一切許可されません。アプリケーションフィールドの欠落といったスキーマエラーは上記の `ConfigError.Schema` のようにデコーダ側で処理されるものであり、`JsonErrorKind` のバリアントではありません。

## JSON Lines の処理 {#process-json-lines}

パースは値ツリー全体を構築します。このモジュールには JSON イベントパーサーやストリーミングシリアライザはありません。JSON Lines を扱う場合は、入力層で完全な 1 行ごとにフレーミングと長さ制限を行い、1 行ずつパースしてください：

```verum
mount core.encoding.json.{JsonValue, JsonError, parse_strict};

fn parse_line(line: &Text) -> Result<JsonValue, JsonError> {
    parse_strict(line, 16 * 1024)
}
```

空行はファイル形式の仕様に従って処理してください。受け入れられた各行は `JsonValue` を生成するため、その後にレコードデコーダを適用します。1 行ずつパースすることでパーサーに渡されるドキュメントのサイズは制限されますが、入力リーダー側にも独自の行長上限が必要です。

`parse_value` は先頭の値の後にさらに別の入力が続くケースを受け入れます。ただし、その結果には消費バイト数やカーソルが含まれないため、インクリメンタルなストリームフレーミングとしては機能しません。

## 表現の詳細 {#representation-details}

- **メモリ:** パースされた文字列は `Text` ストレージを所有し、配列とオブジェクトは `List` と `Map` ストレージを所有します。ゼロアロケーションでのパースは想定しないでください。
- **数値:** `JsonInt` は `Int` を格納し、小数形式・指数形式には `JsonFloat` が使われます。`Int` の範囲を超える整数トークンは浮動小数点にフォールバックするため、精度が失われる可能性があります。厳密な数値要件がある場合は明示的に検証してください。
- **浮動小数点出力:** JSON には `NaN` や無限大の値がありません。シリアライズ前に有限であることを検証してください。`stringify` はそのような値に対してもエラー結果を返さずに `Text` を返します。
- **オブジェクトの順序:** シリアライズはマップの反復順序に従い、キーのソートは行いません。署名用途の正規化（canonical）JSON として通常の `stringify` 出力を使用しないでください。

これらの実行時 API は [`core/encoding/json.vr`](https://github.com/verum-lang/verum/blob/main/core/encoding/json.vr) で定義されています。[タグ付きリテラル](/ja/docs/language/tagged-literals)は別のコンパイラパスを使用するため、実行時の `Text` をパースする際にはそれらの検証は実行されません。

## 関連項目 {#see-also}

- [エンコーディングリファレンス](/ja/docs/stdlib/encoding) — JSON の値、エントリポイント、その他のデータ形式。
- [基本ライブラリ](/ja/docs/stdlib/base) — 独立した `Data`、`Serialize`、`Deserialize` インターフェース。
- [テキストヘルパー](/ja/docs/stdlib/text) — テキストおよび UTF-8 変換。
