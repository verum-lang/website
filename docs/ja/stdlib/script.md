---
sidebar_position: 33
title: "script（スクリプト実行）"
description: "組み込みスクリプティング — ホストの Verum プログラムが実行時に同一プロセス内の同じ VBC（Verum バイトコード）インタプリタ上で Verum スクリプトをコンパイルして実行します。"
status: partial
status_detail: "インタプリタのリグレッションテストでは、キャプチャ付きおよびジェネリックなホストコールバック、ホストの同一性、および Engine ハンドルのライフタイムがカバーされています。Session、Outcome、および World には従来の生ハンドルパスが残っており、これは完全なサンドボックス化やネイティブとのパリティを確立するものではありません。"
locale: "ja"
canonicalId: "stdlib/script"
canonicalSha256: "ecb42bd2b82df6a2"
slug: "/ja/docs/stdlib/script"
---

# `core.script` — スクリプト言語としての Verum {#core-script-verum-as-its-own-scripting-language}

ホストの Verum プログラムは、実行時に同一プロセス内で、ホスト自身が動作しているのと同じ VBC（Verum バイトコード）インタプリタ上で Verum **スクリプト**をコンパイルして実行できます。

`Engine` はホストにインストールされたコンパイラフックを通じてソースをコンパイルし、インタプリタ内で実行します。このフックがない場合、ソースの評価は `CompilerUnavailable` を報告します。すでにコンパイル済みのモジュールを実行する操作は別個に用意されています。ネイティブ埋め込みには独自のコンパイラ/ランタイム統合が必要です。

ネイティブコードでは、低レベルの `core.intrinsics.runtime.scripting` エンジンがこの失敗を直接報告します。`script_engine_eval` は `script_outcome_is_ok` が false となるアウトカム（outcome）を生成し、エンジン上の `script_engine_last_error_kind` は `4`（`ErrorKind.Unavailable`）を返します。失敗した各アウトカムはエンジンが解放された後も読み取り可能なまま残ります。各アウトカムは `script_outcome_free` で、各エンジンは `script_engine_free` で解放してください。期限切れのハンドルや種類の異なるハンドルを渡すと実行時エラーが発生します。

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

## パブリック API サーフェス {#public-api-surface}

`core.script` は `core.script.engine` から 6 つの主要な型を再エクスポートします。

| 型 | 役割 |
|---|---|
| `Engine` | アフィン型のコンパイルおよび実行用ホストサーフェス（`new`、`sandboxed`、`set_*`、`register`、`eval`、`call`、`call_args`、`load`、`link`、`link2`、`stdout`、`last_error`、`last_error_kind`）。 |
| `Session` | ヒープを共有する 1 つ以上のリンク済みスクリプトに対するアフィン型の 1 回コンパイルハンドル（`Session.call(fn_name)`）。 |
| `World` | 共有テーブルとヒープを `World.eval(source)` 呼び出しを跨いで引き継ぐアフィン型の永続評価環境（`World.new`、`World.eval`）。 |
| `ScriptValue` | ホストとスクリプトの境界でマーシャリングされる値：`Nil`、`Bool(Bool)`、`Int(Int)`、`Float(Float)`、`Text(Text)`、`List(List<ScriptValue>)`、`Map(List<(ScriptValue, ScriptValue)>)`、`Unknown`。 |
| `ScriptResult` | 評価結果：`Ok(ScriptValue)` または `Err(Text)`。 |
| `ErrorKind` | `Engine.last_error_kind()` が返す構造化された失敗カテゴリ：`NoError`、`Compile`、`Runtime`、`NotFound`、`Unavailable`、`Internal`。 |

リソース上限付きのエンジンを作成するには `Engine.sandboxed(memory_limit, instruction_limit, time_limit_ms)` を使用します（`0` を渡すと個別の制限を無制限にします）。`eval` や `call` の前にホスト値をスクリプトへ渡すには `set_int`、`set_text`、`set_bool`、`set_float`、`set_list`、および `set_map` を使用し、キャプチャされたスクリプト出力は `engine.stdout()` で確認できます。

## ホストコールバック {#host-callbacks}

`Engine.register(name, callback)` は `fn(Int) -> Int` を受け取ります。コールバックは、ネストされたクロージャを含め、キャプチャした環境および本体が必要とするレキシカルなジェネリック引数を保持します。登録によって呼び出し可能な値（callable value）が保持され、クロージャが単なる関数識別子に変換されることはありません。

コールバックはその生成元のホストインタプリタおよびモジュールに紐付けられます。外部のホスト、期限切れのホスト、またはホストのリセットによってその権限は無効化されます。コールバックのエラーはスクリプト評価を通じて呼び出し元へ伝播します。エンジン操作はインタプリタが所有するハンドルと排他的な実行リースを使用するため、古いハンドルやアクティブなエンジンへの再入アクセスは拒否されます。

## 3 つのアフィンハンドル {#the-three-affine-handles}

`Engine`、`Session`、および `World` は `affine` として宣言されています。`Engine` はコンパイルと実行のためのサーフェスです。`load`、`link`、または `link2` を通じて取得される `Session` は、再コンパイルすることなく `Session.call` の呼び出しを跨いでコンパイル済みスクリプトと共有状態を保持します。`World` はスクリプト全体の `World.eval` 呼び出しを跨ぐ永続的な共有評価環境を提供します。

これらの宣言自体は実行時のハンドル安全性を確立するものではありません。チェック済みハンドルレジストリがカバーするのは `Engine` であり、`Session`、`World`、およびアウトカムのインターフェースは別途ライフタイム検証を必要とする生ハンドルパスを使用しています。

## 値の境界と検証範囲 {#value-boundaries-and-validation-scope}

ホストコールバックは生成元のホスト状態に対して実行されます。スクリプト評価は独自のインタプリタ状態を使用します。実行モデルを共有しているからといって、すべての値が変換なしにヒープ間を横断できるわけではありません。

`Engine.call_args` は自己完結したスカラー引数をサポートしています。`Text`、`List`、および `Map` の引数はスクリプト側で再構築する必要があります（またはホストのグローバルセッター `set_text`、`set_list`、`set_map` を通じて渡します）。共有 `World` を通じて可視となる値は別のインターフェースを使用しており、`call_args` における複合型の位置引数のサポートを確立するものではありません。

ケイパビリティの強制（capability enforcement）もエントリポイントに依存します。エンジンのアウトカム実行パスはそのケイパビリティポリシー（`ScriptCaps`）をインストールしますが、コンパイル済みセッションやネストされたワールドはその権限を一律には継承しません。インタプリタを再利用するだけではサンドボックス分離を確立するには不十分です。[スクリプトの強制制限](/ja/docs/getting-started/script-mode#enforcement-limits)を参照してください。

インタプリタのコールバックおよびハンドルに関するリグレッションテストは [`script_host_callable.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/script_host_callable.rs) にあります。これらは `Engine` ラッパー、キャプチャ付きおよびネストされたジェネリックコールバック、不正なホスト所有権、コールバックの失敗、および古いハンドルをカバーしています。ただし、モジュールの完全な適合性、信頼できないスクリプトの分離、またはネイティブ埋め込みとのパリティを確立するものではありません。

## スタンドアロンスクリプトとシェルヘルパー {#standalone-scripts-and-shell-helpers}

`core.script` は実行中の Verum ホストプログラム内部にスクリプト実行を埋め込みます。`#!/usr/bin/env verum` シェバンや `// /// script` TOML フロントマターで起動し、コンテンツアドレス指定の `ScriptCache` キャッシュ（`~/.verum/script-cache/` および `~/.verum/script-aot-cache/`）を用いて Tier-0 インタプリタまたは Tier-1 AOT のいずれかで実行するボイラープレート不要の `.vr` スタンドアロンコマンドラインスクリプトについては、[スクリプトモード](/ja/docs/getting-started/script-mode)を参照してください。

シェルスクリプト内でのプロセス引数、終了ヘルパー、およびフロントマター権限のブートストラップ（`args`、`arg`、`args_count`、`exit`、`exit_success`、`exit_failure`、`die`、`bootstrap`、`bootstrap_from_file`、`script_main`）には `core.shell.script` を使用してください。詳細は [core.shell](/ja/docs/stdlib/shell) を参照してください。
