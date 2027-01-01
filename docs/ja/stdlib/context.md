---
sidebar_position: 1
title: context
description: "スコープ、プロバイダ、レイヤー、10 種類の標準コンテキスト、非同期伝播 — using / provide のランタイム側。"
status: partial
status_detail: "インタープリタ適合性は core.context.{scope,error,provider,random,standard,mod} をカバーしています（選択された provider および mod のケースはデュアルティア検証済み）。レイヤー合成はコンパイラによってローワリングされ、言語適合性スイートでテストされています。"
locale: "ja"
canonicalId: "stdlib/context"
canonicalSha256: "7549254c3448610e"
slug: "/ja/docs/stdlib/context"
---

# `core.context` — 依存性注入プリミティブ {#core-context-dependency-injection-primitives}

言語レベルのコンテキストシステムのランタイム側です。ユーザーは `using [...]` および `provide ... = ... in { ... }` を通じて対話します。ここにある型は、コンパイラがそれらの構文をローワリング（lowering）した先の対象であり、さらにプロバイダ、レイヤー、スコープを構築するための型付き API を提供します。

アンブレラモジュール（`core.context`、Ring 3）はスコープ、プロバイダ、コンテキストエラー、および標準コンテキスト型を再エクスポートします。レイヤー合成はコンパイラによって処理されます。

### リング階層: Ring 0.5 vs Ring 3 {#ring-layering-ring-0-5-vs-ring-3}

標準ライブラリでは、下位リングのモジュールが上位依存を作らずに乱数を要求できるよう、依存関係のない `Random` 契約を他の標準コンテキストから分離しています。

| モジュール | リング | 依存先 | 内容 |
|---|---|---|---|
| `core.context.random` | **Ring 0.5（`contract`）** | 基礎型のみ（`Int`, `Float`, `Bool`, `List<Byte>`） | `Random` コンテキスト契約。`core.math` などの Ring 2 モジュールが `using [Random]` を宣言できるようにします。 |
| `core.context` / `core.context.standard` | **Ring 3（`runtime`）** | `core.time`, `core.io`, `core.tracing`, `core.sys` | `Scope`, `ContextScope`, `ContextError`, `Provider<T>`, `LazyProvider<T>`, `ScopedProvider<T>`、プラットフォーム認識の 9 つの標準コンテキスト、および `core.context.random` からの `Random` の再エクスポート。 |

ユーザー向けガイドについては **[言語 → コンテキストシステム](/ja/docs/language/context-system)** を参照してください。コンパイル時のメタコンテキストについては **[標準ライブラリ → meta](/ja/docs/stdlib/meta)** を参照してください。

## モジュールのステータス {#module-status}

コンテキストサポートは部分的（partial）です。スコープ付きコールバックは同期的に実行されます。コンパイラは、本体内のすべての呼び出しとクリーンアップがサスペンドせずに完了することを証明できない場合、コールバックを拒否することがあります。これには一部のエラー報告パスも含まれます。

また、書き込み後の格納済み参照のライフタイムをコンパイラが確立できない場合、プロバイダが拒否されることがあります。`get_ref()` を通じた読み取りは、現在のキャッシュ値のライフタイム内に収めてください。

## クイックスタート {#quick-start}

```verum
mount core.context.scope.{Scope, ContextScope};
mount core.context.error.ContextError;
mount core.context.provider.Provider;
mount core.context.standard.ContextLogLevel;

fn main() {
    assert(Scope.Request.can_depend_on(Scope.Singleton));
    assert(!Scope.Singleton.can_depend_on(Scope.Request));

    let root = ContextScope.root();
    assert_eq(root.current_depth(), 0);
    let nested = root.enter();
    assert_eq(nested.current_depth(), 1);

    let mut provider = Provider.of(42);
    assert_eq(provider.get(), 42);
    assert_eq(ContextLogLevel.from_severity(ContextLogLevel.Warn.severity()), Maybe.Some(ContextLogLevel.Warn));

    let err = ContextError.NotFound { context_name: "Database" };
    assert(err is ContextError.NotFound { .. });
    print("context quick start ok\n");
}
```

## 2 つのレベルの DI {#two-levels-of-di}

| レベル | 解決タイミング | オーバーヘッド | ユースケース |
|---|---|---|---|
| **静的**（`@injectable` / `inject`） | コンパイル時 | 0 ns | シングルトン、既知のバックエンド |
| **動的**（`context Name` / `provide` / `using`） | タスクローカルスロット | 約 2–30 ns | リクエストスコープ、遅延バインディング、テストでのモック化 |

### 静的 DI と動的 DI の選び方 {#choosing-di-mode}

- テストでフェイクやモックに差し替える場合、状態がリクエストやタスク単位でスコープされる場合、またはライブラリコードを具象実装から疎結合に保ちたい場合は、**動的な `context` + `using [...]` + `provide`** を選択してください。
- リクエストごとの差し替えよりもコンパイル時解決と 0 ns のオーバーヘッドが重要となるプロセス全体のシングルトン（コネクションプール、設定スナップショット、メトリクスレジストリ）には、**静的な `@injectable` + `inject`** を選択してください。
- `using [...]` の背後にあるスレッドローカル／タスクスロットの仕組みについては、[`core.runtime.ctx_bridge`](./runtime.md) を参照してください。

### 静的 — `@injectable` / `inject` {#static-injectable-inject}

```verum
@injectable(Scope.Singleton)
type ConnectionPool is { ... };

fn process(req: Request) {
    let pool: &ConnectionPool = inject ConnectionPool;  // 0 ns — コンパイル時に解決
}
```

### 動的 — `provide` / `using` {#dynamic-provide-using}

```verum
context protocol AppLogger {
    fn info(&self, msg: Text);
}

context protocol AppDatabase {
    fn query(&self, sql: Text) -> Result<Text, Text>;
}

type ConsoleLogger is {};
implement AppLogger for ConsoleLogger {
    fn info(&self, msg: Text) { print(f"[info] {msg}"); }
}

type MemoryDb is {};
implement AppDatabase for MemoryDb {
    fn query(&self, sql: Text) -> Result<Text, Text> { Result.Ok(sql) }
}

type Request is { path: Text };

fn handle(req: Request) -> Result<Text, Text> using [AppLogger, AppDatabase] {
    AppLogger.info(f"handling {req.path}");
    AppDatabase.query("SELECT 1")
}

fn main() {
    provide AppLogger = ConsoleLogger {},
            AppDatabase = MemoryDb {} {
        let res = handle(Request { path: "/health" });
        assert(res is Result.Ok(_));
    }
}
```

---

## スコープ (`scope.vr`) {#scopes-scope-vr}

```verum
public type Scope is
    | Singleton     // プログラムごとに 1 インスタンス
    | Request       // タスクツリーごとに 1 インスタンス
    | Transient;    // 注入箇所ごとに新しいインスタンス
```

### スコープ階層規則 {#scope-hierarchy-rules}

```mermaid
flowchart TD
    S["<b>Singleton</b><br/><i>最長寿命・プログラムごとに 1 つ</i>"]
    R["<b>Request</b><br/><i>タスクツリーごとに 1 つ</i>"]
    T["<b>Transient</b><br/><i>注入箇所ごとに新規生成</i>"]
    S --> R --> T
```

あるスコープは、同等以上の寿命を持つスコープにのみ依存できます。

| 依存する側のスコープ | 依存できる対象 |
|-----------------|---------------|
| `Singleton` | `Singleton` のみ |
| `Request` | `Singleton`、`Request` |
| `Transient` | 任意 |

これに違反するとコンパイル時エラーになります。後述の `ScopeViolation` は実行時の `ContextError` バリアントであり、コンパイラの診断コードとは別個です。

```verum
implement Scope {
    fn can_depend_on(&self, dependency: Scope) -> Bool;
    fn name(&self) -> Text;       // "Singleton" / "Request" / "Transient"
    fn rank(&self) -> Int;        // Singleton=0, Request=1, Transient=2
}

// `provide ... in { ... }` のレキシカルなネストに対する実行時の深さ追跡レコード。
// `root()` は深さ 0 であり、`enter()` は深さ+1 の新しいスコープを返します
// （レシーバ自体は変更しません）。
public type ContextScope is { depth: Int, parent_depth: Int };
implement ContextScope {
    fn root() -> Self;            // depth 0, parent 0
    fn enter(&self) -> Self;      // depth+1, parent = self.depth
    fn current_depth(&self) -> Int;
    fn parent(&self) -> Int;      // 親の深さ（LIFO クリーンアップ用）
}
```

---

## エラー型 (`error.vr`) {#error-type-error-vr}

5 つのバリアントは公開フィールドを持ちます。エラーの説明を取得するには `message()` を呼び出してください。`ContextError` は `Display`、`Debug`、`PartialEq`、および `Eq` を実装しています。

```verum
public type ContextError is
    NotFound { public context_name: Text }
    | NotProvided { public context_name: Text, public function_name: Text }
    | TypeMismatch { public context_name: Text, public expected: Text, public found: Text }
    | CircularDependency { public chain: List<Text> }
    | ScopeViolation { public dependent: Text, public dependency: Text, public dependent_scope: Text, public dependency_scope: Text };
```

`ContextError` は**実行時**エラー型です（コンテキストを解決または提供できない場合に返却／伝播されます）。

| バリアント | 発生条件 |
|---|---|
| `NotFound` | 現在の環境にコンテキストが存在しない |
| `NotProvided` | `using [X]` が宣言されているが、この呼び出しに到達する `provide X` がない |
| `TypeMismatch` | 提供された値の型が宣言されたコンテキスト型と一致しない |
| `CircularDependency` | プロバイダ間の依存関係グラフに循環がある |
| `ScopeViolation` | より長寿命のスコープがより短寿命のスコープに依存している |

これらは、型チェッカが静的な `@injectable` / `using` 解析（`crates/verum_types` 内）に対して出力する**コンパイル時**診断コードとは異なります。すなわち、**E611**（直接）および **E609**（推移的）の*負のコンテキスト（negative-context）* `!Ctx` 違反、**E608**（除外されたコンテキストが使用された）、および **E808**（1 つのスコープ内で同一コンテキストに対して重複して `provide` された）です。これらのコードは `crates/verum_error/src/registry.rs` に定義されており、そちらが権威ある定義元です。実行時の `ContextError` バリアントとこれらのコンパイル時コードの間には 1 対 1 の対応はありません。両者は異なるレイヤーに存在します。

---

## プロバイダ (`provider.vr`) {#providers-provider-vr}

### `Provider<T>` — キャッシュ付き遅延ファクトリ {#provider-lazy-factory-with-caching}

```verum
implement<T: Clone> Provider<T> {
    fn new(factory: fn() -> T) -> Self;   // ファクトリから生成
    fn of(value: T) -> Self;              // 事前計算済みの値から生成
    fn get(@noescape &mut self) -> T;     // 解決（遅延評価、結果をキャッシュ）
    fn get_ref(&mut self) -> &T;          // 解決 + クローンせずに借用
    fn is_resolved(&self) -> Bool;
    fn reset(@noescape &mut self);

    // ファンクタ／モナド合成（先行評価: self を解決してから f を適用）。
    fn map<U: Clone, F: fn(T) -> U>(@noescape &mut self, f: F) -> Provider<U>;
    fn flat_map<U: Clone, F: fn(T) -> Provider<U>>(@noescape &mut self, f: F) -> Provider<U>;
}
```

### `LazyProvider<T>` — 互換エイリアス {#lazyprovider-compatibility-alias}

```verum
public type LazyProvider<T> is Provider<T>;
```

`LazyProvider<T>` は、`core.context.provider` およびアンブレラの `core.context` の双方から再エクスポートされる `Provider<T>` の公開型エイリアスです。`Provider<T>` とまったく同じファクトリ、キャッシュ、およびリセット API を公開します。

`reset()` はプロバイダを未解決状態としてマークします。`Provider.new(factory)` の場合、キャッシュされた値を解放し、次の読み取り時に再度ファクトリを呼び出します。`Provider.of(value)` の場合、与えられた値を保持し、次の読み取り時に再び解決済みとしてマークします。`get()` は所有されたクローンを返します。`get_ref()` を通じて借用された値は、プロバイダをリセットする前に使用を終える必要があります。

`map` / `flat_map` は**先行評価（eager）**です。`self` を解決して（ファクトリを実行して）即座に `f` を適用し、すでに解決済みの `Provider<U>` を返します。派生プロバイダに初めてアクセスされるまで `f` の実行を遅らせる遅延バリアントには環境をキャプチャするクロージャが必要であり、利用できません。

### `ScopedProvider<T>` — スコープ内での提供とクリーンアップ {#scopedprovider-provides-and-cleans-up-in-a-scope}

```verum
public type ScopedProvider<T> is { public slot_id: Int, public value: T };

implement ScopedProvider<T> {
    fn new(slot_id: Int, value: T) -> Self;
    fn run<R>(&self, body: fn() -> R) -> R;  // body の実行中だけ値をインストール
    // 失敗し得る本体: Result が返される前にスロットがポップされるため、
    // Ok と Err の両方でクリーンアップが行われます（`?` による伝播も安全です）。
    fn try_run<R, E>(&self, body: fn() -> Result<R, E>) -> Result<R, E>;
}
```

バインディングを構築するには `ScopedProvider.new` を使用します。ネストされた `run` 呼び出しは同じスロット内の外側の値を一時的にシャドウします。コールバックが返るか、エラーを生成するか、あるいはアンワインドすると、親の値が再び可視になります。スロットブリッジは 1 マシンワードを運びます。整数ペイロードを使用し、各値は提供時と同じ型で取得してください。このインタフェースを通じたオブジェクトの一般的な所有権移譲はサポートされていません。

### ランタイムアクセサ {#runtime-accessors}

これらは、`using [Logger]` 内部における `Logger.info(...)` のような呼び出しに対してコンパイラが出力するものです。

```verum
get_context<T>(slot_id: Int) -> Maybe<T>       // O(1) スロット読み取り、約 2 ns
has_context(slot_id: Int) -> Bool
```

言語のコンテキストブリッジはランタイムスロットを使用します。`core.runtime.env.CapabilityContext` を明示的に構築するアプリケーションは、独自のバインディングテーブルを持ちます。

---

## `Layer` — 宣言的ワイヤリング (`layer.vr`) {#layer-declarative-wiring-layer-vr}

レイヤーはモジュール化されたアプリケーション組み立てのために複数の `provide` バインディングをグループ化します。コンパイラはレイヤー間の依存関係を解決し、最適な初期化順序を生成します。

```verum
layer DatabaseLayer {
    provide ConnectionPool = ConnectionPool.new(
        Config.get_or("database.url", "postgres://localhost/app"));
    provide QueryExecutor = QueryExecutor.new(ConnectionPool);
    provide Migrations = Migrations.new(ConnectionPool);
}

layer LoggingLayer {
    provide Logger = ConsoleLogger.new(Config.get_or("log.level", "info"));
    provide Metrics = PrometheusMetrics.new();
}
```

:::note{title="レイヤー名はアプリケーション固有であり、コンテキストはライブラリ側の定義です"}
`core/context/standard.vr` は 9 つのコンテキスト — `Logger`、`Database`、`Auth`、`Config`、`Cache`、`Metrics`、`Tracer`、`Clock`、`FileSystem` — を宣言しており、`layer` は実在する構文（`grammar/verum.ebnf` の `layer_def`）です。この例でそれらにバインドしているものはユーザー側の定義であり、`QueryExecutor`、`Migrations`、`PrometheusMetrics`、および `ConsoleLogger` は `core/` には存在しません。レイヤーはまさに独自の名前を付けるための場所です。

```verum
// core ではなくアプリケーションによって宣言される型。
type QueryExecutor is {};
type Migrations is {};
type PrometheusMetrics is {};
```
:::

`+` で合成します（左から右へ評価され、コンパイラがコンパイル時に依存順序を解決し循環を検出します）。

```verum
layer AppLayer = DatabaseLayer + LoggingLayer;

fn main() {
    provide AppLayer;   // 依存順にすべての `provide` を展開
    run_server();
}
```

:::note{title="ドキュメント専用モジュール"}
`core/context/layer.vr` には **Verum の型が一切含まれていません** — `layer { … }` と `layer A = B + C;` は*コンパイラ*構文（文法の `layer_def` / `layer_expr`）であり、`crates/verum_compiler` 内でローワリングされます。標準ライブラリにランタイムの `Layer.new().with_singleton(...).run(...)` ビルダー型は存在せず、値レベルの `Layer` ビルダーは現在提供されていません（[`core-tests/context/layer`](https://github.com/verum-lang/verum/tree/main/core-tests/context/layer) を参照してください）。
:::

---

## 10 種類の標準コンテキスト {#the-10-standard-contexts}

10 種類すべてが純粋な注入可能コンテキスト（`public context Name { ... }`、`self` パラメータなし — 二重種別の `context protocol` 宣言とは区別されます）として宣言されています。それぞれ同じパターンに従います。`using [Name]` で宣言し、`provide Name = impl` で提供します。

9 つは `core/context/standard.vr` で宣言されており、`Random` は `core/context/random.vr` にあります。

### `Logger` — 構造化ロギング（9 メソッド） {#logger-structured-logging-9-methods}

```verum
context Logger {
    fn log(level: ContextLogLevel, message: Text);
    fn log_record(record: ContextLogRecord);
    fn is_enabled(level: ContextLogLevel) -> Bool;
    fn trace(message: Text);
    fn debug(message: Text);
    fn info(message: Text);
    fn warn(message: Text);
    fn error(message: Text);
    fn fatal(message: Text);
}
```

`ContextLogLevel` はコンテキストシステムにおけるログ重要度（`Trace | Debug | Info | Warn | Error | Fatal` であり、`PartialEq`、`Eq`、`Ord`、`Clone`、`Copy`、`Debug`、および `Display` を実装しています）であり、`core.base.log.LogLevel`（`Fatal` を持たない）とは別個です。この重複は意図的なものであり、対象読者とバリアント集合が異なります。

```verum
implement ContextLogLevel {
    fn severity(&self) -> Int;                          // 0=Trace .. 5=Fatal
    fn name(&self) -> Text;                             // "TRACE" .. "FATAL"
    fn is_enabled(&self, min: ContextLogLevel) -> Bool; // severity >= min
    fn from_severity(n: Int) -> Maybe<ContextLogLevel>; // severity() の逆関数
}
```

`from_severity` は `0..=5` の範囲で `severity()` と往復変換し（`from_severity(l.severity()) == Some(l)`）、範囲外の序数に対しては `Maybe.None` を返します。レベルを序数としてシリアライズする場合（たとえば Prometheus ラベルなど）に便利です。

`ContextLogRecord` は `Logger.log_record` 向けの構造化メタデータを運び、`Debug` および `Display` を実装しています。

| フィールド | 型 | 説明 |
|---|---|---|
| `level` | `public level: ContextLogLevel` | 重要度レベル（`Trace`..`Fatal`）。 |
| `message` | `public message: Text` | 人間可読なログメッセージ。 |
| `target` | `public target: Text` | サブシステムまたはモジュールのターゲットラベル。 |
| `timestamp` | `public timestamp: SystemTime` | レコードのウォールクロックタイムスタンプ。 |
| `fields` | `public fields: List<(Text, Text)>` | ログエントリに付与される順序付きキー・値ペア。 |

### `Database` — リレーショナルアクセス（6 メソッド） {#database-relational-access-6-methods}

```verum
context Database {
    fn query(sql: Text, params: List<Text>) -> Result<QueryResult, Text>;
    fn execute(sql: Text, params: List<Text>) -> Result<Int, Text>;
    fn begin() -> Result<(), Text>;
    fn commit() -> Result<(), Text>;
    fn rollback() -> Result<(), Text>;
    fn is_connected() -> Bool;
}
```

`QueryRow` および `QueryResult` は表形式のクエリ結果を運びます（どちらも `Debug` と `Display` を実装しています）。

| 型 | メンバー | シグネチャ / 型 | 説明 |
|---|---|---|---|
| `QueryRow` | `columns` | `public columns: List<Text>` | 結果順のカラム名。 |
| `QueryRow` | `values` | `public values: List<Maybe<Text>>` | セル値（`Maybe.None` は SQL の `NULL` を表現）。 |
| `QueryRow` | `get` | `fn get(&self, column: &Text) -> Maybe<&Text>` | `column` に一致する最初のカラムの値を借用します。欠落または `NULL` の場合は `Maybe.None` を返します。 |
| `QueryRow` | `get_index` | `fn get_index(&self, index: Int) -> Maybe<&Text>` | `index` 位置の値を借用します。範囲外または `NULL` の場合は `Maybe.None` を返します。 |
| `QueryResult` | `rows` | `public rows: List<QueryRow>` | `Database.query` が返す実体化された行群。 |
| `QueryResult` | `rows_affected` | `public rows_affected: Int` | ステートメントによって変更された行数。 |

### `Auth` — 認証と認可（4 メソッド） {#auth-authentication-authorisation-4-methods}

```verum
context Auth {
    fn current_user() -> Maybe<AuthUser>;
    fn is_authenticated() -> Bool;
    fn has_permission(permission: Text) -> Bool;
    fn has_role(role: Text) -> Bool;
}
```

`AuthUser` は認証済みプリンシパルを表します（`Debug` と `Display` を実装しています）。

| メンバー | シグネチャ / 型 | 説明 |
|---|---|---|
| `id` | `public id: Text` | 安定したプリンシパル識別子。 |
| `name` | `public name: Text` | 認証済みユーザーの表示名。 |
| `roles` | `public roles: List<Text>` | 割り当てられた認可ロール。 |
| `has_role` | `fn has_role(&self, role: &Text) -> Bool` | `roles` に `role` が含まれていれば `true` を返します。 |

### `Config` — アプリケーション設定（5 メソッド） {#config-application-configuration-5-methods}

```verum
context Config {
    fn get(key: Text) -> Maybe<Text>;
    fn get_int(key: Text) -> Maybe<Int>;
    fn get_bool(key: Text) -> Maybe<Bool>;
    fn get_or(key: Text, default: Text) -> Text;
    fn has(key: Text) -> Bool;
}
```

### `Cache` — キー・バリューキャッシュ（5 メソッド） {#cache-key-value-caching-5-methods}

```verum
context Cache {
    fn get(key: Text) -> Maybe<Text>;
    fn set(key: Text, value: Text, ttl: Maybe<Duration>);
    fn delete(key: Text) -> Bool;
    fn exists(key: Text) -> Bool;
    fn clear();
}
```

### `Metrics` — カウンタ、ゲージ、ヒストグラム（5 メソッド） {#metrics-counters-gauges-histograms-5-methods}

```verum
context Metrics {
    fn increment(name: Text);
    fn increment_by(name: Text, amount: Float);
    fn gauge(name: Text, value: Float);
    fn histogram(name: Text, value: Float);
    fn timing(name: Text, duration_ms: Int);
}
```

### `Tracer` — 分散トレーシング（5 メソッド） {#tracer-distributed-tracing-5-methods}

```verum
context Tracer {
    fn start_span(name: Text) -> core.tracing.span.Span;
    fn end_span(span: core.tracing.span.Span);
    fn add_attribute(key: Text, value: Text);
    fn add_event(name: Text);
    fn current_trace_id() -> Maybe<Text>;
}
```

### `Clock` — テスト可能な時刻（3 メソッド） {#clock-testable-time-3-methods}

```verum
context Clock {
    fn now() -> Instant;
    fn system_time() -> SystemTime;
    fn sleep(duration: Duration);
}
```

モック可能です。テストでは `provide Clock = FakeClock.at(epoch())` のように記述します。

### `Random` — テスト可能な乱数（5 メソッド、Ring 0.5） {#random-testable-randomness-5-methods-ring-0-5}

下位の数値ライブラリが `core.time` や `core.io` を引き込まずに `Random` に依存できるよう、`core.context.random`（Ring 0.5）で定義されており、`core.context.standard` と `core.context` によって再エクスポートされます。

```verum
context Random {
    fn int(max: Int) -> Int;
    fn int_range(min: Int, max: Int) -> Int;
    fn float() -> Float;
    fn bytes(count: Int) -> List<Byte>;
    fn bool() -> Bool;
}
```

### `FileSystem` — テスト可能なファイル操作（8 メソッド） {#filesystem-testable-file-operations-8-methods}

```verum
context FileSystem {
    fn read_text(path: Text) -> Result<Text, Text>;
    fn read_bytes(path: Text) -> Result<List<Byte>, Text>;
    fn write_text(path: Text, content: Text) -> Result<(), Text>;
    fn write_bytes(path: Text, content: List<Byte>) -> Result<(), Text>;
    fn exists(path: Text) -> Bool;
    fn remove(path: Text) -> Result<(), Text>;
    fn list_dir(path: Text) -> Result<List<Text>, Text>;
    fn create_dir(path: Text) -> Result<(), Text>;
}
```

---

## 非同期伝播規則 {#async-propagation-rules}

タスクがスポーンまたはサスペンドするとき、そのコンテキストスタックはどうなるでしょうか？

| イベント | 振る舞い |
|---|---|
| `spawn task` | 子タスクは親のコンテキストスタックをクローンする |
| `.await` | サスペンションをまたいでコンテキストスタックが保持される |
| ジェネレータ `yield` / 再開 | `yield` 時にスタックのスナップショットが撮られ、再開時に復元される |
| チャネル `send` / `recv` | 伝播**しない** — チャネルはデータのパイプである |
| `nursery { spawn ... }` | 各子は nursery のスタックを継承する |
| `provide X = v in { ... }` | ブロック内で `v` がインストールされ、終了時にアンバインドされる |

`runtime.ctx_bridge` 内で `env_ctx_get`、`env_ctx_set`、`env_ctx_end` を通じて実装されています。

---

## 負のコンテキストと変換されたコンテキスト {#negative-and-transformed-contexts}

`using [...]` の高度な形式です。

```verum
// 負のコンテキスト — このスコープ内で IO を明示的に禁止する
fn pure_compute() using [!IO] { ... }

// 変換されたコンテキスト — ケイパビリティを減衰（制限）する
fn audit() using [Database.readonly()] { ... }

// 条件付きコンテキスト — cfg フラグが設定されている場合のみ要求する
fn optionally_log() using [Logger if cfg.debug] { ... }

// エイリアス付きコンテキスト — 同じ型の複数のコンテキスト
fn forward(msg: Msg) using [Database as primary, Database as replica] { ... }
```

負のコンテキストはコンパイル時に強制されます。`using [!IO]` を宣言する関数は、`using` 句に `IO` を含む関数を推移的に呼び出すことができません。違反すると **E611**（直接）または **E609**（推移的）が発生します。

---

## CapabilityContext の内部構造 {#capabilitycontext-internals}

`core.runtime.env.CapabilityContext` は番号付きスロット用のテーブルと、`TypeId` をキーとする第 2 のテーブルを所有します。各エントリは型付きの `CapabilityLoan` を借用します。ホルダとその元の値は、すべての読み取りを通じて生存し続ける必要があります。

```verum
public type CapabilityContext is {
    slots: Map<Int, CapabilityBinding>,
    dynamic_ctx: Map<TypeId, CapabilityBinding>,
};
```

### フォーク意味論 {#fork-semantics}

`parent.fork()` は両方のテーブルをコピーします。子に対して `provide(&loan)` を呼び出すと、新しいバインディングを持つ子が返されます。`get<T>()` は型付きの動的エントリを読み取り、`get_slot<T>(slot)` は `set_slot` でインストールされたエントリを読み取ります。要求された型が一致しない場合は `Maybe.None` になります。親は自身のバインディングを保持します。[具体例](/ja/docs/stdlib/runtime#execution-environment-runtime-env)では、親と子を通じて 2 つの異なるクォータを読み取っています。

---

## 相互参照 {#cross-references}

- **[言語 → コンテキストシステム](/ja/docs/language/context-system)** — ユーザーレベルの公開インタフェース。
- **[言語 → コンテキストシステム → メタコンテキスト](/ja/docs/language/context-system#meta-contexts-the-compile-time-mirror)** — コンパイル時のミラー。
- **[標準ライブラリ → meta](/ja/docs/stdlib/meta)** — 14 種類のメタケイパビリティコンテキスト。
- **[標準ライブラリ → runtime](/ja/docs/stdlib/runtime)** — `ExecutionEnv`、`ctx_bridge`。
- **[アーキテクチャ → 実行環境](/ja/docs/architecture/execution-environment)** — 4 つの柱がどのように合成されるか。
