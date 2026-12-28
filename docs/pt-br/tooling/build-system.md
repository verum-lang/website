---
sidebar_position: 2
title: Sistema de build
description: "Documentação do Verum: Sistema de build."
locale: "pt-br"
canonicalId: "tooling/build-system"
canonicalSha256: "124e260b014778c0"
slug: "/pt-br/docs/tooling/build-system"
---

# Sistema de build {#build-system}

`verum build` executa o pipeline completo de compilação (consulte
[arquitetura](/pt-br/docs/architecture/compilation-pipeline)) com execução
incremental e paralela.

## Início rápido {#quick-start}

Verifique um módulo autônomo mínimo com constantes em tempo de compilação
(`const`) e metadados de código-fonte (`@file()`) usando `verum run --interp` ou
`verum build`:

```verum
const PROFILE_TIER: Int = 1;

fn main() {
    assert_eq(PROFILE_TIER, 1);
    assert(@file().len() > 0);
    print(f"build-system ok: tier={PROFILE_TIER}");
}
```

## Perfis {#profiles}

Três perfis integrados:

- **`dev`** (padrão) — compilação rápida, informações de depuração, CBGR ativo, `@verify(runtime)`.
- **`release`** — LLVM `-O3` (padrão), LTO opcional (`--lto` / `[linker].lto`), CBGR promovido por análise de escape (`--cbgr` / `[cbgr]`).
- **`bench`** — otimizações de release com símbolos de depuração mantidos para profiling.

### Comparação de perfis {#profile-comparison}

| Perfil | Invocação | Otimizações | Informações de depuração | Padrão de CBGR e verificação |
|---|---|---|---|---|
| `dev` | `verum build` | Compilação rápida (`opt_level = 0`) | Habilitadas | Verificações CBGR completas, `@verify(runtime)` |
| `release` | `verum build --release` | `-O3` (padrão) + `--lto` / `[linker].lto` | Desabilitadas | CBGR promovido por análise de escape |
| `bench` | `verum bench` | `-O3` | Habilitadas (para profilers) | Otimizações de release com tabelas de símbolos |

Mesmo com `opt_level = 0`, `verum build --release` usa `[profile.release.linker]` e grava o executável em `target/release/`. O perfil `dev` usa `[profile.dev.linker]` e `target/debug/`.

Para o esquema completo do manifesto (`[profile.*]`, `[linker]`, `[runtime]`, `[verify]`), consulte a **[referência de `verum.toml`](/pt-br/docs/reference/verum-toml)**.

Personalize em `verum.toml` (campos de `[profile.<name>]` de `Profile`):

```toml
[profile.release]
opt_level     = 3              # 0 | 1 | 2 | 3
debug         = false
incremental   = false          # força build limpo a cada alteração

[profile.release.linker]
lto           = "thin"         # none | thin | fat (controle ativo de LTO)

[verify]
default_strategy  = "formal"
solver_timeout_ms = 10_000
```

`[profile.<name>]` também analisa `lto`, `codegen_units` e `cbgr_checks` para
compatibilidade de manifesto, embora essas três chaves em nível de perfil ainda
não estejam conectadas em `NewCompilerOptions` — configure LTO com `--lto` ou
`[linker].lto` / `[profile.release.linker].lto`, e o modo CBGR com `--cbgr` ou
`[cbgr]`.

## Compilação incremental {#incremental-compilation}

Os caches de compilação ficam distribuídos em diretórios dedicados sob `target/`
e `.verum/`:

- `target/.verum-cache/core/` — cache do arquivo da stdlib core pré-compilada.
- `target/.verum-check-cache/v1.bin` — cache incremental de verificação indexado
  por digests do código-fonte e das dependências.
- `target/aot-object-cache/` — arquivos-objeto AOT em cache.
- `.verum/verify-cache` — veredictos de verificação SMT em cache.

Consulte **[Arquitetura → compilação incremental](/pt-br/docs/architecture/incremental-compilation)**
para as regras exatas de invalidação.

## Paralelismo {#parallelism}

- **Inferência**: paralela por módulo via `rayon`.
- **Codegen VBC e LLVM**: lowering paralelo e passes de backend LLVM entre
  módulos/funções.
- **Verificação SMT**: paralela por obrigação, com cache compartilhado.

`verum build -j 16` define explicitamente o nível de paralelismo.

## Compilação cruzada {#cross-compilation}

`--target <triple>` seleciona o destino da geração de código e tem precedência sobre `[llvm].target_triple` em `Verum.toml`. A opção `[linker].target` sozinha não altera o destino da geração de código. O padrão é a plataforma do host. Para gerar um executável, também é preciso um vinculador compatível. Para inspecionar o código ou usar o vinculador do fabricante da placa, encerre a compilação antes da ligação.

```bash
verum build --target aarch64-unknown-linux-gnu --emit-obj -o target/linux.o
verum build --target thumbv7em-none-eabi --target-cpu cortex-m4 --emit-obj -o target/board.o
verum build --target riscv32-unknown-elf --target-cpu generic-rv32 \
  --target-features=+m,+c --emit-asm --output target/rv32.s
```

Para gerar uma imagem estática de firmware ELF com `verum build --target thumbv7em-none-eabi`, informe os dois arquivos da placa em `Verum.toml`. Os caminhos relativos têm como base o diretório do manifesto.

```toml
[linker]
use_lld = true
linker_script = "board.ld"
startup_object = "startup.o"
entry_point = "Reset_Handler"
```

`board.ld` descreve o mapa de memória. O objeto relocável `startup.o` deve corresponder ao destino, exportar o tratador de reinicialização e referenciar `verum_main` a partir de uma seção executável. Especifique o tratador em `entry_point` ou use `ENTRY(Reset_Handler)` no script. Em Thumb, o bit 0 do endereço de entrada deve ser 1.

Use o vinculador ELF LLD integrado e remova a variável de ambiente `VERUM_USE_SYSTEM_LINKER`. Omita bibliotecas, caminhos de busca, símbolos exportados, `extra_flags`, LTO na ligação e `--strip`. A ligação verifica a estrutura ELF. Teste a partida e a inicialização da memória na placa.

[Instalação → Compilação cruzada de programas Verum](/pt-br/docs/getting-started/installation#cross-compiling-verum-programs)

## Scripts de build — não há nenhum, propositalmente {#build-scripts-there-are-none-on-purpose}

O Verum não possui `build.vr` nem fase de script de build. Um script de build
é um segundo programa que o verificador de tipos não consegue enxergar, comunicando-se com
o build por meio de convenções de stdout; as duas tarefas para as quais ele normalmente
é usado são, em vez disso, construtos de primeira classe da linguagem aqui.

**Bibliotecas nativas** são declaradas onde são usadas, e a linha de vinculação
decorre da declaração:

```verum
@ffi("sqlite3")
extern {
    fn sqlite3_libversion_number() -> Int32;
}
```

**Leitura de recursos e geração de código em tempo de compilação** são funções `meta`,
que executam durante a compilação e são verificadas em tipo como
qualquer outra função. `BuildAssets` é somente leitura e restrito ao
diretório do projeto; `CompileDiag` transforma uma entrada ausente em um diagnóstico
real em vez de um processo com falha:

```verum
mount core.meta.contexts.{BuildAssets, CompileDiag};
mount core.meta.span.{MetaSpan};

meta fn schema_text() -> Text using [BuildAssets, CompileDiag] {
    match BuildAssets.load_text("assets/schema.sql") {
        Result.Ok(text) => text,
        Result.Err(_) => {
            CompileDiag.emit_error("assets/schema.sql is missing", MetaSpan.call_site());
            ""
        }
    }
}
```

Consulte [meta/staging](/pt-br/docs/language/meta/staging) para saber quando uma função
`meta` é executada e [meta/token-api](/pt-br/docs/language/meta/token-api)
para gerar código em vez de ler dados.

## Funcionalidades {#features}

Flags de funcionalidade no estilo Cargo:

```toml
[features]
default = ["std", "tls"]
std = []
tls = ["openssl"]
gpu = ["opencl"]
```

```bash
verum build --features gpu
verum build --no-default-features
verum build --all-features
```

## Vinculação {#linking}

As flags da CLI lidam com os casos comuns; a seção `[linker]` do manifesto
cobre substituições por plataforma.

**Alternâncias rápidas** (mapeiam 1 para 1 para flags da CLI):

```bash
verum build --lto thin            # otimização em tempo de vinculação
verum build --lto full            # ganhos máximos, vinculação mais longa
verum build --static-link         # solicita vinculação estática; inspecione a saída
verum build --strip               # remove todos os símbolos
verum build --strip-debug         # remove apenas informações de depuração, mantém nomes
```

**Seção do manifesto**:

```toml
[linker]
# Padrões globais
extra_flags = ["-Wl,--as-needed"]
libraries   = ["m", "pthread"]

# Substituições por plataforma — mescladas com os padrões globais no
# alvo correspondente.
[linker.macos]
extra_flags = ["-framework", "CoreFoundation"]

[linker.linux]
libraries   = ["dl", "rt"]

[linker.windows]
libraries   = ["kernel32", "user32"]
```

Bibliotecas externas solicitadas explicitamente continuam sendo dependências do programa.
Nem `--static-link` nem a inclusão estática de uma biblioteca externa comprovam
[conformidade zero-libc](/pt-br/docs/architecture/no-libc-architecture).

Substituições com escopo de perfil (ganhos de produção entram em vigor apenas em `release`):

```toml
[profile.release.linker]
lto   = "full"
strip = true
```

Precedência para um determinado build: `CLI flag > [profile.<active>.linker] >
[linker.<os>] > [linker] > default`.

## Emissão de artefatos intermediários {#emitting-intermediate-artefacts}

Quando você precisa inspecionar a saída do compilador passo a passo:

```bash
verum build --emit-obj -o target/program.o
verum build --emit-asm --output target/program.s
verum build --emit-llvm     # → *.ll      (LLVM IR, legível por humanos)
verum build --emit-bc       # → *.bc      (bitcode LLVM, para LTO externo)
verum build --emit-types    # → *.vtyp adjacente ao fonte (snapshot de tipos restrito)
verum build --emit-vbc      # → *.vbc.txt (desmontagem VBC)
verum build --keep-temps    # não remove arquivos temporários após o build
```

Sem `-o` ou `--output`, o arquivo `.o` ou `.s` fica ao lado do arquivo-fonte individual. Em projetos, `--emit-obj` gera `target/debug/<cog>.o` ou `target/release/<cog>.o` e `--emit-asm` cria `src.s` ao lado do diretório `src/`.

`--emit-obj` e `--emit-asm` encerram a compilação antes da ligação. Use `--emit-obj` separadamente de `--emit-asm`, `--emit-llvm`, `--emit-bc` e `--emit-vbc`. Com `--emit-llvm` ou `--emit-bc`, a compilação pode prosseguir até a ligação.

`--emit-types` exporta um snapshot `.vtyp` opcional ao lado do código-fonte de entrada.
Seu extrator de código-fonte oferece suporte a um conjunto restrito de anotações explícitas de tipo.
Ele relata um erro para contratos que não consegue preservar, incluindo declarações genéricas
ou dependentes de contexto, tipos de retorno inferidos e identidades de declarações
importadas. O prelúdio implícito também é uma importação, portanto módulos comuns que o
utilizam ainda não são suportados por este exportador. Um erro de exportação não deve ser tratado
como um snapshot bem-sucedido. Arquivos VBC da biblioteca padrão e seus metadados de verificação
de tipos usam formatos separados.

## Degradação é erro de build {#degradation-is-a-build-error}

Quando o compilador não consegue realizar uma tarefa adequadamente, ele para, em vez de
produzir algo que vincula e depois se comporta de forma estranha. Dois exemplos:
uma monomorfização que falha deixa locais de chamada genéricos resolvendo para o
corpo apagado, e uma colisão de assinatura deixa uma função declarada
sem seu corpo — o binário vincula, a chamada encontra lixo. Ambos falham
o build, e a mensagem nomeia o local.

Se você precisar do comportamento permissivo anterior — fazendo bisect de uma
alteração upstream, ou enviando um build em que um ponto degradado é compreendido
e aceitável — solicite-o explicitamente:

```bash
verum build --lenient          # locais degradados emitem aviso em vez de falhar
```

A flag vale para todo o processo e é intencional: prefira corrigir o local
reportado e reserve `--lenient` para o caso em que você decidiu que a
degradação é aceitável desta vez.

## Saída {#output}

```
target/
├── debug/
│   ├── myprog                     # executável
│   └── deps/                      # artefatos de dependência
├── release/
│   └── myprog                     # binário nativo otimizado
├── bench/drivers/                 # drivers sintetizados por `verum bench --aot`
├── test/
│   └── pbt-regressions.json       # banco de regressões de PBT
├── aot-object-cache/              # cache de arquivos-objeto AOT
├── .verum-cache/core/             # cache da stdlib core pré-compilada
└── .verum-check-cache/v1.bin      # cache incremental de verificação
```

`verum test --coverage` coleta contadores de ramos e linhas em memória via
`__verum_coverage_counters` em vez de emitir arquivos LLVM `.profraw` /
`.profdata` em `target/test/coverage/`.

## Workspace no estilo `cargo` {#cargo-like-workspace}

```toml
# verum.toml na raiz do workspace
[workspace]
members = ["core", "api", "cli", "tools/*"]
exclude = ["scratch/*"]
```

`WorkspaceConfig` (`verum workspace`) atualmente lê `members` e `exclude`.
Chaves como `default-members` e `[workspace.dependencies]` ainda não estão
conectadas em `Config::load`. Membros do workspace compartilham um lockfile.

## Veja também {#see-also}

- **[Pacotes cog](/pt-br/docs/tooling/cog-packages)** — distribuição.
- **[Referência de verum.toml](/pt-br/docs/reference/verum-toml)** — esquema do
  manifesto.
- **[Arquitetura → pipeline de compilação](/pt-br/docs/architecture/compilation-pipeline)**
  — o que `verum build` realmente faz.
