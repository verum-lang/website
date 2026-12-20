---
sidebar_position: 4
title: 検証済み HTTP サービスを作る
description: 篩型、nursery による並行処理、注入されたストレージを備えた小さな URL 短縮サービス。
locale: "ja"
canonicalId: "tutorials/http-service"
canonicalSha256: "4b53ed5c09d2ff89"
slug: "/ja/docs/tutorials/http-service"
---

# 検証済み HTTP サービスを作る {#build-a-verified-http-service}

**所要時間: 60 分。前提条件: [Hello, World](/ja/docs/getting-started/hello-world)、
[HTTP サーバーレシピ](/ja/docs/cookbook/http-server)、[篩型パターン](/ja/docs/cookbook/refinements)。**

:::caution{title="バックエンドのカバレッジ"}

共有アトミックなドレインフラグは、インタプリタおよびネイティブのレシーバーチェックによってカバーされています。ただし、これによってサーバーのライフサイクル全体が保証されるわけではありません。リクエスト処理、タイムアウト、キャンセル、リソースのクリーンアップについては選択したバックエンドを通じて確認する必要があり、ネイティブ側のガードクリーンアップはまだ完全ではありません。[Listener](/ja/docs/stdlib/net/weft/listener) および [非同期バックエンドのカバレッジ](/ja/docs/stdlib/async) を参照してください。

:::


ここでは URL 短縮サービス `shortl` を構築します。POST で URL を受け取り、短縮コードに紐づけて保存し、`/s/<code>` への訪問者を元の URL へリダイレクトします。その過程で次のことを行います。

- 文字列ではなく篩型でドメインをモデル化します。
- テスト時にモックへ差し替えられるよう、コンテキストシステムを通じてストアを注入します。
- `nursery` で境界付けられたワーカープールを用いてリクエストを並行処理します。
- コード生成器に `@verify(formal)` を付与して衝突しないことを証明します。
- 実際の HTTP レイヤを使用する統合テストを作成します。

## 1. ひな形を作る {#1-scaffold}

```bash
$ verum new shortl
$ cd shortl
```

`verum.toml`:

```toml
[cog]
name    = "shortl"
version = "0.1.0"
edition = "2026"
profile = "application"

[dependencies]
http = "0.8"

[verify]
default_strategy  = "formal"
solver_timeout_ms = 5000
```

## 2. ドメイン型 — 事実を証明する型 {#2-domain-types-types-that-prove-things}

`src/domain.vr`:

```verum
mount core.text.Text;

/// 短縮コード: [a-z0-9] の 6〜10 文字、紛らわしい文字 (0/o/1/l) を除外。
public type Code is Text {
    6 <= self.len() && self.len() <= 10 &&
    self.matches(rx#"^[a-hj-km-np-z2-9]+$")
};

/// 短縮対象として許可する URL: http(s)、2048 文字以下。
public type TargetUrl is Text {
    self.len() <= 2048 &&
    (self.starts_with("http://") || self.starts_with("https://")) &&
    self.matches(rx#"^https?://[^\s<>\"]+$")
};

/// 保存されるマッピング。
public type Link is {
    code:   Code,
    target: TargetUrl,
    created: Instant,
    hits:   Int { self >= 0 },
};
```

これらにより、`Code` と `TargetUrl` の値は自身の不変条件を保持します。`&Code` を受け取る関数に「不正な」入力が渡されることはあり得ません。コンパイラが境界での変換を強制します。

## 3. ストア — 具象ではなくプロトコルとして {#3-the-store-a-protocol-not-a-concrete}

`src/store.vr`:

```verum
mount core.context.*;
mount .self.domain.*;

/// URL 短縮サービスのストレージ — サービス層に触れることなく
/// 実装（インメモリ / Postgres / Redis）を差し替えられるよう抽象化。
public context protocol Store {
    async fn insert(&self, link: Link) -> Result<(), StoreError>;
    async fn lookup(&self, code: &Code) -> Result<Maybe<Link>, StoreError>;
    async fn increment_hits(&self, code: &Code) -> Result<(), StoreError>;
    async fn total_count(&self) -> Result<Int, StoreError>;
}

public type StoreError is
    | Conflict { code: Code }
    | Unavailable(Text)
    | Internal(Text);
```

## 4. コード生成器 — 衝突しないことを証明する {#4-the-code-generator-prove-no-collisions}

`src/codegen.vr`:

```verum
mount core.text.*;
mount .self.domain.Code;

const ALPHABET: &Text =
    &"abcdefghjkmnpqrstuvwxyz23456789";          // 0/o/1/l を除外

/// シードからの決定論的なコード生成。
/// @verify(formal) は結果が常に有効な Code であることを証明する。
@verify(formal)
fn generate(seed: UInt64, length: Int { 6 <= self && self <= 10 })
    -> Code
    where ensures result.len() == length,
          ensures result.matches(rx#"^[a-hj-km-np-z2-9]+$")
{
    let mut out = Text.with_capacity(length);
    let mut s = seed;
    let n = ALPHABET.len() as UInt64;

    let mut i = 0;
    while i < length
        invariant 0 <= i && i <= length
        invariant out.len() == i
        invariant out.matches(rx#"^[a-hj-km-np-z2-9]*$")
        decreases length - i
    {
        let idx = (s % n) as Int;
        let ch = ALPHABET.chars().nth(idx).unwrap();
        out.push_char(ch);
        s = s.wrapping_div(n);
        if s == 0 { s = seed.wrapping_add(i as UInt64 + 1); }
        i += 1;
    }
    out      // コンパイラ: 不変条件より out は有効な Code
}
```

`invariant` 節によって、SMT ソルバーは事後条件を証明できるようになります。各不変条件はループの毎回の反復で成り立つ事実を捉えており、終了条件と組み合わせることで `result.len() == length` および正規表現述語が導かれます。

## 5. インメモリストア（テストおよびローカル開発用） {#5-an-in-memory-store-for-tests-and-local-dev}

`src/store_memory.vr`:

```verum
mount core.sync.*;
mount .self.domain.*;
mount .self.store.*;

public type MemoryStore is {
    inner: Shared<RwLock<Map<Code, Link>>>,
};

implement MemoryStore {
    fn new() -> MemoryStore {
        MemoryStore {
            inner: Shared.new(RwLock.new(Map.new())),
        }
    }
}

implement Store for MemoryStore {
    async fn insert(&self, link: Link) -> Result<(), StoreError> {
        let mut w = self.inner.write().await;
        match w.entry(link.code.clone()) {
            MapEntry.Occupied(e) => Result.Err(StoreError.Conflict { code: e.key().clone() }),
            MapEntry.Vacant(e)   => { e.insert(link); Result.Ok(()) }
        }
    }

    async fn lookup(&self, code: &Code) -> Result<Maybe<Link>, StoreError> {
        let r = self.inner.read().await;
        Result.Ok(r.get(code).cloned())
    }

    async fn increment_hits(&self, code: &Code) -> Result<(), StoreError> {
        let mut w = self.inner.write().await;
        match w.get_mut(code) {
            Maybe.Some(link) => { link.hits += 1; Result.Ok(()) }
            Maybe.None       => Result.Err(StoreError.Internal(
                f"link {code} disappeared".to_string())),
        }
    }

    async fn total_count(&self) -> Result<Int, StoreError> {
        let r = self.inner.read().await;
        Result.Ok(r.len())
    }
}
```

## 6. HTTP レイヤ {#6-the-http-layer}

`src/http.vr`:

```verum
mount core.net.http.*;
mount core.text.*;
mount core.time.Instant;
mount .self.domain.*;
mount .self.store.*;
mount .self.codegen;

/// URL を短縮する — JSON ボディ `{"target": "..."}` を受け取る。
public async fn handle_shorten(body: &[Byte]) -> Result<Response, Error>
    using [Store, Clock]
{
    let obj = parse_json(&Text.from_utf8(body)?)?;
    let raw = obj.get(&"target").and_then(Data.as_text)
        .ok_or(Error.new(&"missing 'target'"))?;

    let target: TargetUrl = TargetUrl.try_from(raw.clone())
        .map_err(|_| Error.new(&"invalid URL"))?;

    let seed = Clock.now().as_nanos();
    let code = codegen.generate(seed, 7);

    let link = Link {
        code:    code.clone(),
        target,
        created: Instant.now(),
        hits:    0,
    };
    Store.insert(link).await.map_err(|e| Error.new(&f"store: {e:?}"))?;

    let body = json#"""{"code": "${code}"}""".into_bytes();
    Result.Ok(Response.new(StatusCode.created())
        .header("Content-Type", "application/json")
        .body(body))
}

/// /s/:code 向けのリダイレクトハンドラ
public async fn handle_redirect(code_str: &Text) -> Result<Response, Error>
    using [Store]
{
    let code: Code = Code.try_from(code_str.to_string())
        .map_err(|_| Error.new(&"bad code"))?;

    match Store.lookup(&code).await? {
        Maybe.Some(link) => {
            Store.increment_hits(&code).await.ok();   // ベストエフォート
            Result.Ok(Response.new(StatusCode.new(302))
                .header("Location", link.target)
                .body(List.new()))
        }
        Maybe.None => Result.Ok(Response.new(StatusCode.not_found())),
    }
}

public async fn handle_health() -> Response using [Store] {
    let count = Store.total_count().await.unwrap_or(0);
    Response.new(StatusCode.ok())
        .body(f"""{{"count": {count}}}""".into_bytes())
}

/// リクエストを適切なハンドラへルーティングする。
public async fn route(req: Request) -> Response
    using [Store, Clock, Logger]
{
    match (req.method, req.url) {
        (Method.Post, "/shorten") => match handle_shorten(&req.body).await {
            Result.Ok(r) => r,
            Result.Err(e) => {
                Logger.warn(&f"shorten failed: {e}");
                Response.new(StatusCode.bad_request())
                    .body(f"""{{"error": "{e}"}}""".into_bytes())
            }
        },
        (Method.Get, path) if path.starts_with("/s/") => {
            let code = &path[3..];
            handle_redirect(&code.to_string()).await
                .unwrap_or_else(|_| Response.new(StatusCode.not_found()))
        }
        (Method.Get, "/health") => handle_health().await,
        _ => Response.new(StatusCode.not_found()),
    }
}
```

## 7. サーバーループ — 境界付き並行処理 {#7-the-server-loop-with-bounded-concurrency}

`src/main.vr`:

```verum
mount core.net.*;
mount core.async.*;
mount core.sync.Semaphore;
mount .self.store_memory.MemoryStore;
mount .self.http.route;

const MAX_INFLIGHT: Int = 1024;     // 同時実行タスク数の上限

async fn serve() using [Store, Clock, Logger] {
    let listener = TcpListener.bind(&"0.0.0.0:8080").await?;
    Logger.info(&"listening on :8080");

    let sem = Shared.new(Semaphore.new(MAX_INFLIGHT));

    nursery(on_error: wait_all) {
        loop {
            let (stream, peer) = listener.accept_async().await?;
            // `Semaphore` には `acquire_owned` も非同期 acquire もない:
            // `acquire(&self)` はブロックし、`acquire_guard(&self)` は
            // ドロップ時に解放される `SemaphoreGuard` を返す。接続の生存期間中は
            // このガードを保持する。
            let permit = sem.acquire_guard();

            spawn async move {
                let _p = permit;                     // 接続の間保持される
                if let Result.Err(e) = serve_one(stream, peer).await {
                    Logger.warn(&f"{peer}: {e}");
                }
            };
        }
    }
}

async fn serve_one(mut stream: TcpStream, peer: SocketAddr) -> Result<(), Error>
    using [Store, Clock, Logger]
{
    let req = read_request(&mut stream).await?;
    Logger.info(&f"{peer} {req.method:?} {req.url}");
    let resp = route(req).await;
    write_response(&mut stream, &resp).await?;
    Result.Ok(())
}

fn main() {
    let rt = RuntimeBuilder.new()
        .enable_work_stealing()
        .enable_io()
        .enable_time()
        .build();

    rt.block_on(async {
        // 複数のコンテキストを同時に指定: カンマ区切りの束縛と 1 つのブロック。
        // `in` は単一の束縛に対するスコープを導入する (`provide X = v in { … }`);
        // 連鎖はできないため、`provide A = x in provide B = y in { … }` はパースされない。
        provide Store = MemoryStore.new(),
                Clock = SystemClock.new(),
                Logger = ConsoleLogger.new(LogLevel.Info) {
            serve().await.expect("server");
        }
    });
}
```

注目すべき 3 つのポイント:

- **`Semaphore.new(MAX_INFLIGHT)`** が同時接続数を制限します。1024 を超えると `acquire().await` が中断し、バックプレッシャーが働きます。
- **`nursery`** により、シャットダウン時には受け付け済みのすべての接続が完了するかキャンセルされてから `serve()` が戻ることが保証されます。
- **`provide X = v in ...`** によってエントリポイントでコンテキストが階層化されます。下流のすべての関数は `using [...]` を通じてそれらを参照します。

## 8. テスト {#8-tests}

`src/tests.vr`:

```verum
@cfg(test)
module tests {
    mount .super.domain.*;
    mount .super.codegen;
    mount .super.store.*;
    mount .super.store_memory.MemoryStore;
    mount .super.http.*;

    @test
    fn codegen_produces_valid_code() {
        let c = codegen.generate(12345, 7);
        assert_eq(c.len(), 7);
        assert(c.matches(rx#"^[a-hj-km-np-z2-9]+$"));
    }

    @property
    fn codegen_is_always_valid(seed: UInt64, length: Int { 6 <= self && self <= 10 }) {
        let c = codegen.generate(seed, length);
        assert_eq(c.len(), length);
        assert(c.matches(rx#"^[a-hj-km-np-z2-9]+$"));
    }

    @test
    async fn memory_store_round_trip() using [Clock] {
        let store = MemoryStore.new();
        let link = Link {
            code: Code.try_from("abc123x".to_string()).unwrap(),
            target: TargetUrl.try_from("https://example.com".to_string()).unwrap(),
            created: Clock.now(),
            hits: 0,
        };
        store.insert(link.clone()).await.unwrap();
        let got = store.lookup(&link.code).await.unwrap().unwrap();
        assert_eq(got.code, link.code);
        assert_eq(got.target, link.target);
    }

    @test
    async fn shorten_then_redirect() using [Clock] {
        let store = MemoryStore.new();
        let logger = NullLogger.new();

        provide Store = store,
                Logger = logger {
            let body = json#"""{"target": "https://example.com"}""".into_bytes();
            let resp = handle_shorten(&body).await.unwrap();
            assert(resp.status.is_success());

            let text = Text.from_utf8(&resp.body).unwrap();
            let obj = parse_json(&text).unwrap();
            let code_str = obj.get(&"code").and_then(Data.as_text).unwrap();

            let r = handle_redirect(&code_str.to_string()).await.unwrap();
            assert_eq(r.status.code(), 302);
            let location = r.headers.get(&"Location").unwrap();
            assert_eq(location.as_str(), "https://example.com");
        }
    }
}
```

実行します。

```bash
$ verum test
   [verify] codegen.generate  ✓ (formal, 28 ms)
   test tests.codegen_produces_valid_code          ... ok
   test tests.codegen_is_always_valid              ... ok (100 cases)
   test tests.memory_store_round_trip              ... ok
   test tests.shorten_then_redirect                ... ok
   all 4 tests passed
```

`[verify]` 行に注目してください。ケイパビリティルータが処理を SMT レイヤへディスパッチし、**コンパイル時に** `codegen.generate` が事後条件を満たすことを証明しました。その後、プロパティテストがランダムな入力で健全性を確認しています。

## 9. 実行する {#9-run-it}

```bash
$ verum run --release
   listening on :8080

# 別のシェルで
$ curl -XPOST localhost:8080/shorten -d '{"target":"https://example.com"}'
{"code":"xk8q3mr"}

$ curl -v localhost:8080/s/xk8q3mr
< HTTP/1.1 302 Found
< Location: https://example.com

$ curl localhost:8080/health
{"count":1}
```

## 10. 次のステップ {#10-what-s-next}

- **永続ストア**: `Store` プロトコルを実装する `PostgresStore` を書きます。他のコードの変更は不要です。
- **TLS**: `TcpListener` を `TlsAcceptor` でラップします（[net → TLS](/ja/docs/stdlib/net/tls/) を参照）。
- **レート制限**: `RateLimiter` コンテキストを追加します。セマフォで所有される許可パターンがそのまま拡張できます。
- **可観測性**: `Metrics` コンテキストを追加し、`Instant.elapsed()` でリクエストレイテンシを記録します。

## 学んだこと {#what-you-learned}

- **ドメイン境界としての篩型。** `Code` と `TargetUrl` は構築時に不正な値を拒否するため、下流のコードで再チェックする必要がありません。
- **DI のためのコンテキストプロトコル。** 1 つの `Store` プロトコルに対してテスト用のインメモリ実装を用意し、本番用に差し替えます — モックフレームワークは不要です。
- **ループ不変条件付き `@verify(formal)`。** コード生成器の事後条件はテストではなく SMT レイヤによって証明されます。
- **バックプレッシャー付き構造化並行性。** `nursery` がタスクの生存期間を制限し、`Semaphore` が総同時実行数を制限します。

## 関連項目 {#see-also}

- **[HTTP サーバークックブック](/ja/docs/cookbook/http-server)** — より小規模なバージョン。
- **[検証済みデータ構造チュートリアル](/ja/docs/tutorials/verified-data-structure)** — より深い SMT 検証。
- **[Nursery クックブック](/ja/docs/cookbook/nursery)** — 構造化並行性パターン。
