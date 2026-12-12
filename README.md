# VideoGraph · 视频分镜工作台

本地运行的节点式视频创作画布：把剧本拆成分镜，用连线把文本、图片、音频、视频 URL 组装成生成请求，调用 DashScope 原生异步视频接口出片，结果自动归档到本机。

画布基于 [React Flow](https://reactflow.dev)，前端 React + Vite，后端 Express，全部跑在你自己的机器上。

## 功能

- **节点画布**：文本 / 图片 / 音频 / 视频URL / 生成节点，从右侧圆点拖到生成节点左侧圆点即连线；非法连法会拦住，连错的线可以选中删除、点中点 × 删除，或拖动端点改接。
- **剧本导入**：拖入或选择 txt / csv，自动拆分成分镜思维导图，可为每个分镜建生成节点。
- **一键整理**：按左→右自动排版（剧本根 → 分镜 → 生成），Ctrl+Z 撤销一次。
- **真保存**：Ctrl+S 覆盖同一个 `.videograph` 文件，刷新页面仍记得保存目标；支持另存为（Ctrl+Shift+S）。浏览器不支持文件保存时自动回退为下载。旧的 `.cinegraph` / `.json` 画布同样能打开。
- **续写与分支**：生成成功后可「续写下一段 / 编辑 / 扩展」，新节点组摆在右侧并整组避让，不压住已有内容。
- **可靠出片**：异步任务轮询 + 看门狗，页面切走再回来、请求超时都能恢复；结果视频归档到本地，上游链接过期后仍可播放。

## 环境要求

- Node.js 20.19+ 或 22.12+（Vite 7 的要求），推荐 22 LTS
- 一个支持视频生成的 DashScope 兼容 API Key（自备）
- 现代浏览器。文件保存功能需要 Chromium 系（Chrome / Edge）；其他浏览器走下载回退

## 快速开始

```bash
npm install
cp .env.example .env      # Windows: copy .env.example .env
# 编辑 .env，填入 DASHSCOPE_API_KEY
npm run dev
```

打开 <http://localhost:5173>。前端开发服务器把 `/api` 代理到 `127.0.0.1:8787`。

Windows 也可以直接双击 `start.bat`：自动检查 Node、安装依赖、从 `.env.example` 生成 `.env`、启动并打开浏览器。

Key 也可以不写进 `.env`，启动后在「设置 → API Key」里粘贴保存。

## 配置

`.env`（环境变量优先于 UI 保存的值）：

| 变量 | 说明 | 默认 |
| --- | --- | --- |
| `DASHSCOPE_API_KEY` | 上游 API Key | 空 |
| `DASHSCOPE_BASE_URL` | 上游地址，必须 https 且路径以 `/api/v1` 结尾 | `https://dashscope.aliyuncs.com/api/v1` |
| `PORT` | 后端端口 | `8787` |

出于防止 Key 被发往任意主机的考虑，`baseUrl` 有主机白名单（见 `server/src/config.ts`）：`dashscope.aliyuncs.com`、`maas.aliyuncs.com`、`maas.qianwenaiapi.com` 及其子域。结果视频的下载代理同样限制在对应 OSS 域名后缀内。要接别的服务，需要自行改白名单并确认协议兼容。

UI 保存的 Key 明文存放在 `server/data/config.json`。后端只监听 `127.0.0.1`，不暴露到局域网，Key 也不会回传浏览器。

### 关于模型名

代码里的 `happywan`、`happywan-prime` 是上游视频接口要求的模型标识，属于对应服务商，不是本项目的名字或品牌。请求头 `X-DashScope-Async`、`DashScope` 协议名同理，仅作为调用参数出现。

## 快捷键

| 按键 | 作用 |
| --- | --- |
| Ctrl/Cmd+S | 保存到当前文件（首次需选文件） |
| Ctrl/Cmd+Shift+S | 另存为… |
| Ctrl/Cmd+O | 打开画布文件 |
| Ctrl/Cmd+Z | 撤销上一次「整理」（文本框内保留原生撤销） |
| Delete / Backspace | 删除选中的节点或连线 |

中文输入法组词时快捷键同样有效（按物理键码识别）。

## 剧本格式

**txt**：按「【场景X】/ 场景N / 第N场·幕·镜·段」标记分段；没有标记时按严格递增的「1. 2. 3.」编号分段；再没有就按空行分段；整篇无空行则作为一段。

**csv**：表头识别 `镜头号 / 内容 / 对白`，也认镜号、画面、画面描述、台词、旁白等别名，以及 `shot / content / dialogue`。每行一个分镜，正文为「内容」加一行「对白：…」，其余列按「列名：值」附在正文后。逗号、分号、Tab 分隔都支持；字段内含逗号或换行时用双引号包裹。无表头时按列序当作 `镜头号, 内容, 对白`。

`fixtures/` 下有几种格式的样例文件。

## 数据放在哪

| 内容 | 位置 |
| --- | --- |
| 上传素材、归档视频、任务记录、UI 保存的 Key | `server/data/`（已 gitignore） |
| 画布自动快照 | 浏览器 localStorage，键 `happywan-canvas-v1` |
| 保存目标文件句柄与已保存基线 | 浏览器 IndexedDB，库 `videograph-fs` |
| 手动保存的画布 | 你选的 `.videograph` 文件 |

画布自动快照只用于刷新恢复，不等于已保存到文件；两者分别判断，「新建」只在有未保存改动时才弹确认。

## 开发

```bash
npm run typecheck                  # server + client tsc --noEmit
npm run build                      # 构建前端
npx tsx scripts/test-split.ts      # 剧本分段回归
npx tsx scripts/test-storyboard.ts # csv 分镜表回归
npx tsx scripts/test-tidy.ts       # 整理排版回归
npx tsx scripts/test-layout.ts     # 节点避让回归
node scripts/probe-upstream.mjs    # 直连上游诊断，打印状态与响应片段，不打印密钥
```

仓库是 npm workspaces：`client/`、`server/`，共享类型在 `shared/`。

## 免责声明

本项目是独立的开源工具，**与任何模型或 API 提供商均无隶属、认可或赞助关系**。你需要自备 API Key，并遵守所配置服务商的服务条款与计费规则；生成内容的合法性与使用后果由使用者自行承担。

本项目默认不内置任何密钥，也不代理、转售或代收任何第三方服务费用。

## 第三方组件与许可

画布使用 React Flow（MIT，Copyright (c) 2019-2025 webkid GmbH），界面内保留其署名。其余依赖与完整署名见 [NOTICE](NOTICE)。

本项目以 [Apache License 2.0](LICENSE) 发布。Apache-2.0 第 6 条不授予任何商标使用权；仓库中出现的第三方名称仅用于说明接口调用所需的参数。

## 反馈

问题与建议请走 GitHub Issues。
