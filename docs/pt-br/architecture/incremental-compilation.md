---
sidebar_position: 10
title: Compilação Incremental
description: "Caches de compilação, limites de invalidação, verificações paralelas da stdlib e perfilamento."
locale: "pt-br"
canonicalId: "architecture/incremental-compilation"
canonicalSha256: "8eb5fcf6603c4d82"
slug: "/pt-br/docs/architecture/incremental-compilation"
---

# Compilação Incremental {#incremental-compilation}

O Verum utiliza diversos caches em diferentes estágios de compilação. Um módulo analisado
sintaticamente, um script compilado e um objeto nativo possuem entradas e condições de
validade distintas. Um acerto em um cache não estabelece que o restante da compilação
possa ser ignorado.

## Início rápido {#quick-start}

Execute um módulo puro e determinístico cuja impressão digital de conteúdo permanece estável entre execuções incrementais repetidas de `verum check` / `verum build`:

```verum
/// Deterministic pure function whose module fingerprint stays stable across incremental builds.
fn fnv_step(hash: Int, byte_val: Int) -> Int {
    (hash * 31 + byte_val) % 1_000_000_007
}

fn main() {
    let mut h = 7;
    h = fnv_step(h, 118);
    h = fnv_step(h, 114);
    assert(h > 0);
    print(f"incremental-compilation fingerprint step = {h}");
}
```

## Limites de cache {#cache-boundaries}

| Cache | Trabalho reutilizado | Escopo |
|---|---|---|
| Módulos analisados | Análise sintática do código-fonte | Estado do carregador de módulos, com hashes de código-fonte e metadados de arquivo |
| Análise incremental | Impressões digitais de interface insensíveis a spans e hashes de itens | Análise do compilador e do LSP; edições apenas no corpo reutilizam verificações em cache de consumidores e atualizam spans de definição sem rechecar os tipos de consumidores inalterados |
| `CheckCache` persistente da CLI | Vereditos limpos de `verum check` no projeto inteiro e diagnósticos de aviso | `target/.verum-check-cache/v1.bin`, indexado pela impressão digital BLAKE3 do projeto (desativado via `VERUM_NO_CHECK_CACHE=1`) |
| Arquivo da biblioteca padrão e metadados `VRMETA2` | Corpos compilados da biblioteca e metadados de tipos fragmentados `CoreMetadataIndex` | Arquivo `.vbca` validado mais metadados `VRMETA2` fragmentados com cópia zero decodificados sob demanda por módulo da stdlib referenciado |
| Bytecode de scripts | Compilação completa de script | `verum run` e seu fechamento de dependências registrado |
| Objetos nativos | Rebaixamento LLVM e emissão de objetos | Compilações AOT repetidas elegíveis com as mesmas entradas |

Esses mecanismos não formam um cache uniforme por função de VBC, LLVM IR, arquivos-objeto
e certificados de prova. A infraestrutura de análise incremental não garante que todo
comando ignore toda função inalterada.

## Identidade de cache {#cache-identity}

Os caches de bytecode de scripts, `CheckCache` persistente e objetos nativos incluem o
resumo criptográfico de conteúdo do executável do compilador. Um compilador modificado não
pode reutilizar uma entrada meramente porque sua versão, tamanho de arquivo e carimbo de
data/hora coincidem. Um executável idêntico copiado para outro caminho retém a mesma
identidade de conteúdo. Executáveis devem permanecer imutáveis durante a execução.

### `CheckCache` persistente da CLI {#persistent-cli-checkcache}

`verum check` persiste vereditos limpos (`0` erros) de verificação de projeto em
`target/.verum-check-cache/v1.bin`. A chave BLAKE3 de cache cobre:

- a identidade de conteúdo do executável do compilador,
- a identidade resolvida da biblioteca padrão e sobrescritas de ambiente (`VERUM_STDLIB_ARCHIVE`, `VERUM_CORE_DIR`, `VERUM_STDLIB_PATH`, `VERUM_FULL_STDLIB`, `VERUM_NO_STDLIB_SCOPE`, `VERUM_VERIFY_MODE`),
- modo de compilação, modo de verificação, tripla/CPU/recursos do alvo, flags `cfg` e recursos da linguagem,
- os bytes do manifesto `Verum.toml`, e
- cada entrada ordenada `(module_path, physical_path, content_blake3)` entre os módulos do projeto e cogs de dependência de caminho local.

Execuções com falha nunca são armazenadas em cache. Execuções limpas que produziram avisos
serializam esses registros `Diagnostic` e os reproduzem fielmente em acertos de cache.
Erros de E/S em disco degradam silenciosamente, e definir `VERUM_NO_CHECK_CACHE=1` ignora
o cache por completo.

### Impressões digitais de interface insensíveis a spans e metadados fragmentados `VRMETA2` {#interface-fingerprinting-and-vrmeta2}

Durante a análise incremental no IDE e no compilador, as interfaces exportadas dos módulos
recebem impressões digitais independentemente dos deslocamentos de bytes no código-fonte e
dos corpos de função. Quando uma edição apenas de corpo ocorre em uma dependência, os
consumidores cuja impressão digital de interface observada permaneceu inalterada reutilizam
seus resultados de verificação de tipos em cache enquanto os spans de definição são
atualizados no local. Alterações em assinaturas exportadas, definições de tipos ou
reexportações invalidam a impressão digital da interface e verificam novamente os
consumidores dependentes.

Os metadados de tipos da biblioteca padrão são distribuídos no formato binário fragmentado
`VRMETA2`, aberto por meio de `CoreMetadataIndex`. Abrir um índice `VRMETA2` embutido ou
lateral decodifica apenas o diretório compacto de módulos de nível superior inicialmente
(com cópia zero para o arquivo lateral embutido de release) e carrega os fragmentos
individuais de módulos de forma preguiçosa na primeira importação, evitando a
desserialização completa da stdlib em verificações a frio ou na inicialização do LSP.

As chaves de script também incluem bytes de código-fonte, flags de compilação e o esquema de
bytecode. A consulta verifica o código-fonte registrado e os metadados de dependência. Se a
identidade do compilador não puder ser lida, a chave de script não pode ser criada.

A chave de objeto nativo inclui os bytes de entrada do código-fonte, o resumo criptográfico
do executável do compilador, o resumo criptográfico do arquivo embutido selecionado da
biblioteca padrão e os metadados de declaração correspondentes, bem como a configuração do
alvo e do rebaixamento — de modo que binários autônomos do SDK reutilizam objetos AOT em
cache sem exigir uma árvore de código-fonte `core/` adjacente. Uma identidade de compilador
indisponível desativa a reutilização de objetos para aquela compilação. O cache nativo é
ignorado quando sua chave não pode cobrir a compilação, incluindo sobrescritas explícitas de
código-fonte da stdlib, declarações injetadas, módulos de projeto mesclados ou cogs externos,
compilações sem um arquivo de biblioteca embutido e modos que exigem saída LLVM ao vivo,
como LTO ou emissão de IR.

A aceitação pelo cache não substitui as obrigações de verificação do programa.
Veja [cache de verificação](/pt-br/docs/architecture/verification-pipeline#5-6-caching)
para o caminho de verificação separado.

## Compilação da biblioteca padrão {#standard-library-compilation}

O pré-compilador da biblioteca padrão tira um retrato de suas entradas de código-fonte
antes de verificar e emitir um arquivo. Sua identidade de produtor cobre o fechamento local
de dependências Cargo e as entradas de compilação suportadas. Manifestos Cargo, o arquivo
de bloqueio, fontes de dependências locais e a configuração do compilador participam da
invalidação. Isso não é uma afirmação de execução hermética para variáveis de ambiente
arbitrárias de scripts de compilação ou ferramentas nativas externas.

Verificações independentes do código-fonte original usam estado isolado de verificação de
tipos e um conjunto limitado de trabalhadores. Todos os módulos selecionados devem passar
antes de prosseguir para o rebaixamento. Falhas independentes são coletadas em conjunto; os
diagnósticos finais preservam a ordem do código-fonte. Uma execução com falha não publica
seu arquivo preparado como resultado bem-sucedido.

A partir de um checkout do código-fonte do Verum, o orçamento de trabalhadores pode ser
selecionado explicitamente:

```bash
verum stdlib precompile --stdlib-path ./core --out ./target/precompiled-stdlib/runtime.vbca --threads 4
```

`--threads 1` seleciona admissão serial. Omitir a opção usa o padrão de paralelismo
disponível do compilador. O orçamento de trabalhadores controla verificações independentes
de código-fonte; ele não torna paralela toda fase de geração de código ou vinculação.
Compilações automáticas do compilador aceitam o mesmo orçamento por meio de
`VERUM_PRECOMPILE_THREADS`.

O arquivo é publicado com metadados correspondentes e um recibo de produtor. Um arquivo em
cache deve corresponder a essas entradas; uma compilação bem-sucedida obsoleta não
qualifica uma árvore de código-fonte ou compilador diferente. Veja
[a referência da CLI](/pt-br/docs/tooling/cli) para produção e instalação de arquivos.

## Ferramentas de inspeção {#inspection-tools}

```bash
verum build --timings
verum cache path
verum cache list --limit 20
verum cache gc --max-size 256M --dry-run
```

`verum cache` gerencia o cache de bytecode de scripts, normalmente em
`~/.verum/script-cache`. Ele não relata taxas de acerto do compilador por função nem
gerencia o cache de objetos nativos. Objetos nativos utilizam o diretório
`target/aot-object-cache` do projeto.

Para investigações do compilador, `RUST_LOG=verum_compiler::profile=info` expõe os
intervalos registrados das fases de compilação. Adicionar
`verum_compiler::phases::semantic_analysis=debug` identifica as verificações de
código-fonte da biblioteca padrão e seus trabalhadores. Mantenha o produtor exato, o
retrato do código-fonte, o alvo, a contagem de trabalhadores e o desfecho do processo junto
à medição.

## Interpretando o desempenho {#interpreting-performance}

Meça separadamente compilações limpas, recompilações com cache aquecido e passagens de
diagnóstico com falha. Uma passagem de admissão que falha não representa o tempo completo
de compilação. Uma compilação não otimizada do compilador também é uma medição diferente
de um executável distribuído otimizado.

A contagem de trabalhadores pode melhorar a vazão onde as verificações são independentes,
enquanto aumenta o uso concorrente de memória. Compare cargas de trabalho completas sob as
mesmas condições; nem um acerto de cache nem um pequeno caso de teste paralelo estabelece
uma aceleração universal ou determinismo byte a byte para toda compilação nativa.

## Veja também {#see-also}

- [Pipeline de compilação](/pt-br/docs/architecture/compilation-pipeline)
- [Desempenho](/pt-br/docs/guides/performance)
- [Módulos e importações](/pt-br/docs/language/modules)
