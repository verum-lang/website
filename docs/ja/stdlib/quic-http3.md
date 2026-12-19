---
title: QUIC および HTTP/3 — リダイレクト
description: 純粋な Verum 製の QUIC v1（RFC 対象サブセット/9002）+ HTTP/3（RFC 9114）+ QPACK（RFC 9204）スタックは専用セクションへ移動しました。
status: undocumented
locale: "ja"
canonicalId: "stdlib/quic-http3"
canonicalSha256: "41b5f9c422ef990a"
slug: "/ja/docs/stdlib/quic-http3"
---

# QUIC および HTTP/3 {#quic-and-http-3}

QUIC + HTTP/3 のドキュメントは、実際の実装構成を反映した専用のスタックセクションへ
移動しました：

- **[`core.net.quic`](/ja/docs/stdlib/net/quic/)** — QUIC v1 トランスポート（RFC
  9000 / 9001 / 9002）。
  [フレーム](/ja/docs/stdlib/net/quic/frames)、
  [パケット](/ja/docs/stdlib/net/quic/packets)、
  [暗号処理](/ja/docs/stdlib/net/quic/crypto)、
  [トランスポートパラメータ](/ja/docs/stdlib/net/quic/transport-params)、および
  [リカバリ](/ja/docs/stdlib/net/quic/recovery)の詳細ページがあります。
- **[`core.net.tls13`](/ja/docs/stdlib/net/tls/)** — QUIC の Initial + Handshake パケットが
  CRYPTO フレーム内に運ぶ TLS 1.3 ハンドシェイク。
  [ハンドシェイク状態機械](/ja/docs/stdlib/net/tls/handshake)、
  [拡張カタログ](/ja/docs/stdlib/net/tls/extensions)、
  [キースケジュール](/ja/docs/stdlib/net/tls/keyschedule)、および
  [レコード層](/ja/docs/stdlib/net/tls/record-layer)のページがあります。
- **[`core.net.h3`](/ja/docs/stdlib/net/http3/)** — QUIC 上の HTTP/3 + QPACK。
  [フレーム](/ja/docs/stdlib/net/http3/frames)、
  [QPACK](/ja/docs/stdlib/net/http3/qpack)、
  [優先度制御](/ja/docs/stdlib/net/http3/priority)、および
  [サーバプッシュ](/ja/docs/stdlib/net/http3/server-push)のページがあります。

## 分割の理由 {#why-the-split}

以前の単一ページ構成では、quiche / msquic / lsquic に委譲する組み込み関数（intrinsic）
ベースのバージョンを文書化していました。現在の実装はエンドツーエンドで **pure Verum**
製です。フレームコーデック、パケット暗号（AEAD + ヘッダ保護）、損失検出 + 輻輳制御
（NewReno / CUBIC / BBR）、QPACK エンコーダ / デコーダ、およびキースケジュールを駆動する
TLS 1.3 ハンドシェイクをすべて備えています。各層には、`vcs/specs/L2-standard/net/` に
ミラーリングされたバイト単位で厳密な KAT スイートがあります。

高レベルファサードは引き続き
`core.net.quic.api.{QuicClient, QuicServer}` であり、セマンティクスは変わっていません。

## 高レベルファサードの所在 {#where-the-high-level-facade-lives}

`core.net.quic.api` + `core.net.h3.client` + `core.net.h3.server` を直接使用する
実行可能なクライアントおよびサーバの例については、クックブックのレシピ
[`quic-client`](/ja/docs/cookbook/quic-client)、
[`quic-server`](/ja/docs/cookbook/quic-server)、
[`h3-client`](/ja/docs/cookbook/h3-client)、および
[`h3-server`](/ja/docs/cookbook/h3-server) を参照してください。

## ステータス {#status}

| 層 | L2 テスト数 | 合格率 | V-定理 |
|-------|---------:|------|------------|
| `core.net.tls13` | 76 | 100 % | V1, V2, V8 |
| `core.net.quic` | 128 | 100 % | V3, V4, V5, V6, V7, V9 |
| `core.net.h3` | 24 | 100 % | — |
| `core.security.x509` | 31 | 100 % | V10 |
| RFC 8448 + 9001 KATs | 6 | 100 % | — |

10 個の篩型検証義務（V1–V10）はすべて、SMT 層によって `verify-pass` 定理として
解決されています。スイート全体に対して `cd vcs && make test-l2` を実行すると
ビルドがグリーンになります。
