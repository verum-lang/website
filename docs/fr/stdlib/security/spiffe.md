---
sidebar_position: 10
title: "spiffe — identité des charges de travail (SPIFFE / SPIRE)"
description: "Identité des charges de travail SPIFFE — X.509-SVID, JWT-SVID, paquets de confiance et client de l’API Workload SPIRE."
status: partial
status_detail: "spiffe.id et spiffe.svid résident dans l’anneau 5 (domain) et réussissent sous l’interpréteur (core-tests/security/spiffe/{id, svid}) ; spiffe.workload_api réside dans l’anneau 5.5 (integration-client) avec une couverture des constantes de socket et de WorkloadApiError dans core-tests/security/spiffe/workload_api, tandis que le RPC UDS en direct vers l’agent SPIRE nécessite un socket d’agent actif."
locale: "fr"
canonicalId: "stdlib/security/spiffe"
canonicalSha256: "2fef9aca4d0c452c"
slug: "/fr/docs/stdlib/security/spiffe"
---

# `core.security.spiffe` — identité des charges de travail {#core-security-spiffe-workload-identity}

**Anneau 5 (`id`, `svid`) / Anneau 5.5 (`workload_api`) — URI SPIFFE, SVID X.509/JWT et client de l’API SPIRE Workload en pur Verum**

:::note{title="Implémentation du transport et couverture de tests"}

`core.security.spiffe.workload_api` implémente l’API SPIFFE Workload
directement en Verum pur sous forme de gRPC sur HTTP/2 via un socket de domaine
Unix (`core.net.unix`, `core.net.http2`, `core.protobuf.wire` et
`core.security.x509`).

Les types d’analyse et de validation des identifiants SPIFFE, les types
SVID/paquet ainsi que les constantes de socket et la taxonomie d’erreurs de
l’API Workload sont exercés dans
`core-tests/security/spiffe/{id, svid, workload_api}` (réussissant sous
l’interpréteur). Les appels de bout en bout à l’API Workload nécessitent un
socket d’agent SPIRE actif ainsi que l’exécution du moteur asynchrone et
nécessitent une validation d’intégration distincte.

:::


## Démarrage rapide {#quick-start}

Analysez et validez une URI de charge de travail SPIFFE sans avoir besoin d’un agent SPIRE actif :

```verum
mount core.security.spiffe.id.{SpiffeId};

fn main() {
    let id = SpiffeId.parse(&"spiffe://prod.example.org/ns/payments/sa/checkout").unwrap();
    assert_eq(id.trust_domain().as_str(), "prod.example.org");
    assert_eq(id.path(), "/ns/payments/sa/checkout");
    assert(SpiffeId.parse(&"https://prod.example.org/wrong").is_err());
    print(f"spiffe ok: {id.to_uri()}\n");
}
```

## Qu’est-ce que SPIFFE et pourquoi est-ce important ? {#what-is-spiffe-and-why-does-it-matter}

Le **Secure Production Identity Framework For Everyone** (SPIFFE) est la réponse
standard de l’industrie à une question d’apparence simple : « quelle est
l’identité de cette charge de travail ? »

Dans les déploiements cloud-natifs, l’ancien modèle — pare-feu par adresses IP,
comptes de service à longue durée de vie, TLS mutuel avec certificats gérés à la
main — s’effondre à grande échelle :

- Les pods sont éphémères ; leurs adresses IP changent constamment.
- Les comptes de service Kubernetes n’ont qu’une portée locale au cluster.
- La rotation manuelle des certificats est source d’erreurs ; les pannes liées à
  l’expiration de certificats sont célèbres (Microsoft Azure, Slack, GitHub, …).
- Les flottes multi-clusters et multi-clouds ont besoin d’un espace de noms
  d’identités unifié.

SPIFFE résout cela grâce à :

1. **SPIFFE ID** — une URI nommant une charge de travail de manière uniforme à
   travers l’infrastructure : `spiffe://<trust-domain>/<path>`.
2. **SVID** — le justificatif cryptographique attestant l’identifiant. Deux
   variantes : X.509-SVID (certificats) et JWT-SVID (jetons bearer).
3. **Workload API** — un agent local sur socket de domaine Unix
   (généralement [SPIRE](https://spiffe.io/docs/latest/spire-about/)) qui
   délivre des SVID à courte durée de vie et assure leur rotation automatique.
4. **Paquets de confiance (Trust bundles)** — les clés publiques utilisées pour
   vérifier les SVID des charges de travail paires.

### La promesse en trois volets {#the-three-part-promise}

1. **Justificatifs à courte durée de vie** — des SVID généralement valides
   1 heure, renouvelés au bout de 30 minutes. Des clés perdues deviennent
   rapidement inutilisables.
2. **Zéro autorité ambiante** — un processus qui souhaite une identité doit se
   connecter au socket local de l’API Workload, prouvant son identité attestée
   par le noyau (UID, chemin de l’exécutable, métadonnées du pod K8s). L’agent
   délivre alors un SVID.
3. **Multiplateforme** — les identités se fédèrent entre clusters K8s, VM,
   bare-metal et serverless. Un seul protocole ; `spiffe://prod/service` garde
   une signification stable que la charge de travail s’exécute sur AWS EKS,
   GKE, une VM ou un serveur bare-metal.

## L’intégration dans Verum {#verum-s-integration}

Trois fichiers dans `core/security/spiffe/` :

| Fichier | Rôle |
|---|---|
| `id.vr` | Type `SpiffeId` — analyse, validation et rendu des URI `spiffe://...` |
| `svid.vr` | `X509Svid`, `JwtSvid`, paquets de confiance — justificatifs typés + état du vérificateur |
| `workload_api.vr` | Client de l’API SPIRE Workload — récupère les SVID, diffuse les mises à jour de rotation |

S’y ajoute un middleware Weft de plus haut niveau
([`core.net.weft.spiffe`](/fr/docs/stdlib/net/weft/spiffe) — hors de cette
arborescence) qui encapsule ces types dans `SpiffeAuthLayer<P>` et fournit
des validateurs cryptographiques en pur Verum d’anneau 5 aussi bien pour les
JWT-SVID (`validate_jwt_svid` / `validate_jwt_svid_at`) que pour les
X.509-SVID (`validate_x509_svid` / `validate_x509_svid_at`).

---

## `SpiffeId` — l’identité {#spiffeid-the-identity}

### Forme {#shape}

```verum
mount core.security.spiffe.id.{SpiffeId, SpiffeIdError};

public type SpiffeId is {
    trust_domain: Text,        // De type DNS, p. ex. "prod.example.com"
    path: Text,                 // Composant chemin, p. ex. "/ns/team/sa/billing"
};
```

Une URI SPIFFE ID ressemble à :

```
spiffe://prod.example.com/ns/billing/sa/api-gateway
       \__________________/\____________________/
        domaine de confiance       chemin
```

### API {#api}

```verum
implement SpiffeId {
    // Construction
    public fn new(trust_domain: Text, path: Text) -> Result<SpiffeId, SpiffeIdError>;
    public fn from_trust_domain(trust_domain: Text) -> Result<SpiffeId, SpiffeIdError>;
    public fn parse(input: &Text) -> Result<SpiffeId, SpiffeIdError>;

    // Accesseurs
    public fn trust_domain(&self) -> &Text;
    public fn path(&self) -> &Text;
    public fn is_trust_domain_id(&self) -> Bool;   // true ssi aucun composant de chemin

    // Rendu
    public fn to_uri(&self) -> Text;               // "spiffe://td/path"

    // Requêtes
    public fn is_member_of(&self, trust_domain: &Text) -> Bool;
}
```

### Règles de validation (issues de la spécification SPIFFE) {#validation-rules-from-the-spiffe-spec}

Domaine de confiance :

- 1 à 255 octets.
- Uniquement des minuscules `a-z`, `0-9`, `-`, `.`, `_` (les lettres majuscules sont rejetées avec `InvalidCharacters` ; seul le préfixe de schéma `spiffe://` est comparé sans tenir compte de la casse).

Chemin :

- Commence par `/` (ou est vide pour les identifiants de domaine de confiance
  uniquement).
- Caractères autorisés par `validate_path` : `a-z`, `A-Z`, `0-9`, `-`, `.`, `_`,
  `~`, `/`, `:`, `@`, `%` (les sous-délimiteurs RFC 3986 ne sont pas acceptés).
- Longueur totale de l’URI ≤ 2048 octets.

Une entrée invalide renvoie une erreur typée (`SpiffeId.parse` signale un schéma erroné par `MissingScheme` ; `InvalidScheme` est réservé dans l’énumération) :

```verum
public type SpiffeIdError is
    | Empty
    | MissingScheme
    | InvalidScheme(Text)
    | EmptyTrustDomain
    | InvalidTrustDomain { reason: Text }
    | PathTooLong { len: Int }
    | InvalidCharacters { at: Int, character: Byte };
```

### Exemple rapide {#quick-example}

```verum
mount core.security.spiffe.id.{SpiffeId};

let id = SpiffeId.parse(&"spiffe://prod.example.com/ns/billing/sa/api")?;
assert_eq(id.trust_domain(), &"prod.example.com");
assert_eq(id.path(), &"/ns/billing/sa/api");
assert(id.is_member_of(&"prod.example.com"));
```

---

## SVID — justificatifs d’identité {#svids-credentials}

Deux variantes, chacune associée à un type de *paquet de confiance* (*trust bundle*) correspondant.

### `X509Svid` — basé sur certificat {#x509svid-certificate-based}

```verum
// svid.vr réutilise les types de certificat et de clé de la pile X.509 plutôt
// que de définir ses propres variantes de blobs DER — un seul analyseur, un seul audit.
mount core.security.x509.credential.{Certificate, PrivateKey};

public type X509Svid is {
    /// SPIFFE ID lié dans le SAN URI du certificat feuille.
    id: SpiffeId,
    /// Certificat feuille en premier, suivi de la chaîne intermédiaire.
    cert_chain: List<Certificate>,
    /// Clé privée du certificat feuille (généralement ECDSA-P256 ou Ed25519).
    /// SENSIBLE — effacer avant libération.
    private_key: PrivateKey,
    /// Date NotAfter du certificat feuille.
    expires_at: Instant,
};

implement X509Svid {
    public fn new(id: SpiffeId, cert_chain: List<Certificate>,
                  private_key: PrivateKey, expires_at: Instant) -> X509Svid;
    public fn id(&self) -> &SpiffeId;
    public fn cert_chain(&self) -> &List<Certificate>;
    public fn private_key(&self) -> &PrivateKey;
    public fn expires_at(&self) -> Instant;
    public fn is_expired(&self, now: Instant) -> Bool;
}

public type X509Bundle is {
    trust_domain: Text,
    /// Certificats CA autorisés à signer les SVID pairs pour ce domaine de confiance.
    cas: List<Certificate>,
};

implement X509Bundle {
    public fn new(trust_domain: Text, cas: List<Certificate>) -> X509Bundle;
    public fn trust_domain(&self) -> &Text;
    public fn cas(&self) -> &List<Certificate>;
}

public type X509BundleSet is {
    /// Une entrée par domaine de confiance — les déploiements fédérés en contiennent plusieurs ;
    /// les déploiements à domaine unique en contiennent exactement une.
    bundles: List<X509Bundle>,
};
```

Cas d’usage — **TLS mutuel avec identité SPIFFE dans le SAN du certificat**. Le
certificat client de la poignée de main TLS est un `X509Svid` ; le serveur le
vérifie à l’aide de son `X509BundleSet`. Identité du pair = SAN URI SPIFFE dans
le certificat vérifié.

#### Utilitaires de certificat X.509 pour la vérification SPIFFE (`core.security.x509`) {#x-509-certificate-helpers-for-spiffe-verification-core-security-x509}

`X509Certificate` dans `core.security.x509.certificate` (réexporté depuis
`core.security.x509`) expose deux accesseurs de haut niveau utilisés lors de la
validation d’un X.509-SVID SPIFFE aux côtés de `is_ca()` et de la vérification
de chemin RFC 5280 §6.1 :

| Méthode | Signature | Sémantique |
| --- | --- | --- |
| `allows_client_auth` | `public fn allows_client_auth(&self) -> Bool` | Retourne `true` lorsque l’extension `extendedKeyUsage` est absente (permissive) ou inclut `ExtKeyUsagePurpose.ClientAuth` / `ExtKeyUsagePurpose.AnyPurpose`. |
| `uri_sans` | `public fn uri_sans(&self) -> List<Text>` | Retourne tous les Subject Alternative Names `uniformResourceIdentifier` (`GeneralName.Uri`) (RFC 5280 §4.2.1.6). Les certificats feuilles X.509-SVID SPIFFE doivent porter exactement un SAN URI encodant un `SpiffeId` valide. |

```verum
mount core.security.x509.{parse_certificate};
mount core.security.spiffe.id.{SpiffeId};

fn inspect_svid_leaf(leaf_der: &[Byte]) -> Result<SpiffeId, Text> {
    let cert = match parse_certificate(leaf_der) {
        Result.Ok(c)  => c,
        Result.Err(e) => return Result.Err(f"bad certificate DER: {e}"),
    };
    if cert.is_ca() || !cert.allows_client_auth() {
        return Result.Err("leaf certificate is not eligible for SPIFFE clientAuth");
    }
    let uris = cert.uri_sans();
    if uris.len() != 1 {
        return Result.Err("X.509-SVID leaf must contain exactly one URI SAN");
    }
    match SpiffeId.parse(&uris[0]) {
        Result.Ok(id) => Result.Ok(id),
        Result.Err(e) => Result.Err(f"invalid SPIFFE URI SAN: {e}"),
    }
}
```

Pour une vérification complète par paquet de confiance — combinant
`allows_client_auth()`, `uri_sans()`, la liaison au domaine de confiance et
`build_paths` / `validate_path` RFC 5280 §6.1 — consultez
[`core.net.weft.spiffe`](/fr/docs/stdlib/net/weft/spiffe).

### `JwtSvid` — basé sur jeton {#jwtsvid-token-based}

```verum
public type JwtSvid is {
    /// SPIFFE ID sujet (copie de la revendication JWT "sub").
    id: SpiffeId,
    /// Liste des audiences — revendication JWT "aud".
    audiences: List<Text>,
    /// JWT sérialisé sous forme compacte ("header.payload.signature").
    token: Text,
    /// Revendication "exp" analysée.
    expires_at: Instant,
    /// Revendication "iat" analysée, si présente.
    issued_at: Maybe<Instant>,
    /// Revendications restantes transmises telles quelles en JSON opaque.
    extra_claims: Text,
};

implement JwtSvid {
    public fn new(
        id: SpiffeId,
        audiences: List<Text>,
        token: Text,
        expires_at: Instant,
        issued_at: Maybe<Instant>,
        extra_claims: Text,
    ) -> JwtSvid;
    public fn id(&self) -> &SpiffeId;
    public fn token(&self) -> &Text;
    public fn audiences(&self) -> &List<Text>;
    public fn expires_at(&self) -> Instant;
    public fn issued_at(&self) -> &Maybe<Instant>;
    public fn is_expired(&self, now: Instant) -> Bool;
}

public type JwtBundle is {
    trust_domain: Text,
    /// JSON au format JWKS des clés de signature de confiance (RFC 7517).
    jwks: Text,
};

implement JwtBundle {
    public fn new(trust_domain: Text, jwks: Text) -> JwtBundle;
    public fn trust_domain(&self) -> &Text;
    public fn jwks(&self) -> &Text;
}
```

Cas d’usage — **`Authorization: Bearer ...` HTTP pour l’authentification de
service à service** lorsque mTLS est peu pratique (un proxy retire les
certificats clients, client navigateur, etc.). Le JWT transporte le SPIFFE ID
dans sa revendication `sub`.

### Ensembles de paquets et réponses {#bundle-sets}

`X509BundleSet` et `JwtBundleSet` contiennent un paquet par domaine de
confiance (`empty()`, `insert(bundle)`, `get(trust_domain)`, `all()`) — les
charges de travail ont généralement besoin de vérifier les pairs de leur propre
domaine de confiance ET de tous les domaines fédérés avec lesquels elles
interagissent. L’API Workload encapsule les lots dans `X509SvidResponse`
(`public svids`, `public bundles`, `new(...)`), `JwtSvidResponse`
(`public svids`, `new(...)`) et `JwtBundlesResponse` (`public bundles`,
`new(...)`).

---

## Client de l’API Workload — `core.security.spiffe.workload_api` {#workload-api-client-core-security-spiffe-workloadapi}

L’API SPIRE Workload s’exécute comme un agent local, à l’écoute sur un socket de
domaine Unix (par défaut `unix:///tmp/spire-agent/public/api.sock` ou
`unix:///run/spire/sockets/agent.sock`). Les processus s’y connectent et
reçoivent les SVID et paquets de confiance, renouvelés automatiquement.

### Découverte du socket {#socket-discovery}

```verum
mount core.security.spiffe.workload_api.{
    endpoint_socket, WorkloadApiClient, WorkloadApiError,
    X509SvidStream, JwtBundlesStream,
};

public fn endpoint_socket() -> Result<Text, WorkloadApiError>;
```

Résout le chemin du socket :

1. Variable d’environnement `SPIFFE_ENDPOINT_SOCKET` (supprime un préfixe `"unix://"` en tête ; renvoie `NoEndpointConfigured` si elle vaut `""` ou `"unix://"`).
2. Sinon, se rabat sur `DEFAULT_SOCKET` (`"/tmp/spire-agent/public/api.sock"`).

### Client {#client}

```verum
mount core.async.cancellation.{CancellationToken};

public type WorkloadApiClient is {
    socket_path: Text,
    // plus l’état interne opaque de session HTTP/2-sur-UDS
};

implement WorkloadApiClient {
    /// Connexion via la variable d’environnement / le chemin de socket par défaut.
    public async fn connect() -> Result<WorkloadApiClient, WorkloadApiError>;

    /// Connexion à un chemin UDS explicite (tests / déploiements non standard).
    public async fn connect_to(socket_path: &Text)
        -> Result<WorkloadApiClient, WorkloadApiError>;

    public fn socket_path(&self) -> &Text;

    /// Récupération ponctuelle d’un X.509-SVID. Pour les applications gérant la rotation,
    /// utilisez `x509_svid_stream` qui émet les mises à jour à chaque rotation.
    public async fn fetch_x509_svid(&self)
        -> Result<X509SvidResponse, WorkloadApiError>;

    /// Flux de mises à jour X.509-SVID. Émet à chaque rotation et à chaque
    /// changement de paquet de confiance. Respecte `token` pour l’annulation.
    public fn x509_svid_stream(&self, token: &CancellationToken) -> X509SvidStream;

    /// Récupère un JWT-SVID signé pour les audiences données. `subject` est
    /// optionnel — s’il est omis, l’agent choisit l’identité par défaut pour
    /// cette charge de travail.
    public async fn fetch_jwt_svid(
        &self,
        audiences: &[Text],
        subject: Maybe<&SpiffeId>,
    ) -> Result<JwtSvidResponse, WorkloadApiError>;

    /// Diffuse les mises à jour des paquets de confiance JWT.
    public fn jwt_bundles_stream(&self, token: &CancellationToken) -> JwtBundlesStream;

    /// Valide un JWT-SVID par rapport à l’audience donnée à l’aide du propre
    /// paquet de l’agent — pratique lorsque vous ne souhaitez pas gérer les
    /// paquets vous-même.
    public async fn validate_jwt_svid(
        &self,
        audience: &Text,
        token: &Text,
    ) -> Result<JwtSvid, WorkloadApiError>;

    public async fn close(&self) -> Result<(), WorkloadApiError>;
}
```

`X509SvidStream` et `JwtBundlesStream` implémentent tous deux
[`Stream`](/fr/docs/stdlib/async#stream) et
[`AsyncIterator`](/fr/docs/stdlib/async#stream) — utilisez soit
`.poll_next(cx)` soit `for await item in stream { ... }`.

### Erreurs {#errors}

```verum
public type WorkloadApiError is
    | NoEndpointConfigured              // SPIFFE_ENDPOINT_SOCKET vaut "" / "unix://" ou connect_to("")
    | ConnectFailed(UnixError)          // échec de connexion au socket
    | HandshakeFailed(Text)             // erreur de poignée de main gRPC / TLS
    | RpcError { public code: Int, public message: Text }
    | ResponseMalformed(Text)
    | SvidParseError(SpiffeIdError)     // SPIFFE ID invalide dans un SVID renvoyé
    | NoIdentityAvailable               // l’agent n’a aucun SVID pour cette charge de travail
    | Cancelled                          // jeton d’annulation déclenché
    | Closed;                            // client déjà fermé
```

### Exemple rapide — récupérer un SVID une fois {#quick-example-fetch-an-svid-once}

```verum
mount core.security.spiffe.workload_api.{WorkloadApiClient, WorkloadApiError};

async fn get_my_identity() -> Result<(), WorkloadApiError> {
    // connect() résout automatiquement la variable d’environnement SPIFFE_ENDPOINT_SOCKET
    // ou se rabat sur le chemin par défaut.
    let client = WorkloadApiClient.connect().await?;
    let resp = client.fetch_x509_svid().await?;

    let me = &resp.svids[0];
    print(f"Je suis : {me.id().to_uri()}");
    print(f"Mon certificat expire à : {me.expires_at()}");
    Result.Ok(())
}
```

### Exemple rapide — rotation automatique {#quick-example-rotate-automatically}

```verum
mount core.async.task;
mount core.async.cancellation.{CancellationToken};
mount core.security.spiffe.workload_api.{WorkloadApiClient, WorkloadApiError};

async fn run_with_rotation(mut app_tls_config: TlsConfig) -> Result<(), WorkloadApiError> {
    let token = CancellationToken.new();
    let client = WorkloadApiClient.connect().await?;

    // Le flux émet de nouveaux SVID chaque fois que SPIRE les renouvelle.
    let mut stream = client.x509_svid_stream(&token);

    // Tâche d’arrière-plan qui recharge la config TLS dès qu’un nouveau SVID
    // arrive. Annulez `token` pour fermer le flux proprement.
    task.spawn(async {
        for await update in stream {
            match update {
                Result.Ok(resp) => reload_tls(&mut app_tls_config, &resp.svids[0]),
                Result.Err(e)   => log_error(&f"Erreur du flux SVID : {e}"),
            }
        }
    });

    Result.Ok(())
}
```

Associez ce flux de rotation à une implémentation de `TrustBundleProvider` pour
`SpiffeAuthLayer` dans
[`core.net.weft.spiffe`](/fr/docs/stdlib/net/weft/spiffe) afin que les
requêtes entrantes soient vérifiées par rapport aux paquets de confiance JWT et
X.509 continuellement actualisés.

---

## Modèles de déploiement {#deployment-patterns}

### mTLS avec SPIFFE (service à service) {#mtls-with-spiffe-service-to-service}

```
     ┌───────────┐   ┌────────────┐   ┌───────────┐
     │ Service A │   │   Agent    │   │ Service B │
     │           │   │   SPIRE    │   │           │
     └─────┬─────┘   └─────┬──────┘   └─────┬─────┘
           │ attach()       │                │ attach()
           ▼                ▼                ▼
       X509Svid        (rotation            X509Svid
       (paquet)        toutes les 30min)    (paquet)
                                          
       A parle en TLS à B :
         poignée de main : A présente son X509Svid (cert client)
                           B vérifie avec son paquet
                           A vérifie le cert de B avec son paquet
         autorisation :    A vérifie le SPIFFE ID dans le SAN du cert de B
                           par rapport à sa liste blanche ; B fait de même
```

### Jeton bearer JWT-SVID {#jwt-svid-bearer-token}

```
     ┌───────────┐      ┌────────────┐    ┌──────────┐
     │ Service A │      │   Agent    │    │  API GW  │
     │           │      │   SPIRE    │    │          │
     └─────┬─────┘      └─────┬──────┘    └────┬─────┘
           │ fetch_jwt_svid    │                 │
           │  (audience=gw)    ▼                 │
           │◀──── jwt ────┐                      │
           │              ▼                      │
           │       jwt:{sub:"spiffe://prod/A",   │
           │            aud:["gw"],              │
           │            exp:Instant+1h}          │
           │                                     │
           │ GET /api  Authorization: Bearer <jwt>
           │─────────────────────────────────────▶
           │                                     │ vérifie signature avec paquet
           │                                     │ vérifie correspondance sub ACL
           │                                     │ vérifie aud contient "gw"
           │                                     │ poursuit
```

---

## Considérations de sécurité {#security-considerations}

### Discipline des domaines de confiance {#trust-domain-discipline}

Les charges de travail au sein d’un même domaine de confiance font
implicitement confiance aux SVID émis par SPIRE les unes des autres. Fédérer
plusieurs domaines de confiance nécessite d’échanger des *paquets* — un
administrateur de domaine de confiance publie son paquet ; les pairs l’importent
pour faire confiance à ses SVID.

Ne mélangez pas les domaines de confiance à la légère. Créer `spiffe://staging/`
et `spiffe://prod/` avec un paquet partagé revient à accorder aux charges de
travail de préproduction l’identité de production.

### Rotation des SVID {#svid-rotation}

Une charge de travail qui ne récupère pas la rotation des paquets subira une
panne lorsque son SVID expirera. Abonnez-vous toujours au flux — ne vous
contentez pas d’appeler `fetch_*` une seule fois et de tout mettre en cache pour
toujours.

### Protection de la clé privée {#private-key-protection}

`X509Svid.private_key` est sensible. Ne faites jamais ceci :

- Ne la journalisez pas.
- Ne la transmettez pas en dehors de la charge de travail.
- Ne l’écrivez pas sur disque sans chiffrement.

La livraison par SPIRE sur le socket de domaine Unix local est conçue pour
garder la clé dans la mémoire du processus ; elle ne touche jamais le disque.

Effacez les octets de la clé secrète avant de les libérer à l’aide de
[`core.subtle.zeroize.secure_zero`](/fr/docs/stdlib/subtle#zeroise-clearing-secrets-from-memory).

### Dérive d’horloge {#clock-skew}

L’expiration d’un SVID est une date absolue. Une charge de travail dotée d’une
horloge fortement décalée soit réutilisera un certificat expiré (l’attaquant
gagne), soit rejettera des SVID valides (déni de service sur elle-même).
Exécutez NTP. Refusez de démarrer avec un écart d’horloge > 5 min.

### Ce que ce module ne fait pas {#what-this-module-doesn-t-do}

- Il n’exécute pas SPIRE. Vous avez besoin d’un déploiement SPIRE — serveur
  (émettant les SVID), agent (le socket local avec lequel ce module dialogue)
  et attestateurs (le mécanisme par lequel l’agent vérifie quel processus se
  connecte).
- Il ne gère pas la distribution des paquets de confiance. Les paquets
  proviennent de l’agent SPIRE (même API Workload), la fédération des paquets
  étant gérée au niveau du serveur.
- `core.security.spiffe` fournit les types d’identité, de SVID, de paquets de
  confiance et de client de l’API Workload ; la vérification cryptographique des
  SVID pour les charges de travail HTTP et mTLS vit dans
  [`core.net.weft.spiffe`](/fr/docs/stdlib/net/weft/spiffe) (`validate_jwt_svid`
  / `validate_jwt_svid_at` et `validate_x509_svid` / `validate_x509_svid_at`),
  construit sur `core.security.jwt` et `core.security.x509`.

---

## Organisation des fichiers {#file-layout}

| Fichier | Rôle |
|---|---|
| `core/security/spiffe/id.vr` | Type `SpiffeId` — analyse + validation |
| `core/security/spiffe/svid.vr` | `X509Svid`, `JwtSvid`, paquets, réponses |
| `core/security/spiffe/workload_api.vr` | Client de l’API SPIRE Workload |
| `core/security/spiffe/mod.vr` | Réexportations publiques |

## Modules connexes {#related-modules}

- [`core.net.weft.spiffe`](/fr/docs/stdlib/net/weft/spiffe) — middleware HTTP Weft
  (`SpiffeAuthLayer`) et validateurs cryptographiques en pur Verum d’anneau 5
  pour JWT-SVID (`validate_jwt_svid` / `validate_jwt_svid_at`) et X.509-SVID
  (`validate_x509_svid` / `validate_x509_svid_at`).
- [`core.net.tls`](/fr/docs/stdlib/net/tls/) — consomme `X509Svid` comme
  certificat d’identité + `X509BundleSet` comme racines de confiance.
- [`core.security.secrets`](/fr/docs/stdlib/security/secrets) — si vous avez
  besoin d’un secret en plus d’une identité (p. ex. un mot de passe de base de
  données), récupérez-le depuis un gestionnaire de secrets.

## Références {#references}

- [Spécification SPIFFE](https://github.com/spiffe/spiffe/blob/main/standards/SPIFFE.md)
- [Spécification SPIFFE-ID](https://github.com/spiffe/spiffe/blob/main/standards/SPIFFE-ID.md)
- [Spécification X509-SVID](https://github.com/spiffe/spiffe/blob/main/standards/X509-SVID.md)
- [Spécification JWT-SVID](https://github.com/spiffe/spiffe/blob/main/standards/JWT-SVID.md)
- [Projet SPIRE](https://spiffe.io/docs/latest/spire-about/)
