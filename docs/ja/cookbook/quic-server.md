---
title: "QUIC サーバー"
description: "QUIC サーバーのトランスポートパラメータをエンコードし、リスナー API を確認します。"
locale: "ja"
canonicalId: "cookbook/quic-server"
canonicalSha256: "44884f638f0ccc06"
slug: "/ja/docs/cookbook/quic-server"
---

# QUIC サーバー {#quic-server}

`QuicServerOptions.from_cert(chain, signer)` はリーフ先頭の DER 証明書チェーン（`List<List<Byte>>`）と `Heap<dyn CertSigner>` を受け取ります。`core.net.tls13.handshake.server_sm` の `CertSigner` プロトコルを実装して、TLS 署名スキームの選択（`scheme(&self) -> SignatureScheme`）と `CertificateVerify` 入力の署名（`sign(&self, scheme, signed_input)`）を行います。アドバタイズされるトランスポートパラメータの読み取りでは署名鍵は呼び出されません。認証情報に依存せずサーバーのアドバタイズメントを確認するには、`TransportParams.server_defaults()` を使用します。

PEM 証明書チェーンについては、`core.security.x509.credential` の `Certificate.from_pem_chain` が証明書ブロックの順序を保持します。

## サーバーアドバタイズメント {#server-advertisement}

`opts.transport_params()` は `core.net.quic.transport_params.encode` へ渡すパラメータを借用します。サーバーはピアに 10 MiB の接続受信ウィンドウと各ストリーム 1 MiB の受信ウィンドウを付与します。双方向・単方向それぞれ 128 本のストリーム、30 秒のアイドルタイムアウト、アクティブ接続 ID 上限 4 をアドバタイズします。サーバーの ALPN 優先順位を設定するには `opts.with_alpn(protocols)`（`List<List<Byte>>`）を使用します。

```verum
mount core.collections.list.{List};
mount core.net.quic.transport_params.{TransportParams, encode};

fn main() {
    let params = TransportParams.server_defaults();
    let mut wire: List<Byte> = [];
    encode(&params, &mut wire);
    print(wire.len());
}
```

エンコードされた既定のサーバーアドバタイズメントは 53 バイトを占めます。

## リッスン {#listening}

`QuicServer.bind(addr, opts).await` は `SocketAddr.from_text` で `addr` を解析します。高レベルファサードはアドレス解析エラーまたは UDP リスナートランスポートが利用できない場合に `QuicServerError.Bind` を返します。バインド済みリスナーがない場合、`accept().await` は `QuicServerError.Closed` を返し、`accept_loop(handler)` は `QuicServerError.Closed` に達するまで `accept()` を繰り返します。バインドされたリスナートランスポートと完了した TLS ハンドシェイクが、接続およびストリームの受け入れの前提条件です。

## オブザーバビリティ {#observability}

計測値を収集するコンポーネントに `EndpointStats` を保持します。各接続の最終スナップショットを一度だけマージし、接続数が変化したときにアクティブ接続ゲージを更新します。

```verum
mount core.net.quic.stats.{EndpointStats, QuicStats};

fn record_closed_connection(endpoint: &mut EndpointStats, final_stats: &QuicStats, active: UInt64) {
    endpoint.merge_connection(final_stats);
    endpoint.set_active_connections(active);
}
```

エンドポイントスナップショットを `core.net.quic.stats_prometheus` の `render_endpoint` に渡すと、メトリクス応答用の Prometheus テキストエクスポジション出力が生成されます。

## 関連項目 {#see-also}

- [`core.net.quic`](/ja/docs/stdlib/net/quic/) — モジュールリファレンス。
- [トランスポートパラメータ](/ja/docs/stdlib/net/quic/transport-params) — サーバーの `EncryptedExtensions` でアドバタイズされる内容。
- [TLS 1.3 ハンドシェイク](/ja/docs/stdlib/net/tls/handshake) — 各ハンドシェイクを駆動するサーバーの型付き状態機械。
