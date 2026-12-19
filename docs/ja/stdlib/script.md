---
sidebar_position: 33
title: "script（スクリプト実行）"
description: "組み込みスクリプティング — ホストの Verum プログラムが実行時に同一プロセス内の同じ VBC（Verum バイトコード）インタプリタ上で Verum スクリプトをコンパイルして実行します。"
status: partial
status_detail: "インタプリタのリグレッションテストでは、キャプチャ付きおよびジェネリックなホストコールバック、ホストの同一性、および Engine ハンドルのライフタイムがカバーされています。Session、Outcome、および World には従来の生ハンドルパスが残っており、これは完全なサンドボックス化やネイティブとのパリティを確立するものではありません。"
locale: "ja"
canonicalId: "stdlib/script"
canonicalSha256: "0f2aada33186dd21"
slug: "/ja/docs/stdlib/script"
---

# `core.script` — スクリプト言語としての Verum {#core-script-verum-as-its-own-scripting-language}

ホストの Verum プログラムは、実行時に同一プロセス内で、ホスト自身が動作しているのと同じ VBC（Verum バイトコード）インタプリタ上で Verum **スクリプト**をコンパイルして実行できます。

`Engine` はホストにインストールされたコンパイラフックを通じてソースをコンパイルし、インタプリタ内で実行します。このフックがない場合、ソースの評価は `CompilerUnavailable` を報告します。すでにコンパイル済みのモジュールを実行する操作は別個に用意されています。ネイティブ埋め込みには独自のコンパイラ/ランタイム統合が必要です。

ネイティブコードでは、低レベルの `core.intrinsics.runtime.scripting` エンジンがこの失敗を報告する場合があります。`script_engine_eval` は `script_outcome_is_ok` が false となるアウトカム（outcome）を生成し、エンジン上の `script_engine_last_error_kind` は 4 を返します。失敗した各アウトカムはエンジンが解放された後も読み取り可能なまま残ります。各アウトカムは `script_outcome_free` で、各エンジンは `script_engine_free` で解放してください。期限切れのハンドルや種類の異なるハンドルを渡すと実行時エラーが発生します。

```verum
mount core.script.{Engine, ScriptValue, ScriptResult};

fn main() {
    let engine = Engine.new();
    match engine.eval("fn main() -> Int { 42 }") {
        ScriptResult.Ok(ScriptValue.Int(value)) => assert(value == 42),
        _ => panic("script failed"),
    }
}
```

## ホストコールバック {#host-callbacks}

`Engine.register(name, callback)` は `fn(Int) -> Int` を受け取ります。コールバックは、ネストされたクロージャを含め、キャプチャした環境および本体が必要とするレキシカルなジェネリック引数を保持します。登録によって呼び出し可能な値（callable value）が保持され、クロージャが単なる関数識別子に変換されることはありません。

コールバックはその生成元のホストインタプリタおよびモジュールに紐付けられます。外部のホスト、期限切れのホスト、またはホストのリセットによってその権限は無効化されます。コールバックのエラーはスクリプト評価を通じて呼び出し元へ伝播します。エンジン操作はインタプリタが所有するハンドルと排他的な実行リースを使用するため、古いハンドルやアクティブなエンジンへの再入アクセスは拒否されます。

## 3 つのアフィンハンドル {#the-three-affine-handles}

`Engine`、`Session`、および `World` はアフィン（affine）型として宣言されています。`Engine` はコンパイルと実行のためのサーフェスです。`load`、`link`、または `link2` を通じて取得される `Session` は、コンパイル済みスクリプトとその状態を呼び出しを跨いで保持します。`World` は共有環境を提供します。

これらの宣言自体は実行時のハンドル安全性を確立するものではありません。チェック済みハンドルレジストリが現在カバーしているのは `Engine` のみであり、`Session`、`World`、およびアウトカムのインターフェースには、別途ライフタイム検証を必要とする生ハンドルパスが依然として残っています。

## 値の境界と検証範囲 {#value-boundaries-and-validation-scope}

ホストコールバックは生成元のホスト状態に対して実行されます。スクリプト評価は独自のインタプリタ状態を使用します。実行モデルを共有しているからといって、すべての値が変換なしにヒープ間を横断できるわけではありません。

`Engine.call_args` は現在、自己完結したスカラー引数のみをサポートしています。`Text`、`List`、および `Map` の引数はスクリプト側で再構築する必要があります。共有 `World` を通じて可視となる値は別のインターフェースであり、これらの呼び出し引数のサポートを確立するものではありません。

ケイパビリティの強制（capability enforcement）もエントリポイントに依存します。エンジンのアウトカム実行パスはそのケイパビリティポリシーをインストールしますが、コンパイル済みセッションやネストされたワールドは、まだその権限を一律には継承しません。インタプリタを再利用するだけではサンドボックス分離を確立するには不十分です。[スクリプトの強制制限](/ja/docs/getting-started/script-mode#enforcement-limits)を参照してください。

インタプリタのコールバックおよびハンドルに関するリグレッションテストは [`script_host_callable.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/script_host_callable.rs) にあります。これらには実際の `Engine` ラッパー、キャプチャ付きおよびネストされたジェネリックコールバック、不正なホスト所有権、コールバックの失敗、および古いハンドルが含まれます。ただし、これらはモジュールの完全な適合性、信頼できないスクリプトの分離、またはネイティブ埋め込みとのパリティを確立するものではありません。
