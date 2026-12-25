---
id: "page:/pt-br/studio"
slug: "/pt-br/studio"
title: "Verum Studio"
description: "Um espaço de trabalho gráfico baseado em navegador para edição Verum local e em nós remotos, diagnósticos LSP em tempo real, depuração interativa de VBC, Proof Infoview, promoção de CBGR, pontos de verificação e colaboração com agentes sob revisão."
locale: "pt-br"
canonicalId: "page:/studio"
canonicalSha256: "283c9e3d59756c0a"
---

# Verum Studio {#verum-studio}

O **Verum Studio** é o espaço de trabalho gráfico baseado em navegador integrado diretamente à plataforma Verum (`verum_workbench`) tanto para estações de trabalho locais quanto para nós remotos de desenvolvimento ou compilação. Ele reúne edição de código-fonte em múltiplas abas, diagnósticos do servidor de linguagem em tempo real, pesquisa e linting em todo o projeto, pontos de verificação, depuração interativa em VBC de Nível 0, execução nativa de testes, Proof Infoview e promoção de CBGR, reprodução de provas vinculada ao código-fonte, inspeção de arquitetura ATS-V e sessões de agentes sob revisão em uma única superfície coerente — com temas completos **Escuro** e **Claro** e zero dependências de CDN.

<StudioGallery hydrate="load" locale="pt-br" />

## Por que o Studio existe {#why-studio-exists}

O Verum abrange programação de sistemas, verificação gradual, tipos arquiteturais e fluxos de trabalho locais com agentes. Ler um erro do compilador, executar um script, reproduzir um certificado de teorema por meio do `verum-source-replay` e revisar um diff proposto por um agente dependem todos de revisões exatas do código-fonte.

O Studio mantém o buffer do editor, a análise do compilador, o comprovante de execução e as evidências de prova vinculados ao mesmo resumo SHA-256 do código-fonte e à mesma revisão do projeto. Editar uma linha invalida planos obsoletos e marca explicitamente comprovantes mais antigos, em vez de permitir que verificações desatualizadas se passem por evidências atuais.

## Recursos principais {#core-capabilities}

| Superfície do espaço de trabalho | O que inspeciona e executa | Referência |
| --- | --- | --- |
| **Explorador, Pesquisa e Git** | Árvore de diretórios sob demanda com CRUD de arquivos, filtro de caminho (`Cmd/Ctrl+P`), Pesquisa no Espaço de Trabalho acoplável (`Cmd/Ctrl+Shift+F`, filtros de regex/palavra inteira/maiúsculas e minúsculas/caminho), emblemas do Git (`M`, `A`, `D`, `R`, `??`), revisão de diffs, preparação (staging), remoção do stage e commit | [Navegar por um projeto](/pt-br/docs/tooling/studio#navigate-a-project-and-review-changes) |
| **Editor LSP compartilhado** | Editor em múltiplas abas com tecnologia `verum lsp` com filas prioritárias rápida/lenta, destaque semântico (`&checked`/`&unsafe`/`deprecated`/`async`), dobramento de código, dicas em linha (inlay hints), ajuda de assinatura, hierarquia de chamadas/tipos, símbolos, referências, correções rápidas (`Cmd/Ctrl+.`) e renomeação atômica em múltiplos arquivos (`F2`) | [Análise de linguagem](/pt-br/docs/tooling/studio#inspect-language-analysis-and-project-structure) |
| **Pontos de verificação e envio em tempo real** | Pontos de verificação do espaço de trabalho (`.verum-studio/checkpoints/`) com pré-visualização de diff, restauração em múltiplas abas e snapshots automáticos antes da aplicação, além de atualizações em tempo real via SSE autenticado (`GET /events`) | [Pontos de verificação e pesquisa no espaço de trabalho](/pt-br/docs/tooling/studio#checkpoints-and-workspace-search) |
| **Lint do projeto e testes nativos** | Linter abrangente para todo o espaço de trabalho com pesquisa por frase, filtros de severidade e pré-visualizações de edição desfazíveis em uma única etapa, além de um Executor de Testes Nativo integrado | [Revisar o lint do projeto](/pt-br/docs/tooling/studio#review-project-lint) |
| **Proof Infoview e mapa de calor CBGR** | Proof Infoview interativo (`Alt+Shift+P`) com sugestões de táticas independentes de solucionador, REPL de táticas em linha e avisos de axiomas/dependências, além de Mapa de Calor de Referências CBGR (`Alt+Shift+E`) com promoção segura em um clique (`&T → &checked T`, `Alt+Shift+C`) | [Proof Infoview e mapa de calor CBGR](/pt-br/docs/tooling/studio#proof-infoview-and-cbgr-heatmap) |
| **Depurador VBC interativo** | Depurador de Nível 0 com pontos de interrupção na margem (`F9`), execução passo a passo (`F5`/`F10`/`F11`/`Shift+F11`), pilha de chamadas ao vivo, variáveis e registradores com indicadores de referência CBGR, avaliador de expressões, console capturado e telemetria CBGR | [Depurador VBC interativo](/pt-br/docs/tooling/studio#interactive-vbc-debugger) |
| **Reprodução de provas vinculada ao código-fonte** | Executa `verum-source-replay` em teoremas lógicos (`verum-source-pi-id/1`) e contratos de funções finitas, exibindo intervalos de obrigações e pacotes do verificador | [Inspecionar evidências de prova](/pt-br/docs/tooling/studio#inspect-proof-evidence) |
| **Estrutura e ATS-V** | Árvore de declarações da AST com contextos `using`, cláusulas `requires`/`ensures`, interpretações e padrões de núcleo `@arch_module`, barreira de verificação síncrona e pacotes de evidências documentais legíveis por máquina | [Estrutura do projeto](/pt-br/docs/tooling/studio#inspect-language-analysis-and-project-structure) |
| **Execução e diagnósticos em tempo de execução** | Executa scripts e módulos via CLI com orçamentos de tempo real configuráveis, modos de permissão, snapshots de despacho de métodos/CBGR/tarefas em `verum.runtime-report/2` e comprovantes persistidos em `.verum-studio/runs/` | [Diagnósticos em tempo de execução](/pt-br/docs/tooling/studio#inspect-runtime-diagnostics) |
| **Colaborador agente sob revisão** | Conecta provedores Codex ou Antigravity (`agy acp`) com papéis separados de Autor/Revisor, verificação síncrona de propostas, inspeção explícita de planos antes do envio, transferências por caixa de correio e rastros verificados de ordem de ações | [Trabalhar com um agente](/pt-br/docs/tooling/studio#work-with-an-agent) |
| **Hospedagem local e em nós remotos** | Padrão seguro de loopback `127.0.0.1` com tunelamento SSH, associação direta em LAN/Tailscale/WireGuard (`--host`, `--port`), fixação de origem de proxy reverso HTTPS (`--public-origin`) e autenticação obrigatória por token Bearer em tempo constante (`--token`) | [Hospedagem local e em nós remotos](/pt-br/docs/tooling/studio#local-and-remote-node-hosting) |
| **Orientado ao teclado e temas duplos** | Paleta de comandos (`Cmd/Ctrl+Shift+P`), registro de atalhos remapeável (`F1`), controles de tamanho de fonte e ligaduras, temas Sistema / Claro / Escuro e alternância de interface entre inglês e russo em tempo real sem descartar rascunhos | [Comandos de teclado](/pt-br/docs/tooling/studio#keyboard-commands) |

## Início rápido {#quick-start}

Compile o host autônomo do Studio e o worker nativo de provas no código-fonte a partir do repositório do Verum:

```bash
cargo build --release -p verum_workbench -p verum_source_proof
mkdir -p experiments
target/release/verum-studio \
  --workspace ./experiments \
  --verum /path/to/verum \
  --proof ./target/release/verum-source-replay
```

Abra a URL exibida no seu navegador. Por padrão, o Studio associa-se a `127.0.0.1` com uma nova credencial de sessão CSPRNG de 256 bits verificada em cada requisição `/api` e `/events`. As builds da CLI que incluem o Studio também expõem `verum studio [WORKSPACE]` (alias `verum playground`).

Tanto `verum studio` quanto o executável autônomo `verum-studio` também oferecem suporte à hospedagem em nós remotos de desenvolvimento, compilação ou GPU por meio de `--host` (`VERUM_STUDIO_HOST`), `--port`, `--public-origin` (`VERUM_STUDIO_PUBLIC_ORIGIN`) e `--token` (`VERUM_STUDIO_TOKEN`, com pelo menos 24 caracteres):

```bash
# Atrás de um proxy reverso HTTPS em um nó remoto
verum studio ./project \
  --host 127.0.0.1 \
  --port 7788 \
  --public-origin https://studio.node1.example.com
```

Consulte [Hospedagem local e em nós remotos](/pt-br/docs/tooling/studio#local-and-remote-node-hosting) para redirecionamento de portas SSH, associação direta em WireGuard/Tailscale e configuração de proxy reverso.

:::note{title="Segurança e limite de execução"}
O Verum Studio associa-se a `127.0.0.1` por padrão com proteção estrita contra DNS rebinding e exige autenticação por token Bearer em tempo constante em toda requisição `/api` e `/events`, rejeitando CSRF entre origens. Ao hospedar em um nó remoto, encerre o TLS por meio de um proxy reverso HTTPS, WireGuard, Tailscale ou túnel SSH. Os programas Verum submetidos são executados com as permissões da conta do sistema operacional host; os orçamentos de tempo real e de fluxo são limites de recursos, e não um sandbox do sistema operacional. Abra e execute apenas código em que você confia.
:::

## Paridade dos temas Claro e Escuro {#light-and-dark-theme-parity}

Cada painel do Verum Studio — Explorador, editor CodeMirror, Diagnósticos, Evidências de Prova, Estrutura, Revisão de Diff, Paleta de Comandos e Configurações — é projetado sobre uma única tabela semântica de tokens CSS com suporte aos modos **Sistema**, **Claro** e **Escuro**. Use o botão **Comparar ambos** na galeria de capturas em tempo real acima para inspecionar a paridade entre Claro e Escuro lado a lado, ou clique em qualquer captura para examiná-la em tela cheia.

## Continue lendo {#continue-reading}

- [Manual de Referência Completo do Verum Studio](/pt-br/docs/tooling/studio) — atalhos, contratos de reprodução de provas, diagnósticos em tempo de execução, papéis de agentes e comparações de compilação da stdlib
- [Reprodução Nativa de Provas (`verum-native/1`)](/pt-br/docs/tooling/native-proof-replay) — regras exatas do núcleo dual de substituição + NbE usadas pelo worker de provas
- [Language Server Protocol (`verum lsp`)](/pt-br/docs/tooling/lsp) — serviço compartilhado de análise do compilador
- [CLI e Ferramentas](/pt-br/docs/tooling/cli) — fluxos de trabalho em linha de comando para compilação, verificação, prova e paridade de níveis
