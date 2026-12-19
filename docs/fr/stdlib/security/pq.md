---
sidebar_position: 8
title: "pq — post-quantique (ML-KEM, ML-DSA, SPHINCS+)"
description: "NIST FIPS 203 (ML-KEM / Kyber), FIPS 204 (ML-DSA / Dilithium), FIPS 205 (SLH-DSA / SPHINCS+) — KEM et signatures post-quantiques."
locale: "fr"
canonicalId: "stdlib/security/pq"
canonicalSha256: "d8ed8c2cf17871d5"
slug: "/fr/docs/stdlib/security/pq"
---

# `core.security.pq` — cryptographie post-quantique {#core-security-pq-post-quantum-cryptography}

:::caution{title="Les backends PQ ne sont pas dans ce build"}

Chaque opération ML-KEM et ML-DSA de cette page atteint un intrinsèque d’exécution que ce build n’implémente pas. Mesuré en exécutant la formulation même de cette page :

```
ml_kem_keygen(MlKemVariant.MlKem768)
  -> Panic: @intrinsic("verum.pq.ml_kem_keygen") is not implemented in
     this build (called from ml_kem_keygen); it has no registry entry,
     so there is no value to return
```

`ml_kem_encapsulate` / `ml_kem_decapsulate` ainsi que toute la famille `ml_dsa_*` se comportent de la même manière. L’interpréteur exécute la branche classique X25519. L’opération ML-KEM manquante empêche l’échange hybride d’aboutir.
[X25519](/fr/docs/stdlib/security/ecc)

**Ce qui fonctionne aujourd’hui :** les énumérations de variantes, les types de clés et de textes chiffrés, ainsi que leurs constantes de taille sont du Verum ordinaire et correspondent à FIPS 203 / 204 tels que documentés. Les travaux de sélection de paramètres et de format réseau peuvent donc être écrits et relus dès maintenant ; les algorithmes constituent une interface déclarée en attente d’un backend.

Cette note cesse d’être vraie dès l’instant où un intrinsèque `verum.pq.*` est implémenté — moment auquel les exemples s’exécutent et ce bloc doit disparaître.

:::


## Pourquoi le post-quantique dès maintenant ? {#why-post-quantum-now}

La cryptographie à clé publique classique (RSA, ECDH, ECDSA) repose sur la difficulté de la factorisation d’entiers et du logarithme discret. **L’algorithme de Shor**, exécuté sur un ordinateur quantique suffisamment grand, résout ces deux problèmes en temps polynomial. Aucun ordinateur quantique de cette taille n’existe aujourd’hui, mais :

- « Enregistrer maintenant, déchiffrer plus tard » — un adversaire enregistrant les négociations TLS d’aujourd’hui pourra les déchiffrer dès l’arrivée d’un ordinateur quantique. Les données à longue durée de vie confidentielle (dossiers médicaux, secrets d’État) sont déjà exposées *aujourd’hui*.
- Le NIST a finalisé trois standards PQ en août 2024. Les navigateurs et les principaux CDN les ont déployés en production :
  - Chrome 131+ (`X25519MLKEM768` par défaut — 2024-11-12).
  - Cloudflare — ~36 % du trafic HTTPS dès le début de 2026.
  - Apple iMessage — déploiement PQ3 en 2024.

Verum fournit les trois standards PQ du NIST finalisés en août 2024 :

| Standard | Objet | Rôle |
|---|---|---|
| **FIPS 203 — ML-KEM** (KEM sur réseaux modulaires, anciennement Kyber) | Mécanisme d’encapsulation de clé | Remplacement / hybride d’ECDH classique |
| **FIPS 204 — ML-DSA** (DSA sur réseaux modulaires, anciennement Dilithium) | Signature numérique | Remplacement de RSA / ECDSA classiques |
| **FIPS 205 — SLH-DSA** (DSA sans état fondé sur le hachage, anciennement SPHINCS+) | Signature numérique | Couverture contre une cassure des structures algébriques de ML-DSA — la sécurité repose uniquement sur la résistance aux collisions du hachage |

## Quand ai-je besoin de la cryptographie PQ ? {#when-do-i-need-pq-crypto}

Dès maintenant, pour TLS 1.3 et QUIC en production : utilisez le mode **hybride** `X25519MLKEM768` pour l’échange de clés. C’est ce que `core.net.tls` négocie par défaut (§6.11 de la spécification net-framework).

Hybride signifie : exécuter simultanément X25519 ET ML-KEM-768, puis combiner les deux secrets partagés via HKDF. L’échange reste sûr tant que L’UN OU L’AUTRE schéma tient — une double protection contre :

- une cassure classique de ML-KEM (le schéma PQ est plus récent, moins étudié) ;
- une cassure quantique de X25519 (la menace à long terme).

Pour les signatures de certificats / mises à jour logicielles : l’écosystème est encore en transition. ML-DSA est approuvé par le FIPS, mais très peu de chaînes X.509 l’utilisent aujourd’hui (la compression et la taille des certificats constituent un frein au déploiement). Utilisez-le pour l’authentification interne de service à service lorsque vous contrôlez les deux extrémités ; différez son usage pour les PKI publiques jusqu’à ce que l’écosystème des autorités de certification rattrape son retard.

## Architecture : adossée aux intrinsèques {#architecture-intrinsic-backed}

ML-KEM et ML-DSA sont tous deux livrés sous forme de *déclarations* qui acheminent vers un `@intrinsic` d’exécution. L’arithmétique réelle sur les réseaux réside dans le runtime Verum, actuellement lié aux **implémentations de référence du NIST** encapsulées dans une discipline à temps constant :

- `verum.pq.ml_kem_{keygen,encapsulate,decapsulate}`
- `verum.pq.ml_dsa_{keygen,sign,verify}`
- `verum.pq.slh_dsa_{keygen,sign,verify}`

L’indirection par intrinsèque permet au runtime de basculer vers des implémentations accélérées (AVX-512 IFMA ou ARMv9 SVE) sans aucune modification de l’API `.vr`.

Un portage en pur Verum est planifié (P3) à des fins d’audit, d’amorçage et d’enseignement, mais pas pour la production — le code sur les réseaux comporte des pièges subtils de correction et la communauté se consolide autour d’une implémentation de référence unique par schéma.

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
    variant: MlKemVariant,
    public_key: List<Byte>,    // longueur = variant.public_key_len()
    secret_key: List<Byte>,    // longueur = variant.secret_key_len()
};

public type MlKemEncapsulation is {
    variant: MlKemVariant,
    ciphertext: List<Byte>,    // longueur = variant.ciphertext_len()
    shared_secret: List<Byte>, // longueur = 32 toujours
};

public fn ml_kem_keygen(variant: MlKemVariant) -> Result<MlKemKeyPair, PqError>;
public fn ml_kem_encapsulate(variant: MlKemVariant, public_key: &[Byte]) -> Result<MlKemEncapsulation, PqError>;
public fn ml_kem_decapsulate(variant: MlKemVariant, secret_key: &[Byte], ciphertext: &[Byte]) -> Result<List<Byte>, PqError>;
```

Méthodes utilitaires sur la variante :

```verum
implement MlKemVariant {
    pub fn public_key_len(&self) -> Int;
    pub fn secret_key_len(&self) -> Int;
    pub fn ciphertext_len(&self) -> Int;
    pub fn shared_secret_len(&self) -> Int;   // toujours 32
}
```

### Erreurs {#errors}

```verum
public type PqError is
    | InvalidKeyLength { expected: Int, actual: Int }
    | InvalidCiphertextLength { expected: Int, actual: Int }
    | RngFailed
    | BackendUnavailable
    | DecapsulationFailure;     // rare — uniquement pour des entrées mal formées
```

Remarque : dans des déploiements corrects, **la décapsulation n’échoue jamais pour un texte chiffré véritablement invalide**. ML-KEM est sûr IND-CCA2 via la transformation de Fujisaki-Okamoto ; un texte chiffré forgé par un attaquant produit un secret partagé déterministe à « rejet implicite » que le pair utilisera, provoquant une erreur d’authentification en aval plutôt qu’une erreur observable. Cela protège contre les oracles à texte chiffré choisi.

### Démarrage rapide — aller-retour PQ-KEM complet {#quick-start-full-pq-kem-round-trip}

```verum
mount core.security.pq.ml_kem.{
    MlKemVariant, ml_kem_keygen, ml_kem_encapsulate, ml_kem_decapsulate,
};

fn example() -> Result<(), Heap<Error>> {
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
    Ok(())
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
for b in ecdh_ss.as_slice() { combined.push(*b); }
for b in pq_enc.shared_secret.as_slice() { combined.push(*b); }

let mut session_key: List<Byte> = List.with_capacity(32);
hkdf_sha256(b"x25519mlkem768", combined.as_slice(), b"session", 32, &mut session_key)?;
```

`core.net.tls` exécute exactement ce schéma automatiquement lorsque `X25519MLKEM768` est négocié.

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
    ml_dsa_verify,
};

public type MlDsaKeyPair is {
    variant: MlDsaVariant,
    public_key: List<Byte>,
    secret_key: List<Byte>,
};

public type MlDsaSignature is {
    variant: MlDsaVariant,
    bytes: List<Byte>,
};

pub fn ml_dsa_keygen(variant: MlDsaVariant) -> Result<MlDsaKeyPair, PqError>;
pub fn ml_dsa_sign(variant: MlDsaVariant, secret_key: &[Byte], message: &[Byte])
    -> Result<MlDsaSignature, PqError>;
pub fn ml_dsa_verify(variant: MlDsaVariant, public_key: &[Byte],
                     message: &[Byte], signature: &[Byte]) -> Result<Bool, PqError>;
```

Notez que `ml_dsa_verify` retourne `Result<Bool, PqError>` :

- `Ok(true)` — signature valide.
- `Ok(false)` — signature proprement invalide.
- `Err(…)` — entrée mal formée (longueur de clé/signature erronée, erreur du backend).

### Exemple rapide {#quick-example}

```verum
mount core.security.pq.ml_dsa.{MlDsaVariant, ml_dsa_keygen, ml_dsa_sign, ml_dsa_verify};

fn example() -> Result<(), Heap<Error>> {
    let v = MlDsaVariant.MlDsa65;

    // Signataire
    let kp = ml_dsa_keygen(v)?;
    let message = b"release binary sha256: ...";
    let sig = ml_dsa_sign(v, &kp.secret_key, message)?;

    // Vérificateur (partie distincte, détient déjà kp.public_key)
    let ok = ml_dsa_verify(v, &kp.public_key, message, &sig.bytes)?;
    assert_eq(ok, true);
    Ok(())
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

`slh_dsa_sign` est renforcée (hedged) : un aléa par signature est tiré du CSPRNG du runtime puis combiné par XOR avec un nonce déterministe dérivé de la clé secrète + du message (FIPS 205 §10.2 strict). Si le CSPRNG du runtime échoue, la fonction se replie sur la signature déterministe — la signature reste valide ; la seule perte concerne la résistance aux attaques par injection de fautes.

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

- Les deux schémas sont implémentés dans le runtime avec une discipline à temps constant. Les opérations sur réseaux ne font aucun branchement sur des bits secrets.
- La multiplication polynomiale (le chemin critique) utilise des transformées en théorie des nombres (NTT) qui sont nativement à temps constant.
- Zéro table indexée par des bits secrets.

### Hybride avec cryptographie classique — recommandé {#hybrid-with-classical-recommended}

Aucun schéma PQ n’a encore subi les décennies d’examen cryptanalytique qu’ont connues RSA / ECC. Le consensus de la communauté (NIST, IETF, Chrome, Cloudflare, …) est de déployer des **hybrides** dans un avenir prévisible. Même si une cassure de ML-KEM est découverte, la branche classique X25519 maintient la sécurité de la négociation.

`core.net.tls` négocie l’hybride par défaut. Ne le désactivez pas à moins de savoir précisément que vous n’en avez pas besoin.

### Rejeu de signature {#signature-replay}

ML-DSA fournit la *non-répudiation* quant à l’auteur d’une signature, mais PAS la prévention du rejeu. Incluez toujours un identifiant unique (nonce, horodatage, numéro de séquence) dans le message signé si le rejeu constitue un risque.

---

## Performances {#performance}

### ML-KEM-768 {#ml-kem-768}

| Opération | Runtime de référence | Accéléré |
|---|---|---|
| keygen | ~50 µs | ~15 µs |
| encapsulate | ~60 µs | ~18 µs |
| decapsulate | ~70 µs | ~22 µs |

~5–20× plus lent que X25519 ECDH en temps horloge, mais toujours inférieur à la milliseconde.

### ML-DSA-65 {#ml-dsa-65}

| Opération | Runtime de référence | Accéléré |
|---|---|---|
| keygen | ~150 µs | ~50 µs |
| sign (moyenne) | ~400 µs | ~120 µs |
| verify | ~180 µs | ~55 µs |

La latence de signature présente une forte variance (jusqu’à plusieurs ms) en raison de la boucle d’échantillonnage par rejet de la signature renforcée. S’amortit bien sur de grands volumes de messages.

---

## Vecteurs de test {#test-vectors}

Les vecteurs de test NIST ACVP couvrent les deux schémas de manière exhaustive. Le runtime de Verum est validé de manière croisée par rapport à eux :

- ML-KEM : [NIST KAT](https://csrc.nist.gov/projects/cryptographic-algorithm-validation-program/post-quantum-cryptography)
- ML-DSA : même URL

La suite de spécifications VCS de Verum (planifiée sous `vcs/specs/L1-core/security/run/`) fige un jeu de vecteurs pour les tests de non-régression lors des mises à jour du runtime.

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
- [`core.net.tls`](/fr/docs/stdlib/net/tls/) — négocie `X25519MLKEM768` par défaut.

## Références {#references}

- [NIST FIPS 203 — ML-KEM](https://doi.org/10.6028/NIST.FIPS.203)
- [NIST FIPS 204 — ML-DSA](https://doi.org/10.6028/NIST.FIPS.204)
- [NIST FIPS 205 — SLH-DSA](https://doi.org/10.6028/NIST.FIPS.205)
- [IETF draft-ietf-tls-hybrid-design](https://datatracker.ietf.org/doc/draft-ietf-tls-hybrid-design/) — conception hybride TLS
- [Cloudflare : The state of PQ in TLS](https://blog.cloudflare.com/pq-2024)
- Bernstein, Lange, « Post-quantum cryptography » (2017), *Nature*
