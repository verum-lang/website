---
title: "mesh — 服务网格集成"
description: "服务网格集成（Envoy xDS、Kubernetes Gateway API）"
status: undocumented
locale: "zh"
canonicalId: "stdlib/mesh"
canonicalSha256: "1dbf4c75e7d0404a"
slug: "/zh/docs/stdlib/mesh"
---

# `core.mesh` {#core-mesh}

**第 5.5 层 — 服务网格集成**

无代理（proxyless）服务网格原语。当前涵盖：

- **`mesh.xds`** —— Envoy xDS v3（聚合发现服务，Aggregated Discovery Service）客户端，用于动态监听器 / 集群 / 路由 / 端点 / 密钥配置。
- **`mesh.k8s`** —— Kubernetes API-server 客户端以及 Gateway API v1 CRD（Gateway、GatewayClass、HTTPRoute、TLSRoute）的类型化视图。

## `mesh.xds` — Envoy xDS v3 ADS {#mesh-xds-envoy-xds-v3-ads}

聚合发现服务（ADS）在单个双向 gRPC（HTTP/2）流上同时支持 SotW（`StreamAggregatedResources`）与 Delta（`DeltaAggregatedResources`）两种模式，用于复用 LDS / CDS / RDS / EDS / SDS 资源订阅。它直接采用**纯 Verum**构建于 `core.net.tcp`、`core.net.tls`、`core.net.http2` 与 `core.protobuf.wire` 之上——零 C/C++ 垫片，也不依赖外部 xDS 内建函数。

### 模块布局 {#module-layout}

| 子模块 | 用途 |
|-----------|---------|
| `xds.error` | `XdsError`（连接 / 认证 / 无效资源 / NACK / 超限 / 已取消 / 已关闭） |
| `xds.types` | `TypeUrl` 常量、`ResourceName`（+ `xdstp://` 命名）、`Node`、`AdsConfig` + `AdsAuth` |
| `xds.resources` | `Listener`、`Cluster`、`RouteConfiguration`、`ClusterLoadAssignment` 的类型化视图 |
| `xds.client` | `AdsClient` —— 流管理、订阅 / 取消订阅、ACK / NACK、发现事件迭代 |

### 连接与订阅 {#connect-and-subscribe}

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

### 发现循环 {#discovery-loop}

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

### 类型化资源 {#typed-resources}

- `Listener` —— 名称 + 地址 + 端口 + 过滤器链 + TLS 上下文
- `Cluster` —— `ClusterDiscoveryType`（Static/Eds/Dns/OriginalDst）、`LbPolicy`（RoundRobin/LeastRequest/Random/Maglev/RingHash）、`UpstreamTlsContext`、`Http2Options`
- `RouteConfiguration` —— `VirtualHost`、`Route`、`RouteMatch`（Prefix/Path/Regex/Connect）、`RouteAction`（ForwardCluster / WeightedClusters / Redirect / DirectResponse）
- `ClusterLoadAssignment` —— `LocalityLbEndpoints` + 每个端点的 `HealthStatus`

原始 protobuf 字节通过 `Resource.raw_bytes` 保留，用于不透明扩展的透传。

## `mesh.k8s` — Kubernetes API + Gateway API CRD {#mesh-k8s-kubernetes-api-gateway-api-crds}

资源泛型的 kube-apiserver REST 客户端：`list<T>` / `get<T>` / `create<T>` / `patch<T>` / `delete` / `watch<T>`，直接采用**纯 Verum**实现于 `core.net.http1_client`、`core.net.tls`、`core.net.tcp` 与 `core.encoding.json` 之上。包含 Gateway API v1（`Gateway`、`GatewayClass`、`HTTPRoute`、`TLSRoute`）的类型化 CRD 模式。

### 模块布局 {#module-layout-1}

| 子模块 | 用途 |
|-----------|---------|
| `k8s.config` | 带有 `load_default` / `load_context` / `from_endpoint` 的 `KubeConfig`；`AuthInfo`（Token / ClientCertificate / ExecPlugin / InCluster） |
| `k8s.client` | `KubeClient` 泛型、`ListOptions` 构建器、`WatchEvent<T>`、`Patch`（StrategicMerge / JsonMerge / JsonPatch / Apply） |
| `k8s.gateway` | `Gateway` + `GatewayClass` + `Listener` + `ListenerTls` + `AllowedRoutes` |
| `k8s.httproute` | `HTTPRoute` + `HttpRouteRule` + 全部 6 种 Gateway API v1 过滤器变体 |
| `k8s.tlsroute` | `TLSRoute`（基于 SNI 匹配）+ `TlsRouteRule` |

### 客户端启动引导 + 监听 {#client-bootstrap-watch}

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

### 服务端应用（Server-side Apply） {#server-side-apply}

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

## 未来后端 {#future-backends}

`mesh` 总括模块在设计上具备良好的可扩展性。除 xDS + K8s 外，已跟踪规划的后端还包括：

- Istio 控制平面集成（构建于 xDS 之上）
- Consul Connect
- Linkerd destination API
- Open Service Mesh (OSM)

它们共享同一套 Verum 级设计哲学：类型化协议对象、类型化错误、用于轮转/调谐循环的异步流，以及基于 `core.net` 与 `core.protobuf` 的纯 Verum 网络实现，不依赖外部 C/C++ 客户端库。
