---
sidebar_position: 5
title: "リスナー — accept ループ、2フェーズシャットダウン、SO_REUSEPORT"
description: "共有 accept ループを備えた TCP リスナー、プレーン HTTP/1.1 および TLS バリアント向けの ConnectionRunner プロトコル、グレースフルドレインとハードストップ、コネクション単位のタスク分離、同時接続数バジェットの強制。"
status: partial
status_detail: "core-tests/net/weft/listener はインタプリタ下で通過し、ListenerConfig ビルダー、ConnectionLimiter の RAII ドロップ解放、および PerIpLimiter 上限をカバーしています。完全なネイティブソケットサービングおよびグレースフルシャットダウンには個別の検証が必要です。"
locale: "ja"
canonicalId: "stdlib/net/weft/listener"
canonicalSha256: "3fe75b77d41f3cd1"
slug: "/ja/docs/stdlib/net/weft/listener"
---

# `core.net.weft.listener` {#core-net-weft-listener}

リスナーはバインドおよび accept のライフサイクルを管理します。コネクションごとの振る舞いは `ConnectionRunner` プロトコルを通じて差し替え可能であるため、単一の accept ループによってプレーン TCP（`Server<H>.serve()`）、TLS 終端（`TlsHttp1Runner<H>` 経由の `Server<H>.serve_tls(tls)`）、および事前知識ベースの HTTP/2 クリアテキスト（`Http2cRunner<H>` 経由の `Server<H>.serve_h2c(limits)`）の各バリアントをコード重複なく駆動できます。

ソース: `core/net/weft/listener.vr`。

## クイックスタート {#quick-start}

グレースフルドレインのタイミング、`SO_REUSEPORT`、および IP あたりの同時接続数上限を指定して `ListenerConfig` を構成します：

```verum
mount core.net.weft.listener.{ListenerConfig};

fn main() {
    let cfg = ListenerConfig.default()
        .with_drain_grace_ms(15_000)
        .with_reuseport(true)
        .with_per_ip_max(50);
    assert_eq(cfg.max_connections(), 10_000);
    print(f"weft listener ok: max_conn={cfg.max_connections()}\n");
}
```

## API サマリー {#api-summary}

| シンボル | 役割 | 主な振る舞い |
|---|---|---|
| `ListenerConfig` | accept ループおよびドレイン設定 | `default()` は最大 10,000 接続、30 秒のドレイン猶予、IP あたり 100 接続の上限を設定し、ビルダー `with_drain_grace_ms`、`with_reuseport`、`with_per_ip_max`、`with_io_uring_strategy` を備えます。 |
| `ConnectionRunner` | 差し替え可能な接続単位プロトコル | `run(&self, stream, peer)` が accept された接続を駆動し、バジェット枯渇時には `refuse_overloaded(&self, stream)` が接続を拒否します。 |
| `PlainHttp1Runner<H>` / `TlsHttp1Runner<H>` / `Http2cRunner<H>` | 組み込みプロトコルランナー | 平文 HTTP/1.1（過負荷時は 1 秒制限付きの `503` ライタをスポーン）、TLS 終端 HTTP/1.1、および事前知識ベースの h2c スキャフォールド（現在は `501 Not Implemented` を返します）です。 |
| `ConnectionLimiter` / `affine ConnectionTicket` / `PerIpLimiter` | 同時実行バジェットプリミティブ | ドロップ時に RAII 解放されるグローバルおよび IP あたりのアクティブ接続カウンタです。 |

:::caution{title="リスナーおよびシャットダウンのカバー範囲"}

焦点を絞ったインタプリタ制御およびネイティブ制御では、`Shared<AtomicBool>` と `Shared<AtomicInt>` を通じて格納された値が保持されます。これらのアトミックチェックは、完全なリスナー、キャンセル、またはシャットダウンのライフサイクルを確立するものではありません。

インタプリタの HTTP 制御はバイナリレスポンス、ヘッダデッドライン、および読み取り前のキャンセルをカバーしています。ミューテックスガードのライフタイムは未完成のままであり、ネイティブのキャンセル伝播およびエンドツーエンドのサービングには別途検証が必要です。以下の API はこれらの制限に従う契約として扱ってください。[非同期バックエンドのカバー範囲](/ja/docs/stdlib/async#backend-coverage)および[ガードライフタイム](/ja/docs/language/async-concurrency#mutex-rwlock)を参照してください。
:::

## `ListenerConfig` {#listenerconfig}

`ListenerConfig.default()` は、10,000接続の上限、デフォルトの HTTP/1 コネクション設定、30秒のドレイン猶予期間、および IP あたり100接続の上限を使用します。`max_connections()` は設定された接続上限を読み取ります。

`WeftApp` では、`with_max_connections(n)`、`with_connection_config(cfg)`、および `with_listener_config(cfg)` が接続バジェットとコネクションごとの設定を構成します（`listener_config()` は結果の設定を借用します）。`ListenerConfig` では、`with_drain_grace_ms`、`with_reuseport`、`with_per_ip_max`、および `with_io_uring_strategy` がグレースフルシャットダウン、ポート共有、ピアあたりの上限、および Linux accept 戦略の選択を設定します。

## `ConnectionRunner` — 差し替え可能なコネクション単位の戦略 {#connectionrunner-pluggable-per-connection-strategy}

```verum
public type ConnectionRunner is protocol {
    /// accept された1本のコネクションを完了まで駆動します。ストリームを所有します。
    async fn run(&self, stream: TcpStream, peer: SocketAddr);

    /// リスナーレベルのバジェットが枯渇したためコネクションを拒否します。
    /// accept ループ内で同期的に呼び出され、スポーンされたタスクではなく
    /// accept タスク上で実行されます。
    async fn refuse_overloaded(&self, stream: TcpStream);
};
```

実装型は以下を決定します。

- ソケットを TLS やその他のトランスポートでラップするかどうか、
- どのプロトコルを使用するか（HTTP/1.1、ALPN 経由の HTTP/2、WebSocket）、
- 過負荷により拒否されたクライアントに何を返すか。

標準ライブラリには HTTP/1.1 の 2 つの実装型が含まれています。

- `PlainHttp1Runner<H>` — 平文 HTTP/1.1。最小限の `503 Service Unavailable` を返して過負荷接続を拒否します。
- `TlsHttp1Runner<H>` — HTTP/1.1 の前にストリームを TLS でラップします。過負荷ソケットは平文を話せないため、静かにドロップします。

さらに、事前知識ベースの HTTP/2 クリアテキスト接続用の `Http2cRunner<H>` もあります（24 バイトの HTTP/2 クライアントプリフェイスを直接読み取ります。現在は `app` をディスパッチせずに `501 Not Implemented` を返すスキャフォールドです）。

### `PlainHttp1Runner<H>` {#plainhttp1runner}

```verum
public type PlainHttp1Runner<H> is {
    app: Shared<H>,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
    connection_cfg: ConnectionConfig,
};

implement<H: Handler + Send + Sync + 'static> PlainHttp1Runner<H> {
    public fn new(
        app: Shared<H>,
        token: CancellationToken,
        draining: Shared<AtomicBool>,
        connection_cfg: ConnectionConfig,
    ) -> PlainHttp1Runner<H>;
}
```

`PlainHttp1Runner<H>` は `ConnectionRunner`、`Clone`、および（`H: Send + Sync` の場合に）`Send` と `Sync` を実装します。`run` は `core.net.weft.connection` の `serve_http1` を呼び出します。`refuse_overloaded` は 1,000 ms のタイムアウトを持つデタッチされたタスクをスポーンし、新しい accept を停滞させることなく固定の `503 Service Unavailable` レスポンスを書き込みます。

## `accept_loop` — すべての Weft サーババリアントに共通するコア {#acceptloop-shared-core-for-every-weft-server-variant}

```verum
public async fn accept_loop<R: ConnectionRunner + Clone + Send + Sync + 'static>(
    listener: TcpListener,
    config: ListenerConfig,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
    runner: R,
) -> Result<(), Text>;
```

ランナーに対してジェネリックであり、単相化（モノモーフィゼーション）によるゼロコスト多態性を実現しているため、ホットパス上にボックス化されたプロトコルオブジェクトは存在しません。ループは次の手順を実行します。

1. キャンセルトークンを確認し、キャンセルされていれば終了します。
2. `draining` フラグを確認し、ドレインが要求されていれば終了します。
3. `listener.accept_cancellable(&token)` を呼び出します。キャンセル以外のエラー（`EMFILE` など）が発生した場合は 10 ms スリープしてからリトライします。
4. 成功すると、accept ループは自身のマップからピアを検索してピア単位のスロットを取得し、次にグローバル接続スロットを取得します。拒否されたコネクションは `runner.refuse_overloaded` へ渡されます。
5. コネクションタスクはチケットとハンドラを共有するランナーを受け取ります。チケットをドロップするとカウンタが解放されます。ピアマップは accept ループ内に留まります。

ループ終了後はドレインを行い、利用可能なコネクションが完了するまで最大 `drain_grace_ms` まで待機します（50 ms ティックのポーリングベース）。

## `Server<H>` — プレーン TCP HTTP/1.1 サーバ {#server-plain-tcp-http-1-1-server}

```verum
public type Server<H> is {
    listener: TcpListener,
    app: Shared<H>,
    config: ListenerConfig,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
};

implement<H: Handler + Send + Sync + 'static> Server<H> {
    /// TCP リスナーをバインドし、指定されたハンドラでラップします。
    /// config.reuseport を尊重します。
    public fn bind(addr: Text, app: H, config: ListenerConfig)
        -> Result<Server<H>, Text>

    public fn local_addr(&self) -> Result<SocketAddr, Text>
    public fn shutdown_token(&self) -> CancellationToken
    public fn drain_handle(&self) -> Shared<AtomicBool>

    /// グレースフルドレイン: 新規接続の受け入れを停止し、
    /// keep-alive 接続に対して次のレスポンスで `Connection: close` を付与するよう通知します。
    public fn begin_drain(&self)

    /// 完全シャットダウン: ドレインに加えてトークンをキャンセルします。実行中のハンドラは
    /// 次の await ポイントでキャンセルを検知します。
    public fn shutdown(&self)

    /// トークンが発火するかリスナーがドレインを完了するまで平文 HTTP/1.1 を実行します。
    public async fn serve(self) -> Result<(), Text>

    /// `TlsHttp1Runner<H>` を使用して TLS 終端 HTTP/1.1 を実行します。
    public async fn serve_tls(self, tls: TlsConfig) -> Result<(), Text>

    /// `Http2cRunner<H>` を使用して事前知識ベースの HTTP/2 クリアテキストを実行します。
    public async fn serve_h2c(self, limits: Http2Limits) -> Result<(), Text>
}
```

## WebSocket コネクション {#websocket-connections}

`WsServer.bind(addr, handler, listener_cfg, ws_cfg)` は1つのハンドラの所有権を取得します。accept された各コネクションは自身の `WsSession` をそのハンドラの `on_connect` メソッドに渡します。したがって、ハンドラ内に格納されたカウンタはそのサーバで処理されたすべてのセッションを観測します。ハンドラ型は `WsHandler`、`Send`、および `Sync` を実装し、`'static` を満たす必要があります。`Clone` 実装を持たない状態を保持することもできます。

## 2フェーズシャットダウン {#two-phase-shutdown}

ステージ 1 — `begin_drain()`:

- `draining` フラグが `true` に反転します。
- accept ループは各反復の先頭でフラグを確認し、ループを抜けます。
- 既存の keep-alive コネクションは次の HTTP/1.1 メッセージでフラグを検知し、レスポンスに `Connection: close` を付与するため、クライアントはあと1往復した後にクリーンに切断します。

ステージ 2 — `shutdown()`:

- `begin_drain()` を呼び出します。
- キャンセルトークンをキャンセルします。
- すでに実行中のコネクションタスクは、クローンされたリスナートークン経由で、キャンセル対応の次の `.await` ポイントにてキャンセルを観測します。
- 最大 `drain_grace_ms` まで（50 ms 間隔で）ポーリングした後、デタッチされたコネクションタスクがまだ終了していなくても `accept_loop` は `Result.Ok(())` を返します。

これら2つのフェーズにより、運用者はソフトドレイン（新規接続を受け付けず、処理中の接続を完了させる）とハードストップ（猶予期間付きですべてをキャンセルする）を選択できます。

## `SO_REUSEPORT` による Blue/Green ハンドオフ {#soreuseport-blue-green-handoff}

`.with_reuseport(true)` で構成されている場合（`ListenerConfig.reuseport` はプライベートです）、`ListenerConfig.bind_listener` は `TcpListener.bind_reuseport` を経由してバインドを行い、複数のプロセスが同じポートにバインドできるようになります。パターンは次のとおりです。

1. 新しいプロセスが `reuseport: true` で起動します。旧プロセスと新プロセスの両方が同時に accept を行います。
2. 新しいプロセスが準備完了を通知し、旧プロセスがドレインを開始します。
3. 旧プロセスがすべての処理中接続をドレインした後、終了します。
4. 新しいプロセスがポートを完全に所有します。

コネクションのドロップもリスナーの空白時間もゼロです。

QUIC / UDP の場合、類似のパターンでは eBPF コネクション ID ルータを使用して、既存の QUIC コネクションが旧プロセスに着地し続ける一方で、新規コネクションが新プロセスに向かうようにします。QUIC 向けのこの eBPF コネクション ID ルーティング支援は未実装です。

## キャンセル伝播 {#cancellation-propagation}

コネクションの生存期間は以下の要素によって制限されます。

- リスナーレベルのキャンセルトークン（`shutdown()`）、
- `serve_http1` 内の `read_until` によって強制されるコネクション単位の `ConnectionConfig.idle_deadline_ms`、
- リクエスト単位の `TimeoutLayer.ms(N)`、
- プロトコルレベルのエラー（RST、GOAWAY）。

リスナーのトークンはスポーンされたすべてのコネクションタスクにクローンされます。リスナーレベルのトークンがキャンセルされると、待機中のすべてのコネクションは次の `.await`（`read_cancellable`、`write_cancellable`、チャネル受信、タイマー待機）でそれを検知します — すべてがトークンを確認します。これらは意図された伝播境界であり、完全なネイティブのシャットダウンおよびクリーンアップの正当性は引き続き上記のカバー範囲の制限に従います。

## 既知の制限事項 {#known-limitations}

- 焦点を絞ったアトミックおよびインタプリタの HTTP 制御は、完全なネイティブサービングやシャットダウンの正当性を確立するものではありません（上記の注意書きを参照してください）。
- Linux 上での `io_uring` マルチショット accept、登録済み固定バッファ、およびゼロコピー送信には追加のカーネル組込み関数が必要です。
- ドロップゼロの Blue/Green UDP/QUIC 再起動に向けた eBPF コネクション ID ルーティングは未実装です。

## 関連ドキュメント {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [コネクション — HTTP/1.1 パイプライン](./connection)
- [WeftApp](./overview)
