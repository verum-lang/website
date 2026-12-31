---
sidebar_position: 40
title: "mesh — サービスメッシュ連携"
description: "純粋 Verum によるサービスメッシュ統合 — HTTP/2 + protobuf 上の Envoy xDS v3 Aggregated Discovery Service（SotW および Delta）、ならびに HTTP/1.1 + TLS + JSON 上の Kubernetes REST + Gateway API CRD クライアント。"
status: partial
status_detail: "core-tests/mesh の全 9 個のサブモジュール（xds.error、xds.types、xds.resources、xds.client、k8s.config、k8s.gateway、k8s.httproute、k8s.client、および k8s.tlsroute）にわたって、純粋データ型、ビルダー、エラー ADT、およびパッチ／設定モデルに対するインタプリタ適合性テストが合格しています。ライブの gRPC/HTTP コントロールプレーンストリーミングおよびネイティブ AOT パリティは別途追跡されています。"
locale: "ja"
canonicalId: "stdlib/mesh"
canonicalSha256: "d82cb55e84de44ee"
slug: "/ja/docs/stdlib/mesh"
---

# `core.mesh` — サービスメッシュ統合 {#core-mesh-service-mesh-integration}

**レイヤー:** Ring 5（純粋データ型は `domain`）および Ring 5.5（`core.mesh.xds.client` と `core.mesh.k8s` は `integration-client`） · **マウント:** `mount core.mesh.xds.*;` または `mount core.mesh.k8s.*;`

`core.mesh` は、C/C++ クライアントシムを一切持たず、`core.net`、`core.protobuf`、および `core.encoding.json` の上に直接構築された純粋 Verum 製のプロキシレスサービスメッシュプリミティブを提供します：

- **`core.mesh.xds`** — 双方向 gRPC/HTTP/2 上で State-of-the-World（`StreamAggregatedResources`）と Delta（`DeltaAggregatedResources`）の両モードをサポートする Envoy xDS v3 Aggregated Discovery Service（ADS）クライアント（LDS、CDS、RDS、および EDS リソース向けの型付きビューを備える）。
- **`core.mesh.k8s`** — kubeconfig およびインクラスタ認証を備えたリソース汎用 Kubernetes API サーバー REST クライアント（`list`、`get`、`create`、`patch`、`delete`、`watch`）と、型付き Gateway API スキーマ（v1 の `Gateway`、`GatewayClass`、`HTTPRoute`、および `v1alpha2` の実験的な `TLSRoute`）。

## メッシュ API の選択 {#choosing-a-mesh-api}

| 用途 | 使用するもの | モジュール |
| --- | --- | --- |
| LDS/CDS/RDS/EDS 向けに Envoy xDS v3 コントロールプレーン（SotW または Delta ADS）を購読する | `AdsClient`, `AdsConfig`, `Node`, `DiscoveryEvent`, `ParsedResource` | `core.mesh.xds` |
| Kubernetes API サーバーリソース（`list`、`get`、`create`、`patch`、`delete`、`watch`）を管理する | `K8sClient`, `K8sConfig`、kubeconfig / インクラスタ認証 | `core.mesh.k8s` |
| Kubernetes Gateway API ルーティング CRD をモデル化および調整（reconcile）する | `Gateway`, `GatewayClass`, `HTTPRoute`, `TLSRoute` | `core.mesh.k8s.{gateway, httproute, tlsroute}` |
| インプロセスのアップストリームプール、ヘルスチェック、ロードバランサ、サーキットブレーカ、およびレートリミッタ | [`core.net.proxy`](./proxy) | データプレーン耐障害性ツールキット |
| xDS 下層の直接的な HTTP/2 フレーミング／HPACK または protobuf ワイヤエンコーディング | [`core.net.http2`](./http2) または [`core.protobuf`](./protobuf) | 下位ワイヤモジュール |

## `core.mesh.xds` — Envoy xDS v3 ADS {#core-mesh-xds-envoy-xds-v3-ads}

`mount core.mesh.xds.*;` は `XdsError`、`TypeUrl`、`ResourceName`、`Node`（`XdsNode`）、`AdsAuth`、`AdsConfig`、`Listener`（`XdsListener`）、`Cluster`、`RouteConfiguration`、`ClusterLoadAssignment`、`XdsResource`、`ParsedResource`、`AdsClient`、`Subscription`（`XdsSubscription`）、`DiscoveryResponse`、`DiscoveryDelta`、および `DiscoveryEvent` を再エクスポートします。

### 純粋な xDS ノードおよび設定ビルダー（コントロールプレーンなしで実行可能） {#pure-xds-config}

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

### クイックスタート：接続、購読、およびディスカバリループ {#quick-start-connect-subscribe-and-discovery-loop}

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

### `core.mesh.xds.types` API リファレンス {#core-mesh-xds-types-api-reference}

| 型 | 定数 / バリアント / メソッド |
| --- | --- |
| `TypeUrl` | `LISTENER` (`type.googleapis.com/envoy.config.listener.v3.Listener`)、`CLUSTER` (`...cluster.v3.Cluster`)、`ROUTE_CONFIGURATION` (`...route.v3.RouteConfiguration`)、`CLUSTER_LOAD_ASSIGNMENT` (`...endpoint.v3.ClusterLoadAssignment`)、`SECRET` (`...tls.v3.Secret`)、`SCOPED_ROUTE_CONFIGURATION` (`...route.v3.ScopedRouteConfiguration`)、`VIRTUAL_HOST` (`...route.v3.VirtualHost`)、`RUNTIME` (`...runtime.v3.Runtime`)；`new(url: Text)`、`value(&self) -> &Text` |
| `ResourceName` | `new(name: Text)`、`value(&self) -> &Text`、`xdstp(authority: &Text, type_: &Text, path: &Text) -> ResourceName`（`xdstp://<authority>/<type>/<path>` を整形） |
| `XdsNode` (`Node`) | 公開フィールド `id`、`cluster`、`locality_region`、`locality_zone`、`locality_subzone`、`user_agent_name`（`"verum-xds"`）、`user_agent_version`（`"0.1"`）、`metadata_json`（`"{}"`）；ビルダー `new(id, cluster)`、`with_locality(region, zone, subzone)`、`with_user_agent(name, version)`、`with_metadata_json(json)` |
| `AdsAuth` | `None`（`https://` または `grpcs://` スキームでない限り平文）、`MutualTls { cert_chain_pem, private_key_pem, ca_bundle_pem }`（クライアントアイデンティティと ALPN `h2` による TLS を強制）、`Bearer(Text)`（HPACK 経由でインデックス化せずに `authorization: Bearer ...` を送信） |
| `AdsConfig` | 公開フィールド `address`、`node`、`auth`（`AdsAuth.None`）、`use_delta`（`true`）、`initial_reconnect_backoff`（`500 ms`）、`max_reconnect_backoff`（`30 s`）、`keepalive_interval`（`15 s`）、`initial_request_timeout`（`30 s`）；ビルダー `new(address, node)`、`with_auth`、`with_use_delta`、`with_keepalive` |

### `core.mesh.xds.error` API リファレンス {#core-mesh-xds-error-api-reference}

`XdsError` は `Display`、`Debug`、`PartialEq`、および `Eq` を実装します：

| `XdsError` バリアント | 意味 |
| --- | --- |
| `ConnectionLost(Text)` | TCP/TLS/HTTP/2 トランスポート切断、GOAWAY、またはストリームリセット |
| `AuthFailed(Text)` | 認証または TLS/mTLS 失敗（`Display` は mTLS/SPIFFE オラクル詳細の漏洩を防ぐため詳細文字列を意図的に省略；`Debug` は保持） |
| `InvalidResource { type_url, reason }` | Protobuf デコード失敗、`type_url` 不一致、または未知のサブスクリプションハンドル |
| `Nack { message, detail }` | コントロールプレーンからの否定応答（NACK） |
| `OverLimit { limit }` | レスポンスがリソース数上限（`65536`）または gRPC メッセージサイズ上限（`32 MiB`）を超過 |
| `UnsupportedType(Text)` | 未対応のリソース型 URL |
| `Cancelled` | 呼び出し側によるストリームのキャンセル |
| `Closed` | ピアによる正常なストリームクローズ |

### `core.mesh.xds.resources` API リファレンス {#core-mesh-xds-resources-api-reference}

生の protobuf バイト列は、透過的な拡張パススルーのため常に `XdsResource.raw_bytes` に保持されます。

| 型 | フィールド / バリアント |
| --- | --- |
| `XdsResource` | `type_url: Text`、`name: Text`、`version: Text`、`raw_bytes: List<Byte>`、`parsed: ParsedResource` |
| `ParsedResource` | `L(XdsListener)`、`C(Cluster)`、`R(RouteConfiguration)`、`E(ClusterLoadAssignment)`、`Opaque` |
| `XdsListener` (`Listener`) | `name`、`address`、`port: UInt16`、`filter_chains: List<FilterChain>`、`use_original_dst: Bool`、`transparent: Bool`（`FilterChain` は `name`、`server_names`、`transport_protocol`、`filters: List<NetworkFilter>`、`tls_context: Maybe<DownstreamTlsContext>` を保持） |
| `Cluster` | `name`、`type_: ClusterDiscoveryType`（`Static`、`StrictDns`、`LogicalDns`、`Eds`、`OriginalDst`）、`lb_policy: LbPolicy`（`RoundRobin`、`LeastRequest`、`Random`、`Maglev`、`RingHash`、`ClusterProvided`）、`connect_timeout: Duration`、`tls_context: Maybe<UpstreamTlsContext>`、`http2_options: Maybe<Http2Options>` |
| `RouteConfiguration` | `name`、`virtual_hosts: List<VirtualHost>`（`VirtualHost` は `name`、`domains`、`routes: List<Route>`、`require_tls` を保持；`Route` は `match_: RouteMatch` [`Prefix`、`Path`、`RegexMatch`、`Connect`]、`action: RouteAction` [`ForwardCluster(Text)`、`WeightedClusters(List<WeightedCluster>)`、`Redirect(Text)`、`DirectResponse { code, body }`]、`metadata_json` を保持） |
| `ClusterLoadAssignment` | `cluster_name`、`endpoints: List<LocalityLbEndpoints>`（`region`、`zone`、`sub_zone`、`priority`、`lb_weight`、`endpoints: List<LbEndpoint>` — `address`、`port`、`weight`、`health_status: HealthStatus` [`Unknown`、`Healthy`、`Unhealthy`、`Draining`、`Degraded`] を持つ） |

### `core.mesh.xds.client` API リファレンス {#core-mesh-xds-client-api-reference}

| 型 / メソッド | シグネチャ | 動作 |
| --- | --- | --- |
| `AdsClient.connect` | `async fn(config: AdsConfig) -> Result<AdsClient, XdsError>` | TCP/TLS 接続を行い、HTTP/2 プリフェイス＋ SETTINGS ハンドシェイクを実行し、双方向 ADS ストリームを開く |
| `AdsClient.subscribe` | `async fn(&self, type_url: TypeUrl, resource_names: &[ResourceName]) -> Result<XdsSubscription, XdsError>` | `type_url` を購読する（空スライス = ワイルドカード） |
| `AdsClient.update_watch` | `async fn(&self, subscription: &XdsSubscription, resource_names: &[ResourceName]) -> Result<(), XdsError>` | 監視セットを置換する（Delta モードでは追加／削除の差分を計算） |
| `AdsClient.unsubscribe` | `async fn(&self, subscription: XdsSubscription) -> Result<(), XdsError>` | アクティブな監視をキャンセルする |
| `AdsClient.next_response` | `async fn(&self) -> Result<DiscoveryEvent, XdsError>` | 次の SotW または Delta メッセージを読み取ってデコードする |
| `AdsClient.ack` | `async fn(&self, type_url: TypeUrl, version: &Text, nonce: &Text) -> Result<(), XdsError>` | ディスカバリレスポンスを確認応答（ACK）する |
| `AdsClient.nack` | `async fn(&self, type_url: TypeUrl, version: &Text, nonce: &Text, reason: &Text) -> Result<(), XdsError>` | エラー詳細付きでディスカバリレスポンスを拒否（NACK）する |
| `AdsClient.close` | `async fn(&self) -> Result<(), XdsError>` | ストリームをハーフクローズし、HTTP/2 `GOAWAY` を送信する |
| `DiscoveryEvent` | `Sotw(DiscoveryResponse)`、`Delta(DiscoveryDelta)`、`Reconnected { at: Instant }`、`Disconnected(Text)` | 統合イベントストリーム型 |

## `core.mesh.k8s` — Kubernetes REST + Gateway API CRD {#core-mesh-k8s-kubernetes-rest-gateway-api-crds}

`mount core.mesh.k8s.*;` は `KubeConfig`、`ClusterEndpoint`、`AuthInfo`、`KubeConfigError`、`KubeClient`、`KubeError`、`K8sJsonResource`、`ListOptions`、`WatchEvent`、`Patch`、`Gateway`、`GatewayClass`、`Listener`（`K8sListener`）、`ListenerAddress`、`ListenerTls`、`HTTPRoute`、`HttpRouteRule`、`HttpRouteMatch`、`HttpBackendRef`、`TLSRoute`、および `TlsRouteRule` を再エクスポートします（`WatchStream<T>` は `core.mesh.k8s.client` に、`HttpRouteFilter` と関連ルート型は `core.mesh.k8s.httproute` に配置されています）。

### クライアントのブートストラップ、watch、およびサーバーサイド Apply {#client-bootstrap-watch-and-server-side-apply}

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

    // サーバーサイド Apply パッチ:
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

### 設定と認証 (`core.mesh.k8s.config`) {#configuration-and-authentication-core-mesh-k8s-config}

| 型 | API / バリアント | 注記 |
| --- | --- | --- |
| `KubeConfig` | `async load_default() -> Result<KubeConfig, KubeConfigError>`（`$KUBECONFIG` → `~/.kube/config` → インクラスタサービスアカウント）、`async load_context(&path, &context)`、`from_endpoint(cluster, auth)`、`with_namespace(ns)`、`cluster()`、`auth()`、`namespace()` | YAML および JSON kubeconfig を純粋 Verum でパース |
| `ClusterEndpoint` | `server: Text`、`ca_bundle_pem: Maybe<Text>`、`insecure_skip_verify: Bool` | ターゲット API サーバーエンドポイントおよび TLS 信頼設定 |
| `AuthInfo` | `Token(Text)`、`ClientCertificate { cert_pem, key_pem }`、`ExecPlugin { command, args, env_json }`、`InCluster` | `KubeClient.connect` は `ExecPlugin` バイナリを直接実行せず `KubeError.Unauthorized` を返すため、呼び出し側で外部トークン交換を行う |
| `KubeConfigError` | `NotFound(Text)`、`InvalidYaml(Text)`、`ContextNotFound(Text)`、`NoAuth(Text)`、`IoFailure(Text)`（`Display`、`Debug`、`PartialEq`、`Eq`） | 設定ロードエラー |

### クライアント CRUD、watch、およびエラー (`core.mesh.k8s.client`) {#client-crud-watch-and-errors-core-mesh-k8s-client}

| 型 / プロトコル | API / バリアント |
| --- | --- |
| `KubeError` | `NotFound(Text)`、`Unauthorized(Text)`、`Forbidden(Text)`、`Conflict(Text)`、`ServerError { status, message }`、`InvalidResource(Text)`、`RequestTimeout`、`RateLimited { retry_after: Duration }`、`BadApiResponse(Text)`、`Cancelled`（`Display`、`Debug`、`PartialEq`、`Eq`） |
| `K8sJsonResource` | `fn from_kube_json(value: JsonValue) -> Result<Self, KubeError>` および `fn to_kube_json(&self) -> JsonValue` を持つプロトコル。組み込み実装：`JsonValue`、`Text`、`GatewayClass`、`Gateway`、`HTTPRoute`、`TLSRoute`。 |
| `ListOptions` | `new()`、`with_labels(selector)`、`with_fields(selector)`、`with_resource_version(v)`、`with_limit(n: UInt32)`、`with_continue(token)`、`with_timeout(Duration)` |
| `Patch` | `StrategicMerge(Text)` (`application/strategic-merge-patch+json`)、`JsonMerge(Text)` (`application/merge-patch+json`)、`JsonPatch(Text)` (`application/json-patch+json`)、`Apply { field_manager, body }` (`application/apply-patch+yaml`、 `force=true`) |
| `WatchEvent<T>` | `Added(T)`、`Modified(T)`、`Deleted(T)`、`Bookmark { resource_version }`、`Expired(Text)`（HTTP 410）、`StreamError(KubeError)` |
| `WatchStream<T>` | HTTP/1.1 上のストリーミング NDJSON（生またはチャンク転送、行上限 8 MiB）。`AsyncIterator<Item = WatchEvent<T>>`（`.next().await` を使用）およびノンブロッキング `Stream<Item = WatchEvent<T>>` を実装 |
| `KubeClient` | `async connect(config)`、`namespace(&self) -> &Maybe<Text>`、`async list<T: K8sJsonResource>(api_version, resource, namespace, options)`、`async get<T: K8sJsonResource>(api_version, resource, namespace, name)`、`async create<T: K8sJsonResource>(api_version, resource, namespace, body)`、`async patch<T: K8sJsonResource>(api_version, resource, namespace, name, patch)`、`async delete(api_version, resource, namespace, name)`、`watch<T: K8sJsonResource>(api_version, resource, namespace, options, token) -> WatchStream<T>`、`async close(&self)` |

### Gateway API CRD スキーマ (`gateway`, `httproute`, `tlsroute`) {#gateway-api-v1-crd-schemas-gateway-httproute-tlsroute}

`GatewayClass`、`Gateway`、および `HTTPRoute` は Gateway API `v1` を対象とし、`TLSRoute` は実験的な `gateway.networking.k8s.io/v1alpha2` スキーマを対象とします。

| サブモジュール | 型とバリアント |
| --- | --- |
| `core.mesh.k8s.gateway` | `GatewayClass`（`name`、`controller_name`、`parameters_ref: Maybe<ParametersRef>`）、`Gateway`（`name`、`namespace`、`gateway_class_name`、`listeners: List<K8sListener>`、`addresses: List<ListenerAddress>`）、`K8sListener`（`Listener`：`name`、`port`、`protocol: ListenerProtocol` [`Http`、`Https`、`Tcp`、`Tls`、`Udp`、`Grpc`]、`hostname`、`tls: Maybe<ListenerTls>`、`allowed_routes: AllowedRoutes`）、`ListenerTls`（`mode: TlsMode` [`Terminate`、`Passthrough`]、`certificate_refs: List<SecretObjectReference>`）、`AddressType`（`IPAddress`、`Hostname`、`NamedAddress`）、`FromNamespaces`（`All`、`Selector(Text)`、`Same`）、`RouteGroupKind` |
| `core.mesh.k8s.httproute` | `HTTPRoute`（`name`、`namespace`、`parent_refs: List<ParentReference>`、`hostnames`、`rules: List<HttpRouteRule>`）、`HttpRouteRule`（`name`、`matches: List<HttpRouteMatch>`、`filters: List<HttpRouteFilter>`、`backend_refs: List<HttpBackendRef>`、`timeouts: Maybe<HttpTimeouts>`、`session_persistence: Maybe<SessionPersistence>`）、`PathMatchType`（`Exact`、`PathPrefix`、`RegularExpression`）、`HeaderMatchType`（`HExact`、`HRegularExpression`）、`HttpPathModifier`（`ReplaceFullPath(Text)`、`ReplacePrefixMatch(Text)`）、`SessionType`（`Cookie`、`HeaderStrategy`） |
| `core.mesh.k8s.tlsroute` | `TLSRoute`（`name`、`namespace`、`parent_refs: List<ParentReference>`、`hostnames`、`rules: List<TlsRouteRule>`）、`TlsRouteRule`（`name`、`backend_refs: List<TlsBackendRef>`）、`TlsBackendRef`（`group`、`kind`、`name`、`namespace`、`port`、`weight`） |

#### 6 つの `HttpRouteFilter` バリアントすべて (`core.mesh.k8s.httproute`) {#all-six-httproutefilter-variants-core-mesh-k8s-httproute}

| バリアント | 公開フィールド |
| --- | --- |
| `RequestHeaderModifier` | `set: List<(Text, Text)>`, `add: List<(Text, Text)>`, `remove: List<Text>` |
| `ResponseHeaderModifier` | `set: List<(Text, Text)>`, `add: List<(Text, Text)>`, `remove: List<Text>` |
| `RequestRedirect` | `scheme: Maybe<Text>`, `hostname: Maybe<Text>`, `path: Maybe<HttpPathModifier>`, `port: Maybe<UInt16>`, `status_code: Maybe<UInt16>` |
| `RequestMirror` | `backend: HttpBackendRef`, `percent: Maybe<UInt32>` |
| `URLRewrite` | `hostname: Maybe<Text>`, `path: Maybe<HttpPathModifier>` |
| `ExtensionRef` | `group: Text`, `kind: Text`, `name: Text` |

## ステータス {#status}

| サブモジュール | ステータス | 適合性スイート |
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

## 関連項目 {#see-also}

- [`core.net`](/ja/docs/stdlib/net) — `core.mesh` が使用する TCP、TLS 1.3、および HTTP/1.1 クライアントトランスポート。
- [`core.net.http2`](/ja/docs/stdlib/http2) — `AdsClient` を支える HTTP/2 フレーミングおよび HPACK コーデック。
- [`core.protobuf`](/ja/docs/stdlib/protobuf) — xDS v3 のエンコード／デコードで使用される純粋 Verum protobuf ワイヤコーデック。
- [`core.security`](/ja/docs/stdlib/security) — mTLS メッシュアイデンティティ向けの SPIFFE/X.509 および TLS プリミティブ。
- [`core.async`](/ja/docs/stdlib/async) — `WatchStream<T>` を駆動する `AsyncIterator`、`Stream`、および `CancellationToken`。
