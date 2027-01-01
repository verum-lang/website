---
sidebar_position: 4
title: "Escalonamento de chaves TLS 1.3 (RFC 8446 §7)"
description: "HKDF-Expand-Label, Derive-Secret e a cadeia tipada EarlySecret -> HandshakeSecret -> MasterSecret -> TrafficSecret."
status: partial
status_detail: "core-tests/net/tls13/keyschedule e as suítes dedicadas de submódulos keyschedule/{hkdf_label, derive_secret, schedule} passam sob o interpretador cobrindo a codificação HKDF-Expand-Label, Derive-Secret, derivação EarlySecret -> HandshakeSecret -> MasterSecret -> TrafficSecret, derive_keys, finished_key e rotação KeyUpdate em SHA-256 e SHA-384; a paridade com AOT nativo é acompanhada separadamente."
locale: "pt-br"
canonicalId: "stdlib/net/tls/keyschedule"
canonicalSha256: "2956b3d9563d5f60"
slug: "/pt-br/docs/stdlib/net/tls/keyschedule"
---

# Escalonamento de chaves TLS 1.3 — RFC 8446 §7 {#tls-1-3-key-schedule-rfc-8446-7}

`core.net.tls13.keyschedule` implementa a cadeia completa de segredos early → handshake → application da RFC 8446 §7.1 usando tipos distintos para cada estágio (`EarlySecret`, `HandshakeSecret`, `MasterSecret`, `TrafficSecret`) respaldados por `SecretBytes`:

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

As transições de estágio são métodos explícitos no tipo do estágio atual: obtenha o sal de encaminhamento para `HandshakeSecret.derive(...)` via `EarlySecret.to_handshake_input()` e para `MasterSecret.derive(...)` via `HandshakeSecret.to_master_input()`. `SecretBytes` envolve `List<Byte>` como um portador de segredo tipado; a zeragem automática ao descartar ainda não é emitida pelo compilador, portanto os chamadores devem sobrescrever buffers sensíveis explicitamente quando necessário.

## Início rápido {#quick-start}

```verum
mount core.net.tls13.cipher_suite.{HashKind};
mount core.net.tls13.keyschedule.schedule.{
    EarlySecret, HandshakeSecret, MasterSecret,
};

fn main() {
    let sh_hash: [Byte; 32] = [0x20_u8; 32];
    let sf_hash: [Byte; 32] = [0x30_u8; 32];
    let dhe_shared: [Byte; 32] = [0x50_u8; 32];

    // 1. Cadeia de segredos Early -> Handshake -> Master (SHA-256).
    let early = EarlySecret.derive_no_psk(HashKind.Sha256).unwrap();
    let hs_in = early.to_handshake_input().unwrap();
    let hs = HandshakeSecret.derive(HashKind.Sha256, hs_in.as_slice(), &dhe_shared[..]).unwrap();
    let c_hs = hs.client_traffic(&sh_hash[..]).unwrap();
    assert_eq(c_hs.finished_key().unwrap().len(), 32);

    let master_in = hs.to_master_input().unwrap();
    let master = MasterSecret.derive(HashKind.Sha256, master_in.as_slice()).unwrap();
    let c_ap = master.client_traffic(&sf_hash[..]).unwrap();

    // 2. Deriva chave AES-128-GCM (16B) + IV (12B) e rotaciona via KeyUpdate.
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

Codificação de rede de `HkdfLabel` para `"c hs traffic"` com um resumo de transcrição SHA-256 de 32 bytes:

```text
[0x00 0x20]                                    // length = 32
[0x12]                                         // len("tls13 c hs traffic") = 18
["tls13 c hs traffic"]                         // 18 bytes
[0x20]                                         // context length = 32
[Hash(ClientHello || ServerHello)]             // 32 bytes de contexto
```

## `Derive-Secret` (§7.1) {#derive-secret-7-1}

```text
Derive-Secret(Secret, Label, Messages) =
    HKDF-Expand-Label(Secret, Label, Transcript-Hash(Messages), Hash.length)
```

Rótulos canônicos definidos em `core.net.tls13.keyschedule.derive_secret` (todos mutuamente distintos para separação de domínio):

| Rótulo | Finalidade |
| --- | --- |
| `"ext binder"` | Chave binder de PSK externa |
| `"res binder"` | Chave binder de PSK de retomada |
| `"c e traffic"` | Tráfego antecipado do cliente (0-RTT) |
| `"e exp master"` | Segredo mestre de exportador antecipado |
| `"c hs traffic"` | Tráfego de handshake do cliente |
| `"s hs traffic"` | Tráfego de handshake do servidor |
| `"c ap traffic"` | Tráfego de aplicação do cliente |
| `"s ap traffic"` | Tráfego de aplicação do servidor |
| `"exp master"` | Segredo mestre de exportação |
| `"res master"` | Segredo mestre de retomada |
| `"derived"` | Rótulo de encaminhamento entre estágios do escalonamento |
| `"finished"` | Derivação de chave MAC de `Finished` |
| `"key"` / `"iv"` | Chave AEAD e IV estático por registro |
| `"traffic upd"` | Rotação de segredo `KeyUpdate` |
| `"resumption"` | Derivação de `NewSessionTicket` para PSK |

## Segredos early, de handshake e mestre (§7.1) {#early-handshake-and-master-secrets-7-1}

### `EarlySecret` {#earlysecret}

```text
EarlySecret  = HKDF-Extract(0x00.., PSK?)          (PSK todo em zeros se ausente)
binder_key   = Derive-Secret(EarlySecret, "res binder" or "ext binder", "")
c_e_traffic  = Derive-Secret(EarlySecret, "c e traffic", ClientHello)
e_exp_master = Derive-Secret(EarlySecret, "e exp master", ClientHello)
derived_es   = Derive-Secret(EarlySecret, "derived", "")
```

- Construa com `EarlySecret.derive_no_psk(hash)` ou `EarlySecret.derive_with_psk(hash, psk)`.
- `early.early_exporter_master(&client_hello_hash)` aceita o resumo de transcrição até o `ClientHello` completo (incluindo binders PSK) e retorna 32 bytes para SHA-256 ou 48 bytes para SHA-384. `core.net.tls13.handshake.early_data.derive` calcula tanto `client_early_traffic` quanto `early_exporter_master`.
- Derive chaves binder de PSK com `core.net.tls13.handshake.psk.derive_binder_key(&early, flavor)` usando `BinderFlavor.ResumptionBinder` ou `BinderFlavor.ExternalBinder`.

### `HandshakeSecret` {#handshakesecret}

```text
HandshakeSecret = HKDF-Extract(derived_es, segredo compartilhado (EC)DHE)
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

## Segredo de tráfego para chaves AEAD e `KeyUpdate` {#traffic-secret-to-aead-keys-and-keyupdate}

`TrafficSecret.derive_keys(key_len, 12)` deriva a chave AEAD por registro e o IV estático de 12 bytes:

```text
key = HKDF-Expand-Label(traffic_secret, "key", "", key_len)
iv  = HKDF-Expand-Label(traffic_secret, "iv",  "", 12)
```

`AeadKind.key_len()` produz 16 bytes para AES-128-GCM / AES-128-CCM e 32 bytes para AES-256-GCM / ChaCha20-Poly1305. Suítes negociadas ativamente (`CipherSuite.is_supported()`) são `TlsAes128GcmSha256`, `TlsAes256GcmSha384` e `TlsChaCha20Poly1305Sha256`.

### Rotação `KeyUpdate` (§4.6.3) {#keyupdate-rotation-4-6-3}

`TrafficSecret.next_generation()` avança um segredo de tráfego de aplicação:

```text
next_traffic_secret = HKDF-Expand-Label(current_traffic_secret, "traffic upd", "", Hash.len)
```

Invariantes do protocolo de atualização de chave da RFC 8446 §4.6.3 acompanhados pela sessão/chamador (`TrafficSecret.next_generation()` deriva o próximo segredo sem armazenar um contador de geração):

- Cada direção avança sua geração monotonicamente (`generation + 1`).
- As gerações de transmissão e recepção permanecem a no máximo `1` uma da outra.
- Instalar o `AeadState` da nova geração via `AeadState.new` reinicia o contador de sequência por registro para `0`.

### Chave MAC de `Finished` e exportadores (§4.4.4, §7.5) {#finished-mac-key-and-exporters-4-4-4-7-5}

- `TrafficSecret.finished_key()` expande `"finished"` para produzir a chave HMAC para a verificação de `Finished`.
- `MasterSecret.exporter_master(&transcript_after_server_fin)` e `EarlySecret.early_exporter_master(&transcript_after_ch)` expõem os segredos mestres de exportação da RFC 8446 §7.5 para exportadores de material de chaveamento da RFC 5705 (`derive_secret_with_empty_transcript` + `hkdf_expand_label`).
- A proteção de pacotes QUIC **não** usa exportadores RFC 5705: conforme a RFC 9001 §5.1, `core.net.quic.connection_sm.keys.derive_space_keys` expande o `TrafficSecret` do TLS 1.3 diretamente com `"quic key"`, `"quic iv"` e `"quic hp"`, enquanto `rotate_space_keys` avança o segredo com `"quic ku"` antes de derivar a próxima chave e IV.

## Veja também {#see-also}

- [Visão geral de `core.net.tls13`](/pt-br/docs/stdlib/net/tls/) — mapa de módulos e status.
- [Camada de registro](/pt-br/docs/stdlib/net/tls/record-layer) — instalando `TrafficKeys` em `AeadState`.
- [Criptografia QUIC](/pt-br/docs/stdlib/net/quic/crypto) — derivação de chaves QUIC a partir de segredos de tráfego TLS 1.3.
