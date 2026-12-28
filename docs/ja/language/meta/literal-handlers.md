---
sidebar_position: 8
title: リテラルハンドラ
description: "タグ付きリテラル（sql#\"...\"、rx#\"...\"、json#\"...\"、sh#\"...\"）、LiteralRegistry パーサ、タグ付き補間（${expr}）、@tagged_literal、および @interpolation_handler。"
locale: "ja"
canonicalId: "language/meta/literal-handlers"
canonicalSha256: "58b7edf268cdd8ae"
slug: "/ja/docs/language/meta/literal-handlers"
---

# リテラルハンドラ {#literal-handlers}

Verum のリテラルハンドラ・アーキテクチャは、公称ドメイン型と `LiteralRegistry` 内のコンパイル時パーサを通じて、ドメイン固有のリテラル（SQL クエリ、正規表現、日付、URI、JSON ドキュメント、シェルコマンド）を型のない `Text` 文字列から分離します。

文法（`grammar/verum.ebnf`）は以下をサポートしています：

- **タグ付きリテラル** — `tag#"content"`（エスケープ付きの通常文字列）および
  `tag#"""content"""`（複数行の生文字列）。
- **タグ付き補間リテラル** — `tag#"prefix ${expr} suffix"` および
  `tag#"""... ${expr} ..."""`。ドメインタグと `${expr}` 補間を組み合わせます。
- **フォーマット文字列と安全な補間ハンドラ** — 組み込みの `f"..."` / `fmt"..."`、および
  `@interpolation_handler("name")` で宣言されたカスタムハンドラ。

:::warning{title="パイプラインの適用範囲: MacroExpansionPhase とデフォルト CLI"}

`LiteralRegistry::parse_literal` を通じた完全なコンパイル時パースは、`LiteralKind::Tagged` ノードを処理する際に `MacroExpansionPhase`（`verum_compiler::api::compile_with_config`）内で実行されます。

デフォルトの CLI `CompilationPipeline`（`verum check`、`verum run`、`verum build`）は現在 `LiteralRegistry::parse_literal` を呼び出し**ません**。`json#` と `sh#` に対する基本的なパース時構造チェック（`verum_fast_parser`）を実行し、`verum_types` で公称タグ型を割り当て、他のタグの内容を検証することなく `sh#` を POSIX エスケープ（`Escaper.posix`）付きで直接 `core.shell.command.ShellCommand.new(...)` へローワリングします。デフォルト CLI の完全な型テーブルとローワリング挙動については、**[タグ付きリテラル](/ja/docs/language/tagged-literals)** を参照してください。

:::

## クイックスタート {#quick-start}

コンパイラによって直接チェックされる組み込みフォーマットリテラル（`f"..."`）と型付き整数リテラル（`0xFF_u8`）を使用します：

```verum
fn main() {
    let label = "verum";
    let version = 5;
    let formatted = f"{label}-v{version}";
    assert_eq(formatted, "verum-v5");
    assert_eq(0xFF_u8, 255_u8);
    print(f"meta-literals ok: {formatted}");
}
```

## リテラルハンドラを使う理由 {#why-literal-handlers}

```verum
// 単なる Text — ドメイン型なし:
let raw_sql: Text = "SELECT * FROM users WHERE id = ?";
let raw_re: Text = """^[a-z]+@[a-z]+\.[a-z]+$""";

// タグ付きリテラル — LiteralRegistry パーサを備えた公称ドメイン型:
let q = sql#"SELECT * FROM users WHERE id = ${user_id}";
let re = rx#"^[a-z]+@[a-z]+\.[a-z]+$";
let created = d#"2025-01-15T10:30:00Z";
```

`MacroExpansionPhase` が `LiteralRegistry::parse_literal` を呼び出すと、サポートされているタグ付きリテラル内の構文エラーは、そのリテラルのソーススパンとともにコンパイル時に報告されます。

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

三重引用符 `"""..."""` は複数行の生文字列（バックスラッシュエスケープは処理されず、埋め込まれた `"` および `""` はそのままリテラルとなり、`N >= 3` 個の連続した引用符が `N - 3` 個の末尾リテラル引用符を伴ってリテラルを閉じます）でありながら、タグ付き補間リテラル内では `${expr}` 補間を引き続き許可します：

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

### `LiteralRegistry` 内の組み込みタグ付きリテラル {#built-in-tagged-literals-shipped-with-the-compiler}

`LiteralRegistry`（`crates/verum_compiler/src/literal_registry.rs`）は、`MacroExpansionPhase`（`verum_compiler::api::compile_with_config`）向けに以下の組み込みタグ付きリテラルパーサを事前登録しています：

| タグ | `ParsedLiteral` バリアント | 説明 |
|------|-------------------------|-------------|
| `d#`, `date#`, `datetime#` | `DateTime` (Unix タイムスタンプ) | ISO 8601 日付 / 日時（例：`d#"2025-01-15T10:30:00Z"`） |
| `duration#`, `dur#` | `Duration` (ナノ秒) | 期間リテラル（例：`dur#"500ms"`、`duration#"2h30m"`） |
| `rx#`, `regex#` | `Regex` | 正規表現バリデータ |
| `interval#` | `Interval` | 閉境界・開境界を持つ数値区間（例：`interval#"[0, 100)"`） |
| `mat#`, `matrix#` | `Matrix` | 行優先順の浮動小数点行列（例：`mat#"[[1, 2], [3, 4]]"`） |
| `url#`, `uri#` | `Uri` | RFC 3986 URI / URL パーサ |
| `email#` | `Email` | メールアドレスパーサ |
| `uuid#`, `guid#` | `Uuid` | 正規化された UUID パーサ |
| `json#` | `Json` | JSON パーサ（デフォルト CLI ではパース時に構造チェックも行われます） |
| `xml#` | `Xml` | XML ドキュメントパーサ |
| `yaml#`, `yml#` | `Yaml` | YAML ドキュメントパーサ |
| `sql#`, `sql.postgres#`, `pg#`, `psql#`, `sql.sqlite#`, `sqlite#`, `sql.mysql#`, `mysql#` | `Sql` | 方言タグ、`${expr}` パラメータスロット、および 64 ビットステートメントフィンガープリントを備えた SQL パーサ |

さらに 2 つのタグが `LiteralRegistry::register_builtin_handlers()` の外部で処理されます：

- **`sh#`**: （`ParsedLiteral::ShellCmd` アームが存在するにもかかわらず）`LiteralRegistry` のハンドラテーブルには事前登録されていません。VBC コード生成（`verum_vbc`）では `core.shell.command.ShellCommand.new(...)` へ直接ローワリングされ、`${expr}` は `core.shell.escape.Escaper.posix` により自動エスケープされます（`$unsafe{...}` はエスケープをバイパスします）。
- **`contract#"..."`**: 形式検証の契約アノテーション向けに文法上で認識されます。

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

:::note{title="組み込みおよびカスタム @tagged_literal ハンドラの現在のディスパッチ"}

`MacroExpansionPhase`（`verum_compiler::api::compile_with_config`）では、上記の組み込みタグが `LiteralKind::Tagged` ノードに対して `LiteralRegistry` 内のコンパイル時パーサを実行する一方で、ユーザー定義の `@tagged_literal("tag")` ハンドラはパス 1 の間に検証および登録され、現在はユーザー Verum 本体をインライン実行するのではなく `ParsedLiteral::Custom` を生成します。

デフォルトの CLI `CompilationPipeline`（`verum check`、`verum run`、`verum build`）では、`LiteralRegistry::parse_literal` は呼び出されません。タグ付きリテラルは `verum_types` で公称型を受け取り、`json#` と `sh#` に対して基本的なパース時構造チェックが実行され、`sh#` は直接 `ShellCommand.new(...)` にローワリングされます。**[タグ付きリテラル](/ja/docs/language/tagged-literals)** を参照してください。

:::

## 補間ハンドラ {#interpolation-handlers}

組み込みの文字列補間では `f"Hello {name}"`（または `fmt"..."`）を使用し、各 `{expr}` をオプションの書式指定子（`{val:.2}`）とともに `Display` 経由でフォーマットします。

ドメイン固有の安全な補間（パラメータ化クエリや自動エスケープされるマークアップなど）のために、パス 1（`MetaRegistryPhase`）は 2 引数の `meta fn` に対する `@interpolation_handler("name")` をサポートしています：

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{AstAccess, CompileDiag, MetaExpr};

public type SqlQuery is {
    template: Text,
    params:   List<Text>,
};

@interpolation_handler("sql")
@safe
public meta fn sql_interpolate(template: &Text, args: &[MetaExpr]) -> TokenStream
    using [AstAccess, CompileDiag]
{
    quote {
        SqlQuery {
            template: ${lift(template.clone())},
            params: List.from_slice($args),
        }
    }
}
```

デフォルトの CLI パイプライン上の実行可能コードでは、`sh#"ls -la ${dir}"` は Tier 0 と Tier 1 AOT の双方で `${expr}` の自動 POSIX エスケープ付きで `ShellCommand.new(...)` に直接ローワリングされます。`sql#"SELECT * FROM users WHERE id = ${id}"` のパラメータスロット解析は `MacroExpansionPhase` 配下の `LiteralRegistry` で実行されます（`MacroExpansionPhase` 以外で実行時にクエリを実行する場合は、`core.database` 内のパラメータ化クエリ API を使用してください）。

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
