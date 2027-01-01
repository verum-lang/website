---
sidebar_position: 4
title: "Esquema de claves de TLS 1.3 (RFC 8446 §7)"
description: "HKDF-Expand-Label, Derive-Secret y la cadena tipada EarlySecret -> HandshakeSecret -> MasterSecret -> TrafficSecret."
status: partial
status_detail: "core-tests/net/tls13/keyschedule y las suites dedicadas de submódulos keyschedule/{hkdf_label, derive_secret, schedule} pasan bajo el intérprete cubriendo la codificación HKDF-Expand-Label, Derive-Secret, la derivación EarlySecret -> HandshakeSecret -> MasterSecret -> TrafficSecret, derive_keys, finished_key y la rotación KeyUpdate en SHA-256 y SHA-384; la paridad con AOT nativo se sigue por separado."
locale: "es"
canonicalId: "stdlib/net/tls/keyschedule"
canonicalSha256: "2956b3d9563d5f60"
slug: "/es/docs/stdlib/net/tls/keyschedule"
---

# Esquema de claves de TLS 1.3 — RFC 8446 §7 {#tls-1-3-key-schedule-rfc-8446-7}

`core.net.tls13.keyschedule` implementa la cadena completa de secretos early → handshake → aplicación de RFC 8446 §7.1 usando tipos distintos para cada etapa (`EarlySecret`, `HandshakeSecret`, `MasterSecret`, `TrafficSecret`) respaldados por `SecretBytes`:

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

Las transiciones de etapa son métodos explícitos en el tipo de la etapa actual: obtén la sal de avance para `HandshakeSecret.derive(...)` mediante `EarlySecret.to_handshake_input()` y para `MasterSecret.derive(...)` mediante `HandshakeSecret.to_master_input()`. `SecretBytes` envuelve `List<Byte>` como portador tipado de secretos; el compilador aún no emite limpieza automática a cero al salir de ámbito (*zeroization on drop*), por lo que quienes llamen deben sobrescribir los búferes sensibles explícitamente cuando sea necesario.

## Inicio rápido {#quick-start}

```verum
mount core.net.tls13.cipher_suite.{HashKind};
mount core.net.tls13.keyschedule.schedule.{
    EarlySecret, HandshakeSecret, MasterSecret,
};

fn main() {
    let sh_hash: [Byte; 32] = [0x20_u8; 32];
    let sf_hash: [Byte; 32] = [0x30_u8; 32];
    let dhe_shared: [Byte; 32] = [0x50_u8; 32];

    // 1. Cadena de secretos Early -> Handshake -> Master (SHA-256).
    let early = EarlySecret.derive_no_psk(HashKind.Sha256).unwrap();
    let hs_in = early.to_handshake_input().unwrap();
    let hs = HandshakeSecret.derive(HashKind.Sha256, hs_in.as_slice(), &dhe_shared[..]).unwrap();
    let c_hs = hs.client_traffic(&sh_hash[..]).unwrap();
    assert_eq(c_hs.finished_key().unwrap().len(), 32);

    let master_in = hs.to_master_input().unwrap();
    let master = MasterSecret.derive(HashKind.Sha256, master_in.as_slice()).unwrap();
    let c_ap = master.client_traffic(&sf_hash[..]).unwrap();

    // 2. Deriva la clave AES-128-GCM (16 B) + IV (12 B) y luego rota mediante KeyUpdate.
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

Codificación en el cable de `HkdfLabel` para `"c hs traffic"` con un resumen de transcripción SHA-256 de 32 bytes:

```text
[0x00 0x20]                                    // longitud = 32
[0x12]                                         // len("tls13 c hs traffic") = 18
["tls13 c hs traffic"]                         // 18 bytes
[0x20]                                         // longitud del contexto = 32
[Hash(ClientHello || ServerHello)]             // 32 bytes de contexto
```

## `Derive-Secret` (§7.1) {#derive-secret-7-1}

```text
Derive-Secret(Secret, Label, Messages) =
    HKDF-Expand-Label(Secret, Label, Transcript-Hash(Messages), Hash.length)
```

Etiquetas canónicas definidas en `core.net.tls13.keyschedule.derive_secret` (todas mutuamente distintas para separación de dominios):

| Etiqueta | Propósito |
| --- | --- |
| `"ext binder"` | Clave de enlace (*binder*) para PSK externa |
| `"res binder"` | Clave de enlace (*binder*) para PSK de reanudación |
| `"c e traffic"` | Tráfico temprano del cliente (0-RTT) |
| `"e exp master"` | Secreto maestro exportador temprano |
| `"c hs traffic"` | Tráfico de *handshake* del cliente |
| `"s hs traffic"` | Tráfico de *handshake* del servidor |
| `"c ap traffic"` | Tráfico de aplicación del cliente |
| `"s ap traffic"` | Tráfico de aplicación del servidor |
| `"exp master"` | Secreto maestro exportador |
| `"res master"` | Secreto maestro de reanudación |
| `"derived"` | Etiqueta de avance entre etapas del esquema |
| `"finished"` | Derivación de la clave MAC de `Finished` |
| `"key"` / `"iv"` | Clave AEAD e IV estático por registro |
| `"traffic upd"` | Rotación de secreto `KeyUpdate` |
| `"resumption"` | Derivación de `NewSessionTicket` a PSK |

## Secretos early, handshake y master (§7.1) {#early-handshake-and-master-secrets-7-1}

### `EarlySecret` {#earlysecret}

```text
EarlySecret  = HKDF-Extract(0x00.., PSK?)          (PSK todo ceros si no hay)
binder_key   = Derive-Secret(EarlySecret, "res binder" or "ext binder", "")
c_e_traffic  = Derive-Secret(EarlySecret, "c e traffic", ClientHello)
e_exp_master = Derive-Secret(EarlySecret, "e exp master", ClientHello)
derived_es   = Derive-Secret(EarlySecret, "derived", "")
```

- Construye con `EarlySecret.derive_no_psk(hash)` o `EarlySecret.derive_with_psk(hash, psk)`.
- `early.early_exporter_master(&client_hello_hash)` acepta el resumen de transcripción hasta el `ClientHello` completo (incluidos los enlaces PSK) y devuelve 32 bytes para SHA-256 o 48 bytes para SHA-384. `core.net.tls13.handshake.early_data.derive` calcula tanto `client_early_traffic` como `early_exporter_master`.
- Deriva claves de enlace PSK con `core.net.tls13.handshake.psk.derive_binder_key(&early, flavor)` usando `BinderFlavor.ResumptionBinder` o `BinderFlavor.ExternalBinder`.

### `HandshakeSecret` {#handshakesecret}

```text
HandshakeSecret = HKDF-Extract(derived_es, secreto compartido (EC)DHE)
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

## Secreto de tráfico a claves AEAD y `KeyUpdate` {#traffic-secret-to-aead-keys-and-keyupdate}

`TrafficSecret.derive_keys(key_len, 12)` deriva la clave AEAD por registro y el IV estático de 12 bytes:

```text
key = HKDF-Expand-Label(traffic_secret, "key", "", key_len)
iv  = HKDF-Expand-Label(traffic_secret, "iv",  "", 12)
```

`AeadKind.key_len()` produce 16 bytes para AES-128-GCM / AES-128-CCM y 32 bytes para AES-256-GCM / ChaCha20-Poly1305. Las suites negociadas activamente (`CipherSuite.is_supported()`) son `TlsAes128GcmSha256`, `TlsAes256GcmSha384` y `TlsChaCha20Poly1305Sha256`.

### Rotación `KeyUpdate` (§4.6.3) {#keyupdate-rotation-4-6-3}

`TrafficSecret.next_generation()` avanza un secreto de tráfico de aplicación:

```text
next_traffic_secret = HKDF-Expand-Label(current_traffic_secret, "traffic upd", "", Hash.len)
```

Invariantes del protocolo de actualización de claves de RFC 8446 §4.6.3 supervisados por la sesión o el llamador (`TrafficSecret.next_generation()` deriva el siguiente secreto sin almacenar un contador de generación):

- Cada dirección avanza su generación monótonamente (`generation + 1`).
- Las generaciones de transmisión y recepción se mantienen a lo sumo a `1` de distancia entre sí.
- Instalar el `AeadState` de la nueva generación mediante `AeadState.new` reinicia el contador de secuencia por registro a `0`.

### Clave MAC de `Finished` y exportadores (§4.4.4, §7.5) {#finished-mac-key-and-exporters-4-4-4-7-5}

- `TrafficSecret.finished_key()` expande `"finished"` para producir la clave HMAC para la verificación de `Finished`.
- `MasterSecret.exporter_master(&transcript_after_server_fin)` y `EarlySecret.early_exporter_master(&transcript_after_ch)` exponen los secretos maestros exportadores de RFC 8446 §7.5 para exportadores de material de claves RFC 5705 (`derive_secret_with_empty_transcript` + `hkdf_expand_label`).
- La protección de paquetes QUIC **no** usa exportadores RFC 5705: según RFC 9001 §5.1, `core.net.quic.connection_sm.keys.derive_space_keys` expande el `TrafficSecret` de TLS 1.3 directamente con `"quic key"`, `"quic iv"` y `"quic hp"`, mientras que `rotate_space_keys` avanza el secreto con `"quic ku"` antes de derivar la siguiente clave y el siguiente IV.

## Véase también {#see-also}

- [Descripción general de `core.net.tls13`](/es/docs/stdlib/net/tls/) — mapa de módulos y estado.
- [Capa de registro](/es/docs/stdlib/net/tls/record-layer) — instalación de `TrafficKeys` en `AeadState`.
- [Criptografía QUIC](/es/docs/stdlib/net/quic/crypto) — derivación de claves QUIC a partir de secretos de tráfico TLS 1.3.
