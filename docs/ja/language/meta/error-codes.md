---
sidebar_position: 9
title: メタ診断コード
description: "メタシステムのエラーコード（M0xx–M6xx）、式位置のメタ関数エラー（E0410、E0441–E0446）、属性警告（W0400–W0403）、ステージ警告（W1000–W1002）、およびメタリンタの助言の完全リファレンス。"
locale: "ja"
canonicalId: "language/meta/error-codes"
canonicalSha256: "612e7e3ea94f4c53"
slug: "/ja/docs/language/meta/error-codes"
---

# メタサブシステム診断コード {#meta-subsystem-diagnostics}

メタプログラミングサブシステムは、標準のコンパイラ診断パイプライン（`verum build`、`verum check`、および LSP）を通じて構造化された診断を出力します。

このページでは、以下によって出力されるすべてのコードを解説します：

1. **メタ関数と属性の検証**（`crates/verum_error/src/registry.rs`、`verum_fast_parser::attr_validation`、`verum_types::infer`）— `E0410`、`E0441`–`E0446`、`W0400`–`W0403`、`W0507`、`W1000`–`W1002`。
2. **メタ評価器、サンドボックス、クォート、および健全性**（`crates/verum_compiler/src/meta/error.rs::MetaError`）— `M001`–`M607`。
3. **メタリンタ**（`crates/verum_compiler/src/meta/linter/`）— `meta fn` 本体に対するセキュリティおよび安全性のチェック。

## クイックスタート {#quick-start}

コンパイラレジストリによって正確なアリティが検証される、実装済みの式位置メタ関数（`@file()`、`@stringify(...)`）を呼び出します：

```verum
fn main() {
    let src_file = @file();
    let label = @stringify(meta_ok);
    assert(src_file.len() > 0);
    assert_eq(label, "meta_ok");
    print(f"meta-errors ok: {label} in {src_file}");
}
```

## 式位置のメタ関数エラー（`E0410`、`E0441`–`E0446`） {#expression-position-meta-function-errors-e0410-e0441-e0446}

型推論の前に、単一の権威である `verum_ast::meta_fn::REGISTRY` に対して検証されます：

| コード | 条件 |
|------|-----------|
| `E0410` | 未知のメタ関数：`@name(...)` は登録済みのコンパイラメタ関数、`@builtin_*`、およびスコープ内の `meta` 宣言のいずれにも該当しません。 |
| `E0441` | `@name(...)` はスコープ内の宣言済み `meta` マクロを指していますが、式レベルのマクロ展開はまだローワリングされていません。 |
| `E0442` | `@name(...)` は `Status::Unimplemented` として登録されています（言語により予約されていますが、ローワリングは存在しません）。 |
| `E0443` | メタ関数が誤った数の引数で呼び出されました（`Arity` 違反）。 |
| `E0444` | メタ関数の引数がその `ArgKind`（`TextLiteral`、`Ident`、`Numeric`、`Float`、`Interval`）に違反しているか、値の位置でキュービカル型マーカーが使用されています。 |
| `E0445` | プログラム自身の `@error("...")` 呼び出しによって発生したコンパイル時エラー。 |
| `E0446` | アリティがゼロでないメタ関数が括弧なしで単独で指定されました（値として渡すことはできません。ラムダでラップしてください）。 |
| `E0000` / `W0000` | `meta fn` 内で `compile_error` / `compile_warning` 組み込み関数（`using [CompileDiag]`）を介して発生した診断。式位置では `@error("...")`（`E0445`）または `@warning("...")` を使用します。 |

## 宣言属性・導出・ステージ警告 {#declaration-attribute-derive-and-stage-warnings}

| コード | カテゴリ | 意味 |
|------|----------|---------|
| `W0400` | 属性 | 未知の属性（デフォルトのバリデーションモードでは何もしない警告として受理されます）。 |
| `W0401` | 属性 | 有効な属性がサポートされていない対象に配置されています（注：関数上の `@repr` は無条件のコンパイルエラーです）。 |
| `W0402` | 属性 | 1 つの要素上で競合する属性（例：`@cold` + `@hot`）、または厳格モード（`allow_unknown = false`）で拒否された未知の属性。 |
| `W0403` | 属性 | 1 つの要素上で重複不可の属性が重複しています（例：2 つの `@verify` または 2 つの `@inline` 属性）。 |
| `W0507` | 導出 | `@derive(...)` は構文上受理されましたが、この型に対して要求されたプロトコルの実装を生成しません。 |
| `W1000` | ステージング | `quote` 式におけるステージの不一致。 |
| `W1001` | ステージング | 未使用のメタステージ。 |
| `W1002` | ステージング | ステージダウングレード警告。 |

## メタ評価器のエラーコード（`M0xx`–`M6xx`） {#meta-evaluator-error-codes-m0xx-m6xx}

`MetaError`（`crates/verum_compiler/src/meta/error.rs`）は、コンパイル時評価エラーを 7 つの番号付きファミリーに分類します。一部のコードには、ツール互換性のために同等の標準 `E` コード接尾辞（括弧内に記載）が付与されています。

### `M0xx` — コアメタエラー {#m0xx-core-meta-errors}

| コード | バリアント | 意味 |
|------|---------|---------|
| `M001` | `MetaFunctionNotFound` (`E100`) | スコープ内にメタ関数が見つかりません |
| `M002` | `MetaArityMismatch` | メタ関数への引数の数が誤っています |
| `M003` | `TypeMismatch` (`E101`) | メタ式における型の不一致 |
| `M004` | `MetaEvaluationFailed` | 一般的なコンパイル時評価の失敗 |
| `M005` | `CircularDependency` | メタ関数間の循環呼び出し依存 |
| `M006` | `InvalidMetaStage` | `meta(N)` または `quote(M)` における無効なステージレベル |
| `M007` | `MetaStageMismatch` | ステージ一貫性違反（`current` 対 `target`） |
| `M008` | `MetaFunctionNotPure` | メタ関数にコンパイル時に許可されない副作用があります |

### `M1xx` — メタ組込み関数エラー {#m1xx-meta-builtin-errors}

| コード | バリアント | 意味 |
|------|---------|---------|
| `M101` | `UnknownBuiltin` | 未知のメタ組込み関数名 |
| `M102` | `ArityMismatch` | メタ組込み関数への引数の数が誤っています |
| `M103` | `TypeMismatchBuiltin` (`E101`) | 引数の型が組込み関数のシグネチャと一致しません |
| `M104` | `BuiltinEvalError` | メタ組込み関数の実行に失敗しました |
| `M105` | `BuiltinNotAvailable` | 組込み関数は現在のステージでは利用できません |
| `M106` | `AssertionFailed` | コンパイル時実行中にアサーションが失敗しました |

### `M2xx` — メタコンテキストエラー {#m2xx-meta-context-errors}

| コード | バリアント | 意味 |
|------|---------|---------|
| `M201` | `MissingContext` (`E100/E101`) | 組込み関数が `using [...]` で宣言されていないコンテキストを要求しています |
| `M202` | `UnknownContext` (`E100`) | `using` 句内の未知のコンテキスト名 |
| `M203` | `ContextCapabilityDenied` | アクティブなコンテキストのケイパビリティによって操作が拒否されました |
| `M204` | `ContextScopeViolation` | 有効なスコープ外でメタコンテキストが使用されました |
| `M205` | `DuplicateContext` | `using [...]` 内に同じコンテキストが複数回記載されています |

### `M3xx` — サンドボックスおよびリソース制限エラー {#m3xx-sandbox-and-resource-limit-errors}

| コード | バリアント | 意味 |
|------|---------|---------|
| `M301` | `ForbiddenOperation` (`E103`) | メタサンドボックスで禁止された操作（クロック、RNG、プロセス生成、FFI、可変グローバル変数） |
| `M302` | `MemoryLimitExceeded` | メモリ予算を超過しました（サンドボックスデフォルト：`100 MB`） |
| `M303` | `RecursionLimitExceeded` | 再帰深度を超過しました（サンドボックスデフォルト：`1_000`） |
| `M304` | `IterationLimitExceeded` | ループ反復予算を超過しました（サンドボックスデフォルト：`1_000_000`） |
| `M305` | `TimeoutExceeded` | 実行時間予算を超過しました（サンドボックスデフォルト：`30_000 ms`） |
| `M306` | `IONotAllowed` (`E103`) | メタコンテキストでファイルまたはネットワーク I/O が試行されました |
| `M307` | `UnsafeNotAllowed` (`E103`) | メタコンテキストで `unsafe` 構文が試行されました |
| `M308` | `PathTraversalBlocked` | `BuildAssets` で絶対パス、`..` トラバーサル、またはエスケープするシンボリックリンクがブロックされました |

`M301` または `M306` が発生した場合は、認可されたコンパイル時の代替手段に切り替えてください。プロジェクトスコープの読み取り専用ファイルには `BuildAssets.load_text` / `BuildAssets.load`、決定的なビルドメタデータには `ProjectInfo.package_version()` / `ProjectInfo.target_triple()`、一意の識別子には `Hygiene.gensym(...)` を使用してください。

### `M4xx` — クォートおよび健全性エラー {#m4xx-quote-and-hygiene-errors}

| コード | バリアント | 意味 |
|------|---------|---------|
| `M400` | `InvalidQuoteSyntax` | `quote { ... }` ブロック内の不正な構文 |
| `M401` | `UnquoteOutsideQuote` | 囲む `quote` ブロックの外で `$` スプライスが使用されました |
| `M402` | `HygieneViolation` | 健全性チェックによって意図しない名前の捕捉が検出されました |
| `M403` | `GensymCollision` | 内部で生成されたシンボルの衝突 |
| `M404` | `ScopeResolutionFailed` | 生成されたコード内で束縛を解決できません |
| `M405` | `QuoteStageError` | 無効なターゲットステージ（`target >= current` となる `quote(target)`） |
| `M406` | `LiftTypeMismatch` | コンパイル時トークン表現を持たない型に対して `lift(...)` が呼び出されました |
| `M407` | `InvalidTokenTree` | クォート内の不正なトークンツリー |
| `M408` | `CaptureNotDeclared` | 明示的な束縛またはパラメータスプライスなしに識別子が捕捉されました |
| `M409` | `RepetitionMismatch` | `$[for ...]` 展開におけるシーケンス長の不一致 |

### `M5xx` — 型レベル計算エラー {#m5xx-type-level-computation-errors}

| コード | バリアント | 意味 |
|------|---------|---------|
| `M501` | `TypeReductionFailed` | 型レベル計算の簡約に失敗しました |
| `M502` | `NormalizationDiverged` | 型の正規化が反復上限を超過しました |
| `M503` | `SMTVerificationFailed` | SMT ソルバが型制約を検証できませんでした |
| `M504` | `ProofConstructionFailed` | ゴールの証明項の構築に失敗しました |
| `M505` | `RefinementViolation` | コンパイル時に篩述語に違反しました |
| `M506` | `MetaWhereUnsatisfied` | `where meta` 制約が満たされていません |

### `M6xx` — 定数評価エラー {#m6xx-const-evaluation-errors}

| コード | バリアント | 意味 |
|------|---------|---------|
| `M601` | `NonConstExpression` | 式をコンパイル時に評価できません |
| `M602` | `ConstOverflow` | 定数評価中に整数オーバーフローが発生しました |
| `M603` | `DivisionByZero` | 定数評価中にゼロ除算が発生しました |
| `M604` | `ConstTypeMismatch` | 定数式における型の不一致 |
| `M605` | `IndexOutOfBounds` | 定数評価中に配列またはスライスのインデックスが範囲外になりました |
| `M606` | `PatternNotExhaustive` | 定数 `match` における網羅的でないパターン |
| `M607` | `NoMatchingArm` | 定数 `match` において一致するアームがありません |

## メタ関数からの診断出力（`CompileDiag`） {#emitting-diagnostics-from-meta-functions-compilediag}

メタ作成者は、`core.meta.contexts.CompileDiag` を通じて呼び出し側向けの診断を報告します：

```verum
CompileDiag.emit_error(message, span);
CompileDiag.emit_warning(message, span);
CompileDiag.emit_note(message, span);
CompileDiag.emit_help(message, span);
CompileDiag.emit_error_with_code(code, message, span);
CompileDiag.emit_warning_with_code(code, message, span);
```

`abort` メソッドは存在しません。コンパイルが単一パスですべての検出結果を報告できるよう、診断を出力して `TokenStream.empty()` を返してください。`CompileDiag.has_errors()`、`.error_count()`、および `.warning_count()` により累積件数を参照できます。

修正候補付きのマルチスパン診断には、`DiagnosticBuilder` を使用します：

```verum
CompileDiag.diagnostic()
    .error("unsupported variant")
    .primary_span(v.span, "this variant uses a tuple shape")
    .secondary_span(t.span, "this generator only handles records")
    .help("convert the variant to a record or write an explicit implement block")
    .emit();
```

## メタリンタの助言（`MetaLinter`） {#meta-linter-advisories-metalinter}

`MetaLinter`（`crates/verum_compiler/src/meta/linter/patterns.rs`）は、`meta fn` 本体を 18 のセキュリティおよび安全性パターンに対してチェックします：

- **セキュリティエラー（常に `error`）：** SQL インジェクション、コマンドインジェクション、パストラバーサル、動的コード実行、安全でないメモリアクセス、隠蔽された I/O、グローバル状態の変異、および機密データの露出。
- **安全性とパフォーマンスの警告（デフォルト `warning`）：** 外部入力を用いた文字列連結、安全でないフォーマット補間、型混乱、無検査キャスト、コンパイル時パニックの可能性（`panic` / `unwrap`）、非有界の再帰、非有界のループ、実行時 API へのアクセス、非決定的操作、過剰なリソース使用、および閾値を超える循環的複雑度。
- **アノテーションの強制：** `@safe` とマークされた関数がいずれかの安全でないパターンをトリガするとリントエラーで失敗します。注釈のない関数で安全でないパターンが検出された場合は警告が出力され、自動的に `@unsafe` としてマークされます。

## 診断メッセージの読み方 {#reading-a-diagnostic}

すべての診断は、深刻度、コード、メッセージ、プライマリスパン、およびオプションのセカンダリスパン、注釈（note）、ヘルプ行を報告します：

```text
error[M402]: Hygiene violation for 'x': accidental capture of caller binding
  --> src/macros.vr:24:17
   |
24 |         let y = x + 1;
   |                 ^ resolves to caller's `x` without being spliced
   |
   = help: pass `x` as a parameter to the meta function and splice it with `$x`
```

`verum build` と `verum check` は診断を標準エラー出力に人間が読める形式でレンダリングします（どちらのコマンドも現在 `--format json` フラグは受け付けません）。機械可読な JSON 診断は、LSP 経由および `verum lint --format json`、`verum test --format json`、`verum bench --format json`、`verum audit --format json`、`verum verify --lsp-mode` のような JSON 出力をサポートするコマンドで利用できます。

## 関連項目 {#see-also}

- **[コンパイルモデル](./compilation-model)** — サンドボックスルールとリソース予算。
- **[クォートと健全性](./quote-and-hygiene)** — sets-of-scopes 健全性と `M400`–`M409`。
- **[ステージング](./staging)** — ステージ演算と `M006` / `M007` / `M405` / `M406`。
- **[リファレンス → メタ関数](/ja/docs/reference/meta-functions)** — `E0410` および `E0441`–`E0446`。
- **[stdlib → meta](/ja/docs/stdlib/meta)** — `CompileDiag` API リファレンス。
