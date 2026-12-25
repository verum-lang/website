---
title: mesh
description: "Integrasi service-mesh (Envoy xDS, Kubernetes Gateway API)"
status: partial
locale: "id"
canonicalId: "stdlib/mesh"
canonicalSha256: "5a982b84de3e2d2e"
slug: "/id/docs/stdlib/mesh"
---

# `core.mesh` {#core-mesh}

**Lapisan 5.5 — Integrasi service-mesh**

Primitif service-mesh tanpa proksi (proxyless). Saat ini mencakup:

- **`mesh.xds`** — klien Envoy xDS v3 (Aggregated Discovery Service) untuk
  konfigurasi listener / klaster / rute / titik akhir / rahasia yang dinamis.
- **`mesh.k8s`** — klien server API Kubernetes beserta tampilan bertipe untuk
  CRD Gateway API v1 (Gateway, GatewayClass, HTTPRoute, TLSRoute).

## `mesh.xds` — Envoy xDS v3 ADS {#mesh-xds-envoy-xds-v3-ads}

Aggregated Discovery Service memultipleks langganan sumber daya LDS / CDS / RDS
/ EDS / SDS melalui satu aliran gRPC (HTTP/2) dua arah baik dalam mode SotW
(`StreamAggregatedResources`) maupun Delta (`DeltaAggregatedResources`). Ia
diimplementasikan langsung dalam **Verum murni** di atas `core.net.tcp`,
`core.net.tls`, `core.net.http2`, dan `core.protobuf.wire`—tanpa shim C/C++
dan tanpa intrinsik xDS eksternal.

### Tata letak modul {#module-layout}

| Submodul | Tujuan |
|-----------|---------|
| `xds.error` | `XdsError` (koneksi / autentikasi / sumber daya tidak valid / NACK / melebihi batas / dibatalkan / ditutup) |
| `xds.types` | Konstanta `TypeUrl`, `ResourceName` (+ penamaan `xdstp://`), `Node`, `AdsConfig` + `AdsAuth` |
| `xds.resources` | Tampilan bertipe dari `Listener`, `Cluster`, `RouteConfiguration`, `ClusterLoadAssignment` |
| `xds.client` | `AdsClient` — manajemen aliran, subscribe / unsubscribe, ACK / NACK, iterasi discovery-event |

### Menghubungkan dan berlangganan {#connect-and-subscribe}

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

### Loop penemuan {#discovery-loop}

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

### Sumber daya bertipe {#typed-resources}

- `Listener` — nama + alamat + port + rantai filter + konteks TLS
- `Cluster` — `ClusterDiscoveryType` (Static/Eds/Dns/OriginalDst),
  `LbPolicy` (RoundRobin/LeastRequest/Random/Maglev/RingHash),
  `UpstreamTlsContext`, `Http2Options`
- `RouteConfiguration` — `VirtualHost`, `Route`, `RouteMatch`
  (Prefix/Path/Regex/Connect), `RouteAction` (ForwardCluster /
  WeightedClusters / Redirect / DirectResponse)
- `ClusterLoadAssignment` — `LocalityLbEndpoints` + `HealthStatus` per titik
  akhir

Byte protobuf mentah dipertahankan melalui `Resource.raw_bytes` untuk
penerusan ekstensi opaq.

## `mesh.k8s` — API Kubernetes + CRD Gateway API {#mesh-k8s-kubernetes-api-gateway-api-crds}

Klien REST kube-apiserver yang generik terhadap sumber daya: `list<T>` /
`get<T>` / `create<T>` / `patch<T>` / `delete` / `watch<T>`, diimplementasikan
langsung dalam **Verum murni** di atas `core.net.http1_client`, `core.net.tls`,
`core.net.tcp`, dan `core.encoding.json`. Mencakup skema CRD bertipe untuk
Gateway API v1 (`Gateway`, `GatewayClass`, `HTTPRoute`, `TLSRoute`).

### Tata letak modul {#module-layout-1}

| Submodul | Tujuan |
|-----------|---------|
| `k8s.config` | `KubeConfig` dengan `load_default` / `load_context` / `from_endpoint`; `AuthInfo` (Token / ClientCertificate / ExecPlugin / InCluster) |
| `k8s.client` | Generik `KubeClient`, pembangun `ListOptions`, `WatchEvent<T>`, `Patch` (StrategicMerge / JsonMerge / JsonPatch / Apply) |
| `k8s.gateway` | `Gateway` + `GatewayClass` + `Listener` + `ListenerTls` + `AllowedRoutes` |
| `k8s.httproute` | `HTTPRoute` + `HttpRouteRule` + keenam varian filter Gateway API v1 |
| `k8s.tlsroute` | `TLSRoute` (cocok berdasarkan SNI) + `TlsRouteRule` |

### Bootstrap klien + watch {#client-bootstrap-watch}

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

### Penerapan sisi server {#server-side-apply}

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

## Backend mendatang {#future-backends}

Payung `mesh` sengaja dirancang agar dapat diperluas. Backend yang dilacak di
luar xDS + K8s:

- Integrasi bidang kontrol Istio (dibangun di atas xDS)
- Consul Connect
- API tujuan Linkerd
- Open Service Mesh (OSM)

Semuanya berbagi filosofi tingkat Verum yang sama: objek protokol bertipe,
galat bertipe, aliran asinkron untuk loop rotasi / rekonsiliasi, serta jaringan
Verum murni di atas `core.net` dan `core.protobuf` tanpa pustaka klien C/C++
eksternal.
