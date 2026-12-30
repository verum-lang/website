---
sidebar_position: 2
title: security
description: "La bibliothèque standard de sécurité — primitives cryptographiques, étiquettes de classification à l’exécution, identité des charges de travail, secrets et régions."
status: partial
status_detail: "Les primitives cryptographiques (KDF dont Argon2id, chiffrements, AEAD, ECC, PQ, ZK Halo2/STARK), JWT, COSE, OTP, WebAuthn (types, clés COSE, données d’authentificateur, attestation, enregistrement et authentification Ed25519 de bout en bout), les étiquettes de sécurité, les capacités, les secrets, les régions, SPIFFE, X.509, TUF, Sigstore et les utilitaires temps constant/mise à zéro disposent d’une couverture partielle sous l’interpréteur à travers core-tests/security/* ; les points de terminaison KMS/OIDC externes en direct et la parité AOT native sont suivis séparément."
locale: "fr"
canonicalId: "stdlib/security"
canonicalSha256: "3fb2de60b44ab1e6"
slug: "/fr/docs/stdlib/security"
---

# `core.security` {#core-security}

`core.security` couvre les constructions cryptographiques, les justificatifs
d’identité, la PKI, la vérification de la chaîne logistique, l’identité des
charges de travail, les gestionnaires de secrets, les étiquettes de
classification à l’exécution et l’isolation par régions :

- **Constructions cryptographiques** — KDF (`core.security.kdf` : `hkdf` RFC 5869, `pbkdf2` RFC 8018, `argon2` RFC 9106 Argon2id), chiffrements
  symétriques (`cipher` : AES, ChaCha20), chiffrements authentifiés AEAD (`aead` :
  AES-GCM, ChaCha20-Poly1305), cryptographie sur courbes elliptiques (`ecc` :
  Ed25519, X25519, P-256, ECVRF, couplage BLS12-381), signatures et chiffrement
  RSA (`sig`, `encrypt`), cryptographie post-quantique (`pq` : ML-KEM, ML-DSA,
  SPHINCS+), HPKE (`hpke` : RFC 9180) et systèmes de preuves à divulgation nulle
  de connaissance (`zk` : Halo2 + KZG10, STARK + FRI).
- **Primitives d’authentification et de justificatifs de haut niveau** — JWT
  (`jwt`, RFC 7519/7515), COSE (`cose`, RFC 9052), TOTP/HOTP (`otp`, RFC 4226/6238), hachage de mots
  de passe au format modulaire PHC (`password_hash`), jetons de session/CSRF/OTP (`token`), WebAuthn/FIDO2 (`webauthn`), OIDC (`oidc`)
  et identifiants AWS (`aws_credentials`).
- **Intégrité, PKI et provenance** — arbres de Merkle (`merkle`, RFC 6962), journaux de
  transparence (`transparency_log`), provenance SLSA/DSSE/in-toto (`provenance`), TUF (`tuf`), Sigstore (`sigstore`) et vérification
  d’identité serveur X.509 (`x509`) + RFC 6125.
- **Étiquettes de classification à l’exécution** (`labels`) et comparaisons
  explicites de flux.
- **Identité des charges de travail** (`spiffe` — SPIFFE / SPIRE).
- **Gestionnaires de secrets** (`secrets` — HashiCorp Vault, AWS Secrets
  Manager, GCP Secret Manager).
- **Isolation par régions** (`regions`) et contrôle des capacités à
  l’exécution (`permission`).

## Prise en main rapide {#quick-start}

```verum
mount core.security.labels.{Label, labeled, flows_to, join, combine};
mount core.subtle.constant_time.constant_time_eq_text;

fn main() {
    let pub_val = labeled(Label.Public, 10);
    let sec_val = labeled(Label.Secret, 32);
    assert(flows_to(pub_val.label, sec_val.label));
    assert(!flows_to(sec_val.label, pub_val.label));
    assert_eq(join(pub_val.label, sec_val.label), Label.Secret);

    let combined = combine(pub_val, sec_val, |a, b| a + b);
    assert_eq(combined.label, Label.Secret);
    assert_eq(combined.value, 42);
    assert(constant_time_eq_text(&"sig_v1", &"sig_v1"));
}
```

## Choisir un sous-module de sécurité {#choosing-a-security-submodule}

| Objectif | Sous-module | Guide |
|---|---|---|
| Dériver des clés ou hacher des mots de passe | `core.security.kdf.{hkdf, pbkdf2, argon2}`, `core.security.password_hash` | [`kdf`](/fr/docs/stdlib/security/kdf) |
| Chiffrement authentifié (AEAD) | `core.security.aead` (AES-GCM, ChaCha20-Poly1305), `core.security.hpke` | [`aead`](/fr/docs/stdlib/security/aead) |
| Signatures numériques et échange de clés | `core.security.ecc` (Ed25519, X25519, P-256, BLS12-381), `core.security.pq` (ML-KEM, ML-DSA) | [`ecc`](/fr/docs/stdlib/security/ecc) / [`pq`](/fr/docs/stdlib/security/pq) |
| Jetons web / API et authentification | `core.security.{jwt, cose, otp, token, webauthn, oidc}` | [`auth-primitives`](/fr/docs/stdlib/security/auth-primitives) |
| Secrets cloud et identité des charges de travail | `core.security.secrets.{vault, aws, gcp}`, `core.security.spiffe` | [`secrets`](/fr/docs/stdlib/security/secrets) / [`spiffe`](/fr/docs/stdlib/security/spiffe) |
| PKI, journaux de Merkle, chaîne logistique | `core.security.{x509, merkle, transparency_log, provenance, tuf, sigstore}` | Couvert ci-dessous |
| Étiquettes à l’exécution, régions, permissions | `core.security.{labels, regions, permission}` | [`labels`](/fr/docs/stdlib/security/labels) / [`regions`](/fr/docs/stdlib/security/regions) / [`capabilities`](/fr/docs/stdlib/security/capabilities) |
| Comparaison en temps constant et mise à zéro | `core.subtle.{constant_time, zeroize}` (Anneau 1.5) | [`subtle`](/fr/docs/stdlib/subtle) |

:::info{title="Les hachages, MAC, générateurs aléatoires et primitives en temps constant résident dans l’anneau 1.5"}
Les primitives au niveau de l’octet pour les condensats, les MAC, l’entropie et
le temps constant / la mise à zéro ne résident **pas** sous `core.security`.
Elles se trouvent en dessous, dans l’anneau 1.5, afin que les couches inférieures
(`core.collections`, `core.encoding`, `core.storage`) puissent les utiliser sans
dépendre de la pile de sécurité :

- [`core.hash`](/fr/docs/stdlib/hash) — sommes de contrôle, hachages non cryptographiques rapides, SHA-2 / SHA-3 / BLAKE3, SHA-1 historique
- [`core.mac`](/fr/docs/stdlib/mac) — HMAC-SHA-2 et Poly1305
- [`core.random`](/fr/docs/stdlib/random) — CSPRNG sécurisé (`core.random.secure`) et PRNG déterministe (`core.random.deterministic`)
- [`core.subtle`](/fr/docs/stdlib/subtle) — comparaison en temps constant et mise à zéro volatile de la mémoire

`core.security` réexporte par commodité certains types fréquemment utilisés
(`Sha256`, `Blake3`, `HmacSha256`, `constant_time_eq`), mais leurs modules
canoniques sont les modules de l’anneau 1.5 ci-dessus.
:::

Pour la carte complète et le contexte architectural, commencez par la
**[vue d’ensemble de la sécurité](/fr/docs/stdlib/security/overview)**.

## Identité des certificats, chemins et révocation {#certificate-identity-paths-and-revocation}

`parse_certificate` conserve les octets du certificat, le `TBSCertificate` signé
et la signature. Le clonage d’un `X509Certificate` partage son résultat
d’analyse immuable. `verify_server_identity` fait correspondre les noms DNS aux
noms alternatifs du sujet (SAN) de type DNS et les littéraux IP aux entrées IP.
Une entrée DNS contenant une adresse IP ne peut pas satisfaire une référence IP.

`build_paths` renvoie les chaînes candidates se terminant par une ancre issue
du magasin de confiance fourni. Les appelants doivent valider la chaîne
sélectionnée. `build_ocsp_request` encode le numéro de série du certificat feuille
ainsi que les hachages du nom de sujet encodé et de la chaîne de bits de clé
publique de l’émetteur. Les analyseurs de réponses OCSP et CRL renvoient
actuellement des erreurs. Une vérification stricte de révocation (fail-closed) ne
peut donc pas établir un statut valide à partir d’une réponse récupérée. Un
verrou de cache CRL empoisonné renvoie `CrlOperationError.CachePoisoned`.

Les attestations WebAuthn packed et FIDO U2F vérifient la signature à l’aide
de l’identifiant ou du certificat d’attestation feuille, selon le format.
L’appelant vérifie la chaîne du certificat d’attestation par rapport à ses
racines de confiance configurées. L’attestation Apple renvoie
`WebAuthnError.InvalidAttestation` car son nonce de certificat et sa liaison de
clé d’identifiant ne sont pas pris en charge.

`core.security.x509.SpkiRsaPublicKey` représente les composantes RSA décodées à
partir de SubjectPublicKeyInfo. Le vérificateur de signature prend le type
distinct `core.security.sig.rsa.RsaPublicKey`.

## Identifiants d’objets X.509 {#x-509-object-identifiers}

`core.security.x509.oid.Oid` stocke une séquence ordonnée de valeurs d’arcs
`UInt32`. `Oid.from` copie la tranche fournie. Il implémente `Clone`,
`PartialEq`, `Eq`, `Hash`, `Display` et `Debug` ; l’égalité compare la séquence
complète et `Hash` utilise le hachage canonique de `List`, incluant la longueur
de la séquence et chaque arc. Des identifiants alloués séparément avec des arcs
égaux sont comparés égaux et fournissent les mêmes valeurs au hacheur. Les
fonctions génériques peuvent exiger ces protocoles.

## Égalité par valeur de la provenance {#provenance-value-equality}

`ResourceDescriptor`, `BuildDefinition`, `Builder`, `RunDetails` et
`SlsaProvenance` implémentent `PartialEq`. Ils utilisent l’égalité de valeur
JSON pour les annotations et les paramètres de compilation.

## Signatures de rôles TUF {#tuf-role-signatures}

`core.security.tuf.role_verify.verify_role_signatures` vérifie les octets
canoniques du membre `signed` de l’enveloppe par rapport à un `RoleDef` et une
table de clés de confiance. Chaque identifiant de clé autorisé compte une fois
après une vérification réussie. Les signatures répétées et les clés extérieures
au rôle n’augmentent pas le décompte. `RoleDef.new(keyids, threshold)` renvoie
`Maybe.None` pour un seuil inférieur à un. Lorsqu’un rôle n’atteint pas le seuil,
`InsufficientSignatures` signale le nombre vérifié et le seuil requis.

Le profil TUF de Verum utilise le schéma de canonisation JSON RFC 8785 (JCS).
`verify_one_signature` prend en charge quatre schémas de signature en Verum pur :

- `ed25519` — clé publique de 32 octets (hexadécimal ou PEM `PUBLIC KEY`
  SubjectPublicKeyInfo) et signature hexadécimale de 64 octets via
  `core.security.ecc.ed25519.Ed25519`.
- `ecdsa-sha2-nistp256` — clé publique P-256 (hexadécimal ou PEM `PUBLIC KEY`
  SubjectPublicKeyInfo) et signature DER hexadécimale via
  `core.security.ecc.p256.P256`.
- `rsassa-pkcs1v15-sha256` et `rsassa-pss-sha256` — clé `PUBLIC KEY` RSA PEM
  (SubjectPublicKeyInfo) avec un module d'au moins 2048 bits et une signature
  hexadécimale (PSS utilise SHA-256 pour MGF1 et un sel de 32 octets).

Les noms de schémas non reconnus renvoient `UnsupportedScheme` et les paires
incompatibles type de clé / schéma renvoient `MalformedKey`.

Les fonctions de plus bas niveau `core.security.sig.rsa` vérifient PKCS#1 v1.5
et PSS avec SHA-256, SHA-384 ou SHA-512. `verify_pkcs1_v15` et `verify_pss`
prennent les octets du message. Leurs équivalents `_prehashed` prennent un
condensat de la longueur exacte du hachage sélectionné. Les deux fonctions PSS
prennent une longueur de sel explicite.
[Vérification de rôle](https://github.com/verum-lang/verum/blob/main/core/security/tuf/role_verify.vr)
et [vérification RSA](https://github.com/verum-lang/verum/blob/main/core/security/sig/rsa.vr).

## Dépôts TUF locaux {#local-tuf-repositories}

`TufKey` compare son type de clé, son schéma et son matériel de clé JSON via
`PartialEq`.

`core.security.tuf.repository.LocalRepository` lit les métadonnées et les cibles
via `core.io.file.read_async`. Une requête pour la version 2 de `root` lit
`metadata/2.root.json` dans les deux modes de capture (snapshot). `timestamp`
utilise toujours `metadata/timestamp.json`. En mode de capture cohérente
(consistent-snapshot), une version demandée préfixe également les noms des
métadonnées `snapshot`, `targets` et déléguées. `compose_metadata_url` suit les
mêmes règles de nommage pour les dépôts HTTP. Les deux transports appliquent la
limite de taille correspondant au rôle ou à la cible demandée.

Une erreur système `NotFound` devient `RepoError.NotFound` pour les métadonnées
ou `RepoError.TargetNotFound` pour une cible. Les autres erreurs de fichier
restent `RepoError.IoFailure` ; les échecs de permission et de résolution de
chemin ne sont pas signalés comme du contenu manquant. Les méthodes ne requièrent
pas de contexte de système de fichiers.

Passez une enveloppe `root.json` épinglée par contenu à `parse_root_public`,
puis passez la racine obtenue à `trusted_state_new`.
`rotate_root(&mut state, bytes)` accepte exactement la version racine suivante
après vérification de la charge signée sous le rôle de la racine précédente et
le rôle de la racine proposée. En cas d’échec, `state.root_version()` continue de
renvoyer la version précédente.

`update(&mut state, &repository).await` authentifie les métadonnées `timestamp`,
`snapshot` et `targets` de premier niveau.
`download_target(&state, &repository, &path)` récupère les délégations
correspondantes selon les besoins. Chaque parent fournit les clés autorisées, le
seuil de signature et les restrictions de chemin pour son enfant. Un chemin peut
correspondre à un glob signé ou à un préfixe SHA-256 de ses octets UTF-8. Le
client vérifie la longueur de la cible téléchargée et ses hachages déclarés avant
de renvoyer ses octets.

Pour la consultation hors ligne, `cache_delegated_targets` vérifie une enveloppe
déléguée signée par rapport au `snapshot` de confiance et à son parent nommé.
`lookup_target` utilise les métadonnées vérifiées déjà présentes dans l’état.
Les implémentations de dépôts peuvent renvoyer
`RepoError.NotFound { role, version }` pour une révision de métadonnées
manquante.

Pour une capture cohérente, `LocalRepository.fetch_target` et
`compose_target_url` préfixent tous deux le nom de base de la cible avec le
hachage fourni. Par exemple, le chemin logique `bin/café` devient
`bin/<hash>.café`. Avec les captures cohérentes désactivées ou sans hachage
fourni, le chemin reste `bin/café`.

`repo_cache_insert` stocke une liste d’octets et son instant d’insertion.
`repo_cache_lookup` renvoie une copie indépendante tant que l’entrée est dans son
TTL, y compris à la seconde d’expiration. Une lecture après expiration, avant
l’horodatage d’insertion ou depuis un verrou empoisonné renvoie `Maybe.None`. Le
premier écrivain qui récupère un cache empoisonné remplace son contenu par la
nouvelle entrée.

Sources : [`core/security/tuf/repository.vr`](https://github.com/verum-lang/verum/blob/main/core/security/tuf/repository.vr) (dépôts, composition d’URL et `RepoCache`) et [`core/security/tuf/client.vr`](https://github.com/verum-lang/verum/blob/main/core/security/tuf/client.vr) (`parse_root_public`, `trusted_state_new`, `rotate_root`, `update`, `download_target`, `cache_delegated_targets` et `lookup_target` ; montez `parse_root_public`, `rotate_root` et `cache_delegated_targets` directement depuis `core.security.tuf.client`).

## Justificatifs, OIDC et journaux de transparence {#credentials-oidc-transparency-log}

Trois modules de sécurité des couches supérieures partagent les justificatifs, la vérification d’identité fédérée et l’auditabilité en ajout seul entre `core.storage`, `core.cog` et `core.security` :

| Module | Rôle | Surface publique clé |
|---|---|---|
| `core.security.aws_credentials` | Autorité unique pour le matériel d’identification AWS IAM / STS partagé par `core.security.secrets.aws` et `core.storage.s3.signing` (Anneau 5) | `AwsCredentials.new`, `.with_session_token`, `.access_key_id` ; `Debug` affiche toujours `AwsCredentials([redacted])` |
| `core.security.oidc` | Découverte OpenID Connect (`/.well-known/openid-configuration`), récupération JWKS avec cache TTL et validation JWT RFC 8725 (Anneau 5.5) | `OidcProviderConfig`, `DiscoveryError`, `Jwks`, `decode_jwks`, `jwks_lookup`, `JwksCache`, `jwks_cache_new`, `OidcAudience`, `OidcVerifyOptions`, `verify_options_default`, `OidcVerifier`, `well_known_issuer`, `ISSUER_GITHUB_ACTIONS`, `ISSUER_GITLAB_CI`, `ISSUER_SIGSTORE_PUBLIC`, `ISSUER_GOOGLE`, `ISSUER_BUILDKITE`, `ISSUER_CIRCLECI` |
| `core.security.transparency_log` | Journal de transparence en ajout seul adressé par tuiles RFC 6962 / RFC 9162 avec engagements Ed25519 `SignedTreeHead` et preuves de cohérence (Anneau 5.5) | `TILE_SIZE` (256), `LogLeaf`, `SignedTreeHead`, `TileCoord`, `Tile`, `LogError`, `TransparencyLog`, `new`, `append`, `sign_current_tree_head`, `verify_sth`, `inclusion_proof`, `verify_inclusion`, `consistency_proof`, `verify_consistency`, `tiles_for_inclusion`, `tile_at`, `canonical_sth_message` |
| `core.security.sigstore` | Signature de code sans clé et vérification à travers Rekor v2, les certificats CSR Fulcio, les bundles DSSE et les liaisons d’identité OIDC | `SigstoreBundle`, `SigstoreTrustRoot`, `ExpectedIdentity`, `IdentityMatcher`, `RekorClientConfig`, `FulcioClientConfig`, `TrustedCheckpoint`, `verify_bundle`, `submit_entry`, `request_signing_cert`, `verify_inclusion_proof` |
| `core.security.webauthn` | Cérémonies côté serveur d’enregistrement et d’authentification de partie utilisatrice WebAuthn Level 3 / FIDO2 CTAP2 avec COSE_Key (Ed25519, EC2, RSA) et vérifications d’attestation | `AuthenticatorData`, `AttestationObject`, `CredentialPublicKey`, `RegistrationOptions`, `AuthenticationOptions`, `VerifiedCredential`, `AuthenticationResult`, `WebAuthnError`, `decode_cose_key`, `parse_authenticator_data`, `verify_registration`, `verify_authentication` |

```verum
mount core.security.aws_credentials.{AwsCredentials};
mount core.security.oidc.{
    OidcAudience, verify_options_default, well_known_issuer, ISSUER_GITHUB_ACTIONS,
};
mount core.security.x509.oid.{Oid};

fn configure_identity() {
    // Conteneur d’identifiants AWS masqué partagé par Secrets Manager et S3 SigV4.
    let creds = AwsCredentials.new("AKIAEXAMPLE", "secret-material")
        .with_session_token("sts-session-token");
    assert_eq(*creds.access_key_id(), "AKIAEXAMPLE");

    // Options du vérificateur OIDC pour la publication de confiance (correspondance exacte de l’émetteur + de l’audience ;
    // OidcAudience fournit Single(Text) et OneOf(Set<Text>)).
    let issuer = well_known_issuer(&"github-actions").unwrap_or(ISSUER_GITHUB_ACTIONS);
    let _opts = verify_options_default(issuer, OidcAudience.Single("verum-registry"));

    // Égalité par valeur et hachage d’OID X.509.
    let sha256_rsa = Oid.from(&[1_u32, 2, 840, 113549, 1, 1, 11]);
    assert_eq(sha256_rsa, Oid.from(&[1_u32, 2, 840, 113549, 1, 1, 11]));
}
```

## Liens rapides {#quick-links}

### Primitives fondamentales (anneau 1.5 — hors `core.security`) {#foundational-primitives-ring-1-5-outside-core-security}

- [`core.hash`](/fr/docs/stdlib/hash) — SHA-256/384/512, SHA-3/SHAKE, BLAKE3,
  CRC-32/32C, FNV, XXH64, MurmurHash3 (32 + 128 bits), SHA-1 historique
- [`core.mac`](/fr/docs/stdlib/mac) — famille HMAC-SHA-2 + Poly1305
- [`core.random`](/fr/docs/stdlib/random) — CSPRNG du système d’exploitation
  (`core.random.secure`) + PRNG déterministes (`core.random.deterministic`)
- [`core.subtle`](/fr/docs/stdlib/subtle) — comparaison en temps constant
  (`constant_time`) + mise à zéro volatile de la mémoire (`zeroize`)

### Constructions cryptographiques dans `core.security` {#cryptographic-constructions-in-core-security}

- [`kdf`](/fr/docs/stdlib/security/kdf) — `hkdf` (RFC 5869), `pbkdf2` (RFC 8018 HMAC-SHA256/384/512) et `argon2` (RFC 9106 Argon2id avec profils OWASP 2024 et formatage PHC)
- [`cipher`](/fr/docs/stdlib/security/cipher) — AES + ChaCha20
- [`aead`](/fr/docs/stdlib/security/aead) — AES-GCM + ChaCha20-Poly1305
- [`ecc`](/fr/docs/stdlib/security/ecc) — Ed25519, X25519 ECDH, P-256, ECVRF (RFC 9381), couplage BLS12-381 + signatures à seuil
- [`pq`](/fr/docs/stdlib/security/pq) — ML-KEM + ML-DSA + SPHINCS+ post-quantiques
- [`zk`](/fr/docs/stdlib/security/zk) — Halo2 + KZG10 (BLS12-381) + STARK + FRI (sécurisé post-quantique)
- `hpke` — chiffrement hybride à clé publique RFC 9180 (Mode Base :
  DHKEM-X25519 + HKDF-SHA256 + ChaCha20-Poly1305) — la primitive derrière
  ECH, MLS, Privacy Pass
- `sig` / `encrypt` — vérification de signature RSA PKCS#1 v1.5 / PSS et
  chiffrement RSA-OAEP pour l’interopérabilité historique

### Primitives de jetons et de justificatifs {#token-credential-primitives}

- `jwt` — JSON Web Tokens (RFC 7519 + 7515) avec HS256/384/512 et EdDSA ;
  `alg:none` rejeté, confusion d’algorithme bloquée par `JwtKey` typé,
  comparaison de signature en temps constant
- `cose` — CBOR Object Signing and Encryption (RFC 9052) ; Sign1 (EdDSA) +
  Mac0 (HS256/384/512) — le format derrière les clés d’accès WebAuthn, CWT, mDoc
- `webauthn` — vérification de partie utilisatrice FIDO2 / WebAuthn Level 2
  (`types`, `cose_key`, `authenticator_data`, `attestation`,
  `register`, `authenticate`) avec décodage de clés COSE, analyse
  d’attestation CBOR, contrôle `rpIdHash`/UP/UV/signCount et vérification
  d’assertion Ed25519/ECDSA/RSA
- `otp` — HOTP (RFC 4226) + TOTP (RFC 6238) ; échantillonnage uniforme par
  rejet, vérification anti-dérive ±fenêtre, URI d’approvisionnement `otpauth://`
- `password_hash` — format modulaire PHC avec backend PBKDF2-HMAC-SHA256 ;
  plancher à 100 000 itérations, vérification en temps constant
- `token` — jetons de session/CSRF/OTP adossés au CSPRNG (base64 sûr pour URL,
  hexadécimal, numérique) avec plancher d’entropie de 128 bits
- `merkle` — arbre de Merkle de style CT RFC 6962 ; preuves d’inclusion avec
  promotion des feuilles impaires (protégé contre CVE-2012-2459)

`password_hash`, `otp` et `token` obtiennent leurs sels, secrets et octets
aléatoires frais via `core.random.secure` (`fill_secure` / `fill_secure_array`)
adossé au CSPRNG du système d'exploitation.

### Identité, secrets, politique {#identity-secrets-policy}

- [`spiffe`](/fr/docs/stdlib/security/spiffe) — identité des charges de travail
- [`secrets`](/fr/docs/stdlib/security/secrets) — Vault / AWS / GCP
- [`labels`](/fr/docs/stdlib/security/labels) — étiquettes à l’exécution et comparaisons de flux
- [`regions`](/fr/docs/stdlib/security/regions) — isolation par régions
- [`capabilities`](/fr/docs/stdlib/security/capabilities) — restrictions de capacités et limites des annotations

## Par où commencer {#where-to-start}

- **Nouveau en cryptographie ?** Lisez d’abord la
  [vue d’ensemble](/fr/docs/stdlib/security/overview) pour le contexte
  architectural et le modèle de menaces, puis suivez le démarrage rapide de la
  primitive dont vous avez besoin.
- **Vous construisez TLS / QUIC ?** Vous utiliserez
  [`aead`](/fr/docs/stdlib/security/aead),
  [`kdf`](/fr/docs/stdlib/security/kdf),
  [`ecc`](/fr/docs/stdlib/security/ecc) et
  [`pq`](/fr/docs/stdlib/security/pq). La majeure partie du travail TLS se fait
  dans [`core.net.tls`](/fr/docs/stdlib/net), qui consomme ces modules comme
  primitives sous-jacentes.
- **Vous manipulez des données personnelles ou réglementées ?**
  [`labels`](/fr/docs/stdlib/security/labels) décrit les étiquettes à
  l’exécution et leurs limites. Votre application doit appliquer sa propre
  politique aux journaux, aux réponses et aux autres frontières de sortie.
- **Vous exécutez dans Kubernetes ?**
  [`spiffe`](/fr/docs/stdlib/security/spiffe) vous fournit l’identité des
  charges de travail via SPIRE ; [`secrets`](/fr/docs/stdlib/security/secrets)
  vous donne accès aux secrets Vault / cloud.

## Guides connexes {#related-guides}

- [Guide du praticien en sécurité](/fr/docs/guides/security) — ce que Verum
  empêche par construction et ce qui exige de la discipline de la part du
  programmeur.
