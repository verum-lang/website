---
sidebar_position: 8
title: リテラルハンドラ
description: "タグ付きリテラル（sql#\"...\"）、サフィックス付きリテラル（42_px）、補間ハンドラ、および独自ハンドラの登録方法。"
locale: "ja"
canonicalId: "language/meta/literal-handlers"
canonicalSha256: "341511ea5ef1738e"
slug: "/ja/docs/language/meta/literal-handlers"
---

# リテラルハンドラ {#literal-handlers}

リテラルハンドラは、リテラルの生テキストを受け取って `TokenStream` を返すメタ関数（`meta fn`）です。Verum のリテラルシステムは、すべてこのプリミティブの上に構築されています。「特別な」リテラル形式のハードコードされた一覧は存在しません。`sql#"..."`、`json#"..."`、`rx#"..."`、`42_px`、`3.14_ft` などのすべてはユーザーによる拡張が可能であり、コンパイラがディスパッチする通常のメタ関数として実装されています。

このページは、**タグ付きリテラル（tagged literals）**、**サフィックス付きリテラル（suffixed literals）**、および**補間ハンドラ（interpolation handlers）**という 3 つのリテラルハンドラカテゴリの完全なリファレンスです。4 番目の形式であるコンテキスト適応型リテラルは、最初の 3 つの合成であり、末尾で説明します。

## リテラルハンドラを使う理由 {#why-literal-handlers}

動機は、プログラムのソースコード内のドメイン固有データが、不透明な文字列として扱われると不自然に見えることです。

```verum
// ハンドラなし — すべてが Text であり、エラーはすべて実行時に発生します：
let q: Text = "SELECT * FROM users WHERE id = ?";
let re: Text = r"^[a-z]+@[a-z]+\.[a-z]+$";
let width: Int = 120;   // ピクセル、パーセント、列数のどれでしょうか？

// ハンドラあり — コンパイル時に型付けされ、コンパイル時に検証されます：
let q = sql#"SELECT * FROM users WHERE id = :id";   // SqlQuery<[id: Int]>
let re = rx#"^[a-z]+@[a-z]+\.[a-z]+$";             // CompiledRegex
let width = 120_px;                                 // Pixels
```

リテラルテキストはコンパイル時に構文解析され、正確に型付けされます。構文エラーがあれば、リテラル内部を指し示すコンパイルエラーとして表面化します。実行時には、文字列ではなく構文解析済みの表現が保持されます。

## タグ付きリテラル {#tagged-literals}

形式：`tag#"content"`（1 行）または `tag#"""content"""`（複数行）。タグは登録済みハンドラを指す識別子であり、content は区切り文字の間のテキストです。

### ハンドラの登録 {#registering-a-handler}

```verum
@tagged_literal("sql")
pub meta fn sql_literal(content: Text, span: Span) -> TokenStream
    using [AstAccess, CompileDiag]
{
    let parsed = match SqlParser.parse(&content) {
        Result.Ok(ast) => ast,
        Result.Err(e) => {
            CompileDiag.emit_error(&f"sql: {e.message}", e.span_within(span));
            return TokenStream.empty();
        }
    };

    let param_names = parsed.bind_params.iter().map(|p| p.name).collect();
    let param_types = parsed.infer_param_types();

    quote {
        SqlQuery<[${lift(param_types)}]>.from_parsed(
            ${lift(parsed.to_canonical())},
            ${lift(param_names)}
        )
    }
}
```

### 使用例 {#usage}

```verum
let q = sql#"SELECT id, name FROM users WHERE id = :id AND active = :active";
// q の型は SqlQuery<[id: Int, active: Bool]> になります
// コンパイル時エラー：
//   - 不正な SQL 構文
//   - スキーマに存在しない列またはテーブル（Schema コンテキストが利用可能な場合）
//   - 対応する Verum バインディングが存在しないバインドパラメータ
```

### 複数行形式 {#multi-line-form}

```verum
let html = html#"""
    <div class="card">
      <h2>{title}</h2>
      <p>{body}</p>
    </div>
"""
```

ハンドラは、最小の共通インデントまで先頭のインデントが取り除かれた生のコンテンツを受け取ります。これは多くの整形出力（pretty-printing）の期待と一致します。

### コンパイラ同梱の標準タグ付きリテラル {#standard-tagged-literals-shipped-with-the-compiler}

| タグ      | 解析結果の型                      | ハンドラの定義元      |
|-----------|-----------------------------------|-----------------------|
| `sql#`    | `SqlQuery<Params>`                | `core.tagged.sql`     |
| `rx#`     | `CompiledRegex`                   | `core.tagged.regex`   |
| `json#`   | `JsonValue`（検証済み）           | `core.tagged.json`    |
| `uri#`    | `Uri`（RFC 3986 検証済み）        | `core.tagged.uri`     |
| `time#`   | `Instant` / `Duration`（RFC 3339）| `core.tagged.time`    |
| `html#`   | `HtmlFragment`                    | `core.tagged.html`    |
| `css#`    | `CssRule`                         | `core.tagged.css`     |
| `shell#`  | `ShellCommand`（エスケープ付き）  | `core.tagged.shell`   |
| `path#`   | `Path`（検証済み、`..` なし）     | `core.tagged.path`    |
| `email#`  | `EmailAddress`（RFC 5322-lite）   | `core.tagged.email`   |
| `uuid#`   | `Uuid`                            | `core.tagged.uuid`    |
| `ipv4#`   | `Ipv4Addr`                        | `core.tagged.net`     |
| `ipv6#`   | `Ipv6Addr`                        | `core.tagged.net`     |
| `cidr#`   | `CidrBlock`                       | `core.tagged.net`     |
| `hex#`    | `Bytes`（16 進デコード済み）      | `core.tagged.bytes`   |
| `base64#` | `Bytes`（Base64 デコード済み）    | `core.tagged.bytes`   |

それぞれの完全なハンドラソースは `core.tagged.*` に同梱されています。プロジェクトでは、より高い優先度のスコープで同じタグを持つハンドラを定義することで、タグ付きハンドラを置き換えることができます。下記の **優先順位の解決** を参照してください。

### コンテキスト要件 {#context-requirements}

タグ付きハンドラは追加のコンテキストを必要とする場合があります。

- 純粋なテキスト検証（`rx#`、`email#`、`uuid#`）には `AstAccess` + `CompileDiag` のみが必要です。
- スキーマ認識ハンドラ（型付きスキーマに対する `sql#`、JSON スキーマに対する `json#`）には `Schema` が必要です。
- 外部リソースを読み取るハンドラ（たとえばディスクからスキーマを取得する `import#"..."` ハンドラ）には `BuildAssets` が必要です。

ハンドラの `using [...]` 句は、他のメタ関数と同じ方法でこれらを宣言します。

## サフィックス付きリテラル {#suffixed-literals}

形式：`value_suffix` — 数値リテラルの直後にアンダースコアと識別子が続きます。サフィックスは登録済みハンドラを指します。

### ハンドラの登録 {#registering-a-handler-1}

```verum
@suffixed_literal("px")
pub meta fn pixels(value: Literal, span: Span) -> TokenStream
    using [CompileDiag]
{
    match value {
        Literal.Int(n, _) => quote { Pixels(${lift(n)}) },
        Literal.Float(n, _) => {
            CompileDiag.emit_error(
                "pixels must be integral — use `.round() as Int` if necessary",
                span
            );
            TokenStream.empty()
        }
        _ => {
            CompileDiag.emit_error("px suffix requires a numeric literal", span);
            TokenStream.empty()
        }
    }
}
```

### 使用例 {#usage-1}

```verum
let width: Pixels = 120_px;       // → Pixels(120)
let height: Pixels = 1080_px;     // → Pixels(1080)
let scale: Pixels = 1.5_px;       // コンパイルエラー — 整数ではありません
```

### 標準サフィックス付きリテラル {#standard-suffixed-literals}

単位リテラルは `core.units` に同梱されています。

| サフィックス群     | 例                                                  | 型                         |
|--------------------|-----------------------------------------------------|----------------------------|
| 長さ               | `120_px`, `2_cm`, `100_mm`, `10_m`, `2.4_km`        | `Length<UnitKind>`         |
| 時間               | `500_ms`, `30_s`, `5_min`, `2_h`, `7_days`          | `Duration<UnitKind>`       |
| データサイズ       | `1024_B`, `128_KiB`, `2_MiB`, `4_GiB`               | `DataSize<UnitKind>`       |
| メモリ周波数       | `100_Hz`, `2_kHz`, `5_MHz`, `3_GHz`                 | `Frequency<UnitKind>`      |
| 角度               | `90_deg`, `3.14_rad`, `100_gon`                     | `Angle<UnitKind>`          |
| 割合 / 比率        | `50_pct`, `0.5_ratio`                               | `Percent` / `Ratio`        |
| 通貨               | `100_usd`, `99.99_eur`, `150_gbp`                   | `Money<Currency>`          |

単位演算は型検査されます。`2_km + 500_m` は有効ですが、`2_km + 500_ms` は型エラーになります。完全な単位プロトコルは標準ライブラリの `core.units` セクションにあります。

### 篩型対応サフィックスハンドラ {#refinement-aware-suffix-handlers}

サフィックスハンドラは篩型を出力することができます。

```verum
@suffixed_literal("port")
pub meta fn port_literal(v: Literal, span: Span) -> TokenStream
    using [CompileDiag]
{
    match v {
        Literal.Int(n, _) if n >= 1 && n <= 65535 => {
            quote { Port<{1..=65535}>.unchecked(${lift(n)}) }
        }
        Literal.Int(n, _) => {
            CompileDiag.emit_error(
                &f"port number {n} out of range [1, 65535]",
                span
            );
            TokenStream.empty()
        }
        _ => {
            CompileDiag.emit_error("port suffix requires an integer", span);
            TokenStream.empty()
        }
    }
}

// 使用例：
let p = 8080_port;        // Port { 1 <= self && self <= 65535 }
let bad = 70000_port;     // コンパイルエラー：範囲外
```

## 補間ハンドラ {#interpolation-handlers}

`f"..."` プレフィックスまたは補間ハンドラプレフィックスで記述されるフォーマットリテラルは、デフォルトのフォーマッタではなくハンドラによって解析できます。これにより、`log.info(level"message {x}")` や `assert(invariant"x > 0 && x < n")` にドメイン固有のセマンティクスを持たせることができます。

### ハンドラの登録 {#registering-a-handler-2}

```verum
@interpolation_handler("sql")
pub meta fn sql_interpolation(parts: List<InterpPart>, span: Span)
    -> TokenStream
    using [AstAccess, CompileDiag]
{
    let mut sql_text = Text.new();
    let mut bind_exprs = List.new();

    for part in parts.iter() {
        match part {
            InterpPart.Literal(s) => sql_text.push_str(&s),
            InterpPart.Interpolated(expr) => {
                sql_text.push_str(&f" ?{bind_exprs.len()+1} ");
                bind_exprs.push(expr.clone());
            }
        }
    }

    let parsed = SqlParser.parse(&sql_text)?;
    quote {
        Database.execute_prepared(
            ${lift(parsed.to_canonical())},
            &[$[for e in bind_exprs { ${e}, }]]
        )
    }
}
```

### 使用例 {#usage-2}

```verum
let id = 42;
let user = sql"SELECT * FROM users WHERE id = {id} AND active = true";
// id を最初のパラメータとしてバインドしたプリペアドステートメントにコンパイルされます。
// 構造上、SQL インジェクションは不可能です。
```

### `InterpPart` {#interppart}

ハンドラはパーツのリストを受け取ります。

```verum
type InterpPart is
    | Literal(Text)           // 波括弧の間のプレーンテキストの並び
    | Interpolated(ExprAst);  // 1 つの {expr} グループの内容
```

デフォルトの `f"..."` ハンドラは `Display` プロトコルを介してパーツを連結します。カスタムハンドラは、それらのパーツを自由に処理できます。

### 主な補間ハンドラ {#common-interpolation-handlers}

| プレフィックス | 目的                                                | ハンドラの定義元         |
|----------------|-----------------------------------------------------|--------------------------|
| `f"..."`       | デフォルトフォーマッタ — パーツごとに `Display`     | `core.fmt`               |
| `sql"..."`     | プリペアド SQL — 補間値はバインドパラメータになる   | `core.tagged.sql`       |
| `html"..."`    | HTML — 補間値は HTML エスケープされる               | `core.tagged.html`       |
| `shell"..."`   | シェルコマンド — 補間値はシェルエスケープされる     | `core.tagged.shell`      |
| `log"..."`     | 抽出されたフィールドを含む構造化ログレコード        | `core.tagged.log`        |
| `path"..."`    | パス — 補間値はパスエスケープされる                 | `core.tagged.path`       |

セキュリティ上重要なハンドラ（`sql`、`html`、`shell`、`path`）は、コンパイル時に自動的にエスケープを行います。これらこそが補間ハンドラが存在する主な理由であり、構造上インジェクション脆弱性のクラス全体を未然に防ぎます。

## コンテキスト適応型リテラル {#context-adaptive-literals}

タグ付きリテラルおよび補間リテラルと、スキーマ／コンテキスト認識の合成です。たとえば、`color#"red"` は `@ColorTheme(Dark)` コンテキストと `@ColorTheme(Light)` コンテキストで異なる解決を行い、テーマに適した色合いを選択します。

```verum
@context_adaptive_literal("color")
pub meta fn color(content: Text, span: Span)
    -> TokenStream
    using [ProjectInfo, AstAccess, CompileDiag]
{
    // ProjectInfo では機能フラグは真偽値（BOOLEAN）です — `is_feature_enabled`、
    // `enabled_features`、`default_features`。キー・バリューのルックアップはないため、
    // テーマはフラグとして扱い、未指定時はエラーを報告するのではなくデフォルトとします。
    let dark = ProjectInfo.is_feature_enabled("dark_theme");
    let table = if dark { dark_palette() } else { light_palette() };

    match table.get(&content) {
        Maybe.Some(rgb) => quote { Color.new(${lift(rgb)}) },
        Maybe.None => {
            CompileDiag.emit_error(&f"no colour named `{content}` in theme", span);
            TokenStream.empty()
        }
    }
}
```

## 優先順位の解決 {#priority-resolution}

依存関係グラフ内の複数の cog が、同じタグまたはサフィックスに対してハンドラを定義している場合があります。コンパイラは決定的な優先順位で解決します。

1. **現在の cog のハンドラ**はインポートされたハンドラに優先します。
2. インポート間では、**明示的インポート**（`mount core.tagged.sql;`）が推移的な再エクスポートに優先します。
3. 同点の場合は cog 名のアルファベット順で解決され、競合は両方の候補名を明記したリンター警告として記録されます。

プロジェクトでは、ハンドラを `core.tagged.*` 配下で再エクスポートするか、`verum.toml` の `[meta.tagged_literals]` に記載することで、cog 全体のデフォルトとしてオプトインできます。

## 安全性属性 {#safety-attributes}

ユーザー制御の入力を受け取る補間ハンドラは、その安全性クラスを明記する必要があります。慣例的な属性は次のとおりです。

| 属性                    | 意味                                                        |
|-------------------------|-------------------------------------------------------------|
| `@safe`                 | デフォルト。ハンドラは安全でない入力をエスケープまたは拒否する。 |
| `@unsafe`               | ハンドラが入力をそのまま出力する可能性がある。使用時に警告が出る。 |

安全性属性のないハンドラは、それ自体が純粋な文字列レベルのエスケープである場合は慣例的に `@safe` として扱われ、補間値をそのまま出力する場合は `@unsafe` として扱われます。セキュリティ重視のプロジェクトでは、`verum.toml` の `[lint]` で安全性未指定の警告をエラーに格上げできます。

## リテラルのデバッグ {#debugging-literals}

:::note{title="未実装"}

`--show-expansions` は現在 `verum build` や `verum check` が受け付けるフラグではありません — どちらも `error: unexpected argument '--show-expansions' found` を返します。以下のセクションは意図されているツールについて説明しています。

:::

`verum build`（または `verum check`）に `--show-expansions` を渡すと、ビルド内のすべてのタグ付きリテラルおよび補間リテラルの展開後の形式が出力され、ハンドラが生成した内容を正確に確認できます。

## 関連項目 {#see-also}

- **[タグ付きリテラル（言語ページ）](/ja/docs/language/tagged-literals)** — 標準セットのユーザー向けドキュメント。
- **[マクロの種類](./macro-kinds)** — 4 つのマクロ形式の中でのリテラルハンドラの位置づけ。
- **[トークンストリーム API](./token-api)** — `InterpPart`、`Literal`、`Span`。
- **[コンパイルモデル](./compilation-model)** — リテラル展開が実行されるタイミング。
- **[診断](./error-codes)** — リテラルハンドラの診断情報の構造。
