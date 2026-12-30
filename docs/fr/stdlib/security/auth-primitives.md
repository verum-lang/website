---
sidebar_position: 15
title: Primitives d’authentification
description: "JWT, COSE, TOTP/HOTP, hachage de mots de passe (Argon2id et PBKDF2), génération de jetons, HPKE et arbres de Merkle"
status: partial
status_detail: "Anneau 5 (domaine) et Anneau 5.5 (vérificateurs de chaîne logistique). Les suites de conformité de l’interpréteur réussissent pour core-tests/security/{jwt, cose, otp, password_hash, token, hpke, merkle, transparency_log}, sigstore/{attestation, checkpoint, entry_id, fulcio, types, verify}, tuf/{canonical, repository, role_verify} et les sous-modules x509 ; la parité AOT native est suivie séparément."
locale: "fr"
canonicalId: "stdlib/security/auth-primitives"
canonicalSha256: "0d8e681389a157b8"
slug: "/fr/docs/stdlib/security/auth-primitives"
---

# Primitives d’authentification `core.security` {#core-security-auth-primitives}

**Anneau 5 (`domain`) — Primitives de haut niveau pour l’authentification, la signature, le hachage de mots de passe et les engagements cryptographiques**

Primitives d’authentification et d’autorisation de haut niveau construites au-dessus de la cryptographie bas niveau. Tout service web, application mobile ou flux 2FA s’appuie sur l’une d’elles.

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

## Démarrage rapide {#quick-start}

Signez et vérifiez un JWT compact HS256 avec une liste blanche explicite d’algorithmes :

```verum
mount core.security.jwt.{
    JwtAlgorithm, JwtHeader, JwtKey, VerifyOptions, sign_compact, verify_compact,
};

fn main() {
    let secret: List<Byte> = b"verum-demo-hs256-secret-32-bytes!".to_list();
    let key = JwtKey.HmacSecret(secret);
    let header = JwtHeader.new(JwtAlgorithm.HS256).with_kid(Text.from("k1"));
    let claims = Text.from("{\"sub\":\"user-42\",\"role\":\"admin\"}");

    let token = sign_compact(&header, &claims, &key).unwrap();
    let opts = VerifyOptions.new([JwtAlgorithm.HS256], 1_700_000_000, 60);
    assert(verify_compact(&token, &key, &opts).is_ok());
    print(f"jwt ok: len={token.len()}\n");
}
```

## `jwt` — JSON Web Tokens (RFC 7519 + 7515) {#jwt-json-web-tokens-rfc-7519-7515}

```verum
mount core.security.jwt.{
    JwtAlgorithm, JwtKey, JwtHeader, JwtPayload, JwtError, VerifyOptions,
    MAX_JWT_TOKEN_BYTES, sign_compact, verify_compact, decode_header_only,
};
```

### Signature {#sign}

```verum
fn issue_token(secret_bytes: List<Byte>, claims_json: &Text) -> Result<Text, JwtError> {
    let key = JwtKey.HmacSecret(secret_bytes);
    let header = JwtHeader.new(JwtAlgorithm.HS256)
        .with_kid(Text.from("k1"));
    sign_compact(&header, claims_json, &key)
}
```

### Vérification {#verify}

`VerifyOptions` expose publiquement ses cinq champs de configuration (`allowed_algorithms`, `expected_iss`, `expected_aud`, `now_unix`, `clock_skew_sec`) aux côtés de constructeurs ergonomiques : construisez-le avec `VerifyOptions.new(allowed_algorithms, now_unix, clock_skew_sec)` — en passant les secondes d’époque Unix sous forme d’`Int` — puis chaînez `.with_iss(...)` et `.with_aud(...)` selon les besoins :

```verum
fn validate_token(
    token: &Text,
    key: &JwtKey,
    now_unix: Int,
) -> Result<JwtPayload, JwtError> {
    let opts = VerifyOptions.new([JwtAlgorithm.HS256], now_unix, 5)
        .with_iss(Text.from("acme"))
        .with_aud(Text.from("api.acme.example"));
    verify_compact(token, key, &opts)
}
```

Utilisez `decode_header_only(&token)` lorsque vous devez inspecter `header.key_id()` ou `header.algorithm()` afin de sélectionner une clé de vérification avant d’appeler `verify_compact` (ne faites jamais confiance à un en-tête non vérifié). Accédez aux revendications vérifiées via `parsed.claims()`. Les jetons dépassant `MAX_JWT_TOKEN_BYTES` (64 Kio) sont rejetés avec `JwtError.TokenTooLong` avant l’analyse.

### Algorithmes pris en charge {#supported-algorithms}

| ID | Genre | Clé |
| -- | ---- | --- |
| `HS256` / `HS384` / `HS512` | HMAC | `JwtKey.HmacSecret` |
| `EdDSA` | Ed25519 | `JwtKey.Ed25519Seeded` / `JwtKey.Ed25519Public` |

`JwtAlgorithm` déclare également des variantes JOSE (`RS256`..`ES512`, `None`) ; actuellement, `parse_header` (utilisé à la fois par `verify_compact` et `decode_header_only`) reconnaît `"HS256"`, `"HS384"`, `"HS512"`, `"EdDSA"` et `"none"` (rejetant `"none"` avec `JwtError.AlgNone` et les en-têtes `"RS256"`..`"ES512"` non reconnus avec `JwtError.AlgorithmMismatch`), tandis que `sign_compact` rejette `None` et les variantes RSA/ECDSA non implémentées avec `JwtError.WrongKeyKind`.

### Posture de sécurité {#security-posture}

- **`"alg":"none"`** rejeté sans condition (`JwtError.AlgNone`).
- **Confusion d’algorithme** bloquée par le type énuméré typé `JwtKey` — un secret HMAC ne peut pas être passé là où une clé asymétrique est attendue.
- **`allowed_algorithms`** est obligatoire lors de la vérification — l’acceptation générique d’algorithmes est interdite.
- **Comparaison de signature** via `constant_time_eq`.
- **Application des revendications** — `exp` / `nbf` avec tolérance `clock_skew_sec` configurable par rapport à l’époque Unix `now_unix: Int`, plus des contrôles d’égalité optionnels sur `iss` / `aud`.

## `cose` — Signature d’objets CBOR (RFC 9052) {#cose-cbor-object-signing-rfc-9052}

```verum
mount core.security.cose.{
    CoseAlg, CoseKey, CoseHeaders, CoseError,
    sign1, verify_sign1, mac0, verify_mac0,
};
```

L’enveloppe de signature basée sur CBOR derrière les clés d’accès WebAuthn, CWT (CBOR Web Token, RFC 8392), les permis de conduire mobiles mDoc (ISO 18013-5) et les jetons OAuth liés par DPoP. Les champs de `CoseHeaders` sont privés ; construisez les en-têtes via `CoseHeaders.new(alg)` et attachez un identifiant de clé optionnel avec `.with_kid(kid_bytes)`.

### Sign1 (signataire unique) {#sign1-single-signer}

```verum
mount core.security.ecc.ed25519.{Ed25519Seed, Ed25519PublicKey};

fn roundtrip_sign1(
    sk: Ed25519Seed,
    pk: Ed25519PublicKey,
    id_bytes: List<Byte>,
    payload: &[Byte],
    external_aad: &[Byte],
) -> Result<List<Byte>, CoseError> {
    let headers = CoseHeaders.new(CoseAlg.EdDSA).with_kid(id_bytes);
    let wire = sign1(&headers, payload, external_aad, &CoseKey.Ed25519Seeded(sk))?;
    verify_sign1(wire.as_slice(), external_aad, &CoseKey.Ed25519Verify(pk))
}
```

### Mac0 (MAC à destinataire unique) {#mac0-single-recipient-mac}

```verum
fn roundtrip_mac0(
    key: &CoseKey,
    payload: &[Byte],
    external_aad: &[Byte],
) -> Result<List<Byte>, CoseError> {
    let headers = CoseHeaders.new(CoseAlg.HS256);
    let wire = mac0(&headers, payload, external_aad, key)?;
    verify_mac0(wire.as_slice(), external_aad, key)
}
```

### Disposition filaire {#wire-layout}

```text
COSE_Sign1 = [protected, {}, payload, signature]
Sig_structure = ["Signature1", protected, external_aad, payload]

COSE_Mac0 = [protected, {}, payload, tag]
MAC_structure = ["MAC0", protected, external_aad, payload]
```

Les en-têtes protégés (`{1: alg, [4: kid]}`) sont sérialisés via `core.encoding.cbor.encode_canonical` afin que le vérificateur et le signataire voient des entrées identiques à l’octet près, quel que soit l’ordre d’insertion des clés de la table CBOR.

## `otp` — HOTP + TOTP (RFC 4226 / 6238) {#otp-hotp-totp-rfc-4226-6238}

```verum
mount core.security.otp.{
    OtpHash, OtpError, hotp, totp, totp_verify,
    generate_secret, provisioning_uri,
    DEFAULT_STEP_SEC, DEFAULT_DIGITS, MIN_SECRET_BYTES,
    DEFAULT_SECRET_BYTES, MAX_TOTP_WINDOW,
};
```

### Génération + vérification {#generate-verify}

`totp` et `totp_verify` prennent des secondes d’époque Unix sous forme d’`UInt64` (et non `Instant.now()`). `step_sec == 0` renvoie `OtpError.InvalidStep`, et `totp_verify` rejette les fenêtres de dérive négatives ou supérieures à `MAX_TOTP_WINDOW` (`100` pas).

```verum
fn demo_totp(now_unix: UInt64) -> Result<Bool, OtpError> {
    // Secret partagé CSPRNG de 32 octets (borné inférieurement à MIN_SECRET_BYTES = 20)
    let secret = generate_secret(DEFAULT_SECRET_BYTES);

    // Pas de 30 secondes, code à 6 chiffres, HMAC-SHA-256 (recommandé par rapport à SHA-1)
    let code = totp(
        secret.as_slice(), now_unix,
        DEFAULT_STEP_SEC, DEFAULT_DIGITS, &OtpHash.Sha256,
    )?;

    // Vérification avec tolérance de dérive d'horloge de ±1 pas (comparaison à temps constant)
    let ok = totp_verify(
        secret.as_slice(), &code, now_unix,
        DEFAULT_STEP_SEC, DEFAULT_DIGITS, &OtpHash.Sha256, 1,
    );
    Result.Ok(ok)
}
```

### Code QR d’enrôlement {#enrollment-qr}

```verum
let uri = provisioning_uri(
    &Text.from("ACME:alice@example.com"),
    &Text.from("ACME"),
    secret.as_slice(),
    DEFAULT_DIGITS, DEFAULT_STEP_SEC, &OtpHash.Sha256,
);
// otpauth://totp/ACME:alice@example.com?secret=BASE32&issuer=ACME&algorithm=SHA256&digits=6&period=30
```

Google Authenticator, Authy, FreeOTP et 1Password consomment directement cette URI par scan QR. `OtpHash.Sha1` est disponible pour la compatibilité avec les authentificateurs historiques aux côtés de `OtpHash.Sha256` et `OtpHash.Sha512`.

## `password_hash` — Format modulaire PHC {#passwordhash-phc-modular-format}

Le protocole `PasswordHasher` expose `hash(&self, password: &[Byte]) -> Result<Text, PasswordHashError>` et `verify(&self, password: &[Byte], phc_hash: &Text) -> Result<Bool, PasswordHashError>`. Chaque chaîne PHC transporte son identifiant d’algorithme, ses paramètres validés, son sel et son étiquette, et la vérification compare les étiquettes en temps constant.

### Prise en charge d’Argon2id {#argon2id-support}

L’algorithme **Argon2id** (version `0x13`) RFC 9106 en pur Verum adossé à BLAKE2b RFC 7693 est implémenté dans `core.security.kdf.argon2` et réexporté par `core.security.password_hash` (`Argon2idHasher`, `Argon2idProfile`, `Argon2idParams`, `params_from_profile`, `validate_params`, `ARGON2_OWASP_MIN_MEMORY_KIB`, `ARGON2_OWASP_MIN_TIME`). Pour la dérivation de clé brute avec secret optionnel (poivre) et données associées, appelez `core.security.kdf.argon2.derive_raw`.

```verum
mount core.security.password_hash.{
    Argon2idHasher, Argon2idProfile, PasswordHasher, PasswordHashError,
};

fn store_and_check(password: &[Byte]) -> Result<Bool, PasswordHashError> {
    // Valeurs par défaut OWASP Sensitive : 19 456 Kio, 2 itérations, 1 voie, sel 16 o, étiquette 32 o
    let hasher = Argon2idHasher.owasp_sensitive();
    let phc: Text = hasher.hash(password)?;
    // "$argon2id$v=19$m=19456,t=2,p=1$<salt_b64u>$<tag_b64u>"

    hasher.verify(password, &phc)
}
```

`Argon2idHasher.from_profile(profile)` valide les paramètres du profil par rapport aux planchers OWASP et construit un hacheur avec un sel CSPRNG de 16 octets et une étiquette de 32 octets :

| Profil | Mémoire (Kio) | Itérations | Parallélisme |
| --- | ---: | ---: | ---: |
| `Argon2idProfile.Sensitive` | 19 456 | 2 | 1 |
| `Argon2idProfile.Interactive` | 65 536 | 3 | 4 |
| `Argon2idProfile.Paranoid` | 262 144 | 8 | 1 |

`Argon2idProfile.Custom { memory_kib, iterations, parallelism }` (ou `Argon2idProfile.custom(memory_kib, iterations, parallelism)`) est validé selon les mêmes bornes : `12_288..=4_194_304` Kio de mémoire, `2..=2_147_483_647` itérations, `1..=64` voies et `memory_kib >= 8 * parallelism`. Les valeurs hors plage renvoient `PasswordHashError.WeakParameters`. Voir [`core.security.kdf`](/fr/docs/stdlib/security/kdf) pour `derive_raw` et l’ensemble des constantes de paramètres.

### `Pbkdf2Sha256Hasher` {#pbkdf2sha256hasher}

```verum
mount core.security.password_hash.{
    Pbkdf2Sha256Hasher, PasswordHasher, PasswordHashError,
    DEFAULT_PBKDF2_ITERATIONS, MIN_PBKDF2_ITERATIONS, MAX_PBKDF2_ITERATIONS,
};

fn pbkdf2_roundtrip(password_bytes: &[Byte]) -> Result<Bool, PasswordHashError> {
    let hasher = Pbkdf2Sha256Hasher.with_defaults()
        .with_iterations(600_000_u32);

    let phc: Text = hasher.hash(password_bytes)?;
    // "$pbkdf2-sha256$i=600000$<salt_b64u>$<hash_b64u>"

    hasher.verify(password_bytes, &phc)
}
```

| Borne | Limite | Action hors plage |
| ----- | ----- | -------------------- |
| Plancher d’itérations | `MIN_PBKDF2_ITERATIONS` = `100_000_u32` | `PasswordHashError.WeakParameters` |
| Plafond d’itérations | `MAX_PBKDF2_ITERATIONS` = `10_000_000_u32` | `PasswordHashError.WeakParameters` (appliqué lors de `verify` PHC ; `pbkdf2_hmac_sha256` convertit le dépassement du plafond lors de `hash` en `EncodingError`) |
| Octets de sel | `>= 8` (par défaut `DEFAULT_SALT_BYTES = 16`) | `PasswordHashError.WeakParameters` |
| Octets de sortie | `>= 16` (par défaut `DEFAULT_OUTPUT_BYTES = 32`) | `PasswordHashError.WeakParameters` |

`Argon2idHasher` et `Pbkdf2Sha256Hasher` ne rétrogradent ni ne basculent jamais silencieusement d’algorithme : une chaîne PHC portant un identifiant d’algorithme différent renvoie `PasswordHashError.UnsupportedBackend` lorsque le nombre de segments correspond, ou `PasswordHashError.MalformedHash` lorsque le nombre de segments séparés par `$` diffère (`6` segments pour Argon2id contre `5` segments pour PBKDF2-SHA256).

## `token` — jetons de session / CSRF / vérification numérique {#token-session-csrf-numeric-verification-tokens}

```verum
mount core.security.token.{
    generate_urlsafe, generate_hex, generate_numeric, generate_bytes,
    compare_tokens, compare_token_bytes,
    MIN_TOKEN_BYTES, DEFAULT_TOKEN_BYTES,
};

// Par défaut OWASP — Base64 sûr pour les URL, 256 bits d'entropie (32 octets)
let session = generate_urlsafe(DEFAULT_TOKEN_BYTES);

// Jeton hexadécimal en minuscules (128 bits d'entropie = 16 octets)
let api_key = generate_hex(16);

// Code de vérification décimal uniforme (échantillonnage par rejet pour éliminer le biais modulo)
let email_code = generate_numeric(6);

// Comparaison à temps constant
let ok = compare_tokens(&incoming, &stored_in_db);
```

Tous les constructeurs puisent dans `core.random.secure` (CSPRNG). `MIN_TOKEN_BYTES = 16` relève les demandes de longueur en octets trop courtes jusqu’à 128 bits d’entropie. `generate_numeric(digits)` recourt à un échantillonnage par rejet sur un tirage uniforme 32 bits afin que chaque chiffre décimal à chaque position soit équiprobable sans biais modulo.

## `hpke` — Hybrid Public Key Encryption (RFC 9180) {#hpke-hybrid-public-key-encryption-rfc-9180}

```verum
mount core.security.hpke.{
    setup_base_s, setup_base_r,
    SenderContext, ReceiverContext, Encapsulation, HpkeError,
};
```

Implémentation à une seule suite — le profil HPKE commun pris en charge par tous les déploiements :

| Rôle | ID | Valeur |
| ---- | -- | ----- |
| KEM | `0x0020` | DHKEM(X25519, HKDF-SHA256) |
| KDF | `0x0001` | HKDF-SHA256 |
| AEAD | `0x0003` | ChaCha20-Poly1305 |
| Mode | `0` | Base |

Utilisé par ECH (Encrypted ClientHello, TLS 1.3), la messagerie MLS, Privacy Pass et Oblivious DoH.

### Émetteur {#sender}

```verum
let (enc, mut ctx) = setup_base_s(&recipient_pk, info)?;
let ct1 = ctx.seal(aad, pt1)?;
let ct2 = ctx.seal(aad, pt2)?;
let exported = ctx.export(b"binder", 32)?;
```

### Récepteur {#receiver}

```verum
let mut ctx = setup_base_r(&enc, &our_sk, info)?;
let pt1 = ctx.open(aad, &ct1)?;
let pt2 = ctx.open(aad, &ct2)?;
```

Les numéros de séquence s’incrémentent de façon monotone ; le bouclage est fatal conformément à la RFC 9180 §5.2. Le texte en clair n’est jamais exposé en cas d’échec d’ouverture AEAD.

## `merkle` — Arbre de Merkle binaire (RFC 6962 §2.1) {#merkle-binary-merkle-tree-rfc-6962-2-1}

Chaque feuille s’engage sur ses octets d’origine et sa position. Un vérificateur utilise la racine authentifiée et la taille de l’arbre pour contrôler une preuve d’inclusion.

```verum
mount core.security.merkle.{MerkleError, MerkleTree, verify_inclusion_proof};

fn check_leaf(leaves: &List<List<Byte>>, index: Int, leaf: &[Byte]) -> Result<Bool, MerkleError> {
    let tree = MerkleTree.from_leaves(leaves);
    let proof = tree.inclusion_proof(index)?;
    Result.Ok(verify_inclusion_proof(leaf, index, tree.len(), &proof, &tree.root()))
}
```

Pour transmettre une preuve, appelez `proof.into_siblings()`. Le résultat contient les condensats frères SHA-256 de 32 octets de la feuille vers la racine. Reconstruisez la preuve avec `InclusionProof.from_siblings(siblings)` et vérifiez-la par rapport à la racine authentifiée, la taille de l’arbre, l’indice de feuille et les octets d’origine de la feuille. Un frère supplémentaire ou manquant fait échouer la vérification.

Pour un journal en ajout seul, `core.security.transparency_log.consistency_proof` produit un chemin entre deux tailles de préfixe, y compris une tête historique. `verify_consistency` contrôle ce chemin par rapport aux deux têtes d’arbre fournies. Il rejette les longueurs de hachage mal formées, les racines modifiées pour des préfixes non vides et les frères supplémentaires. Vérifiez la signature de chaque tête par rapport à la clé d’opérateur attendue avant de lui accorder confiance. [RFC 9162, preuves de cohérence de Merkle](https://www.rfc-editor.org/rfc/rfc9162.html#section-2.1.4)

### Hachage à séparation de domaine {#domain-separated-hashing}

```text
leaf_hash(x)    = SHA-256(0x00 || x)
node_hash(l, r) = SHA-256(0x01 || l || r)
```

Les octets préfixes `0x00` / `0x01` empêchent les collisions de seconde préimage entre feuilles et nœuds internes (Halevi-Krawczyk 1997).

Pour les entrées Rekor v1, `core.security.sigstore.entry_id.RekorEntryId.parse` accepte un hachage de feuille hexadécimal de 64 caractères avec un préfixe optionnel d’identifiant d’arbre hexadécimal de 16 caractères. Sa méthode `decode_body` renvoie les octets décodés lorsque leur hachage de feuille correspond. Pour établir l’inclusion, vérifiez le chemin d’audit par rapport à un point de contrôle authentifié.

### Gestion du nombre impair de feuilles {#odd-leaf-handling}

Lorsqu’un niveau comporte un nombre impair d’entrées, la dernière entrée est promue inchangée au niveau suivant — conforme à la RFC 6962, ce qui évite la collision par duplication de type Bitcoin (CVE-2012-2459) où deux arbres distincts pouvaient produire le même hachage racine.

## Réponses Sigstore {#sigstore-responses}

`core.security.sigstore.fulcio.parse_signing_cert_response` prend une tranche d’octets contenant une réponse Fulcio v2. Elle accepte une variante SCT intégrée ou détachée et renvoie chaque certificat PEM sous forme DER, dans l’ordre fourni. La variante détachée renvoie également les octets `signedCertificateTimestamp` décodés dans `scts_raw`. Les horodatages intégrés restent dans le certificat. L’analyseur vérifie la limite de 256 Kio, l’UTF-8, les clés JSON dupliquées ainsi que l’étiquette et le nombre de blocs PEM dans chaque élément du tableau. Un `P256PublicKey` fournit son encodage SEC 1 via `into_bytes()`. Les utilitaires Fulcio de clé publique et de preuve de possession renvoient un `Result` afin que les appelants puissent propager un échec d’opération sur clé P-256.

`core.security.sigstore.rekor.parse_log_entry_response` prend une liste d’octets contenant une unique entrée Rekor v1. Elle vérifie l’UUID par rapport au corps décodé exact et conserve le corps Base64 d’origine ainsi que l’horodatage d’entrée signé. Elle décode `hashedrekord 0.0.1`, `intoto 0.0.2` et `dsse 0.0.1`. Les autres sortes et versions conservent leur JSON d’origine dans `EntryBody.Raw`. Le condensat analysé expose son algorithme et sa chaîne hexadécimale via `algorithm()` et `hex()`. `EntryBody` implémente `PartialEq` ; sa variante `Raw` compare structurellement le JSON conservé.

`core.security.sigstore.rekor.verify_inclusion_proof` contrôle l’appartenance à l’indice local au fragment (*shard*) de la preuve. L’entrée porte également son indice virtuel signé dans le journal. Authentifiez le point de contrôle et le SET pour exploiter le résultat en tant que preuve de journal signée.

`TrustedCheckpoint.new(log_id_hex, first_log_index, tree_size, root_hash)` construit un point de contrôle Rekor à partir de métadonnées de fragment authentifiées. Un journal non fragmenté commence à zéro. Une preuve à la position 2 dans un fragment démarrant à 1000 doit accompagner une entrée signée à l’indice 1002. Le vérificateur exige le même journal, la même taille d’arbre et la même racine, vérifie l’horodatage d’entrée signé et recalcule le chemin de Merkle. Les hachages invalides et plages d’indices non représentables renvoient `None`.

`IdentityMatcher.matches(subject)` teste un sujet exact, un motif glob ou un domaine. Un `?` dans un glob correspond à un scalaire Unicode. Un domaine correspond à l’hôte d’une URI de sujet HTTP ou HTTPS, ou au domaine d’un sujet e-mail. Les informations utilisateur d’URL, chemins, requêtes et fragments ne fournissent pas l’hôte. L’extension actuelle d’émetteur OIDC de Fulcio encode un `UTF8String` DER. Lorsqu’un certificat porte aussi l’ancienne extension d’émetteur, leurs textes doivent concorder.

Créez les entrées du vérificateur avec `ExpectedIdentity.new(issuer, matcher)` et `SigstoreTrustRoot.new(fulcio_store, rekor_instances, checkpoints, ct_log_keys)`. Un `RekorClientConfig.new(base_url, public_key, log_id_hex)` reçoit la clé P-256 et l’identifiant de journal issus des métadonnées de confiance de l’appelant et vérifie l’encodage de l’identifiant sur 32 octets. L’identifiant de journal et le SET utilisent les octets exacts enregistrés.

Un `X509Certificate` analysé expose les octets d’origine via des tranches immuables. `der_bytes()` renvoie le certificat entier, `tbs_der_bytes()` renvoie le `TBSCertificate` complet encodé en DER que l’émetteur a signé, et `signature_bytes()` renvoie les octets de signature après le compteur de bits inutilisés de la chaîne `BIT STRING`. Chaque tranche emprunte son certificat. Les vérificateurs peuvent comparer ou hacher les octets d’origine sans ré-encoder le certificat.

`validate_chain` prend d’abord le certificat d’entité finale, suivi des éventuels intermédiaires et optionnellement de l’ancre de confiance. Un chemin vide ou ne contenant que l’ancre de confiance renvoie `ChainError.EmptyChain`. `TrustStore.contains` compare le nom de sujet encodé et la clé publique. Un émetteur inconnu, une feuille avant sa fenêtre de validité et une feuille expirée produisent des erreurs distinctes.

Les contraintes de noms DNS utilisent les champs `GeneralSubtrees` autorisés et exclus du certificat. La correspondance est insensible à la casse ASCII et respecte les frontières d’étiquettes. Un sous-arbre exclu exclut également ses descendants. Les signatures de certificats Ed25519 sont vérifiées directement via l’implémentation RFC 8032 en pur Verum dans `core.security.ecc.ed25519` (arithmétique GF(2^255 − 19) de style ref10 avec contrôles stricts d’encodage canonique et de petit ordre), sans nécessiter de bibliothèque externe ni d’intrinsèque hôte distinct.

## Pour aller plus loin {#further-reading}

- [`hash`](/fr/docs/stdlib/hash) — primitives sous-jacentes SHA / CRC / empreintes non cryptographiques.
- [`ecc`](/fr/docs/stdlib/security/ecc) — courbes Ed25519 / X25519 / P-256 sur lesquelles ces primitives s’appuient.
- [encoding/cbor](/fr/docs/stdlib/encoding) + [encoding/jcs](/fr/docs/stdlib/encoding) — les couches de sérialisation sur lesquelles fonctionnent COSE + JSON signé JCS.
