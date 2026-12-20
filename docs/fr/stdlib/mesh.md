---
title: mesh
description: Intégration de maillage de services (Envoy xDS, API Gateway Kubernetes)
status: undocumented
locale: "fr"
canonicalId: "stdlib/mesh"
canonicalSha256: "1dbf4c75e7d0404a"
slug: "/fr/docs/stdlib/mesh"
---

# `core.mesh` {#core-mesh}

**Couche 5.5 — Intégration de maillage de services**

Primitives de maillage de services sans proxy. Couvre aujourd’hui :

- **`mesh.xds`** — client Envoy xDS v3 (Aggregated Discovery Service) pour
  la configuration dynamique des écouteurs / grappes / routes / points de
  terminaison / secrets.
- **`mesh.k8s`** — client pour le serveur d’API Kubernetes accompagné de
  vues typées des CRD de l’API Gateway v1 (Gateway, GatewayClass, HTTPRoute,
  TLSRoute).

## `mesh.xds` — Envoy xDS v3 ADS {#mesh-xds-envoy-xds-v3-ads}

L’Aggregated Discovery Service multiplexe les abonnements aux ressources LDS /
CDS / RDS / EDS / SDS sur un unique flux gRPC (HTTP/2) bidirectionnel dans les
modes SotW (`StreamAggregatedResources`) et Delta (`DeltaAggregatedResources`).
Il est implémenté directement en **Verum pur** au-dessus de `core.net.tcp`,
`core.net.tls`, `core.net.http2` et `core.protobuf.wire` — sans aucune couche
intermédiaire C/C++ et sans intrinsèques xDS externes.

### Organisation des modules {#module-layout}

| Sous-module | Rôle |
|-------------|------|
| `xds.error` | `XdsError` (connexion / authentification / ressource invalide / NACK / hors limite / annulé / fermé) |
| `xds.types` | constantes `TypeUrl`, `ResourceName` (+ nommage `xdstp://`), `Node`, `AdsConfig` + `AdsAuth` |
| `xds.resources` | Vues typées de `Listener`, `Cluster`, `RouteConfiguration`, `ClusterLoadAssignment` |
| `xds.client` | `AdsClient` — gestion de flux, abonnement / désabonnement, ACK / NACK, itération sur les événements de découverte |

### Connexion et abonnement {#connect-and-subscribe}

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

### Boucle de découverte {#discovery-loop}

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

### Ressources typées {#typed-resources}

- `Listener` — nom + adresse + port + chaînes de filtres + contextes TLS
- `Cluster` — `ClusterDiscoveryType` (Static/Eds/Dns/OriginalDst),
  `LbPolicy` (RoundRobin/LeastRequest/Random/Maglev/RingHash),
  `UpstreamTlsContext`, `Http2Options`
- `RouteConfiguration` — `VirtualHost`, `Route`, `RouteMatch`
  (Prefix/Path/Regex/Connect), `RouteAction` (ForwardCluster /
  WeightedClusters / Redirect / DirectResponse)
- `ClusterLoadAssignment` — `LocalityLbEndpoints` + `HealthStatus` par
  point de terminaison

Les octets protobuf bruts sont conservés via `Resource.raw_bytes` pour la
transmission opaque d’extensions.

## `mesh.k8s` — API Kubernetes + CRD Gateway API {#mesh-k8s-kubernetes-api-gateway-api-crds}

Client REST générique par ressource pour kube-apiserver : `list<T>` / `get<T>` /
`create<T>` / `patch<T>` / `delete` / `watch<T>`, implémenté directement en
**Verum pur** au-dessus de `core.net.http1_client`, `core.net.tls`, `core.net.tcp`
et `core.encoding.json`. Inclut des schémas CRD typés pour l’API Gateway v1
(`Gateway`, `GatewayClass`, `HTTPRoute`, `TLSRoute`).

### Organisation des modules {#module-layout-1}

| Sous-module | Rôle |
|-------------|------|
| `k8s.config` | `KubeConfig` avec `load_default` / `load_context` / `from_endpoint` ; `AuthInfo` (Token / ClientCertificate / ExecPlugin / InCluster) |
| `k8s.client` | `KubeClient` générique, constructeur `ListOptions`, `WatchEvent<T>`, `Patch` (StrategicMerge / JsonMerge / JsonPatch / Apply) |
| `k8s.gateway` | `Gateway` + `GatewayClass` + `Listener` + `ListenerTls` + `AllowedRoutes` |
| `k8s.httproute` | `HTTPRoute` + `HttpRouteRule` + les 6 variantes de filtres de l’API Gateway v1 |
| `k8s.tlsroute` | `TLSRoute` (filtré par SNI) + `TlsRouteRule` |

### Amorçage du client + observation {#client-bootstrap-watch}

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

### Application côté serveur {#server-side-apply}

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

## Futurs moteurs sous-jacents {#future-backends}

L’ensemble `mesh` est volontairement extensible. Les moteurs suivis au-delà
de xDS et Kubernetes :

- Intégration au plan de contrôle Istio (construite sur xDS)
- Consul Connect
- API de destination Linkerd
- Open Service Mesh (OSM)

Tous partagent la même philosophie au niveau de Verum : objets protocolaires
typés, erreurs typées, flux asynchrones pour les boucles de rotation et de
réconciliation, et réseau en Verum pur au-dessus de `core.net` et `core.protobuf`
sans aucune bibliothèque cliente C/C++ externe.
