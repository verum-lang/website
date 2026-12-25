---
title: mesh
description: "Servis ağı (service-mesh) entegrasyonu (Envoy xDS, Kubernetes Gateway API)"
status: partial
locale: "tr"
canonicalId: "stdlib/mesh"
canonicalSha256: "5a982b84de3e2d2e"
slug: "/tr/docs/stdlib/mesh"
---

# `core.mesh` {#core-mesh}

**Katman 5.5 — Servis ağı (service-mesh) entegrasyonu**

Vekil sunucusuz (proxyless) servis ağı ilkelleri. Bugün şunları kapsar:

- **`mesh.xds`** — dinamik dinleyici / küme / yönlendirme / uç nokta / gizli
  veri yapılandırması için Envoy xDS v3 (Aggregated Discovery Service) istemcisi.
- **`mesh.k8s`** — Kubernetes API sunucusu istemcisi ve Gateway API v1 CRD'lerinin
  (Gateway, GatewayClass, HTTPRoute, TLSRoute) türlendirilmiş görünümleri.

## `mesh.xds` — Envoy xDS v3 ADS {#mesh-xds-envoy-xds-v3-ads}

Aggregated Discovery Service, LDS / CDS / RDS / EDS / SDS kaynak aboneliklerini
hem SotW (`StreamAggregatedResources`) hem de Delta (`DeltaAggregatedResources`)
kipinde tek bir çift yönlü gRPC (HTTP/2) akışı üzerinden çoklar. Doğrudan
**saf Verum** ile `core.net.tcp`, `core.net.tls`, `core.net.http2` ve
`core.protobuf.wire` üzerinde uygulanmıştır — sıfır C/C++ ara katmanı ve
harici xDS intrinsics'i yoktur.

### Modül yerleşimi {#module-layout}

| Alt modül | Amaç |
|-----------|---------|
| `xds.error` | `XdsError` (bağlantı / kimlik doğrulama / geçersiz kaynak / NACK / sınır aşımı / iptal edildi / kapandı) |
| `xds.types` | `TypeUrl` sabitleri, `ResourceName` (+ `xdstp://` adlandırması), `Node`, `AdsConfig` + `AdsAuth` |
| `xds.resources` | `Listener`, `Cluster`, `RouteConfiguration`, `ClusterLoadAssignment` türlendirilmiş görünümleri |
| `xds.client` | `AdsClient` — akış yönetimi, abone ol / abonelikten çık, ACK / NACK, keşif olayı yinelemesi |

### Bağlan ve abone ol {#connect-and-subscribe}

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

### Keşif döngüsü {#discovery-loop}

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

### Türlendirilmiş kaynaklar {#typed-resources}

- `Listener` — ad + adres + port + filtre zincirleri + TLS bağlamları
- `Cluster` — `ClusterDiscoveryType` (Static/Eds/Dns/OriginalDst),
  `LbPolicy` (RoundRobin/LeastRequest/Random/Maglev/RingHash),
  `UpstreamTlsContext`, `Http2Options`
- `RouteConfiguration` — `VirtualHost`, `Route`, `RouteMatch`
  (Prefix/Path/Regex/Connect), `RouteAction` (ForwardCluster /
  WeightedClusters / Redirect / DirectResponse)
- `ClusterLoadAssignment` — `LocalityLbEndpoints` + uç nokta başına
  `HealthStatus`

Opak uzantıların doğrudan aktarılması için ham protobuf baytları
`Resource.raw_bytes` üzerinden korunur.

## `mesh.k8s` — Kubernetes API + Gateway API CRD'leri {#mesh-k8s-kubernetes-api-gateway-api-crds}

Kaynaktan bağımsız (resource-generic) kube-apiserver REST istemcisi:
`list<T>` / `get<T>` / `create<T>` / `patch<T>` / `delete` / `watch<T>`;
doğrudan **saf Verum** ile `core.net.http1_client`, `core.net.tls`, `core.net.tcp`
ve `core.encoding.json` üzerinde uygulanmıştır. Gateway API v1 için türlendirilmiş
CRD şemalarını (`Gateway`, `GatewayClass`, `HTTPRoute`, `TLSRoute`) içerir.

### Modül yerleşimi {#module-layout-1}

| Alt modül | Amaç |
|-----------|---------|
| `k8s.config` | `load_default` / `load_context` / `from_endpoint` ile `KubeConfig`; `AuthInfo` (Token / ClientCertificate / ExecPlugin / InCluster) |
| `k8s.client` | `KubeClient` jenerikleri, `ListOptions` oluşturucu, `WatchEvent<T>`, `Patch` (StrategicMerge / JsonMerge / JsonPatch / Apply) |
| `k8s.gateway` | `Gateway` + `GatewayClass` + `Listener` + `ListenerTls` + `AllowedRoutes` |
| `k8s.httproute` | `HTTPRoute` + `HttpRouteRule` + 6 Gateway API v1 filtre varyantının tamamı |
| `k8s.tlsroute` | `TLSRoute` (SNI eşleşmeli) + `TlsRouteRule` |

### İstemci başlatma + izleme {#client-bootstrap-watch}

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

### Sunucu taraflı uygulama (Server-side apply) {#server-side-apply}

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

## Gelecekteki arka uçlar {#future-backends}

`mesh` şemsiyesi bilinçli olarak genişletilebilir tasarlanmıştır. xDS + K8s
dışında takip edilen arka uçlar:

- Istio kontrol düzlemi entegrasyonu (xDS üzerine kurulu)
- Consul Connect
- Linkerd hedef (destination) API'si
- Open Service Mesh (OSM)

Tümünü aynı Verum düzeyi felsefe birleştirir: türlendirilmiş protokol
nesneleri, türlendirilmiş hatalar, döndürme / uzlaştırma döngüleri için
asenkron akışlar ve harici C/C++ istemci kütüphaneleri olmadan `core.net`
ve `core.protobuf` üzerinde saf Verum ağ iletişimi.
