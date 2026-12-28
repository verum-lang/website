---
sidebar_position: 6
title: Sécurité
description: Construire des programmes Verum sûrs — et les points de vigilance.
locale: "fr"
canonicalId: "guides/security"
canonicalSha256: "d41fbed87df95440"
slug: "/fr/docs/guides/security"
---

# Sécurité {#security}

Le système de types et le pipeline de vérification de Verum éliminent des classes entières
de vulnérabilités. Ce guide passe en revue les outils et les risques
résiduels.

:::caution{title="Ce que ce guide recommande, et ce que cette version exécute"}

Le tableau ci-dessous liste les niveaux d'exécution disponibles pour chaque primitive.

| Recommandé ici | État dans cette version |
|---|---|
| Signatures ML-DSA, échange ML-KEM-768 | Implémentations FIPS 203 / 204 / 205 en Verum pur dans `core.security.pq` (vérifiez le niveau d'exécution cible par algorithme). |
| Échange de clés X25519 | La dérivation de clé publique et le calcul du secret partagé s'exécutent dans l'interpréteur. La compilation native de ces appels publics peut s'interrompre lors de l'abaissement des tableaux de taille fixe. |
| HKDF, HMAC, SHA-2 | Verum pur ; vérifié sous l'interpréteur ; l'exécution native en AOT comporte des limitations d'abaissement des tableaux de taille fixe. |
| Chiffrement par blocs AES-128 / AES-256 | Vérifié par rapport aux vecteurs FIPS-197 au Niveau 0 et en AOT de Niveau 1. |
| ChaCha20, Poly1305, les AEAD | Verum pur ; vérifié sous l'interpréteur ; l'exécution native en AOT comporte des limitations d'abaissement des tableaux de taille fixe. |

Ainsi, les recommandations relatives aux AEAD restent valables sur le plan de la conception et, aujourd'hui,
ne s'exécutent que sous `verum run`. Consultez [`security/overview`](/fr/docs/stdlib/security/overview)
avant de planifier autour de l'une quelconque de ces lignes : cette page contient la mesure
par primitive et est mise à jour à mesure que les défauts sont résolus.

:::

## Ce que Verum empêche par construction {#what-verum-prevents-by-construction}

| Classe | Mécanisme |
|---|---|
| Utilisation après libération (use-after-free) | Vérifications générationnelles [CBGR](/fr/docs/language/cbgr) |
| Double libération | CBGR suit la génération courante |
| Déréférencement nul | Pas de `null` ; `Maybe<T>` impose le traitement |
| Débordement de tampon | Indexation vérifiée aux bornes ; types de raffinement prouvant l'inclusion dans l'intervalle |
| Débordement d'entier | API explicites `checked_*` / `saturating_*` / `wrapping_*` |
| Lecture de mémoire non initialisée | `MaybeUninit<T>` + vérification d'échappement |
| Confusion de types | Types nominaux ; conversions explicites |
| Compétitions de données (data races) | `Send` / `Sync` imposent la sûreté des threads à la compilation |
| Injection de commande shell | `sh#"..."` échappe automatiquement les arguments interpolés ; `Command.new(...).arg(...)` évite l'analyse shell |
| Injection SQL / HTML | API de requêtes paramétrées (`core.database`) et encodeurs HTML explicites (seuls `json#` et `sh#` effectuent des vérifications à l'analyse syntaxique sur le pipeline CLI par défaut) |
| Incohérence de désérialisation | Implémentations explicites de `Deserialize` combinées à des types de raffinement |
| Entrée utilisateur non validée | Les types de raffinement imposent la validation aux frontières |

## Ce qui exige encore de la discipline {#what-still-requires-discipline}

- **Correction cryptographique** — utilisez les primitives cryptographiques validées de la bibliothèque standard
  sous [`core.security`](/fr/docs/stdlib/security/overview) :
  [`aead`](/fr/docs/stdlib/security/aead) pour le chiffrement authentifié,
  [`ecc`](/fr/docs/stdlib/security/ecc) pour X25519, [`pq`](/fr/docs/stdlib/security/pq)
  pour ML-KEM / ML-DSA, [`kdf`](/fr/docs/stdlib/security/kdf) pour HKDF.
  N'inventez pas vos propres primitives — choisir le mauvais mode ou
  tronquer les étiquettes affaiblit catastrophiquement la sécurité.
- **Code à temps constant** — le compilateur ne garantit pas par défaut
  la résistance aux canaux auxiliaires. Les primitives cryptographiques de la bibliothèque standard sont
  à temps constant par construction, et
  [`core.subtle.constant_time.constant_time_eq`](/fr/docs/stdlib/subtle)
  est obligatoire pour toute comparaison d'octets secrets. Ne faites jamais de branchement sur
  des octets secrets dans votre propre code.
- **Confiance dans la chaîne d'approvisionnement** — voir le [modèle de confiance](/fr/docs/tooling/cog-packages#trust-model)
  pour les signatures de cogs et les avis de sécurité.
- **Épuisement des ressources** — déni de service via la mémoire, les descripteurs de fichiers ouverts, les files de tâches.
  Utilisez des canaux bornés, des sémaphores et des limites de `nursery`.
- **Bogues de logique métier** — la vérification prouve *ce que vous avez écrit* ; si
  la spécification est erronée, la preuve n'aide pas. Associez le code vérifié à
  de bons tests.

## Liste de contrôle pratique {#practical-checklist}

### Entrées {#inputs}

- Toutes les entrées externes analysées via des implémentations explicites de `Deserialize`
  avec des types de raffinement ou, pour des formes JSON arbitraires, `Data` + validation explicite.
- Validez explicitement les expressions rationnelles via `core.text.regex` (le pipeline CLI
  par défaut n'exécute pas automatiquement la validation `rx#`).
- Utilisez des requêtes paramétrées via `core.database` plutôt que d'interpoler du texte
  non fiable dans des chaînes SQL.
- Exécutez les commandes shell via `Command.new(...).arg(...)` ou des littéraux étiquetés
  `sh#"..."` (qui échappent automatiquement les valeurs interpolées) — jamais de concaténation
  de chaînes.
- Échappez explicitement le texte non fiable avant le rendu HTML.

### Exemple de vérifications à temps constant et d'effacement de secrets {#constant-time-and-zeroize-example}

```verum
mount core.subtle.constant_time.constant_time_eq;
mount core.subtle.zeroize.secure_zero;

fn verify_mac(expected: &[Byte], candidate: &[Byte]) -> Bool {
    constant_time_eq(expected, candidate)
}

fn main() {
    let mut key_material: [Byte; 4] = [0xAA_u8, 0xBB_u8, 0xCC_u8, 0xDD_u8];
    let probe: [Byte; 4] = [0xAA_u8, 0xBB_u8, 0xCC_u8, 0xDD_u8];
    assert(verify_mac(&key_material[..], &probe[..]));
    secure_zero(&mut key_material[..]);
    assert_eq(key_material[0], 0_u8);
}
```

### Authentification / autorisation {#authentication-authorisation}

- Les opérations sensibles exigent `using [Auth]` — pas d'authentification globale.
- Utilisez des types à capacités restreintes : `Database with [Read]` pour les vues
  qui ne doivent pas écrire.
- [`security.labels`](/fr/docs/stdlib/security/labels) fournit des étiquettes de
  classification à l'exécution et des comparaisons explicites. Appliquez le résultat d'une
  comparaison d'étiquettes dans votre politique applicative ; encapsuler une valeur dans
  `Labeled<T>` ne restreint pas automatiquement où elle peut circuler.

- Identité de charge de travail (K8s / multi-cluster / multi-cloud) —
  [`security.spiffe`](/fr/docs/stdlib/security/spiffe) vous fournit un
  mTLS basé sur SPIFFE-ID avec rotation automatique.

### Secrets {#secrets}

- Gardez les secrets hors des journaux et des réponses publiques. Les étiquettes `Labeled<T>`
  à l'exécution ne font pas refuser au journaliseur d'enregistrer des données sensibles.
- Pour les types contenant du matériel cryptographique, implémentez `Drop` pour remettre à zéro le
  tampon avant libération à l'aide de [`core.subtle.zeroize`](/fr/docs/stdlib/subtle)
  (`secure_zero` pour les tranches d'octets, `secure_zero_text` pour `Text`).
- Récupérez les secrets depuis un coffre dédié, pas depuis les variables d'environnement : HashiCorp
  Vault, AWS Secrets Manager ou GCP Secret Manager via
  [`security.secrets`](/fr/docs/stdlib/security/secrets).
- Préférez les variables d'environnement au texte en clair sur disque ; et les secrets de conteneur
  aux variables d'environnement lorsqu'aucun coffre n'est disponible.

### Cryptographie {#crypto}

- **Chiffrement authentifié** — utilisez la couche AEAD :
  [AES-128/256-GCM ou ChaCha20-Poly1305](/fr/docs/stdlib/security/aead).
  Jamais d'AES brut ni de ChaCha20 brut — ils sont dépourvus d'authentification.
- **Signatures** — [ML-DSA (post-quantique)](/fr/docs/stdlib/security/pq)
  pour la signature post-quantique ; [Ed25519 et ECDSA-P256](/fr/docs/stdlib/security/ecc)
  en Verum pur pour l'interopérabilité classique et existante.
- **Échange de clés** — [X25519](/fr/docs/stdlib/security/ecc) couplé
  à [ML-KEM-768](/fr/docs/stdlib/security/pq) en mode hybride post-quantique est la
  valeur par défaut pour TLS 1.3 / QUIC.
- **KDF** — [HKDF-SHA-256 / -SHA-384 / -SHA-512](/fr/docs/stdlib/security/kdf)
  pour la dérivation de clés à partir d'un IKM à forte entropie. L'[interface Argon2id](/fr/docs/stdlib/security/auth-primitives#argon2id-support)
  valide les profils, mais la fonction de dérivation retourne
  `PasswordHashError.UnsupportedBackend`.
- **MAC** — [HMAC-SHA-256](/fr/docs/stdlib/mac) est la bonne
  valeur par défaut pour la signature de cookies / MAC de jetons. Vérifiez toujours les étiquettes avec
  `constant_time_eq`, jamais avec `==`.
- **Ne** faites jamais de conversion `unsafe` entre `[Byte; N]` et d'autres types
  sans remise à zéro préalable.

### Réseau {#network}

- **TLS 1.3 uniquement.** La pile TLS purement Verum dans
  [`core.net.tls13`](/fr/docs/stdlib/net/tls/) est conçue uniquement pour 1.3 ;
  il n'existe pas de drapeau `tls12_fallback`. Les clients détectent les sentinelles de repli
  RFC 8446 §4.1.3 (`"DOWNGRD\x01"` / `"DOWNGRD\x00"`) dans
  `ServerHello.random` et interrompent avec `ProtocolVersion`.
- Chargez explicitement le magasin de confiance système :
  `ClientOptions.with_system_trust()` (H3) ou
  `QuicClientOptions.with_system_trust()` — tous deux enveloppent
  `TrustStore.system()` avec un repli déterministe vers un magasin vide
  sur les backends macOS / Windows qui échouent.
- Épinglage de certificats : construisez un `TrustStore` à partir de vos chaînes
  DER épinglées via `TrustStore.from_der(&[...])` et configurez-le sur votre
  `ClientConfig` de poignée de main TLS 1.3 (notez que `ClientOptions` et
  `QuicClientOptions` gardent aujourd'hui leurs champs `trust` et `verify_hostname`
  privés et exposent `with_system_trust()` comme constructeur public du magasin
  de confiance).
- Vérification du nom d'hôte — activée par défaut dans `ClientOptions` /
  `QuicClientOptions` (`verify_hostname: true`) via la correspondance SAN
  RFC 6125 §6.4. Le repli sur le CN n'est **pas pris en charge** (obsolète).
- [QUIC](/fr/docs/stdlib/net/quic/) applique une limitation anti-amplification à
  3× les octets reçus (§21.1) avant la fin de la validation de chemin ; aucune
  configuration requise — la limite est appliquée directement dans `path.vr`.
- Limitez le débit entrant : `Semaphore` pour les connexions simultanées, seau
  à fuites (leaky bucket) pour le débit par IP.

### Concurrence {#concurrency}

- Utilisez `nursery` avec `on_error: cancel_all` pour borner les arbres de tâches.
- Canaux bornés (`bounded(N)`) pour limiter la profondeur des files.
- Évitez l'état mutable partagé ; préférez le passage de messages.
- `@verify(static)` détecte les violations `Send` / `Sync` à la compilation.

### FFI {#ffi}

- Chaque bloc `extern "C"` s'accompagne d'un contrat de frontière
  (`requires`, `ensures`, `memory_effects`, `thread_safe`,
  `errors_via`, `@ownership`).
- Pointeurs d'entrée : validez la non-nullité et vérifiez les bornes de longueur.
- Pointeurs de sortie : remettez à zéro avant de retourner en cas d'erreur.
- Chaînes traversant la frontière : `Text.from_utf8` — retourne
  `Result<Text, Utf8Error>`, de sorte qu'une entrée invalide soit une valeur que vous traitez.

### Vérification {#verification}

- Code critique pour la sûreté : `@verify(thorough)`.
- Lemmes critiques pour la sécurité : `@verify(certified)` avec un terme de preuve.
- `@verify(certified)` en CI pour tout module touchant à la cryptographie,
  à l'authentification ou à la mémoire brute.

## Audit {#auditing}

```bash
verum audit                      # analyser les dépendances selon la base d'avis de sécurité
verum analyze --context          # surface des contextes de capacités par fonction
verum analyze --escape           # répartition des niveaux de référence
verum analyze --refinement       # couverture des raffinements et de la vérification
verum analyze --all              # tout en une seule passe
verum smt-stats                  # statistiques de routage des solveurs de la dernière compilation
```

## Signaler des vulnérabilités {#reporting-vulnerabilities}

Problèmes de sécurité dans Verum lui-même : envoyez un courriel à `security@verum-lang.org`
avec une preuve de concept (PoC). L'équipe suit une politique de divulgation coordonnée sous 90 jours.

## Voir aussi {#see-also}

- **[bibliothèque standard de sécurité](/fr/docs/stdlib/security)** — étiquettes, régions.
- **[Outillage → paquets cog → confiance](/fr/docs/tooling/cog-packages#trust-model)** — confiance dans la chaîne d'approvisionnement.
- **[Vérification → stratégie thorough](/fr/docs/verification/smt-routing#verify-thorough-verify-reliable-portfolio)** — validation croisée des solveurs.
- **[FFI](/fr/docs/language/ffi)** — contrats de frontière.
