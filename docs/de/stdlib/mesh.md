---
sidebar_position: 40
title: mesh
description: "Service-Mesh-Integration in reinem Verum — Envoy-xDS-v3-Aggregated-Discovery-Service (SotW und Delta) über HTTP/2 + Protobuf sowie Kubernetes-REST- und Gateway-API-CRD-Client über HTTP/1.1 + TLS + JSON."
status: partial
status_detail: "Interpreter-Konformitätstests bestehen über alle 9 Submodule in core-tests/mesh (xds.error, xds.types, xds.resources, xds.client, k8s.config, k8s.gateway, k8s.httproute, k8s.client und k8s.tlsroute) für reine Datentypen, Builder, Fehler-ADTs sowie Patch-/Konfigurationsmodelle; Live-gRPC-/HTTP-Control-Plane-Streaming und native AOT-Parität werden separat verfolgt."
locale: "de"
canonicalId: "stdlib/mesh"
canonicalSha256: "d82cb55e84de44ee"
slug: "/de/docs/stdlib/mesh"
---

# `core.mesh` — Service-Mesh-Integration {#core-mesh-service-mesh-integration}

**Schicht:** Ring 5 (`domain` für reine Datentypen) und Ring 5.5 (`integration-client` für `core.mesh.xds.client` und `core.mesh.k8s`) · **Mount:** `mount core.mesh.xds.*;` oder `mount core.mesh.k8s.*;`

`core.mesh` stellt proxylose Service-Mesh-Primitive in reinem Verum bereit, die
direkt auf `core.net`, `core.protobuf` und `core.encoding.json` aufbauen — ohne
C-/C++-Client-Shims:

- **`core.mesh.xds`** — Envoy-xDS-v3-Aggregated-Discovery-Service-(ADS-)Client
  mit Unterstützung sowohl für den State-of-the-World-Modus
  (`StreamAggregatedResources`) als auch für den Delta-Modus
  (`DeltaAggregatedResources`) über bidirektionales gRPC/HTTP/2, samt
  typisierter Ansichten für LDS-, CDS-, RDS- und EDS-Ressourcen.
- **`core.mesh.k8s`** — Ressourcengenerischer Kubernetes-API-Server-REST-Client
  (`list`, `get`, `create`, `patch`, `delete`, `watch`) mit Kubeconfig- und
  In-Cluster-Authentifizierung sowie typisierten Gateway-API-Schemas
  (`Gateway`, `GatewayClass`, `HTTPRoute` in v1 sowie experimentell `TLSRoute`
  in `v1alpha2`).

## Eine Mesh-API wählen {#choosing-a-mesh-api}

| Bedarf | Verwenden | Modul |
| --- | --- | --- |
| Envoy-xDS-v3-Control-Planes (SotW- oder Delta-ADS) für LDS/CDS/RDS/EDS abonnieren | `AdsClient`, `AdsConfig`, `Node`, `DiscoveryEvent`, `ParsedResource` | `core.mesh.xds` |
| Kubernetes-API-Server-Ressourcen verwalten (`list`, `get`, `create`, `patch`, `delete`, `watch`) | `K8sClient`, `K8sConfig`, Kubeconfig- / In-Cluster-Authentifizierung | `core.mesh.k8s` |
| Kubernetes-Gateway-API-Routing-CRDs modellieren und abgleichen | `Gateway`, `GatewayClass`, `HTTPRoute`, `TLSRoute` | `core.mesh.k8s.{gateway, httproute, tlsroute}` |
| In-Process-Upstream-Pools, Health-Checks, Load-Balancer, Circuit-Breaker und Rate-Limiter | [`core.net.proxy`](./proxy) | Resilienz-Toolkit für die Datenebene |
| Direktes HTTP/2-Framing/HPACK oder Protobuf-Wire-Kodierung unterhalb von xDS | [`core.net.http2`](./http2) oder [`core.protobuf`](./protobuf) | Tiefere Wire-Module |

## `core.mesh.xds` — Envoy xDS v3 ADS {#core-mesh-xds-envoy-xds-v3-ads}

`mount core.mesh.xds.*;` re-exportiert `XdsError`, `TypeUrl`, `ResourceName`,
`Node` (`XdsNode`), `AdsAuth`, `AdsConfig`, `Listener` (`XdsListener`),
`Cluster`, `RouteConfiguration`, `ClusterLoadAssignment`, `XdsResource`,
`ParsedResource`, `AdsClient`, `Subscription` (`XdsSubscription`),
`DiscoveryResponse`, `DiscoveryDelta` und `DiscoveryEvent`.

### Reiner xDS-Node- und Konfigurations-Builder (ohne Control Plane ausführbar) {#pure-xds-config}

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

### Schnellstart: verbinden, abonnieren und Discovery-Schleife {#quick-start-connect-subscribe-and-discovery-loop}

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

### API-Referenz zu `core.mesh.xds.types` {#core-mesh-xds-types-api-reference}

| Typ | Konstanten / Varianten / Methoden |
| --- | --- |
| `TypeUrl` | `LISTENER` (`type.googleapis.com/envoy.config.listener.v3.Listener`), `CLUSTER` (`...cluster.v3.Cluster`), `ROUTE_CONFIGURATION` (`...route.v3.RouteConfiguration`), `CLUSTER_LOAD_ASSIGNMENT` (`...endpoint.v3.ClusterLoadAssignment`), `SECRET` (`...tls.v3.Secret`), `SCOPED_ROUTE_CONFIGURATION` (`...route.v3.ScopedRouteConfiguration`), `VIRTUAL_HOST` (`...route.v3.VirtualHost`), `RUNTIME` (`...runtime.v3.Runtime`); `new(url: Text)`, `value(&self) -> &Text` |
| `ResourceName` | `new(name: Text)`, `value(&self) -> &Text`, `xdstp(authority: &Text, type_: &Text, path: &Text) -> ResourceName` (formatiert `xdstp://<authority>/<type>/<path>`) |
| `XdsNode` (`Node`) | Öffentliche Felder `id`, `cluster`, `locality_region`, `locality_zone`, `locality_subzone`, `user_agent_name` (`"verum-xds"`), `user_agent_version` (`"0.1"`), `metadata_json` (`"{}"`); Builder `new(id, cluster)`, `with_locality(region, zone, subzone)`, `with_user_agent(name, version)`, `with_metadata_json(json)` |
| `AdsAuth` | `None` (Klartext, sofern kein `https://`- oder `grpcs://`-Schema), `MutualTls { cert_chain_pem, private_key_pem, ca_bundle_pem }` (erzwingt TLS mit Client-Identität und ALPN `h2`), `Bearer(Text)` (sendet `authorization: Bearer ...` über HPACK als never-indexed) |
| `AdsConfig` | Öffentliche Felder `address`, `node`, `auth` (`AdsAuth.None`), `use_delta` (`true`), `initial_reconnect_backoff` (`500 ms`), `max_reconnect_backoff` (`30 s`), `keepalive_interval` (`15 s`), `initial_request_timeout` (`30 s`); Builder `new(address, node)`, `with_auth`, `with_use_delta`, `with_keepalive` |

### API-Referenz zu `core.mesh.xds.error` {#core-mesh-xds-error-api-reference}

`XdsError` implementiert `Display`, `Debug`, `PartialEq` und `Eq`:

| `XdsError`-Variante | Bedeutung |
| --- | --- |
| `ConnectionLost(Text)` | TCP-/TLS-/HTTP/2-Transportverlust, GOAWAY oder Stream-Reset |
| `AuthFailed(Text)` | Authentifizierungs- oder TLS-/mTLS-Fehler (`Display` lässt die Detailzeichenkette bewusst weg, um keine mTLS-/SPIFFE-Orakeldetails preiszugeben; `Debug` behält sie) |
| `InvalidResource { type_url, reason }` | Protobuf-Dekodierfehler, abweichende `type_url` oder unbekanntes Abonnement-Handle |
| `Nack { message, detail }` | Negative Quittung (NACK) von der Control Plane |
| `OverLimit { limit }` | Antwort überschritt das Limit für Ressourcenanzahl (`65536`) oder gRPC-Nachrichtengröße (`32 MiB`) |
| `UnsupportedType(Text)` | Nicht behandelte Ressourcen-Type-URL |
| `Cancelled` | Stream vom Aufrufer abgebrochen |
| `Closed` | Stream sauber durch die Gegenstelle geschlossen |

### API-Referenz zu `core.mesh.xds.resources` {#core-mesh-xds-resources-api-reference}

Rohe Protobuf-Bytes bleiben auf `XdsResource.raw_bytes` stets für opake
Erweiterungsdurchleitungen erhalten.

| Typ | Felder / Varianten |
| --- | --- |
| `XdsResource` | `type_url: Text`, `name: Text`, `version: Text`, `raw_bytes: List<Byte>`, `parsed: ParsedResource` |
| `ParsedResource` | `L(XdsListener)`, `C(Cluster)`, `R(RouteConfiguration)`, `E(ClusterLoadAssignment)`, `Opaque` |
| `XdsListener` (`Listener`) | `name`, `address`, `port: UInt16`, `filter_chains: List<FilterChain>`, `use_original_dst: Bool`, `transparent: Bool` (`FilterChain` trägt `name`, `server_names`, `transport_protocol`, `filters: List<NetworkFilter>`, `tls_context: Maybe<DownstreamTlsContext>`) |
| `Cluster` | `name`, `type_: ClusterDiscoveryType` (`Static`, `StrictDns`, `LogicalDns`, `Eds`, `OriginalDst`), `lb_policy: LbPolicy` (`RoundRobin`, `LeastRequest`, `Random`, `Maglev`, `RingHash`, `ClusterProvided`), `connect_timeout: Duration`, `tls_context: Maybe<UpstreamTlsContext>`, `http2_options: Maybe<Http2Options>` |
| `RouteConfiguration` | `name`, `virtual_hosts: List<VirtualHost>` (`VirtualHost` hält `name`, `domains`, `routes: List<Route>`, `require_tls`; `Route` hält `match_: RouteMatch` [`Prefix`, `Path`, `RegexMatch`, `Connect`], `action: RouteAction` [`ForwardCluster(Text)`, `WeightedClusters(List<WeightedCluster>)`, `Redirect(Text)`, `DirectResponse { code, body }`], `metadata_json`) |
| `ClusterLoadAssignment` | `cluster_name`, `endpoints: List<LocalityLbEndpoints>` (`region`, `zone`, `sub_zone`, `priority`, `lb_weight`, `endpoints: List<LbEndpoint>` mit `address`, `port`, `weight`, `health_status: HealthStatus` [`Unknown`, `Healthy`, `Unhealthy`, `Draining`, `Degraded`]) |

### API-Referenz zu `core.mesh.xds.client` {#core-mesh-xds-client-api-reference}

| Typ / Methode | Signatur | Verhalten |
| --- | --- | --- |
| `AdsClient.connect` | `async fn(config: AdsConfig) -> Result<AdsClient, XdsError>` | Stellt TCP/TLS her, führt HTTP/2-Preface + SETTINGS-Handshake aus und öffnet den bidirektionalen ADS-Stream |
| `AdsClient.subscribe` | `async fn(&self, type_url: TypeUrl, resource_names: &[ResourceName]) -> Result<XdsSubscription, XdsError>` | Abonniert `type_url` (leerer Slice = Wildcard) |
| `AdsClient.update_watch` | `async fn(&self, subscription: &XdsSubscription, resource_names: &[ResourceName]) -> Result<(), XdsError>` | Ersetzt die beobachtete Menge (berechnet Delta-Add/Remove im Delta-Modus) |
| `AdsClient.unsubscribe` | `async fn(&self, subscription: XdsSubscription) -> Result<(), XdsError>` | Beendet eine aktive Beobachtung |
| `AdsClient.next_response` | `async fn(&self) -> Result<DiscoveryEvent, XdsError>` | Liest und dekodiert die nächste SotW- oder Delta-Nachricht |
| `AdsClient.ack` | `async fn(&self, type_url: TypeUrl, version: &Text, nonce: &Text) -> Result<(), XdsError>` | Bestätigt eine Discovery-Antwort |
| `AdsClient.nack` | `async fn(&self, type_url: TypeUrl, version: &Text, nonce: &Text, reason: &Text) -> Result<(), XdsError>` | Lehnt eine Discovery-Antwort mit Fehlerdetail ab |
| `AdsClient.close` | `async fn(&self) -> Result<(), XdsError>` | Schließt den Stream halbseitig und sendet HTTP/2 `GOAWAY` |
| `DiscoveryEvent` | `Sotw(DiscoveryResponse)`, `Delta(DiscoveryDelta)`, `Reconnected { at: Instant }`, `Disconnected(Text)` | Einheitlicher Ereignis-Stream-Typ |

## `core.mesh.k8s` — Kubernetes REST + Gateway API CRDs {#core-mesh-k8s-kubernetes-rest-gateway-api-crds}

`mount core.mesh.k8s.*;` re-exportiert `KubeConfig`, `ClusterEndpoint`,
`AuthInfo`, `KubeConfigError`, `KubeClient`, `KubeError`, `K8sJsonResource`,
`ListOptions`, `WatchEvent`, `Patch`, `Gateway`, `GatewayClass`, `Listener`
(`K8sListener`), `ListenerAddress`, `ListenerTls`, `HTTPRoute`,
`HttpRouteRule`, `HttpRouteMatch`, `HttpBackendRef`, `TLSRoute` und
`TlsRouteRule`. (`WatchStream<T>` befindet sich in `core.mesh.k8s.client`;
`HttpRouteFilter` und begleitende Routentypen befinden sich in
`core.mesh.k8s.httproute`.)

### Client-Bootstrap, Watch und Server-Side Apply {#client-bootstrap-watch-and-server-side-apply}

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

    // Server-Side-Apply-Patch:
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

### Konfiguration und Authentifizierung (`core.mesh.k8s.config`) {#configuration-and-authentication-core-mesh-k8s-config}

| Typ | API / Varianten | Hinweise |
| --- | --- | --- |
| `KubeConfig` | `async load_default() -> Result<KubeConfig, KubeConfigError>` (`$KUBECONFIG` → `~/.kube/config` → In-Cluster-Service-Account), `async load_context(&path, &context)`, `from_endpoint(cluster, auth)`, `with_namespace(ns)`, `cluster()`, `auth()`, `namespace()` | Parst YAML- und JSON-Kubeconfigs in reinem Verum |
| `ClusterEndpoint` | `server: Text`, `ca_bundle_pem: Maybe<Text>`, `insecure_skip_verify: Bool` | Ziel-API-Server-Endpunkt und TLS-Vertrauensanker |
| `AuthInfo` | `Token(Text)`, `ClientCertificate { cert_pem, key_pem }`, `ExecPlugin { command, args, env_json }`, `InCluster` | `KubeClient.connect` führt keine `ExecPlugin`-Binärdateien direkt aus — es liefert `KubeError.Unauthorized`, damit Aufrufer den Token-Austausch extern vornehmen |
| `KubeConfigError` | `NotFound(Text)`, `InvalidYaml(Text)`, `ContextNotFound(Text)`, `NoAuth(Text)`, `IoFailure(Text)` (`Display`, `Debug`, `PartialEq`, `Eq`) | Fehler beim Laden der Konfiguration |

### Client-CRUD, Watch und Fehler (`core.mesh.k8s.client`) {#client-crud-watch-and-errors-core-mesh-k8s-client}

| Typ / Protokoll | API / Varianten |
| --- | --- |
| `KubeError` | `NotFound(Text)`, `Unauthorized(Text)`, `Forbidden(Text)`, `Conflict(Text)`, `ServerError { status, message }`, `InvalidResource(Text)`, `RequestTimeout`, `RateLimited { retry_after: Duration }`, `BadApiResponse(Text)`, `Cancelled` (`Display`, `Debug`, `PartialEq`, `Eq`) |
| `K8sJsonResource` | Protokoll mit `fn from_kube_json(value: JsonValue) -> Result<Self, KubeError>` und `fn to_kube_json(&self) -> JsonValue`. Eingebaute Implementierungen: `JsonValue`, `Text`, `GatewayClass`, `Gateway`, `HTTPRoute`, `TLSRoute`. |
| `ListOptions` | `new()`, `with_labels(selector)`, `with_fields(selector)`, `with_resource_version(v)`, `with_limit(n: UInt32)`, `with_continue(token)`, `with_timeout(Duration)` |
| `Patch` | `StrategicMerge(Text)` (`application/strategic-merge-patch+json`), `JsonMerge(Text)` (`application/merge-patch+json`), `JsonPatch(Text)` (`application/json-patch+json`), `Apply { field_manager, body }` (`application/apply-patch+yaml` mit `force=true`) |
| `WatchEvent<T>` | `Added(T)`, `Modified(T)`, `Deleted(T)`, `Bookmark { resource_version }`, `Expired(Text)` (HTTP 410), `StreamError(KubeError)` |
| `WatchStream<T>` | Streaming-NDJSON über HTTP/1.1 (roh oder chunked, 8-MiB-Zeilenlimit), implementiert `AsyncIterator<Item = WatchEvent<T>>` (`.next().await` verwenden) sowie nicht-blockierendes `Stream<Item = WatchEvent<T>>` |
| `KubeClient` | `async connect(config)`, `namespace(&self) -> &Maybe<Text>`, `async list<T: K8sJsonResource>(api_version, resource, namespace, options)`, `async get<T: K8sJsonResource>(api_version, resource, namespace, name)`, `async create<T: K8sJsonResource>(api_version, resource, namespace, body)`, `async patch<T: K8sJsonResource>(api_version, resource, namespace, name, patch)`, `async delete(api_version, resource, namespace, name)`, `watch<T: K8sJsonResource>(api_version, resource, namespace, options, token) -> WatchStream<T>`, `async close(&self)` |

### Gateway-API-CRD-Schemas (`gateway`, `httproute`, `tlsroute`) {#gateway-api-v1-crd-schemas-gateway-httproute-tlsroute}

`GatewayClass`, `Gateway` und `HTTPRoute` zielen auf Gateway API `v1` ab; `TLSRoute` zielt auf das experimentelle Schema `gateway.networking.k8s.io/v1alpha2` ab.

| Submodul | Typen & Varianten |
| --- | --- |
| `core.mesh.k8s.gateway` | `GatewayClass` (`name`, `controller_name`, `parameters_ref: Maybe<ParametersRef>`), `Gateway` (`name`, `namespace`, `gateway_class_name`, `listeners: List<K8sListener>`, `addresses: List<ListenerAddress>`), `K8sListener` (`Listener`: `name`, `port`, `protocol: ListenerProtocol` [`Http`, `Https`, `Tcp`, `Tls`, `Udp`, `Grpc`], `hostname`, `tls: Maybe<ListenerTls>`, `allowed_routes: AllowedRoutes`), `ListenerTls` (`mode: TlsMode` [`Terminate`, `Passthrough`], `certificate_refs: List<SecretObjectReference>`), `AddressType` (`IPAddress`, `Hostname`, `NamedAddress`), `FromNamespaces` (`All`, `Selector(Text)`, `Same`), `RouteGroupKind` |
| `core.mesh.k8s.httproute` | `HTTPRoute` (`name`, `namespace`, `parent_refs: List<ParentReference>`, `hostnames`, `rules: List<HttpRouteRule>`), `HttpRouteRule` (`name`, `matches: List<HttpRouteMatch>`, `filters: List<HttpRouteFilter>`, `backend_refs: List<HttpBackendRef>`, `timeouts: Maybe<HttpTimeouts>`, `session_persistence: Maybe<SessionPersistence>`), `PathMatchType` (`Exact`, `PathPrefix`, `RegularExpression`), `HeaderMatchType` (`HExact`, `HRegularExpression`), `HttpPathModifier` (`ReplaceFullPath(Text)`, `ReplacePrefixMatch(Text)`), `SessionType` (`Cookie`, `HeaderStrategy`) |
| `core.mesh.k8s.tlsroute` | `TLSRoute` (`name`, `namespace`, `parent_refs: List<ParentReference>`, `hostnames`, `rules: List<TlsRouteRule>`), `TlsRouteRule` (`name`, `backend_refs: List<TlsBackendRef>`), `TlsBackendRef` (`group`, `kind`, `name`, `namespace`, `port`, `weight`) |

#### Alle sechs `HttpRouteFilter`-Varianten (`core.mesh.k8s.httproute`) {#all-six-httproutefilter-variants-core-mesh-k8s-httproute}

| Variante | Öffentliche Felder |
| --- | --- |
| `RequestHeaderModifier` | `set: List<(Text, Text)>`, `add: List<(Text, Text)>`, `remove: List<Text>` |
| `ResponseHeaderModifier` | `set: List<(Text, Text)>`, `add: List<(Text, Text)>`, `remove: List<Text>` |
| `RequestRedirect` | `scheme: Maybe<Text>`, `hostname: Maybe<Text>`, `path: Maybe<HttpPathModifier>`, `port: Maybe<UInt16>`, `status_code: Maybe<UInt16>` |
| `RequestMirror` | `backend: HttpBackendRef`, `percent: Maybe<UInt32>` |
| `URLRewrite` | `hostname: Maybe<Text>`, `path: Maybe<HttpPathModifier>` |
| `ExtensionRef` | `group: Text`, `kind: Text`, `name: Text` |

## Status {#status}

| Submodul | Status | Konformitätssuite |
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

## Siehe auch {#see-also}

- [`core.net`](./net.md) — TCP-, TLS-1.3- und HTTP/1.1-Client-Transporte, die von `core.mesh` genutzt werden.
- [`core.net.http2`](./http2.md) — HTTP/2-Framing und HPACK-Codec hinter `AdsClient`.
- [`core.protobuf`](./protobuf.md) — Protobuf-Wire-Codec in reinem Verum für xDS-v3-Kodierung/-Dekodierung.
- [`core.security`](./security.md) — SPIFFE/X.509- und TLS-Primitive für mTLS-Mesh-Identitäten.
- [`core.async`](./async.md) — `AsyncIterator`, `Stream` und `CancellationToken` zum Antreiben von `WatchStream<T>`.
