---
sidebar_position: 33
title: "script（スクリプト実行）"
description: "組み込みスクリプティング — ホストの Verum プログラムが実行時に同一プロセス内の同じ VBC（Verum バイトコード）インタプリタ上で Verum スクリプトをコンパイルして実行し、型付き値のマーシャリング、ホストコールバック、1 回コンパイルセッション、および共有ワールドを利用できます。"
status: partial
status_detail: "core-tests/script/engine のインタプリタ適合性テストが Engine.{eval, call, load, stdout, last_error_kind}、Session.call、World.eval、および ErrorKind の分類をカバーしているほか、キャプチャ付きおよびジェネリックなホストコールバック、ホストの同一性、および Engine ハンドルのライフタイムに対するリグレッションテストも備えています。完全なサンドボックス化およびネイティブ AOT パリティは引き続き別途追跡されています。"
locale: "ja"
canonicalId: "stdlib/script"
canonicalSha256: "26d5c33f1d8fabd0"
slug: "/ja/docs/stdlib/script"
---

# `core.script` — スクリプト言語としての Verum {#core-script-verum-as-its-own-scripting-language}

**レイヤー:** Ring 4（`language-services`） · **マウント:** `mount core.script.{Engine, Session, World, ScriptValue, ScriptResult, ErrorKind};`

`core.script` を使用すると、ホストの Verum プログラムは実行時に同一プロセス内で、ホスト自身が動作しているのと同じ VBC（Verum バイトコード）インタプリタ上で Verum スクリプトを動的にコンパイルして実行できます。第 2 の VM ランタイムは不要です。スカラー（`Nil`、`Bool`、`Int`、`Float`）、`Text`、`List`、および `Map` はホストとスクリプトの境界を跨いで任意のネスト深度まで再帰的にマーシャリングされます。

Verum ホストプロセス内にユーザー提供のプラグイン、ルールエンジン、あるいはゲーム／ワークフロースクリプトを組み込む場合は `core.script` を選択してください。シェルから直接実行するスタンドアロンのコマンドライン `.vr` スクリプトについては、[スクリプトモード](/ja/docs/getting-started/script-mode)および [`core.shell.script`](/ja/docs/stdlib/shell#script) を参照してください。

## スクリプティング API の選択 {#choosing-a-scripting-api}

| 用途 | 使用するもの | 主なサーフェス |
| --- | --- | --- |
| ホストグローバルおよびコールバックを用いた単発の動的評価 | `Engine.new()` | `eval`, `call`, `call_args`, `set_*`, `register`, `stdout` |
| メモリ、命令燃料、およびウォールクロックの上限付きリソース制限評価 | `Engine.sandboxed(...)` | `Engine.sandboxed(mem, fuel, ms)`, `last_error_kind`, `ErrorKind` |
| 1 回コンパイル（単一またはマルチモジュール）して 1 つの共有ヒープ上で繰り返し呼び出し | `Session` | `Engine.load`, `Engine.link`, `Engine.link2`, `Session.call` |
| スクリプト全体の実行を跨いで共有グローバルとヒープを引き継ぐステートフルな REPL またはノートブック | `World` | `World.new`, `World.eval`, `script_set_*`, `script_global_*` |
| シェルから直接実行するスタンドアロン CLI `.vr` スクリプト（ホスト組み込みなし） | [スクリプトモード](/ja/docs/getting-started/script-mode), [`core.shell.script`](/ja/docs/stdlib/shell#script) | Shebang／フロントマターランナー、`args`, `arg`, `bootstrap`, `script_main` |

## クイックスタート {#quick-start}

```verum
mount core.script.{Engine, ScriptValue, ScriptResult};

fn main() {
    let engine = Engine.new();
    match engine.eval("fn main() -> Int { 7 * 6 }") {
        ScriptResult.Ok(ScriptValue.Int(value)) => assert_eq(value, 42),
        ScriptResult.Err(msg) => panic(f"script failed: {msg}"),
        _ => panic("unexpected script return value"),
    }
}
```

## パブリック API サーフェス（`core.script.engine`） {#public-api-surface-core-script-engine}

`core.script` は `core.script.engine` から 6 つの主要な型を再エクスポートします。

| 型 | 役割 |
| --- | --- |
| `Engine` | `affine` 型のコンパイルおよび実行用ホストサーフェス（`new`、`sandboxed`、`set_*`、`register`、`eval`、`call`、`call_args`、`load`、`link`、`link2`、`stdout`、`last_error`、`last_error_kind`；`Drop` 時に解放） |
| `Session` | ヒープを共有する 1 つ以上のリンク済みスクリプトに対する `affine` 型の 1 回コンパイルハンドル（`call(fn_name)`；`Drop` 時に解放） |
| `World` | 共有テーブルとヒープをスクリプト全体の評価を跨いで引き継ぐ `affine` 型の永続評価環境（`new`、`eval(source)`；`Drop` 時に解放） |
| `ScriptValue` | 境界でマーシャリングされる値：`Nil`、`Bool(Bool)`、`Int(Int)`、`Float(Float)`、`Text(Text)`、`List(List<ScriptValue>)`、`Map(List<(ScriptValue, ScriptValue)>)`、`Unknown` |
| `ScriptResult` | 評価結果：`Ok(ScriptValue)` または `Err(Text)` |
| `ErrorKind` | `Engine.last_error_kind()` が返す失敗カテゴリ：`NoError` (0)、`Compile` (1)、`Runtime` (2)、`NotFound` (3)、`Unavailable` (4)、`Internal` (5) |

### `Engine` 対 `Session` 対 `World` {#engine-vs-session-vs-world}

| ハンドル | コンパイルモデル | 状態とヒープのライフタイム | ホストグローバル／コールバック | 最適な用途 |
|---|---|---|---|---|
| `Engine` | `eval` / `call` / `call_args` のたびにコンパイル | 呼び出しごとに新しいヒープ。`Engine.sandboxed(...)` で上限を設定 | `set_*` グローバルおよび `register` コールバックをサポート | 単発のルール評価、信頼できないスニペット、`Session` ハンドルの生成 |
| `Session` | `Engine.load` / `link` / `link2` で 1 回コンパイルし、`call(fn_name)` で繰り返し呼び出し | セッション内のすべての `call` 呼び出し間でヒープを共有 | 生成時点のエンジンのグローバルおよびコールバックを継承 | ホットループプラグイン、マルチモジュールスクリプト、反復的なコールバック呼び出し |
| `World` | 既存のワールドに対して各 `eval(source)` を動的にコンパイル | スクリプト全体の評価を跨いで引き継がれる永続ヒープと共有テーブル | 自己完結型の永続評価状態 | インタラクティブ REPL、ステートフルノートブック、インクリメンタルスクリプトワークスペース |

### `Engine`、`Session`、および `World` のメソッド {#engine-session-and-world-methods}

| レシーバ | メソッド | シグネチャ | 挙動 |
| --- | --- | --- | --- |
| `Engine` | `new` | `fn() -> Engine` | デフォルト（制限緩和）の上限でエンジンを作成します |
| `Engine` | `sandboxed` | `fn(memory_limit: USize, instruction_limit: UInt64, time_limit_ms: UInt64) -> Engine` | リソース上限付きエンジンを作成します（`0` は個別の制限を無制限にします） |
| `Engine` | `set_int` | `fn(&self, name: Text, value: Int)` | `script_global_int` 経由で読み取れる `Int` ホストグローバルを設定します |
| `Engine` | `set_text` | `fn(&self, name: Text, value: Text)` | `script_global_text` 経由で読み取れる `Text` ホストグローバルを設定します |
| `Engine` | `set_bool` | `fn(&self, name: Text, value: Bool)` | `script_global_bool` 経由で読み取れる `Bool` ホストグローバルを設定します |
| `Engine` | `set_float` | `fn(&self, name: Text, value: Float)` | `script_global_float` 経由で読み取れる `Float` ホストグローバルを設定します |
| `Engine` | `set_list<T>` | `fn(&self, name: Text, value: List<T>)` | `script_global_list` 経由で読み取れる `List` グローバルをマーシャリングします |
| `Engine` | `set_map<K: Hash + Eq, V>` | `fn(&self, name: Text, value: Map<K, V>)` | `script_global_map` 経由で読み取れる `Map` グローバルをマーシャリングします |
| `Engine` | `register` | `fn(&self, name: Text, f: fn(Int) -> Int)` | `script_host_call_int` 経由で呼び出せるホストコールバックを登録します |
| `Engine` | `eval` | `fn(&self, source: Text) -> ScriptResult` | `source` 内の `main` をコンパイルして実行します |
| `Engine` | `call` | `fn(&self, source: Text, fn_name: Text) -> ScriptResult` | `source` をコンパイルし、名前付きエントリ `fn_name` を呼び出します |
| `Engine` | `call_args<T>` | `fn(&self, source: Text, fn_name: Text, args: List<T>) -> ScriptResult` | `source` をコンパイルし、位置スカラー引数を渡して `fn_name` を呼び出します |
| `Engine` | `load` | `fn(&self, source: Text) -> Session` | 1 つのスクリプトを 1 回コンパイルして再利用可能な `Session` にします |
| `Engine` | `link2` | `fn(&self, source_a: Text, source_b: Text) -> Session` | 2 つのスクリプトを単一の共有ヒープ `Session` にリンクします |
| `Engine` | `link` | `fn(&self, sources: List<Text>) -> Session` | スクリプトのリストを単一の共有ヒープ `Session` にリンクします |
| `Engine` | `stdout` | `fn(&self) -> Text` | エンジンの直近の `eval` または `call` からキャプチャされた標準出力 |
| `Engine` | `last_error` | `fn(&self) -> Text` | 直近の失敗した `link` / `link2` からのコンパイル／リンク診断情報 |
| `Engine` | `last_error_kind` | `fn(&self) -> ErrorKind` | エンジンの直近の失敗の構造化カテゴリ |
| `Session` | `call` | `fn(&self, fn_name: Text) -> ScriptResult` | 再コンパイルせずに `fn_name` を呼び出し、呼び出し間で状態を共有します |
| `World` | `new` | `fn() -> World` | 空の永続評価ワールドを作成します |
| `World` | `eval` | `fn(&self, source: Text) -> ScriptResult` | ワールドの永続ヒープと共有テーブルに対して `main` をコンパイルして実行します |

## 実例 {#worked-examples}

### サンドボックス実行と構造化エラー検査 {#sandboxed-execution-and-structured-error-inspection}

```verum
mount core.script.{Engine, ErrorKind, ScriptResult};

fn run_untrusted(source: Text) {
    // メモリを 4 MiB、命令燃料を 50_000 命令、ウォールクロックを 250 ms に制限します。
    let engine = Engine.sandboxed(4 * 1024 * 1024, 50_000, 250);

    match engine.eval(source) {
        ScriptResult.Ok(val) => print(f"ok\n"),
        ScriptResult.Err(msg) => {
            match engine.last_error_kind() {
                ErrorKind.Compile     => print(f"compile error: {msg}\n"),
                ErrorKind.Runtime     => print(f"runtime/limit error: {msg}\n"),
                ErrorKind.NotFound    => print(f"missing entry point: {msg}\n"),
                ErrorKind.Unavailable => print(f"compiler hook unavailable: {msg}\n"),
                ErrorKind.Internal    => print(f"internal error: {msg}\n"),
                ErrorKind.NoError     => {},
            }
        }
    }
}
```

### 型付きホストグローバルの受け渡しと `stdout()` のキャプチャ {#passing-typed-host-globals-and-capturing-stdout}

```verum
mount core.script.{Engine, ScriptResult, ScriptValue};

fn evaluate_pricing() {
    let engine = Engine.new();
    engine.set_int("qty", 4);
    engine.set_float("unit_price", 12.5);
    engine.set_bool("member", true);
    engine.set_text("currency", "USD");

    let script = """
        mount core.intrinsics.runtime.scripting.{
            script_global_int, script_global_float,
            script_global_bool, script_global_text,
        };
        fn main() -> Float {
            let qty = script_global_int("qty") as Float;
            let unit = script_global_float("unit_price");
            let discount = if script_global_bool("member") { 0.9 } else { 1.0 };
            let total = qty * unit * discount;
            let cur = script_global_text("currency");
            print(f"computed {total} {cur}");
            total
        }
    """;

    match engine.eval(script) {
        ScriptResult.Ok(ScriptValue.Float(total)) => {
            assert(total > 44.9 && total < 45.1);
            let output: Text = engine.stdout();
            assert(output.contains("USD"));
        }
        _ => panic("pricing script failed"),
    }
}

fn main() {
    evaluate_pricing();
}
```

### ホストコールバックの登録（`register`） {#registering-host-callbacks-register}

`Engine.register(name, callback)` は `fn(Int) -> Int` を受け取ります。登録されたクロージャは、ネストされたクロージャを含め、キャプチャした環境およびレキシカルなジェネリック引数を保持します。登録によって呼び出し可能な値（callable value）が保持され、単なるベア関数識別子に平坦化されることはありません。

```verum
mount core.script.{Engine, ScriptResult, ScriptValue};

fn run_with_callback() {
    let engine = Engine.new();
    let multiplier = 10;
    engine.register("scale", |x: Int| -> Int { x * multiplier });

    let script = """
        mount core.intrinsics.runtime.scripting.script_host_call_int;
        fn main() -> Int {
            script_host_call_int("scale", 7)
        }
    """;

    match engine.eval(script) {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 70),
        _ => panic("callback script failed"),
    }
}

fn main() {
    run_with_callback();
}
```

コールバックはその生成元のホストインタプリタおよびモジュールに紐付けられます。外部のホスト、期限切れのホスト、またはホストのリセットによってその権限は無効化され、コールバックの失敗はスクリプト評価を通じて呼び出し元へ伝播します。エンジン操作は、排他的な実行リースを伴うチェック済みインタプリタ所有ハンドルを使用するため、古いハンドルやアクティブなエンジンへの再入アクセスは拒否されます。

### 名前付き関数の呼び出し（`call` および `call_args`） {#calling-named-functions-call-and-callargs}

```verum
mount core.script.{Engine, ScriptResult, ScriptValue};

fn invoke_named_entries() {
    let engine = Engine.new();
    let source = """
        mount core.intrinsics.runtime.scripting.script_global_int;
        fn add_offset() -> Int { script_global_int("base") + 5 }
        fn add_pair(a: Int, b: Int) -> Int { a + b }
    """;

    // ホストグローバル + call() 経由でデータを渡します。
    engine.set_int("base", 37);
    match engine.call(source, "add_offset") {
        ScriptResult.Ok(ScriptValue.Int(v)) => assert_eq(v, 42),
        _ => panic("call failed"),
    }

    // call_args() 経由で位置スカラー引数を渡します。
    match engine.call_args(source, "add_pair", List.from([19, 23])) {
        ScriptResult.Ok(ScriptValue.Int(v)) => assert_eq(v, 42),
        _ => panic("call_args failed"),
    }
}
```

### 1 回コンパイルセッションおよびマルチスクリプトセッション（`load`、`link`、`link2`） {#compile-once-and-multi-script-sessions-load-link-link2}

`Engine.eval`、`call`、および `call_args` は呼び出しごとにソースをコンパイルします。1 回だけコンパイルして、`Session.call` 呼び出し間で関数が 1 つのヒープを共有する `Session` を得るには `load`、`link2`、または `link` を使用してください。リンクが失敗した場合は、`engine.last_error()` と `engine.last_error_kind()` でコンパイル／リンク診断情報を確認してください。

```verum
mount core.script.{Engine, ErrorKind, ScriptResult, ScriptValue};

fn run_session() {
    let engine = Engine.new();

    // 単一スクリプトを 1 回コンパイル:
    let single = engine.load("fn ping() -> Int { 1 } fn pong() -> Int { 2 }");
    assert(engine.last_error_kind() is ErrorKind.NoError);
    match single.call("pong") {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 2),
        _ => panic(f"session call failed: {engine.last_error()}"),
    }

    // 2 つのスクリプトを 1 つの共有セッションへリンク:
    let mod_a = "fn base_rate() -> Int { 15 }";
    let mod_b = "fn doubled() -> Int { base_rate() * 2 }";
    let linked = engine.link2(mod_a, mod_b);
    match linked.call("doubled") {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 30),
        _ => panic(f"link2 failed: {engine.last_error()}"),
    }

    // 任意のプラグインスクリプトリスト:
    let plugins = engine.link(List.from([
        "fn step_one() -> Int { 10 }",
        "fn step_two() -> Int { step_one() + 5 }",
    ]));
    match plugins.call("step_two") {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 15),
        _ => panic(f"link failed: {engine.last_error()}"),
    }
}
```

### 永続マルチ評価環境（`World.new` および `World.eval`） {#persistent-multi-eval-environments-world-new-and-world-eval}

`World` は、個別の `World.eval` 呼び出しを跨いで共有のキー／バリューテーブルとヒープを保持します。あるスクリプトが `script_set_int` / `script_set_text`（あるいは `script_set_bool`、`script_set_float`、`script_set_list`、`script_set_map`）経由で値を書き込み、後続のスクリプトが `script_global_*` 経由でそれを読み戻します。

```verum
mount core.script.{World, ScriptResult, ScriptValue};

fn run_shared_world() {
    let world = World.new();

    let producer = """
        mount core.intrinsics.runtime.scripting.{script_set_int, script_set_text};
        fn main() -> Int {
            script_set_int("counter", 99);
            script_set_text("label", "ready");
            1
        }
    """;

    let consumer = """
        mount core.intrinsics.runtime.scripting.{script_global_int, script_global_text};
        fn main() -> Text {
            let n = script_global_int("counter");
            let tag = script_global_text("label");
            f"{tag}:{n}"
        }
    """;

    let _ = world.eval(producer);
    match world.eval(consumer) {
        ScriptResult.Ok(ScriptValue.Text(s)) => assert_eq(s, "ready:99"),
        _ => panic("world consumer failed"),
    }
}

fn main() {
    run_shared_world();
}
```

## スクリプト側のホスト組み込み関数（`core.intrinsics.runtime.scripting`） {#script-side-host-intrinsics-core-intrinsics-runtime-scripting}

`Engine` または `World` 内で実行されるスクリプトは、`core.intrinsics.runtime.scripting` で宣言されたスクリプト側の組み込み関数を通じてホストまたは共有ワールドと通信します。

| 組み込み関数 | シグネチャ | 挙動 |
| --- | --- | --- |
| `script_global_kind` | `fn(name: Text) -> Int` | ホスト／共有グローバルの動的種別タグ（`0` Nil/不在、`1` Bool、`2` Int、`3` Float、`4` Text、`5` List、`6` Map、`7` その他） |
| `script_global_int` | `fn(name: Text) -> Int` | `Int` グローバルを読み取ります（不在または型不一致時は `0`） |
| `script_global_text` | `fn(name: Text) -> Text` | `Text` グローバルを読み取ります（不在時は `""`） |
| `script_global_bool` | `fn(name: Text) -> Bool` | `Bool` グローバルを読み取ります（不在または型不一致時は `false`） |
| `script_global_float` | `fn(name: Text) -> Float` | `Float` グローバルを読み取ります（不在または型不一致時は `0.0`） |
| `script_global_list<T>` | `fn(name: Text) -> List<T>` | ホスト／ワールドの `List<T>` をスクリプトヒープ上に再構築します |
| `script_global_map<K: Hash + Eq, V>` | `fn(name: Text) -> Map<K, V>` | ホスト／ワールドの `Map<K, V>` をスクリプトヒープ上に再構築します |
| `script_set_int` | `fn(name: Text, value: Int)` | 共有グローバルテーブルへ `Int` を書き込みます |
| `script_set_text` | `fn(name: Text, value: Text)` | 共有グローバルテーブルへ `Text` を書き込みます |
| `script_set_bool` | `fn(name: Text, value: Bool)` | 共有グローバルテーブルへ `Bool` を書き込みます |
| `script_set_float` | `fn(name: Text, value: Float)` | 共有グローバルテーブルへ `Float` を書き込みます |
| `script_set_list<T>` | `fn(name: Text, value: List<T>)` | 共有グローバルテーブルへ `List<T>` を共有します |
| `script_set_map<K: Hash + Eq, V>` | `fn(name: Text, value: Map<K, V>)` | 共有グローバルテーブルへ `Map<K, V>` を共有します |
| `script_host_call_int` | `fn(name: Text, arg: Int) -> Int` | ホストに登録された `fn(Int) -> Int` コールバックを呼び出します（未登録時は `0`） |

## コンパイラフック、ネイティブ挙動、および値の境界 {#compiler-hook-native-behavior-and-value-boundaries}

### コンパイラフックの要件 {#compiler-hook-requirement}

`Engine` はホストにインストールされたコンパイラフック（Verum CLI、REPL、および `verum_compiler` をリンクする任意のホストに存在）を通じてソース文字列をコンパイルし、VBC インタプリタで実行します。このフックがない場合、ソースの評価は `ErrorKind.Unavailable` で失敗します。

低レベルの `core.intrinsics.runtime.scripting` サーフェスを直接使用するストリップ済みネイティブ実行可能ファイルでは、`script_engine_eval` は `script_outcome_is_ok` が `false` となるアウトカムを返し、エンジン上の `script_engine_last_error_kind` は `4`（`ErrorKind.Unavailable`）を返します。失敗したアウトカムはエンジンが解放された後も読み取り可能なまま残ります。各アウトカムは `script_outcome_free` で、各エンジンは `script_engine_free` で解放してください。期限切れのハンドルや種類の異なるハンドルを渡すと実行時エラーが発生します。

### アフィンハンドルと検証範囲 {#affine-handles-and-validation-scope}

`Engine`、`Session`、および `World` はそれぞれネイティブハンドルを排他所有し、`Drop` 時に決定論的に解放できるよう `affine` として宣言されています。現在、チェック済みハンドルレジストリは `Engine` をカバーしており、`Session`、`World`、および生のアウトカムハンドルには規律あるライフタイム管理を必要とする生ポインタパスが残っています。

### 値のマーシャリングとケイパビリティ制限 {#value-marshaling-and-capability-limits}

- ホストコールバックは生成元のホストインタプリタ状態に対して実行され、スクリプト評価は独自のインタプリタ状態内で実行されます。境界を越える値は、無関係なインタプリタ間で生ポインタを共有するのではなくマーシャリングされます。
- `Engine.call_args` は自己完結したスカラー引数をサポートしています。`Text`、`List`、および `Map` 値は `set_text`、`set_list`、および `set_map` 経由で渡してください（スクリプト側では `script_global_*` で読み取ります）。
- ケイパビリティの強制はエントリポイントに依存します。エンジンのアウトカム実行パスはそのケイパビリティポリシー（`ScriptCaps`）をインストールしますが、コンパイル済みセッションやネストされたワールドはその権限を一律には継承しません。インタプリタを再利用するだけでは信頼できないコードに対するサンドボックス分離を確立するには不十分です — [スクリプトの強制制限](/ja/docs/getting-started/script-mode#enforcement-limits)を参照してください。
- [`crates/verum_vbc/tests/script_host_callable.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/script_host_callable.rs) のインタプリタリグレッションテストは、`Engine` ラッパー、キャプチャ付きおよびネストされたジェネリックコールバック、ホストの同一性チェック、コールバック失敗、および古いハンドルをカバーしています。これらはモジュールの完全な適合性、信頼できないスクリプトの分離、またはネイティブとのパリティを確立するものではありません。

## 関連項目 {#see-also}

- [スクリプトモード](/ja/docs/getting-started/script-mode) — shebang、`// /// script` フロントマター、およびコンテンツアドレス指定キャッシュを備えたスタンドアロン `.vr` スクリプト。
- [`core.shell.script`](/ja/docs/stdlib/shell#script) — コマンドラインシェルスクリプト向けの `args`、`arg`、`exit`、`die`、`bootstrap`、および `script_main`。
- [`core.cog`](/ja/docs/stdlib/cog) — `.vbca` アーカイブ検査および cog マニフェスト。
