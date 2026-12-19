---
id: "page:/fr/docs/category/stdlib-network"
slug: "/fr/docs/category/stdlib-network"
title: "Réseau"
description: "Index des pages de documentation Verum sous Réseau."
locale: "fr"
canonicalId: "page:/docs/category/stdlib-network"
canonicalSha256: "9b97c191596d51d9"
---

# Réseau {#network}

Parcourez tous les guides et pages de référence dans **Réseau** :

- [net](/fr/docs/stdlib/net) — TCP, UDP, HTTP, TLS et DNS via les interfaces réseau et d'exécution de plateforme Verum.
- [core.net.http2 — RFC 7540 HTTP/2 + RFC 7541 HPACK](/fr/docs/stdlib/http2) — Protocole filaire HTTP/2 en pur Verum (couche de trames, SETTINGS, automate de flux) et compression d'en-têtes HPACK (tables statiques/dynamiques, Huffman, formes littérales). Le substrat pour tout client, serveur ou proxy HTTP/2.
- [QUIC et HTTP/3 — redirection](/fr/docs/stdlib/quic-http3) — La pile QUIC v1 (RFC le sous-ensemble couvert/9002) + HTTP/3 (RFC 9114) + QPACK (RFC 9204) en pur Verum réside désormais dans des sections dédiées.
- [TLS 1.3](/fr/docs/stdlib/net/tls)
- [QUIC](/fr/docs/stdlib/net/quic)
- [HTTP/3](/fr/docs/stdlib/net/http3)
- [Weft (framework serveur)](/fr/docs/stdlib/net/weft/overview)
- [core.net.proxy — boîte à outils de proxy inverse L7](/fr/docs/stdlib/proxy) — Pools de connexions amont, vérifications d'état actives, répartiteurs de charge (round-robin, aléatoire, least-conn pondéré), disjoncteurs de style Hystrix, couches de réessai avec budgets et limiteurs de débit à seau à jetons / seau percé / fenêtre glissante. Les briques de base pour les passerelles d'API et les plans de données de maillage de services.
- [core.protobuf — codec au format filaire Protocol Buffers](/fr/docs/stdlib/protobuf) — Encodeur / décodeur bas niveau pour le format filaire canonique Protocol Buffers (google.protobuf de Google). Encodage tag / varint / fixe / délimité par longueur avec un lecteur Cursor en flux et des assistants de vue sans copie.
- [core.compress — codecs de compression](/fr/docs/stdlib/compress) — Compression Gzip, DEFLATE brut, zlib, LZ4, Brotli et Zstd, décodage borné et sélection de codec.
- [encoding](/fr/docs/stdlib/encoding) — Encodage et sérialisation de données (JSON, CBOR, MessagePack, Base64/le sous-ensemble couvert, hex, PEM, JCS, JSON Pointer, varint, DER)
- [signal](/fr/docs/stdlib/signal) — S'abonner aux signaux de processus sous Linux et macOS
- [mesh](/fr/docs/stdlib/mesh) — Intégration de maillage de services (Envoy xDS, API Kubernetes Gateway)
