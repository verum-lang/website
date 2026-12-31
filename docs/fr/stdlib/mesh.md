---
sidebar_position: 40
title: mesh
description: "Intégration de maillage de services en pur Verum — Envoy xDS v3 Aggregated Discovery Service (SotW et Delta) sur HTTP/2 + protobuf, et client Kubernetes REST + CRD Gateway API sur HTTP/1.1 + TLS + JSON."
status: partial
status_detail: "Les tests de conformité de l'interpréteur réussissent sur l'ensemble des 9 sous-modules dans core-tests/mesh (xds.error, xds.types, xds.resources, xds.client, k8s.config, k8s.gateway, k8s.httproute, k8s.client et k8s.tlsroute) pour les types de données pures, les constructeurs, les ADT d'erreur et les modèles de correctif/configuration ; le streaming gRPC/HTTP en direct avec le plan de contrôle et la parité AOT native sont suivis séparément."
locale: "fr"
canonicalId: "stdlib/mesh"
canonicalSha256: "d82cb55e84de44ee"
slug: "/fr/docs/stdlib/mesh"
---

# `core.mesh` — intégration de maillage de services {#core-mesh-service-mesh-integration}

**Couche :** Anneau 5 (`domain` pour les types de données pures) et Anneau 5.5 (`integration-client` pour `core.mesh.xds.client` et `core.mesh.k8s`) · **Importation :** `mount core.mesh.xds.*;` ou `mount core.mesh.k8s.*;`

`core.mesh` fournit des primitives de maillage de services sans proxy en pur
Verum construites directement sur `core.net`, `core.protobuf` et
`core.encoding.json` avec zéro couche intermédiaire client C/C++ :

- **`core.mesh.xds`** — client Envoy xDS v3 Aggregated Discovery Service (ADS)
  prenant en charge les modes State-of-the-World (`StreamAggregatedResources`)
  et Delta (`DeltaAggregatedResources`) sur gRPC/HTTP/2 bidirectionnel, avec
  des vues typées pour les ressources LDS, CDS, RDS et EDS.
- **`core.mesh.k8s`** — client REST générique sur ressources pour le serveur
  d’API Kubernetes (`list`, `get`, `create`, `patch`, `delete`, `watch`) avec
  authentification kubeconfig et intra-cluster, plus les schémas typés Gateway
  API (`Gateway`, `GatewayClass`, `HTTPRoute` en v1, et `TLSRoute` expérimental
  en `v1alpha2`).

## Choisir une API de maillage {#choosing-a-mesh-api}

| Besoin | Utiliser | Module |
| --- | --- | --- |
| S’abonner aux plans de contrôle Envoy xDS v3 (ADS SotW ou Delta) pour LDS/CDS/RDS/EDS | `AdsClient`, `AdsConfig`, `Node`, `DiscoveryEvent`, `ParsedResource` | `core.mesh.xds` |
| Gérer les ressources du serveur d’API Kubernetes (`list`, `get`, `create`, `patch`, `delete`, `watch`) | `K8sClient`, `K8sConfig`, authentification kubeconfig / intra-cluster | `core.mesh.k8s` |
| Modéliser et réconcilier les CRD de routage Kubernetes Gateway API | `Gateway`, `GatewayClass`, `HTTPRoute`, `TLSRoute` | `core.mesh.k8s.{gateway, httproute, tlsroute}` |
| Pools amont en processus, bilans de santé, répartiteurs de charge, disjoncteurs et limiteurs de débit | [`core.net.proxy`](./proxy) | Boîte à outils de résilience du plan de données |
| Encadrement HTTP/2 / HPACK direct ou encodage filaire protobuf sous xDS | [`core.net.http2`](./http2) ou [`core.protobuf`](./protobuf) | Modules filaires de plus bas niveau |

## `core.mesh.xds` — Envoy xDS v3 ADS {#core-mesh-xds-envoy-xds-v3-ads}

`mount core.mesh.xds.*;` réexporte `XdsError`, `TypeUrl`, `ResourceName`,
`Node` (`XdsNode`), `AdsAuth`, `AdsConfig`, `Listener` (`XdsListener`),
`Cluster`, `RouteConfiguration`, `ClusterLoadAssignment`, `XdsResource`,
`ParsedResource`, `AdsClient`, `Subscription` (`XdsSubscription`),
`DiscoveryResponse`, `DiscoveryDelta` et `DiscoveryEvent`.

### Constructeur pur de nœud et de configuration xDS (exécutable sans plan de contrôle) {#pure-xds-config}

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

### Démarrage rapide : connexion, abonnement et boucle de découverte {#quick-start-connect-subscribe-and-discovery-loop}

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

### Référence d’API `core.mesh.xds.types` {#core-mesh-xds-types-api-reference}

| Type | Constantes / Variantes / Méthodes |
| --- | --- |
| `TypeUrl` | `LISTENER` (`type.googleapis.com/envoy.config.listener.v3.Listener`), `CLUSTER` (`...cluster.v3.Cluster`), `ROUTE_CONFIGURATION` (`...route.v3.RouteConfiguration`), `CLUSTER_LOAD_ASSIGNMENT` (`...endpoint.v3.ClusterLoadAssignment`), `SECRET` (`...tls.v3.Secret`), `SCOPED_ROUTE_CONFIGURATION` (`...route.v3.ScopedRouteConfiguration`), `VIRTUAL_HOST` (`...route.v3.VirtualHost`), `RUNTIME` (`...runtime.v3.Runtime`) ; `new(url: Text)`, `value(&self) -> &Text` |
| `ResourceName` | `new(name: Text)`, `value(&self) -> &Text`, `xdstp(authority: &Text, type_: &Text, path: &Text) -> ResourceName` (formate `xdstp://<authority>/<type>/<path>`) |
| `XdsNode` (`Node`) | Champs publics `id`, `cluster`, `locality_region`, `locality_zone`, `locality_subzone`, `user_agent_name` (`"verum-xds"`), `user_agent_version` (`"0.1"`), `metadata_json` (`"{}"`) ; constructeurs `new(id, cluster)`, `with_locality(region, zone, subzone)`, `with_user_agent(name, version)`, `with_metadata_json(json)` |
| `AdsAuth` | `None` (en clair sauf schéma `https://` ou `grpcs://`), `MutualTls { cert_chain_pem, private_key_pem, ca_bundle_pem }` (impose TLS avec identité client et ALPN `h2`), `Bearer(Text)` (envoie `authorization: Bearer ...` sans indexation via HPACK) |
| `AdsConfig` | Champs publics `address`, `node`, `auth` (`AdsAuth.None`), `use_delta` (`true`), `initial_reconnect_backoff` (`500 ms`), `max_reconnect_backoff` (`30 s`), `keepalive_interval` (`15 s`), `initial_request_timeout` (`30 s`) ; constructeurs `new(address, node)`, `with_auth`, `with_use_delta`, `with_keepalive` |

### Référence d’API `core.mesh.xds.error` {#core-mesh-xds-error-api-reference}

`XdsError` implémente `Display`, `Debug`, `PartialEq` et `Eq` :

| Variante `XdsError` | Signification |
| --- | --- |
| `ConnectionLost(Text)` | Perte de transport TCP/TLS/HTTP/2, GOAWAY ou réinitialisation de flux |
| `AuthFailed(Text)` | Échec d’authentification ou TLS/mTLS (`Display` omet délibérément la chaîne de détail pour éviter la fuite d’oracles mTLS/SPIFFE ; `Debug` la conserve) |
| `InvalidResource { type_url, reason }` | Échec de décodage protobuf, `type_url` discordant ou poignée d’abonnement inconnue |
| `Nack { message, detail }` | Acquittement négatif depuis le plan de contrôle |
| `OverLimit { limit }` | La réponse a dépassé le plafond de nombre de ressources (`65536`) ou de taille de message gRPC (`32 MiB`) |
| `UnsupportedType(Text)` | URL de type de ressource non gérée |
| `Cancelled` | Flux annulé par l’appelant |
| `Closed` | Flux fermé proprement par le pair |

### Référence d’API `core.mesh.xds.resources` {#core-mesh-xds-resources-api-reference}

Les octets protobuf bruts sont toujours préservés dans `XdsResource.raw_bytes`
pour le transfert d’extensions opaques.

| Type | Champs / Variantes |
| --- | --- |
| `XdsResource` | `type_url: Text`, `name: Text`, `version: Text`, `raw_bytes: List<Byte>`, `parsed: ParsedResource` |
| `ParsedResource` | `L(XdsListener)`, `C(Cluster)`, `R(RouteConfiguration)`, `E(ClusterLoadAssignment)`, `Opaque` |
| `XdsListener` (`Listener`) | `name`, `address`, `port: UInt16`, `filter_chains: List<FilterChain>`, `use_original_dst: Bool`, `transparent: Bool` (`FilterChain` porte `name`, `server_names`, `transport_protocol`, `filters: List<NetworkFilter>`, `tls_context: Maybe<DownstreamTlsContext>`) |
| `Cluster` | `name`, `type_: ClusterDiscoveryType` (`Static`, `StrictDns`, `LogicalDns`, `Eds`, `OriginalDst`), `lb_policy: LbPolicy` (`RoundRobin`, `LeastRequest`, `Random`, `Maglev`, `RingHash`, `ClusterProvided`), `connect_timeout: Duration`, `tls_context: Maybe<UpstreamTlsContext>`, `http2_options: Maybe<Http2Options>` |
| `RouteConfiguration` | `name`, `virtual_hosts: List<VirtualHost>` (`VirtualHost` contient `name`, `domains`, `routes: List<Route>`, `require_tls` ; `Route` contient `match_: RouteMatch` [`Prefix`, `Path`, `RegexMatch`, `Connect`], `action: RouteAction` [`ForwardCluster(Text)`, `WeightedClusters(List<WeightedCluster>)`, `Redirect(Text)`, `DirectResponse { code, body }`], `metadata_json`) |
| `ClusterLoadAssignment` | `cluster_name`, `endpoints: List<LocalityLbEndpoints>` (`region`, `zone`, `sub_zone`, `priority`, `lb_weight`, `endpoints: List<LbEndpoint>` avec `address`, `port`, `weight`, `health_status: HealthStatus` [`Unknown`, `Healthy`, `Unhealthy`, `Draining`, `Degraded`]) |

### Référence d’API `core.mesh.xds.client` {#core-mesh-xds-client-api-reference}

| Type / Méthode | Signature | Comportement |
| --- | --- | --- |
| `AdsClient.connect` | `async fn(config: AdsConfig) -> Result<AdsClient, XdsError>` | Établit la connexion TCP/TLS, exécute la préface HTTP/2 et la négociation SETTINGS, puis ouvre le flux ADS bidirectionnel |
| `AdsClient.subscribe` | `async fn(&self, type_url: TypeUrl, resource_names: &[ResourceName]) -> Result<XdsSubscription, XdsError>` | S’abonne à `type_url` (tranche vide = joker) |
| `AdsClient.update_watch` | `async fn(&self, subscription: &XdsSubscription, resource_names: &[ResourceName]) -> Result<(), XdsError>` | Remplace l’ensemble surveillé (calcule les ajouts/retraits différentiels en mode Delta) |
| `AdsClient.unsubscribe` | `async fn(&self, subscription: XdsSubscription) -> Result<(), XdsError>` | Annule une veille active |
| `AdsClient.next_response` | `async fn(&self) -> Result<DiscoveryEvent, XdsError>` | Lit et décode le prochain message SotW ou Delta |
| `AdsClient.ack` | `async fn(&self, type_url: TypeUrl, version: &Text, nonce: &Text) -> Result<(), XdsError>` | Acquitte une réponse de découverte |
| `AdsClient.nack` | `async fn(&self, type_url: TypeUrl, version: &Text, nonce: &Text, reason: &Text) -> Result<(), XdsError>` | Rejette une réponse de découverte avec un détail d’erreur |
| `AdsClient.close` | `async fn(&self) -> Result<(), XdsError>` | Demi-ferme le flux et envoie `GOAWAY` HTTP/2 |
| `DiscoveryEvent` | `Sotw(DiscoveryResponse)`, `Delta(DiscoveryDelta)`, `Reconnected { at: Instant }`, `Disconnected(Text)` | Type unifié du flux d’événements |

## `core.mesh.k8s` — REST Kubernetes + CRD Gateway API {#core-mesh-k8s-kubernetes-rest-gateway-api-crds}

`mount core.mesh.k8s.*;` réexporte `KubeConfig`, `ClusterEndpoint`, `AuthInfo`,
`KubeConfigError`, `KubeClient`, `KubeError`, `K8sJsonResource`, `ListOptions`,
`WatchEvent`, `Patch`, `Gateway`, `GatewayClass`, `Listener` (`K8sListener`),
`ListenerAddress`, `ListenerTls`, `HTTPRoute`, `HttpRouteRule`,
`HttpRouteMatch`, `HttpBackendRef`, `TLSRoute` et `TlsRouteRule`.
(`WatchStream<T>` réside dans `core.mesh.k8s.client` ; `HttpRouteFilter` et
les types de routes associés résident dans `core.mesh.k8s.httproute`.)

### Amorçage client, veille et application côté serveur {#client-bootstrap-watch-and-server-side-apply}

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

    // Correctif Server-side apply :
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

### Configuration et authentification (`core.mesh.k8s.config`) {#configuration-and-authentication-core-mesh-k8s-config}

| Type | API / Variantes | Notes |
| --- | --- | --- |
| `KubeConfig` | `async load_default() -> Result<KubeConfig, KubeConfigError>` (`$KUBECONFIG` → `~/.kube/config` → compte de service intra-cluster), `async load_context(&path, &context)`, `from_endpoint(cluster, auth)`, `with_namespace(ns)`, `cluster()`, `auth()`, `namespace()` | Analyse les kubeconfigs YAML et JSON en pur Verum |
| `ClusterEndpoint` | `server: Text`, `ca_bundle_pem: Maybe<Text>`, `insecure_skip_verify: Bool` | Point de terminaison cible du serveur d’API et confiance TLS |
| `AuthInfo` | `Token(Text)`, `ClientCertificate { cert_pem, key_pem }`, `ExecPlugin { command, args, env_json }`, `InCluster` | `KubeClient.connect` n’exécute pas directement les binaires `ExecPlugin` — il retourne `KubeError.Unauthorized` afin que les appelants effectuent l’échange de jeton en externe |
| `KubeConfigError` | `NotFound(Text)`, `InvalidYaml(Text)`, `ContextNotFound(Text)`, `NoAuth(Text)`, `IoFailure(Text)` (`Display`, `Debug`, `PartialEq`, `Eq`) | Erreurs de chargement de configuration |

### CRUD client, veille et erreurs (`core.mesh.k8s.client`) {#client-crud-watch-and-errors-core-mesh-k8s-client}

| Type / Protocole | API / Variantes |
| --- | --- |
| `KubeError` | `NotFound(Text)`, `Unauthorized(Text)`, `Forbidden(Text)`, `Conflict(Text)`, `ServerError { status, message }`, `InvalidResource(Text)`, `RequestTimeout`, `RateLimited { retry_after: Duration }`, `BadApiResponse(Text)`, `Cancelled` (`Display`, `Debug`, `PartialEq`, `Eq`) |
| `K8sJsonResource` | Protocole doté de `fn from_kube_json(value: JsonValue) -> Result<Self, KubeError>` et `fn to_kube_json(&self) -> JsonValue`. Implémentations intégrées : `JsonValue`, `Text`, `GatewayClass`, `Gateway`, `HTTPRoute`, `TLSRoute`. |
| `ListOptions` | `new()`, `with_labels(selector)`, `with_fields(selector)`, `with_resource_version(v)`, `with_limit(n: UInt32)`, `with_continue(token)`, `with_timeout(Duration)` |
| `Patch` | `StrategicMerge(Text)` (`application/strategic-merge-patch+json`), `JsonMerge(Text)` (`application/merge-patch+json`), `JsonPatch(Text)` (`application/json-patch+json`), `Apply { field_manager, body }` (`application/apply-patch+yaml` avec `force=true`) |
| `WatchEvent<T>` | `Added(T)`, `Modified(T)`, `Deleted(T)`, `Bookmark { resource_version }`, `Expired(Text)` (HTTP 410), `StreamError(KubeError)` |
| `WatchStream<T>` | NDJSON en flux continu sur HTTP/1.1 (brut ou par morceaux, plafond de ligne de 8 Mio) implémentant `AsyncIterator<Item = WatchEvent<T>>` (utilisez `.next().await`) et `Stream<Item = WatchEvent<T>>` non bloquant |
| `KubeClient` | `async connect(config)`, `namespace(&self) -> &Maybe<Text>`, `async list<T: K8sJsonResource>(api_version, resource, namespace, options)`, `async get<T: K8sJsonResource>(api_version, resource, namespace, name)`, `async create<T: K8sJsonResource>(api_version, resource, namespace, body)`, `async patch<T: K8sJsonResource>(api_version, resource, namespace, name, patch)`, `async delete(api_version, resource, namespace, name)`, `watch<T: K8sJsonResource>(api_version, resource, namespace, options, token) -> WatchStream<T>`, `async close(&self)` |

### Schémas CRD Gateway API (`gateway`, `httproute`, `tlsroute`) {#gateway-api-v1-crd-schemas-gateway-httproute-tlsroute}

`GatewayClass`, `Gateway` et `HTTPRoute` ciblent Gateway API `v1` ; `TLSRoute` cible le schéma expérimental `gateway.networking.k8s.io/v1alpha2`.

| Sous-module | Types et variantes |
| --- | --- |
| `core.mesh.k8s.gateway` | `GatewayClass` (`name`, `controller_name`, `parameters_ref: Maybe<ParametersRef>`), `Gateway` (`name`, `namespace`, `gateway_class_name`, `listeners: List<K8sListener>`, `addresses: List<ListenerAddress>`), `K8sListener` (`Listener` : `name`, `port`, `protocol: ListenerProtocol` [`Http`, `Https`, `Tcp`, `Tls`, `Udp`, `Grpc`], `hostname`, `tls: Maybe<ListenerTls>`, `allowed_routes: AllowedRoutes`), `ListenerTls` (`mode: TlsMode` [`Terminate`, `Passthrough`], `certificate_refs: List<SecretObjectReference>`), `AddressType` (`IPAddress`, `Hostname`, `NamedAddress`), `FromNamespaces` (`All`, `Selector(Text)`, `Same`), `RouteGroupKind` |
| `core.mesh.k8s.httproute` | `HTTPRoute` (`name`, `namespace`, `parent_refs: List<ParentReference>`, `hostnames`, `rules: List<HttpRouteRule>`), `HttpRouteRule` (`name`, `matches: List<HttpRouteMatch>`, `filters: List<HttpRouteFilter>`, `backend_refs: List<HttpBackendRef>`, `timeouts: Maybe<HttpTimeouts>`, `session_persistence: Maybe<SessionPersistence>`), `PathMatchType` (`Exact`, `PathPrefix`, `RegularExpression`), `HeaderMatchType` (`HExact`, `HRegularExpression`), `HttpPathModifier` (`ReplaceFullPath(Text)`, `ReplacePrefixMatch(Text)`), `SessionType` (`Cookie`, `HeaderStrategy`) |
| `core.mesh.k8s.tlsroute` | `TLSRoute` (`name`, `namespace`, `parent_refs: List<ParentReference>`, `hostnames`, `rules: List<TlsRouteRule>`), `TlsRouteRule` (`name`, `backend_refs: List<TlsBackendRef>`), `TlsBackendRef` (`group`, `kind`, `name`, `namespace`, `port`, `weight`) |

#### Les six variantes de `HttpRouteFilter` (`core.mesh.k8s.httproute`) {#all-six-httproutefilter-variants-core-mesh-k8s-httproute}

| Variante | Champs publics |
| --- | --- |
| `RequestHeaderModifier` | `set: List<(Text, Text)>`, `add: List<(Text, Text)>`, `remove: List<Text>` |
| `ResponseHeaderModifier` | `set: List<(Text, Text)>`, `add: List<(Text, Text)>`, `remove: List<Text>` |
| `RequestRedirect` | `scheme: Maybe<Text>`, `hostname: Maybe<Text>`, `path: Maybe<HttpPathModifier>`, `port: Maybe<UInt16>`, `status_code: Maybe<UInt16>` |
| `RequestMirror` | `backend: HttpBackendRef`, `percent: Maybe<UInt32>` |
| `URLRewrite` | `hostname: Maybe<Text>`, `path: Maybe<HttpPathModifier>` |
| `ExtensionRef` | `group: Text`, `kind: Text`, `name: Text` |

## Statut {#status}

| Sous-module | Statut | Suite de conformité |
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

## Voir aussi {#see-also}

- [`core.net`](./net.md) — transports clients TCP, TLS 1.3 et HTTP/1.1 utilisés par `core.mesh`.
- [`core.net.http2`](./http2.md) — encadrement HTTP/2 et codec HPACK alimentant `AdsClient`.
- [`core.protobuf`](./protobuf.md) — codec filaire protobuf en pur Verum utilisé pour l’encodage/décodage xDS v3.
- [`core.security`](./security.md) — primitives SPIFFE/X.509 et TLS pour les identités de maillage mTLS.
- [`core.async`](./async.md) — `AsyncIterator`, `Stream` et `CancellationToken` pilotant `WatchStream<T>`.
