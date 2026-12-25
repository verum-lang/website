---
id: "page:/it/docs/category/stdlib-network"
slug: "/it/docs/category/stdlib-network"
title: "Rete e service mesh"
description: "Indice delle pagine di documentazione di Verum in Rete e service mesh."
locale: "it"
canonicalId: "page:/docs/category/stdlib-network"
canonicalSha256: "7c71a1af3b303a5f"
---

# Rete e service mesh {#network-service-mesh}

Sfoglia tutte le guide e le pagine di riferimento in **Rete e service mesh**:

- [net](/it/docs/stdlib/net) — TCP, UDP, HTTP, TLS e DNS tramite le interfacce di rete e di runtime della piattaforma Verum.
- [core.net.http2 — RFC 7540 HTTP/2 + RFC 7541 HPACK](/it/docs/stdlib/http2) — Protocollo wire HTTP/2 in puro Verum (livello frame, SETTINGS, macchina a stati degli stream) e compressione degli header HPACK (tabelle statiche/dinamiche, Huffman, forme letterali). Il substrato per qualsiasi client, server o proxy HTTP/2.
- [TLS 1.3](/it/docs/stdlib/net/tls)
- [QUIC](/it/docs/stdlib/net/quic)
- [HTTP/3](/it/docs/stdlib/net/http3)
- [Weft (framework server)](/it/docs/stdlib/net/weft/overview)
- [core.net.proxy — toolkit reverse-proxy L7](/it/docs/stdlib/proxy) — Pool di connessioni upstream, controlli di integrità attivi, load balancer (round-robin, casuale, least-conn pesato), circuit breaker in stile Hystrix, livelli di retry con budget e limitatori di frequenza a token bucket / leaky bucket / finestra scorrevole. I componenti fondamentali per API gateway e data plane di service mesh.
- [mesh](/it/docs/stdlib/mesh) — Integrazione service mesh (Envoy xDS, Kubernetes Gateway API)
