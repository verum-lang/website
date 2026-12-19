---
sidebar_position: 6
title: Sécurité
description: Construire des programmes Verum sûrs — et les points de vigilance.
locale: "fr"
canonicalId: "guides/security"
canonicalSha256: "70dec21598ec16a2"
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
| Signatures ML-DSA, échange ML-KEM-768 | ❌ `verum.pq.*` n'a pas d'implémentation — déclenche une trappe aux deux niveaux |
| Échange de clés X25519 | La dérivation de clé publique et le calcul du secret partagé s'exécutent dans l'interpréteur. La compilation native de ces appels publics peut s'interrompre lors de l'abaissement des tableaux de taille fixe. |
| HKDF, HMAC, SHA-2 | ⚠️ correct sous l'interpréteur, défaillance en AOT (A147) |
| Chiffrement par blocs AES-128 / AES-256 | ✅ vérifié par rapport aux vecteurs FIPS-197 aux deux niveaux |
| ChaCha20, Poly1305, les AEAD | ⚠️ correct sous l'interpréteur, défaillance en AOT |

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
| Injection SQL/HTML/shell | Littéraux étiquetés (`sql#`, `html#`, `sh#`) à échappement automatique |
| Incohérence de désérialisation | `@derive(Deserialize)` typé avec raffinements |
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
  [`core.subtle.constant_time_eq`](/fr/docs/stdlib/subtle)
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

- Toutes les entrées externes analysées via un `Deserialize` typé avec des types de
  raffinement ou, pour des formes arbitraires, `Data` + validation explicite.
- Expressions rationnelles sous forme étiquetée (`rx#"..."`) — vérifiées à la compilation.
- SQL sous forme étiquetée (`sql#"..."`) — protégé contre les injections.
- Commandes shell via `Command.new(...).arg(...)` — jamais de concaténation
  de chaînes.
- Sortie HTML via `html#"""..."""` — échappement par défaut.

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
  tampon avant libération — voir
  [`security.util.zeroise`](/fr/docs/stdlib/subtle)
  (enveloppe stable prévue ; utilisez l'intrinsèque `verum.mem.zeroise`
  d'ici là).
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
  pour les nouveaux travaux ; Ed25519 (prévu en P1) à son arrivée ; ECDSA-P256
  (prévu en P1) pour l'interopérabilité existante.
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
  DER épinglées via `TrustStore.from_der(&[...])` et passez-le comme
  `opts.trust`.
- Vérification du nom d'hôte — activée par défaut
  (`opts.verify_hostname = true`) via la correspondance SAN RFC 6125 §6.4.
  Le repli sur le CN n'est **pas pris en charge** (obsolète).
- [QUIC](/fr/docs/stdlib/net/quic/) applique une limitation anti-amplification à
  3× les octets reçus (§21.1) avant la fin de la validation de chemin ; aucune
  configuration requise — la limite est appliquée dans `path.vr` et
  vérifiée par V7.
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
