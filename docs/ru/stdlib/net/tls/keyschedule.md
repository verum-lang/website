---
sidebar_position: 4
title: "Расписание ключей TLS 1.3 (RFC 8446 §7)"
description: "HKDF-Expand-Label, Derive-Secret и цепочка секретов early → handshake → master → traffic."
locale: "ru"
canonicalId: "stdlib/net/tls/keyschedule"
canonicalSha256: "987d812ed35cfcee"
slug: "/ru/docs/stdlib/net/tls/keyschedule"
---

# Расписание ключей TLS 1.3 — RFC 8446 §7 {#tls-1-3-key-schedule-rfc-8446-7}

`core.net.tls13.keyschedule` реализует полную цепочку секретов early → handshake
→ application с типизированными стадиями. Расписание проходит через четыре типа
секретов (`EarlySecret`, `HandshakeSecret`, `MasterSecret`, `TrafficSecret`),
храня сырой материал в `SecretBytes`:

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

Каждый переход между стадиями является методом типа текущей стадии: соль для
`HandshakeSecret.derive(...)` выводится через `EarlySecret.to_handshake_input()`,
а соль для `MasterSecret.derive(...)` — через `HandshakeSecret.to_master_input()`.
`SecretBytes` оборачивает `List<Byte>` как типизированный носитель секрета;
автоматическое обнуление при удалении ещё не генерируется, поэтому вызывающая
сторона явно освобождает или перезаписывает чувствительные буферы при
необходимости.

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

Побайтово точное проводное представление `HkdfLabel` по RFC 8446 §7.1 для
`"c hs traffic"`:

```
[0x00 0x20]                                    ← length = 32
[0x12]                                         ← длина "tls13 " ++ label (0x12 = 18)
["tls13 c hs traffic"]                         ← 18 байт
[0x20]                                         ← длина контекста = 32
[Hash(ClientHello || ServerHello)]             ← байты контекста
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
| `"ext binder"` | Ключ биндера внешнего PSK |
| `"res binder"` | Ключ биндера PSK возобновления |
| `"c e traffic"` | Ранний клиентский трафик (0-RTT) |
| `"e exp master"` | Ранний мастер-секрет экспортёра |
| `"c hs traffic"` | Клиентский трафик рукопожатия |
| `"s hs traffic"` | Серверный трафик рукопожатия |
| `"c ap traffic"` | Клиентский прикладной трафик |
| `"s ap traffic"` | Серверный прикладной трафик |
| `"exp master"` | Мастер-секрет экспортёра |
| `"res master"` | Мастер-секрет возобновления |
| `"derived"` | Метка перехода между стадиями |
| `"finished"` | Вывод ключа MAC для Finished |
| `"key"` / `"iv"` | Позаписные ключ и IV для AEAD |
| `"traffic upd"` | Ротация KeyUpdate |
| `"resumption"` | Вывод PSK из NST |

См. [`derive_secret_label_distinct`](#references) (поддержка V1).

## Ранний секрет (§7.1) {#early-secret-7-1}

```
EarlySecret = HKDF-Extract(0x00.., PSK?)         (PSK = 32/48 нулей без PSK)
binder_key    = Derive-Secret(EarlySecret, "{res|ext} binder", "")
c_e_traffic   = Derive-Secret(EarlySecret, "c e traffic", ClientHello)
e_exp_master  = Derive-Secret(EarlySecret, "e exp master", ClientHello)
derived_es    = Derive-Secret(EarlySecret, "derived", "")
```

`early.early_exporter_master(&client_hello_hash)` принимает хеш транскрипта по
полному `ClientHello`, включая биндеры PSK, и возвращает
`Result<SecretBytes, HkdfError>`. Длина вывода составляет 32 байта для SHA-256 и
48 байт для SHA-384. Вспомогательная функция ранних данных
(`core.net.tls13.handshake.early_data.derive`) вызывает этот метод и параллельно
выводит `client_early_traffic`.

Ключ биндера PSK выбирается функцией `derive_binder_key(&early, flavor)` из
`core.net.tls13.handshake.psk`. Используйте `BinderFlavor.ResumptionBinder` для
сессионного билета и `BinderFlavor.ExternalBinder` для внешне настроенного PSK.
Этот выбор задаёт метку HKDF в расписании ключей и разделяет два MAC-биндера для
одного и того же PSK и транскрипта.

`EarlySecret.derive_no_psk(hash)` создаёт вариант без PSK, где входом служит
нулевой вектор; `EarlySecret.derive_with_psk(hash, psk)` выполняет извлечение из
переданного PSK. См. [`early_secret_paths`](#references) и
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

## Трафиковый секрет → ключи AEAD {#traffic-secret-aead-keys}

Позаписные ключ и IV выводятся методом `TrafficSecret.derive_keys(key_len, 12)`
через `HKDF-Expand-Label`:

```
key = HKDF-Expand-Label(traffic_secret, "key", "", key_len)
iv  = HKDF-Expand-Label(traffic_secret, "iv",  "", 12)
```

`AeadKind.key_len()` возвращает 16 байт для AES-128-GCM / AES-128-CCM и 32 байта
для AES-256-GCM / ChaCha20-Poly1305. `CipherSuite.is_supported()` активно
согласует `TlsAes128GcmSha256`, `TlsAes256GcmSha384` и
`TlsChaCha20Poly1305Sha256`.

## Ротация KeyUpdate (§4.6.3 + §7.1) {#keyupdate-rotation-4-6-3-7-1}

`TrafficSecret.next_generation()` переводит прикладной трафиковый секрет на
следующее поколение:

```
next_traffic_secret = HKDF-Expand-Label(current_traffic_secret,
                                        "traffic upd", "", Hash.len)
```

Теорема V2 ([`v2_key_update_theorem`](#references)) проверяет:

- Монотонность счётчика: `generation_{N+1} = generation_N + 1` в каждом
  направлении.
- Ограничение расхождения сторон: `|generation_tx - generation_rx| ≤ 1` в любой
  момент времени.
- Сброс порядкового номера записи: `record_seq = 0` на каждом новом поколении.

## Ключ MAC для Finished {#finished-mac-key}

`TrafficSecret.finished_key()` выводит ключ MAC для сообщений `Finished`:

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

`MasterSecret.exporter_master(&transcript_after_server_fin)` и
`EarlySecret.early_exporter_master(&transcript_after_ch)` предоставляют
мастер-секреты экспортёра RFC 8446 §7.5. Вызывающий код, реализующий собственные
экспортёры RFC 5705, комбинирует их с `derive_secret_with_empty_transcript` и
`hkdf_expand_label`.

QUIC **не** использует экспортёр RFC 5705 для защиты пакетов: согласно RFC 9001
§5.1, `core.net.quic.connection_sm.keys.derive_space_keys` напрямую расширяет
`TrafficSecret` TLS 1.3 через `HKDF-Expand-Label` с метками `"quic key"`,
`"quic iv"`, `"quic hp"` и `"quic ku"` (для обновления ключей).

## Теорема V1 {#v1-theorem}

`derive_secret` инъективен по меткам: различные метки дают различные выходные
байты при стандартном предположении HMAC. Теорема V1
([`v1_derive_secret_theorem`](#references)) статически проверяет различность
меток каталога и контракт длины вывода через `verum verify`.

## Ссылки {#references}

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
