---
title: "QUIC サーバー"
description: "QUIC サーバーのトランスポートパラメータをエンコードし、リスナー API を確認します。"
locale: "ja"
canonicalId: "cookbook/quic-server"
canonicalSha256: "1a34b14d0fe8715e"
slug: "/ja/docs/cookbook/quic-server"
---

# QUIC サーバー {#quic-server}

`QuicServerOptions.from_cert(chain, signer)` は、リーフ先頭（leaf-first）の DER 証明書チェーンと `Heap<dyn CertSigner>` を受け取ります。TLS 署名スキームを選択して CertificateVerify 入力に署名するには、`core.net.tls13.handshake.server_sm` のサイナープロトコルを実装してください。アドバタイズされるトランスポートパラメータの読み取りでは署名鍵を使用しません。インタープリタはボックス化されたプロトコルサイナーを解放する際に破棄エラーを報告することがあります。認証情報とは独立してサーバーのアドバタイズメントを確認するには、`TransportParams.server_defaults()` を使用してください。

PEM 証明書チェーンの場合、`core.security.x509.credential` の `Certificate.from_pem_chain` は証明書ブロックの順序を保持します。

## サーバーアドバタイズメント {#server-advertisement}

`opts.transport_params()` は、`core.net.quic.transport_params.encode` に渡すためにパラメータを借用します。サーバーはピアに対して 10 MiB の接続受信ウィンドウと、各ストリームあたり 1 MiB を許可します。また、各方向 128 本のストリーム、30 秒のアイドルタイムアウト、アクティブ接続 ID 上限 4 をアドバタイズします。サーバーの ALPN 優先設定を行うには、`opts.with_alpn(protocols)` を使用します。

## リッスンする {#listening}

`QuicServer.bind(addr, opts).await` はリスナーアドレスをパースします。ファサードはパース失敗または利用できない UDP リスナートランスポートに対して `QuicServerError.Bind` を返します。受理された接続とそのストリームを得るための前提条件は、成功したリスナーと完了した TLS ハンドシェイクです。

## 可観測性 {#observability}

計測値を収集するコンポーネントに `EndpointStats` を保持します。各接続の最終スナップショットを 1 回だけマージし、数が変化したときにアクティブ接続数ゲージを更新します。

```verum
mount core.net.quic.stats.{EndpointStats, QuicStats};

fn record_closed_connection(endpoint: &mut EndpointStats, final_stats: &QuicStats, active: UInt64) {
    endpoint.merge_connection(final_stats);
    endpoint.set_active_connections(active);
}
```

メトリクスレスポンス用のテキストを生成するには、エンドポイントのスナップショットを `core.net.quic.stats_prometheus` の `render_endpoint` に渡します。

## 関連項目 {#see-also}

- [`core.net.quic`](/ja/docs/stdlib/net/quic/) — モジュールリファレンス。
- [トランスポートパラメータ](/ja/docs/stdlib/net/quic/transport-params) —
  サーバーの EncryptedExtensions でアドバタイズされる内容。
- [TLS 1.3 ハンドシェイク](/ja/docs/stdlib/net/tls/handshake) — 各ハンドシェイクを駆動するサーバー側の型付きステートマシン。
