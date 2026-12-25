---
id: "page:/pl/docs/category/stdlib-network"
slug: "/pl/docs/category/stdlib-network"
title: "Sieć i service mesh"
description: "Indeks stron dokumentacji Verum w kategorii Sieć i service mesh."
locale: "pl"
canonicalId: "page:/docs/category/stdlib-network"
canonicalSha256: "7c71a1af3b303a5f"
---

# Sieć i service mesh {#network-service-mesh}

Przejrzyj wszystkie przewodniki i strony referencyjne w kategorii **Sieć i service mesh**:

- [net](/pl/docs/stdlib/net) — TCP, UDP, HTTP, TLS i DNS poprzez interfejsy sieciowe Verum i środowisko uruchomieniowe platformy.
- [core.net.http2 — RFC 7540 HTTP/2 + RFC 7541 HPACK](/pl/docs/stdlib/http2) — Protokół binarny HTTP/2 w czystym Verum (warstwa ramek, SETTINGS, automat skończony strumienia) oraz kompresja nagłówków HPACK (tabele statyczne/dynamiczne, kodowanie Huffmana, formy literalne). Podstawa dla każdego klienta, serwera lub proxy HTTP/2.
- [TLS 1.3](/pl/docs/stdlib/net/tls)
- [QUIC](/pl/docs/stdlib/net/quic)
- [HTTP/3](/pl/docs/stdlib/net/http3)
- [Weft (szkielet serwerowy)](/pl/docs/stdlib/net/weft/overview)
- [core.net.proxy — zestaw narzędzi odwrotnego proxy L7](/pl/docs/stdlib/proxy) — Pule połączeń nadrzędnych (upstream), aktywne kontrole kondycji, równoważniki obciążenia (round-robin, losowy, ważony least-conn), wyłączniki obwodu (circuit breakers) w stylu Hystrixa, warstwy ponowień z budżetami oraz ograniczniki szybkości (token bucket, leaky bucket, okno przesuwne). Elementy konstrukcyjne dla bram API i płaszczyzn danych service mesh.
- [mesh](/pl/docs/stdlib/mesh) — Integracja z service mesh (Envoy xDS, Kubernetes Gateway API)
