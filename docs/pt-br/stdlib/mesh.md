---
sidebar_position: 40
title: mesh
description: "Integração de malha de serviços em Verum puro — Envoy xDS v3 Aggregated Discovery Service (SotW e Delta) sobre HTTP/2 + protobuf e cliente REST Kubernetes + Gateway API CRD sobre HTTP/1.1 + TLS + JSON."
status: partial
status_detail: "Os testes de conformidade no interpretador passam em todos os 9 submódulos em core-tests/mesh (xds.error, xds.types, xds.resources, xds.client, k8s.config, k8s.gateway, k8s.httproute, k8s.client e k8s.tlsroute) para tipos de dados puros, construtores, ADTs de erro e modelos de patch/configuração; streaming ao vivo de plano de controle gRPC/HTTP e paridade AOT nativa são acompanhados separadamente."
locale: "pt-br"
canonicalId: "stdlib/mesh"
canonicalSha256: "d82cb55e84de44ee"
slug: "/pt-br/docs/stdlib/mesh"
---

# `core.mesh` — integração de malha de serviços {#core-mesh-service-mesh-integration}

**Camada:** Anel 5 (`domain` para tipos de dados puros) e Anel 5.5 (`integration-client` para `core.mesh.xds.client` e `core.mesh.k8s`) · **Montagem:** `mount core.mesh.xds.*;` ou `mount core.mesh.k8s.*;`

`core.mesh` fornece primitivas de malha de serviços sem proxy (*proxyless*) em
Verum puro, construídas diretamente sobre `core.net`, `core.protobuf` e
`core.encoding.json` sem nenhum shim de cliente em C/C++:

- **`core.mesh.xds`** — cliente Envoy xDS v3 Aggregated Discovery Service (ADS) com suporte aos modos State-of-the-World (`StreamAggregatedResources`) e Delta (`DeltaAggregatedResources`) sobre gRPC/HTTP/2 bidirecional, com visões tipadas para recursos LDS, CDS, RDS e EDS.
- **`core.mesh.k8s`** — cliente REST genérico de recursos para o API-server do Kubernetes (`list`, `get`, `create`, `patch`, `delete`, `watch`) com autenticação via kubeconfig e in-cluster, além de esquemas tipados da Gateway API (`Gateway`, `GatewayClass`, `HTTPRoute` em v1 e `TLSRoute` experimental em `v1alpha2`).

## Escolhendo uma API de malha de serviços {#choosing-a-mesh-api}

| Necessidade | Use | Módulo |
| --- | --- | --- |
| Assinar planos de controle Envoy xDS v3 (SotW ou Delta ADS) para LDS/CDS/RDS/EDS | `AdsClient`, `AdsConfig`, `Node`, `DiscoveryEvent`, `ParsedResource` | `core.mesh.xds` |
| Gerenciar recursos do API-server do Kubernetes (`list`, `get`, `create`, `patch`, `delete`, `watch`) | `K8sClient`, `K8sConfig`, autenticação kubeconfig / in-cluster | `core.mesh.k8s` |
| Modelar e reconciliar CRDs de roteamento da Gateway API do Kubernetes | `Gateway`, `GatewayClass`, `HTTPRoute`, `TLSRoute` | `core.mesh.k8s.{gateway, httproute, tlsroute}` |
| Pools de upstream em processo, verificações de integridade, balanceadores de carga, disjuntores e limitadores de taxa | [`core.net.proxy`](./proxy) | Kit de resiliência do plano de dados |
| Enquadramento HTTP/2/HPACK direto ou codificação de transmissão protobuf abaixo do xDS | [`core.net.http2`](./http2) ou [`core.protobuf`](./protobuf) | Módulos de transmissão de mais baixo nível |

## `core.mesh.xds` — Envoy xDS v3 ADS {#core-mesh-xds-envoy-xds-v3-ads}

`mount core.mesh.xds.*;` reexporta `XdsError`, `TypeUrl`, `ResourceName`,
`Node` (`XdsNode`), `AdsAuth`, `AdsConfig`, `Listener` (`XdsListener`),
`Cluster`, `RouteConfiguration`, `ClusterLoadAssignment`, `XdsResource`,
`ParsedResource`, `AdsClient`, `Subscription` (`XdsSubscription`),
`DiscoveryResponse`, `DiscoveryDelta` e `DiscoveryEvent`.

### Construtor puro de nó xDS e configuração (executável sem um plano de controle) {#pure-xds-config}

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

### Início rápido: conectar, assinar e laço de descoberta {#quick-start-connect-subscribe-and-discovery-loop}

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

### Referência da API de `core.mesh.xds.types` {#core-mesh-xds-types-api-reference}

| Tipo | Constantes / Variantes / Métodos |
| --- | --- |
| `TypeUrl` | `LISTENER` (`type.googleapis.com/envoy.config.listener.v3.Listener`), `CLUSTER` (`...cluster.v3.Cluster`), `ROUTE_CONFIGURATION` (`...route.v3.RouteConfiguration`), `CLUSTER_LOAD_ASSIGNMENT` (`...endpoint.v3.ClusterLoadAssignment`), `SECRET` (`...tls.v3.Secret`), `SCOPED_ROUTE_CONFIGURATION` (`...route.v3.ScopedRouteConfiguration`), `VIRTUAL_HOST` (`...route.v3.VirtualHost`), `RUNTIME` (`...runtime.v3.Runtime`); `new(url: Text)`, `value(&self) -> &Text` |
| `ResourceName` | `new(name: Text)`, `value(&self) -> &Text`, `xdstp(authority: &Text, type_: &Text, path: &Text) -> ResourceName` (formata `xdstp://<authority>/<type>/<path>`) |
| `XdsNode` (`Node`) | Campos públicos `id`, `cluster`, `locality_region`, `locality_zone`, `locality_subzone`, `user_agent_name` (`"verum-xds"`), `user_agent_version` (`"0.1"`), `metadata_json` (`"{}"`); construtores `new(id, cluster)`, `with_locality(region, zone, subzone)`, `with_user_agent(name, version)`, `with_metadata_json(json)` |
| `AdsAuth` | `None` (texto simples salvo esquema `https://` ou `grpcs://`), `MutualTls { cert_chain_pem, private_key_pem, ca_bundle_pem }` (impõe TLS com identidade do cliente e ALPN `h2`), `Bearer(Text)` (envia `authorization: Bearer ...` nunca indexado via HPACK) |
| `AdsConfig` | Campos públicos `address`, `node`, `auth` (`AdsAuth.None`), `use_delta` (`true`), `initial_reconnect_backoff` (`500 ms`), `max_reconnect_backoff` (`30 s`), `keepalive_interval` (`15 s`), `initial_request_timeout` (`30 s`); construtores `new(address, node)`, `with_auth`, `with_use_delta`, `with_keepalive` |

### Referência da API de `core.mesh.xds.error` {#core-mesh-xds-error-api-reference}

`XdsError` implementa `Display`, `Debug`, `PartialEq` e `Eq`:

| Variante `XdsError` | Significado |
| --- | --- |
| `ConnectionLost(Text)` | Perda de transporte TCP/TLS/HTTP/2, `GOAWAY` ou reinicialização de stream |
| `AuthFailed(Text)` | Falha de autenticação ou TLS/mTLS (`Display` omite intencionalmente a string de detalhe para evitar vazar detalhes de oráculo mTLS/SPIFFE; `Debug` a preserva) |
| `InvalidResource { type_url, reason }` | Falha na decodificação protobuf, `type_url` incompatível ou handle de assinatura desconhecido |
| `Nack { message, detail }` | Reconhecimento negativo do plano de controle |
| `OverLimit { limit }` | Resposta excedeu o teto de contagem de recursos (`65536`) ou de tamanho de mensagem gRPC (`32 MiB`) |
| `UnsupportedType(Text)` | URL de tipo de recurso não tratado |
| `Cancelled` | Stream cancelado pelo chamador |
| `Closed` | Stream encerrado de forma limpa pelo par |

### Referência da API de `core.mesh.xds.resources` {#core-mesh-xds-resources-api-reference}

Os bytes protobuf brutos são sempre preservados em `XdsResource.raw_bytes` para
repassagem opaca de extensões.

| Tipo | Campos / Variantes |
| --- | --- |
| `XdsResource` | `type_url: Text`, `name: Text`, `version: Text`, `raw_bytes: List<Byte>`, `parsed: ParsedResource` |
| `ParsedResource` | `L(XdsListener)`, `C(Cluster)`, `R(RouteConfiguration)`, `E(ClusterLoadAssignment)`, `Opaque` |
| `XdsListener` (`Listener`) | `name`, `address`, `port: UInt16`, `filter_chains: List<FilterChain>`, `use_original_dst: Bool`, `transparent: Bool` (`FilterChain` transporta `name`, `server_names`, `transport_protocol`, `filters: List<NetworkFilter>`, `tls_context: Maybe<DownstreamTlsContext>`) |
| `Cluster` | `name`, `type_: ClusterDiscoveryType` (`Static`, `StrictDns`, `LogicalDns`, `Eds`, `OriginalDst`), `lb_policy: LbPolicy` (`RoundRobin`, `LeastRequest`, `Random`, `Maglev`, `RingHash`, `ClusterProvided`), `connect_timeout: Duration`, `tls_context: Maybe<UpstreamTlsContext>`, `http2_options: Maybe<Http2Options>` |
| `RouteConfiguration` | `name`, `virtual_hosts: List<VirtualHost>` (`VirtualHost` contém `name`, `domains`, `routes: List<Route>`, `require_tls`; `Route` contém `match_: RouteMatch` [`Prefix`, `Path`, `RegexMatch`, `Connect`], `action: RouteAction` [`ForwardCluster(Text)`, `WeightedClusters(List<WeightedCluster>)`, `Redirect(Text)`, `DirectResponse { code, body }`], `metadata_json`) |
| `ClusterLoadAssignment` | `cluster_name`, `endpoints: List<LocalityLbEndpoints>` (`region`, `zone`, `sub_zone`, `priority`, `lb_weight`, `endpoints: List<LbEndpoint>` com `address`, `port`, `weight`, `health_status: HealthStatus` [`Unknown`, `Healthy`, `Unhealthy`, `Draining`, `Degraded`]) |

### Referência da API de `core.mesh.xds.client` {#core-mesh-xds-client-api-reference}

| Tipo / Método | Assinatura | Comportamento |
| --- | --- | --- |
| `AdsClient.connect` | `async fn(config: AdsConfig) -> Result<AdsClient, XdsError>` | Conecta TCP/TLS, executa prefácio HTTP/2 + handshake `SETTINGS` e abre o stream ADS bidirecional |
| `AdsClient.subscribe` | `async fn(&self, type_url: TypeUrl, resource_names: &[ResourceName]) -> Result<XdsSubscription, XdsError>` | Assina `type_url` (fatia vazia = curinga) |
| `AdsClient.update_watch` | `async fn(&self, subscription: &XdsSubscription, resource_names: &[ResourceName]) -> Result<(), XdsError>` | Substitui o conjunto observado (calcula adições/remoções delta no modo Delta) |
| `AdsClient.unsubscribe` | `async fn(&self, subscription: XdsSubscription) -> Result<(), XdsError>` | Cancela uma observação ativa |
| `AdsClient.next_response` | `async fn(&self) -> Result<DiscoveryEvent, XdsError>` | Lê e decodifica a próxima mensagem SotW ou Delta |
| `AdsClient.ack` | `async fn(&self, type_url: TypeUrl, version: &Text, nonce: &Text) -> Result<(), XdsError>` | Confirma uma resposta de descoberta |
| `AdsClient.nack` | `async fn(&self, type_url: TypeUrl, version: &Text, nonce: &Text, reason: &Text) -> Result<(), XdsError>` | Rejeita uma resposta de descoberta com um detalhe de erro |
| `AdsClient.close` | `async fn(&self) -> Result<(), XdsError>` | Fecha pela metade o stream e envia `GOAWAY` HTTP/2 |
| `DiscoveryEvent` | `Sotw(DiscoveryResponse)`, `Delta(DiscoveryDelta)`, `Reconnected { at: Instant }`, `Disconnected(Text)` | Tipo unificado de fluxo de eventos |

## `core.mesh.k8s` — Kubernetes REST + CRDs da Gateway API {#core-mesh-k8s-kubernetes-rest-gateway-api-crds}

`mount core.mesh.k8s.*;` reexporta `KubeConfig`, `ClusterEndpoint`, `AuthInfo`,
`KubeConfigError`, `KubeClient`, `KubeError`, `K8sJsonResource`, `ListOptions`,
`WatchEvent`, `Patch`, `Gateway`, `GatewayClass`, `Listener` (`K8sListener`),
`ListenerAddress`, `ListenerTls`, `HTTPRoute`, `HttpRouteRule`,
`HttpRouteMatch`, `HttpBackendRef`, `TLSRoute` e `TlsRouteRule`.
(`WatchStream<T>` reside em `core.mesh.k8s.client`; `HttpRouteFilter` e os
tipos companheiros de rota residem em `core.mesh.k8s.httproute`.)

### Inicialização do cliente, watch e server-side apply {#client-bootstrap-watch-and-server-side-apply}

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

    // Patch de server-side apply:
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

### Configuração e autenticação (`core.mesh.k8s.config`) {#configuration-and-authentication-core-mesh-k8s-config}

| Tipo | API / Variantes | Notas |
| --- | --- | --- |
| `KubeConfig` | `async load_default() -> Result<KubeConfig, KubeConfigError>` (`$KUBECONFIG` → `~/.kube/config` → conta de serviço in-cluster), `async load_context(&path, &context)`, `from_endpoint(cluster, auth)`, `with_namespace(ns)`, `cluster()`, `auth()`, `namespace()` | Analisa kubeconfigs YAML e JSON em Verum puro |
| `ClusterEndpoint` | `server: Text`, `ca_bundle_pem: Maybe<Text>`, `insecure_skip_verify: Bool` | Endpoint do API-server alvo e confiança TLS |
| `AuthInfo` | `Token(Text)`, `ClientCertificate { cert_pem, key_pem }`, `ExecPlugin { command, args, env_json }`, `InCluster` | `KubeClient.connect` não executa binários `ExecPlugin` diretamente — ele retorna `KubeError.Unauthorized` para que os chamadores realizem a troca externa de tokens |
| `KubeConfigError` | `NotFound(Text)`, `InvalidYaml(Text)`, `ContextNotFound(Text)`, `NoAuth(Text)`, `IoFailure(Text)` (`Display`, `Debug`, `PartialEq`, `Eq`) | Erros de carregamento de configuração |

### CRUD do cliente, watch e erros (`core.mesh.k8s.client`) {#client-crud-watch-and-errors-core-mesh-k8s-client}

| Tipo / Protocolo | API / Variantes |
| --- | --- |
| `KubeError` | `NotFound(Text)`, `Unauthorized(Text)`, `Forbidden(Text)`, `Conflict(Text)`, `ServerError { status, message }`, `InvalidResource(Text)`, `RequestTimeout`, `RateLimited { retry_after: Duration }`, `BadApiResponse(Text)`, `Cancelled` (`Display`, `Debug`, `PartialEq`, `Eq`) |
| `K8sJsonResource` | Protocolo com `fn from_kube_json(value: JsonValue) -> Result<Self, KubeError>` e `fn to_kube_json(&self) -> JsonValue`. Implementações integradas: `JsonValue`, `Text`, `GatewayClass`, `Gateway`, `HTTPRoute`, `TLSRoute`. |
| `ListOptions` | `new()`, `with_labels(selector)`, `with_fields(selector)`, `with_resource_version(v)`, `with_limit(n: UInt32)`, `with_continue(token)`, `with_timeout(Duration)` |
| `Patch` | `StrategicMerge(Text)` (`application/strategic-merge-patch+json`), `JsonMerge(Text)` (`application/merge-patch+json`), `JsonPatch(Text)` (`application/json-patch+json`), `Apply { field_manager, body }` (`application/apply-patch+yaml` com `force=true`) |
| `WatchEvent<T>` | `Added(T)`, `Modified(T)`, `Deleted(T)`, `Bookmark { resource_version }`, `Expired(Text)` (HTTP 410), `StreamError(KubeError)` |
| `WatchStream<T>` | NDJSON em streaming sobre HTTP/1.1 (bruto ou chunked, teto de linha de 8 MiB) implementando `AsyncIterator<Item = WatchEvent<T>>` (use `.next().await`) e `Stream<Item = WatchEvent<T>>` não bloqueante |
| `KubeClient` | `async connect(config)`, `namespace(&self) -> &Maybe<Text>`, `async list<T: K8sJsonResource>(api_version, resource, namespace, options)`, `async get<T: K8sJsonResource>(api_version, resource, namespace, name)`, `async create<T: K8sJsonResource>(api_version, resource, namespace, body)`, `async patch<T: K8sJsonResource>(api_version, resource, namespace, name, patch)`, `async delete(api_version, resource, namespace, name)`, `watch<T: K8sJsonResource>(api_version, resource, namespace, options, token) -> WatchStream<T>`, `async close(&self)` |

### Esquemas CRD da Gateway API (`gateway`, `httproute`, `tlsroute`) {#gateway-api-v1-crd-schemas-gateway-httproute-tlsroute}

`GatewayClass`, `Gateway` e `HTTPRoute` têm como alvo a Gateway API `v1`; `TLSRoute` tem como alvo o esquema experimental `gateway.networking.k8s.io/v1alpha2`.

| Submódulo | Tipos e variantes |
| --- | --- |
| `core.mesh.k8s.gateway` | `GatewayClass` (`name`, `controller_name`, `parameters_ref: Maybe<ParametersRef>`), `Gateway` (`name`, `namespace`, `gateway_class_name`, `listeners: List<K8sListener>`, `addresses: List<ListenerAddress>`), `K8sListener` (`Listener`: `name`, `port`, `protocol: ListenerProtocol` [`Http`, `Https`, `Tcp`, `Tls`, `Udp`, `Grpc`], `hostname`, `tls: Maybe<ListenerTls>`, `allowed_routes: AllowedRoutes`), `ListenerTls` (`mode: TlsMode` [`Terminate`, `Passthrough`], `certificate_refs: List<SecretObjectReference>`), `AddressType` (`IPAddress`, `Hostname`, `NamedAddress`), `FromNamespaces` (`All`, `Selector(Text)`, `Same`), `RouteGroupKind` |
| `core.mesh.k8s.httproute` | `HTTPRoute` (`name`, `namespace`, `parent_refs: List<ParentReference>`, `hostnames`, `rules: List<HttpRouteRule>`), `HttpRouteRule` (`name`, `matches: List<HttpRouteMatch>`, `filters: List<HttpRouteFilter>`, `backend_refs: List<HttpBackendRef>`, `timeouts: Maybe<HttpTimeouts>`, `session_persistence: Maybe<SessionPersistence>`), `PathMatchType` (`Exact`, `PathPrefix`, `RegularExpression`), `HeaderMatchType` (`HExact`, `HRegularExpression`), `HttpPathModifier` (`ReplaceFullPath(Text)`, `ReplacePrefixMatch(Text)`), `SessionType` (`Cookie`, `HeaderStrategy`) |
| `core.mesh.k8s.tlsroute` | `TLSRoute` (`name`, `namespace`, `parent_refs: List<ParentReference>`, `hostnames`, `rules: List<TlsRouteRule>`), `TlsRouteRule` (`name`, `backend_refs: List<TlsBackendRef>`), `TlsBackendRef` (`group`, `kind`, `name`, `namespace`, `port`, `weight`) |

#### Todas as seis variantes de `HttpRouteFilter` (`core.mesh.k8s.httproute`) {#all-six-httproutefilter-variants-core-mesh-k8s-httproute}

| Variante | Campos públicos |
| --- | --- |
| `RequestHeaderModifier` | `set: List<(Text, Text)>`, `add: List<(Text, Text)>`, `remove: List<Text>` |
| `ResponseHeaderModifier` | `set: List<(Text, Text)>`, `add: List<(Text, Text)>`, `remove: List<Text>` |
| `RequestRedirect` | `scheme: Maybe<Text>`, `hostname: Maybe<Text>`, `path: Maybe<HttpPathModifier>`, `port: Maybe<UInt16>`, `status_code: Maybe<UInt16>` |
| `RequestMirror` | `backend: HttpBackendRef`, `percent: Maybe<UInt32>` |
| `URLRewrite` | `hostname: Maybe<Text>`, `path: Maybe<HttpPathModifier>` |
| `ExtensionRef` | `group: Text`, `kind: Text`, `name: Text` |

## Status {#status}

| Submódulo | Status | Suíte de conformidade |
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

## Veja também {#see-also}

- [`core.net`](/pt-br/docs/stdlib/net) — transportes clientes TCP, TLS 1.3 e HTTP/1.1 usados por `core.mesh`.
- [`core.net.http2`](/pt-br/docs/stdlib/http2) — enquadramento HTTP/2 e codec HPACK que dão suporte a `AdsClient`.
- [`core.protobuf`](/pt-br/docs/stdlib/protobuf) — codec wire protobuf em Verum puro usado pela codificação/decodificação xDS v3.
- [`core.security`](/pt-br/docs/stdlib/security) — primitivas SPIFFE/X.509 e TLS para identidades de malha mTLS.
- [`core.async`](/pt-br/docs/stdlib/async) — `AsyncIterator`, `Stream` e `CancellationToken` que conduzem `WatchStream<T>`.
