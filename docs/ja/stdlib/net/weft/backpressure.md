---
sidebar_position: 10
title: "バックプレッシャーと負荷制限"
description: "3 層のバックプレッシャー（poll_ready / 有界チャネル / フロー制御）。ConcurrencyLimitLayer、RateLimitLayer、LoadShedLayer、AdaptiveConcurrencyLayer (Vegas)、CoDelLayer（滞在時間アドミッション）、テナント対応 WFQ。"
locale: "ja"
canonicalId: "stdlib/net/weft/backpressure"
canonicalSha256: "6dc8b82ad3e29ae5"
slug: "/ja/docs/stdlib/net/weft/backpressure"
---

# `core.net.weft.backpressure` {#core-net-weft-backpressure}

隠蔽不可能な 3 つの層のバックプレッシャーであり、すべてが型付きかつ明示的です。

ソース:

- `core/net/weft/backpressure.vr` — 固定上限レイヤーおよび CoDel 滞在時間アドミッション。
- `core/net/weft/adaptive.vr` — Vegas 適応的並行性制御。

## 3 軸モデル {#three-axis-model}

| 軸 | 場所 | メカニズム |
|---|---|---|
| 1. `Service.poll_ready` | サービスプロトコルレベル | `Pending`（容量不足）または `Err(Overloaded)`（拒否）を返します。 |
| 2. 有界 nursery チャネル | タスク間通信 | 下流キューが満杯の場合、プロデューサがブロックします。 |
| 3. トランスポートフロー制御 | ワイヤレベル | HTTP/2 `WINDOW_UPDATE`、HTTP/3 ストリームクレジット、TCP 受信ウィンドウ。 |

隠れたキュー（無界の `mpsc` や無造作な spawn-and-forget）は構造上**導入不可能**です — Verum では有界チャネルがデフォルトであり、無界バリアントは公開標準ライブラリに存在しません。

## レイヤー 1: `ConcurrencyLimitLayer` {#layer-1-concurrencylimitlayer}

利用可能なリクエスト数を固定の整数で制限します。

```verum
// 格納された上限値ではなくライブセマフォ: レイヤーがパーミットを保持するため、
// インフライト数はセマフォのものそのものであり、別途同期を保つ必要がありません。
public type ConcurrencyLimitLayer is { permits: Shared<Semaphore> };

implement ConcurrencyLimitLayer {
    public fn new(max_in_flight: Int) -> ConcurrencyLimitLayer;
}
```

動作:

- 現在の利用可能数を追跡します。
- 上限に達している場合、`poll_ready` は `Pending` を返します。
- `call` はディスパッチ前にインクリメントし、完了後にデクリメントします。

ユースケース: 既知の並行性上限を持つ下流サービス（例：小さなコネクションプールを持つデータベース）を保護する場合。

## レイヤー 1: `RateLimitLayer` {#layer-1-ratelimitlayer}

トークンバケット方式のレートリミッタです。

```verum
// `RateConfig` は存在しません。2 つの数値はコンストラクタ引数であり、
// レイヤーが保持するのは稼働中のバケットです。
public type RateLimitLayer is { state: Shared<TokenBucket> };

implement RateLimitLayer {
    public fn new(rate_per_sec: Int, burst: Int) -> RateLimitLayer;
}
```

動作:

- 1 秒あたり `rps` の割合でトークンを補充します。
- バケットの上限を `burst` に制限します。
- トークンが利用可能になるまで `poll_ready` は `Pending` を返します。
- `call` はトークンを 1 つ消費します。

`Pending` セマンティクスにより、バックプレッシャー対応のクライアント（または上流レイヤー）はこの制限を拒否ではなくキューとして認識します。代わりに拒否を行いたい場合は、内側を `LoadShedLayer` でラップしてください。

## レイヤー 1: `LoadShedLayer` {#layer-1-loadshedlayer}

内側からの `Pending` を即座に `Err(Overloaded)` へ変換します。

```verum
// ジェネリックではなく、内側サービスをラップもしません — スタックが参照する
// プレーンなポリシー値であり、負荷制限時に通知する Retry-After を保持します。
public type LoadShedLayer is { retry_after_seconds: Int };

implement LoadShedLayer {
    public fn default() -> LoadShedLayer;                    // 1 秒
    public fn with_retry_after(seconds: Int) -> LoadShedLayer;
}
```

内側サービスからの `poll_ready == Pending` は、即座に `call(req) -> Err(Overloaded)` へと変換されます。フレームワークのレスポンスは、`retry_after_seconds` を `Retry-After` ヘッダに持つ 503 Service Unavailable となります。

ユースケース: 無制限のキューイングよりもフェイルファストを好むエッジサーバー。クライアントは提示された遅延の後にリトライするため、サーバーがキューの深さを抱え込むのを防ぎます。

## レイヤー 1: `AdaptiveConcurrencyLayer` (Vegas) {#layer-1-adaptiveconcurrencylayer-vegas}

Netflix の concurrency-limits アルゴリズム（Vegas）の移植です。

```verum
public type AdaptiveConcurrencyLayer is { /* opaque */ };

implement AdaptiveConcurrencyLayer {
    public fn vegas() -> AdaptiveConcurrencyLayer;
}
```

動作:

- 最小 RTT（`alpha`）と現在の RTT を継続的に計測します。
- 現在の RTT が alpha に対して上昇している場合 — 下流でのキュー蓄積を示唆 — 並行性上限を狭めます。
- 現在の RTT が alpha 以下である場合 — 容量がボトルネックではない — 上限を広げます。
- 上限値は減衰ステップを伴いながら最大値まで拡大し、最小値まで縮小します。

自己調整型: 手動で `max` を調整する必要はありません。過負荷時にキューイングより拒否を優先するエッジ用途では `LoadShedLayer` と組み合わせて使用してください。

## レイヤー 1: `CoDelLayer` — 滞在時間アドミッション {#layer-1-codellayer-sojourn-time-admission}

アプリケーション層の FQ-CoDel です。

```verum
// `CoDelConfig` や `min_concurrency` の下限は存在しません。2 つの調整パラメータは
// 稼働状態と並んでレイヤー上に配置されます。
public type CoDelLayer is {
    target_ms:   Int,
    interval_ms: Int,
    state:       Shared<CoDelState>,
};

implement CoDelLayer {
    public fn new() -> CoDelLayer;      // target 5 ms, interval 100 ms
    public fn with_target_interval(target_ms: Int, interval_ms: Int) -> CoDelLayer;
}
```

動作:

- リスナーが付与した `x-weft-submitted-at` ヘッダを読み取り、リクエストごとの滞在時間を計算します。
- p95 滞在時間を追跡します。
- p95 が `interval_ms` 連続秒間にわたり `target_ms` を超えた場合、内側の並行性上限を 25% 狭めます。
- p95 が `interval_ms` の間それを下回り続けた場合、内側が許容する上限まで 25% 拡大します。

ユースケース: カーネルレベルのキュー管理とは独立して、アプリケーション層におけるバッファブロート（bufferbloat）からアプリケーションを保護する場合。

## テナント重み付けアドミッション {#tenant-weighted-admission}

`WfqLayer.with_quantum_us(quantum)` はアドミッションコントローラを作成します。`WfqLayer.new()` によるデフォルトのクォンタムは 1,000 マイクロ秒です。`register_tenant(name, weight)` で正の重みを登録します。重みを更新しても、テナントの累積クレジットは保持されます。

`admit(tenant, cost_us)` を呼び出すたびに、そのテナントのクレジットに `quantum × weight` が加算されます。残高が正のコストを満たしていれば、コントローラはコストを差し引いてリクエストを許可します。そうでなければ、次の試行のためにクレジットを保持します。非正のコストは拒否されます。デフォルトが登録されている場合、未登録のテナントは `_default` 残高を共有します。デフォルトがない場合、正のコストを持つ未登録テナントのリクエストは許可されます。

ハンドラは `x-weft-tenant` と `x-weft-cost-us` を読み取ります。テナントが欠落している場合は `_default` が選択されます。コストが欠落しているかパースできない場合は、構成されたクォンタムが選択されます。拒否された場合は呼び出し元に `WeftError.Overloaded` を返します。

## ハンドライベントループ向けの `select biased` {#select-biased-for-handler-event-loop}

接続イベントループを作成するハンドラ作成者向け:

```verum
select biased {
    _ = shutdown_signal.await => return drain_and_stop(),
    req = high_priority_queue.recv().await => handle_critical(req).await,
    req = normal_queue.recv().await => handle(req).await,
    req = low_priority_queue.recv().await => {
        if admission_limit.try_acquire() {
            handle(req).await
        } else {
            respond(503, "Retry-After: 5")
        }
    },
    _ = timeout(100.millis()).await => continue,
}
```

`select biased` は宣言順にアームをチェックします。`biased` を付けない場合、ランタイムは飢餓を防ぐためにアームの順序をランダム化します。明示的な優先順位付けには `biased` を、公平性には通常の `select` を使用してください。

## 合成順序 {#composition-order}

典型的なエッジサーバーのバックプレッシャースタック:

```verum
let svc = ServiceBuilder.new(handler)
    .layer(WfqLayer.new())                       // または .with_quantum_us(n)
    .layer(CoDelLayer.new())                     // 目標 5 ms、間隔 100 ms
    .layer(AdaptiveConcurrencyLayer.vegas(16, 4, 256))   // 初期値/最小値/最大値
    .layer(LoadShedLayer.default())              // Pending を Err に変換
    .build();
```

外側から内側へ:

1. WFQ がテナント間でスケジューリングを行う — 公平性ゲート。
2. CoDel がバッファブロート時に内側の並行性を狭める — 健全性ゲート。
3. Vegas が並行性上限を適応させる — 容量ゲート。
4. LoadShed が残りの `Pending` を 503 に変換する — フェイルファストゲート。

## 負荷制限ポリシー {#load-shedding-policy}

`poll_ready() == Err(Overloaded)` の場合、フレームワークは以下のように応答します。

- HTTP/1.1 / HTTP/2 / HTTP/3: `Retry-After` ヘッダ（秒単位）付きの `503 Service Unavailable`。
- WebSocket: コード 1013（Try Again Later）の `Close` フレーム。
- Connect / gRPC: ステータス `RESOURCE_EXHAUSTED` と同等のリトライヒント。

retry-after 値は失敗したレイヤーのヒントから取得されるか、レイヤー固有のデフォルト定数になります。

## ステータス {#status}

- **実装**: ConcurrencyLimit、RateLimit、LoadShed、Vegas 適応制御、CoDel、WFQ — すべて完了。
- **適合性**: `backpressure_basic`、`adaptive_basic`、`codel_wfq_admission`、`slow_loris_pool_exhaustion` テストが合格。
- **フェーズ**: Phase 2 完了。クロステナント SLA 優先順位付けは Phase 6 のフォローアップ事項です。

## 関連ドキュメント {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Connection — HTTP/1.1 パイプライン](./connection)
- [エラーモデル](./error)
