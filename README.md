# n8n-nodes-yunzhijia

云之家（Yunzhijia）n8n 社区节点模板。基于官方 CLI [`@yunzhijia/cli`](https://www.npmjs.com/package/@yunzhijia/cli)（`yzj-cli`）封装，让 n8n 工作流可以直接调用云之家的通讯录、IM、文档、多维表格、日历、审批、考勤、工作汇报、轻云等能力。

> 该节点通过执行本机的 `yzj-cli` 二进制来工作（而非直连 HTTP API），因此**认证复用 CLI 的登录态**：凭据存储在操作系统密钥链，n8n 侧只需引用 CLI 的 profile。

## 目录

- [前置条件](#前置条件)
- [安装节点](#安装节点)
- [配置凭据（Credentials）](#配置凭据credentials)
- [支持的资源与操作](#支持的资源与操作)
- [输出](#输出)
- [危险操作确认](#危险操作确认)
- [调用示例](#调用示例)
- [典型工作流](#典型工作流)
- [项目结构](#项目结构)
- [扩展](#扩展)
- [故障排查](#故障排查)

## 前置条件

在**运行 n8n 的同一台机器**上完成：

```bash
# 1. 安装官方 CLI（Node.js >= 18）
npm install -g @yunzhijia/cli

# 2. 登录（默认自动打开浏览器；无头环境用 --device 设备码）
yzj-cli auth login
#   或：yzj-cli auth login --device
#   多账号：yzj-cli --profile work auth login

# 3. 验证登录态
yzj-cli whoami
```

登录成功后，密钥保存在 OS 密钥链，配置在 `~/.yzj-cli/config.json`。

## 安装节点

本地开发调试：

```bash
cd n8n-nodes-yunzhijia
npm install --ignore-scripts   # n8n-workflow 仅作类型/运行时依赖
npm run build                  # tsc 编译 + 复制图标资源到 dist
npm link                       # 全局链接
cd ~/.n8n/custom
npm link n8n-nodes-yunzhijia   # 链接到 n8n 自定义节点目录
```

启动 n8n 后即可在节点面板搜索 “Yunzhijia”。发布到 npm 后可通过 n8n 的 “Community Nodes” 直接安装。

## 配置凭据（Credentials）

新建 **Yunzhijia CLI Account** 凭据：

| 字段 | 说明 |
|------|------|
| Profile | CLI 凭据/配置隔离空间，对应 `yzj-cli --profile <name>`，默认 `default`。需先用该 profile 完成 `auth login`。 |
| Endpoint | 可选，覆盖 API 端点（`--endpoint`，仅 HTTPS）。留空用 CLI 默认端点。 |
| Binary Path | 可选。留空时自动通过 `npm root -g` 定位 `@yunzhijia/cli`，或回退 PATH 中的 `yzj-cli`。Windows 上若自动定位失败，填 `yzj-cli.cmd` 或绝对路径。 |

## 支持的资源与操作

| Resource | 主要 Operation |
|----------|----------------|
| Contact | searchUser / getUser / getDept / whoami |
| IM | sendMessage / recallMessage / listMessages / searchMessages / recentGroups / searchGroups / listGroupMembers |
| File | upload / download |
| Doc | workspaceList / list / get / create / folderCreate / write / search / blockList / download / delete |
| Sheet | create / get / tableGet / recordList / recordCreate / recordUpdate / recordDelete |
| Calendar | eventList / eventGet / eventCreate / eventUpdate / eventParticipants / roomFind / eventDelete |
| Approval | flowList / flowGet |
| Attendance | recordList |
| Workreport | reportList / reportGet / templateList / templateGet / reportSubmit |
| Lightcloud | appList / formList / formSchema / recordList |

通用参数：

- **JQ Filter**：对读命令输出做 `--jq` 过滤（如 `.data.list[].id`）。写命令不支持，会报错。
- **Debug**：追加 `--debug`，CLI 调试信息写入 stderr。

## 输出

节点输出为 CLI 成功信封的 `data` 字段（`{ success, identity, data }` 中的 `data`）：

- get 类为对象；list 类为 `{ list: [...], count, more, total, pageToken, ... }`。
- 失败时抛出 `NodeOperationError`，消息包含 `resource.operation`、CLI 错误 message/hint、errorCode 与 stderr，并按退出码给出下一步提示（如退出码 3 → 重新 `auth login`）。

## 危险操作确认

`doc delete`、`sheet record delete`、`calendar event delete` 等不可逆操作，需在节点中开启 **Confirm (--yes)** 才会追加 `--yes` 执行；否则 CLI 以退出码 10 拦截且不发起任何请求。

## 调用示例

> 每个示例给出「节点配置」与其「等价的 `yzj-cli` 命令」，便于对照 CLI 文档排查。所有 ID（openId / groupId / 文档 ID / table-id 等）都应来自上游查询节点的输出，**不要手写编造**。

### Contact 通讯录

- 搜索同事：Resource=`Contact`, Operation=`Search User`, Keyword=`张三`
  - 等价：`yzj-cli contact user search --keyword "张三"`
  - 只取 openId：填 JQ Filter=`.data.list[].openId`
- 用户详情：Operation=`Get User`, Open IDs=`id1,id2` → `contact user get --open-id id1 --open-id id2`
- 当前登录人：Operation=`Who Am I` → `yzj-cli whoami`

### IM 消息

- 发群文本：Resource=`IM`, Operation=`Send Message`, Message Type=`Text`, Group ID=`<GROUP_ID>`, Content=`构建完成`
  - 等价：`yzj-cli im message send --group-id <GROUP_ID> --msg-type text --content "构建完成"`
- 私聊：把目标改填 To Open ID=`<OPEN_ID>`（不要与 @ 提醒同时用）
- @ 成员 / @ 全员：Content 内含 `@张三` / `@all`，并填 At Open IDs / 勾选 At All
- 发文件：先用 File→Upload 拿 `fileId`，再 Message Type=`File`, File ID=`<FILE_ID>`（不填 Content）
- 找 groupId：Operation=`Recent Groups`, Limit=`20` → `im group recent --limit 20 --page 1`
- 历史消息：Operation=`List Messages`, Group ID + List Type=`Newest` + Limit

### File 文件

- 上传：Resource=`File`, Operation=`Upload`, Local File Path=`/data/report.pdf`
  - 等价：`yzj-cli file upload --file /data/report.pdf`（返回 `fileId`）
- 下载：Operation=`Download`, File ID=`<FILE_ID>`, Output Path=`/tmp/report.pdf`, 可勾选 Overwrite

### Doc 知识库与文档

- 列知识库：Resource=`Doc`, Operation=`List Workspaces`（可用 Workspace Type 过滤）→ `doc workspace list`
- 浏览节点：Operation=`List Nodes`, Workspace=`<KB_ID>`（+ Parent ID）
- 建文档并写入：`Create Document`(Workspace, Title) → 取返回的 `DOC_ID` → `Write Content`(Document ID, Content, Mode=`overwrite`/`append`)
- 搜索：Operation=`Search`, Keyword=`关键词`（Workspace 可选）
- 下载 Office/HTML：Operation=`Download`, Document ID=`<DOC_ID>`

### Sheet 多维表格

- 表结构：Resource=`Sheet`, Operation=`Get Schema`, Document ID=`<DOC_ID>`, 勾选 Lite
  - 等价：`yzj-cli sheet get --id <DOC_ID> --lite`（用 `sheets[].id` 作 table-id）
- 查记录：Operation=`List Records`, Document ID + Table ID（+ Filter JSON / Text Value）
- 新增记录：Operation=`Create Records`, Records=`[{"fields":{"标题":"示例"}}]`
- 更新/删除：`Update Records` / `Delete Records`（删除需勾选 Confirm）

### Calendar 日历

- 今日日程：Resource=`Calendar`, Operation=`List Events`, Start=End=`2026-12-09`
- 建日程：Operation=`Create Event`, Title/Start/End（`2026-12-09T10:00:00`）+ Attendee / Organizer Open IDs
- 找会议室：Operation=`Find Rooms`, Start/End（+ Open ID）
- 参会人 / 详情：`Participants` / `Get Event`（Event ID）

### Approval 审批

- 我的待办：Resource=`Approval`, Operation=`List Flows`, Type=`Todo` → `approval flow list --type todo`
- 单据详情：Operation=`Get Flow`, Form Def ID + Form Inst ID（从上一步列表取）

### Attendance 考勤

- 本人打卡：Resource=`Attendance`, Operation=`List Records`（缺省当天；可填 Start/End）
- 团队成员：填 Open IDs（逗号分隔，最多 100，须有考勤管理权限）

### Workreport 工作汇报

- 我提交的：Resource=`Workreport`, Operation=`List Reports`；我收到的：Type=`notifiedOrCcToMe`
- 取正文：Operation=`Get Reports`, Report IDs=`r1,r2`（最多 50）
- 提交汇报链路：`List Templates` → `Get Template`(Form Code ID) 拿控件 codeId → `Submit Report`(Form Def ID + Widget Value JSON)

### Lightcloud 轻云

- 查询链路：Resource=`Lightcloud`, `List Apps` → `List Forms`(Lightcloud App ID) → `Form Schema`(Form Code ID) → `List Records`(App ID + Form Code ID，可加 Keyword/Start/End)

## 典型工作流

> 截图为占位，实际使用时把图片放到仓库 `docs/` 目录并替换路径。

**1) 每日晨报推送到群**

```
Schedule Trigger（每天 08:30）
  → Yunzhijia · Calendar · List Events（今日日程）
  → Yunzhijia · Workreport · List Reports（昨日汇报，可选）
  → Set / Code（拼装 Markdown 文本）
  → Yunzhijia · IM · Send Message（Message Type=md, Group ID=<群>）
```

![workflow-daily-report](./docs/workflow-daily-report.png)

**2) 轻云表单数据同步到多维表格**

```
Webhook / Schedule Trigger
  → Yunzhijia · Lightcloud · List Records（取源数据）
  → Loop Over Items（逐条）
  → Yunzhijia · Sheet · Create Records（Document ID + Table ID + Records）
```

![workflow-lightcloud-to-sheet](./docs/workflow-lightcloud-to-sheet.png)

**3) 审批待办提醒**

```
Schedule Trigger（每小时）
  → Yunzhijia · Approval · List Flows（Type=todo）
  → IF（list 非空）
  → Yunzhijia · IM · Send Message（@ 相关人，附单据 webUrl）
```

![workflow-approval-reminder](./docs/workflow-approval-reminder.png)

## 项目结构

```
credentials/YunzhijiaCli.credentials.ts   # 凭据（profile/endpoint/binaryPath）
nodes/Yunzhijia/Yunzhijia.node.ts         # 节点定义与 execute
nodes/Yunzhijia/commandBuilder.ts         # resource+operation → CLI 参数数组
nodes/Yunzhijia/cliRunner.ts              # 跨平台 spawn 执行 + JSON 信封/错误解析
nodes/Yunzhijia/propertiesPart1.ts        # contact/im/file/doc 属性
nodes/Yunzhijia/propertiesPart2.ts        # sheet/calendar/approval/attendance/workreport/lightcloud 属性
nodes/Yunzhijia/yunzhijia.svg             # 节点图标
scripts/copy-assets.js                    # 构建后复制图标等资源到 dist
```

## 扩展

新增操作只需两步：

1. 在对应 `propertiesPartX.ts` 中增加 operation 选项与其参数字段（用 `displayOptions` 限定 resource/operation）。
2. 在 `commandBuilder.ts` 的对应 `case` 中把参数拼装成 `yzj-cli` 子命令数组。

命令与参数以 `yzj-cli <command> --help` 输出为准。

## 故障排查

### 进程退出码对照

节点在报错信息中会带出对应 hint：

| 退出码 | 含义 | 处理 |
|--------|------|------|
| 0 | 成功 | 读取输出 `data` |
| 1 | API 业务错误 | 看 message/hint；`subtype=rate_limit` 时降频稍后重试 |
| 2 | 参数校验 / `--jq` 解析错误 | 修正节点参数或 JQ Filter |
| 3 | 认证 / 授权 / 配置错误 | 重新 `yzj-cli --profile <profile> auth login` |
| 4 | 网络错误（连接/超时/4xx/5xx） | 检查网络后重试 |
| 5 | CLI 内部错误 | 上报，不建议重试 |
| 10 | 需 `--yes` 确认（未发起请求） | 开启节点的 **Confirm (--yes)** |

### 常见 errorCode

| errorCode | 含义 | 处理 |
|-----------|------|------|
| 10000400 | accessToken 无效或过期 | 重新登录 |
| 10000429 | 触发后端流控 | 降低调用频率，稍后重试 |
| 43001 | 无权限访问该资源 | 检查应用是否具备对应 API 权限 |
| 93001 | 凭据无效 | 确认凭据后重新登录 |

### 常见问题

- **找不到 yzj-cli / spawn 失败**：确认已在运行 n8n 的机器上 `npm install -g @yunzhijia/cli`；Windows 若自动定位失败，在凭据 Binary Path 填 `yzj-cli.cmd` 或其绝对路径。
- **始终退出码 3（认证失败）**：n8n 进程的系统用户与执行 `auth login` 的用户不是同一个（OS 密钥链按用户隔离）。请用同一系统用户登录，或以该用户身份运行 n8n。
- **无头 / 容器环境无法弹浏览器**：用 `yzj-cli auth login --device` 设备码登录，把授权链接转发给有浏览器的设备完成授权。
- **中文或特殊字符内容**：节点用参数数组执行，无需手动转义，直接填原文即可。
- **JQ Filter 报退出码 2**：表达式语法错误；先清空 JQ Filter 查看原始 `data` 结构，再重写表达式。
- **写命令传了 JQ Filter 报错**：`--jq` 仅读命令支持，写操作请留空。

## 许可

MIT
