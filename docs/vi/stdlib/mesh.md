---
sidebar_position: 40
title: mesh
description: "Tích hợp lưới dịch vụ thuần Verum — Envoy xDS v3 Aggregated Discovery Service (SotW và Delta) qua HTTP/2 + protobuf, và máy khách Kubernetes REST + Gateway API CRD qua HTTP/1.1 + TLS + JSON."
status: partial
status_detail: "Các kiểm thử tuân thủ trên trình thông dịch vượt qua trên toàn bộ 9 mô-đun con trong core-tests/mesh (xds.error, xds.types, xds.resources, xds.client, k8s.config, k8s.gateway, k8s.httproute, k8s.client và k8s.tlsroute) đối với các kiểu dữ liệu thuần, bộ dựng, ADT lỗi và mô hình bản vá/cấu hình; luồng mặt phẳng điều khiển gRPC/HTTP trực tiếp và mức tương đương AOT gốc được theo dõi riêng."
locale: "vi"
canonicalId: "stdlib/mesh"
canonicalSha256: "d82cb55e84de44ee"
slug: "/vi/docs/stdlib/mesh"
---

# `core.mesh` — tích hợp lưới dịch vụ {#core-mesh-service-mesh-integration}

**Tầng:** Vòng 5 (`domain` cho các kiểu dữ liệu thuần) và Vòng 5.5 (`integration-client` cho `core.mesh.xds.client` và `core.mesh.k8s`) · **Gắn kết:** `mount core.mesh.xds.*;` hoặc `mount core.mesh.k8s.*;`

`core.mesh` cung cấp các phần tử gốc lưới dịch vụ không proxy thuần Verum được xây dựng trực tiếp trên `core.net`, `core.protobuf` và `core.encoding.json` mà không dùng shim máy khách C/C++:

- **`core.mesh.xds`** — Máy khách Envoy xDS v3 Aggregated Discovery Service (ADS) hỗ trợ cả chế độ State-of-the-World (`StreamAggregatedResources`) lẫn Delta (`DeltaAggregatedResources`) qua gRPC/HTTP/2 hai chiều, với các khung nhìn định kiểu cho tài nguyên LDS, CDS, RDS và EDS.
- **`core.mesh.k8s`** — Máy khách REST API-server Kubernetes tổng quát theo tài nguyên (`list`, `get`, `create`, `patch`, `delete`, `watch`) kèm xác thực kubeconfig và trong cụm, cùng các lược đồ Gateway API định kiểu (`Gateway`, `GatewayClass`, `HTTPRoute` trên v1, và `TLSRoute` thử nghiệm trên `v1alpha2`).

## Chọn API lưới dịch vụ {#choosing-a-mesh-api}

| Nhu cầu | Sử dụng | Mô-đun |
| --- | --- | --- |
| Đăng ký theo dõi mặt phẳng điều khiển Envoy xDS v3 (SotW hoặc Delta ADS) cho LDS/CDS/RDS/EDS | `AdsClient`, `AdsConfig`, `Node`, `DiscoveryEvent`, `ParsedResource` | `core.mesh.xds` |
| Quản lý tài nguyên máy chủ API Kubernetes (`list`, `get`, `create`, `patch`, `delete`, `watch`) | `K8sClient`, `K8sConfig`, xác thực kubeconfig / trong cụm | `core.mesh.k8s` |
| Mô hình hóa và đối soát các CRD định tuyến Kubernetes Gateway API | `Gateway`, `GatewayClass`, `HTTPRoute`, `TLSRoute` | `core.mesh.k8s.{gateway, httproute, tlsroute}` |
| Các nhóm upstream trong tiến trình, kiểm tra sức khỏe, bộ cân bằng tải, bộ ngắt mạch và bộ giới hạn tốc độ | [`core.net.proxy`](./proxy) | Bộ công cụ khả năng chịu lỗi mặt phẳng dữ liệu |
| Tạo khung HTTP/2 / HPACK trực tiếp hoặc mã hóa đường dây protobuf bên dưới xDS | [`core.net.http2`](./http2) hoặc [`core.protobuf`](./protobuf) | Các mô-đun đường dây tầng thấp hơn |

## `core.mesh.xds` — Envoy xDS v3 ADS {#core-mesh-xds-envoy-xds-v3-ads}

`mount core.mesh.xds.*;` tái xuất `XdsError`, `TypeUrl`, `ResourceName`, `Node` (`XdsNode`), `AdsAuth`, `AdsConfig`, `Listener` (`XdsListener`), `Cluster`, `RouteConfiguration`, `ClusterLoadAssignment`, `XdsResource`, `ParsedResource`, `AdsClient`, `Subscription` (`XdsSubscription`), `DiscoveryResponse`, `DiscoveryDelta` và `DiscoveryEvent`.

### Trình dựng nút và cấu hình xDS thuần (chạy được không cần mặt phẳng điều khiển) {#pure-xds-config}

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

### Bắt đầu nhanh: kết nối, đăng ký và vòng lặp khám phá {#quick-start-connect-subscribe-and-discovery-loop}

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

### Tham chiếu API `core.mesh.xds.types` {#core-mesh-xds-types-api-reference}

| Kiểu | Hằng số / Biến thể / Phương thức |
| --- | --- |
| `TypeUrl` | `LISTENER` (`type.googleapis.com/envoy.config.listener.v3.Listener`), `CLUSTER` (`...cluster.v3.Cluster`), `ROUTE_CONFIGURATION` (`...route.v3.RouteConfiguration`), `CLUSTER_LOAD_ASSIGNMENT` (`...endpoint.v3.ClusterLoadAssignment`), `SECRET` (`...tls.v3.Secret`), `SCOPED_ROUTE_CONFIGURATION` (`...route.v3.ScopedRouteConfiguration`), `VIRTUAL_HOST` (`...route.v3.VirtualHost`), `RUNTIME` (`...runtime.v3.Runtime`); `new(url: Text)`, `value(&self) -> &Text` |
| `ResourceName` | `new(name: Text)`, `value(&self) -> &Text`, `xdstp(authority: &Text, type_: &Text, path: &Text) -> ResourceName` (định dạng `xdstp://<authority>/<type>/<path>`) |
| `XdsNode` (`Node`) | Các trường công khai `id`, `cluster`, `locality_region`, `locality_zone`, `locality_subzone`, `user_agent_name` (`"verum-xds"`), `user_agent_version` (`"0.1"`), `metadata_json` (`"{}"`); bộ dựng `new(id, cluster)`, `with_locality(region, zone, subzone)`, `with_user_agent(name, version)`, `with_metadata_json(json)` |
| `AdsAuth` | `None` (văn bản thuần trừ khi dùng lược đồ `https://` hoặc `grpcs://`), `MutualTls { cert_chain_pem, private_key_pem, ca_bundle_pem }` (cưỡng chế TLS kèm danh tính máy khách và ALPN `h2`), `Bearer(Text)` (gửi `authorization: Bearer ...` dạng never-indexed qua HPACK) |
| `AdsConfig` | Các trường công khai `address`, `node`, `auth` (`AdsAuth.None`), `use_delta` (`true`), `initial_reconnect_backoff` (`500 ms`), `max_reconnect_backoff` (`30 s`), `keepalive_interval` (`15 s`), `initial_request_timeout` (`30 s`); bộ dựng `new(address, node)`, `with_auth`, `with_use_delta`, `with_keepalive` |

### Tham chiếu API `core.mesh.xds.error` {#core-mesh-xds-error-api-reference}

`XdsError` triển khai `Display`, `Debug`, `PartialEq` và `Eq`:

| Biến thể `XdsError` | Ý nghĩa |
| --- | --- |
| `ConnectionLost(Text)` | Mất giao vận TCP/TLS/HTTP/2, GOAWAY hoặc đặt lại luồng |
| `AuthFailed(Text)` | Lỗi xác thực hoặc TLS/mTLS (`Display` cố ý lược bỏ chuỗi chi tiết để tránh rò rỉ thông tin oracle mTLS/SPIFFE; `Debug` giữ lại chuỗi này) |
| `InvalidResource { type_url, reason }` | Lỗi giải mã Protobuf, không khớp `type_url`, hoặc tay cầm đăng ký không xác định |
| `Nack { message, detail }` | Phản hồi từ chối (NACK) từ mặt phẳng điều khiển |
| `OverLimit { limit }` | Phản hồi vượt quá giới hạn số lượng tài nguyên (`65536`) hoặc kích thước thông điệp gRPC (`32 MiB`) |
| `UnsupportedType(Text)` | URL kiểu tài nguyên chưa được xử lý |
| `Cancelled` | Luồng bị hủy bởi bên gọi |
| `Closed` | Luồng được đóng sạch bởi đầu bên kia |

### Tham chiếu API `core.mesh.xds.resources` {#core-mesh-xds-resources-api-reference}

Các byte protobuf thô luôn được bảo toàn trên `XdsResource.raw_bytes` để truyền xuyên suốt các phần mở rộng mờ.

| Kiểu | Trường / Biến thể |
| --- | --- |
| `XdsResource` | `type_url: Text`, `name: Text`, `version: Text`, `raw_bytes: List<Byte>`, `parsed: ParsedResource` |
| `ParsedResource` | `L(XdsListener)`, `C(Cluster)`, `R(RouteConfiguration)`, `E(ClusterLoadAssignment)`, `Opaque` |
| `XdsListener` (`Listener`) | `name`, `address`, `port: UInt16`, `filter_chains: List<FilterChain>`, `use_original_dst: Bool`, `transparent: Bool` (`FilterChain` mang `name`, `server_names`, `transport_protocol`, `filters: List<NetworkFilter>`, `tls_context: Maybe<DownstreamTlsContext>`) |
| `Cluster` | `name`, `type_: ClusterDiscoveryType` (`Static`, `StrictDns`, `LogicalDns`, `Eds`, `OriginalDst`), `lb_policy: LbPolicy` (`RoundRobin`, `LeastRequest`, `Random`, `Maglev`, `RingHash`, `ClusterProvided`), `connect_timeout: Duration`, `tls_context: Maybe<UpstreamTlsContext>`, `http2_options: Maybe<Http2Options>` |
| `RouteConfiguration` | `name`, `virtual_hosts: List<VirtualHost>` (`VirtualHost` giữ `name`, `domains`, `routes: List<Route>`, `require_tls`; `Route` giữ `match_: RouteMatch` [`Prefix`, `Path`, `RegexMatch`, `Connect`], `action: RouteAction` [`ForwardCluster(Text)`, `WeightedClusters(List<WeightedCluster>)`, `Redirect(Text)`, `DirectResponse { code, body }`], `metadata_json`) |
| `ClusterLoadAssignment` | `cluster_name`, `endpoints: List<LocalityLbEndpoints>` (`region`, `zone`, `sub_zone`, `priority`, `lb_weight`, `endpoints: List<LbEndpoint>` với `address`, `port`, `weight`, `health_status: HealthStatus` [`Unknown`, `Healthy`, `Unhealthy`, `Draining`, `Degraded`]) |

### Tham chiếu API `core.mesh.xds.client` {#core-mesh-xds-client-api-reference}

| Kiểu / Phương thức | Chữ ký | Hành vi |
| --- | --- | --- |
| `AdsClient.connect` | `async fn(config: AdsConfig) -> Result<AdsClient, XdsError>` | Quay số TCP/TLS, thực hiện lời chào mở đầu HTTP/2 + bắt tay SETTINGS và mở luồng ADS hai chiều |
| `AdsClient.subscribe` | `async fn(&self, type_url: TypeUrl, resource_names: &[ResourceName]) -> Result<XdsSubscription, XdsError>` | Đăng ký `type_url` (lát cắt rỗng = ký tự đại diện wildcard) |
| `AdsClient.update_watch` | `async fn(&self, subscription: &XdsSubscription, resource_names: &[ResourceName]) -> Result<(), XdsError>` | Thay thế tập theo dõi (tính phần thêm/bớt delta ở chế độ Delta) |
| `AdsClient.unsubscribe` | `async fn(&self, subscription: XdsSubscription) -> Result<(), XdsError>` | Hủy một lượt theo dõi đang hoạt động |
| `AdsClient.next_response` | `async fn(&self) -> Result<DiscoveryEvent, XdsError>` | Đọc và giải mã thông điệp SotW hoặc Delta tiếp theo |
| `AdsClient.ack` | `async fn(&self, type_url: TypeUrl, version: &Text, nonce: &Text) -> Result<(), XdsError>` | Xác nhận một phản hồi khám phá |
| `AdsClient.nack` | `async fn(&self, type_url: TypeUrl, version: &Text, nonce: &Text, reason: &Text) -> Result<(), XdsError>` | Từ chối một phản hồi khám phá kèm chi tiết lỗi |
| `AdsClient.close` | `async fn(&self) -> Result<(), XdsError>` | Đóng nửa luồng và gửi HTTP/2 `GOAWAY` |
| `DiscoveryEvent` | `Sotw(DiscoveryResponse)`, `Delta(DiscoveryDelta)`, `Reconnected { at: Instant }`, `Disconnected(Text)` | Kiểu luồng sự kiện hợp nhất |

## `core.mesh.k8s` — Kubernetes REST + Gateway API CRDs {#core-mesh-k8s-kubernetes-rest-gateway-api-crds}

`mount core.mesh.k8s.*;` tái xuất `KubeConfig`, `ClusterEndpoint`, `AuthInfo`, `KubeConfigError`, `KubeClient`, `KubeError`, `K8sJsonResource`, `ListOptions`, `WatchEvent`, `Patch`, `Gateway`, `GatewayClass`, `Listener` (`K8sListener`), `ListenerAddress`, `ListenerTls`, `HTTPRoute`, `HttpRouteRule`, `HttpRouteMatch`, `HttpBackendRef`, `TLSRoute` và `TlsRouteRule`. (`WatchStream<T>` nằm trong `core.mesh.k8s.client`; `HttpRouteFilter` và các kiểu route đi kèm nằm trong `core.mesh.k8s.httproute`.)

### Khởi tạo máy khách, theo dõi và áp dụng phía máy chủ {#client-bootstrap-watch-and-server-side-apply}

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

    // Bản vá Server-Side Apply:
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

### Cấu hình và xác thực (`core.mesh.k8s.config`) {#configuration-and-authentication-core-mesh-k8s-config}

| Kiểu | API / Biến thể | Ghi chú |
| --- | --- | --- |
| `KubeConfig` | `async load_default() -> Result<KubeConfig, KubeConfigError>` (`$KUBECONFIG` → `~/.kube/config` → tài khoản dịch vụ trong cụm), `async load_context(&path, &context)`, `from_endpoint(cluster, auth)`, `with_namespace(ns)`, `cluster()`, `auth()`, `namespace()` | Phân tích cú pháp kubeconfig YAML và JSON bằng Verum thuần túy |
| `ClusterEndpoint` | `server: Text`, `ca_bundle_pem: Maybe<Text>`, `insecure_skip_verify: Bool` | Điểm cuối API server đích và chuỗi tin cậy TLS |
| `AuthInfo` | `Token(Text)`, `ClientCertificate { cert_pem, key_pem }`, `ExecPlugin { command, args, env_json }`, `InCluster` | `KubeClient.connect` không trực tiếp chạy các tệp nhị phân `ExecPlugin` — nó trả về `KubeError.Unauthorized` để bên gọi thực hiện trao đổi token bên ngoài |
| `KubeConfigError` | `NotFound(Text)`, `InvalidYaml(Text)`, `ContextNotFound(Text)`, `NoAuth(Text)`, `IoFailure(Text)` (`Display`, `Debug`, `PartialEq`, `Eq`) | Các lỗi nạp cấu hình |

### CRUD máy khách, theo dõi và lỗi (`core.mesh.k8s.client`) {#client-crud-watch-and-errors-core-mesh-k8s-client}

| Kiểu / Giao thức | API / Biến thể |
| --- | --- |
| `KubeError` | `NotFound(Text)`, `Unauthorized(Text)`, `Forbidden(Text)`, `Conflict(Text)`, `ServerError { status, message }`, `InvalidResource(Text)`, `RequestTimeout`, `RateLimited { retry_after: Duration }`, `BadApiResponse(Text)`, `Cancelled` (`Display`, `Debug`, `PartialEq`, `Eq`) |
| `K8sJsonResource` | Giao thức với `fn from_kube_json(value: JsonValue) -> Result<Self, KubeError>` và `fn to_kube_json(&self) -> JsonValue`. Triển khai dựng sẵn: `JsonValue`, `Text`, `GatewayClass`, `Gateway`, `HTTPRoute`, `TLSRoute`. |
| `ListOptions` | `new()`, `with_labels(selector)`, `with_fields(selector)`, `with_resource_version(v)`, `with_limit(n: UInt32)`, `with_continue(token)`, `with_timeout(Duration)` |
| `Patch` | `StrategicMerge(Text)` (`application/strategic-merge-patch+json`), `JsonMerge(Text)` (`application/merge-patch+json`), `JsonPatch(Text)` (`application/json-patch+json`), `Apply { field_manager, body }` (`application/apply-patch+yaml` với `force=true`) |
| `WatchEvent<T>` | `Added(T)`, `Modified(T)`, `Deleted(T)`, `Bookmark { resource_version }`, `Expired(Text)` (HTTP 410), `StreamError(KubeError)` |
| `WatchStream<T>` | Truyền phát NDJSON qua HTTP/1.1 (thô hoặc phân khối chunked, giới hạn dòng 8 MiB) triển khai `AsyncIterator<Item = WatchEvent<T>>` (dùng `.next().await`) và `Stream<Item = WatchEvent<T>>` không chặn |
| `KubeClient` | `async connect(config)`, `namespace(&self) -> &Maybe<Text>`, `async list<T: K8sJsonResource>(api_version, resource, namespace, options)`, `async get<T: K8sJsonResource>(api_version, resource, namespace, name)`, `async create<T: K8sJsonResource>(api_version, resource, namespace, body)`, `async patch<T: K8sJsonResource>(api_version, resource, namespace, name, patch)`, `async delete(api_version, resource, namespace, name)`, `watch<T: K8sJsonResource>(api_version, resource, namespace, options, token) -> WatchStream<T>`, `async close(&self)` |

### Lược đồ Gateway API CRD (`gateway`, `httproute`, `tlsroute`) {#gateway-api-v1-crd-schemas-gateway-httproute-tlsroute}

`GatewayClass`, `Gateway` và `HTTPRoute` hướng tới Gateway API `v1`; `TLSRoute` hướng tới lược đồ thử nghiệm `gateway.networking.k8s.io/v1alpha2`.

| Mô-đun con | Kiểu & Biến thể |
| --- | --- |
| `core.mesh.k8s.gateway` | `GatewayClass` (`name`, `controller_name`, `parameters_ref: Maybe<ParametersRef>`), `Gateway` (`name`, `namespace`, `gateway_class_name`, `listeners: List<K8sListener>`, `addresses: List<ListenerAddress>`), `K8sListener` (`Listener`: `name`, `port`, `protocol: ListenerProtocol` [`Http`, `Https`, `Tcp`, `Tls`, `Udp`, `Grpc`], `hostname`, `tls: Maybe<ListenerTls>`, `allowed_routes: AllowedRoutes`), `ListenerTls` (`mode: TlsMode` [`Terminate`, `Passthrough`], `certificate_refs: List<SecretObjectReference>`), `AddressType` (`IPAddress`, `Hostname`, `NamedAddress`), `FromNamespaces` (`All`, `Selector(Text)`, `Same`), `RouteGroupKind` |
| `core.mesh.k8s.httproute` | `HTTPRoute` (`name`, `namespace`, `parent_refs: List<ParentReference>`, `hostnames`, `rules: List<HttpRouteRule>`), `HttpRouteRule` (`name`, `matches: List<HttpRouteMatch>`, `filters: List<HttpRouteFilter>`, `backend_refs: List<HttpBackendRef>`, `timeouts: Maybe<HttpTimeouts>`, `session_persistence: Maybe<SessionPersistence>`), `PathMatchType` (`Exact`, `PathPrefix`, `RegularExpression`), `HeaderMatchType` (`HExact`, `HRegularExpression`), `HttpPathModifier` (`ReplaceFullPath(Text)`, `ReplacePrefixMatch(Text)`), `SessionType` (`Cookie`, `HeaderStrategy`) |
| `core.mesh.k8s.tlsroute` | `TLSRoute` (`name`, `namespace`, `parent_refs: List<ParentReference>`, `hostnames`, `rules: List<TlsRouteRule>`), `TlsRouteRule` (`name`, `backend_refs: List<TlsBackendRef>`), `TlsBackendRef` (`group`, `kind`, `name`, `namespace`, `port`, `weight`) |

#### Toàn bộ sáu biến thể `HttpRouteFilter` (`core.mesh.k8s.httproute`) {#all-six-httproutefilter-variants-core-mesh-k8s-httproute}

| Biến thể | Trường công khai |
| --- | --- |
| `RequestHeaderModifier` | `set: List<(Text, Text)>`, `add: List<(Text, Text)>`, `remove: List<Text>` |
| `ResponseHeaderModifier` | `set: List<(Text, Text)>`, `add: List<(Text, Text)>`, `remove: List<Text>` |
| `RequestRedirect` | `scheme: Maybe<Text>`, `hostname: Maybe<Text>`, `path: Maybe<HttpPathModifier>`, `port: Maybe<UInt16>`, `status_code: Maybe<UInt16>` |
| `RequestMirror` | `backend: HttpBackendRef`, `percent: Maybe<UInt32>` |
| `URLRewrite` | `hostname: Maybe<Text>`, `path: Maybe<HttpPathModifier>` |
| `ExtensionRef` | `group: Text`, `kind: Text`, `name: Text` |

## Trạng thái {#status}

| Mô-đun con | Trạng thái | Bộ kiểm thử tuân thủ |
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

## Xem thêm {#see-also}

- [`core.net`](/vi/docs/stdlib/net) — các lớp giao vận máy khách TCP, TLS 1.3 và HTTP/1.1 được `core.mesh` sử dụng.
- [`core.net.http2`](/vi/docs/stdlib/http2) — đóng khung HTTP/2 và bộ mã hóa/giải mã HPACK làm nền cho `AdsClient`.
- [`core.protobuf`](/vi/docs/stdlib/protobuf) — bộ mã hóa/giải mã dây protobuf thuần Verum dùng cho mã hóa/giải mã xDS v3.
- [`core.security`](/vi/docs/stdlib/security) — các hàm gốc SPIFFE/X.509 và TLS cho danh tính lưới mTLS.
- [`core.async`](/vi/docs/stdlib/async) — `AsyncIterator`, `Stream` và `CancellationToken` điều khiển `WatchStream<T>`.
