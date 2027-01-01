---
sidebar_position: 4
title: "TLS 1.3-Schlüsselplan (RFC 8446 §7)"
description: "HKDF-Expand-Label, Derive-Secret und die typisierte Kette EarlySecret -> HandshakeSecret -> MasterSecret -> TrafficSecret."
status: partial
status_detail: "core-tests/net/tls13/keyschedule und die dedizierten Submodul-Suiten keyschedule/{hkdf_label, derive_secret, schedule} bestehen im Interpreter und decken HKDF-Expand-Label-Kodierung, Derive-Secret, die Ableitung EarlySecret -> HandshakeSecret -> MasterSecret -> TrafficSecret, derive_keys, finished_key sowie KeyUpdate-Rotation für SHA-256 und SHA-384 ab; die native AOT-Parität wird separat nachverfolgt."
locale: "de"
canonicalId: "stdlib/net/tls/keyschedule"
canonicalSha256: "2956b3d9563d5f60"
slug: "/de/docs/stdlib/net/tls/keyschedule"
---

# TLS 1.3-Schlüsselplan — RFC 8446 §7 {#tls-1-3-key-schedule-rfc-8446-7}

`core.net.tls13.keyschedule` implementiert die vollständige Early- → Handshake- →
Anwendungs-Secret-Kette nach RFC 8446 §7.1 mithilfe eigener Typen für jede
Stufe (`EarlySecret`, `HandshakeSecret`, `MasterSecret`, `TrafficSecret`), die
auf `SecretBytes` aufbauen:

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

Stufenübergänge sind explizite Methoden auf dem Typ der aktuellen Stufe: holen
Sie das Weiterleitungs-Salt für `HandshakeSecret.derive(...)` über
`EarlySecret.to_handshake_input()` und für `MasterSecret.derive(...)` über
`HandshakeSecret.to_master_input()`. `SecretBytes` kapselt `List<Byte>` als
typisierten Geheimnisträger; automatisches Nullen beim `Drop` wird vom Compiler
noch nicht emittiert, sodass Aufrufer sensible Puffer bei Bedarf explizit
überschreiben sollten.

## Schnellstart {#quick-start}

```verum
mount core.net.tls13.cipher_suite.{HashKind};
mount core.net.tls13.keyschedule.schedule.{
    EarlySecret, HandshakeSecret, MasterSecret,
};

fn main() {
    let sh_hash: [Byte; 32] = [0x20_u8; 32];
    let sf_hash: [Byte; 32] = [0x30_u8; 32];
    let dhe_shared: [Byte; 32] = [0x50_u8; 32];

    // 1. Secret-Kette Early -> Handshake -> Master (SHA-256).
    let early = EarlySecret.derive_no_psk(HashKind.Sha256).unwrap();
    let hs_in = early.to_handshake_input().unwrap();
    let hs = HandshakeSecret.derive(HashKind.Sha256, hs_in.as_slice(), &dhe_shared[..]).unwrap();
    let c_hs = hs.client_traffic(&sh_hash[..]).unwrap();
    assert_eq(c_hs.finished_key().unwrap().len(), 32);

    let master_in = hs.to_master_input().unwrap();
    let master = MasterSecret.derive(HashKind.Sha256, master_in.as_slice()).unwrap();
    let c_ap = master.client_traffic(&sf_hash[..]).unwrap();

    // 2. AES-128-GCM-Schlüssel (16 Bytes) + IV (12 Bytes) ableiten, dann über KeyUpdate rotieren.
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

Wire-Kodierung von `HkdfLabel` für `"c hs traffic"` mit einem 32-Byte-SHA-256-Transkript-Digest:

```text
[0x00 0x20]                                    // Länge = 32
[0x12]                                         // len("tls13 c hs traffic") = 18
["tls13 c hs traffic"]                         // 18 Bytes
[0x20]                                         // Kontextlänge = 32
[Hash(ClientHello || ServerHello)]             // 32 Kontextbytes
```

## `Derive-Secret` (§7.1) {#derive-secret-7-1}

```text
Derive-Secret(Secret, Label, Messages) =
    HKDF-Expand-Label(Secret, Label, Transcript-Hash(Messages), Hash.length)
```

Kanonische Labels, definiert in `core.net.tls13.keyschedule.derive_secret`
(alle paarweise verschieden zur Domänentrennung):

| Label | Zweck |
| --- | --- |
| `"ext binder"` | Externer PSK-Binder-Schlüssel |
| `"res binder"` | Resumption-PSK-Binder-Schlüssel |
| `"c e traffic"` | Client Early Traffic (0-RTT) |
| `"e exp master"` | Early Exporter Master |
| `"c hs traffic"` | Client Handshake Traffic |
| `"s hs traffic"` | Server Handshake Traffic |
| `"c ap traffic"` | Client Application Traffic |
| `"s ap traffic"` | Server Application Traffic |
| `"exp master"` | Exporter Master Secret |
| `"res master"` | Resumption Master Secret |
| `"derived"` | Weiterleitungs-Label zwischen Planstufen |
| `"finished"` | Ableitung des `Finished`-MAC-Schlüssels |
| `"key"` / `"iv"` | Pro-Record-AEAD-Schlüssel und statische IV |
| `"traffic upd"` | `KeyUpdate`-Secret-Rotation |
| `"resumption"` | `NewSessionTicket`-zu-PSK-Ableitung |

## Early-, Handshake- und Master-Secrets (§7.1) {#early-handshake-and-master-secrets-7-1}

### `EarlySecret` {#earlysecret}

```text
EarlySecret  = HKDF-Extract(0x00.., PSK?)          (Null-PSK falls keines vorhanden)
binder_key   = Derive-Secret(EarlySecret, "res binder" oder "ext binder", "")
c_e_traffic  = Derive-Secret(EarlySecret, "c e traffic", ClientHello)
e_exp_master = Derive-Secret(EarlySecret, "e exp master", ClientHello)
derived_es   = Derive-Secret(EarlySecret, "derived", "")
```

- Konstruieren Sie mit `EarlySecret.derive_no_psk(hash)` oder
  `EarlySecret.derive_with_psk(hash, psk)`.
- `early.early_exporter_master(&client_hello_hash)` akzeptiert den
  Transkript-Digest bis einschließlich des vollständigen `ClientHello`
  (einschließlich PSK-Bindern) und liefert 32 Bytes für SHA-256 oder
  48 Bytes für SHA-384. `core.net.tls13.handshake.early_data.derive`
  berechnet sowohl `client_early_traffic` als auch `early_exporter_master`.
- Leiten Sie PSK-Binder-Schlüssel mit
  `core.net.tls13.handshake.psk.derive_binder_key(&early, flavor)` unter
  Verwendung von `BinderFlavor.ResumptionBinder` oder
  `BinderFlavor.ExternalBinder` ab.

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

## Traffic Secret zu AEAD-Schlüsseln und `KeyUpdate` {#traffic-secret-to-aead-keys-and-keyupdate}

`TrafficSecret.derive_keys(key_len, 12)` leitet den Pro-Record-AEAD-Schlüssel
und die 12-Byte-statische-IV ab:

```text
key = HKDF-Expand-Label(traffic_secret, "key", "", key_len)
iv  = HKDF-Expand-Label(traffic_secret, "iv",  "", 12)
```

`AeadKind.key_len()` liefert 16 Bytes für AES-128-GCM / AES-128-CCM und
32 Bytes für AES-256-GCM / ChaCha20-Poly1305. Aktiv ausgehandelte Suites
(`CipherSuite.is_supported()`) sind `TlsAes128GcmSha256`,
`TlsAes256GcmSha384` und `TlsChaCha20Poly1305Sha256`.

### `KeyUpdate`-Rotation (§4.6.3) {#keyupdate-rotation-4-6-3}

`TrafficSecret.next_generation()` schaltet ein Anwendungs-Traffic-Secret weiter:

```text
next_traffic_secret = HKDF-Expand-Label(current_traffic_secret, "traffic upd", "", Hash.len)
```

Key-Update-Protokollinvarianten nach RFC 8446 §4.6.3, die von Sitzung/Aufrufer nachverfolgt werden (`TrafficSecret.next_generation()` leitet das nächste Secret ab, ohne einen Generationszähler zu speichern):

- Jede Richtung schaltet ihre Generation monoton weiter (`generation + 1`).
- Sende- und Empfangsgeneration bleiben höchstens `1` voneinander entfernt.
- Die Installation des `AeadState` der neuen Generation über `AeadState.new` setzt den Sequenzzähler pro Record auf `0` zurück.

### `Finished`-MAC-Schlüssel und Exporter (§4.4.4, §7.5) {#finished-mac-key-and-exporters-4-4-4-7-5}

- `TrafficSecret.finished_key()` expandiert `"finished"`, um den HMAC-Schlüssel
  für die `Finished`-Verifizierung zu erzeugen.
- `MasterSecret.exporter_master(&transcript_after_server_fin)` und
  `EarlySecret.early_exporter_master(&transcript_after_ch)` legen
  Exporter-Master-Secrets nach RFC 8446 §7.5 für RFC-5705-Keying-Material-Exporter
  frei (`derive_secret_with_empty_transcript` + `hkdf_expand_label`).
- Der QUIC-Paketschutz verwendet **keine** RFC-5705-Exporter: gemäß RFC 9001
  §5.1 expandiert `core.net.quic.connection_sm.keys.derive_space_keys` das
  TLS-1.3-`TrafficSecret` direkt mit `"quic key"`, `"quic iv"` und `"quic hp"`,
  während `rotate_space_keys` das Secret mit `"quic ku"` weiterschaltet, bevor
  der nächste Schlüssel und die nächste IV abgeleitet werden.

## Siehe auch {#see-also}

- [`core.net.tls13` Überblick](/de/docs/stdlib/net/tls/) — Modulübersicht und Status.
- [Record-Schicht](/de/docs/stdlib/net/tls/record-layer) — Installation von `TrafficKeys` in `AeadState`.
- [QUIC-Kryptografie](/de/docs/stdlib/net/quic/crypto) — QUIC-Schlüsselableitung aus TLS-1.3-Traffic-Secrets.
