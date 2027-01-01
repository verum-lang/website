---
sidebar_position: 4
title: Key schedule TLS 1.3 (RFC 8446 §7)
description: HKDF-Expand-Label, Derive-Secret e la catena tipizzata EarlySecret -> HandshakeSecret -> MasterSecret -> TrafficSecret.
status: partial
status_detail: "core-tests/net/tls13/keyschedule e le suite dedicate dei sottomoduli keyschedule/{hkdf_label, derive_secret, schedule} passano sotto l'interprete coprendo la codifica HKDF-Expand-Label, Derive-Secret, la derivazione EarlySecret -> HandshakeSecret -> MasterSecret -> TrafficSecret, derive_keys, finished_key e la rotazione KeyUpdate su SHA-256 e SHA-384; la parità AOT nativa è tracciata separatamente."
locale: "it"
canonicalId: "stdlib/net/tls/keyschedule"
canonicalSha256: "2956b3d9563d5f60"
slug: "/it/docs/stdlib/net/tls/keyschedule"
---

# Key schedule TLS 1.3 — RFC 8446 §7 {#tls-1-3-key-schedule-rfc-8446-7}

`core.net.tls13.keyschedule` implementa l'intera catena dei segreti
early → handshake → applicazione della RFC 8446 §7.1 utilizzando tipi distinti
per ogni fase (`EarlySecret`, `HandshakeSecret`, `MasterSecret`,
`TrafficSecret`) supportati da `SecretBytes`:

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

Le transizioni di fase sono metodi espliciti sul tipo della fase corrente:
ottieni il salt di inoltro per `HandshakeSecret.derive(...)` tramite
`EarlySecret.to_handshake_input()` e per `MasterSecret.derive(...)` tramite
`HandshakeSecret.to_master_input()`. `SecretBytes` avvolge `List<Byte>` come
contenitore tipizzato per segreti; l'azzeramento automatico al drop non è
ancora emesso dal compilatore, pertanto i chiamanti devono sovrascrivere
esplicitamente i buffer sensibili quando necessario.

## Avvio rapido {#quick-start}

```verum
mount core.net.tls13.cipher_suite.{HashKind};
mount core.net.tls13.keyschedule.schedule.{
    EarlySecret, HandshakeSecret, MasterSecret,
};

fn main() {
    let sh_hash: [Byte; 32] = [0x20_u8; 32];
    let sf_hash: [Byte; 32] = [0x30_u8; 32];
    let dhe_shared: [Byte; 32] = [0x50_u8; 32];

    // 1. Catena dei segreti Early -> Handshake -> Master (SHA-256).
    let early = EarlySecret.derive_no_psk(HashKind.Sha256).unwrap();
    let hs_in = early.to_handshake_input().unwrap();
    let hs = HandshakeSecret.derive(HashKind.Sha256, hs_in.as_slice(), &dhe_shared[..]).unwrap();
    let c_hs = hs.client_traffic(&sh_hash[..]).unwrap();
    assert_eq(c_hs.finished_key().unwrap().len(), 32);

    let master_in = hs.to_master_input().unwrap();
    let master = MasterSecret.derive(HashKind.Sha256, master_in.as_slice()).unwrap();
    let c_ap = master.client_traffic(&sf_hash[..]).unwrap();

    // 2. Deriva chiave AES-128-GCM (16B) + IV (12B), poi esegue la rotazione tramite KeyUpdate.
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

Codifica wire di `HkdfLabel` per `"c hs traffic"` con un digest di trascrizione
SHA-256 a 32 byte:

```text
[0x00 0x20]                                    // lunghezza = 32
[0x12]                                         // len("tls13 c hs traffic") = 18
["tls13 c hs traffic"]                         // 18 byte
[0x20]                                         // lunghezza del contesto = 32
[Hash(ClientHello || ServerHello)]             // 32 byte di contesto
```

## `Derive-Secret` (§7.1) {#derive-secret-7-1}

```text
Derive-Secret(Secret, Label, Messages) =
    HKDF-Expand-Label(Secret, Label, Transcript-Hash(Messages), Hash.length)
```

Etichette canoniche definite in `core.net.tls13.keyschedule.derive_secret`
(tutte mutualmente distinte per la separazione di dominio):

| Etichetta | Scopo |
| --- | --- |
| `"ext binder"` | Chiave binder PSK esterna |
| `"res binder"` | Chiave binder PSK di ripresa |
| `"c e traffic"` | Traffico early del client (0-RTT) |
| `"e exp master"` | Master exporter early |
| `"c hs traffic"` | Traffico handshake del client |
| `"s hs traffic"` | Traffico handshake del server |
| `"c ap traffic"` | Traffico applicativo del client |
| `"s ap traffic"` | Traffico applicativo del server |
| `"exp master"` | Segreto master exporter |
| `"res master"` | Segreto master di ripresa |
| `"derived"` | Etichetta di inoltro tra fasi dello schedule |
| `"finished"` | Derivazione della chiave MAC di `Finished` |
| `"key"` / `"iv"` | Chiave AEAD per singolo record e IV statico |
| `"traffic upd"` | Rotazione del segreto `KeyUpdate` |
| `"resumption"` | Derivazione da `NewSessionTicket` a PSK |

## Segreti early, handshake e master (§7.1) {#early-handshake-and-master-secrets-7-1}

### `EarlySecret` {#earlysecret}

```text
EarlySecret  = HKDF-Extract(0x00.., PSK?)          (PSK tutto a zero se assente)
binder_key   = Derive-Secret(EarlySecret, "res binder" o "ext binder", "")
c_e_traffic  = Derive-Secret(EarlySecret, "c e traffic", ClientHello)
e_exp_master = Derive-Secret(EarlySecret, "e exp master", ClientHello)
derived_es   = Derive-Secret(EarlySecret, "derived", "")
```

- Costruisci con `EarlySecret.derive_no_psk(hash)` o `EarlySecret.derive_with_psk(hash, psk)`.
- `early.early_exporter_master(&client_hello_hash)` accetta il digest della trascrizione fino al `ClientHello` completo (inclusi i binder PSK) e restituisce 32 byte per SHA-256 o 48 byte per SHA-384. `core.net.tls13.handshake.early_data.derive` calcola sia `client_early_traffic` sia `early_exporter_master`.
- Deriva le chiavi binder PSK con `core.net.tls13.handshake.psk.derive_binder_key(&early, flavor)` utilizzando `BinderFlavor.ResumptionBinder` o `BinderFlavor.ExternalBinder`.

### `HandshakeSecret` {#handshakesecret}

```text
HandshakeSecret = HKDF-Extract(derived_es, segreto condiviso (EC)DHE)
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

## Dal segreto di traffico alle chiavi AEAD e `KeyUpdate` {#traffic-secret-to-aead-keys-and-keyupdate}

`TrafficSecret.derive_keys(key_len, 12)` deriva la chiave AEAD per singolo
record e l'IV statico a 12 byte:

```text
key = HKDF-Expand-Label(traffic_secret, "key", "", key_len)
iv  = HKDF-Expand-Label(traffic_secret, "iv",  "", 12)
```

`AeadKind.key_len()` produce 16 byte per AES-128-GCM / AES-128-CCM e 32 byte
per AES-256-GCM / ChaCha20-Poly1305. Le suite negoziate attivamente
(`CipherSuite.is_supported()`) sono `TlsAes128GcmSha256`,
`TlsAes256GcmSha384` e `TlsChaCha20Poly1305Sha256`.

### Rotazione `KeyUpdate` (§4.6.3) {#keyupdate-rotation-4-6-3}

`TrafficSecret.next_generation()` fa avanzare un segreto di traffico applicativo:

```text
next_traffic_secret = HKDF-Expand-Label(current_traffic_secret, "traffic upd", "", Hash.len)
```

Invarianti del protocollo di aggiornamento delle chiavi RFC 8446 §4.6.3 tracciati dalla sessione/dal chiamante (`TrafficSecret.next_generation()` deriva il segreto successivo senza memorizzare un contatore di generazione):

- Ciascuna direzione fa avanzare la propria generazione monotonicamente (`generation + 1`).
- Le generazioni di trasmissione e di ricezione rimangono distanti al massimo `1` l'una dall'altra.
- L'installazione del nuovo `AeadState` di generazione tramite `AeadState.new` azzera a `0` il contatore di sequenza per singolo record.

### Chiave MAC di `Finished` ed exporter (§4.4.4, §7.5) {#finished-mac-key-and-exporters-4-4-4-7-5}

- `TrafficSecret.finished_key()` espande `"finished"` per produrre la chiave HMAC per la verifica di `Finished`.
- `MasterSecret.exporter_master(&transcript_after_server_fin)` ed `EarlySecret.early_exporter_master(&transcript_after_ch)` espongono i segreti master exporter RFC 8446 §7.5 per gli exporter di materiale chiave RFC 5705 (`derive_secret_with_empty_transcript` + `hkdf_expand_label`).
- La protezione dei pacchetti QUIC **non** usa exporter RFC 5705: secondo RFC 9001 §5.1, `core.net.quic.connection_sm.keys.derive_space_keys` espande direttamente `TrafficSecret` di TLS 1.3 con `"quic key"`, `"quic iv"` e `"quic hp"`, mentre `rotate_space_keys` fa avanzare il segreto con `"quic ku"` prima di derivare la chiave e l'IV successivi.

## Vedi anche {#see-also}

- [Panoramica di `core.net.tls13`](/it/docs/stdlib/net/tls/) — mappa dei moduli e stato.
- [Strato record](/it/docs/stdlib/net/tls/record-layer) — installazione di `TrafficKeys` in `AeadState`.
- [Crittografia QUIC](/it/docs/stdlib/net/quic/crypto) — derivazione delle chiavi QUIC dai segreti di traffico TLS 1.3.
