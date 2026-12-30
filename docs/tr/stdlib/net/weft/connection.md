---
sidebar_position: 8
title: "Connection — HTTP/1.1 ardışık düzeni"
description: "Parçalı girdi kod çözme, aşama son süreleri, yük boyutu üst sınırı, boşaltma duyarlı bağlantı kapatma uzlaşması ve her okumada iptal ile bağlantı başına HTTP/1.1 keep-alive döngüsü."
status: partial
status_detail: "core-tests/net/weft/connection yorumlayıcı altında geçer ve ConnectionConfig varsayılanları/klonlaması ile ConnError varyantlarını kapsar; uçtan uca HTTP/1.1 sunumu ve yerel AOT denkliği ayrı doğrulama gerektirir."
locale: "tr"
canonicalId: "stdlib/net/weft/connection"
canonicalSha256: "c5329aaaa3d7f25d"
slug: "/tr/docs/stdlib/net/weft/connection"
---

# `core.net.weft.connection` {#core-net-weft-connection}

Bağlantı başına HTTP/1.1 ardışık düzeni. Başlatılan tek bir görev, istekler
gelirken tek bir `WeftTransport` akışını (düz TCP, TLS sarmalanmış TCP veya
özel bir aktarım) keep-alive döngüsü boyunca sürer; istemci kapattığında,
dinleyici boşalttığında, bir son süre dolduğunda veya iptal belirteci
tetiklendiğinde çıkar.

Kaynak: `core/net/weft/connection.vr`.

## Hızlı başlangıç {#quick-start}

Standart sınırları ve aşama son sürelerini kullanarak bağlantı başına bir HTTP/1.1 yapılandırması oluşturun:

```verum
mount core.net.weft.connection.{ConnectionConfig};

fn main() {
    let mut cfg = ConnectionConfig.default();
    assert_eq(cfg.max_request_size, 1_048_576);
    assert_eq(cfg.header_deadline_ms, 5_000);
    cfg.header_deadline_ms = 2_500;
    assert_eq(cfg.header_deadline_ms, 2_500);
    print(f"weft connection config ok: header_deadline_ms={cfg.header_deadline_ms}\n");
}
```

## API özeti {#api-summary}

| Sembol | Rol | Temel davranış |
|---|---|---|
| `ConnectionConfig` | Bağlantı başına sınırlar ve son süreler | `default()` 1 MiB azami istek, 16 KiB okuma arabelleği, açık keep-alive, 5 sn başlık / 30 sn gövde / 60 sn boşta kalma son süreleri ayarlar; `with_pool` ve `with_arena_pool` havuzlanmış dilimleri/arenaları etkinleştirir. |
| `serve_http1<T, S>(...)` | HTTP/1.1 keep-alive ardışık düzen döngüsü | Her turda `CancellationToken` ve dinleyici `draining` bayrağını denetler, aşama son sürelerini uygular, `x-weft-submitted-at` damgasını ekler ve `Handler` işleyicisini çağırır. |
| `ConnError` | Türlendirilmiş bağlantı hatası ADT'si | `Cancelled`, `ReadTimeout` (`408`), `TooLarge` (`413`), bozuk aktarım sözdizimi (`Parse`) ve aktarım G/Ç hatalarını ayırt eder; `Display`, `Debug`, `PartialEq`, `Eq` gerçekleştirir. |

## `ConnectionConfig` {#connectionconfig}

```verum
public type ConnectionConfig is {
    public max_request_size: Int,           // default 1 MiB
    public read_buffer_capacity: Int,       // default 16 KiB
    public keep_alive: Bool,                // default true
    public header_deadline_ms: Int,         // default 5_000 (0 disables)
    public body_deadline_ms: Int,           // default 30_000 (0 disables)
    public idle_deadline_ms: Int,           // default 60_000 (0 disables)
    pool: Maybe<Shared<BufferPool>>,        // private; default Maybe.None
    arena_pool: Maybe<Shared<ArenaPool>>,   // private; default Maybe.None
};

implement ConnectionConfig {
    public fn default() -> ConnectionConfig {
        ConnectionConfig {
            max_request_size: 1 * 1024 * 1024,
            read_buffer_capacity: 16 * 1024,
            keep_alive: true,
            header_deadline_ms: 5_000,
            body_deadline_ms: 30_000,
            idle_deadline_ms: 60_000,
            pool: Maybe.None,
            arena_pool: Maybe.None,
        }
    }

    public fn with_pool(self, pool: Shared<BufferPool>) -> ConnectionConfig;
    public fn with_arena_pool(self, arena_pool: Shared<ArenaPool>) -> ConnectionConfig;
}
```

`ConnectionConfig`, `Clone` gerçekleştirir. Uygulama düzeyindeki geçersiz
kılmalar `WeftApp.with_connection_config(cfg)` üzerinden akar
(`ListenerConfig.connection` özeldir ve `ListenerConfig.with_connection_config`
ise `public(in core.net.weft)` görünürlüğündedir). `with_pool` seçeneğini
etkinleştirmek mesaj başına bir `BufferHandle` yuvası kiralar ve gelen
okumaları o dilime yansıtır; `with_arena_pool` seçeneğini etkinleştirmek ise
bırakıldığında arenası sıfırlanan istek başına bir `ArenaLease` kiralar.

## `serve_http1` — ardışık düzen giriş noktası {#servehttp1-the-pipeline-entry-point}

```verum
public async fn serve_http1<T: WeftTransport, S: Handler>(
    mut stream: T,
    peer_addr: SocketAddr,
    app: &S,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
    mut config: ConnectionConfig,
) -> Result<(), ConnError>;
```

Yürütücü, bağlantının süresi boyunca işleyicinin sahipliğini üstlenir.
HTTP/1.1 döngüsü her istek boyunca bu işleyiciyi ödünç alır.

Davranış:

1. Her döngü yinelemesinin başında **belirteç denetimi**. İptal edilmişse
   `Result.Err(ConnError.Cancelled)` döndürür.
2. **Boşaltma denetimi** — dinleyici düzeyindeki `draining` bayrağı
   ayarlanmışsa sonraki mesaj için keep-alive devre dışı bırakılır; böylece
   yanıta `Connection: close` damgalanır ve döngü yanıtı yazdıktan sonra çıkar.
3. **İstek okuma** — etkin aşama son süresiyle (ilk istekte `header_deadline_ms`;
   sonraki keep-alive isteklerinin ilk baytından önce `idle_deadline_ms`, ilk
   baytta `header_deadline_ms` değerine geçerek) `read_until` üzerinden bayt
   biriktirir ve `ParseProgress.Done { consumed, body_len, body_start }` veya
   `ParseProgress.Error` elde etmek için `HttpParser` bileşenini besler
   (başlık ayrıştırma hataları, bir `400` yanıtı yazmadan doğrudan
   `ConnError.Parse(e)` döndürür). `max_request_size` değerini aşmak `413`
   (`ConnError.TooLarge`) döndürür; son sürenin dolması `408`
   (`ConnError.ReadTimeout`) döndürür.
4. **Bekleme süresi damgası** — CoDel kabul katmanının aşağı akışta kuyruk
   süresini hesaplayabilmesi için `x-weft-submitted-at` (ms) değerini kaydeder.
   İstemci tarafından sağlanan herhangi bir değer, enjeksiyon girişimlerini
   algılamak için `x-weft-submitted-at-client` olarak korunur.
5. **Gövde okuma** — `body_deadline_ms` altında `content-length` veya parçalı
   (chunked) okuma. Katı üst sınır `max_request_size` değeridir. Aşırı büyük
   gövdeler `413` (`ConnError.TooLarge`), bozuk parçalar `400` (`ConnError.Parse`)
   ve gövde zaman aşımları `408` (`ConnError.ReadTimeout`) döndürür.
6. Bir `try ... recover` panik çiti içinde `app.handle(request)` işlevine **sevk**.
   İşleyici hataları `IntoResponse` üzerinden işlenir; bir işleyici paniği,
   panik yükünü yansıtmadan `Connection: close` ile genel bir
   `500 Internal Server Error` üretir.
7. HTTP sürümüne, istek `Connection` başlığına, sunucu yapılandırmasına,
   panik kurtarma durumuna ve boşaltma durumuna göre yanıta
   `Connection: keep-alive` veya `Connection: close` **damgalama**.
8. **Yanıt yazma** — yanıt çerçevesini `List<Byte>` içine serileştirir ve
   `stream.write_frame(out).await` üzerinden gönderir. G/Ç hataları
   `Result.Err(ConnError.IoFailed(e))` döndürür.
9. **Döngüye devam veya dönüş** — dahili keep-alive kararı ya bir sonraki
   isteğe devam eder ya da `Result.Ok(())` ile temiz biçimde çıkar.

## `ConnError` — türlendirilmiş bağlantı döngüsü hataları {#connerror-typed-connection-loop-errors}

```verum
public type ConnError is
    | ClientClosed
    | Cancelled
    | IoFailed(IoError)                    // the typed error, not Text
    | Parse(core.net.http_parser.HttpParseError)
    | TooLarge
    | UnsupportedTransferEncoding(Text)
    | ReadTimeout                          // slowloris guard
    | HandlerError(WeftError);
```

`ConnError`; `Display`, `Debug`, `PartialEq` ve `Eq` gerçekleştirir. Bu
varyantlar istemciye hiçbir zaman tel baytı olarak ulaşmaz — günlükleme ve
metrikler için iç sınıflandırmalardır. Hata yüzeye çıktığında tel yanıtı çoktan
yazılmıştır (veya yazılamamıştır).

## Bekleme süresi damgalama {#sojourn-time-stamping}

Damga, bağlantının isteği okumaya başladığı anda yakalanan bir milisaniye
zaman damgasıdır. `CoDelLayer` (`core.net.weft.backpressure`),
`x-weft-submitted-at` başlığını okur ve isteğin bekleme (sojourn) süresi
olarak `now - stamp` hesaplar. Kayan bir `interval_ms` penceresi (varsayılan
`100` ms) boyunca gözlenen en küçük bekleme süresi `target_ms` (varsayılan
`5` ms) değerini aştığında CoDel düşürme kipine geçer ve fazla istekleri
`WeftError.Overloaded` ile reddeder.

Damga izleme için de yararlıdır: kabulden işleyici başlangıcına kadar geçen
süre, ara katmanları ölçümlemeden size kuyruk derinliğini verir.

## Parçalı aktarım kodlaması {#chunked-transfer-encoding}

Girdi parçalı kod çözmesi `core.net.http_parser` içindeki `ChunkedDecoder`
üzerinden geçer. Kod çözücüye biriken arabellek dilimleri verilir ve şu
`ChunkProgress` varyantları üretilir:

- Her parçanın yükü için `ChunkOutput { consumed, data_start, data_len }`
  (bağlantı, gövde çıktı arabelleğine `data_len` bayt ekler);
- Sıfır uzunluklu parça ve sonlandırıcı (trailer terminator) sonrasında
  `ChunkEnd { consumed }`. Sayım son boş satırı da içerir.
- Daha fazla bayt gerektiğinde `ChunkNeedMore` (bağlantı akıştan daha fazla
  veri okur ve yeniden besler);
- Protokol ihlalinde `ChunkErr(error)` — bağlantı 400 yanıtı yazar ve
  `ConnError.Parse(error)` döndürür.

Çözülmüş toplam gövde boyutunun katı üst sınırı `max_request_size` değeridir.
Kötü niyetli veya hatalı bir istemci süresiz olarak parça akıtarak belleği
tüketemez.

Sunucu tarafı yanıtları sabit `content-length` çerçevelemesi kullanır;
parçalı yanıt akışı kullanılamaz.

## Keep-alive kararı {#keep-alive-decision}

```verum
fn decide_keep_alive(
    version: &Version,
    headers: &Headers,
    server_allows: Bool,
) -> Bool;
```

Kurallar:

- Sunucu yapılandırması keep-alive özelliğini devre dışı bırakıyorsa veya
  dinleyici boşaltıyorsa `false` döndürün.
- HTTP/1.1 için: istemci `Connection: close` göndermediyse **keep-alive**.
- HTTP/1.0 için: **yalnızca** istemci `Connection: keep-alive` gönderdiyse keep-alive.
- Diğer sürümler için: keep-alive yok (HTTP/2 / HTTP/3 kendi çoğullamasını
  kullanır; bu yola ulaşılmamalıdır).

Karşılaştırma, ödünç alınan değer üzerinde ASCII-hızlı `eq_ignore_case`
şeklindedir — istek başına yeni `Text` ayırması yapılmaz.

## İptal yayılımı {#cancellation-propagation}

Her başlık ve gövde okuması, bağlantının `CancellationToken` belirteci ve etkin
aşama son süresiyle `read_until` kullanır. Akış:

1. `accept_loop`, dinleyici düzeyindeki belirteci başlatılan göreve kopyalar.
2. `serve_http1`, her döngü yinelemesinin başında `token.is_cancelled()` denetimi yapar.
3. `read_until` içinde her yoklama, `poll_transport_read` çağrısından önce
   `token.throw_if_cancelled()` ve aşama son süresini denetler.
4. İşleyicinin `await` noktaları da `provide CancellationToken = ...` aracılığıyla
   yayıldığında aynı belirteci gözlemleyebilir.

Kapatma istendiğinde, boşta veya okuma hâlindeki her bağlantı bir sonraki
yoklamasında veya `idle_deadline_ms` / `header_deadline_ms` içinde iptali
gözlemler; etkin bir `write_frame` ise aktarım başarısız olmadıkça veya yarı
kapalı olmadıkça yanıtını iletmeyi tamamlar.

## Bilinen sınırlamalar {#known-limitations}

- Sunucu tarafı yanıtları sabit `Content-Length` çerçevelemesi kullanır;
  parçalı yanıt akışı `serve_http1` içinde uygulanmamıştır.
- HTTP/1.1 istek ardışık düzenlemesi (pipelining — tek bir TCP akışında aynı
  anda birden fazla isteğin yürürlükte olması) desteklenmez.
- HTTP protokol yükseltmeleri (WebSocket gibi), `serve_http1` içinden yerinde
  yükseltilmek yerine `WsServer` tarafından ayrı olarak işlenir.

## İlgili belgeler {#related-documentation}

- [Listener](./listener)
- [Transport](./transport)
- [TLS](../tls/)
