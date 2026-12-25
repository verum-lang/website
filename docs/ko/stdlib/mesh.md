---
title: mesh
description: "서비스 메시 통합(Envoy xDS, Kubernetes Gateway API)"
status: partial
locale: "ko"
canonicalId: "stdlib/mesh"
canonicalSha256: "5a982b84de3e2d2e"
slug: "/ko/docs/stdlib/mesh"
---

# `core.mesh` {#core-mesh}

**계층 5.5 — 서비스 메시 통합**

프록시리스(Proxyless) 서비스 메시 프리미티브입니다. 현재 다음을 다룹니다.

- **`mesh.xds`** — 동적 리스너 / 클러스터 / 라우트 / 엔드포인트 / 시크릿 구성을 위한 Envoy xDS v3(Aggregated Discovery Service) 클라이언트.
- **`mesh.k8s`** — Kubernetes API 서버 클라이언트 및 Gateway API v1 CRD(Gateway, GatewayClass, HTTPRoute, TLSRoute)의 타입 지정 뷰.

## `mesh.xds` — Envoy xDS v3 ADS {#mesh-xds-envoy-xds-v3-ads}

Aggregated Discovery Service는 SotW(`StreamAggregatedResources`) 모드와 Delta(`DeltaAggregatedResources`) 모드 모두에서 단일 양방향 gRPC(HTTP/2) 스트림을 통해 LDS / CDS / RDS / EDS / SDS 리소스 구독을 다중화합니다. C/C++ 심(shim)이나 외부 xDS 내장 함수(intrinsic) 없이 `core.net.tcp`, `core.net.tls`, `core.net.http2`, `core.protobuf.wire` 위에서 **순수 Verum**으로 직접 구현되었습니다.

### 모듈 구성 {#module-layout}

| 하위 모듈 | 용도 |
|-----------|---------|
| `xds.error` | `XdsError` (연결 / 인증 / 잘못된 리소스 / NACK / 한도 초과 / 취소됨 / 닫힘) |
| `xds.types` | `TypeUrl` 상수, `ResourceName` (+ `xdstp://` 네이밍), `Node`, `AdsConfig` + `AdsAuth` |
| `xds.resources` | `Listener`, `Cluster`, `RouteConfiguration`, `ClusterLoadAssignment`의 타입 지정 뷰 |
| `xds.client` | `AdsClient` — 스트림 관리, 구독 / 구독 해제, ACK / NACK, 디스커버리 이벤트 순회 |

### 연결 및 구독 {#connect-and-subscribe}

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

### 디스커버리 루프 {#discovery-loop}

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

### 타입이 지정된 리소스 {#typed-resources}

- `Listener` — 이름 + 주소 + 포트 + 필터 체인 + TLS 컨텍스트
- `Cluster` — `ClusterDiscoveryType` (Static/Eds/Dns/OriginalDst), `LbPolicy` (RoundRobin/LeastRequest/Random/Maglev/RingHash), `UpstreamTlsContext`, `Http2Options`
- `RouteConfiguration` — `VirtualHost`, `Route`, `RouteMatch` (Prefix/Path/Regex/Connect), `RouteAction` (ForwardCluster / WeightedClusters / Redirect / DirectResponse)
- `ClusterLoadAssignment` — `LocalityLbEndpoints` + 엔드포인트별 `HealthStatus`

불투명 확장(opaque extension) 패스스루를 위해 원시 protobuf 바이트는 `Resource.raw_bytes`를 통해 보존됩니다.

## `mesh.k8s` — Kubernetes API + Gateway API CRD {#mesh-k8s-kubernetes-api-gateway-api-crds}

리소스 제네릭 kube-apiserver REST 클라이언트(`list<T>` / `get<T>` / `create<T>` / `patch<T>` / `delete` / `watch<T>`)로, `core.net.http1_client`, `core.net.tls`, `core.net.tcp`, `core.encoding.json` 위에서 **순수 Verum**으로 직접 구현되었습니다. Gateway API v1(`Gateway`, `GatewayClass`, `HTTPRoute`, `TLSRoute`)용 타입 지정 CRD 스키마가 포함되어 있습니다.

### 모듈 구성 {#module-layout-1}

| 하위 모듈 | 용도 |
|-----------|---------|
| `k8s.config` | `load_default` / `load_context` / `from_endpoint`를 지원하는 `KubeConfig`; `AuthInfo` (Token / ClientCertificate / ExecPlugin / InCluster) |
| `k8s.client` | `KubeClient` 제네릭, `ListOptions` 빌더, `WatchEvent<T>`, `Patch` (StrategicMerge / JsonMerge / JsonPatch / Apply) |
| `k8s.gateway` | `Gateway` + `GatewayClass` + `Listener` + `ListenerTls` + `AllowedRoutes` |
| `k8s.httproute` | `HTTPRoute` + `HttpRouteRule` + 6가지 Gateway API v1 필터 배리언트 전체 |
| `k8s.tlsroute` | `TLSRoute` (SNI 일치) + `TlsRouteRule` |

### 클라이언트 부트스트랩 + 워치(Watch) {#client-bootstrap-watch}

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

### 서버 측 적용(Server-side apply) {#server-side-apply}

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

## 향후 지원 백엔드 {#future-backends}

`mesh` 우산 모듈은 의도적으로 확장 가능하게 설계되었습니다. xDS + K8s 외에 추적 중인 백엔드는 다음과 같습니다.

- Istio 컨트롤 플레인 통합(xDS 기반)
- Consul Connect
- Linkerd 목적지(destination) API
- Open Service Mesh (OSM)

모두 동일한 Verum 수준 철학을 공유합니다. 즉, 타입이 지정된 프로토콜 객체, 타입이 지정된 오류, 순환(rotation)/조정(reconcile) 루프를 위한 비동기 스트림, 그리고 외부 C/C++ 클라이언트 라이브러리 없이 `core.net` 및 `core.protobuf` 위에서 동작하는 순수 Verum 네트워킹을 제공합니다.
