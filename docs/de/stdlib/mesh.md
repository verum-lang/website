---
title: mesh
description: "Service-Mesh-Integration (Envoy xDS, Kubernetes Gateway API)"
status: undocumented
locale: "de"
canonicalId: "stdlib/mesh"
canonicalSha256: "1dbf4c75e7d0404a"
slug: "/de/docs/stdlib/mesh"
---

# `core.mesh` {#core-mesh}

**Schicht 5.5 — Service-Mesh-Integration**

Proxy-lose Service-Mesh-Primitiven. Deckt aktuell ab:

- **`mesh.xds`** — Envoy-xDS-v3-(Aggregated Discovery Service)-Client
  für dynamische Listener- / Cluster- / Route- / Endpoint- / Secret-Konfiguration.
- **`mesh.k8s`** — Kubernetes-API-Server-Client sowie typisierte Ansichten der
  Gateway-API-v1-CRDs (Gateway, GatewayClass, HTTPRoute, TLSRoute).

## `mesh.xds` — Envoy xDS v3 ADS {#mesh-xds-envoy-xds-v3-ads}

Der Aggregated Discovery Service multiplext LDS- / CDS- / RDS- / EDS- /
SDS-Ressourcenabonnements über einen einzigen bidirektionalen gRPC-(HTTP/2-)Stream
sowohl im SotW-Modus (`StreamAggregatedResources`) als auch im Delta-Modus
(`DeltaAggregatedResources`). Er ist direkt in **reinem Verum** über
`core.net.tcp`, `core.net.tls`, `core.net.http2` und `core.protobuf.wire`
implementiert — ohne C/C++-Shims und ohne externe xDS-Intrinsics.

### Modullayout {#module-layout}

| Submodul | Zweck |
|----------|-------|
| `xds.error` | `XdsError` (Verbindung / Auth / ungültige Ressource / NACK / Limit überschritten / abgebrochen / geschlossen) |
| `xds.types` | `TypeUrl`-Konstanten, `ResourceName` (+ `xdstp://`-Benennung), `Node`, `AdsConfig` + `AdsAuth` |
| `xds.resources` | Typisierte Ansichten von `Listener`, `Cluster`, `RouteConfiguration`, `ClusterLoadAssignment` |
| `xds.client` | `AdsClient` — Stream-Verwaltung, Subscribe / Unsubscribe, ACK / NACK, Iteration über Discovery-Ereignisse |

### Verbinden und abonnieren {#connect-and-subscribe}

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

### Discovery-Schleife {#discovery-loop}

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

### Typisierte Ressourcen {#typed-resources}

- `Listener` — Name + Adresse + Port + Filterketten + TLS-Kontexte
- `Cluster` — `ClusterDiscoveryType` (Static/Eds/Dns/OriginalDst),
  `LbPolicy` (RoundRobin/LeastRequest/Random/Maglev/RingHash),
  `UpstreamTlsContext`, `Http2Options`
- `RouteConfiguration` — `VirtualHost`, `Route`, `RouteMatch`
  (Prefix/Path/Regex/Connect), `RouteAction` (ForwardCluster /
  WeightedClusters / Redirect / DirectResponse)
- `ClusterLoadAssignment` — `LocalityLbEndpoints` + `HealthStatus` pro Endpunkt

Rohe Protobuf-Bytes werden über `Resource.raw_bytes` für das opake
Durchreichen von Erweiterungen beibehalten.

## `mesh.k8s` — Kubernetes API + Gateway-API-CRDs {#mesh-k8s-kubernetes-api-gateway-api-crds}

Ressourcengenerischer kube-apiserver-REST-Client: `list<T>` / `get<T>` /
`create<T>` / `patch<T>` / `delete` / `watch<T>`, direkt in **reinem Verum**
über `core.net.http1_client`, `core.net.tls`, `core.net.tcp` und
`core.encoding.json` implementiert. Enthält typisierte CRD-Schemata für
Gateway API v1 (`Gateway`, `GatewayClass`, `HTTPRoute`, `TLSRoute`).

### Modullayout {#module-layout-1}

| Submodul | Zweck |
|----------|-------|
| `k8s.config` | `KubeConfig` mit `load_default` / `load_context` / `from_endpoint`; `AuthInfo` (Token / ClientCertificate / ExecPlugin / InCluster) |
| `k8s.client` | `KubeClient`-Generics, `ListOptions`-Builder, `WatchEvent<T>`, `Patch` (StrategicMerge / JsonMerge / JsonPatch / Apply) |
| `k8s.gateway` | `Gateway` + `GatewayClass` + `Listener` + `ListenerTls` + `AllowedRoutes` |
| `k8s.httproute` | `HTTPRoute` + `HttpRouteRule` + alle 6 Gateway-API-v1-Filtervarianten |
| `k8s.tlsroute` | `TLSRoute` (SNI-abgeglichen) + `TlsRouteRule` |

### Client-Bootstrap + Watch {#client-bootstrap-watch}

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

### Server-Side Apply {#server-side-apply}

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

## Zukünftige Backends {#future-backends}

Das Dachmodul `mesh` ist bewusst erweiterbar gehalten. Vorgemerkte Backends
über xDS + K8s hinaus:

- Istio-Control-Plane-Integration (auf Basis von xDS)
- Consul Connect
- Linkerd Destination API
- Open Service Mesh (OSM)

Alle teilen dieselbe Philosophie auf Verum-Ebene: typisierte Protokollobjekte,
typisierte Fehler, asynchrone Streams für Rotations-/Abgleichsschleifen und
reine Verum-Netzwerkkommunikation über `core.net` und `core.protobuf` ohne
externe C/C++-Clientbibliotheken.
