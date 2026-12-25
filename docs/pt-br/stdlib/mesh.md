---
title: mesh
description: Integração com service mesh (Envoy xDS, Kubernetes Gateway API)
status: partial
locale: "pt-br"
canonicalId: "stdlib/mesh"
canonicalSha256: "5a982b84de3e2d2e"
slug: "/pt-br/docs/stdlib/mesh"
---

# `core.mesh` {#core-mesh}

**Camada 5.5 — Integração com service mesh**

Primitivas de service mesh sem proxy (*proxyless*). Atualmente cobre:

- **`mesh.xds`** — cliente Envoy xDS v3 (Aggregated Discovery Service)
  para configuração dinâmica de listeners / clusters / rotas / endpoints /
  segredos.
- **`mesh.k8s`** — cliente de API-server Kubernetes além de visões tipadas dos
  CRDs da Gateway API v1 (Gateway, GatewayClass, HTTPRoute, TLSRoute).

## `mesh.xds` — Envoy xDS v3 ADS {#mesh-xds-envoy-xds-v3-ads}

O Aggregated Discovery Service multiplexa assinaturas de recursos LDS / CDS / RDS / EDS
/ SDS em um único fluxo gRPC (HTTP/2) bidirecional, tanto no modo SotW (`StreamAggregatedResources`) quanto no modo Delta
(`DeltaAggregatedResources`). Ele é implementado diretamente em **Verum
puro** sobre `core.net.tcp`, `core.net.tls`, `core.net.http2` e
`core.protobuf.wire` — com zero shims em C/C++ e sem intrínsecas xDS externas.

### Estrutura de módulos {#module-layout}

| Submódulo | Finalidade |
|-----------|------------|
| `xds.error` | `XdsError` (conexão / autenticação / recurso inválido / NACK / acima do limite / cancelado / fechado) |
| `xds.types` | Constantes `TypeUrl`, `ResourceName` (+ nomenclatura `xdstp://`), `Node`, `AdsConfig` + `AdsAuth` |
| `xds.resources` | Visões tipadas de `Listener`, `Cluster`, `RouteConfiguration`, `ClusterLoadAssignment` |
| `xds.client` | `AdsClient` — gerenciamento de streams, inscrição / cancelamento, ACK / NACK, iteração de eventos de descoberta |

### Conectar e inscrever-se {#connect-and-subscribe}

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

### Loop de descoberta {#discovery-loop}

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

- `Listener` — nome + endereço + porta + cadeias de filtros + contextos TLS
- `Cluster` — `ClusterDiscoveryType` (Static/Eds/Dns/OriginalDst),
  `LbPolicy` (RoundRobin/LeastRequest/Random/Maglev/RingHash),
  `UpstreamTlsContext`, `Http2Options`
- `RouteConfiguration` — `VirtualHost`, `Route`, `RouteMatch`
  (Prefix/Path/Regex/Connect), `RouteAction` (ForwardCluster /
  WeightedClusters / Redirect / DirectResponse)
- `ClusterLoadAssignment` — `LocalityLbEndpoints` + `HealthStatus` por endpoint

Bytes protobuf brutos preservados via `Resource.raw_bytes` para repasse
opaco de extensões.

## `mesh.k8s` — API do Kubernetes + CRDs da Gateway API {#mesh-k8s-kubernetes-api-gateway-api-crds}

Cliente REST de kube-apiserver genérico por recurso: `list<T>` / `get<T>` /
`create<T>` / `patch<T>` / `delete` / `watch<T>`, implementado diretamente em
**Verum puro** sobre `core.net.http1_client`, `core.net.tls`, `core.net.tcp`
e `core.encoding.json`. Inclui esquemas CRD tipados para Gateway API v1
(`Gateway`, `GatewayClass`, `HTTPRoute`, `TLSRoute`).

### Estrutura de módulos {#module-layout-1}

| Submódulo | Finalidade |
|-----------|------------|
| `k8s.config` | `KubeConfig` com `load_default` / `load_context` / `from_endpoint`; `AuthInfo` (Token / ClientCertificate / ExecPlugin / InCluster) |
| `k8s.client` | Genéricos `KubeClient`, construtor `ListOptions`, `WatchEvent<T>`, `Patch` (StrategicMerge / JsonMerge / JsonPatch / Apply) |
| `k8s.gateway` | `Gateway` + `GatewayClass` + `Listener` + `ListenerTls` + `AllowedRoutes` |
| `k8s.httproute` | `HTTPRoute` + `HttpRouteRule` + todas as 6 variantes de filtro da Gateway API v1 |
| `k8s.tlsroute` | `TLSRoute` (correspondência por SNI) + `TlsRouteRule` |

### Inicialização do cliente + watch {#client-bootstrap-watch}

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

### Aplicação no servidor {#server-side-apply}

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

O guarda-chuva `mesh` é intencionalmente extensível. Backends planejados
além de xDS + K8s:

- Integração com o plano de controle do Istio (construída sobre xDS)
- Consul Connect
- API de destino do Linkerd
- Open Service Mesh (OSM)

Todos compartilham a mesma filosofia no nível do Verum: objetos de protocolo tipados,
erros tipados, streams assíncronos para loops de rotação / reconciliação e
rede em Verum puro sobre `core.net` e `core.protobuf`, sem bibliotecas
cliente externas em C/C++.
