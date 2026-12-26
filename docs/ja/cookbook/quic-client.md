---
title: "QUIC クライアント"
description: "UDP と TLS 1.3 上で QUIC v1 サーバーに接続し、多重化ストリームを開設し、データグラムを交換し、エラーを処理してメトリクスをエクスポートします。"
locale: "ja"
canonicalId: "cookbook/quic-client"
canonicalSha256: "69a2301ab8f45a4c"
slug: "/ja/docs/cookbook/quic-client"
---

# QUIC クライアント {#quic-client}

Verum の純粋 Verum 製 QUIC トランスポート（`core.net.quic`）は、RFC 9000、RFC 9001（TLS 1.3 鍵スケジュールとハンドシェイク）、および RFC 9002（損失検出と輻輳制御）を UDP 上に直接実装しています。実際のクライアント接続には `QuicConfig` と `QuicConnection` を使用し、ワイヤレベルのパラメータ検査および Prometheus オブザーバビリティには `core.net.quic.transport_params` と `core.net.quic.stats` を使用します。

## 接続して双方向ストリーム上でバイト列を交換する {#connect-and-exchange-bytes-on-a-bidirectional-stream}

`QuicConfig.client(server_name)`（デフォルトでピア証明書検証が有効）でクライアント設定を構築し、ALPN プロトコルとフロー制御の上限を選択し、ピアの `SocketAddr` を名前解決してから、`QuicConnection.connect(&peer, config).await?` で接続します：

```verum
mount core.collections.list.{List};
mount core.net.addr.{SocketAddr};
mount core.net.dns.{resolve_async};
mount core.net.quic.{
    ApplicationErrorCode, QuicConfig, QuicConnection, QuicError,
};
mount core.time.duration.{Duration};

async fn quic_echo(host: &Text, port: Int, payload: &[Byte]) -> Result<List<Byte>, Text> {
    let addrs = resolve_async(host, port).await.map_err(|e| f"dns: {e}")?;
    let peer: SocketAddr = addrs.first()
        .ok_or("dns returned no addresses")?;

    let alpn: [Text; 1] = ["echo-v1"];
    let config = QuicConfig.client(host)
        .with_alpn(&alpn)
        .with_initial_max_data(16 * 1024 * 1024)
        .with_initial_max_stream_data_bidi_local(1 * 1024 * 1024)
        .with_initial_max_streams_bidi(100)
        .with_max_idle_timeout(Duration.from_secs(30));

    let conn = QuicConnection.connect(&peer, config)
        .await
        .map_err(|e| f"connect: {e}")?;

    let stream = conn.open_bidi_stream()
        .await
        .map_err(|e| f"open stream: {e}")?;

    stream.write_all(payload).await.map_err(|e| f"write: {e}")?;
    stream.finish().await.map_err(|e| f"finish: {e}")?;

    let mut reply: List<Byte> = [];
    let mut buf: [Byte; 4096] = [0_u8; 4096];
    loop {
        let n = stream.read(&mut buf[..]).await.map_err(|e| f"read: {e}")?;
        if n == 0 {
            break; // ピアが FIN を送信
        }
        reply.extend_from_slice(&buf[..n]);
    }

    conn.close(ApplicationErrorCode.new(0_u64), &"done")
        .await
        .map_err(|e| f"close: {e}")?;

    Result.Ok(reply)
}
```

主な `QuicConfig` クライアントビルダー：

| ビルダー | 効果 |
| --- | --- |
| `QuicConfig.client(server_name)` | SNI `server_name`、`verify_peer = true`、30 秒アイドルタイムアウト、16 MiB 接続ウィンドウを備えたクライアントロール。 |
| `.with_alpn(&[Text])` | ALPN プロトコル識別子を追加します（例：`&["h3"]` や `&["my-rpc"]`）。 |
| `.with_verify_peer(Bool)` | ピア証明書の検証を有効化または無効化します（本番環境では `true` を維持してください）。 |
| `.with_initial_max_data(UInt64)` | バイト単位の接続レベル受信フロー制御ウィンドウ。 |
| `.with_initial_max_stream_data_bidi_local(UInt64)` | ローカルで開いた双方向ストリームの初期受信ウィンドウ。 |
| `.with_initial_max_streams_bidi(UInt64)` | ピアが開始できる同時双方向ストリームの最大数。 |
| `.with_max_idle_timeout(Duration)` | 接続アイドルタイムアウト（ハンドシェイク完了の上限にも適用されます）。 |
| `.with_datagrams(Bool)` | RFC 9221 非信頼データグラムのサポートをアドバタイズします。 |
| `.with_early_data(Bool)` | サポートされている場合に 0-RTT 早期データを有効化します。 |

アクティブなエンドポイントは `conn.local_addr()`、`conn.peer_addr()`、および `conn.is_established()` で確認できます。

## 単方向ストリームとストリームの終了 {#unidirectional-streams-and-stream-termination}

同じストリーム上で応答が返らないファイア・アンド・フォーゲットの制御メッセージやテレメトリメッセージには、`conn.open_uni_stream().await?` を使用します。各 `QuicStream` は `stream_id()`、`direction()`（`StreamDirection.Bidirectional` または `StreamDirection.Unidirectional`）、`write(&[Byte])`、`write_all(&[Byte])`、`read(&mut [Byte])`、`finish()`、`reset(code)`（送信側を中断する `RESET_STREAM`）、および `stop_sending(code)`（受信側を中断する `STOP_SENDING`）を公開しています：

```verum
mount core.net.quic.{ApplicationErrorCode, QuicConnection, QuicError};

async fn send_telemetry(conn: &QuicConnection, frame: &[Byte]) -> Result<(), QuicError> {
    let stream = conn.open_uni_stream().await?;
    match stream.write_all(frame).await {
        Result.Ok(()) => stream.finish().await,
        Result.Err(err) => {
            let _ = stream.reset(ApplicationErrorCode.new(1_u64)).await;
            Result.Err(err)
        }
    }
}
```

## 接続イベントと非信頼データグラム (RFC 9221) {#connection-events-and-unreliable-datagrams-rfc-9221}

`QuicConfig` で `.with_datagrams(true)` によりデータグラムを有効化し、`conn.send_datagram(bytes).await?` でペイロードを送信します。ピアが開始したストリーム、受信データグラム、およびライフサイクル通知は `conn.next_event().await?` をポーリングして受け取ります：

```verum
mount core.net.quic.{
    ApplicationErrorCode, ConnectionEvent, QuicConnection, QuicError, StreamDirection,
};

async fn drive_events(conn: &QuicConnection) -> Result<(), QuicError> {
    conn.send_datagram("heartbeat".as_bytes()).await?;

    loop {
        match conn.next_event().await? {
            ConnectionEvent.HandshakeCompleted => {}
            ConnectionEvent.DatagramReceived(bytes) => {
                print(f"datagram ({bytes.len()} bytes)");
            }
            ConnectionEvent.IncomingStream(stream) => {
                let id = stream.stream_id();
                match stream.direction() {
                    StreamDirection.Bidirectional => {
                        let _ = stream.stop_sending(ApplicationErrorCode.new(0_u64)).await;
                    }
                    StreamDirection.Unidirectional => {
                        let mut buf: [Byte; 1024] = [0_u8; 1024];
                        let n = stream.read(&mut buf[..]).await?;
                        print(f"uni stream {id}: {n} bytes");
                    }
                }
            }
            ConnectionEvent.PeerClosed { code, reason } => {
                print(f"peer closed connection ({code}): {reason}");
                break;
            }
            ConnectionEvent.Closed => break,
        }
    }
    Result.Ok(())
}
```

## エラー処理 {#error-handling}

`core.net.quic.QuicError` は接続確立の失敗、RFC 9000 §20 トランスポートエラー（`TransportErrorCode`）、アプリケーションレベルのクローズおよびリセットコード（`ApplicationErrorCode`）、ならびにタイムアウトを区別します：

| `QuicError` バリアント | 意味 |
| --- | --- |
| `ConnectionRefused(Text)` | ピアまたはローカルセッションテーブルが接続を拒否しました。 |
| `HandshakeFailed(Text)` | TLS 1.3 ハンドシェイクまたは証明書検証に失敗しました。 |
| `TransportError { code, frame_type, reason }` | `TransportErrorCode` とトリガーとなったフレーム種別を保持する RFC 9000 §20.1 トランスポートエラー。 |
| `ApplicationError { code, reason }` | ピアが `ApplicationErrorCode` で接続を閉じました。 |
| `StreamReset { stream_id, code }` | ピアが `RESET_STREAM` 経由で `stream_id` をリセットしました。 |
| `IdleTimeout` | ピアの進捗がないままハンドシェイクまたはアイドルタイマーが期限切れになりました。 |
| `StatelessReset` | ピアからステートレスリセットトークンを受信しました（RFC 9000 §10.3）。 |
| `VersionMismatch` | ピアが QUIC v1 をサポートしていません。 |
| `InvalidTransportParameter(Text)` | 不正な形式または範囲外のピアトランスポートパラメータ。 |
| `Closed` | すでに閉じられた接続またはストリームに対して操作が試行されました。 |

## 低レベルトランスポートパラメータと `core.net.quic.api` {#low-level-transport-parameters-and-core-net-quic-api}

QUIC トランスポートパラメータを直接エンコードまたは検証する場合（RFC 9000 §18）は、`core.net.quic.transport_params.{TransportParams, encode, decode}` または `core.net.quic.api.QuicClientOptions` を使用します：

- `QuicClientOptions.default()` は空のトラストストア（`TrustStore.empty()`）を持つ TLS 1.3 オファーと `TransportParams.client_defaults()` を構築します。
- `QuicClientOptions.with_system_trust()` はシステムのトラストアンカーを読み込み、`.with_alpn(protocols)`（`List<List<Byte>>`）はワイヤーエンコードされた ALPN オファーを設定します。

```verum
mount core.collections.list.{List};
mount core.net.quic.api.{QuicClientOptions};
mount core.net.quic.transport_params.{encode};

fn main() {
    let opts = QuicClientOptions.default();
    let mut wire: List<Byte> = [];
    encode(opts.transport_params(), &mut wire);
    print(wire.len());
}
```

デフォルトのクライアントアドバタイズメントは 53 バイトを占めます。内訳は 1 MiB の接続受信ウィンドウ、ストリームあたり 256 KiB、双方向 100 本・単方向 100 本のストリーム、30 秒のアイドルタイムアウト、アクティブ接続 ID 上限 2 です。

:::note{title="QuicConnection と core.net.quic.api.QuicClient の違い"}

実際の UDP + TLS 1.3 QUIC 接続には（上記で示した）`core.net.quic.QuicConnection.connect` を使用してください。これとは別の `core.net.quic.api.QuicClient` ファサードは、`core.net.dns.resolve_async` を通じてホスト名を解決するものの（DNS 失敗時は `QuicClientError.Resolve` を報告）、トランスポートフックが UDP ランタイムに接続されていないため `QuicClientError.Handshake` を返します。また、`QuicClient` 上のストリーム、データグラム、およびクローズ呼び出しは `QuicClientError.Closed` を返します。

:::

## オブザーバビリティ {#observability}

観測された接続カウンタとゲージを `QuicStats` スナップショットに記録し、`render_connection` で Prometheus テキスト形式としてエクスポートします：

```verum
mount core.net.quic.stats.{QuicCounter, QuicGauge, QuicStats};
mount core.net.quic.stats_prometheus.{render_connection};

fn connection_metrics(lost: UInt64, rtt_us: UInt64, cwnd_bytes: UInt64) -> Text {
    let mut stats = QuicStats.new();
    stats.set_counter(QuicCounter.PacketsLost, lost);
    stats.set_gauge(QuicGauge.RttSmoothedUs, rtt_us);
    stats.set_gauge(QuicGauge.CongestionWindowBytes, cwnd_bytes);
    render_connection(&stats, &Text.from("conn-1"))
}
```

出力されるサンプルには接続ラベル `conn="conn-1"` が付与されます。

## 関連項目 {#see-also}

- [`core.net.quic`](/ja/docs/stdlib/net/quic/) — モジュールリファレンスと契約マトリクス。
- [パケット](/ja/docs/stdlib/net/quic/packets) — QUIC ワイヤーフォーマット。
- [トランスポートパラメータ](/ja/docs/stdlib/net/quic/transport-params) — RFC 9000 §18 パラメータカタログ。
- [QUIC サーバー](/ja/docs/cookbook/quic-server) — QUIC 接続とストリームの受け入れ。
- [HTTP/3 クライアント](/ja/docs/cookbook/h3-client) — `QuicConnection` 上に構築された HTTP/3 リクエスト／レスポンス API。
