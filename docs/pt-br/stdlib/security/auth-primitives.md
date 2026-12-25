---
title: Primitivos de autenticação
description: JWT, COSE, TOTP/HOTP, hashing de senhas, geração de tokens, árvores de Merkle
locale: "pt-br"
canonicalId: "stdlib/security/auth-primitives"
canonicalSha256: "94c9954d18e235d0"
slug: "/pt-br/docs/stdlib/security/auth-primitives"
---

# Primitivos de autenticação de `core.security` {#core-security-auth-primitives}

Primitivos de autenticação e autorização de alto nível construídos
sobre a criptografia de baixo nível. Todo serviço web, aplicativo móvel e
fluxo de 2FA recorre a um destes.

## Visão rápida {#at-a-glance}

| Módulo | Formato | Uso típico |
| ------ | ------ | ----------- |
| `jwt` | Baseado em JSON | Tokens bearer de API, OAuth/OIDC |
| `cose` | Baseado em CBOR | Passkeys WebAuthn, CWT, mDoc |
| `otp` | String de dígitos | Códigos 2FA / verificação de e-mail |
| `password_hash` | String PHC | Armazenamento de senhas de contas de usuário |
| `token` | Texto/bytes | IDs de sessão, tokens CSRF, chaves de API |
| `hpke` | Envelope binário | ECH, MLS, Privacy Pass |
| `merkle` | Árvore de hashes | Logs de transparência, Sigstore, TUF |

## `jwt` — JSON Web Tokens (RFC 7519 + 7515) {#jwt-json-web-tokens-rfc-7519-7515}

```verum
mount core.security.jwt.{
    JwtAlgorithm, JwtKey, JwtHeader, VerifyOptions,
    sign_compact, verify_compact,
};
```

### Assinar {#sign}

```verum
let key = JwtKey.HmacSecret(secret_bytes);
let header = JwtHeader.new(JwtAlgorithm.HS256)
    .with_kid(Text.from("k1"));
let token = jwt.sign_compact(&header, &claims_json, &key)?;
```

### Verificar {#verify}

```verum
let opts = VerifyOptions {
    allowed_algorithms: [JwtAlgorithm.HS256],
    expected_iss: Some(Text.from("acme")),
    expected_aud: None,
    now_unix: Instant.now(),
    clock_skew_sec: 5,
};
let parsed = jwt.verify_compact(&token, &key, &opts)?;
```

### Algoritmos suportados {#supported-algorithms}

| ID | Tipo | Chave |
| -- | ---- | ----- |
| HS256 / HS384 / HS512 | HMAC | `JwtKey.HmacSecret` |
| EdDSA | Ed25519 | `JwtKey.Ed25519Seeded` / `Ed25519Public` |

### Postura de segurança {#security-posture}

- **`"alg":"none"`** rejeitado incondicionalmente (a contorno da
  CVE-2015-2951 não pode ser reabilitada).
- **Confusão de algoritmo** bloqueada pelo enum tipado `JwtKey` —
  um segredo HMAC não pode passar onde uma chave assimétrica é
  esperada.
- **`allowed_algorithms`** é obrigatório na verificação — um curinga
  "aceitar o que quer que o token declare" não é uma postura válida.
- **Comparação de assinatura** via `constant_time_eq`.
- **Aplicação de claims** — `exp` / `nbf` com desvio de relógio
  configurável, verificação opcional de igualdade de `iss` / `aud`.

## `cose` — Assinatura de Objetos CBOR (RFC 9052) {#cose-cbor-object-signing-rfc-9052}

```verum
mount core.security.cose.{
    CoseAlg, CoseKey, CoseHeaders,
    sign1, verify_sign1, mac0, verify_mac0,
};
```

O envelope de assinatura baseado em CBOR por trás de passkeys WebAuthn, CWT
(CBOR Web Token, RFC 8392), carteiras de motorista móveis mDoc
(ISO 18013-5) e tokens OAuth vinculados a DPoP.

### Sign1 (assinante único) {#sign1-single-signer}

```verum
let wire = cose.sign1(
    &CoseHeaders { alg: CoseAlg.EdDSA, kid: Some(id_bytes) },
    payload, external_aad, &CoseKey.Ed25519Seeded(sk),
)?;

// Verificar na contraparte.
let payload = cose.verify_sign1(
    &wire, external_aad, &CoseKey.Ed25519Verify(pk),
)?;
```

### Mac0 (MAC de destinatário único) {#mac0-single-recipient-mac}

```verum
let wire = cose.mac0(
    &CoseHeaders { alg: CoseAlg.HS256, kid: None },
    payload, external_aad, &key,
)?;

let payload = cose.verify_mac0(&wire, external_aad, &key)?;
```

### Formato na rede {#wire-layout}

```
COSE_Sign1 = [protected, {}, payload, signature]
Sig_structure = ["Signature1", protected, external_aad, payload]

COSE_Mac0 = [protected, {}, payload, tag]
MAC_structure = ["MAC0", protected, external_aad, payload]
```

Os cabeçalhos protegidos ({1: alg, [4: kid]}) são serializados via
`cbor.encode_canonical` para que verificador e assinante vejam entradas
idênticas byte a byte independentemente da ordem de inserção das chaves no mapa CBOR.

## `otp` — HOTP + TOTP (RFC 4226 / 6238) {#otp-hotp-totp-rfc-4226-6238}

```verum
mount core.security.otp.{
    OtpHash, hotp, totp, totp_verify,
    generate_secret, provisioning_uri,
    DEFAULT_STEP_SEC, DEFAULT_DIGITS,
};
```

### Gerar + verificar {#generate-verify}

```verum
// Segredo compartilhado de 32 bytes.
let secret = otp.generate_secret(otp.DEFAULT_SECRET_BYTES);

// Passo clássico de 30 s, código de 6 dígitos, SHA-256 (recomendado sobre SHA-1).
let code = otp.totp(
    secret.as_slice(), Instant.now(),
    otp.DEFAULT_STEP_SEC, otp.DEFAULT_DIGITS, &OtpHash.Sha256,
)?;

// Verificar com tolerância de deriva de relógio de ±1 passo.
let ok = otp.totp_verify(
    secret.as_slice(), &candidate, Instant.now(),
    otp.DEFAULT_STEP_SEC, otp.DEFAULT_DIGITS, &OtpHash.Sha256, 1,
);
```

A verificação usa `constant_time_eq` — o tempo de resposta de um código errado é
indistinguível do tempo de resposta de um código certo.

### QR de cadastro {#enrollment-qr}

```verum
let uri = otp.provisioning_uri(
    &Text.from("ACME:alice@example.com"),
    &Text.from("ACME"),
    secret.as_slice(),
    otp.DEFAULT_DIGITS, otp.DEFAULT_STEP_SEC, &OtpHash.Sha256,
);
// otpauth://totp/ACME:alice@example.com?secret=BASE32&issuer=ACME&...
```

Google Authenticator / Authy / FreeOTP / 1Password consomem esta
URI diretamente via leitura de código QR.

### Uniformidade dos dígitos {#digit-uniformity}

`generate_numeric(digits)` usa amostragem por rejeição sobre um sorteio
uniforme de 32 bits para eliminar viés de módulo — cada dígito em cada
posição é igualmente provável, mesmo para alfabetos que não são potências de 10.

## `password_hash` — formato modular PHC {#passwordhash-phc-modular-format}

O protocolo `PasswordHasher` expõe `hash` e `verify`. Escolha a
implementação explicitamente. Uma string PHC armazena o identificador do algoritmo,
parâmetros, sal e tag.

### Suporte a Argon2id {#argon2id-support}

**Verum não pode produzir nem verificar hashes Argon2id.** A biblioteca expõe
`Argon2idHasher` e valida sua configuração. A função de derivação
retorna `PasswordHashError.UnsupportedBackend` para entradas válidas.
Construir um hasher ou validar um perfil portanto não diz nada sobre
a disponibilidade do algoritmo de derivação. Trate o erro como uma
operação indisponível. Uma senha incompatível retornaria `Result.Ok(false)`.

`Argon2idHasher.from_profile` valida os seguintes parâmetros.

| Perfil | Memória (KiB) | Iterações | Paralelismo |
| --- | ---: | ---: | ---: |
| `Sensitive` | 19,456 | 2 | 1 |
| `Interactive` | 65,536 | 3 | 4 |
| `Paranoid` | 262,144 | 8 | 1 |

Um perfil `Custom` recebe `memory_kib`, `iterations` e `parallelism`.
O validador aceita de 12,288 a 4,194,304 KiB de memória, de 2 a 2,147,483,647
iterações e de 1 a 64 trilhas (lanes). A memória também deve ser de pelo menos oito KiB por
trilha. Valores fora do intervalo produzem `PasswordHashError.WeakParameters`.
Uma string PHC malformada pode falhar durante a análise antes que a derivação seja executada.

### `Pbkdf2Sha256Hasher` {#pbkdf2sha256hasher}

```verum
mount core.security.password_hash.{
    Pbkdf2Sha256Hasher, PasswordHasher, PasswordHashError,
    DEFAULT_PBKDF2_ITERATIONS, MIN_PBKDF2_ITERATIONS,
};
```

```verum
let hasher = Pbkdf2Sha256Hasher.with_defaults()
    .with_iterations(600_000);   // NIST SP 800-63B 2024

let phc: Text = hasher.hash(password_bytes)?;
// "$pbkdf2-sha256$i=600000$<salt_b64u>$<hash_b64u>"

let ok = hasher.verify(password_bytes, &phc)?;
```

| Limite | Piso | Ação abaixo |
| ----- | ----- | ------------ |
| Iterações | `MIN_PBKDF2_ITERATIONS` = 100,000 | `WeakParameters` |
| Bytes de sal | 8 | `WeakParameters` |
| Bytes de saída | 16 | `WeakParameters` |
| Teto de iterações | `MAX_PBKDF2_ITERATIONS` = 10,000,000 | `WeakParameters` |

Selecionar `Pbkdf2Sha256Hasher` explicitamente usa a implementação PBKDF2.
Uma operação Argon2id nunca troca de algoritmo em caso de erro.

Qualquer configuração abaixo do piso é rejeitada no momento do hash — sem
fallback silencioso. A string PHC carrega cada parâmetro, portanto
a verificação não precisa de conhecimento lateral sobre como o
hasher foi configurado.

## `token` — tokens de sessão / CSRF / OTP {#token-session-csrf-otp-tokens}

```verum
mount core.security.token.{
    generate_urlsafe, generate_hex, generate_numeric, generate_bytes,
    compare_tokens, compare_token_bytes,
    MIN_TOKEN_BYTES, DEFAULT_TOKEN_BYTES,
};
```

```verum
// Padrão OWASP — base64 seguro para URL, 256 bits de entropia.
let session = token.generate_urlsafe(DEFAULT_TOKEN_BYTES);

// Hex é mais amigável em logs.
let api_key = token.generate_hex(16);

// Verificação em tempo independente de correspondências nos bytes iniciais.
let ok = token.compare_tokens(&incoming, &stored_in_db);
```

Todos os construtores passam por `fill_secure` (CSPRNG); sem
fallback para PRNG fraco. `MIN_TOKEN_BYTES = 16` limita para cima qualquer requisição
acidental de token curto para 128 bits de entropia.

## `hpke` — Cifragem Híbrida de Chave Pública (RFC 9180) {#hpke-hybrid-public-key-encryption-rfc-9180}

```verum
mount core.security.hpke.{
    setup_base_s, setup_base_r,
    SenderContext, ReceiverContext, Encapsulation,
};
```

Implementação de suíte única — o perfil comum de HPKE que toda
implantação suporta:

| Papel | ID | Valor |
| ---- | -- | ----- |
| KEM | 0x0020 | DHKEM(X25519, HKDF-SHA256) |
| KDF | 0x0001 | HKDF-SHA256 |
| AEAD | 0x0003 | ChaCha20-Poly1305 |
| Modo | 0 | Base |

Usado por ECH (Encrypted ClientHello, TLS 1.3), mensageria MLS,
Privacy Pass, Oblivious DoH.

### Remetente {#sender}

```verum
let (enc, mut ctx) = hpke.setup_base_s(&recipient_pk, info)?;
let ct1 = ctx.seal(aad, pt1)?;
let ct2 = ctx.seal(aad, pt2)?;
let exported = ctx.export(b"binder", 32)?;
```

### Receptor {#receiver}

```verum
let mut ctx = hpke.setup_base_r(&enc, &our_sk, info)?;
let pt1 = ctx.open(aad, &ct1)?;
let pt2 = ctx.open(aad, &ct2)?;
```

Os números de sequência incrementam monotonicamente; estouro (wrap-around) é fatal
conforme a RFC 9180 §5.2. O texto simples nunca é exposto em caso de falha
na abertura AEAD.

## `merkle` — Árvore de Merkle binária (RFC 6962 §2.1) {#merkle-binary-merkle-tree-rfc-6962-2-1}

Cada folha se compromete com seus bytes originais e posição. Um verificador usa a
raiz autenticada e o tamanho da árvore para verificar uma prova de inclusão.

```verum
mount core.security.merkle.{MerkleError, MerkleTree, verify_inclusion_proof};

fn check_leaf(leaves: &List<List<Byte>>, index: Int, leaf: &[Byte]) -> Result<Bool, MerkleError> {
    let tree = MerkleTree.from_leaves(leaves);
    let proof = tree.inclusion_proof(index)?;
    Result.Ok(verify_inclusion_proof(leaf, index, tree.len(), &proof, &tree.root()))
}
```

Para transmitir uma prova, chame `proof.into_siblings()`. O resultado contém os
hashes irmãos SHA-256 de 32 bytes em ordem folha-para-raiz. Reconstrua a prova
com `InclusionProof.from_siblings(siblings)` e verifique-a contra a
raiz autenticada, o tamanho da árvore, o índice da folha e os bytes originais da folha. Um
irmão extra ou ausente faz a verificação falhar.

Para um log apenas de acréscimo, `core.security.transparency_log.consistency_proof`
produz um caminho entre dois tamanhos de prefixo, incluindo um cabeçalho histórico.
`verify_consistency` verifica esse caminho contra ambos os cabeçalhos de árvore fornecidos.
Ele rejeita comprimentos de hash malformados, raízes alteradas para prefixos não vazios
e irmãos extras. Verifique a assinatura de cada cabeçalho contra a chave esperada
do operador antes de confiar nele. [RFC 9162, Provas de consistência de Merkle](https://www.rfc-editor.org/rfc/rfc9162.html#section-2.1.4)

### Hashing com separação de domínio {#domain-separated-hashing}

```
leaf_hash(x)    = SHA-256(0x00 || x)
node_hash(l, r) = SHA-256(0x01 || l || r)
```

Os bytes de prefixo 0x00 / 0x01 evitam colisões de segunda pré-imagem
entre folhas e nós internos (Halevi-Krawczyk 1997).

Para entradas Rekor v1, `core.security.sigstore.entry_id.RekorEntryId.parse`
aceita um hash de folha hexadecimal de 64 caracteres com um prefixo opcional de ID de
árvore hexadecimal de 16 caracteres. Seu método `decode_body` retorna os bytes decodificados quando seu
hash de folha corresponde. Para estabelecer inclusão, verifique o caminho de auditoria contra um
checkpoint autenticado.

### Tratamento de folhas ímpares {#odd-leaf-handling}

Quando um nível tem um número ímpar de entradas, a última entrada é
promovida inalterada para o próximo nível — corresponde à RFC 6962 e
evita a colisão de duplicação da família Bitcoin CVE-2012-2459,
na qual duas árvores distintas poderiam produzir o mesmo hash de raiz.

## Respostas do Sigstore {#sigstore-responses}

`core.security.sigstore.fulcio.parse_signing_cert_response` recebe uma fatia
de bytes contendo uma resposta Fulcio v2. Ela aceita uma variante SCT incorporada ou
destacada e retorna cada certificado PEM como DER, na ordem fornecida.
A variante destacada também retorna os bytes `signedCertificateTimestamp` decodificados
em `scts_raw`. Carimbos de data/hora incorporados permanecem no certificado. O analisador
verifica o limite de 256 KiB, UTF-8, chaves JSON duplicadas e o rótulo e o número
de blocos PEM em cada elemento do array. Uma `P256PublicKey` fornece sua codificação SEC 1 por meio de
`into_bytes()`. Os auxiliares de chave pública e prova de posse do Fulcio retornam um
`Result` para que os chamadores possam propagar uma falha de operação de chave P-256.

`core.security.sigstore.rekor.parse_log_entry_response` recebe uma lista de bytes
contendo uma única entrada Rekor v1. Ela verifica o UUID contra o corpo
decodificado exato e retém o corpo Base64 original e o carimbo de data/hora de entrada assinado.
Decodifica hashedrekord 0.0.1, intoto 0.0.2 e dsse 0.0.1. Outros tipos
e versões carregam seu JSON original em `EntryBody.Raw`. O resumo analisado
fornece seu algoritmo e string hexadecimal por meio de `algorithm()` e `hex()`.
`EntryBody` implementa `PartialEq`. Sua variante `Raw` compara o JSON
preservado estruturalmente.

`core.security.sigstore.rekor.verify_inclusion_proof` verifica a pertinência no
índice local de fragmento (shard) da prova. A entrada também carrega seu índice de log
virtual assinado. Autentique o checkpoint e o SET para usar o resultado como
evidência de log assinada.

`TrustedCheckpoint.new(log_id_hex, first_log_index, tree_size, root_hash)`
constrói um checkpoint Rekor a partir de metadados de fragmento autenticados. Um log não fragmentado
começa em zero. Uma prova na posição 2 em um fragmento que começa em 1000 deve
acompanhar uma entrada assinada no índice 1002. O verificador exige o mesmo log,
tamanho de árvore e raiz, verifica o carimbo de data/hora de entrada assinado e recalcula o
caminho de Merkle. Hashes inválidos e intervalos de índice irrepresentáveis retornam `None`.

`IdentityMatcher.matches(subject)` testa um sujeito exato, um glob ou um domínio.
Um `?` em um glob corresponde a um escalar Unicode. Um domínio corresponde ao host de uma
URI de sujeito HTTP ou HTTPS, ou ao domínio de um sujeito de e-mail. Informações de usuário
de URL, caminhos, consultas e fragmentos não fornecem o host. A extensão atual de emissor OIDC do Fulcio
codifica uma DER UTF8String. Quando um certificado também carrega a extensão de emissor legada,
seus textos devem concordar.

Crie as entradas do verificador com `ExpectedIdentity.new(issuer, matcher)` e
`SigstoreTrustRoot.new(fulcio_store, rekor_instances, checkpoints, ct_log_keys)`.
Uma `RekorClientConfig.new(base_url, public_key, log_id_hex)` recebe a chave P-256
e o identificador de log dos metadados confiáveis do chamador e verifica a
codificação do identificador de 32 bytes. O ID de log e o SET usam os bytes exatos registrados.

Um `X509Certificate` analisado expõe os bytes originais por meio de fatias imutáveis.
`der_bytes()` retorna o certificado inteiro, `tbs_der_bytes()` retorna o
TBSCertificate codificado em DER completo que o emissor assinou, e
`signature_bytes()` retorna os octetos de assinatura após a contagem de bits não utilizados da
BIT STRING. Cada fatia empresta seu certificado. Verificadores podem comparar
ou calcular hash dos bytes originais sem recodificar o certificado.

`validate_chain` recebe o certificado da entidade final primeiro, seguido por quaisquer
intermediários e opcionalmente a âncora de confiança. Um caminho vazio ou um caminho
contendo apenas a âncora confiável retorna `ChainError.EmptyChain`.
`TrustStore.contains` compara o nome de sujeito codificado e a chave pública.
Um emissor desconhecido, uma folha antes de sua janela de validade e uma folha expirada
produzem erros distintos.

Restrições de nome DNS usam os campos `GeneralSubtrees` permitidos e excluídos
no certificado. A correspondência é insensível a maiúsculas/minúsculas em ASCII e respeita
fronteiras de rótulo. Uma subárvore excluída também exclui suas descendentes.
Assinaturas de certificado Ed25519 são verificadas diretamente através da implementação
RFC 8032 em Verum puro em `core.security.ecc.ed25519` (aritmética GF(2^255 − 19) no estilo
ref10 com verificações estritas de codificação canônica e ordem pequena), sem exigir
nenhuma biblioteca externa nem intrínseco separado do hospedeiro.

## Leitura complementar {#further-reading}

- [`hash`](/pt-br/docs/stdlib/hash) — primitivos subjacentes SHA / CRC /
  impressão digital não criptográfica.
- [`ecc`](/pt-br/docs/stdlib/security/ecc) — curvas Ed25519 / X25519 / P-256
  sobre as quais esses primitivos são construídos.
- [encoding/cbor](/pt-br/docs/stdlib/encoding) + [encoding/jcs](/pt-br/docs/stdlib/encoding)
  — as camadas de serialização sobre as quais COSE + JSON assinado com JCS executam.
