---
title: "Сервер QUIC"
description: "Закодуйте транспортні параметри сервера QUIC та ознайомтеся з API слухача."
locale: "uk"
canonicalId: "cookbook/quic-server"
canonicalSha256: "1a34b14d0fe8715e"
slug: "/uk/docs/cookbook/quic-server"
---

# Сервер QUIC {#quic-server}

`QuicServerOptions.from_cert(chain, signer)` приймає ланцюжок DER-сертифікатів
від листка до кореня та `Heap<dyn CertSigner>`. Реалізуйте протокол
підписувача з `core.net.tls13.handshake.server_sm`, щоб вибрати схему
підпису TLS і підписати вхідні дані CertificateVerify. Читання
оголошуваних транспортних параметрів не використовує ключ підпису.
Інтерпретатор може повідомити про помилку знищення при звільненні
обгорнутого (`boxed`) підписувача протоколу. Щоб оглянути оголошення
сервера незалежно від облікових даних, використовуйте
`TransportParams.server_defaults()`.

Для ланцюжків сертифікатів у форматі PEM функція
`Certificate.from_pem_chain` у `core.security.x509.credential` зберігає
порядок блоків сертифікатів.

## Оголошення сервера {#server-advertisement}

`opts.transport_params()` позичає параметри для передавання в
`core.net.quic.transport_params.encode`. Сервер надає своєму
співрозмовнику вікно приймання з’єднання 10 МіБ і 1 МіБ для кожного
потоку. Він оголошує по 128 потоків кожного напрямку, 30-секундний
тайм-аут простою та ліміт активних ідентифікаторів з’єднання, що
дорівнює чотирьом. Використовуйте `opts.with_alpn(protocols)`, щоб задати
переваги ALPN сервера.

## Прослуховування {#listening}

`QuicServer.bind(addr, opts).await` розбирає адресу слухача. Фасад
повертає `QuicServerError.Bind` у разі помилки розбору або недоступності
транспорту слухача UDP. Успішний запуск слухача та завершене
рукостискання TLS є передумовами для прийняття з’єднання та його потоків.

## Спостережуваність {#observability}

Зберігайте `EndpointStats` у компоненті, який збирає вимірювання.
Зливайте фінальний знімок кожного з’єднання один раз і оновлюйте шкалу
активних з’єднань при зміні їх кількості.

```verum
mount core.net.quic.stats.{EndpointStats, QuicStats};

fn record_closed_connection(endpoint: &mut EndpointStats, final_stats: &QuicStats, active: UInt64) {
    endpoint.merge_connection(final_stats);
    endpoint.set_active_connections(active);
}
```

Передайте знімок кінцевої точки у `render_endpoint` з
`core.net.quic.stats_prometheus`, щоб сформувати текст для відповіді з
метриками.

## Дивіться також {#see-also}

- [`core.net.quic`](/uk/docs/stdlib/net/quic/) — довідник модуля.
- [Транспортні параметри](/uk/docs/stdlib/net/quic/transport-params) —
  що саме оголошується в серверному `EncryptedExtensions`.
- [Рукостискання TLS 1.3](/uk/docs/stdlib/net/tls/handshake) — серверний
  типізований скінченний автомат, що керує кожним рукостисканням.
