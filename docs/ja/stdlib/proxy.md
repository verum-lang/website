---
title: core.net.proxy — L7 リバースプロキシツールキット
description: 上流コネクションプール、アクティブヘルスチェック、ロードバランサ（ラウンドロビン、ランダム、重み付き最小接続）、Hystrix スタイルのサーキットブレーカ、バジェット付きリトライ層、およびトークンバケット／リーキーバケット／スライディングウィンドウ方式のレートリミッタ。API ゲートウェイおよびサービスメッシュデータプレーンのための構成要素です。
status: undocumented
locale: "ja"
canonicalId: "stdlib/proxy"
canonicalSha256: "eb664bc39ee21f01"
slug: "/ja/docs/stdlib/proxy"
---

# `core.net.proxy` — リバースプロキシツールキット {#core-net-proxy-reverse-proxy-toolkit}

`core.net.proxy` は、Verum のリバースプロキシスタックにおける*合成可能なミドルウェア*側のコンポーネントです。`core.net.weft` が完全なサーバサイドフレームワーク（ルーティング、ミドルウェアパイプライン、リクエスト／レスポンス型、アリーナ管理）を提供するのに対し、`core.net.proxy` はあらゆる本番プロキシに現れる個別のレジリエンスプリミティブ（上流プール、ヘルスチェック、ロードバランサ、サーキットブレーカ、リトライ層、レートリミッタ）を提供します。

各モジュールは単体でも使用可能であり（たとえばサーキットブレーカでデータベースドライバをラップしたり、レートリミッタのキーに認証済みユーザーを指定したりできます）、同時にすべてが共通の `Layer` / `Handler` プロトコルを介して Weft ミドルウェアパイプライン内で綺麗に合成できます。

## 設計根拠 {#design-rationale}

6 つのビルディングブロックへの分割（レート制限、リトライ、タイムアウト、上流プール、ヘルスチェック、サーキットブレーカ）は、すべての本番 L7 プロキシが最終的に収束する形状です。Envoy、HAProxy、Pingora はいずれも異なる名前で同じ集合を公開しています。その語彙（状態、しきい値、バジェット）を共有することで、Verum のプロキシコンポーネントは運用レベルでそのまま置き換え可能な互換性を持ちます。Envoy のランブックを読める運用担当者は、概念を学び直すことなく Verum スタックを運用できます。

## モジュール構成 {#module-layout}

| サブモジュール | 目的 |
|-----------|---------|
| `core.net.proxy.upstream_pool` | `Upstream`、`UpstreamPool`、`ConnectionLease` — オリジン単位の TCP 再利用 |
| `core.net.proxy.health_check` | `ProxyHealthStatus`、`HealthProbe`、`ActiveHealthChecker` — プローブ結果と健全性遷移 |
| `core.net.proxy.loadbalancer` | `LoadBalancer`（RoundRobin / Random / WeightedLeastConn）、`UpstreamEntry` |
| `core.net.proxy.circuit_breaker` | `CircuitBreakerLayer` — Hystrix スタイルの 3 状態 FSM |
| `core.net.proxy.retry` | `RetryLayer`、`RetryBudget` — グローバルバジェット付き指数バックオフ |
| `core.net.proxy.rate_limit` | `RateLimiter` プロトコル + `TokenBucket` / `LeakyBucket` / `SlidingWindow` |

## `Upstream` + プール {#upstream-pool}

`Upstream` はスキーム、ホスト、ポートによってオリジンを識別します。ラベルや重みは、コネクションプールのキーを変更することなく変えられます。`UpstreamPool.acquire` は TCP ストリームを新たに開くか、そのオリジン向けの新しいアイドルストリームを払い出します。返される `ConnectionLease` は、解放されるまでそのストリームを排他的に所有します。

```verum
mount core.net.http.HttpPoolConfig;
mount core.net.proxy.upstream_pool.{Upstream, UpstreamPool};

let origin = Upstream.new("http", "127.0.0.1", 8080);
let pool = UpstreamPool.new(HttpPoolConfig.new().with_max_idle(20).with_max_per_host(4));
```

### ストリームの解放 {#releasing-a-stream}

リースを破棄すると、そのストリームは再利用可能になります。アプリケーションエラーまたはプロトコルエラーの後は、`lease.close()` を呼び出してストリームを破棄してください。リースが有効な間は、`lease.stream_mut()` が TCP ストリームを借用します。オリジンが暗号化接続を要求する場合は、TLS を別途適用してください。

デフォルトのプールは、すべてのオリジン合計で最大 100 本、オリジンごとに最大 10 本のアイドルストリームを保持します。容量を 0 にすると保持は無効になります。あるオリジンが満杯のときは、プールはその最も古いアイドルストリームを置き換えます。合計上限に達しているときは、上限未満のオリジンへの返却であっても、返されたストリームをクローズします。`idle_count(&origin)` は保持されているエントリ数を報告します。チェックアウト時には、アイドル経過時間が `idle_timeout_ms` に達したエントリ、またはオープンからの経過時間が設定された最大生存期間に達したエントリを破棄します。どちらの経過時間も単調時刻（monotonic time）を使用します。デフォルトのアイドルタイムアウトは 90 秒で、最大生存期間が 0 の場合は無制限の経過時間を許容します。

## ヘルスチェック {#health-checks}

`ActiveHealthChecker` は `Upstream` と共有された `ProxyHealthStatus` を `HealthCheck` ポリシーと組にします。トランスポートは非同期の `HealthProbe.probe(&self, upstream, path, timeout_ms)` を実装し、`Result<Bool, HealthCheckError>` を返します。成功したプローブは `Ok(true)`、不成功のレスポンスは `Ok(false)`、トランスポートの失敗は `Err` を返します。

`tick` は試行回数をカウントし、レスポンスを記録します。トランスポートエラーは呼び出し元へ返します。周期的な `run` ループはそのような各エラーを 1 回の失敗プローブとして記録し、設定された間隔の後に続行します。`HealthCheck.active(period_ms, path)` は 1,000 ms のタイムアウトを使用し、3 回連続の失敗で上流を不健全（unhealthy）とマークし、2 回連続の成功で復帰させます。`stop()` はループの終了を要求します。無効化されたポリシーおよびパッシブポリシーは `run` から直ちに戻ります。

## ロードバランサ {#load-balancers}

```verum
public type LoadBalancer is
    | RoundRobin
    | Random
    | WeightedLeastConn;

public type UpstreamEntry is {
    upstream: Upstream,
    health: ProxyHealthStatus,
    in_flight: Shared<AtomicInt>,
};
```

| ポリシー | 使いどころ |
|--------|-------------|
| `RoundRobin` | 均一な負荷、同質な上流 — 最もシンプルな選択肢 |
| `Random` | 偏った負荷；協調コストや「next」カウンタへのサンダリングハードを回避 |
| `WeightedLeastConn` | 混在した処理能力；`argmin(in_flight / weight)` を選択 — Envoy / HAProxy のデフォルト |

`LbPool.pick(request_salt)` は選択されたエントリのインデックスを `Maybe<Int>` として返します。空のプールや健全なエントリがないプールは `Maybe.None` を返します。`entry(index)` は対応するエントリを借用し、負のインデックスや範囲外のインデックスに対しては `Maybe.None` を返します。リクエストを割り当てる際に `mark_acquire()` を呼び出し、完了時に `mark_release()` を呼び出してください。重み付き最小接続（Weighted least connections）は 1 未満の重みを 1 として扱います。インタープリタでは、エントリをマークすると次の選択が更新されます。ネイティブ macOS 向けにこのプールをビルドすると、コンストラクタ内の共有アトミックカウンタの特殊化中に失敗する場合があります。

## サーキットブレーカ（RFC 準拠の 3 状態モデル） {#circuit-breaker-rfc-shaped-three-state}

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: consecutive_failures ≥ failure_threshold
    Open --> HalfOpen: now - opened_at ≥ reset_timeout
    HalfOpen --> Closed: consecutive_successes ≥ success_threshold
    HalfOpen --> Open: any failure
```

```verum
mount core.net.proxy.circuit_breaker.{CircuitBreakerLayer};

let breaker = CircuitBreakerLayer.new(
    /* failure_threshold   */ 5,
    /* reset_timeout_ms    */ 10_000,
    /* success_threshold   */ 3,
);
```

### 失敗の分類 {#failure-classification}

ブレーカが呼び出しを*失敗*としてカウントするのは、**次のいずれか**が成り立つ場合のみです：

- 内部ハンドラが `Err(_)` を返し、かつそのエラーの `ErrorCategory` が `Transient` または `Upstream` である（ネットフレームワーク仕様 §5.6 リトライ可能性マトリクスに準拠）。
- レスポンスステータスが `502 / 503 / 504` である。

4xx レスポンスは失敗では**ありません** — 不正な形式のクライアントリクエストによって他のすべてのクライアントに対するブレーカが遮断されるべきではないためです。これが、「400 Bad Request に対する盲目的なリトライ」というバグクラスを回避する仕様上の重要な洞察です。

## バジェット付きリトライ層 {#retry-layer-with-budgets}

```verum
mount core.net.proxy.retry.{RetryLayer, RetryBudget};
mount core.time.duration.{Duration};

let budget = RetryBudget.new(/* 上限リトライ数/秒 */ 100);
// `new` は試行回数上限のみを取る; バックオフとバジェットは
// コンストラクタ引数ではなくビルダーステップである。
let retry = RetryLayer.new(3)
    .with_backoff(25, 1000)
    .with_budget(budget.clone());
```

指数バックオフ：*i* 回目のリトライは `2^i × backoff_base_ms` 待機し、上限は `backoff_max_ms` です。オプションの `RetryBudget` は共有トークンバケットであり、*リトライストーム*（すべての上流が劣化しているときにリトライが障害を増幅させる現象）を防ぎます。典型的な設定はライブ RPS の 10% を余裕枠（ヘッドルーム）とするもので、バジェットはタイマータスク経由で定期的に `refill` されます。

### リトライ可能性 {#retryability}

デフォルトでは、この層は POST のような非べき等リクエストを 1 回だけ転送し、ステータスとボディを含む上流レスポンスを返します。GET のようなべき等リクエストでは、HTTP 502、503、504 および `Transient` または `Upstream` カテゴリのエラーが再試行の対象となります。この層はバックオフ待機前に共有バジェットを確認します。バジェットが空であれば、最後の上流エラーを返します。HTTP 503 の場合、そのエラーは `WeftError.UpstreamIo("upstream 503")` です。リトライが成功すると、新しい上流レスポンスが返されます。

## レート制限 {#rate-limiting}

```verum
public type RateDecision is
      Admit
    | NotNow(Duration);  // 429 レスポンス用の retry-after

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};
```

すべて `RateLimiter` を実装する 3 つの古典的アルゴリズムです：

| リミッタ | 意味論 | ユースケース |
|---------|-----------|----------|
| `TokenBucket` | 容量 *C*、補充率 *R* — *C* までのバーストを許容し、長期レートを *R* に制御 | バーストを許容する公平な制限（API キー） |
| `LeakyBucket` | 容量 *C* のキューを通じた固定レート排出 — 出力を厳密に *R* req/s へ平滑化 | イグレスシェーピング、送信レートの整合 |
| `SlidingWindow` | スムーズなロールオーバー付きで直近 *W* 秒間に *N* イベント | 厳格な「1 分あたり *N* 回」のクォータ、バースト不可 |

`cost` パラメータにより、呼び出し側は均一でない操作に課金できます。たとえば重いエンドポイントに対して `try_admit(cost = 10)` とすることで、1 リクエストで同じバケットから 10 トークンを消費できます。

### キー付きリミッタ {#keyed-limiters}

```verum
public type KeyedRateLimiter<K> is { /* Map<K, Heap<RateLimiter>> */ };
```

IP ごと、認証済みユーザーごと、API トークンごとなど、キーごとに 1 つのリミッタを配置します。キー空間はマップ内の容量と LRU 追い出しポリシーによって制限されているため、悪意のある呼び出し側が新しいキーを大量生成してメモリを枯渇させることはできません。

## Weft パイプラインでの合成 {#composition-in-a-weft-pipeline}

```verum
mount core.net.weft.service.{Layer, ServiceBuilder};
mount core.net.weft.backpressure.{RateLimitLayer};
mount core.net.proxy.{circuit_breaker.CircuitBreakerLayer,
                      retry.{RetryLayer, RetryBudget},
                      upstream_pool.UpstreamPool};

fn build_proxy(pool: UpstreamPool) -> Service {
    // `Service` はプロトコル (`core/net/weft/service.vr`) であり `builder` を持たない;
    // 層を合成する型は `ServiceBuilder` であり、最内部のサービス
    // （ここではプールを所有するハンドラ）をラップしてから `build()` する。
    ServiceBuilder.new(proxy_handler(pool))
        .layer(RateLimitLayer.new(1000, 1000))      // rate_per_sec, burst
        .layer(CircuitBreakerLayer.new(5, 10_000, 3))
        .layer(RetryLayer.new(3)
                   .with_backoff(25, 1000)
                   .with_budget(RetryBudget.new(100)))
        .build()
}
```

各 `Layer` は同じプロトコル（`Handler` をラップし、新しい `Handler` を生成する）を実装しているため、上記の積み重ね順序は*内側から外側へ*読みます。すなわち、最初にレート制限、次にサーキットブレーカ、次にリトライ、そして最後に上流プールにアクセスするハンドラとなります。

各層の API は以下の宣言を使用します：

* レート制限層は **`RateLimitLayer`**（`core/net/weft/backpressure.vr`）であり、`new(rate_per_sec, burst)` で構築します。`RateLimiter` は `TokenBucket` などが実装する**プロトコル**であり、`token_bucket` コンストラクタは持ちません。
* `RetryLayer.new` は引数を **1 つ**（`max_attempts`）だけ取ります。バックオフとバジェットは位置引数ではなくビルダーメソッド — `.with_backoff(base_ms, max_ms)` および `.with_budget(..)` — であり、ラッパーは裸の `Some` ではなく常に `Maybe.Some` です。
* **`UpstreamPool` は層（layer）ではありません。** `as_layer` を持たず、スタックの中に置くことはアーキテクチャの誤解になります。プールは最内部のハンドラが保持するリソースであり、ハンドラをラップするものではありません。層は `Handler` をラップし、プールはラップされたハンドラが最終的にバイト列を送り出す先です。

## パフォーマンス上の注意 {#performance-notes}

| 操作 | コスト |
|-----------|------|
| `TokenBucket.try_admit` | 1 × アトミック fetch-sub + クロック読み取り — 約 15 ns |
| `CircuitBreaker` パススルー（Closed 状態） | 1 × アトミック load — 約 5 ns |
| `UpstreamPool.acquire`（ヒット時） | 1 × Mutex + FIFO pop — 約 80 ns |
| `UpstreamPool.acquire`（ミス時、新規 TCP オープン） | OS 依存 — 0.1 ms ～ 100 ms |
| `LoadBalancer.WeightedLeastConn.pick` | O(上流数) — エントリあたり 1 アトミック load |

すべてのアトミック操作は、消費パスで `MemoryOrdering.AcqRel`、補充パスで `Release` を使用しています。これはホットパスに `SeqCst` のペナルティを課すことなく並べ替えを防ぐのに十分です。

## 先送りされた機能 {#deferred}

| 機能 | 状態 |
|---------|--------|
| Maglev / コンシステントハッシング | フェーズ 3 — キャッシュ局所性要件によりブロック中 |
| Power-of-two-choices | フェーズ 3 |
| 上流接続あたりの HTTP/2 多重化 | フェーズ 3 — 現在は 1 リクエスト / TCP 接続 |
| KTLS / `io_uring send-zc` ハンドオフ | ネットフレームワーク §6.17 へ延期 |
| オブザーバベースのパッシブヘルス | 配線済み；公開 API はステージング中 |

## 関連項目 {#see-also}

- [`stdlib/net/weft`](/ja/docs/stdlib/net/weft/overview) — これらのプリミティブが置かれる、より広範なリバースプロキシフレームワーク。
- [`stdlib/net`](/ja/docs/stdlib/net) — TCP、TLS、HTTP ベース層。
- [`stdlib/metrics`](/ja/docs/stdlib/metrics) — ここにあるすべての層は可視化のために Prometheus 形式のカウンタ／ヒストグラムを公開します。
