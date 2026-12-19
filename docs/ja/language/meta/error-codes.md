---
sidebar_position: 9
title: メタ診断
description: "メタプログラミングサブシステムが発行する診断カテゴリ — 構造化エラー、リンター助言、および各メッセージの形式。"
locale: "ja"
canonicalId: "language/meta/error-codes"
canonicalSha256: "1e4f447d05b12fbc"
slug: "/ja/docs/language/meta/error-codes"
---

# メタサブシステム診断 {#meta-subsystem-diagnostics}

メタプログラミングサブシステムは、コンパイラの他の部分と同じ形式で診断を発行します。すなわち、重大度、メッセージ、ラベル付きソース抜粋を含む 1 つのプライマリスパン、0 個以上のセカンダリスパン、そして `--format json` が渡された場合の機械可読な JSON 形式です。

このページでは**診断カテゴリ**（メタサブシステムが生成しうるエラーおよび警告の形式）を一覧にしています。具体的なエラーコードと文言はマイナーリリース間では安定していますが、メジャーリリース間では安定していません。コードが変更される場合は、リリースノートに記載されます。

## 診断カテゴリ {#diagnostic-categories}

メタ診断は 5 つの構造化クラスに分類され、それぞれ内部的に異なるエラー型によって表現されます。

| クラス | 生成元 |
|---|---|
| `ParseError` | 不正なクォート、括弧の対応が取れていないスプライス、クォート外の孤立した `$` |
| `MacroError` | 展開時の失敗 — 形状の不一致、不正な引数 |
| `SandboxError` | メタ関数内で禁止された操作の試行 |
| `TypeError` (meta) | スプライスされた式がスプライス箇所での型検査に失敗 |
| `InterpreterError` | 展開中のリソース制限または非決定性違反 |

5 つすべてが標準の診断パイプラインに統合されており、`verum build` に表示され、LSP がインラインで提示し、CI がクラス名でフィルタリングできます。

## `ParseError` — クォート / スプライス構文 {#parseerror-quote-splice-syntax}

メタサブシステムのパーサーがクォート本体またはスプライス形式を拒否したときに発生します。代表的なトリガーは以下のとおりです。

- `quote { ... }` 内の波括弧の対応が取れていない。
- 囲む `quote` の外側に `$ident` または `${expr}` がある。
- 不正な反復構文: `$[for x in xs { ... ]` で閉じ括弧 `]` が欠落している、または区切り文字と繰り返しの不一致。
- 無効なステージ指定子: `quote(abc)` または `$(stage bad){ expr }`。
- トークン化後に未知の文字を含むトークンツリー。

診断は常に問題の文字にラベルを付け、コンテキストから可能な場合は正しい形式を提案します。

```
error: unbalanced quote body
  --> src/macros.vr:24:12
   |
24 |     quote { let x = 1 ;
   |            ^ opening `{` is never closed
   |
   = help: add `}` at the end of the quote body, or use `$[for …]` for
           iteration that produces multiple statements.
```

## `MacroError` — 展開時の失敗 {#macroerror-expansion-time-failure}

マクロは展開されたものの、出力がスプライス箇所の期待する形状と一致しないときに発生します。代表的なトリガーは以下のとおりです。

- スプライス箇所が式位置であるのにマクロがアイテムを生成した、またはその逆。
- マクロの `using [...]` 句に必要なメタコンテキストが欠落している。
- マクロが文字列リテラルであるべき引数をパースした際、非リテラルのトークンツリーを受け取った。
- derive マクロが処理できない型（プロトコル型、フィールドを持たない型、ジェネリクスに境界を付けられない型）に対して実行された。
- マクロの `TypeInfo` 駆動の分岐が `CompileDiag.emit_error(...)` で診断を発行した後、スプライス箇所で使用できないストリームを返した。

診断は通常、マクロ呼び出し箇所と生成された出力内の問題のある構文要素という 2 つのスパンを持ちます。

## `SandboxError` — 禁止されたコンパイル時操作 {#sandboxerror-forbidden-compile-time-operation}

メタ関数本体が、サンドボックスで許可されていない操作を参照したときに発生します。禁止された操作と認可された代替手段は[コンパイルモデル → メタサンドボックス](./compilation-model#the-meta-sandbox)に列挙されています。概要は以下のとおりです。

- システムクロック（`Clock.*`、`Time.*`） — 禁止されています。決定的なマーカーが必要な場合は `ProjectInfo.build_id()` を使用してください。
- 乱数（`Random.*`） — 禁止されています。呼び出しごとに決定的な識別子が必要な場合は `Hygiene.gensym(...)` を使用してください。
- ネットワーク I/O（`Http`、`tcp_*`、`udp_*`） — どのステージでも禁止されています。外部データはビルドシステム経由で渡す必要があります。
- ファイルシステム（一般） — `BuildAssets` 以外では禁止されており、プロジェクトの宣言済みアセットルート内でのみ許可されます。
- プロセス起動 — 全面的に禁止されています。

すべての `SandboxError` メッセージは、認可された代替手段が存在する場合、それを指し示す **help** 行で終わります。

## `TypeError` (スプライス箇所) {#typeerror-at-splice-site}

マクロが生成したコードが Pass 3 の型チェッカーに到達し、チェッカーによって拒否されたときに発生します。これらは新しい derive や属性マクロで最もよく見られるバグです。代表的な形状は以下のとおりです。

- 生成された呼び出しが誤った数の引数を渡している（多くの場合、要素を省略または重複させる `$[for ...]` のバグ）。
- 生成された式の型が誤っている（多くの場合、スプライス箇所が期待しない型を出力する `Quotable` 実装を持つ値を `lift` したことによる）。
- 生成された関数が、スプライス箇所のスコープにない識別子を参照している — 衛生性モデルがキャプチャを拒否したか、誤ったコンテキストで識別子がスプライスされたためです。

診断のプライマリスパンは、不正なコードを生成したクォートではなく**スプライス箇所**です。セカンダリスパンがクォート側を指し示します。これは重要です。バグは通常マクロ側にありますが、エラーはユーザーのファイルに現れるためです。出力に両方のスパンを含めることで、その関係が明確になります。

## `InterpreterError` — リソース制限 {#interpretererror-resource-limits}

マクロが次のいずれかのバジェットを超過したときに発生します。

- **再帰制限** — デフォルトで 256 回のネスト呼び出し。
- **時間制限** — デフォルトで 1 回の呼び出しあたり 10 秒。
- **メモリ制限** — デフォルトで 1 回の呼び出しあたり 256 MB。
- **非決定性検知** — インクリメンタルキャッシュが同一入力に対して異なる出力を観測した場合。本来あり得ない事象であり、コンパイラのバグを示します。

4 つすべて（訳注: 調整可能な制限項目）は、関数の宣言に `@meta[recursion_limit = N]`、`@meta[timeout = N]`、`@meta[memory = N]` 属性を適用することで（特定のメタ関数に対して）緩和できます。

## 重大度 {#severity}

すべてのメタ診断は、診断システム全体から継承された 4 つの重大度のいずれかを持ちます。

| 重大度 | 振る舞い |
|---|---|
| `error` | ビルドを失敗させます。展開は中止され、出力は生成されません。 |
| `warning` | 出力されますがビルドは失敗しません。`[lint]` で設定可能です。 |
| `note` | プライマリメッセージと共に出力され、補足情報のみを伝えます。 |
| `help` | 認可された修正方法を示します。常に任意です。 |

マクロ作成者は `CompileDiag` コンテキストを通じてこれらを発行します。

```verum
CompileDiag.emit_error(message, span);
CompileDiag.emit_warning(message, span);
CompileDiag.emit_note(message, span);
CompileDiag.emit_help(message, span);
CompileDiag.emit_error_with_code(code, message, span);
CompileDiag.emit_warning_with_code(code, message, span);
```

`abort` は存在しません。続行できないマクロは診断を発行して `TokenStream.empty()` を返します。エラーが発行されたためビルドは失敗します。`CompileDiag.has_errors()`、`.error_count()`、および `.warning_count()` を使用すると、マクロはすでに報告した内容を確認できます。

あるいは、複数のスパンを持つ完全に構造化された診断を行うには、コンテキストからビルダーを取得します — 各メソッドがビルダーを返し、`emit` がそれを消費します。

```verum
CompileDiag.diagnostic()
    .error("unsupported variant")
    .primary_span(v.span, "this variant uses a tuple shape")
    .secondary_span(t.span, "but the derive only handles records")
    .help("convert the variant to a record, or add `@derive(ClonePartial)`")
    .emit();
```

## リンター助言（デフォルトで警告） {#linter-advisories-warnings-by-default}

ハードエラーに加えて、静的解析パスは、許可されてはいるものの疑わしいパターンに対して助言を発行します。代表的なカテゴリは以下のとおりです。

- **明確な基底ケースのない再帰マクロ。**
- **クォート内部からランタイム専用コンテキストを参照するマクロ出力** — スプライス箇所ではそのコンテキストにアクセスできません。
- **宣言された未使用のメタコンテキスト** — マクロが使用しなかったケイパビリティを要求しています。
- **derive によって出力された空の `implement` ブロック。**
- **安全性属性が欠落している補間ハンドラ** — ハンドラがエスケープ動作を宣言せずにユーザー制御のテキストを出力しています。プロジェクトでは `[lint.require_interpolation_safety = "error"]` によりこれをエラーへ格上げできます。
- **循環 derive 依存関係** — `@derive(A)` が B を要求し、B が A を要求している。
- **属性の順序の不整合** — たとえば、慣例では `@verify` を先に記述するところで `@derive` の後に `@verify` が適用されている場合。

各助言は、`verum.toml` の `[lint]` の下で個別に無効化、note への降格、または error への格上げができます。

```toml
[lint]
meta = "warn"                              # デフォルト
"meta.recursive_macro" = "error"
"meta.unused_context" = "allow"
"meta.interpolation_safety_missing" = "error"
```

## 診断の読み方 {#reading-a-diagnostic}

すべてのメタ診断は一貫した形式を持ちます。

```
error: hygiene violation — accidental capture
  --> src/macros.vr:24:21
   |
24 |         let y = x + 1;
   |                 ^ this identifier resolves to the caller's `x`
   |
   = help: receive `x` as a parameter to the macro and splice it with `${x}`,
           or apply `@capture(x)` to the meta function to inherit the
           caller's binding explicitly.
   = note: see https://verum-lang.org/docs/language/meta/quote-and-hygiene
```

必須となる 4 つの構成要素:

1. **重大度**（`error`）および**メッセージ**（人間が読める要約）。
2. **プライマリスパン**（`--> file:line:col`） — カーソルを合わせる位置。
3. **ラベル付きソース行** — 問題のある構文要素をハイライト表示。
4. **Help 行** — 認可された修正方法、またはより詳しい説明へのリンク。

該当する場合、診断には**セカンダリスパン**（関連箇所: derive を強制した型宣言、一致しないパラメータなど）およびこのドキュメントへリンクする **notes** が含まれます。

## JSON 出力 {#json-output}

`verum build --format json` は診断ごとに 1 つの JSON オブジェクトを出力します。

```json
{
  "level": "error",
  "class": "MacroError",
  "message": "hygiene violation — accidental capture",
  "primary_span": {
    "file": "src/macros.vr",
    "start_line": 24, "start_col": 21,
    "end_line": 24,   "end_col": 22
  },
  "secondary_spans": [],
  "help": [
    "receive `x` as a parameter to the macro and splice it with `${x}`"
  ],
  "notes": [
    "see https://verum-lang.org/docs/language/meta/quote-and-hygiene"
  ]
}
```

エディタプラグイン、CI ダッシュボード、またはカスタムテストハーネスへの入力に適しています。

## 関連項目 {#see-also}

- **[コンパイルモデル](./compilation-model)** — パイプライン内でこれらの診断がどこから発生するか。
- **[クォートと衛生性](./quote-and-hygiene)** — ほとんどの `MacroError` / 衛生性関連診断の発生源。
- **[マクロの種類](./macro-kinds)** — 4 つのマクロ形式とそれぞれが発生させやすい診断。
- **[stdlib → meta → `CompileDiag`](/ja/docs/stdlib/meta)** — マクロ作成者が診断を発行するために使用する API。
