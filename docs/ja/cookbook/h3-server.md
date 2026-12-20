---
title: HTTP/3 サーバー
description: UDP エンドポイントをバインドし、コールバックまたは非同期 HTTP/3 ハンドラでリクエストを処理します。
locale: "ja"
canonicalId: "cookbook/h3-server"
canonicalSha256: "898344ed1a062135"
slug: "/ja/docs/cookbook/h3-server"
---

# HTTP/3 サーバー {#http-3-server}

## UDP エンドポイントのバインド {#bind-a-udp-endpoint}

証明書チェーンと所有権を持つ署名者（signer）を `ServerOptions.from_cert` に渡します。バインドするとソケットが開きます。次の関数は、OS に利用可能なローカルポートを割り当てさせ、戻る前にそのポートを解放します。

```verum
mount core.net.h3.server.{H3Server, H3ServerError, ServerOptions};

async fn bound_port(options: ServerOptions) -> Result<Int, H3ServerError> {
    let address: Text = "127.0.0.1:0";
    let server = H3Server.bind(&address, options).await?;
    let port = server.local_addr().port();
    server.close().await?;
    Result.Ok(port)
}
```

## リクエストの処理 {#serve-a-request}

完了したリクエストを処理するには、コールバックを `run` に渡します。各レスポンスは対応するリクエストストリームに返されます。このコールバックは、リクエストボディをステータス `200` のレスポンスへそのまま転送します。

```verum
mount core.net.h3.{H3Request, H3Response};

pure fn echo(request: H3Request) -> H3Response {
    let (_, _, _, _, _, body) = request.into_parts();
    H3Response.ok(body)
}
```

バインド後、ミュータブルなサーバーに対して `server.run(echo).await` を呼び出します。`left` と `right` を含む 2 つの並行 POST リクエストは、それぞれのストリーム上で同じバイト列を受け取ります。

非同期処理を行うには、`H3Handler.serve(&self, request: H3Request)` を実装し、所有権を持つ `Heap<dyn H3Handler>` を `run_with` に渡します。サーバーはリクエストタスク間でハンドラを共有します。各タスクは自身のリクエストを所有し、nursery はレスポンスが送信キューに入れられる前にすべてのタスクを結合（join）します。

## ルーターパターン {#router-pattern}

複雑なルーティングには、`core.net.weft.router` の上に合成します：

```verum
mount core.net.weft.router.{Router};

let router = Router.new()
    .get(f"/health",    handle_health)
    .get(f"/users/:id", handle_user_get)
    .post(f"/users",    handle_user_post)
    .fallback(handle_404);

server.run(|req| router.dispatch(req)).await?;
```

:::caution{title="ミドルウェア層はなく、CORS モジュールやレート制限モジュールもありません"}

`Router` 自体は実在し、機能も豊富です（`new` / `get` / `post` / `put` / `patch` / `delete` / `route` / `nest` / `fallback` / `dispatch` / `match_request` / `handle`）。一方で、`middleware` は備えておらず、その引数として渡せる `weft.cors` モジュールも `weft.rate_limit` モジュールも `core/net/weft` には存在しません。`permissive()` や `token_bucket(...)` はどこにも存在しません。

`router.handler()` も存在しません。`dispatch` がエントリポイントであり、現在のところ合成は `nest` と `fallback` で表現します。横断的関心事は、独自のハンドラでラップするか、`nest` したサブルーター内で処理してください。

`H3Response` にあるのは `ok` / `status` / `with_header` / `to_field_list` であり、`.text(...)` ボディビルダーはないため、ハンドラ自身でボディを組み立てる必要があります。

:::

## ストリーミングレスポンス {#streaming-responses}

:::warning{title="以下のビルダーはいずれも存在しない 4 つのメソッドの 1 つです"}

上記の注意書きと同様の確認を再実施した結果です：
`H3Response` が持つのは `ok(body)`、`status(code)`、`with_header(name, value)`、および `to_field_list()` です。ここからページ末尾までの例では `.streaming(…)`、`.html(…)`、`.bytes(…)`、`.text(…)`、および `.header(…)` をチェーンしていますが、これらはいずれも `H3Response` に宣言されていません。

中でも `.header` は最も紛らわしい存在です。`core/net/http.vr` の `Request` および `Response` には実際に存在しますが、この型には存在しません。別の場所に同じ名前が存在することと、この型に存在することは別であるため、ページ冒頭の警告がここまで及ぶと仮定せず、ここで改めて明記しています。

これらのセクションはライブラリがまだ備えていないインターフェースを記述したものであり、手順書ではなく設計意図としてお読みください。

:::

Server-Sent Events や大容量ダウンロードなどのチャンクボディには、非同期ライター形式を使用します：

```verum
// 手順ではなく設計意図 — `.header` と `.streaming` は `H3Response` に
// 宣言されていません（上記の警告を参照）。現在コンパイルできるのは
// `H3Response.ok(body)` / `.status(code)` / `.with_header(n, v)` です。
server.run(|req: H3Request| async move {
    if req.path() == f"/stream" {
        // 未実装。`H3Response` のメソッドは `ok`、`status`、`with_header`、
        // `to_field_list` の 4 つだけで、`.streaming(…)` はありません。
        // レスポンスボディはあらかじめ `ok` に渡す `List<Byte>` であるため、
        // クロージャに渡すライターが存在しません。以下のブロックは、
        // ストリーミング API が実装された場合に取る「であろう」形であり、
        // コンパイルは通りません。
        H3Response.ok(List.new())
            .with_header(f"content-type", f"text/event-stream")
            .streaming(|mut writer| async move {
                let mut i: Int = 0;
                while i < 100 {
                    writer.write_all(f"data: tick {i}\n\n".as_bytes()).await?;
                    Delay(Duration.from_secs(1)).await;
                    i = i + 1;
                }
                writer.finish().await
            })
    } else {
        H3Response.status(404_u16)
    }
}).await?;
```

## サーバープッシュ（RFC 9114 §4.6） {#server-push-rfc-9114-4-6}

`push_emitter` はクライアントの `MAX_PUSH_ID` バジェットを管理し、未完了のプッシュプロミスを追跡します：

```verum
// 手順ではなく設計意図 — 以下の `req.try_push` / `req.emit_pushed` のペアは
// 存在せず、`H3Response` の `.header` / `.text` / `.html` / `.bytes` も
// 存在しません。実際のプッシュ用インターフェースは内のコメントに記載しています。
mount core.net.h3.push.{PushEmitter};

server.run(|mut req: H3Request| async move {
    if req.path() == f"/" {
        // クライアントが次に取得しそうな関連アセットをプロミスします。
        // `req.try_push` / `req.emit_pushed` は存在しません。サーバープッシュは
        // `core.net.h3.push.PushEmitter`（`reserve`、`grant`、`is_cancelled`、
        // `mark_cancelled`、`mark_client_goneaway`）を通じて行い、
        // `reserve(encoded_headers)` は `Result<PushReservation, PushError>` を返します。
        // ヘッダはエンコード済み（ENCODED）で渡すため、先にフィールドリストを構築します。
        if let Some(push_id) = req.try_push(&f"/style.css").await {
            req.emit_pushed(push_id,
                H3Response.ok(f"body {{ font-family: sans-serif; }}"
                                  .as_bytes().to_list())
                    .with_header(f"content-type", f"text/css")).await?;
        }
        H3Response.ok(load_index_html().as_bytes().to_list())
    } else {
        // 直接配信します。
        H3Response.ok(fs.read("/var/www" + req.path()).await?)
    }
}).await?;
```

クライアントが `MAX_PUSH_ID = 0`（プッシュ無効）を送信した場合、`try_push` は `None` を返し、サーバーはプッシュせずに処理を続行します。

## リスナーの停止 {#stop-the-listener}

タスクがサーバーを所有し、`run` または `run_with` を await できます。囲んでいる nursery をキャンセルするとタスクとそのリスナーがドロップされ、UDP ポートが解放されて別のバインドが可能になります。アイドル状態で所有されているサーバーは、`server.close().await` で明示的にクローズできます。

## 可観測性 {#observability}

```verum
let stats = server.stats();
print(f"active_conns={stats.active_connections} requests_handled={stats.requests_total}");
```

`core.net.h3.stats_prometheus.expose` を介した完全な Prometheus エクスポートにより、QUIC トランスポート統計、H3 リクエストカウンタ、および QPACK テーブルのヒット／ミス率が集約されます。

## 関連項目 {#see-also}

- [HTTP/3 フレーム](/ja/docs/stdlib/net/http3/frames) — サーバーが出力するフレーム。
- [サーバープッシュ](/ja/docs/stdlib/net/http3/server-push) — `push_id` のライフサイクル。
- [QUIC サーバー](/ja/docs/cookbook/quic-server) — 下位のトランスポート層。
- [`core.net.weft`](/ja/docs/stdlib/net/weft/overview) — ミドルウェアスタック。
