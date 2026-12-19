---
sidebar_position: 6
title: REPL
description: Verum の宣言と明示的なプログラム出力を実行するためのターミナルセッション。
locale: "ja"
canonicalId: "tooling/repl"
canonicalSha256: "4c70a1e390832041"
slug: "/ja/docs/tooling/repl"
---

# REPL {#repl}

`verum repl` は、VBC（Verum バイトコード）コンパイラおよびインタプリタをバックエンドとした行指向のターミナルセッションを提供します。プロジェクトナビゲーション、エディタ診断、結果の記録を備えたグラフィカルなワークスペースには [Verum Studio](/ja/docs/tooling/studio) を使用してください。

## 起動 {#launching}

```bash
verum repl
```

宣言を入力し、後のプロンプトでそれを使用します。

```text
verum[1]> fn twice(value: Int) -> Int { value * 2 }
✓ 1 item(s) defined
verum[2]> print(twice(21));
42
verum[3]> :quit
Goodbye!
```

結果を確認するには明示的な `print(...)` 文を使用してください。現在のところ、裸の式は値を自動表示せずに実行されます。

## 式と定義 {#expressions-and-definitions}

宣言はソースとして蓄積され、後続の操作のたびに再コンパイルされます。成功した宣言は以降のプロンプトから利用可能になります。失敗した宣言はセッションに追加されません。

プロンプトレベルの `let` はセッション宣言へと持ち上げられます。型注釈のない束縛は `const` になり、明示的な型を持つ束縛は `static` になります。これはプロンプトをまたぐ通常のミュータブルなローカル変数を提供するものではありません。実行順序や永続的な実行時状態が重要な場合は、スクリプトまたはアプリケーションを使用してください。

## 複数行入力 {#multi-line-input}

区切り文字が開いたままの間、プロンプトは `...` に変わります。入力を完了して送信するか、`:clear` を使用して保留中のバッファを破棄してください。これは本格的なエディタではなく基本的な行入力であり、グラフィカルな編集ワークフローには Verum Studio を利用します。

## コマンド（`:`） {#commands}

| コマンド | 動作 |
| --- | --- |
| `:help`, `:h` | コマンドのヘルプを表示します。 |
| `:quit`, `:q`, `:exit` | セッションを終了します。 |
| `:clear`, `:c` | 保留中の複数行バッファを破棄します。 |
| `:reset`, `:r` | 蓄積された宣言と保留中のバッファを消去します。 |
| `:source` | 蓄積された宣言のソースを表示します。 |
| `:status` | パイプラインとセッションの情報を表示します。 |

このターミナル REPL には `:verify`、`:load`、`:save`、`:type` やプロファイリングコマンドはありません。完全なプログラムを保存し、関数契約には [CLI 検証](../verification/gradual-verification.md)を使用してください。REPL での評価成功は実行の証拠であり、証明ではありません。

## セッションリプレイ {#session-replay}

最初のプロンプトの前に宣言を読み込むには、次のように `helpers.vr` として保存します。

```verum
fn twice(value: Int) -> Int {
    value * 2
}
```

```bash
verum repl --preload helpers.vr
```

次に `print(twice(21));` を入力すると `42` が出力されます。プリロードはモジュールの宣言を検証して追加するものであり、ノートブックのリプレイや過去の実行記録ではありません。

## スクリプトの実行（REPL なし） {#running-a-script-no-repl}

スクリプトのシバンで始まるファイルには `verum script.vr` を、`fn main()` を宣言するアプリケーションには `verum run --interp app.vr` を使用してください。完全な例については、[スクリプトモード](../getting-started/script-mode.md)および[最初の 1 時間](../getting-started/first-hour.md)を参照してください。

## プログラムからの REPL 利用 {#using-the-repl-programmatically}

ターミナル REPL は Rust の `verum_compiler::Repl` コンポーネントによって実装されています。Verum プログラムからマウントできる標準ライブラリの `core.eval.repl` モジュールは存在しません。

## 関連項目 {#see-also}

- [Verum Studio](./studio.md)
- [CLI リファレンス](../reference/cli-commands.md)
- [スクリプトモード](../getting-started/script-mode.md)
