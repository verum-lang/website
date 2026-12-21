---
sidebar_position: 4
title: "Розклад ключів TLS 1.3 (RFC 8446 §7)"
description: "HKDF-Expand-Label, Derive-Secret та ланцюг секретів early → handshake → master → traffic."
locale: "uk"
canonicalId: "stdlib/net/tls/keyschedule"
canonicalSha256: "987d812ed35cfcee"
slug: "/uk/docs/stdlib/net/tls/keyschedule"
---

# Розклад ключів TLS 1.3 — RFC 8446 §7 {#tls-1-3-key-schedule-rfc-8446-7}

`core.net.tls13.keyschedule` реалізує повний ланцюг секретів early → handshake →
application із типізованими стадіями. Розклад проходить через чотири типи
секретів (`EarlySecret`, `HandshakeSecret`, `MasterSecret`, `TrafficSecret`),
зберігаючи сирий матеріал у `SecretBytes`:

```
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

Кожен перехід між стадіями є методом типу поточної стадії: сіль для
`HandshakeSecret.derive(...)` виводиться через `EarlySecret.to_handshake_input()`,
а сіль для `MasterSecret.derive(...)` — через `HandshakeSecret.to_master_input()`.
`SecretBytes` обгортає `List<Byte>` як типізований носій секрету; автоматичне
обнулення при знищенні ще не генерується, тож викликачі явно звільняють або
перезаписують чутливі буфери, коли це потрібно.

## HKDF-Expand-Label (§7.1) {#hkdf-expand-label-7-1}

```
HkdfLabel {
    uint16 length = Length;
    opaque label<7..255> = "tls13 " ++ Label;
    opaque context<0..255> = Context;
}
HKDF-Expand-Label(Secret, Label, Context, Length) =
    HKDF-Expand(Secret, HkdfLabel, Length)
```

API:

```verum
mount core.net.tls13.cipher_suite.{HashKind};
mount core.net.tls13.keyschedule.derive_secret.{LABEL_CLIENT_HS_TRAFFIC};
mount core.net.tls13.keyschedule.hkdf_label.{hkdf_expand_label};

let derived = hkdf_expand_label(
    HashKind.Sha256,
    secret_bytes,
    &LABEL_CLIENT_HS_TRAFFIC,      // "c hs traffic"
    transcript_hash.as_slice(),
    32,
)?;
```

Побайтово точний дротовий формат `HkdfLabel` за RFC 8446 §7.1 для
`"c hs traffic"`:

```
[0x00 0x20]                                    ← length = 32
[0x12]                                         ← довжина "tls13 " ++ label (0x12 = 18)
["tls13 c hs traffic"]                         ← 18 байтів
[0x20]                                         ← довжина контексту = 32
[Hash(ClientHello || ServerHello)]             ← байти контексту
```

Див. [`hkdf_expand_label_kat`](#references) та
[`derive_secret_label_bytes`](#references).

## Derive-Secret (§7.1) {#derive-secret-7-1}

```
Derive-Secret(Secret, Label, Messages) =
    HKDF-Expand-Label(Secret, Label, Transcript-Hash(Messages), Hash.length)
```

Каталог міток (`core.net.tls13.keyschedule.derive_secret`):

| Мітка | Призначення |
|-------|-------------|
| `"ext binder"` | Ключ біндера зовнішнього PSK |
| `"res binder"` | Ключ біндера PSK відновлення |
| `"c e traffic"` | Ранній клієнтський трафік (0-RTT) |
| `"e exp master"` | Ранній майстер-секрет експортера |
| `"c hs traffic"` | Клієнтський трафік рукостискання |
| `"s hs traffic"` | Серверний трафік рукостискання |
| `"c ap traffic"` | Клієнтський прикладний трафік |
| `"s ap traffic"` | Серверний прикладний трафік |
| `"exp master"` | Майстер-секрет експортера |
| `"res master"` | Майстер-секрет відновлення |
| `"derived"` | Мітка переходу між стадіями |
| `"finished"` | Виведення ключа MAC для Finished |
| `"key"` / `"iv"` | Позаписні ключ і IV для AEAD |
| `"traffic upd"` | Ротація KeyUpdate |
| `"resumption"` | Виведення PSK із NST |

Див. [`derive_secret_label_distinct`](#references) (підтримка V1).

## Ранній секрет (§7.1) {#early-secret-7-1}

```
EarlySecret = HKDF-Extract(0x00.., PSK?)         (PSK = 32/48 нулів без PSK)
binder_key    = Derive-Secret(EarlySecret, "{res|ext} binder", "")
c_e_traffic   = Derive-Secret(EarlySecret, "c e traffic", ClientHello)
e_exp_master  = Derive-Secret(EarlySecret, "e exp master", ClientHello)
derived_es    = Derive-Secret(EarlySecret, "derived", "")
```

`early.early_exporter_master(&client_hello_hash)` приймає дайджест транскрипту
до повного `ClientHello`, включно з біндерами PSK, і повертає
`Result<SecretBytes, HkdfError>`. Вихід має довжину 32 байти для SHA-256 і 48
байтів для SHA-384. Допоміжна функція ранніх даних
(`core.net.tls13.handshake.early_data.derive`) викликає цей метод і водночас
виводить `client_early_traffic`.

Оберіть ключ біндера PSK за допомогою `derive_binder_key(&early, flavor)` із
`core.net.tls13.handshake.psk`. Використовуйте `BinderFlavor.ResumptionBinder`
для сесійного квитка та `BinderFlavor.ExternalBinder` для зовні наданого PSK.
Вибір задає мітку HKDF у розкладі ключів і розділяє два MAC-біндери для того
самого PSK і транскрипту.

`EarlySecret.derive_no_psk(hash)` створює варіант без PSK, де входом є нульовий
вектор; `EarlySecret.derive_with_psk(hash, psk)` видобуває секрет із наданого
PSK. Див. [`early_secret_paths`](#references) та
[`early_data_budget`](#references).

## Секрет рукостискання (§7.1) {#handshake-secret-7-1}

```
HandshakeSecret = HKDF-Extract(derived_es, (EC)DHE shared)
c_hs_traffic    = Derive-Secret(HandshakeSecret, "c hs traffic", CH..SH)
s_hs_traffic    = Derive-Secret(HandshakeSecret, "s hs traffic", CH..SH)
derived_hs      = Derive-Secret(HandshakeSecret, "derived", "")
```

## Майстер-секрет (§7.1) {#master-secret-7-1}

```
MasterSecret       = HKDF-Extract(derived_hs, 0x00..)        (32/48 нулів)
c_ap_traffic       = Derive-Secret(MasterSecret, "c ap traffic", CH..SF)
s_ap_traffic       = Derive-Secret(MasterSecret, "s ap traffic", CH..SF)
exporter_master    = Derive-Secret(MasterSecret, "exp master", CH..SF)
resumption_master  = Derive-Secret(MasterSecret, "res master", CH..CF)
```

## Трафіковий секрет → ключі AEAD {#traffic-secret-aead-keys}

Позаписні ключ і IV виводяться через `TrafficSecret.derive_keys(key_len, 12)` за
допомогою `HKDF-Expand-Label`:

```
key = HKDF-Expand-Label(traffic_secret, "key", "", key_len)
iv  = HKDF-Expand-Label(traffic_secret, "iv",  "", 12)
```

`AeadKind.key_len()` дає 16 байтів для AES-128-GCM / AES-128-CCM і 32 байти для
AES-256-GCM / ChaCha20-Poly1305. `CipherSuite.is_supported()` активно узгоджує
`TlsAes128GcmSha256`, `TlsAes256GcmSha384` та `TlsChaCha20Poly1305Sha256`.

## Ротація KeyUpdate (§4.6.3 + §7.1) {#keyupdate-rotation-4-6-3-7-1}

`TrafficSecret.next_generation()` переводить прикладний трафіковий секрет до
наступного покоління:

```
next_traffic_secret = HKDF-Expand-Label(current_traffic_secret,
                                        "traffic upd", "", Hash.len)
```

Теорема V2 ([`v2_key_update_theorem`](#references)) перевіряє:

- Монотонність лічильника: `generation_{N+1} = generation_N + 1` для кожного
  напрямку.
- Обмеження розриву сторін: `|generation_tx - generation_rx| ≤ 1` у будь-який
  момент часу.
- Скидання порядкового номера запису: `record_seq = 0` на кожному новому
  поколінні.

## Ключ MAC для Finished {#finished-mac-key}

`TrafficSecret.finished_key()` виводить ключ MAC для повідомлень `Finished`:

```
finished_key = HKDF-Expand-Label(handshake_traffic_secret,
                                 "finished", "", Hash.len)
verify_data  = HMAC-Hash(finished_key, Transcript-Hash(everything))
```

## Експортер (RFC 5705 + §7.5) {#exporter-rfc-5705-7-5}

```
exporter(label, context, length) =
    HKDF-Expand-Label(
        Derive-Secret(exporter_master, label, ""),
        "exporter", Hash(context), length
    )
```

`MasterSecret.exporter_master(&transcript_after_server_fin)` та
`EarlySecret.early_exporter_master(&transcript_after_ch)` відкривають
майстер-секрети експортера RFC 8446 §7.5. Викликачі, що реалізують власні
експортери RFC 5705, комбінують їх із `derive_secret_with_empty_transcript` та
`hkdf_expand_label`.

QUIC **не** використовує експортер RFC 5705 для захисту пакетів: за RFC 9001
§5.1 `core.net.quic.connection_sm.keys.derive_space_keys` безпосередньо
розширює `TrafficSecret` TLS 1.3 через `HKDF-Expand-Label` із мітками
`"quic key"`, `"quic iv"`, `"quic hp"` та `"quic ku"` (для оновлення ключів).

## Теорема V1 {#v1-theorem}

`derive_secret` є ін'єктивним за мітками: різні мітки дають різні вихідні байти
за стандартного припущення HMAC. Теорема V1
([`v1_derive_secret_theorem`](#references)) статично перевіряє відмінність міток
каталогу та контракт довжини виходу через `verum verify`.

## Посилання {#references}

- `vcs/specs/L2-standard/net/tls13/hkdf_expand_label_kat.vr`
- `vcs/specs/L2-standard/net/tls13/derive_secret_label_bytes.vr`
- `vcs/specs/L2-standard/net/tls13/derive_secret_label_distinct.vr`
- `vcs/specs/L2-standard/net/tls13/early_secret_paths.vr`
- `vcs/specs/L2-standard/net/tls13/early_exporter_master_kat.vr`
- `vcs/specs/L2-standard/net/tls13/keyschedule_typecheck.vr`
- `vcs/specs/L2-standard/net/tls13/early_data_budget.vr`
- `vcs/specs/L2-standard/net/tls13/traffic_directional_separation.vr`
- `vcs/specs/L2-standard/net/tls13/traffic_phase_direction.vr`
- `vcs/specs/L2-standard/net/tls13/key_update_rotation_distinct.vr`
- `vcs/specs/L2-standard/net/tls13/v1_derive_secret_theorem.vr`
- `vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr`
- `vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr`
- `vcs/specs/L2-standard/net/tls13/hash_kind_output_len.vr`
- `vcs/specs/L2-standard/net/tls13/binder_flavor_label.vr`
- `vcs/specs/L2-standard/net/kat/rfc8448_simple_1rtt.vr`
