---
title: mesh
description: "Integración con malla de servicios (Envoy xDS, Kubernetes Gateway API)"
status: undocumented
locale: "es"
canonicalId: "stdlib/mesh"
canonicalSha256: "1dbf4c75e7d0404a"
slug: "/es/docs/stdlib/mesh"
---

# `core.mesh` {#core-mesh}

**Capa 5.5 — Integración con malla de servicios**

Primitivas de malla de servicios sin proxy (*proxyless*). Actualmente abarca:

- **`mesh.xds`** — cliente Envoy xDS v3 (Aggregated Discovery Service)
  para la configuración dinámica de listeners, clústeres, rutas,
  endpoints y secretos.
- **`mesh.k8s`** — cliente de API-server de Kubernetes más vistas tipadas
  de los CRD de Gateway API v1 (Gateway, GatewayClass, HTTPRoute, TLSRoute).

## `mesh.xds` — Envoy xDS v3 ADS {#mesh-xds-envoy-xds-v3-ads}

El Aggregated Discovery Service multiplexa suscripciones a recursos
LDS / CDS / RDS / EDS / SDS sobre un único flujo gRPC (HTTP/2) bidireccional
tanto en modo SotW (`StreamAggregatedResources`) como Delta
(`DeltaAggregatedResources`). Está implementado directamente en **Verum puro**
sobre `core.net.tcp`, `core.net.tls`, `core.net.http2` y `core.protobuf.wire`,
sin capas intermedias en C/C++ ni intrínsecos externos de xDS.

### Estructura de módulos {#module-layout}

| Submódulo | Propósito |
|-----------|-----------|
| `xds.error` | `XdsError` (conexión / autenticación / recurso inválido / NACK / sobre límite / cancelado / cerrado) |
| `xds.types` | Constantes `TypeUrl`, `ResourceName` (+ nomenclatura `xdstp://`), `Node`, `AdsConfig` + `AdsAuth` |
| `xds.resources` | Vistas tipadas de `Listener`, `Cluster`, `RouteConfiguration`, `ClusterLoadAssignment` |
| `xds.client` | `AdsClient` — gestión de flujos, suscripción / cancelación, ACK / NACK, iteración de eventos de descubrimiento |

### Conectar y suscribirse {#connect-and-subscribe}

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

### Bucle de descubrimiento {#discovery-loop}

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

### Recursos tipados {#typed-resources}

- `Listener` — nombre + dirección + puerto + cadenas de filtros + contextos TLS
- `Cluster` — `ClusterDiscoveryType` (Static/Eds/Dns/OriginalDst),
  `LbPolicy` (RoundRobin/LeastRequest/Random/Maglev/RingHash),
  `UpstreamTlsContext`, `Http2Options`
- `RouteConfiguration` — `VirtualHost`, `Route`, `RouteMatch`
  (Prefix/Path/Regex/Connect), `RouteAction` (ForwardCluster /
  WeightedClusters / Redirect / DirectResponse)
- `ClusterLoadAssignment` — `LocalityLbEndpoints` + `HealthStatus` por
  endpoint

Los bytes protobuf sin procesar se conservan mediante `Resource.raw_bytes`
para paso opaco de extensiones.

## `mesh.k8s` — API de Kubernetes + CRD de Gateway API {#mesh-k8s-kubernetes-api-gateway-api-crds}

Cliente REST de kube-apiserver genérico por recurso: `list<T>` / `get<T>` /
`create<T>` / `patch<T>` / `delete` / `watch<T>`, implementado directamente en
**Verum puro** sobre `core.net.http1_client`, `core.net.tls`, `core.net.tcp` y
`core.encoding.json`. Incluye esquemas CRD tipados para Gateway API v1
(`Gateway`, `GatewayClass`, `HTTPRoute`, `TLSRoute`).

### Estructura de módulos {#module-layout-1}

| Submódulo | Propósito |
|-----------|-----------|
| `k8s.config` | `KubeConfig` con `load_default` / `load_context` / `from_endpoint`; `AuthInfo` (Token / ClientCertificate / ExecPlugin / InCluster) |
| `k8s.client` | Genéricos de `KubeClient`, constructor `ListOptions`, `WatchEvent<T>`, `Patch` (StrategicMerge / JsonMerge / JsonPatch / Apply) |
| `k8s.gateway` | `Gateway` + `GatewayClass` + `Listener` + `ListenerTls` + `AllowedRoutes` |
| `k8s.httproute` | `HTTPRoute` + `HttpRouteRule` + las 6 variantes de filtro de Gateway API v1 |
| `k8s.tlsroute` | `TLSRoute` (emparejado por SNI) + `TlsRouteRule` |

### Arranque del cliente y observación {#client-bootstrap-watch}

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

### Aplicación en el lado del servidor {#server-side-apply}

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

## Backends futuros {#future-backends}

El paraguas `mesh` es intencionadamente extensible. Backends planificados más
allá de xDS + K8s:

- Integración con el plano de control de Istio (construida sobre xDS)
- Consul Connect
- API de destino de Linkerd
- Open Service Mesh (OSM)

Todos comparten la misma filosofía de nivel Verum: objetos de protocolo tipados,
errores tipados, flujos asíncronos para bucles de rotación y reconciliación, y
redes en Verum puro sobre `core.net` y `core.protobuf` sin bibliotecas cliente
externas en C/C++.