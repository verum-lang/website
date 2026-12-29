---
sidebar_position: 8
title: "pq — post-quantique (ML-KEM, ML-DSA, SPHINCS+)"
description: "NIST FIPS 203 (ML-KEM / Kyber), FIPS 204 (ML-DSA / Dilithium), FIPS 205 (SLH-DSA / SPHINCS+) — KEM et signatures post-quantiques."
status: partial
status_detail: "Anneau 5 (domaine). Implémentations en Verum pur pour FIPS 203 ML-KEM, FIPS 204 ML-DSA et FIPS 205 SLH-DSA ; core-tests/security/pq/{ml_kem, ml_dsa, sphincs_plus} réussissent sous l’interpréteur, la parité AOT native étant suivie séparément."
locale: "fr"
canonicalId: "stdlib/security/pq"
canonicalSha256: "e87139fb525454db"
slug: "/fr/docs/stdlib/security/pq"
---

# `core.security.pq` — cryptographie post-quantique {#core-security-pq-post-quantum-cryptography}

**Anneau 5 (`domain`) — Encapsulation de clés et signatures post-quantiques NIST en Verum pur**

:::info{title="Implémentation en Verum pur"}

Les trois standards post-quantiques du NIST — **ML-KEM** (FIPS 203), **ML-DSA**
(FIPS 204) et **SLH-DSA / SPHINCS+** (FIPS 205, les 12 jeux de paramètres SHA-2
et SHAKE) — sont implémentés directement en Verum pur dans `core/security/pq/`
au-dessus des modules SHA-2, SHA-3, SHAKE et CSPRNG de Verum, sans couche
intermédiaire C/C++ et sans intrinsèques d’exécution non enregistrées.

:::


## Démarrage rapide {#quick-start}

Exécutez un aller-retour déterministe de génération de clés, d’encapsulation et de décapsulation FIPS 203 ML-KEM-768 en Verum pur :

```verum
mount core.security.pq.ml_kem.{
    MlKemVariant,
    ml_kem_keygen_internal,
    ml_kem_encapsulate_internal,
    ml_kem_decapsulate,
};

fn main() {
    let d: [Byte; 32] = [0x11 as Byte; 32];
    let z: [Byte; 32] = [0x22 as Byte; 32];
    let m: [Byte; 32] = [0x33 as Byte; 32];

    let kp = ml_kem_keygen_internal(MlKemVariant.MlKem768, &d, &z).unwrap();
    let enc = ml_kem_encapsulate_internal(MlKemVariant.MlKem768, kp.public_key.as_slice(), &m).unwrap();
    let shared = ml_kem_decapsulate(MlKemVariant.MlKem768, kp.secret_key.as_slice(), enc.ciphertext.as_slice()).unwrap();

    assert_eq(shared.len(), 32);
    assert_eq(shared, enc.shared_secret);
    print(f"ml-kem-768 ok: pk={kp.public_key.len()}B, ct={enc.ciphertext.len()}B, ss={shared.len()}B\n");
}
```

## Pourquoi le post-quantique dès maintenant ? {#why-post-quantum-now}

La cryptographie à clé publique classique (RSA, ECDH, ECDSA) repose sur la difficulté de la factorisation d’entiers et du logarithme discret. **L’algorithme de Shor**, exécuté sur un ordinateur quantique suffisamment grand, résout ces deux problèmes en temps polynomial. Aucun ordinateur quantique de cette taille n’existe aujourd’hui, mais :

- « Enregistrer maintenant, déchiffrer plus tard » — un adversaire enregistrant les négociations TLS d’aujourd’hui pourra les déchiffrer dès l’arrivée d’un ordinateur quantique. Les données à longue durée de vie confidentielle (dossiers médicaux, secrets d’État) sont déjà exposées *aujourd’hui*.
- Le NIST a finalisé trois standards PQ en août 2024. Les navigateurs et les principaux CDN les ont déployés en production :
  - Chrome 131+ (`X25519MLKEM768` par défaut).
  - Cloudflare (déploiement à grande échelle sur le trafic HTTPS).
  - Apple iMessage (déploiement PQ3).

Verum fournit les trois standards PQ du NIST finalisés en août 2024 :

| Standard | Objet | Rôle |
|---|---|---|
| **FIPS 203 — ML-KEM** (KEM sur réseaux modulaires, anciennement Kyber) | Mécanisme d’encapsulation de clé | Remplacement / hybride d’ECDH classique |
| **FIPS 204 — ML-DSA** (DSA sur réseaux modulaires, anciennement Dilithium) | Signature numérique | Remplacement de RSA / ECDSA classiques |
| **FIPS 205 — SLH-DSA** (DSA sans état fondé sur le hachage, anciennement SPHINCS+) | Signature numérique | Couverture contre une cassure des structures algébriques de ML-DSA — la sécurité repose uniquement sur la résistance aux collisions du hachage |

## Quand ai-je besoin de la cryptographie PQ ? {#when-do-i-need-pq-crypto}

Dès maintenant, pour les protocoles nécessitant une protection contre l’attaque « enregistrer maintenant, déchiffrer plus tard » : composez un échange de clés **hybride** `X25519 + ML-KEM-768` à l’aide de `core.security.ecc.x25519`, `core.security.pq.ml_kem` et `core.security.kdf.hkdf` (remarque : `core.net.tls` / `core.net.tls13` négocie actuellement les groupes classiques `X25519` et `Secp256r1` et ne branche pas encore `X25519MLKEM768` dans les poignées de main TLS 1.3).

Hybride signifie : exécuter simultanément X25519 ET ML-KEM-768, puis combiner les deux secrets partagés via HKDF. L’échange reste sûr tant que L’UN OU L’AUTRE schéma tient — une double protection contre :

- une cassure classique de ML-KEM (le schéma PQ est plus récent, moins étudié) ;
- une cassure quantique de X25519 (la menace à long terme).

Pour les signatures de certificats / mises à jour logicielles : l’écosystème est encore en transition. ML-DSA est approuvé par le FIPS, mais très peu de chaînes X.509 l’utilisent aujourd’hui (la compression et la taille des certificats constituent un frein au déploiement). Utilisez-le pour l’authentification interne de service à service lorsque vous contrôlez les deux extrémités ; différez son usage pour les PKI publiques jusqu’à ce que l’écosystème des autorités de certification rattrape son retard.

## Architecture : Verum pur {#architecture-pure-verum}

Les trois modules post-quantiques sont implémentés directement en Verum pur, sans
couche intermédiaire C/C++ ni dépendance FFI externe :

- `core/security/pq/ml_kem.vr` — FIPS 203 ML-KEM-512/768/1024 avec arithmétique polynomiale NTT au-dessus de `core.hash.crypto.sha3` (`Sha3_256`, `Sha3_512`, `Shake128`, `Shake256`) et `core.random.secure`.
- `core/security/pq/ml_dsa.vr` — FIPS 204 ML-DSA-44/65/87 avec arithmétique NTT, échantillonnage par rejet, signature renforcée (hedged) ou déterministe, et signature/vérification liées à un contexte.
- `core/security/pq/sphincs_plus.vr` — FIPS 205 SLH-DSA sur l’ensemble des 12 jeux de paramètres (SHA-2 et SHAKE, `s`/`f`) à l’aide d’une construction `treehash` strictement itérative, sans récursion.

---

## ML-KEM — `core.security.pq.ml_kem` {#ml-kem-core-security-pq-mlkem}

### Qu’est-ce que ML-KEM ? {#what-is-ml-kem}

Un **mécanisme d’encapsulation de clé** (KEM) est une variante en deux messages du chiffrement à clé publique :

```
        Alice                          Bob
   ┌──────────────┐               ┌────────────────┐
   │ (pk_A, sk_A) │ ─── pk_A ───▶ │ encapsulate    │
   └──────────────┘               │   utilise pk_A │
                                  │   produit      │
                                  │     (ct, ss)   │
                                  └────────┬───────┘
         ◀───────── ct ────────────────────┘
   ┌──────────────┐
   │ decapsulate  │
   │  utilise sk_A│
   │  retrouve ss │
   └──────────────┘
```

`ss` est le secret partagé (32 octets pour ML-KEM). Après un échange de clés publiques et un envoi de texte chiffré, les deux parties possèdent `ss`. Contrairement à ECDH, cet échange est asymétrique — seul le détenteur de `sk_A` peut décapsuler.

### Jeux de paramètres {#parameter-sets}

FIPS 203 §8 définit trois jeux de paramètres :

| Variante | Catégorie NIST | Sécurité | PK | SK | CT | Usage |
|---|---|---|---|---|---|---|
| ML-KEM-512 | Catégorie 1 | ~128 bits | 800 o | 1632 o | 768 o | Contraint en taille |
| ML-KEM-768 | Catégorie 3 | ~192 bits | 1184 o | 2400 o | 1088 o | **Valeur par défaut recommandée** (TLS) |
| ML-KEM-1024 | Catégorie 5 | ~256 bits | 1568 o | 3168 o | 1568 o | Marge de haute sécurité |

L’hybride TLS 1.3 / QUIC `X25519MLKEM768` utilise la variante intermédiaire car elle équilibre la marge de sécurité et la bande passante de négociation.

### API {#api}

```verum
mount core.security.pq.ml_kem.{
    MlKemVariant,       // MlKem512 | MlKem768 | MlKem1024
    PqError,
    MlKemKeyPair,
    MlKemEncapsulation,
    // Constantes de longueur
    ML_KEM_SHARED_SECRET_LEN,        // 32
    ML_KEM_512_PK_LEN,   ML_KEM_512_SK_LEN,   ML_KEM_512_CT_LEN,
    ML_KEM_768_PK_LEN,   ML_KEM_768_SK_LEN,   ML_KEM_768_CT_LEN,
    ML_KEM_1024_PK_LEN,  ML_KEM_1024_SK_LEN,  ML_KEM_1024_CT_LEN,
    // Opérations
    ml_kem_keygen,
    ml_kem_encapsulate,
    ml_kem_decapsulate,
};

public type MlKemKeyPair is {
    public variant: MlKemVariant,
    public public_key: List<Byte>,    // longueur = variant.public_key_len()
    public secret_key: List<Byte>,    // longueur = variant.secret_key_len()
};

public type MlKemEncapsulation is {
    public variant: MlKemVariant,
    public ciphertext: List<Byte>,    // longueur = variant.ciphertext_len()
    public shared_secret: List<Byte>, // longueur = 32 toujours
};

public fn ml_kem_keygen(variant: MlKemVariant) -> Result<MlKemKeyPair, PqError>;
public fn ml_kem_encapsulate(variant: MlKemVariant, public_key: &[Byte]) -> Result<MlKemEncapsulation, PqError>;
public fn ml_kem_decapsulate(variant: MlKemVariant, secret_key: &[Byte], ciphertext: &[Byte]) -> Result<List<Byte>, PqError>;
// Points d’entrée internes déterministes FIPS 203 (pour les tests à réponses connues) :
public fn ml_kem_keygen_internal(variant: MlKemVariant, d: &[Byte; 32], z: &[Byte; 32]) -> Result<MlKemKeyPair, PqError>;
public fn ml_kem_encapsulate_internal(variant: MlKemVariant, public_key: &[Byte], m: &[Byte; 32]) -> Result<MlKemEncapsulation, PqError>;
```

Méthodes utilitaires sur la variante :

```verum
implement MlKemVariant {
    public fn public_key_len(&self) -> Int;
    public fn secret_key_len(&self) -> Int;
    public fn ciphertext_len(&self) -> Int;
    public fn shared_secret_len(&self) -> Int;   // toujours 32
}
```

### Erreurs {#errors}

```verum
public type PqError is
    | InvalidKeyLength { public expected: Int, public actual: Int }
    | InvalidCiphertextLength { public expected: Int, public actual: Int }
    | RngFailed
    | BackendUnavailable
    | DecapsulationFailure;     // rare — uniquement pour des entrées mal formées
```

Remarque : dans des déploiements corrects, **la décapsulation n’échoue jamais pour un texte chiffré véritablement invalide**. ML-KEM est sûr IND-CCA2 via la transformation de Fujisaki-Okamoto ; un texte chiffré forgé par un attaquant produit un secret partagé déterministe à « rejet implicite » que le pair utilisera, provoquant une erreur d’authentification en aval plutôt qu’une erreur observable. Cela protège contre les oracles à texte chiffré choisi.

### Démarrage rapide — aller-retour PQ-KEM complet {#quick-start-full-pq-kem-round-trip}

```verum
mount core.security.pq.ml_kem.{
    MlKemVariant, PqError, ml_kem_keygen, ml_kem_encapsulate, ml_kem_decapsulate,
};

fn example() -> Result<(), PqError> {
    let v = MlKemVariant.MlKem768;

    // 1. Alice génère une paire de clés.
    let alice = ml_kem_keygen(v)?;

    // 2. Alice publie alice.public_key ; Bob la récupère.
    // … réseau …

    // 3. Bob encapsule avec la PK d'Alice.
    //    Il obtient : un texte chiffré à envoyer et un secret partagé à conserver.
    let bob_enc = ml_kem_encapsulate(v, &alice.public_key)?;
    let bob_shared = &bob_enc.shared_secret;
    // … envoyer bob_enc.ciphertext à Alice …

    // 4. Alice décapsule avec sa clé secrète.
    let alice_shared = ml_kem_decapsulate(v, &alice.secret_key, &bob_enc.ciphertext)?;

    // alice_shared == bob_shared
    assert_eq(alice_shared.as_slice(), bob_shared.as_slice());
    Result.Ok(())
}
```

### Échange de clés hybride PQ avec X25519 {#pq-hybrid-kex-with-x25519}

Le schéma canonique TLS 1.3 / QUIC :

```verum
mount core.security.ecc.x25519.{X25519};
mount core.security.pq.ml_kem.{MlKemVariant, ml_kem_keygen, ml_kem_encapsulate};
mount core.security.kdf.hkdf.{hkdf_sha256};

// Le client annonce À LA FOIS une part classique et une part PQ.
let ecdh_sk = X25519.generate_secret_key();
let ecdh_pk = X25519.public_key(&ecdh_sk);
let pq_kp   = ml_kem_keygen(MlKemVariant.MlKem768)?;

// Le `key_share` du client envoyé sur le réseau = ecdh_pk || pq_kp.public_key

// Le serveur reçoit, encapsule et renvoie les deux parts :
let ecdh_ss = X25519.diffie_hellman(&server_ecdh_sk, &ecdh_pk)?;
let pq_enc  = ml_kem_encapsulate(MlKemVariant.MlKem768, &pq_kp.public_key)?;

// Combiner : le secret partagé « hybride » est ecdh_ss || pq_ss, puis dérivé via HKDF.
let mut combined: List<Byte> = List.with_capacity(64);
for b in &ecdh_ss[..] { combined.push(*b); }
for b in pq_enc.shared_secret.as_slice() { combined.push(*b); }

let mut session_key: List<Byte> = List.with_capacity(32);
hkdf_sha256(b"x25519mlkem768", combined.as_slice(), b"session", 32, &mut session_key)?;
```

Les applications qui nécessitent un accord de clé hybride post-quantique peuvent assembler directement cette composition au-dessus de `X25519`, `ml_kem` et `hkdf_sha256` (les poignées de main TLS 1.3 intégrées dans `core.net.tls` négocient actuellement `X25519` et `Secp256r1`).

---

## ML-DSA — `core.security.pq.ml_dsa` {#ml-dsa-core-security-pq-mldsa}

### Qu’est-ce que ML-DSA ? {#what-is-ml-dsa}

Un schéma de signature numérique. Alice signe un message avec sa clé secrète ; toute personne détenant sa clé publique peut vérifier la signature. Contrairement à ECDH/ML-KEM (secret partagé entre deux parties), les signatures offrent une *vérifiabilité publique*.

### Jeux de paramètres {#parameter-sets-1}

FIPS 204 §3.6 :

| Variante | Catégorie NIST | Sécurité | PK | SK | Sig | Usage |
|---|---|---|---|---|---|---|
| ML-DSA-44 | Catégorie 2 | ~128 bits | 1312 o | 2560 o | 2420 o | Contraint en taille |
| ML-DSA-65 | Catégorie 3 | ~192 bits | 1952 o | 4032 o | 3309 o | **Valeur par défaut recommandée** |
| ML-DSA-87 | Catégorie 5 | ~256 bits | 2592 o | 4896 o | 4627 o | Marge de haute sécurité |

Les signatures sont beaucoup plus volumineuses qu’en cryptographie classique (signature ECDSA P-256 = 64 octets). Les chaînes de certificats représentent un coût notable en bande passante — c’est aujourd’hui le principal frein à l’adoption dans les PKI publiques.

### API {#api-1}

```verum
mount core.security.pq.ml_dsa.{
    MlDsaVariant,       // MlDsa44 | MlDsa65 | MlDsa87
    MlDsaKeyPair,
    MlDsaSignature,
    // Constantes
    ML_DSA_44_PK_LEN,   ML_DSA_44_SK_LEN,   ML_DSA_44_SIG_LEN,
    ML_DSA_65_PK_LEN,   ML_DSA_65_SK_LEN,   ML_DSA_65_SIG_LEN,
    ML_DSA_87_PK_LEN,   ML_DSA_87_SK_LEN,   ML_DSA_87_SIG_LEN,
    // Opérations
    ml_dsa_keygen,
    ml_dsa_sign,
    ml_dsa_sign_deterministic,
    ml_dsa_sign_with_context,
    ml_dsa_verify,
    ml_dsa_verify_with_context,
};

public type MlDsaKeyPair is {
    public variant: MlDsaVariant,
    public public_key: List<Byte>,
    public secret_key: List<Byte>,
};

public type MlDsaSignature is {
    public variant: MlDsaVariant,
    public bytes: List<Byte>,
};

public fn ml_dsa_keygen(variant: MlDsaVariant) -> Result<MlDsaKeyPair, PqError>;
public fn ml_dsa_sign(variant: MlDsaVariant, secret_key: &[Byte], message: &[Byte])
    -> Result<MlDsaSignature, PqError>;
public fn ml_dsa_sign_deterministic(variant: MlDsaVariant, secret_key: &[Byte], message: &[Byte])
    -> Result<MlDsaSignature, PqError>;
public fn ml_dsa_sign_with_context(
    variant: MlDsaVariant, secret_key: &[Byte], message: &[Byte], ctx: &[Byte],
) -> Result<MlDsaSignature, PqError>;
public fn ml_dsa_verify(variant: MlDsaVariant, public_key: &[Byte],
                     message: &[Byte], signature: &[Byte]) -> Result<Bool, PqError>;
public fn ml_dsa_verify_with_context(
    variant: MlDsaVariant, public_key: &[Byte],
    message: &[Byte], ctx: &[Byte], signature: &[Byte],
) -> Result<Bool, PqError>;
```

Notez que `ml_dsa_verify` retourne `Result<Bool, PqError>` :

- `Result.Ok(true)` — signature valide.
- `Result.Ok(false)` — signature invalide (y compris longueur de signature erronée ou contexte dépassant 255 octets).
- `Result.Err(PqError.InvalidKeyLength { ... })` — longueur de clé publique erronée.

### Exemple rapide {#quick-example}

```verum
mount core.security.pq.PqError;
mount core.security.pq.ml_dsa.{MlDsaVariant, ml_dsa_keygen, ml_dsa_sign, ml_dsa_verify};

fn example() -> Result<(), PqError> {
    let v = MlDsaVariant.MlDsa65;

    // Signataire
    let kp = ml_dsa_keygen(v)?;
    let message = b"release binary sha256: ...";
    let sig = ml_dsa_sign(v, &kp.secret_key, message)?;

    // Vérificateur (partie distincte, détient déjà kp.public_key)
    let ok = ml_dsa_verify(v, &kp.public_key, message, &sig.bytes)?;
    assert_eq(ok, true);
    Result.Ok(())
}
```

### Signature renforcée (hedged signing) {#hedged-signing}

FIPS 204 §6 définit à la fois des signatures **déterministes** et **renforcées (hedged)**. La fonction `ml_dsa_sign` de Verum utilise la signature renforcée : chaque signature puise un aléa frais depuis le CSPRNG du runtime, combiné au condensat du message. Cela défend contre les attaques par injection de fautes sur les signatures déterministes tout en conservant les propriétés de sécurité des deux modes.

---

## SPHINCS+ — `core.security.pq.sphincs_plus` {#sphincs-core-security-pq-sphincsplus}

### Qu’est-ce que SPHINCS+ {#what-is-sphincs}

Un schéma de signature numérique *sans état et fondé sur le hachage*. La sécurité repose uniquement sur la **résistance aux collisions + résistance à la seconde préimage** de la fonction de hachage sous-jacente — et rien d’autre. Aucune structure algébrique, aucune hypothèse sur les réseaux, aucun problème de théorie des nombres.

Cela fait de SPHINCS+ l’option PQ la plus conservatrice disponible : les algorithmes quantiques connus (Grover et la variante de Brassard) bornent l’attaque à un facteur de travail générique de O(2^(n/2)), qui est le même plancher auquel est confrontée toute primitive fondée sur le hachage. Si la cryptanalyse des réseaux progresse plus vite que prévu et que ML-DSA tombe, SPHINCS+ constitue la solution de repli qui ne partage pas le même mode de défaillance.

### Compromis par rapport à ML-DSA {#trade-offs-vs-ml-dsa}

| Propriété | SPHINCS+ | ML-DSA |
|---|---|---|
| Clé publique | 32–64 o | 1,3–2,6 Ko |
| Clé secrète | 64–128 o | 2,5–4,9 Ko |
| Signature | 7,8–49,9 Ko | 2,4–4,6 Ko |
| Débit de signature | lent (~3–100 ms) | rapide (~0,5–2 ms) |
| Débit de vérification | rapide (~30–200 µs) | rapide (~50–200 µs) |
| Hypothèse de sécurité | résistance aux collisions du hachage uniquement | réseaux (M-LWE / M-SIS) |

La plupart des déploiements en production utilisent ML-DSA comme signature principale et SPHINCS+ comme couverture — par exemple des certificats hybrides X.509 signés conjointement par les deux schémas. L’application est autorisée à faire confiance à l’union ; un attaquant doit casser les deux.

### Douze jeux de paramètres {#twelve-parameter-sets}

Douze jeux de paramètres normalisés (FIPS 205 §10.1 Tableau 2) :

* **Famille de hachage** — SHA-2 ou SHAKE.
* **Niveau de sécurité** — 128 / 192 / 256 bits PQ.
* **Variante** — `s` (petite signature, signature plus lente) ou `f` (signature rapide, signature plus grande).

```verum
public type SphincsPlusVariant is
    | SlhDsaSha2_128s | SlhDsaSha2_128f
    | SlhDsaSha2_192s | SlhDsaSha2_192f
    | SlhDsaSha2_256s | SlhDsaSha2_256f
    | SlhDsaShake_128s | SlhDsaShake_128f
    | SlhDsaShake_192s | SlhDsaShake_192f
    | SlhDsaShake_256s | SlhDsaShake_256f;
```

Les accesseurs de taille par variante reflètent ceux de ML-DSA :

```verum
implement SphincsPlusVariant {
    public fn public_key_len(&self) -> Int;
    public fn secret_key_len(&self) -> Int;
    public fn signature_len(&self) -> Int;
    public fn nist_category(&self) -> Int;     // 1, 3 ou 5
    public fn is_fast(&self) -> Bool;          // true pour les variantes `f`
}
```

### API {#api-2}

```verum
mount core.security.pq.sphincs_plus.{
    SphincsPlusVariant, SphincsPlusKeyPair, SphincsPlusSignature,
    slh_dsa_keygen, slh_dsa_sign, slh_dsa_verify,
};

let kp = slh_dsa_keygen(SphincsPlusVariant.SlhDsaSha2_128s)?;
let sig = slh_dsa_sign(kp.variant, &kp.secret_key, b"message")?;
let ok = slh_dsa_verify(sig.variant, &kp.public_key, b"message", &sig.bytes)?;
assert(ok);
```

### Signature renforcée (par défaut) {#hedged-signing-default}

`slh_dsa_sign` est renforcée (hedged) selon FIPS 205 Alg. 19/22 : un aléa frais de `n` octets (`opt_rand`) est tiré depuis `core.random.secure.secure_random_bytes(n)` et injecté directement dans `PRF_msg(SK.prf, opt_rand, M')`. Si le CSPRNG renvoie moins de `n` octets, la fonction se replie sur `PK.seed` (mode déterministe) — la signature reste valide ; la seule perte concerne la résistance aux attaques par injection de fautes. Des points d’entrée déterministe (`slh_dsa_sign_deterministic`) et liés à un contexte (`slh_dsa_sign_with_context` / `slh_dsa_verify_with_context`) sont également exportés.

### Quand choisir quelle variante {#when-to-choose-which-variant}

| Scénario | Recommandée |
|---|---|
| Budget minuscule de clé publique sur chaîne ; signature unique | `SlhDsaSha2_128s` |
| Signature rapide pour flux de journaux à haut débit | `SlhDsaSha2_128f` |
| Plancher PQ maximal de 256 bits ; signer une fois, vérifier souvent | `SlhDsaSha2_256s` |
| Pile cryptographique tout-SHAKE | `SlhDsaShake_*` correspondante |

---

## Considérations de sécurité {#security-considerations}

### Rejet implicite dans ML-KEM {#implicit-rejection-in-ml-kem}

La fonction `decapsulate` de ML-KEM ne retourne **jamais** une erreur nette « texte chiffré invalide » face à une entrée bien formée de la bonne longueur. Un attaquant qui soumet un texte chiffré quelconque reçoit un secret partagé déterministe — plus précisément, `Hash(sk, ct)` — qu’il ne peut pas prédire sans `sk`.

C’est la propriété clé de la transformation de Fujisaki-Okamoto : l’utilisation en aval du « mauvais » secret partagé entraîne des échecs d’authentification bien loin de la décapsulation, ne laissant rien apprendre à l’attaquant.

Votre protocole doit continuer à utiliser le secret partagé retourné et laisser l’authentification AEAD normale échouer. **Ne traitez jamais** comme cas particulier un texte chiffré qui « semble faux » en le rejetant prématurément — cela ferait fuiter de l’information.

### Stockage des clés {#key-storage}

- Les clés secrètes ML-KEM font 1,6–3,2 Kio — et non une simple valeur dense comme un scalaire ECDH de 32 octets. Stockez-les avec soin ; ne mélangez pas des fragments avec d’autres clés.
- Les clés secrètes ML-DSA font 2,5–4,9 Kio.
- Effacez la mémoire à la destruction ; privilégiez les magasins de clés matériels pour les clés de longue durée.

### Canaux auxiliaires {#side-channels}

- Les trois schémas sont implémentés en Verum pur avec une discipline à temps constant ; les opérations sur réseaux et sur arbres de hachage évitent tout branchement sur des bits secrets.
- La multiplication polynomiale (le chemin critique) utilise des transformées en théorie des nombres (NTT) qui sont nativement à temps constant.
- Zéro table indexée par des bits secrets.

### Hybride avec cryptographie classique — recommandé {#hybrid-with-classical-recommended}

Aucun schéma PQ n’a encore subi les décennies d’examen cryptanalytique qu’ont connues RSA / ECC. Le consensus de la communauté (NIST, IETF, Chrome, Cloudflare, …) est de déployer des **hybrides** dans un avenir prévisible. Même si une cassure de ML-KEM est découverte, la branche classique X25519 maintient la sécurité de la négociation.

Composez `X25519` + `ml_kem` + `hkdf_sha256` chaque fois qu’un protocole exige un échange de clés hybride (`core.net.tls` négocie actuellement les groupes classiques `X25519` et `Secp256r1`).

### Rejeu de signature {#signature-replay}

ML-DSA fournit la *non-répudiation* quant à l’auteur d’une signature, mais PAS la prévention du rejeu. Incluez toujours un identifiant unique (nonce, horodatage, numéro de séquence) dans le message signé si le rejeu constitue un risque.

---

## Caractéristiques de performance {#performance-characteristics}

Les trois schémas s’exécutent via des implémentations NTT, SHA-2 et SHA-3/SHAKE
en Verum pur sans bibliothèques C externes. Les opérations ML-KEM prennent
moins d’une milliseconde en code natif (plusieurs fois plus lentes que
X25519 ECDH) ; la signature ML-DSA présente une latence variable en raison
de la boucle d’échantillonnage par rejet ; les variantes `f` de SLH-DSA
optimisent la latence de signature au prix de signatures plus volumineuses,
tandis que les variantes `s` minimisent la taille des signatures.

## Vecteurs de test {#test-vectors}

Les vecteurs de test à réponse connue publiés par le NIST ACVP couvrent
ML-KEM, ML-DSA et SLH-DSA :

- [NIST ACVP post-quantum cryptography](https://csrc.nist.gov/projects/cryptographic-algorithm-validation-program/post-quantum-cryptography)

Les répertoires de tests de conformité se trouvent sous
`core-tests/security/pq/ml_kem`, `core-tests/security/pq/ml_dsa` et
`core-tests/security/pq/sphincs_plus` (réussissent sous l’interpréteur ; la
parité AOT native est suivie séparément).

---

## Organisation des fichiers {#file-layout}

| Fichier | Rôle |
|---|---|
| `core/security/pq/ml_kem.vr`       | ML-KEM-512/768/1024 |
| `core/security/pq/ml_dsa.vr`       | ML-DSA-44/65/87 |
| `core/security/pq/sphincs_plus.vr` | SLH-DSA-{SHA2,SHAKE}-{128,192,256}{s,f} — 12 jeux de paramètres |
| `core/security/pq/mod.vr`          | Réexportations publiques |

## Modules associés {#related-modules}

- [`core.security.ecc.x25519`](/fr/docs/stdlib/security/ecc) — à associer à ML-KEM pour l’échange de clés hybride PQ.
- [`core.security.kdf.hkdf`](/fr/docs/stdlib/security/kdf) — combiner les secrets partagés hybrides via HKDF.
- [`core.net.tls`](/fr/docs/stdlib/net/tls/) — transport TLS 1.3 (négocie actuellement `X25519` et `Secp256r1`).

## Références {#references}

- [NIST FIPS 203 — ML-KEM](https://doi.org/10.6028/NIST.FIPS.203)
- [NIST FIPS 204 — ML-DSA](https://doi.org/10.6028/NIST.FIPS.204)
- [NIST FIPS 205 — SLH-DSA](https://doi.org/10.6028/NIST.FIPS.205)
- [IETF draft-ietf-tls-hybrid-design](https://datatracker.ietf.org/doc/draft-ietf-tls-hybrid-design/) — conception hybride TLS
- [Cloudflare : The state of PQ in TLS](https://blog.cloudflare.com/pq-2024)
- Bernstein, Lange, « Post-quantum cryptography » (2017), *Nature*
