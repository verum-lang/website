---
sidebar_position: 40
title: mesh
description: "Интеграция с сервисной сеткой на чистом Verum — Envoy xDS v3 Aggregated Discovery Service (SotW и Delta) поверх HTTP/2 + protobuf, а также клиент Kubernetes REST и Gateway API CRD поверх HTTP/1.1 + TLS + JSON."
status: partial
status_detail: "Тесты соответствия в интерпретаторе проходят по всем 9 подмодулям в core-tests/mesh (xds.error, xds.types, xds.resources, xds.client, k8s.config, k8s.gateway, k8s.httproute, k8s.client и k8s.tlsroute) для чистых типов данных, построителей, АТД ошибок и моделей патчей/конфигурации; живые потоки gRPC/HTTP с управляющей плоскостью и паритет нативного AOT отслеживаются отдельно."
locale: "ru"
canonicalId: "stdlib/mesh"
canonicalSha256: "d82cb55e84de44ee"
slug: "/ru/docs/stdlib/mesh"
---

# `core.mesh` — интеграция с сервисной сеткой {#core-mesh-service-mesh-integration}

**Слой:** Кольцо 5 (`domain` для чистых типов данных) и Кольцо 5.5 (`integration-client` для `core.mesh.xds.client` и `core.mesh.k8s`) · **Монтирование:** `mount core.mesh.xds.*;` или `mount core.mesh.k8s.*;`

`core.mesh` предоставляет примитивы сервисной сетки без прокси-прослойки
(proxyless) на чистом Verum, построенные непосредственно поверх `core.net`,
`core.protobuf` и `core.encoding.json` без каких-либо клиентских прослоек на C/C++:

- **`core.mesh.xds`** — клиент Envoy xDS v3 Aggregated Discovery Service (ADS), поддерживающий как режим State-of-the-World (`StreamAggregatedResources`), так и режим Delta (`DeltaAggregatedResources`) поверх двунаправленного gRPC/HTTP/2, с типизированными представлениями для ресурсов LDS, CDS, RDS и EDS.
- **`core.mesh.k8s`** — обобщённый по ресурсам REST-клиент Kubernetes API-сервера (`list`, `get`, `create`, `patch`, `delete`, `watch`) с аутентификацией через kubeconfig и внутрикластерную учётную запись, а также типизированные схемы Gateway API (`Gateway`, `GatewayClass`, `HTTPRoute` для v1 и экспериментальная `TLSRoute` для `v1alpha2`).

## Выбор API сервисной сетки {#choosing-a-mesh-api}

| Задача | Что использовать | Модуль |
| --- | --- | --- |
| Подписываться на управляющие плоскости Envoy xDS v3 (SotW или Delta ADS) для ресурсов LDS/CDS/RDS/EDS | `AdsClient`, `AdsConfig`, `Node`, `DiscoveryEvent`, `ParsedResource` | `core.mesh.xds` |
| Управлять ресурсами Kubernetes API-сервера (`list`, `get`, `create`, `patch`, `delete`, `watch`) | `K8sClient`, `K8sConfig`, аутентификация через kubeconfig / внутрикластерная | `core.mesh.k8s` |
| Моделировать и согласовывать CRD маршрутизации Kubernetes Gateway API | `Gateway`, `GatewayClass`, `HTTPRoute`, `TLSRoute` | `core.mesh.k8s.{gateway, httproute, tlsroute}` |
| Внутрипроцессные пулы upstream-соединений, проверки работоспособности, балансировщики нагрузки, предохранители и ограничители скорости | [`core.net.proxy`](./proxy) | Инструментарий отказоустойчивости плоскости данных |
| Прямая работа с фреймами HTTP/2, HPACK или бинарным кодированием protobuf ниже уровня xDS | [`core.net.http2`](./http2) или [`core.protobuf`](./protobuf) | Низкоуровневые транспортно-протокольные модули |

## `core.mesh.xds` — Envoy xDS v3 ADS {#core-mesh-xds-envoy-xds-v3-ads}

`mount core.mesh.xds.*;` реэкспортирует `XdsError`, `TypeUrl`, `ResourceName`,
`Node` (`XdsNode`), `AdsAuth`, `AdsConfig`, `Listener` (`XdsListener`),
`Cluster`, `RouteConfiguration`, `ClusterLoadAssignment`, `XdsResource`,
`ParsedResource`, `AdsClient`, `Subscription` (`XdsSubscription`),
`DiscoveryResponse`, `DiscoveryDelta` и `DiscoveryEvent`.

### Чистый строитель узла и конфигурации xDS (выполняется без управляющей плоскости) {#pure-xds-config}

```verum
mount core.mesh.xds.{AdsAuth, AdsConfig, Node, ResourceName, TypeUrl};
mount core.time.duration.Duration;

fn main() {
    let node = Node.new("sidecar-0", "payments-prod")
        .with_locality("us-east", "us-east-1a", Maybe.None)
        .with_user_agent("verum-envoy", "0.1");

    let cfg = AdsConfig.new("istiod.istio-system:15010", node)
        .with_auth(AdsAuth.Bearer("token"))
        .with_use_delta(true)
        .with_keepalive(Duration.from_secs(10));

    let res = ResourceName.xdstp(&"control.example", &"envoy.config.listener.v3.Listener", &"ingress");
    let listener_type = TypeUrl.new("type.googleapis.com/envoy.config.listener.v3.Listener");
    assert_eq(cfg.node.id, "sidecar-0");
    assert(cfg.use_delta);
    assert_eq(*res.value(), "xdstp://control.example/envoy.config.listener.v3.Listener/ingress");
    assert_eq(*listener_type.value(), "type.googleapis.com/envoy.config.listener.v3.Listener");
    print(f"mesh xds ok: node={cfg.node.id}, res={res.value()}\n");
}
```

### Быстрый старт: подключение, подписка и цикл обнаружения {#quick-start-connect-subscribe-and-discovery-loop}

```verum
mount core.mesh.xds.*;
mount core.time.duration.Duration;

async fn watch_listeners() -> Result<(), XdsError> {
    let node = Node.new("sidecar-0", "my-cluster")
        .with_locality("us-east", "us-east-1a", Maybe.None)
        .with_user_agent("verum-envoy", "0.1");

    let config = AdsConfig.new("istiod.istio-system:15010", node)
        .with_auth(AdsAuth.Bearer("token"))
        .with_use_delta(true)
        .with_keepalive(Duration.from_secs(10));

    let client = AdsClient.connect(config).await?;
    let wildcard: [ResourceName; 0] = [];
    let sub = client.subscribe(
        TypeUrl.new(TypeUrl.LISTENER.to_text()),
        &wildcard,
    ).await?;

    loop {
        match client.next_response().await? {
            DiscoveryEvent.Sotw(resp) => {
                for res in resp.resources {
                    match res.parsed {
                        ParsedResource.L(listener) => print(f"LDS {listener.name}:{listener.port}\n"),
                        _ => {},
                    }
                }
                client.ack(resp.type_url, &resp.version, &resp.nonce).await?;
            }
            DiscoveryEvent.Delta(delta) => {
                client.ack(delta.type_url, &delta.system_version_info, &delta.nonce).await?;
            }
            DiscoveryEvent.Reconnected { .. } => continue,
            DiscoveryEvent.Disconnected(_) => break,
        }
    }

    client.unsubscribe(sub).await?;
    client.close().await
}
```

### Справочник API `core.mesh.xds.types` {#core-mesh-xds-types-api-reference}

| Тип | Константы / Варианты / Методы |
| --- | --- |
| `TypeUrl` | `LISTENER` (`type.googleapis.com/envoy.config.listener.v3.Listener`), `CLUSTER` (`...cluster.v3.Cluster`), `ROUTE_CONFIGURATION` (`...route.v3.RouteConfiguration`), `CLUSTER_LOAD_ASSIGNMENT` (`...endpoint.v3.ClusterLoadAssignment`), `SECRET` (`...tls.v3.Secret`), `SCOPED_ROUTE_CONFIGURATION` (`...route.v3.ScopedRouteConfiguration`), `VIRTUAL_HOST` (`...route.v3.VirtualHost`), `RUNTIME` (`...runtime.v3.Runtime`); `new(url: Text)`, `value(&self) -> &Text` |
| `ResourceName` | `new(name: Text)`, `value(&self) -> &Text`, `xdstp(authority: &Text, type_: &Text, path: &Text) -> ResourceName` (форматирует `xdstp://<authority>/<type>/<path>`) |
| `XdsNode` (`Node`) | Публичные поля `id`, `cluster`, `locality_region`, `locality_zone`, `locality_subzone`, `user_agent_name` (`"verum-xds"`), `user_agent_version` (`"0.1"`), `metadata_json` (`"{}"`); конструкторы `new(id, cluster)`, `with_locality(region, zone, subzone)`, `with_user_agent(name, version)`, `with_metadata_json(json)` |
| `AdsAuth` | `None` (открытый текст, если не указана схема `https://` или `grpcs://`), `MutualTls { cert_chain_pem, private_key_pem, ca_bundle_pem }` (включает TLS с клиентской идентичностью и ALPN `h2`), `Bearer(Text)` (отправляет `authorization: Bearer ...` с флагом never-indexed через HPACK) |
| `AdsConfig` | Публичные поля `address`, `node`, `auth` (`AdsAuth.None`), `use_delta` (`true`), `initial_reconnect_backoff` (`500 ms`), `max_reconnect_backoff` (`30 s`), `keepalive_interval` (`15 s`), `initial_request_timeout` (`30 s`); конструкторы `new(address, node)`, `with_auth`, `with_use_delta`, `with_keepalive` |

### Справочник API `core.mesh.xds.error` {#core-mesh-xds-error-api-reference}

`XdsError` реализует `Display`, `Debug`, `PartialEq` и `Eq`:

| Вариант `XdsError` | Значение |
| --- | --- |
| `ConnectionLost(Text)` | Потеря транспорта TCP/TLS/HTTP/2, `GOAWAY` или сброс потока |
| `AuthFailed(Text)` | Сбой аутентификации или TLS/mTLS (`Display` намеренно опускает строку подробностей во избежание утечки деталей оракула mTLS/SPIFFE; `Debug` сохраняет её) |
| `InvalidResource { type_url, reason }` | Ошибка декодирования protobuf, несовпадение `type_url` или неизвестный дескриптор подписки |
| `Nack { message, detail }` | Отрицательное подтверждение от управляющей плоскости (control plane) |
| `OverLimit { limit }` | Ответ превысил ограничение по числу ресурсов (`65536`) или размеру сообщения gRPC (`32 MiB`) |
| `UnsupportedType(Text)` | Неподдерживаемый URL типа ресурса |
| `Cancelled` | Поток отменён вызывающей стороной |
| `Closed` | Поток корректно закрыт удалённой стороной |

### Справочник API `core.mesh.xds.resources` {#core-mesh-xds-resources-api-reference}

Сырые байты protobuf всегда сохраняются в `XdsResource.raw_bytes` для
прозрачной передачи расширений.

| Тип | Поля / Варианты |
| --- | --- |
| `XdsResource` | `type_url: Text`, `name: Text`, `version: Text`, `raw_bytes: List<Byte>`, `parsed: ParsedResource` |
| `ParsedResource` | `L(XdsListener)`, `C(Cluster)`, `R(RouteConfiguration)`, `E(ClusterLoadAssignment)`, `Opaque` |
| `XdsListener` (`Listener`) | `name`, `address`, `port: UInt16`, `filter_chains: List<FilterChain>`, `use_original_dst: Bool`, `transparent: Bool` (`FilterChain` содержит `name`, `server_names`, `transport_protocol`, `filters: List<NetworkFilter>`, `tls_context: Maybe<DownstreamTlsContext>`) |
| `Cluster` | `name`, `type_: ClusterDiscoveryType` (`Static`, `StrictDns`, `LogicalDns`, `Eds`, `OriginalDst`), `lb_policy: LbPolicy` (`RoundRobin`, `LeastRequest`, `Random`, `Maglev`, `RingHash`, `ClusterProvided`), `connect_timeout: Duration`, `tls_context: Maybe<UpstreamTlsContext>`, `http2_options: Maybe<Http2Options>` |
| `RouteConfiguration` | `name`, `virtual_hosts: List<VirtualHost>` (`VirtualHost` хранит `name`, `domains`, `routes: List<Route>`, `require_tls`; `Route` хранит `match_: RouteMatch` [`Prefix`, `Path`, `RegexMatch`, `Connect`], `action: RouteAction` [`ForwardCluster(Text)`, `WeightedClusters(List<WeightedCluster>)`, `Redirect(Text)`, `DirectResponse { code, body }`], `metadata_json`) |
| `ClusterLoadAssignment` | `cluster_name`, `endpoints: List<LocalityLbEndpoints>` (`region`, `zone`, `sub_zone`, `priority`, `lb_weight`, `endpoints: List<LbEndpoint>` с полями `address`, `port`, `weight`, `health_status: HealthStatus` [`Unknown`, `Healthy`, `Unhealthy`, `Draining`, `Degraded`]) |

### Справочник API `core.mesh.xds.client` {#core-mesh-xds-client-api-reference}

| Тип / Метод | Сигнатура | Поведение |
| --- | --- | --- |
| `AdsClient.connect` | `async fn(config: AdsConfig) -> Result<AdsClient, XdsError>` | Устанавливает соединение TCP/TLS, выполняет рукопожатие HTTP/2 preface + SETTINGS и открывает двунаправленный поток ADS |
| `AdsClient.subscribe` | `async fn(&self, type_url: TypeUrl, resource_names: &[ResourceName]) -> Result<XdsSubscription, XdsError>` | Подписывается на `type_url` (пустой срез = подписка по шаблону wildcard) |
| `AdsClient.update_watch` | `async fn(&self, subscription: &XdsSubscription, resource_names: &[ResourceName]) -> Result<(), XdsError>` | Заменяет набор наблюдения (вычисляет дельту добавления/удаления в режиме Delta) |
| `AdsClient.unsubscribe` | `async fn(&self, subscription: XdsSubscription) -> Result<(), XdsError>` | Отменяет активное наблюдение |
| `AdsClient.next_response` | `async fn(&self) -> Result<DiscoveryEvent, XdsError>` | Читает и декодирует следующее сообщение SotW или Delta |
| `AdsClient.ack` | `async fn(&self, type_url: TypeUrl, version: &Text, nonce: &Text) -> Result<(), XdsError>` | Подтверждает ответ обнаружения |
| `AdsClient.nack` | `async fn(&self, type_url: TypeUrl, version: &Text, nonce: &Text, reason: &Text) -> Result<(), XdsError>` | Отклоняет ответ обнаружения с описанием ошибки |
| `AdsClient.close` | `async fn(&self) -> Result<(), XdsError>` | Полузакрывает поток и отправляет фрейм HTTP/2 `GOAWAY` |
| `DiscoveryEvent` | `Sotw(DiscoveryResponse)`, `Delta(DiscoveryDelta)`, `Reconnected { at: Instant }`, `Disconnected(Text)` | Унифицированный тип потока событий |

## `core.mesh.k8s` — Kubernetes REST + CRD Gateway API {#core-mesh-k8s-kubernetes-rest-gateway-api-crds}

`mount core.mesh.k8s.*;` реэкспортирует `KubeConfig`, `ClusterEndpoint`,
`AuthInfo`, `KubeConfigError`, `KubeClient`, `KubeError`, `K8sJsonResource`,
`ListOptions`, `WatchEvent`, `Patch`, `Gateway`, `GatewayClass`, `Listener`
(`K8sListener`), `ListenerAddress`, `ListenerTls`, `HTTPRoute`,
`HttpRouteRule`, `HttpRouteMatch`, `HttpBackendRef`, `TLSRoute` и
`TlsRouteRule`. (`WatchStream<T>` находится в `core.mesh.k8s.client`;
`HttpRouteFilter` и сопутствующие типы маршрутизации находятся в
`core.mesh.k8s.httproute`.)

### Начальная настройка клиента, watch и server-side apply {#client-bootstrap-watch-and-server-side-apply}

```verum
mount core.mesh.k8s.*;
mount core.async.async_iterator.AsyncIterator;
mount core.async.cancellation.CancellationToken;

async fn reconcile_routes() -> Result<(), KubeError> {
    let cfg = KubeConfig.load_default().await
        .map_err(|e| KubeError.Unauthorized(f"{e}"))?;
    let client = KubeClient.connect(cfg).await?;

    let ns: Text = "istio-system";
    let token = CancellationToken.new();
    let mut stream = client.watch<HTTPRoute>(
        &"gateway.networking.k8s.io/v1",
        &"httproutes",
        Maybe.Some(&ns),
        &ListOptions.new().with_labels("app=api"),
        &token,
    );

    loop {
        match stream.next().await {
            Maybe.Some(WatchEvent.Added(route))    => print(f"added {route.name}\n"),
            Maybe.Some(WatchEvent.Modified(route)) => print(f"modified {route.name}\n"),
            Maybe.Some(WatchEvent.Deleted(route))  => print(f"deleted {route.name}\n"),
            Maybe.Some(WatchEvent.Bookmark { resource_version }) =>
                print(f"bookmark rv={resource_version}\n"),
            Maybe.Some(WatchEvent.Expired(_)) => break,
            Maybe.Some(WatchEvent.StreamError(_)) => break,
            Maybe.None => break,
        }
    }

    // Применение патча на стороне сервера (server-side apply):
    let _gw = client.patch<Gateway>(
        &"gateway.networking.k8s.io/v1",
        &"gateways",
        Maybe.Some(&ns),
        &"main",
        &Patch.Apply {
            field_manager: "verum-operator",
            body: "apiVersion: gateway.networking.k8s.io/v1\nkind: Gateway\nmetadata:\n  name: main\n",
        },
    ).await?;

    client.close().await
}
```

### Конфигурация и аутентификация (`core.mesh.k8s.config`) {#configuration-and-authentication-core-mesh-k8s-config}

| Тип | API / Варианты | Примечания |
| --- | --- | --- |
| `KubeConfig` | `async load_default() -> Result<KubeConfig, KubeConfigError>` (`$KUBECONFIG` → `~/.kube/config` → внутрикластерная учётная запись сервиса), `async load_context(&path, &context)`, `from_endpoint(cluster, auth)`, `with_namespace(ns)`, `cluster()`, `auth()`, `namespace()` | Разбирает kubeconfig в формате YAML и JSON на чистом Verum |
| `ClusterEndpoint` | `server: Text`, `ca_bundle_pem: Maybe<Text>`, `insecure_skip_verify: Bool` | Целевой адрес API-сервера и доверие TLS |
| `AuthInfo` | `Token(Text)`, `ClientCertificate { cert_pem, key_pem }`, `ExecPlugin { command, args, env_json }`, `InCluster` | `KubeClient.connect` не запускает бинарные файлы `ExecPlugin` напрямую — он возвращает `KubeError.Unauthorized`, чтобы вызывающий код выполнял внешний обмен токенов |
| `KubeConfigError` | `NotFound(Text)`, `InvalidYaml(Text)`, `ContextNotFound(Text)`, `NoAuth(Text)`, `IoFailure(Text)` (`Display`, `Debug`, `PartialEq`, `Eq`) | Ошибки загрузки конфигурации |

### CRUD-операции клиента, watch и ошибки (`core.mesh.k8s.client`) {#client-crud-watch-and-errors-core-mesh-k8s-client}

| Тип / Протокол | API / Варианты |
| --- | --- |
| `KubeError` | `NotFound(Text)`, `Unauthorized(Text)`, `Forbidden(Text)`, `Conflict(Text)`, `ServerError { status, message }`, `InvalidResource(Text)`, `RequestTimeout`, `RateLimited { retry_after: Duration }`, `BadApiResponse(Text)`, `Cancelled` (`Display`, `Debug`, `PartialEq`, `Eq`) |
| `K8sJsonResource` | Протокол с `fn from_kube_json(value: JsonValue) -> Result<Self, KubeError>` и `fn to_kube_json(&self) -> JsonValue`. Встроенные реализации: `JsonValue`, `Text`, `GatewayClass`, `Gateway`, `HTTPRoute`, `TLSRoute`. |
| `ListOptions` | `new()`, `with_labels(selector)`, `with_fields(selector)`, `with_resource_version(v)`, `with_limit(n: UInt32)`, `with_continue(token)`, `with_timeout(Duration)` |
| `Patch` | `StrategicMerge(Text)` (`application/strategic-merge-patch+json`), `JsonMerge(Text)` (`application/merge-patch+json`), `JsonPatch(Text)` (`application/json-patch+json`), `Apply { field_manager, body }` (`application/apply-patch+yaml` с `force=true`) |
| `WatchEvent<T>` | `Added(T)`, `Modified(T)`, `Deleted(T)`, `Bookmark { resource_version }`, `Expired(Text)` (HTTP 410), `StreamError(KubeError)` |
| `WatchStream<T>` | Потоковый NDJSON поверх HTTP/1.1 (сырой или chunked, ограничение строки 8 МиБ), реализующий `AsyncIterator<Item = WatchEvent<T>>` (используйте `.next().await`) и неблокирующий `Stream<Item = WatchEvent<T>>` |
| `KubeClient` | `async connect(config)`, `namespace(&self) -> &Maybe<Text>`, `async list<T: K8sJsonResource>(api_version, resource, namespace, options)`, `async get<T: K8sJsonResource>(api_version, resource, namespace, name)`, `async create<T: K8sJsonResource>(api_version, resource, namespace, body)`, `async patch<T: K8sJsonResource>(api_version, resource, namespace, name, patch)`, `async delete(api_version, resource, namespace, name)`, `watch<T: K8sJsonResource>(api_version, resource, namespace, options, token) -> WatchStream<T>`, `async close(&self)` |

### Схемы CRD Gateway API (`gateway`, `httproute`, `tlsroute`) {#gateway-api-v1-crd-schemas-gateway-httproute-tlsroute}

`GatewayClass`, `Gateway` и `HTTPRoute` ориентированы на Gateway API `v1`; `TLSRoute` ориентирован на экспериментальную схему `gateway.networking.k8s.io/v1alpha2`.

| Подмодуль | Типы и варианты |
| --- | --- |
| `core.mesh.k8s.gateway` | `GatewayClass` (`name`, `controller_name`, `parameters_ref: Maybe<ParametersRef>`), `Gateway` (`name`, `namespace`, `gateway_class_name`, `listeners: List<K8sListener>`, `addresses: List<ListenerAddress>`), `K8sListener` (`Listener`: `name`, `port`, `protocol: ListenerProtocol` [`Http`, `Https`, `Tcp`, `Tls`, `Udp`, `Grpc`], `hostname`, `tls: Maybe<ListenerTls>`, `allowed_routes: AllowedRoutes`), `ListenerTls` (`mode: TlsMode` [`Terminate`, `Passthrough`], `certificate_refs: List<SecretObjectReference>`), `AddressType` (`IPAddress`, `Hostname`, `NamedAddress`), `FromNamespaces` (`All`, `Selector(Text)`, `Same`), `RouteGroupKind` |
| `core.mesh.k8s.httproute` | `HTTPRoute` (`name`, `namespace`, `parent_refs: List<ParentReference>`, `hostnames`, `rules: List<HttpRouteRule>`), `HttpRouteRule` (`name`, `matches: List<HttpRouteMatch>`, `filters: List<HttpRouteFilter>`, `backend_refs: List<HttpBackendRef>`, `timeouts: Maybe<HttpTimeouts>`, `session_persistence: Maybe<SessionPersistence>`), `PathMatchType` (`Exact`, `PathPrefix`, `RegularExpression`), `HeaderMatchType` (`HExact`, `HRegularExpression`), `HttpPathModifier` (`ReplaceFullPath(Text)`, `ReplacePrefixMatch(Text)`), `SessionType` (`Cookie`, `HeaderStrategy`) |
| `core.mesh.k8s.tlsroute` | `TLSRoute` (`name`, `namespace`, `parent_refs: List<ParentReference>`, `hostnames`, `rules: List<TlsRouteRule>`), `TlsRouteRule` (`name`, `backend_refs: List<TlsBackendRef>`), `TlsBackendRef` (`group`, `kind`, `name`, `namespace`, `port`, `weight`) |

#### Все шесть вариантов `HttpRouteFilter` (`core.mesh.k8s.httproute`) {#all-six-httproutefilter-variants-core-mesh-k8s-httproute}

| Вариант | Публичные поля |
| --- | --- |
| `RequestHeaderModifier` | `set: List<(Text, Text)>`, `add: List<(Text, Text)>`, `remove: List<Text>` |
| `ResponseHeaderModifier` | `set: List<(Text, Text)>`, `add: List<(Text, Text)>`, `remove: List<Text>` |
| `RequestRedirect` | `scheme: Maybe<Text>`, `hostname: Maybe<Text>`, `path: Maybe<HttpPathModifier>`, `port: Maybe<UInt16>`, `status_code: Maybe<UInt16>` |
| `RequestMirror` | `backend: HttpBackendRef`, `percent: Maybe<UInt32>` |
| `URLRewrite` | `hostname: Maybe<Text>`, `path: Maybe<HttpPathModifier>` |
| `ExtensionRef` | `group: Text`, `kind: Text`, `name: Text` |

## Статус {#status}

| Подмодуль | Статус | Набор соответствия |
| --- | --- | --- |
| `core.mesh.xds.error` | **partial** | [core-tests/mesh/xds/error](https://github.com/verum-lang/verum/tree/main/core-tests/mesh/xds/error) |
| `core.mesh.xds.types` | **partial** | [core-tests/mesh/xds/types](https://github.com/verum-lang/verum/tree/main/core-tests/mesh/xds/types) |
| `core.mesh.xds.resources` | **partial** | [core-tests/mesh/xds/resources](https://github.com/verum-lang/verum/tree/main/core-tests/mesh/xds/resources) |
| `core.mesh.xds.client` | **partial** | [core-tests/mesh/xds/client](https://github.com/verum-lang/verum/tree/main/core-tests/mesh/xds/client) |
| `core.mesh.k8s.config` | **partial** | [core-tests/mesh/k8s/config](https://github.com/verum-lang/verum/tree/main/core-tests/mesh/k8s/config) |
| `core.mesh.k8s.gateway` | **partial** | [core-tests/mesh/k8s/gateway](https://github.com/verum-lang/verum/tree/main/core-tests/mesh/k8s/gateway) |
| `core.mesh.k8s.httproute` | **partial** | [core-tests/mesh/k8s/httproute](https://github.com/verum-lang/verum/tree/main/core-tests/mesh/k8s/httproute) |
| `core.mesh.k8s.client` | **partial** | [core-tests/mesh/k8s/client](https://github.com/verum-lang/verum/tree/main/core-tests/mesh/k8s/client) |
| `core.mesh.k8s.tlsroute` | **partial** | [core-tests/mesh/k8s/tlsroute](https://github.com/verum-lang/verum/tree/main/core-tests/mesh/k8s/tlsroute) |

## См. также {#see-also}

- [`core.net`](./net.md) — транспорты TCP, TLS 1.3 и клиент HTTP/1.1, используемые в `core.mesh`.
- [`core.net.http2`](./http2.md) — кадрирование HTTP/2 и кодек HPACK, обеспечивающие работу `AdsClient`.
- [`core.protobuf`](./protobuf.md) — сетевой кодек protobuf на чистом Verum, используемый при кодировании/декодировании xDS v3.
- [`core.security`](./security.md) — примитивы SPIFFE/X.509 и TLS для идентификации сервисной сетки с mTLS.
- [`core.async`](./async.md) — `AsyncIterator`, `Stream` и `CancellationToken`, управляющие `WatchStream<T>`.
