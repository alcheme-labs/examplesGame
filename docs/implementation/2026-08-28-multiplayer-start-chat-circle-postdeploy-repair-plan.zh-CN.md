# 多人启动、游戏内聊天与 Circle 提名修复方案

日期：2026-08-28
状态：`game_vertical_verified_real_alcheme_postdeploy_pending`
实施仓库：`/Users/taiyi/Desktop/Project/Future/Game`
当前生产基线：`4484d3e6b78a216941716c0af541aa1791c1ef2f`
目标 Circle：`247`

实施结果（2026-08-28）：Game 代码、协议、UI 和测试夹具已按本计划完成；本地双浏览器正向/未授权反向流程、桌面/竖屏/横屏可视检查、全量测试、发布检查、类型检查和构建均通过。当前证据闭合到 Game 提交 SourceMaterial 回执为止；真实 Alcheme Reviewer 接纳、Manager 创建 Draft、fresh readback `draftPostId`/`used_in_draft` 必须在本版本获得推送/部署授权后，以两个真实钱包和新房间完成。本状态不表示已推送、已部署或真实 Draft 已生成。Alcheme 仓库与 Nginx 未修改。

## 1. 唯一目标与完成口径

本次只修复一条可演示的产品纵向（`WIP = 1`）：

> 两名玩家进入同一房间并 Ready，房主点击一次“开始游戏”，另一名玩家自动进入同一场房主权威战局；游戏内左侧只显示不遮挡操作的精简聊天流，点击聊天入口才打开临时输入层；局末由玩家人工选择已授权的消息并提交为 Circle 247 SourceMaterial，随后继续使用 Alcheme 现有 Reviewer/Manager 流程创建 Draft。

只有以下条件全部满足，才报告修复完成：

1. 进入多人页后，钱包状态、贡献授权和主要动作顺序清楚：未连接时唯一主动作是 Connect Phantom；连接成功后 Create/Join 才成为主动作，邀请中的房间号始终保留。
2. 两个隔离设备/浏览器、两个钱包、一个新房间；房主切后台分享邀请不会删除房间，返回前台后大厅自动恢复连接，不要求重新输入房间号或手动 Join。
3. 两人 Ready 后，只有房主出现明确可点击的“开始游戏”；成员显示“等待房主开始”。
4. 房主只点击一次，双方自动进入同一 `runId + stageId` 的战局；成员不再自行点击隐藏按钮或调试接口启动。
5. 成员移动进入房主 simulation，双方看到相同玩家、敌人、目标和收益。
6. 游戏中聊天记录默认位于左侧精简区域，不覆盖中央战斗、目标提示或移动/动作控件；输入层默认关闭。
7. 点击聊天入口后才出现临时输入层；发送成功后关闭，发送失败时保留原文字并允许重试，取消后回到游戏。
8. 未授权贡献的玩家仍可正常聊天；贡献选择在入房前确定并在本房间 session 内锁定；已授权玩家不再出现 `contribution_grant_capability_required`。
9. 不自动提交整局聊天。胜利或失败的局末总结只提供“整理本局讨论”入口；玩家进入 review、人工勾选并明确确认后才提交。
10. Game 返回真实 SourceMaterial ID、Circle `247` 和 lifecycle 后，页面保留回执并明确显示“下一步：在 Alcheme Circle 247 审核并创建 Draft”，同时支持复制 ID。
11. Alcheme Reviewer 接纳来源、Manager 创建 Draft，并在新页面回读对应 `draftPostId`/`used_in_draft`。Game 不生成 Draft。
12. focused tests、真实双浏览器 E2E、全量测试、构建、发布检查和逐步骤桌面/手机截图检查全部通过。

## 2. 当前调用链与缺失边

当前链路：

```text
两个玩家 Join -> WebSocket presence/ready
                -> 每个浏览器各自调用 startRun()       [错误：没有房主统一启动]
                -> 完整聊天表单常驻绝对定位层           [错误：覆盖游戏]
                -> contributionGrant + 无 room capability [错误：聊天会话被拒绝]
                -> 手动勾选 envelopeId
                -> Game 受保护接口
                -> Alcheme SourceMaterial
                -> Reviewer/Manager/Draft
```

修复后的最小链路：

```text
房主/成员 Join -> WebSocket connected -> 双方 Ready
-> 房主点击 Start -> host-only run-start -> 双方同一 runId/stageId
-> 房主权威 gameplay snapshot
-> 左侧精简聊天 + 按需输入层
-> Communication room(sourceMaterialSubmission=true)
-> 每个作者独立 contribution grant
-> 局末人工选择 envelopeId
-> Game server 校验成员/固定 Circle 247/私有 sidecar
-> SourceMaterial 回执
-> Alcheme Reviewer/Manager 创建 Draft并回读
```

已确认的五个缺失边：

| 缺失边 | 当前原因 | 最小修复 |
| --- | --- | --- |
| Ready -> 同一局启动 | 协议没有明确的 run-start；现有 E2E 在每个页面直接调用 `startRun()`，绕过了产品入口。 | 新增一个 host-only `run-start` 消息；房主一次点击，成员收到后自动进入游戏。 |
| 游戏聊天 -> 不遮挡 HUD | 完整 form 在 game 模式下 `position:absolute; z-index:42`，且始终可见。 | 同一 DOM 切换 compact/composer/review 三种显示；不新增通用 UI 框架。 |
| 授权消息 -> 可提名 SourceMaterial | Game 创建 contribution grant，但 resolve/join Communication room 时未请求 `sourceMaterialSubmission` capability。 | Game 在房间解析时声明 room capability；作者 grant 仍保持逐玩家可选。 |
| 分享邀请 -> 返回大厅 | WebSocket 在手机后台可能断开，现有产品要求用户回来后再点 Join。 | 仅在 lobby/summary 做一次有界的前台自动重连；战斗中仍 fail closed，不做断点恢复。 |
| SourceMaterial 回执 -> Alcheme 下一步 | 当前只显示技术回执，没有明确告诉演示者下一步在哪里审核、何时 Draft 才真正存在。 | 成功态保留回执、支持复制 ID，并显示 Reviewer -> Manager -> fresh readback 的明确下一动作。 |

需求与验收映射：

| Requirement | 对应完成条件 |
| --- | --- |
| R1 入房与分享可用 | 条件 1-2：钱包/入房顺序明确、切后台分享、回前台自动恢复。 |
| R2 房主统一启动 | 条件 3-5：仅房主一次启动、双方同一局、权威同步。 |
| R3 游戏聊天可用且不遮挡 | 条件 6-7：精简流、按需输入、失败不丢字、三种尺寸可玩。 |
| R4 人工贡献授权与提交 | 条件 8-10：聊天不被 grant 阻断，不自动提交，人工选择返回真实回执和下一动作。 |
| R5 Alcheme Draft 边界 | 条件 11：Alcheme 审核、创建并 fresh readback；Game 不生成 Draft。 |
| R6 发布质量 | 条件 12：测试、构建、发布和逐步骤可视检查全部通过。 |

## 3. 权威与数据边界

| 状态/效果 | 唯一 owner | 本次规则 |
| --- | --- | --- |
| 房间成员和 host 角色 | 现有 `thinAppServer` + realtime ticket | 不新建房间表或第二份角色状态。 |
| 在线 presence、ready 转发 | 现有 Game WebSocket | gateway 只校验/转发，不运行游戏。 |
| lobby 前台恢复 | 当前页面内的 roomId + canonical server membership | 只重取 ticket/transport；不创建第二份房间或角色状态。 |
| 启动权限 | 房主角色 + 双方 connected/ready | 只有 canonical host 可发布 `run-start`。 |
| `runId/stageId` | 房主创建，成员只接受 host 消息 | 同一 `run-start` 最多应用一次。 |
| 战斗世界 | 房主浏览器 | 成员只发送 input、应用 host snapshot。 |
| 聊天正文和 envelope | Alcheme Communication | Game 不复制聊天数据库。 |
| 消息贡献同意 | 每个消息作者的 Communication session grant | room capability 不是用户同意；未授权消息不得成为 SourceMaterial。 |
| SourceMaterial/lifecycle | Alcheme | Game 只提交人工选择的 envelope，并显示真实回执。 |
| Draft | Alcheme Reviewer/Manager | Game 不自动创建、接受或缓存 Draft。 |

## 4. 关键不变量与风险

### 4.1 启动与并发（中风险）

- 成员不能发送 `run-start`；gateway 收到即关闭为 scope violation。
- 房主只有在至少两名 connected 玩家全部 ready、transport connected 时才能启动。
- 点击后立即锁定按钮；同一 `runId` 的重复消息不得重启场景。
- `run-start` 固定携带 `runId`、`stageId`、`startedAt`；成员必须使用该 stage，不读取自己的旧选择。
- 发布失败时双方留在 lobby，并显示可重试错误；不能房主已开始、成员仍停留大厅。
- 本次不增加服务端 phase 持久化，不支持战斗中途新成员加入或无缝恢复。
- host 修改关卡的入口在 host 自己 Ready 后锁定；要改关卡必须先取消 host Ready，避免“已准备”后仍悄悄换关。
- Start 点击后房主显示“正在启动”，成员显示“房主正在启动”；只有双方切入 game 后才显示 combat HUD。

### 4.2 授权与隐私（中风险）

- Communication room 始终声明它“具备” SourceMaterial 提交能力；这不代表任何玩家已经同意贡献。
- 每个玩家是否授权仍由现有勾选项和一次 session grant 决定；不增加每消息钱包签名。
- 授权开关默认关闭，必须在 Create/Join 前选择；成功入房后显示“本局已授权/未授权”并锁定，避免开关看似改变但既有 session 实际未改变。
- 未授权玩家的消息可以发送和显示，但 Alcheme 必须拒绝其 SourceMaterial 提交。
- Game 请求只携带 `roomId + envelopeIds`；Circle、appId、roomKey、submitter 和 lifecycle 继续由服务端派生。
- 不在聊天流展示完整钱包、claim、session token 或私有 sidecar 地址。
- 不自动批量提交聊天，不因“局末”事件产生任何 SourceMaterial 写入。

### 4.3 UI 与可玩性（标准风险）

- 游戏默认只显示最近 4-6 条精简消息；无 checkbox、SourceMaterial 回执和大标题。
- 桌面/横屏精简流固定在左侧安全区，建议宽度不超过视口 `28%`、高度不超过 `24vh`；竖屏位于左上安全区，不覆盖左下摇杆、右下动作键和顶部中央目标。
- 输入层只有点击聊天入口或聊天记录区后才显示；使用一个居中的紧凑 composer，而不是重新展开完整聊天面板。
- 输入聚焦时屏蔽本地移动/快捷键输入；多人 simulation 不暂停。
- failed 状态禁用发送并显示“重试”，不再让用户对失败连接继续输入。
- 消息勾选、授权说明和 SourceMaterial 回执只出现在局末 review，不进入常驻游戏 HUD。
- composer 使用明确的“发送/取消”，触摸目标不小于 44px；打开后聚焦输入，关闭后焦点回到聊天入口，Esc 可取消。
- 发送前不清空 input；只有 Alcheme 返回成功后才清空并关闭。失败时保留原文、显示原因和重试动作。
- compact 消息更新只在消息/状态真正变化时更新 DOM，避免每 900ms 重建 `aria-live` 区域造成重复朗读。

## 5. 最小代码改动

### Phase 1：房主一次启动

1. 先补 lobby 前台恢复：保留当前 roomId，页面重新 visible 时显示“正在重新连接”，用现有 player session 重取 ticket；成功恢复原 canonical role，房间过期则清楚提示创建新房间。只做有界重试，不做战斗恢复平台。
2. 在现有 `protocol.ts` 增加唯一必要的 `run-start` message：`runId/stageId/startedAt`。
3. 在 `gameRealtimeGateway.ts` 允许 host 发布、拒绝 member 发布；沿用 canonical sender，不新增 server phase。
4. 在 `GameScene` 增加一个有幂等保护的 `startCoopRun()`：
   - host 校验 launch-ready；
   - 发布 `run-start` 成功后本地开始；
   - member 收到 host 消息后设置 stage 并自动开始；
   - 重复 `runId` 忽略。
5. `main.ts`：
   - Start 按钮移动到 Ready 控件附近；
   - 只对 host 显示；
   - member 显示等待文案；
   - host Ready 后锁定 stage，并显示取消 host Ready 后可修改；
   - Start 的 pending/success/failure 状态都有可见反馈；
   - 点击调用 `startCoopRun()`，不再直接调用通用 debug `startRun()`。
6. 改写双浏览器测试：只点击 host 的产品按钮，禁止在 member 页面执行 `window.__orbitalFoundry.startRun()`。

退出门：手机分享返回后自动恢复；一次 host 点击后两端 `phase=combat`、`runId/stageId` 相同，并完成一次成员 input -> host snapshot -> 双端 readback。

### Phase 2：游戏内精简聊天

1. 复用现有 `#alcheme-chat-form` 内容，不引入新的 chat store、drawer framework 或 modal framework。
2. 增加轻量 UI state：`compact | composer | review`：
   - multiplayer lobby 可显示正常聊天；
   - game 默认 compact；
   - 点击聊天入口进入 composer；
   - summary 点击“整理本局讨论”进入 review。
3. compact 只渲染最近消息、发送人短名和连接状态；checkbox、钱包、贡献预览、回执仅在 review 渲染。
4. composer 只包含标题、单行/短文本输入、发送和取消；成功关闭，失败保留文字，取消后恢复游戏控制。
5. 调整 CSS safe area，并对 desktop、390x844、844x390 检查关键区域的 bounding box。
6. failed 状态禁用输入并提供只重连 Alcheme text 的动作；不能断开 gameplay room。原始错误码进入可展开诊断，不占据游戏中央。

退出门：游戏默认截图中 composer 隐藏，聊天流不覆盖核心战斗/HUD/控制；点击、输入、发送、关闭后消息在双方精简流出现。

### Phase 3：贡献 capability 与局末人工提名

1. Game 的 text/voice 两条 `joinExternalRoom` 路径都请求：

   ```ts
   metadata: { capabilities: { sourceMaterialSubmission: true } }
   ```

   防止先建立的共享 Communication room 缺少 capability；不修改 SDK 或 Alcheme。
2. contribution grant 继续只在该作者入房前勾选同意时附加；未勾选时使用普通聊天 session。入房后锁定本局授权显示，离房后才允许改变下一局选择。
3. 胜利、失败和放弃进入 summary 时只显示“整理本局讨论”，不会自动打开 review 或发请求。
4. 局末 review 展示消息、作者和贡献授权说明；Game 不预判作者 grant，提交时由 Alcheme 权威接受或返回具体未授权错误。
5. 主按钮必须写明“提交 N 条消息到 Circle 247 审核”；只有点击它才调用现有 `/api/community/message-source-materials`。
6. 显示每条真实 `sourceMaterialId/envelopeId/circleId/lifecycleStatus` 和部分失败；不把按钮或文案称为“生成 Draft”。
7. 成功后保留回执并提供“复制 SourceMaterial IDs”；紧邻显示下一步 Reviewer -> Manager -> Draft -> fresh readback。离开 summary 前不能把成功回执替换成泛化的“成功”。

退出门：

- 未勾选授权：聊天成功，提名该作者消息得到明确未授权结果；
- 勾选授权并使用新房间：聊天成功，无 `contribution_grant_capability_required`；
- 人工选择两条已授权消息：返回两个独立 SourceMaterial ID；没有局末自动提交请求。

### Phase 4：回归、发布与真实演练

1. focused protocol/gateway/chat/SourceMaterial tests。
2. 双浏览器完整产品流 E2E，不使用 debug start 绕过 UI。
3. 全量 `npm test`、`test:release`、typecheck、build、`git diff --check`。
4. 使用 Web Game Playwright client 检查 gameplay 文本状态，并实际打开 desktop/portrait/landscape 截图。
5. 通过现有 `ops/release-demo.sh` 发布 Game；不修改 Nginx 或 Alcheme。
6. 发布后必须创建新房间，使用两个真实钱包走一次完整路径。
7. 记录 SourceMaterial IDs，在 Alcheme 由现有 Reviewer/Manager 完成 Draft，并 fresh readback。

退出门：第 1 节 12 项全部满足，形成一个合并证据包。

## 6. 测试矩阵

| 场景 | 必须证明 |
| --- | --- |
| host start | 双方 ready；仅 host 有 Start；一次点击双方进入同一局。 |
| background share | host lobby socket 断开后房间仍在；页面回前台自动恢复 canonical host，无手动 Join。 |
| stage lock | host ready 后不能悄悄换关；取消 host ready 后才恢复选择。 |
| member spoof | member `run-start` 被 gateway 拒绝。 |
| duplicate start | 同一 runId 重放不会重启或清空战局。 |
| publish failure | host/member 都不产生分裂启动。 |
| chat compact | 默认 composer/checkbox/receipts 不可见；最近消息可滚动。 |
| chat compose | 点击才打开，发送/取消关闭，输入时不触发游戏移动。 |
| send failure | 失败后输入原文仍在，composer 不关闭，可重试。 |
| mobile layout | 不覆盖摇杆、动作键、目标和中央战斗安全区。 |
| consent timing | 入房前可选、入房后锁定且状态可见；开关不会产生“看似生效、session 未变”的假象。 |
| no consent | 可以聊天；该作者消息不可提名。 |
| consent | 新房间 capability + grant 建立成功。 |
| manual only | 未点击局末确认时，SourceMaterial endpoint 调用次数为 0。 |
| selected submit | 两条 envelope 对应两个真实回执；重复提交由 Alcheme 幂等。 |
| handoff | 回执保留并可复制，页面明确指出 Circle 247 Reviewer/Manager 的下一步。 |
| Draft boundary | Game 不调用 Draft API；Alcheme 页面完成并回读 Draft。 |

E2E 必须删除或禁止以下绕过方式：

```text
hostPage.evaluate("window.__orbitalFoundry.startRun()")
guestPage.evaluate("window.__orbitalFoundry.startRun()")
```

测试只能通过玩家可见按钮和收到的 host `run-start` 完成启动。

## 7. 迁移、回滚与一致性

- 无数据库 migration；无 Alcheme schema/code change。
- 协议增加一个同版本部署的消息类型；客户端由 hashed asset 同步发布，不维持长期双版本兼容层。
- 发布前后都必须使用新房间；旧 Communication room 可能已经固化为无 capability，不作为验收对象。
- Game 发布失败由现有 release symlink 自动回滚到上一 SHA。
- 已成功写入 Alcheme 的 SourceMaterial 不随 Game 回滚删除；演练使用新 envelope，并记录 ID 防止重复操作。
- SourceMaterial 提交继续以 `originType + envelopeId` 为权威幂等边界。

## 8. 最小设计与明确非目标

本次允许的新行为只有：

1. 一个有真实生产者/消费者的 `run-start` 协议消息；
2. 一个局部聊天显示状态 `compact/composer/review`；
3. 在现有 Communication join 输入中声明一个已有 capability。
4. 一个基于现有 roomId/session 的 lobby 前台恢复动作；不新建重连服务或持久状态。

明确不做：

- 不增加服务端 ready/phase/run 数据库；
- 只做 lobby/summary 的有界前台恢复；不做战斗中自动重连、host migration 或断点恢复；
- 不做新的聊天后端、聊天数据库、通用弹窗框架或 UI 重构；
- 不自动上传全部聊天，不做 AI 自动选句；
- 不在 Game 创建/接受 Draft，不增加 Draft 状态 proxy/cache；
- 不修改 Alcheme、Nginx、Circle 247 配置或 Reviewer/Manager 逻辑；
- 不改语音、好友、公会、匹配或核心战斗玩法。

## 9. 新抽象门、证明饱和与复杂度触发器

### 新抽象门

`run-start` 有房主按钮这一真实生产者、成员自动启动这一真实消费者、现有 WebSocket/gateway 这一权威边界，并由真实 E2E 证明；因此必要。lobby 前台恢复复用当前 roomId、player session 和 ticket route，移除后“分享邀请”验收会再次失败，因此必要，但不得扩展为战斗恢复平台。聊天状态只留在现有页面组件内，不升级为通用框架。

### 证明饱和

一旦以下证据同时成立，立即进入真实生产演练，不再追加同类 helper/validator/test：

- host-only 一次启动双端通过；
- gameplay compact chat 三种尺寸截图通过；
- consent/no-consent 与手动 SourceMaterial 正负用例通过；
- full/release/build 通过。

### 复杂度触发器

出现以下任一情况立即暂停并回到现有 owner 简化：

- 为启动新增第二个 room/phase owner；
- 为聊天新增独立 store、router 或 modal framework；
- 为 SourceMaterial 新增 Game 持久状态、自动任务或 Draft proxy；
- 单元测试继续增加，但真实 host 按钮 E2E 仍未通过；
- Game 与 Alcheme 同时修改才能解释同一个 capability 问题。

## 10. 执行条件审查

当前具备本地执行条件：

- 当前 Game 代码、WebSocket gateway、player session、Communication adapter、SourceMaterial gateway 和发布脚本均已存在；
- 缺失 capability 可由 Game 已有 SDK 输入修复，不需要 Alcheme 改造；
- `run-start` 可复用现有协议编码、gateway role gate 和 WebSocket transport；
- UI 可复用现有聊天 DOM，不需要新依赖；
- 当前唯一未跟踪文件 `scripts/debug-chat-demo-gap.mjs` 属于用户，不纳入或修改。

生产最终闭环仍需要：

- 用户授权推送/部署新的 Game SHA；
- 两个真实钱包/设备；
- Circle 247 现有 Reviewer 与 Manager 账号完成手动审核和 Draft；
- 新房间与新消息，不能复用本次失败房间。

## 11. 按真实用户动作推演

| 步骤 | 房主看到/操作 | 成员看到/操作 | 下一步是否明确 | 失败恢复 |
| --- | --- | --- | --- | --- |
| 1 进入多人 | 未连接时主按钮为 Connect Phantom；连接后显示贡献授权和 Create Room | 邀请进入时房间号已填；先 Connect Phantom，成功后 Join Room 成为主按钮 | 是；每一时刻只有一个主动作 | 钱包失败保留邀请房间号，重试后无需重新填写 |
| 2 创建和分享 | 创建成功后突出 Copy Invite；切后台发送，回来显示“正在重新连接/已恢复” | — | 是；等待成员加入 | 房间过期明确提示创建新房间，不显示技术 404 |
| 3 成员加入 | roster 出现成员和 online | Join 成功后看到房主和自己 | 是；双方点 Ready | 连接失败保留房间号并给重试 |
| 4 Ready | host Ready 后 stage 锁定；两人 Ready 后出现 Start Game | Ready 后显示“等待房主开始” | 是；只有房主启动 | 任一取消 Ready，Start 消失；host 取消 Ready 后 stage 解锁 |
| 5 启动 | 点一次，显示“正在启动”，自动进入战斗 | 显示“房主正在启动”，自动进入同一战斗 | 是；无第二个启动动作 | 发布失败双方仍在 lobby，不产生一端开局 |
| 6 战斗聊天默认态 | 左侧最近 4-6 条消息和 Chat 入口 | 同样 | 是；继续游戏或打开聊天 | text 失败只显示小状态和 Retry，不遮挡 gameplay |
| 7 输入消息 | 点击 Chat，中央出现紧凑 composer；发送或取消 | 同样 | 是 | 发送失败保留输入，成功后 composer 关闭并回到游戏 |
| 8 局末总结 | 奖励/结果旁显示“整理本局讨论” | 同样可查看；演示由房主统一提名 | 是；不会自动提交 | 无消息时按钮说明“本局暂无讨论”，仍可返回大厅 |
| 9 人工 review | 看到消息作者，勾选后按钮写明数量和 Circle 247 | — | 是；明确是提交审核，不是生成 Draft | 部分失败逐条保留成功 ID 和失败原因 |
| 10 SourceMaterial 成功 | 回执、复制 IDs、“下一步到 Alcheme Circle 247 审核” | — | 是 | 页面保留回执直到离开 summary |
| 11 Alcheme | Reviewer 接受 IDs；Manager 创建 Draft；新页面回读 | — | 是；Draft 真正存在于此步后 | 任一步失败都不能在 Game 宣称 Draft 已创建 |

这条推演中的每一个“下一步”都必须在实现后的截图和双浏览器 E2E 中出现；不能只靠测试脚本知道该调用哪个函数。

`next_exact_action`：取得 Game 推送/部署授权后发布当前版本；用两个真实钱包打开房主实际复制的邀请码，创建新房间并完成双方 Ready、房主一次 Start、同局聊天和人工提名；记录真实 SourceMaterial IDs，再由 Circle 247 Reviewer 接纳、Manager 创建 Draft，并在新页面回读对应 `draftPostId` 与两条 `used_in_draft`。任一真实回读缺失，都只报告 Game 纵向有效，不报告端到端 Draft 闭环。
