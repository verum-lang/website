---
sidebar_position: 10
title: "spiffe — identidade de carga de trabalho (SPIFFE / SPIRE)"
description: "Identidade de carga de trabalho SPIFFE — X.509-SVID, JWT-SVID, pacotes de confiança e o cliente da API de carga de trabalho SPIRE."
status: partial
status_detail: "spiffe.id e spiffe.svid ficam no Anel 5 (domain) e passam sob o interpretador (core-tests/security/spiffe/{id, svid}); spiffe.workload_api fica no Anel 5.5 (integration-client) com cobertura de constantes de socket e WorkloadApiError em core-tests/security/spiffe/workload_api, enquanto a RPC UDS ao vivo do agente SPIRE exige um socket do agente em execução."
locale: "pt-br"
canonicalId: "stdlib/security/spiffe"
canonicalSha256: "2fef9aca4d0c452c"
slug: "/pt-br/docs/stdlib/security/spiffe"
---

# `core.security.spiffe` — identidade de carga de trabalho {#core-security-spiffe-workload-identity}

**Anel 5 (`id`, `svid`) / Anel 5.5 (`workload_api`) — URIs SPIFFE, SVIDs X.509/JWT e cliente da API de Carga de Trabalho SPIRE em Verum puro**

:::note{title="Implementação de transporte e cobertura de testes"}

`core.security.spiffe.workload_api` implementa a API de Carga de Trabalho SPIFFE
diretamente em Verum puro como gRPC sobre HTTP/2 em um socket de domínio Unix
(`core.net.unix`, `core.net.http2`, `core.protobuf.wire` e
`core.security.x509`).

A análise sintática e validação de SPIFFE ID, os tipos SVID/bundle e as
constantes de socket e taxonomia de erros da API de Carga de Trabalho são exercitados em
`core-tests/security/spiffe/{id, svid, workload_api}` (passando sob o
interpretador). Chamadas de ponta a ponta da API de Carga de Trabalho exigem um
socket do agente SPIRE em execução e execução do runtime assíncrono, exigindo
validação de integração separada.

:::


## Início rápido {#quick-start}

Analise e valide uma URI de carga de trabalho SPIFFE sem precisar de um agente SPIRE em execução:

```verum
mount core.security.spiffe.id.{SpiffeId};

fn main() {
    let id = SpiffeId.parse(&"spiffe://prod.example.org/ns/payments/sa/checkout").unwrap();
    assert_eq(id.trust_domain().as_str(), "prod.example.org");
    assert_eq(id.path(), "/ns/payments/sa/checkout");
    assert(SpiffeId.parse(&"https://prod.example.org/wrong").is_err());
    print(f"spiffe ok: {id.to_uri()}\n");
}
```

## O que é SPIFFE e por que isso importa? {#what-is-spiffe-and-why-does-it-matter}

O **Secure Production Identity Framework For Everyone** (SPIFFE)
é a resposta padrão da indústria a uma pergunta enganosamente simples:
"qual é a identidade desta carga de trabalho?"

Em implantações nativas de nuvem, o modelo antigo — firewalls de endereço IP,
contas de serviço de longa duração, TLS mútuo com certificados — entra em
colapso em escala:

- Pods são efêmeros; seus IPs mudam constantemente.
- Contas de serviço do Kubernetes só podem receber escopo local ao cluster.
- A rotação manual de certificados é propensa a erros; interrupções por expiração de certificados são
  famosas (Microsoft Azure, Slack, GitHub, …).
- Frotas multi-cluster e multi-nuvem precisam de um espaço de nomes de identidade unificado.

O SPIFFE resolve isso com:

1. **SPIFFE ID** — uma URI que nomeia uma carga de trabalho uniformemente por toda a
   infraestrutura: `spiffe://<trust-domain>/<path>`.
2. **SVID** — a credencial criptográfica que atesta o ID. Duas
   variantes: X.509-SVID (certificados) e JWT-SVID (tokens portadores).
3. **Workload API** — um agente local em socket de domínio Unix
   (tipicamente [SPIRE](https://spiffe.io/docs/latest/spire-about/))
   que distribui SVIDs de curta duração e os rotaciona automaticamente.
4. **Pacotes de confiança (Trust bundles)** — as chaves públicas usadas para verificar SVIDs de
   cargas de trabalho pares.

### A promessa em três partes {#the-three-part-promise}

1. **Credenciais de curta duração** — SVIDs normalmente válidos por 1 hora,
   rotacionados na marca de 30 minutos. Chaves perdidas tornam-se inúteis rapidamente.
2. **Autoridade ambiente zero** — um processo que deseja uma identidade
   deve conectar-se ao socket local da workload-API, provando sua
   identidade atestada pelo kernel (UID, caminho do executável, metadados do pod
   K8s). O agente então emite um SVID.
3. **Multiplataforma** — identidades federam entre clusters K8s,
   VMs, bare-metal e serverless. Um único protocolo; `spiffe://prod/service`
   tem significado estável independentemente de a carga de trabalho rodar no
   AWS EKS, GKE, uma VM ou um rack bare-metal.

## Integração do Verum {#verum-s-integration}

Três arquivos em `core/security/spiffe/`:

| Arquivo | Papel |
|---|---|
| `id.vr` | Tipo `SpiffeId` — analisa, valida e renderiza URIs `spiffe://...` |
| `svid.vr` | `X509Svid`, `JwtSvid`, pacotes de confiança — credenciais tipadas + estado do verificador |
| `workload_api.vr` | Cliente da Workload API do SPIRE — obtém SVIDs, transmite atualizações de rotação |

Além de um middleware Weft de nível mais alto
([`core.net.weft.spiffe`](/pt-br/docs/stdlib/net/weft/spiffe) — não está nesta
subárvore) que encapsula esses tipos em `SpiffeAuthLayer<P>` e fornece
validadores criptográficos em Verum puro do Anel 5 tanto para JWT-SVIDs
(`validate_jwt_svid` / `validate_jwt_svid_at`) quanto para X.509-SVIDs
(`validate_x509_svid` / `validate_x509_svid_at`).

---

## `SpiffeId` — a identidade {#spiffeid-the-identity}

### Formato {#shape}

```verum
mount core.security.spiffe.id.{SpiffeId, SpiffeIdError};

public type SpiffeId is {
    trust_domain: Text,        // semelhante a DNS, ex.: "prod.example.com"
    path: Text,                 // componente de caminho, ex.: "/ns/team/sa/billing"
};
```

Uma URI de SPIFFE ID tem a seguinte aparência:

```
spiffe://prod.example.com/ns/billing/sa/api-gateway
       \__________________/\____________________/
         domínio de confiança       caminho
```

### API {#api}

```verum
implement SpiffeId {
    // Construção
    public fn new(trust_domain: Text, path: Text) -> Result<SpiffeId, SpiffeIdError>;
    public fn from_trust_domain(trust_domain: Text) -> Result<SpiffeId, SpiffeIdError>;
    public fn parse(input: &Text) -> Result<SpiffeId, SpiffeIdError>;

    // Acessores
    public fn trust_domain(&self) -> &Text;
    public fn path(&self) -> &Text;
    public fn is_trust_domain_id(&self) -> Bool;   // true sse não houver componente de caminho

    // Renderização
    public fn to_uri(&self) -> Text;               // "spiffe://td/path"

    // Consultas
    public fn is_member_of(&self, trust_domain: &Text) -> Bool;
}
```

### Regras de validação (da especificação SPIFFE) {#validation-rules-from-the-spiffe-spec}

Domínio de confiança:

- 1–255 bytes.
- Apenas minúsculas `a-z`, `0-9`, `-`, `.`, `_` (letras maiúsculas são rejeitadas com `InvalidCharacters`; apenas o prefixo de esquema `spiffe://` é comparado sem distinção entre maiúsculas e minúsculas).

Caminho:

- Começa com `/` (ou é vazio para IDs apenas de domínio de confiança).
- Caracteres permitidos por `validate_path`: `a-z`, `A-Z`, `0-9`, `-`, `.`, `_`, `~`, `/`, `:`, `@`, `%` (sub-delims da RFC 3986 não são aceitos).
- Comprimento total da URI ≤ 2048 bytes.

Entradas inválidas retornam um erro tipado (`SpiffeId.parse` relata um esquema incorreto como `MissingScheme`; `InvalidScheme` é reservado no enum):

```verum
public type SpiffeIdError is
    | Empty
    | MissingScheme
    | InvalidScheme(Text)
    | EmptyTrustDomain
    | InvalidTrustDomain { reason: Text }
    | PathTooLong { len: Int }
    | InvalidCharacters { at: Int, character: Byte };
```

### Exemplo rápido {#quick-example}

```verum
mount core.security.spiffe.id.{SpiffeId};

let id = SpiffeId.parse(&"spiffe://prod.example.com/ns/billing/sa/api")?;
assert_eq(id.trust_domain(), &"prod.example.com");
assert_eq(id.path(), &"/ns/billing/sa/api");
assert(id.is_member_of(&"prod.example.com"));
```

---

## SVIDs — credenciais {#svids-credentials}

Duas variantes, cada uma com um tipo de *pacote de confiança* (trust bundle) correspondente.

### `X509Svid` — baseado em certificado {#x509svid-certificate-based}

```verum
// svid.vr reutiliza os tipos de certificado e chave da pilha X.509 em vez de
// definir suas próprias variantes de blob DER — um único parser, uma única auditoria.
mount core.security.x509.credential.{Certificate, PrivateKey};

public type X509Svid is {
    /// SPIFFE ID vinculado na URI SAN do certificado folha.
    id: SpiffeId,
    /// Certificado folha primeiro, seguido pela cadeia intermediária.
    cert_chain: List<Certificate>,
    /// Chave privada para o certificado folha (tipicamente ECDSA-P256 ou Ed25519).
    /// SENSÍVEL — limpe antes de liberar.
    private_key: PrivateKey,
    /// NotAfter do certificado folha.
    expires_at: Instant,
};

implement X509Svid {
    public fn new(id: SpiffeId, cert_chain: List<Certificate>,
                  private_key: PrivateKey, expires_at: Instant) -> X509Svid;
    public fn id(&self) -> &SpiffeId;
    public fn cert_chain(&self) -> &List<Certificate>;
    public fn private_key(&self) -> &PrivateKey;
    public fn expires_at(&self) -> Instant;
    public fn is_expired(&self, now: Instant) -> Bool;
}

public type X509Bundle is {
    trust_domain: Text,
    /// Certificados de CA autorizados a assinar SVIDs de pares para este domínio de confiança.
    cas: List<Certificate>,
};

implement X509Bundle {
    public fn new(trust_domain: Text, cas: List<Certificate>) -> X509Bundle;
    public fn trust_domain(&self) -> &Text;
    public fn cas(&self) -> &List<Certificate>;
}

public type X509BundleSet is {
    /// Uma entrada por domínio de confiança — implantações federadas mantêm várias;
    /// implantações de domínio único mantêm exatamente uma.
    bundles: List<X509Bundle>,
};
```

Caso de uso — **TLS mútuo com identidade SPIFFE no SAN do certificado**.
O certificado do cliente do handshake TLS é um `X509Svid`; o servidor
o verifica em relação ao seu `X509BundleSet`. Identidade do par = URI SPIFFE
SAN no certificado verificado.

#### Auxiliares de certificado X.509 para verificação SPIFFE (`core.security.x509`) {#x-509-certificate-helpers-for-spiffe-verification-core-security-x509}

`X509Certificate` em `core.security.x509.certificate` (reexportado de `core.security.x509`) expõe dois acessores de alto nível usados durante a validação de X.509-SVID SPIFFE junto com `is_ca()` e a verificação de caminho da RFC 5280 §6.1:

| Método | Assinatura | Semântica |
| --- | --- | --- |
| `allows_client_auth` | `public fn allows_client_auth(&self) -> Bool` | Retorna `true` quando a extensão `extendedKeyUsage` está ausente (permissivo) ou inclui `ExtKeyUsagePurpose.ClientAuth` / `ExtKeyUsagePurpose.AnyPurpose`. |
| `uri_sans` | `public fn uri_sans(&self) -> List<Text>` | Retorna todos os Subject Alternative Names `uniformResourceIdentifier` (`GeneralName.Uri`) (RFC 5280 §4.2.1.6). Certificados folha de X.509-SVID SPIFFE devem carregar exatamente um URI SAN codificando um `SpiffeId` válido. |

```verum
mount core.security.x509.{parse_certificate};
mount core.security.spiffe.id.{SpiffeId};

fn inspect_svid_leaf(leaf_der: &[Byte]) -> Result<SpiffeId, Text> {
    let cert = match parse_certificate(leaf_der) {
        Result.Ok(c)  => c,
        Result.Err(e) => return Result.Err(f"bad certificate DER: {e}"),
    };
    if cert.is_ca() || !cert.allows_client_auth() {
        return Result.Err("leaf certificate is not eligible for SPIFFE clientAuth");
    }
    let uris = cert.uri_sans();
    if uris.len() != 1 {
        return Result.Err("X.509-SVID leaf must contain exactly one URI SAN");
    }
    match SpiffeId.parse(&uris[0]) {
        Result.Ok(id) => Result.Ok(id),
        Result.Err(e) => Result.Err(f"invalid SPIFFE URI SAN: {e}"),
    }
}
```

Para verificação completa de pacote de confiança — combinando `allows_client_auth()`, `uri_sans()`, vinculação de domínio de confiança e `build_paths` / `validate_path` da RFC 5280 §6.1 — consulte [`core.net.weft.spiffe`](/pt-br/docs/stdlib/net/weft/spiffe).

### `JwtSvid` — baseado em token {#jwtsvid-token-based}

```verum
public type JwtSvid is {
    /// SPIFFE ID do sujeito (cópia da reivindicação "sub" do JWT).
    id: SpiffeId,
    /// Lista de audiências — reivindicação "aud" do JWT.
    audiences: List<Text>,
    /// JWT serializado de forma compacta ("header.payload.signature").
    token: Text,
    /// Reivindicação "exp" analisada.
    expires_at: Instant,
    /// Reivindicação "iat" analisada, se presente.
    issued_at: Maybe<Instant>,
    /// Reivindicações restantes como passagem JSON opaca.
    extra_claims: Text,
};

implement JwtSvid {
    public fn new(
        id: SpiffeId,
        audiences: List<Text>,
        token: Text,
        expires_at: Instant,
        issued_at: Maybe<Instant>,
        extra_claims: Text,
    ) -> JwtSvid;
    public fn id(&self) -> &SpiffeId;
    public fn token(&self) -> &Text;
    public fn audiences(&self) -> &List<Text>;
    public fn expires_at(&self) -> Instant;
    public fn issued_at(&self) -> &Maybe<Instant>;
    public fn is_expired(&self, now: Instant) -> Bool;
}

public type JwtBundle is {
    trust_domain: Text,
    /// JSON no formato JWKS das chaves de assinatura confiáveis (RFC 7517).
    jwks: Text,
};

implement JwtBundle {
    public fn new(trust_domain: Text, jwks: Text) -> JwtBundle;
    public fn trust_domain(&self) -> &Text;
    public fn jwks(&self) -> &Text;
}
```

Caso de uso — **HTTP `Authorization: Bearer ...` para autenticação
serviço a serviço** onde mTLS é inconveniente (um proxy remove certificados de cliente, um
cliente de navegador, etc.). O JWT carrega o SPIFFE ID em sua reivindicação `sub`.

### Conjuntos de pacotes e respostas {#bundle-sets}

`X509BundleSet` e `JwtBundleSet` mantêm um pacote por domínio de confiança
(`empty()`, `insert(bundle)`, `get(trust_domain)`, `all()`) — as cargas de
trabalho tipicamente precisam verificar pares do seu próprio domínio de
confiança E de quaisquer domínios federados com os quais interoperam. A Workload API encapsula lotes
em `X509SvidResponse` (`public svids`, `public bundles`, `new(...)`),
`JwtSvidResponse` (`public svids`, `new(...)`) e `JwtBundlesResponse`
(`public bundles`, `new(...)`).

---

## Cliente da Workload API — `core.security.spiffe.workload_api` {#workload-api-client-core-security-spiffe-workloadapi}

A Workload API do SPIRE executa como um agente local, escutando em um socket de domínio
Unix (padrão `unix:///tmp/spire-agent/public/api.sock` ou
`unix:///run/spire/sockets/agent.sock`). Processos se conectam e recebem
SVIDs + pacotes, rotacionados automaticamente.

### Descoberta de socket {#socket-discovery}

```verum
mount core.security.spiffe.workload_api.{
    endpoint_socket, WorkloadApiClient, WorkloadApiError,
    X509SvidStream, JwtBundlesStream,
};

public fn endpoint_socket() -> Result<Text, WorkloadApiError>;
```

Resolve o caminho do socket:

1. Variável de ambiente `SPIFFE_ENDPOINT_SOCKET` (remove um prefixo inicial `"unix://"`; retorna `NoEndpointConfigured` se definida como `""` ou `"unix://"`).
2. Caso contrário, recorre a `DEFAULT_SOCKET` (`"/tmp/spire-agent/public/api.sock"`).

### Cliente {#client}

```verum
mount core.async.cancellation.{CancellationToken};

public type WorkloadApiClient is {
    socket_path: Text,
    // além de estado interno opaco da sessão HTTP/2 sobre UDS
};

implement WorkloadApiClient {
    /// Conecta usando a variável de ambiente ou o caminho padrão do socket.
    public async fn connect() -> Result<WorkloadApiClient, WorkloadApiError>;

    /// Conecta a um caminho UDS explícito (testes / implantações não padrão).
    public async fn connect_to(socket_path: &Text)
        -> Result<WorkloadApiClient, WorkloadApiError>;

    public fn socket_path(&self) -> &Text;

    /// Busca única de X.509-SVID. Para aplicações cientes de rotação, use
    /// `x509_svid_stream`, que produz atualizações a cada rotação.
    public async fn fetch_x509_svid(&self)
        -> Result<X509SvidResponse, WorkloadApiError>;

    /// Atualizações contínuas de X.509-SVID. Produz a cada rotação e
    /// alteração no pacote de confiança. Respeita `token` para cancelamento.
    public fn x509_svid_stream(&self, token: &CancellationToken) -> X509SvidStream;

    /// Obtém um JWT-SVID assinado para as audiências fornecidas. `subject`
    /// é opcional — quando omitido, o agente escolhe a identidade
    /// padrão para esta carga de trabalho.
    public async fn fetch_jwt_svid(
        &self,
        audiences: &[Text],
        subject: Maybe<&SpiffeId>,
    ) -> Result<JwtSvidResponse, WorkloadApiError>;

    /// Transmite atualizações do pacote de confiança JWT.
    public fn jwt_bundles_stream(&self, token: &CancellationToken) -> JwtBundlesStream;

    /// Valida um JWT-SVID em relação à audiência fornecida usando o
    /// próprio pacote do agente — conveniente quando você não quer gerenciar
    /// os pacotes por conta própria.
    public async fn validate_jwt_svid(
        &self,
        audience: &Text,
        token: &Text,
    ) -> Result<JwtSvid, WorkloadApiError>;

    public async fn close(&self) -> Result<(), WorkloadApiError>;
}
```

`X509SvidStream` e `JwtBundlesStream` implementam
[`Stream`](/pt-br/docs/stdlib/async#stream) e
[`AsyncIterator`](/pt-br/docs/stdlib/async#stream) — use
`.poll_next(cx)` ou `for await item in stream { ... }`.

### Erros {#errors}

```verum
public type WorkloadApiError is
    | NoEndpointConfigured              // SPIFFE_ENDPOINT_SOCKET definido como "" / "unix://" ou connect_to("")
    | ConnectFailed(UnixError)          // falha ao conectar ao socket
    | HandshakeFailed(Text)             // erro de handshake gRPC / TLS
    | RpcError { public code: Int, public message: Text }
    | ResponseMalformed(Text)
    | SvidParseError(SpiffeIdError)     // SPIFFE ID inválido em um SVID retornado
    | NoIdentityAvailable               // o agente não possui SVID para esta carga de trabalho
    | Cancelled                          // token de cancelamento disparado
    | Closed;                            // cliente já fechado
```

### Exemplo rápido — buscar um SVID uma vez {#quick-example-fetch-an-svid-once}

```verum
mount core.security.spiffe.workload_api.{WorkloadApiClient, WorkloadApiError};

async fn get_my_identity() -> Result<(), WorkloadApiError> {
    // connect() resolve automaticamente a variável de ambiente SPIFFE_ENDPOINT_SOCKET
    // ou recorre ao caminho padrão.
    let client = WorkloadApiClient.connect().await?;
    let resp = client.fetch_x509_svid().await?;

    let me = &resp.svids[0];
    print(f"I am: {me.id().to_uri()}");
    print(f"My cert expires at: {me.expires_at()}");
    Result.Ok(())
}
```

### Exemplo rápido — rotacionar automaticamente {#quick-example-rotate-automatically}

```verum
mount core.async.task;
mount core.async.cancellation.{CancellationToken};
mount core.security.spiffe.workload_api.{WorkloadApiClient, WorkloadApiError};

async fn run_with_rotation(mut app_tls_config: TlsConfig) -> Result<(), WorkloadApiError> {
    let token = CancellationToken.new();
    let client = WorkloadApiClient.connect().await?;

    // O stream produz novos SVIDs cada vez que o SPIRE os rotaciona.
    let mut stream = client.x509_svid_stream(&token);

    // Tarefa em segundo plano que recarrega a configuração TLS sempre que um novo SVID
    // chega. Cancele `token` para encerrar o stream de forma limpa.
    task.spawn(async {
        for await update in stream {
            match update {
                Result.Ok(resp) => reload_tls(&mut app_tls_config, &resp.svids[0]),
                Result.Err(e)   => log_error(&f"SVID stream error: {e}"),
            }
        }
    });

    Result.Ok(())
}
```

Combine esse stream de rotação com uma implementação de `TrustBundleProvider`
para o `SpiffeAuthLayer` de [`core.net.weft.spiffe`](/pt-br/docs/stdlib/net/weft/spiffe),
de modo que as requisições recebidas sejam verificadas contra pacotes de confiança
JWT e X.509 continuamente atualizados.

---

## Padrões de implantação {#deployment-patterns}

### mTLS com SPIFFE (serviço a serviço) {#mtls-with-spiffe-service-to-service}

```
     ┌───────────┐   ┌────────────┐   ┌───────────┐
     │ Serviço A │   │   Agente   │   │ Serviço B │
     │           │   │   SPIRE    │   │           │
     └─────┬─────┘   └─────┬──────┘   └─────┬─────┘
           │ attach()       │                │ attach()
           ▼                ▼                ▼
       X509Svid       (rotaciona             X509Svid
       (pacote)        a cada 30min)         (pacote)
                                          
       A fala TLS com B:
         handshake:  A apresenta seu X509Svid (certificado de cliente)
                     B verifica com seu pacote
                     A verifica o certificado de B com seu pacote
         autorizar:  A verifica o SPIFFE ID no SAN do cert de B
                     contra sua lista de permissão; B faz o mesmo
```

### Portador de token JWT-SVID {#jwt-svid-bearer-token}

```
     ┌───────────┐      ┌────────────┐    ┌──────────┐
     │ Serviço A │      │   SPIRE    │    │  API GW  │
     └─────┬─────┘      └─────┬──────┘    └────┬─────┘
           │ fetch_jwt_svid    │                 │
           │  (audience=gw)    ▼                 │
           │◀──── jwt ────┐                      │
           │              ▼                      │
           │       jwt:{sub:"spiffe://prod/A",   │
           │            aud:["gw"],              │
           │            exp:Instant+1h}          │
           │                                     │
           │ GET /api  Authorization: Bearer <jwt>
           │─────────────────────────────────────▶
           │                                     │ verifica assinatura com pacote
           │                                     │ verifica sub contra ACL
           │                                     │ verifica se aud contém "gw"
           │                                     │ prossegue
```

---

## Considerações de segurança {#security-considerations}

### Disciplina de domínio de confiança {#trust-domain-discipline}

Cargas de trabalho dentro de um domínio de confiança confiam implicitamente nos SVIDs
emitidos pelo SPIRE umas das outras. Federar entre domínios de confiança exige
trocar *pacotes de confiança* — um administrador de domínio de confiança publica seu
pacote; os pares o importam para confiar em seus SVIDs.

Não misture domínios de confiança casualmente. Criar `spiffe://staging/`
e `spiffe://prod/` com um pacote compartilhado equivale a conceder
identidade de produção a cargas de trabalho de homologação.

### Rotação de SVID {#svid-rotation}

Uma carga de trabalho que não acompanha a rotação do pacote sofrerá interrupção quando
seu SVID expirar. Sempre se inscreva no stream — não apenas chame
`fetch_*` uma vez e armazene em cache para sempre.

### Proteção de chave privada {#private-key-protection}

`X509Svid.private_key` é sensível. Nunca:

- Registre-a em logs.
- Transmita-a para fora da carga de trabalho.
- Grave-a em disco sem criptografia.

A entrega do SPIRE pelo socket local de domínio Unix foi projetada para
manter a chave na memória do processo; ela nunca toca o disco.

Limpe os bytes da chave secreta antes de liberá-los usando
[`core.subtle.zeroize.secure_zero`](/pt-br/docs/stdlib/subtle#zeroise-clearing-secrets-from-memory).

### Desvio de relógio {#clock-skew}

A expiração de um SVID é em tempo absoluto. Uma carga de trabalho com um relógio
severamente dessincronizado ou continuará usando um certificado expirado (o atacante vence) ou
rejeitará SVIDs válidos (negação de serviço em si mesma). Execute NTP. Recuse-se
a iniciar com um relógio defasado em mais de 5 min.

### O que este módulo não faz {#what-this-module-doesn-t-do}

- Ele não executa o SPIRE. Você precisa de uma implantação do SPIRE — servidor
  (emitindo SVIDs), agente (o socket local com o qual este módulo se comunica)
  e atestadores (o mecanismo pelo qual o agente verifica qual
  processo está se conectando).
- Ele não gerencia a distribuição de pacotes de confiança. Os pacotes vêm do
  agente SPIRE (a mesma workload-API), com a federação de pacotes
  tratada no nível do servidor.
- `core.security.spiffe` fornece os tipos de identidade, SVID, pacote de
  confiança e cliente da Workload API; a verificação criptográfica de SVIDs
  para cargas de trabalho HTTP e mTLS reside em
  [`core.net.weft.spiffe`](/pt-br/docs/stdlib/net/weft/spiffe)
  (`validate_jwt_svid` / `validate_jwt_svid_at` e `validate_x509_svid` /
  `validate_x509_svid_at`), construída sobre `core.security.jwt` e
  `core.security.x509`.

---

## Organização dos arquivos {#file-layout}

| Arquivo | Papel |
|---|---|
| `core/security/spiffe/id.vr` | Tipo `SpiffeId` — análise + validação |
| `core/security/spiffe/svid.vr` | `X509Svid`, `JwtSvid`, pacotes, respostas |
| `core/security/spiffe/workload_api.vr` | Cliente da Workload API do SPIRE |
| `core/security/spiffe/mod.vr` | Reexportações públicas |

## Módulos relacionados {#related-modules}

- [`core.net.weft.spiffe`](/pt-br/docs/stdlib/net/weft/spiffe) — middleware HTTP
  Weft (`SpiffeAuthLayer`) e validadores criptográficos em Verum puro do Anel 5
  para JWT-SVID (`validate_jwt_svid` / `validate_jwt_svid_at`) e X.509-SVID
  (`validate_x509_svid` / `validate_x509_svid_at`).
- [`core.net.tls`](/pt-br/docs/stdlib/net/tls/) — consome `X509Svid` como
  certificado de identidade + `X509BundleSet` como raízes de confiança.
- [`core.security.secrets`](/pt-br/docs/stdlib/security/secrets) — se você
  precisar de um segredo além de uma identidade (ex.: uma senha de banco de dados),
  obtenha-o de um cofre de segredos.

## Referências {#references}

- [Especificação SPIFFE](https://github.com/spiffe/spiffe/blob/main/standards/SPIFFE.md)
- [Especificação SPIFFE-ID](https://github.com/spiffe/spiffe/blob/main/standards/SPIFFE-ID.md)
- [Especificação X509-SVID](https://github.com/spiffe/spiffe/blob/main/standards/X509-SVID.md)
- [Especificação JWT-SVID](https://github.com/spiffe/spiffe/blob/main/standards/JWT-SVID.md)
- [Projeto SPIRE](https://spiffe.io/docs/latest/spire-about/)
