---
title: mesh
description: "Интеграция с service mesh (Envoy xDS, Kubernetes Gateway API)"
status: undocumented
locale: "ru"
canonicalId: "stdlib/mesh"
canonicalSha256: "1dbf4c75e7d0404a"
slug: "/ru/docs/stdlib/mesh"
---

# `core.mesh` {#core-mesh}

**Уровень 5.5 — Интеграция с service mesh**

Примитивы service mesh без прокси-прослойки (proxyless). На текущий момент включает:

- **`mesh.xds`** — клиент Envoy xDS v3 (Aggregated Discovery Service)
  для динамической конфигурации слушателей (listeners), кластеров, маршрутов,
  конечных точек (endpoints) и секретов.
- **`mesh.k8s`** — клиент Kubernetes API-сервера и типизированные представления
  CRD из Gateway API v1 (Gateway, GatewayClass, HTTPRoute, TLSRoute).

## `mesh.xds` — Envoy xDS v3 ADS {#mesh-xds-envoy-xds-v3-ads}

Aggregated Discovery Service мультиплексирует подписки на ресурсы LDS / CDS / RDS / EDS / SDS
поверх одного двунаправленного gRPC-потока (HTTP/2) в режимах SotW
(`StreamAggregatedResources`) и Delta (`DeltaAggregatedResources`). Реализован
непосредственно на **чистом Verum** поверх `core.net.tcp`, `core.net.tls`,
`core.net.http2` и `core.protobuf.wire` — без C/C++-прослоек и внешних
интринсиков xDS.

### Структура модулей {#module-layout}

| Подмодуль | Назначение |
|-----------|------------|
| `xds.error` | `XdsError` (ошибка соединения / аутентификации / некорректного ресурса / NACK / превышения лимита / отмены / закрытия) |
| `xds.types` | Константы `TypeUrl`, `ResourceName` (включая именование `xdstp://`), `Node`, `AdsConfig` + `AdsAuth` |
| `xds.resources` | Типизированные представления `Listener`, `Cluster`, `RouteConfiguration`, `ClusterLoadAssignment` |
| `xds.client` | `AdsClient` — управление потоком, подписка / отписка, ACK / NACK, итерация по событиям обнаружения |

### Подключение и подписка {#connect-and-subscribe}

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

### Цикл обнаружения {#discovery-loop}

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

### Типизированные ресурсы {#typed-resources}

- `Listener` — имя + адрес + порт + цепочки фильтров + контексты TLS
- `Cluster` — `ClusterDiscoveryType` (Static/Eds/Dns/OriginalDst),
  `LbPolicy` (RoundRobin/LeastRequest/Random/Maglev/RingHash),
  `UpstreamTlsContext`, `Http2Options`
- `RouteConfiguration` — `VirtualHost`, `Route`, `RouteMatch`
  (Prefix/Path/Regex/Connect), `RouteAction` (ForwardCluster /
  WeightedClusters / Redirect / DirectResponse)
- `ClusterLoadAssignment` — `LocalityLbEndpoints` и `HealthStatus`
  для каждой конечной точки

Сырые байты protobuf сохраняются через `Resource.raw_bytes` для сквозной передачи
расширений без декодирования.

## `mesh.k8s` — Kubernetes API + Gateway API CRDs {#mesh-k8s-kubernetes-api-gateway-api-crds}

Обобщённый по ресурсам REST-клиент kube-apiserver: `list<T>` / `get<T>` /
`create<T>` / `patch<T>` / `delete` / `watch<T>`, реализованный непосредственно
на **чистом Verum** поверх `core.net.http1_client`, `core.net.tls`,
`core.net.tcp` и `core.encoding.json`. Включает типизированные схемы CRD для
Gateway API v1 (`Gateway`, `GatewayClass`, `HTTPRoute`, `TLSRoute`).

### Структура модулей {#module-layout-1}

| Подмодуль | Назначение |
|-----------|------------|
| `k8s.config` | `KubeConfig` с `load_default` / `load_context` / `from_endpoint`; `AuthInfo` (Token / ClientCertificate / ExecPlugin / InCluster) |
| `k8s.client` | Обобщённый `KubeClient`, построитель `ListOptions`, `WatchEvent<T>`, `Patch` (StrategicMerge / JsonMerge / JsonPatch / Apply) |
| `k8s.gateway` | `Gateway` + `GatewayClass` + `Listener` + `ListenerTls` + `AllowedRoutes` |
| `k8s.httproute` | `HTTPRoute` + `HttpRouteRule` + все 6 вариантов фильтров Gateway API v1 |
| `k8s.tlsroute` | `TLSRoute` (сопоставление по SNI) + `TlsRouteRule` |

### Инициализация клиента и наблюдение (watch) {#client-bootstrap-watch}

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

### Применение на стороне сервера (server-side apply) {#server-side-apply}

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

## Планируемые бэкенды {#future-backends}

Зонтичный модуль `mesh` намеренно спроектирован расширяемым. Отслеживаемые бэкенды
помимо xDS и K8s:

- Интеграция с плоскостью управления Istio (поверх xDS)
- Consul Connect
- API маршрутизации Linkerd (destination API)
- Open Service Mesh (OSM)

Все они следуют единой философии уровня Verum: типизированные объекты протоколов,
типизированные ошибки, асинхронные потоки для циклов ротации и согласования (reconcile), а также
сетевая реализация на чистом Verum поверх `core.net` и `core.protobuf` без
внешних клиентских библиотек C/C++.
