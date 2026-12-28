---
sidebar_position: 6
title: Segurança
description: Construindo programas Verum seguros — e o que observar.
locale: "pt-br"
canonicalId: "guides/security"
canonicalSha256: "d41fbed87df95440"
slug: "/pt-br/docs/guides/security"
---

# Segurança {#security}

O sistema de tipos e o pipeline de verificação do Verum eliminam classes inteiras
de vulnerabilidades. Este guia apresenta as ferramentas e os riscos
residuais.

:::caution{title="O que este guia recomenda e o que esta compilação executa"}

A tabela lista os níveis de execução disponíveis para cada primitiva.

| Recomendado aqui | Estado nesta compilação |
|---|---|
| Assinaturas ML-DSA, troca ML-KEM-768 | Implementações FIPS 203 / 204 / 205 em Verum puro em `core.security.pq` (verifique o nível de execução alvo por algoritmo). |
| Troca de chaves X25519 | Derivação de chave pública e cálculo de segredo compartilhado executam no interpretador. A compilação nativa dessas chamadas públicas pode parar durante o rebaixamento de arrays de tamanho fixo. |
| HKDF, HMAC, SHA-2 | Verum puro; verificado no interpretador; a execução nativa AOT possui limitações no rebaixamento de arrays de tamanho fixo. |
| Cifra de bloco AES-128 / AES-256 | Verificada contra os vetores FIPS-197 tanto no Nível 0 quanto no Nível 1 AOT. |
| ChaCha20, Poly1305 e os AEADs | Verum puro; verificado no interpretador; a execução nativa AOT possui limitações no rebaixamento de arrays de tamanho fixo. |

Portanto, a recomendação sobre AEAD permanece válida no design e, hoje, executa apenas sob
`verum run`. Consulte [`security/overview`](/pt-br/docs/stdlib/security/overview)
antes de planejar com base em qualquer linha aqui — ela traz a medição por primitiva
e é atualizada conforme os defeitos são fechados.

:::

## O que o Verum previne por construção {#what-verum-prevents-by-construction}

| Classe | Mecanismo |
|---|---|
| Use-after-free | Checagens de geração [CBGR](/pt-br/docs/language/cbgr) |
| Double-free | CBGR rastreia a geração atual |
| Desreferência nula | Sem `null`; `Maybe<T>` força o tratamento |
| Estouro de buffer | Indexação com checagem de limites; tipos de refinamento provando estar no intervalo |
| Estouro de inteiro | APIs explícitas `checked_*` / `saturating_*` / `wrapping_*` |
| Leitura de memória não inicializada | `MaybeUninit<T>` + checagem de escape |
| Confusão de tipos | Tipos nominais; conversões explícitas |
| Corridas de dados | `Send` / `Sync` impõem segurança entre threads em tempo de compilação |
| Injeção de comando shell | `sh#"..."` faz escape automático de argumentos interpolados; `Command.new(...).arg(...)` evita análise pelo shell |
| Injeção de SQL / HTML | APIs de consultas parametrizadas (`core.database`) e codificadores HTML explícitos (apenas `json#` e `sh#` realizam verificações em tempo de análise no pipeline padrão da CLI) |
| Incompatibilidade na desserialização | Implementações explícitas de `Deserialize` combinadas com tipos de refinamento |
| Entrada de usuário não validada | Tipos de refinamento forçam validação nas fronteiras |

## O que ainda exige disciplina {#what-still-requires-discipline}

- **Correção criptográfica** — use as primitivas criptográficas auditadas
  da stdlib em [`core.security`](/pt-br/docs/stdlib/security/overview):
  [`aead`](/pt-br/docs/stdlib/security/aead) para criptografia autenticada,
  [`ecc`](/pt-br/docs/stdlib/security/ecc) para X25519, [`pq`](/pt-br/docs/stdlib/security/pq)
  para ML-KEM / ML-DSA, [`kdf`](/pt-br/docs/stdlib/security/kdf) para HKDF.
  Não crie suas próprias primitivas — escolher o modo errado ou
  truncar tags enfraquece catastroficamente a segurança.
- **Código em tempo constante** — o compilador não garante resistência a
  canais laterais por padrão. As primitivas criptográficas da stdlib são
  em tempo constante por construção, e
  [`core.subtle.constant_time.constant_time_eq`](/pt-br/docs/stdlib/subtle)
  é obrigatório para qualquer comparação de bytes secretos. Não faça desvios condicionais
  sobre bytes secretos em seu próprio código.
- **Confiança na cadeia de suprimentos** — veja o [modelo de confiança](/pt-br/docs/tooling/cog-packages#trust-model)
  para assinaturas de cogs e boletins de segurança.
- **Exaustão de recursos** — DoS via memória, FDs abertos, filas de tarefas.
  Use canais limitados, semáforos e limites de `nursery`.
- **Bugs de lógica de negócio** — a verificação prova *o que você escreveu*; se
  a especificação estiver errada, a prova não ajuda. Combine código verificado com
  bons testes.

## Checklist prático {#practical-checklist}

### Entradas {#inputs}

- Todas as entradas externas analisadas via implementações de `Deserialize` tipadas com
  tipos de refinamento ou, para formatos JSON arbitrários, `Data` + validação explícita.
- Valide regexes explicitamente via `core.text.regex` (o pipeline padrão da CLI
  não executa validação de `rx#` automaticamente).
- Use consultas parametrizadas por meio de `core.database` em vez de interpolar
  texto não confiável em strings SQL.
- Execute comandos shell via `Command.new(...).arg(...)` ou literais marcados `sh#"..."`
  (que fazem escape automático de valores interpolados) — nunca concatene strings.
- Faça escape explícito de texto não confiável antes de renderizar HTML.

### Exemplo de verificações em tempo constante e apagamento de segredos {#constant-time-and-zeroize-example}

```verum
mount core.subtle.constant_time.constant_time_eq;
mount core.subtle.zeroize.secure_zero;

fn verify_mac(expected: &[Byte], candidate: &[Byte]) -> Bool {
    constant_time_eq(expected, candidate)
}

fn main() {
    let mut key_material: [Byte; 4] = [0xAA_u8, 0xBB_u8, 0xCC_u8, 0xDD_u8];
    let probe: [Byte; 4] = [0xAA_u8, 0xBB_u8, 0xCC_u8, 0xDD_u8];
    assert(verify_mac(&key_material[..], &probe[..]));
    secure_zero(&mut key_material[..]);
    assert_eq(key_material[0], 0_u8);
}
```

### Autenticação / autorização {#authentication-authorisation}

- Operações sensíveis exigem `using [Auth]` — sem autenticação global.
- Use tipos com restrição de capacidades: `Database with [Read]` para visões
  que não devem escrever.
- [`security.labels`](/pt-br/docs/stdlib/security/labels) fornece rótulos de
  classificação em tempo de execução e comparações explícitas. Aplique o resultado de uma
  comparação de rótulos na política da sua aplicação; envolver um valor em
  `Labeled<T>` não restringe automaticamente para onde ele pode fluir.

- Identidade de carga de trabalho (K8s / multi-cluster / multi-cloud) —
  [`security.spiffe`](/pt-br/docs/stdlib/security/spiffe) oferece
  mTLS baseado em SPIFFE-ID com rotação automática.

### Segredos {#secrets}

- Mantenha segredos fora de logs e respostas públicas. Rótulos `Labeled<T>` em
  tempo de execução não fazem o logger recusar dados sensíveis.
- Para tipos que armazenam material de chave, implemente `Drop` para zerar o
  buffer antes da liberação usando [`core.subtle.zeroize`](/pt-br/docs/stdlib/subtle)
  (`secure_zero` para fatias de bytes, `secure_zero_text` para `Text`).
- Obtenha segredos de um cofre dedicado, não de variáveis de ambiente: HashiCorp
  Vault, AWS Secrets Manager ou GCP Secret Manager via
  [`security.secrets`](/pt-br/docs/stdlib/security/secrets).
- Variáveis de ambiente em vez de texto plano em disco; segredos de contêiner
  em vez de variáveis de ambiente quando um cofre não estiver disponível.

### Criptografia {#crypto}

- **Criptografia autenticada** — use a camada AEAD:
  [AES-128/256-GCM ou ChaCha20-Poly1305](/pt-br/docs/stdlib/security/aead).
  Nunca AES bruto / ChaCha20 bruto — eles carecem de autenticação.
- **Assinaturas** — [ML-DSA (pós-quântico)](/pt-br/docs/stdlib/security/pq)
  para assinatura pós-quântica; [Ed25519 e ECDSA-P256](/pt-br/docs/stdlib/security/ecc)
  em Verum puro para interoperabilidade clássica e legada.
- **Troca de chaves** — [X25519](/pt-br/docs/stdlib/security/ecc) pareado
  com [ML-KEM-768](/pt-br/docs/stdlib/security/pq) para PQ-híbrido é o
  padrão de TLS 1.3 / QUIC.
- **KDFs** — [HKDF-SHA-256 / -SHA-384 / -SHA-512](/pt-br/docs/stdlib/security/kdf)
  para derivação de chaves a partir de IKM de alta entropia. A
  [interface Argon2id](/pt-br/docs/stdlib/security/auth-primitives#argon2id-support)
  valida perfis, mas a função de derivação retorna
  `PasswordHashError.UnsupportedBackend`.
- **MACs** — [HMAC-SHA-256](/pt-br/docs/stdlib/mac) é o padrão certo
  para assinatura de cookies / MACs de tokens. Sempre verifique tags com
  `constant_time_eq`, nunca com `==`.
- **Nunca** faça coerção `unsafe` entre `[Byte; N]` e outros tipos
  sem zerar a memória antes.

### Rede {#network}

- **Somente TLS 1.3.** A pilha TLS em Verum puro em
  [`core.net.tls13`](/pt-br/docs/stdlib/net/tls/) é somente 1.3 por projeto;
  não há flag `tls12_fallback`. Clientes detectam sentinelas de downgrade da
  RFC 8446 §4.1.3 (`"DOWNGRD\x01"` / `"DOWNGRD\x00"`) em
  `ServerHello.random` e abortam com `ProtocolVersion`.
- Carregue o repositório de confiança do sistema explicitamente:
  `ClientOptions.with_system_trust()` (H3) ou
  `QuicClientOptions.with_system_trust()` — ambos envolvem
  `TrustStore.system()` com um fallback determinístico para um repositório vazio
  em backends macOS / Windows que falharem.
- Fixação de certificados (*certificate pinning*): construa um `TrustStore` a partir
  das suas cadeias DER fixadas via `TrustStore.from_der(&[...])` e configure-o no
  `ClientConfig` do seu handshake TLS 1.3 (observe que `ClientOptions` e
  `QuicClientOptions` mantêm hoje seus campos `trust` e `verify_hostname`
  privados e expõem `with_system_trust()` como seu construtor público de
  confiança).
- Verificação de hostname — ativada por padrão dentro de `ClientOptions` /
  `QuicClientOptions` (`verify_hostname: true`) via correspondência SAN da
  RFC 6125 §6.4. Fallback para CN **não é suportado** (obsoleto).
- [QUIC](/pt-br/docs/stdlib/net/quic/) possui limite antiamplificação de
  3× os bytes recebidos (§21.1) antes da conclusão da validação de caminho; nenhuma
  configuração necessária — o limite é aplicado diretamente em `path.vr`.
- Limite a taxa de entrada: `Semaphore` para conexões concorrentes, *leaky
  bucket* para vazão por IP.

### Concorrência {#concurrency}

- Use `nursery` com `on_error: cancel_all` para limitar árvores de tarefas.
- Canais limitados (`bounded(N)`) para limitar a profundidade das filas.
- Evite estado compartilhado mutável; prefira troca de mensagens.
- `@verify(static)` captura violações de `Send` / `Sync` em tempo de compilação.

### FFI {#ffi}

- Todo bloco `extern "C"` vem com um contrato de fronteira
  (`requires`, `ensures`, `memory_effects`, `thread_safe`,
  `errors_via`, `@ownership`).
- Ponteiros de entrada: valide que não são nulos, cheque limites de comprimento.
- Ponteiros de saída: zere antes de retornar em caso de erro.
- Strings cruzando a fronteira: `Text.from_utf8` — retorna
  `Result<Text, Utf8Error>`, de modo que entrada inválida é um valor que você trata.

### Verificação {#verification}

- Código crítico de segurança: `@verify(thorough)`.
- Lemas críticos de segurança: `@verify(certified)` com um termo de prova.
- `@verify(certified)` no CI para qualquer módulo que lide com criptografia,
  autenticação ou memória bruta.

## Auditoria {#auditing}

```bash
verum audit                      # verifica dependências na base de boletins de segurança
verum analyze --context          # superfície de contexto de capacidades por função
verum analyze --escape           # distribuição de níveis de referência
verum analyze --refinement       # cobertura de refinamentos / verificação
verum analyze --all              # tudo em uma única passagem
verum smt-stats                  # estatísticas de roteamento de resolvedor da última compilação
```

## Relatando vulnerabilidades {#reporting-vulnerabilities}

Problemas de segurança no próprio Verum: envie um e-mail para `security@verum-lang.org`
com uma prova de conceito (PoC). A equipe segue uma política de divulgação coordenada de 90 dias.

## Veja também {#see-also}

- **[stdlib de segurança](/pt-br/docs/stdlib/security)** — rótulos, regiões.
- **[Ferramental → pacotes cog → confiança](/pt-br/docs/tooling/cog-packages#trust-model)** — confiança na cadeia de suprimentos.
- **[Verificação → estratégia minuciosa](/pt-br/docs/verification/smt-routing#verify-thorough-verify-reliable-portfolio)** — validação cruzada entre resolvedores.
- **[FFI](/pt-br/docs/language/ffi)** — contratos de fronteira.
