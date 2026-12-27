---
sidebar_position: 3
title: Pacotes cog
description: "Documentação do Verum: Pacotes cog."
locale: "pt-br"
canonicalId: "tooling/cog-packages"
canonicalSha256: "c1f8985cd603dcea"
slug: "/pt-br/docs/tooling/cog-packages"
---

# Pacotes cog {#cog-packages}

Um **cog** é a unidade de distribuição de pacotes do Verum. A CLI de pacotes publica
arquivos de código-fonte e metadados em um registro HTTP configurado. Arquivos `.vbca`
compilados possuem um [fluxo de pré-compilação](/pt-br/docs/reference/cli-commands#verum-cog-precompile) separado.

O registro de referência implementa autenticação por portador (bearer), admissão de arquivos
e registros imutáveis de lançamento. Os operadores podem usar o armazenamento padrão em sistema de arquivos ou selecionar PostgreSQL.
Para verificar seu cog localmente, execute `verum package publish --dry-run`.

Um interpretador no macOS compilado com um arquivo mais antigo da biblioteca padrão pode vincular sua
porta TCP e aceitar conexões sem retornar uma resposta HTTP. Antes de
enviar um pacote para uma instância auto-hospedada, envie um
`GET /api/v1/cogs/publish` não autenticado. Uma rota de publicação funcional retorna
`405 Method Not Allowed` com `Allow: POST`. Isso verifica a rota HTTP.
Para uma verificação de persistência, publique em um registro de teste, reinicie-o com o mesmo
armazenamento e recupere o lançamento por nome e versão.

Para PostgreSQL, aplique ambas as migrações de esquema do registro em ordem, conceda ao seu papel de
runtime `SELECT` e `INSERT` em `public.verum_publications` e defina
`VERUM_REGISTRY_STORAGE=postgres`. A migração de projeção recusa uma tabela legada
povoada; ela não inventa metadados de lançamento ausentes.

O adaptador armazena o registro completo e sua projeção de nome, versão e índice
em uma única inserção. Uma nova tentativa idêntica deve corresponder aos bytes e à projeção originais;
conteúdo diferente nas mesmas coordenadas retorna um conflito. Verificações em nível de
PostgreSQL exercitam escritas concorrentes, rollback e recuperação após uma reinicialização não limpa.
O adaptador Verum reconstruído e o fluxo completo de publicação até a instalação via HTTP
ainda exigem validação de ponta a ponta. Consulte os
[comandos de configuração e teste do registro](https://github.com/verum-lang/registry/blob/main/README.md).

## Início rápido {#quick-start}

Analise e inspecione versões semânticas de pacotes usando `core.base.semver.SemVer`
correspondentes às strings de versão declaradas em `Verum.toml`:

```verum
mount core.base.semver.{SemVer};

fn main() {
    let v = SemVer.parse(&"1.4.2").unwrap();
    assert_eq(v.major, 1);
    assert_eq(v.minor, 4);
    assert_eq(v.patch, 2);
    print(f"cog-packages ok: {v}");
}
```

## Configurar um registro {#configure-a-registry}

Defina a URL base do registro explicitamente no `Verum.toml` do projeto:

```toml
[registry]
index = "https://registry.example.com"
```

Substitua a URL de exemplo pelo endereço do seu registro. Apesar do nome do campo,
esta é a URL base: operações de pacote acrescentam `/api/v1` e seu endpoint.
Não inclua `/api/v1` em `index`.

`verum package publish`, `search` e `install` usam essa configuração. Um manifesto
de projeto inválido causa um erro em vez de selecionar silenciosamente outro registro.
Sem uma configuração explícita, operações baseadas em manifesto e sem projeto usam a
mesma base padrão, `https://vcogs.io`. Configure uma URL ao usar um registro
auto-hospedado. Selecionar um endereço padrão não estabelece disponibilidade do serviço.

O [registro local de cogs](/pt-br/docs/tooling/cog-registry) é um catálogo separado de
manifestos de verificação, com seus próprios comandos `verum cog-registry`.

## Publicação {#publishing}

Execute estes comandos a partir do projeto cog:

```bash
verum package publish --dry-run
verum package publish
```

Uma execução de simulação (`--dry-run`) valida o manifesto e as dependências de publicação, cria o
arquivo de código-fonte, calcula seu resumo SHA-256 e verifica os metadados de
publicação e limites de tamanho. Ela não faz upload nem exige um token de autenticação.
Ela remove o arquivo temporário após a validação.

A criação do arquivo verifica a conclusão do fluxo tar, do fluxo gzip e da
descarga final de saída. Um erro em qualquer um desses estágios falha o comando antes
do upload, inclusive durante uma execução de simulação.

Um upload real lê `VERUM_REGISTRY_TOKEN` ou o arquivo de credenciais
(`<config_dir>/verum/credentials`, procurando uma linha `token = "..."`) e
envia uma requisição autenticada por bearer. Forneça o token pelo seu shell ou
configuração de segredos de CI. A CLI não possui subcomando `login`.

Publicar a partir de uma árvore de trabalho Git com alterações não confirmadas é recusado, a menos que
`--allow-dirty` seja fornecido. Uma execução de simulação permite uma árvore suja. Compilação, testes,
linting e compatibilidade com um lançamento anterior são verificações separadas; o
comando publish não os executa.

O cliente aceita sucesso apenas quando o registro retorna um recibo JSON cujo
nome, versão e checksum de arquivo correspondem à requisição. Redirecionamentos de publicação são
recusados. Um recibo correspondente reconhece esses bytes e coordenadas; ele não
certifica correção do código-fonte nem comprova armazenamento durável.

### Admissão e lançamentos imutáveis {#admission-and-immutable-releases}

A implementação de publicação de referência verifica o resumo do arquivo, fluxos gzip
e tar completos, limites de recursos, caminhos relativos seguros e concordância entre o
`Verum.toml` raiz e os metadados de código-fonte enviados antes de gravar um lançamento.
Os caminhos do arquivo devem permanecer distintos após conversão de maiúsculas/minúsculas ASCII. Por exemplo,
`Verum.toml` e `verum.toml` não podem aparecer ambos em um único arquivo. Um arquivo regular
e um diretório não podem ocupar o mesmo caminho, inclusive quando uma entrada filha
implica seu diretório pai. O registro também recusa links, fluxos incompletos
e metadados incompatíveis.

Um registro imutável armazena o arquivo exato, metadados completos, publicador e autoridade
autenticados e um carimbo de tempo do servidor. Um recibo de sucesso segue a sincronização
de arquivo e diretório. Uma nova tentativa idêntica pelo mesmo publicador e
autoridade retém o registro e o carimbo de tempo originais, inclusive após rotação de credenciais
ou uma reinicialização. Uma segunda publicação válida com metadados, bytes de arquivo,
publicador ou autoridade diferentes no mesmo nome e versão produz um conflito.
Registros armazenados ilegíveis ou corrompidos produzem um erro; nunca são tratados como
lançamentos ausentes.

### Arquivo de código-fonte {#source-archive}

O comando de pacote cria um arquivo tar compactado com gzip contendo:

```text
Verum.toml
src/               # arquivos do diretório de código-fonte, quando presente
README.md          # primeira variante de README disponível, quando presente
LICENSE            # primeira variante de LICENSE disponível, quando presente
```

A entrada de manifesto é sempre `Verum.toml`, inclusive para projetos que usam o
nome de arquivo legado em minúsculas. Links simbólicos e arquivos não regulares em `src/` ou nas
entradas raiz arquivadas são recusados. Bytecode compilado, documentação de API
gerada e certificados de prova não são gerados por este comando.

Os metadados de publicação carregam identidade, campos descritivos, dependências,
funcionalidades e o checksum SHA-256 dos bytes exatos do arquivo. Os limites padrão
do cliente são 256 KiB de metadados serializados e 64 MiB de dados de arquivo.

A publicação de código-fonte não aceita alegações de assinatura, prova, perfil, IPFS ou
artefatos derivados. O comando de pacote ainda descobre chaves de assinatura existentes automaticamente;
se uma chave produzir uma assinatura, a publicação e sua simulação falham com um
erro de alegações não suportadas. A publicação assinada requer integração adicional.

## Dependências {#dependencies}

As entradas em `[dependencies]` podem usar um requisito de versão ou uma declaração detalhada:

```toml
[dependencies]
codec = "^1.4"
transport = { version = "2.0", features = ["tls"], optional = true, default-features = false }
```

Os metadados de publicação projetam a tabela `[dependencies]` normal; tabelas de dependências
de desenvolvimento e de build permanecem no manifesto arquivado. Sua validação de publicação
e tratamento pelo consumidor ainda não estão integrados. A publicação preserva
`features`, `optional` e `default-features`, incluindo
listas vazias explícitas e valores `false`. `default_features` também é aceito no
manifesto. Uma dependência publicada detalhada deve conter um requisito de versão
explícito válido; um `"*"` explícito é permitido, mas uma versão ausente é um
erro.

Verifique um [requisito de publicação](/pt-br/docs/reference/verum-toml#version-requirements)
com [`parse_cargo`](/pt-br/docs/stdlib/base#version-requirements). A gramática estendida
de `parse` aceita expressões adicionais. A análise sintática sozinha não resolve nem instala
uma dependência.

Fontes locais e Git podem ser declaradas para desenvolvimento:

```toml
[dependencies]
utils = { path = "../utils" }
parser = { git = "https://example.com/team/parser.git", rev = "release-branch" }
```

O formato de publicação de código-fonte não pode representar `path`, `git`, `branch`, `tag`
ou `rev`. A publicação recusa uma dependência que contenha qualquer um deles, mesmo quando ela
também fornece uma versão. Substitua fontes de desenvolvimento por dependências de registro
explicitamente antes de publicar; não há reescrita automática de caminho para versão.

Campos detalhados de dependência desconhecidos são erros durante o carregamento do manifesto. Campos
como `ipfs`, `registry`, `package` e `workspace` não são aceitos pelo
esquema de dependências da CLI.

Preservar declarações de funcionalidades nos metadados de publicação não estabelece
ativação completa de funcionalidades no consumidor. Dependências opcionais, funcionalidades
padrão e unificação transitiva de funcionalidades ainda precisam de integração de ponta a ponta.
Consulte a [referência do manifesto](/pt-br/docs/reference/verum-toml#dependencies-devdependencies-builddependencies)
para o esquema do projeto.

## Busca e instalação {#search-and-install}

```bash
verum package search codec --limit 10
verum package install codec --version 1.4.2
```

Use uma versão exata com `--version`. Embora o argumento seja analisado como um
requisito de versão, esse comando passa o texto fornecido para o endpoint de
versão; ele não seleciona um lançamento correspondente de um intervalo. Omitir a flag
usa o endpoint de versão mais recente do registro.

A instalação obtém os metadados e o arquivo do registro configurado,
verifica o checksum do arquivo e verifica uma assinatura caso os metadados incluam uma.
Em seguida, atualiza a dependência do projeto e o lockfile. O cache de arquivos fica sob
o diretório de cache do sistema operacional, em `verum/cogs`.

A instalação de um pacote solicitado não estabelece um fechamento transitivo de
dependências resolvido e verificado. Execute o build e os testes do projeto após alterar
suas dependências; um download bem-sucedido por si só não é aceitação do build.

## Modelo de confiança {#trust-model}

Uma comparação de checksum estabelece concordância com os metadados recuperados. Ela
não autentica o publicador de forma independente. A verificação de assinatura, quando
os metadados incluem uma assinatura, é separada da decisão de em quais chaves de publicador
confiar. Não há opção de pacote que exija um publicador confiável ou um
nível de verificação especificado.

Antes de baixar um arquivo, a instalação solicita um relatório de vulnerabilidades
ao registro configurado para o cog e a versão selecionados. Uma resposta HTTP sem sucesso,
falha de transporte, relatório malformado ou relatório que nomeie outro
cog ou versão interrompe a instalação. Essas falhas ocorrem antes de baixar ou
armazenar em cache um arquivo e antes de alterar o manifesto do projeto ou o lockfile.

Um relatório válido contendo avisos produz alertas e a instalação
continua. "No known vulnerabilities" é impresso apenas para uma resposta bem-sucedida
com um relatório válido, correspondente e vazio. Ele descreve o relatório do registro; ele
não estabelece que o pacote seja seguro.

Consulte [`check_vulnerabilities`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/client.rs)
para validação do relatório e
[`install_from_registry`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/cog.rs)
para a sequência de instalação.

## Gerenciamento de dependências {#dependency-management}

```bash
verum deps add codec --version 1.4.2
verum deps remove codec
verum deps update
verum deps list --tree
verum tree --duplicates --depth 3
```

`deps add` aceita `--version` (padronizando para `"*"` quando omitido) e `--dev`
ou `--build` para selecionar `[dev_dependencies]` ou `[build_dependencies]` em vez
de `[dependencies]`. `deps remove` remove apenas da tabela selecionada quando
`--dev` ou `--build` é fornecido, ou de todas as três tabelas quando nenhuma flag é
fornecida. `deps list` imprime `[dependencies]` e `[dev_dependencies]` (não
`[build_dependencies]`). `deps update` opera em `[dependencies]` e
opcionalmente aceita um nome de pacote. Esses comandos não expõem nenhuma
flag `--require-verification`.

`deps update` exige uma resposta bem-sucedida do índice de versões. Falhas de rede e HTTP,
respostas malformadas e a falta de versões correspondentes não revogadas (non-yanked) são
erros, não uma indicação de que as dependências estão atualizadas. Leituras do registro e
resolução terminam antes de o comando gravar o manifesto ou o lockfile; uma falha
nesse estágio deixa ambos os arquivos inalterados.

O cliente solicita `GET /api/v1/cogs/{name}/index`, preservando qualquer prefixo de
caminho base configurado e codificando o nome do cog como um segmento de caminho. Ele exige
HTTP `200`, identidade de pacote correspondente, versões exatas válidas e checksums SHA-256,
além de campos completos de funcionalidades e yank. Versões ou chaves JSON duplicadas, respostas
parciais e redirecionamentos são erros. A resposta completa é limitada a 1 MiB
e 1024 versões; exceder qualquer um dos limites falha em vez de retornar um conjunto
truncado de versões.

O servidor de referência ainda não fornece o endpoint de índice de versões necessário para
`deps update`. Publicar um lançamento imutável não estabelece por si só
que atualizações de dependência estejam disponíveis.

## Publicação em workspace {#workspace-publishing}

```bash
verum workspace list
verum workspace add path/to/member
verum workspace remove member-name
verum workspace exec -- verum package publish --dry-run
```

Execute esses comandos a partir da raiz do workspace. Eles selecionam `Verum.toml` primeiro,
com `verum.toml` legado como alternativa quando o arquivo canônico está ausente. Um
manifesto canônico inválido é um erro mesmo se um arquivo legado válido também existir.
`workspace add` valida o membro antes de adicionar seu caminho; `workspace remove`
aceita um caminho de membro ou nome de pacote. Ambos persistem alterações de associação no
manifesto de workspace selecionado.

`workspace exec` executa o comando fornecido sequencialmente no diretório de cada membro
declarado. Um manifesto de membro ausente ou inválido, um comando que não consegue iniciar ou
uma saída diferente de zero de um processo filho faz o comando geral falhar. Outros membros ainda são
tentados, portanto uma invocação com falha pode ter concluído trabalho em alguns membros.

Cada invocação de `package publish` aplica suas próprias verificações de manifesto e
dependências. Ele não reescreve dependências de membros nem fornece um lançamento atômico
multipacote.

## Referências de implementação {#implementation-references}

O despacho executável está em
[`PackageCommands` e `WorkspaceCommands`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/main.rs).
O [tratador de pacotes](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/cog.rs)
é responsável pela criação e instalação de arquivos;
a [projeção de dependências de publicação](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/publication_dependencies.rs),
a [codificação de requisições](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/publication.rs)
e a [verificação de recibos](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/publication_receipt.rs)
definem a fronteira de admissão do cliente.

## Veja também {#see-also}

- [Sistema de build](/pt-br/docs/tooling/build-system)
- [Referência do manifesto](/pt-br/docs/reference/verum-toml)
- [APIs da biblioteca cog](/pt-br/docs/stdlib/cog)
- [Bytecode VBC](/pt-br/docs/architecture/vbc-bytecode)
