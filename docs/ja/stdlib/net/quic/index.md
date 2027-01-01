---
sidebar_position: 1
title: "core.net.quic — QUIC v1 トランスポート"
description: "型付き接続フェーズ、キャンセル対応 UDP ポンプ、およびプラガブルな輻輳制御を備えた RFC 9000、RFC 9001、および RFC 9002 の純粋 Verum 実装。"
status: partial
status_detail: "version、connection-ID、および error モジュールはインタプリタ下で stable です。アンブレラ QUIC スイートに加えて ack_ranges、connection、frame、packet、stream、transport_params、recovery、recovery.{rtt, cc.{new_reno, cubic, bbr}}、stream_sm、stream_sm.flow_control、crypto.{labels, initial, header_protection, retry}、cid_pool、key_update、lb_cid、multipath、pacer、path、path_mtu、idle_timeout、address_token、stateless_reset、stats、stats_prometheus、transport.{abstraction, batch_io, listener, pump}、api.{client, server, stream}、および connection_sm.{coalesce, dispatch, handshake_driver, keys, path_control, retry, rx, state, stream_assembler, tx} は部分的なカバレッジを備えており、connection_sm.aead は未検証のままです。"
locale: "ja"
canonicalId: "stdlib/net/quic/index"
canonicalSha256: "bb1af4708729d5b1"
slug: "/ja/docs/stdlib/net/quic"
---

# `core.net.quic` — QUIC v1 トランスポート {#core-net-quic-quic-v1-transport}

`core.net.quic` は、外部の C 製 QUIC ライブラリに一切依存しない Verum の純粋 Verum QUIC バージョン 1 トランスポートスタック（`core/rings.toml` における **Ring 5 — domain**）です。高水準の非同期ランタイムファサード（`QuicConnection`、`QuicListener`、`QuicStream`、`QuicConfig`）とモジュール化された sans-I/O プロトコルエンジン（`packet`、`frame`、`crypto`、`recovery`、`stream_sm`、`connection_sm`、`transport`）を組み合わせています。

## QUIC 層の選択 {#choosing-a-quic-layer}

| 用途 | モジュール | 主な型とエントリポイント |
| --- | --- | --- |
| 高水準の非同期 QUIC クライアント／サーバー接続およびストリーム | `core.net.quic`, `core.net.quic.api` | `QuicConfig`, `QuicConnection`, `QuicListener`, `QuicStream`, `QuicClient`, `QuicServer` |
| sans-I/O パケットパース、24 バリアントのフレームコーデック、およびトランスポートパラメータ | `core.net.quic.{packet, frame, transport_params, version, connection_id}` | `Packet`, `QuicFrame`, `TransportParams`, `VERSION_1`, `ConnectionId` |
| 型付き接続状態機械、ストリーム組み立て、および UDP ポンプ | `core.net.quic.{connection_sm, stream_sm, transport}` | `HandshakeDriver`, `SendStream`, `RecvStream`, `ConnectionPump`, `SimNetwork` |
| 損失検出、RTT 推定、ペーシング、および輻輳制御 | `core.net.quic.{recovery, recovery.cc, pacer}` | `LossDetection`, `RttEstimator`, `NewReno`, `Cubic`, `Bbr`, `Pacer` |
| パケット保護、ヘッダ保護、鍵更新、および Retry／アドレストークン | `core.net.quic.{crypto, key_update, address_token, stateless_reset}` | `KeyUpdateSm`, `AddressTokenKey`, `StatelessResetKey` |
| パス検証、DPLPMTUD、QUIC-LB CID、およびマルチパススケジューリング | `core.net.quic.{path, path_mtu, lb_cid, multipath}` | `PathManager`, `PmtuTracker`, `CidGenerator`, `WeightedScheduler` |

## クイックスタート {#quick-start}

UDP ソケットを開かずに、QUIC バージョンネゴシエーション定数を検証し、ワイヤ安全な `ConnectionId` を構築します：

```verum
mount core.net.quic.version.{VERSION_1, is_supported, is_greased};
mount core.net.quic.connection_id.{ConnectionId};

fn main() {
    assert(is_supported(VERSION_1));
    assert(!is_greased(VERSION_1));
    let cid = ConnectionId.from_bytes(b"verum-cid").unwrap();
    assert_eq(cid.len(), 9);
    print(f"quic ok: v1={VERSION_1}, cid_len={cid.len()}\n");
}
```

## 仕様との整合性 {#specification-alignment}

| 仕様 | タイトル | 適用範囲 |
| --- | --- | --- |
| [RFC 9000](https://datatracker.ietf.org/doc/html/rfc9000) | QUIC: A UDP-Based Multiplexed and Secure Transport | パケットフレーミング、ストリーム、フロー制御、パス検証、CID ローテーション、アイドルタイムアウト |
| [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) | Using TLS to Secure QUIC | Initial / Handshake / 1-RTT パケット保護、ヘッダ保護、鍵更新 |
| [RFC 9002](https://datatracker.ietf.org/doc/html/rfc9002) | QUIC Loss Detection and Congestion Control | ACK 誘発パケット計上、RTT 推定器、PTO、NewReno、ペーサー |
| [RFC 9221](https://datatracker.ietf.org/doc/html/rfc9221) | Unreliable Datagram Extension to QUIC | `DATAGRAM` フレーム（`0x30`/`0x31`）および `max_datagram_frame_size` |
| [RFC 9438](https://datatracker.ietf.org/doc/html/rfc9438) | CUBIC for Fast Long-Distance Networks | `Cubic` 輻輳制御器 |
| [RFC 8899](https://datatracker.ietf.org/doc/html/rfc8899) | Packetization Layer Path MTU Discovery | `PmtuTracker` DPLPMTUD 状態機械 |
| [RFC 9000 §15](https://datatracker.ietf.org/doc/html/rfc9000#section-15) | バージョン定数と GREASE（加えて RFC 9369 `VERSION_2`、RFC 8701） | `version` 定数および GREASE 処理 |

## モジュールマップ {#module-map}

| 関心事 | モジュール | 主な型と関数 |
| --- | --- | --- |
| ランタイムハンドル | `core.net.quic` & `core.net.quic.{connection, stream}` | `QuicConfig`（ルート）, `QuicConnection`, `QuicListener`, `QuicStream`, `ConnectionEvent`, `StreamDirection` |
| エラー | `core.net.quic.error` | `QuicError`, `TransportErrorCode`, `ApplicationErrorCode` |
| バージョニング | `core.net.quic.version` | `VERSION_1`, `VERSION_2`, `VERSION_NEGOTIATION`, `is_supported`, `is_greased` |
| 接続 ID | `core.net.quic.connection_id` | `ConnectionId`, `MAX_CID_LEN`, `CidError` |
| CID プール | `core.net.quic.cid_pool` | `CidPool`, `CidEntry`, `CidIssuer`, `CidPoolError` |
| ロードバランサ CID | `core.net.quic.lb_cid` | `LbCidProfile`, `LbConfig`, `CidGenerator`, `CidDecoder`, `LbCidError`（QUIC-LB ルーティング） |
| パケット層 | `core.net.quic.packet` | `Packet`, `LongHeader`, `LongBody`, `ShortHeader`, `parse_long`, `parse_short` |
| フレームコーデック | `core.net.quic.frame` | `QuicFrame`（24 バリアント）, `decode_frame`, `encode_frame`, `decode_all_frames` |
| ACK 範囲 | `core.net.quic.ack_ranges` | `AckRanges`（非重複、狭義降順、ギャップ ≥ 2） |
| トランスポートパラメータ | `core.net.quic.transport_params` | `TransportParams`, `PreferredAddress`, `encode`, `decode`, `bounds_ok` |
| 暗号処理 | `core.net.quic.crypto` & `core.net.quic.connection_sm.{keys, aead}` | Initial シークレット／鍵、ヘッダ保護、Retry タグ（`crypto`）；Handshake/1-RTT 鍵導出および `QuicSpaceKeys` AEAD（`connection_sm.{keys, aead}`） |
| パス検証 | `core.net.quic.path` | `PathManager`, `PATH_CHALLENGE`/`PATH_RESPONSE`, 増幅防止（anti-amplification） |
| パス MTU 探索 | `core.net.quic.path_mtu` | `PmtuTracker`, `PmtuState`, `BASE_PLPMTU`, `ETHERNET_PLPMTU`, `MAX_PLPMTU` |
| マルチパススケジューリング | `core.net.quic.multipath` | `PathSet`, `PathId`, `PerPathState`, `MultipathScheduler`, `WeightedScheduler`, `LowestRttScheduler` |
| ストリーム状態機械 | `core.net.quic.stream_sm` | `SendStream`, `RecvStream`, `ConnFlowControl` |
| 接続状態機械 | `core.net.quic.connection_sm` | 型付きフェーズ（`Initial` → `Handshake` → `OneRtt` → `Closing` / `Draining`）, `handshake_driver.HandshakeDriver`, `dispatch.CryptoChunk`, `tx`, `rx`, `coalesce`, `retry` |
| ステートレスリセット | `core.net.quic.stateless_reset` | `StatelessResetKey`, `ResetTokenSet`, `build_stateless_reset`, `try_match_stateless_reset` |
| 損失とリカバリ | `core.net.quic.recovery` | `LossDetection`, `RttEstimator`, `PnSpace`, `PnSpaceKind` |
| 輻輳制御 | `core.net.quic.recovery.cc` | `CongestionCtrl` プロトコル + 再エクスポートされた `NewReno`, `Cubic`, `Bbr`（`cc.{new_reno, cubic, bbr}`） |
| 鍵更新 (RFC 9001 §6) | `core.net.quic.key_update` | `KeyUpdateSm`, `KeyUpdateError`, `confidentiality_limit`, `integrity_limit` |
| ペーサー (RFC 9002 §7.7) | `core.net.quic.pacer` | トークンバケット `Pacer`, `PacerDecision` |
| アイドルタイマー (RFC 9000 §10.1) | `core.net.quic.idle_timeout` | `IdleTimeoutTracker`, `TickResult`, `IdleTimeoutError` |
| アドレストークン (RFC 9000 §8.1.3) | `core.net.quic.address_token` | `AddressTokenKey`, `QuicTokenKind`, `TokenPlaintext`, `issue`, `verify` |
| トランスポート / UDP ポンプ | `core.net.quic.transport` | `UdpTransport`, `RealUdpTransport`, `SimNetwork`, `ConnectionPump`, `ServerListener`, `batch_io` |
| 高水準ファサード | `core.net.quic.api` | `QuicClient`, `QuicServer`, `QuicClientOptions`, `QuicApiStream`, `QuicSendStream`, `QuicRecvStream` |
| 可観測性 | `core.net.quic.{stats, stats_prometheus}` | `QuicStats`, `EndpointStats`, `render_connection`, `render_endpoint` |

`WeightedScheduler.next_path(&paths)` は `Maybe<PathId>` を返し、重みに対する過去の選択回数の比率が最も低い適格パスを選択します（同率の場合はパス順に従います）。リタイア済みパスおよび重みがゼロのパスはスキップされ、適格集合が空の場合は `Maybe.None` を返します。

## アーキテクチャ {#architecture}

各接続は、独立したタスクではなく単一のキャンセル対応 `ConnectionPump.run` `loop` + `select`（キャンセル、`sleep_until`、および `UdpRecvFuture` を多重化）内で TX パケット組み立てとペーシング、RX パケット復号とフレームディスパッチ、および損失検出／PTO タイマーを駆動します：

```text
┌─────────────────────── QuicConnectionSm<OneRtt> ───────────────────────────┐
│                                                                             │
│                    ┌─────────────────────┐                                  │
│                    │ 損失検出タイマー     │<─── PTO / OnAck コールバック      │
│                    └──────────┬──────────┘                                  │
│                               v                                             │
│    app writes ──> ┌─────────────────┐   pacing   ┌───────────────┐          │
│                   │  TX: ポンプ      │──────────> │ UdpTransport  │          │
│                   │  - coalesce     │            │ .send(dgram)  │          │
│                   │  - header prot. │            └───────────────┘          │
│                   │  - AEAD seal    │                                       │
│                   │  - build_packet │            ┌───────────────┐          │
│                   └─────────────────┘            │ UdpTransport  │          │
│                                                  │ .recv()       │          │
│                    ┌─────────────────┐           └───────┬───────┘          │
│    app reads <───  │  RX: ポンプ      │<─── datagram ─────┘                  │
│                    │  - header open  │                                      │
│                    │  - AEAD open    │                                      │
│                    │  - frame decode │                                      │
│                    │  - SM dispatch  │                                      │
│                    └────────┬────────┘                                      │
│                             v                                               │
│          Connection SM (型付き) ──> ストリーム FC ──> {MAX_DATA, MAX_STREAM_DATA}│
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

3 つの設計上のコミットメントがすべての層を形作っています：

1. **検査済みプロトコル不変条件** — コンストラクタと状態遷移は ACK 範囲の非交和性（`AckRanges`）、増幅防止制限（パス検証前は `sent <= 3 * received`）、アクティブ CID 上限（`CidPool`）、NewReno 最小輻輳ウィンドウ（`2 * MAX_DATAGRAM_SIZE`）、および RFC 9000 §18.2 トランスポートパラメータ境界を強制します。
2. **型付きフェーズ遷移** — `QuicConnectionSm<S>` は前の状態を消費しながら `Initial`、`Handshake`、`OneRtt`、`Closing`、および `Draining` を遷移するため、ハンドシェイク完了前に 1-RTT フレームを送信することができません。
3. **単一ループのキャンセル** — `ConnectionPump.run` は `CancellationToken` で保護された 1 つの `select` ループ内で TX、RX、およびリカバリタイマーを協調的に駆動するため、シャットダウン時に 3 つすべてがきれいにまとめて停止します。

### ストリーム再構築と CID ローテーション {#stream-reassembly-and-cid-rotation}

- `RecvStream.read()` は、次の未読バイトから始まる連続プレフィックスと、ストリームが最終サイズに達したかどうかを示すフラグを返します。ギャップがあると後続チャンクはバッファリングされたままになり、重複または再送されたフラグメントは各バイトを一度だけ配信します。
- `CidPool.on_new_connection_id(...)` は提案されたリタイアを考慮した上でアクティブ CID 上限を検証し、受理時にはリタイアすべきシーケンスを返し、拒否時にはアクティブ ID とリタイア水位を変更せずに残します。

## プロトコル不変条件 {#protocol-invariants}

モジュールツリー全体で強制される主な RFC 9000 / 9001 / 9002 不変条件：

| 不変条件 | 強制箇所 |
| --- | --- |
| `VERSION_1`、`VERSION_2`、および `VERSION_NEGOTIATION` は互いに異なり、GREASE バージョンは `0x?A?A?A?A` に一致する | `core.net.quic.version` |
| `ConnectionId` 長は厳密に `0..=20` バイトの範囲内 | `core.net.quic.connection_id` |
| `AckRanges` は非重複・狭義降順で、ギャップ ≥ 2 を維持する | `core.net.quic.ack_ranges` |
| 空間ごとのパケット番号割り当ては狭義単調増加（`next_pn > largest_acked_sent`） | `core.net.quic.recovery.pn_space` |
| NewReno 輻輳ウィンドウは `2 * MAX_DATAGRAM_SIZE` 以上を維持する (RFC 9002 §7.2) | `core.net.quic.recovery.cc.new_reno` |
| アクティブなピア CID 数は `active_connection_id_limit` を決して超えない | `core.net.quic.cid_pool` |
| 検証前のサーバー出力は増幅防止を満たす（`sent <= 3 * received`） | `core.net.quic.path` |
| トランスポートパラメータはすべての RFC 9000 §18.2 境界を満たす（`TransportParams.bounds_ok()`） | `core.net.quic.transport_params` |
| アイドルタイムアウト期限は RFC 9000 §10.1 に従って単調に前進する | `core.net.quic.idle_timeout` |

## 高水準クライアント／サーバー API と UDP トランスポート {#high-level-client-server-api-and-udp-transport}

アプリケーションコード向けに、`core.net.quic` は `QuicConfig`、`QuicConnection`、`QuicListener`、および `QuicStream` をエクスポートしています：

```verum
mount core.net.addr.{SocketAddr};
mount core.net.quic.{QuicConfig, QuicConnection, QuicError, ApplicationErrorCode};

async fn quic_echo(peer: &SocketAddr) -> Result<List<Byte>, QuicError> {
    let config = QuicConfig.client(&"example.com")
        .with_alpn(&["echo"])
        .with_initial_max_data(1_048_576_u64);

    let conn = QuicConnection.connect(peer, config).await?;
    let stream = conn.open_bidi_stream().await?;
    stream.write_all(b"ping").await?;
    stream.finish().await?;

    let mut buf: [Byte; 64] = [0; 64];
    let n = stream.read(&mut buf[..]).await?;
    conn.close(ApplicationErrorCode.new(0_u64), &"done").await?;
    Result.Ok(List.from_slice(&buf[..n]))
}
```

さらに `core.net.quic.api` はエンドポイントオプションビルダー（`QuicClientOptions`、`QuicServerOptions`）および分割ストリームハーフ（ストリーム ID を保持する `QuicApiStream.into_halves()` -> `(QuicSendStream, QuicRecvStream)`）を提供します。オプションビルダーは `transport_params()`（クライアント接続ウィンドウ 1 MiB、サーバー接続ウィンドウ 10 MiB）を公開していますが、`core.net.quic.api` の `QuicClient.connect` と `QuicServer.bind` は現在 `Result.Err(...)` を返す未接続のスタブである点に注意してください（`core.net.quic.{QuicConnection, QuicListener}` または `connection_sm` + `RealUdpTransport` / `ServerListener` を使用してください）。

トランスポート層では：

- `RealUdpTransport.bind` は UDP アドレスをバインドし（ポート `0` にバインドすると割り当てられたエフェメラルポートを `local_addr()` が返す）、完全なデータグラム（`bytes()`、`peer_address()`、`ecn()`）を返し、`max_datagram_size()` を超えるデータグラムを `TransportError.TooLarge` で拒否し、`close()` でポートを解放します。`core.net.quic.transport.batch_io` はバッチ UDP インタフェース（`RealBatchUdp`、`BatchCapabilities`）を定義していますが、Linux の `recvmmsg`/`sendmmsg` カーネルフックは現在未接続であり、単一データグラム I/O にフォールバックします。
- `ServerListener.bind` は `receive_one().await` と `accept().await` を介して 1 つの UDP ソケットを着信接続間で多重化し、元の DCID またはサーバーが選択した SCID のいずれか宛てに再送されたクライアント Initial をルーティングします。
- `SimNetwork` は、シミュレーションテスト向けに構成可能なパケット損失を備えた決定論的インメモリデータグラムネットワークを提供します（`with_reorder_rate_bp` は `SimNetwork` に保存されますが、並べ替えおよび遅延シミュレーションは `SimUdpTransport` ではまだ適用されていません）。

:::note{title="動的 TLS 資格情報に関するインタプリタの注意点"}
`ServerListener` 上で最後のサーバーセッションを解放する際、UDP ポートが解放された後にボックス化された TLS 資格情報に対する破棄エラーが報告される場合があります。
:::

## `connection_sm` へのフォールバック {#dropping-down-to-connectionsm}

カスタムデータグラム層または `SimNetwork` と QUIC を統合する場合は `core.net.quic.connection_sm` を使用します。`QuicConnectionSm<S>` は消費型の遷移（`promote_to_handshake`、`promote_to_app`、`close`、`recv_peer_close`）によって進行します。`core.net.quic.connection_sm.handshake_driver.HandshakeDriver` は `receive_crypto_chunk(CryptoChunk.new(space, offset, bytes))` を通じて TLS フラグメントを取り込み（`CryptoChunk` は `core.net.quic.connection_sm.dispatch` にあります）、`completion()` を介して検証済み完了状態を公開します。

| イベントループのステップ | エントリポイント |
| --- | --- |
| 受信パケットのパース | `parse_long_packet` / `parse_short_packet` (`core.net.quic.connection_sm.rx`) |
| 送信フレームのドレイン | `HandshakeDriver.take_outbound()` -> `List<(PnSpaceKind, QuicFrame)>` |
| ハンドシェイク完了の確認 | `HandshakeDriver.handshake_complete() -> Bool` の後、`promote_to_app` |
| パスタイマーの進行 | `path_control.on_timer(pm, now) -> TimerOutcome` |

## 輻輳制御 {#congestion-control}

3 つの制御器はすべて `core.net.quic.recovery.cc.CongestionCtrl` を実装します：

```verum
public type CongestionCtrl is protocol {
    fn on_packet_sent(&mut self, bytes: UInt32);
    fn on_ack_received(&mut self, acked_bytes: UInt32, rtt: Duration, now: Instant);
    fn on_packets_lost(&mut self, lost_bytes: UInt32, now: Instant);
    fn on_pto(&mut self, now: Instant);
    fn window(&self) -> UInt32;
    fn bytes_in_flight(&self) -> UInt32;
    fn should_pace(&self) -> Bool;
    fn pacing_rate(&self) -> UInt64;
};
```

- **`NewReno`** (`core.net.quic.recovery.cc.new_reno`) — RFC 9002 リファレンスアルゴリズム（`connection_sm` のデフォルト）。
- **`Cubic`** (`core.net.quic.recovery.cc.cubic`) — RFC 9438 キュービック増加制御器。
- **`Bbr`** (`core.net.quic.recovery.cc.bbr`) — ウィンドウ付き帯域幅フィルタおよび最小 RTT フィルタを備えた BBR 状態機械（`Startup`、`Drain`、`ProbeBw`、`ProbeRtt`）。

## 可観測性 {#observability}

`core.net.quic.stats` の型付きメトリクス名を用いて、`set_counter`（累積合計）および `set_gauge`（平滑化 RTT などの瞬間値）経由で `QuicStats` を設定します。`EndpointStats.merge_connection` はスナップショット間でカウンタを合算し（同じ累積スナップショットを二重にマージしないよう注意してください）、最新の非ゼロゲージ値を保持します。

```verum
mount core.net.quic.stats.{EndpointStats};
mount core.net.quic.stats_prometheus.{render_endpoint};

fn endpoint_metrics(endpoint: &EndpointStats) -> Text {
    render_endpoint(endpoint)
}
```

エンドポイントサンプルには接続ラベルが付かず、集約された接続サンプルには `conn="aggregate"` が使用されます。

## 詳細解説ページ {#deep-dive-pages}

- [フレーム (RFC 9000 §19)](/ja/docs/stdlib/net/quic/frames) — 全 24 種の `QuicFrame` バリアント、varint エンコーディング、ACK 誘発およびプローブ規則。
- [パケット (RFC 9000 §17)](/ja/docs/stdlib/net/quic/packets) — ロングヘッダ Initial / Handshake / 0-RTT / Retry、ショートヘッダ 1-RTT、Version Negotiation、コアレッシング。
- [暗号処理 (RFC 9001)](/ja/docs/stdlib/net/quic/crypto) — Initial シークレット、AEAD シール／オープン、ヘッダ保護、Retry 整合性タグ、鍵更新。
- [トランスポートパラメータ (RFC 9000 §18)](/ja/docs/stdlib/net/quic/transport-params) — 全パラメータカタログ、境界検証、ワイヤレイアウト。
- [リカバリ (RFC 9002)](/ja/docs/stdlib/net/quic/recovery) — 損失検出、RTT 推定器、PTO バックオフ、NewReno / CUBIC / BBR、ペーシング、PMTU 探索。

## ステータス {#status}

| サブモジュール | ステータス | 適合性スイート |
| --- | --- | --- |
| `core.net.quic`（アンブレラ） | **partial** | [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| `core.net.quic.version` | **stable** | [core-tests/net/quic/version](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/version) |
| `core.net.quic.connection_id` | **stable** | [core-tests/net/quic/connection_id](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/connection_id) |
| `core.net.quic.error` | **stable** | [core-tests/net/quic/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/error) |
| `core.net.quic.frame` | **partial** | [core-tests/net/quic/frame](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/frame) |
| `core.net.quic.{ack_ranges, connection, packet, stream, transport_params, recovery, recovery.rtt, recovery.cc.new_reno, stream_sm, stream_sm.flow_control, crypto.{labels, initial, header_protection, retry}, cid_pool, key_update, lb_cid, multipath, pacer, path, path_mtu, idle_timeout, address_token, stateless_reset, stats, stats_prometheus, transport.{abstraction, batch_io, listener, pump}, api.{client, server, stream}}` & `connection_sm.{coalesce, dispatch, handshake_driver, keys, path_control, retry, rx, state, stream_assembler, tx}` | **partial** | [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| `core.net.quic.connection_sm.aead` | **unverified** | [core-tests/net/quic/connection_sm/aead](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/connection_sm/aead) |

## 関連項目 {#see-also}

- [`core.net.h3` / `core.net.http3`](/ja/docs/stdlib/net/http3/) — QUIC 上に階層化された HTTP/3 および QPACK。
- [`core.net.tls13`](/ja/docs/stdlib/net/tls/) — QUIC `CRYPTO` フレーム内で運ばれる TLS 1.3 ハンドシェイク。
- [`core.net.weft`](/ja/docs/stdlib/net/weft/overview) — QUIC/HTTP/3 エンドポイントを統合する HTTP サーバーフレームワーク。
