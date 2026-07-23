# Agent Wait Sponsor

[English](./README.md)

Agent Wait Sponsor 是一个默认关闭、本地优先的 Codex 插件：Codex
任务进行时显示纯文本赞助卡片，任务结束后回到本地空闲页。

它是“自营赞助位”的基础设施，不是广告联盟、结算平台，更不是被动收入证明。
v0.1 只读取本地赞助文件，不连接 iNeeds、腾讯广告或其他远程广告提供方。项目通过
GitHub 和 Codex 插件 marketplace 格式分发，不是 npm 包。

## 它保护什么

- 默认关闭，只有你显式初始化并启用后才会打开 Viewer。
- Hook 会收到 Codex 的事件 JSON，但随即只取 `session_id` 和 `turn_id`
  生成本地 HMAC 标识。Prompt、代码、工作目录、转录路径、模型名和助手输出
  不会被保存，也不会交给赞助方。
- 赞助卡片来自 `~/.agent-wait-sponsor/sponsors.json`。
- Viewer 与 broker 只绑定 `127.0.0.1`，使用随机能力令牌、随机 URL
  路径、限定路径的 HttpOnly Cookie、严格的 Origin/Host 检查和 CSP。
- 卡片只允许有长度限制的纯文本和可选 HTTPS 链接，不接受远程 HTML、
  JavaScript、iframe、图片、追踪像素或自动点击。
- 项目不会改代理变量、绕过 VPN，也不会主动请求广告提供方。只有用户亲自点击
  HTTPS CTA 时，浏览器才会访问外站。
- 本地统计只是诊断数据，不是可结算的广告回执。

Codex 官方把 `UserPromptSubmit` 和 `Stop` 定义为 turn 级 Hook。两者之间
测到的是整个任务轮次，不是精确的“模型思考时间”。参见
[Codex Hooks 官方文档](https://learn.chatgpt.com/docs/hooks)。

## 环境要求

- 支持插件生命周期 Hook 的 Codex
- Node.js 22 或更高版本
- 能打开 Viewer 的桌面浏览器

## 从本地克隆安装

```bash
git clone https://github.com/rastagan-git/agent-wait-sponsor.git
cd agent-wait-sponsor
npm test
codex plugin marketplace add .
codex plugin add agent-wait-sponsor@agent-wait-sponsor
```

先初始化本地数据，但暂不启用：

```bash
npm run init
```

检查并编辑 `~/.agent-wait-sponsor/sponsors.json`，确认后再启用：

```bash
npm run enable
```

在 Codex 中打开 `/hooks`，检查并显式信任这两个插件 Hook。如果当前任务还看不到
新插件，请新建一个任务。

## 赞助卡片

初始化命令会把 [`sponsors.example.json`](./sponsors.example.json)
复制到本地数据目录。单张卡片格式如下：

```json
{
  "id": "direct-sponsor-2026-07",
  "sponsor": "示例赞助方",
  "headline": "一条纯文本赞助信息",
  "body": "展示方式、统计口径和付款条件应由双方直接约定。",
  "ctaLabel": "访问赞助方",
  "landingUrl": "https://example.com/"
}
```

两个 CTA 字段必须同时填写或同时留空，落地页只允许 HTTPS。修改卡片后运行：

```bash
npm run shutdown
```

下一个符合条件的任务会重新启动 broker 并载入新卡片。

## 常用命令

| 命令 | 作用 |
| --- | --- |
| `npm run init` | 创建本地配置和示例，仍保持关闭 |
| `npm run enable` | 启用 Hook 行为 |
| `npm run disable` | 禁用并停止本地 broker |
| `npm run status` | 查看本地配置和汇总计数 |
| `npm run doctor` | 检查运行环境和启用中的赞助文件 |
| `npm run shutdown` | 停止 broker，但不改变启用状态 |
| `npm test` | 运行离线测试 |

配置位于 `~/.agent-wait-sponsor/config.json`，支持字段见
[`config.example.json`](./config.example.json)。开发和测试时可用
`AGENT_WAIT_SPONSOR_DATA_DIR` 覆盖数据目录。

## 统计口径

多个重叠任务共享一张卡片。只有页面可见、窗口聚焦、卡片至少 50% 进入视口，
并达到设定的最短持续时间，才记为一次“本地达标展示”。每次 exposure 最多记录
一次由用户真实点击产生的本地 click。

这些只是诚实客户端测量，不具备抗作弊结算能力。广告样式是否允许、事件是否付费，
最终由赞助协议决定。不要用本项目自点、诱导访问、自动打开落地页或制造虚假曝光。

## 为什么没有内置 iNeeds 适配器

本项目起源于一次对 iNeeds Agent 广告安装包的只读审计。原生代码里没有发现明显的
Prompt 外传逻辑，但实际广告页由可随时变化的远端内容控制；程序还会主动绕过已配置
的代理，而本地包中没有收益账本、结算比例或“收入究竟记给谁”的可验证证据。安装包
也没有源代码许可证。

审计到的页面使用腾讯广告库存。
[《腾讯广告优量汇开发者协议》](https://public.gdtimg.com/adnet-web/static/agreement/%E8%85%BE%E8%AE%AF%E5%B9%BF%E5%91%8A%E4%BC%98%E9%87%8F%E6%B1%87%E5%BC%80%E5%8F%91%E8%80%85%E5%8D%8F%E8%AE%AE-20250514.pdf)
对自动引导浏览器、自行或激励访问、妨碍正常浏览的广告位、插件劫持流量等情形设有
相关限制。因此，只有广告提供方以合同明确批准这种库存形式，才适合实现适配器；
“技术上接得上”不等于“平台同意付钱”。

完整的非敏感结论见 [审计记录](./docs/INEEDS-AUDIT.md)。本仓库采用 clean-room
重写，不含供应商源码、签名安装令牌、发布者标识、广告位标识或私有分享地址。

## 已知限制

- 一个 turn 可能包含工具调用、审批和等待，不等于纯推理时间。
- 异常退出可能没有 `Stop`，遗留状态由 TTL 清理。
- broker 崩溃时，进行中的可见时间不会补记。
- 本地汇总计数在签订赞助合同前没有货币价值。
- 任务结束后 Viewer 保留空闲页；项目刻意不强杀浏览器标签。
- 远程或无界面的 Codex 不会在另一台电脑上“隔空召唤”浏览器。
- v0.1 没有远程 provider、收益计算或提现流程。

增加远程 provider 前，请阅读
[架构](./docs/ARCHITECTURE.md)、[Provider 规则](./docs/PROVIDER_SPEC.md)
和 [安全策略](./SECURITY.md)。

## 卸载

在克隆目录执行：

```bash
npm run disable
codex plugin remove agent-wait-sponsor@agent-wait-sponsor
codex plugin marketplace remove agent-wait-sponsor
```

插件卸载后会保留本地数据，避免静默销毁赞助配置与计数。请先检查内容，再自行删除
`~/.agent-wait-sponsor`。

## 开发

```bash
npm run check
npm test
```

测试全程离线，只使用 fixture。贡献要求见
[`CONTRIBUTING.md`](./CONTRIBUTING.md)。

本项目采用 Apache-2.0 许可证，详见 [`LICENSE`](./LICENSE)。
