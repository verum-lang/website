---
sidebar_position: 40
title: mesh
description: "순수 Verum 서비스 메시 통합 — HTTP/2 + protobuf 기반 Envoy xDS v3 Aggregated Discovery Service (SotW 및 Delta)와 HTTP/1.1 + TLS + JSON 기반 Kubernetes REST + Gateway API CRD 클라이언트입니다."
status: partial
status_detail: "core-tests/mesh의 전체 9개 하위 모듈(xds.error, xds.types, xds.resources, xds.client, k8s.config, k8s.gateway, k8s.httproute, k8s.client 및 k8s.tlsroute) 전반에서 순수 데이터 타입, 빌더, 오류 ADT 및 패치/구성 모델에 대한 인터프리터 적합성 테스트가 통과합니다. 라이브 gRPC/HTTP 컨트롤 플레인 스트리밍과 네이티브 AOT 동등성은 별도로 추적됩니다."
locale: "ko"
canonicalId: "stdlib/mesh"
canonicalSha256: "d82cb55e84de44ee"
slug: "/ko/docs/stdlib/mesh"
---

# `core.mesh` — 서비스 메시 통합 {#core-mesh-service-mesh-integration}

**계층:** 순수 데이터 타입은 Ring 5 (`domain`), `core.mesh.xds.client`와 `core.mesh.k8s`는 Ring 5.5 (`integration-client`) · **마운트:** `mount core.mesh.xds.*;` 또는 `mount core.mesh.k8s.*;`

`core.mesh`는 C/C++ 클라이언트 심 없이 `core.net`, `core.protobuf`, `core.encoding.json` 위에 직접 구축된 순수 Verum 프록시리스(proxyless) 서비스 메시 프리미티브를 제공합니다:

- **`core.mesh.xds`** — 양방향 gRPC/HTTP/2 위에서 State-of-the-World (`StreamAggregatedResources`)와 Delta (`DeltaAggregatedResources`) 모드를 모두 지원하며 LDS, CDS, RDS, EDS 리소스에 대한 타입 지정 뷰를 제공하는 Envoy xDS v3 Aggregated Discovery Service (ADS) 클라이언트.
- **`core.mesh.k8s`** — kubeconfig 및 클러스터 내부 인증과 타입 지정 Gateway API 스키마(v1의 `Gateway`, `GatewayClass`, `HTTPRoute` 및 `v1alpha2`의 실험적 `TLSRoute`)를 지원하는 리소스 범용 Kubernetes API 서버 REST 클라이언트(`list`, `get`, `create`, `patch`, `delete`, `watch`).

## 메시 API 선택하기 {#choosing-a-mesh-api}

| 필요한 기능 | 사용할 항목 | 모듈 |
| --- | --- | --- |
| LDS/CDS/RDS/EDS용 Envoy xDS v3 컨트롤 플레인(SotW 또는 Delta ADS) 구독 | `AdsClient`, `AdsConfig`, `Node`, `DiscoveryEvent`, `ParsedResource` | `core.mesh.xds` |
| Kubernetes API 서버 리소스 관리(`list`, `get`, `create`, `patch`, `delete`, `watch`) | `K8sClient`, `K8sConfig`, kubeconfig / 클러스터 내부 인증 | `core.mesh.k8s` |
| Kubernetes Gateway API 라우팅 CRD 모델링 및 조정(reconcile) | `Gateway`, `GatewayClass`, `HTTPRoute`, `TLSRoute` | `core.mesh.k8s.{gateway, httproute, tlsroute}` |
| 인프로세스 업스트림 풀, 헬스 체크, 로드 밸런서, 서킷 브레이커 및 속도 제한기 | [`core.net.proxy`](./proxy) | 데이터 플레인 복원력 툴킷 |
| xDS 하위의 직접 HTTP/2 프레이밍/HPACK 또는 protobuf 와이어 인코딩 | [`core.net.http2`](./http2) 또는 [`core.protobuf`](./protobuf) | 저수준 와이어 모듈 |

## `core.mesh.xds` — Envoy xDS v3 ADS {#core-mesh-xds-envoy-xds-v3-ads}

`mount core.mesh.xds.*;`는 `XdsError`, `TypeUrl`, `ResourceName`, `Node`(`XdsNode`), `AdsAuth`, `AdsConfig`, `Listener`(`XdsListener`), `Cluster`, `RouteConfiguration`, `ClusterLoadAssignment`, `XdsResource`, `ParsedResource`, `AdsClient`, `Subscription`(`XdsSubscription`), `DiscoveryResponse`, `DiscoveryDelta`, `DiscoveryEvent`를 재내보냅니다.

### 순수 xDS 노드 및 구성 빌더 (컨트롤 플레인 없이 실행 가능) {#pure-xds-config}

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

### 빠른 시작: 연결, 구독 및 디스커버리 루프 {#quick-start-connect-subscribe-and-discovery-loop}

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

### `core.mesh.xds.types` API 레퍼런스 {#core-mesh-xds-types-api-reference}

| 타입 | 상수 / 배리언트 / 메서드 |
| --- | --- |
| `TypeUrl` | `LISTENER` (`type.googleapis.com/envoy.config.listener.v3.Listener`), `CLUSTER` (`...cluster.v3.Cluster`), `ROUTE_CONFIGURATION` (`...route.v3.RouteConfiguration`), `CLUSTER_LOAD_ASSIGNMENT` (`...endpoint.v3.ClusterLoadAssignment`), `SECRET` (`...tls.v3.Secret`), `SCOPED_ROUTE_CONFIGURATION` (`...route.v3.ScopedRouteConfiguration`), `VIRTUAL_HOST` (`...route.v3.VirtualHost`), `RUNTIME` (`...runtime.v3.Runtime`); `new(url: Text)`, `value(&self) -> &Text` |
| `ResourceName` | `new(name: Text)`, `value(&self) -> &Text`, `xdstp(authority: &Text, type_: &Text, path: &Text) -> ResourceName` (`xdstp://<authority>/<type>/<path>` 형식) |
| `XdsNode` (`Node`) | 공개 필드 `id`, `cluster`, `locality_region`, `locality_zone`, `locality_subzone`, `user_agent_name` (`"verum-xds"`), `user_agent_version` (`"0.1"`), `metadata_json` (`"{}"`); 빌더 `new(id, cluster)`, `with_locality(region, zone, subzone)`, `with_user_agent(name, version)`, `with_metadata_json(json)` |
| `AdsAuth` | `None` (`https://` 또는 `grpcs://` 스킴이 아니면 평문), `MutualTls { cert_chain_pem, private_key_pem, ca_bundle_pem }` (클라이언트 신원 및 ALPN `h2`로 TLS 강제), `Bearer(Text)` (HPACK을 통해 인덱싱 없이 `authorization: Bearer ...` 전송) |
| `AdsConfig` | 공개 필드 `address`, `node`, `auth` (`AdsAuth.None`), `use_delta` (`true`), `initial_reconnect_backoff` (`500 ms`), `max_reconnect_backoff` (`30 s`), `keepalive_interval` (`15 s`), `initial_request_timeout` (`30 s`); 빌더 `new(address, node)`, `with_auth`, `with_use_delta`, `with_keepalive` |

### `core.mesh.xds.error` API 레퍼런스 {#core-mesh-xds-error-api-reference}

`XdsError`는 `Display`, `Debug`, `PartialEq` 및 `Eq`를 구현합니다:

| `XdsError` 배리언트 | 의미 |
| --- | --- |
| `ConnectionLost(Text)` | TCP/TLS/HTTP/2 전송 손실, GOAWAY 또는 스트림 리셋 |
| `AuthFailed(Text)` | 인증 또는 TLS/mTLS 실패 (`Display`는 mTLS/SPIFFE 오라클 세부 정보 유출을 막기 위해 세부 문자열을 의도적으로 생략하며, `Debug`는 이를 유지함) |
| `InvalidResource { type_url, reason }` | Protobuf 디코딩 실패, 불일치한 `type_url`, 또는 알 수 없는 구독 핸들 |
| `Nack { message, detail }` | 컨트롤 플레인으로부터의 부정 확인 응답(NACK) |
| `OverLimit { limit }` | 응답이 리소스 개수(`65536`) 또는 gRPC 메시지 크기(`32 MiB`) 상한을 초과함 |
| `UnsupportedType(Text)` | 처리되지 않는 리소스 타입 URL |
| `Cancelled` | 호출자에 의해 스트림이 취소됨 |
| `Closed` | 피어에 의해 스트림이 정상적으로 닫힘 |

### `core.mesh.xds.resources` API 레퍼런스 {#core-mesh-xds-resources-api-reference}

불투명 확장 패스스루(passthrough)를 위해 원시 protobuf 바이트는 항상 `XdsResource.raw_bytes`에 보존됩니다.

| 타입 | 필드 / 배리언트 |
| --- | --- |
| `XdsResource` | `type_url: Text`, `name: Text`, `version: Text`, `raw_bytes: List<Byte>`, `parsed: ParsedResource` |
| `ParsedResource` | `L(XdsListener)`, `C(Cluster)`, `R(RouteConfiguration)`, `E(ClusterLoadAssignment)`, `Opaque` |
| `XdsListener` (`Listener`) | `name`, `address`, `port: UInt16`, `filter_chains: List<FilterChain>`, `use_original_dst: Bool`, `transparent: Bool` (`FilterChain`은 `name`, `server_names`, `transport_protocol`, `filters: List<NetworkFilter>`, `tls_context: Maybe<DownstreamTlsContext>` 보유) |
| `Cluster` | `name`, `type_: ClusterDiscoveryType` (`Static`, `StrictDns`, `LogicalDns`, `Eds`, `OriginalDst`), `lb_policy: LbPolicy` (`RoundRobin`, `LeastRequest`, `Random`, `Maglev`, `RingHash`, `ClusterProvided`), `connect_timeout: Duration`, `tls_context: Maybe<UpstreamTlsContext>`, `http2_options: Maybe<Http2Options>` |
| `RouteConfiguration` | `name`, `virtual_hosts: List<VirtualHost>` (`VirtualHost`는 `name`, `domains`, `routes: List<Route>`, `require_tls` 보유; `Route`는 `match_: RouteMatch` [`Prefix`, `Path`, `RegexMatch`, `Connect`], `action: RouteAction` [`ForwardCluster(Text)`, `WeightedClusters(List<WeightedCluster>)`, `Redirect(Text)`, `DirectResponse { code, body }`], `metadata_json` 보유) |
| `ClusterLoadAssignment` | `cluster_name`, `endpoints: List<LocalityLbEndpoints>` (`region`, `zone`, `sub_zone`, `priority`, `lb_weight`, `endpoints: List<LbEndpoint>` — `address`, `port`, `weight`, `health_status: HealthStatus` [`Unknown`, `Healthy`, `Unhealthy`, `Draining`, `Degraded`] 포함) |

### `core.mesh.xds.client` API 레퍼런스 {#core-mesh-xds-client-api-reference}

| 타입 / 메서드 | 시그니처 | 동작 |
| --- | --- | --- |
| `AdsClient.connect` | `async fn(config: AdsConfig) -> Result<AdsClient, XdsError>` | TCP/TLS 연결을 맺고 HTTP/2 프리페이스 + SETTINGS 핸드셰이크를 수행한 뒤 양방향 ADS 스트림을 엶 |
| `AdsClient.subscribe` | `async fn(&self, type_url: TypeUrl, resource_names: &[ResourceName]) -> Result<XdsSubscription, XdsError>` | `type_url` 구독 (빈 슬라이스 = 와일드카드) |
| `AdsClient.update_watch` | `async fn(&self, subscription: &XdsSubscription, resource_names: &[ResourceName]) -> Result<(), XdsError>` | 감시 집합 교체 (Delta 모드에서는 추가/제거 델타 계산) |
| `AdsClient.unsubscribe` | `async fn(&self, subscription: XdsSubscription) -> Result<(), XdsError>` | 활성 감시 취소 |
| `AdsClient.next_response` | `async fn(&self) -> Result<DiscoveryEvent, XdsError>` | 다음 SotW 또는 Delta 메시지 읽기 및 디코딩 |
| `AdsClient.ack` | `async fn(&self, type_url: TypeUrl, version: &Text, nonce: &Text) -> Result<(), XdsError>` | 디스커버리 응답 확인(ACK) |
| `AdsClient.nack` | `async fn(&self, type_url: TypeUrl, version: &Text, nonce: &Text, reason: &Text) -> Result<(), XdsError>` | 오류 세부 정보와 함께 디스커버리 응답 거부(NACK) |
| `AdsClient.close` | `async fn(&self) -> Result<(), XdsError>` | 스트림을 반닫힘(half-close)하고 HTTP/2 `GOAWAY` 전송 |
| `DiscoveryEvent` | `Sotw(DiscoveryResponse)`, `Delta(DiscoveryDelta)`, `Reconnected { at: Instant }`, `Disconnected(Text)` | 통합 이벤트 스트림 타입 |

## `core.mesh.k8s` — Kubernetes REST + Gateway API CRD {#core-mesh-k8s-kubernetes-rest-gateway-api-crds}

`mount core.mesh.k8s.*;`는 `KubeConfig`, `ClusterEndpoint`, `AuthInfo`, `KubeConfigError`, `KubeClient`, `KubeError`, `K8sJsonResource`, `ListOptions`, `WatchEvent`, `Patch`, `Gateway`, `GatewayClass`, `Listener`(`K8sListener`), `ListenerAddress`, `ListenerTls`, `HTTPRoute`, `HttpRouteRule`, `HttpRouteMatch`, `HttpBackendRef`, `TLSRoute`, `TlsRouteRule`을 재내보냅니다. (`WatchStream<T>`는 `core.mesh.k8s.client`에 있으며, `HttpRouteFilter`와 동반 라우트 타입은 `core.mesh.k8s.httproute`에 있습니다.)

### 클라이언트 부트스트랩, watch 및 서버 측 apply {#client-bootstrap-watch-and-server-side-apply}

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

    // 서버 측 apply 패치:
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

### 설정 및 인증 (`core.mesh.k8s.config`) {#configuration-and-authentication-core-mesh-k8s-config}

| 타입 | API / 배리언트 | 비고 |
| --- | --- | --- |
| `KubeConfig` | `async load_default() -> Result<KubeConfig, KubeConfigError>` (`$KUBECONFIG` → `~/.kube/config` → 클러스터 내부 서비스 어카운트), `async load_context(&path, &context)`, `from_endpoint(cluster, auth)`, `with_namespace(ns)`, `cluster()`, `auth()`, `namespace()` | 순수 Verum으로 YAML 및 JSON kubeconfig 파싱 |
| `ClusterEndpoint` | `server: Text`, `ca_bundle_pem: Maybe<Text>`, `insecure_skip_verify: Bool` | 대상 API 서버 엔드포인트 및 TLS 신뢰 설정 |
| `AuthInfo` | `Token(Text)`, `ClientCertificate { cert_pem, key_pem }`, `ExecPlugin { command, args, env_json }`, `InCluster` | `KubeClient.connect`는 `ExecPlugin` 바이너리를 직접 실행하지 않으며, 호출자가 외부 토큰 교환을 수행하도록 `KubeError.Unauthorized`를 반환함 |
| `KubeConfigError` | `NotFound(Text)`, `InvalidYaml(Text)`, `ContextNotFound(Text)`, `NoAuth(Text)`, `IoFailure(Text)` (`Display`, `Debug`, `PartialEq`, `Eq`) | 설정 로드 오류 |

### 클라이언트 CRUD, watch 및 오류 (`core.mesh.k8s.client`) {#client-crud-watch-and-errors-core-mesh-k8s-client}

| 타입 / 프로토콜 | API / 배리언트 |
| --- | --- |
| `KubeError` | `NotFound(Text)`, `Unauthorized(Text)`, `Forbidden(Text)`, `Conflict(Text)`, `ServerError { status, message }`, `InvalidResource(Text)`, `RequestTimeout`, `RateLimited { retry_after: Duration }`, `BadApiResponse(Text)`, `Cancelled` (`Display`, `Debug`, `PartialEq`, `Eq`) |
| `K8sJsonResource` | `fn from_kube_json(value: JsonValue) -> Result<Self, KubeError>` 및 `fn to_kube_json(&self) -> JsonValue`를 갖는 프로토콜. 내장 구현: `JsonValue`, `Text`, `GatewayClass`, `Gateway`, `HTTPRoute`, `TLSRoute`. |
| `ListOptions` | `new()`, `with_labels(selector)`, `with_fields(selector)`, `with_resource_version(v)`, `with_limit(n: UInt32)`, `with_continue(token)`, `with_timeout(Duration)` |
| `Patch` | `StrategicMerge(Text)` (`application/strategic-merge-patch+json`), `JsonMerge(Text)` (`application/merge-patch+json`), `JsonPatch(Text)` (`application/json-patch+json`), `Apply { field_manager, body }` (`force=true`를 포함한 `application/apply-patch+yaml`) |
| `WatchEvent<T>` | `Added(T)`, `Modified(T)`, `Deleted(T)`, `Bookmark { resource_version }`, `Expired(Text)` (HTTP 410), `StreamError(KubeError)` |
| `WatchStream<T>` | `AsyncIterator<Item = WatchEvent<T>>`(`.next().await` 사용) 및 논블로킹 `Stream<Item = WatchEvent<T>>`를 구현하는 HTTP/1.1 기반 스트리밍 NDJSON(원시 또는 chunked, 8 MiB 라인 상한) |
| `KubeClient` | `async connect(config)`, `namespace(&self) -> &Maybe<Text>`, `async list<T: K8sJsonResource>(api_version, resource, namespace, options)`, `async get<T: K8sJsonResource>(api_version, resource, namespace, name)`, `async create<T: K8sJsonResource>(api_version, resource, namespace, body)`, `async patch<T: K8sJsonResource>(api_version, resource, namespace, name, patch)`, `async delete(api_version, resource, namespace, name)`, `watch<T: K8sJsonResource>(api_version, resource, namespace, options, token) -> WatchStream<T>`, `async close(&self)` |

### Gateway API CRD 스키마 (`gateway`, `httproute`, `tlsroute`) {#gateway-api-v1-crd-schemas-gateway-httproute-tlsroute}

`GatewayClass`, `Gateway`, `HTTPRoute`는 Gateway API `v1`을 대상으로 하며, `TLSRoute`는 실험적 `gateway.networking.k8s.io/v1alpha2` 스키마를 대상으로 합니다.

| 하위 모듈 | 타입 및 배리언트 |
| --- | --- |
| `core.mesh.k8s.gateway` | `GatewayClass` (`name`, `controller_name`, `parameters_ref: Maybe<ParametersRef>`), `Gateway` (`name`, `namespace`, `gateway_class_name`, `listeners: List<K8sListener>`, `addresses: List<ListenerAddress>`), `K8sListener` (`Listener`: `name`, `port`, `protocol: ListenerProtocol` [`Http`, `Https`, `Tcp`, `Tls`, `Udp`, `Grpc`], `hostname`, `tls: Maybe<ListenerTls>`, `allowed_routes: AllowedRoutes`), `ListenerTls` (`mode: TlsMode` [`Terminate`, `Passthrough`], `certificate_refs: List<SecretObjectReference>`), `AddressType` (`IPAddress`, `Hostname`, `NamedAddress`), `FromNamespaces` (`All`, `Selector(Text)`, `Same`), `RouteGroupKind` |
| `core.mesh.k8s.httproute` | `HTTPRoute` (`name`, `namespace`, `parent_refs: List<ParentReference>`, `hostnames`, `rules: List<HttpRouteRule>`), `HttpRouteRule` (`name`, `matches: List<HttpRouteMatch>`, `filters: List<HttpRouteFilter>`, `backend_refs: List<HttpBackendRef>`, `timeouts: Maybe<HttpTimeouts>`, `session_persistence: Maybe<SessionPersistence>`), `PathMatchType` (`Exact`, `PathPrefix`, `RegularExpression`), `HeaderMatchType` (`HExact`, `HRegularExpression`), `HttpPathModifier` (`ReplaceFullPath(Text)`, `ReplacePrefixMatch(Text)`), `SessionType` (`Cookie`, `HeaderStrategy`) |
| `core.mesh.k8s.tlsroute` | `TLSRoute` (`name`, `namespace`, `parent_refs: List<ParentReference>`, `hostnames`, `rules: List<TlsRouteRule>`), `TlsRouteRule` (`name`, `backend_refs: List<TlsBackendRef>`), `TlsBackendRef` (`group`, `kind`, `name`, `namespace`, `port`, `weight`) |

#### 여섯 가지 `HttpRouteFilter` 배리언트 전체 (`core.mesh.k8s.httproute`) {#all-six-httproutefilter-variants-core-mesh-k8s-httproute}

| 배리언트 | 공개 필드 |
| --- | --- |
| `RequestHeaderModifier` | `set: List<(Text, Text)>`, `add: List<(Text, Text)>`, `remove: List<Text>` |
| `ResponseHeaderModifier` | `set: List<(Text, Text)>`, `add: List<(Text, Text)>`, `remove: List<Text>` |
| `RequestRedirect` | `scheme: Maybe<Text>`, `hostname: Maybe<Text>`, `path: Maybe<HttpPathModifier>`, `port: Maybe<UInt16>`, `status_code: Maybe<UInt16>` |
| `RequestMirror` | `backend: HttpBackendRef`, `percent: Maybe<UInt32>` |
| `URLRewrite` | `hostname: Maybe<Text>`, `path: Maybe<HttpPathModifier>` |
| `ExtensionRef` | `group: Text`, `kind: Text`, `name: Text` |

## 상태 {#status}

| 하위 모듈 | 상태 | 적합성 스위트 |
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

## 함께 보기 {#see-also}

- [`core.net`](./net.md) — `core.mesh`가 사용하는 TCP, TLS 1.3 및 HTTP/1.1 클라이언트 전송 계층.
- [`core.net.http2`](./http2.md) — `AdsClient`를 구동하는 HTTP/2 프레이밍 및 HPACK 코덱.
- [`core.protobuf`](./protobuf.md) — xDS v3 인코딩/디코딩에 사용되는 순수 Verum protobuf 와이어 코덱.
- [`core.security`](./security.md) — mTLS 메시 신원을 위한 SPIFFE/X.509 및 TLS 프리미티브.
- [`core.async`](./async.md) — `WatchStream<T>`를 구동하는 `AsyncIterator`, `Stream` 및 `CancellationToken`.
