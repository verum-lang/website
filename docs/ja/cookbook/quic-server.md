---
title: "QUIC サーバー"
description: "TLS 1.3 認証情報を備えた QuicListener をバインドし、並列 QUIC 接続と多重化ストリームを受け付け、データグラムを処理し、エンドポイントメトリクスをエクスポートします。"
locale: "ja"
canonicalId: "cookbook/quic-server"
canonicalSha256: "6c341c54298f0f9a"
slug: "/ja/docs/cookbook/quic-server"
---

# QUIC サーバー {#quic-server}

`core.net.quic` の `QuicConfig.server()` と `QuicListener` を使用して、純粋 Verum 実装の TLS 1.3 終端により UDP 上で RFC 9000 / RFC 9001 の QUIC v1 接続を受け付けます。HTTP/3 サービスを構築する場合は、代わりに [`HTTP/3 サーバー`](/ja/docs/cookbook/h3-server) を基盤にしてください。

## 認証情報の読み込みと `QuicListener` のバインド {#load-credentials-and-bind-quiclistener}

`core.io.file.read_to_string` で PEM 証明書（または `Certificate.from_pem_chain` によるチェーン）と秘密鍵を読み込み、`QuicConfig.server()` に設定し、ALPN とフロー制御の上限を構成して、UDP の `SocketAddr` にバインドします：

```verum
mount core.io.file.{read_to_string};
mount core.net.addr.{SocketAddr};
mount core.net.quic.{
    ApplicationErrorCode, ConnectionEvent, QuicConfig, QuicConnection,
    QuicError, QuicListener, QuicStream, StreamDirection,
};
mount core.security.x509.credential.{Certificate, PrivateKey};
mount core.time.duration.{Duration};

fn build_server_config(cert_path: &Text, key_path: &Text) -> Result<QuicConfig, Text> {
    let cert_pem = read_to_string(cert_path).map_err(|e| f"read cert: {e}")?;
    let key_pem  = read_to_string(key_path).map_err(|e| f"read key: {e}")?;

    let certs = Certificate.from_pem_chain(&cert_pem).map_err(|e| f"parse cert: {e}")?;
    let key   = PrivateKey.from_pem(&key_pem).map_err(|e| f"parse key: {e}")?;

    let alpn: [Text; 1] = ["echo-v1"];
    let mut config = QuicConfig.server()
        .with_private_key(key)
        .with_alpn(&alpn)
        .with_initial_max_data(16 * 1024 * 1024)
        .with_initial_max_streams_bidi(128)
        .with_max_idle_timeout(Duration.from_secs(30))
        .with_datagrams(true);

    for cert in certs {
        config = config.with_certificate(cert);
    }
    Result.Ok(config)
}

async fn run_quic_echo_server(bind_addr: &Text, config: QuicConfig) -> Result<(), Text> {
    let addr = SocketAddr.from_text(bind_addr).map_err(|e| f"addr: {e}")?;
    let listener = QuicListener.bind(&addr, config)
        .await
        .map_err(|e| f"bind: {e}")?;

    print(f"QUIC listening on {listener.local_addr()}");

    nursery(on_error: wait_all) {
        loop {
            match listener.accept().await {
                Result.Ok((conn, peer)) => {
                    spawn handle_connection(conn, peer);
                }
                Result.Err(QuicError.Closed) => break,
                Result.Err(err) => {
                    print(f"accept error: {err}");
                }
            }
        }
    }
    Result.Ok(())
}
```

`QuicListener` は `affine` リソースであり、その `Drop` 実装はスコープを抜けるときに基盤となるリスナーを閉じて UDP ソケットを自動的に解放します。

## 受信ストリームとデータグラムの処理 {#handle-incoming-streams-and-datagrams}

受け付けられた各 `QuicConnection` は、`conn.next_event().await` を通じて多重化されたストリームと RFC 9221 データグラムを配信します。独立したストリームが Head-of-Line ブロッキングなしに進められるよう、接続ごとの `nursery` 内で各 `IncomingStream` に対して子タスクをスポーンします：

```verum
async fn handle_connection(conn: QuicConnection, peer: SocketAddr) {
    nursery(on_error: wait_all) {
        loop {
            match conn.next_event().await {
                Result.Ok(ConnectionEvent.HandshakeCompleted) => {}
                Result.Ok(ConnectionEvent.IncomingStream(stream)) => {
                    match stream.direction() {
                        StreamDirection.Bidirectional => {
                            spawn echo_bidi_stream(stream);
                        }
                        StreamDirection.Unidirectional => {
                            spawn drain_uni_stream(stream);
                        }
                    }
                }
                Result.Ok(ConnectionEvent.DatagramReceived(data)) => {
                    let _ = conn.send_datagram(data.as_slice()).await;
                }
                Result.Ok(ConnectionEvent.PeerClosed { code, reason }) => {
                    print(f"{peer} closed ({code}): {reason}");
                    break;
                }
                Result.Ok(ConnectionEvent.Closed) => break,
                Result.Err(err) => {
                    print(f"{peer} error: {err}");
                    break;
                }
            }
        }
    }
}

async fn echo_bidi_stream(stream: QuicStream) {
    let mut buf: [Byte; 4096] = [0_u8; 4096];
    loop {
        match stream.read(&mut buf[..]).await {
            Result.Ok(0) => {
                let _ = stream.finish().await;
                break;
            }
            Result.Ok(n) => {
                if stream.write_all(&buf[..n]).await.is_err() {
                    let _ = stream.reset(ApplicationErrorCode.new(1_u64)).await;
                    break;
                }
            }
            Result.Err(_) => break,
        }
    }
}

async fn drain_uni_stream(stream: QuicStream) {
    let mut buf: [Byte; 4096] = [0_u8; 4096];
    loop {
        match stream.read(&mut buf[..]).await {
            Result.Ok(0) | Result.Err(_) => break,
            Result.Ok(_) => {}
        }
    }
}
```

## グレースフルクローズとエラー処理 {#graceful-close-and-error-handling}

アプリケーションエラーコードと理由文字列を指定して、個々の接続を明示的に閉じます：

```verum
mount core.net.quic.{ApplicationErrorCode, QuicConnection, QuicError};

async fn close_gracefully(conn: &QuicConnection) -> Result<(), QuicError> {
    conn.close(ApplicationErrorCode.new(0_u64), &"server shutting down").await
}
```

ストリームごとのエラーを処理する際は、ピアによるストリームの中断に対して接続全体を破棄することなく対処するために `QuicError.StreamReset { stream_id, code }` にマッチさせます。一方、`QuicError.IdleTimeout`、`QuicError.StatelessReset`、`QuicError.TransportError`、および `QuicError.Closed` は接続自体が終了したことを示します。

## 低レベルトランスポートパラメータと `core.net.quic.api` {#low-level-transport-parameters-and-core-net-quic-api}

実際のソケットとは独立して RFC 9000 §18 のサーバートランスポートパラメータを検査またはエンコードするには、`TransportParams.server_defaults()` と `core.net.quic.transport_params.encode` を使用します：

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

デフォルトのサーバーアドバタイズメントは 53 バイトを占有します。内訳は 10 MiB の接続受信ウィンドウ、ストリームあたり 1 MiB、双方向 128 本・単方向 128 本のストリーム、30 秒のアイドルタイムアウト、アクティブ接続 ID 上限 4 です。

カスタム署名バックエンド（HSM など）向けには、`core.net.quic.api` の `QuicServerOptions.from_cert(chain, signer)` がリーフ先頭の DER 証明書チェーン（`List<List<Byte>>`）と `Heap<dyn CertSigner>`（`core.net.tls13.handshake.server_sm`）を受け取り、`.with_alpn(protocols)` や `.transport_params()` を備えています。

:::note{title="QuicListener と core.net.quic.api.QuicServer の違い"}

実際の UDP + TLS 1.3 QUIC サーバーをバインドするには、（上記のとおり）`core.net.quic.QuicListener.bind` を使用してください。別個の `core.net.quic.api.QuicServer` ファサードは `SocketAddr.from_text` でアドレスをパースしますが、リスナートランスポートフックが UDP ランタイムに接続されていないため `QuicServerError.Bind` を返します。また、`QuicServer` 上の `accept()` は `QuicServerError.Closed` を返し、`accept_loop(handler)` は `QuicServerError.Closed` で停止します。

:::

## 可観測性 {#observability}

接続ごとのスナップショットとエンドポイントカウンタ（`EndpointCounter.ConnectionsOpened`、`ConnectionsClosed`、`StatelessResetsEmitted`、`VersionNegotiationsSent`、`RetriesEmitted`、`AmplificationLimitHits`、`DatagramsDroppedUntracked`）を集約するには `EndpointStats` 値（`core.net.quic.stats`）を保持します。`render_endpoint` で Prometheus テキスト形式を出力します：

```verum
mount core.net.quic.stats.{EndpointCounter, EndpointStats, QuicStats};
mount core.net.quic.stats_prometheus.{render_endpoint};

fn record_closed_connection(
    endpoint: &mut EndpointStats,
    final_stats: &QuicStats,
    closed_total: UInt64,
    active: UInt64,
) -> Text {
    endpoint.merge_connection(final_stats);
    endpoint.set_counter(EndpointCounter.ConnectionsClosed, closed_total);
    endpoint.set_active_connections(active);
    render_endpoint(endpoint)
}
```

`render_endpoint` は `verum_quic_endpoint_*` の下でエンドポイント単位の時系列データを出力し、続けて `conn="aggregate"` ラベル付きの集約接続メトリクスを出力します。

## 関連項目 {#see-also}

- [`core.net.quic`](/ja/docs/stdlib/net/quic/) — モジュールリファレンス。
- [トランスポートパラメータ](/ja/docs/stdlib/net/quic/transport-params) — サーバーの `EncryptedExtensions` でアドバタイズされる内容。
- [TLS 1.3 ハンドシェイク](/ja/docs/stdlib/net/tls/handshake) — 各ハンドシェイクを駆動するサーバー状態機械。
- [QUIC クライアント](/ja/docs/cookbook/quic-client) — クライアントからの接続およびストリームのオープン。
- [HTTP/3 サーバー](/ja/docs/cookbook/h3-server) — QUIC 上での HTTP/3 および Weft アプリケーションの提供。
