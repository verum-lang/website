---
sidebar_position: 11
title: configuration
description: "フォーマット非依存の設定サブシステム — ConfigValue ハブ、FormatRegistry、TOML 1.0 / JSON アダプタ、ケーパビリティ検査付きフォーマット間変換、および ConfigError 分類体系。"
status: partial
status_detail: "core-tests/configuration/{error,format,value,merge,convert,toml,json} 全体でインタプリタ適合性テストがパスしており、フォーマット ID、ConfigError ルーティング、ConfigValue の Clone/Debug/Eq、オーバーレイマージ、ケーパビリティ検査付き変換、および TOML 1.0 / JSON ラウンドトリップをカバーしています。インタプリタ下での FormatRegistry の shared-dyn クリーンアップおよびネイティブ AOT パリティは別途追跡されています。"
locale: "ja"
canonicalId: "stdlib/configuration"
canonicalSha256: "4e610e6b1e6346b7"
slug: "/ja/docs/stdlib/configuration"
---

# `core.configuration` — 汎用設定サブシステム {#core-configuration-universal-configuration-subsystem}

`core.configuration` は、共有の `ConfigValue` 表現を介して、フォーマットを跨いで設定ドキュメントの解析、シリアライズ、および変換を行うための **Ring 2（data）** における統一サーフェスを提供します。組み込みアダプタは **TOML 1.0**（`core.configuration.toml`）および **JSON**（`core.configuration.json`）をカバーしており、カスタムフォーマットは `ConfigFormat` プロトコルを介して同じ `FormatRegistry` に組み込むことができます。

**`core.configuration` と `core.encoding` の使い分け:**

- 人間が記述する設定ファイル（マニフェスト、サービス設定、TOML ドキュメント）、パス／拡張子／MIME によるフォーマット自動検出、および明示的な損失ポリシーを伴うケーパビリティ検査付きフォーマット間変換には `core.configuration` を使用してください。
- 設定ハブの抽象化を介さないワイヤフォーマットの機械間交換（JSON、Base64、16 進数、varint、JSON Pointer）には [`core.encoding`](/ja/docs/stdlib/encoding) を直接使用してください。

## クイックスタート {#quick-start}

### 純粋な TOML パースとフォーマット識別子ヘルパー（ディスク I/O なしで実行可能） {#pure-toml-helpers}

```verum
mount core.configuration.toml.{parse, stringify_pretty};
mount core.configuration.{format_id_json, format_id_toml};
mount core.configuration.error.{ConfigErrorKind, config_error_kind_name};

fn main() {
    let src = "name = \"orders-api\"\nport = 8080\n";
    let doc = parse(&src).unwrap();
    let rendered = stringify_pretty(&doc);
    assert(rendered.contains("orders-api"));
    assert(rendered.contains("8080"));
    assert(format_id_toml() != format_id_json());
    let name = config_error_kind_name(&ConfigErrorKind.UnexpectedEof);
    assert_eq(name, "UnexpectedEof");
    print(f"configuration ok: toml={format_id_toml()}, kind={name}\n");
}
```

### ファイルパスからのフォーマット自動検出 {#auto-detect-format}

```verum
mount core.configuration.{
    ConfigError, format_id_json, load_text_for_path, dump_text,
};
mount core.configuration.value.{as_int, as_string, as_table};

fn load_and_export(toml_source: &Text) -> Result<Text, ConfigError> {
    // builtin_registry() 経由でファイル名の拡張子からフォーマットを自動検出する。
    let filename = "Verum.toml";
    let doc = load_text_for_path(toml_source, &filename)?;
    let root = as_table(&doc).unwrap();
    let k_name = "name".to_text();
    let k_port = "port".to_text();
    let name_val = root.get_key_value(&k_name).unwrap().1;
    let port_val = root.get_key_value(&k_port).unwrap().1;
    let name = as_string(name_val).unwrap();
    let port = as_int(port_val).unwrap();
    assert(!name.is_empty());
    assert(port > 0);

    // 解析済みの ConfigValue を builtin_registry() 経由で JSON としてシリアライズする。
    let dst_fmt = format_id_json();
    dump_text(&doc, &dst_fmt)
}
```

## 設定 API の選び方 {#choosing-a-configuration-api}

| 用途 | API | 備考 |
| --- | --- | --- |
| TOML 1.0 を直接パースまたは整形する | `core.configuration.toml.{parse, stringify, stringify_pretty}` | レジストリ検索オーバーヘッドなしの直接的な `TomlValue` / `TomlError` サーフェス |
| ファイル名から設定フォーマットを自動検出する | `load_text_for_path(text, &filename)` | `.toml` および `.json` を `builtin_registry()` 経由で `ConfigValue` へルーティング |
| 明示的なフォーマット識別子でパースまたはダンプする | `load_text` / `dump_text` (`format_id_toml()`, `format_id_json()`) | ファイル拡張子に依存しない決定論的なフォーマット選択 |
| 忠実度検査付きでドキュメントをフォーマット間変換する | `convert(text, &src_id, &dst_id, policy)` | `LossPolicy` を強制し、変換先フォーマットに元の型が存在しない場合に `ConversionWarning` を報告 |
| ベース既定値に環境ごとの上書きを重ねる | `merge_values` / `merge_tables` (`core.configuration.value`) | `ConfigValue` テーブルに対する再帰的ディープオーバーレイマージ |
| ワイヤフォーマットの機械間交換（JSON、Base64、16 進数、varint） | [`core.encoding`](/ja/docs/stdlib/encoding) | 設定ハブやオーバーレイ抽象化を介さない低水準コーデック |

## モジュール構成 {#module-layout}

| ファイル | 内容 |
| --- | --- |
| `mod.vr` | ルート再エクスポート、`builtin_registry`、`load_text`、`load_text_for_path`、`dump_text`、`convert`。 |
| `value.vr` | 14 バリアントの `ConfigValue` ADT、述語（`is_*`）、アクセサ（`as_*`）、`type_name`、コンストラクタ、および再帰的オーバーレイマージ（`merge_values`、`merge_tables`）。 |
| `format.vr` | `ConfigFormat`、`ConfigFormatOptions`、`FormatCapabilities`、`FormatRegistry`、検索および検出ヘルパー。 |
| `convert.vr` | `LossPolicy`、`ConversionWarning`、`ConvertedDocument`、`convert_value_to_text`、`convert_text`、`validate_conversion`。 |
| `error.vr` | `FormatId`、`ConfigError`、`ConfigErrorKind`、`ConfigErrorCategory`、`config_err`、`with_path`、`category`、`config_error_kind_name`、および正準な `format_id_*` ヘルパー。 |
| `toml.vr` | TOML 1.0 パーサ（`parse`、`parse_table`）、シリアライザ（`stringify`、`stringify_pretty`）、`TomlValue`、`TomlError`、`TomlErrorKind`、`to_config_value`、`from_config_value`、`TomlFormat`、`toml_format`、`register`。 |
| `json.vr` | `core.encoding.json` 上の JSON アダプタ（`JsonFormat`、`json_format`）、`json_to_config_value`、`json_from_config_value`、`from_json_error`、および `register_json_format`。 |

## トップレベルエントリポイント（`core.configuration`） {#top-level-entry-points-core-configuration}

モジュールルートは、初回アクセス時に TOML および JSON アダプタを公開する遅延初期化シングルトンレジストリ（`builtin_registry()`）を保持しています。

| 関数 | シグネチャ | 振る舞い |
| --- | --- | --- |
| `builtin_registry` | `fn builtin_registry() -> &'static FormatRegistry` | TOML と JSON が事前登録された共有レジストリを返します。 |
| `load_text` | `fn load_text(text: &Text, format_id: &FormatId) -> Result<ConfigValue, ConfigError>` | `format_id` に対して登録されたアダプタを用いて `text` をパースします。 |
| `load_text_for_path` | `fn load_text_for_path(text: &Text, filename: &Text) -> Result<ConfigValue, ConfigError>` | `filename` の拡張子からフォーマットを自動検出し、`text` をパースします。 |
| `dump_text` | `fn dump_text(value: &ConfigValue, format_id: &FormatId) -> Result<Text, ConfigError>` | `format_id` に対して登録されたアダプタを用いて `value` をシリアライズします。 |
| `convert` | `fn convert(text: &Text, src_id: &FormatId, dst_id: &FormatId, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>` | `src_id` でパースし、`policy` に従ってケーパビリティ検査を適用した上で `dst_id` でシリアライズします。 |

## `ConfigValue` — 汎用値ハブ {#configvalue-universal-value-hub}

`ConfigValue` は `Clone`（再帰的ディープコピー）、`Debug`、構造的な `PartialEq`、および `Eq` を実装します。すべてのフォーマットアダプタは `ConfigValue` へパースし、サポートするバリアントをテキストへシリアライズし戻します。

```verum
public type ConfigValue is
      ConfigNull
    | ConfigBool(Bool)
    | ConfigInt(Int)
    | ConfigFloat(Float)
    | ConfigString(Text)
    | ConfigBytes(List<Byte>)
    | ConfigOffsetDateTime(Rfc3339Time)
    | ConfigLocalDateTime(Rfc3339Time)
    | ConfigLocalDate(Rfc3339Time)
    | ConfigLocalTime(Rfc3339Time)
    | ConfigDuration(Duration)
    | ConfigArray(List<ConfigValue>)
    | ConfigTable(Map<Text, ConfigValue>)
    | ConfigTagged(Text, Heap<ConfigValue>);
```

### 述語、アクセサ、およびコンストラクタ {#predicates-accessors-and-constructors}

以下のすべての関数は `core.configuration.value` で定義され、`core.configuration` で再エクスポートされます。

| グループ | 関数 | 備考 |
| --- | --- | --- |
| 述語（`&ConfigValue -> Bool`） | `is_null`、`is_bool`、`is_int`、`is_float`、`is_number`、`is_string`、`is_bytes`、`is_datetime`、`is_duration`、`is_array`、`is_table`、`is_tagged` | `is_number` は `ConfigInt` または `ConfigFloat` に一致します。`is_datetime` は 4 つの日時系バリアントすべてに一致します。 |
| 値アクセサ | `as_bool(&ConfigValue) -> Maybe<Bool>`、`as_int(&ConfigValue) -> Maybe<Int>`、`as_float(&ConfigValue) -> Maybe<Float>` | `as_float` は `ConfigInt` を `Float` へ拡大変換もします。 |
| 借用アクセサ | `as_string -> Maybe<&Text>`、`as_bytes -> Maybe<&List<Byte>>`、`as_array -> Maybe<&List<ConfigValue>>`、`as_table -> Maybe<&Map<Text, ConfigValue>>` | クローンせずにペイロードを借用します。 |
| 診断 | `type_name(&ConfigValue) -> Text` | `"null"`、`"bool"`、`"int"`、`"float"`、`"string"`、`"bytes"`、`"offset-datetime"`、`"local-datetime"`、`"local-date"`、`"local-time"`、`"duration"`、`"array"`、`"table"`、または `"tagged:<tag>"` を返します。 |
| コンストラクタ | `null()`、`bool_v(Bool)`、`int_v(Int)`、`float_v(Float)`、`string_v(Text)`、`array_v(List<ConfigValue>)`、`table_v(Map<Text, ConfigValue>)`、`empty_table()`、`empty_array()` | プログラム的な構築のための簡潔な値ビルダーです。 |
| オーバーレイマージ | `merge_values(base: &ConfigValue, overlay: &ConfigValue) -> ConfigValue`、`merge_tables(base: &Map<Text, ConfigValue>, overlay: &Map<Text, ConfigValue>) -> Map<Text, ConfigValue>` | 不変の再帰マージ：ネストされた `ConfigTable` エントリはキーごとにマージされ、`overlay` のスカラーや配列は `base` を置き換えます。 |

## `ConfigFormat`、`FormatCapabilities`、および `FormatRegistry` {#configformat-formatcapabilities-and-formatregistry}

### `ConfigFormat` プロトコルと `ConfigFormatOptions` {#configformat-protocol-and-configformatoptions}

`ConfigFormat` は `Send + Sync` を拡張しているため、`FormatRegistry` 内でアダプタをスレッド間で安全に共有できます。

```verum
public type ConfigFormat is protocol extends Send + Sync {
    fn format_id(&self) -> FormatId;
    fn display_name(&self) -> Text;
    fn extensions(&self) -> List<Text>;
    fn mime_types(&self) -> List<Text>;
    fn capabilities(&self) -> FormatCapabilities;
    fn parse(&self, source: &Text) -> Result<ConfigValue, ConfigError>;
    fn parse_with_options(&self, source: &Text, options: &ConfigFormatOptions) -> Result<ConfigValue, ConfigError>;
    fn stringify(&self, value: &ConfigValue) -> Result<Text, ConfigError>;
    fn stringify_with_options(&self, value: &ConfigValue, options: &ConfigFormatOptions) -> Result<Text, ConfigError>;
};
```

`ConfigFormatOptions` は公開フィールド `payload: ConfigValue` を持ちます。`empty_options()` は空のテーブルを構築します。設定可能なオプションを持たないアダプタは `options.require_empty(format_id)` を呼び出し、空でないペイロードに対して `ConfigErrorKind.UnsupportedFeature` を返します。

### `FormatCapabilities` {#formatcapabilities}

`FormatCapabilities` のすべてのフィールドは公開の `Bool` です。`default_capabilities()` は `has_null`、`has_heterogeneous_arrays`、および `single_root` を有効にし、その他すべてのフィールドを `false` に設定します。

| フィールド | `default_capabilities()` / `JsonFormat` | `TomlFormat` |
| --- | --- | --- |
| `preserves_comments` | `false` | `false` |
| `has_null` | `true` | `false` |
| `has_bytes` | `false` | `false` |
| `has_offset_datetime` | `false` | `true` |
| `has_local_datetime` | `false` | `true` |
| `has_duration` | `false` | `false` |
| `has_references` | `false` | `false` |
| `has_heterogeneous_arrays` | `true` | `true` |
| `preserves_key_order` | `false` | `false` |
| `single_root` | `true` | `true` |

### `FormatRegistry` {#formatregistry}

`FormatRegistry` は `RwLock` の下で `Shared<dyn ConfigFormat>` エントリを格納します。検索は `Shared` ハンドルをクローンし、アダプタコードを実行する前に読み取りロックを解放します。拡張子、パス、および MIME の検索は ASCII 大文字・小文字を区別しません。

| 関数 | シグネチャ | 説明 |
| --- | --- | --- |
| `registry_new` | `fn registry_new() -> FormatRegistry` | 空のプライベートレジストリを作成します。 |
| `register_format` | `fn register_format(reg: &FormatRegistry, fmt: Shared<dyn ConfigFormat>) -> Result<(), Text>` | アダプタを登録します。重複する `format_id` は拒否されます。 |
| `get_format` | `fn get_format(reg: &FormatRegistry, id: &FormatId) -> Maybe<Shared<dyn ConfigFormat>>` | 正確な `FormatId` による検索。 |
| `detect_by_extension` | `fn detect_by_extension(reg: &FormatRegistry, ext: &Text) -> Maybe<Shared<dyn ConfigFormat>>` | 拡張子（先頭のドットなし）を大文字・小文字を区別せず一致させます。 |
| `detect_by_path` | `fn detect_by_path(reg: &FormatRegistry, path: &Text) -> Maybe<Shared<dyn ConfigFormat>>` | パスの末尾セグメントから拡張子を抽出して一致させます。 |
| `detect_by_mime` | `fn detect_by_mime(reg: &FormatRegistry, mime: &Text) -> Maybe<Shared<dyn ConfigFormat>>` | 登録済み MIME タイプを大文字・小文字を区別せず一致させます。 |
| `registered_ids` | `fn registered_ids(reg: &FormatRegistry) -> List<FormatId>` | 登録されているすべての `FormatId` 値のスナップショットを取得します。 |

:::note{title="インタープリタのデストラクタに関する注意"}
インタープリタ環境では、レジストリ検索とアダプタ呼び出しが成功した後に最後の `Shared<dyn ConfigFormat>` 所有者を破棄すると、現在クリーンアップエラーが報告されます。
:::

## フォーマット間変換と `LossPolicy` {#cross-format-conversion-and-losspolicy}

`core.configuration.convert` はパース、ケーパビリティ検査、型強制、およびシリアライズを合成します。

| 項目 | シグネチャ / フィールド | 説明 |
| --- | --- | --- |
| `LossPolicy` | `Reject`、`Accept`、`AcceptWithWarnings` | 変換先で未サポートの機能に遭遇した際、失敗させるか（`ConfigErrorKind.LossyConversion`）、黙示的に強制変換するか、構造化された警告付きで強制変換するかを選択します。 |
| `ConversionWarning` | `{ public feature: Text, public coerced_to: Text, public path: Text }` | 強制変換された 1 つの値とそのドット／インデックスパス（ルートは `""`）を記述します。 |
| `ConvertedDocument` | `{ public text: Text, public warnings: List<ConversionWarning> }` | 変換先テキストと収集された警告（`Reject` および `Accept` の場合は空）。 |
| `validate_conversion` | `fn validate_conversion(value: &ConfigValue, dst_caps: &FormatCapabilities) -> List<Text>` | 失われるすべての値について `"<path>: <feature>"` エントリ（ルートでは `"<root>: <feature>"`、`ConfigLocalDate`/`ConfigLocalTime` では `"local-date-or-time"`、`ConfigTagged` ペイロード内には再帰しません）を返すドライラン走査。空リストは無損失を意味します。 |
| `convert_value_to_text` | `fn convert_value_to_text(value: &ConfigValue, dst: &dyn ConfigFormat, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>` | `policy` に従って `value` を `dst.capabilities()` へ強制変換し、文字列化します。 |
| `convert_text` | `fn convert_text(source: &Text, src: &dyn ConfigFormat, dst: &dyn ConfigFormat, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>` | `src` で `source` をパースし、続いて `dst` に対して `convert_value_to_text` を実行します。 |

`policy` が `Accept` または `AcceptWithWarnings` の場合、変換先の `FormatCapabilities` に存在しない機能は次のように強制変換されます。

| 変換元バリアント | 検査される変換先ケーパビリティ | 強制変換後の表現 |
| --- | --- | --- |
| `ConfigNull` | `has_null` | 空文字列 `""`（`coerced_to: "empty-string"`）。 |
| `ConfigBytes` | `has_bytes` | 標準パディング付き Base64 文字列（`coerced_to: "base64-string"`）。 |
| `ConfigOffsetDateTime` | `has_offset_datetime` | RFC 3339 文字列（`coerced_to: "string"`）。 |
| `ConfigLocalDateTime` / `ConfigLocalDate` / `ConfigLocalTime` | `has_local_datetime` | RFC 3339 文字列（`coerced_to: "string"`）。 |
| `ConfigDuration` | `has_duration` | コンパクトな期間テキスト（`"0s"`、`"Xns"`、`"Xms"`、`"Xs"`、`"Xm"`、`"Xh"`、負の期間では先頭に `"-"` が付きます；`coerced_to: "string"`）。 |
| `ConfigTagged(tag, payload)` | *(常に損失あり)* | タグを剥がして `payload` を再帰的に強制変換します（`coerced_to: "untagged-payload"`）。 |
| 異種混在の `ConfigArray` | `has_heterogeneous_arrays` | 文字列化された要素値の配列（null は `""`、真偽値は `"true"`/`"false"`、整数/浮動小数点数は十進テキスト、文字列は生のテキスト、バイト列は Base64、日時型は RFC 3339、期間はコンパクトテキスト、タグ付き値はタグなしペイロード、ネストされた配列は `[a, b]`、ネストされたテーブルは `{k=v}`、`coerced_to: "string-array"`）。 |

## 組み込みフォーマットアダプタ {#built-in-format-adapters}

### `core.configuration.toml` — TOML 1.0 {#core-configuration-toml-toml-1-0}

`core.configuration.toml` は、組み込みのリソース上限（深度 128、文字列 32 MiB、配列 1,000,000 要素、テーブル 1,000,000 キー）を備えた厳密な [TOML 1.0.0](https://toml.io/en/v1.0.0) パーサおよびシリアライザを実装しています。

- **`TomlValue`（10 バリアント）:** `TomlString(Text)`、`TomlInt(Int)`、`TomlFloat(Float)`、`TomlBool(Bool)`、`TomlOffsetDateTime(Rfc3339Time)`、`TomlLocalDateTime(Rfc3339Time)`、`TomlLocalDate(Rfc3339Time)`、`TomlLocalTime(Rfc3339Time)`、`TomlArray(List<TomlValue>)`、`TomlTable(Map<Text, TomlValue>)`。
- **`TomlError` および `TomlErrorKind`:** `TomlError` は `kind(&self) -> &TomlErrorKind`、`position(&self) -> (Int, Int)`（1 始まりの行と UTF-8 バイト列）、および `message(&self) -> &Text` を公開し、`Display`、`Debug`、`PartialEq`、および `Eq` を実装します。`TomlErrorKind` には 16 のバリアント（`UnexpectedEof`、`UnexpectedChar`、`InvalidEscape`、`InvalidNumber`、`InvalidUnicode`、`InvalidDateTime`、`DuplicateKey`、`DepthLimit`、`StringTooLong`、`TableTooLarge`、`ArrayTooLarge`、`TrailingGarbage`、`EmptyKey`、`KeyAfterValue`、`RedefineSuperTable`、`TypeMismatchInArray`）があります。

| 関数 | シグネチャ | 説明 |
| --- | --- | --- |
| `parse` | `fn parse(source: &Text) -> Result<TomlValue, TomlError>` | TOML ドキュメントを `TomlValue.TomlTable` としてパースします。 |
| `parse_table` | `fn parse_table(source: &Text) -> Result<Map<Text, TomlValue>, TomlError>` | ルートテーブルマップへ直接パースします。 |
| `stringify` | `fn stringify(value: &TomlValue) -> Text` | コンパクトなインライン表現。 |
| `stringify_pretty` | `fn stringify_pretty(value: &TomlValue) -> Text` | テーブル配列の要素順序を保持しながら、キーとサブテーブルをソートした複数行テーブルレイアウト。 |
| `to_config_value` | `fn to_config_value(t: &TomlValue) -> ConfigValue` | `ConfigValue` への無損失埋め込み。 |
| `from_config_value` | `fn from_config_value(v: &ConfigValue) -> Result<TomlValue, ConfigError>` | 部分逆変換。`ConfigNull`、`ConfigBytes`、`ConfigDuration`、および `ConfigTagged` を `UnsupportedFeature` で拒否します。 |
| `toml_format` / `TomlFormat` | `fn toml_format() -> TomlFormat` | `ConfigFormat` アダプタ（`format_id = "toml"`、拡張子 `"toml"`、MIME `"application/toml"` および `"text/x-toml"`）。 |
| `register` | `fn register(reg: &FormatRegistry) -> Result<(), Text>` | `TomlFormat` を `reg` に登録します。 |

### `core.configuration.json` — JSON {#core-configuration-json-json}

`core.configuration.json` は `core.encoding.json` を `ConfigFormat` アダプタ（`format_id = "json"`、拡張子 `"json"`、MIME `"application/json"`）としてラップします。`core.configuration.toml` とは異なり、その変換ヘルパーには `json_` プレフィックスが付いています。

| 関数 | シグネチャ | 説明 |
| --- | --- | --- |
| `json_format` / `JsonFormat` | `fn json_format() -> JsonFormat` | JSON `ConfigFormat` アダプタを構築します。 |
| `json_to_config_value` | `fn json_to_config_value(value: &JsonValue) -> ConfigValue` | `JsonInt`、`JsonFloat`、`JsonNull`、配列、およびオブジェクトを保持する無損失埋め込み。 |
| `json_from_config_value` | `fn json_from_config_value(value: &ConfigValue) -> Result<JsonValue, ConfigError>` | 非有限浮動小数点数（`InvalidNumber`）およびバイト列、日時、期間、タグ付き値などの非 JSON バリアント（`UnsupportedFeature`）を拒否します。 |
| `from_json_error` | `fn from_json_error(error: JsonError) -> ConfigError` | 行、列、バイトオフセット、およびメッセージを保持したまま `JsonError` を変換します。 |
| `register_json_format` | `fn register_json_format(registry: &FormatRegistry) -> Result<(), Text>` | `JsonFormat` を `registry` に登録します。 |

## エラー分類体系 {#error-taxonomy}

`ConfigError` は発生元の `format_id`、構造化された `kind`、ソース位置（`line` と `column` は UTF-8 バイト列基準の 1 始まり、`byte_offset` は 0 始まり）、人間が読める `message`、および任意のドキュメント `path` を保持します。

```verum
public type ConfigError is {
    public format_id: FormatId,
    public kind: ConfigErrorKind,
    public line: Int,
    public column: Int,
    public byte_offset: Int,
    public message: Text,
    public path: Maybe<Text>,
};
```

- `config_err(format_id, kind, line, column, byte_offset, message) -> ConfigError` は `path` を `Maybe.None` に設定します。
- `with_path(err: ConfigError, path: Text) -> ConfigError` は他のすべてのフィールドを保持したまま `Maybe.Some(path)` を付与します。
- `category(k: &ConfigErrorKind) -> ConfigErrorCategory` はすべての種別を 5 段階の `ConfigErrorCategory`（`EcClient`、`EcUpstream`、`EcResource`、`EcConversion`、`EcInternal`）へマッピングします。`ConfigError`、`ConfigErrorKind`、および `ConfigErrorCategory` はいずれも `Display`、`Debug`、`PartialEq`、`Eq`、および `Clone` を実装します。
- `core.configuration.error.config_error_kind_name(k: &ConfigErrorKind) -> Text` は正準バリアント名を返します。なお、`config_error_kind_name` は **`core.configuration.error`** に存在し、`core.configuration` ルートからは再エクスポートされ**ません**。

### `FormatId` と正準ヘルパー {#formatid-and-canonical-helpers}

`FormatId` は 1〜32 バイトの ASCII を受け付ける篩付き `Text` です。先頭バイトは小文字 `a`–`z` でなければならず、残りのバイトは `a`–`z`、`0`–`9`、`_`、または `-` である必要があります。基盤の `Text` 担体上で直接 `PartialEq`、`Eq`、`Clone`、`Hash`、および `Debug` を実装します。

`core.configuration.error`（ルートで再エクスポート）は 13 個の正準 `FormatId` ファクトリを定義しています：`format_id_toml`、`format_id_json`、`format_id_yaml`、`format_id_jsonc`、`format_id_json5`、`format_id_ini`、`format_id_properties`、`format_id_hcl`、`format_id_hocon`、`format_id_nestedtext`、`format_id_kdl`、`format_id_cue`、および `format_id_dhall`。組み込みアダプタが同梱されているのは TOML と JSON のみであり、残りの識別子は `FormatRegistry` に登録されるカスタムアダプタ用に予約されています。

### `ConfigErrorKind` バリアント {#configerrorkind-variants}

| グループ | `ConfigErrorCategory` | バリアント |
| --- | --- | --- |
| 構文 | `EcClient` | `UnexpectedEof`、`UnexpectedChar`、`InvalidEscape`、`InvalidNumber`、`InvalidUnicode`、`InvalidDateTime`、`InvalidDuration`、`InvalidIndent`、`InvalidEncoding`、`TrailingGarbage` |
| 構造 | `EcClient` | `EmptyKey`、`DuplicateKey`、`KeyAfterValue`、`RedefineSuperTable`、`TypeMismatchInArray`、`UnclosedBlock` |
| 意味 / スキーマ | `EcClient` | `SchemaViolation`、`RefinementViolation`、`UnknownField`、`ValueOutOfRange`、`InvalidReference`、`CircularReference` |
| リソース制限 | `EcResource` | `DepthLimit`、`StringTooLong`、`TableTooLarge`、`ArrayTooLarge`、`TotalSizeExceeded` |
| 変換 | `EcConversion` | `LossyConversion`、`UnsupportedFeature` |
| I/O | `EcUpstream` | `IoFileNotFound`、`IoPermissionDenied`、`IoOther` |

## TOML ↔ JSON 実践例 {#worked-toml-json-examples}

### 直接アダプタ合成（無損失サブセット） {#direct-adapter-composition-lossless-subset}

```verum
mount core.configuration.error.ConfigError;
mount core.configuration.format.ConfigFormat;
mount core.configuration.json.json_format;
mount core.configuration.toml.toml_format;

fn toml_to_json(source: &Text) -> Result<Text, ConfigError> {
    let value = toml_format().parse(source)?;
    json_format().stringify(&value)
}
```

### 警告付きのケーパビリティ検査済み変換 {#capability-checked-conversion-with-warnings}

TOML ドキュメントにネイティブ日時（JSON には存在しない）が含まれている場合、`LossPolicy.AcceptWithWarnings` はそれを RFC 3339 文字列へ強制変換し、正確なドキュメントパスを報告します。

```verum
mount core.configuration.{
    ConfigError, ConvertedDocument, LossPolicy, convert_text,
};
mount core.configuration.json.json_format;
mount core.configuration.toml.toml_format;

fn export_manifest_json(toml_doc: &Text) -> Result<ConvertedDocument, ConfigError> {
    let src = toml_format();
    let dst = json_format();
    let converted = convert_text(toml_doc, &src, &dst, LossPolicy.AcceptWithWarnings)?;
    for w in converted.warnings.iter() {
        print(f"coerced {w.path}: {w.feature} -> {w.coerced_to}");
    }
    Result.Ok(converted)
}
```

### 設定と環境変数の重ね合わせ {#layering-configuration-and-environment-variables}

`merge_values` / `merge_tables` を使用すると、入力を変更せずにデフォルト値、ファイル設定、および環境変数の上書きを重ね合わせることができます（`core.configuration` には組み込みの型付きスキーマバインダーやテンプレート補間器は含まれていません）：

```verum
mount core.base.env.vars;
mount core.configuration.{ConfigValue, merge_tables, string_v};

fn overlay_env_prefix(base: &Map<Text, ConfigValue>, prefix: &Text) -> Map<Text, ConfigValue> {
    let mut env_layer: Map<Text, ConfigValue> = Map.new();
    for (key, value) in vars() {
        if key.starts_with(prefix) {
            let trimmed = key.substring(prefix.len(), key.len()).to_lowercase();
            env_layer.insert(trimmed, string_v(value));
        }
    }
    merge_tables(base, &env_layer)
}
```

## ステータス {#status}

| ファイル | ステータス | 備考 |
| --- | --- | --- |
| `error.vr` | **partial** | [core-tests/configuration/error](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/error) — `FormatId`、`ConfigErrorKind`、`ConfigErrorCategory`、`category`、`config_err`、および `with_path`。 |
| `value.vr` | **partial** | [core-tests/configuration/value](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/value) および [core-tests/configuration/merge](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/merge) — `ConfigValue` の述語、アクセサ、再帰的な `Clone`/`Debug`/`Eq`、および `merge_values`/`merge_tables`。 |
| `format.vr` | **partial** | [core-tests/configuration/format](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/format) および [core-tests/configuration/registry](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/registry) — プロトコルオプションおよびケーパビリティをインタプリタ下でカバー。`Shared<dyn ConfigFormat>` のクリーンアップは別途追跡中。 |
| `convert.vr` | **partial** | [core-tests/configuration/convert](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/convert) — `LossPolicy` 検証、強制変換、およびネストされたパス診断。 |
| `toml.vr` | **partial** | [core-tests/configuration/toml](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/toml) — TOML 1.0 パーサ、整形ライタ、テーブルパス、およびマニフェストフィクスチャ。 |
| `json.vr` | **partial** | [core-tests/configuration/json](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/json) — JSON アダプタのラウンドトリップおよびエラー変換。 |

## 関連項目 {#see-also}

- [`core.encoding`](/ja/docs/stdlib/encoding) — 下位の JSON および Base64 コーデック。
- [`core.time`](/ja/docs/stdlib/time) — `ConfigValue` に埋め込まれる `Rfc3339Time` および `Duration` 担体。
- [`core.cog`](/ja/docs/stdlib/cog) — `core.configuration.toml` でパースされるパッケージマニフェスト。
- [`core.base`](/ja/docs/stdlib/base) — プロセス環境変数オーバーレイ用の `core.base.env.vars()`。
