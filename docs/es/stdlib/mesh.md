---
sidebar_position: 40
title: mesh
description: "Integración de malla de servicios en Verum puro: Envoy xDS v3 Aggregated Discovery Service (SotW y Delta) sobre HTTP/2 + protobuf, y cliente REST de Kubernetes + CRDs Gateway API sobre HTTP/1.1 + TLS + JSON."
status: partial
status_detail: "Las pruebas de conformidad del intérprete pasan en los 9 submódulos de core-tests/mesh (xds.error, xds.types, xds.resources, xds.client, k8s.config, k8s.gateway, k8s.httproute, k8s.client y k8s.tlsroute) para tipos de datos puros, constructores, ADTs de error y modelos de parche/configuración; la transmisión en vivo gRPC/HTTP con el plano de control y la paridad AOT nativa se rastrean por separado."
locale: "es"
canonicalId: "stdlib/mesh"
canonicalSha256: "d82cb55e84de44ee"
slug: "/es/docs/stdlib/mesh"
---

# `core.mesh` — integración con malla de servicios {#core-mesh-service-mesh-integration}

**Capa:** Anillo 5 (`domain` para tipos de datos puros) y Anillo 5.5 (`integration-client` para `core.mesh.xds.client` y `core.mesh.k8s`) · **Importación:** `mount core.mesh.xds.*;` o `mount core.mesh.k8s.*;`

`core.mesh` proporciona primitivas de malla de servicios sin proxy (*proxyless*)
en Verum puro construidas directamente sobre `core.net`, `core.protobuf` y
`core.encoding.json`, con cero capas intermedias de cliente en C/C++:

- **`core.mesh.xds`** — cliente Envoy xDS v3 Aggregated Discovery Service (ADS) compatible tanto con el modo State-of-the-World (`StreamAggregatedResources`) como con el modo Delta (`DeltaAggregatedResources`) sobre gRPC/HTTP/2 bidireccional, con vistas tipadas para recursos LDS, CDS, RDS y EDS.
- **`core.mesh.k8s`** — cliente REST genérico de recursos para el servidor API de Kubernetes (`list`, `get`, `create`, `patch`, `delete`, `watch`) con autenticación kubeconfig e *in-cluster*, además de esquemas tipados de Gateway API (`Gateway`, `GatewayClass`, `HTTPRoute` en v1 y `TLSRoute` experimental en `v1alpha2`).

## Cómo elegir una API de malla de servicios {#choosing-a-mesh-api}

| Necesidad | Usar | Módulo |
| --- | --- | --- |
| Suscribirse a planos de control Envoy xDS v3 (SotW o Delta ADS) para recursos LDS/CDS/RDS/EDS | `AdsClient`, `AdsConfig`, `Node`, `DiscoveryEvent`, `ParsedResource` | `core.mesh.xds` |
| Administrar recursos del servidor API de Kubernetes (`list`, `get`, `create`, `patch`, `delete`, `watch`) | `K8sClient`, `K8sConfig`, autenticación kubeconfig / *in-cluster* | `core.mesh.k8s` |
| Modelar y reconciliar CRDs de enrutamiento de Kubernetes Gateway API | `Gateway`, `GatewayClass`, `HTTPRoute`, `TLSRoute` | `core.mesh.k8s.{gateway, httproute, tlsroute}` |
| Pools de servidores *upstream* en proceso, comprobaciones de estado, balanceadores de carga, disyuntores y limitadores de tasa | [`core.net.proxy`](./proxy) | Conjunto de herramientas de resiliencia del plano de datos |
| Entramado directo de HTTP/2 / HPACK o codificación de cable protobuf por debajo de xDS | [`core.net.http2`](./http2) o [`core.protobuf`](./protobuf) | Módulos de cable de nivel inferior |

## `core.mesh.xds` — Envoy xDS v3 ADS {#core-mesh-xds-envoy-xds-v3-ads}

`mount core.mesh.xds.*;` reexporta `XdsError`, `TypeUrl`, `ResourceName`, `Node`
(`XdsNode`), `AdsAuth`, `AdsConfig`, `Listener` (`XdsListener`), `Cluster`,
`RouteConfiguration`, `ClusterLoadAssignment`, `XdsResource`,
`ParsedResource`, `AdsClient`, `Subscription` (`XdsSubscription`),
`DiscoveryResponse`, `DiscoveryDelta` y `DiscoveryEvent`.

### Constructor puro de nodo y configuración xDS (ejecutable sin un plano de control) {#pure-xds-config}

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

### Inicio rápido: conectar, suscribirse y bucle de descubrimiento {#quick-start-connect-subscribe-and-discovery-loop}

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

### Referencia de API de `core.mesh.xds.types` {#core-mesh-xds-types-api-reference}

| Tipo | Constantes / Variantes / Métodos |
| --- | --- |
| `TypeUrl` | `LISTENER` (`type.googleapis.com/envoy.config.listener.v3.Listener`), `CLUSTER` (`...cluster.v3.Cluster`), `ROUTE_CONFIGURATION` (`...route.v3.RouteConfiguration`), `CLUSTER_LOAD_ASSIGNMENT` (`...endpoint.v3.ClusterLoadAssignment`), `SECRET` (`...tls.v3.Secret`), `SCOPED_ROUTE_CONFIGURATION` (`...route.v3.ScopedRouteConfiguration`), `VIRTUAL_HOST` (`...route.v3.VirtualHost`), `RUNTIME` (`...runtime.v3.Runtime`); `new(url: Text)`, `value(&self) -> &Text` |
| `ResourceName` | `new(name: Text)`, `value(&self) -> &Text`, `xdstp(authority: &Text, type_: &Text, path: &Text) -> ResourceName` (formatea `xdstp://<authority>/<type>/<path>`) |
| `XdsNode` (`Node`) | Campos públicos `id`, `cluster`, `locality_region`, `locality_zone`, `locality_subzone`, `user_agent_name` (`"verum-xds"`), `user_agent_version` (`"0.1"`), `metadata_json` (`"{}"`); constructores `new(id, cluster)`, `with_locality(region, zone, subzone)`, `with_user_agent(name, version)`, `with_metadata_json(json)` |
| `AdsAuth` | `None` (texto plano salvo esquema `https://` o `grpcs://`), `MutualTls { cert_chain_pem, private_key_pem, ca_bundle_pem }` (impone TLS con identidad de cliente y ALPN `h2`), `Bearer(Text)` (envía `authorization: Bearer ...` nunca indexado mediante HPACK) |
| `AdsConfig` | Campos públicos `address`, `node`, `auth` (`AdsAuth.None`), `use_delta` (`true`), `initial_reconnect_backoff` (`500 ms`), `max_reconnect_backoff` (`30 s`), `keepalive_interval` (`15 s`), `initial_request_timeout` (`30 s`); constructores `new(address, node)`, `with_auth`, `with_use_delta`, `with_keepalive` |

### Referencia de API de `core.mesh.xds.error` {#core-mesh-xds-error-api-reference}

`XdsError` implementa `Display`, `Debug`, `PartialEq` y `Eq`:

| Variante de `XdsError` | Significado |
| --- | --- |
| `ConnectionLost(Text)` | Pérdida de transporte TCP/TLS/HTTP/2, `GOAWAY` o reinicio de flujo |
| `AuthFailed(Text)` | Fallo de autenticación o TLS/mTLS (`Display` omite intencionadamente la cadena de detalle para evitar filtrar detalles de oráculo mTLS/SPIFFE; `Debug` la conserva) |
| `InvalidResource { type_url, reason }` | Fallo de decodificación Protobuf, `type_url` discordante o manejador de suscripción desconocido |
| `Nack { message, detail }` | Confirmación negativa desde el plano de control |
| `OverLimit { limit }` | La respuesta superó el límite de cantidad de recursos (`65536`) o de tamaño de mensaje gRPC (`32 MiB`) |
| `UnsupportedType(Text)` | URL de tipo de recurso no manejada |
| `Cancelled` | Flujo cancelado por el llamador |
| `Closed` | Flujo cerrado limpiamente por el par |

### Referencia de API de `core.mesh.xds.resources` {#core-mesh-xds-resources-api-reference}

Los bytes protobuf crudos se conservan siempre en `XdsResource.raw_bytes` para
el paso directo de extensiones opacas.

| Tipo | Campos / Variantes |
| --- | --- |
| `XdsResource` | `type_url: Text`, `name: Text`, `version: Text`, `raw_bytes: List<Byte>`, `parsed: ParsedResource` |
| `ParsedResource` | `L(XdsListener)`, `C(Cluster)`, `R(RouteConfiguration)`, `E(ClusterLoadAssignment)`, `Opaque` |
| `XdsListener` (`Listener`) | `name`, `address`, `port: UInt16`, `filter_chains: List<FilterChain>`, `use_original_dst: Bool`, `transparent: Bool` (`FilterChain` transporta `name`, `server_names`, `transport_protocol`, `filters: List<NetworkFilter>`, `tls_context: Maybe<DownstreamTlsContext>`) |
| `Cluster` | `name`, `type_: ClusterDiscoveryType` (`Static`, `StrictDns`, `LogicalDns`, `Eds`, `OriginalDst`), `lb_policy: LbPolicy` (`RoundRobin`, `LeastRequest`, `Random`, `Maglev`, `RingHash`, `ClusterProvided`), `connect_timeout: Duration`, `tls_context: Maybe<UpstreamTlsContext>`, `http2_options: Maybe<Http2Options>` |
| `RouteConfiguration` | `name`, `virtual_hosts: List<VirtualHost>` (`VirtualHost` contiene `name`, `domains`, `routes: List<Route>`, `require_tls`; `Route` contiene `match_: RouteMatch` [`Prefix`, `Path`, `RegexMatch`, `Connect`], `action: RouteAction` [`ForwardCluster(Text)`, `WeightedClusters(List<WeightedCluster>)`, `Redirect(Text)`, `DirectResponse { code, body }`], `metadata_json`) |
| `ClusterLoadAssignment` | `cluster_name`, `endpoints: List<LocalityLbEndpoints>` (`region`, `zone`, `sub_zone`, `priority`, `lb_weight`, `endpoints: List<LbEndpoint>` con `address`, `port`, `weight`, `health_status: HealthStatus` [`Unknown`, `Healthy`, `Unhealthy`, `Draining`, `Degraded`]) |

### Referencia de API de `core.mesh.xds.client` {#core-mesh-xds-client-api-reference}

| Tipo / Método | Firma | Comportamiento |
| --- | --- | --- |
| `AdsClient.connect` | `async fn(config: AdsConfig) -> Result<AdsClient, XdsError>` | Marca TCP/TLS, realiza el prefacio HTTP/2 + negociación `SETTINGS` y abre el flujo ADS bidireccional |
| `AdsClient.subscribe` | `async fn(&self, type_url: TypeUrl, resource_names: &[ResourceName]) -> Result<XdsSubscription, XdsError>` | Se suscribe a `type_url` (porción vacía = comodín) |
| `AdsClient.update_watch` | `async fn(&self, subscription: &XdsSubscription, resource_names: &[ResourceName]) -> Result<(), XdsError>` | Reemplaza el conjunto vigilado (calcula altas/bajas delta en modo Delta) |
| `AdsClient.unsubscribe` | `async fn(&self, subscription: XdsSubscription) -> Result<(), XdsError>` | Cancela una vigilancia activa |
| `AdsClient.next_response` | `async fn(&self) -> Result<DiscoveryEvent, XdsError>` | Lee y decodifica el siguiente mensaje SotW o Delta |
| `AdsClient.ack` | `async fn(&self, type_url: TypeUrl, version: &Text, nonce: &Text) -> Result<(), XdsError>` | Confirma una respuesta de descubrimiento |
| `AdsClient.nack` | `async fn(&self, type_url: TypeUrl, version: &Text, nonce: &Text, reason: &Text) -> Result<(), XdsError>` | Rechaza una respuesta de descubrimiento con un detalle de error |
| `AdsClient.close` | `async fn(&self) -> Result<(), XdsError>` | Semicierra el flujo y envía `GOAWAY` de HTTP/2 |
| `DiscoveryEvent` | `Sotw(DiscoveryResponse)`, `Delta(DiscoveryDelta)`, `Reconnected { at: Instant }`, `Disconnected(Text)` | Tipo unificado de flujo de eventos |

## `core.mesh.k8s` — REST de Kubernetes y CRDs de Gateway API {#core-mesh-k8s-kubernetes-rest-gateway-api-crds}

`mount core.mesh.k8s.*;` reexporta `KubeConfig`, `ClusterEndpoint`, `AuthInfo`,
`KubeConfigError`, `KubeClient`, `KubeError`, `K8sJsonResource`, `ListOptions`,
`WatchEvent`, `Patch`, `Gateway`, `GatewayClass`, `Listener` (`K8sListener`),
`ListenerAddress`, `ListenerTls`, `HTTPRoute`, `HttpRouteRule`,
`HttpRouteMatch`, `HttpBackendRef`, `TLSRoute` y `TlsRouteRule`.
(`WatchStream<T>` reside en `core.mesh.k8s.client`; `HttpRouteFilter` y los tipos
de ruta complementarios residen en `core.mesh.k8s.httproute`.)

### Arranque del cliente, vigilancia y aplicación del lado del servidor {#client-bootstrap-watch-and-server-side-apply}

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

    // Parche de aplicación en el lado del servidor (server-side apply):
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

### Configuración y autenticación (`core.mesh.k8s.config`) {#configuration-and-authentication-core-mesh-k8s-config}

| Tipo | API / Variantes | Notas |
| --- | --- | --- |
| `KubeConfig` | `async load_default() -> Result<KubeConfig, KubeConfigError>` (`$KUBECONFIG` → `~/.kube/config` → cuenta de servicio *in-cluster*), `async load_context(&path, &context)`, `from_endpoint(cluster, auth)`, `with_namespace(ns)`, `cluster()`, `auth()`, `namespace()` | Analiza kubeconfigs YAML y JSON en Verum puro |
| `ClusterEndpoint` | `server: Text`, `ca_bundle_pem: Maybe<Text>`, `insecure_skip_verify: Bool` | Endpoint del servidor API destino y confianza TLS |
| `AuthInfo` | `Token(Text)`, `ClientCertificate { cert_pem, key_pem }`, `ExecPlugin { command, args, env_json }`, `InCluster` | `KubeClient.connect` no ejecuta binarios `ExecPlugin` directamente — devuelve `KubeError.Unauthorized` para que el llamador realice el intercambio de tokens externo |
| `KubeConfigError` | `NotFound(Text)`, `InvalidYaml(Text)`, `ContextNotFound(Text)`, `NoAuth(Text)`, `IoFailure(Text)` (`Display`, `Debug`, `PartialEq`, `Eq`) | Errores de carga de configuración |

### CRUD del cliente, vigilancia y errores (`core.mesh.k8s.client`) {#client-crud-watch-and-errors-core-mesh-k8s-client}

| Tipo / Protocolo | API / Variantes |
| --- | --- |
| `KubeError` | `NotFound(Text)`, `Unauthorized(Text)`, `Forbidden(Text)`, `Conflict(Text)`, `ServerError { status, message }`, `InvalidResource(Text)`, `RequestTimeout`, `RateLimited { retry_after: Duration }`, `BadApiResponse(Text)`, `Cancelled` (`Display`, `Debug`, `PartialEq`, `Eq`) |
| `K8sJsonResource` | Protocolo con `fn from_kube_json(value: JsonValue) -> Result<Self, KubeError>` y `fn to_kube_json(&self) -> JsonValue`. Implementaciones integradas: `JsonValue`, `Text`, `GatewayClass`, `Gateway`, `HTTPRoute`, `TLSRoute`. |
| `ListOptions` | `new()`, `with_labels(selector)`, `with_fields(selector)`, `with_resource_version(v)`, `with_limit(n: UInt32)`, `with_continue(token)`, `with_timeout(Duration)` |
| `Patch` | `StrategicMerge(Text)` (`application/strategic-merge-patch+json`), `JsonMerge(Text)` (`application/merge-patch+json`), `JsonPatch(Text)` (`application/json-patch+json`), `Apply { field_manager, body }` (`application/apply-patch+yaml` con `force=true`) |
| `WatchEvent<T>` | `Added(T)`, `Modified(T)`, `Deleted(T)`, `Bookmark { resource_version }`, `Expired(Text)` (HTTP 410), `StreamError(KubeError)` |
| `WatchStream<T>` | NDJSON en flujo sobre HTTP/1.1 (sin procesar o por fragmentos, límite de 8 MiB por línea) que implementa `AsyncIterator<Item = WatchEvent<T>>` (use `.next().await`) y `Stream<Item = WatchEvent<T>>` no bloqueante |
| `KubeClient` | `async connect(config)`, `namespace(&self) -> &Maybe<Text>`, `async list<T: K8sJsonResource>(api_version, resource, namespace, options)`, `async get<T: K8sJsonResource>(api_version, resource, namespace, name)`, `async create<T: K8sJsonResource>(api_version, resource, namespace, body)`, `async patch<T: K8sJsonResource>(api_version, resource, namespace, name, patch)`, `async delete(api_version, resource, namespace, name)`, `watch<T: K8sJsonResource>(api_version, resource, namespace, options, token) -> WatchStream<T>`, `async close(&self)` |

### Esquemas CRD de Gateway API (`gateway`, `httproute`, `tlsroute`) {#gateway-api-v1-crd-schemas-gateway-httproute-tlsroute}

`GatewayClass`, `Gateway` y `HTTPRoute` apuntan a Gateway API `v1`; `TLSRoute` apunta al esquema experimental `gateway.networking.k8s.io/v1alpha2`.

| Submódulo | Tipos y variantes |
| --- | --- |
| `core.mesh.k8s.gateway` | `GatewayClass` (`name`, `controller_name`, `parameters_ref: Maybe<ParametersRef>`), `Gateway` (`name`, `namespace`, `gateway_class_name`, `listeners: List<K8sListener>`, `addresses: List<ListenerAddress>`), `K8sListener` (`Listener`: `name`, `port`, `protocol: ListenerProtocol` [`Http`, `Https`, `Tcp`, `Tls`, `Udp`, `Grpc`], `hostname`, `tls: Maybe<ListenerTls>`, `allowed_routes: AllowedRoutes`), `ListenerTls` (`mode: TlsMode` [`Terminate`, `Passthrough`], `certificate_refs: List<SecretObjectReference>`), `AddressType` (`IPAddress`, `Hostname`, `NamedAddress`), `FromNamespaces` (`All`, `Selector(Text)`, `Same`), `RouteGroupKind` |
| `core.mesh.k8s.httproute` | `HTTPRoute` (`name`, `namespace`, `parent_refs: List<ParentReference>`, `hostnames`, `rules: List<HttpRouteRule>`), `HttpRouteRule` (`name`, `matches: List<HttpRouteMatch>`, `filters: List<HttpRouteFilter>`, `backend_refs: List<HttpBackendRef>`, `timeouts: Maybe<HttpTimeouts>`, `session_persistence: Maybe<SessionPersistence>`), `PathMatchType` (`Exact`, `PathPrefix`, `RegularExpression`), `HeaderMatchType` (`HExact`, `HRegularExpression`), `HttpPathModifier` (`ReplaceFullPath(Text)`, `ReplacePrefixMatch(Text)`), `SessionType` (`Cookie`, `HeaderStrategy`) |
| `core.mesh.k8s.tlsroute` | `TLSRoute` (`name`, `namespace`, `parent_refs: List<ParentReference>`, `hostnames`, `rules: List<TlsRouteRule>`), `TlsRouteRule` (`name`, `backend_refs: List<TlsBackendRef>`), `TlsBackendRef` (`group`, `kind`, `name`, `namespace`, `port`, `weight`) |

#### Las seis variantes de `HttpRouteFilter` (`core.mesh.k8s.httproute`) {#all-six-httproutefilter-variants-core-mesh-k8s-httproute}

| Variante | Campos públicos |
| --- | --- |
| `RequestHeaderModifier` | `set: List<(Text, Text)>`, `add: List<(Text, Text)>`, `remove: List<Text>` |
| `ResponseHeaderModifier` | `set: List<(Text, Text)>`, `add: List<(Text, Text)>`, `remove: List<Text>` |
| `RequestRedirect` | `scheme: Maybe<Text>`, `hostname: Maybe<Text>`, `path: Maybe<HttpPathModifier>`, `port: Maybe<UInt16>`, `status_code: Maybe<UInt16>` |
| `RequestMirror` | `backend: HttpBackendRef`, `percent: Maybe<UInt32>` |
| `URLRewrite` | `hostname: Maybe<Text>`, `path: Maybe<HttpPathModifier>` |
| `ExtensionRef` | `group: Text`, `kind: Text`, `name: Text` |

## Estado {#status}

| Submódulo | Estado | Suite de conformidad |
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

## Véase también {#see-also}

- [`core.net`](/es/docs/stdlib/net) — transportes cliente TCP, TLS 1.3 y HTTP/1.1 utilizados por `core.mesh`.
- [`core.net.http2`](/es/docs/stdlib/http2) — entramado HTTP/2 y códec HPACK que respaldan `AdsClient`.
- [`core.protobuf`](/es/docs/stdlib/protobuf) — códec de cable protobuf en Verum puro usado por la codificación/decodificación xDS v3.
- [`core.security`](/es/docs/stdlib/security) — primitivas SPIFFE/X.509 y TLS para identidades mTLS de malla.
- [`core.async`](/es/docs/stdlib/async) — `AsyncIterator`, `Stream` y `CancellationToken` que impulsan `WatchStream<T>`.
