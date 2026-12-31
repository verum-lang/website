---
sidebar_position: 40
title: mesh
description: "Integracja z siecią usług w czystym Verum — Envoy xDS v3 Aggregated Discovery Service (SotW i Delta) nad HTTP/2 + protobuf oraz klient Kubernetes REST + CRD Gateway API nad HTTP/1.1 + TLS + JSON."
status: partial
status_detail: "Testy zgodności w interpreterze przechodzą we wszystkich 9 podmodułach w core-tests/mesh (xds.error, xds.types, xds.resources, xds.client, k8s.config, k8s.gateway, k8s.httproute, k8s.client i k8s.tlsroute) dla czystych typów danych, budowniczych, typów ADT błędów oraz modeli łat/konfiguracji; strumieniowanie płaszczyzny sterowania gRPC/HTTP na żywo oraz parytet natywnego AOT są śledzone osobno."
locale: "pl"
canonicalId: "stdlib/mesh"
canonicalSha256: "d82cb55e84de44ee"
slug: "/pl/docs/stdlib/mesh"
---

# `core.mesh` — integracja z siecią usług {#core-mesh-service-mesh-integration}

**Warstwa:** Pierścień 5 (`domain` dla czystych typów danych) oraz Pierścień 5.5 (`integration-client` dla `core.mesh.xds.client` i `core.mesh.k8s`) · **Import:** `mount core.mesh.xds.*;` lub `mount core.mesh.k8s.*;`

`core.mesh` dostarcza napisane w czystym Verum bezproxylowe prymitywy sieci
usług (service mesh), zbudowane bezpośrednio nad `core.net`, `core.protobuf`
i `core.encoding.json` bez żadnych warstw pośrednich w C/C++:

- **`core.mesh.xds`** — klient Envoy xDS v3 Aggregated Discovery Service (ADS)
  obsługujący zarówno tryb State-of-the-World (`StreamAggregatedResources`), jak
  i Delta (`DeltaAggregatedResources`) przez dwukierunkowy strumień gRPC/HTTP/2,
  z typowanymi widokami dla zasobów LDS, CDS, RDS i EDS.
- **`core.mesh.k8s`** — generyczny względem zasobów klient REST serwera API
  Kubernetes (`list`, `get`, `create`, `patch`, `delete`, `watch`) z
  uwierzytelnianiem kubeconfig i wewnątrzklastrowym oraz typowanymi schematami
  Gateway API (`Gateway`, `GatewayClass`, `HTTPRoute` w wersji v1 oraz
  eksperymentalnym `TLSRoute` w wersji `v1alpha2`).

## Wybór API sieci usług {#choosing-a-mesh-api}

| Potrzeba | Użyj | Moduł |
| --- | --- | --- |
| Subskrypcja płaszczyzn sterowania Envoy xDS v3 (SotW lub Delta ADS) dla LDS/CDS/RDS/EDS | `AdsClient`, `AdsConfig`, `Node`, `DiscoveryEvent`, `ParsedResource` | `core.mesh.xds` |
| Zarządzanie zasobami serwera API Kubernetes (`list`, `get`, `create`, `patch`, `delete`, `watch`) | `K8sClient`, `K8sConfig`, uwierzytelnianie kubeconfig / wewnątrzklastrowe | `core.mesh.k8s` |
| Modelowanie i uzgadnianie zasobów CRD trasowania Kubernetes Gateway API | `Gateway`, `GatewayClass`, `HTTPRoute`, `TLSRoute` | `core.mesh.k8s.{gateway, httproute, tlsroute}` |
| Wewnątrzprocesowe pule upstream, testy kondycji, równoważenie obciążenia, wyłączniki i ograniczniki przepustowości | [`core.net.proxy`](./proxy) | Zestaw narzędzi odporności płaszczyzny danych |
| Bezpośrednie ramkowanie HTTP/2 / HPACK lub kodowanie przewodowe protobuf poniżej warstwy xDS | [`core.net.http2`](./http2) lub [`core.protobuf`](./protobuf) | Niższopoziomowe moduły przewodowe |

## `core.mesh.xds` — Envoy xDS v3 ADS {#core-mesh-xds-envoy-xds-v3-ads}

`mount core.mesh.xds.*;` reeksportuje `XdsError`, `TypeUrl`, `ResourceName`,
`Node` (`XdsNode`), `AdsAuth`, `AdsConfig`, `Listener` (`XdsListener`),
`Cluster`, `RouteConfiguration`, `ClusterLoadAssignment`, `XdsResource`,
`ParsedResource`, `AdsClient`, `Subscription` (`XdsSubscription`),
`DiscoveryResponse`, `DiscoveryDelta` oraz `DiscoveryEvent`.

### Czysty konstruktor węzła xDS i konfiguracji (uruchamialny bez płaszczyzny sterowania) {#pure-xds-config}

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

### Szybki start: połączenie, subskrypcja i pętla wykrywania {#quick-start-connect-subscribe-and-discovery-loop}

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

### Dokumentacja API `core.mesh.xds.types` {#core-mesh-xds-types-api-reference}

| Typ | Stałe / Warianty / Metody |
| --- | --- |
| `TypeUrl` | `LISTENER` (`type.googleapis.com/envoy.config.listener.v3.Listener`), `CLUSTER` (`...cluster.v3.Cluster`), `ROUTE_CONFIGURATION` (`...route.v3.RouteConfiguration`), `CLUSTER_LOAD_ASSIGNMENT` (`...endpoint.v3.ClusterLoadAssignment`), `SECRET` (`...tls.v3.Secret`), `SCOPED_ROUTE_CONFIGURATION` (`...route.v3.ScopedRouteConfiguration`), `VIRTUAL_HOST` (`...route.v3.VirtualHost`), `RUNTIME` (`...runtime.v3.Runtime`); `new(url: Text)`, `value(&self) -> &Text` |
| `ResourceName` | `new(name: Text)`, `value(&self) -> &Text`, `xdstp(authority: &Text, type_: &Text, path: &Text) -> ResourceName` (formatuje `xdstp://<authority>/<type>/<path>`) |
| `XdsNode` (`Node`) | Pola publiczne `id`, `cluster`, `locality_region`, `locality_zone`, `locality_subzone`, `user_agent_name` (`"verum-xds"`), `user_agent_version` (`"0.1"`), `metadata_json` (`"{}"`); konstruktory `new(id, cluster)`, `with_locality(region, zone, subzone)`, `with_user_agent(name, version)`, `with_metadata_json(json)` |
| `AdsAuth` | `None` (otwarty tekst, chyba że schemat `https://` lub `grpcs://`), `MutualTls { cert_chain_pem, private_key_pem, ca_bundle_pem }` (wymusza TLS z tożsamością klienta i ALPN `h2`), `Bearer(Text)` (wysyła `authorization: Bearer ...` bez indeksowania w HPACK) |
| `AdsConfig` | Pola publiczne `address`, `node`, `auth` (`AdsAuth.None`), `use_delta` (`true`), `initial_reconnect_backoff` (`500 ms`), `max_reconnect_backoff` (`30 s`), `keepalive_interval` (`15 s`), `initial_request_timeout` (`30 s`); konstruktory `new(address, node)`, `with_auth`, `with_use_delta`, `with_keepalive` |

### Dokumentacja API `core.mesh.xds.error` {#core-mesh-xds-error-api-reference}

`XdsError` implementuje `Display`, `Debug`, `PartialEq` oraz `Eq`:

| Wariant `XdsError` | Znaczenie |
| --- | --- |
| `ConnectionLost(Text)` | Utrata transportu TCP/TLS/HTTP/2, GOAWAY lub reset strumienia |
| `AuthFailed(Text)` | Błąd uwierzytelniania lub TLS/mTLS (`Display` celowo pomija napis ze szczegółami, aby nie ujawniać wyroczni mTLS/SPIFFE; `Debug` go zachowuje) |
| `InvalidResource { type_url, reason }` | Błąd dekodowania protobuf, niezgodny `type_url` lub nieznany uchwyt subskrypcji |
| `Nack { message, detail }` | Negatywne potwierdzenie z płaszczyzny sterowania |
| `OverLimit { limit }` | Odpowiedź przekroczyła limit liczby zasobów (`65536`) lub rozmiaru komunikatu gRPC (`32 MiB`) |
| `UnsupportedType(Text)` | Nieobsługiwany adres URL typu zasobu |
| `Cancelled` | Strumień anulowany przez wywołującego |
| `Closed` | Strumień zamknięty czysto przez drugą stronę |

### Dokumentacja API `core.mesh.xds.resources` {#core-mesh-xds-resources-api-reference}

Surowe bajty protobuf są zawsze zachowywane w `XdsResource.raw_bytes` na potrzeby
przezroczystego przekazywania rozszerzeń.

| Typ | Pola / Warianty |
| --- | --- |
| `XdsResource` | `type_url: Text`, `name: Text`, `version: Text`, `raw_bytes: List<Byte>`, `parsed: ParsedResource` |
| `ParsedResource` | `L(XdsListener)`, `C(Cluster)`, `R(RouteConfiguration)`, `E(ClusterLoadAssignment)`, `Opaque` |
| `XdsListener` (`Listener`) | `name`, `address`, `port: UInt16`, `filter_chains: List<FilterChain>`, `use_original_dst: Bool`, `transparent: Bool` (`FilterChain` przechowuje `name`, `server_names`, `transport_protocol`, `filters: List<NetworkFilter>`, `tls_context: Maybe<DownstreamTlsContext>`) |
| `Cluster` | `name`, `type_: ClusterDiscoveryType` (`Static`, `StrictDns`, `LogicalDns`, `Eds`, `OriginalDst`), `lb_policy: LbPolicy` (`RoundRobin`, `LeastRequest`, `Random`, `Maglev`, `RingHash`, `ClusterProvided`), `connect_timeout: Duration`, `tls_context: Maybe<UpstreamTlsContext>`, `http2_options: Maybe<Http2Options>` |
| `RouteConfiguration` | `name`, `virtual_hosts: List<VirtualHost>` (`VirtualHost` przechowuje `name`, `domains`, `routes: List<Route>`, `require_tls`; `Route` przechowuje `match_: RouteMatch` [`Prefix`, `Path`, `RegexMatch`, `Connect`], `action: RouteAction` [`ForwardCluster(Text)`, `WeightedClusters(List<WeightedCluster>)`, `Redirect(Text)`, `DirectResponse { code, body }`], `metadata_json`) |
| `ClusterLoadAssignment` | `cluster_name`, `endpoints: List<LocalityLbEndpoints>` (`region`, `zone`, `sub_zone`, `priority`, `lb_weight`, `endpoints: List<LbEndpoint>` z `address`, `port`, `weight`, `health_status: HealthStatus` [`Unknown`, `Healthy`, `Unhealthy`, `Draining`, `Degraded`]) |

### Dokumentacja API `core.mesh.xds.client` {#core-mesh-xds-client-api-reference}

| Typ / Metoda | Sygnatura | Zachowanie |
| --- | --- | --- |
| `AdsClient.connect` | `async fn(config: AdsConfig) -> Result<AdsClient, XdsError>` | Nawiązuje połączenie TCP/TLS, wykonuje preambułę HTTP/2 + uzgodnienie SETTINGS i otwiera dwukierunkowy strumień ADS |
| `AdsClient.subscribe` | `async fn(&self, type_url: TypeUrl, resource_names: &[ResourceName]) -> Result<XdsSubscription, XdsError>` | Subskrybuje `type_url` (pusty wycinek = symbol wieloznaczny) |
| `AdsClient.update_watch` | `async fn(&self, subscription: &XdsSubscription, resource_names: &[ResourceName]) -> Result<(), XdsError>` | Zastępuje zbiór obserwowanych (oblicza różnicę dodaj/usuń w trybie Delta) |
| `AdsClient.unsubscribe` | `async fn(&self, subscription: XdsSubscription) -> Result<(), XdsError>` | Anuluje aktywną obserwację |
| `AdsClient.next_response` | `async fn(&self) -> Result<DiscoveryEvent, XdsError>` | Odczytuje i dekoduje kolejny komunikat SotW lub Delta |
| `AdsClient.ack` | `async fn(&self, type_url: TypeUrl, version: &Text, nonce: &Text) -> Result<(), XdsError>` | Potwierdza odpowiedź wykrywania |
| `AdsClient.nack` | `async fn(&self, type_url: TypeUrl, version: &Text, nonce: &Text, reason: &Text) -> Result<(), XdsError>` | Odrzuca odpowiedź wykrywania ze szczegółem błędu |
| `AdsClient.close` | `async fn(&self) -> Result<(), XdsError>` | Półzamyka strumień i wysyła ramkę HTTP/2 `GOAWAY` |
| `DiscoveryEvent` | `Sotw(DiscoveryResponse)`, `Delta(DiscoveryDelta)`, `Reconnected { at: Instant }`, `Disconnected(Text)` | Zunifikowany typ strumienia zdarzeń |

## `core.mesh.k8s` — Kubernetes REST + CRD Gateway API {#core-mesh-k8s-kubernetes-rest-gateway-api-crds}

`mount core.mesh.k8s.*;` reeksportuje `KubeConfig`, `ClusterEndpoint`,
`AuthInfo`, `KubeConfigError`, `KubeClient`, `KubeError`, `K8sJsonResource`,
`ListOptions`, `WatchEvent`, `Patch`, `Gateway`, `GatewayClass`, `Listener`
(`K8sListener`), `ListenerAddress`, `ListenerTls`, `HTTPRoute`, `HttpRouteRule`,
`HttpRouteMatch`, `HttpBackendRef`, `TLSRoute` oraz `TlsRouteRule`.
(`WatchStream<T>` znajduje się w `core.mesh.k8s.client`; `HttpRouteFilter` i
powiązane typy tras znajdują się w `core.mesh.k8s.httproute`).

### Uruchamianie klienta, obserwacja i server-side apply {#client-bootstrap-watch-and-server-side-apply}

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

    // Łata server-side apply:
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

### Konfiguracja i uwierzytelnianie (`core.mesh.k8s.config`) {#configuration-and-authentication-core-mesh-k8s-config}

| Typ | API / Warianty | Uwagi |
| --- | --- | --- |
| `KubeConfig` | `async load_default() -> Result<KubeConfig, KubeConfigError>` (`$KUBECONFIG` → `~/.kube/config` → konto usługi w klastrze), `async load_context(&path, &context)`, `from_endpoint(cluster, auth)`, `with_namespace(ns)`, `cluster()`, `auth()`, `namespace()` | Parsuje pliki kubeconfig YAML i JSON w czystym Verum |
| `ClusterEndpoint` | `server: Text`, `ca_bundle_pem: Maybe<Text>`, `insecure_skip_verify: Bool` | Docelowy punkt końcowy serwera API i zaufanie TLS |
| `AuthInfo` | `Token(Text)`, `ClientCertificate { cert_pem, key_pem }`, `ExecPlugin { command, args, env_json }`, `InCluster` | `KubeClient.connect` nie uruchamia bezpośrednio plików binarnych `ExecPlugin` — zwraca `KubeError.Unauthorized`, aby wywołujący wykonali zewnętrzną wymianę tokena |
| `KubeConfigError` | `NotFound(Text)`, `InvalidYaml(Text)`, `ContextNotFound(Text)`, `NoAuth(Text)`, `IoFailure(Text)` (`Display`, `Debug`, `PartialEq`, `Eq`) | Błędy ładowania konfiguracji |

### Operacje CRUD klienta, obserwacja i błędy (`core.mesh.k8s.client`) {#client-crud-watch-and-errors-core-mesh-k8s-client}

| Typ / Protokół | API / Warianty |
| --- | --- |
| `KubeError` | `NotFound(Text)`, `Unauthorized(Text)`, `Forbidden(Text)`, `Conflict(Text)`, `ServerError { status, message }`, `InvalidResource(Text)`, `RequestTimeout`, `RateLimited { retry_after: Duration }`, `BadApiResponse(Text)`, `Cancelled` (`Display`, `Debug`, `PartialEq`, `Eq`) |
| `K8sJsonResource` | Protokół z `fn from_kube_json(value: JsonValue) -> Result<Self, KubeError>` i `fn to_kube_json(&self) -> JsonValue`. Wbudowane implementacje: `JsonValue`, `Text`, `GatewayClass`, `Gateway`, `HTTPRoute`, `TLSRoute`. |
| `ListOptions` | `new()`, `with_labels(selector)`, `with_fields(selector)`, `with_resource_version(v)`, `with_limit(n: UInt32)`, `with_continue(token)`, `with_timeout(Duration)` |
| `Patch` | `StrategicMerge(Text)` (`application/strategic-merge-patch+json`), `JsonMerge(Text)` (`application/merge-patch+json`), `JsonPatch(Text)` (`application/json-patch+json`), `Apply { field_manager, body }` (`application/apply-patch+yaml` z `force=true`) |
| `WatchEvent<T>` | `Added(T)`, `Modified(T)`, `Deleted(T)`, `Bookmark { resource_version }`, `Expired(Text)` (HTTP 410), `StreamError(KubeError)` |
| `WatchStream<T>` | Strumieniowanie NDJSON po HTTP/1.1 (surowe lub porcjowane, limit linii 8 MiB) implementujące `AsyncIterator<Item = WatchEvent<T>>` (użyj `.next().await`) oraz nieblokujące `Stream<Item = WatchEvent<T>>` |
| `KubeClient` | `async connect(config)`, `namespace(&self) -> &Maybe<Text>`, `async list<T: K8sJsonResource>(api_version, resource, namespace, options)`, `async get<T: K8sJsonResource>(api_version, resource, namespace, name)`, `async create<T: K8sJsonResource>(api_version, resource, namespace, body)`, `async patch<T: K8sJsonResource>(api_version, resource, namespace, name, patch)`, `async delete(api_version, resource, namespace, name)`, `watch<T: K8sJsonResource>(api_version, resource, namespace, options, token) -> WatchStream<T>`, `async close(&self)` |

### Schematy CRD Gateway API (`gateway`, `httproute`, `tlsroute`) {#gateway-api-v1-crd-schemas-gateway-httproute-tlsroute}

`GatewayClass`, `Gateway` oraz `HTTPRoute` odpowiadają wersji `v1` Gateway API; `TLSRoute` odpowiada eksperymentalnemu schematowi `gateway.networking.k8s.io/v1alpha2`.

| Podmoduł | Typy i warianty |
| --- | --- |
| `core.mesh.k8s.gateway` | `GatewayClass` (`name`, `controller_name`, `parameters_ref: Maybe<ParametersRef>`), `Gateway` (`name`, `namespace`, `gateway_class_name`, `listeners: List<K8sListener>`, `addresses: List<ListenerAddress>`), `K8sListener` (`Listener`: `name`, `port`, `protocol: ListenerProtocol` [`Http`, `Https`, `Tcp`, `Tls`, `Udp`, `Grpc`], `hostname`, `tls: Maybe<ListenerTls>`, `allowed_routes: AllowedRoutes`), `ListenerTls` (`mode: TlsMode` [`Terminate`, `Passthrough`], `certificate_refs: List<SecretObjectReference>`), `AddressType` (`IPAddress`, `Hostname`, `NamedAddress`), `FromNamespaces` (`All`, `Selector(Text)`, `Same`), `RouteGroupKind` |
| `core.mesh.k8s.httproute` | `HTTPRoute` (`name`, `namespace`, `parent_refs: List<ParentReference>`, `hostnames`, `rules: List<HttpRouteRule>`), `HttpRouteRule` (`name`, `matches: List<HttpRouteMatch>`, `filters: List<HttpRouteFilter>`, `backend_refs: List<HttpBackendRef>`, `timeouts: Maybe<HttpTimeouts>`, `session_persistence: Maybe<SessionPersistence>`), `PathMatchType` (`Exact`, `PathPrefix`, `RegularExpression`), `HeaderMatchType` (`HExact`, `HRegularExpression`), `HttpPathModifier` (`ReplaceFullPath(Text)`, `ReplacePrefixMatch(Text)`), `SessionType` (`Cookie`, `HeaderStrategy`) |
| `core.mesh.k8s.tlsroute` | `TLSRoute` (`name`, `namespace`, `parent_refs: List<ParentReference>`, `hostnames`, `rules: List<TlsRouteRule>`), `TlsRouteRule` (`name`, `backend_refs: List<TlsBackendRef>`), `TlsBackendRef` (`group`, `kind`, `name`, `namespace`, `port`, `weight`) |

#### Wszystkie sześć wariantów `HttpRouteFilter` (`core.mesh.k8s.httproute`) {#all-six-httproutefilter-variants-core-mesh-k8s-httproute}

| Wariant | Pola publiczne |
| --- | --- |
| `RequestHeaderModifier` | `set: List<(Text, Text)>`, `add: List<(Text, Text)>`, `remove: List<Text>` |
| `ResponseHeaderModifier` | `set: List<(Text, Text)>`, `add: List<(Text, Text)>`, `remove: List<Text>` |
| `RequestRedirect` | `scheme: Maybe<Text>`, `hostname: Maybe<Text>`, `path: Maybe<HttpPathModifier>`, `port: Maybe<UInt16>`, `status_code: Maybe<UInt16>` |
| `RequestMirror` | `backend: HttpBackendRef`, `percent: Maybe<UInt32>` |
| `URLRewrite` | `hostname: Maybe<Text>`, `path: Maybe<HttpPathModifier>` |
| `ExtensionRef` | `group: Text`, `kind: Text`, `name: Text` |

## Status {#status}

| Podmoduł | Status | Zestaw zgodności |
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

## Zobacz także {#see-also}

- [`core.net`](/pl/docs/stdlib/net) — transporty klienckie TCP, TLS 1.3 i HTTP/1.1 używane przez `core.mesh`.
- [`core.net.http2`](/pl/docs/stdlib/http2) — ramkowanie HTTP/2 i kodek HPACK napędzające `AdsClient`.
- [`core.protobuf`](/pl/docs/stdlib/protobuf) — kodek przewodowy protobuf w czystym Verum używany przy kodowaniu/dekodowaniu xDS v3.
- [`core.security`](/pl/docs/stdlib/security) — prymitywy SPIFFE/X.509 i TLS dla tożsamości mTLS w sieci usług.
- [`core.async`](/pl/docs/stdlib/async) — `AsyncIterator`, `Stream` oraz `CancellationToken` napędzające `WatchStream<T>`.
