---
id: "page:/pt-br/docs/category/stdlib-network"
slug: "/pt-br/docs/category/stdlib-network"
title: "Rede e Service Mesh"
description: "Índice das páginas de documentação do Verum em Rede e Service Mesh."
locale: "pt-br"
canonicalId: "page:/docs/category/stdlib-network"
canonicalSha256: "7c71a1af3b303a5f"
---

# Rede e Service Mesh {#network-service-mesh}

Explore todos os guias e páginas de referência em **Rede e Service Mesh**:

- [net](/pt-br/docs/stdlib/net) — TCP, UDP, HTTP, TLS e DNS por meio das interfaces de rede e runtime de plataforma do Verum.
- [core.net.http2 — RFC 7540 HTTP/2 + RFC 7541 HPACK](/pt-br/docs/stdlib/http2) — Protocolo de rede HTTP/2 em Verum puro (camada de frames, SETTINGS, FSM de streams) e compressão de cabeçalhos HPACK (tabelas estática/dinâmica, Huffman, formas literais). O substrato para qualquer cliente, servidor ou proxy HTTP/2.
- [TLS 1.3](/pt-br/docs/stdlib/net/tls)
- [QUIC](/pt-br/docs/stdlib/net/quic)
- [HTTP/3](/pt-br/docs/stdlib/net/http3)
- [Weft (framework de servidor)](/pt-br/docs/stdlib/net/weft/overview)
- [core.net.proxy — kit de ferramentas para proxy reverso L7](/pt-br/docs/stdlib/proxy) — Pools de conexões upstream, verificações de integridade ativas, balanceadores de carga (round-robin, aleatório, least-conn ponderado), disjuntores (circuit breakers) estilo Hystrix, camadas de retentativa com orçamentos e limitadores de taxa por token bucket / leaky bucket / janela deslizante. Os blocos de construção para gateways de API e planos de dados de service mesh.
- [mesh](/pt-br/docs/stdlib/mesh) — Integração com service mesh (Envoy xDS, Kubernetes Gateway API)
