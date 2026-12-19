---
sidebar_position: 4
title: "Расписание ключей TLS 1.3 (RFC 8446 §7)"
description: "HKDF-Expand-Label, Derive-Secret и цепочка секретов early → handshake → master → traffic."
locale: "ru"
canonicalId: "stdlib/net/tls/keyschedule"
canonicalSha256: "61f112ef4db2be3b"
slug: "/ru/docs/stdlib/net/tls/keyschedule"
---

# Расписание ключей TLS 1.3 — RFC 8446 §7 {#tls-1-3-key-schedule-rfc-8446-7}

Модуль `core.net.tls13.keyschedule` реализует полную цепочку секретов
early → handshake → application с типизированными стадиями. Расписание проходит
через четыре вида секретов:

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

Каждый переход является методом типа текущей стадии; вы не можете вызвать
`HandshakeSecret.client_traffic()`, предварительно не пройдя через
`EarlySecret.to_handshake_input()`.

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
mount core.net.tls13.keyschedule.hkdf_label.{hkdf_expand_label};

let derived = hkdf_expand_label(
    HashKind.Sha256,
    secret_bytes,
    &LABEL_CLIENT_HS_TRAFFIC,      // "c hs traffic"
    transcript_hash.as_slice(),
    32,
)?;
```

Побайтово точный проводной формат `HkdfLabel` по RFC 8446 §7.1 для `"c hs traffic"`:

```
[0x00 0x20]                                    ← length = 32
[0x12]                                         ← длина "tls13 " ++ label (0x12 = 18)
["tls13 c hs traffic"]                         ← 18 байт
[0x20]                                         ← длина context = 32
[Hash(ClientHello || ServerHello)]             ← байты context
```

См. [`hkdf_expand_label_kat`](#references) и
[`derive_secret_label_bytes`](#references).

## Derive-Secret (§7.1) {#derive-secret-7-1}

```
Derive-Secret(Secret, Label, Messages) =
    HKDF-Expand-Label(Secret, Label, Transcript-Hash(Messages), Hash.length)
```

Каталог меток (`core.net.tls13.keyschedule.derive_secret`):

| Метка | Назначение |
|-------|------------|
| `"ext binder"` | Ключ связывателя внешнего PSK |
| `"res binder"` | Ключ связывателя PSK возобновления |
| `"c e traffic"` | Ранний трафик клиента (0-RTT) |
| `"e exp master"` | Мастер-секрет раннего экспортёра |
| `"c hs traffic"` | Трафик рукопожатия клиента |
| `"s hs traffic"` | Трафик рукопожатия сервера |
| `"c ap traffic"` | Прикладной трафик клиента |
| `"s ap traffic"` | Прикладной трафик сервера |
| `"exp master"` | Мастер-секрет экспортёра |
| `"res master"` | Мастер-секрет возобновления |
| `"derived"` | Проходная метка между стадиями |
| `"finished"` | Выведение ключа Finished-MAC |
| `"key"` / `"iv"` | Позаписный ключ / IV AEAD |
| `"traffic upd"` | Ротация KeyUpdate |
| `"resumption"` | Выведение NST → PSK |

См. [`derive_secret_label_distinct`](#references) (поддержка V1).

## Ранний секрет (§7.1) {#early-secret-7-1}

```
EarlySecret = HKDF-Extract(0x00.., PSK?)         (PSK = 32/48 нулей при отсутствии PSK)
binder_key    = Derive-Secret(EarlySecret, "{res|ext} binder", "")
c_e_traffic   = Derive-Secret(EarlySecret, "c e traffic", ClientHello)
e_exp_master  = Derive-Secret(EarlySecret, "e exp master", ClientHello)
derived_es    = Derive-Secret(EarlySecret, "derived", "")
```

`early.early_exporter_master(&client_hello_hash)` принимает дайджест транскрипта
по всему ClientHello целиком, включая связыватели PSK, и возвращает
`Result<SecretBytes, HkdfError>`. Его вывод составляет 32 байта для SHA-256 и
48 байт для SHA-384. Рукопожатие с ранними данными вызывает этот метод и выводит
секрет клиентского трафика отдельно.

Выбирайте ключ связывателя PSK с помощью `derive_binder_key(&early, flavor)` из
`core.net.tls13.handshake.psk`. Используйте `BinderFlavor.ResumptionBinder` для
билета сессии и `BinderFlavor.ExternalBinder` для внешне предоставленного
PSK. Выбор определяет метку HKDF, используемую расписанием ключей, и разделяет
два MAC связывателя для одного и того же PSK и транскрипта.

`EarlySecret.derive_no_psk(hash)` формирует вариант без PSK, где
вход PSK является полностью нулевым вектором. См.
[`early_secret_paths`](#references) и
[`early_data_budget`](#references).

## Секрет рукопожатия (§7.1) {#handshake-secret-7-1}

```
HandshakeSecret = HKDF-Extract(derived_es, (EC)DHE shared)
c_hs_traffic    = Derive-Secret(HandshakeSecret, "c hs traffic", CH..SH)
s_hs_traffic    = Derive-Secret(HandshakeSecret, "s hs traffic", CH..SH)
derived_hs      = Derive-Secret(HandshakeSecret, "derived", "")
```

## Мастер-секрет (§7.1) {#master-secret-7-1}

```
MasterSecret       = HKDF-Extract(derived_hs, 0x00..)        (32/48 нулей)
c_ap_traffic       = Derive-Secret(MasterSecret, "c ap traffic", CH..SF)
s_ap_traffic       = Derive-Secret(MasterSecret, "s ap traffic", CH..SF)
exporter_master    = Derive-Secret(MasterSecret, "exp master", CH..SF)
resumption_master  = Derive-Secret(MasterSecret, "res master", CH..CF)
```

## Секрет трафика → ключи AEAD {#traffic-secret-aead-keys}

Позаписный ключ / IV выводится через HKDF-Expand-Label от
секрета трафика соответствующей стадии:

```
key = HKDF-Expand-Label(traffic_secret, "key", "", key_len)
iv  = HKDF-Expand-Label(traffic_secret, "iv",  "", 12)
```

`key_len` равен 16 для AES-128-GCM / AES-128-CCM, 32 для AES-256-GCM /
ChaCha20-Poly1305.

## Ротация KeyUpdate (§4.6.3 + §7.1) {#keyupdate-rotation-4-6-3-7-1}

```
next_traffic_secret = HKDF-Expand-Label(current_traffic_secret,
                                        "traffic upd", "", Hash.len)
```

Теорема V2 ([`v2_key_update_theorem`](#references)) доказывает:

- Монотонность счётчика: `generation_{N+1} = generation_N + 1` для каждого
  направления.
- Ограничение расхождения между узлами: `|generation_tx - generation_rx| ≤ 1` в любой момент времени.
- Сброс порядкового номера записи: `record_seq = 0` на каждом новом поколении.

## Ключ Finished MAC {#finished-mac-key}

```
finished_key = HKDF-Expand-Label(handshake_traffic_secret,
                                 "finished", "", Hash.len)
verify_data  = HMAC-Hash(finished_key, Transcript-Hash(everything))
```

## Экспортёр (RFC 5705 + §7.5) {#exporter-rfc-5705-7-5}

```
exporter(label, context, length) =
    HKDF-Expand-Label(
        Derive-Secret(exporter_master, label, ""),
        "exporter", Hash(context), length
    )
```

Используется протоколом QUIC для выведения секретов трафика QUIC после рукопожатия
(метки `"quic key"`, `"quic iv"`, `"quic hp"`).

## Теорема V1 {#v1-theorem}

`derive_secret` инъективна по меткам: различные метки дают различные
выходные байты с подавляющей вероятностью при стандартном допущении
HMAC. V1 ([`v1_derive_secret_theorem`](#references))
доказывает контракт различимости каталога меток + длины вывода
через слой SMT.

## Ссылки {#references}

- `vcs/specs/L2-standard/net/tls13/hkdf_expand_label_kat.vr`
- `vcs/specs/L2-standard/net/tls13/derive_secret_label_bytes.vr`
- `vcs/specs/L2-standard/net/tls13/derive_secret_label_distinct.vr`
- `vcs/specs/L2-standard/net/tls13/early_secret_paths.vr`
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
