---
title: mesh
description: "Інтеграція із сервісною сіткою (Envoy xDS, Kubernetes Gateway API)"
status: undocumented
locale: "uk"
canonicalId: "stdlib/mesh"
canonicalSha256: "e3dc202d2b593ec1"
slug: "/uk/docs/stdlib/mesh"
---

# `core.mesh` {#core-mesh}

**Шар 5.5 — Інтеграція із сервісною сіткою**

Примітиви безпроксієвої сервісної сітки (service mesh). Наразі охоплює:

- **`mesh.xds`** — клієнт Envoy xDS v3 (Aggregated Discovery Service)
  для динамічної конфігурації слухачів / кластерів / маршрутів / кінцевих точок / секретів.
- **`mesh.k8s`** — клієнт Kubernetes API-сервера та типізовані подання
  CRD Gateway API v1 (Gateway, GatewayClass, HTTPRoute, TLSRoute).

## `mesh.xds` — Envoy xDS v3 ADS {#mesh-xds-envoy-xds-v3-ads}

Aggregated Discovery Service мультиплексує підписки на ресурси LDS / CDS / RDS / EDS
/ SDS через єдиний двонаправлений потік gRPC. Інтерфейс Verum є типізованим фасадом; мережевий протокол
працює через `core.net.http2` + `core.protobuf`, зв'язаний через
сімейство інтринсиків `verum.xds.*`.

### Структура модуля {#module-layout}

| Підмодуль | Призначення |
|-----------|-------------|
| `xds.error` | `XdsError` (з'єднання / автентифікація / некоректний ресурс / NACK / перевищення ліміту / скасування / закриття) |
| `xds.types` | Константи `TypeUrl`, `ResourceName` (+ іменування `xdstp://`), `Node`, `AdsConfig` + `AdsAuth` |
| `xds.resources` | Типізовані подання `Listener`, `Cluster`, `RouteConfiguration`, `ClusterLoadAssignment` |
| `xds.client` | `AdsClient` — керування потоком, subscribe / unsubscribe, ACK / NACK, ітерація подій виявлення |

### Підключення та підписка {#connect-and-subscribe}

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

### Цикл виявлення {#discovery-loop}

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

### Типізовані ресурси {#typed-resources}

- `Listener` — ім'я + адреса + порт + ланцюжки фільтрів + контексти TLS
- `Cluster` — `ClusterDiscoveryType` (Static/Eds/Dns/OriginalDst),
  `LbPolicy` (RoundRobin/LeastRequest/Random/Maglev/RingHash),
  `UpstreamTlsContext`, `Http2Options`
- `RouteConfiguration` — `VirtualHost`, `Route`, `RouteMatch`
  (Prefix/Path/Regex/Connect), `RouteAction` (ForwardCluster /
  WeightedClusters / Redirect / DirectResponse)
- `ClusterLoadAssignment` — `LocalityLbEndpoints` + `HealthStatus`
  для кожної кінцевої точки

Сирі байти protobuf зберігаються через `Resource.raw_bytes` для прозорої
передачі розширень.

## `mesh.k8s` — Kubernetes API + Gateway API CRD {#mesh-k8s-kubernetes-api-gateway-api-crds}

Узагальнений за типом ресурсів клієнт kube-apiserver: `list<T>` / `get<T>` /
`create<T>` / `patch<T>` / `delete` / `watch<T>`. Типізовані схеми CRD
для Gateway API v1 (Gateway, GatewayClass, HTTPRoute,
TLSRoute).

### Структура модуля {#module-layout-1}

| Підмодуль | Призначення |
|-----------|-------------|
| `k8s.config` | `KubeConfig` із `load_default` / `load_context` / `from_endpoint`; `AuthInfo` (Token / ClientCertificate / ExecPlugin / InCluster) |
| `k8s.client` | Узагальнення `KubeClient`, будівник `ListOptions`, `WatchEvent<T>`, `Patch` (StrategicMerge / JsonMerge / JsonPatch / Apply) |
| `k8s.gateway` | `Gateway` + `GatewayClass` + `Listener` + `ListenerTls` + `AllowedRoutes` |
| `k8s.httproute` | `HTTPRoute` + `HttpRouteRule` + усі 6 варіантів фільтрів Gateway API v1 |
| `k8s.tlsroute` | `TLSRoute` (зіставлення за SNI) + `TlsRouteRule` |

### Ініціалізація клієнта + спостереження {#client-bootstrap-watch}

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

### Застосування на боці сервера {#server-side-apply}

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

## Майбутні бекенди {#future-backends}

Парасольковий модуль `mesh` навмисно зроблено розширюваним. Заплановані бекенди
поза xDS + K8s:

- Інтеграція з площиною керування Istio (побудована поверх xDS)
- Consul Connect
- Destination API у Linkerd
- Open Service Mesh (OSM)

Усі вони поділяють ту саму філософію на рівні Verum: типізовані об'єкти протоколу,
типізовані помилки, асинхронні потоки для циклів ротації / узгодження стану та
транспорт на базі інтринсиків, щоб середовище виконання могло замінювати реалізації
без зміни прикладного коду.
