---
id: "page:/ja/docs/category/stdlib-network"
slug: "/ja/docs/category/stdlib-network"
title: "ネットワーク"
description: "ネットワーク配下の Verum ドキュメントページ一覧。"
locale: "ja"
canonicalId: "page:/docs/category/stdlib-network"
canonicalSha256: "9b97c191596d51d9"
---

# ネットワーク {#network}

**ネットワーク** のすべてのガイドおよびリファレンスページをご覧いただけます:

- [net](/ja/docs/stdlib/net) — Verum ネットワーキングおよびプラットフォームランタイムインタフェースを通じた TCP、UDP、HTTP、TLS、DNS。
- [core.net.http2 — RFC 7540 HTTP/2 + RFC 7541 HPACK](/ja/docs/stdlib/http2) — 純粋 Verum の HTTP/2 ワイヤプロトコル（フレームレイヤ、SETTINGS、ストリーム FSM）および HPACK ヘッダ圧縮（静的／動的テーブル、ハフマン符号化、リテラル形式）。あらゆる HTTP/2 クライアント、サーバ、プロキシの基盤となります。
- [QUIC および HTTP/3 — リダイレクト](/ja/docs/stdlib/quic-http3) — 純粋 Verum の QUIC v1（RFC 対象サブセット/9002）+ HTTP/3（RFC 9114）+ QPACK（RFC 9204）スタックは、現在専用セクション配下に配置されています。
- [TLS 1.3](/ja/docs/stdlib/net/tls)
- [QUIC](/ja/docs/stdlib/net/quic)
- [HTTP/3](/ja/docs/stdlib/net/http3)
- [Weft（サーバフレームワーク）](/ja/docs/stdlib/net/weft/overview)
- [core.net.proxy — L7 リバースプロキシツールキット](/ja/docs/stdlib/proxy) — アップストリーム接続プール、アクティブヘルスチェック、ロードバランサ（ラウンドロビン、ランダム、重み付き最小接続数）、Hystrix スタイルのサーキットブレーカ、バジェット付きリトライレイヤ、およびトークンバケット／リーキーバケット／スライディングウィンドウ方式のレートリミッタ。API ゲートウェイおよびサービスメッシュのデータプレーンのための構成要素です。
- [core.protobuf — Protocol Buffers ワイヤフォーマットコーデック](/ja/docs/stdlib/protobuf) — 正規の Protocol Buffers ワイヤフォーマット（Google の google.protobuf）向けの低レベルエンコーダ／デコーダ。ストリーミング Cursor リーダとゼロコピービューヘルパを備えた Tag / varint / fixed / length-delimited エンコーディング。
- [core.compress — 圧縮コーデック](/ja/docs/stdlib/compress) — Gzip、生 DEFLATE、zlib、LZ4、Brotli、Zstd 圧縮、有界デコード、およびコーデック選択。
- [encoding](/ja/docs/stdlib/encoding) — データエンコーディングとシリアライゼーション（JSON、CBOR、MessagePack、Base64/対象サブセット、hex、PEM、JCS、JSON Pointer、varint、DER）
- [signal](/ja/docs/stdlib/signal) — Linux および macOS におけるプロセスシグナルの購読
- [mesh](/ja/docs/stdlib/mesh) — サービスメッシュ統合（Envoy xDS、Kubernetes Gateway API）
