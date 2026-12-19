---
sidebar_position: 2
title: security
description: "La bibliothèque standard de sécurité — primitives cryptographiques, étiquettes de classification à l’exécution, identité des charges de travail, secrets et régions."
status: regression-only
locale: "fr"
canonicalId: "stdlib/security"
canonicalSha256: "984b720c8316b7be"
slug: "/fr/docs/stdlib/security"
---

# `core.security` {#core-security}

La bibliothèque standard de sécurité de Verum est une arborescence consolidée couvrant :

- **Primitives cryptographiques** — hachages (famille SHA-2 + BLAKE3 +
  CRC-32/32C/XXH64/MurmurHash3 non cryptographiques), MAC, KDF (HKDF +
  PBKDF2), chiffrements symétriques, AEAD, cryptographie sur courbes
  elliptiques (Ed25519, X25519, P-256, ECVRF, couplage BLS12-381),
  post-quantique (ML-KEM, ML-DSA, SPHINCS+), HPKE (RFC 9180), systèmes de
  preuves à divulgation nulle de connaissance (Halo2 + KZG10, STARK + FRI).
- **Primitives d’authentification de haut niveau** — JWT (RFC 7519/7515), COSE
  (RFC 9052), TOTP/HOTP (RFC 4226/6238), hachage de mots de passe au format
  modulaire PHC, jetons de session/CSRF/OTP par CSPRNG.
- **Intégrité et provenance** — arbres de Merkle (de type CT RFC 6962),
  vérificateur d’identité serveur X.509 + RFC 6125.
- **Étiquettes de classification à l’exécution** et comparaisons explicites de flux.
- **Identité des charges de travail** (SPIFFE / SPIRE).
- **Gestionnaires de secrets** (HashiCorp Vault, AWS Secrets Manager, GCP
  Secret Manager).
- **Isolation par régions** — références `&'r T` sans surcoût.

Pour la carte complète et le contexte architectural, commencez par la
**[vue d’ensemble de la sécurité](/fr/docs/stdlib/security/overview)**.

## Identité des certificats, chemins et révocation {#certificate-identity-paths-and-revocation}

`parse_certificate` conserve les octets du certificat, le `TBSCertificate`
signé et la signature. Cloner un `X509Certificate` partage son résultat
d’analyse immuable. `verify_server_identity` fait correspondre les noms DNS
aux noms alternatifs du sujet DNS et les littéraux IP aux entrées IP. Une
entrée DNS contenant une adresse IP ne peut pas satisfaire une référence IP.

`build_paths` renvoie des chaînes candidates se terminant par une ancre issue
du magasin de confiance fourni. Les appelants doivent valider la chaîne
sélectionnée. `build_ocsp_request` encode le numéro de série du certificat
feuille ainsi que les empreintes du nom de sujet encodé et de la chaîne de bits
de clé publique de l’émetteur. Les analyseurs de réponses OCSP et CRL
renvoient actuellement des erreurs. La vérification stricte de révocation
(`hard-fail`) ne peut donc pas établir un statut valide à partir d’une réponse
récupérée. Un verrou de cache CRL empoisonné renvoie
`CrlOperationError.CachePoisoned`.

Les attestations WebAuthn `packed` et FIDO U2F vérifient la signature à
l’aide de l’identifiant ou du certificat d’attestation feuille, selon la
spécification du format. L’appelant vérifie la chaîne de certificats
d’attestation par rapport à ses racines de confiance configurées. L’attestation
Apple renvoie `WebAuthnError.InvalidAttestation` car son nonce de certificat
et sa liaison de clé d’identifiant ne sont pas pris en charge.

`core.security.x509.SpkiRsaPublicKey` représente les composantes RSA décodées
depuis `SubjectPublicKeyInfo`. Le vérificateur de signature prend le type
distinct `core.security.sig.rsa.RsaPublicKey`.

## Identifiants d’objet X.509 {#x-509-object-identifiers}

`core.security.x509.oid.Oid` stocke une séquence ordonnée de valeurs d’arc
`UInt32`. `Oid.from` copie la tranche fournie. Ses implémentations `PartialEq`
et `Eq` comparent la séquence complète. Son implémentation `Hash` utilise le
hachage canonique de `List`, incluant la longueur de la séquence et chaque arc.
Des identifiants alloués séparément ayant des arcs égaux se comparent comme
égaux et fournissent les mêmes valeurs à un hacheur. Les fonctions génériques
peuvent exiger ces protocoles.

## Égalité par valeur de la provenance {#provenance-value-equality}

`ResourceDescriptor`, `BuildDefinition`, `Builder`, `RunDetails` et
`SlsaProvenance` implémentent `PartialEq`. Ils utilisent l’égalité de valeur
JSON pour les annotations et les paramètres de build.

## Signatures de rôles TUF {#tuf-role-signatures}

`core.security.tuf.role_verify.verify_role_signatures` vérifie les octets
canoniques du membre `signed` de l’enveloppe par rapport à un `RoleDef` et une
table de clés de confiance. Chaque identifiant de clé autorisé compte une fois
après une vérification réussie. Les signatures répétées et les clés extérieures
au rôle n’augmentent pas le décompte. `RoleDef.new(keyids, threshold)` renvoie
`Maybe.None` pour un seuil inférieur à un. Lorsqu’un rôle est en deçà du
seuil, `InsufficientSignatures` signale le nombre vérifié et le seuil requis.

Le profil TUF de Verum utilise le schéma de canonisation JSON RFC 8785 (JCS).
Pour RSA, la valeur `public` de la clé contient un `PUBLIC KEY` PEM
(`SubjectPublicKeyInfo`), le module fait au moins 2048 bits et la signature
est hexadécimale. Les schémas pris en charge sont `rsassa-pkcs1v15-sha256` et
`rsassa-pss-sha256`. PSS utilise SHA-256 pour MGF1 et un sel de 32 octets.
`verify_one_signature` renvoie `UnavailableVerifier` pour Ed25519 et P-256.

Les fonctions de plus bas niveau `core.security.sig.rsa` vérifient PKCS#1 v1.5
et PSS avec SHA-256, SHA-384 ou SHA-512. `verify_pkcs1_v15` et `verify_pss`
prennent des octets de message. Leurs équivalents `_prehashed` prennent un
condensat de la longueur exacte du hachage sélectionné. Les deux fonctions PSS
prennent une longueur de sel explicite.
[Vérification de rôle](https://github.com/verum-lang/verum/blob/main/core/security/tuf/role_verify.vr)
et [Vérification RSA](https://github.com/verum-lang/verum/blob/main/core/security/sig/rsa.vr).

## Dépôts TUF locaux {#local-tuf-repositories}

`TufKey` compare son type de clé, son schéma et son matériel de clé JSON via
`PartialEq`.

`core.security.tuf.repository.LocalRepository` lit les métadonnées et les
cibles via `core.io.file.read_async`. Une requête pour la version 2 de `root`
lit `metadata/2.root.json` dans les deux modes de cliché (`snapshot`).
`Timestamp` utilise toujours `metadata/timestamp.json`. En mode de cliché
cohérent (`consistent-snapshot`), une version demandée préfixe également les
noms des métadonnées `snapshot`, `targets` et déléguées.
`compose_metadata_url` suit les mêmes règles de nommage pour les dépôts HTTP.
Les deux transports appliquent la limite de taille pour le rôle ou la cible
demandée.

Une erreur système `NotFound` devient `RepoError.NotFound` pour les métadonnées
ou `RepoError.TargetNotFound` pour une cible. Les autres erreurs de fichier
restent `RepoError.IoFailure` ; les échecs de permissions et de résolution de
chemin ne sont pas signalés comme du contenu manquant. Les méthodes ne
requièrent pas de contexte de système de fichiers.

Passez une enveloppe `root.json` épinglée par contenu à `parse_root_public`,
puis passez la racine résultante à `trusted_state_new`.
`rotate_root(&mut state, bytes)` accepte exactement la version racine suivante
après vérification de la charge signée sous le rôle de la racine précédente et
le rôle de la racine proposée. En cas d’échec, `state.root_version()` continue
de renvoyer la version précédente.

`update(&mut state, &repository).await` authentifie les métadonnées
`timestamp`, `snapshot` et `targets` de premier niveau.
`download_target(&state, &repository, &path)` récupère les délégations
correspondantes selon les besoins. Chaque parent fournit les clés autorisées,
le seuil de signature et les restrictions de chemin pour son enfant. Un chemin
peut correspondre à un motif glob signé ou à un préfixe SHA-256 de ses octets
UTF-8. Le client vérifie la longueur de la cible téléchargée et ses condensats
déclarés avant de renvoyer ses octets.

Pour la consultation hors ligne, `cache_delegated_targets` vérifie une
enveloppe déléguée signée par rapport au cliché de confiance et à son parent
nommé. `lookup_target` utilise les métadonnées vérifiées déjà présentes dans
l’état. Les implémentations de dépôt peuvent renvoyer
`RepoError.NotFound { role, version }` pour une révision de métadonnées
manquante.

Pour un cliché cohérent, `LocalRepository.fetch_target` et `compose_target_url`
préfixent tous deux le nom de base de la cible avec le condensat fourni. Par
exemple, le chemin logique `bin/café` devient `bin/<hash>.café`. Avec les
clichés cohérents désactivés ou sans condensat fourni, le chemin reste
`bin/café`.

`repo_cache_insert` stocke une liste d’octets et son instant d’insertion.
`repo_cache_lookup` renvoie une copie indépendante tant que l’entrée est dans
son TTL, y compris à la seconde d’expiration. Une lecture après expiration,
antérieure à l’horodatage d’insertion ou depuis un verrou empoisonné produit
`Maybe.None`. Le premier rédacteur qui récupère un cache empoisonné remplace
son contenu par la nouvelle entrée.

Source : [`core/security/tuf/repository.vr`](https://github.com/verum-lang/verum/blob/main/core/security/tuf/repository.vr).

## Liens rapides {#quick-links}

### Primitives cryptographiques {#cryptographic-primitives}

- [`hash`](/fr/docs/stdlib/hash) — SHA-256/384/512, BLAKE3,
  CRC-32/32C, XXH64, MurmurHash3 (32 + 128 bits)
- [`mac`](/fr/docs/stdlib/mac) — famille HMAC-SHA + Poly1305
- [`kdf`](/fr/docs/stdlib/security/kdf) — HKDF + PBKDF2 (HMAC-SHA256/384/512)
- [`cipher`](/fr/docs/stdlib/security/cipher) — AES + ChaCha20
- [`aead`](/fr/docs/stdlib/security/aead) — AES-GCM + ChaCha20-Poly1305
- [`ecc`](/fr/docs/stdlib/security/ecc) — Ed25519, X25519 ECDH, P-256, ECVRF (RFC 9381), couplage BLS12-381 + signatures à seuil
- [`pq`](/fr/docs/stdlib/security/pq) — ML-KEM + ML-DSA + SPHINCS+ post-quantique
- [`zk`](/fr/docs/stdlib/security/zk) — Halo2 + KZG10 (BLS12-381) + STARK + FRI (résistant post-quantique)
- `hpke` — chiffrement hybride à clé publique RFC 9180 (Mode Base :
  DHKEM-X25519 + HKDF-SHA256 + ChaCha20-Poly1305) — la primitive
  derrière ECH, MLS, Privacy Pass
- [`util`](/fr/docs/stdlib/subtle) — opérations en temps constant, mise à zéro, RNG

### Primitives de jetons et d’authentification {#token-credential-primitives}

- `jwt` — JSON Web Tokens (RFC 7519 + 7515) avec HS256/384/512
  et EdDSA ; `alg:none` rejeté, confusion d’algorithme bloquée par
  `JwtKey` typé, comparaison de signature en temps constant
- `cose` — CBOR Object Signing and Encryption (RFC 9052) ;
  Sign1 (EdDSA) + Mac0 (HS256/384/512) — le format derrière les clés
  d’accès WebAuthn, CWT, mDoc
- `otp` — HOTP (RFC 4226) + TOTP (RFC 6238) ; uniforme par échantillonnage
  par rejet, vérification anti-dérive ±fenêtre, URI de provisionnement `otpauth://`
- `password_hash` — format modulaire PHC avec backend PBKDF2-HMAC-SHA256 ;
  plancher à 100k itérations, vérification en temps constant
- `token` — jetons de session/CSRF/OTP adossés à un CSPRNG (base64 sûr
  pour URL, hexadécimal, numérique) avec plancher d’entropie à 128 bits
- `merkle` — arbre de Merkle de type CT RFC 6962 ; preuves d’inclusion avec
  promotion de feuille impaire (sûr contre CVE-2012-2459)

:::caution{title="Tout ce qui nécessite de l’aléa frais s’arrête au Niveau 0"}
Vérifié. Trois des modules ci-dessus ne peuvent pas produire de valeur sous
l’interpréteur, et ils échouent au moment où ils demandent des octets
aléatoires :

```text
Pbkdf2Sha256Hasher.with_defaults().hash(pw)  →  [xmod-unresolved]
otp.generate_secret(20)                      →  [xmod-unresolved]
token.generate_bytes(16)                     →  [xmod-unresolved]

Panic: [xmod-unresolved] cross-module call to '...fill_secure...'
never resolved: the callee's body is absent from the assembled module
```

`random.secure.fill_secure` fonctionne correctement en soi — appelé directement
depuis votre propre programme, il remplit bien un tampon, 4 octets sur 4 non
nuls. Ce qui ne se résout pas, c’est l’appel d’un module de la bibliothèque
standard vers un autre, de sorte qu’un sel, un secret OTP et un jeton de
session échouent tous à être générés plutôt que d’être mal générés. La même
panique bloque les jetons d’adresse QUIC et les clés de réinitialisation sans
état.

**Lisez ceci comme « ne peut pas s’exécuter », pas « s’exécute faiblement ».**
Rien ici ne produit de valeur à faible entropie ; l’appel avorte.
`rsa_oaep.mgf1_sha1`, qui ne nécessite pas d’aléa frais, fonctionne — l’échec
suit donc exactement la dépendance à l’aléa.
:::

### Identité, secrets, politique {#identity-secrets-policy}

- [`spiffe`](/fr/docs/stdlib/security/spiffe) — identité des charges de travail
- [`secrets`](/fr/docs/stdlib/security/secrets) — Vault / AWS / GCP
- [`labels`](/fr/docs/stdlib/security/labels) — étiquettes d’exécution et comparaisons de flux
- [`regions`](/fr/docs/stdlib/security/regions) — isolation par régions
- [`capabilities`](/fr/docs/stdlib/security/capabilities) — restrictions de capacités et limites des annotations

## Par où commencer {#where-to-start}

- **Nouveau en cryptographie ?** Lisez d’abord la
  [vue d’ensemble](/fr/docs/stdlib/security/overview) pour le contexte
  architectural et le modèle de menace, puis suivez le démarrage rapide de la
  primitive dont vous avez besoin.
- **Vous construisez du TLS / QUIC ?** Vous utiliserez
  [`aead`](/fr/docs/stdlib/security/aead),
  [`kdf`](/fr/docs/stdlib/security/kdf),
  [`ecc`](/fr/docs/stdlib/security/ecc) et
  [`pq`](/fr/docs/stdlib/security/pq). L’essentiel du travail TLS se passe dans
  [`core.net.tls`](/fr/docs/stdlib/net), qui consomme ces primitives
  sous-jacentes.
- **Vous manipulez des PII / données réglementées ?**
  [`labels`](/fr/docs/stdlib/security/labels) décrit les étiquettes
  d’exécution et leurs limites. Votre application doit appliquer sa propre
  politique aux journaux, aux réponses et aux autres frontières de sortie.
- **Vous exécutez dans Kubernetes ?**
  [`spiffe`](/fr/docs/stdlib/security/spiffe) vous fournit l’identité des
  charges de travail via SPIRE ; [`secrets`](/fr/docs/stdlib/security/secrets)
  vous donne les secrets Vault / cloud.

## Guides associés {#related-guides}

- [Guide du praticien de la sécurité](/fr/docs/guides/security) — ce que
  Verum empêche par construction et ce qui exige de la discipline de la part du
  programmeur.
