---
sidebar_position: 40
title: mesh
description: "Інтеграція із сервісною сіткою чистою мовою Verum — клієнт Envoy xDS v3 Aggregated Discovery Service (SotW і Delta) поверх HTTP/2 + protobuf та клієнт Kubernetes REST + Gateway API CRD поверх HTTP/1.1 + TLS + JSON."
status: partial
status_detail: "Тести відповідності в інтерпретаторі проходять для всіх 9 підмодулів у core-tests/mesh (xds.error, xds.types, xds.resources, xds.client, k8s.config, k8s.gateway, k8s.httproute, k8s.client та k8s.tlsroute) для чистих типів даних, конструкторів, АТД помилок і моделей патчів/конфігурації; живі потоки gRPC/HTTP із площиною керування та паритет нативного AOT відстежуються окремо."
locale: "uk"
canonicalId: "stdlib/mesh"
canonicalSha256: "d82cb55e84de44ee"
slug: "/uk/docs/stdlib/mesh"
---

# `core.mesh` — інтеграція із сервісною сіткою {#core-mesh-service-mesh-integration}

**Шар:** Кільце 5 (`domain` для чистих типів даних) і Кільце 5.5 (`integration-client` для `core.mesh.xds.client` та `core.mesh.k8s`) · **Монтування:** `mount core.mesh.xds.*;` або `mount core.mesh.k8s.*;`

`core.mesh` надає безпроксієві примітиви сервісної сітки чистою мовою Verum, побудовані безпосередньо поверх `core.net`, `core.protobuf` і `core.encoding.json` без жодних клієнтських прошарків C/C++:

- **`core.mesh.xds`** — клієнт Envoy xDS v3 Aggregated Discovery Service (ADS), який підтримує як режим State-of-the-World (`StreamAggregatedResources`), так і режим Delta (`DeltaAggregatedResources`) поверх двонаправленого gRPC/HTTP/2, із типізованими представленнями для ресурсів LDS, CDS, RDS та EDS.
- **`core.mesh.k8s`** — узагальнений за ресурсами REST-клієнт сервера API Kubernetes (`list`, `get`, `create`, `patch`, `delete`, `watch`) з автентифікацією через kubeconfig і всередині кластера, а також типізованими схемами Gateway API (`Gateway`, `GatewayClass`, `HTTPRoute` у v1 та експериментальний `TLSRoute` у `v1alpha2`).

## Вибір API сервісної сітки {#choosing-a-mesh-api}

| Потреба | Використовуйте | Модуль |
| --- | --- | --- |
| Підписуватися на площини керування Envoy xDS v3 (SotW або Delta ADS) для LDS/CDS/RDS/EDS | `AdsClient`, `AdsConfig`, `Node`, `DiscoveryEvent`, `ParsedResource` | `core.mesh.xds` |
| Керувати ресурсами сервера API Kubernetes (`list`, `get`, `create`, `patch`, `delete`, `watch`) | `K8sClient`, `K8sConfig`, автентифікація через kubeconfig / усередині кластера | `core.mesh.k8s` |
| Моделювати й узгоджувати CRD маршрутизації Kubernetes Gateway API | `Gateway`, `GatewayClass`, `HTTPRoute`, `TLSRoute` | `core.mesh.k8s.{gateway, httproute, tlsroute}` |
| Внутрішньопроцесні пули upstream-з'єднань, перевірки стану, балансувальники навантаження, запобіжники та обмежувачі швидкості | [`core.net.proxy`](./proxy) | Інструментарій відмовостійкості площини даних |
| Безпосереднє кадрування HTTP/2 / HPACK або дротове кодування protobuf нижче рівня xDS | [`core.net.http2`](./http2) або [`core.protobuf`](./protobuf) | Нижньорівневі дротові модулі |

## `core.mesh.xds` — Envoy xDS v3 ADS {#core-mesh-xds-envoy-xds-v3-ads}

`mount core.mesh.xds.*;` реекспортує `XdsError`, `TypeUrl`, `ResourceName`, `Node` (`XdsNode`), `AdsAuth`, `AdsConfig`, `Listener` (`XdsListener`), `Cluster`, `RouteConfiguration`, `ClusterLoadAssignment`, `XdsResource`, `ParsedResource`, `AdsClient`, `Subscription` (`XdsSubscription`), `DiscoveryResponse`, `DiscoveryDelta` та `DiscoveryEvent`.

### Чистий конструктор вузла та конфігурації xDS (виконується без площини керування) {#pure-xds-config}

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

### Швидкий старт: підключення, підписка та цикл виявлення {#quick-start-connect-subscribe-and-discovery-loop}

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

### Довідник API `core.mesh.xds.types` {#core-mesh-xds-types-api-reference}

| Тип | Константи / Варіанти / Методи |
| --- | --- |
| `TypeUrl` | `LISTENER` (`type.googleapis.com/envoy.config.listener.v3.Listener`), `CLUSTER` (`...cluster.v3.Cluster`), `ROUTE_CONFIGURATION` (`...route.v3.RouteConfiguration`), `CLUSTER_LOAD_ASSIGNMENT` (`...endpoint.v3.ClusterLoadAssignment`), `SECRET` (`...tls.v3.Secret`), `SCOPED_ROUTE_CONFIGURATION` (`...route.v3.ScopedRouteConfiguration`), `VIRTUAL_HOST` (`...route.v3.VirtualHost`), `RUNTIME` (`...runtime.v3.Runtime`); `new(url: Text)`, `value(&self) -> &Text` |
| `ResourceName` | `new(name: Text)`, `value(&self) -> &Text`, `xdstp(authority: &Text, type_: &Text, path: &Text) -> ResourceName` (форматує `xdstp://<authority>/<type>/<path>`) |
| `XdsNode` (`Node`) | Публічні поля `id`, `cluster`, `locality_region`, `locality_zone`, `locality_subzone`, `user_agent_name` (`"verum-xds"`), `user_agent_version` (`"0.1"`), `metadata_json` (`"{}"`); будівельники `new(id, cluster)`, `with_locality(region, zone, subzone)`, `with_user_agent(name, version)`, `with_metadata_json(json)` |
| `AdsAuth` | `None` (відкритий текст, якщо не вказано схему `https://` або `grpcs://`), `MutualTls { cert_chain_pem, private_key_pem, ca_bundle_pem }` (вимагає TLS із клієнтським посвідченням та ALPN `h2`), `Bearer(Text)` (надсилає `authorization: Bearer ...` без індексування в HPACK) |
| `AdsConfig` | Публічні поля `address`, `node`, `auth` (`AdsAuth.None`), `use_delta` (`true`), `initial_reconnect_backoff` (`500 ms`), `max_reconnect_backoff` (`30 s`), `keepalive_interval` (`15 s`), `initial_request_timeout` (`30 s`); будівельники `new(address, node)`, `with_auth`, `with_use_delta`, `with_keepalive` |

### Довідник API `core.mesh.xds.error` {#core-mesh-xds-error-api-reference}

`XdsError` реалізує `Display`, `Debug`, `PartialEq` та `Eq`:

| Варіант `XdsError` | Значення |
| --- | --- |
| `ConnectionLost(Text)` | Втрата транспорту TCP/TLS/HTTP/2, `GOAWAY` або скидання потоку |
| `AuthFailed(Text)` | Збій автентифікації або TLS/mTLS (`Display` навмисно опускає рядок деталей, щоб не розкривати оракули mTLS/SPIFFE; `Debug` зберігає його) |
| `InvalidResource { type_url, reason }` | Помилка декодування Protobuf, невідповідний `type_url` або невідомий дескриптор підписки |
| `Nack { message, detail }` | Негативне підтвердження (NACK) від площини керування |
| `OverLimit { limit }` | Відповідь перевищила ліміт кількості ресурсів (`65536`) або розміру повідомлення gRPC (`32 MiB`) |
| `UnsupportedType(Text)` | Необроблюваний URL типу ресурсу |
| `Cancelled` | Потік скасовано викликачем |
| `Closed` | Потік коректно закрито вузлом |

### Довідник API `core.mesh.xds.resources` {#core-mesh-xds-resources-api-reference}

Сирі байти protobuf завжди зберігаються в `XdsResource.raw_bytes` для прозорої передачі розширень.

| Тип | Поля / Варіанти |
| --- | --- |
| `XdsResource` | `type_url: Text`, `name: Text`, `version: Text`, `raw_bytes: List<Byte>`, `parsed: ParsedResource` |
| `ParsedResource` | `L(XdsListener)`, `C(Cluster)`, `R(RouteConfiguration)`, `E(ClusterLoadAssignment)`, `Opaque` |
| `XdsListener` (`Listener`) | `name`, `address`, `port: UInt16`, `filter_chains: List<FilterChain>`, `use_original_dst: Bool`, `transparent: Bool` (`FilterChain` містить `name`, `server_names`, `transport_protocol`, `filters: List<NetworkFilter>`, `tls_context: Maybe<DownstreamTlsContext>`) |
| `Cluster` | `name`, `type_: ClusterDiscoveryType` (`Static`, `StrictDns`, `LogicalDns`, `Eds`, `OriginalDst`), `lb_policy: LbPolicy` (`RoundRobin`, `LeastRequest`, `Random`, `Maglev`, `RingHash`, `ClusterProvided`), `connect_timeout: Duration`, `tls_context: Maybe<UpstreamTlsContext>`, `http2_options: Maybe<Http2Options>` |
| `RouteConfiguration` | `name`, `virtual_hosts: List<VirtualHost>` (`VirtualHost` містить `name`, `domains`, `routes: List<Route>`, `require_tls`; `Route` містить `match_: RouteMatch` [`Prefix`, `Path`, `RegexMatch`, `Connect`], `action: RouteAction` [`ForwardCluster(Text)`, `WeightedClusters(List<WeightedCluster>)`, `Redirect(Text)`, `DirectResponse { code, body }`], `metadata_json`) |
| `ClusterLoadAssignment` | `cluster_name`, `endpoints: List<LocalityLbEndpoints>` (`region`, `zone`, `sub_zone`, `priority`, `lb_weight`, `endpoints: List<LbEndpoint>` з `address`, `port`, `weight`, `health_status: HealthStatus` [`Unknown`, `Healthy`, `Unhealthy`, `Draining`, `Degraded`]) |

### Довідник API `core.mesh.xds.client` {#core-mesh-xds-client-api-reference}

| Тип / Метод | Сигнатура | Поведінка |
| --- | --- | --- |
| `AdsClient.connect` | `async fn(config: AdsConfig) -> Result<AdsClient, XdsError>` | Встановлює з’єднання TCP/TLS, виконує преамбулу HTTP/2 + рукостискання `SETTINGS` і відкриває двонаправлений потік ADS |
| `AdsClient.subscribe` | `async fn(&self, type_url: TypeUrl, resource_names: &[ResourceName]) -> Result<XdsSubscription, XdsError>` | Підписується на `type_url` (порожній зріз = wildcard) |
| `AdsClient.update_watch` | `async fn(&self, subscription: &XdsSubscription, resource_names: &[ResourceName]) -> Result<(), XdsError>` | Замінює набір спостереження (у режимі Delta обчислює додавання/видалення за різницею) |
| `AdsClient.unsubscribe` | `async fn(&self, subscription: XdsSubscription) -> Result<(), XdsError>` | Скасовує активне спостереження |
| `AdsClient.next_response` | `async fn(&self) -> Result<DiscoveryEvent, XdsError>` | Зчитує та декодує наступне повідомлення SotW або Delta |
| `AdsClient.ack` | `async fn(&self, type_url: TypeUrl, version: &Text, nonce: &Text) -> Result<(), XdsError>` | Підтверджує відповідь виявлення (ACK) |
| `AdsClient.nack` | `async fn(&self, type_url: TypeUrl, version: &Text, nonce: &Text, reason: &Text) -> Result<(), XdsError>` | Відхиляє відповідь виявлення із зазначенням причини (NACK) |
| `AdsClient.close` | `async fn(&self) -> Result<(), XdsError>` | Напівзакриває потік і надсилає HTTP/2 `GOAWAY` |
| `DiscoveryEvent` | `Sotw(DiscoveryResponse)`, `Delta(DiscoveryDelta)`, `Reconnected { at: Instant }`, `Disconnected(Text)` | Уніфікований тип потоку подій |

## `core.mesh.k8s` — Kubernetes REST + Gateway API CRD {#core-mesh-k8s-kubernetes-rest-gateway-api-crds}

`mount core.mesh.k8s.*;` реекспортує `KubeConfig`, `ClusterEndpoint`, `AuthInfo`, `KubeConfigError`, `KubeClient`, `KubeError`, `K8sJsonResource`, `ListOptions`, `WatchEvent`, `Patch`, `Gateway`, `GatewayClass`, `Listener` (`K8sListener`), `ListenerAddress`, `ListenerTls`, `HTTPRoute`, `HttpRouteRule`, `HttpRouteMatch`, `HttpBackendRef`, `TLSRoute` і `TlsRouteRule`. (`WatchStream<T>` міститься в `core.mesh.k8s.client`; `HttpRouteFilter` і супутні типи маршрутів містяться в `core.mesh.k8s.httproute`.)

### Запуск клієнта, спостереження (watch) та server-side apply {#client-bootstrap-watch-and-server-side-apply}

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

    // Патч server-side apply:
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

### Конфігурація та автентифікація (`core.mesh.k8s.config`) {#configuration-and-authentication-core-mesh-k8s-config}

| Тип | API / Варіанти | Примітки |
| --- | --- | --- |
| `KubeConfig` | `async load_default() -> Result<KubeConfig, KubeConfigError>` (`$KUBECONFIG` → `~/.kube/config` → обліковий запис сервісу в кластері), `async load_context(&path, &context)`, `from_endpoint(cluster, auth)`, `with_namespace(ns)`, `cluster()`, `auth()`, `namespace()` | Розбирає YAML та JSON kubeconfig чистою мовою Verum |
| `ClusterEndpoint` | `server: Text`, `ca_bundle_pem: Maybe<Text>`, `insecure_skip_verify: Bool` | Кінцева точка цільового сервера API та довіра TLS |
| `AuthInfo` | `Token(Text)`, `ClientCertificate { cert_pem, key_pem }`, `ExecPlugin { command, args, env_json }`, `InCluster` | `KubeClient.connect` не запускає виконувані файли `ExecPlugin` безпосередньо — він повертає `KubeError.Unauthorized`, щоб викликачі виконали зовнішній обмін токенами |
| `KubeConfigError` | `NotFound(Text)`, `InvalidYaml(Text)`, `ContextNotFound(Text)`, `NoAuth(Text)`, `IoFailure(Text)` (`Display`, `Debug`, `PartialEq`, `Eq`) | Помилки завантаження конфігурації |

### Клієнтські операції CRUD, watch і помилки (`core.mesh.k8s.client`) {#client-crud-watch-and-errors-core-mesh-k8s-client}

| Тип / Протокол | API / Варіанти |
| --- | --- |
| `KubeError` | `NotFound(Text)`, `Unauthorized(Text)`, `Forbidden(Text)`, `Conflict(Text)`, `ServerError { status, message }`, `InvalidResource(Text)`, `RequestTimeout`, `RateLimited { retry_after: Duration }`, `BadApiResponse(Text)`, `Cancelled` (`Display`, `Debug`, `PartialEq`, `Eq`) |
| `K8sJsonResource` | Протокол із методами `fn from_kube_json(value: JsonValue) -> Result<Self, KubeError>` і `fn to_kube_json(&self) -> JsonValue`. Вбудовані реалізації: `JsonValue`, `Text`, `GatewayClass`, `Gateway`, `HTTPRoute`, `TLSRoute`. |
| `ListOptions` | `new()`, `with_labels(selector)`, `with_fields(selector)`, `with_resource_version(v)`, `with_limit(n: UInt32)`, `with_continue(token)`, `with_timeout(Duration)` |
| `Patch` | `StrategicMerge(Text)` (`application/strategic-merge-patch+json`), `JsonMerge(Text)` (`application/merge-patch+json`), `JsonPatch(Text)` (`application/json-patch+json`), `Apply { field_manager, body }` (`application/apply-patch+yaml` із `force=true`) |
| `WatchEvent<T>` | `Added(T)`, `Modified(T)`, `Deleted(T)`, `Bookmark { resource_version }`, `Expired(Text)` (HTTP 410), `StreamError(KubeError)` |
| `WatchStream<T>` | Потоковий NDJSON поверх HTTP/1.1 (сирий або chunked, обмеження рядка 8 MiB), що реалізує `AsyncIterator<Item = WatchEvent<T>>` (використовуйте `.next().await`) і неблокувальний `Stream<Item = WatchEvent<T>>` |
| `KubeClient` | `async connect(config)`, `namespace(&self) -> &Maybe<Text>`, `async list<T: K8sJsonResource>(api_version, resource, namespace, options)`, `async get<T: K8sJsonResource>(api_version, resource, namespace, name)`, `async create<T: K8sJsonResource>(api_version, resource, namespace, body)`, `async patch<T: K8sJsonResource>(api_version, resource, namespace, name, patch)`, `async delete(api_version, resource, namespace, name)`, `watch<T: K8sJsonResource>(api_version, resource, namespace, options, token) -> WatchStream<T>`, `async close(&self)` |

### Схеми CRD Gateway API (`gateway`, `httproute`, `tlsroute`) {#gateway-api-v1-crd-schemas-gateway-httproute-tlsroute}

`GatewayClass`, `Gateway` і `HTTPRoute` орієнтовані на Gateway API `v1`; `TLSRoute` орієнтований на експериментальну схему `gateway.networking.k8s.io/v1alpha2`.

| Підмодуль | Типи та варіанти |
| --- | --- |
| `core.mesh.k8s.gateway` | `GatewayClass` (`name`, `controller_name`, `parameters_ref: Maybe<ParametersRef>`), `Gateway` (`name`, `namespace`, `gateway_class_name`, `listeners: List<K8sListener>`, `addresses: List<ListenerAddress>`), `K8sListener` (`Listener`: `name`, `port`, `protocol: ListenerProtocol` [`Http`, `Https`, `Tcp`, `Tls`, `Udp`, `Grpc`], `hostname`, `tls: Maybe<ListenerTls>`, `allowed_routes: AllowedRoutes`), `ListenerTls` (`mode: TlsMode` [`Terminate`, `Passthrough`], `certificate_refs: List<SecretObjectReference>`), `AddressType` (`IPAddress`, `Hostname`, `NamedAddress`), `FromNamespaces` (`All`, `Selector(Text)`, `Same`), `RouteGroupKind` |
| `core.mesh.k8s.httproute` | `HTTPRoute` (`name`, `namespace`, `parent_refs: List<ParentReference>`, `hostnames`, `rules: List<HttpRouteRule>`), `HttpRouteRule` (`name`, `matches: List<HttpRouteMatch>`, `filters: List<HttpRouteFilter>`, `backend_refs: List<HttpBackendRef>`, `timeouts: Maybe<HttpTimeouts>`, `session_persistence: Maybe<SessionPersistence>`), `PathMatchType` (`Exact`, `PathPrefix`, `RegularExpression`), `HeaderMatchType` (`HExact`, `HRegularExpression`), `HttpPathModifier` (`ReplaceFullPath(Text)`, `ReplacePrefixMatch(Text)`), `SessionType` (`Cookie`, `HeaderStrategy`) |
| `core.mesh.k8s.tlsroute` | `TLSRoute` (`name`, `namespace`, `parent_refs: List<ParentReference>`, `hostnames`, `rules: List<TlsRouteRule>`), `TlsRouteRule` (`name`, `backend_refs: List<TlsBackendRef>`), `TlsBackendRef` (`group`, `kind`, `name`, `namespace`, `port`, `weight`) |

#### Усі шість варіантів `HttpRouteFilter` (`core.mesh.k8s.httproute`) {#all-six-httproutefilter-variants-core-mesh-k8s-httproute}

| Варіант | Публічні поля |
| --- | --- |
| `RequestHeaderModifier` | `set: List<(Text, Text)>`, `add: List<(Text, Text)>`, `remove: List<Text>` |
| `ResponseHeaderModifier` | `set: List<(Text, Text)>`, `add: List<(Text, Text)>`, `remove: List<Text>` |
| `RequestRedirect` | `scheme: Maybe<Text>`, `hostname: Maybe<Text>`, `path: Maybe<HttpPathModifier>`, `port: Maybe<UInt16>`, `status_code: Maybe<UInt16>` |
| `RequestMirror` | `backend: HttpBackendRef`, `percent: Maybe<UInt32>` |
| `URLRewrite` | `hostname: Maybe<Text>`, `path: Maybe<HttpPathModifier>` |
| `ExtensionRef` | `group: Text`, `kind: Text`, `name: Text` |

## Статус {#status}

| Підмодуль | Статус | Набір тестів відповідності |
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

## Див. також {#see-also}

- [`core.net`](./net.md) — транспорти клієнтів TCP, TLS 1.3 та HTTP/1.1, які використовує `core.mesh`.
- [`core.net.http2`](./http2.md) — фреймінг HTTP/2 і кодек HPACK, що забезпечують роботу `AdsClient`.
- [`core.protobuf`](./protobuf.md) — дротовий кодек protobuf чистою мовою Verum для кодування/декодування xDS v3.
- [`core.security`](./security.md) — примітиви SPIFFE/X.509 і TLS для ідентичностей mTLS у сітці.
- [`core.async`](./async.md) — `AsyncIterator`, `Stream` і `CancellationToken`, що керують `WatchStream<T>`.
