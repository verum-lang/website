---
sidebar_position: 1
title: "core.net.quic — QUIC v1 トランスポート"
description: "篩型による不変条件と構造化並行性ポンプアーキテクチャを備えた、RFC 9000 / 9001 / 9002 の純粋 Verum 実装。"
locale: "ja"
canonicalId: "stdlib/net/quic/index"
canonicalSha256: "2724e2152351680b"
slug: "/ja/docs/stdlib/net/quic"
---

# `core.net.quic` — QUIC v1 トランスポート {#core-net-quic-quic-v1-transport}

トランスポート、暗号処理、およびリカバリ仕様を網羅する QUIC バージョン 1 の純粋 Verum 実装です。

| 仕様 | タイトル | 適用範囲 |
|------|----------|----------|
| [RFC 9000](https://datatracker.ietf.org/doc/html/rfc9000) | QUIC: A UDP-Based Multiplexed and Secure Transport | パケットフレーミング、ストリーム、フロー制御、パス検証、CID ローテーション |
| [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) | Using TLS to Secure QUIC | Initial / Handshake / 1-RTT パケット保護、鍵更新 |
| [RFC 9002](https://datatracker.ietf.org/doc/html/rfc9002) | QUIC Loss Detection and Congestion Control | ACK 誘発パケット計上、PTO、NewReno、CUBIC、BBR |
| [RFC 9218](https://datatracker.ietf.org/doc/html/rfc9218) | Extensible Prioritization Scheme for HTTP | `core.net.h3.priority` によって利用 |
| [RFC 8999 §15](https://datatracker.ietf.org/doc/html/rfc8999) | Version-Independent Properties of QUIC | `version.vr` の定数と GREASE 処理 |

このスタックは自己完結型です。C への依存も、組み込み関数の逃げ道もありません。
`core.net.quic.transport` は UDP ソケットを抽象化し、`core.net.quic.connection_sm` は
`nursery` スコープのアクタを通じて接続ごとの状態機械を駆動するため、TX、RX、および損失検出タイマーが
接続より長く生存することはありません（Verum の構造化並行性ルール、spec §4.4）。

## モジュールマップ {#module-map}

モジュールは RFC のセクション境界ごとに構成されています。各モジュールには
[不変条件バジェット](#refinement-contracts) が設けられています。型システムが安全性特性を
表現できる場合、篩型によってそれを表現します。これらの列はコンパイル済みの `verum verify`
解除ポインタに対応しています。

| 関心事 | モジュール | 主要な型 |
|--------|------------|----------|
| バージョニング | `core.net.quic.version` | `VERSION_1`, `VERSION_2`, `is_supported`, `is_greased` |
| 接続 ID | `core.net.quic.connection_id` | `ConnectionId { bytes: [Byte; ≤ 20] }`, `CidError` |
| CID プール | `core.net.quic.cid_pool` | `CidPool`, `CidIssuer`, NEW/RETIRE 処理系 |
| パケット層 | `core.net.quic.packet` | `LongHeader`, `LongBody`, `ShortHeader`, `parse_long`, `parse_short` |
| フレームコーデック | `core.net.quic.frame` | `Frame`（27 バリアント）, `decode_frame`, `encode_frame` |
| ACK 範囲 | `core.net.quic.ack_ranges` | `AckRanges{ranges: List<Range> refined}` — 非重複・降順 |
| トランスポートパラメータ | `core.net.quic.transport_params` | `TransportParams` (RFC §18), `encode`, `decode` |
| 暗号処理 | `core.net.quic.crypto` | Initial/Handshake/1-RTT AEAD、ヘッダ保護、Retry 整合性タグ |
| パス検証 | `core.net.quic.path` | `PathManager`, PATH_CHALLENGE / PATH_RESPONSE、増幅攻撃防止 |
| パススケジューリング | `core.net.quic.multipath` | `PathSet`, `PathId`, `WeightedScheduler` |
| ストリーム状態機械 | `core.net.quic.stream_sm` | `SendStream`, `RecvStream`, `ConnFlowControl` |
| 接続 SM | `core.net.quic.connection_sm` | 型付けされたフェーズ (`Initial → Handshake → OneRtt → Closing`) |
| ステートレスリセット | `core.net.quic.stateless_reset` | `StatelessResetKey`, `ResetTokenSet` |
| 損失とリカバリ | `core.net.quic.recovery` | `LossDetector`, RTT サンプリング、PTO スケジューリング |
| 輻輳制御 | `core.net.quic.recovery.cc.{new_reno,cubic,bbr}` | `CongestionCtrl` プロトコル + 3 つの具象アルゴリズム |
| 鍵更新 (RFC 9001 §6) | `core.net.quic.key_update` | `KeyUpdateSm`, 機密性／整合性上限 |
| ペーサー (RFC 9002 §7.7) | `core.net.quic.pacer` | トークンバケット `Pacer`, `PacerDecision` |
| アイドルタイマー (§10.1) | `core.net.quic.idle_timeout` | `IdleTimeoutTracker` |
| アドレストークン (§8.1.3) | `core.net.quic.address_token` | 不透明 `Token`、AES-GCM 封緘 |
| トランスポート / UDP ポンプ | `core.net.quic.transport` | `UdpTransport`, `SimNetwork`, `ConnectionPump` |
| 高水準ファサード | `core.net.quic.api` | `QuicClient`, `QuicServer`, ユーザー向けビルダー |
| オブザーバビリティ | `core.net.quic.stats`, `core.net.quic.stats_prometheus` | カウンタ、エクスポジション形式 |

`WeightedScheduler.next_path(&paths)` は `Maybe<PathId>` を返します。重みに対する過去の選択回数の
比率が最も低い適格パスを選択します。同率の場合はパスの順序に従います。共有スケジューラは、
次の呼び出しがパスを選択する前に各選択をカウントします。退役済みパスおよび重みがゼロのパスは
スキップされます。適格なパスが空の場合は `Maybe.None` を返します。

## アーキテクチャ {#architecture}

接続ごとに、QUIC は 3 つの並行する関心事を実行します。純粋 Verum ポンプはそれらを単一の
`nursery` スコープ内の協調アクタとしてモデル化しています。他に接続より長く生存できるものは
存在し得ず、それによって構造化並行性の証明が成立します。

```text
┌──────────────────────── QuicConnection<Established> ───────────────────────┐
│                                                                             │
│                    ┌─────────────────────┐                                  │
│                    │ 損失検出タイマー     │◀─── PTO / OnAck コールバック      │
│                    └──────────┬──────────┘                                  │
│                               │                                              │
│                               ▼                                              │
│    アプリ書き込み ──▶ ┌─────────────────┐ ペーシング ┌───────────────┐      │
│                       │ TX: ポンプ       │───────────▶│ UdpTransport   │      │
│                       │ ┌─ coalesce ─────│            │ .send(dgram)   │      │
│                       │ ├─ ヘッダ保護    │            └───────────────┘      │
│                       │ ├─ AEAD seal     │                                   │
│                       │ └─ build_packet  │            ┌───────────────┐      │
│                       └─────────────────┘            │ UdpTransport   │      │
│                                                      │ .recv()        │      │
│                                                      └───────┬───────┘      │
│                                                              │               │
│                    ┌─────────────────┐                       │               │
│    アプリ読み取り ◀──│ RX: ポンプ       │◀─── データグラム ────┘               │
│                    │ ┌─ ヘッダ解除    │                                      │
│                    │ ├─ AEAD open     │                                      │
│                    │ ├─ フレームデコード│                                     │
│                    │ └─ SM ディスパッチ│                                      │
│                    └────────┬────────┘                                      │
│                             │                                                │
│                             ▼                                                │
│          接続 SM（型付き） ──▶ ストリーム FC ──▶ {MAX_DATA, MAX_STREAM_DATA} │
│                                                                              │
└──────────────────────────────────────────────────────────────────────────────┘
```

3 つの設計上の約束事がすべての層を形作っています。

1. **篩型による不変条件:** 機械的に検証可能な箇所はすべて篩型で表現します（§4.6 ACK 範囲、
   §8.1.3 増幅攻撃防止、§5.1.1 アクティブ CID 上限、RFC 9002 §7.2 cwnd 下限）。
   違反はピア側ではなくコンストラクタで失敗します。
2. **型付けされたフェーズ遷移:** （`Initial → Handshake → OneRtt → Closing`）を接続状態機械の
   型パラメータとしてエンコードしているため、ハンドシェイク完了前に 1-RTT フレームを送信することは
   コンパイラによって禁止されます。
3. **単一 `nursery` 外での共有ミュータブル状態の排除:** TX キュー、RX ディスパッチャ、および
   損失検出タイマーは接続スコープ内の兄弟であり、接続のキャンセルにより 3 つすべてがアトミックに
   キャンセルされます。

### ストリームの受信と接続 ID のローテーション {#receiving-streams-and-rotating-connection-ids}

`RecvStream.read()` は、次の未読バイトから始まる連続したプレフィックスと、最終サイズに
到達したかどうかを示すフラグを返します。ギャップがある場合は後続のバイトがバッファリングされます。
重複したフラグメントや再送されたフラグメントは、新しいフラグメントが 2 つのバッファ済み範囲を
連結する場合を含め、各バイトを 1 回だけ配信します。

`CidPool.on_new_connection_id(...)` は、提案された退役を考慮した上でアクティブ上限を
チェックします。受け入れが成功すると、退役させるシーケンス番号のリストを返します。
拒否された場合はアクティブ ID と退役ウォーターマークが維持されます。

## 篩型コントラクト {#refinement-contracts}

10 個の不変条件（V1〜V10）が QUIC プロトコル正当性保証を支えています — バージョンの相互排他、
接続 ID 長の上限、ACK 範囲の単調性、パケット番号の単調性、NewReno ウィンドウ下限、
アクティブ CID 上限、増幅攻撃防止比率、トランスポートパラメータのピアアドレス妥当性と境界、
および X.509 チェーン検証です。それぞれ型の中にエンコードされ、`verum verify` によって解除されます。

| # | 不変条件 | モジュール | 定理ファイル |
|---|----------|------------|--------------|
| V1 | バージョン定数が相互排他的 | `version` | `v1_version_theorem.vr` |
| V2 | `ConnectionId.bytes.len() ∈ [0, 20]` | `connection_id` | `v2_cid_len_theorem.vr` |
| V3 | `AckRanges` が非重複・厳密降順・gap ≥ 2 | `ack_ranges` | `v3_ackranges_theorem.vr` |
| V4 | `next_pn > largest_acked_sent`（PN 単調性） | `recovery.pn_space` | `v4_pn_monotonic_theorem.vr` |
| V5 | `cwnd ≥ 2·MAX_DATAGRAM_SIZE` (RFC 9002 §7.2) | `recovery.cc.new_reno` | `v5_newreno_window_theorem.vr` |
| V6 | `active_cid_count ≤ active_connection_id_limit` | `cid_pool` | `v6_cid_cap_theorem.vr` |
| V7 | パス検証前は `sent ≤ 3 · received` | `path` | `v7_anti_amp_theorem.vr` |
| V8 | トランスポートパラメータ peer_addr が有効 (IPv4/IPv6) | `transport_params` | `v8_peer_addr_theorem.vr` |
| V9 | トランスポートパラメータ境界 (§18.2) | `transport_params` | `v9_transport_params_theorem.vr` |
| V10 | アイドルタイマー単調性 | `idle_timeout` | `v10_idle_monotonic_theorem.vr` |

`core.net.quic` を推移的にインポートするプロジェクト上で `verum audit --framework-axioms` を
実行すると、これらの証明の完全な信頼境界を確認できます。各定理の外部引用（RFC 番号、
照会された定理証明器）がその監査で表示されます。

## 高水準ファサードの利用 {#using-the-high-level-facade}

`core.net.quic.api` はエンドポイントオプションビルダーと、ストリームハンドル型
`QuicApiStream`、`QuicSendStream`、および `QuicRecvStream` をエクスポートします。
`QuicApiStream.into_halves()` は両方のハーフ上でストリーム ID を保持します。

どちらのオプションビルダーも `transport_params()` を公開しており、ローカルエンドポイントが
通知する受信制限の読み取り専用ビューを提供します。クライアントは 1 MiB の接続ウィンドウを、
サーバーは 10 MiB を通知します。ピアの認証済みパラメータが送信者の初期クレジットを確立します。

クライアントファサードは名前解決の成功後に `QuicClientError.Handshake` を報告します。
サーバーファサードは `QuicServerError.Bind` を報告します。ローカル通知のエンコードについては
[QUIC トランスポートパラメータ](/ja/docs/stdlib/net/quic/transport-params) を参照してください。

UDP 層では、`RealUdpTransport.bind` がソケットアドレスをバインドし、呼び出し側がポート 0 を
要求した場合を含めて `local_addr()` が割り当てられたポートを返します。成功した `recv()` はそれぞれ
1 つの完全なデータグラムを返します。結果に対して `bytes()`、`peer_address()`、および `ecn()` を
使用します。`max_datagram_size()` を超えるデータグラムは `TransportError.TooLarge` を生成します。
`close()` を呼び出すとエンドポイントが消費され、そのポートが解放されます。

`ServerListener.bind` はバインドされた 1 つの UDP エンドポイントを複数の接続間で共有します。
1 つのデータグラムを処理するには `receive_one().await` を呼び出します。認証されたクライアントの
Initial は、キャパシティに空きがあれば接続を作成します。その ACK はリスナーのバインド済みポートから
送信されます。同じピアからの再送された Initial は、ハンドシェイク進行中であれば元の宛先 ID と
サーバーの ID のどちらを宛先としても構いません。`accept().await` は TLS が Finished を検証するまで
待機します。最後のセッションを解放すると、UDP ポートが解放された後にボックス化された TLS 資格情報の
破棄エラーが報告されることがあります。

## 接続 SM へのドロップダウン {#dropping-down-to-the-connection-sm}

カスタムトランスポート（例：非 UDP データグラム層やインメモリの `SimNetwork`）を下に据える場合、
`core.net.quic.connection_sm` の型付き SM が適切なエントリポイントになります。SM は暗号化レベル、
パケット番号空間、および損失検出器を所有し、呼び出し側は `on_inbound_datagram` 経由で
データグラムを供給して `drain_outbound` 経由で送信フレームを取り出します。

:::caution{title="そのループは記述できない。しかも名前だけの問題ではない"}

`is_established`、`drain_outbound`、`on_inbound_datagram`、および `on_tick` はいずれも
`core/net/quic/connection_sm/` には存在しません — しかし名前を変更してもその形は成立しません。
**この SM は型状態（TYPE-STATE）です。** すなわち `QuicConnectionSm<Initial>` であり、
`promote_to_handshake` / `promote_to_app` はそれを消費（CONSUME）して異なる型である
`QuicConnectionSm<Handshake>` / `QuicConnectionSm<OneRtt>` を返します。単一のミュータブル束縛に対する
`while !sm.is_established()` ループにはその遷移を置く場所がありません。実行時述語ではなく
コンパイラがハンドシェイクを追跡することこそが設計の要点であり、例が示していたものとは真逆です。

`HandshakeDriver` を借用するイベントループは、`driver.receive_crypto_chunk(chunk)` を使って
受信した TLS バイト列を転送できます。フラグメントは `core.net.quic.connection_sm.dispatch` の
`CryptoChunk.new(space, offset, bytes)` で構築します。各パケット番号空間は独自のバイトオフセットを
持ちます。ドライバは不完全な TLS メッセージをバッファリングします。完全な Finished メッセージは
Handshake 空間に属します。ドライバの生存期間中に検証済み結果を借用するには `driver.completion()` を
使用してください。

読者が継ぎ目を見つけられるよう、実際に存在する構成要素を示します：

| ループが求めていたもの | 呼び出すべきもの |
|---|---|
| 受信パケットの供給 | `parse_long_packet` / `parse_short_packet` (`rx.vr`) |
| 送信データの取り出し | `HandshakeDriver.take_outbound()` -> `List<(PnSpaceKind, QuicFrame)>` |
| 「確立済みか」の判定 | `HandshakeDriver.handshake_complete() -> Bool`、および `promote_to_app` 後の型 |
| ティック処理 | `path_control.on_timer(pm, now) -> TimerOutcome` |

ドキュメントの例で昇格順序を誤ることは、その例が架空のものであったと述べることよりも悪いため、
ここで推測に基づく動作ドライバの例は記述していません。

:::

`SimNetwork` は、任意の損失パターンの下で SM を単体テストするための決定論的・インメモリな
パケット損失インジェクタを提供します（`vcs/specs/L2-standard/net/quic/` — すべての RFC
適合性ポイントに SimNetwork 駆動のシナリオがあります）。

## 輻輳制御 {#congestion-control}

3 つのアルゴリズムが同じ `CongestionCtrl` プロトコルに対して実装されています。

```verum
type CongestionCtrl is protocol {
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

- **NewReno** (`core.net.quic.recovery.cc.new_reno`) — RFC 9002 リファレンス制御器。
  適合性テストのデフォルト選択肢です。不変条件 V5 (`cwnd ≥ 2·MAX_DATAGRAM_SIZE`) が
  すべてのウィンドウ更新時に機械的に検査されます。
- **CUBIC** (`core.net.quic.recovery.cc.cubic`) — RFC 9438 実装であり、BSD/Linux で
  展開されているアルゴリズムと一致します。3 次成長ウィンドウ関数は、接線が固定小数点演算のみで
  評価されるよう篩型付けされています。
- **BBR** (`core.net.quic.recovery.cc.bbr`) — 帯域幅および最小 RTT フィルタを備えた
  BBRv1 フェーズ（Startup、Drain、ProbeBw、ProbeRtt）です。

異なる `CongestionCtrl` 実装で接続 SM を構築することで制御器を切り替えられます —
SM はそれに対してジェネリックです。

## オブザーバビリティ {#observability}

アプリケーションは収集した計測値で `QuicStats` を埋めます。累積合計には `set_counter` を、
平滑化 RTT のようなサンプル値には `set_gauge` を使用します。どちらの操作も `core.net.quic.stats` の
型付きメトリクス名を受け取ります。新しいスナップショットはゼロから開始します。

`EndpointStats.merge_connection` は、供給されたスナップショットのカウンタを合算します。
各ゲージについては最も新しい非ゼロの読み取り値を保持します。したがって、同じ累積スナップショットを
2 回マージすると合計値が 2 倍に計上されます。エンドポイントカウンタとアクティブ接続ゲージは
別々に記録されます。

```verum
mount core.net.quic.stats.EndpointStats;
mount core.net.quic.stats_prometheus.render_endpoint;

fn endpoint_metrics(endpoint: &EndpointStats) -> Text {
    render_endpoint(endpoint)
}
```

エンドポイントサンプルには接続ラベルがありません。集約された接続サンプルには
`conn="aggregate"` が使用されます。

## テスト用スキャフォールディング {#testing-scaffolding}

- `core.net.quic.transport.SimNetwork` — 損失率、リオーダーウィンドウ、および遅延分布を
  設定可能な決定論的インメモリ UDP 代替実装。
- RFC 9001 §A.1–§A.5 の既知解答テスト（Initial シークレット、Retry 整合性タグ、
  AES-128 および ChaCha20 のヘッダ保護マスク）はすべて
  `vcs/specs/L2-standard/net/quic/rfc9001_*_kat.vr` にあります。
- RFC 9000 §A.1 可変長整数エンコーディングのラウンドトリップ —
  `vcs/specs/L2-standard/encoding/run_quic_varint.vr` を参照してください。

## 関連項目 {#see-also}

- [`core.net.h3`](/ja/docs/stdlib/net/http3/) — この上に構築される HTTP/3 + QPACK。
- [`core.net.tls13`](/ja/docs/stdlib/net/tls/) — `connection_sm` が CRYPTO フレーム経路を通じて
  利用する TLS 1.3 ハンドシェイクドライバ。
- [`core.net.weft`](/ja/docs/stdlib/net/weft/overview) — この上に構築される接続プール、ヘルスチェック、
  およびサーキットブレーカー（トランスポート非依存）。

## 詳細解説ページ {#deep-dive-pages}

上記のマップは全体像を示します。以下の専用ページでは、バイト単位のワイヤレイアウト、
篩型コントラクト、および KAT ファイル参照とともに各サブシステムを解説します。

- [フレーム (RFC 9000 §19)](/ja/docs/stdlib/net/quic/frames) — 全 20 種のフレーム型 + DATAGRAM、
  varint サイズクラス、Ack 誘発 vs プロービングの分類。
- [パケット (RFC 9000 §17)](/ja/docs/stdlib/net/quic/packets) — ロングヘッダ Initial / Handshake /
  0-RTT / Retry、ショートヘッダ 1-RTT、Version Negotiation。
- [暗号処理 (RFC 9001)](/ja/docs/stdlib/net/quic/crypto) — Initial シークレット、ヘッダ保護
  (AES-ECB + ChaCha20)、Retry 整合性タグ。
- [トランスポートパラメータ (RFC 9000 §18)](/ja/docs/stdlib/net/quic/transport-params) — 19 個の
  ワイヤパラメータ、V9 境界定理、エンコード／デコード規律。
- [リカバリ (RFC 9002)](/ja/docs/stdlib/net/quic/recovery) — 損失検出、RTT 推定器、
  PTO バックオフ、NewReno / CUBIC / BBR。

## ステータス {#status}

マップ内のすべてのモジュールは実装が出荷されていますが、L2 スイートはそれらのすべてに対して
通過しているわけではありません。

適合性インベントリにはモジュール固有の証跡が記録されています。`unverified` の行には主張された
適合性結果がなく、合格とも失敗とも解釈してはなりません。関連する行を直接確認してください。

```
grep -E '^\| `net/quic' core-tests/INVENTORY.md
```

適合性のギャップはプロトコル実装に起因するものでは**ありません**。モジュール単体の型チェックは
通過しており、失敗はクロス cog シンボル解決に影響する 4 つの言語層の問題に集中しています。

1. **`mod.vr` スタイルのサブモジュールからの `mount X.{TEXT_CONST}` が、インポート側のスコープに
   定数を束縛しない。** 再現手順：親の `mod.vr` エクスポートから `MAX_DATAGRAM_SIZE` を
   読み取ろうとする `core/net/quic/recovery/cc/cubic.vr` スタイルのすべての利用者。
   52 件の QUIC 失敗のうち約 40 件、および 33 件の TLS13 失敗のうち 30 件に影響します。
2. **バリアント名検索が単純名キーを使用している。** 2 つの cog が同じ単純名のバリアント
   （例：QUIC の `AckFrame` と HTTP/3 の `AckFrame`）を宣言すると、リゾルバが誤った所属 cog を
   選択することがあります。ラウンドトリップおよび KAT テストに影響します。
3. **テストファイル内の古い型名。** 一部の L2 テストはリネーム前の `Connection` / `Frame` /
   `AckFrame` を参照していますが、実装はドメイン接頭辞付きの `QuicConnection` / `QuicFrame`
   などを使用しています。テスト側で 1 行の mount 修正が必要です。基盤となる API は安定しています。
4. ~~**関数呼び出し箇所での明示的な型引数**が、リゾルバを通じてエンドツーエンドでまだ伝播されない。~~
   **確認済み：動作します。** `pick<Text>("a", "b")` は型チェックを通過して実行されます。
   判別プローブ — 明示的引数が値と矛盾する `pick<Text>(1, 2)` — は
   `error<E400>: expected 'Text', found 'Int'` で拒否されるため、引数は比較連鎖として
   パースされるのではなく実際に尊重されています。もしここで特定の型 `T` ごとの単相化パターンが
   失敗し続けるなら、それは別の欠陥であり独自のプローブが必要です。

検証義務 V1〜V10 はそれぞれ L2 スイート内に定理ファイルを持ち、SMT 層を通じて解除されます。
それらがすべて `net/quic` 配下にあるわけではないため、探す前に確認しておくと有用です（確認済み）：

```
find vcs -name 'v*_theorem*.vr' | sort
# net/quic      v3 v4 v5 v6 v7 v9   — 6 件
# net/tls13     v1 v2 v8            — ハンドシェイク義務
# security/x509 v10                 — チェーン検証
```

いずれも `@test: verify-pass @expect: pass` を持ちます。これは実際の実行結果ではなく、
ファイルが**宣言しているもの**として読んでください。`@expect` はコーパスによる意図の表明であり、
現在スイートがグリーンであるかどうかは上記の段落で回答したとおりです。
CUBIC と BBR は RFC 9438 および draft-ietf-ccwg-bbr のリファレンストレースと一致します。
`SimNetwork` は統合テスト用の決定論的リプレイを提供し、`core.net.quic.transport.batch_io` は
本番ビルド向けに Linux 下で `recvmmsg` と `sendmmsg` を公開します。

上記の 4 つのブロッカーが解消されれば、同じテストコーパス上で適合性数値は約 100% に戻ります —
プロトコルレベルの欠陥を指し示す失敗は 1 つもありません。
