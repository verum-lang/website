---
sidebar_position: 40
title: mesh
description: "純 Verum 服務網格整合 — 透過 HTTP/2 + protobuf 的 Envoy xDS v3 Aggregated Discovery Service（SotW 與 Delta），以及透過 HTTP/1.1 + TLS + JSON 的 Kubernetes REST 與 Gateway API CRD 用戶端。"
status: partial
status_detail: "core-tests/mesh 中全部 9 個子模組（xds.error、xds.types、xds.resources、xds.client、k8s.config、k8s.gateway、k8s.httproute、k8s.client 與 k8s.tlsroute）的純資料型別、建構器、錯誤 ADT 及修補／組態模型皆已通過直譯器一致性測試；即時 gRPC/HTTP 控制平面串流與原生 AOT 對等性另行追蹤。"
locale: "zh-tw"
canonicalId: "stdlib/mesh"
canonicalSha256: "d82cb55e84de44ee"
slug: "/zh-tw/docs/stdlib/mesh"
---

# `core.mesh` — 服務網格整合 {#core-mesh-service-mesh-integration}

**層級：** Ring 5（純資料型別為 `domain`）與 Ring 5.5（`core.mesh.xds.client` 與 `core.mesh.k8s` 為 `integration-client`） · **掛載：** `mount core.mesh.xds.*;` 或 `mount core.mesh.k8s.*;`

`core.mesh` 直接建構於 `core.net`、`core.protobuf` 與 `core.encoding.json` 之上，提供純 Verum 的無代理（proxyless）服務網格原語，完全不含 C/C++ 用戶端墊片：

- **`core.mesh.xds`** — Envoy xDS v3 Aggregated Discovery Service（ADS）用戶端，透過雙向 gRPC/HTTP/2 同時支援 State-of-the-World（`StreamAggregatedResources`）與 Delta（`DeltaAggregatedResources`）模式，並為 LDS、CDS、RDS 與 EDS 資源提供具型別檢視。
- **`core.mesh.k8s`** — 通用資源的 Kubernetes API 伺服器 REST 用戶端（`list`、`get`、`create`、`patch`、`delete`、`watch`），具備 kubeconfig 與叢集內驗證，加上具型別的 Gateway API 綱要（`v1` 的 `Gateway`、`GatewayClass`、`HTTPRoute`，以及 `v1alpha2` 的實驗性 `TLSRoute`）。

## 選擇網格 API {#choosing-a-mesh-api}

| 需求 | 使用項目 | 模組 |
| --- | --- | --- |
| 訂閱 Envoy xDS v3 控制平面（SotW 或 Delta ADS）以取得 LDS/CDS/RDS/EDS | `AdsClient`、`AdsConfig`、`Node`、`DiscoveryEvent`、`ParsedResource` | `core.mesh.xds` |
| 管理 Kubernetes API 伺服器資源（`list`、`get`、`create`、`patch`、`delete`、`watch`） | `K8sClient`、`K8sConfig`、kubeconfig ／ 叢集內驗證 | `core.mesh.k8s` |
| 對 Kubernetes Gateway API 路由 CRD 進行建模與協調 | `Gateway`、`GatewayClass`、`HTTPRoute`、`TLSRoute` | `core.mesh.k8s.{gateway, httproute, tlsroute}` |
| 行程內上游連線池、健康檢查、負載平衡器、斷路器與限流器 | [`core.net.proxy`](./proxy) | 資料平面韌性工具組 |
| xDS 底層的直接 HTTP/2 訊框／HPACK 或 protobuf 線路格式編碼 | [`core.net.http2`](./http2) 或 [`core.protobuf`](./protobuf) | 較低層級線路模組 |

## `core.mesh.xds` — Envoy xDS v3 ADS {#core-mesh-xds-envoy-xds-v3-ads}

`mount core.mesh.xds.*;` 重新匯出 `XdsError`、`TypeUrl`、`ResourceName`、`Node`（`XdsNode`）、`AdsAuth`、`AdsConfig`、`Listener`（`XdsListener`）、`Cluster`、`RouteConfiguration`、`ClusterLoadAssignment`、`XdsResource`、`ParsedResource`、`AdsClient`、`Subscription`（`XdsSubscription`）、`DiscoveryResponse`、`DiscoveryDelta` 與 `DiscoveryEvent`。

### 純 xDS 節點與組態建構器（不需控制平面即可執行） {#pure-xds-config}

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

### 快速入門：連線、訂閱與探索迴圈 {#quick-start-connect-subscribe-and-discovery-loop}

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

### `core.mesh.xds.types` API 參考 {#core-mesh-xds-types-api-reference}

| 型別 | 常數 / 變體 / 方法 |
| --- | --- |
| `TypeUrl` | `LISTENER`（`type.googleapis.com/envoy.config.listener.v3.Listener`）、`CLUSTER`（`...cluster.v3.Cluster`）、`ROUTE_CONFIGURATION`（`...route.v3.RouteConfiguration`）、`CLUSTER_LOAD_ASSIGNMENT`（`...endpoint.v3.ClusterLoadAssignment`）、`SECRET`（`...tls.v3.Secret`）、`SCOPED_ROUTE_CONFIGURATION`（`...route.v3.ScopedRouteConfiguration`）、`VIRTUAL_HOST`（`...route.v3.VirtualHost`）、`RUNTIME`（`...runtime.v3.Runtime`）；`new(url: Text)`、`value(&self) -> &Text` |
| `ResourceName` | `new(name: Text)`、`value(&self) -> &Text`、`xdstp(authority: &Text, type_: &Text, path: &Text) -> ResourceName`（格式化為 `xdstp://<authority>/<type>/<path>`） |
| `XdsNode`（`Node`） | 公開欄位 `id`、`cluster`、`locality_region`、`locality_zone`、`locality_subzone`、`user_agent_name`（`"verum-xds"`）、`user_agent_version`（`"0.1"`）、`metadata_json`（`"{}"`）；建構器 `new(id, cluster)`、`with_locality(region, zone, subzone)`、`with_user_agent(name, version)`、`with_metadata_json(json)` |
| `AdsAuth` | `None`（除非為 `https://` 或 `grpcs://` 配置，否則使用明文）、`MutualTls { cert_chain_pem, private_key_pem, ca_bundle_pem }`（強制執行具備用戶端身分與 ALPN `h2` 的 TLS）、`Bearer(Text)`（透過 HPACK 以永不索引方式傳送 `authorization: Bearer ...`） |
| `AdsConfig` | 公開欄位 `address`、`node`、`auth`（`AdsAuth.None`）、`use_delta`（`true`）、`initial_reconnect_backoff`（`500 ms`）、`max_reconnect_backoff`（`30 s`）、`keepalive_interval`（`15 s`）、`initial_request_timeout`（`30 s`）；建構器 `new(address, node)`、`with_auth`、`with_use_delta`、`with_keepalive` |

### `core.mesh.xds.error` API 參考 {#core-mesh-xds-error-api-reference}

`XdsError` 實作 `Display`、`Debug`、`PartialEq` 與 `Eq`：

| `XdsError` 變體 | 含義 |
| --- | --- |
| `ConnectionLost(Text)` | TCP/TLS/HTTP/2 傳輸中斷、GOAWAY 或串流重設 |
| `AuthFailed(Text)` | 驗證或 TLS/mTLS 失敗（`Display` 刻意省略詳細字串以避免洩漏 mTLS/SPIFFE 預言機資訊；`Debug` 則保留） |
| `InvalidResource { type_url, reason }` | Protobuf 解碼失敗、`type_url` 不符或未知的訂閱控制代碼 |
| `Nack { message, detail }` | 控制平面回傳的否定確認（NACK） |
| `OverLimit { limit }` | 回應超過資源數量上限（`65536`）或 gRPC 訊息大小上限（`32 MiB`） |
| `UnsupportedType(Text)` | 未處理的資源型別 URL |
| `Cancelled` | 由呼叫端取消的串流 |
| `Closed` | 由對端正常關閉的串流 |

### `core.mesh.xds.resources` API 參考 {#core-mesh-xds-resources-api-reference}

原始 protobuf 位元組一律保留於 `XdsResource.raw_bytes`，以便透傳不透明擴充內容。

| 型別 | 欄位 / 變體 |
| --- | --- |
| `XdsResource` | `type_url: Text`、`name: Text`、`version: Text`、`raw_bytes: List<Byte>`、`parsed: ParsedResource` |
| `ParsedResource` | `L(XdsListener)`、`C(Cluster)`、`R(RouteConfiguration)`、`E(ClusterLoadAssignment)`、`Opaque` |
| `XdsListener`（`Listener`） | `name`、`address`、`port: UInt16`、`filter_chains: List<FilterChain>`、`use_original_dst: Bool`、`transparent: Bool`（`FilterChain` 攜帶 `name`、`server_names`、`transport_protocol`、`filters: List<NetworkFilter>`、`tls_context: Maybe<DownstreamTlsContext>`） |
| `Cluster` | `name`、`type_: ClusterDiscoveryType`（`Static`、`StrictDns`、`LogicalDns`、`Eds`、`OriginalDst`）、`lb_policy: LbPolicy`（`RoundRobin`、`LeastRequest`、`Random`、`Maglev`、`RingHash`、`ClusterProvided`）、`connect_timeout: Duration`、`tls_context: Maybe<UpstreamTlsContext>`、`http2_options: Maybe<Http2Options>` |
| `RouteConfiguration` | `name`、`virtual_hosts: List<VirtualHost>`（`VirtualHost` 持有 `name`、`domains`、`routes: List<Route>`、`require_tls`；`Route` 持有 `match_: RouteMatch` [`Prefix`、`Path`、`RegexMatch`、`Connect`]、`action: RouteAction` [`ForwardCluster(Text)`、`WeightedClusters(List<WeightedCluster>)`、`Redirect(Text)`、`DirectResponse { code, body }`]、`metadata_json`） |
| `ClusterLoadAssignment` | `cluster_name`、`endpoints: List<LocalityLbEndpoints>`（`region`、`zone`、`sub_zone`、`priority`、`lb_weight`、`endpoints: List<LbEndpoint>` 含 `address`、`port`、`weight`、`health_status: HealthStatus` [`Unknown`、`Healthy`、`Unhealthy`、`Draining`、`Degraded`]） |

### `core.mesh.xds.client` API 參考 {#core-mesh-xds-client-api-reference}

| 型別 / 方法 | 簽章 | 行為 |
| --- | --- | --- |
| `AdsClient.connect` | `async fn(config: AdsConfig) -> Result<AdsClient, XdsError>` | 建立 TCP/TLS 連線、執行 HTTP/2 前導與 SETTINGS 交握，並開啟雙向 ADS 串流 |
| `AdsClient.subscribe` | `async fn(&self, type_url: TypeUrl, resource_names: &[ResourceName]) -> Result<XdsSubscription, XdsError>` | 訂閱 `type_url`（空切片 = 萬用字元） |
| `AdsClient.update_watch` | `async fn(&self, subscription: &XdsSubscription, resource_names: &[ResourceName]) -> Result<(), XdsError>` | 替換監看集合（在 Delta 模式下計算增量新增／移除） |
| `AdsClient.unsubscribe` | `async fn(&self, subscription: XdsSubscription) -> Result<(), XdsError>` | 取消作用中的監看 |
| `AdsClient.next_response` | `async fn(&self) -> Result<DiscoveryEvent, XdsError>` | 讀取並解碼下一則 SotW 或 Delta 訊息 |
| `AdsClient.ack` | `async fn(&self, type_url: TypeUrl, version: &Text, nonce: &Text) -> Result<(), XdsError>` | 確認探索回應 |
| `AdsClient.nack` | `async fn(&self, type_url: TypeUrl, version: &Text, nonce: &Text, reason: &Text) -> Result<(), XdsError>` | 以錯誤詳情拒絕探索回應 |
| `AdsClient.close` | `async fn(&self) -> Result<(), XdsError>` | 半關閉串流並傳送 HTTP/2 `GOAWAY` |
| `DiscoveryEvent` | `Sotw(DiscoveryResponse)`、`Delta(DiscoveryDelta)`、`Reconnected { at: Instant }`、`Disconnected(Text)` | 統一的事件串流型別 |

## `core.mesh.k8s` — Kubernetes REST + Gateway API CRD {#core-mesh-k8s-kubernetes-rest-gateway-api-crds}

`mount core.mesh.k8s.*;` 重新匯出 `KubeConfig`、`ClusterEndpoint`、`AuthInfo`、`KubeConfigError`、`KubeClient`、`KubeError`、`K8sJsonResource`、`ListOptions`、`WatchEvent`、`Patch`、`Gateway`、`GatewayClass`、`Listener`（`K8sListener`）、`ListenerAddress`、`ListenerTls`、`HTTPRoute`、`HttpRouteRule`、`HttpRouteMatch`、`HttpBackendRef`、`TLSRoute` 與 `TlsRouteRule`。（`WatchStream<T>` 位於 `core.mesh.k8s.client`；`HttpRouteFilter` 與相關路由型別位於 `core.mesh.k8s.httproute`。）

### 用戶端啟動、監看與伺服器端套用 {#client-bootstrap-watch-and-server-side-apply}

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

    // 伺服器端套用（server-side apply）修補：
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

### 組態與驗證（`core.mesh.k8s.config`） {#configuration-and-authentication-core-mesh-k8s-config}

| 型別 | API / 變體 | 備註 |
| --- | --- | --- |
| `KubeConfig` | `async load_default() -> Result<KubeConfig, KubeConfigError>`（`$KUBECONFIG` → `~/.kube/config` → 叢集內服務帳戶）、`async load_context(&path, &context)`、`from_endpoint(cluster, auth)`、`with_namespace(ns)`、`cluster()`、`auth()`、`namespace()` | 以純 Verum 剖析 YAML 與 JSON 格式的 kubeconfig |
| `ClusterEndpoint` | `server: Text`、`ca_bundle_pem: Maybe<Text>`、`insecure_skip_verify: Bool` | 目標 API 伺服器端點與 TLS 信任設定 |
| `AuthInfo` | `Token(Text)`、`ClientCertificate { cert_pem, key_pem }`、`ExecPlugin { command, args, env_json }`、`InCluster` | `KubeClient.connect` 不會直接執行 `ExecPlugin` 執行檔——它會回傳 `KubeError.Unauthorized`，由呼叫端自行執行外部權杖交換 |
| `KubeConfigError` | `NotFound(Text)`、`InvalidYaml(Text)`、`ContextNotFound(Text)`、`NoAuth(Text)`、`IoFailure(Text)`（`Display`、`Debug`、`PartialEq`、`Eq`） | 組態載入錯誤 |

### 用戶端 CRUD、監看與錯誤（`core.mesh.k8s.client`） {#client-crud-watch-and-errors-core-mesh-k8s-client}

| 型別 / 協定 | API / 變體 |
| --- | --- |
| `KubeError` | `NotFound(Text)`、`Unauthorized(Text)`、`Forbidden(Text)`、`Conflict(Text)`、`ServerError { status, message }`、`InvalidResource(Text)`、`RequestTimeout`、`RateLimited { retry_after: Duration }`、`BadApiResponse(Text)`、`Cancelled`（`Display`、`Debug`、`PartialEq`、`Eq`） |
| `K8sJsonResource` | 具備 `fn from_kube_json(value: JsonValue) -> Result<Self, KubeError>` 與 `fn to_kube_json(&self) -> JsonValue` 的協定。內建實作：`JsonValue`、`Text`、`GatewayClass`、`Gateway`、`HTTPRoute`、`TLSRoute`。 |
| `ListOptions` | `new()`、`with_labels(selector)`、`with_fields(selector)`、`with_resource_version(v)`、`with_limit(n: UInt32)`、`with_continue(token)`、`with_timeout(Duration)` |
| `Patch` | `StrategicMerge(Text)`（`application/strategic-merge-patch+json`）、`JsonMerge(Text)`（`application/merge-patch+json`）、`JsonPatch(Text)`（`application/json-patch+json`）、`Apply { field_manager, body }`（`application/apply-patch+yaml` 並帶 `force=true`） |
| `WatchEvent<T>` | `Added(T)`、`Modified(T)`、`Deleted(T)`、`Bookmark { resource_version }`、`Expired(Text)`（HTTP 410）、`StreamError(KubeError)` |
| `WatchStream<T>` | 透過 HTTP/1.1 傳輸的串流 NDJSON（原始或分塊，單行上限 8 MiB），實作 `AsyncIterator<Item = WatchEvent<T>>`（使用 `.next().await`）與非阻塞 `Stream<Item = WatchEvent<T>>` |
| `KubeClient` | `async connect(config)`、`namespace(&self) -> &Maybe<Text>`、`async list<T: K8sJsonResource>(api_version, resource, namespace, options)`、`async get<T: K8sJsonResource>(api_version, resource, namespace, name)`、`async create<T: K8sJsonResource>(api_version, resource, namespace, body)`、`async patch<T: K8sJsonResource>(api_version, resource, namespace, name, patch)`、`async delete(api_version, resource, namespace, name)`、`watch<T: K8sJsonResource>(api_version, resource, namespace, options, token) -> WatchStream<T>`、`async close(&self)` |

### Gateway API CRD 綱要（`gateway`、`httproute`、`tlsroute`） {#gateway-api-v1-crd-schemas-gateway-httproute-tlsroute}

`GatewayClass`、`Gateway` 與 `HTTPRoute` 對應 Gateway API `v1`；`TLSRoute` 則對應實驗性的 `gateway.networking.k8s.io/v1alpha2` 綱要。

| 子模組 | 型別與變體 |
| --- | --- |
| `core.mesh.k8s.gateway` | `GatewayClass`（`name`、`controller_name`、`parameters_ref: Maybe<ParametersRef>`）、`Gateway`（`name`、`namespace`、`gateway_class_name`、`listeners: List<K8sListener>`、`addresses: List<ListenerAddress>`）、`K8sListener`（`Listener`：`name`、`port`、`protocol: ListenerProtocol` [`Http`、`Https`、`Tcp`、`Tls`、`Udp`、`Grpc`]、`hostname`、`tls: Maybe<ListenerTls>`、`allowed_routes: AllowedRoutes`）、`ListenerTls`（`mode: TlsMode` [`Terminate`、`Passthrough`]、`certificate_refs: List<SecretObjectReference>`）、`AddressType`（`IPAddress`、`Hostname`、`NamedAddress`）、`FromNamespaces`（`All`、`Selector(Text)`、`Same`）、`RouteGroupKind` |
| `core.mesh.k8s.httproute` | `HTTPRoute`（`name`、`namespace`、`parent_refs: List<ParentReference>`、`hostnames`、`rules: List<HttpRouteRule>`）、`HttpRouteRule`（`name`、`matches: List<HttpRouteMatch>`、`filters: List<HttpRouteFilter>`、`backend_refs: List<HttpBackendRef>`、`timeouts: Maybe<HttpTimeouts>`、`session_persistence: Maybe<SessionPersistence>`）、`PathMatchType`（`Exact`、`PathPrefix`、`RegularExpression`）、`HeaderMatchType`（`HExact`、`HRegularExpression`）、`HttpPathModifier`（`ReplaceFullPath(Text)`、`ReplacePrefixMatch(Text)`）、`SessionType`（`Cookie`、`HeaderStrategy`） |
| `core.mesh.k8s.tlsroute` | `TLSRoute`（`name`、`namespace`、`parent_refs: List<ParentReference>`、`hostnames`、`rules: List<TlsRouteRule>`）、`TlsRouteRule`（`name`、`backend_refs: List<TlsBackendRef>`）、`TlsBackendRef`（`group`、`kind`、`name`、`namespace`、`port`、`weight`） |

#### `HttpRouteFilter` 的全部六個變體（`core.mesh.k8s.httproute`） {#all-six-httproutefilter-variants-core-mesh-k8s-httproute}

| 變體 | 公開欄位 |
| --- | --- |
| `RequestHeaderModifier` | `set: List<(Text, Text)>`、`add: List<(Text, Text)>`、`remove: List<Text>` |
| `ResponseHeaderModifier` | `set: List<(Text, Text)>`、`add: List<(Text, Text)>`、`remove: List<Text>` |
| `RequestRedirect` | `scheme: Maybe<Text>`、`hostname: Maybe<Text>`、`path: Maybe<HttpPathModifier>`、`port: Maybe<UInt16>`、`status_code: Maybe<UInt16>` |
| `RequestMirror` | `backend: HttpBackendRef`、`percent: Maybe<UInt32>` |
| `URLRewrite` | `hostname: Maybe<Text>`、`path: Maybe<HttpPathModifier>` |
| `ExtensionRef` | `group: Text`、`kind: Text`、`name: Text` |

## 狀態 {#status}

| 子模組 | 狀態 | 一致性測試套件 |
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

## 另請參閱 {#see-also}

- [`core.net`](./net.md) — `core.mesh` 所使用的 TCP、TLS 1.3 與 HTTP/1.1 用戶端傳輸層。
- [`core.net.http2`](./http2.md) — 驅動 `AdsClient` 的 HTTP/2 分幀與 HPACK 編解碼器。
- [`core.protobuf`](./protobuf.md) — xDS v3 編碼／解碼所使用的純 Verum protobuf 線路編解碼器。
- [`core.security`](./security.md) — 用於 mTLS 網格身分的 SPIFFE/X.509 與 TLS 原語。
- [`core.async`](./async.md) — 驅動 `WatchStream<T>` 的 `AsyncIterator`、`Stream` 與 `CancellationToken`。
