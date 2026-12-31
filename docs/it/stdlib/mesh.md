---
sidebar_position: 40
title: mesh
description: "Integrazione con service mesh in puro Verum — Envoy xDS v3 Aggregated Discovery Service (SotW e Delta) su HTTP/2 + protobuf e client REST Kubernetes + Gateway API CRD su HTTP/1.1 + TLS + JSON."
status: partial
status_detail: "I test di conformità dell'interprete passano su tutti i 9 sottomoduli in core-tests/mesh (xds.error, xds.types, xds.resources, xds.client, k8s.config, k8s.gateway, k8s.httproute, k8s.client e k8s.tlsroute) per tipi di dati puri, builder, ADT di errore e modelli di patch/configurazione; lo streaming gRPC/HTTP dal vivo verso il control plane e la parità AOT nativa sono tracciati separatamente."
locale: "it"
canonicalId: "stdlib/mesh"
canonicalSha256: "d82cb55e84de44ee"
slug: "/it/docs/stdlib/mesh"
---

# `core.mesh` — integrazione con service mesh {#core-mesh-service-mesh-integration}

**Livello:** Anello 5 (`domain` per i tipi di dati puri) e Anello 5.5 (`integration-client` per `core.mesh.xds.client` e `core.mesh.k8s`) · **Mount:** `mount core.mesh.xds.*;` oppure `mount core.mesh.k8s.*;`

`core.mesh` fornisce primitive proxyless per service mesh in puro Verum
costruite direttamente su `core.net`, `core.protobuf` e `core.encoding.json`
con zero shim client in C/C++:

- **`core.mesh.xds`** — client Envoy xDS v3 Aggregated Discovery Service (ADS)
  che supporta entrambe le modalità State-of-the-World (`StreamAggregatedResources`)
  e Delta (`DeltaAggregatedResources`) su gRPC/HTTP/2 bidirezionale, con viste
  tipizzate per risorse LDS, CDS, RDS ed EDS.
- **`core.mesh.k8s`** — client REST Kubernetes API-server generico sulle
  risorse (`list`, `get`, `create`, `patch`, `delete`, `watch`) con
  autenticazione kubeconfig e in-cluster più schemi tipizzati Gateway API
  (`Gateway`, `GatewayClass`, `HTTPRoute` su v1 e `TLSRoute` sperimentale su `v1alpha2`).

## Scegliere un'API di service mesh {#choosing-a-mesh-api}

| Esigenza | Usa | Modulo |
| --- | --- | --- |
| Sottoscriversi a control plane Envoy xDS v3 (SotW o Delta ADS) per LDS/CDS/RDS/EDS | `AdsClient`, `AdsConfig`, `Node`, `DiscoveryEvent`, `ParsedResource` | `core.mesh.xds` |
| Gestire risorse del Kubernetes API-server (`list`, `get`, `create`, `patch`, `delete`, `watch`) | `K8sClient`, `K8sConfig`, autenticazione kubeconfig / in-cluster | `core.mesh.k8s` |
| Modellare e riconciliare CRD di routing della Kubernetes Gateway API | `Gateway`, `GatewayClass`, `HTTPRoute`, `TLSRoute` | `core.mesh.k8s.{gateway, httproute, tlsroute}` |
| Pool upstream in-process, controlli di integrità, load balancer, circuit breaker e rate limiter | [`core.net.proxy`](./proxy) | Toolkit di resilienza del data plane |
| Framing HTTP/2/HPACK diretto o codifica wire protobuf sotto xDS | [`core.net.http2`](./http2) o [`core.protobuf`](./protobuf) | Moduli wire di livello inferiore |

## `core.mesh.xds` — Envoy xDS v3 ADS {#core-mesh-xds-envoy-xds-v3-ads}

`mount core.mesh.xds.*;` riesporta `XdsError`, `TypeUrl`, `ResourceName`,
`Node` (`XdsNode`), `AdsAuth`, `AdsConfig`, `Listener` (`XdsListener`),
`Cluster`, `RouteConfiguration`, `ClusterLoadAssignment`, `XdsResource`,
`ParsedResource`, `AdsClient`, `Subscription` (`XdsSubscription`),
`DiscoveryResponse`, `DiscoveryDelta` e `DiscoveryEvent`.

### Builder puro di nodo e configurazione xDS (eseguibile senza control plane) {#pure-xds-config}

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

### Avvio rapido: connessione, sottoscrizione e ciclo di discovery {#quick-start-connect-subscribe-and-discovery-loop}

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

### Riferimento API `core.mesh.xds.types` {#core-mesh-xds-types-api-reference}

| Tipo | Costanti / Varianti / Metodi |
| --- | --- |
| `TypeUrl` | `LISTENER` (`type.googleapis.com/envoy.config.listener.v3.Listener`), `CLUSTER` (`...cluster.v3.Cluster`), `ROUTE_CONFIGURATION` (`...route.v3.RouteConfiguration`), `CLUSTER_LOAD_ASSIGNMENT` (`...endpoint.v3.ClusterLoadAssignment`), `SECRET` (`...tls.v3.Secret`), `SCOPED_ROUTE_CONFIGURATION` (`...route.v3.ScopedRouteConfiguration`), `VIRTUAL_HOST` (`...route.v3.VirtualHost`), `RUNTIME` (`...runtime.v3.Runtime`); `new(url: Text)`, `value(&self) -> &Text` |
| `ResourceName` | `new(name: Text)`, `value(&self) -> &Text`, `xdstp(authority: &Text, type_: &Text, path: &Text) -> ResourceName` (formatta `xdstp://<authority>/<type>/<path>`) |
| `XdsNode` (`Node`) | Campi pubblici `id`, `cluster`, `locality_region`, `locality_zone`, `locality_subzone`, `user_agent_name` (`"verum-xds"`), `user_agent_version` (`"0.1"`), `metadata_json` (`"{}"`); builder `new(id, cluster)`, `with_locality(region, zone, subzone)`, `with_user_agent(name, version)`, `with_metadata_json(json)` |
| `AdsAuth` | `None` (in chiaro salvo schema `https://` o `grpcs://`), `MutualTls { cert_chain_pem, private_key_pem, ca_bundle_pem }` (impone TLS con identità client e ALPN `h2`), `Bearer(Text)` (invia `authorization: Bearer ...` mai indicizzato tramite HPACK) |
| `AdsConfig` | Campi pubblici `address`, `node`, `auth` (`AdsAuth.None`), `use_delta` (`true`), `initial_reconnect_backoff` (`500 ms`), `max_reconnect_backoff` (`30 s`), `keepalive_interval` (`15 s`), `initial_request_timeout` (`30 s`); builder `new(address, node)`, `with_auth`, `with_use_delta`, `with_keepalive` |

### Riferimento API `core.mesh.xds.error` {#core-mesh-xds-error-api-reference}

`XdsError` implementa `Display`, `Debug`, `PartialEq` ed `Eq`:

| Variante `XdsError` | Significato |
| --- | --- |
| `ConnectionLost(Text)` | Perdita di trasporto TCP/TLS/HTTP/2, GOAWAY o reset dello stream |
| `AuthFailed(Text)` | Errore di autenticazione o TLS/mTLS (`Display` omette intenzionalmente la stringa di dettaglio per evitare di esporre dettagli oracolo mTLS/SPIFFE; `Debug` la conserva) |
| `InvalidResource { type_url, reason }` | Fallimento di decodifica Protobuf, `type_url` non corrispondente o handle di sottoscrizione sconosciuto |
| `Nack { message, detail }` | Riscontro negativo dal control plane |
| `OverLimit { limit }` | La risposta ha superato il limite del conteggio risorse (`65536`) o della dimensione del messaggio gRPC (`32 MiB`) |
| `UnsupportedType(Text)` | URL del tipo di risorsa non gestito |
| `Cancelled` | Stream cancellato dal chiamante |
| `Closed` | Stream chiuso in modo pulito dal peer |

### Riferimento API `core.mesh.xds.resources` {#core-mesh-xds-resources-api-reference}

I byte protobuf raw sono sempre preservati in `XdsResource.raw_bytes` per il
passthrough opaco delle estensioni.

| Tipo | Campi / Varianti |
| --- | --- |
| `XdsResource` | `type_url: Text`, `name: Text`, `version: Text`, `raw_bytes: List<Byte>`, `parsed: ParsedResource` |
| `ParsedResource` | `L(XdsListener)`, `C(Cluster)`, `R(RouteConfiguration)`, `E(ClusterLoadAssignment)`, `Opaque` |
| `XdsListener` (`Listener`) | `name`, `address`, `port: UInt16`, `filter_chains: List<FilterChain>`, `use_original_dst: Bool`, `transparent: Bool` (`FilterChain` contiene `name`, `server_names`, `transport_protocol`, `filters: List<NetworkFilter>`, `tls_context: Maybe<DownstreamTlsContext>`) |
| `Cluster` | `name`, `type_: ClusterDiscoveryType` (`Static`, `StrictDns`, `LogicalDns`, `Eds`, `OriginalDst`), `lb_policy: LbPolicy` (`RoundRobin`, `LeastRequest`, `Random`, `Maglev`, `RingHash`, `ClusterProvided`), `connect_timeout: Duration`, `tls_context: Maybe<UpstreamTlsContext>`, `http2_options: Maybe<Http2Options>` |
| `RouteConfiguration` | `name`, `virtual_hosts: List<VirtualHost>` (`VirtualHost` contiene `name`, `domains`, `routes: List<Route>`, `require_tls`; `Route` contiene `match_: RouteMatch` [`Prefix`, `Path`, `RegexMatch`, `Connect`], `action: RouteAction` [`ForwardCluster(Text)`, `WeightedClusters(List<WeightedCluster>)`, `Redirect(Text)`, `DirectResponse { code, body }`], `metadata_json`) |
| `ClusterLoadAssignment` | `cluster_name`, `endpoints: List<LocalityLbEndpoints>` (`region`, `zone`, `sub_zone`, `priority`, `lb_weight`, `endpoints: List<LbEndpoint>` con `address`, `port`, `weight`, `health_status: HealthStatus` [`Unknown`, `Healthy`, `Unhealthy`, `Draining`, `Degraded`]) |

### Riferimento API `core.mesh.xds.client` {#core-mesh-xds-client-api-reference}

| Tipo / Metodo | Firma | Comportamento |
| --- | --- | --- |
| `AdsClient.connect` | `async fn(config: AdsConfig) -> Result<AdsClient, XdsError>` | Stabilisce la connessione TCP/TLS, esegue l'handshake HTTP/2 preface + SETTINGS e apre lo stream ADS bidirezionale |
| `AdsClient.subscribe` | `async fn(&self, type_url: TypeUrl, resource_names: &[ResourceName]) -> Result<XdsSubscription, XdsError>` | Sottoscrive a `type_url` (slice vuota = wildcard) |
| `AdsClient.update_watch` | `async fn(&self, subscription: &XdsSubscription, resource_names: &[ResourceName]) -> Result<(), XdsError>` | Sostituisce l'insieme monitorato (calcola add/remove differenziali in modalità Delta) |
| `AdsClient.unsubscribe` | `async fn(&self, subscription: XdsSubscription) -> Result<(), XdsError>` | Annulla una sottoscrizione attiva |
| `AdsClient.next_response` | `async fn(&self) -> Result<DiscoveryEvent, XdsError>` | Legge e decodifica il prossimo messaggio SotW o Delta |
| `AdsClient.ack` | `async fn(&self, type_url: TypeUrl, version: &Text, nonce: &Text) -> Result<(), XdsError>` | Conferma una risposta di discovery |
| `AdsClient.nack` | `async fn(&self, type_url: TypeUrl, version: &Text, nonce: &Text, reason: &Text) -> Result<(), XdsError>` | Rifiuta una risposta di discovery con un dettaglio d'errore |
| `AdsClient.close` | `async fn(&self) -> Result<(), XdsError>` | Chiude a metà lo stream e invia `GOAWAY` HTTP/2 |
| `DiscoveryEvent` | `Sotw(DiscoveryResponse)`, `Delta(DiscoveryDelta)`, `Reconnected { at: Instant }`, `Disconnected(Text)` | Tipo unificato per lo stream degli eventi |

## `core.mesh.k8s` — REST Kubernetes + CRD Gateway API {#core-mesh-k8s-kubernetes-rest-gateway-api-crds}

`mount core.mesh.k8s.*;` riesporta `KubeConfig`, `ClusterEndpoint`,
`AuthInfo`, `KubeConfigError`, `KubeClient`, `KubeError`, `K8sJsonResource`,
`ListOptions`, `WatchEvent`, `Patch`, `Gateway`, `GatewayClass`, `Listener`
(`K8sListener`), `ListenerAddress`, `ListenerTls`, `HTTPRoute`,
`HttpRouteRule`, `HttpRouteMatch`, `HttpBackendRef`, `TLSRoute` e
`TlsRouteRule`. (`WatchStream<T>` risiede in `core.mesh.k8s.client`;
`HttpRouteFilter` e i tipi di route correlati risiedono in `core.mesh.k8s.httproute`.)

### Bootstrap del client, watch e server-side apply {#client-bootstrap-watch-and-server-side-apply}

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

    // Patch server-side apply:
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

### Configurazione e autenticazione (`core.mesh.k8s.config`) {#configuration-and-authentication-core-mesh-k8s-config}

| Tipo | API / Varianti | Note |
| --- | --- | --- |
| `KubeConfig` | `async load_default() -> Result<KubeConfig, KubeConfigError>` (`$KUBECONFIG` → `~/.kube/config` → service account in-cluster), `async load_context(&path, &context)`, `from_endpoint(cluster, auth)`, `with_namespace(ns)`, `cluster()`, `auth()`, `namespace()` | Esegue il parsing di kubeconfig YAML e JSON in puro Verum |
| `ClusterEndpoint` | `server: Text`, `ca_bundle_pem: Maybe<Text>`, `insecure_skip_verify: Bool` | Endpoint dell'API server target e trust TLS |
| `AuthInfo` | `Token(Text)`, `ClientCertificate { cert_pem, key_pem }`, `ExecPlugin { command, args, env_json }`, `InCluster` | `KubeClient.connect` non esegue direttamente binari `ExecPlugin` — restituisce `KubeError.Unauthorized` affinché i chiamanti eseguano lo scambio di token esternamente |
| `KubeConfigError` | `NotFound(Text)`, `InvalidYaml(Text)`, `ContextNotFound(Text)`, `NoAuth(Text)`, `IoFailure(Text)` (`Display`, `Debug`, `PartialEq`, `Eq`) | Errori di caricamento della configurazione |

### CRUD del client, watch ed errori (`core.mesh.k8s.client`) {#client-crud-watch-and-errors-core-mesh-k8s-client}

| Tipo / Protocollo | API / Varianti |
| --- | --- |
| `KubeError` | `NotFound(Text)`, `Unauthorized(Text)`, `Forbidden(Text)`, `Conflict(Text)`, `ServerError { status, message }`, `InvalidResource(Text)`, `RequestTimeout`, `RateLimited { retry_after: Duration }`, `BadApiResponse(Text)`, `Cancelled` (`Display`, `Debug`, `PartialEq`, `Eq`) |
| `K8sJsonResource` | Protocollo con `fn from_kube_json(value: JsonValue) -> Result<Self, KubeError>` e `fn to_kube_json(&self) -> JsonValue`. Impl integrate: `JsonValue`, `Text`, `GatewayClass`, `Gateway`, `HTTPRoute`, `TLSRoute`. |
| `ListOptions` | `new()`, `with_labels(selector)`, `with_fields(selector)`, `with_resource_version(v)`, `with_limit(n: UInt32)`, `with_continue(token)`, `with_timeout(Duration)` |
| `Patch` | `StrategicMerge(Text)` (`application/strategic-merge-patch+json`), `JsonMerge(Text)` (`application/merge-patch+json`), `JsonPatch(Text)` (`application/json-patch+json`), `Apply { field_manager, body }` (`application/apply-patch+yaml` con `force=true`) |
| `WatchEvent<T>` | `Added(T)`, `Modified(T)`, `Deleted(T)`, `Bookmark { resource_version }`, `Expired(Text)` (HTTP 410), `StreamError(KubeError)` |
| `WatchStream<T>` | Streaming NDJSON su HTTP/1.1 (raw o chunked, limite di riga 8 MiB) che implementa `AsyncIterator<Item = WatchEvent<T>>` (usa `.next().await`) e `Stream<Item = WatchEvent<T>>` non bloccante |
| `KubeClient` | `async connect(config)`, `namespace(&self) -> &Maybe<Text>`, `async list<T: K8sJsonResource>(api_version, resource, namespace, options)`, `async get<T: K8sJsonResource>(api_version, resource, namespace, name)`, `async create<T: K8sJsonResource>(api_version, resource, namespace, body)`, `async patch<T: K8sJsonResource>(api_version, resource, namespace, name, patch)`, `async delete(api_version, resource, namespace, name)`, `watch<T: K8sJsonResource>(api_version, resource, namespace, options, token) -> WatchStream<T>`, `async close(&self)` |

### Schemi CRD Gateway API (`gateway`, `httproute`, `tlsroute`) {#gateway-api-v1-crd-schemas-gateway-httproute-tlsroute}

`GatewayClass`, `Gateway` e `HTTPRoute` hanno come target Gateway API `v1`; `TLSRoute` ha come target lo schema sperimentale `gateway.networking.k8s.io/v1alpha2`.

| Sottomodulo | Tipi e varianti |
| --- | --- |
| `core.mesh.k8s.gateway` | `GatewayClass` (`name`, `controller_name`, `parameters_ref: Maybe<ParametersRef>`), `Gateway` (`name`, `namespace`, `gateway_class_name`, `listeners: List<K8sListener>`, `addresses: List<ListenerAddress>`), `K8sListener` (`Listener`: `name`, `port`, `protocol: ListenerProtocol` [`Http`, `Https`, `Tcp`, `Tls`, `Udp`, `Grpc`], `hostname`, `tls: Maybe<ListenerTls>`, `allowed_routes: AllowedRoutes`), `ListenerTls` (`mode: TlsMode` [`Terminate`, `Passthrough`], `certificate_refs: List<SecretObjectReference>`), `AddressType` (`IPAddress`, `Hostname`, `NamedAddress`), `FromNamespaces` (`All`, `Selector(Text)`, `Same`), `RouteGroupKind` |
| `core.mesh.k8s.httproute` | `HTTPRoute` (`name`, `namespace`, `parent_refs: List<ParentReference>`, `hostnames`, `rules: List<HttpRouteRule>`), `HttpRouteRule` (`name`, `matches: List<HttpRouteMatch>`, `filters: List<HttpRouteFilter>`, `backend_refs: List<HttpBackendRef>`, `timeouts: Maybe<HttpTimeouts>`, `session_persistence: Maybe<SessionPersistence>`), `PathMatchType` (`Exact`, `PathPrefix`, `RegularExpression`), `HeaderMatchType` (`HExact`, `HRegularExpression`), `HttpPathModifier` (`ReplaceFullPath(Text)`, `ReplacePrefixMatch(Text)`), `SessionType` (`Cookie`, `HeaderStrategy`) |
| `core.mesh.k8s.tlsroute` | `TLSRoute` (`name`, `namespace`, `parent_refs: List<ParentReference>`, `hostnames`, `rules: List<TlsRouteRule>`), `TlsRouteRule` (`name`, `backend_refs: List<TlsBackendRef>`), `TlsBackendRef` (`group`, `kind`, `name`, `namespace`, `port`, `weight`) |

#### Tutte e sei le varianti di `HttpRouteFilter` (`core.mesh.k8s.httproute`) {#all-six-httproutefilter-variants-core-mesh-k8s-httproute}

| Variante | Campi pubblici |
| --- | --- |
| `RequestHeaderModifier` | `set: List<(Text, Text)>`, `add: List<(Text, Text)>`, `remove: List<Text>` |
| `ResponseHeaderModifier` | `set: List<(Text, Text)>`, `add: List<(Text, Text)>`, `remove: List<Text>` |
| `RequestRedirect` | `scheme: Maybe<Text>`, `hostname: Maybe<Text>`, `path: Maybe<HttpPathModifier>`, `port: Maybe<UInt16>`, `status_code: Maybe<UInt16>` |
| `RequestMirror` | `backend: HttpBackendRef`, `percent: Maybe<UInt32>` |
| `URLRewrite` | `hostname: Maybe<Text>`, `path: Maybe<HttpPathModifier>` |
| `ExtensionRef` | `group: Text`, `kind: Text`, `name: Text` |

## Stato {#status}

| Sottomodulo | Stato | Suite di conformità |
| --- | --- | --- |
| `core.mesh.xds.error` | **parziale** | [core-tests/mesh/xds/error](https://github.com/verum-lang/verum/tree/main/core-tests/mesh/xds/error) |
| `core.mesh.xds.types` | **parziale** | [core-tests/mesh/xds/types](https://github.com/verum-lang/verum/tree/main/core-tests/mesh/xds/types) |
| `core.mesh.xds.resources` | **parziale** | [core-tests/mesh/xds/resources](https://github.com/verum-lang/verum/tree/main/core-tests/mesh/xds/resources) |
| `core.mesh.xds.client` | **parziale** | [core-tests/mesh/xds/client](https://github.com/verum-lang/verum/tree/main/core-tests/mesh/xds/client) |
| `core.mesh.k8s.config` | **parziale** | [core-tests/mesh/k8s/config](https://github.com/verum-lang/verum/tree/main/core-tests/mesh/k8s/config) |
| `core.mesh.k8s.gateway` | **parziale** | [core-tests/mesh/k8s/gateway](https://github.com/verum-lang/verum/tree/main/core-tests/mesh/k8s/gateway) |
| `core.mesh.k8s.httproute` | **parziale** | [core-tests/mesh/k8s/httproute](https://github.com/verum-lang/verum/tree/main/core-tests/mesh/k8s/httproute) |
| `core.mesh.k8s.client` | **parziale** | [core-tests/mesh/k8s/client](https://github.com/verum-lang/verum/tree/main/core-tests/mesh/k8s/client) |
| `core.mesh.k8s.tlsroute` | **parziale** | [core-tests/mesh/k8s/tlsroute](https://github.com/verum-lang/verum/tree/main/core-tests/mesh/k8s/tlsroute) |

## Vedi anche {#see-also}

- [`core.net`](./net.md) — trasporti client TCP, TLS 1.3 e HTTP/1.1 usati da `core.mesh`.
- [`core.net.http2`](./http2.md) — framing HTTP/2 e codec HPACK alla base di `AdsClient`.
- [`core.protobuf`](./protobuf.md) — codec wire protobuf in puro Verum usato dalla codifica/decodifica xDS v3.
- [`core.security`](./security.md) — primitive SPIFFE/X.509 e TLS per le identità mesh mTLS.
- [`core.async`](./async.md) — `AsyncIterator`, `Stream` e `CancellationToken` che guidano `WatchStream<T>`.
