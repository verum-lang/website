---
title: ジェネレータ（同期および非同期）
description: 'fn* と async fn* — yield を用いた遅延シーケンス、コンビネータ、エラー伝播、バックプレッシャー。'
locale: "ja"
canonicalId: "cookbook/generators"
canonicalSha256: "34add1fc59528001"
slug: "/ja/docs/cookbook/generators"
---

# ジェネレータ {#generators}

ジェネレータとは、すべての値をあらかじめ計算するのではなく、値と値の間で処理を一時停止しながらシーケンスを**遅延評価で（lazily）**生成する関数です。Verum には 2 種類のジェネレータがあります：

- `fn*` — 同期ジェネレータ、イテレータ（`Iterator<Item = T>`）を生成します。
- `async fn*` — 非同期ジェネレータ、非同期イテレータ（`AsyncIterator<Item = T>`、`for await` で消費）を生成します。標準ライブラリにおけるより低レベルのポーリングベースの対応物は `Stream<Item = T>`（`core.async.stream`）であり、その `StreamExt` プロトコルがストリームコンビネータを提供します。

バイトコードインタープリタでは、値パラメータを持つ `fn*` ジェネレータの最初の再開（resume）が、最初の `yield` に到達する前に拒否される場合があります。標準ライブラリには、yield したり、保留中の作業を報告したり、完了時に状態を解放したりできるコールバックベースのイテレータやストリームも用意されています（[標準ライブラリのジェネレータコンストラクタ](/ja/docs/stdlib/async#generators)）。

余帰納的（観測指向）な対応物については [language/copatterns](/ja/docs/language/copatterns) を参照してください。ジェネレータは命令的であり `yield` で駆動しますが、`cofix` 関数は観測的であり、消費側が `.head` / `.tail` を要求することで駆動します。

## 同期ジェネレータ — `fn*` {#sync-generator-fn}

```verum
fn* fibonacci() -> Int {
    let (mut a, mut b) = (0, 1);
    loop {
        yield a;
        let next = a + b;
        a = b;
        b = next;
    }
}

for n in fibonacci().take(10) {
    print(f"{n} ");
}
// 0 1 1 2 3 5 8 13 21 34
```

`fn* name() -> T` はジェネレータを宣言します。`yield value` は次の要素を生成して処理を一時停止し、イテレータの `.next()` が次に呼び出されたときに実行が再開されます。

### 状態を持つ場合 {#with-state}

```verum
fn* parser_tokens(src: &Text) -> Token {
    let mut i = 0;
    while i < src.len() {
        let tok = lex_one_token(src, &mut i);
        yield tok;
    }
}
```

内部的には、コンパイラはジェネレータを**ステートマシン**にコンパイルします。各 `yield` が一時停止ポイントとなり、ジェネレータのローカル変数は状態のフィールドになります。

### パラメータ化 {#parameterised}

```verum
fn* take_from<I: Iterator<Item = Int>>(n: Int, iter: I) -> Int {
    let mut i = 0;
    for x in iter {
        if i >= n { return; }
        yield x;
        i += 1;
    }
}
```

ジェネレータは引数を受け取り、他のイテレータと連携して動作できます。

## 同期ジェネレータの消費 {#consuming-sync-generators}

`for` で駆動するか、値が尽きるまで `next()` で値を取り出します：

```verum
fn* three() -> Int { yield 1; yield 2; yield 3; }

for n in three() {
    print(f"{n} ");            // 1 2 3
}

let mut g = three();
while let Maybe.Some(n) = g.next() {
    print(f"{n} ");            // 1 2 3
}
```

ジェネレータはイテレータであるため、アダプタチェーンもそのまま適用できます。以下はジェネレータ式を `collect` で実体化する例です：

```verum
let ten: List<Int> = gen{ x * 2 for x in 0..1_000_000 }
    .take(10)
    .collect();
// [0, 2, 4, 6, 8, 10, 12, 14, 16, 18]
```

無限シーケンスを下流のアダプタに頼って停止させるのではなく、ジェネレータ本体内の終了条件付き `while` や `gen{…}` の有界範囲など、生成元で上限を設けるようにしてください。

`Iterator` プロトコル全体が適用されます（`.map`、`.filter`、`.flat_map`、`.zip`、`.chain`、`.cycle`、`.step_by` など）。詳細は [`stdlib/base`](/ja/docs/stdlib/base) を参照してください。

## 非同期ジェネレータ — `async fn*` {#async-generator-async-fn}

一時停止を伴うシーケンス（ネットワーク、ファイル、ストリーム）向けです：

```verum
async fn* lines_from(path: &Path) -> Result<Text, IoError>
    using [FileSystem]
{
    // `AsyncFile.open` は `&Path` ではなく `&Text` でパスを受け取ります。
    // `BufReader<R: Read>` は `into_inner()` 経由で内部の `File` をラップします。
    let file = match AsyncFile.open(&path.to_text()).await {
        Result.Ok(f)  => f,
        Result.Err(e) => {
            yield Result.Err(e);
            return;
        }
    };
    let mut reader = BufReader.new(file.into_inner());

    loop {
        // `next_line_async` は `IoResult<Maybe<Text>>` を返します — EOF は
        // バイト数ゼロではなく `Maybe.None` です。`read_line_async` は
        // 存在しません。
        match reader.next_line_async().await {
            Result.Ok(Maybe.None)       => return,                  // EOF
            Result.Ok(Maybe.Some(line)) => yield Result.Ok(line.trim_end()),
            Result.Err(e)               => yield Result.Err(e),
        }
    }
}
```

### `for await` による消費 {#consume-with-for-await}

```verum
async fn print_file(path: &Path) using [FileSystem] {
    for await result in lines_from(path) {
        match result {
            Result.Ok(line) => print(line),
            Result.Err(e)   => { eprint(&f"{e:?}"); break; }
        }
    }
}
```

`for await` は `for` の非同期版です。各イテレーションで次の要素を await するため、消費側と生成側が協調的に交互実行されます。

### ストリームはコンビネータと親和性が高い {#streams-are-combinator-friendly}

`core.async.stream.StreamExt` は `Stream` をコンビネータとシンクで拡張します：

| アダプタ | アダプタ | アダプタ |
|---|---|---|
| `.map(\|x\| f(x))` | `.then(\|x\| future)` | `.filter(\|x\| pred(x))` |
| `.filter_map(\|x\| maybe)` | `.take(n)` | `.skip(n)` |
| `.chunks(size)` | `.window(duration)` | `.throttle(count, per)` |
| `.debounce(duration)` | `.sample(interval)` | `.buffered(capacity)` |
| `.flatten()` | `.flat_map(\|x\| stream_expr)` | `.chain(other)` |
| `.merge(other)` | `.zip(other)` | `.scan(init, \|state, x\| update)` |
| `.fold(init, \|acc, x\| next)` | `.for_each_concurrent(limit, \|x\| future)` | `.collect()` |

例：`Http1Client` と `Stream` パイプラインによる URL リストの取得：

```verum
mount core.async.stream.{iter, StreamExt};
mount core.net.http1_client.Http1Client;

async fn fetch_all(client: &Http1Client, urls: List<Text>) -> List<List<Byte>> {
    iter(urls.into_iter())
        .then(|url| client.get(url))
        .filter_map(|res| res.ok())
        .map(|resp| resp.into_body())
        .collect<List<List<Byte>>>()
        .await
}
```

逐次的な `.then(...)` の代わりに、実行中の Future に対して並列度の上限を設けて並行処理したい場合は `.for_each_concurrent(Maybe.Some(16), |url| ...)` を使用してください。

## ジェネレータのクローズ {#closing-a-generator}

言語ジェネレータ（`fn*`）はドロップ時にキャプチャしたリソースを解放し、`.close()` メソッドは定義しません。標準ライブラリ `core.async.generator` のジェネレータ型（`Generator`、`AsyncGenerator`、`FnGenerator`、`UnfoldGenerator`、`RangeGenerator`、`RepeatGenerator`、`SuccessorGenerator`）は、決定論的な早期クリーンアップのために明示的な `close()` および `has_next()` メソッドを提供します：

```verum
mount core.async.generator.generator_range;

let mut g = generator_range(0, 100);
print(f"{g.next().unwrap()}");         // 0
print(f"{g.next().unwrap()}");         // 1
g.close();                             // 状態を解放して終了済みにする
assert(!g.has_next());
```

`close()` の後、以降の `.next()` 呼び出しは `Maybe.None` を返します。

## ジェネレータからのエラー伝播 {#error-propagation-from-generators}

`Result<T, E>` を yield する `async fn*` はよく使われるパターンです。ヘルパーの例：

```verum
async fn* try_lines(path: &Path) throws(IoError) -> Text
    using [FileSystem]
{
    let file = match AsyncFile.open(&path.to_text()).await {
        Result.Ok(f)  => f,
        Result.Err(e) => {
            yield Result.Err(e);
            return;
        }
    };
    let mut reader = BufReader.new(file.into_inner());
    loop {
        match reader.next_line_async().await? {
            Maybe.None       => return,                 // EOF
            Maybe.Some(line) => yield line.trim_end(),
        }
    }
}
```

`async fn*` に `throws(E)` を付けると、ジェネレータは `T` の値を yield し、エラー発生時には伝播によって `for await` ループを短絡終了させます：

```verum
for await line in try_lines(path) {
    process(line);
}
// ジェネレータがエラーを送出した場合、`for await` はそのエラーを返します。
```

`Result<T, E>` を yield するジェネレータと同等ですが、より人間工学的に記述できます。

## バックプレッシャー {#backpressure}

非同期ジェネレータは `.await` ポイントで一時停止します。遅い消費側が速い生成側を自然にスロットリングするため、チャネルを使わずに**組み込みのバックプレッシャー**が実現されます。

```verum
async fn* source() -> Int { loop { yield fetch().await; } }

async fn consumer() {
    for await n in source() {
        slow_process(n).await;                  // source は消費側の処理を待つ
    }
}
```

## ジェネレータ式 — `gen { ... for ... in ... }` {#generator-expression-gen-for-in}

使い捨ての遅延シーケンスには、関数を定義する必要のないジェネレータ式を使用します：

```verum
let nums = gen{ x * 2 for x in 0..1_000_000 };
let first_ten: List<Int> = nums.take(10).collect();
// [0, 2, 4, 6, 8, 10, 12, 14, 16, 18]
```

[language/comprehensions](/ja/docs/language/comprehensions) を参照してください。`gen` は 5 つある内包表記フォームの 1 つです。

## ハマりどころ {#gotchas}

### `fn*` 本体の外での `yield` {#yield-outside-a-fn-body}

```verum
fn main() {
    yield 42;     // コンパイルエラー：yield は fn* / async fn* 内でのみ有効
}
```

### ジェネレータ内の `return value;` {#return-value-in-a-generator}

ジェネレータは値を `return` できません。シーケンスを終了するための引数なしの `return` のみが許可されます。最後の値が必要な場合は、その値を `yield` してから `return` してください。

```verum
fn* until_zero(xs: &List<Int>) -> Int {
    for x in xs.iter() {
        if *x == 0 { yield 0; return; }
        yield *x;
    }
}
```

### `.collect()` における無限ジェネレータ {#infinite-generators-on-a-collect}

`fibonacci().collect<List<Int>>()` は永遠に終了しません。有限の先頭要素だけが必要な場合は、`.collect()` の前に `.take(n)` を追加してください。

### キャンセルは `.await` ポイントでのみ発生 {#cancellation-only-at-await-points}

非同期ジェネレータは `.await` と `.await` の間でのみキャンセルに応じます。`async fn*` 内に長い同期ブロックがあるとキャンセルが遅延します。キャンセルのチェックポイントを追加するには `yield_now().await` を挿入してください。

## コンパイル時と実行時 — ジェネレータは VBC {#compile-time-vs-runtime-generators-are-vbc}

ジェネレータは VBC（Verum バイトコード）内のステートマシンにコンパイルされます。ジェネレータがキャプチャしたローカル変数はフィールドになり、`yield` は「返却と再開位置の保存」になります。生成されるコードは高速で、オーバーヘッドは手書きのイテレータレコードとほぼ同等です。

## 関連項目 {#see-also}

- **[language/async-concurrency](/ja/docs/language/async-concurrency#generators-fn-and-async-fn)** — 文法仕様。
- **[language/comprehensions](/ja/docs/language/comprehensions)** — `gen{ ... }` 式。
- **[language/copatterns](/ja/docs/language/copatterns)** — 観測的双対としての `cofix`。
- **[`stdlib/base`](/ja/docs/stdlib/base)** — `Iterator`。
- **[`stdlib/async`](/ja/docs/stdlib/async)** — `Stream`。
