---
sidebar_position: 2
title: 最初の1時間
description: Studio のワークスペースを開き、プログラムとスクリプトを実行し、境界付き関数コントラクトを検証します。
locale: "ja"
canonicalId: "getting-started/first-hour"
canonicalSha256: "9c039ec0d42d5b4d"
slug: "/ja/docs/getting-started/first-hour"
---

# Verum での最初の1時間 {#your-first-hour-with-verum}

Studio を使ってソースの編集と検査を行い、同じ Verum ツールチェーンで実行および関数コントラクトの検証を行います。以下の各例はそれぞれ完結したファイルです。

## ワークスペースを開く {#open-a-workspace}

[Verum をインストール](/ja/docs/getting-started/installation)し、空のディレクトリを作成して開きます。

```bash
mkdir verum-experiments
cd verum-experiments
verum studio .
```

コマンドが出力した URL を開きます。セッション資格情報は外部に共有しないでください。インストール環境に Studio コマンドが含まれていない場合は、[スタンドアロン Studio ビルド手順](/ja/docs/tooling/studio#start-a-workspace)を参照してください。

Studio にはファイルエクスプローラー（Explorer）、エディター、結果パネル（Results）が表示されます。アクションアイコンにカーソルを合わせると、ラベルとショートカットを確認できます。インターフェース言語やキーボードバインディングを変更するには Settings を開きます。Studio はローカルで動作し、ユーザーアカウントの権限でプログラムを実行します。信頼できるコードを含むワークスペースを使用してください。

## 完全なプログラムを実行する {#run-a-complete-program}

以下をワークスペースに `main.vr` として保存し、Explorer を更新して開きます。

```verum
fn square(value: Int) -> Int {
    value * value
}

fn main() {
    print(square(7));
}
```

**Check source**（**Check** ボタン）を選択し、次に **Run source**（**Run**）を選択します。プログラムは `49` を出力します。エディターにフォーカスがある状態で、`Command/Ctrl + Shift + Enter` で **Check source** を実行し、`Command/Ctrl + Enter` で **Run source** を実行します。どちらのアクションも送信されたエディターバッファを使用するため、未保存の編集内容でも個別の結果を得られます。`Command/Ctrl + S` でソースをディスクに保存します。

保存されたファイルを使う同等のターミナルコマンドは次のとおりです。

```bash
verum check main.vr
verum run --interp main.vr
```

引数を `8` に変更して再実行すると、出力は `64` になります。以前の結果を使って現在のコードを評価する前に、Results で選択された実行のソース ID とステータスを確認してください。実行が成功したということは、その入力に対して何が起きたかを示すものであり、すべての整数に対して関数が正しいことを証明するものではありません。

## スクリプトで実験する {#experiment-with-a-script}

これを `experiment.vr` として保存し、Studio で開きます。

```verum
#!/usr/bin/env verum
let answer = 6 * 7;
print(answer);
```

**Run source**（**Run**）を選択すると `42` が出力されます。シバン（shebang）によりスクリプト構文解析が選択され、`fn main()` なしでトップレベル文を書けるようになります。同じ保存済みスクリプトは直接実行できます。

```bash
verum experiment.vr
```

スクリプトはアプリケーションと同じ Verum の言語仕様と標準ライブラリを共有しています。引数、パーミッション、実行バックエンドについては[スクリプトモード](/ja/docs/getting-started/script-mode)を参照してください。

## 境界付きコントラクトを検証する {#verify-a-bounded-contract}

この完全なプログラムを `increment.vr` として保存します。

```verum
@verify(formal)
fn increment(value: Int) -> Int
    requires value >= 0 && value <= 99
    ensures result > value
{
    value + 1
}

fn main() {
    print(increment(41));
}
```

事前条件（`requires`）は受け付ける入力を `0` から `99` までに制限しており、1 を加えても `Int` がオーバーフローすることはありません。事後条件（`ensures`）は戻り値が入力より大きいことを要求します。ターミナルで、この関数の検証を実行します。

```bash
verum verify increment.vr --function increment --timeout 15
```

サマリ行は各結果バケットを個別に報告します — このファイルの場合は次のようになります：
`Summary: 1 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 1 without obligations`
（ここで `1 without obligations` は `main` です）。`proved` が `1` であり、`failed`、`timeout`、`skipped` がすべて `0` であることを確認してください。これは、検証器モデルのもとで選択された関数と宣言されたコントラクトに対する形式検証エンジンの結果です。アプリケーション全体、コンパイラ、またはすべての実行時動作の証明ではありません。タイムアウトやスキップされた検証義務は、証明成功とはみなされません。

`value + 1` を `value - 1` に置き換えて同じ検証コマンドを実行してください。事後条件が失敗し、レポートに反例が出力され、コマンドは失敗終了します。次に進む前に元の実装に戻してください。

Studio の **Check a declaration** アクション（`Alt + Shift + Enter`）は、**Logical theorem** 宣言および **Finite function contract** 宣言（真偽値やフィールドなしバリアントを扱う関数）をチェックします。`increment` のような整数演算の関数コントラクトには上記の CLI コマンド `verum verify` を使用してください。モジュールチェックや実行の成功は、形式検証の代わりにはなりません。

## 学習を続ける {#continue-learning}

- [言語ツアー](/ja/docs/getting-started/tour) — 型、関数、制御フロー。
- [Studio](/ja/docs/tooling/studio) — プロジェクトナビゲーション、診断、レビュー済みエージェント編集、ソースに紐づく結果表示。
- [REPL](/ja/docs/tooling/repl) — 短い実験のためのターミナルセッション。
- [段階的検証](/ja/docs/verification/gradual-verification) — コントラクトと検証レベル。
