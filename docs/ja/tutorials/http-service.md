---
sidebar_position: 4
title: 検証済み HTTP サービスを作る
description: 篩型、nursery による並行処理、注入されたストレージを備えた小さな URL 短縮サービス。
locale: "ja"
canonicalId: "tutorials/http-service"
canonicalSha256: "7f1eee4ed1e92c98"
slug: "/ja/docs/tutorials/http-service"
---

# 検証済み HTTP サービスを作る {#build-a-verified-http-service}

**所要時間: 60 分。前提条件: [Hello, World](/ja/docs/getting-started/hello-world)、
[HTTP サーバーレシピ](/ja/docs/cookbook/http-server)、[篩型パターン](/ja/docs/cookbook/refinements)。**

:::caution{title="バックエンドのカバレッジ"}

共有アトミックなドレインフラグは、インタプリタおよびネイティブのレシーバーチェックによってカバーされています。ただし、これによってサーバーのライフサイクル全体が保証されるわけではありません。リクエスト処理、タイムアウト、キャンセル、リソースのクリーンアップについては選択したバックエンドを通じて確認する必要があり、ネイティブ側のガードクリーンアップはまだ完全ではありません。[Listener](/ja/docs/stdlib/net/weft/listener) および [非同期バックエンドのカバレッジ](/ja/docs/stdlib/async) を参照してください。

:::

ここでは URL 短縮サービス `shortl` を構築します。POST で URL を受け取り、短縮コードに紐づけて保存し、`/s/<code>` への訪問者を元の URL へリダイレクトします。その過程で次のことを行います。

- 生の文字列ではなく篩型でドメインをモデル化します。
- テスト時にモックへ差し替えられるよう、コンテキストシステムを通じてストアを注入します。
- 接続数の上限付き並行処理と `nursery` によるグレースフルシャットダウンでリクエストを並行処理します。
- コード生成器に `@verify(formal)` を付与して、生成されるすべてのコードが不変条件を満たすことを証明します。
- `tests/` 配下に、ストアと HTTP ハンドラを検証するテストを作成します。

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

[language]
profile = "application"

[dependencies]
# ここで使用するモジュールはすべて `core` に同梱されています。

[verify]
default_strategy  = "formal"
solver_timeout_ms = 5000
```

## 2. ドメイン型 — 事実を証明する型 {#2-domain-types-types-that-prove-things}

`src/domain.vr`:

```verum
mount core.text.Text;
mount core.text.regex.Regex;
mount core.time.Instant;

/// 短縮コード: [a-z0-9] の 6〜10 文字、紛らわしい文字 (0/o/1/l) を除外。
public type Code is Text {
    6 <= self.len() && self.len() <= 10 &&
    rx#"^[a-hj-km-np-z2-9]+$".is_match(self.clone())
};

/// 短縮対象として許可する URL: http(s)、2048 バイト以下。
public type TargetUrl is Text {
    self.len() <= 2048 &&
    (self.starts_with(&"http://") || self.starts_with(&"https://")) &&
    rx#"^https?://[^\s<>\"]+$".is_match(self.clone())
};

/// 保存されるマッピング。
@derive(Clone)
public type Link is {
    public code:    Code,
    public target:  TargetUrl,
    public created: Instant,
    public hits:    Int { self >= 0 },
};

public fn parse_code(raw: Text) -> Result<Code, Text> {
    let re = Regex.new("^[a-hj-km-np-z2-9]+$").unwrap();
    if 6 <= raw.len() && raw.len() <= 10 && re.is_match(raw.clone()) {
        Result.Ok(raw)
    } else {
        Result.Err("invalid short code")
    }
}

public fn parse_target_url(raw: Text) -> Result<TargetUrl, Text> {
    let re = Regex.new("^https?://[^\\s<>\"]+$").unwrap();
    if raw.len() <= 2048
        && (raw.starts_with(&"http://") || raw.starts_with(&"https://"))
        && re.is_match(raw.clone())
    {
        Result.Ok(raw)
    } else {
        Result.Err("invalid target URL")
    }
}
```

これらの篩型により、`Code` と `TargetUrl` の値は自身の不変条件を保持します。`Text.matches` は単なる部分文字列イテレータであるため、正規表現チェックには `Regex.is_match`（`rx#"..."` または `Regex.new` 経由）を使用します。`&Code` を受け取る関数に未検証の入力が渡されることはありません — 検証は境界で一度だけ行われます。

## 3. ストア — 具象ではなくプロトコルとして {#3-the-store-a-protocol-not-a-concrete}

`src/store.vr`:

```verum
mount self.domain.{Code, Link};

/// URL 短縮サービスのストレージ — サービス層に触れることなく
/// 実装（インメモリ / Postgres / Redis）を差し替えられるよう抽象化。
public context protocol Store {
    async fn insert(&self, link: Link) -> Result<(), StoreError>;
    async fn lookup(&self, code: &Code) -> Result<Maybe<Link>, StoreError>;
    async fn increment_hits(&self, code: &Code) -> Result<(), StoreError>;
    async fn total_count(&self) -> Result<Int, StoreError>;
}

public type StoreError is
    | Conflict { public code: Code }
    | Unavailable(Text)
    | Internal(Text);
```

## 4. コード生成器 — 有効性を証明する {#4-the-code-generator-prove-validity}

`src/codegen.vr`:

```verum
mount core.text.Text;
mount core.text.regex.Regex;
mount self.domain.Code;

const ALPHABET: &Text =
    &"abcdefghjkmnpqrstuvwxyz23456789";          // 0/o/1/l を除外

/// シードからの決定論的なコード生成。
/// @verify(formal) は結果が常に有効な Code であることを証明する。
@verify(formal)
public fn generate(seed: UInt64, length: Int { 6 <= self && self <= 10 })
    -> Code
    where ensures result.len() == length,
          ensures rx#"^[a-hj-km-np-z2-9]+$".is_match(result.clone())
{
    let mut out = Text.with_capacity(length);
    let mut s = seed;
    let n = ALPHABET.len() as UInt64;

    let mut i = 0;
    while i < length
        invariant 0 <= i && i <= length
        invariant out.len() == i
        invariant rx#"^[a-hj-km-np-z2-9]*$".is_match(out.clone())
        decreases length - i
    {
        let idx = (s % n) as Int;
        let ch = ALPHABET.char_at(idx).unwrap();
        out.push(ch);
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
mount core.collections.map.{Map, MapEntry};
mount core.sync.rwlock.RwLock;
mount self.domain.{Code, Link};
mount self.store.{Store, StoreError};

public type MemoryStore is {
    inner: Shared<RwLock<Map<Code, Link>>>,
};

implement MemoryStore {
    public fn new() -> MemoryStore {
        MemoryStore {
            inner: Shared.new(RwLock.new(Map.new())),
        }
    }
}

implement Store for MemoryStore {
    async fn insert(&self, link: Link) -> Result<(), StoreError> {
        // `core.sync.rwlock.RwLock` は同期型です。ロックスコープを短く保ち、
        // `.await` を跨いでガードを保持しないでください。
        let mut w = self.inner.get().write().expect("store rwlock poisoned");
        match w.entry(link.code.clone()) {
            MapEntry.Occupied(e) => Result.Err(StoreError.Conflict { code: e.key().clone() }),
            MapEntry.Vacant(e)   => { e.insert(link); Result.Ok(()) }
        }
    }

    async fn lookup(&self, code: &Code) -> Result<Maybe<Link>, StoreError> {
        let r = self.inner.get().read().expect("store rwlock poisoned");
        Result.Ok(r.get(code.clone()))
    }

    async fn increment_hits(&self, code: &Code) -> Result<(), StoreError> {
        let mut w = self.inner.get().write().expect("store rwlock poisoned");
        match w.get_mut(code) {
            Maybe.Some(link) => { link.hits += 1; Result.Ok(()) }
            Maybe.None       => Result.Err(StoreError.Internal(
                f"link {code} disappeared")),
        }
    }

    async fn total_count(&self) -> Result<Int, StoreError> {
        let r = self.inner.get().read().expect("store rwlock poisoned");
        Result.Ok(r.len())
    }
}
```

## 6. HTTP レイヤ {#6-the-http-layer}

`src/http.vr`:

```verum
mount core.base.result.Error;
mount core.context.standard.{Clock, Logger};
mount core.encoding.json.{JsonMap, JsonValue, decode_bytes, stringify};
mount core.net.http.{Method, Response, StatusCode};
mount core.net.weft.error.WeftError;
mount core.net.weft.handler.{Handler, WeftRequest};
mount core.text.Text;
mount core.time.Instant;
mount self.codegen;
mount self.domain.{Link, parse_code, parse_target_url};
mount self.store.Store;

fn extract_target(body: &[Byte]) -> Result<Text, Error> {
    let doc = decode_bytes(body)
        .map_err(|e| Error.new(f"invalid JSON: {e.message}"))?;
    match doc {
        JsonValue.JsonObject(fields) => match fields.get("target") {
            Maybe.Some(JsonValue.JsonString(raw)) => Result.Ok(raw),
            _ => Result.Err(Error.new("missing string field 'target'")),
        },
        _ => Result.Err(Error.new("request body must be a JSON object")),
    }
}

fn json_object_field(key: Text, value: JsonValue) -> List<Byte> {
    let mut fields: JsonMap = Map.new();
    fields.insert(key, value);
    stringify(&JsonValue.JsonObject(fields)).into_bytes()
}

/// URL を短縮する — JSON ボディ `{"target": "..."}` を受け取る。
public async fn handle_shorten(body: &[Byte]) -> Result<Response, Error>
    using [Store, Clock]
{
    let raw = extract_target(body)?;
    let target = parse_target_url(raw)
        .map_err(|msg| Error.new(msg))?;

    let seed = Clock.now().as_nanos() as UInt64;
    let code = codegen.generate(seed, 7);

    let link = Link {
        code:    code.clone(),
        target,
        created: Instant.now(),
        hits:    0,
    };
    Store.insert(link).await
        .map_err(|e| Error.new(f"store: {e:?}"))?;

    // 動的な JSON は `JsonValue` + `stringify` で構築する（`json#` タグ付きリテラルは
    // 逐語テンプレートを出力するため `${...}` を補間しない）。
    let resp_body = json_object_field("code", JsonValue.JsonString(code));
    Result.Ok(Response.new(StatusCode.created())
        .header("content-type", "application/json")
        .body(resp_body))
}

/// /s/:code 向けのリダイレクトハンドラ
public async fn handle_redirect(code_str: &Text) -> Result<Response, Error>
    using [Store]
{
    let code = parse_code(code_str.clone())
        .map_err(|msg| Error.new(msg))?;

    match Store.lookup(&code).await.map_err(|e| Error.new(f"store: {e:?}"))? {
        Maybe.Some(link) => {
            let _ = Store.increment_hits(&code).await;   // ベストエフォート
            Result.Ok(Response.new(StatusCode.new(302))
                .header("location", link.target)
                .body(List.new()))
        }
        Maybe.None => Result.Ok(Response.new(StatusCode.not_found())),
    }
}

public async fn handle_health() -> Response using [Store] {
    let count = Store.total_count().await.unwrap_or(0);
    let body = json_object_field("count", JsonValue.JsonInt(count));
    Response.new(StatusCode.ok())
        .header("content-type", "application/json")
        .body(body)
}

/// Weft リクエストを対応するハンドラへルーティングする。
public async fn route(req: WeftRequest) -> Response
    using [Store, Clock, Logger]
{
    match (req.method, req.path.as_str()) {
        (Method.Post, "/shorten") => match handle_shorten(req.body_bytes()).await {
            Result.Ok(r) => r,
            Result.Err(e) => {
                Logger.warn(f"shorten failed: {e}");
                let body = json_object_field("error", JsonValue.JsonString(f"{e}"));
                Response.new(StatusCode.bad_request())
                    .header("content-type", "application/json")
                    .body(body)
            }
        },
        (Method.Get, path) if path.starts_with(&"/s/") => {
            let code = path.slice(3, path.len());
            handle_redirect(&code).await
                .unwrap_or_else(|_| Response.new(StatusCode.not_found()))
        }
        (Method.Get, "/health") => handle_health().await,
        _ => Response.new(StatusCode.not_found()),
    }
}

/// `route` へ委譲する Weft `Handler` アダプタ。
public type ShortlHandler is {};

implement Handler for ShortlHandler {
    type Error = WeftError;

    async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError>
        using [Store, Clock, Logger]
    {
        Logger.info(f"{req.method} {req.path}");
        Result.Ok(route(req).await)
    }
}
```

## 7. サーバーループ — 境界付き並行処理 {#7-the-server-loop-with-bounded-concurrency}

`src/main.vr`:

```verum
mount core.async.executor.RuntimeBuilder;
mount core.base.result.Error;
mount core.context.standard.{Clock, ContextLogLevel, ContextLogRecord, Logger};
mount core.net.weft.app.WeftApp;
mount core.signal.ctrl_c;
mount core.time.{Duration, Instant, SystemTime, Time};
mount self.http.ShortlHandler;
mount self.store.Store;
mount self.store_memory.MemoryStore;

const MAX_INFLIGHT: Int = 1024;     // 同時接続数の上限

/// `Instant`、`SystemTime`、および `Time.sleep` をバックエンドとする本番用 `Clock` プロバイダ。
public type WallClock is {};

implement WallClock {
    public fn now(&self) -> Instant { Instant.now() }
    public fn system_time(&self) -> SystemTime { SystemTime.now() }
    public fn sleep(&self, duration: Duration) {
        // `Clock.sleep` は同期的であるため、遅延評価される
        // `core.async.timer.sleep` future ではなく `Time.sleep` を使用する。
        Time.sleep(duration);
    }
}

/// `core.context.standard.Logger` 向けの最小限の標準出力 `Logger` プロバイダ。
public type StdoutLogger is {
    min_level: ContextLogLevel,
};

implement StdoutLogger {
    public fn new(min_level: ContextLogLevel) -> StdoutLogger {
        StdoutLogger { min_level }
    }

    public fn log(&self, level: ContextLogLevel, message: Text) {
        if self.is_enabled(level) {
            print(f"[{level.name()}] {message}");
        }
    }
    public fn log_record(&self, record: ContextLogRecord) { self.log(record.level, record.message); }
    public fn is_enabled(&self, level: ContextLogLevel) -> Bool { level.is_enabled(self.min_level) }
    public fn trace(&self, message: Text) { self.log(ContextLogLevel.Trace, message); }
    public fn debug(&self, message: Text) { self.log(ContextLogLevel.Debug, message); }
    public fn info(&self, message: Text)  { self.log(ContextLogLevel.Info, message); }
    public fn warn(&self, message: Text)  { self.log(ContextLogLevel.Warn, message); }
    public fn error(&self, message: Text) { self.log(ContextLogLevel.Error, message); }
    public fn fatal(&self, message: Text) { self.log(ContextLogLevel.Fatal, message); }
}

async fn serve() -> Result<(), Error> using [Store, Clock, Logger] {
    let server = WeftApp.new(ShortlHandler {})
        .with_max_connections(MAX_INFLIGHT)
        .bind("0.0.0.0:8080")
        .map_err(|msg| Error.new(msg))?;

    let drain_token = server.shutdown_token();
    Logger.info("listening on :8080");

    nursery(on_error: wait_all) {
        // Ctrl+C を監視し、サーバーのシャットダウンを発火する。
        spawn async move {
            let _ = ctrl_c().await;
            Logger.info("Ctrl+C received; draining connections…");
            drain_token.cancel();
        };

        // キャンセルされるまで HTTP/1.1 の accept およびディスパッチループを実行する。
        server.serve().await.map_err(|msg| Error.new(msg))?;
    }

    Result.Ok(())
}

fn main() {
    let rt = RuntimeBuilder.new()
        .enable_work_stealing()
        .enable_io()
        .enable_time()
        .build();

    rt.block_on(async {
        // 複数コンテキストの `provide`: カンマ区切りの束縛が 1 つのブロックを共有する。
        // （`in` は単一の束縛にのみスコープを導入する。）
        provide Store = MemoryStore.new(),
                Clock = WallClock {},
                Logger = StdoutLogger.new(ContextLogLevel.Info) {
            serve().await.expect("server");
        }
    });
}
```

注目すべき 3 つのポイント:

- **`WeftApp.with_max_connections(MAX_INFLIGHT)`** は Weft の `ConnectionLimiter` を介して同時処理中の接続数を制限します（同期型の `TcpListener.bind` を用いる独自の同期ループでは、`core.sync.Semaphore.acquire_guard()` がブロッキング RAII パーミットを提供します）。
- **`nursery`** はシグナル監視タスクとサーバーループが有界な生存期間を共有することを保証し、`serve()` が戻る前にシャットダウンがクリーンにドレインされるようにします。
- **`provide A = x, B = y { ... }`** は 1 つのレキシカルスコープに対して複数のコンテキストを束縛します。下流のすべての関数は必要なコンテキストを `using [...]` で宣言します。

## 8. テスト {#8-tests}

`verum test` は `tests/` 配下のファイル内にあるトップレベルの `@test` および `@property` 関数を検出します。テストを `tests/shortl_test.vr` に配置します:

```verum
mount core.context.standard.{Clock, ContextLogLevel, ContextLogRecord, Logger};
mount core.encoding.json.{JsonValue, decode_bytes};
mount core.text.regex.Regex;
mount core.time.{Duration, Instant, SystemTime};
mount cog.codegen;
mount cog.domain.{Link, parse_code, parse_target_url};
mount cog.http.{handle_redirect, handle_shorten};
mount cog.main.WallClock;
mount cog.store.Store;
mount cog.store_memory.MemoryStore;

type SilentLogger is {};

implement SilentLogger {
    public fn log(&self, level: ContextLogLevel, message: Text) {}
    public fn log_record(&self, record: ContextLogRecord) {}
    public fn is_enabled(&self, level: ContextLogLevel) -> Bool { false }
    public fn trace(&self, message: Text) {}
    public fn debug(&self, message: Text) {}
    public fn info(&self, message: Text) {}
    public fn warn(&self, message: Text) {}
    public fn error(&self, message: Text) {}
    public fn fatal(&self, message: Text) {}
}

@test
fn codegen_produces_valid_code() {
    let c = codegen.generate(12345, 7);
    assert_eq(c.len(), 7);
    assert(rx#"^[a-hj-km-np-z2-9]+$".is_match(c));
}

@property
fn codegen_is_always_valid(seed: UInt64, length: Int { 6 <= it && it <= 10 }) {
    let c = codegen.generate(seed, length);
    assert_eq(c.len(), length);
    assert(rx#"^[a-hj-km-np-z2-9]+$".is_match(c));
}

@test
async fn memory_store_round_trip() {
    provide Clock = WallClock {} {
        let store = MemoryStore.new();
        let link = Link {
            code:    parse_code("abc234x").unwrap(),
            target:  parse_target_url("https://example.com").unwrap(),
            created: Clock.now(),
            hits:    0,
        };
        store.insert(link.clone()).await.unwrap();
        let got = store.lookup(&link.code).await.unwrap().unwrap();
        assert_eq(got.code, link.code);
        assert_eq(got.target, link.target);
    }
}

@test
async fn shorten_then_redirect() {
    provide Store = MemoryStore.new(),
            Clock = WallClock {},
            Logger = SilentLogger {} {
        let body = "{\"target\": \"https://example.com\"}".into_bytes();
        let resp = handle_shorten(body.as_slice()).await.unwrap();
        assert(resp.status_code().is_success());

        let doc = decode_bytes(resp.body_bytes()).unwrap();
        let code_str = match doc {
            JsonValue.JsonObject(fields) => match fields.get("code") {
                Maybe.Some(JsonValue.JsonString(s)) => s,
                _ => panic("missing 'code' field"),
            },
            _ => panic("expected JSON object"),
        };

        let r = handle_redirect(&code_str).await.unwrap();
        assert_eq(r.status_code().code(), 302);
        let location = r.headers().get(&"location").unwrap();
        assert_eq(location.as_str(), &"https://example.com");
    }
}
```

テストと形式検証を実行します:

```bash
$ verum verify
Verification Report:
============================================================
  ✓ codegen.generate: Proved in 28.000ms

Summary: 1 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 0 without obligations

$ verum test
   test shortl_test::codegen_produces_valid_code          ... ok
   test shortl_test::codegen_is_always_valid              ... ok (256 cases)
   test shortl_test::memory_store_round_trip              ... ok
   test shortl_test::shorten_then_redirect                ... ok
   all 4 tests passed
```

`verum verify` は `codegen.generate` を SMT ソルバーへディスパッチし、**コンパイル時に**その事後条件を証明します。続いて `verum test` がユニットテストおよびプロパティテスト（`@property` ごとにデフォルト 256 ケースを生成）を実行します。

## 9. 実行する {#9-run-it}

```bash
$ verum run --release
[INFO] listening on :8080

# 別のシェルで
$ curl -XPOST localhost:8080/shorten -d '{"target":"https://example.com"}'
{"code":"xk8q3mr"}

$ curl -v localhost:8080/s/xk8q3mr
< HTTP/1.1 302 Found
< location: https://example.com

$ curl localhost:8080/health
{"count":1}
```

## 10. 次のステップ {#10-what-s-next}

- **永続ストア**: `Store` プロトコルを実装する `PostgresStore` を書きます。他のコードの変更は不要です。
- **TLS**: `TlsConfig.server()` を `server.serve_tls(tls)` に渡します（[net → TLS](/ja/docs/stdlib/net/tls/) を参照）。
- **レート制限**: `RateLimiter` コンテキストを追加するか、`ListenerConfig.with_per_ip_max` で IP ごとの上限を設定します。
- **可観測性**: `ShortlHandler` を `core.net.weft.metrics` の `MetricsLayer` でラップし、リクエスト数とレイテンシのヒストグラムを記録します。

## 学んだこと {#what-you-learned}

- **ドメイン境界としての篩型。** `Code` と `TargetUrl` は構築時に不正な値を拒否するため、下流のコードで再チェックする必要がありません。
- **DI のためのコンテキストプロトコル。** 1 つの `Store` プロトコルに対してテスト用のインメモリ実装を用意し、本番用に差し替えます — モックフレームワークは不要です。
- **ループ不変条件付き `@verify(formal)`。** コード生成器の事後条件はテストだけでなく `verum verify` によって証明されます。
- **負荷上限付きの構造化並行性。** `WeftApp` が処理中の同時接続数を制限し、`nursery` がグレースフルシャットダウンのスコープを管理します。

## 関連項目 {#see-also}

- **[HTTP サーバークックブック](/ja/docs/cookbook/http-server)** — より小規模なバージョン。
- **[検証済みデータ構造チュートリアル](/ja/docs/tutorials/verified-data-structure)** — より深い SMT 検証。
- **[Nursery クックブック](/ja/docs/cookbook/nursery)** — 構造化並行性パターン。
