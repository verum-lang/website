---
sidebar_position: 40
title: "mesh — 服务网格集成"
description: "纯 Verum 服务网格集成 — 基于 HTTP/2 + protobuf 的 Envoy xDS v3 聚合发现服务（SotW 与 Delta），以及基于 HTTP/1.1 + TLS + JSON 的 Kubernetes REST 与 Gateway API CRD 客户端。"
status: partial
status_detail: "core-tests/mesh 中全部 9 个子模块（xds.error、xds.types、xds.resources、xds.client、k8s.config、k8s.gateway、k8s.httproute、k8s.client 与 k8s.tlsroute）的纯数据类型、构建器、错误 ADT 及补丁/配置模型均已通过解释器一致性测试；实时 gRPC/HTTP 控制平面流与原生 AOT 对等性另行追踪。"
locale: "zh"
canonicalId: "stdlib/mesh"
canonicalSha256: "d82cb55e84de44ee"
slug: "/zh/docs/stdlib/mesh"
---

# `core.mesh` — 服务网格集成 {#core-mesh-service-mesh-integration}

**层级：**Ring 5（纯数据类型属于 `domain` 层）与 Ring 5.5（`core.mesh.xds.client` 与 `core.mesh.k8s` 属于 `integration-client` 层）· **挂载：**`mount core.mesh.xds.*;` 或 `mount core.mesh.k8s.*;`

`core.mesh` 直接基于 `core.net`、`core.protobuf` 与 `core.encoding.json` 提供纯 Verum 无代理（proxyless）服务网格原语，零 C/C++ 客户端垫片：

- **`core.mesh.xds`** — Envoy xDS v3 聚合发现服务（ADS）客户端，通过双向 gRPC/HTTP/2 同时支持世界状态（State-of-the-World，SotW，`StreamAggregatedResources`）与增量（Delta，`DeltaAggregatedResources`）两种模式，并提供 LDS、CDS、RDS 与 EDS 资源的类型化视图。
- **`core.mesh.k8s`** — 通用资源的 Kubernetes API-server REST 客户端（`list`、`get`、`create`、`patch`、`delete`、`watch`），支持 kubeconfig 与集群内认证以及类型化的 Gateway API 模式（v1 上的 `Gateway`、`GatewayClass`、`HTTPRoute`，以及 `v1alpha2` 上的实验性 `TLSRoute`）。

## 选择网格 API {#choosing-a-mesh-api}

| 需求 | 使用 | 模块 |
| --- | --- | --- |
| 订阅 Envoy xDS v3 控制平面（SotW 或 Delta ADS）以获取 LDS/CDS/RDS/EDS | `AdsClient`、`AdsConfig`、`Node`、`DiscoveryEvent`、`ParsedResource` | `core.mesh.xds` |
| 管理 Kubernetes API-server 资源（`list`、`get`、`create`、`patch`、`delete`、`watch`） | `K8sClient`、`K8sConfig`、kubeconfig / 集群内认证 | `core.mesh.k8s` |
| 建模并调谐 Kubernetes Gateway API 路由 CRD | `Gateway`、`GatewayClass`、`HTTPRoute`、`TLSRoute` | `core.mesh.k8s.{gateway, httproute, tlsroute}` |
| 进程内上游连接池、健康检查、负载均衡器、熔断器与限流器 | [`core.net.proxy`](./proxy) | 数据平面韧性工具包 |
| xDS 之下的直接 HTTP/2 帧/HPACK 或 protobuf 线格式编码 | [`core.net.http2`](./http2) 或 [`core.protobuf`](./protobuf) | 底层线协议模块 |

## `core.mesh.xds` — Envoy xDS v3 ADS {#core-mesh-xds-envoy-xds-v3-ads}

`mount core.mesh.xds.*;` 重导出了 `XdsError`、`TypeUrl`、`ResourceName`、`Node`（`XdsNode`）、`AdsAuth`、`AdsConfig`、`Listener`（`XdsListener`）、`Cluster`、`RouteConfiguration`、`ClusterLoadAssignment`、`XdsResource`、`ParsedResource`、`AdsClient`、`Subscription`（`XdsSubscription`）、`DiscoveryResponse`、`DiscoveryDelta` 与 `DiscoveryEvent`。

### 纯 xDS 节点与配置构建器（无需控制平面即可运行） {#pure-xds-config}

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

### 快速开始：连接、订阅与发现循环 {#quick-start-connect-subscribe-and-discovery-loop}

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

### `core.mesh.xds.types` API 参考 {#core-mesh-xds-types-api-reference}

| 类型 | 常量 / 变体 / 方法 |
| --- | --- |
| `TypeUrl` | `LISTENER`（`type.googleapis.com/envoy.config.listener.v3.Listener`）、`CLUSTER`（`...cluster.v3.Cluster`）、`ROUTE_CONFIGURATION`（`...route.v3.RouteConfiguration`）、`CLUSTER_LOAD_ASSIGNMENT`（`...endpoint.v3.ClusterLoadAssignment`）、`SECRET`（`...tls.v3.Secret`）、`SCOPED_ROUTE_CONFIGURATION`（`...route.v3.ScopedRouteConfiguration`）、`VIRTUAL_HOST`（`...route.v3.VirtualHost`）、`RUNTIME`（`...runtime.v3.Runtime`）；`new(url: Text)`、`value(&self) -> &Text` |
| `ResourceName` | `new(name: Text)`、`value(&self) -> &Text`、`xdstp(authority: &Text, type_: &Text, path: &Text) -> ResourceName`（格式化为 `xdstp://<authority>/<type>/<path>`） |
| `XdsNode`（`Node`） | 公开字段 `id`、`cluster`、`locality_region`、`locality_zone`、`locality_subzone`、`user_agent_name`（`"verum-xds"`）、`user_agent_version`（`"0.1"`）、`metadata_json`（`"{}"`）；构建器 `new(id, cluster)`、`with_locality(region, zone, subzone)`、`with_user_agent(name, version)`、`with_metadata_json(json)` |
| `AdsAuth` | `None`（除非采用 `https://` 或 `grpcs://` 方案，否则为明文）、`MutualTls { cert_chain_pem, private_key_pem, ca_bundle_pem }`（强制使用带客户端身份与 ALPN `h2` 的 TLS）、`Bearer(Text)`（通过 HPACK 以从不索引方式发送 `authorization: Bearer ...`） |
| `AdsConfig` | 公开字段 `address`、`node`、`auth`（`AdsAuth.None`）、`use_delta`（`true`）、`initial_reconnect_backoff`（`500 ms`）、`max_reconnect_backoff`（`30 s`）、`keepalive_interval`（`15 s`）、`initial_request_timeout`（`30 s`）；构建器 `new(address, node)`、`with_auth`、`with_use_delta`、`with_keepalive` |

### `core.mesh.xds.error` API 参考 {#core-mesh-xds-error-api-reference}

`XdsError` 实现了 `Display`、`Debug`、`PartialEq` 与 `Eq`：

| `XdsError` 变体 | 含义 |
| --- | --- |
| `ConnectionLost(Text)` | TCP/TLS/HTTP/2 传输断开、GOAWAY 或流重置 |
| `AuthFailed(Text)` | 认证或 TLS/mTLS 失败（`Display` 有意省略详情字符串，以避免泄露 mTLS/SPIFFE 预言机细节；`Debug` 予以保留） |
| `InvalidResource { type_url, reason }` | Protobuf 解码失败、`type_url` 不匹配或未知订阅句柄 |
| `Nack { message, detail }` | 来自控制平面的否定确认（NACK） |
| `OverLimit { limit }` | 响应超出资源数量（`65536`）或 gRPC 消息大小（`32 MiB`）上限 |
| `UnsupportedType(Text)` | 未处理的资源类型 URL |
| `Cancelled` | 流被调用方取消 |
| `Closed` | 流被对端干净关闭 |

### `core.mesh.xds.resources` API 参考 {#core-mesh-xds-resources-api-reference}

原始 protobuf 字节始终保留在 `XdsResource.raw_bytes` 上，以便透传不透明扩展。

| 类型 | 字段 / 变体 |
| --- | --- |
| `XdsResource` | `type_url: Text`、`name: Text`、`version: Text`、`raw_bytes: List<Byte>`、`parsed: ParsedResource` |
| `ParsedResource` | `L(XdsListener)`、`C(Cluster)`、`R(RouteConfiguration)`、`E(ClusterLoadAssignment)`、`Opaque` |
| `XdsListener`（`Listener`） | `name`、`address`、`port: UInt16`、`filter_chains: List<FilterChain>`、`use_original_dst: Bool`、`transparent: Bool`（`FilterChain` 携带 `name`、`server_names`、`transport_protocol`、`filters: List<NetworkFilter>`、`tls_context: Maybe<DownstreamTlsContext>`） |
| `Cluster` | `name`、`type_: ClusterDiscoveryType`（`Static`、`StrictDns`、`LogicalDns`、`Eds`、`OriginalDst`）、`lb_policy: LbPolicy`（`RoundRobin`、`LeastRequest`、`Random`、`Maglev`、`RingHash`、`ClusterProvided`）、`connect_timeout: Duration`、`tls_context: Maybe<UpstreamTlsContext>`、`http2_options: Maybe<Http2Options>` |
| `RouteConfiguration` | `name`、`virtual_hosts: List<VirtualHost>`（`VirtualHost` 持有 `name`、`domains`、`routes: List<Route>`、`require_tls`；`Route` 持有 `match_: RouteMatch` [`Prefix`、`Path`、`RegexMatch`、`Connect`]、`action: RouteAction` [`ForwardCluster(Text)`、`WeightedClusters(List<WeightedCluster>)`、`Redirect(Text)`、`DirectResponse { code, body }`]、`metadata_json`） |
| `ClusterLoadAssignment` | `cluster_name`、`endpoints: List<LocalityLbEndpoints>`（`region`、`zone`、`sub_zone`、`priority`、`lb_weight`、`endpoints: List<LbEndpoint>`，含 `address`、`port`、`weight`、`health_status: HealthStatus` [`Unknown`、`Healthy`、`Unhealthy`、`Draining`、`Degraded`]） |

### `core.mesh.xds.client` API 参考 {#core-mesh-xds-client-api-reference}

| 类型 / 方法 | 签名 | 行为 |
| --- | --- | --- |
| `AdsClient.connect` | `async fn(config: AdsConfig) -> Result<AdsClient, XdsError>` | 拨号建立 TCP/TLS 连接、执行 HTTP/2 preface + SETTINGS 握手并打开双向 ADS 流 |
| `AdsClient.subscribe` | `async fn(&self, type_url: TypeUrl, resource_names: &[ResourceName]) -> Result<XdsSubscription, XdsError>` | 订阅 `type_url`（空切片表示通配符） |
| `AdsClient.update_watch` | `async fn(&self, subscription: &XdsSubscription, resource_names: &[ResourceName]) -> Result<(), XdsError>` | 替换监视集合（在 Delta 模式下计算增量添加/移除） |
| `AdsClient.unsubscribe` | `async fn(&self, subscription: XdsSubscription) -> Result<(), XdsError>` | 取消活动监视 |
| `AdsClient.next_response` | `async fn(&self) -> Result<DiscoveryEvent, XdsError>` | 读取并解码下一条 SotW 或 Delta 消息 |
| `AdsClient.ack` | `async fn(&self, type_url: TypeUrl, version: &Text, nonce: &Text) -> Result<(), XdsError>` | 确认（ACK）发现响应 |
| `AdsClient.nack` | `async fn(&self, type_url: TypeUrl, version: &Text, nonce: &Text, reason: &Text) -> Result<(), XdsError>` | 附带错误详情拒绝（NACK）发现响应 |
| `AdsClient.close` | `async fn(&self) -> Result<(), XdsError>` | 半关闭流并发送 HTTP/2 `GOAWAY` |
| `DiscoveryEvent` | `Sotw(DiscoveryResponse)`、`Delta(DiscoveryDelta)`、`Reconnected { at: Instant }`、`Disconnected(Text)` | 统一事件流类型 |

## `core.mesh.k8s` — Kubernetes REST + Gateway API CRD {#core-mesh-k8s-kubernetes-rest-gateway-api-crds}

`mount core.mesh.k8s.*;` 重导出了 `KubeConfig`、`ClusterEndpoint`、`AuthInfo`、`KubeConfigError`、`KubeClient`、`KubeError`、`K8sJsonResource`、`ListOptions`、`WatchEvent`、`Patch`、`Gateway`、`GatewayClass`、`Listener`（`K8sListener`）、`ListenerAddress`、`ListenerTls`、`HTTPRoute`、`HttpRouteRule`、`HttpRouteMatch`、`HttpBackendRef`、`TLSRoute` 与 `TlsRouteRule`。（`WatchStream<T>` 位于 `core.mesh.k8s.client`；`HttpRouteFilter` 及配套路由类型位于 `core.mesh.k8s.httproute`。）

### 客户端引导、监视与服务端应用 {#client-bootstrap-watch-and-server-side-apply}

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

    // 服务端应用补丁：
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

### 配置与认证（`core.mesh.k8s.config`） {#configuration-and-authentication-core-mesh-k8s-config}

| 类型 | API / 变体 | 说明 |
| --- | --- | --- |
| `KubeConfig` | `async load_default() -> Result<KubeConfig, KubeConfigError>`（`$KUBECONFIG` → `~/.kube/config` → 集群内服务账号）、`async load_context(&path, &context)`、`from_endpoint(cluster, auth)`、`with_namespace(ns)`、`cluster()`、`auth()`、`namespace()` | 以纯 Verum 解析 YAML 与 JSON 格式的 kubeconfig |
| `ClusterEndpoint` | `server: Text`、`ca_bundle_pem: Maybe<Text>`、`insecure_skip_verify: Bool` | 目标 API 服务器端点与 TLS 信任根 |
| `AuthInfo` | `Token(Text)`、`ClientCertificate { cert_pem, key_pem }`、`ExecPlugin { command, args, env_json }`、`InCluster` | `KubeClient.connect` 不会直接执行 `ExecPlugin` 二进制文件——而是返回 `KubeError.Unauthorized`，以便调用方在外部执行令牌交换 |
| `KubeConfigError` | `NotFound(Text)`、`InvalidYaml(Text)`、`ContextNotFound(Text)`、`NoAuth(Text)`、`IoFailure(Text)`（`Display`、`Debug`、`PartialEq`、`Eq`） | 配置加载错误 |

### 客户端 CRUD、监视与错误（`core.mesh.k8s.client`） {#client-crud-watch-and-errors-core-mesh-k8s-client}

| 类型 / 协议 | API / 变体 |
| --- | --- |
| `KubeError` | `NotFound(Text)`、`Unauthorized(Text)`、`Forbidden(Text)`、`Conflict(Text)`、`ServerError { status, message }`、`InvalidResource(Text)`、`RequestTimeout`、`RateLimited { retry_after: Duration }`、`BadApiResponse(Text)`、`Cancelled`（`Display`、`Debug`、`PartialEq`、`Eq`） |
| `K8sJsonResource` | 包含 `fn from_kube_json(value: JsonValue) -> Result<Self, KubeError>` 与 `fn to_kube_json(&self) -> JsonValue` 的协议。内置实现：`JsonValue`、`Text`、`GatewayClass`、`Gateway`、`HTTPRoute`、`TLSRoute`。 |
| `ListOptions` | `new()`、`with_labels(selector)`、`with_fields(selector)`、`with_resource_version(v)`、`with_limit(n: UInt32)`、`with_continue(token)`、`with_timeout(Duration)` |
| `Patch` | `StrategicMerge(Text)`（`application/strategic-merge-patch+json`）、`JsonMerge(Text)`（`application/merge-patch+json`）、`JsonPatch(Text)`（`application/json-patch+json`）、`Apply { field_manager, body }`（`application/apply-patch+yaml` 且 `force=true`） |
| `WatchEvent<T>` | `Added(T)`、`Modified(T)`、`Deleted(T)`、`Bookmark { resource_version }`、`Expired(Text)`（HTTP 410）、`StreamError(KubeError)` |
| `WatchStream<T>` | 基于 HTTP/1.1 的流式 NDJSON（原始或分块传输，8 MiB 行上限），同时实现 `AsyncIterator<Item = WatchEvent<T>>`（使用 `.next().await`）与非阻塞 `Stream<Item = WatchEvent<T>>` |
| `KubeClient` | `async connect(config)`、`namespace(&self) -> &Maybe<Text>`、`async list<T: K8sJsonResource>(api_version, resource, namespace, options)`、`async get<T: K8sJsonResource>(api_version, resource, namespace, name)`、`async create<T: K8sJsonResource>(api_version, resource, namespace, body)`、`async patch<T: K8sJsonResource>(api_version, resource, namespace, name, patch)`、`async delete(api_version, resource, namespace, name)`、`watch<T: K8sJsonResource>(api_version, resource, namespace, options, token) -> WatchStream<T>`、`async close(&self)` |

### Gateway API CRD 模式（`gateway`、`httproute`、`tlsroute`） {#gateway-api-v1-crd-schemas-gateway-httproute-tlsroute}

`GatewayClass`、`Gateway` 与 `HTTPRoute` 面向 Gateway API `v1`；`TLSRoute` 面向实验性的 `gateway.networking.k8s.io/v1alpha2` 模式。

| 子模块 | 类型与变体 |
| --- | --- |
| `core.mesh.k8s.gateway` | `GatewayClass`（`name`、`controller_name`、`parameters_ref: Maybe<ParametersRef>`）、`Gateway`（`name`、`namespace`、`gateway_class_name`、`listeners: List<K8sListener>`、`addresses: List<ListenerAddress>`）、`K8sListener`（`Listener`：`name`、`port`、`protocol: ListenerProtocol` [`Http`、`Https`、`Tcp`、`Tls`、`Udp`、`Grpc`]、`hostname`、`tls: Maybe<ListenerTls>`、`allowed_routes: AllowedRoutes`）、`ListenerTls`（`mode: TlsMode` [`Terminate`、`Passthrough`]、`certificate_refs: List<SecretObjectReference>`）、`AddressType`（`IPAddress`、`Hostname`、`NamedAddress`）、`FromNamespaces`（`All`、`Selector(Text)`、`Same`）、`RouteGroupKind` |
| `core.mesh.k8s.httproute` | `HTTPRoute`（`name`、`namespace`、`parent_refs: List<ParentReference>`、`hostnames`、`rules: List<HttpRouteRule>`）、`HttpRouteRule`（`name`、`matches: List<HttpRouteMatch>`、`filters: List<HttpRouteFilter>`、`backend_refs: List<HttpBackendRef>`、`timeouts: Maybe<HttpTimeouts>`、`session_persistence: Maybe<SessionPersistence>`）、`PathMatchType`（`Exact`、`PathPrefix`、`RegularExpression`）、`HeaderMatchType`（`HExact`、`HRegularExpression`）、`HttpPathModifier`（`ReplaceFullPath(Text)`、`ReplacePrefixMatch(Text)`）、`SessionType`（`Cookie`、`HeaderStrategy`） |
| `core.mesh.k8s.tlsroute` | `TLSRoute`（`name`、`namespace`、`parent_refs: List<ParentReference>`、`hostnames`、`rules: List<TlsRouteRule>`）、`TlsRouteRule`（`name`、`backend_refs: List<TlsBackendRef>`）、`TlsBackendRef`（`group`、`kind`、`name`、`namespace`、`port`、`weight`） |

#### 全部六种 `HttpRouteFilter` 变体（`core.mesh.k8s.httproute`） {#all-six-httproutefilter-variants-core-mesh-k8s-httproute}

| 变体 | 公开字段 |
| --- | --- |
| `RequestHeaderModifier` | `set: List<(Text, Text)>`、`add: List<(Text, Text)>`、`remove: List<Text>` |
| `ResponseHeaderModifier` | `set: List<(Text, Text)>`、`add: List<(Text, Text)>`、`remove: List<Text>` |
| `RequestRedirect` | `scheme: Maybe<Text>`、`hostname: Maybe<Text>`、`path: Maybe<HttpPathModifier>`、`port: Maybe<UInt16>`、`status_code: Maybe<UInt16>` |
| `RequestMirror` | `backend: HttpBackendRef`、`percent: Maybe<UInt32>` |
| `URLRewrite` | `hostname: Maybe<Text>`、`path: Maybe<HttpPathModifier>` |
| `ExtensionRef` | `group: Text`、`kind: Text`、`name: Text` |

## 状态 {#status}

| 子模块 | 状态 | 一致性测试套件 |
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

## 另请参阅 {#see-also}

- [`core.net`](/zh/docs/stdlib/net) — 供 `core.mesh` 使用的 TCP、TLS 1.3 与 HTTP/1.1 客户端传输。
- [`core.net.http2`](/zh/docs/stdlib/http2) — 支撑 `AdsClient` 的 HTTP/2 成帧与 HPACK 编解码器。
- [`core.protobuf`](/zh/docs/stdlib/protobuf) — 用于 xDS v3 编解码的纯 Verum protobuf 线协议编解码器。
- [`core.security`](/zh/docs/stdlib/security) — 用于 mTLS 服务网格身份的 SPIFFE/X.509 与 TLS 原语。
- [`core.async`](/zh/docs/stdlib/async) — 驱动 `WatchStream<T>` 的 `AsyncIterator`、`Stream` 与 `CancellationToken`。
