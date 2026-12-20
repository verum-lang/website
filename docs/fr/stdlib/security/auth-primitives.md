---
title: Primitives d’authentification
description: "JWT, COSE, TOTP/HOTP, hachage de mots de passe, génération de jetons, arbres de Merkle"
locale: "fr"
canonicalId: "stdlib/security/auth-primitives"
canonicalSha256: "94c9954d18e235d0"
slug: "/fr/docs/stdlib/security/auth-primitives"
---

# Primitives d’authentification `core.security` {#core-security-auth-primitives}

Primitives d’authentification et d’autorisation de haut niveau construites
au-dessus de la cryptographie bas niveau. Tout service web, application mobile
ou flux 2FA s’appuie sur l’une d’elles.

## Vue d’ensemble {#at-a-glance}

| Module | Format | Usage courant |
| ------ | ------ | ------------- |
| `jwt` | Basé sur JSON | Jetons porteurs d’API, OAuth/OIDC |
| `cose` | Basé sur CBOR | Clés d’accès WebAuthn, CWT, mDoc |
| `otp` | Chaîne de chiffres | Codes 2FA / de vérification d’e-mail |
| `password_hash` | Chaîne PHC | Stockage des mots de passe de comptes utilisateur |
| `token` | Texte/octets | Identifiants de session, jetons CSRF, clés d’API |
| `hpke` | Enveloppe binaire | ECH, MLS, Privacy Pass |
| `merkle` | Arbre de hachage | Journaux de transparence, Sigstore, TUF |

## `jwt` — JSON Web Tokens (RFC 7519 + 7515) {#jwt-json-web-tokens-rfc-7519-7515}

```verum
mount core.security.jwt.{
    JwtAlgorithm, JwtKey, JwtHeader, VerifyOptions,
    sign_compact, verify_compact,
};
```

### Signature {#sign}

```verum
let key = JwtKey.HmacSecret(secret_bytes);
let header = JwtHeader.new(JwtAlgorithm.HS256)
    .with_kid(Text.from("k1"));
let token = jwt.sign_compact(&header, &claims_json, &key)?;
```

### Vérification {#verify}

```verum
let opts = VerifyOptions {
    allowed_algorithms: [JwtAlgorithm.HS256],
    expected_iss: Some(Text.from("acme")),
    expected_aud: None,
    now_unix: Instant.now(),
    clock_skew_sec: 5,
};
let parsed = jwt.verify_compact(&token, &key, &opts)?;
```

### Algorithmes pris en charge {#supported-algorithms}

| ID | Type | Clé |
| -- | ---- | --- |
| HS256 / HS384 / HS512 | HMAC | `JwtKey.HmacSecret` |
| EdDSA | Ed25519 | `JwtKey.Ed25519Seeded` / `Ed25519Public` |

### Posture de sécurité {#security-posture}

- **`"alg":"none"`** rejeté sans condition (le contournement CVE-2015-2951
  ne peut pas être réactivé).
- **Confusion d’algorithme** bloquée par l’énumération typée `JwtKey` —
  un secret HMAC ne peut pas passer là où une clé asymétrique est
  attendue.
- **`allowed_algorithms`** est obligatoire lors de la vérification — une
  politique générique « accepter tout ce que le jeton revendique » n’est pas
  prise en charge.
- **Comparaison de signature** via `constant_time_eq`.
- **Application des revendications** — `exp` / `nbf` avec dérive d’horloge
  configurable, vérification optionnelle d’égalité sur `iss` / `aud`.

## `cose` — Signature d’objets CBOR (RFC 9052) {#cose-cbor-object-signing-rfc-9052}

```verum
mount core.security.cose.{
    CoseAlg, CoseKey, CoseHeaders,
    sign1, verify_sign1, mac0, verify_mac0,
};
```

L’enveloppe de signature basée sur CBOR utilisée par les clés d’accès WebAuthn,
CWT (CBOR Web Token, RFC 8392), les permis de conduire mobiles mDoc
(ISO 18013-5) et les jetons liés OAuth DPoP.

### Sign1 (signataire unique) {#sign1-single-signer}

```verum
let wire = cose.sign1(
    &CoseHeaders { alg: CoseAlg.EdDSA, kid: Some(id_bytes) },
    payload, external_aad, &CoseKey.Ed25519Seeded(sk),
)?;

// Vérification côté pair.
let payload = cose.verify_sign1(
    &wire, external_aad, &CoseKey.Ed25519Verify(pk),
)?;
```

### Mac0 (MAC à destinataire unique) {#mac0-single-recipient-mac}

```verum
let wire = cose.mac0(
    &CoseHeaders { alg: CoseAlg.HS256, kid: None },
    payload, external_aad, &key,
)?;

let payload = cose.verify_mac0(&wire, external_aad, &key)?;
```

### Format filaire {#wire-layout}

```
COSE_Sign1 = [protected, {}, payload, signature]
Sig_structure = ["Signature1", protected, external_aad, payload]

COSE_Mac0 = [protected, {}, payload, tag]
MAC_structure = ["MAC0", protected, external_aad, payload]
```

Les en-têtes protégés (`{1: alg, [4: kid]}`) sont sérialisés via
`cbor.encode_canonical` afin que le vérificateur et le signataire voient des
entrées identiques octet pour octet, quel que soit l’ordre d’insertion des clés
de la table CBOR.

## `otp` — HOTP + TOTP (RFC 4226 / 6238) {#otp-hotp-totp-rfc-4226-6238}

```verum
mount core.security.otp.{
    OtpHash, hotp, totp, totp_verify,
    generate_secret, provisioning_uri,
    DEFAULT_STEP_SEC, DEFAULT_DIGITS,
};
```

### Génération et vérification {#generate-verify}

```verum
// Secret partagé de 32 octets.
let secret = otp.generate_secret(otp.DEFAULT_SECRET_BYTES);

// Pas classique de 30 s, code à 6 chiffres, SHA-256 (recommandé par rapport à SHA-1).
let code = otp.totp(
    secret.as_slice(), Instant.now(),
    otp.DEFAULT_STEP_SEC, otp.DEFAULT_DIGITS, &OtpHash.Sha256,
)?;

// Vérification avec une tolérance de dérive d'horloge de ±1 pas.
let ok = otp.totp_verify(
    secret.as_slice(), &candidate, Instant.now(),
    otp.DEFAULT_STEP_SEC, otp.DEFAULT_DIGITS, &OtpHash.Sha256, 1,
);
```

La vérification utilise `constant_time_eq` — le temps d’exécution d’un code
erroné est indiscernable de celui d’un code valide.

### QR d’enrôlement {#enrollment-qr}

```verum
let uri = otp.provisioning_uri(
    &Text.from("ACME:alice@example.com"),
    &Text.from("ACME"),
    secret.as_slice(),
    otp.DEFAULT_DIGITS, otp.DEFAULT_STEP_SEC, &OtpHash.Sha256,
);
// otpauth://totp/ACME:alice@example.com?secret=BASE32&issuer=ACME&...
```

Google Authenticator / Authy / FreeOTP / 1Password consomment directement cette
URI par lecture de code QR.

### Uniformité des chiffres {#digit-uniformity}

`generate_numeric(digits)` utilise un échantillonnage par rejet sur un tirage
uniforme 32 bits afin d’éliminer le biais modulo — chaque chiffre à chaque
position est équiprobable, même pour des alphabets dont la taille n’est pas une
puissance de 10.

## `password_hash` — format modulaire PHC {#passwordhash-phc-modular-format}

Le protocole `PasswordHasher` expose `hash` et `verify`. Choisissez
l’implémentation explicitement. Une chaîne PHC stocke l’identifiant
d’algorithme, les paramètres, le sel et le marqueur.

### Prise en charge d’Argon2id {#argon2id-support}

**Verum ne peut ni produire ni vérifier des empreintes Argon2id.** La
bibliothèque expose `Argon2idHasher` et valide sa configuration. La fonction de
dérivation renvoie `PasswordHashError.UnsupportedBackend` pour des entrées
valides. Construire un hacheur ou valider un profil ne garantit donc en rien la
disponibilité de l’algorithme de dérivation. Traitez l’erreur comme une
opération indisponible. Une non-correspondance de mot de passe renverrait
`Result.Ok(false)`.

`Argon2idHasher.from_profile` valide les paramètres suivants.

| Profil | Mémoire (KiB) | Itérations | Parallélisme |
| --- | ---: | ---: | ---: |
| `Sensitive` | 19,456 | 2 | 1 |
| `Interactive` | 65,536 | 3 | 4 |
| `Paranoid` | 262,144 | 8 | 1 |

Un profil `Custom` prend `memory_kib`, `iterations` et `parallelism`. Le
validateur accepte de 12 288 à 4 194 304 KiB de mémoire, de 2 à 2 147 483 647
itérations et de 1 à 64 voies. La mémoire doit également être d’au moins 8 KiB
par voie. Les valeurs hors plage produisent `PasswordHashError.WeakParameters`.
Une chaîne PHC malformée peut échouer lors de l’analyse avant l’exécution de la
dérivation.

### `Pbkdf2Sha256Hasher` {#pbkdf2sha256hasher}

```verum
mount core.security.password_hash.{
    Pbkdf2Sha256Hasher, PasswordHasher, PasswordHashError,
    DEFAULT_PBKDF2_ITERATIONS, MIN_PBKDF2_ITERATIONS,
};
```

```verum
let hasher = Pbkdf2Sha256Hasher.with_defaults()
    .with_iterations(600_000);   // NIST SP 800-63B 2024

let phc: Text = hasher.hash(password_bytes)?;
// "$pbkdf2-sha256$i=600000$<salt_b64u>$<hash_b64u>"

let ok = hasher.verify(password_bytes, &phc)?;
```

| Borne | Plancher | Action en dessous |
| ----- | -------- | ----------------- |
| Itérations | `MIN_PBKDF2_ITERATIONS` = 100 000 | `WeakParameters` |
| Octets de sel | 8 | `WeakParameters` |
| Octets de sortie | 16 | `WeakParameters` |
| Plafond d’itérations | `MAX_PBKDF2_ITERATIONS` = 10 000 000 | `WeakParameters` |

La sélection explicite de `Pbkdf2Sha256Hasher` utilise l’implémentation PBKDF2.
Une opération Argon2id ne bascule jamais vers un autre algorithme en cas
d’erreur.

Toute configuration inférieure au plancher est rejetée lors du hachage — sans
repli silencieux. La chaîne PHC transporte tous les paramètres, de sorte que la
vérification n’a besoin d’aucune connaissance annexe sur la configuration du
hacheur.

## `token` — jetons de session / CSRF / OTP {#token-session-csrf-otp-tokens}

```verum
mount core.security.token.{
    generate_urlsafe, generate_hex, generate_numeric, generate_bytes,
    compare_tokens, compare_token_bytes,
    MIN_TOKEN_BYTES, DEFAULT_TOKEN_BYTES,
};
```

```verum
// Valeur par défaut OWASP — base64 sûr pour les URL, 256 bits d'entropie.
let session = token.generate_urlsafe(DEFAULT_TOKEN_BYTES);

// L'hexadécimal est plus lisible dans les journaux.
let api_key = token.generate_hex(16);

// Vérification en temps constant indépendant des correspondances en tête.
let ok = token.compare_tokens(&incoming, &stored_in_db);
```

Tous les constructeurs passent par `fill_secure` (CSPRNG) ; aucun repli sur un
PRNG faible. `MIN_TOKEN_BYTES = 16` relève toute demande accidentelle de jeton
court à au moins 128 bits d’entropie.

## `hpke` — Chiffrement hybride à clé publique (RFC 9180) {#hpke-hybrid-public-key-encryption-rfc-9180}

```verum
mount core.security.hpke.{
    setup_base_s, setup_base_r,
    SenderContext, ReceiverContext, Encapsulation,
};
```

Implémentation à suite unique — le profil HPKE courant pris en charge par
chaque déploiement :

| Rôle | ID | Valeur |
| ---- | -- | ------ |
| KEM | 0x0020 | DHKEM(X25519, HKDF-SHA256) |
| KDF | 0x0001 | HKDF-SHA256 |
| AEAD | 0x0003 | ChaCha20-Poly1305 |
| Mode | 0 | Base |

Utilisé par ECH (Encrypted ClientHello, TLS 1.3), la messagerie MLS, Privacy
Pass, Oblivious DoH.

### Expéditeur {#sender}

```verum
let (enc, mut ctx) = hpke.setup_base_s(&recipient_pk, info)?;
let ct1 = ctx.seal(aad, pt1)?;
let ct2 = ctx.seal(aad, pt2)?;
let exported = ctx.export(b"binder", 32)?;
```

### Destinataire {#receiver}

```verum
let mut ctx = hpke.setup_base_r(&enc, &our_sk, info)?;
let pt1 = ctx.open(aad, &ct1)?;
let pt2 = ctx.open(aad, &ct2)?;
```

Les numéros de séquence s’incrémentent de façon monotone ; un débordement est
fatal conformément à la RFC 9180 §5.2. Le texte en clair n’est jamais exposé en
cas d’échec du déchiffrement authentifié AEAD (`open`).

## `merkle` — Arbre de Merkle binaire (RFC 6962 §2.1) {#merkle-binary-merkle-tree-rfc-6962-2-1}

Chaque feuille s’engage sur ses octets d’origine et sa position. Un vérificateur
utilise la racine authentifiée et la taille de l’arbre pour contrôler une
preuve d’inclusion.

```verum
mount core.security.merkle.{MerkleError, MerkleTree, verify_inclusion_proof};

fn check_leaf(leaves: &List<List<Byte>>, index: Int, leaf: &[Byte]) -> Result<Bool, MerkleError> {
    let tree = MerkleTree.from_leaves(leaves);
    let proof = tree.inclusion_proof(index)?;
    Result.Ok(verify_inclusion_proof(leaf, index, tree.len(), &proof, &tree.root()))
}
```

Pour transmettre une preuve, appelez `proof.into_siblings()`. Le résultat
contient les empreintes SHA-256 des nœuds frères sur 32 octets, de la feuille à
la racine. Reconstruisez la preuve avec `InclusionProof.from_siblings(siblings)`
et vérifiez-la par rapport à la racine authentifiée, à la taille de l’arbre, à
l’indice de la feuille et aux octets d’origine de la feuille. Un nœud frère en
trop ou manquant fait échouer la vérification.

Pour un journal en ajout seul, `core.security.transparency_log.consistency_proof`
produit un chemin entre deux tailles de préfixe, y compris une tête historique.
`verify_consistency` vérifie ce chemin par rapport aux deux têtes d’arbre
fournies. Il rejette les longueurs d’empreinte malformées, les racines modifiées
pour des préfixes non vides et les nœuds frères excédentaires. Vérifiez la
signature de chaque tête avec la clé attendue de l’opérateur avant de lui faire
confiance. [RFC 9162, preuves de cohérence Merkle](https://www.rfc-editor.org/rfc/rfc9162.html#section-2.1.4)

### Hachage à séparation de domaine {#domain-separated-hashing}

```
leaf_hash(x)    = SHA-256(0x00 || x)
node_hash(l, r) = SHA-256(0x01 || l || r)
```

Les octets de préfixe `0x00` / `0x01` empêchent les collisions de seconde
préimage entre feuilles et nœuds internes (Halevi-Krawczyk 1997).

Pour les entrées Rekor v1, `core.security.sigstore.entry_id.RekorEntryId.parse`
accepte une empreinte de feuille hexadécimale de 64 caractères avec un préfixe
facultatif d’identifiant d’arbre hexadécimal de 16 caractères. Sa méthode
`decode_body` renvoie les octets décodés lorsque leur empreinte de feuille
correspond. Pour établir l’inclusion, vérifiez le chemin d’audit par rapport à
un point de contrôle authentifié.

### Gestion du nombre impair de feuilles {#odd-leaf-handling}

Lorsqu’un niveau comporte un nombre impair d’entrées, la dernière entrée est
promue telle quelle au niveau suivant — conformément à la RFC 6962 et afin
d’éviter la collision par duplication de type Bitcoin (CVE-2012-2459), où deux
arbres distincts pouvaient produire la même empreinte racine.

## Réponses Sigstore {#sigstore-responses}

`core.security.sigstore.fulcio.parse_signing_cert_response` prend une tranche
d’octets contenant une réponse Fulcio v2. Elle accepte une variante SCT
intégrée ou détachée et renvoie chaque certificat PEM au format DER, dans
l’ordre fourni. La variante détachée renvoie également les octets décodés de
`signedCertificateTimestamp` dans `scts_raw`. Les horodatages intégrés restent
dans le certificat. L’analyseur vérifie la limite de 256 KiB, l’encodage
UTF-8, les clés JSON dupliquées ainsi que l’étiquette et le nombre de blocs PEM
dans chaque élément du tableau. Un `P256PublicKey` fournit son encodage SEC 1
via `into_bytes()`. Les fonctions utilitaires Fulcio de clé publique et de
preuve de possession renvoient un `Result` afin que les appelants puissent
propager un échec d’opération sur clé P-256.

`core.security.sigstore.rekor.parse_log_entry_response` prend une liste
d’octets contenant une seule entrée Rekor v1. Elle vérifie l’UUID par rapport au
corps exact décodé et conserve le corps Base64 d’origine ainsi que l’horodatage
d’entrée signé. Elle décode `hashedrekord` 0.0.1, `intoto` 0.0.2 et `dsse` 0.0.1.
Les autres types et versions conservent leur JSON d’origine dans `EntryBody.Raw`.
Le condensat analysé fournit son algorithme et sa chaîne hexadécimale via
`algorithm()` et `hex()`. `EntryBody` implémente `PartialEq`. Sa variante `Raw`
compare structurellement le JSON préservé.

`core.security.sigstore.rekor.verify_inclusion_proof` vérifie l’appartenance à
l’indice local du fragment dans la preuve. L’entrée porte également son indice
virtuel signé dans le journal. Authentifiez le point de contrôle et le SET pour
utiliser le résultat comme preuve signée du journal.

`TrustedCheckpoint.new(log_id_hex, first_log_index, tree_size, root_hash)`
construit un point de contrôle Rekor à partir de métadonnées de fragment
authentifiées. Un journal non fragmenté commence à zéro. Une preuve à la
position 2 dans un fragment commençant à 1000 doit accompagner une entrée signée
à l’indice 1002. Le vérificateur exige le même journal, la même taille d’arbre
et la même racine, vérifie l’horodatage d’entrée signé et recalcule le chemin
de Merkle. Les empreintes invalides et les plages d’indices non
représentables renvoient `None`.

`IdentityMatcher.matches(subject)` teste un sujet exact, un motif glob ou un
domaine. Un `?` dans un motif glob correspond à un scalaire Unicode. Un domaine
correspond à l’hôte d’une URI de sujet HTTP ou HTTPS, ou au domaine d’un sujet
e-mail. Les informations utilisateur d’URL, les chemins, les requêtes et les
fragments ne fournissent pas l’hôte. L’extension actuelle d’émetteur OIDC de
Fulcio encode une seule `UTF8String` DER. Lorsqu’un certificat porte également
l’extension d’émetteur historique, leurs textes doivent concorder.

Créez les entrées du vérificateur avec `ExpectedIdentity.new(issuer, matcher)`
et `SigstoreTrustRoot.new(fulcio_store, rekor_instances, checkpoints, ct_log_keys)`.
Un `RekorClientConfig.new(base_url, public_key, log_id_hex)` prend la clé P-256
et l’identifiant de journal provenant des métadonnées de confiance de
l’appelant et vérifie l’encodage de l’identifiant sur 32 octets. L’identifiant
de journal et le SET utilisent les octets exacts enregistrés.

Un `X509Certificate` analysé expose les octets d’origine via des tranches
immuables. `der_bytes()` renvoie le certificat complet, `tbs_der_bytes()`
renvoie le `TBSCertificate` complet encodé en DER que l’émetteur a signé, et
`signature_bytes()` renvoie les octets de signature après le compteur de bits
inutilisés du `BIT STRING`. Chaque tranche emprunte son certificat. Les
vérificateurs peuvent comparer ou hacher les octets d’origine sans réencoder le
certificat.

`validate_chain` prend d’abord le certificat de l’entité finale, suivi des
éventuels certificats intermédiaires et facultativement de l’ancre de confiance.
Un chemin vide ou un chemin ne contenant que l’ancre de confiance renvoie
`ChainError.EmptyChain`. `TrustStore.contains` compare le nom de sujet encodé
et la clé publique. Un émetteur inconnu, une feuille avant sa fenêtre de
validité et une feuille expirée produisent des erreurs distinctes.

Les contraintes de nom DNS utilisent les champs `GeneralSubtrees` autorisés et
exclus dans le certificat. La correspondance est insensible à la casse ASCII et
respecte les frontières d’étiquettes. Un sous-arbre exclu exclut également ses
descendants. Les signatures de certificats Ed25519 sont vérifiées directement
via l’implémentation RFC 8032 en Verum pur dans `core.security.ecc.ed25519`
(arithmétique GF(2^255 − 19) de style ref10 avec vérifications strictes
d’encodage canonique et de points de petit ordre), sans dépendance externe ni
intrinsèque hôte distinct.

## Pour aller plus loin {#further-reading}

- [`hash`](/fr/docs/stdlib/hash) — primitives sous-jacentes SHA / CRC /
  d’empreintes non cryptographiques.
- [`ecc`](/fr/docs/stdlib/security/ecc) — courbes Ed25519 / X25519 / P-256
  sur lesquelles ces primitives reposent.
- [encoding/cbor](/fr/docs/stdlib/encoding) + [encoding/jcs](/fr/docs/stdlib/encoding)
  — les couches de sérialisation sur lesquelles fonctionnent COSE et JSON signé
  par JCS.
