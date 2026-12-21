---
sidebar_position: 11
title: configuration
description: "フォーマット非依存の設定サブシステム — ConfigValue モデル、FormatRegistry、TOML/JSON アダプタ、ケーパビリティ検査付き相互変換、および ConfigError 体系。"
status: regression-only
locale: "ja"
canonicalId: "stdlib/configuration"
canonicalSha256: "3fe6590c9ca0398f"
slug: "/ja/docs/stdlib/configuration"
---

# `core.configuration` — 汎用設定サブシステム {#core-configuration-universal-configuration-subsystem}

共通の `ConfigValue` 表現を介して、登録済みフォーマット間で設定ドキュメントの解析・シリアライズ・変換を行う統一 API です。

## アーキテクチャ概要 {#architecture-summary}

```text
┌───────────────────────────────────────────────────────────────────┐
│ Layer 3 — entry points: load_text, dump_text, convert, registry   │
├───────────────────────────────────────────────────────────────────┤
│ Layer 2 — format protocol + registry, conversion, error taxonomy  │
├───────────────────────────────────────────────────────────────────┤
│ Layer 1 — built-in format adapters (TOML and JSON)                │
├───────────────────────────────────────────────────────────────────┤
│ Layer 0 — value (ConfigValue ADT — universal hub)                 │
└───────────────────────────────────────────────────────────────────┘
```

各設定フォーマットは `ConfigFormat` を実装し、テキストから `ConfigValue` への解析と `ConfigValue` からテキストへのシリアライズを提供します。任意の 2 フォーマット間の変換は `ConfigValue` を経由して合成され、変換先フォーマットが宣言する `FormatCapabilities` に照らして検証されます。

## 構成 {#layout}

| ファイル | 内容 |
|---|---|
| `mod.vr` | 再エクスポート、`builtin_registry`、`load_text`、`load_text_for_path`、`dump_text`、`convert` |
| `value.vr` | `ConfigValue` ADT、述語（`is_*`）、アクセサ（`as_*`）、`type_name`、構築ヘルパー |
| `format.vr` | `ConfigFormat`、`ConfigFormatOptions`、`FormatCapabilities`、`FormatRegistry` |
| `convert.vr` | `LossPolicy`、`ConversionWarning`、`ConvertedDocument`、`convert_value_to_text`、`convert_text`、`validate_conversion` |
| `error.vr` | `FormatId`、`ConfigError`、`ConfigErrorKind`、`ConfigErrorCategory`、`config_err`、`with_path`、`category` |
| `toml.vr` | TOML 1.0 パーサ（`parse`、`parse_table`）、ライタ（`stringify`、`stringify_pretty`）、`TomlFormat` アダプタ |
| `json.vr` | `core.encoding.json` 上に構築された JSON アダプタ（`JsonFormat`、`to_config_value`、`from_config_value`、`from_json_error`） |

## `ConfigValue` — 圏論的ハブ {#configvalue-the-categorical-hub}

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

`core.configuration.value` は型述語（`is_null`、`is_bool`、`is_int`、`is_float`、`is_number`、`is_string`、`is_bytes`、`is_datetime`、`is_duration`、`is_array`、`is_table`、`is_tagged`）、`Maybe` を返すアクセサ（`as_bool`、`as_int`、`as_float`、`as_string`、`as_bytes`、`as_array`、`as_table`）、`type_name`、および構築ショートカット（`null`、`bool_v`、`int_v`、`float_v`、`string_v`、`array_v`、`table_v`、`empty_table`、`empty_array`）も提供します。

`FormatRegistry` は登録された各アダプタを `Shared<dyn ConfigFormat>` として保持します。`get_format` は登録済み識別子を検索し、同一アダプタへのハンドルを返します。パス・拡張子・MIME 種別の検出（`detect_by_path`、`detect_by_extension`、`detect_by_mime`）は大文字・小文字を区別せずに比較し、レジストリの読み取りロック解放後にアダプタを呼び出します。識別子・拡張子・MIME 種別が見つからない場合は `Maybe.None` を返します。同一識別子を重複登録すると `Result.Err` を返します。

現在インタプリタでは、ルックアップとアダプタ呼び出しが成功した後に、登録済み `dyn ConfigFormat` の最後の共有所有者が破棄されるタイミングでエラーが報告されます。

アダプタはソーステキストを `ConfigValue` に解析し、対応する値をテキストへシリアライズします。呼び出し側は、あるアダプタが生成した値を別のアダプタへそのまま渡せます。

## フォーマットプロトコルとオプション {#format-protocol-and-options}

`ConfigFormat` は `Send + Sync` を拡張し、`format_id()`、`display_name()`、`extensions()`、`mime_types()` でアダプタを識別します。`parse` と `stringify` はテキストと `ConfigValue` を相互変換します。対応する `parse_with_options` と `stringify_with_options` は `&ConfigFormatOptions` 引数を受け取ります。

`ConfigFormatOptions.payload` は公開の `ConfigValue` です。`empty_options()` は空のテーブルを構築します。このデフォルトのみを受け入れるアダプタは `options.require_empty(format_id)` を呼び出します。空でないテーブルやその他の値を渡すと、そのフォーマット識別子、ソース位置 0、パス `Maybe.None` を持つ `ConfigErrorKind.UnsupportedFeature` を返します。

`capabilities()` は公開フィールドを持つ `FormatCapabilities` を返し、呼び出し側が変換前に検査できます。`default_capabilities()` は `has_null`、`has_heterogeneous_arrays`、`single_root` を `true` に設定します。コメント保持、バイト列、オフセット付きおよびローカル日時、期間、参照、キー順序保持は既定で `false` です。各アダプタはそのコーデックがサポートするケーパビリティを返します。

TOML アダプタ（`toml_format()`）は `has_heterogeneous_arrays` を `true` として報告します。たとえば `parse_table` は `items = [1, true, "two"]` を整数・真偽値・文字列の順で読み取ります。TOML テーブルは `Map` を用いるため `preserves_key_order` は `false` です。TOML ライタはテーブル名とキーをソート順で出力し、テーブル配列を含む配列要素の順序を保持します。

JSON アダプタ（`json_format()`）は整数、浮動小数点数、文字列、真偽値、null、配列、オブジェクトを保持します。ライタは非有限浮動小数点数に `ConfigErrorKind.InvalidNumber` を、バイト列・日時・期間などの値に `ConfigErrorKind.UnsupportedFeature` を返します。不正なドキュメントには JSON パーサの行番号・列番号・バイトオフセットが含まれます。

フォーマット間変換では `convert_value_to_text` と `convert_text` が変換先の宣言ケーパビリティを適用します（また `validate_conversion(value, dst_caps)` は出力を書かずに失われる機能を一覧化します）。`LossPolicy.AcceptWithWarnings` を指定すると、JSON 向けのバイト値はパディング付きの標準 Base64 アルファベット文字列へ変換されます。返される `ConvertedDocument` は `text` と `warnings` を公開し、各 `ConversionWarning` は元の `feature`、変換先の表現 `coerced_to`、ソースドキュメント内の `path` を示します。変換先で直接表現できない場合に `ConfigErrorKind.LossyConversion` エラーを返すには `LossPolicy.Reject` を、警告なしで変換するには `LossPolicy.Accept` を使用します。

## トップレベルエントリポイント {#top-level-entry-points}

`core.configuration` は TOML および JSON アダプタを事前に登録した遅延初期化レジストリ（`builtin_registry()`）と 4 つのユーティリティ関数をエクスポートします。

```text
builtin_registry() -> &'static FormatRegistry
load_text(text: &Text, format_id: &FormatId) -> Result<ConfigValue, ConfigError>
load_text_for_path(text: &Text, filename: &Text) -> Result<ConfigValue, ConfigError>
dump_text(value: &ConfigValue, format_id: &FormatId) -> Result<Text, ConfigError>
convert(text: &Text, src_id: &FormatId, dst_id: &FormatId, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>
```

`ConfigFormat` を実装したカスタムアダプタは、`registry_new()` で作成したプライベートレジストリまたは `builtin_registry()` に `register_format` で追加できます。

## エラー分類 {#error-taxonomy}

`ConfigError` はエラーを報告したフォーマット、構造化された種別、およびメッセージを保持します。呼び出し側は各フィールドを直接参照できます。ソース内の位置を持つエラーでは `line` と `column` が 1 始まりで、`column` は行頭からの UTF-8 バイト数を、`byte_offset` はドキュメント先頭からの 0 始まりバイト数を表します。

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

`config_err` は `path` を `Maybe.None` としてエラーを構築します。`with_path(error, path)` はフォーマット・種別・ソース位置・メッセージを保ったままドキュメントパスを付与したエラーを返します。`config_error_kind_name(&kind)` は正規のバリアント名を返し、`category(&kind)` は各 `ConfigErrorKind` を 5 段階の `ConfigErrorCategory`（`EcClient`、`EcUpstream`、`EcResource`、`EcConversion`、`EcInternal`）へ分類します。

`core.configuration.error` は正規の `FormatId` ヘルパー（`format_id_toml`、`format_id_json`、`format_id_yaml`、`format_id_jsonc`、`format_id_json5`、`format_id_ini`、`format_id_properties`、`format_id_hcl`、`format_id_hocon`、`format_id_nestedtext`、`format_id_kdl`、`format_id_cue`、`format_id_dhall`）を提供します。組み込みアダプタが同梱されるのは TOML と JSON のみで、残りの識別子はカスタムまたは外部アダプタ向けに用意されています。`core.configuration.json.from_json_error` は `JsonError` の座標とメッセージを保ったまま `ConfigError` へ変換します。

`FormatId` は 1〜32 バイトの ASCII を受け付けます。先頭は小文字 `a`–`z`、残りは小文字・数字・`_`・`-` です。明示的な `PartialEq`、`Eq`、`Clone`、`Hash`、`Debug` 実装を持つ篩型 `Text` です。比較とハッシュは読み取り専用借用経由で基底のテキストを参照し、等しい識別子は基底テキストと同じハッシュを持ちます。許可された ASCII 文字集合にはエスケープが必要な文字が含まれないため、`Debug` フォーマットは検証済み識別子をそのまま二重引用符で囲んで出力します。

`kind` は具体的な失敗原因を表します。

| グループ | 種別 |
|---|---|
| 構文 | `UnexpectedEof` `UnexpectedChar` `InvalidEscape` `InvalidNumber` `InvalidUnicode` `InvalidDateTime` `InvalidDuration` `InvalidIndent` `InvalidEncoding` `TrailingGarbage` |
| 構造 | `EmptyKey` `DuplicateKey` `KeyAfterValue` `RedefineSuperTable` `TypeMismatchInArray` `UnclosedBlock` |
| リソース制限 | `DepthLimit` `StringTooLong` `TableTooLarge` `ArrayTooLarge` `TotalSizeExceeded` |
| 意味・スキーマ | `SchemaViolation` `RefinementViolation` `UnknownField` `ValueOutOfRange` `InvalidReference` `CircularReference` |
| 変換 | `LossyConversion` `UnsupportedFeature` |
| I/O | `IoFileNotFound` `IoPermissionDenied` `IoOther` |

## 合成の例 {#composition-example}

この関数は JSON 互換の値を含む TOML ドキュメントを変換します。たとえば `answer = 42` は `{"answer":42}` を生成します。解析またはシリアライズのいずれかが失敗した場合、呼び出し側はそのエラーを受け取ります。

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

プロセス環境のスナップショットを読み取るには `core.base.env.vars()` を使用します。各反復は名前と値からなる `(Text, Text)` のペアを生成します。

```verum
mount core.base.env.{vars};

for (key, value) in vars() {
    // fold into your own overlay however your merge strategy wants it
}
```

`core.configuration` には組み込みの型付きスキーマローダ、再帰的オーバーレイマージ、または環境変数補間機能はありません。アプリケーションコードは `ConfigValue`、`ConfigFormat`、および `core.base.env.vars()` から既定値・解析済みドキュメント・環境オーバーレイを直接組み立てます。
