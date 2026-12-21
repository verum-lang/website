---
sidebar_position: 4
title: "Esquema de claves de TLS 1.3 (RFC 8446 §7)"
description: "HKDF-Expand-Label, Derive-Secret y la cadena de secretos early → handshake → master → traffic."
locale: "es"
canonicalId: "stdlib/net/tls/keyschedule"
canonicalSha256: "987d812ed35cfcee"
slug: "/es/docs/stdlib/net/tls/keyschedule"
---

# Esquema de claves de TLS 1.3 — RFC 8446 §7 {#tls-1-3-key-schedule-rfc-8446-7}

`core.net.tls13.keyschedule` implementa la cadena completa de secretos
early → handshake → aplicación mediante etapas tipadas. El esquema recorre
cuatro tipos de secreto (`EarlySecret`, `HandshakeSecret`, `MasterSecret`,
`TrafficSecret`), almacenando el material en bruto en `SecretBytes`:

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

Cada transición de etapa es un método del tipo actual: la sal para
`HandshakeSecret.derive(...)` se obtiene con `EarlySecret.to_handshake_input()`
y la sal para `MasterSecret.derive(...)` con
`HandshakeSecret.to_master_input()`. `SecretBytes` envuelve `List<Byte>` como
portador tipado de secretos; la puesta a cero automática al liberar todavía no
se emite, por lo que los invocadores descartan o sobrescriben explícitamente
los búferes sensibles cuando es necesario.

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

Representación exacta por byte de `HkdfLabel` según RFC 8446 §7.1 para
`"c hs traffic"`:

```
[0x00 0x20]                                    ← longitud = 32
[0x12]                                         ← longitud de "tls13 " ++ label (0x12 = 18)
["tls13 c hs traffic"]                         ← 18 bytes
[0x20]                                         ← longitud de contexto = 32
[Hash(ClientHello || ServerHello)]             ← bytes de contexto
```

Véanse [`hkdf_expand_label_kat`](#references) y
[`derive_secret_label_bytes`](#references).

## Derive-Secret (§7.1) {#derive-secret-7-1}

```
Derive-Secret(Secret, Label, Messages) =
    HKDF-Expand-Label(Secret, Label, Transcript-Hash(Messages), Hash.length)
```

Catálogo de etiquetas (`core.net.tls13.keyschedule.derive_secret`):

| Etiqueta | Propósito |
|-------|---------|
| `"ext binder"` | Clave binder de PSK externa |
| `"res binder"` | Clave binder de PSK de reanudación |
| `"c e traffic"` | Tráfico temprano del cliente (0-RTT) |
| `"e exp master"` | Secreto maestro exportador temprano |
| `"c hs traffic"` | Tráfico de handshake del cliente |
| `"s hs traffic"` | Tráfico de handshake del servidor |
| `"c ap traffic"` | Tráfico de aplicación del cliente |
| `"s ap traffic"` | Tráfico de aplicación del servidor |
| `"exp master"` | Secreto maestro exportador |
| `"res master"` | Secreto maestro de reanudación |
| `"derived"` | Etiqueta de avance entre etapas |
| `"finished"` | Derivación de clave MAC de Finished |
| `"key"` / `"iv"` | Clave / IV AEAD por registro |
| `"traffic upd"` | Rotación KeyUpdate |
| `"resumption"` | Derivación NST → PSK |

Véase [`derive_secret_label_distinct`](#references) (soporte V1).

## Secreto temprano (§7.1) {#early-secret-7-1}

```
EarlySecret = HKDF-Extract(0x00.., PSK?)         (PSK = 32/48 ceros si no hay PSK)
binder_key    = Derive-Secret(EarlySecret, "{res|ext} binder", "")
c_e_traffic   = Derive-Secret(EarlySecret, "c e traffic", ClientHello)
e_exp_master  = Derive-Secret(EarlySecret, "e exp master", ClientHello)
derived_es    = Derive-Secret(EarlySecret, "derived", "")
```

`early.early_exporter_master(&client_hello_hash)` recibe el resumen de la
transcripción hasta el `ClientHello` completo, incluidos los binders PSK, y
devuelve `Result<SecretBytes, HkdfError>`. Su salida mide 32 bytes para
SHA-256 y 48 bytes para SHA-384. El asistente de datos tempranos
(`core.net.tls13.handshake.early_data.derive`) invoca este método y deriva
junto a él `client_early_traffic`.

Seleccione la clave binder de PSK con `derive_binder_key(&early, flavor)` de
`core.net.tls13.handshake.psk`. Use `BinderFlavor.ResumptionBinder` para un
ticket de sesión y `BinderFlavor.ExternalBinder` para una PSK aprovisionada
externamente. La elección determina la etiqueta HKDF usada por el esquema y
separa ambos MAC de binder para la misma PSK y transcripción.

`EarlySecret.derive_no_psk(hash)` produce la variante sin PSK con vector de
ceros como entrada; `EarlySecret.derive_with_psk(hash, psk)` extrae a partir
de una PSK proporcionada. Véanse [`early_secret_paths`](#references) y
[`early_data_budget`](#references).

## Secreto de handshake (§7.1) {#handshake-secret-7-1}

```
HandshakeSecret = HKDF-Extract(derived_es, (EC)DHE shared)
c_hs_traffic    = Derive-Secret(HandshakeSecret, "c hs traffic", CH..SH)
s_hs_traffic    = Derive-Secret(HandshakeSecret, "s hs traffic", CH..SH)
derived_hs      = Derive-Secret(HandshakeSecret, "derived", "")
```

## Secreto maestro (§7.1) {#master-secret-7-1}

```
MasterSecret       = HKDF-Extract(derived_hs, 0x00..)        (32/48 ceros)
c_ap_traffic       = Derive-Secret(MasterSecret, "c ap traffic", CH..SF)
s_ap_traffic       = Derive-Secret(MasterSecret, "s ap traffic", CH..SF)
exporter_master    = Derive-Secret(MasterSecret, "exp master", CH..SF)
resumption_master  = Derive-Secret(MasterSecret, "res master", CH..CF)
```

## Secreto de tráfico → claves AEAD {#traffic-secret-aead-keys}

La clave y el IV por registro se derivan con
`TrafficSecret.derive_keys(key_len, 12)` mediante `HKDF-Expand-Label`:

```
key = HKDF-Expand-Label(traffic_secret, "key", "", key_len)
iv  = HKDF-Expand-Label(traffic_secret, "iv",  "", 12)
```

`AeadKind.key_len()` devuelve 16 bytes para AES-128-GCM / AES-128-CCM y 32
bytes para AES-256-GCM / ChaCha20-Poly1305. `CipherSuite.is_supported()`
negocia activamente `TlsAes128GcmSha256`, `TlsAes256GcmSha384` y
`TlsChaCha20Poly1305Sha256`.

## Rotación KeyUpdate (§4.6.3 + §7.1) {#keyupdate-rotation-4-6-3-7-1}

`TrafficSecret.next_generation()` avanza el secreto de tráfico de aplicación:

```
next_traffic_secret = HKDF-Expand-Label(current_traffic_secret,
                                        "traffic upd", "", Hash.len)
```

El teorema V2 ([`v2_key_update_theorem`](#references)) verifica:

- Monotonía del contador: `generation_{N+1} = generation_N + 1` por dirección.
- Tope de desfase entre pares: `|generation_tx - generation_rx| ≤ 1` en todo momento.
- Reinicio de secuencia por registro: `record_seq = 0` en cada nueva generación.

## Clave MAC de Finished {#finished-mac-key}

`TrafficSecret.finished_key()` deriva la clave MAC para mensajes `Finished`:

```
finished_key = HKDF-Expand-Label(handshake_traffic_secret,
                                 "finished", "", Hash.len)
verify_data  = HMAC-Hash(finished_key, Transcript-Hash(everything))
```

## Exportador (RFC 5705 + §7.5) {#exporter-rfc-5705-7-5}

```
exporter(label, context, length) =
    HKDF-Expand-Label(
        Derive-Secret(exporter_master, label, ""),
        "exporter", Hash(context), length
    )
```

`MasterSecret.exporter_master(&transcript_after_server_fin)` y
`EarlySecret.early_exporter_master(&transcript_after_ch)` exponen los secretos
maestros exportadores de RFC 8446 §7.5. Quienes implementen exportadores
RFC 5705 personalizados los combinan con `derive_secret_with_empty_transcript`
y `hkdf_expand_label`.

QUIC **no** emplea el exportador RFC 5705 para la protección de paquetes:
según RFC 9001 §5.1, `core.net.quic.connection_sm.keys.derive_space_keys`
expande directamente el `TrafficSecret` de TLS 1.3 con `HKDF-Expand-Label`
usando las etiquetas `"quic key"`, `"quic iv"`, `"quic hp"` y `"quic ku"`
(para actualizaciones de claves).

## Teorema V1 {#v1-theorem}

`derive_secret` es inyectivo respecto a la etiqueta: etiquetas distintas
producen bytes de salida distintos bajo el supuesto estándar de HMAC. V1
([`v1_derive_secret_theorem`](#references)) verifica estáticamente la
distinción por pares del catálogo de etiquetas y el contrato de longitud de
salida mediante `verum verify`.

## Referencias {#references}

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
