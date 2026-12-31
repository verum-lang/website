---
sidebar_position: 40
title: mesh
description: Pure-Verum service-mesh integration — Envoy xDS v3 Aggregated Discovery Service (SotW and Delta) over HTTP/2 + protobuf, and Kubernetes REST + Gateway API CRD client over HTTP/1.1 + TLS + JSON.
status: partial
status_detail: "Interpreter conformance tests pass across all 9 submodules in core-tests/mesh (xds.error, xds.types, xds.resources, xds.client, k8s.config, k8s.gateway, k8s.httproute, k8s.client, and k8s.tlsroute) for pure data types, builders, error ADTs, and patch/config models; live gRPC/HTTP control-plane streaming and native AOT parity are tracked separately."
---

# `core.mesh` — service-mesh integration

**Layer:** Ring 5 (`domain` for pure data types) and Ring 5.5 (`integration-client` for `core.mesh.xds.client` and `core.mesh.k8s`) · **Mount:** `mount core.mesh.xds.*;` or `mount core.mesh.k8s.*;`

`core.mesh` provides pure-Verum proxyless service-mesh primitives built directly over `core.net`, `core.protobuf`, and `core.encoding.json` with zero C/C++ client shims:

- **`core.mesh.xds`** — Envoy xDS v3 Aggregated Discovery Service (ADS) client supporting both State-of-the-World (`StreamAggregatedResources`) and Delta (`DeltaAggregatedResources`) modes over bidirectional gRPC/HTTP/2, with typed views for LDS, CDS, RDS, and EDS resources.
- **`core.mesh.k8s`** — Resource-generic Kubernetes API-server REST client (`list`, `get`, `create`, `patch`, `delete`, `watch`) with kubeconfig and in-cluster authentication plus typed Gateway API schemas (`Gateway`, `GatewayClass`, `HTTPRoute` on v1, and experimental `TLSRoute` on `v1alpha2`).

## Choosing a mesh API {#choosing-a-mesh-api}

| Need | Use | Module |
| --- | --- | --- |
| Subscribe to Envoy xDS v3 control planes (SotW or Delta ADS) for LDS/CDS/RDS/EDS | `AdsClient`, `AdsConfig`, `Node`, `DiscoveryEvent`, `ParsedResource` | `core.mesh.xds` |
| Manage Kubernetes API-server resources (`list`, `get`, `create`, `patch`, `delete`, `watch`) | `K8sClient`, `K8sConfig`, kubeconfig / in-cluster auth | `core.mesh.k8s` |
| Model and reconcile Kubernetes Gateway API routing CRDs | `Gateway`, `GatewayClass`, `HTTPRoute`, `TLSRoute` | `core.mesh.k8s.{gateway, httproute, tlsroute}` |
| In-process upstream pools, health checks, load balancers, circuit breakers, and rate limiters | [`core.net.proxy`](./proxy) | Data-plane resilience toolkit |
| Direct HTTP/2 framing/HPACK or protobuf wire encoding below xDS | [`core.net.http2`](./http2) or [`core.protobuf`](./protobuf) | Lower-level wire modules |

## `core.mesh.xds` — Envoy xDS v3 ADS

`mount core.mesh.xds.*;` re-exports `XdsError`, `TypeUrl`, `ResourceName`, `Node` (`XdsNode`), `AdsAuth`, `AdsConfig`, `Listener` (`XdsListener`), `Cluster`, `RouteConfiguration`, `ClusterLoadAssignment`, `XdsResource`, `ParsedResource`, `AdsClient`, `Subscription` (`XdsSubscription`), `DiscoveryResponse`, `DiscoveryDelta`, and `DiscoveryEvent`.

### Pure xDS node and config builder (runnable without a control plane) {#pure-xds-config}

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

### Quick start: connect, subscribe, and discovery loop {#quick-start}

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

### `core.mesh.xds.types` API reference

| Type | Constants / Variants / Methods |
| --- | --- |
| `TypeUrl` | `LISTENER` (`type.googleapis.com/envoy.config.listener.v3.Listener`), `CLUSTER` (`...cluster.v3.Cluster`), `ROUTE_CONFIGURATION` (`...route.v3.RouteConfiguration`), `CLUSTER_LOAD_ASSIGNMENT` (`...endpoint.v3.ClusterLoadAssignment`), `SECRET` (`...tls.v3.Secret`), `SCOPED_ROUTE_CONFIGURATION` (`...route.v3.ScopedRouteConfiguration`), `VIRTUAL_HOST` (`...route.v3.VirtualHost`), `RUNTIME` (`...runtime.v3.Runtime`); `new(url: Text)`, `value(&self) -> &Text` |
| `ResourceName` | `new(name: Text)`, `value(&self) -> &Text`, `xdstp(authority: &Text, type_: &Text, path: &Text) -> ResourceName` (formats `xdstp://<authority>/<type>/<path>`) |
| `XdsNode` (`Node`) | Public fields `id`, `cluster`, `locality_region`, `locality_zone`, `locality_subzone`, `user_agent_name` (`"verum-xds"`), `user_agent_version` (`"0.1"`), `metadata_json` (`"{}"`); builders `new(id, cluster)`, `with_locality(region, zone, subzone)`, `with_user_agent(name, version)`, `with_metadata_json(json)` |
| `AdsAuth` | `None` (plaintext unless `https://` or `grpcs://` scheme), `MutualTls { cert_chain_pem, private_key_pem, ca_bundle_pem }` (enforces TLS with client identity and ALPN `h2`), `Bearer(Text)` (sends `authorization: Bearer ...` never-indexed via HPACK) |
| `AdsConfig` | Public fields `address`, `node`, `auth` (`AdsAuth.None`), `use_delta` (`true`), `initial_reconnect_backoff` (`500 ms`), `max_reconnect_backoff` (`30 s`), `keepalive_interval` (`15 s`), `initial_request_timeout` (`30 s`); builders `new(address, node)`, `with_auth`, `with_use_delta`, `with_keepalive` |

### `core.mesh.xds.error` API reference

`XdsError` implements `Display`, `Debug`, `PartialEq`, and `Eq`:

| `XdsError` variant | Meaning |
| --- | --- |
| `ConnectionLost(Text)` | TCP/TLS/HTTP/2 transport loss, GOAWAY, or stream reset |
| `AuthFailed(Text)` | Authentication or TLS/mTLS failure (`Display` intentionally omits the detail string to avoid leaking mTLS/SPIFFE oracle details; `Debug` retains it) |
| `InvalidResource { type_url, reason }` | Protobuf decode failure, mismatched `type_url`, or unknown subscription handle |
| `Nack { message, detail }` | Negative acknowledgement from control plane |
| `OverLimit { limit }` | Response exceeded resource count (`65536`) or gRPC message size (`32 MiB`) cap |
| `UnsupportedType(Text)` | Unhandled resource type URL |
| `Cancelled` | Stream cancelled by caller |
| `Closed` | Stream closed cleanly by peer |

### `core.mesh.xds.resources` API reference

Raw protobuf bytes are always preserved on `XdsResource.raw_bytes` for opaque extension passthrough.

| Type | Fields / Variants |
| --- | --- |
| `XdsResource` | `type_url: Text`, `name: Text`, `version: Text`, `raw_bytes: List<Byte>`, `parsed: ParsedResource` |
| `ParsedResource` | `L(XdsListener)`, `C(Cluster)`, `R(RouteConfiguration)`, `E(ClusterLoadAssignment)`, `Opaque` |
| `XdsListener` (`Listener`) | `name`, `address`, `port: UInt16`, `filter_chains: List<FilterChain>`, `use_original_dst: Bool`, `transparent: Bool` (`FilterChain` carries `name`, `server_names`, `transport_protocol`, `filters: List<NetworkFilter>`, `tls_context: Maybe<DownstreamTlsContext>`) |
| `Cluster` | `name`, `type_: ClusterDiscoveryType` (`Static`, `StrictDns`, `LogicalDns`, `Eds`, `OriginalDst`), `lb_policy: LbPolicy` (`RoundRobin`, `LeastRequest`, `Random`, `Maglev`, `RingHash`, `ClusterProvided`), `connect_timeout: Duration`, `tls_context: Maybe<UpstreamTlsContext>`, `http2_options: Maybe<Http2Options>` |
| `RouteConfiguration` | `name`, `virtual_hosts: List<VirtualHost>` (`VirtualHost` holds `name`, `domains`, `routes: List<Route>`, `require_tls`; `Route` holds `match_: RouteMatch` [`Prefix`, `Path`, `RegexMatch`, `Connect`], `action: RouteAction` [`ForwardCluster(Text)`, `WeightedClusters(List<WeightedCluster>)`, `Redirect(Text)`, `DirectResponse { code, body }`], `metadata_json`) |
| `ClusterLoadAssignment` | `cluster_name`, `endpoints: List<LocalityLbEndpoints>` (`region`, `zone`, `sub_zone`, `priority`, `lb_weight`, `endpoints: List<LbEndpoint>` with `address`, `port`, `weight`, `health_status: HealthStatus` [`Unknown`, `Healthy`, `Unhealthy`, `Draining`, `Degraded`]) |

### `core.mesh.xds.client` API reference

| Type / Method | Signature | Behavior |
| --- | --- | --- |
| `AdsClient.connect` | `async fn(config: AdsConfig) -> Result<AdsClient, XdsError>` | Dials TCP/TLS, performs HTTP/2 preface + SETTINGS handshake, and opens the bidirectional ADS stream |
| `AdsClient.subscribe` | `async fn(&self, type_url: TypeUrl, resource_names: &[ResourceName]) -> Result<XdsSubscription, XdsError>` | Subscribes to `type_url` (empty slice = wildcard) |
| `AdsClient.update_watch` | `async fn(&self, subscription: &XdsSubscription, resource_names: &[ResourceName]) -> Result<(), XdsError>` | Replaces watch set (computes delta add/remove in Delta mode) |
| `AdsClient.unsubscribe` | `async fn(&self, subscription: XdsSubscription) -> Result<(), XdsError>` | Cancels an active watch |
| `AdsClient.next_response` | `async fn(&self) -> Result<DiscoveryEvent, XdsError>` | Reads and decodes the next SotW or Delta message |
| `AdsClient.ack` | `async fn(&self, type_url: TypeUrl, version: &Text, nonce: &Text) -> Result<(), XdsError>` | Acknowledges a discovery response |
| `AdsClient.nack` | `async fn(&self, type_url: TypeUrl, version: &Text, nonce: &Text, reason: &Text) -> Result<(), XdsError>` | Rejects a discovery response with an error detail |
| `AdsClient.close` | `async fn(&self) -> Result<(), XdsError>` | Half-closes the stream and sends HTTP/2 `GOAWAY` |
| `DiscoveryEvent` | `Sotw(DiscoveryResponse)`, `Delta(DiscoveryDelta)`, `Reconnected { at: Instant }`, `Disconnected(Text)` | Unified event stream type |

## `core.mesh.k8s` — Kubernetes REST + Gateway API CRDs

`mount core.mesh.k8s.*;` re-exports `KubeConfig`, `ClusterEndpoint`, `AuthInfo`, `KubeConfigError`, `KubeClient`, `KubeError`, `K8sJsonResource`, `ListOptions`, `WatchEvent`, `Patch`, `Gateway`, `GatewayClass`, `Listener` (`K8sListener`), `ListenerAddress`, `ListenerTls`, `HTTPRoute`, `HttpRouteRule`, `HttpRouteMatch`, `HttpBackendRef`, `TLSRoute`, and `TlsRouteRule`. (`WatchStream<T>` lives in `core.mesh.k8s.client`; `HttpRouteFilter` and companion route types live in `core.mesh.k8s.httproute`.)

### Client bootstrap, watch, and server-side apply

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

    // Server-side apply patch:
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

### Configuration and authentication (`core.mesh.k8s.config`)

| Type | API / Variants | Notes |
| --- | --- | --- |
| `KubeConfig` | `async load_default() -> Result<KubeConfig, KubeConfigError>` (`$KUBECONFIG` → `~/.kube/config` → in-cluster service account), `async load_context(&path, &context)`, `from_endpoint(cluster, auth)`, `with_namespace(ns)`, `cluster()`, `auth()`, `namespace()` | Parses YAML and JSON kubeconfigs in pure Verum |
| `ClusterEndpoint` | `server: Text`, `ca_bundle_pem: Maybe<Text>`, `insecure_skip_verify: Bool` | Target API server endpoint and TLS trust |
| `AuthInfo` | `Token(Text)`, `ClientCertificate { cert_pem, key_pem }`, `ExecPlugin { command, args, env_json }`, `InCluster` | `KubeClient.connect` does not execute `ExecPlugin` binaries directly—it returns `KubeError.Unauthorized` so callers perform external token exchange |
| `KubeConfigError` | `NotFound(Text)`, `InvalidYaml(Text)`, `ContextNotFound(Text)`, `NoAuth(Text)`, `IoFailure(Text)` (`Display`, `Debug`, `PartialEq`, `Eq`) | Configuration loading errors |

### Client CRUD, watch, and errors (`core.mesh.k8s.client`)

| Type / Protocol | API / Variants |
| --- | --- |
| `KubeError` | `NotFound(Text)`, `Unauthorized(Text)`, `Forbidden(Text)`, `Conflict(Text)`, `ServerError { status, message }`, `InvalidResource(Text)`, `RequestTimeout`, `RateLimited { retry_after: Duration }`, `BadApiResponse(Text)`, `Cancelled` (`Display`, `Debug`, `PartialEq`, `Eq`) |
| `K8sJsonResource` | Protocol with `fn from_kube_json(value: JsonValue) -> Result<Self, KubeError>` and `fn to_kube_json(&self) -> JsonValue`. Built-in impls: `JsonValue`, `Text`, `GatewayClass`, `Gateway`, `HTTPRoute`, `TLSRoute`. |
| `ListOptions` | `new()`, `with_labels(selector)`, `with_fields(selector)`, `with_resource_version(v)`, `with_limit(n: UInt32)`, `with_continue(token)`, `with_timeout(Duration)` |
| `Patch` | `StrategicMerge(Text)` (`application/strategic-merge-patch+json`), `JsonMerge(Text)` (`application/merge-patch+json`), `JsonPatch(Text)` (`application/json-patch+json`), `Apply { field_manager, body }` (`application/apply-patch+yaml` with `force=true`) |
| `WatchEvent<T>` | `Added(T)`, `Modified(T)`, `Deleted(T)`, `Bookmark { resource_version }`, `Expired(Text)` (HTTP 410), `StreamError(KubeError)` |
| `WatchStream<T>` | Streaming NDJSON over HTTP/1.1 (raw or chunked, 8 MiB line cap) implementing `AsyncIterator<Item = WatchEvent<T>>` (use `.next().await`) and non-blocking `Stream<Item = WatchEvent<T>>` |
| `KubeClient` | `async connect(config)`, `namespace(&self) -> &Maybe<Text>`, `async list<T: K8sJsonResource>(api_version, resource, namespace, options)`, `async get<T: K8sJsonResource>(api_version, resource, namespace, name)`, `async create<T: K8sJsonResource>(api_version, resource, namespace, body)`, `async patch<T: K8sJsonResource>(api_version, resource, namespace, name, patch)`, `async delete(api_version, resource, namespace, name)`, `watch<T: K8sJsonResource>(api_version, resource, namespace, options, token) -> WatchStream<T>`, `async close(&self)` |

### Gateway API CRD schemas (`gateway`, `httproute`, `tlsroute`) {#gateway-api-v1-crd-schemas-gateway-httproute-tlsroute}

`GatewayClass`, `Gateway`, and `HTTPRoute` target Gateway API `v1`; `TLSRoute` targets the experimental `gateway.networking.k8s.io/v1alpha2` schema.

| Submodule | Types & Variants |
| --- | --- |
| `core.mesh.k8s.gateway` | `GatewayClass` (`name`, `controller_name`, `parameters_ref: Maybe<ParametersRef>`), `Gateway` (`name`, `namespace`, `gateway_class_name`, `listeners: List<K8sListener>`, `addresses: List<ListenerAddress>`), `K8sListener` (`Listener`: `name`, `port`, `protocol: ListenerProtocol` [`Http`, `Https`, `Tcp`, `Tls`, `Udp`, `Grpc`], `hostname`, `tls: Maybe<ListenerTls>`, `allowed_routes: AllowedRoutes`), `ListenerTls` (`mode: TlsMode` [`Terminate`, `Passthrough`], `certificate_refs: List<SecretObjectReference>`), `AddressType` (`IPAddress`, `Hostname`, `NamedAddress`), `FromNamespaces` (`All`, `Selector(Text)`, `Same`), `RouteGroupKind` |
| `core.mesh.k8s.httproute` | `HTTPRoute` (`name`, `namespace`, `parent_refs: List<ParentReference>`, `hostnames`, `rules: List<HttpRouteRule>`), `HttpRouteRule` (`name`, `matches: List<HttpRouteMatch>`, `filters: List<HttpRouteFilter>`, `backend_refs: List<HttpBackendRef>`, `timeouts: Maybe<HttpTimeouts>`, `session_persistence: Maybe<SessionPersistence>`), `PathMatchType` (`Exact`, `PathPrefix`, `RegularExpression`), `HeaderMatchType` (`HExact`, `HRegularExpression`), `HttpPathModifier` (`ReplaceFullPath(Text)`, `ReplacePrefixMatch(Text)`), `SessionType` (`Cookie`, `HeaderStrategy`) |
| `core.mesh.k8s.tlsroute` | `TLSRoute` (`name`, `namespace`, `parent_refs: List<ParentReference>`, `hostnames`, `rules: List<TlsRouteRule>`), `TlsRouteRule` (`name`, `backend_refs: List<TlsBackendRef>`), `TlsBackendRef` (`group`, `kind`, `name`, `namespace`, `port`, `weight`) |

#### All six `HttpRouteFilter` variants (`core.mesh.k8s.httproute`)

| Variant | Public fields |
| --- | --- |
| `RequestHeaderModifier` | `set: List<(Text, Text)>`, `add: List<(Text, Text)>`, `remove: List<Text>` |
| `ResponseHeaderModifier` | `set: List<(Text, Text)>`, `add: List<(Text, Text)>`, `remove: List<Text>` |
| `RequestRedirect` | `scheme: Maybe<Text>`, `hostname: Maybe<Text>`, `path: Maybe<HttpPathModifier>`, `port: Maybe<UInt16>`, `status_code: Maybe<UInt16>` |
| `RequestMirror` | `backend: HttpBackendRef`, `percent: Maybe<UInt32>` |
| `URLRewrite` | `hostname: Maybe<Text>`, `path: Maybe<HttpPathModifier>` |
| `ExtensionRef` | `group: Text`, `kind: Text`, `name: Text` |

## Status

| Submodule | Status | Conformance suite |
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

## See also

- [`core.net`](./net.md) — TCP, TLS 1.3, and HTTP/1.1 client transports used by `core.mesh`.
- [`core.net.http2`](./http2.md) — HTTP/2 framing and HPACK codec powering `AdsClient`.
- [`core.protobuf`](./protobuf.md) — pure-Verum protobuf wire codec used by xDS v3 encoding/decoding.
- [`core.security`](./security.md) — SPIFFE/X.509 and TLS primitives for mTLS mesh identities.
- [`core.async`](./async.md) — `AsyncIterator`, `Stream`, and `CancellationToken` driving `WatchStream<T>`.
