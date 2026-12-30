---
sidebar_position: 5
title: "Listener — kabul döngüsü, iki aşamalı kapatma, SO_REUSEPORT"
description: "Paylaşılan kabul döngüsüne sahip TCP dinleyici, düz HTTP/1.1 ve TLS varyantları için ConnectionRunner protokolü, zarif boşaltma ve sert durdurma, bağlantı başına görev yalıtımı, eşzamanlılık bütçesi uygulaması."
status: partial
status_detail: "core-tests/net/weft/listener yorumlayıcı altında geçer ve ListenerConfig oluşturucuları, ConnectionLimiter RAII bırakma (drop) serbest bırakması ile PerIpLimiter üst sınırlarını kapsar; tam yerel soket sunumu ve düzgün kapatma ayrı doğrulama gerektirir."
locale: "tr"
canonicalId: "stdlib/net/weft/listener"
canonicalSha256: "3fe75b77d41f3cd1"
slug: "/tr/docs/stdlib/net/weft/listener"
---

# `core.net.weft.listener` {#core-net-weft-listener}

Dinleyici, bağlama / kabul (bind / accept) yaşam döngüsünün sahibidir.
Bağlantı başına davranış `ConnectionRunner` protokolü üzerinden takılabilir;
böylece bir ve aynı kabul döngüsü düz TCP (`Server<H>.serve()`), TLS sonlandıran
(`TlsHttp1Runner<H>` üzerinden `Server<H>.serve_tls(tls)`) ve ön bilgili
(prior-knowledge) HTTP/2 açık metin (`Http2cRunner<H>` üzerinden
`Server<H>.serve_h2c(limits)`) varyantlarını kod yinelemesi olmadan sürer.

Kaynak: `core/net/weft/listener.vr`.

## Hızlı başlangıç {#quick-start}

Zarif boşaltma zamanlaması, `SO_REUSEPORT` ve IP başına eşzamanlılık sınırlarıyla bir `ListenerConfig` yapılandırın:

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

## API özeti {#api-summary}

| Sembol | Rol | Temel davranış |
|---|---|---|
| `ListenerConfig` | Kabul döngüsü ve boşaltma yapılandırması | `default()` 10.000 azami bağlantı, 30 sn boşaltma ek süresi, IP başına 100 sınırı ayarlar; oluşturucular `with_drain_grace_ms`, `with_reuseport`, `with_per_ip_max`, `with_io_uring_strategy`. |
| `ConnectionRunner` | Takılabilir bağlantı başına protokol | `run(&self, stream, peer)` kabul edilen bağlantıları yürütür; `refuse_overloaded(&self, stream)` bütçeler tükendiğinde bağlantıları reddeder. |
| `PlainHttp1Runner<H>` / `TlsHttp1Runner<H>` / `Http2cRunner<H>` | Yerleşik protokol yürütücüleri | Düz HTTP/1.1 (aşırı yükte 1 sn ile sınırlı bir `503` yazıcısı başlatır), TLS sonlandıran HTTP/1.1 ve ön bilgili (prior-knowledge) h2c iskelesi (şu anda `501 Not Implemented` döndürür). |
| `ConnectionLimiter` / `affine ConnectionTicket` / `PerIpLimiter` | Eşzamanlılık bütçesi temel öğeleri | Düşürüldüğünde RAII serbest bırakmalı genel ve IP başına etkin bağlantı sayaçları. |

:::caution{title="Dinleyici ve kapatma kapsamı"}

Odaklanmış yorumlayıcı ve yerel (native) kontroller, depolanan değerleri
`Shared<AtomicBool>` ve `Shared<AtomicInt>` aracılığıyla korur. Bu atomik
denetimler eksiksiz bir dinleyici, iptal veya kapatma yaşam döngüsü tesis etmez.

Yorumlayıcı HTTP kontrolleri ikili yanıtları, başlık son sürelerini ve
okumadan önce iptali kapsar. Mutex koruma yaşam süresi eksik kalmaktadır;
yerel iptal yayılımı ve uçtan uca sunum ise ayrı doğrulama gerektirir.
Aşağıdaki API'leri bu sınırlara tabi sözleşmeler olarak değerlendirin; bkz.
[eşzamansız arka uç kapsamı](/tr/docs/stdlib/async#backend-coverage) ve
[koruma yaşam süresi](/tr/docs/language/async-concurrency#mutex-rwlock).
:::

## `ListenerConfig` {#listenerconfig}

`ListenerConfig.default()`, 10.000 bağlantı sınırı, varsayılan HTTP/1
bağlantı ayarları, 30 saniyelik bir boşaltma ek süresi ve IP başına 100
sınırı kullanır. `max_connections()`, yapılandırılan bağlantı sınırını okur.

Bir `WeftApp` üzerinde `with_max_connections(n)`, `with_connection_config(cfg)`
ve `with_listener_config(cfg)` yöntemleri bağlantı bütçelerini ve bağlantı başına
ayarları yapılandırır (`listener_config()` ortaya çıkan yapılandırmayı ödünç
alır). `ListenerConfig` üzerinde `with_drain_grace_ms`, `with_reuseport`,
`with_per_ip_max` ve `with_io_uring_strategy` yöntemleri zarif kapatmayı,
bağlantı noktası paylaşımını, eş başına sınırları ve Linux kabul stratejisi
seçimini yapılandırır.

## `ConnectionRunner` — takılabilir bağlantı başına strateji {#connectionrunner-pluggable-per-connection-strategy}

```verum
public type ConnectionRunner is protocol {
    /// Drive one accepted connection to completion. Owns the stream.
    async fn run(&self, stream: TcpStream, peer: SocketAddr);

    /// Refuse a connection because the listener-level budget is
    /// exhausted. Invoked synchronously inside the accept loop;
    /// runs on the accept task, not a spawned one.
    async fn refuse_overloaded(&self, stream: TcpStream);
};
```

Gerçekleştiriciler şunlara karar verir:

- yuvanın TLS veya başka bir aktarımla sarmalanıp sarmalanmayacağı,
- hangi protokolün konuşulacağı (HTTP/1.1, ALPN üzerinden HTTP/2, WebSocket),
- aşırı yük nedeniyle reddedilen bir istemciye ne söyleneceği.

Standart kütüphanede iki HTTP/1.1 gerçekleştiricisi sunulur:

- `PlainHttp1Runner<H>` — düz metin HTTP/1.1, aşırı yükü en az düzeyde bir
  `503 Service Unavailable` yanıtıyla reddeder.
- `TlsHttp1Runner<H>` — akışı HTTP/1.1 öncesinde TLS ile sarmalar, aşırı yük
  yuvalarını sessizce düşürür (düz metin konuşamaz).

Artı ön bilgili (prior-knowledge) HTTP/2 açık metin bağlantıları için
`Http2cRunner<H>` (24 baytlık HTTP/2 istemci ön sözünü doğrudan okur; şu anda
`app` işleyicisine sevk etmeden `501 Not Implemented` yanıtı veren bir iskeledir).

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

`PlainHttp1Runner<H>`; `ConnectionRunner`, `Clone` ve (`H: Send + Sync` için)
`Send` ile `Sync` protokollerini gerçekleştirir. `run`,
`core.net.weft.connection` içinden `serve_http1` işlevini çağırır.
`refuse_overloaded`, yeni kabulleri duraksatmadan sabit bir
`503 Service Unavailable` yanıtı yazmak için 1.000 ms zaman aşımına sahip
ayrılmış bir görev başlatır.

## `accept_loop` — her Weft sunucu varyantı için paylaşılan çekirdek {#acceptloop-shared-core-for-every-weft-server-variant}

```verum
public async fn accept_loop<R: ConnectionRunner + Clone + Send + Sync + 'static>(
    listener: TcpListener,
    config: ListenerConfig,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
    runner: R,
) -> Result<(), Text>;
```

Yürütücü üzerinde geneldir — monomorfizasyon yoluyla sıfır maliyetli çok
biçimlilik sunar, sıcak yolda kutulanmış protokol nesneleri yoktur. Döngü:

1. İptal belirtecini denetler; iptal edilmişse kırılır.
2. `draining` bayrağını denetler; boşaltma istendiyse kırılır.
3. `listener.accept_cancellable(&token)` çağırır. İptal dışındaki hatalarda
   (`EMFILE` vb.) yeniden denemeden önce 10 ms uyur.
4. Başarı durumunda kabul döngüsü, kendi eşlemi içinde eşe bakar ve önce eş
   başına bir yuva, ardından genel bir bağlantı yuvası edinir. Reddedilen
   bir bağlantı `runner.refuse_overloaded` işlevine gider.
5. Bağlantı görevi biletini ve işleyiciyi paylaşan bir yürütücüyü alır.
   Bileti bırakmak sayaçları serbest bırakır. Eş haritası kabul döngüsünde
   kalır.

Döngüden çıktıktan sonra boşaltma yapar: kullanılabilir bağlantıların
tamamlanmasını `drain_grace_ms` süresine kadar bekler (yoklama tabanlı,
50 ms tik).

## `Server<H>` — düz TCP HTTP/1.1 sunucusu {#server-plain-tcp-http-1-1-server}

```verum
public type Server<H> is {
    listener: TcpListener,
    app: Shared<H>,
    config: ListenerConfig,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
};

implement<H: Handler + Send + Sync + 'static> Server<H> {
    /// Bind a TCP listener and wrap it with the given handler.
    /// Honours config.reuseport.
    public fn bind(addr: Text, app: H, config: ListenerConfig)
        -> Result<Server<H>, Text>

    public fn local_addr(&self) -> Result<SocketAddr, Text>
    public fn shutdown_token(&self) -> CancellationToken
    public fn drain_handle(&self) -> Shared<AtomicBool>

    /// Graceful drain: stop accepting new connections and signal
    /// keep-alive connections to stamp `Connection: close` next.
    public fn begin_drain(&self)

    /// Full shutdown: drain plus token cancel. Running handlers
    /// see cancellation on their next await point.
    public fn shutdown(&self)

    /// Run plain HTTP/1.1 until the token fires or the listener drains.
    public async fn serve(self) -> Result<(), Text>

    /// Run TLS-terminating HTTP/1.1 using `TlsHttp1Runner<H>`.
    public async fn serve_tls(self, tls: TlsConfig) -> Result<(), Text>

    /// Run prior-knowledge HTTP/2 cleartext using `Http2cRunner<H>`.
    public async fn serve_h2c(self, limits: Http2Limits) -> Result<(), Text>
}
```

## WebSocket bağlantıları {#websocket-connections}

`WsServer.bind(addr, handler, listener_cfg, ws_cfg)`, tek bir işleyicinin
sahipliğini alır. Kabul edilen her bağlantı kendi `WsSession` nesnesini bu
işleyicinin `on_connect` yöntemine geçirir. Dolayısıyla işleyicide saklanan
bir sayaç, bu sunucu tarafından sunulan her oturumu gözlemler. İşleyici türü
`WsHandler`, `Send` ve `Sync` gerçekleştirmeli ve `'static` koşulunu
sağlamalıdır. `Clone` gerçekleştirimi olmayan durum tutabilir.

## İki aşamalı kapatma {#two-phase-shutdown}

Aşama 1 — `begin_drain()`:

- `draining` bayrağı `true` olur.
- Kabul döngüsü her yinelemenin başında bayrağı denetler ve kırılır.
- Mevcut keep-alive bağlantıları bir sonraki HTTP/1.1 mesajlarında bayrağı
  algılar ve yanıta `Connection: close` damgalar; böylece istemci bir gidiş-dönüş
  daha yaptıktan sonra temiz biçimde bağlantıyı keser.

Aşama 2 — `shutdown()`:

- `begin_drain()` işlevini çağırır.
- İptal belirtecini iptal eder.
- Halihazırda çalışan bağlantı görevleri, kopyalanan dinleyici belirteci
  aracılığıyla bir sonraki iptale duyarlı `.await` noktalarında iptali gözlemler.
- `drain_grace_ms` süresine kadar (50 ms aralıklarla) yoklama yaptıktan sonra,
  ayrılmış bağlantı görevleri henüz çıkmamış olsa bile `accept_loop`,
  `Result.Ok(())` döndürür.

İki aşama işletmenlere bir seçim sunar: yumuşak boşaltma (yeni bağlantı yok,
mevcutları tamamla) ya da sert durdurma (ek süreyle her şeyi iptal et).

## `SO_REUSEPORT` mavi/yeşil devir {#soreuseport-blue-green-handoff}

`.with_reuseport(true)` ile yapılandırıldığında (`ListenerConfig.reuseport`
özeldir), `ListenerConfig.bind_listener` bağlama işlemini
`TcpListener.bind_reuseport` üzerinden yaparak birden fazla sürecin aynı
bağlantı noktasını bağlamasına izin verir. Desen:

1. Yeni süreç `reuseport: true` ile başlar. Hem eski hem de yeni süreç aynı
   anda kabul yapar.
2. Yeni süreç hazır olduğunu duyurur, eski süreç boşaltmaya başlar.
3. Eski süreç kullanılabilir tüm bağlantıları boşalttıktan sonra çıkar.
4. Bağlantı noktasının sahibi artık yeni süreçtir.

Sıfır bağlantı düşürme, dinleyici boşluğu yok.

QUIC / UDP için benzer desen, bir eBPF bağlantı kimliği (connection-ID)
yönlendiricisi kullanır; böylece mevcut QUIC bağlantıları eski sürece inmeye
devam ederken yenileri yeni sürece gider. QUIC için bu eBPF bağlantı kimliği
yönlendirme desteği henüz gerçekleştirilmemiştir.

## İptal yayılımı {#cancellation-propagation}

Bir bağlantının yaşam süresi şunlarla sınırlanır:

- dinleyici düzeyindeki iptal belirteci (`shutdown()`),
- `serve_http1` içindeki `read_until` tarafından uygulanan bağlantı başına `ConnectionConfig.idle_deadline_ms`,
- istek başına `TimeoutLayer.ms(N)`,
- protokol düzeyinde hatalar (RST, GOAWAY).

Dinleyicinin belirteci başlatılan her bağlantı görevine kopyalanır. Dinleyici
düzeyindeki belirteç iptal edildiğinde kullanılabilir her bağlantı bunu bir
sonraki `.await` noktasında görür — `read_cancellable`, `write_cancellable`,
kanal alımları, zamanlayıcı beklemeleri — hepsi belirteci denetler. Bunlar
amaçlanan yayılım sınırlarıdır; tam yerel kapatma ve temizlik doğruluğu
yukarıdaki kapsam sınırlarına tabidir.

## Bilinen sınırlamalar {#known-limitations}

- Odaklanmış atomik ve yorumlayıcı HTTP kontrolleri tam yerel sunum veya kapatma doğruluğu tesis etmez (yukarıdaki uyarıya bakın).
- Linux üzerinde `io_uring` çoklu kabul (multi-shot accept), kayıtlı sabit arabellekler ve sıfır kopyalı gönderim ek çekirdek iç işlevleri (intrinsics) gerektirir.
- Sıfır düşürmeli mavi/yeşil UDP/QUIC yeniden başlatmaları için eBPF bağlantı kimliği yönlendirmesi gerçekleştirilmemiştir.

## İlgili belgeler {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Connection — HTTP/1.1 ardışık düzeni](./connection)
- [WeftApp](./overview)
