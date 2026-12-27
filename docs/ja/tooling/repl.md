---
sidebar_position: 6
title: "REPL"
description: "完全な型検査器、標準ライブラリ、スクリプトプレリュード、VBC インタプリタを備えた対話型 Verum ターミナルセッション。"
locale: "ja"
canonicalId: "tooling/repl"
canonicalSha256: "703157d07efc84f1"
slug: "/ja/docs/tooling/repl"
---

# REPL {#repl}

`verum repl` は、Verum の完全なコンパイルパイプライン、組み込み標準ライブラリ、オンデマンドのスクリプトプレリュード、VBC インタプリタを基盤とする対話型ターミナルセッションを提供します。プロジェクトナビゲーション、エディタ診断、記録済み結果を伴うグラフィカル環境が必要な場合は [Studio](/ja/docs/tooling/studio) を利用してください。

## クイックスタート {#quick-start}

この独立した関数をファイルとして実行するか、`fib` を `verum repl` に直接貼り付けて
対話的に式を評価します：

```verum
fn fib(n: Int) -> Int {
    let mut a = 0;
    let mut b = 1;
    for _ in 0..n {
        let next = a + b;
        a = b;
        b = next;
    }
    a
}

fn main() {
    assert_eq(fib(0), 0);
    assert_eq(fib(10), 55);
    print(f"repl ok: fib(10)={fib(10)}");
}
```

## 起動 {#launching}

```bash
verum repl
```

プロンプトに式、束縛、宣言を直接入力します:

```text
verum[1]> 1 + 2 * 3
7
verum[2]> let xs = [10, 20, 30]
✓ bound xs
verum[3]> xs.len() * 10
30
verum[4]> :type xs
xs : List<Int>
verum[5]> fn twice(value: Int) -> Int { value * 2 }
✓ 1 item(s) defined
verum[6]> twice(21)
42
verum[7]> :quit
Goodbye!
```

純粋な式は自動的に評価され値が表示されます。明示的な出力呼び出し（`print(...)`、`println(...)`）や制御構文は重複出力せずに実行されます。

## 式・束縛・再定義 {#expressions-bindings-and-redefinition}

- **永続的な実行時束縛**: `let` 束縛（`let x = ...`、`let mut count = 0`）は型注釈なしで任意の実行時値（`List`、`Map`、`Text`、レコード、クロージャ、`?` で展開された値）をプロンプト間で保持します。同じ名前で `let x = ...` を再入力すると前の束縛を自然にシャドーイングします。
- **再定義可能な宣言**: トップレベルの `fn`、`type`、`protocol`、`const`、`static`、`implement`、`context`、`mount` はセッション全体で保持されます。名前付きの `fn`、`type`、`protocol`、`const`、`static` を再定義すると重複シンボルエラーにならず前の定義を置き換えます。
- **失敗した入力はセッションを壊さない**: 構文エラー、型エラー、実行時エラーが発生したセルはロールバックされ、それ以前の有効な束縛と宣言は保持されます。
- **オンデマンドスクリプトプレリュード**: `args`、`env`、`read_file`、`write_file`、`json`、`toml`、`Regex`、`sh#"..."`、`glob`、`Duration`、`Instant`、`Http1Client` などのスクリプト向け API は手動の `mount` なしで自動的に利用できます。

## 対話編集と複数行入力 {#interactive-editing-and-multi-line-input}

対話型 Unix 端末では、`verum repl` は組み込みの行編集機能を提供します:

- **カーソル・行編集**: 左右矢印、先頭移動（`Ctrl-A`）、末尾移動（`Ctrl-E`）、Backspace、Delete、行末まで削除（`Ctrl-K`）、行頭まで削除（`Ctrl-U`）、単語削除（`Ctrl-W`）、画面クリア（`Ctrl-L`）、入力キャンセル（`Ctrl-C`）。
- **永続履歴**: 上下矢印で `~/.verum/repl_history` に保存されたセッション間のコマンド履歴を参照できます。
- **Tab 補完**: `:コマンド`、Verum キーワード、スクリプトプレリュード名、およびセッション内で定義済みの束縛・宣言を補完します。
- **非 TTY フォールバック**: 標準入力がファイルやパイプから渡される場合、エスケープシーケンスなしのプレーンな行読み取りへ自動的に切り替わります。

括弧 `()`、角括弧 `[]`、波括弧 `{}` が閉じられていない間はプロンプトが `...` に切り替わります（文字列リテラルやコメント内の区切り記号は無視されます）。保留中の複数行バッファを破棄するには `:clear` または `Ctrl-C` を使用します。

## コマンド（`:`） {#commands}

| コマンド | 動作 |
| --- | --- |
| `:help`, `:h` | コマンド一覧と使用例を表示します。 |
| `:quit`, `:q`, `:exit` | REPL セッションを終了し履歴を保存します。 |
| `:type`, `:t <expr>` | 型検査器で `<expr>` の Verum 型を推論して表示します。 |
| `:load`, `:l <file>` | `.vr` ファイルの宣言を解析・検証してセッションへ読み込みます。 |
| `:time <expr>` | `<expr>` を評価し、コンパイル時間と実行時間を表示します。 |
| `:bindings`, `:b` | セッション内の有効な `mount`・宣言・`let` 束縛を一覧表示します。 |
| `:history` | 最近のセッションコマンド履歴を表示します。 |
| `:source` | 組み立てられたセッションソースコードを表示します。 |
| `:status` | パイプライン状態とセッション概要を表示します。 |
| `:clear`, `:c` | 保留中の複数行バッファを破棄します。 |
| `:reset`, `:r` | すべての束縛、宣言、入力バッファを初期化します。 |

REPL での評価成功は実行時の動作確認であり、形式証明ではありません。関数契約の形式検証には [CLI 検証](../verification/gradual-verification.md) を使用してください。

## CLI オプションと言語機能のオーバーライド {#cli-options-and-language-feature-overrides}

```bash
verum repl [--preload FILE] [--skip-verify] [LANGUAGE_FEATURE_FLAGS...]
```

| フラグ | 効果 |
| --- | --- |
| `--preload FILE` | 最初のプロンプトを表示する前に `FILE` の宣言をパース・検証・読み込みます。 |
| `--skip-verify` | 高速な対話的反復のために、自動検証モードではなく実行時検証モードでセッションを開始し、静的証明の解消をスキップします。 |
| `--tier interpret\|aot\|check` | `[codegen].tier` を上書きします。 |
| `--cbgr managed\|checked\|mixed\|unsafe` | `[runtime].cbgr_mode` を上書きします。 |
| `--scheduler single_threaded\|multi_threaded\|work_stealing` | `[runtime].async_scheduler` を上書きします。 |
| `--gpu` / `--no-gpu`, `--gpu-backend metal\|cuda\|rocm\|vulkan\|auto` | GPU コード生成とバックエンド選択を切り替えます。 |
| `--no-refinement`, `--no-cubical`, `--no-dependent`, `--universe-poly` | 型システム機能ゲート（`[types]`）を切り替えます。 |
| `--no-unsafe`, `--capabilities`, `--mls public\|secret\|top_secret` | 安全性制約（`[safety]`）を上書きします。 |
| `--no-compile-time`, `--no-derive` | コンパイル時評価や `@derive(...)` 展開（`[meta]`）を無効化します。 |
| `--dap` / `--no-dap`, `--dap-port PORT` | DAP 統合フラグ（`[debug]`）を設定します。 |
| `-Z KEY=VAL` / `--set KEY=VAL` | 高レベルフラグの上に重ねて適用される繰り返し可能なマニフェスト形式の上書き（例: `-Z types.universe_polymorphism=true` や `-Z runtime.cbgr_mode=checked`）。 |

`verum repl` は Application プロファイルのベースライン機能セットを合成し、任意の高レベルフラグを適用した後に `-Z` による上書きを適用します（競合時は `-Z` が優先されます）。

## ファイルの事前読み込み {#preloading-files}

最初のプロンプト前に `--preload` で読み込むか、セッション中に `:load` で動的に読み込めます:

```bash
verum repl --preload helpers.vr --skip-verify
```

```text
verum[1]> :load helpers.vr
✓ Preloaded: helpers.vr
```

## REPL 外でのスクリプト実行 {#running-scripts-outside-the-repl}

対話セッションに入らずにワンライナー、標準入力パイプライン、ファイルスクリプトを実行するには `verum -e '<expr>'`、`verum -`、`verum script.vr`、`verum watch script.vr` を使用します。詳しくは [スクリプトモード](../getting-started/script-mode.md) と [最初の 1 時間](../getting-started/first-hour.md) を参照してください。

## 関連項目 {#see-also}

- [Studio](./studio.md)
- [CLI リファレンス](../reference/cli-commands.md)
- [スクリプトモード](../getting-started/script-mode.md)
