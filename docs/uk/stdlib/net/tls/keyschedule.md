---
sidebar_position: 4
title: "Розклад ключів TLS 1.3 (RFC 8446 §7)"
description: "HKDF-Expand-Label, Derive-Secret і типізований ланцюг EarlySecret -> HandshakeSecret -> MasterSecret -> TrafficSecret."
status: partial
status_detail: "Набір core-tests/net/tls13/keyschedule та виділені набори підмодулів keyschedule/{hkdf_label, derive_secret, schedule} проходять під інтерпретатором, охоплюючи кодування HKDF-Expand-Label, Derive-Secret, виведення ланцюга EarlySecret -> HandshakeSecret -> MasterSecret -> TrafficSecret, derive_keys, finished_key та ротацію KeyUpdate для SHA-256 і SHA-384; паритет нативного AOT відстежується окремо."
locale: "uk"
canonicalId: "stdlib/net/tls/keyschedule"
canonicalSha256: "2956b3d9563d5f60"
slug: "/uk/docs/stdlib/net/tls/keyschedule"
---

# Розклад ключів TLS 1.3 — RFC 8446 §7 {#tls-1-3-key-schedule-rfc-8446-7}

`core.net.tls13.keyschedule` реалізує повний ланцюг секретів early → handshake →
application за RFC 8446 §7.1, використовуючи окремі типи для кожної стадії
(`EarlySecret`, `HandshakeSecret`, `MasterSecret`, `TrafficSecret`), які спираються
на `SecretBytes`:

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

Переходи між стадіями є явними методами типу поточної стадії: отримайте сіль
переходу для `HandshakeSecret.derive(...)` через `EarlySecret.to_handshake_input()`
і для `MasterSecret.derive(...)` через `HandshakeSecret.to_master_input()`.
`SecretBytes` обгортає `List<Byte>` як типізований носій секрету; автоматичне
занулення під час `drop` компілятор іще не генерує, тому за потреби викликачі
повинні перезаписувати чутливі буфери явно.

## Швидкий старт {#quick-start}

```verum
mount core.net.tls13.cipher_suite.{HashKind};
mount core.net.tls13.keyschedule.schedule.{
    EarlySecret, HandshakeSecret, MasterSecret,
};

fn main() {
    let sh_hash: [Byte; 32] = [0x20_u8; 32];
    let sf_hash: [Byte; 32] = [0x30_u8; 32];
    let dhe_shared: [Byte; 32] = [0x50_u8; 32];

    // 1. Ланцюг секретів Early -> Handshake -> Master (SHA-256).
    let early = EarlySecret.derive_no_psk(HashKind.Sha256).unwrap();
    let hs_in = early.to_handshake_input().unwrap();
    let hs = HandshakeSecret.derive(HashKind.Sha256, hs_in.as_slice(), &dhe_shared[..]).unwrap();
    let c_hs = hs.client_traffic(&sh_hash[..]).unwrap();
    assert_eq(c_hs.finished_key().unwrap().len(), 32);

    let master_in = hs.to_master_input().unwrap();
    let master = MasterSecret.derive(HashKind.Sha256, master_in.as_slice()).unwrap();
    let c_ap = master.client_traffic(&sf_hash[..]).unwrap();

    // 2. Вивести ключ AES-128-GCM (16 Б) + IV (12 Б), а потім виконати ротацію через KeyUpdate.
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

Дротове кодування `HkdfLabel` для `"c hs traffic"` із 32-байтовим дайджестом
транскрипту SHA-256:

```text
[0x00 0x20]                                    // length = 32
[0x12]                                         // len("tls13 c hs traffic") = 18
["tls13 c hs traffic"]                         // 18 байтів
[0x20]                                         // довжина контексту = 32
[Hash(ClientHello || ServerHello)]             // 32 байти контексту
```

## `Derive-Secret` (§7.1) {#derive-secret-7-1}

```text
Derive-Secret(Secret, Label, Messages) =
    HKDF-Expand-Label(Secret, Label, Transcript-Hash(Messages), Hash.length)
```

Канонічні мітки, визначені в `core.net.tls13.keyschedule.derive_secret`
(усі взаємно різні для розділення доменів):

| Мітка | Призначення |
| --- | --- |
| `"ext binder"` | Ключ зв'язування зовнішнього PSK |
| `"res binder"` | Ключ зв'язування PSK відновлення сесії |
| `"c e traffic"` | Ранній клієнтський трафік (0-RTT) |
| `"e exp master"` | Ранній майстер-секрет експортера |
| `"c hs traffic"` | Клієнтський трафік рукостискання |
| `"s hs traffic"` | Серверний трафік рукостискання |
| `"c ap traffic"` | Клієнтський прикладний трафік |
| `"s ap traffic"` | Серверний прикладний трафік |
| `"exp master"` | Майстер-секрет експортера |
| `"res master"` | Майстер-секрет відновлення сесії |
| `"derived"` | Мітка переходу між стадіями розкладу |
| `"finished"` | Виведення MAC-ключа для `Finished` |
| `"key"` / `"iv"` | Ключ AEAD і статичний IV на кожен запис |
| `"traffic upd"` | Ротація секрету `KeyUpdate` |
| `"resumption"` | Виведення PSK із `NewSessionTicket` |

## Ранні, рукостискання та майстер-секрети (§7.1) {#early-handshake-and-master-secrets-7-1}

### `EarlySecret` {#earlysecret}

```text
EarlySecret  = HKDF-Extract(0x00.., PSK?)          (нульовий PSK, якщо відсутній)
binder_key   = Derive-Secret(EarlySecret, "res binder" or "ext binder", "")
c_e_traffic  = Derive-Secret(EarlySecret, "c e traffic", ClientHello)
e_exp_master = Derive-Secret(EarlySecret, "e exp master", ClientHello)
derived_es   = Derive-Secret(EarlySecret, "derived", "")
```

- Конструюйте через `EarlySecret.derive_no_psk(hash)` або `EarlySecret.derive_with_psk(hash, psk)`.
- `early.early_exporter_master(&client_hello_hash)` приймає дайджест транскрипту через повний `ClientHello` (включно з PSK-зв'язувачами) і повертає 32 байти для SHA-256 або 48 байтів для SHA-384. `core.net.tls13.handshake.early_data.derive` обчислює як `client_early_traffic`, так і `early_exporter_master`.
- Виводьте ключі зв'язувачів PSK за допомогою `core.net.tls13.handshake.psk.derive_binder_key(&early, flavor)`, передаючи `BinderFlavor.ResumptionBinder` або `BinderFlavor.ExternalBinder`.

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

## Секрет трафіку у ключі AEAD та `KeyUpdate` {#traffic-secret-to-aead-keys-and-keyupdate}

`TrafficSecret.derive_keys(key_len, 12)` виводить ключ AEAD та 12-байтовий статичний IV на кожен запис:

```text
key = HKDF-Expand-Label(traffic_secret, "key", "", key_len)
iv  = HKDF-Expand-Label(traffic_secret, "iv",  "", 12)
```

`AeadKind.key_len()` дає 16 байтів для AES-128-GCM / AES-128-CCM і 32 байти для AES-256-GCM / ChaCha20-Poly1305. Набори шифрів, що активно узгоджуються (`CipherSuite.is_supported()`), — це `TlsAes128GcmSha256`, `TlsAes256GcmSha384` і `TlsChaCha20Poly1305Sha256`.

### Ротація `KeyUpdate` (§4.6.3) {#keyupdate-rotation-4-6-3}

`TrafficSecret.next_generation()` просуває секрет прикладного трафіку:

```text
next_traffic_secret = HKDF-Expand-Label(current_traffic_secret, "traffic upd", "", Hash.len)
```

Інваріанти протоколу оновлення ключів RFC 8446 §4.6.3, які відстежує сесія або викликач (`TrafficSecret.next_generation()` виводить наступний секрет без збереження лічильника поколінь):

- Кожен напрямок просуває своє покоління монотонно (`generation + 1`).
- Покоління передавання та приймання залишаються в межах щонайбільше `1` одне від одного.
- Встановлення `AeadState` нового покоління через `AeadState.new` скидає лічильник послідовності записів до `0`.

### MAC-ключ `Finished` та експортери (§4.4.4, §7.5) {#finished-mac-key-and-exporters-4-4-4-7-5}

- `TrafficSecret.finished_key()` розширює `"finished"` для отримання HMAC-ключа перевірки `Finished`.
- `MasterSecret.exporter_master(&transcript_after_server_fin)` та `EarlySecret.early_exporter_master(&transcript_after_ch)` відкривають майстер-секрети експортера RFC 8446 §7.5 для експортерів ключового матеріалу RFC 5705 (`derive_secret_with_empty_transcript` + `hkdf_expand_label`).
- Захист пакетів QUIC **не** використовує експортери RFC 5705: згідно з RFC 9001 §5.1, `core.net.quic.connection_sm.keys.derive_space_keys` розширює `TrafficSecret` TLS 1.3 безпосередньо мітками `"quic key"`, `"quic iv"` і `"quic hp"`, тоді як `rotate_space_keys` просуває секрет із `"quic ku"` перед виведенням наступних ключа та IV.

## Див. також {#see-also}

- [Огляд `core.net.tls13`](/uk/docs/stdlib/net/tls/) — карта модулів і статус.
- [Рівень записів](/uk/docs/stdlib/net/tls/record-layer) — встановлення `TrafficKeys` у `AeadState`.
- [Криптографія QUIC](/uk/docs/stdlib/net/quic/crypto) — виведення ключів QUIC із секретів трафіку TLS 1.3.
