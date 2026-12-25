---
title: mesh
description: "Tích hợp service-mesh (Envoy xDS, Kubernetes Gateway API)"
status: partial
locale: "vi"
canonicalId: "stdlib/mesh"
canonicalSha256: "5a982b84de3e2d2e"
slug: "/vi/docs/stdlib/mesh"
---

# `core.mesh` {#core-mesh}

**Tầng 5.5 — Tích hợp service-mesh**

Các thành phần cơ bản cho service-mesh không dùng proxy (proxyless). Hiện tại bao gồm:

- **`mesh.xds`** — client Envoy xDS v3 (Aggregated Discovery Service)
  để cấu hình động listener / cluster / route / endpoint / secret.
- **`mesh.k8s`** — client Kubernetes API-server cùng các khung nhìn định kiểu cho
  Gateway API v1 CRDs (Gateway, GatewayClass, HTTPRoute, TLSRoute).

## `mesh.xds` — Envoy xDS v3 ADS {#mesh-xds-envoy-xds-v3-ads}

Aggregated Discovery Service ghép kênh các đăng ký tài nguyên LDS / CDS / RDS / EDS
/ SDS trên một luồng gRPC (HTTP/2) hai chiều duy nhất
ở cả chế độ SotW (`StreamAggregatedResources`) lẫn Delta
(`DeltaAggregatedResources`). Nó được triển khai trực tiếp bằng **thuần
Verum** trên `core.net.tcp`, `core.net.tls`, `core.net.http2`, và
`core.protobuf.wire` — không dùng lớp đệm (shim) C/C++ và không có intrinsic xDS bên ngoài.

### Bố cục mô-đun {#module-layout}

| Mô-đun con | Mục đích |
|------------|----------|
| `xds.error` | `XdsError` (kết nối / xác thực / tài nguyên không hợp lệ / NACK / vượt giới hạn / đã hủy / đã đóng) |
| `xds.types` | Các hằng số `TypeUrl`, `ResourceName` (+ đặt tên `xdstp://`), `Node`, `AdsConfig` + `AdsAuth` |
| `xds.resources` | Khung nhìn định kiểu của `Listener`, `Cluster`, `RouteConfiguration`, `ClusterLoadAssignment` |
| `xds.client` | `AdsClient` — quản lý luồng, subscribe / unsubscribe, ACK / NACK, lặp sự kiện khám phá (discovery-event) |

### Kết nối và đăng ký {#connect-and-subscribe}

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

### Vòng lặp khám phá {#discovery-loop}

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

### Tài nguyên định kiểu {#typed-resources}

- `Listener` — tên + địa chỉ + cổng + chuỗi bộ lọc (filter chains) + ngữ cảnh TLS
- `Cluster` — `ClusterDiscoveryType` (Static/Eds/Dns/OriginalDst),
  `LbPolicy` (RoundRobin/LeastRequest/Random/Maglev/RingHash),
  `UpstreamTlsContext`, `Http2Options`
- `RouteConfiguration` — `VirtualHost`, `Route`, `RouteMatch`
  (Prefix/Path/Regex/Connect), `RouteAction` (ForwardCluster /
  WeightedClusters / Redirect / DirectResponse)
- `ClusterLoadAssignment` — `LocalityLbEndpoints` + trạng thái từng điểm cuối
  `HealthStatus`

Các byte protobuf thô được giữ nguyên qua `Resource.raw_bytes` để truyền thẳng
các phần mở rộng mờ (opaque extension).

## `mesh.k8s` — Kubernetes API + Gateway API CRDs {#mesh-k8s-kubernetes-api-gateway-api-crds}

REST client tổng quát theo tài nguyên cho kube-apiserver: `list<T>` / `get<T>` /
`create<T>` / `patch<T>` / `delete` / `watch<T>`, được triển khai trực tiếp bằng
**thuần Verum** trên `core.net.http1_client`, `core.net.tls`, `core.net.tcp`,
và `core.encoding.json`. Bao gồm các lược đồ CRD định kiểu cho Gateway API v1
(`Gateway`, `GatewayClass`, `HTTPRoute`, `TLSRoute`).

### Bố cục mô-đun {#module-layout-1}

| Mô-đun con | Mục đích |
|------------|----------|
| `k8s.config` | `KubeConfig` với `load_default` / `load_context` / `from_endpoint`; `AuthInfo` (Token / ClientCertificate / ExecPlugin / InCluster) |
| `k8s.client` | `KubeClient` tổng quát, trình tạo `ListOptions`, `WatchEvent<T>`, `Patch` (StrategicMerge / JsonMerge / JsonPatch / Apply) |
| `k8s.gateway` | `Gateway` + `GatewayClass` + `Listener` + `ListenerTls` + `AllowedRoutes` |
| `k8s.httproute` | `HTTPRoute` + `HttpRouteRule` + toàn bộ 6 biến thể bộ lọc Gateway API v1 |
| `k8s.tlsroute` | `TLSRoute` (khớp theo SNI) + `TlsRouteRule` |

### Khởi tạo client + theo dõi (watch) {#client-bootstrap-watch}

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

### Áp dụng phía máy chủ (Server-side apply) {#server-side-apply}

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

## Các backend tương lai {#future-backends}

Nhóm mô-đun `mesh` được thiết kế có chủ đích để dễ mở rộng. Các backend được theo dõi
ngoài xDS + K8s gồm:

- Tích hợp mặt phẳng điều khiển Istio (xây dựng trên xDS)
- Consul Connect
- Linkerd destination API
- Open Service Mesh (OSM)

Tất cả đều chia sẻ cùng triết lý ở mức Verum: các đối tượng giao thức định kiểu,
lỗi định kiểu, luồng bất đồng bộ cho các vòng lặp luân chuyển / đối soát, và
kết nối mạng thuần Verum trên `core.net` và `core.protobuf` không dùng thư viện
client C/C++ bên ngoài.
