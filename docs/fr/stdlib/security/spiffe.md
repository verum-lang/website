---
sidebar_position: 10
title: spiffe — identité des charges de travail (SPIFFE / SPIRE)
description: Identité des charges de travail SPIFFE — X.509-SVID, JWT-SVID, paquets de confiance et client de l’API Workload SPIRE.
locale: "fr"
canonicalId: "stdlib/security/spiffe"
canonicalSha256: "370a0107f26d36be"
slug: "/fr/docs/stdlib/security/spiffe"
---

# `core.security.spiffe` — identité des charges de travail {#core-security-spiffe-workload-identity}

:::caution{title="Le client de l’API Workload n’a pas de backend dans cette compilation"}

`core.security.spiffe.workload_api` accède à l’API Workload SPIFFE via des intrinsèques d’exécution que cette compilation n’implémente pas — `connect`, `fetch_jwt_svid`, `fetch_x509_svid` et leurs pairs sont chacun un unique appel `@intrinsic("verum.spiffe.…")`, et ces clés figurent dans l’ensemble figé des opérations non implémentées. Un appel s’arrête là, avec un panic nommant la clé, avant même qu’un socket soit ouvert.

À lire plutôt qu’à exécuter : le client est `async` et nécessite un runtime, donc ce qui est mesuré ici est la forme de chaque corps de méthode, pas une transcription d’exécution. La forme du panic est celle mesurée sur des familles sœurs — voir [`pq`](/fr/docs/stdlib/security/pq).

**Ce qui fonctionne aujourd’hui :** les types d’identifiant SPIFFE et de domaine de confiance, leurs règles d’analyse et de validation, ainsi que les formes SVID sont du code Verum ordinaire et se comportent comme documenté.

Cette note cesse d’être vraie dès qu’un intrinsèque `verum.spiffe.*` est implémenté.

:::


## Qu’est-ce que SPIFFE et pourquoi est-ce important ? {#what-is-spiffe-and-why-does-it-matter}

Le **Secure Production Identity Framework For Everyone** (SPIFFE) est la réponse standard de l’industrie à une question d’apparence simple : « quelle est l’identité de cette charge de travail ? »

Dans les déploiements infonuagiques (cloud-native), l’ancien modèle — pare-feu par adresses IP, comptes de service à longue durée de vie, TLS mutuel avec certificats gérés à la main — s’effondre à grande échelle :

- Les pods sont éphémères ; leurs adresses IP changent sans cesse.
- Les comptes de service Kubernetes ne peuvent recevoir qu’une portée locale au cluster.
- La rotation manuelle des certificats est source d’erreurs ; les pannes liées à l’expiration de certificats sont célèbres (Microsoft Azure, Slack, GitHub, …).
- Les flottes multi-clusters et multi-clouds ont besoin d’un espace de noms d’identité unifié.

SPIFFE résout ce problème avec :

1. **SPIFFE ID** — une URI nommant uniformément une charge de travail à travers l’infrastructure : `spiffe://<trust-domain>/<path>`.
2. **SVID** — le justificatif cryptographique attestant l’identifiant. Deux variantes : X.509-SVID (certificats) et JWT-SVID (jetons porteurs).
3. **API Workload** — un agent local sur socket de domaine Unix (typiquement [SPIRE](https://spiffe.io/docs/latest/spire-about/)) qui délivre des SVID à courte durée de vie et assure leur rotation automatiquement.
4. **Paquets de confiance (trust bundles)** — les clés publiques utilisées pour vérifier les SVID des charges de travail homologues.

### La promesse en trois volets {#the-three-part-promise}

1. **Justificatifs à courte durée de vie** — des SVID généralement valides pendant 1 heure, renouvelés au bout de 30 minutes. Des clés perdues deviennent rapidement inutilisables.
2. **Zéro autorité ambiante** — un processus qui veut une identité doit se connecter au socket local de l’API Workload, prouvant son identité attestée par le noyau (UID, chemin de l’exécutable, métadonnées du pod K8s). L’agent délivre alors un SVID.
3. **Multiplateforme** — les identités se fédèrent entre clusters K8s, VM, serveurs nus (bare-metal) et environnements sans serveur. Un seul protocole ; `spiffe://prod/service` conserve une signification stable que la charge de travail tourne sur AWS EKS, GKE, une VM ou un rack bare-metal.

## Intégration dans Verum {#verum-s-integration}

Trois fichiers dans `core/security/spiffe/` :

| Fichier | Rôle |
|---|---|
| `id.vr` | Type `SpiffeId` — analyser, valider, formater les URI `spiffe://...` |
| `svid.vr` | `X509Svid`, `JwtSvid`, paquets de confiance — justificatifs typés + état du vérifieur |
| `workload_api.vr` | Client de l’API Workload SPIRE — récupère les SVID, diffuse les mises à jour de rotation |

Plus un intergiciel Weft de plus haut niveau ([`net/weft/spiffe.vr`](/fr/docs/stdlib/net/weft/overview) — absent de cette sous-arborescence) qui enveloppe ces éléments dans une couche d’authentification HTTP.

---

## `SpiffeId` — l’identité {#spiffeid-the-identity}

### Forme {#shape}

```verum
mount core.security.spiffe.id.{SpiffeId, SpiffeIdError};

public type SpiffeId is {
    trust_domain: Text,        // de type DNS, p. ex. "prod.example.com"
    path: Text,                // composant chemin, p. ex. "/ns/team/sa/billing"
};
```

Une URI SPIFFE ID ressemble à :

```
spiffe://prod.example.com/ns/billing/sa/api-gateway
       \__________________/\____________________/
        domaine de confiance        chemin
```

### API {#api}

```verum
implement SpiffeId {
    // Construction
    pub fn new(trust_domain: Text, path: Text) -> Result<SpiffeId, SpiffeIdError>;
    pub fn from_trust_domain(trust_domain: Text) -> Result<SpiffeId, SpiffeIdError>;
    pub fn parse(input: &Text) -> Result<SpiffeId, SpiffeIdError>;

    // Accesseurs
    pub fn trust_domain(&self) -> &Text;
    pub fn path(&self) -> &Text;
    pub fn is_trust_domain_id(&self) -> Bool;   // true ssi aucun composant chemin

    // Rendu
    pub fn to_uri(&self) -> Text;               // "spiffe://td/path"

    // Requêtes
    pub fn is_member_of(&self, trust_domain: &Text) -> Bool;
}
```

### Règles de validation (issues de la spécification SPIFFE) {#validation-rules-from-the-spiffe-spec}

Domaine de confiance :

- 1–255 octets.
- Uniquement `a-z`, `0-9`, `-`, `.`, `_`.
- Insensible à la casse mais canoniquement en minuscules.
- Aucun point en début ou en fin ; jamais deux points consécutifs.

Chemin :

- Commence par `/` (ou est vide pour les identifiants de domaine de confiance uniquement).
- Chaque segment est sûr pour les URL : `a-z`, `A-Z`, `0-9`, `-`, `.`, `_`, `~`, sous-délimiteurs, `:`, `@`, `%`.
- Longueur totale ≤ 2048 octets.

Une entrée invalide renvoie une erreur typée :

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

## SVID — justificatifs {#svids-credentials}

Deux variantes, chacune accompagnée d’un type de *paquet de confiance* (*trust bundle*) correspondant.

### `X509Svid` — basé sur certificat {#x509svid-certificate-based}

```verum
// svid.vr réutilise les types de certificat et de clé de la pile TLS plutôt
// que de définir ses propres variantes de blobs DER — un seul analyseur, un seul audit.
mount core.net.tls.{Certificate, PrivateKey};

public type X509Svid is {
    /// SPIFFE ID lié dans l’extension URI SAN du certificat feuille.
    id: SpiffeId,
    /// Certificat feuille en premier, suivi de la chaîne intermédiaire.
    cert_chain: List<Certificate>,
    /// Clé privée du certificat feuille (typiquement ECDSA-P256 ou Ed25519).
    /// SENSIBLE — effacer à la destruction.
    private_key: PrivateKey,
    /// Date NotAfter du certificat feuille.
    expires_at: Instant,
};

implement X509Svid {
    pub fn new(id: SpiffeId, cert_chain: List<Certificate>,
               private_key: PrivateKey, expires_at: Instant) -> X509Svid;
    pub fn id(&self) -> &SpiffeId;
    pub fn cert_chain(&self) -> &List<Certificate>;
    pub fn private_key(&self) -> &PrivateKey;
    pub fn expires_at(&self) -> Instant;
    pub fn is_expired(&self, now: Instant) -> Bool;
}

public type X509Bundle is {
    trust_domain: Text,
    /// Certificats d’AC autorisés à signer les SVID des pairs pour ce domaine de confiance.
    cas: List<Certificate>,
};

implement X509Bundle {
    pub fn new(trust_domain: Text, cas: List<Certificate>) -> X509Bundle;
    pub fn trust_domain(&self) -> &Text;
    pub fn cas(&self) -> &List<Certificate>;
}

public type X509BundleSet is {
    /// Une entrée par domaine de confiance — les déploiements fédérés en détiennent plusieurs ;
    /// les déploiements à domaine unique en détiennent exactement une.
    bundles: List<X509Bundle>,
};
```

Cas d’usage — **TLS mutuel avec identité SPIFFE dans le SAN du certificat**. Le certificat client de la négociation TLS est un `X509Svid` ; le serveur le vérifie par rapport à son `X509BundleSet`. Identité du pair = URI SPIFFE SAN dans le certificat vérifié.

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
    pub fn id(&self) -> &SpiffeId;
    pub fn token(&self) -> &Text;
    pub fn audiences(&self) -> &List<Text>;
    pub fn expires_at(&self) -> Instant;
    pub fn issued_at(&self) -> &Maybe<Instant>;
    pub fn is_expired(&self, now: Instant) -> Bool;
}

public type JwtBundle is {
    trust_domain: Text,
    /// JSON au format JWKS des clés de signature de confiance (RFC 7517).
    jwks: Text,
};

implement JwtBundle {
    pub fn new(trust_domain: Text, jwks: Text) -> JwtBundle;
    pub fn trust_domain(&self) -> &Text;
    pub fn jwks(&self) -> &Text;
}
```

Cas d’usage — **`Authorization: Bearer ...` HTTP pour l’authentification service à service** lorsque mTLS est peu pratique (un proxy retire les certificats clients, un client navigateur, etc.). Le JWT porte le SPIFFE ID dans sa revendication `sub`.

### Ensembles de paquets de confiance {#bundle-sets}

`X509BundleSet` et `JwtBundleSet` contiennent un paquet par domaine de confiance — les charges de travail ont généralement besoin de vérifier les pairs de leur propre domaine de confiance ET de tout domaine fédéré avec lequel elles interagissent.

---

## Client de l’API Workload — `core.security.spiffe.workload_api` {#workload-api-client-core-security-spiffe-workloadapi}

L’API Workload SPIRE s’exécute comme un agent local en écoute sur un socket de domaine Unix (par défaut `unix:/tmp/spire-agent/public/api.sock` ou `unix:/run/spire/sockets/agent.sock`). Les processus s’y connectent et reçoivent des SVID et des paquets de confiance, renouvelés automatiquement.

### Découverte du socket {#socket-discovery}

```verum
mount core.security.spiffe.workload_api.{
    endpoint_socket, WorkloadApiClient, WorkloadApiError,
    X509SvidStream, JwtBundlesStream,
};

public fn endpoint_socket() -> Result<Text, WorkloadApiError>;
```

Résout le chemin du socket selon la spécification SPIFFE :

1. Variable d’environnement `SPIFFE_ENDPOINT_SOCKET` (priorité la plus élevée).
2. Chemin par défaut du système d’exploitation (`/tmp/spire-agent/public/api.sock`).
3. Erreur si aucun des deux n’est disponible.

### Client {#client}

```verum
mount core.async.cancellation.{CancellationToken};

public type WorkloadApiClient is {
    socket_path: Text,
    handle: UInt64,
};

implement WorkloadApiClient {
    /// Connexion via la variable d’environnement / le chemin de socket par défaut.
    pub async fn connect() -> Result<WorkloadApiClient, WorkloadApiError>;

    /// Connexion à un chemin UDS explicite (tests / déploiements non standard).
    pub async fn connect_to(socket_path: &Text)
        -> Result<WorkloadApiClient, WorkloadApiError>;

    pub fn socket_path(&self) -> &Text;

    /// Récupération ponctuelle d’un X.509-SVID. Pour les applications gérant la
    /// rotation, utilisez `x509_svid_stream` qui produit des mises à jour à chaque rotation.
    pub async fn fetch_x509_svid(&self)
        -> Result<X509SvidResponse, WorkloadApiError>;

    /// Mises à jour en flux continu des X.509-SVID. Produit un élément à chaque rotation
    /// et changement de paquet de confiance. Respecte `token` pour l’annulation.
    pub fn x509_svid_stream(&self, token: &CancellationToken) -> X509SvidStream;

    /// Récupère un JWT-SVID signé pour les audiences données. `subject` est
    /// optionnel — s’il est omis, l’agent choisit l’identité par défaut pour cette charge de travail.
    pub async fn fetch_jwt_svid(
        &self,
        audiences: &[Text],
        subject: Maybe<&SpiffeId>,
    ) -> Result<JwtSvidResponse, WorkloadApiError>;

    /// Diffuse les mises à jour des paquets de confiance JWT.
    pub fn jwt_bundles_stream(&self, token: &CancellationToken) -> JwtBundlesStream;

    /// Valide un JWT-SVID par rapport à l’audience donnée en utilisant le propre
    /// paquet de l’agent — pratique lorsque vous ne souhaitez pas gérer les paquets vous-même.
    pub async fn validate_jwt_svid(
        &self,
        audience: &Text,
        token: &Text,
    ) -> Result<JwtSvid, WorkloadApiError>;

    pub async fn close(&self) -> Result<(), WorkloadApiError>;
}
```

`X509SvidStream` et `JwtBundlesStream` implémentent tous deux [`Stream`](/fr/docs/stdlib/async#stream) et [`AsyncIterator`](/fr/docs/stdlib/async#stream) — utilisez soit `.poll_next(cx)`, soit `for await item in stream { ... }`.

### Erreurs {#errors}

```verum
public type WorkloadApiError is
    | NoEndpointConfigured              // SPIFFE_ENDPOINT_SOCKET absent/vide + aucun défaut
    | ConnectFailed(UnixError)          // échec de connexion au socket
    | HandshakeFailed(Text)             // erreur de négociation gRPC / TLS
    | RpcError { code: Int, message: Text }
    | ResponseMalformed(Text)
    | SvidParseError(SpiffeIdError)     // SPIFFE ID invalide dans un SVID renvoyé
    | NoIdentityAvailable               // l’agent n’a aucun SVID pour cette charge de travail
    | Cancelled                          // jeton d’annulation déclenché
    | Closed;                            // client déjà fermé
```

### Exemple rapide — récupérer un SVID une fois {#quick-example-fetch-an-svid-once}

```verum
mount core.security.spiffe.workload_api.{WorkloadApiClient};

async fn get_my_identity() -> Result<(), Error> {
    // connect() résout automatiquement la variable d’environnement SPIFFE_ENDPOINT_SOCKET
    // ou se rabat sur le chemin par défaut.
    let client = WorkloadApiClient.connect().await?;
    let resp = client.fetch_x509_svid().await?;

    let me = &resp.svids[0];
    print(f"I am: {me.id().to_uri()}");
    print(f"My cert expires at: {me.expires_at()}");
    Ok(())
}
```

### Exemple rapide — rotation automatique {#quick-example-rotate-automatically}

```verum
mount core.async.task;
mount core.async.cancellation.{CancellationToken};

async fn run_with_rotation(mut app_tls_config: TlsConfig) {
    let token = CancellationToken.new();
    let client = WorkloadApiClient.connect().await.unwrap();

    // Le flux produit de nouveaux SVID à chaque fois que SPIRE effectue une rotation.
    let mut stream = client.x509_svid_stream(&token);

    // Tâche d’arrière-plan qui recharge la configuration TLS dès qu’un nouveau SVID
    // arrive. Annulez `token` pour arrêter proprement le flux.
    task.spawn(async move {
        for await update in stream {
            match update {
                Ok(resp) => reload_tls(&mut app_tls_config, &resp.svids[0]),
                Err(e)   => log_error(&f"SVID stream error: {e}"),
            }
        }
    });

    // Votre application s’exécute...
}
```

C’est ce motif qui sous-tend `SpiffeAuthLayer` et `SpiffeClientTransport` dans [`net/weft/spiffe.vr`](/fr/docs/stdlib/net/weft/overview) — ils gèrent le flux SVID en arrière-plan et transmettent des justificatifs frais à la pile TLS.

---

## Modèles de déploiement {#deployment-patterns}

### mTLS avec SPIFFE (service à service) {#mtls-with-spiffe-service-to-service}

```
     ┌───────────┐   ┌────────────┐   ┌───────────┐
     │ Service A │   │   Agent    │   │ Service B │
     │           │   │   SPIRE    │   │           │
     └─────┬─────┘   └─────┬──────┘   └─────┬─────┘
           │ attach()      │                │ attach()
           ▼               ▼                ▼
       X509Svid       (rotation          X509Svid
       (bundle)     toutes les 30 min)   (bundle)

       A parle TLS à B :
         négociation :  A présente son X509Svid (certificat client)
                        B vérifie avec son bundle
                        A vérifie le certificat de B avec son bundle
         autorisation : A vérifie le SPIFFE ID dans le SAN du cert. de B
                        contre sa liste autorisée ; B fait de même
```

### Jeton porteur JWT-SVID {#jwt-svid-bearer-token}

```
     ┌───────────┐      ┌────────────┐    ┌──────────┐
     │ Service A │      │   Agent    │    │  API GW  │
     │           │      │   SPIRE    │    │          │
     └─────┬─────┘      └─────┬──────┘    └────┬─────┘
           │ fetch_jwt_svid   │                │
           │  (audience=gw)   ▼                │
           │◀──── jwt ────┐                    │
           │              ▼                    │
           │       jwt:{sub:"spiffe://prod/A", │
           │            aud:["gw"],            │
           │            exp:Instant+1h}        │
           │                                   │
           │ GET /api  Authorization: Bearer <jwt>
           │───────────────────────────────────▶
           │                                   │ vérifier signature avec bundle
           │                                   │ vérifier sub contre ACL
           │                                   │ vérifier aud contient "gw"
           │                                   │ poursuivre
```

---

## Considérations de sécurité {#security-considerations}

### Discipline des domaines de confiance {#trust-domain-discipline}

Les charges de travail au sein d’un même domaine de confiance se font implicitement confiance pour leurs SVID délivrés par SPIRE. Fédérer plusieurs domaines de confiance exige d’échanger des *paquets de confiance* (*bundles*) — un administrateur de domaine de confiance publie son paquet ; les pairs l’importent pour faire confiance à leurs SVID.

Ne mélangez pas les domaines de confiance à la légère. Créer `spiffe://staging/` et `spiffe://prod/` avec un paquet partagé équivaut à accorder aux charges de travail de préproduction l’identité de production.

### Rotation des SVID {#svid-rotation}

Une charge de travail qui ne récupère pas la rotation des paquets subira une panne lorsque son SVID expirera. Abonnez-vous toujours au flux — ne vous contentez pas d’appeler `fetch_*` une fois et de tout mettre en cache indéfiniment.

### Protection de la clé privée {#private-key-protection}

`X509Svid.private_key` est sensible. Ne faites jamais ceci :

- La journaliser.
- La transmettre hors de la charge de travail.
- L’écrire sur disque sans chiffrement.

La livraison par SPIRE sur le socket de domaine Unix local est conçue pour maintenir la clé en mémoire du processus ; elle ne touche jamais le disque.

Effacez la mémoire à la destruction à l’aide de [`zeroise`](/fr/docs/stdlib/subtle) (prévu en P1).

### Dérive d’horloge {#clock-skew}

L’expiration d’un SVID repose sur un temps absolu. Une charge de travail dont l’horloge dérive fortement risque soit de continuer à utiliser un certificat expiré (l’attaquant gagne), soit de rejeter des SVID valides (déni de service sur elle-même). Utilisez NTP. Refusez de démarrer avec un écart d’horloge > 5 min.

### Ce que ce module ne fait pas {#what-this-module-doesn-t-do}

- Il n’exécute pas SPIRE. Vous avez besoin d’un déploiement SPIRE — un serveur (qui délivre les SVID), un agent (le socket local auquel ce module parle) et des attestateurs (le mécanisme par lequel l’agent vérifie quel processus se connecte).
- Il ne gère pas la distribution des paquets de confiance. Les paquets proviennent de l’agent SPIRE (même API Workload), la fédération des paquets étant gérée au niveau du serveur.
- Il ne remplace pas la validation standard des certificats TLS dans le code des couches supérieures — utilisez-le comme source de matériel pour `TlsConfig`, et non comme vérifieur séparé.

---

## Organisation des fichiers {#file-layout}

| Fichier | Rôle |
|---|---|
| `core/security/spiffe/id.vr` | Type `SpiffeId` — analyse + validation |
| `core/security/spiffe/svid.vr` | `X509Svid`, `JwtSvid`, paquets de confiance, réponses |
| `core/security/spiffe/workload_api.vr` | Client de l’API Workload SPIRE |
| `core/security/spiffe/mod.vr` | Réexportations publiques |

## Modules connexes {#related-modules}

- [`net.weft.spiffe`](/fr/docs/stdlib/net/weft/spiffe) — intergiciel HTTP qui enveloppe ces types pour l’authentification SPIFFE par requête.
- [`core.net.tls`](/fr/docs/stdlib/net/tls/) — consomme `X509Svid` comme certificat d’identité + `X509BundleSet` comme racines de confiance.
- [`core.security.secrets`](/fr/docs/stdlib/security/secrets) — si vous avez besoin d’un secret en plus d’une identité (p. ex. un mot de passe de base de données), récupérez-le depuis un coffre à secrets.

## Références {#references}

- [Spécification SPIFFE](https://github.com/spiffe/spiffe/blob/main/standards/SPIFFE.md)
- [Spécification SPIFFE-ID](https://github.com/spiffe/spiffe/blob/main/standards/SPIFFE-ID.md)
- [Spécification X509-SVID](https://github.com/spiffe/spiffe/blob/main/standards/X509-SVID.md)
- [Spécification JWT-SVID](https://github.com/spiffe/spiffe/blob/main/standards/JWT-SVID.md)
- [Projet SPIRE](https://spiffe.io/docs/latest/spire-about/)
