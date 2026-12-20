---
title: "mesh — サービスメッシュ連携"
description: "サービスメッシュ連携（Envoy xDS、Kubernetes Gateway API）"
status: undocumented
locale: "ja"
canonicalId: "stdlib/mesh"
canonicalSha256: "1dbf4c75e7d0404a"
slug: "/ja/docs/stdlib/mesh"
---

# `core.mesh` {#core-mesh}

**Layer 5.5 — サービスメッシュ連携**

プロキシレスなサービスメッシュ向けプリミティブです。現在は以下をカバーしています。

- **`mesh.xds`** — listener / cluster / route / endpoint / secret の動的設定を取得する Envoy xDS v3（Aggregated Discovery Service）クライアント。
- **`mesh.k8s`** — Kubernetes API サーバークライアントおよび Gateway API v1 CRD（Gateway、GatewayClass、HTTPRoute、TLSRoute）の型付きビュー。

## `mesh.xds` — Envoy xDS v3 ADS {#mesh-xds-envoy-xds-v3-ads}

Aggregated Discovery Service は、LDS / CDS / RDS / EDS / SDS のリソース購読を単一の双方向 gRPC（HTTP/2）ストリーム上で SotW（`StreamAggregatedResources`）および Delta（`DeltaAggregatedResources`）の両モードで多重化します。C/C++ シムや外部 xDS 組み込み関数を一切用いず、`core.net.tcp`、`core.net.tls`、`core.net.http2`、`core.protobuf.wire` の上に**純粋な Verum** で直接実装されています。

### モジュール構成 {#module-layout}

| サブモジュール | 目的 |
|----------------|------|
| `xds.error` | `XdsError`（接続 / 認証 / 無効なリソース / NACK / 上限超過 / キャンセル / クローズ） |
| `xds.types` | `TypeUrl` 定数、`ResourceName`（および `xdstp://` 命名）、`Node`、`AdsConfig` + `AdsAuth` |
| `xds.resources` | `Listener`、`Cluster`、`RouteConfiguration`、`ClusterLoadAssignment` の型付きビュー |
| `xds.client` | `AdsClient` — ストリーム管理、subscribe / unsubscribe、ACK / NACK、ディスカバリイベント反復 |

### 接続と購読 {#connect-and-subscribe}

```verum
mount core.mesh.xds.*;
mount core.mesh.xds.types.AdsAuth;
mount core.time.duration.Duration;

let node = Node.new("sidecar-0".into(), "my-cluster".into())
    .with_locality("us-east".into(), "us-east-1a".into(), None)
    .with_user_agent("verum-envoy".into(), "0.1".into());

let config = AdsConfig.new("istiod:15010".into(), node)
    .with_auth(AdsAuth.Bearer("token".into()))
    .with_use_delta(true)                         // Envoy 1.15+ / Istio 1.8+
    .with_keepalive(Duration.from_secs(10));

let client = AdsClient.connect(config).await?;

let names: [ResourceName; 0] = [];
let sub = client.subscribe(
    TypeUrl.new(TypeUrl.LISTENER.into()),
    &names,
).await?;
```

### ディスカバリループ {#discovery-loop}

```verum
loop {
    match client.next_response().await? {
        DiscoveryEvent.Sotw(resp)  => apply_sotw(resp),
        DiscoveryEvent.Delta(delta) => apply_delta(delta),
        DiscoveryEvent.Reconnected { .. } => continue,
        DiscoveryEvent.Disconnected(_) => break,
    }
}
```

### 型付きリソース {#typed-resources}

- `Listener` — 名前 + アドレス + ポート + フィルタチェーン + TLS コンテキスト
- `Cluster` — `ClusterDiscoveryType`（Static / Eds / Dns / OriginalDst）、`LbPolicy`（RoundRobin / LeastRequest / Random / Maglev / RingHash）、`UpstreamTlsContext`、`Http2Options`
- `RouteConfiguration` — `VirtualHost`、`Route`、`RouteMatch`（Prefix / Path / Regex / Connect）、`RouteAction`（ForwardCluster / WeightedClusters / Redirect / DirectResponse）
- `ClusterLoadAssignment` — `LocalityLbEndpoints` とエンドポイントごとの `HealthStatus`

不透明な拡張のパススルーのために、生の protobuf バイト列は `Resource.raw_bytes` 経由で保持されます。

## `mesh.k8s` — Kubernetes API と Gateway API CRD {#mesh-k8s-kubernetes-api-gateway-api-crds}

リソース汎用な kube-apiserver REST クライアントです：`list<T>` / `get<T>` / `create<T>` / `patch<T>` / `delete` / `watch<T>` を、`core.net.http1_client`、`core.net.tls`、`core.net.tcp`、および `core.encoding.json` の上に**純粋な Verum** で直接実装しています。Gateway API v1（`Gateway`、`GatewayClass`、`HTTPRoute`、`TLSRoute`）向けの型付き CRD スキーマを備えています。

### モジュール構成 {#module-layout-1}

| サブモジュール | 目的 |
|----------------|------|
| `k8s.config` | `load_default` / `load_context` / `from_endpoint` を備えた `KubeConfig`、`AuthInfo`（Token / ClientCertificate / ExecPlugin / InCluster） |
| `k8s.client` | `KubeClient` ジェネリクス、`ListOptions` ビルダー、`WatchEvent<T>`、`Patch`（StrategicMerge / JsonMerge / JsonPatch / Apply） |
| `k8s.gateway` | `Gateway` + `GatewayClass` + `Listener` + `ListenerTls` + `AllowedRoutes` |
| `k8s.httproute` | `HTTPRoute` + `HttpRouteRule` + 全 6 種類の Gateway API v1 フィルタバリアント |
| `k8s.tlsroute` | `TLSRoute`（SNI マッチ）+ `TlsRouteRule` |

### クライアントの起動とウォッチ {#client-bootstrap-watch}

```verum
mount core.mesh.k8s.*;
mount core.async.cancellation.CancellationToken;

let cfg = KubeConfig.load_default().await?;
let client = KubeClient.connect(cfg).await?;

let ns = &"istio-system".into();
let token = CancellationToken.new();
let mut stream = client.watch<HTTPRoute>(
    &"gateway.networking.k8s.io/v1".into(),
    &"httproutes".into(),
    Some(ns),
    &ListOptions.new().with_labels("app=api".into()),
    &token,
);

loop {
    match stream.next().await {
        Some(WatchEvent.Added(route))    => apply(route),
        Some(WatchEvent.Modified(route)) => reconcile(route),
        Some(WatchEvent.Deleted(route))  => retire(route),
        Some(WatchEvent.Bookmark { resource_version })
            => persist_rv(resource_version),
        Some(WatchEvent.Expired(_))     => re_list().await?,
        Some(WatchEvent.StreamError(_)) | None => break,
    }
}
```

### サーバーサイド Apply {#server-side-apply}

```verum
client.patch<Gateway>(
    &"gateway.networking.k8s.io/v1".into(),
    &"gateways".into(),
    Some(ns),
    &"main".into(),
    &Patch.Apply {
        field_manager: "verum-operator".into(),
        body: "apiVersion: gateway.networking.k8s.io/v1\n...".into(),
    },
).await?;
```

## 今後のバックエンド {#future-backends}

`mesh` アンブレラモジュールは意図的に拡張可能に設計されています。xDS および K8s 以外に予定されているバックエンドは次のとおりです。

- Istio コントロールプレーン連携（xDS 上に構築）
- Consul Connect
- Linkerd destination API
- Open Service Mesh (OSM)

いずれも同じ Verum レベルの設計方針を共有しています：型付きプロトコルオブジェクト、型付きエラー、ローテーション／リコンサイルループ用の非同期ストリーム、そして外部の C/C++ クライアントライブラリに依存しない `core.net` と `core.protobuf` 上の純粋 Verum ネットワーキングです。
