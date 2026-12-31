---
sidebar_position: 40
title: mesh
description: "Saf Verum servis ağı entegrasyonu — HTTP/2 + protobuf üzerinde Envoy xDS v3 Aggregated Discovery Service (SotW ve Delta) ve HTTP/1.1 + TLS + JSON üzerinde Kubernetes REST + Gateway API CRD istemcisi."
status: partial
status_detail: "Yorumlayıcı uyumluluk testleri saf veri türleri, oluşturucular, hata ADT'leri ve yama/yapılandırma modelleri için core-tests/mesh içindeki 9 alt modülün tamamında (xds.error, xds.types, xds.resources, xds.client, k8s.config, k8s.gateway, k8s.httproute, k8s.client ve k8s.tlsroute) geçer; canlı gRPC/HTTP denetim düzlemi akışı ve yerel AOT denkliği ayrı olarak izlenir."
locale: "tr"
canonicalId: "stdlib/mesh"
canonicalSha256: "d82cb55e84de44ee"
slug: "/tr/docs/stdlib/mesh"
---

# `core.mesh` — servis ağı entegrasyonu {#core-mesh-service-mesh-integration}

**Katman:** Halka 5 (saf veri türleri için `domain`) ve Halka 5.5 (`core.mesh.xds.client` ve `core.mesh.k8s` için `integration-client`) · **Bağlama:** `mount core.mesh.xds.*;` veya `mount core.mesh.k8s.*;`

`core.mesh`, sıfır C/C++ istemci ara katmanıyla doğrudan `core.net`, `core.protobuf` ve `core.encoding.json` üzerine kurulu saf Verum vekil sunucusuz (proxyless) servis ağı ilkelleri sunar:

- **`core.mesh.xds`** — Çift yönlü gRPC/HTTP/2 üzerinden hem State-of-the-World (`StreamAggregatedResources`) hem de Delta (`DeltaAggregatedResources`) kiplerini destekleyen ve LDS, CDS, RDS ile EDS kaynakları için türlendirilmiş görünümler sunan Envoy xDS v3 Aggregated Discovery Service (ADS) istemcisi.
- **`core.mesh.k8s`** — kubeconfig ve küme içi kimlik doğrulamaya sahip kaynağa-genel Kubernetes API sunucusu REST istemcisi (`list`, `get`, `create`, `patch`, `delete`, `watch`) artı türlendirilmiş Gateway API şemaları (v1 üzerinde `Gateway`, `GatewayClass`, `HTTPRoute` ve `v1alpha2` üzerinde deneysel `TLSRoute`).

## Bir servis ağı API'si seçme {#choosing-a-mesh-api}

| Gereksinim | Kullanılacak | Modül |
| --- | --- | --- |
| LDS/CDS/RDS/EDS için Envoy xDS v3 denetim düzlemlerine (SotW veya Delta ADS) abone olmak | `AdsClient`, `AdsConfig`, `Node`, `DiscoveryEvent`, `ParsedResource` | `core.mesh.xds` |
| Kubernetes API sunucusu kaynaklarını yönetmek (`list`, `get`, `create`, `patch`, `delete`, `watch`) | `K8sClient`, `K8sConfig`, kubeconfig / küme içi kimlik doğrulama | `core.mesh.k8s` |
| Kubernetes Gateway API yönlendirme CRD'lerini modellemek ve uzlaştırmak | `Gateway`, `GatewayClass`, `HTTPRoute`, `TLSRoute` | `core.mesh.k8s.{gateway, httproute, tlsroute}` |
| Süreç içi üst akış havuzları, sağlık denetimleri, yük dengeleyiciler, devre kesiciler ve hız sınırlayıcılar | [`core.net.proxy`](./proxy) | Veri düzlemi dayanıklılık araç takımı |
| xDS altında doğrudan HTTP/2 çerçeveleme/HPACK veya protobuf iletim kodlaması | [`core.net.http2`](./http2) veya [`core.protobuf`](./protobuf) | Alt düzey iletim modülleri |

## `core.mesh.xds` — Envoy xDS v3 ADS {#core-mesh-xds-envoy-xds-v3-ads}

`mount core.mesh.xds.*;` şunları yeniden dışa aktarır: `XdsError`, `TypeUrl`, `ResourceName`, `Node` (`XdsNode`), `AdsAuth`, `AdsConfig`, `Listener` (`XdsListener`), `Cluster`, `RouteConfiguration`, `ClusterLoadAssignment`, `XdsResource`, `ParsedResource`, `AdsClient`, `Subscription` (`XdsSubscription`), `DiscoveryResponse`, `DiscoveryDelta` ve `DiscoveryEvent`.

### Saf xDS düğüm ve yapılandırma oluşturucusu (denetim düzlemi olmadan çalıştırılabilir) {#pure-xds-config}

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

### Hızlı başlangıç: bağlan, abone ol ve keşif döngüsü {#quick-start-connect-subscribe-and-discovery-loop}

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

### `core.mesh.xds.types` API başvurusu {#core-mesh-xds-types-api-reference}

| Tür | Sabitler / Varyantlar / Yöntemler |
| --- | --- |
| `TypeUrl` | `LISTENER` (`type.googleapis.com/envoy.config.listener.v3.Listener`), `CLUSTER` (`...cluster.v3.Cluster`), `ROUTE_CONFIGURATION` (`...route.v3.RouteConfiguration`), `CLUSTER_LOAD_ASSIGNMENT` (`...endpoint.v3.ClusterLoadAssignment`), `SECRET` (`...tls.v3.Secret`), `SCOPED_ROUTE_CONFIGURATION` (`...route.v3.ScopedRouteConfiguration`), `VIRTUAL_HOST` (`...route.v3.VirtualHost`), `RUNTIME` (`...runtime.v3.Runtime`); `new(url: Text)`, `value(&self) -> &Text` |
| `ResourceName` | `new(name: Text)`, `value(&self) -> &Text`, `xdstp(authority: &Text, type_: &Text, path: &Text) -> ResourceName` (`xdstp://<authority>/<type>/<path>` biçimler) |
| `XdsNode` (`Node`) | Genel alanlar `id`, `cluster`, `locality_region`, `locality_zone`, `locality_subzone`, `user_agent_name` (`"verum-xds"`), `user_agent_version` (`"0.1"`), `metadata_json` (`"{}"`); oluşturucular `new(id, cluster)`, `with_locality(region, zone, subzone)`, `with_user_agent(name, version)`, `with_metadata_json(json)` |
| `AdsAuth` | `None` (`https://` veya `grpcs://` şeması olmadıkça düz metin), `MutualTls { cert_chain_pem, private_key_pem, ca_bundle_pem }` (istemci kimliği ve ALPN `h2` ile TLS zorlar), `Bearer(Text)` (HPACK üzerinden asla dizinlenmeden `authorization: Bearer ...` gönderir) |
| `AdsConfig` | Genel alanlar `address`, `node`, `auth` (`AdsAuth.None`), `use_delta` (`true`), `initial_reconnect_backoff` (`500 ms`), `max_reconnect_backoff` (`30 s`), `keepalive_interval` (`15 s`), `initial_request_timeout` (`30 s`); oluşturucular `new(address, node)`, `with_auth`, `with_use_delta`, `with_keepalive` |

### `core.mesh.xds.error` API başvurusu {#core-mesh-xds-error-api-reference}

`XdsError`; `Display`, `Debug`, `PartialEq` ve `Eq` uygular:

| `XdsError` varyantı | Anlam |
| --- | --- |
| `ConnectionLost(Text)` | TCP/TLS/HTTP/2 aktarım kaybı, GOAWAY veya akış sıfırlaması |
| `AuthFailed(Text)` | Kimlik doğrulama veya TLS/mTLS hatası (`Display`, mTLS/SPIFFE kâhin ayrıntılarını sızdırmamak için ayrıntı dizgesini bilerek atlar; `Debug` bunu korur) |
| `InvalidResource { type_url, reason }` | Protobuf çözme hatası, uyuşmayan `type_url` veya bilinmeyen abonelik tutamacı |
| `Nack { message, detail }` | Denetim düzleminden olumsuz onay (NACK) |
| `OverLimit { limit }` | Yanıt kaynak sayısı (`65536`) veya gRPC ileti boyutu (`32 MiB`) tavanını aştı |
| `UnsupportedType(Text)` | İşlenmeyen kaynak türü URL'si |
| `Cancelled` | Akış çağıran tarafından iptal edildi |
| `Closed` | Akış eş tarafından temiz biçimde kapatıldı |

### `core.mesh.xds.resources` API başvurusu {#core-mesh-xds-resources-api-reference}

Ham protobuf baytları, opak uzantı geçişi için her zaman `XdsResource.raw_bytes` üzerinde korunur.

| Tür | Alanlar / Varyantlar |
| --- | --- |
| `XdsResource` | `type_url: Text`, `name: Text`, `version: Text`, `raw_bytes: List<Byte>`, `parsed: ParsedResource` |
| `ParsedResource` | `L(XdsListener)`, `C(Cluster)`, `R(RouteConfiguration)`, `E(ClusterLoadAssignment)`, `Opaque` |
| `XdsListener` (`Listener`) | `name`, `address`, `port: UInt16`, `filter_chains: List<FilterChain>`, `use_original_dst: Bool`, `transparent: Bool` (`FilterChain` şunları taşır: `name`, `server_names`, `transport_protocol`, `filters: List<NetworkFilter>`, `tls_context: Maybe<DownstreamTlsContext>`) |
| `Cluster` | `name`, `type_: ClusterDiscoveryType` (`Static`, `StrictDns`, `LogicalDns`, `Eds`, `OriginalDst`), `lb_policy: LbPolicy` (`RoundRobin`, `LeastRequest`, `Random`, `Maglev`, `RingHash`, `ClusterProvided`), `connect_timeout: Duration`, `tls_context: Maybe<UpstreamTlsContext>`, `http2_options: Maybe<Http2Options>` |
| `RouteConfiguration` | `name`, `virtual_hosts: List<VirtualHost>` (`VirtualHost` içinde `name`, `domains`, `routes: List<Route>`, `require_tls`; `Route` içinde `match_: RouteMatch` [`Prefix`, `Path`, `RegexMatch`, `Connect`], `action: RouteAction` [`ForwardCluster(Text)`, `WeightedClusters(List<WeightedCluster>)`, `Redirect(Text)`, `DirectResponse { code, body }`], `metadata_json`) |
| `ClusterLoadAssignment` | `cluster_name`, `endpoints: List<LocalityLbEndpoints>` (`region`, `zone`, `sub_zone`, `priority`, `lb_weight`, `endpoints: List<LbEndpoint>` — `address`, `port`, `weight`, `health_status: HealthStatus` [`Unknown`, `Healthy`, `Unhealthy`, `Draining`, `Degraded`]) |

### `core.mesh.xds.client` API başvurusu {#core-mesh-xds-client-api-reference}

| Tür / Yöntem | İmza | Davranış |
| --- | --- | --- |
| `AdsClient.connect` | `async fn(config: AdsConfig) -> Result<AdsClient, XdsError>` | TCP/TLS arar, HTTP/2 ön sözünü + SETTINGS el sıkışmasını gerçekleştirir ve çift yönlü ADS akışını açar |
| `AdsClient.subscribe` | `async fn(&self, type_url: TypeUrl, resource_names: &[ResourceName]) -> Result<XdsSubscription, XdsError>` | `type_url` için abone olur (boş dilim = joker) |
| `AdsClient.update_watch` | `async fn(&self, subscription: &XdsSubscription, resource_names: &[ResourceName]) -> Result<(), XdsError>` | İzleme kümesini değiştirir (Delta kipinde delta ekle/kaldır hesaplar) |
| `AdsClient.unsubscribe` | `async fn(&self, subscription: XdsSubscription) -> Result<(), XdsError>` | Etkin bir izlemeyi iptal eder |
| `AdsClient.next_response` | `async fn(&self) -> Result<DiscoveryEvent, XdsError>` | Bir sonraki SotW veya Delta iletisini okur ve çözer |
| `AdsClient.ack` | `async fn(&self, type_url: TypeUrl, version: &Text, nonce: &Text) -> Result<(), XdsError>` | Bir keşif yanıtını onaylar |
| `AdsClient.nack` | `async fn(&self, type_url: TypeUrl, version: &Text, nonce: &Text, reason: &Text) -> Result<(), XdsError>` | Bir keşif yanıtını hata ayrıntısıyla reddeder |
| `AdsClient.close` | `async fn(&self) -> Result<(), XdsError>` | Akışı yarı kapatır ve HTTP/2 `GOAWAY` gönderir |
| `DiscoveryEvent` | `Sotw(DiscoveryResponse)`, `Delta(DiscoveryDelta)`, `Reconnected { at: Instant }`, `Disconnected(Text)` | Birleşik olay akışı türü |

## `core.mesh.k8s` — Kubernetes REST + Gateway API CRD'leri {#core-mesh-k8s-kubernetes-rest-gateway-api-crds}

`mount core.mesh.k8s.*;` şunları yeniden dışa aktarır: `KubeConfig`, `ClusterEndpoint`, `AuthInfo`, `KubeConfigError`, `KubeClient`, `KubeError`, `K8sJsonResource`, `ListOptions`, `WatchEvent`, `Patch`, `Gateway`, `GatewayClass`, `Listener` (`K8sListener`), `ListenerAddress`, `ListenerTls`, `HTTPRoute`, `HttpRouteRule`, `HttpRouteMatch`, `HttpBackendRef`, `TLSRoute` ve `TlsRouteRule`. (`WatchStream<T>` `core.mesh.k8s.client` içinde; `HttpRouteFilter` ve eşlikçi yönlendirme türleri `core.mesh.k8s.httproute` içinde yer alır.)

### İstemci önyüklemesi, izleme ve sunucu tarafı uygulama {#client-bootstrap-watch-and-server-side-apply}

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

    // Sunucu tarafı uygulama (Server-side apply) yaması:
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

### Yapılandırma ve kimlik doğrulama (`core.mesh.k8s.config`) {#configuration-and-authentication-core-mesh-k8s-config}

| Tür | API / Varyantlar | Notlar |
| --- | --- | --- |
| `KubeConfig` | `async load_default() -> Result<KubeConfig, KubeConfigError>` (`$KUBECONFIG` → `~/.kube/config` → küme içi servis hesabı), `async load_context(&path, &context)`, `from_endpoint(cluster, auth)`, `with_namespace(ns)`, `cluster()`, `auth()`, `namespace()` | Saf Verum ile YAML ve JSON kubeconfig dosyalarını ayrıştırır |
| `ClusterEndpoint` | `server: Text`, `ca_bundle_pem: Maybe<Text>`, `insecure_skip_verify: Bool` | Hedef API sunucusu uç noktası ve TLS güveni |
| `AuthInfo` | `Token(Text)`, `ClientCertificate { cert_pem, key_pem }`, `ExecPlugin { command, args, env_json }`, `InCluster` | `KubeClient.connect`, `ExecPlugin` ikili dosyalarını doğrudan çalıştırmaz — çağıranların harici belirteç değişimi yapması için `KubeError.Unauthorized` döndürür |
| `KubeConfigError` | `NotFound(Text)`, `InvalidYaml(Text)`, `ContextNotFound(Text)`, `NoAuth(Text)`, `IoFailure(Text)` (`Display`, `Debug`, `PartialEq`, `Eq`) | Yapılandırma yükleme hataları |

### İstemci CRUD, izleme ve hatalar (`core.mesh.k8s.client`) {#client-crud-watch-and-errors-core-mesh-k8s-client}

| Tür / Protokol | API / Varyantlar |
| --- | --- |
| `KubeError` | `NotFound(Text)`, `Unauthorized(Text)`, `Forbidden(Text)`, `Conflict(Text)`, `ServerError { status, message }`, `InvalidResource(Text)`, `RequestTimeout`, `RateLimited { retry_after: Duration }`, `BadApiResponse(Text)`, `Cancelled` (`Display`, `Debug`, `PartialEq`, `Eq`) |
| `K8sJsonResource` | `fn from_kube_json(value: JsonValue) -> Result<Self, KubeError>` ve `fn to_kube_json(&self) -> JsonValue` yöntemlerini içeren protokol. Yerleşik uygulamalar: `JsonValue`, `Text`, `GatewayClass`, `Gateway`, `HTTPRoute`, `TLSRoute`. |
| `ListOptions` | `new()`, `with_labels(selector)`, `with_fields(selector)`, `with_resource_version(v)`, `with_limit(n: UInt32)`, `with_continue(token)`, `with_timeout(Duration)` |
| `Patch` | `StrategicMerge(Text)` (`application/strategic-merge-patch+json`), `JsonMerge(Text)` (`application/merge-patch+json`), `JsonPatch(Text)` (`application/json-patch+json`), `Apply { field_manager, body }` (`force=true` ile `application/apply-patch+yaml`) |
| `WatchEvent<T>` | `Added(T)`, `Modified(T)`, `Deleted(T)`, `Bookmark { resource_version }`, `Expired(Text)` (HTTP 410), `StreamError(KubeError)` |
| `WatchStream<T>` | `AsyncIterator<Item = WatchEvent<T>>` (`.next().await` kullanın) ve engelleyici olmayan `Stream<Item = WatchEvent<T>>` uygulayan HTTP/1.1 üzerinden akan NDJSON (ham veya parçalı, 8 MiB satır sınırı) |
| `KubeClient` | `async connect(config)`, `namespace(&self) -> &Maybe<Text>`, `async list<T: K8sJsonResource>(api_version, resource, namespace, options)`, `async get<T: K8sJsonResource>(api_version, resource, namespace, name)`, `async create<T: K8sJsonResource>(api_version, resource, namespace, body)`, `async patch<T: K8sJsonResource>(api_version, resource, namespace, name, patch)`, `async delete(api_version, resource, namespace, name)`, `watch<T: K8sJsonResource>(api_version, resource, namespace, options, token) -> WatchStream<T>`, `async close(&self)` |

### Gateway API CRD şemaları (`gateway`, `httproute`, `tlsroute`) {#gateway-api-v1-crd-schemas-gateway-httproute-tlsroute}

`GatewayClass`, `Gateway` ve `HTTPRoute` Gateway API `v1`'i hedefler; `TLSRoute` ise deneysel `gateway.networking.k8s.io/v1alpha2` şemasını hedefler.

| Alt modül | Türler ve Varyantlar |
| --- | --- |
| `core.mesh.k8s.gateway` | `GatewayClass` (`name`, `controller_name`, `parameters_ref: Maybe<ParametersRef>`), `Gateway` (`name`, `namespace`, `gateway_class_name`, `listeners: List<K8sListener>`, `addresses: List<ListenerAddress>`), `K8sListener` (`Listener`: `name`, `port`, `protocol: ListenerProtocol` [`Http`, `Https`, `Tcp`, `Tls`, `Udp`, `Grpc`], `hostname`, `tls: Maybe<ListenerTls>`, `allowed_routes: AllowedRoutes`), `ListenerTls` (`mode: TlsMode` [`Terminate`, `Passthrough`], `certificate_refs: List<SecretObjectReference>`), `AddressType` (`IPAddress`, `Hostname`, `NamedAddress`), `FromNamespaces` (`All`, `Selector(Text)`, `Same`), `RouteGroupKind` |
| `core.mesh.k8s.httproute` | `HTTPRoute` (`name`, `namespace`, `parent_refs: List<ParentReference>`, `hostnames`, `rules: List<HttpRouteRule>`), `HttpRouteRule` (`name`, `matches: List<HttpRouteMatch>`, `filters: List<HttpRouteFilter>`, `backend_refs: List<HttpBackendRef>`, `timeouts: Maybe<HttpTimeouts>`, `session_persistence: Maybe<SessionPersistence>`), `PathMatchType` (`Exact`, `PathPrefix`, `RegularExpression`), `HeaderMatchType` (`HExact`, `HRegularExpression`), `HttpPathModifier` (`ReplaceFullPath(Text)`, `ReplacePrefixMatch(Text)`), `SessionType` (`Cookie`, `HeaderStrategy`) |
| `core.mesh.k8s.tlsroute` | `TLSRoute` (`name`, `namespace`, `parent_refs: List<ParentReference>`, `hostnames`, `rules: List<TlsRouteRule>`), `TlsRouteRule` (`name`, `backend_refs: List<TlsBackendRef>`), `TlsBackendRef` (`group`, `kind`, `name`, `namespace`, `port`, `weight`) |

#### Altı `HttpRouteFilter` varyantının tamamı (`core.mesh.k8s.httproute`) {#all-six-httproutefilter-variants-core-mesh-k8s-httproute}

| Varyant | Genel alanlar |
| --- | --- |
| `RequestHeaderModifier` | `set: List<(Text, Text)>`, `add: List<(Text, Text)>`, `remove: List<Text>` |
| `ResponseHeaderModifier` | `set: List<(Text, Text)>`, `add: List<(Text, Text)>`, `remove: List<Text>` |
| `RequestRedirect` | `scheme: Maybe<Text>`, `hostname: Maybe<Text>`, `path: Maybe<HttpPathModifier>`, `port: Maybe<UInt16>`, `status_code: Maybe<UInt16>` |
| `RequestMirror` | `backend: HttpBackendRef`, `percent: Maybe<UInt32>` |
| `URLRewrite` | `hostname: Maybe<Text>`, `path: Maybe<HttpPathModifier>` |
| `ExtensionRef` | `group: Text`, `kind: Text`, `name: Text` |

## Durum {#status}

| Alt modül | Durum | Uyumluluk paketi |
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

## Ayrıca bkz. {#see-also}

- [`core.net`](./net.md) — `core.mesh` tarafından kullanılan TCP, TLS 1.3 ve HTTP/1.1 istemci aktarımları.
- [`core.net.http2`](./http2.md) — `AdsClient` alt yapısını güçlendiren HTTP/2 çerçeveleme ve HPACK kodeği.
- [`core.protobuf`](./protobuf.md) — xDS v3 kodlama/çözme tarafından kullanılan saf Verum protobuf aktarım kodeği.
- [`core.security`](./security.md) — mTLS ağ kimlikleri için SPIFFE/X.509 ve TLS ilkelleri.
- [`core.async`](./async.md) — `WatchStream<T>` akışını süren `AsyncIterator`, `Stream` ve `CancellationToken`.
