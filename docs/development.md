# 目标历史的实现与回归验证

## 0.1.11 的 DSH 0.3 和 0.4 验收

2026-12-31 在 Web 和 Windows x64 Desktop 使用同一份插件安装包，逐一检查 `0.3.0-rc.3`、`0.3.0-rc.4`、`0.3.0-rc.5`、`0.4.0-rc.1` 和 `0.4.0-rc.2`。每次使用新的隔离配置，通过宿主自带的插件管理器安装目标历史和问答回看，保留默认版本检查。

用两个回合的合成记录验证目标的创建、编辑、自动续行和完成。点击完成卡的「查看目标」，在右栏展开编辑记录和用量明细。核对新旧目标正文、轮次上限从 3 调至 5、实际执行 1 轮。完成卡和右栏应同为 396 tok，明细为输入 300、输出 30、缓存读取 60、缓存写入 6。重启宿主后重开会话，再核对完成卡。

将 `DSH_TEST_HOST` 指向对应版本的 npm 宿主目录，运行 `npm run check`。测试同时使用宿主的目标投影和插件的历史投影回放相同记录。

## 接入方式

插件由 Host 半和浏览器半组成，不注册工具、命令或远程 RPC。

- **Host 半**：`ctx.sessionProjections.register()` 注册会话级只读单元 `goalHistory`，读取 `goal/change`（版本 1）、已获准的目标来源 `user/message` 和最终的 `assistant/message` 用量。浏览器通过会话投影读取这些数据。该单元设置 `wire.summary: false`，支持此选项的宿主会从会话列表摘要中排除目标历史。
- **浏览器半**：
  - `conversation.chat.turnTail`：完成那一轮末尾的完成卡。
  - `conversation.session.header.utilities`：会话标题栏的目标按钮。
  - `sidebar.right.pane.tab` 和 `sidebar.right.pane.tab.title` 分别提供右侧栏“目标”页和标签标题，页面类型由 `ctx.sidebarRightTabs.register()` 声明。
- 客户端从 `goalHistory` 读取历史。当前目标使用 DSH 的 `goals.get` 和 `goal/activation-changed` 读取自动续行状态，按目标 ID 和修订号与历史对齐。编辑、暂停、恢复、清除由 DSH 的目标条和 `/goal` 命令负责。

## 宿主接口变更记录

- `0.1.10` 新增 DSH `0.2.1-rc.2` 和 `0.2.2-rc.1`，保留此前五版支持。两版都提供版本 1 的 `goal/change`、自动续行消息来源和插件使用的界面插槽。
- `0.1.9` 新增 DSH `0.2.0-rc.2`，兼容其 Cordis `~4.0.4` 依赖，保留下列四个宿主版本。[旧版目标事件](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.0-rc.2/docs/subsystems/goal.md#durable-changes)已提供目标快照、清除记录和自动续行来源。旧版投影注册器不读取 `wire.summary`，会话列表响应可能包含缓存的完整目标历史。侧栏仍按当前会话读取。
- `0.1.8` 新增 DSH `0.3.0-rc.1` 和 `0.3.0-rc.2`，保留 `0.2.2-rc.3` 和 `0.2.2-rc.5`。本次使用 Windows 上的 npm Web 宿主验证。Desktop `2.0.27-next` 使用 Harness `0.3.0-rc.1`，本次未在桌面应用内实测。
- `0.1.6` 支持 DSH `0.2.2-rc.3` 和 `0.2.2-rc.5`。官方 `0.2.2-rc.5` 安装器可直接安装；Windows 上的 DSH Web 实测了完成卡、历史目标页、用量及原生语言切换。
- `0.2.2-rc.3` 的历史验收环境包括 Windows Desktop `2.0.23-next`（Electron 44 / Node 24）。

插件沿用 DSH 的 peer 版本检查，七个 `@deepseek-ai/dsh-*` peer 均按上述版本精确声明。[安装器](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.3.0-rc.1/packages/boot/app-boot/src/plugin-compatibility.ts)会逐项检查这些范围。Web profile 默认关闭 `autoInstallPeers`，pnpm 可能提示 profile 缺少 peer。验收时由宿主提供这些包和 Cordis，无需在 profile 另装副本。

## 更新或启用时机

Host 在启动时注册只读投影。投影状态版本 4 会使旧缓存失效，重放会话时可补回仅保存在消息流里的用量。版本 3 已修复自动续行轮次漏记。

更新已安装的插件后请**重启 DSH**，让 Host 半重新加载并让会话重新折叠目标历史。这一点不是 Token 用量功能特有的；首次启用插件后打开一个已有会话也可能需要同样的重启或重新打开。

## 执行轮次

goal 记录两个值：

- **已开始的 Round 数**：`roundsStarted`。
- **Round 上限**：`maxGoalRounds`，在创建 goal 时设定；未指定时用部署的默认值。

一个 **Goal Round** 是一次自动续行：agent 空闲、goal 为 active 且续行已启用、上限还有余额时，goal round driver 准入一条 goal 来源的消息，让模型再跑一轮。只有已准入、真正进入模型历史的 goal 消息才推进 Round；到达上限会记录 `round-limit` 受阻。Human 消息、陈旧的预留和被取消的轮次不推进 Round。

目标页按 `已开始 / 上限` 显示**执行轮次**。已获准的目标消息提交后，计数立即更新。清除事件只带目标引用和清除时间，因此历史记录保留清除前最后一次计数。目标如果在用户发起的那一轮直接完成，自动续行的轮次为 0。 [DSH 0.2.2-rc.3 目标事件契约](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.2-rc.3/docs/subsystems/goal.md#durable-changes)

## 目标期间用量

完成卡显示已记录的用量总计。在「目标」页点开单个目标的用量或页面合计，可以查看统计口径。单个目标还会显示用量明细。

### 数据来源

最终的 `assistant/message` 可以携带 `data.usage`，例如下面这条记录。

```json
{ "inputTokens": 245, "outputTokens": 92, "cacheReadTokens": 12928, "cacheWriteTokens": 0, "totalTokens": 13265 }
```

每条最终消息优先采用 `data.usage`。如果缺失，插件按 [DSH 的轮次用量规则](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.3.0-rc.1/packages/llm/token-meter/src/turn-usage.ts)，从 `data.stream` 末尾向前找最后一条 `type: "chunk"` 且 `chunk.type: "usage"` 的记录，读取 `chunk.usage`。同一条消息只统计一次。优先使用上报的 `totalTokens`，缺失时按未缓存输入、输出、缓存读取和缓存写入相加。推理 Token 已包含在输出中。

### 归属规则

- goal 从 `create` 事件开始成为当前 goal，到 `complete` 或 `clear` 事件结束。
- 这个区间内落下的 `assistant/message` 用量，累加到该 goal。
- 创建前的消息、完成/清除后的消息不计入；因此完成事件之后的收尾回复不在数字里。
- goal 跨多个 Goal Round 持续存在时，区间内的所有助手消息用量都会累计；暂停/受阻期间也包含在区间内。
- 两处都没有用量记录的消息不计入。重试产生的 `assistant/attempt` 不作为独立样本，只取最终 `assistant/message`。
- 多个 goal 分别统计；目标页顶部是这些 goal 统计值的合计，不是整个会话的总用量。

### 为什么不是“账单”

这个数字用来回答“这个 goal 的用量大概是多少”，不是计费凭证：

- goal 期间可能夹着与 goal 无关的人类轮次，这些轮次也会被算进去（goal 仍是当前 goal）。
- 完成事件后的收尾回复不计入。
- 供应商的计费口径、缓存折扣、重试和上下文压缩可能与 `totalTokens` 不完全一致。
- 旧会话里没有 `usage` 的消息无法补造。

## 已知边界

- 一次只看一个会话；goal 不跨会话。
- 在一个对话轮次内完成的目标才有聊天卡；否则只在“目标”页出现。
- 已清除的目标仍在「目标」页保留最后的目标原文、执行轮次、期间用量和变更记录。
- 页面只读；不提供第二个修改入口。
- 旧记录按纯文本展示，不执行 Markdown；缺失字段不补造。
- 「进行中」表示原生自动续行已启用。「待继续」表示需要用户从原生目标条恢复。实时状态暂时读不到时，侧栏显示「状态未确认」。

## 验证

### DSH Web `0.2.1-rc.2` 和 `0.2.2-rc.1`

两版分别使用 Cordis `4.0.5` 和 `4.1.0`。分别在全新 Web 配置中安装同一份 `0.1.10` 本地包，不添加版本豁免。依照下文步骤 1–4 验证后，停止本地模型服务，重启宿主并在新的浏览器上下文中回看原会话。完成卡、历史侧栏、编辑时间线和用量明细保持一致。两版记录中创建、编辑、自动续行和完成事件的序号依次为 21、28、40、45，与 `0.2.2-rc.5` 的测试样本相同。

`0.2.1-rc.2` 的会话投影注册器不读取 `wire.summary`，本次重启后，浏览器在打开会话前就从列表响应中收到了三条变更和用量合计。`0.2.2-rc.1` 已支持该字段，同样的列表响应中没有插件的历史记录。两版切换到空会话时均无目标卡片，重开原会话后可从目标按钮进入对应历史。

### DSH Web `0.2.0-rc.2` 和 `0.2.2-rc.5`

两个宿主分别使用 Cordis `4.0.5`、`4.1.0`。在独立的空白配置中安装同一份 `0.1.9` 本地包，不添加版本豁免。复用下文的本地模型响应，分别执行步骤 1–4。两版均由 DSH 工具创建、编辑和完成目标，第一次自动续行后显示一张完成卡。重开会话后，侧栏仍显示 `1/5` 轮、三次变更和 792 Token，明细与会话事件一致。

### DSH Web `0.3.0-rc.1` 和 `0.3.0-rc.2`

在 Windows 和 Node `24.22.3` 上，为两个版本各建一个全新的 `DSH_HOME`，对同一份 `npm pack` 产物运行 `dsh plugin --profile web add <本地 tgz 绝对路径>`。检查 `dsh plugin --profile web version-exemptions` 返回 `{}`，且 profile 没有 `compatibility.json`。

本地 Messages 服务只提供可重复的模型响应和用量。DSH 执行原生目标工具、自动续行并保存会话。用浏览器核对以下结果。

1. 创建目标，把原文从 `DGH original` 改为 `DGH revised`，上限从 3 改为 5。第一次自动续行完成目标。只有第二轮显示完成卡，标题栏计数为 1。
2. 从完成卡进入侧栏，核对目标定位、轮次 `1/5`、创建、编辑和完成时间线。展开编辑后可见原文和上限的前后值。
3. 卡片、目标行和页面合计均为 792 Token。会话记录中目标期间的三条消息分别为 132、264、396，四项明细分别为 600、60、120、12。创建前的 880 和完成后的 990 均未计入。
4. 切换到空会话后目标按钮消失。重开有目标的会话，从标题栏进入侧栏，轮次、时间线和用量一致。
5. 在另一份隔离配置中回放测试会话副本，去掉五条最终消息的 `data.usage`，只保留消息流，不复制投影缓存。重新启动宿主并打开会话后，卡片和侧栏仍显示 792 Token，四项明细与原记录一致。

### 回归测试和早期环境

在仓库根目录运行 `npm run check`。要同时对照官方宿主，将 `DSH_TEST_HOST` 设为独立安装目录。下例使用 PowerShell，替换版本号即可复测其他受支持的宿主。测试会调用该版本的安装兼容检查器，再将相同的事件逐条交给宿主原生目标投影和插件，核对每一步的目标状态、修订号、原文、轮次和上限。

```powershell
$env:DSH_TEST_HOST = Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString())
npm install --prefix $env:DSH_TEST_HOST --save-exact "@deepseek-ai/dsh@0.2.1-rc.2"
node --test test/compatibility.test.mjs
Remove-Item Env:DSH_TEST_HOST
```

- `npm run check` 覆盖语法检查和投影回归测试，包括准入自动续行、直接清除后保留轮次、恢复后保留历史受阻原因、用量归属和 JSON 往返。
- 隔离的 DSH `0.2.2-rc.3` Web 会话验证了重开、原生恢复和暂停时的状态同步，以及浅色、深色和 900 px 窗口下的轮次和时间显示。
- 实机：2026-11-20 的会话里有两个已完成目标；插件显示目标按钮计数 2、完成卡和“目标”页。把插件停用后，同一对话的卡、按钮和页面内容消失。
- Token 实测：同一会话回放得到两个 goal 的统计值 `29,653` 和 `190,407`，分别对应完成卡和页面行；会话总用量约 `1.51M`，与 DSH footer 的 `1.5M` 一致。
