---
sidebar_position: 3
title: Cog 包
description: "Verum 文档：Cog 包。"
locale: "zh"
canonicalId: "tooling/cog-packages"
canonicalSha256: "c1f8985cd603dcea"
slug: "/zh/docs/tooling/cog-packages"
---

# Cog 包 {#cog-packages}

**cog** 是 Verum 的包分发单元。
包管理 CLI 会将源码归档与元数据发布到配置的 HTTP 注册表。
已编译的 `.vbca` 归档拥有独立的[预编译工作流](/zh/docs/reference/cli-commands#verum-cog-precompile)。

参考注册表实现了 Bearer 认证、归档准入校验以及不可变发布记录。
运维人员可以使用默认的文件系统存储，也可以选择 PostgreSQL。
若要在本地检查你的 cog，请运行 `verum package publish --dry-run`。

使用较旧标准库归档构建的 macOS 解释器可能会绑定其 TCP 端口并接受连接，但不返回 HTTP 响应。
在向自托管实例上传包之前，请先发送一个未认证的 `GET /api/v1/cogs/publish` 请求。
正常运行的发布路由会返回 `405 Method Not Allowed` 并附带 `Allow: POST`。
这用于检查 HTTP 路由。
如需进行持久性检查，请发布到一个测试注册表，使用同一存储重启它，然后按名称和版本检索该发布。

对于 PostgreSQL，请按顺序执行两个注册表 schema 迁移，为其运行时角色授予 `public.verum_publications` 上的 `SELECT` 和 `INSERT` 权限，并设置
`VERUM_REGISTRY_STORAGE=postgres`。
投影迁移会拒绝已填充数据的旧版表；它不会凭空生成缺失的发布元数据。

该适配器会在单次插入中同时写入完整记录及其名称、版本与索引投影。
完全相同的重试请求必须与原始字节及投影匹配；相同坐标下的不同内容将返回冲突。
PostgreSQL 级别的检查会测试并发写入、回滚以及非正常重启后的恢复。
重建后的 Verum 适配器以及完整的 HTTP“发布到安装”工作流仍需端到端验证。
请参阅[注册表配置与测试命令](https://github.com/verum-lang/registry/blob/main/README.md)。

## 快速开始 {#quick-start}

使用 `core.base.semver.SemVer` 解析并检查语义化包版本，与 `Verum.toml` 中声明的版本字符串保持一致：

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

## 配置注册表 {#configure-a-registry}

在项目的 `Verum.toml` 中显式设置注册表基础 URL：

```toml
[registry]
index = "https://registry.example.com"
```

请将示例 URL 替换为你的注册表地址。
尽管字段名为 `index`，它实际上是基础 URL：包操作会在其后追加 `/api/v1` 及各自端点。
请勿在 `index` 中包含 `/api/v1`。

`verum package publish`、`search` 和 `install` 均会使用此配置。
无效的项目清单会导致报错，而不会静默切换到其他注册表。
在没有显式配置时，基于清单的操作与无项目操作使用相同的默认基础地址 `https://vcogs.io`。
使用自托管注册表时请务必配置 URL。
选择默认地址并不意味着服务可用。

[本地 cog 注册表](/zh/docs/tooling/cog-registry)是一个独立的验证清单目录，拥有自己的一套 `verum cog-registry` 命令。

## 发布 {#publishing}

在 cog 项目目录下运行以下命令：

```bash
verum package publish --dry-run
verum package publish
```

试运行（dry run）会校验清单和发布依赖项、创建源码归档、计算其 SHA-256 摘要，并检查发布元数据及大小限制。
它不会执行上传，也不需要认证令牌。
校验完成后会删除临时归档文件。

归档创建过程会检查 tar 流、gzip 流以及最终输出刷盘的完整性。
其中任一阶段出错都会在上传前使命令失败，包括试运行期间。

正式上传会读取 `VERUM_REGISTRY_TOKEN` 或凭据文件（`<config_dir>/verum/credentials`，查找其中的 `token = "..."` 行），并发送带 Bearer 认证的请求。
请通过 shell 或 CI 密钥配置提供该令牌。
CLI 没有 `login` 子命令。

从存在未提交更改的 Git 工作树发布会被拒绝，除非传入 `--allow-dirty`。
试运行允许脏工作树。
编译、测试、lint 检查以及与早期版本的兼容性属于独立检查；发布命令不会执行这些检查。

只有当注册表返回名称、版本和归档校验和均与请求匹配的 JSON 回执时，客户端才判定为成功。
发布请求禁止重定向。
匹配的回执仅确认这些字节与坐标；它并不认证源码的正确性，也不证明存储的持久性。

### 准入校验与不可变发布 {#admission-and-immutable-releases}

参考发布实现在写入发布记录前，会检查归档摘要、完整的 gzip 与 tar 流、资源限制、安全的相对路径，以及根 `Verum.toml` 与所提交源码元数据之间的一致性。
归档路径在经过 ASCII 大小写折叠（ASCII case folding）后必须保持互异。
例如，`Verum.toml` 和 `verum.toml` 不能同时出现在同一个归档中。
普通文件与目录也不能占据同一路径，包括子条目隐含其父目录的情况。
注册表还会拒绝链接、不完整的流以及元数据不匹配的请求。

一条不可变记录会保存精确的归档、完整元数据、经认证的发布者与权限主体（authority），以及服务端时间戳。
只有在文件和目录同步（sync）完成后，才会返回成功回执。
同一发布者与权限主体发起的完全相同重试会保留原始记录与时间戳，包括在凭据轮换或重启之后。
以相同名称和版本发起的第二次有效发布，只要其元数据、归档字节、发布者或权限主体不同，就会产生冲突。
不可读或损坏的已存储记录会产生错误；它们绝不会被当作不存在的发布处理。

### 源码归档 {#source-archive}

包命令会创建一个经过 gzip 压缩的 tar 归档，包含以下内容：

```text
Verum.toml
src/               # 源码目录中的文件（若存在）
README.md          # 最先匹配到的 README 变体（若存在）
LICENSE            # 最先匹配到的 LICENSE 变体（若存在）
```

清单条目始终为 `Verum.toml`，包括使用旧版小写文件名的项目。
`src/` 中或归档根条目中的符号链接及非常规文件会被拒绝。
该命令不会生成编译后的字节码、生成的 API 文档或证明证书。

发布元数据携带包标识、描述性字段、依赖项、特性列表以及精确归档字节的 SHA-256 校验和。
客户端默认限制为序列化元数据 256 KiB、归档数据 64 MiB。

源码发布不接受签名、证明、profile、IPFS 或衍生制品声明。
包命令仍会自动发现现有的签名密钥；若密钥生成了签名，正式发布及试运行都会因“不支持的声明”错误而失败。
签名发布仍需进一步集成。

## 依赖项 {#dependencies}

`[dependencies]` 中的条目可以使用版本约束或详细声明：

```toml
[dependencies]
codec = "^1.4"
transport = { version = "2.0", features = ["tls"], optional = true, default-features = false }
```

发布元数据会投影普通的 `[dependencies]` 表；开发依赖与构建依赖表仍保留在归档清单中。
它们的发布校验及消费端处理尚未集成。
发布会保留 `features`、`optional` 和 `default-features`，包括显式空列表和 `false` 值。
清单中同样接受 `default_features`。
详细声明的发布依赖必须包含显式且有效的版本约束；允许显式写成 `"*"`，但缺少版本字段会报错。

用 [`parse_cargo`](/zh/docs/stdlib/base#version-requirements) 检查[发布时的版本约束](/zh/docs/reference/verum-toml#version-requirements)。`parse` 的扩展语法还接受其他表达式。仅解析版本约束不会解析依赖关系或安装依赖项。

开发阶段可以声明本地路径和 Git 源：

```toml
[dependencies]
utils = { path = "../utils" }
parser = { git = "https://example.com/team/parser.git", rev = "release-branch" }
```

源码发布格式无法表示 `path`、`git`、`branch`、`tag` 或 `rev`。
只要依赖包含其中任何字段，即便同时提供了版本号，发布也会拒绝该依赖。
请在发布前显式将开发源替换为注册表依赖；工具不会自动将路径重写为版本号。

在加载清单时，未知的详细依赖字段会直接报错。
CLI 依赖 schema 不接受诸如 `ipfs`、`registry`、`package` 和 `workspace` 等字段。

在发布元数据中保留特性声明并不意味着消费端已经具备完整的特性激活能力。
可选依赖、默认特性以及传递特性的统一解析仍需端到端集成。
项目 schema 请参阅[清单参考](/zh/docs/reference/verum-toml#dependencies-devdependencies-builddependencies)。

## 搜索与安装 {#search-and-install}

```bash
verum package search codec --limit 10
verum package install codec --version 1.4.2
```

请为 `--version` 提供精确版本号。
尽管该参数会按版本约束语法解析，但此命令会将传入文本直接发往版本端点，而不会从版本区间中筛选匹配版本。
省略该标志则会请求注册表的最新版本端点。

安装过程会从配置的注册表获取元数据与归档、校验归档校验和，并在元数据包含签名时验证签名。
随后更新项目依赖及锁文件。
归档缓存在操作系统缓存目录下的 `verum/cogs` 中。

安装单个请求的包并不代表已完成可解析、经验证的传递依赖闭包。
更改依赖后请运行项目的构建与测试；仅凭下载成功并不能视作构建通过。

## 信任模型 {#trust-model}

校验和比对仅能确认与获取到的元数据一致。
它并不能独立认证发布者身份。
当元数据包含签名时，签名验证与“决定信任哪些发布者密钥”是彼此独立的步骤。
目前没有要求受信任发布者或指定验证级别的包选项。

在下载归档之前，安装流程会向配置的注册表请求所选 cog 与版本的漏洞报告。
HTTP 响应失败、传输故障、报告格式错误，或报告中包名或版本不匹配，都会终止安装。
这些失败发生在下载或缓存归档之前，也发生在修改项目清单或锁文件之前。

包含安全公告的有效报告会输出警告，然后继续安装。
仅当请求成功且返回有效、匹配、为空的报告时，才会打印 `"No known vulnerabilities"`。
该信息仅描述注册表给出的报告；它并不证明该包绝对安全。

报告校验逻辑见 [`check_vulnerabilities`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/client.rs)，安装流程见 [`install_from_registry`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/cog.rs)。

## 依赖管理 {#dependency-management}

```bash
verum deps add codec --version 1.4.2
verum deps remove codec
verum deps update
verum deps list --tree
verum tree --duplicates --depth 3
```

`deps add` 接受 `--version`（省略时默认为 `"*"`）以及 `--dev` 或 `--build`，用于选择 `[dev_dependencies]` 或 `[build_dependencies]` 而非 `[dependencies]`。
`deps remove` 在提供 `--dev` 或 `--build` 时仅从所选表中移除，未提供这两个标志时则从全部三张表中移除。
`deps list` 会输出 `[dependencies]` 和 `[dev_dependencies]`（不包含 `[build_dependencies]`）。
`deps update` 作用于 `[dependencies]`，可选接受一个包名。
这些命令不提供 `--require-verification` 标志。

`deps update` 需要版本索引端点返回成功响应。
网络与 HTTP 故障、格式错误的响应，以及缺少匹配的未撤回（non-yanked）版本均视为错误，而不是表示依赖已是最新。
注册表读取与依赖解析均在命令写入清单或锁文件之前完成；此阶段失败会保持两个文件原封不动。

客户端会请求 `GET /api/v1/cogs/{name}/index`，保留配置中的基础路径前缀并将 cog 名称编码为单个路径段。
它要求 HTTP `200`、包标识匹配、精确版本与 SHA-256 校验和有效，且 feature 与 yank 字段完整。
重复的版本或 JSON 键、部分响应以及重定向均会报错。
完整响应限制为 1 MiB 和 1024 个版本；超出任一限制均会直接失败，而不会返回被截断的版本集合。

参考服务端目前尚未提供 `deps update` 所需的版本索引端点。
成功发布一个不可变版本本身并不代表即可执行依赖更新。

## 工作区发布 {#workspace-publishing}

```bash
verum workspace list
verum workspace add path/to/member
verum workspace remove member-name
verum workspace exec -- verum package publish --dry-run
```

请在工作区根目录下运行这些命令。
它们会优先选择 `Verum.toml`，仅在标准文件缺失时回退到旧版 `verum.toml`。
即使存在有效的旧版文件，无效的标准清单仍会直接报错。
`workspace add` 会在添加路径前校验成员；`workspace remove` 接受成员路径或包名。
二者都会将成员变更持久化到所选的工作区清单中。

`workspace exec` 会在每个已声明成员的目录中依次执行给定命令。
成员清单缺失或无效、命令无法启动，或子进程返回非零退出码，都会导致整体命令失败。
其余成员仍会被继续尝试，因此一次失败的调用可能已经在部分成员上完成了操作。

每次调用 `package publish` 都会独立执行自身的清单与依赖检查。
它不会重写成员依赖，也不提供原子化的多包发布。

## 实现参考 {#implementation-references}

可执行命令分发位于 [`PackageCommands` 和 `WorkspaceCommands`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/main.rs)。
[包处理器](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/cog.rs)负责归档创建与安装；
[发布依赖投影](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/publication_dependencies.rs)、
[请求编码](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/publication.rs)和
[回执检查](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/publication_receipt.rs)共同定义了客户端的准入边界。

## 另请参阅 {#see-also}

- [构建系统](/zh/docs/tooling/build-system)
- [清单参考](/zh/docs/reference/verum-toml)
- [Cog 库 API](/zh/docs/stdlib/cog)
- [VBC 字节码](/zh/docs/architecture/vbc-bytecode)
