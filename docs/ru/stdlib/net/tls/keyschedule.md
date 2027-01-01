---
sidebar_position: 4
title: "Расписание ключей TLS 1.3 (RFC 8446 §7)"
description: "HKDF-Expand-Label, Derive-Secret и типизированная цепочка EarlySecret -> HandshakeSecret -> MasterSecret -> TrafficSecret."
status: partial
status_detail: "Набор core-tests/net/tls13/keyschedule и выделенные наборы подмодулей keyschedule/{hkdf_label, derive_secret, schedule} проходят в интерпретаторе, охватывая кодирование HKDF-Expand-Label, Derive-Secret, вывод цепочки EarlySecret -> HandshakeSecret -> MasterSecret -> TrafficSecret, derive_keys, finished_key и ротацию KeyUpdate для SHA-256 и SHA-384; паритет нативного AOT отслеживается отдельно."
locale: "ru"
canonicalId: "stdlib/net/tls/keyschedule"
canonicalSha256: "2956b3d9563d5f60"
slug: "/ru/docs/stdlib/net/tls/keyschedule"
---

# Расписание ключей TLS 1.3 — RFC 8446 §7 {#tls-1-3-key-schedule-rfc-8446-7}

`core.net.tls13.keyschedule` реализует полную цепочку секретов RFC 8446 §7.1
early → handshake → application с использованием отдельных типов для каждой
стадии (`EarlySecret`, `HandshakeSecret`, `MasterSecret`, `TrafficSecret`) на
основе `SecretBytes`:

```text
PSK?                           DHE?
  │                             │
  ▼                             ▼
EarlySecret ──────► HandshakeSecret ──────► MasterSecret
  │                             │                │
  │ binder_key                  │ c_hs_traffic   │ c_ap_traffic
  │ res/ext binder              │ s_hs_traffic   │ s_ap_traffic
  │ c_e_traffic                 │                │ exporter_master
  │ e_exp_master                │                │ resumption_master
```

Переходы между стадиями оформлены как явные методы типа текущей стадии:
получайте переходящую соль для `HandshakeSecret.derive(...)` через
`EarlySecret.to_handshake_input()`, а для `MasterSecret.derive(...)` — через
`HandshakeSecret.to_master_input()`. `SecretBytes` оборачивает `List<Byte>` как
типизированный носитель секрета; автоматическое зануление при `Drop` пока не
порождается компилятором, поэтому вызывающий код должен перезаписывать
конфиденциальные буферы явно там, где это требуется.

## Быстрый старт {#quick-start}

```verum
mount core.net.tls13.cipher_suite.{HashKind};
mount core.net.tls13.keyschedule.schedule.{
    EarlySecret, HandshakeSecret, MasterSecret,
};

fn main() {
    let sh_hash: [Byte; 32] = [0x20_u8; 32];
    let sf_hash: [Byte; 32] = [0x30_u8; 32];
    let dhe_shared: [Byte; 32] = [0x50_u8; 32];

    // 1. Цепочка секретов Early -> Handshake -> Master (SHA-256).
    let early = EarlySecret.derive_no_psk(HashKind.Sha256).unwrap();
    let hs_in = early.to_handshake_input().unwrap();
    let hs = HandshakeSecret.derive(HashKind.Sha256, hs_in.as_slice(), &dhe_shared[..]).unwrap();
    let c_hs = hs.client_traffic(&sh_hash[..]).unwrap();
    assert_eq(c_hs.finished_key().unwrap().len(), 32);

    let master_in = hs.to_master_input().unwrap();
    let master = MasterSecret.derive(HashKind.Sha256, master_in.as_slice()).unwrap();
    let c_ap = master.client_traffic(&sf_hash[..]).unwrap();

    // 2. Вывести ключ AES-128-GCM (16 байт) + IV (12 байт), затем выполнить ротацию через KeyUpdate.
    assert(c_ap.derive_keys(16, 12).is_ok());
    let next_gen = c_ap.next_generation().unwrap();
    assert(next_gen.derive_keys(16, 12).is_ok());
    print("tls13 full key schedule ok\n");
}
```

## `HKDF-Expand-Label` (§7.1) {#hkdf-expand-label-7-1}

```text
HkdfLabel {
    uint16 length = Length;
    opaque label<7..255> = "tls13 " ++ Label;
    opaque context<0..255> = Context;
}
HKDF-Expand-Label(Secret, Label, Context, Length) =
    HKDF-Expand(Secret, HkdfLabel, Length)
```

```verum
mount core.net.tls13.cipher_suite.{HashKind};
mount core.net.tls13.keyschedule.derive_secret.{LABEL_CLIENT_HS_TRAFFIC};
mount core.net.tls13.keyschedule.hkdf_label.{hkdf_expand_label};
mount core.security.kdf.hkdf.{HkdfError};

fn derive_client_hs(
    secret_bytes: &[Byte],
    transcript_hash: &List<Byte>,
) -> Result<List<Byte>, HkdfError> {
    hkdf_expand_label(
        HashKind.Sha256,
        secret_bytes,
        &LABEL_CLIENT_HS_TRAFFIC,  // "c hs traffic"
        transcript_hash.as_slice(),
        32,
    )
}

fn main() {
    let secret: [Byte; 32] = [0x11 as Byte; 32];
    let mut hash: List<Byte> = [];
    let mut i = 0;
    while i < 32 {
        hash.push(0x22 as Byte);
        i = i + 1;
    }
    let key = derive_client_hs(&secret, &hash).unwrap();
    assert_eq(key.len(), 32);
    print(f"tls13 keyschedule ok: {key.len()}B\n");
}
```

Сетевое кодирование `HkdfLabel` для `"c hs traffic"` с 32-байтовым дайджестом
транскрипта SHA-256:

```text
[0x00 0x20]                                    // length = 32
[0x12]                                         // len("tls13 c hs traffic") = 18
["tls13 c hs traffic"]                         // 18 байт
[0x20]                                         // длина контекста = 32
[Hash(ClientHello || ServerHello)]             // 32 байта контекста
```

## `Derive-Secret` (§7.1) {#derive-secret-7-1}

```text
Derive-Secret(Secret, Label, Messages) =
    HKDF-Expand-Label(Secret, Label, Transcript-Hash(Messages), Hash.length)
```

Канонические метки, определённые в `core.net.tls13.keyschedule.derive_secret`
(все взаимно различны для доменного разделения):

| Метка | Назначение |
| --- | --- |
| `"ext binder"` | Ключ связывания внешнего PSK |
| `"res binder"` | Ключ связывания PSK возобновления сессии |
| `"c e traffic"` | Ранний трафик клиента (0-RTT) |
| `"e exp master"` | Мастер-секрет раннего экспортёра |
| `"c hs traffic"` | Трафик рукопожатия клиента |
| `"s hs traffic"` | Трафик рукопожатия сервера |
| `"c ap traffic"` | Прикладной трафик клиента |
| `"s ap traffic"` | Прикладной трафик сервера |
| `"exp master"` | Мастер-секрет экспортёра |
| `"res master"` | Мастер-секрет возобновления |
| `"derived"` | Переходная метка между стадиями расписания |
| `"finished"` | Вывод MAC-ключа `Finished` |
| `"key"` / `"iv"` | Позаписный ключ AEAD и статический IV |
| `"traffic upd"` | Ротация секрета `KeyUpdate` |
| `"resumption"` | Вывод PSK из `NewSessionTicket` |

## Секреты Early, Handshake и Master (§7.1) {#early-handshake-and-master-secrets-7-1}

### `EarlySecret` {#earlysecret}

```text
EarlySecret  = HKDF-Extract(0x00.., PSK?)          (нулевой PSK, если отсутствует)
binder_key   = Derive-Secret(EarlySecret, "res binder" или "ext binder", "")
c_e_traffic  = Derive-Secret(EarlySecret, "c e traffic", ClientHello)
e_exp_master = Derive-Secret(EarlySecret, "e exp master", ClientHello)
derived_es   = Derive-Secret(EarlySecret, "derived", "")
```

- Конструируется через `EarlySecret.derive_no_psk(hash)` или
  `EarlySecret.derive_with_psk(hash, psk)`.
- `early.early_exporter_master(&client_hello_hash)` принимает дайджест
  транскрипта по всему `ClientHello` (включая PSK-биндеры) и возвращает 32
  байта для SHA-256 или 48 байт для SHA-384.
  `core.net.tls13.handshake.early_data.derive` вычисляет как
  `client_early_traffic`, так и `early_exporter_master`.
- Ключи связывания PSK выводятся через
  `core.net.tls13.handshake.psk.derive_binder_key(&early, flavor)` с
  использованием `BinderFlavor.ResumptionBinder` или
  `BinderFlavor.ExternalBinder`.

### `HandshakeSecret` {#handshakesecret}

```text
HandshakeSecret = HKDF-Extract(derived_es, (EC)DHE shared secret)
c_hs_traffic    = Derive-Secret(HandshakeSecret, "c hs traffic", CH..SH)
s_hs_traffic    = Derive-Secret(HandshakeSecret, "s hs traffic", CH..SH)
derived_hs      = Derive-Secret(HandshakeSecret, "derived", "")
```

### `MasterSecret` {#mastersecret}

```text
MasterSecret      = HKDF-Extract(derived_hs, 0x00..)
c_ap_traffic      = Derive-Secret(MasterSecret, "c ap traffic", CH..SF)
s_ap_traffic      = Derive-Secret(MasterSecret, "s ap traffic", CH..SF)
exporter_master   = Derive-Secret(MasterSecret, "exp master", CH..SF)
resumption_master = Derive-Secret(MasterSecret, "res master", CH..CF)
```

## Преобразование секрета трафика в ключи AEAD и `KeyUpdate` {#traffic-secret-to-aead-keys-and-keyupdate}

`TrafficSecret.derive_keys(key_len, 12)` выводит позаписный ключ AEAD и
12-байтовый статический IV:

```text
key = HKDF-Expand-Label(traffic_secret, "key", "", key_len)
iv  = HKDF-Expand-Label(traffic_secret, "iv",  "", 12)
```

`AeadKind.key_len()` даёт 16 байт для AES-128-GCM / AES-128-CCM и 32 байта для
AES-256-GCM / ChaCha20-Poly1305. Активно согласуемыми наборами шифров
(`CipherSuite.is_supported()`) являются `TlsAes128GcmSha256`,
`TlsAes256GcmSha384` и `TlsChaCha20Poly1305Sha256`.

### Ротация `KeyUpdate` (§4.6.3) {#keyupdate-rotation-4-6-3}

`TrafficSecret.next_generation()` продвигает секрет прикладного трафика:

```text
next_traffic_secret = HKDF-Expand-Label(current_traffic_secret, "traffic upd", "", Hash.len)
```

Инварианты протокола обновления ключей по RFC 8446 §4.6.3, отслеживаемые сессией/вызывающей стороной (`TrafficSecret.next_generation()` выводит следующий секрет, не храня счётчик поколений):

- Каждое направление монотонно продвигает своё поколение (`generation + 1`).
- Поколения передачи и приёма отличаются не более чем на `1`.
- Установка `AeadState` нового поколения через `AeadState.new` сбрасывает позаписный счётчик последовательности в `0`.

### MAC-ключ `Finished` и экспортёры (§4.4.4, §7.5) {#finished-mac-key-and-exporters-4-4-4-7-5}

- `TrafficSecret.finished_key()` расширяет `"finished"` для получения
  HMAC-ключа проверки `Finished`.
- `MasterSecret.exporter_master(&transcript_after_server_fin)` и
  `EarlySecret.early_exporter_master(&transcript_after_ch)` предоставляют
  мастер-секреты экспортёра по RFC 8446 §7.5 для экспортёров ключевого
  материала по RFC 5705 (`derive_secret_with_empty_transcript` +
  `hkdf_expand_label`).
- Защита пакетов QUIC **не** использует экспортёры RFC 5705: согласно RFC 9001
  §5.1, `core.net.quic.connection_sm.keys.derive_space_keys` расширяет
  `TrafficSecret` TLS 1.3 напрямую с метками `"quic key"`, `"quic iv"` и
  `"quic hp"`, а `rotate_space_keys` продвигает секрет с меткой `"quic ku"`
  перед выводом следующего ключа и IV.

## См. также {#see-also}

- [Обзор `core.net.tls13`](/ru/docs/stdlib/net/tls/) — карта модулей и статус.
- [Уровень записей](/ru/docs/stdlib/net/tls/record-layer) — установка `TrafficKeys` в `AeadState`.
- [Криптография QUIC](/ru/docs/stdlib/net/quic/crypto) — вывод ключей QUIC из секретов трафика TLS 1.3.
