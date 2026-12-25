---
id: "page:/vi/docs/category/stdlib-network"
slug: "/vi/docs/category/stdlib-network"
title: "Mạng & Lưới dịch vụ"
description: "Mục lục các trang tài liệu Verum thuộc mục Mạng & Lưới dịch vụ."
locale: "vi"
canonicalId: "page:/docs/category/stdlib-network"
canonicalSha256: "7c71a1af3b303a5f"
---

# Mạng & Lưới dịch vụ {#network-service-mesh}

Duyệt tất cả hướng dẫn và trang tham chiếu trong **Mạng & Lưới dịch vụ**:

- [net](/vi/docs/stdlib/net) — TCP, UDP, HTTP, TLS và DNS thông qua các giao diện mạng và runtime nền tảng của Verum.
- [core.net.http2 — RFC 7540 HTTP/2 + RFC 7541 HPACK](/vi/docs/stdlib/http2) — Giao thức truyền dẫn HTTP/2 thuần Verum (tầng khung, SETTINGS, máy trạng thái hữu hạn luồng) và nén tiêu đề HPACK (bảng tĩnh/động, Huffman, dạng literal). Lớp nền cho mọi trình khách, máy chủ hoặc proxy HTTP/2.
- [TLS 1.3](/vi/docs/stdlib/net/tls)
- [QUIC](/vi/docs/stdlib/net/quic)
- [HTTP/3](/vi/docs/stdlib/net/http3)
- [Weft (khung máy chủ)](/vi/docs/stdlib/net/weft/overview)
- [core.net.proxy — bộ công cụ reverse-proxy L7](/vi/docs/stdlib/proxy) — Nhóm kết nối thượng nguồn (upstream), kiểm tra sức khỏe chủ động, bộ cân bằng tải (round-robin, ngẫu nhiên, kết nối ít nhất có trọng số), bộ ngắt mạch (circuit breaker) kiểu Hystrix, tầng thử lại kèm ngân sách và bộ giới hạn tốc độ token/leaky/sliding-window. Các khối xây dựng cho cổng API và mặt phẳng dữ liệu lưới dịch vụ.
- [mesh](/vi/docs/stdlib/mesh) — Tích hợp lưới dịch vụ (Envoy xDS, Kubernetes Gateway API)
