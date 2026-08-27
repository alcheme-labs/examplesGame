# 双玩家联机聊天到 Circle Draft 最小修复方案

日期：2026-08-27
状态：`implemented_local`（Game 本地纵向与双浏览器验收已完成；生产 ingress `101`、真实 Alcheme Reviewer/Manager/Draft fresh readback 尚未完成）
主仓库：`/Users/taiyi/Desktop/Project/Future/Game`
目标 Circle：`247`

执行边界（2026-08-27）：Game 代码、focused/full tests、构建、桌面/手机/横屏双浏览器纵向已经完成；未修改 Alcheme 代码/数据或 Nginx，未发布生产。当前不能把 mock sidecar 的两个 `submitted` 回执表述为真实 Circle Draft 闭环。

## 1. 唯一目标与完成口径

本次只完成一条可现场重复的纵向链（`WIP = 1`）：

> 两个不同钱包玩家用同一个房间号进入生产 Game，在同一房主权威战局中看到彼此并同步移动；两人在游戏过程中双向聊天；选择两条真实聊天消息，提交为 Circle `247` 的两个独立 SourceMaterial；随后在 Alcheme 使用现有 Reviewer/Manager 流程接受来源并创建 Draft，最后回读两个来源具有同一个 `draftPostId` 且为 `used_in_draft`。

只有以下条件全部满足，才报告“演示链路已修复”：

1. 两个隔离浏览器/设备、两个钱包、一个真实房间号；双方都看到两名真实玩家和 realtime `connected`。
2. 成员移动由房主接收，房主 snapshot 在双方显示；连续实际游玩至少 2 分钟，不再各自运行一份单机状态，也不再产生 gameplay Communication `429`。
3. realtime 断开时双方停止多人推进并明确返回 lobby/提示重进，不能静默继续各玩各的。本次不实现战斗中无缝重连。
4. 两人各发送至少一条聊天消息，双方在 lobby 和 game 模式都能看到消息、作者和连接/失败状态。
5. Game 一次提交返回两个不同 SourceMaterial ID，并显示各自 `envelopeId`、作者、Circle `247` 和 API 返回的 lifecycle。
6. Alcheme Reviewer 接受两个来源；Circle Manager 创建一个 Draft；全新 Alcheme 页面按两个 SourceMaterial ID 回读相同 `draftPostId` 和两个 `used_in_draft`。
7. focused tests、双浏览器 E2E、全量测试、构建、截图/文本状态检查和生产演练通过，无未解决 P0/P1。

Game 测试通过、SourceMaterial 接口返回成功或 Alcheme 按钮存在，都不能单独替代第 1-7 项的完整演示。

## 2. 当前问题与最小修复判断

| 当前问题 | 已确认原因 | 最小修复 |
| --- | --- | --- |
| 两人加入同一房间但各玩各的 | 20 Hz input、12 Hz snapshot 通过 Alcheme Communication 持久化/轮询，生产限流后停止；错误又被吞掉。 | 用 Game 自己的同源 WebSocket 转发 gameplay；断开立即 fail closed。 |
| 玩家身份/角色不能信任客户端 | 当前 gameplay message 带客户端自报 sender。 | ticket 绑定现有 player session、canonical room membership 和 host/member role；gateway 注入 sender。 |
| 聊天不连接 | `connectDemoVoiceRoom()` 失败会跳过 text join。 | text 与 voice 独立连接；voice disabled 不影响 text。 |
| 游戏中看不到聊天框 | 聊天 DOM 位于进入 game 后被隐藏的 prep screen。 | 把聊天移到 shell 级多人抽屉/浮层。 |
| SourceMaterial 按钮看似可用但链路不完整 | 浏览器当前只能请求未公开的 claim route，随后还会把材料发往公网 Alcheme；生产 SourceMaterial API 实际只在私有 sidecar 可用，单独公开 claim 仍会失败。 | claim 继续保持内部；复用现有 `alchemeCommunityGateway`，由受 player session 保护的 Game API 通过私有 `ALCHEME_API_BASE_URL` 完成提交并返回两个真实结果。 |
| Draft 演示不确定 | Alcheme 本地代码/测试已有 Reviewer -> Manager -> Draft 能力，但公网角色和按钮仍需预检。 | 开工前只读确认 Circle `247` 的账号/部署能力；不修改 Alcheme 代码。 |

## 3. 最小运行链路

```mermaid
flowchart LR
  A["玩家 A"] --> R["Game room/session 权威"]
  B["玩家 B"] --> R
  R --> T["一次性 realtime ticket"]
  T --> W["Game 同源 WebSocket"]
  W --> H["房主浏览器唯一 simulation"]
  H --> S["权威 snapshot"]
  S --> A
  S --> B
  A --> C["Alcheme 低频文字聊天"]
  B --> C
  C --> G["Game 受保护提交接口"]
  G --> P["Alcheme 私有 sidecar"]
  P --> M["两条消息 -> 两个 SourceMaterial"]
  M --> V["Reviewer 接受"]
  V --> D["Circle 247 Manager 创建 Draft"]
  D --> Q["fresh readback"]
```

生产 gameplay 不再经过 Alcheme Communication。Alcheme 只继续承担低频聊天、SourceMaterial、Reviewer、Draft 和权威回读。

## 4. 最小权威边界

| 状态/效果 | 唯一 owner | 本次实现方式 |
| --- | --- | --- |
| 房间成员、host/member | 现有 `thinAppServer` | 不新建第二份房间状态。 |
| 钱包会话 | 现有 `playerSessions` | 建立会话时签名一次，不要求每消息签名。 |
| room-scoped gameplay `peerId` | Game realtime gateway 从 canonical roomId + wallet 派生 | 不持久化新 peer 表；同房重连得到相同 ID，完整钱包不进入 gameplay message。 |
| socket presence | Game realtime gateway | 仅维护当前在线 socket，连接/断开时广播 presence。 |
| ready | 每名玩家声明，房主浏览器汇总 | 不把 ready/phase 新增到服务端房间状态；lobby 重进后重新 ready。 |
| 战斗 simulation、目标、敌人、收益、结果 | 房主浏览器 | 成员只发送 input；房主发送 snapshot/result。 |
| 聊天和 `envelopeId` | Alcheme Communication | 仅低频玩家消息，无 gameplay relay。 |
| SourceMaterial/lifecycle | Alcheme SourceMaterial API | Game 服务端只做无状态的受保护转发：生成 claim、调用私有 sidecar、返回真实结果；持久状态仍去 Alcheme 回读。 |
| Draft 与来源绑定 | Circle `247` Manager 经 Alcheme | Game 不创建、不接受、不推断 Draft。 |

这意味着本次**不实现**服务端 ready/phase、`roomRevision`、`presenceRevision`、房间持久化、战斗中无缝重连或 Game 端 SourceMaterial 状态缓存。

## 5. 最小安全与正确性约束

### 5.1 Realtime 认证

1. 浏览器使用已有 Bearer player session 调用 `POST /api/rooms/realtime-ticket`；该 route 要求精确同源 Origin，并验证钱包是当前 room member。
2. ticket 约 30 秒 TTL、一次消费，绑定 `roomId + wallet + role`。浏览器连接无凭证 URL `/api/rooms/realtime`，通过 `Sec-WebSocket-Protocol` 携带应用协议与 `ticket.<base64url>`；ticket 不进入 URL、Cookie、应用日志或 gameplay message。
3. gateway 从 ticket 得到 canonical role，并派生 room-scoped `peerId`；所有转发消息覆盖 sender。member 不能发送 host snapshot/result，host 不能冒充其他 member input。
4. `input.playerId` 必须等于 ticket 派生的 `peerId`；snapshot `hostPeerId` 必须等于 host peerId。跨房、过期、重放、错误 Origin、错误角色、超大 payload 均拒绝。
5. ticket 原始值、Bearer token、钱包签名、聊天全文和私密 Alcheme claim 不记录。proxy 默认日志不得记录 `Sec-WebSocket-Protocol`。

### 5.2 最小 realtime 行为

- gateway 只转发现有 `ready/input/game-snapshot/result`，另加最小 `welcome/presence` server event；不运行游戏 simulation。
- lobby 中每次连接后 ready 重置；两人都在线且 ready 后，房主才可开始。
- host snapshot 仍为唯一世界状态；guest 不用本地 simulation 覆盖敌人、目标、收益或结果。
- socket 断开、host presence 消失或 host snapshot 超时后立即暂停多人输入/更新，并显示“连接断开，请返回大厅重新加入”。首版不自动迁移 host，也不恢复中途战局。
- 保留简单的 payload size、角色、消息 schema 和现有 20 Hz input/12 Hz snapshot 上限；不建立复杂队列。若 `bufferedAmount` 超过固定阈值，丢弃旧 snapshot 或关闭连接进入 fail-closed。
- `BroadcastChannel` 仅保留为本地确定性回归；生产默认只使用 WebSocket，不回退到 Alcheme relay 或 LiveKit data。

### 5.3 SourceMaterial 提交边界

1. 浏览器不获取或转发 `sourceSubmissionClaim`，也不访问私有 sidecar；现有内部 claim route 继续对公共 `appServer` 返回 `404`。
2. 一次用户操作调用受 player session 和精确同源 Origin 保护的 `POST /api/community/message-source-materials`，请求只携带 canonical `roomId` 和按选择顺序排列的 `envelopeIds`；不接受客户端提供摘要、app ID、room key、Circle、origin type 或 submitter。
3. Game 服务端从 session 派生 nominator，从现有 room authority 校验成员身份，固定 `externalAppId=last-ignition`、Circle `247`、`originType=communication_message` 和 canonical room key；随后逐条生成 claim，并通过现有私有 `ALCHEME_API_BASE_URL` 提交。
4. Alcheme 继续按 `envelopeId` 校验真实消息、房间、贡献授权和 canonical 内容；Game 不把客户端 `summaryText` 当作消息作者或权威正文。
5. 响应按 envelope 返回真实 `sourceMaterialId/circleId/lifecycleStatus`；部分失败同时返回已完成项和失败 envelope，不回滚已经由 Alcheme 持久化的成功项，也不把失败显示为成功。

## 6. 预计代码改动

### 6.1 Game realtime

- 新增 `src/server/gameRealtimeGateway.ts` 和 focused test：ticket、strict Origin、WebSocket upgrade、room/role 校验、welcome/presence、消息转发、断线清理和基本 payload/backpressure 限制。
- `src/server/thinAppServer.ts`：只增加复用现有 room membership 的只读 member/role 查询；不增加 ready/phase/revision。
- `src/server/appServer.ts`：新增 `POST /api/rooms/realtime-ticket`。
- `src/server/runtimeConfig.ts`、`src/server/entry.ts`：组装 gateway，并在同一 Node server 挂载 `/api/rooms/realtime` upgrade。
- `package.json`/lockfile：只加入 WebSocket server 所需的直接运行依赖 `ws` 与类型依赖。
- 新增 `src/game/multiplayer/webSocketTransport.ts` 和 focused test：ticket、subprotocol、状态、welcome/presence、publish/subscribe/disconnect。
- `src/game/scenes/GameScene.ts`：生产切换 WebSocket；复用现有 host-authoritative input/snapshot；加入断线/host snapshot timeout fail-closed；删除 production relay fallback/migration。
- `src/main.ts`：生产默认 `websocket`，UI 显示 `connecting/connected/failed`；start button 同时要求两人 online、ready 和 transport connected。
- `render_game_to_text` 只补充 `sync.mode/status/error`、两名 peer presence、ready 和断线原因，不输出 token、完整钱包或聊天全文。

### 6.2 聊天

- `GameScene` 在加入多人房间后独立连接 text；voice 与 text 各自处理成功/失败。
- 聊天 DOM 移出 `#multiplayer-prep-screen`，成为 lobby/game 均可打开的 shell drawer；移动端不遮挡移动/确认按钮。
- 保留当前约 4.5 秒低频 refresh；明确显示 connecting、connected、failed 和重试。
- 确认 Alcheme Communication 中不再出现 `lastIgnitionRelay` gameplay message。

### 6.3 SourceMaterial 回执

- `src/server/appServer.ts` 新增受 player session 保护的 `POST /api/community/message-source-materials`；现有 `POST /api/alcheme-source-submission-claim` 继续保持内部，不加入公共 route 集合。
- `src/server/alchemeCommunityGateway.ts` 复用现有 signer、canonical room key、私有 `ALCHEME_API_BASE_URL` 和 SDK helper，增加 communication message 提交方法；不增加第二个 gateway、公共 sidecar proxy 或新持久状态。
- `thinAppServer` 继续验证提交者是该 room member、Circle 为 `247`；服务端忽略客户端伪造的 app ID、room key、Circle、origin type 和 submitter。
- 保留“一条 `envelopeId` -> 一个 SourceMaterial”的现有 SDK helper，并按选择顺序逐条提交。
- `src/game/chat/alchemeTextRoomAdapter.ts` 的 SourceMaterial 动作改为调用上述 Game API；聊天 list/send 仍使用 Alcheme Communication，不把整个聊天系统代理到 Game。
- `src/game/scenes/GameScene.ts` 不再创建或持有浏览器 source-submission claim provider；`src/game/alcheme/browserClaims.ts` 只保留仍有真实消费者的 room claim 能力，删除无生产消费者的 source claim 浏览器路径。
- `src/main.ts` 按选中顺序保存本次 submission response，展示两个 `sourceMaterialId/circleId/lifecycleStatus`，并与原 `envelopeId`、作者一一对应。
- 部分失败时展示已经完成的 ID 和失败 envelope；不把失败显示为成功。提交成功后按钮锁定，避免演示中重复点击。
- `envelopeId/originRef` 继续使用 Alcheme 现有幂等边界，不新增 Game 自己的来源 ID 或第二份去重状态。
- 本次不新增 Game `source-materials/status` proxy、`sessionStorage` 恢复或自动 accepted/Draft 追踪。持久性由随后 Alcheme Reviewer/Manager 页面按两个 ID 权威回读。

### 6.4 发布边界

- `docs/operations/demo-release.md` 和 `ops/release-demo.sh` 仍是唯一 Game release 路径；Game release 不检查、修改或 reload Nginx。
- Phase 0 先识别真实 ingress owner 和 Game virtual host 配置位置；若有只读权限，核对 `proxy_http_version 1.1` 与 Upgrade/Connection 透传。当前后端尚无 upgrade handler 时，公网 `404` 不能单独证明支持或不支持 WebSocket。
- 若 Phase 0 无法读取 ingress 配置，本地实现可以继续，但生产发布保持 blocked；待 staging/生产后端具备 handler 后，必须由 ingress owner 完成真实 `101` handshake 验证。若需要配置改动，使用单独授权、精确备份、配置校验和独立回滚；不修改 Alcheme 路由、`127.0.0.1:4320` 或容器。
- Game postflight 必须实际完成 ticket、upgrade 和两个客户端的数据交换，不能只看 `/api/health`。

## 7. 实施顺序

### Phase 0：开工前预检

1. 固化当前 SHA、Circle `247`、生产默认 relay、Communication `429`、split simulation、voice 阻断 text 和 chat hidden 证据。
2. 切换到项目支持的 Node `22.23.1` 或 Node `>=24`，记录 `node --version`；在该运行时重新跑 `npm test`、typecheck、build 和 release regression。Node `23` 的通过结果只能作为诊断信号，不能作为正式基线。
3. 只读确认 Circle `247` 的预定 manager/reviewer 账号、review queue、`Create draft from N messages` UI 和 fresh status readback 已部署可用；失败则先报告外部 blocker，不在 Game 计划中修改 Alcheme。
4. 识别 public Game ingress owner、配置位置和 WebSocket 验证方法；若只能得到当前无 handler 的 `404`，记录为“尚未确认”，不误报 ingress 已通过。任何 ingress change 先取得单独授权。
5. 修正 `tests/web/coop_broadcast_two_tabs.mjs` 读取初始 `room-test` 的竞态，保留一个稳定失败基线。

退出门：受支持 Node 基线通过；外部 Reviewer/Manager 能力已确认；ingress owner、配置边界和真实 handshake 验证方法已确认；失败基线可重复。若 ingress 配置尚不能确认，只允许继续本地实现，不允许进入生产发布。

### Phase 1：最小 WebSocket vertical

1. 先写 ticket、Origin、replay、cross-room、role spoof 和两 socket 转发的 failing tests。
2. 实现 gateway、ticket route、HTTP upgrade 和浏览器 transport。
3. 生产默认切换 WebSocket，删除 relay fallback。
4. 接入现有 guest input -> host -> snapshot 路径，并实现断线返回 lobby。

退出门：两个隔离浏览器使用默认 transport 同步两名玩家；断线后不再继续两个本地战局。

### Phase 2：聊天与 SourceMaterial

1. 先写 voice disabled 但 text connected 的测试。
2. 分离 voice/text，移动聊天 drawer，验证 lobby/game/mobile 可见。
3. 复用现有 `alchemeCommunityGateway` 增加服务端 communication SourceMaterial 提交；claim 保持内部，并展示两个 submission result 和部分失败信息。

退出门：两个钱包双向聊天，并从两条消息得到两个真实 SourceMaterial ID。

### Phase 3：回归、发布与最终演练

1. 跑 focused、全量、typecheck、build、release regression、双浏览器 E2E 和 Web Game 截图/文本状态检查。
2. 若 Phase 0 证明需要 ingress change，由 ingress owner 先独立完成；随后只通过 `ops/release-demo.sh` 发布 Game。
3. 生产两玩家连续游玩至少 2 分钟并聊天、提交两条来源。
4. Reviewer 接受，Circle `247` Manager 创建 Draft，fresh page 回读相同 `draftPostId` 和两个 `used_in_draft`。

退出门：第 1 节全部条件满足，并形成一个合并证据包。

## 8. 最小验证矩阵

### 必须测试

- ticket：未登录、错误/缺失 Origin、非成员、过期、重放、跨房。
- role：member snapshot/result 被拒绝；伪造 sender/playerId 被拒绝。
- realtime：两个 isolated contexts 默认 WebSocket 同房，guest 移动能在 host/guest 两端看到；两分钟无 Communication gameplay message/429。
- fail-closed：任一 socket 断开后，两端不再显示 synced，战斗停止并回 lobby/提示重进。
- chat：voice provider disabled 时 text 仍连接；A/B 双向消息在 lobby/game 可见。
- SourceMaterial：公共 claim route 仍为 `404`；提交接口拒绝未登录、跨 Origin、非成员和非本房 roomId，且请求契约中不存在可伪造的 app ID/room key/Circle/origin type/submitter；浏览器响应和公共 config 不泄露 claim 或私有 sidecar URL；两个 envelope 经私有 sidecar 返回两个 ID；作者/来源未合并；拒绝贡献和部分失败显示正确。
- UI：desktop、390x844、landscape 截图；聊天 drawer 不遮挡控制。
- Alcheme：Reviewer/Manager 角色分离；两个 ID -> 同一 `draftPostId` -> 两个 `used_in_draft` fresh readback。

### 预计命令

```bash
node --version
npx vitest run src/server/gameRealtimeGateway.test.ts src/server/appServer.test.ts src/server/thinAppServer.test.ts src/server/alchemeCommunityGateway.test.ts
npx vitest run src/game/multiplayer/webSocketTransport.test.ts src/game/chat/alchemeTextRoomAdapter.test.ts src/game/alcheme/browserClaims.test.ts
npx tsc --noEmit
npm test
npm run build
npm run test:release
GAME_URL=http://127.0.0.1:4173 node tests/web/coop_websocket_two_contexts.mjs
GAME_URL=http://127.0.0.1:4173 node tests/web/coop_websocket_disconnect_fail_closed.mjs
GAME_URL=http://127.0.0.1:4173 node tests/web/alcheme_chat_voice_independence.mjs
GAME_URL=http://127.0.0.1:4173 node tests/web/alcheme_chat_source_material_receipt.mjs
node /Users/taiyi/.codex/skills/develop-web-game/scripts/web_game_playwright_client.js \
  --url http://127.0.0.1:4173 \
  --actions-json '{"steps":[{"buttons":[],"frames":4}]}' \
  --iterations 1 \
  --pause-ms 250 \
  --screenshot-dir output/web-game-coop-chat-draft-repair
git diff --check
```

浏览器测试使用两个不同 wallet/session/localStorage 的 isolated contexts；每次短输入后暂停并检查两端 screenshot、console、DOM 和 `render_game_to_text`。最新截图必须实际打开检查。

## 9. 固定演示脚本

1. A/B 分别连接钱包，A 创建房间，B 用最终稳定房间号加入。
2. 双方确认两名玩家、WebSocket connected，点击 ready；A 开始。
3. B 移动/交互，A/B 都看到相同位置；A 推进目标，B 看到相同敌人/目标/收益。
4. game 模式打开聊天；A、B 各发送一条消息并在双方看到。
5. 明确贡献同意，选择两条消息提交；记录两个 SourceMaterial ID、envelopeId、作者、Circle 和 lifecycle。
6. 切到 Alcheme Reviewer 接受两个来源。
7. 切到 Circle `247` Manager，点击现有 `Create draft from 2 messages`。
8. 新开 Alcheme 页面，按两个 SourceMaterial ID 回读同一 `draftPostId` 和两个 `used_in_draft`。

## 10. 风险、回滚与非目标

### 风险与必要保护

- 认证/角色为高风险：保留 Origin、ticket replay、cross-room、host spoof 负例。
- realtime/断线为中高风险：必须双浏览器实测和 fail-closed；不追求无缝恢复。
- 聊天/贡献为中风险：保留房间成员、贡献同意、两个作者/两个 envelope 证据。
- UI 为标准风险：focused DOM、移动端截图即可。

ticket 原子消费；同一 socket 只绑定一个 room/peer/role。本次没有数据库迁移。Game release 失败按现有 symlink/service 流程回滚；host ingress 若有独立改动，由其 owner 用精确备份单独回滚。回滚不删除 Alcheme 已有聊天、SourceMaterial 或 Draft。

### 明确非目标

- 不修改 Alcheme 代码、数据库或治理流程；现场若证明 Alcheme 自身有缺陷，另立任务。
- 不自动生成 Draft，不让 Game 接受来源或创建 Draft。
- 不做服务端 ready/phase、room/presence revision、房间数据库、host migration、战斗中无缝重连或水平扩容。
- 不做 Game 端 SourceMaterial status proxy、刷新恢复、自动 accepted/Draft 跟踪。
- 不启用/修复 LiveKit voice；voice 不是文字聊天/Draft 演示前置条件。
- 不做 Crystal、Knowledge Context 回流、链上战斗同步或每消息钱包签名。
- 不通过提高 Alcheme rate limit 掩盖 gameplay transport 误用。
- 不让 Game release 脚本修改 Nginx。

### 新抽象门与复杂度警戒线

`gameRealtimeGateway` 是唯一新增生产抽象：真实 producer 是两个浏览器 transport，真实 consumer 是同房另一玩家；canonical membership/role 继续来自 `thinAppServer`，simulation 继续由 host 浏览器拥有。移除 gateway 时默认双浏览器 E2E 必须失败。

证明饱和规则：ticket/role/断线负例和双浏览器 gameplay/chat/SourceMaterial E2E 通过后，停止增加同类协议、validator 和测试层；下一步必须部署并完成 Reviewer -> Manager -> fresh readback，不继续产品化 realtime。

出现以下任一情况立即停止扩展并回到最小链：

- 开始新增服务端 ready/phase/revision 或第二份 room state；
- 开始实现 host migration、战斗续局、消息持久队列或通用 realtime platform；
- WebSocket 失败又静默回 Alcheme relay；
- Game 开始缓存/推断 accepted、Draft 或 `used_in_draft`；
- 测试/抽象继续增加，但仍没有完成生产两玩家 -> 两条 SourceMaterial -> 一个 Draft 的现场 readback。

## 11. 完成报告口径

- `已验证生效`：生产双玩家同步、游戏内双向聊天、两个 SourceMaterial、Reviewer 接受、Manager 创建 Draft、fresh readback 全部有证据。
- `有效但尚未闭环`：Game 组件或测试已通过，但生产角色分离的 Draft readback 尚未完成。
- `不在范围`：语音、无缝重连、Crystal、Knowledge Context、host migration、水平扩容等。

不使用“接口通了”“测试绿了”或“SourceMaterial 已提交”替代整条演示能力。
