---
id: "page:/ja/docs/category/stdlib-network"
slug: "/ja/docs/category/stdlib-network"
title: "ネットワークとサービスメッシュ"
description: "「ネットワークとサービスメッシュ」配下の Verum ドキュメントページの一覧です。"
locale: "ja"
canonicalId: "page:/docs/category/stdlib-network"
canonicalSha256: "7c71a1af3b303a5f"
---

# ネットワークとサービスメッシュ {#network-service-mesh}

**ネットワークとサービスメッシュ** のすべてのガイドおよびリファレンスページを参照できます：

- [net](/ja/docs/stdlib/net) — Verum のネットワーク機能とプラットフォームランタイムインターフェースを介した TCP、UDP、HTTP、TLS、DNS。
- [core.net.http2 — RFC 7540 HTTP/2 + RFC 7541 HPACK](/ja/docs/stdlib/http2) — 純粋な Verum 製の HTTP/2 ワイヤプロトコル（フレーム層、SETTINGS、ストリーム FSM）および HPACK ヘッダー圧縮（静的/動的テーブル、ハフマン符号化、リテラル形式）。あらゆる HTTP/2 クライアント、サーバー、プロキシの基盤となります。
- [TLS 1.3](/ja/docs/stdlib/net/tls)
- [QUIC](/ja/docs/stdlib/net/quic)
- [HTTP/3](/ja/docs/stdlib/net/http3)
- [Weft（サーバーフレームワーク）](/ja/docs/stdlib/net/weft/overview)
- [core.net.proxy — L7 リバースプロキシツールキット](/ja/docs/stdlib/proxy) — アップストリーム接続プール、アクティブヘルスチェック、ロードバランサー（ラウンドロビン、ランダム、重み付き最小接続）、Hystrix 風サーキットブレーカー、バジェット付きリトライ層、およびトークンバケット/リーキーバケット/スライディングウィンドウ型のレートリミッター。API ゲートウェイやサービスメッシュデータプレーンの構成要素です。
- [mesh](/ja/docs/stdlib/mesh) — サービスメッシュ連携（Envoy xDS、Kubernetes Gateway API）
