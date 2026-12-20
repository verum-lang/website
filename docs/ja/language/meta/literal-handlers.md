---
sidebar_position: 8
title: リテラルハンドラ
description: "コンパイル時のタグ付きリテラル（`sql#\"...\"`、`rx#\"...\"`、`json#\"...\"`、`sh#\"...\"`）、タグ付き補間（`${expr}`）、`@tagged_literal`、および `@interpolation_handler`。"
locale: "ja"
canonicalId: "language/meta/literal-handlers"
canonicalSha256: "533381eef2b053bf"
slug: "/ja/docs/language/meta/literal-handlers"
---

# リテラルハンドラ {#literal-handlers}

Verum は、SQL クエリ、正規表現、日付、URI、JSON ドキュメント、シェルコマンドなどを未検証の `Text` 文字列のままにせず、ドメイン固有のリテラルをコンパイル時に検証します。

文法（`grammar/verum.ebnf`）は以下をサポートしています：

- **タグ付きリテラル** — `tag#"content"`（エスケープ付きの通常文字列）および
  `tag#"""content"""`（複数行の生文字列）。
- **タグ付き補間リテラル** — `tag#"prefix ${expr} suffix"` および
  `tag#"""... ${expr} ..."""`。コンパイル時のドメイン解析と安全な `${expr}` 補間を組み合わせます。
- **フォーマット文字列と安全な補間ハンドラ** — 組み込みの `f"..."` / `fmt"..."`、および
  `@interpolation_handler("name")` で宣言されたカスタムハンドラ。

## リテラルハンドラを使う理由 {#why-literal-handlers}

```verum
// タグ付きリテラルなし — 単なる Text であり、エラーは実行時まで検出されない:
let raw_sql: Text = "SELECT * FROM users WHERE id = ?";
let raw_re: Text = """^[a-z]+@[a-z]+\.[a-z]+$""";

// タグ付きリテラルあり — コンパイル時に構文解析および検証される:
let q = sql#"SELECT * FROM users WHERE id = ${user_id}";
let re = rx#"^[a-z]+@[a-z]+\.[a-z]+$";
let created = d#"2025-01-15T10:30:00Z";
```

タグ付きリテラル内の構文エラーは、そのリテラルのソーススパンとともにコンパイル時に報告されます。

## タグ付きリテラル {#tagged-literals}

構文（`grammar/verum.ebnf`）：

```ebnf
tagged_literal              = format_tag , '#' , tagged_content ;
tagged_content              = plain_string | raw_multiline ;
tagged_interpolated         = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolated_content = raw_multiline_interpolated | plain_string_interpolated ;
tagged_interpolation = '${' , expression , '}' ;
```

### 複数行形式 {#multi-line-form}

三重引用符 `"""..."""` は複数行の生文字列（バックスラッシュエスケープは処理されず、リテラルの三重引用符を書くには `""""` と記述します）でありながら、タグ付き補間リテラル内では `${expr}` 補間を引き続き許可します：

```verum
let payload = json#"""
{
    "user": "${user_name}",
    "active": true
}
""";

let query = sql#"""
    SELECT id, name
    FROM users
    WHERE id = ${user_id}
      AND active = true
""";
```

### コンパイラに同梱されている組み込みタグ付きリテラル {#built-in-tagged-literals-shipped-with-the-compiler}

コンパイラは、以下の組み込みタグ付きリテラルパーサを `LiteralRegistry`（`crates/verum_compiler/src/literal_registry.rs`）に事前登録しています：

| タグ | 解析後の表現 | 説明 |
|------|--------------|------|
| `d#`, `date#`, `datetime#` | `DateTime` (Unix タイムスタンプ) | ISO 8601 日付 / 日時（例：`d#"2025-01-15T10:30:00Z"`） |
| `duration#`, `dur#` | `Duration` (ナノ秒) | 期間リテラル（例：`dur#"500ms"`、`duration#"2h30m"`） |
| `rx#`, `regex#` | `Regex` | コンパイル時に検証された正規表現 |
| `interval#` | `Interval` | 閉境界・開境界を持つ数値区間（例：`interval#"[0, 100)"`） |
| `mat#`, `matrix#` | `Matrix` | 行優先順の浮動小数点行列（例：`mat#"[[1, 2], [3, 4]]"`） |
| `url#`, `uri#` | `Uri` | RFC 3986 に準拠して検証された URI / URL |
| `email#` | `Email` | 検証済みのメールアドレス |
| `uuid#`, `guid#` | `Uuid` | 検証および正規化された UUID |
| `json#` | `Json` | コンパイル時に検証された JSON 値 |
| `xml#` | `Xml` | コンパイル時に検証された XML ドキュメント |
| `yaml#`, `yml#` | `Yaml` | コンパイル時に検証された YAML ドキュメント |
| `sql#`, `sql.postgres#`, `pg#`, `psql#`, `sql.sqlite#`, `sqlite#`, `sql.mysql#`, `mysql#` | `Sql` | 方言タグ、`${expr}` パラメータスロット、および 64 ビットステートメントフィンガープリントを備えた、コンパイル時検証済み SQL |
| `sh#` | `ShellCmd` | `core.shell.exec.sh()` へローワリングされるシェルコマンドテンプレート。`${expr}` は `core.shell.escape.Escaper.posix` により自動エスケープされます（`unsafe` 内の `$unsafe{...}` はエスケープをバイパスします） |

さらに、形式検証の契約アノテーション向けに `contract#"..."` が文法上で認識されます。

### カスタム `@tagged_literal` ハンドラの登録 {#registering-a-custom-taggedliteral-handler}

カスタムタグ付きリテラルハンドラは、パス 1（`MetaRegistryPhase`）において `meta fn` に `@tagged_literal("tag")` を付与することで登録されます。レジストリフェーズでは、ハンドラが次の条件を満たすことを検証します：

1. `meta fn` として宣言されていること。
2. **引数をちょうど 1 つ**（リテラルテキスト）受け取ること。
3. 明示的な戻り値型を宣言していること。

```verum
mount core.meta.contexts.CompileDiag;
mount core.meta.span.MetaSpan;

@tagged_literal("semver")
public meta fn parse_semver(content: Text) -> SemVer
    using [CompileDiag]
{
    match SemVer.parse(&content) {
        Result.Ok(v) => v,
        Result.Err(err) => {
            CompileDiag.emit_error(
                f"invalid semver literal: {err}",
                MetaSpan.call_site(),
            );
            SemVer.zero()
        }
    }
}
```

:::note{title="カスタム `@tagged_literal` ハンドラの現在のディスパッチ"}

上記の組み込みタグは `LiteralRegistry` 内で完全なコンパイル時パーサを実行します。ユーザー定義の `@tagged_literal("tag")` ハンドラはパス 1 の間に `LiteralRegistry` へ検証・登録されますが、任意のユーザー Verum ハンドラ関数のコンパイル時呼び出しは、現在ユーザー本体のインライン実行ではなく `ParsedLiteral::Custom` を生成します。

:::

## 補間ハンドラ {#interpolation-handlers}

組み込みの文字列補間では `f"Hello {name}"`（または `fmt"..."`）を使用し、各 `{expr}` をオプションの書式指定子（`{val:.2}`）とともに `Display` 経由でフォーマットします。

ドメイン固有の安全な補間（パラメータ化クエリや自動エスケープされるマークアップなど）のために、パス 1（`MetaRegistryPhase`）は 2 引数の `meta fn` に対する `@interpolation_handler("name")` をサポートしています：

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{AstAccess, CompileDiag, MetaExpr};

@interpolation_handler("sql")
@safe
public meta fn sql_interpolate(template: &Text, args: &[MetaExpr]) -> TokenStream
    using [AstAccess, CompileDiag]
{
    quote {
        SqlQuery.with_params(${lift(template.clone())}, List.from_slice($args))
    }
}
```

通常のコードにおける SQL やシェルテンプレートには、コンパイル時の構文解析、パラメータ化、および POSIX エスケープをコンパイラ内で直接実行する組み込みのタグ付き補間形式 `sql#"SELECT * FROM users WHERE id = ${id}"` および `sh#"ls -la ${dir}"` の使用を推奨します。

## リンタの安全性アノテーション（`@safe` / `@unsafe`） {#linter-safety-annotations-safe-unsafe}

メタリンタ（`crates/verum_compiler/src/meta/linter/`）は、補間ハンドラを含む `meta fn` ハンドラを解析し、インジェクションや安全性のリスク（SQL インジェクション、コマンドインジェクション、パストラバーサル、外部入力の未エスケープ文字列連結やフォーマットなど）を検査します：

- `@safe` は、ハンドラがメタリンタのすべての安全性チェックを通過することを表明します。安全でないパターンが見つかった場合、リンタはハードエラーを出力します。
- `@unsafe` は、意図的に未エスケープ入力を出力するハンドラであることを示します。呼び出し箇所では警告が出力されます。
- アノテーションのないハンドラで安全でないパターンが検出された場合は、警告が出力され、自動的に `@unsafe` としてマークされます。

## 複合リテラルとコンテキスト適応リテラル {#composite-and-context-adaptive-literals}

文法（`grammar/verum.ebnf` §1.5.4）は、複合リテラル（`ident#"..."`、`ident#(...)`、`ident#[...]`、`ident#{...}`）および裸のコンテキスト適応リテラル（`#RRGGBB` / `#RRGGBBAA` の 16 進カラーリテラル、`@ident`、`$ident`）の構文生成規則も定義しています。`@suffixed_literal` や `@context_adaptive_literal` のようなカスタム登録属性はコンパイラの属性レジストリには含まれていません。ドメイン単位には上記の組み込みタグ付きリテラルまたは通常の型付きコンストラクタ（`Duration.from_millis(500)`、`Money.from_cents(...)`）を使用してください。

## 関連項目 {#see-also}

- **[タグ付きリテラル（言語ページ）](/ja/docs/language/tagged-literals)** — Verum のリテラル構文のユーザー向けガイド。
- **[マクロの種類](./macro-kinds)** — 4種類のマクロ形式におけるリテラルハンドラの位置づけ。
- **[トークンストリーム API](./token-api)** — `TokenStream`、`Literal`、`MetaSpan`、および `CompileDiag`。
- **[コンパイルモデル](./compilation-model)** — パス 1 での登録とサンドボックス規則。
- **[診断](./error-codes)** — メタエラーコードとリンタの助言。
