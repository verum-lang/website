---
sidebar_position: 4
title: "Harmonogram kluczy TLS 1.3 (RFC 8446 §7)"
description: "HKDF-Expand-Label, Derive-Secret oraz typowany łańcuch sekretów EarlySecret -> HandshakeSecret -> MasterSecret -> TrafficSecret."
status: partial
status_detail: "core-tests/net/tls13/keyschedule oraz dedykowane zestawy podmodułów keyschedule/{hkdf_label, derive_secret, schedule} przechodzą w interpreterze, obejmując kodowanie HKDF-Expand-Label, Derive-Secret, derywację EarlySecret -> HandshakeSecret -> MasterSecret -> TrafficSecret, derive_keys, finished_key oraz rotację KeyUpdate dla SHA-256 i SHA-384; parytet natywnego AOT jest śledzony osobno."
locale: "pl"
canonicalId: "stdlib/net/tls/keyschedule"
canonicalSha256: "2956b3d9563d5f60"
slug: "/pl/docs/stdlib/net/tls/keyschedule"
---

# Harmonogram kluczy TLS 1.3 — RFC 8446 §7 {#tls-1-3-key-schedule-rfc-8446-7}

`core.net.tls13.keyschedule` implementuje pełny łańcuch sekretów z RFC 8446 §7.1:
wczesne → uzgadniania → aplikacyjne, używając odrębnych typów dla każdego etapu
(`EarlySecret`, `HandshakeSecret`, `MasterSecret`, `TrafficSecret`), których
zapleczem jest `SecretBytes`:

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

Przejścia między etapami są jawnymi metodami na typie bieżącego etapu:
pobierz sól przekazującą dla `HandshakeSecret.derive(...)` poprzez
`EarlySecret.to_handshake_input()`, a dla `MasterSecret.derive(...)` poprzez
`HandshakeSecret.to_master_input()`. `SecretBytes` opakowuje `List<Byte>` jako
typowany nośnik sekretów; automatyczne zerowanie przy porzuceniu (`Drop`) nie
jest jeszcze emitowane przez kompilator, więc wywołujący powinni nadpisywać
wrażliwe bufory jawnie, gdy jest to wymagane.

## Szybki start {#quick-start}

```verum
mount core.net.tls13.cipher_suite.{HashKind};
mount core.net.tls13.keyschedule.schedule.{
    EarlySecret, HandshakeSecret, MasterSecret,
};

fn main() {
    let sh_hash: [Byte; 32] = [0x20_u8; 32];
    let sf_hash: [Byte; 32] = [0x30_u8; 32];
    let dhe_shared: [Byte; 32] = [0x50_u8; 32];

    // 1. Łańcuch sekretów Early -> Handshake -> Master (SHA-256).
    let early = EarlySecret.derive_no_psk(HashKind.Sha256).unwrap();
    let hs_in = early.to_handshake_input().unwrap();
    let hs = HandshakeSecret.derive(HashKind.Sha256, hs_in.as_slice(), &dhe_shared[..]).unwrap();
    let c_hs = hs.client_traffic(&sh_hash[..]).unwrap();
    assert_eq(c_hs.finished_key().unwrap().len(), 32);

    let master_in = hs.to_master_input().unwrap();
    let master = MasterSecret.derive(HashKind.Sha256, master_in.as_slice()).unwrap();
    let c_ap = master.client_traffic(&sf_hash[..]).unwrap();

    // 2. Wyprowadź klucz AES-128-GCM (16B) + IV (12B), a następnie wykonaj rotację przez KeyUpdate.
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

Kodowanie sieciowe `HkdfLabel` dla `"c hs traffic"` z 32-bajtowym skrótem
transkrypcji SHA-256:

```text
[0x00 0x20]                                    // długość = 32
[0x12]                                         // len("tls13 c hs traffic") = 18
["tls13 c hs traffic"]                         // 18 bajtów
[0x20]                                         // długość kontekstu = 32
[Hash(ClientHello || ServerHello)]             // 32 bajty kontekstu
```

## `Derive-Secret` (§7.1) {#derive-secret-7-1}

```text
Derive-Secret(Secret, Label, Messages) =
    HKDF-Expand-Label(Secret, Label, Transcript-Hash(Messages), Hash.length)
```

Kanoniczne etykiety zdefiniowane w `core.net.tls13.keyschedule.derive_secret`
(wszystkie parami różne na potrzeby separacji domen):

| Etykieta | Przeznaczenie |
| --- | --- |
| `"ext binder"` | Klucz wiążący zewnętrznego PSK |
| `"res binder"` | Klucz wiążący wznowieniowego PSK |
| `"c e traffic"` | Wczesny ruch klienta (0-RTT) |
| `"e exp master"` | Wczesny sekret główny eksportera |
| `"c hs traffic"` | Ruch uzgadniania klienta |
| `"s hs traffic"` | Ruch uzgadniania serwera |
| `"c ap traffic"` | Ruch aplikacyjny klienta |
| `"s ap traffic"` | Ruch aplikacyjny serwera |
| `"exp master"` | Sekret główny eksportera |
| `"res master"` | Sekret główny wznowienia |
| `"derived"` | Etykieta przekazująca między etapami harmonogramu |
| `"finished"` | Wyprowadzanie klucza MAC dla `Finished` |
| `"key"` / `"iv"` | Klucz AEAD oraz statyczny IV dla pojedynczego rekordu |
| `"traffic upd"` | Rotacja sekretów `KeyUpdate` |
| `"resumption"` | Wyprowadzanie PSK z `NewSessionTicket` |

## Sekrety wczesne, uzgadniania i główne (§7.1) {#early-handshake-and-master-secrets-7-1}

### `EarlySecret` {#earlysecret}

```text
EarlySecret  = HKDF-Extract(0x00.., PSK?)          (same zera zamiast PSK, jeśli brak)
binder_key   = Derive-Secret(EarlySecret, "res binder" lub "ext binder", "")
c_e_traffic  = Derive-Secret(EarlySecret, "c e traffic", ClientHello)
e_exp_master = Derive-Secret(EarlySecret, "e exp master", ClientHello)
derived_es   = Derive-Secret(EarlySecret, "derived", "")
```

- Konstruuj za pomocą `EarlySecret.derive_no_psk(hash)` lub `EarlySecret.derive_with_psk(hash, psk)`.
- `early.early_exporter_master(&client_hello_hash)` przyjmuje skrót transkrypcji
  obejmujący cały komunikat `ClientHello` (w tym wiązania PSK) i zwraca 32 bajty
  dla SHA-256 lub 48 bajtów dla SHA-384. `core.net.tls13.handshake.early_data.derive`
  oblicza zarówno `client_early_traffic`, jak i `early_exporter_master`.
- Wyprowadzaj klucze wiążące PSK za pomocą `core.net.tls13.handshake.psk.derive_binder_key(&early, flavor)`
  z użyciem `BinderFlavor.ResumptionBinder` lub `BinderFlavor.ExternalBinder`.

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

## Sekret ruchu do kluczy AEAD i `KeyUpdate` {#traffic-secret-to-aead-keys-and-keyupdate}

`TrafficSecret.derive_keys(key_len, 12)` wyprowadza klucz AEAD oraz 12-bajtowy
statyczny IV dla pojedynczego rekordu:

```text
key = HKDF-Expand-Label(traffic_secret, "key", "", key_len)
iv  = HKDF-Expand-Label(traffic_secret, "iv",  "", 12)
```

`AeadKind.key_len()` zwraca 16 bajtów dla AES-128-GCM / AES-128-CCM oraz
32 bajty dla AES-256-GCM / ChaCha20-Poly1305. Aktywnie negocjowane zestawy
szyfrów (`CipherSuite.is_supported()`) to `TlsAes128GcmSha256`,
`TlsAes256GcmSha384` oraz `TlsChaCha20Poly1305Sha256`.

### Rotacja `KeyUpdate` (§4.6.3) {#keyupdate-rotation-4-6-3}

`TrafficSecret.next_generation()` przesuwa sekret ruchu aplikacyjnego do
kolejnej generacji:

```text
next_traffic_secret = HKDF-Expand-Label(current_traffic_secret, "traffic upd", "", Hash.len)
```

Niezmienniki protokołu aktualizacji kluczy z RFC 8446 §4.6.3 śledzone przez sesję/wywołującego (`TrafficSecret.next_generation()` wyprowadza kolejny sekret bez przechowywania licznika generacji):

- Każdy kierunek przesuwa swoją generację monotonicznie (`generation + 1`).
- Generacje nadawania i odbioru pozostają oddalone od siebie o co najwyżej `1`.
- Instalacja `AeadState` nowej generacji przez `AeadState.new` zeruje licznik
  sekwencyjny rekordów do `0`.

### Klucz MAC `Finished` i eksportery (§4.4.4, §7.5) {#finished-mac-key-and-exporters-4-4-4-7-5}

- `TrafficSecret.finished_key()` rozwija `"finished"`, aby wytworzyć klucz
  HMAC do weryfikacji komunikatu `Finished`.
- `MasterSecret.exporter_master(&transcript_after_server_fin)` oraz
  `EarlySecret.early_exporter_master(&transcript_after_ch)` udostępniają główne
  sekrety eksportera z RFC 8446 §7.5 dla eksporterów materiału kluczowego z
  RFC 5705 (`derive_secret_with_empty_transcript` + `hkdf_expand_label`).
- Ochrona pakietów QUIC **nie** używa eksporterów z RFC 5705: zgodnie z RFC 9001
  §5.1 funkcja `core.net.quic.connection_sm.keys.derive_space_keys` rozwija
  `TrafficSecret` z TLS 1.3 bezpośrednio etykietami `"quic key"`, `"quic iv"` oraz
  `"quic hp"`, podczas gdy `rotate_space_keys` przesuwa sekret etykietą `"quic ku"`
  przed wyprowadzeniem kolejnego klucza i IV.

## Zobacz także {#see-also}

- [Przegląd `core.net.tls13`](/pl/docs/stdlib/net/tls/) — mapa modułów i status.
- [Warstwa rekordów](/pl/docs/stdlib/net/tls/record-layer) — instalacja `TrafficKeys` w `AeadState`.
- [Kryptografia QUIC](/pl/docs/stdlib/net/quic/crypto) — wyprowadzanie kluczy QUIC z sekretów ruchu TLS 1.3.
