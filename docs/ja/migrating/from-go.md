---
sidebar_position: 3
title: Go からの移行
description: "Go 開発者向け — イディオムを Verum へマッピングします。"
locale: "ja"
canonicalId: "migrating/from-go"
canonicalSha256: "db85ac330a147445"
slug: "/ja/docs/migrating/from-go"
---

# Go からの移行 {#migrating-from-go}

Go と Verum は、小さなコアと明示的な依存関係を好むという設計思想を共有しています。
Verum は型システムの軸でさらに踏み込んでいます（ジェネリクスは第一級であり、
直和型は本物の機能として備わっており、エラーは値でありつつさらに洗練されています）。

:::tip{title="Go 開発者が最初に遭遇しやすい 5 つのコンパイルエラー"}
1. **文字列リテラルと `&Text`（`E400`）:** `"hello"` の型は `Text` です。関数が `&Text` を期待する場合は `&"hello"` を渡してください。
2. **暗黙のゼロ値や `nil` がない:** すべてのレコードフィールドを明示的に初期化し、値の不在は `Maybe<T>`（`Maybe.Some(v)` / `Maybe.None`）で表現します。
3. **予約された短い識別子（`E071`）:** `view`、`checked`、`is`、`match` などの名前はローカル変数識別子として使用できません。
4. **明示的なエラーと依存関係のシグネチャ:** `Result<T, E>` に対して `?` でエラーを伝播させ、隠れたグローバル変数ではなく `using [Logger, Database]` で実行時依存関係を宣言します。
5. **テストと検証:** `@test` 関数を `tests/*.vr` に配置し（`verum test`）、`verum verify` を実行して篩型や契約節を証明します。
:::

## クイックスタート {#quick-start}

この例を実行して、Verum の直和型、`Result<T, E>`、および網羅的な `match` を Go の `(T, error)` 戻り値と比較してみましょう。

```verum
/// Sum types, `Result`, and pattern matching replacing Go's `(T, error)` pairs and sentinel errors.
type ParseErr is Empty | OutOfRange(Int);

fn validate_port(port: Int) -> Result<Int, ParseErr> {
    if port == 0 {
        return Result.Err(ParseErr.Empty);
    }
    if port < 1 || port > 65535 {
        return Result.Err(ParseErr.OutOfRange(port));
    }
    Result.Ok(port)
}

fn main() {
    let ok = validate_port(8080);
    let bad = validate_port(70000);
    assert(bad is Result.Err(ParseErr.OutOfRange(70000)));
    match ok {
        Result.Ok(port) => {
            assert_eq(port, 8080);
            print(f"validated port={port}");
        }
        Result.Err(_) => panic("unexpected error"),
    }
}
```

## クイックリファレンス {#quick-reference}

| Go | Verum |
|---|---|
| `type Foo struct { X int }` | `type Foo is { x: Int };` |
| `type Foo interface { Bar() }` | `type Foo is protocol { fn bar(&self); };` |
| `type MyInt int`（名前付き型） | `type MyInt is (Int);`（newtype） |
| `[]T`（スライス） | `List<T>` — 動的配列；`&[T]` は借用スライス |
| `[N]T`（配列） | `[T; N]` |
| `map[K]V` | `Map<K, V>` |
| `chan T`（バッファ付き） | `let (tx, rx) = bounded<T>(N)` |
| `chan T`（バッファなし） | 最も近いのは `bounded<T>(1)` — 容量は正の値でなければなりません |
| `go f()` | `spawn f()` |
| `select { case ... }` | `select { v = arm.await => ... }`（キーワード式） |
| `sync.Mutex`, `sync.RWMutex` | `Mutex<T>`, `RwLock<T>` |
| `sync.WaitGroup` | `WaitGroup` |
| `sync.Once` | `Once`, `OnceLock<T>` |
| `ctx.Done()` | `nursery` によるタスクのキャンセル |
| `defer` | `defer`（同じ）；さらにエラー時のみのクリーンアップ用に `errdefer` |
| `panic` / `recover` | `try` 内の `panic` / `recover` ブロック |
| `func f() (int, error)` | `fn f() -> Result<Int, Error>` |
| `if err != nil { return err }` | `?` 演算子 |
| `errors.Is` / `errors.As` | エラーの直和型に対するパターンマッチング |
| `fmt.Printf("x=%d", x)` | `print(f"x={x}")` |
| `fmt.Sprintf(...)` | `f"..."` フォーマットリテラル |
| `import "foo/bar"` | `mount foo.bar` |
| `package foo` | ディレクトリ構造によって決定されるモジュールパス |
| `unsafe.Pointer` | `&unsafe T` または `*const Byte` |

---

## 構造体とインターフェース {#structs-interfaces}

```go
// Go
type User struct {
    ID    int
    Name  string
    Email string
}

type Stringer interface {
    String() string
}

func (u User) String() string {
    return fmt.Sprintf("User(%d, %s)", u.ID, u.Name)
}
```

```verum
// Verum
type User is { id: Int, name: Text, email: Text };

type Stringer is protocol { fn to_string(&self) -> Text; };

implement Stringer for User {
    fn to_string(&self) -> Text {
        f"User({self.id}, {self.name})"
    }
}
```

**明示的な `implement`** — Verum はメソッドセットの形状によって暗黙的にインターフェースを満たすことはしません。これによりタイプミスを防ぎ、意図を文書化し、ツーリングを劇的に高速化できます。

---

## 直和型（Go に欠けているもの） {#sum-types-the-thing-go-lacks}

Go では、タグ付き共用体をインターフェースや `interface{}` のペイロードで模倣します。Verum では第一級の機能です。

```verum
type Shape is
    | Circle { radius: Float }
    | Rectangle { w: Float, h: Float };

fn area(s: Shape) -> Float {
    match s {
        Shape.Circle { radius }     => 3.14 * radius * radius,
        Shape.Rectangle { w, h }    => w * h,
    }
}
```

マッチは**網羅的**です — コンパイラは網羅的でない `match` を拒否します。

---

## ゴルーチン → タスク {#goroutines-tasks}

```go
go func() { work() }()
```

```verum
spawn async { work() };
```

`spawn` は `.await` 可能な `JoinHandle<T>`（値 1 個分のバッファ付き Go チャネルのようなもの）を返し、値とパニック情報の両方を回収できます。

### 構造化並行性 {#structured-concurrency}

これが最大のアップグレードです。Go の `go f()` は投げっぱなし（fire-and-forget）のセマンティクスですが、Verum の `nursery` はタスクの生存期間をスコープ化します。

```verum
async fn do_all(items: &List<T>) -> List<U> {
    nursery {
        let handles = items.iter()
            .map(|x| spawn process(x.clone()))
            .collect();
        join_all(handles).await
    }
    // ^ 保証: この時点ですべての spawn されたタスクが完了しています。
}
```

「コンテキストの引き回し（context plumbing）」は不要です — キャンセルは nursery スコープを通じて自動的に伝播します。

---

## チャネル {#channels}

```go
ch := make(chan int, 10)
go func() { ch <- 42 }()
val := <-ch
```

```verum
let (tx, mut rx) = bounded<Int>(10);
spawn { tx.send(42).unwrap(); };
let val = rx.recv().unwrap();
```

Go とは異なり、ブロッキング形式とサスペンド形式は**異なるメソッド**になっています — 暗黙的に非同期になるものは何もありません。`send` / `recv` は Go のチャネル操作がゴルーチンをブロックするのと同じようにスレッドをブロックします。代わりにエグゼキュータへ制御を譲る形式が `send_async(v).await` と `recv_fut().await` です。

```verum
spawn async move { tx.send_async(42).await.unwrap(); };
let val = rx.recv_fut().await.unwrap();
```

コンストラクタ一覧：

- MPSC — 有界が `bounded<T>(N)`、無界が `channel<T>()` です。どちらも `(Sender<T>, Receiver<T>)` を返します。`bounded_channel` と `unbounded_channel` はエイリアスです。
- ファンアウト — `broadcast_channel<T>(N)` は `(BroadcastSender<T>, BroadcastReceiver<T>)` を返し、`tx.subscribe()` で追加のレシーバを取得できます。
- 1 回限り — `oneshot<T>()` は `(OneshotSender<T>, OneshotReceiver<T>)` を返します。

### `select` {#select}

```go
select {
case v := <-ch1: handle(v)
case v := <-ch2: handle(v)
case <-time.After(5 * time.Second): timeout()
}
```

```verum
select {
    v = rx1.recv_fut().await => handle(v),
    v = rx2.recv_fut().await => handle(v),
    _ = sleep(5.secs()).await => timeout(),
}
```

---

## 値としてのエラー {#errors-are-values}

`err != nil` は不要です。`Result<T, E>` を使います：

```go
// Go
file, err := os.Open(path)
if err != nil {
    return err
}
defer file.Close()
```

```verum
// Verum
let file = File.open(path)?;
// file はスコープの終わりで自動的にドロップ（クローズ）されます。
```

`?` が伝播処理を行います。エラー発生時に実行したくないリソースクリーンアップには `defer` を、エラー時のみのクリーンアップには `errdefer` を使います。

---

## エラー型 {#error-types}

```go
// Go: 文字列型または型スイッチ
if errors.Is(err, ErrNotFound) { ... }
```

```verum
// Verum: エラー直和型に対する match
match result {
    Result.Err(Error.NotFound(path))   => handle_not_found(path),
    Result.Err(Error.PermissionDenied) => handle_denied(),
    Result.Err(e)                      => handle_other(e),
    Result.Ok(value)                   => use_value(value),
}
```

---

## ジェネリクス {#generics}

Go のジェネリクス（1.18 以降）は Verum とよく似ています。違いは以下のとおりです：

- 境界構文：`T Comparable` → `T: Eq + Ord`。
- 否定境界：`T: Send + !Sync` — Go には相当するものがありません。
- 高カインド型：`<F<_>: Functor>` — Go には相当するものがありません。
- 関連型：Verum では第一級の機能です。

---

## パッケージ {#packages}

| Go | Verum |
|---|---|
| `package foo` | 暗黙的 — ディレクトリによって決定されます |
| `import "foo/bar"` | `mount foo.bar` |
| `init()` 関数 | `main()` から明示的な初期化関数を呼び出す（または遅延 `OnceLock<T>`） |
| `go.mod` | `Verum.toml`（`verum.toml` も受理） |
| `go.sum` | `Verum.lock` |
| `go mod tidy` | `verum deps` / `verum build` 時のロックファイル解決 |
| `go get example.com/pkg` | `verum deps add pkg` |
| `go test` | `verum test` |
| `go build` | `verum build` |

Cog（Verum のパッケージ）は孤児ルール（orphan rule）に従います：実装はプロトコルまたは実装対象の型のいずれかを定義している cog に配置する必要があります。複数の cog をまたぐ接着コードには newtype ラッパーを使用してください。デフォルトの `strict` コヒーレンスでは、`@specialize` のない重複実装は `error<E405>` で拒否されます。重複しない孤児実装は現在 `[coherence]` 警告を出力します。

---

## `nil` は存在しません {#no-nil}

`nil` は存在しません。オプショナルな値には `Maybe<T>` を使用します：

```verum
type User is { id: Int, name: Text, manager: Maybe<Heap<User>> };

match user.manager {
    Maybe.Some(m) => print(f"manager: {m.name}"),
    Maybe.None    => print("top-level"),
}
```

設計上、`nil` ポインタのデリファレンスは起きません。

---

## パフォーマンス {#performance}

- **CBGR（ケイパビリティ付き世代参照）の参照（設計予算 `< 15 ns`、通常はチェック 1 回あたり数ナノ秒台前半）** は、Go の境界チェックとほぼ同じコストであり、参照カウントのインクリメントよりはるかに高速です。エスケープ解析により、`&checked T` に昇格できる参照からはチェックが完全に除去されます。
- 積極的な最適化を伴う **LLVM 経由のネイティブバイナリ** — ネイティブ C との同等性能を目標としています。
- **GC なし。** RAII + CBGR によるメモリ管理のため、GC ポーズは発生しません。
- **`Mutex<T>` は OS ベース（futex）**：`core.sync.mutex.Mutex<T>` は競合時に OS スレッドをブロックします（非競合時のオーバーヘッドは小さく、ビジースピンは行いません）。`.await` ポイントをまたいで `Mutex<T>` ガードを保持することは避け、ノンブロッキングなタスク間協調には非同期チャネル（`bounded<T>` / `channel<T>`）を使用してください。

---

## ツーリング {#tooling}

| Go | Verum |
|---|---|
| `go test ./...` | `verum test` |
| `go build -race` | CBGR、`&mut` の排他性、および `Send`/`Sync` による静的データ競合防止（`verum check` / `verum build`） |
| `go fmt` | `verum fmt` |
| `go vet` | `verum lint` |
| `golangci-lint` | `verum lint`（リンタースイート） |
| `godoc -http` | `verum doc --open` |
| `pprof` | `verum profile`（コンパイラフェーズの計測と静的 CBGR コストモデル） |
| `go test -bench` | `verum bench` |
| `testing/quick`, `gopter` | `@property`（組み込み） |
| `go test -coverprofile=cover.out` | `verum test --coverage`（関数カウンタを計測。ファイルエクスポートは未実装） |
| `delve`（デバッガ） | `verum dap`（DAP サーバ） |

---

## テスト {#testing}

Verum のテストプリミティブは命名規則ではなく属性に置かれます：

```go
// Go
package mypkg

import "testing"

func TestAddCommutes(t *testing.T) {
    if 1+2 != 2+1 { t.Errorf("not commutative") }
}

func BenchmarkParse(b *testing.B) {
    for i := 0; i < b.N; i++ { Parse("foo") }
}
```

```verum
// Verum
@test
fn add_commutes() {
    assert_eq(1 + 2, 2 + 1);
}

@bench
fn parse_short() {
    let mut n: Int = 0;
    while n < 10_000 {
        let _ = parse(&"foo");
        n = n + 1;
    }
}
```

プロパティテストは第一級です — `testing/quick` のボイラープレートや `gopter` のインポートは不要です：

```verum
@property
fn add_commutes(a: Int, b: Int) {
    assert_eq(a + b, b + a);
}
```

主な違い：

- **`t *testing.T` 引数がない** — アサーションがパニックを起こし、ランナーがそのパニックを捕捉します。モデルは `testing.T` 型ではなく libtest 型です。
- **テーブル駆動ループの代わりに `@test_case(args…)`** — 各行が独立したテストエントリ（`name[0]`, `name[1]`, …）になるため、失敗時に該当ケースを直接特定できます。
- **テストは `tests/` 配下に配置**し、プロダクションコードの隣に `_test.go` サフィックスで並べることはありません。
- **CI 出力**：`verum test --format junit | tap | sarif | json` が組み込みで提供されています。`gotestsum` のようなアダプタは不要です。

完全なリファレンスは **[ツーリング → テスト](/ja/docs/tooling/testing)** にあります。**[チュートリアル → テスト実践ガイド](/ja/docs/tutorials/testing-walkthrough)** のウォークスルーでは、Go 開発者が期待するテスト駆動開発ループを再現しています。

---

## 最初につまずきやすいポイント {#common-first-pain-points}

1. **「なぜダックタイピングではなくプロトコルなのですか？」** — 明示的な `implement` ブロックによって意図が明確になり、タイプミスを検出できます。
2. **「`context.Context` に相当するものはどこですか？」** — Verum のコンテキストシステムを使用します：シグネチャに `using [Logger, Database, Clock]` を記述し、呼び出し側で `provide` します。引き回しは不要です。
3. **「第 2 戻り値としての `error` はどこですか？」** — `Result<T, E>` が単一の戻り値となり、`?` がエラーの伝播を担います。
4. **「なぜ `Sender<T>` はクローン可能なのですか？」** — Verum のチャネルは MPSC（複数プロデューサ、単一コンシューマ）だからです。送信側をクローンし、受信側を保持します。Go のチャネルはデフォルトで MPMC です（異なるトレードオフです）。

---

## 関連項目 {#see-also}

- **[言語ツアー](/ja/docs/getting-started/tour)**
- **[篩型](/ja/docs/language/refinement-types)** — ドメインモデリングを代行してくれる型。
- **[構造化並行性](/ja/docs/language/async-concurrency#nursery-structured-concurrency)** — Go が実験的プロポーザルで追加しようとしている機能を、Verum はすでに備えています。
