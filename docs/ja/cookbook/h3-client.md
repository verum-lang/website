---
title: "HTTP/3 クライアント"
description: "純粋 Verum 製 QUIC スタック上で `core.net.h3.client.H3Client` を使い、HTTP/3 クライアント設定・リクエスト・レスポンスを構成する方法。"
locale: "ja"
canonicalId: "cookbook/h3-client"
canonicalSha256: "18e7e772273ec313"
slug: "/ja/docs/cookbook/h3-client"
---

# HTTP/3 クライアント {#http-3-client}

HTTP/3 のメッセージおよびフレーム API は QUIC ストリームバイト上で動作します。`H3Client` はピアアドレスを解決し、インメモリの `H3Connection` に初期 HTTP/3 制御ストリームおよび QPACK 単方向ストリームをキューイングしますが、ピアとバイト列をやり取りする QUIC ネットワークトランスポートの送受信フックはまだ接続されていません。以下の例では、クライアントオプションと設定の構成、リクエストの構築、およびメモリ上でのレスポンス検査について説明します。

## フィールドセクションサイズ上限の設定 {#configure-a-field-section-limit}

ピアが送信する非圧縮フィールドセクションに対して 32 KiB の上限を広告します。`H3Settings.defaults()` はこの設定を省略します（`field_section_limit()` は `Maybe.None` を返します）。`0_u64` を渡すと有限の 0 バイト上限を広告し、`QUIC_VARINT_MAX`（`2⁶² − 1`）を超える値は `H3Error.SettingOutOfRange` を返します。

```verum
mount core.net.h3.settings.H3Settings;
mount core.net.h3.error.H3Error;

fn limited_settings() -> Result<H3Settings, H3Error> {
    H3Settings.defaults().with_field_section_limit(32768_u64)
}
```

クライアントを作成する前に、返された設定を `ClientOptions.default().with_settings(settings)` に渡します。`ClientOptions.default()` は空のトラストストア（`TrustStore.empty()`）、ALPN `[b"h3"]`、30 秒の `idle_timeout`、10 秒の `connect_timeout`、および `verify_hostname: true` で開始します。利用可能な場合にシステムのトラストアンカーを読み込むには `ClientOptions.with_system_trust()` を呼び出します。

## リクエストの構築 {#build-a-request}

`H3Request.get(authority, path)` は HTTPS GET リクエストを構築します。所有された `List<Byte>` ボディを伴うリクエストには `H3Request.post(authority, path, body)` を使い、`with_header(name, value)` をチェーンして `content-type` などのヘッダフィールドを追加します。`to_field_list()` は 4 つのリクエスト疑似ヘッダ（`:method`、`:scheme`、`:authority`、`:path`）を先頭に出力し、その後に通常のヘッダを挿入順で続けます。

```verum
mount core.net.h3.request.H3Request;

fn build_json_post(payload: List<Byte>) -> H3Request {
    H3Request.post("api.example.com", "/v1/items", payload)
        .with_header("content-type", "application/json")
}
```

`H3Client` 上で `send(&req).await` を呼ぶと、次のクライアント双方向ストリームにリクエストをキューイングし、レスポンスが到着するか `idle_timeout` が経過するまでポンプ処理を実行します。利便メソッドの `get(path).await` と `post(path, content_type, body).await` は、接続 URL から解析された authority を再利用します。

## レスポンスの読み取り {#read-a-response}

`H3Response` の公開フィールドを直接読み取ります。`status` は `UInt16`、`body` は所有された `List<Byte>`、`headers` と `trailers` は `QpackHeaderField` 値（`name` と `value` のテキスト）のリストです。重複するフィールド名が意味を持つ場合はリスト順に反復してください。空の `trailers` リストはトレーリングフィールドセクションのないレスポンスを表します。

```verum
mount core.net.h3.request.H3Response;

fn response_size(response: &H3Response) -> (UInt16, Int) {
    (response.status, response.body.len())
}
```

レスポンスを構築する際は、ステータス `200_u16` には `H3Response.ok(body)`、明示的なステータスコードには `H3Response.status(code)` を使用します。ヘッダは `with_header(name, value)` で追加できます。`H3Connection.send_response` に渡す前に `body` と `trailers` を設定することも可能です。[HTTP/3 モジュール概要](/ja/docs/stdlib/net/http3/)を参照してください。

## トランスポートとセッション再開 {#transport-and-resumption}

`H3Client.connect(url_text, opts).await` は `https` URL を解析し（それ以外のスキームでは `H3ClientError.UnsupportedScheme` を返します）、`core.net.dns.resolve_async` 経由でピアアドレスを解決し（角括弧付き IPv6 リテラルは直接解析します）、インメモリの `H3Connection.new_client(opts.settings)` を作成します。解決済みの状態は `authority()`、`peer_addr()`、`selected_alpn()` で確認できます。

`H3Client.connect_resumed(url_text, opts, session, early_data).await` はまず `early_data.len()` を `session.early_data_limit()` と比較し、超過時には `H3ClientError.EarlyDataTooLarge` を返してから `H3Client.connect` に委譲します。リクエストの送信、ピアレスポンスの受信、およびアーリーデータ受理の確認には接続済みの QUIC ストリームトランスポートが必要です。トランスポートがない場合、`send`、`get`、`post` は `opts.idle_timeout` まで待機したのち `H3ClientError.Timeout` を返します。フィールドセクション上限は、チケットのアーリーデータ上限とは独立して HTTP/3 ヘッダサイズを制御します。

## エラー {#errors}

```verum
public type H3ClientError is
      UrlParse(UrlError)
    | UnsupportedScheme(Text)
    | Resolve(Text)
    | Trust(TrustError)
    | Transport(Text)
    | Handshake(Text)
    | H3Layer(H3Error)
    | Timeout
    | EarlyDataTooLarge(Int)
    | Closed;
```

`H3Layer(_)` は RFC 9114 §8.1 のエラーモデルをラップします。[HTTP/3 エラーカタログ](/ja/docs/stdlib/net/http3/)を参照してください。

## 関連項目 {#see-also}

- [HTTP/3 フレーム](/ja/docs/stdlib/net/http3/frames) — `H3Client` が送出するワイヤ層。
- [QPACK](/ja/docs/stdlib/net/http3/qpack) — リクエストヘッダの圧縮方式。
- [`core.net.quic.api.QuicClient`](/ja/docs/cookbook/quic-client) — 背後にあるトランスポート。
