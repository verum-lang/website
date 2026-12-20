---
title: QUIC と HTTP/3 — リダイレクト
description: 純粋 Verum 製 QUIC v1（RFC 9000/9001/9002）、TLS 1.3、および HTTP/3（RFC 9114）+ QPACK（RFC 9204）の専用ドキュメントセクションへのポインタ。
status: partial
locale: "ja"
canonicalId: "stdlib/quic-http3"
canonicalSha256: "5d6701f2c1c46126"
slug: "/ja/docs/stdlib/quic-http3"
---

# QUIC と HTTP/3 {#quic-and-http-3}

Verum の純粋 Verum 製 QUIC v1（RFC 9000、RFC 9001、RFC 9002）、TLS 1.3、および
HTTP/3（RFC 9114）+ QPACK（RFC 9204）スタックのドキュメントは、
`core.net.*` のモジュール構成に対応した専用のリファレンスセクションにあります。

- **[`core.net.quic`](/ja/docs/stdlib/net/quic)** — QUIC v1 トランスポート（RFC
  9000 / 9001 / 9002）。[フレーム](/ja/docs/stdlib/net/quic/frames)、[パケット](/ja/docs/stdlib/net/quic/packets)、[暗号](/ja/docs/stdlib/net/quic/crypto)、[トランスポートパラメータ](/ja/docs/stdlib/net/quic/transport-params)、および[リカバリ](/ja/docs/stdlib/net/quic/recovery)の専用ページがあります。
- **[`core.net.h3`](/ja/docs/stdlib/net/http3)** — QUIC 上に構築された
  HTTP/3（RFC 9114）および
  QPACK（RFC 9204）。[フレーム](/ja/docs/stdlib/net/http3/frames)、[QPACK](/ja/docs/stdlib/net/http3/qpack)、[優先度制御](/ja/docs/stdlib/net/http3/priority)、および[サーバープッシュ](/ja/docs/stdlib/net/http3/server-push)の専用ページがあります。
- **[`core.net.tls13`](/ja/docs/stdlib/net/tls)** — QUIC `CRYPTO` フレーム内で運ばれる
  TLS 1.3 ハンドシェイク。[ハンドシェイクステートマシン](/ja/docs/stdlib/net/tls/handshake)、[拡張カタログ](/ja/docs/stdlib/net/tls/extensions)、[キースケジュール](/ja/docs/stdlib/net/tls/keyschedule)、および[レコード層](/ja/docs/stdlib/net/tls/record-layer)の専用ページがあります。

## アーキテクチャ概要 {#architecture-overview}

トランスポート、パケット保護、損失検出および輻輳制御（NewReno、CUBIC、BBR）、TLS 1.3 ハンドシェイク、ならびに HTTP/3 + QPACK コーデックは、外部 C 製 QUIC ライブラリのシムを使わず純粋な Verum で実装されています。純粋 Verum ランタイムのライブエントリポイントは `core.net.quic`（`QuicConnection`、`QuicListener`、`QuicStream`、`QuicConfig`）および `core.net.http3`（`Http3Client`、`Http3Server`、`Http3Request`、`Http3Response`、`QpackEncoder`、`QpackDecoder`）からエクスポートされており、`core.net.quic.api`（`QuicClient`、`QuicServer`）および `core.net.h3.{client, server}`（`H3Client`、`H3Server`）の型付きプロトコルファサードと併存しています。

## クックブックの例 {#cookbook-examples}

実行可能なクライアントおよびサーバーの例については、次を参照してください。

- [`quic-client`](/ja/docs/cookbook/quic-client)
- [`quic-server`](/ja/docs/cookbook/quic-server)
- [`h3-client`](/ja/docs/cookbook/h3-client)
- [`h3-server`](/ja/docs/cookbook/h3-server)

## 適合性ステータス {#conformance-status}

モジュールごとの適合性ステータスおよび既知の制限事項は、個別の
[`core.net.quic`](/ja/docs/stdlib/net/quic)、[`core.net.h3`](/ja/docs/stdlib/net/http3)、および
[`core.net.tls13`](/ja/docs/stdlib/net/tls) ページ、ならびに
`core-tests/INVENTORY.md` で追跡されています。
