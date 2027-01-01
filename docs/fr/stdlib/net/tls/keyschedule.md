---
sidebar_position: 4
title: Calendrier de clés TLS 1.3 (RFC 8446 §7)
description: "HKDF-Expand-Label, Derive-Secret et la chaîne typée EarlySecret -> HandshakeSecret -> MasterSecret -> TrafficSecret."
status: partial
status_detail: "core-tests/net/tls13/keyschedule et les suites de sous-modules dédiées keyschedule/{hkdf_label, derive_secret, schedule} réussissent sous l’interpréteur et couvrent l’encodage HKDF-Expand-Label, Derive-Secret, la dérivation EarlySecret -> HandshakeSecret -> MasterSecret -> TrafficSecret, derive_keys, finished_key et la rotation KeyUpdate sur SHA-256 et SHA-384 ; la parité AOT native est suivie séparément."
locale: "fr"
canonicalId: "stdlib/net/tls/keyschedule"
canonicalSha256: "2956b3d9563d5f60"
slug: "/fr/docs/stdlib/net/tls/keyschedule"
---

# Calendrier de clés TLS 1.3 — RFC 8446 §7 {#tls-1-3-key-schedule-rfc-8446-7}

`core.net.tls13.keyschedule` implémente la chaîne complète de secrets early → handshake → application de la RFC 8446 §7.1 à l’aide de types distincts pour chaque étape (`EarlySecret`, `HandshakeSecret`, `MasterSecret`, `TrafficSecret`) adossés à `SecretBytes` :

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

Les transitions d’étape sont des méthodes explicites sur le type de l’étape courante : obtenez le sel de transmission pour `HandshakeSecret.derive(...)` via `EarlySecret.to_handshake_input()` et pour `MasterSecret.derive(...)` via `HandshakeSecret.to_master_input()`. `SecretBytes` encapsule `List<Byte>` en tant que porteur de secret typé ; l’effacement automatique à la destruction n’est pas encore émis par le compilateur, les appelants doivent donc écraser explicitement les tampons sensibles lorsque cela est requis.

## Démarrage rapide {#quick-start}

```verum
mount core.net.tls13.cipher_suite.{HashKind};
mount core.net.tls13.keyschedule.schedule.{
    EarlySecret, HandshakeSecret, MasterSecret,
};

fn main() {
    let sh_hash: [Byte; 32] = [0x20_u8; 32];
    let sf_hash: [Byte; 32] = [0x30_u8; 32];
    let dhe_shared: [Byte; 32] = [0x50_u8; 32];

    // 1. Chaîne de secrets Early -> Handshake -> Master (SHA-256).
    let early = EarlySecret.derive_no_psk(HashKind.Sha256).unwrap();
    let hs_in = early.to_handshake_input().unwrap();
    let hs = HandshakeSecret.derive(HashKind.Sha256, hs_in.as_slice(), &dhe_shared[..]).unwrap();
    let c_hs = hs.client_traffic(&sh_hash[..]).unwrap();
    assert_eq(c_hs.finished_key().unwrap().len(), 32);

    let master_in = hs.to_master_input().unwrap();
    let master = MasterSecret.derive(HashKind.Sha256, master_in.as_slice()).unwrap();
    let c_ap = master.client_traffic(&sf_hash[..]).unwrap();

    // 2. Dérive la clé AES-128-GCM (16 octets) + l'IV (12 octets), puis effectue une rotation via KeyUpdate.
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

Encodage filaire de `HkdfLabel` pour `"c hs traffic"` avec un condensat de transcription SHA-256 de 32 octets :

```text
[0x00 0x20]                                    // longueur = 32
[0x12]                                         // len("tls13 c hs traffic") = 18
["tls13 c hs traffic"]                         // 18 octets
[0x20]                                         // longueur du contexte = 32
[Hash(ClientHello || ServerHello)]             // 32 octets de contexte
```

## `Derive-Secret` (§7.1) {#derive-secret-7-1}

```text
Derive-Secret(Secret, Label, Messages) =
    HKDF-Expand-Label(Secret, Label, Transcript-Hash(Messages), Hash.length)
```

Étiquettes canoniques définies dans `core.net.tls13.keyschedule.derive_secret` (toutes mutuellement distinctes pour la séparation de domaine) :

| Étiquette | Rôle |
| --- | --- |
| `"ext binder"` | Clé de liaison PSK externe |
| `"res binder"` | Clé de liaison PSK de reprise |
| `"c e traffic"` | Trafic précoce client (0-RTT) |
| `"e exp master"` | Secret maître d’exportation précoce |
| `"c hs traffic"` | Trafic handshake client |
| `"s hs traffic"` | Trafic handshake serveur |
| `"c ap traffic"` | Trafic applicatif client |
| `"s ap traffic"` | Trafic applicatif serveur |
| `"exp master"` | Secret maître d’exportation |
| `"res master"` | Secret maître de reprise |
| `"derived"` | Étiquette de transmission entre étapes du calendrier |
| `"finished"` | Dérivation de clé MAC `Finished` |
| `"key"` / `"iv"` | Clé AEAD et IV statique par enregistrement |
| `"traffic upd"` | Rotation de secret `KeyUpdate` |
| `"resumption"` | Dérivation de `NewSessionTicket` vers PSK |

## Secrets initiaux, de handshake et maîtres (§7.1) {#early-handshake-and-master-secrets-7-1}

### `EarlySecret` {#earlysecret}

```text
EarlySecret  = HKDF-Extract(0x00.., PSK?)          (PSK tout à zéro si absent)
binder_key   = Derive-Secret(EarlySecret, "res binder" or "ext binder", "")
c_e_traffic  = Derive-Secret(EarlySecret, "c e traffic", ClientHello)
e_exp_master = Derive-Secret(EarlySecret, "e exp master", ClientHello)
derived_es   = Derive-Secret(EarlySecret, "derived", "")
```

- Construisez avec `EarlySecret.derive_no_psk(hash)` ou `EarlySecret.derive_with_psk(hash, psk)`.
- `early.early_exporter_master(&client_hello_hash)` accepte le condensat de transcription jusqu’au `ClientHello` complet (y compris les liaisons PSK) et renvoie 32 octets pour SHA-256 ou 48 octets pour SHA-384. `core.net.tls13.handshake.early_data.derive` calcule à la fois `client_early_traffic` et `early_exporter_master`.
- Dérivez les clés de liaison PSK avec `core.net.tls13.handshake.psk.derive_binder_key(&early, flavor)` en utilisant `BinderFlavor.ResumptionBinder` ou `BinderFlavor.ExternalBinder`.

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

## Du secret de trafic aux clés AEAD et `KeyUpdate` {#traffic-secret-to-aead-keys-and-keyupdate}

`TrafficSecret.derive_keys(key_len, 12)` dérive la clé AEAD par enregistrement et l’IV statique de 12 octets :

```text
key = HKDF-Expand-Label(traffic_secret, "key", "", key_len)
iv  = HKDF-Expand-Label(traffic_secret, "iv",  "", 12)
```

`AeadKind.key_len()` produit 16 octets pour AES-128-GCM / AES-128-CCM et 32 octets pour AES-256-GCM / ChaCha20-Poly1305. Les suites activement négociées (`CipherSuite.is_supported()`) sont `TlsAes128GcmSha256`, `TlsAes256GcmSha384` et `TlsChaCha20Poly1305Sha256`.

### Rotation `KeyUpdate` (§4.6.3) {#keyupdate-rotation-4-6-3}

`TrafficSecret.next_generation()` fait avancer un secret de trafic applicatif :

```text
next_traffic_secret = HKDF-Expand-Label(current_traffic_secret, "traffic upd", "", Hash.len)
```

Invariants du protocole de mise à jour des clés RFC 8446 §4.6.3 suivis par la session ou l’appelant (`TrafficSecret.next_generation()` dérive le secret suivant sans stocker de compteur de génération) :

- Chaque direction fait progresser sa génération de façon monotone (`generation + 1`).
- Les générations d’émission et de réception restent à un écart d’au plus `1` l’une de l’autre.
- L’installation de l’`AeadState` de la nouvelle génération via `AeadState.new` remet à `0` le compteur de séquence par enregistrement.

### Clé MAC `Finished` et exportateurs (§4.4.4, §7.5) {#finished-mac-key-and-exporters-4-4-4-7-5}

- `TrafficSecret.finished_key()` développe `"finished"` pour produire la clé HMAC de vérification `Finished`.
- `MasterSecret.exporter_master(&transcript_after_server_fin)` et `EarlySecret.early_exporter_master(&transcript_after_ch)` exposent les secrets maîtres d’exportation RFC 8446 §7.5 pour les exportateurs de matériel de clé RFC 5705 (`derive_secret_with_empty_transcript` + `hkdf_expand_label`).
- La protection des paquets QUIC n’utilise **pas** les exportateurs RFC 5705 : conformément à la RFC 9001 §5.1, `core.net.quic.connection_sm.keys.derive_space_keys` développe directement le `TrafficSecret` TLS 1.3 avec `"quic key"`, `"quic iv"` et `"quic hp"`, tandis que `rotate_space_keys` fait avancer le secret avec `"quic ku"` avant de dériver la clé et l’IV suivants.

## Voir aussi {#see-also}

- [Vue d’ensemble de `core.net.tls13`](/fr/docs/stdlib/net/tls/) — carte des modules et statut.
- [Couche d’enregistrement](/fr/docs/stdlib/net/tls/record-layer) — installation de `TrafficKeys` dans `AeadState`.
- [Cryptographie QUIC](/fr/docs/stdlib/net/quic/crypto) — dérivation des clés QUIC à partir des secrets de trafic TLS 1.3.
