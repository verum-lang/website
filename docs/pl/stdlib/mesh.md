---
title: mesh
description: "Integracja z siecią usług (Envoy xDS, Kubernetes Gateway API)"
status: partial
locale: "pl"
canonicalId: "stdlib/mesh"
canonicalSha256: "5a982b84de3e2d2e"
slug: "/pl/docs/stdlib/mesh"
---

# `core.mesh` {#core-mesh}

**Warstwa 5.5 — Integracja z siecią usług (service mesh)**

Bezproxylowe prymitywy sieci usług. Obecnie obejmują:

- **`mesh.xds`** — klient Envoy xDS v3 (Aggregated Discovery Service)
  do dynamicznej konfiguracji nasłuchiwaczy (listenerów), klastrów, tras,
  punktów końcowych i sekretów.
- **`mesh.k8s`** — klient serwera API Kubernetes wraz z typowanymi widokami
  zasobów CRD Gateway API v1 (`Gateway`, `GatewayClass`, `HTTPRoute`, `TLSRoute`).

## `mesh.xds` — Envoy xDS v3 ADS {#mesh-xds-envoy-xds-v3-ads}

Usługa Aggregated Discovery Service multipleksuje subskrypcje zasobów LDS / CDS / RDS / EDS
/ SDS przez pojedynczy dwukierunkowy strumień gRPC (HTTP/2)
zarówno w trybie SotW (`StreamAggregatedResources`), jak i Delta
(`DeltaAggregatedResources`). Jest zaimplementowana bezpośrednio w **czystym
Verum** nad `core.net.tcp`, `core.net.tls`, `core.net.http2` oraz
`core.protobuf.wire` — bez żadnych warstw pośrednich w C/C++ ani zewnętrznych instrukcji wewnętrznych (intrinsics) dla xDS.

### Układ modułów {#module-layout}

| Podmoduł | Przeznaczenie |
|-----------|---------|
| `xds.error` | `XdsError` (połączenie / uwierzytelnianie / nieprawidłowy zasób / NACK / przekroczenie limitu / anulowanie / zamknięcie) |
| `xds.types` | Stałe `TypeUrl`, `ResourceName` (+ nazewnictwo `xdstp://`), `Node`, `AdsConfig` + `AdsAuth` |
| `xds.resources` | Typowane widoki `Listener`, `Cluster`, `RouteConfiguration`, `ClusterLoadAssignment` |
| `xds.client` | `AdsClient` — zarządzanie strumieniem, subskrypcja / wypisanie, ACK / NACK, iteracja po zdarzeniach wykrywania |

### Połączenie i subskrypcja {#connect-and-subscribe}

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

### Pętla wykrywania {#discovery-loop}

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

### Zasoby typowane {#typed-resources}

- `Listener` — nazwa + adres + port + łańcuchy filtrów + konteksty TLS
- `Cluster` — `ClusterDiscoveryType` (Static/Eds/Dns/OriginalDst),
  `LbPolicy` (RoundRobin/LeastRequest/Random/Maglev/RingHash),
  `UpstreamTlsContext`, `Http2Options`
- `RouteConfiguration` — `VirtualHost`, `Route`, `RouteMatch`
  (Prefix/Path/Regex/Connect), `RouteAction` (ForwardCluster /
  WeightedClusters / Redirect / DirectResponse)
- `ClusterLoadAssignment` — `LocalityLbEndpoints` + stan zdrowia
  dla każdego punktu końcowego (`HealthStatus`)

Surowe bajty protobuf są zachowywane przez `Resource.raw_bytes` na potrzeby przezroczystego przekazywania (passthrough) nieprzejrzystych rozszerzeń.

## `mesh.k8s` — API Kubernetes + CRD Gateway API {#mesh-k8s-kubernetes-api-gateway-api-crds}

Ogólny dla zasobów klient REST dla `kube-apiserver`: `list<T>` / `get<T>` /
`create<T>` / `patch<T>` / `delete` / `watch<T>`, zaimplementowany bezpośrednio w
**czystym Verum** nad `core.net.http1_client`, `core.net.tls`, `core.net.tcp`
oraz `core.encoding.json`. Zawiera typowane schematy CRD dla Gateway API v1
(`Gateway`, `GatewayClass`, `HTTPRoute`, `TLSRoute`).

### Układ modułów {#module-layout-1}

| Podmoduł | Przeznaczenie |
|-----------|---------|
| `k8s.config` | `KubeConfig` z `load_default` / `load_context` / `from_endpoint`; `AuthInfo` (Token / ClientCertificate / ExecPlugin / InCluster) |
| `k8s.client` | Generyki `KubeClient`, budowniczy `ListOptions`, `WatchEvent<T>`, `Patch` (StrategicMerge / JsonMerge / JsonPatch / Apply) |
| `k8s.gateway` | `Gateway` + `GatewayClass` + `Listener` + `ListenerTls` + `AllowedRoutes` |
| `k8s.httproute` | `HTTPRoute` + `HttpRouteRule` + wszystkie 6 wariantów filtrów Gateway API v1 |
| `k8s.tlsroute` | `TLSRoute` (dopasowywane po SNI) + `TlsRouteRule` |

### Inicjalizacja klienta + obserwacja (watch) {#client-bootstrap-watch}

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

### Aplikowanie po stronie serwera (server-side apply) {#server-side-apply}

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

## Przyszłe backendy {#future-backends}

Moduł parasolowy `mesh` jest celowo rozszerzalny. Śledzone backendy
poza xDS + K8s:

- Integracja z płaszczyzną sterowania Istio (zbudowana na xDS)
- Consul Connect
- API miejsc docelowych Linkerd
- Open Service Mesh (OSM)

Wszystkie dzielą tę samą filozofię poziomu Verum: typowane obiekty protokołów,
typowane błędy, asynchroniczne strumienie dla pętli rotacji / uzgadniania (reconcile) oraz
sieć w czystym Verum nad `core.net` i `core.protobuf` bez żadnych zewnętrznych
bibliotek klienckich w C/C++.
