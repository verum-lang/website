---
sidebar_position: 40
title: mesh
description: Integrasi service-mesh Verum murni — Envoy xDS v3 Aggregated Discovery Service (SotW dan Delta) melalui HTTP/2 + protobuf, serta klien REST Kubernetes + Gateway API CRD melalui HTTP/1.1 + TLS + JSON.
status: partial
status_detail: "Pengujian kesesuaian interpreter lulus di seluruh 9 submodul dalam core-tests/mesh (xds.error, xds.types, xds.resources, xds.client, k8s.config, k8s.gateway, k8s.httproute, k8s.client, dan k8s.tlsroute) untuk tipe data murni, pembangun, ADT galat, dan model patch/konfigurasi; pengaliran control-plane gRPC/HTTP langsung dan paritas AOT native dilacak secara terpisah."
locale: "id"
canonicalId: "stdlib/mesh"
canonicalSha256: "d82cb55e84de44ee"
slug: "/id/docs/stdlib/mesh"
---

# `core.mesh` — integrasi service-mesh {#core-mesh-service-mesh-integration}

**Lapisan:** Cincin 5 (`domain` untuk tipe data murni) dan Cincin 5.5 (`integration-client` untuk `core.mesh.xds.client` dan `core.mesh.k8s`) · **Mount:** `mount core.mesh.xds.*;` atau `mount core.mesh.k8s.*;`

`core.mesh` menyediakan primitif service-mesh tanpa proksi (proxyless) dalam Verum murni yang dibangun langsung di atas `core.net`, `core.protobuf`, dan `core.encoding.json` tanpa shim klien C/C++:

- **`core.mesh.xds`** — Klien Envoy xDS v3 Aggregated Discovery Service (ADS) yang mendukung mode State-of-the-World (`StreamAggregatedResources`) maupun Delta (`DeltaAggregatedResources`) melalui gRPC/HTTP/2 dua arah, dengan tampilan bertipe untuk sumber daya LDS, CDS, RDS, dan EDS.
- **`core.mesh.k8s`** — Klien REST server API Kubernetes generik-sumber-daya (`list`, `get`, `create`, `patch`, `delete`, `watch`) dengan autentikasi kubeconfig dan dalam-klaster ditambah skema Gateway API bertipe (`Gateway`, `GatewayClass`, `HTTPRoute` di v1, dan `TLSRoute` eksperimental di `v1alpha2`).

## Memilih API mesh {#choosing-a-mesh-api}

| Kebutuhan | Gunakan | Modul |
| --- | --- | --- |
| Berlangganan control plane Envoy xDS v3 (SotW atau Delta ADS) untuk LDS/CDS/RDS/EDS | `AdsClient`, `AdsConfig`, `Node`, `DiscoveryEvent`, `ParsedResource` | `core.mesh.xds` |
| Mengelola sumber daya server API Kubernetes (`list`, `get`, `create`, `patch`, `delete`, `watch`) | `K8sClient`, `K8sConfig`, autentikasi kubeconfig / dalam-klaster | `core.mesh.k8s` |
| Memodelkan dan merekonsiliasi CRD perutean Kubernetes Gateway API | `Gateway`, `GatewayClass`, `HTTPRoute`, `TLSRoute` | `core.mesh.k8s.{gateway, httproute, tlsroute}` |
| Pool upstream dalam-proses, pemeriksaan kesehatan, penyeimbang beban, pemutus sirkuit, dan pembatas laju | [`core.net.proxy`](./proxy) | Perangkat ketahanan data-plane |
| Pembingkaian HTTP/2 / HPACK langsung atau pengodean wire protobuf di bawah xDS | [`core.net.http2`](./http2) atau [`core.protobuf`](./protobuf) | Modul wire tingkat lebih rendah |

## `core.mesh.xds` — Envoy xDS v3 ADS {#core-mesh-xds-envoy-xds-v3-ads}

`mount core.mesh.xds.*;` mengekspor ulang `XdsError`, `TypeUrl`, `ResourceName`, `Node` (`XdsNode`), `AdsAuth`, `AdsConfig`, `Listener` (`XdsListener`), `Cluster`, `RouteConfiguration`, `ClusterLoadAssignment`, `XdsResource`, `ParsedResource`, `AdsClient`, `Subscription` (`XdsSubscription`), `DiscoveryResponse`, `DiscoveryDelta`, dan `DiscoveryEvent`.

### Pembangun node dan konfigurasi xDS murni (dapat dijalankan tanpa control plane) {#pure-xds-config}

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

### Mulai cepat: hubungkan, berlangganan, dan loop penemuan {#quick-start-connect-subscribe-and-discovery-loop}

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

### Referensi API `core.mesh.xds.types` {#core-mesh-xds-types-api-reference}

| Tipe | Konstanta / Varian / Metode |
| --- | --- |
| `TypeUrl` | `LISTENER` (`type.googleapis.com/envoy.config.listener.v3.Listener`), `CLUSTER` (`...cluster.v3.Cluster`), `ROUTE_CONFIGURATION` (`...route.v3.RouteConfiguration`), `CLUSTER_LOAD_ASSIGNMENT` (`...endpoint.v3.ClusterLoadAssignment`), `SECRET` (`...tls.v3.Secret`), `SCOPED_ROUTE_CONFIGURATION` (`...route.v3.ScopedRouteConfiguration`), `VIRTUAL_HOST` (`...route.v3.VirtualHost`), `RUNTIME` (`...runtime.v3.Runtime`); `new(url: Text)`, `value(&self) -> &Text` |
| `ResourceName` | `new(name: Text)`, `value(&self) -> &Text`, `xdstp(authority: &Text, type_: &Text, path: &Text) -> ResourceName` (memformat `xdstp://<authority>/<type>/<path>`) |
| `XdsNode` (`Node`) | Field publik `id`, `cluster`, `locality_region`, `locality_zone`, `locality_subzone`, `user_agent_name` (`"verum-xds"`), `user_agent_version` (`"0.1"`), `metadata_json` (`"{}"`); pembangun `new(id, cluster)`, `with_locality(region, zone, subzone)`, `with_user_agent(name, version)`, `with_metadata_json(json)` |
| `AdsAuth` | `None` (teks polos kecuali skema `https://` atau `grpcs://`), `MutualTls { cert_chain_pem, private_key_pem, ca_bundle_pem }` (menegakkan TLS dengan identitas klien dan ALPN `h2`), `Bearer(Text)` (mengirim `authorization: Bearer ...` tak-terindeks melalui HPACK) |
| `AdsConfig` | Field publik `address`, `node`, `auth` (`AdsAuth.None`), `use_delta` (`true`), `initial_reconnect_backoff` (`500 ms`), `max_reconnect_backoff` (`30 s`), `keepalive_interval` (`15 s`), `initial_request_timeout` (`30 s`); pembangun `new(address, node)`, `with_auth`, `with_use_delta`, `with_keepalive` |

### Referensi API `core.mesh.xds.error` {#core-mesh-xds-error-api-reference}

`XdsError` mengimplementasikan `Display`, `Debug`, `PartialEq`, dan `Eq`:

| Varian `XdsError` | Arti |
| --- | --- |
| `ConnectionLost(Text)` | Putusnya transpor TCP/TLS/HTTP/2, GOAWAY, atau reset aliran |
| `AuthFailed(Text)` | Kegagalan autentikasi atau TLS/mTLS (`Display` sengaja menghilangkan string detail agar tidak membocorkan detail orakel mTLS/SPIFFE; `Debug` mempertahankannya) |
| `InvalidResource { type_url, reason }` | Kegagalan dekode protobuf, ketidakcocokan `type_url`, atau handle langganan tak dikenal |
| `Nack { message, detail }` | Pengakuan negatif (negative acknowledgement) dari control plane |
| `OverLimit { limit }` | Respons melampaui batas jumlah sumber daya (`65536`) atau ukuran pesan gRPC (`32 MiB`) |
| `UnsupportedType(Text)` | URL tipe sumber daya yang tidak ditangani |
| `Cancelled` | Aliran dibatalkan oleh pemanggil |
| `Closed` | Aliran ditutup dengan bersih oleh rekan |

### Referensi API `core.mesh.xds.resources` {#core-mesh-xds-resources-api-reference}

Bita protobuf mentah selalu dipertahankan di `XdsResource.raw_bytes` untuk penerusan ekstensi buram (opaque extension passthrough).

| Tipe | Field / Varian |
| --- | --- |
| `XdsResource` | `type_url: Text`, `name: Text`, `version: Text`, `raw_bytes: List<Byte>`, `parsed: ParsedResource` |
| `ParsedResource` | `L(XdsListener)`, `C(Cluster)`, `R(RouteConfiguration)`, `E(ClusterLoadAssignment)`, `Opaque` |
| `XdsListener` (`Listener`) | `name`, `address`, `port: UInt16`, `filter_chains: List<FilterChain>`, `use_original_dst: Bool`, `transparent: Bool` (`FilterChain` membawa `name`, `server_names`, `transport_protocol`, `filters: List<NetworkFilter>`, `tls_context: Maybe<DownstreamTlsContext>`) |
| `Cluster` | `name`, `type_: ClusterDiscoveryType` (`Static`, `StrictDns`, `LogicalDns`, `Eds`, `OriginalDst`), `lb_policy: LbPolicy` (`RoundRobin`, `LeastRequest`, `Random`, `Maglev`, `RingHash`, `ClusterProvided`), `connect_timeout: Duration`, `tls_context: Maybe<UpstreamTlsContext>`, `http2_options: Maybe<Http2Options>` |
| `RouteConfiguration` | `name`, `virtual_hosts: List<VirtualHost>` (`VirtualHost` memuat `name`, `domains`, `routes: List<Route>`, `require_tls`; `Route` memuat `match_: RouteMatch` [`Prefix`, `Path`, `RegexMatch`, `Connect`], `action: RouteAction` [`ForwardCluster(Text)`, `WeightedClusters(List<WeightedCluster>)`, `Redirect(Text)`, `DirectResponse { code, body }`], `metadata_json`) |
| `ClusterLoadAssignment` | `cluster_name`, `endpoints: List<LocalityLbEndpoints>` (`region`, `zone`, `sub_zone`, `priority`, `lb_weight`, `endpoints: List<LbEndpoint>` dengan `address`, `port`, `weight`, `health_status: HealthStatus` [`Unknown`, `Healthy`, `Unhealthy`, `Draining`, `Degraded`]) |

### Referensi API `core.mesh.xds.client` {#core-mesh-xds-client-api-reference}

| Tipe / Metode | Tanda tangan | Perilaku |
| --- | --- | --- |
| `AdsClient.connect` | `async fn(config: AdsConfig) -> Result<AdsClient, XdsError>` | Menghubungi TCP/TLS, melakukan mukadimah HTTP/2 + jabat tangan SETTINGS, dan membuka aliran ADS dua arah |
| `AdsClient.subscribe` | `async fn(&self, type_url: TypeUrl, resource_names: &[ResourceName]) -> Result<XdsSubscription, XdsError>` | Berlangganan `type_url` (irisan kosong = wildcard) |
| `AdsClient.update_watch` | `async fn(&self, subscription: &XdsSubscription, resource_names: &[ResourceName]) -> Result<(), XdsError>` | Mengganti himpunan pantauan (menghitung penambahan/penghapusan delta dalam mode Delta) |
| `AdsClient.unsubscribe` | `async fn(&self, subscription: XdsSubscription) -> Result<(), XdsError>` | Membatalkan pantauan aktif |
| `AdsClient.next_response` | `async fn(&self) -> Result<DiscoveryEvent, XdsError>` | Membaca dan mendekode pesan SotW atau Delta berikutnya |
| `AdsClient.ack` | `async fn(&self, type_url: TypeUrl, version: &Text, nonce: &Text) -> Result<(), XdsError>` | Mengakui respons penemuan |
| `AdsClient.nack` | `async fn(&self, type_url: TypeUrl, version: &Text, nonce: &Text, reason: &Text) -> Result<(), XdsError>` | Menolak respons penemuan dengan detail galat |
| `AdsClient.close` | `async fn(&self) -> Result<(), XdsError>` | Menutup separuh aliran dan mengirim `GOAWAY` HTTP/2 |
| `DiscoveryEvent` | `Sotw(DiscoveryResponse)`, `Delta(DiscoveryDelta)`, `Reconnected { at: Instant }`, `Disconnected(Text)` | Tipe aliran peristiwa terpadu |

## `core.mesh.k8s` — REST Kubernetes + CRD Gateway API {#core-mesh-k8s-kubernetes-rest-gateway-api-crds}

`mount core.mesh.k8s.*;` mengekspor ulang `KubeConfig`, `ClusterEndpoint`, `AuthInfo`, `KubeConfigError`, `KubeClient`, `KubeError`, `K8sJsonResource`, `ListOptions`, `WatchEvent`, `Patch`, `Gateway`, `GatewayClass`, `Listener` (`K8sListener`), `ListenerAddress`, `ListenerTls`, `HTTPRoute`, `HttpRouteRule`, `HttpRouteMatch`, `HttpBackendRef`, `TLSRoute`, dan `TlsRouteRule`. (`WatchStream<T>` berada di `core.mesh.k8s.client`; `HttpRouteFilter` dan tipe rute pendamping berada di `core.mesh.k8s.httproute`.)

### Bootstrap klien, watch, dan server-side apply {#client-bootstrap-watch-and-server-side-apply}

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

### Konfigurasi dan autentikasi (`core.mesh.k8s.config`) {#configuration-and-authentication-core-mesh-k8s-config}

| Tipe | API / Varian | Catatan |
| --- | --- | --- |
| `KubeConfig` | `async load_default() -> Result<KubeConfig, KubeConfigError>` (`$KUBECONFIG` → `~/.kube/config` → akun layanan dalam-klaster), `async load_context(&path, &context)`, `from_endpoint(cluster, auth)`, `with_namespace(ns)`, `cluster()`, `auth()`, `namespace()` | Mengurai kubeconfig YAML dan JSON dalam Verum murni |
| `ClusterEndpoint` | `server: Text`, `ca_bundle_pem: Maybe<Text>`, `insecure_skip_verify: Bool` | Titik akhir server API target dan kepercayaan TLS |
| `AuthInfo` | `Token(Text)`, `ClientCertificate { cert_pem, key_pem }`, `ExecPlugin { command, args, env_json }`, `InCluster` | `KubeClient.connect` tidak mengeksekusi biner `ExecPlugin` secara langsung — ia mengembalikan `KubeError.Unauthorized` agar pemanggil melakukan pertukaran token eksternal |
| `KubeConfigError` | `NotFound(Text)`, `InvalidYaml(Text)`, `ContextNotFound(Text)`, `NoAuth(Text)`, `IoFailure(Text)` (`Display`, `Debug`, `PartialEq`, `Eq`) | Galat pemuatan konfigurasi |

### CRUD klien, watch, dan galat (`core.mesh.k8s.client`) {#client-crud-watch-and-errors-core-mesh-k8s-client}

| Tipe / Protokol | API / Varian |
| --- | --- |
| `KubeError` | `NotFound(Text)`, `Unauthorized(Text)`, `Forbidden(Text)`, `Conflict(Text)`, `ServerError { status, message }`, `InvalidResource(Text)`, `RequestTimeout`, `RateLimited { retry_after: Duration }`, `BadApiResponse(Text)`, `Cancelled` (`Display`, `Debug`, `PartialEq`, `Eq`) |
| `K8sJsonResource` | Protokol dengan `fn from_kube_json(value: JsonValue) -> Result<Self, KubeError>` dan `fn to_kube_json(&self) -> JsonValue`. Implementasi bawaan: `JsonValue`, `Text`, `GatewayClass`, `Gateway`, `HTTPRoute`, `TLSRoute`. |
| `ListOptions` | `new()`, `with_labels(selector)`, `with_fields(selector)`, `with_resource_version(v)`, `with_limit(n: UInt32)`, `with_continue(token)`, `with_timeout(Duration)` |
| `Patch` | `StrategicMerge(Text)` (`application/strategic-merge-patch+json`), `JsonMerge(Text)` (`application/merge-patch+json`), `JsonPatch(Text)` (`application/json-patch+json`), `Apply { field_manager, body }` (`application/apply-patch+yaml` dengan `force=true`) |
| `WatchEvent<T>` | `Added(T)`, `Modified(T)`, `Deleted(T)`, `Bookmark { resource_version }`, `Expired(Text)` (HTTP 410), `StreamError(KubeError)` |
| `WatchStream<T>` | Streaming NDJSON melalui HTTP/1.1 (mentah atau chunked, batas baris 8 MiB) yang mengimplementasikan `AsyncIterator<Item = WatchEvent<T>>` (gunakan `.next().await`) dan `Stream<Item = WatchEvent<T>>` non-pemblokiran |
| `KubeClient` | `async connect(config)`, `namespace(&self) -> &Maybe<Text>`, `async list<T: K8sJsonResource>(api_version, resource, namespace, options)`, `async get<T: K8sJsonResource>(api_version, resource, namespace, name)`, `async create<T: K8sJsonResource>(api_version, resource, namespace, body)`, `async patch<T: K8sJsonResource>(api_version, resource, namespace, name, patch)`, `async delete(api_version, resource, namespace, name)`, `watch<T: K8sJsonResource>(api_version, resource, namespace, options, token) -> WatchStream<T>`, `async close(&self)` |

### Skema CRD Gateway API (`gateway`, `httproute`, `tlsroute`) {#gateway-api-v1-crd-schemas-gateway-httproute-tlsroute}

`GatewayClass`, `Gateway`, dan `HTTPRoute` menargetkan Gateway API `v1`; `TLSRoute` menargetkan skema eksperimental `gateway.networking.k8s.io/v1alpha2`.

| Submodul | Tipe & Varian |
| --- | --- |
| `core.mesh.k8s.gateway` | `GatewayClass` (`name`, `controller_name`, `parameters_ref: Maybe<ParametersRef>`), `Gateway` (`name`, `namespace`, `gateway_class_name`, `listeners: List<K8sListener>`, `addresses: List<ListenerAddress>`), `K8sListener` (`Listener`: `name`, `port`, `protocol: ListenerProtocol` [`Http`, `Https`, `Tcp`, `Tls`, `Udp`, `Grpc`], `hostname`, `tls: Maybe<ListenerTls>`, `allowed_routes: AllowedRoutes`), `ListenerTls` (`mode: TlsMode` [`Terminate`, `Passthrough`], `certificate_refs: List<SecretObjectReference>`), `AddressType` (`IPAddress`, `Hostname`, `NamedAddress`), `FromNamespaces` (`All`, `Selector(Text)`, `Same`), `RouteGroupKind` |
| `core.mesh.k8s.httproute` | `HTTPRoute` (`name`, `namespace`, `parent_refs: List<ParentReference>`, `hostnames`, `rules: List<HttpRouteRule>`), `HttpRouteRule` (`name`, `matches: List<HttpRouteMatch>`, `filters: List<HttpRouteFilter>`, `backend_refs: List<HttpBackendRef>`, `timeouts: Maybe<HttpTimeouts>`, `session_persistence: Maybe<SessionPersistence>`), `PathMatchType` (`Exact`, `PathPrefix`, `RegularExpression`), `HeaderMatchType` (`HExact`, `HRegularExpression`), `HttpPathModifier` (`ReplaceFullPath(Text)`, `ReplacePrefixMatch(Text)`), `SessionType` (`Cookie`, `HeaderStrategy`) |
| `core.mesh.k8s.tlsroute` | `TLSRoute` (`name`, `namespace`, `parent_refs: List<ParentReference>`, `hostnames`, `rules: List<TlsRouteRule>`), `TlsRouteRule` (`name`, `backend_refs: List<TlsBackendRef>`), `TlsBackendRef` (`group`, `kind`, `name`, `namespace`, `port`, `weight`) |

#### Keenam varian `HttpRouteFilter` (`core.mesh.k8s.httproute`) {#all-six-httproutefilter-variants-core-mesh-k8s-httproute}

| Varian | Field publik |
| --- | --- |
| `RequestHeaderModifier` | `set: List<(Text, Text)>`, `add: List<(Text, Text)>`, `remove: List<Text>` |
| `ResponseHeaderModifier` | `set: List<(Text, Text)>`, `add: List<(Text, Text)>`, `remove: List<Text>` |
| `RequestRedirect` | `scheme: Maybe<Text>`, `hostname: Maybe<Text>`, `path: Maybe<HttpPathModifier>`, `port: Maybe<UInt16>`, `status_code: Maybe<UInt16>` |
| `RequestMirror` | `backend: HttpBackendRef`, `percent: Maybe<UInt32>` |
| `URLRewrite` | `hostname: Maybe<Text>`, `path: Maybe<HttpPathModifier>` |
| `ExtensionRef` | `group: Text`, `kind: Text`, `name: Text` |

## Status {#status}

| Submodul | Status | Rangkaian kesesuaian |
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

## Lihat juga {#see-also}

- [`core.net`](./net.md) — transpor klien TCP, TLS 1.3, dan HTTP/1.1 yang digunakan oleh `core.mesh`.
- [`core.net.http2`](./http2.md) — pembingkaian HTTP/2 dan kodek HPACK yang menopang `AdsClient`.
- [`core.protobuf`](./protobuf.md) — kodek kawat protobuf Verum murni yang digunakan oleh pengodean/pendekodean xDS v3.
- [`core.security`](./security.md) — primitif SPIFFE/X.509 dan TLS untuk identitas mesh mTLS.
- [`core.async`](./async.md) — `AsyncIterator`, `Stream`, dan `CancellationToken` yang menggerakkan `WatchStream<T>`.
