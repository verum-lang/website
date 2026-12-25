---
title: mesh
description: "Integrazione con service mesh (Envoy xDS, Kubernetes Gateway API)"
status: partial
locale: "it"
canonicalId: "stdlib/mesh"
canonicalSha256: "5a982b84de3e2d2e"
slug: "/it/docs/stdlib/mesh"
---

# `core.mesh` {#core-mesh}

**Livello 5.5 — Integrazione con service mesh**

Primitive per service mesh senza proxy (*proxyless*). Oggi copre:

- **`mesh.xds`** — client Envoy xDS v3 (Aggregated Discovery Service)
  per la configurazione dinamica di listener / cluster / route / endpoint /
  secret.
- **`mesh.k8s`** — client API-server Kubernetes più viste tipizzate delle
  CRD Gateway API v1 (`Gateway`, `GatewayClass`, `HTTPRoute`, `TLSRoute`).

## `mesh.xds` — Envoy xDS v3 ADS {#mesh-xds-envoy-xds-v3-ads}

L'Aggregated Discovery Service esegue il multiplexing delle sottoscrizioni alle risorse
LDS / CDS / RDS / EDS / SDS su un singolo stream bidirezionale gRPC (HTTP/2)
sia in modalità SotW (`StreamAggregatedResources`) sia in modalità Delta
(`DeltaAggregatedResources`). È implementato direttamente in **puro Verum**
sopra `core.net.tcp`, `core.net.tls`, `core.net.http2` e
`core.protobuf.wire` — con zero shim C/C++ e nessun intrinsic xDS esterno.

### Struttura dei moduli {#module-layout}

| Sottomodulo | Scopo |
|-------------|-------|
| `xds.error` | `XdsError` (connessione / autenticazione / risorsa non valida / NACK / oltre il limite / annullato / chiuso) |
| `xds.types` | Costanti `TypeUrl`, `ResourceName` (+ denominazione `xdstp://`), `Node`, `AdsConfig` + `AdsAuth` |
| `xds.resources` | Viste tipizzate di `Listener`, `Cluster`, `RouteConfiguration`, `ClusterLoadAssignment` |
| `xds.client` | `AdsClient` — gestione dello stream, subscribe / unsubscribe, ACK / NACK, iterazione degli eventi di discovery |

### Connessione e sottoscrizione {#connect-and-subscribe}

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

### Ciclo di discovery {#discovery-loop}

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

### Risorse tipizzate {#typed-resources}

- `Listener` — nome + indirizzo + porta + catene di filtri + contesti TLS
- `Cluster` — `ClusterDiscoveryType` (Static/Eds/Dns/OriginalDst),
  `LbPolicy` (RoundRobin/LeastRequest/Random/Maglev/RingHash),
  `UpstreamTlsContext`, `Http2Options`
- `RouteConfiguration` — `VirtualHost`, `Route`, `RouteMatch`
  (Prefix/Path/Regex/Connect), `RouteAction` (ForwardCluster /
  WeightedClusters / Redirect / DirectResponse)
- `ClusterLoadAssignment` — `LocalityLbEndpoints` + `HealthStatus`
  per endpoint

Byte protobuf grezzi preservati tramite `Resource.raw_bytes` per il passthrough
opaco delle estensioni.

## `mesh.k8s` — API Kubernetes + CRD Gateway API {#mesh-k8s-kubernetes-api-gateway-api-crds}

Client REST per kube-apiserver generico sulle risorse: `list<T>` / `get<T>` /
`create<T>` / `patch<T>` / `delete` / `watch<T>`, implementato direttamente in
**puro Verum** sopra `core.net.http1_client`, `core.net.tls`, `core.net.tcp`
e `core.encoding.json`. Include schemi CRD tipizzati per Gateway API v1
(`Gateway`, `GatewayClass`, `HTTPRoute`, `TLSRoute`).

### Struttura dei moduli {#module-layout-1}

| Sottomodulo | Scopo |
|-------------|-------|
| `k8s.config` | `KubeConfig` con `load_default` / `load_context` / `from_endpoint`; `AuthInfo` (Token / ClientCertificate / ExecPlugin / InCluster) |
| `k8s.client` | Generici `KubeClient`, builder `ListOptions`, `WatchEvent<T>`, `Patch` (StrategicMerge / JsonMerge / JsonPatch / Apply) |
| `k8s.gateway` | `Gateway` + `GatewayClass` + `Listener` + `ListenerTls` + `AllowedRoutes` |
| `k8s.httproute` | `HTTPRoute` + `HttpRouteRule` + tutte e 6 le varianti di filtro Gateway API v1 |
| `k8s.tlsroute` | `TLSRoute` (con corrispondenza SNI) + `TlsRouteRule` |

### Avvio del client + watch {#client-bootstrap-watch}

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

### Server-side apply {#server-side-apply}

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

## Backend futuri {#future-backends}

L'ombrello `mesh` è intenzionalmente estensibile. Backend previsti
oltre a xDS + K8s:

- Integrazione con il control plane Istio (costruita su xDS)
- Consul Connect
- API destination di Linkerd
- Open Service Mesh (OSM)

Tutti condividono la stessa filosofia a livello di Verum: oggetti di protocollo tipizzati,
errori tipizzati, stream asincroni per i cicli di rotazione / riconciliazione e
networking in puro Verum sopra `core.net` e `core.protobuf` senza librerie client
C/C++ esterne.
