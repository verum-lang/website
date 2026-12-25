---
title: mesh
description: "服務網格整合（Envoy xDS、Kubernetes Gateway API）"
status: partial
locale: "zh-tw"
canonicalId: "stdlib/mesh"
canonicalSha256: "5a982b84de3e2d2e"
slug: "/zh-tw/docs/stdlib/mesh"
---

# `core.mesh` {#core-mesh}

**Layer 5.5 — 服務網格整合**

無代理（Proxyless）服務網格原語。目前涵蓋：

- **`mesh.xds`** — Envoy xDS v3（Aggregated Discovery Service）用戶端，用於動態設定 listener / cluster / route / endpoint / secret。
- **`mesh.k8s`** — Kubernetes API 伺服器用戶端，加上 Gateway API v1 CRD（Gateway、GatewayClass、HTTPRoute、TLSRoute）的具型別檢視（typed views）。

## `mesh.xds` — Envoy xDS v3 ADS {#mesh-xds-envoy-xds-v3-ads}

Aggregated Discovery Service（ADS）會透過單一雙向 gRPC（HTTP/2）串流，在 SotW（`StreamAggregatedResources`）與 Delta（`DeltaAggregatedResources`）兩種模式下多工傳輸 LDS / CDS / RDS / EDS / SDS 資源訂閱。它直接以**純 Verum** 建構於 `core.net.tcp`、`core.net.tls`、`core.net.http2` 與 `core.protobuf.wire` 之上——完全不含任何 C/C++ 墊片（shims），亦無外部 xDS 內建函式（intrinsics）。

### 模組配置 {#module-layout}

| 子模組 | 用途 |
|--------|------|
| `xds.error` | `XdsError`（連線 / 驗證 / 無效資源 / NACK / 超限 / 已取消 / 已關閉） |
| `xds.types` | `TypeUrl` 常數、`ResourceName`（+ `xdstp://` 命名）、`Node`、`AdsConfig` + `AdsAuth` |
| `xds.resources` | `Listener`、`Cluster`、`RouteConfiguration`、`ClusterLoadAssignment` 的具型別檢視 |
| `xds.client` | `AdsClient` — 串流管理、訂閱 / 取消訂閱、ACK / NACK、探索事件迭代 |

### 連線與訂閱 {#connect-and-subscribe}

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

### 探索迴圈 {#discovery-loop}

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

### 具型別資源 {#typed-resources}

- `Listener` — 名稱 + 位址 + 連接埠 + 過濾器鏈 + TLS 上下文
- `Cluster` — `ClusterDiscoveryType`（Static/Eds/Dns/OriginalDst）、`LbPolicy`（RoundRobin/LeastRequest/Random/Maglev/RingHash）、`UpstreamTlsContext`、`Http2Options`
- `RouteConfiguration` — `VirtualHost`、`Route`、`RouteMatch`（Prefix/Path/Regex/Connect）、`RouteAction`（ForwardCluster / WeightedClusters / Redirect / DirectResponse）
- `ClusterLoadAssignment` — `LocalityLbEndpoints` + 每個端點的 `HealthStatus`

透過 `Resource.raw_bytes` 保留原始 protobuf 位元組，以供不透明擴充（opaque extension）透傳使用。

## `mesh.k8s` — Kubernetes API + Gateway API CRD {#mesh-k8s-kubernetes-api-gateway-api-crds}

通用資源型的 kube-apiserver REST 用戶端：`list<T>` / `get<T>` / `create<T>` / `patch<T>` / `delete` / `watch<T>`，直接以**純 Verum** 建構於 `core.net.http1_client`、`core.net.tls`、`core.net.tcp` 與 `core.encoding.json` 之上。包含 Gateway API v1（`Gateway`、`GatewayClass`、`HTTPRoute`、`TLSRoute`）的具型別 CRD 結構描述（schemas）。

### 模組配置 {#module-layout-1}

| 子模組 | 用途 |
|--------|------|
| `k8s.config` | 具備 `load_default` / `load_context` / `from_endpoint` 的 `KubeConfig`；`AuthInfo`（Token / ClientCertificate / ExecPlugin / InCluster） |
| `k8s.client` | `KubeClient` 泛型、`ListOptions` 建構器、`WatchEvent<T>`、`Patch`（StrategicMerge / JsonMerge / JsonPatch / Apply） |
| `k8s.gateway` | `Gateway` + `GatewayClass` + `Listener` + `ListenerTls` + `AllowedRoutes` |
| `k8s.httproute` | `HTTPRoute` + `HttpRouteRule` + 全部 6 種 Gateway API v1 過濾器變體 |
| `k8s.tlsroute` | `TLSRoute`（SNI 比對）+ `TlsRouteRule` |

### 用戶端啟動 + 監看 {#client-bootstrap-watch}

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

### 伺服器端套用（Server-side apply） {#server-side-apply}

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

## 未來後端 {#future-backends}

`mesh` 傘狀模組在設計上刻意保持可擴充性。在 xDS 與 K8s 之外已規劃追蹤的後端包括：

- Istio 控制平面整合（建構於 xDS 之上）
- Consul Connect
- Linkerd destination API
- Open Service Mesh (OSM)

這些後端皆共享相同的 Verum 層級設計哲學：具型別的協定物件、具型別的錯誤、用於輪替或協調迴圈（reconcile loops）的非同步串流，以及建構於 `core.net` 與 `core.protobuf` 之上的純 Verum 網路通訊，不依賴任何外部 C/C++ 用戶端程式庫。
