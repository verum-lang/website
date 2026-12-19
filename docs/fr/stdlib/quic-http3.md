---
title: QUIC et HTTP/3 — redirection
description: "La pile pur Verum QUIC v1 (RFC sous-ensemble couvert/9002) + HTTP/3 (RFC 9114) + QPACK (RFC 9204) réside désormais dans des sections dédiées."
status: undocumented
locale: "fr"
canonicalId: "stdlib/quic-http3"
canonicalSha256: "41b5f9c422ef990a"
slug: "/fr/docs/stdlib/quic-http3"
---

# QUIC et HTTP/3 {#quic-and-http-3}

La documentation QUIC + HTTP/3 a été déplacée vers des sections de pile dédiées
qui reflètent l’organisation réelle de l’implémentation :

- **[`core.net.quic`](/fr/docs/stdlib/net/quic/)** — transport QUIC v1 (RFC
  9000 / 9001 / 9002) avec des pages détaillées pour les
  [trames](/fr/docs/stdlib/net/quic/frames),
  [paquets](/fr/docs/stdlib/net/quic/packets),
  [cryptographie](/fr/docs/stdlib/net/quic/crypto),
  [paramètres de transport](/fr/docs/stdlib/net/quic/transport-params) et
  [récupération](/fr/docs/stdlib/net/quic/recovery).
- **[`core.net.tls13`](/fr/docs/stdlib/net/tls/)** — négociation TLS 1.3 que
  transportent les paquets QUIC Initial + Handshake dans des trames CRYPTO ; pages
  pour la [machine à états de négociation](/fr/docs/stdlib/net/tls/handshake),
  le [catalogue d’extensions](/fr/docs/stdlib/net/tls/extensions),
  le [schéma de dérivation de clés](/fr/docs/stdlib/net/tls/keyschedule) et
  la [couche d’enregistrements](/fr/docs/stdlib/net/tls/record-layer).
- **[`core.net.h3`](/fr/docs/stdlib/net/http3/)** — HTTP/3 + QPACK au-dessus
  de QUIC, avec des pages pour les [trames](/fr/docs/stdlib/net/http3/frames),
  [QPACK](/fr/docs/stdlib/net/http3/qpack),
  la [priorité](/fr/docs/stdlib/net/http3/priority) et
  le [server push](/fr/docs/stdlib/net/http3/server-push).

## Pourquoi cette séparation {#why-the-split}

L’ancienne mise en page sur une seule page documentait une version adossée à des intrinsèques
qui déléguait à quiche / msquic / lsquic. L’implémentation actuelle
est en **pur Verum** de bout en bout : codec de trames, chiffrement de paquets (AEAD +
protection d’en-tête), détection de pertes + contrôle de congestion (NewReno /
CUBIC / BBR), encodeur / décodeur QPACK et la négociation TLS 1.3 qui
pilote le schéma de dérivation de clés. Chaque couche dispose de sa propre suite de vecteurs de test (KAT) exacte à l’octet près,
répliquée dans `vcs/specs/L2-standard/net/`.

La façade de haut niveau reste `core.net.quic.api.{QuicClient,
QuicServer}` ; la sémantique n’a pas changé.

## Où se trouve la façade de haut niveau {#where-the-high-level-facade-lives}

Consultez les recettes du livre de cuisine
[`quic-client`](/fr/docs/cookbook/quic-client),
[`quic-server`](/fr/docs/cookbook/quic-server),
[`h3-client`](/fr/docs/cookbook/h3-client) et
[`h3-server`](/fr/docs/cookbook/h3-server) pour des exemples exécutables de client et
de serveur qui utilisent directement `core.net.quic.api` + `core.net.h3.client` +
`core.net.h3.server`.

## Statut {#status}

| Couche | Tests L2 | Réussite | V-théorèmes |
|--------|---------:|----------|-------------|
| `core.net.tls13` | 76 | 100 % | V1, V2, V8 |
| `core.net.quic` | 128 | 100 % | V3, V4, V5, V6, V7, V9 |
| `core.net.h3` | 24 | 100 % | — |
| `core.security.x509` | 31 | 100 % | V10 |
| KAT RFC 8448 + 9001 | 6 | 100 % | — |

Toutes les dix obligations de vérification basées sur les types de raffinement (V1–V10) sont
déchargées par la couche SMT en tant que théorèmes `verify-pass`. La compilation passe au vert via
`cd vcs && make test-l2` sur la suite complète.
