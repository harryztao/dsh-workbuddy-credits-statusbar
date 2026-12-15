# 逻辑链条：从 WorkBuddy 凭据到输入框下方的小字

这篇文章把「点一下就看到 WorkBuddy 剩余积分」背后的链路完整拆开，供分享或二次开发参考。

## 一句话总结

> **不重新登录、不存令牌、不碰 DSH 本体**：借 `dsh-workbuddy-connect` 已经持有的 WorkBuddy 凭据，在宿主侧查余额并缓存，再通过 DSH 的 Slot 系统把一个 React 小组件塞进输入框下方的状态栏。

## 全景图

```
┌─────────────────────────────────────────────────────────────────────┐
│  WorkBuddy 云端计费接口                                              │
│  https://www.codebuddy.cn/billing/meter/get-user-resource-summary    │
└───────────────────────────▲─────────────────────────────────────────┘
                            │ HTTPS（带 WorkBuddy 官方客户端指纹头）
                            │
┌───────────────────────────┴─────────────────────────────────────────┐
│  @sixzjd/dsh-workbuddy-connect（已安装、已登录）                       │
│  • WorkBuddyCredentialStore   读本地凭据 / 自动刷新 token             │
│  • WorkBuddyUpstreamClient    fetchCredits() 查剩余积分               │
│  凭据位置：~/.dsh/profiles/desktop/.dsh-workbuddy-connect/            │
└───────────────────────────▲─────────────────────────────────────────┘
                            │ Node 动态 import（复用它暴露的类）
                            │
┌───────────────────────────┴─────────────────────────────────────────┐
│  本插件 · Host 半区 (lib/index.js)                                   │
│  1. resolve() 取当前有效凭据（必要时 refresh）                        │
│  2. client.fetchCredits() 得到 { total, totalSize, plan }            │
│  3. 宿主内存缓存 45s + 单飞(inflight)合并并发                         │
│  4. 注册本地 HTTP 路由 /api/dsh-workbuddy-credits-statusbar                     │
│     ?force=1 → 绕过缓存，真正打上游                                   │
└───────────────────────────▲─────────────────────────────────────────┘
                            │ 同源 fetch（浏览器 / Electron 客户端）
                            │
┌───────────────────────────┴─────────────────────────────────────────┐
│  本插件 · Client 半区 (lib/client.js)                                │
│  • useCredits()：首次加载 + 60s 定时轮询 + 点击强制刷新                │
│  • CreditsChip：显示「🐋 剩余 N 积分」                                 │
│  • 失败/未登录 → 返回 null → 胶囊自动隐藏                             │
│  • ctx.inject(['slots']) → slots.register(conversation.composer.dock) │
└───────────────────────────▲─────────────────────────────────────────┘
                            │ Slot 注册（order 50）
┌───────────────────────────┴─────────────────────────────────────────┐
│  DSH WebUI                                                          │
│  输入框下方状态栏：7轮83步 · 117 tok/s  [ 🐋 剩余 2028 积分 ]  19%  │
└─────────────────────────────────────────────────────────────────────┘
```

## 关键设计决策（为什么这么做）

### 1. 为什么复用 `dsh-workbuddy-connect` 的凭据，而不是自己登录？

WorkBuddy 的登录是设备授权流程，网关还校验 User-Agent、Origin、一系列客户端指纹头（`X-CodeBuddy-Request`、`X-IDE-*`、`X-Machine-ID`…）。自己实现等于重写整个连接器，且会额外占一个登录态。

直接 `await import()` 连接器已经暴露的 `WorkBuddyCredentialStore` 和 `WorkBuddyUpstreamClient`：
- 令牌刷新逻辑、账户隔离、指纹头都由它负责，它升级我们不用跟着改；
- 我们不读取令牌明文到前端，前端只拿到一个数字；
- 遵守「单一事实来源」——额度跟连接器设置卡片里显示的是同一份。

### 2. 为什么 Host 半区做缓存和单飞，而不是每次点击都查上游？

实测查上游计费接口约 **200–500 ms**，而且每次真实调用都会消耗一点点额度（你自己要监控的那个额度）。所以：

- **45 秒内存缓存**：正常轮询几乎都是热缓存命中；
- **单飞（inflight Promise）**：同一时刻多个请求合并成一次上游调用；
- **force 参数**：只有用户主动点击胶囊时才绕过缓存真正刷新。

结果：冷启动读一次，之后 45 秒内所有刷新都是 2–3 ms 的内存读取。

### 3. 为什么失败时返回 `null` 而不是显示「读取失败」？

状态栏是**信息密度很高的安静区域**（轮次、token 速度、缓存命中率、上下文占用）。如果没登录或网络抖动就塞一条红字，反而破坏体验。所以：

- 读不到 → `CreditsChip` 返回 `null` → DSH 照常渲染 Slot 里其他条目；
- 只有真正拿到数字才出现；
- 鼠标悬停 `title` 里写清楚来源和「点击刷新」，细节按需查看。

### 4. 为什么选 `conversation.composer.dock` 这个 Slot？

DSH 0.3 提供了一组稳定的 UI 插槽。用 `cordis_inspect` 查到：

- `conversation.composer.dock`：输入框卡片**下方**的环境条目，list 类型，`replaceRisk: none`，scope 是 session；
- 里面已经有 `activity`（轮次/速度）和 `usage`（token/缓存）两个内置条目。

我们注册 `id: workbuddy-credits-statusbar-chip, order: 50`，就自然排在它们后面——正好是用户圈出来的那一行。相比改内置源码，这个方式：

- 不 shadow 任何内置 UI；
- DSH 升级不会覆盖；
- 卸载插件后自动消失。

## 数据流时序（一次点击刷新）

```
用户点击胶囊
   │
   ├─ Client: load(true) → GET /api/dsh-workbuddy-credits-statusbar?force=1
   │
   ├─ Host: snapshot(force=true) 跳过缓存
   │     ├─ store.resolve()   → 有效 accessToken（过期则 refresh）
   │     ├─ client.fetchCredits(cred)
   │     │     └─ POST codebuddy.cn/billing/meter/get-user-resource-summary
   │     └─ 更新 cached / cachedAt，返回 { ok:true, total, plan }
   │
   ├─ Client: setState → Intl.NumberFormat 格式化 → 重新渲染胶囊
   │
   └─ 若失败：{ ok:false } → 组件返回 null → 胶囊隐藏
```

## 复用到别的模型服务商

这套「Host 查余额 + 本地路由 + Client Slot 胶囊」的三段式可以照搬到任何 provider：

1. Host 半区：换成对应服务商的余额查询逻辑，缓存 + 单飞；
2. 注册一个 `/api/xxx-credits` 本地路由；
3. Client 半区：复用 `useCredits()` + `CreditsChip`，只改显示文案；
4. 用 `cordis_inspect` 选一个目标 Slot（状态栏、侧边栏 footer、设置页 header 等）。

## 兼容性与边界

- 实测：DSH `0.3.0-rc.2` + `@sixzjd/dsh-workbuddy-connect` `0.3.15`，Windows 桌面端
- 只读取国内版（`workbuddy`）账号；国际版把 config `provider` 改成 `workbuddy-global`
- 两个版本账号的积分**互不相通**，本插件不会混用
- 不修改上游插件文件，只通过公开导出的类调用；上游大版本升级若改了导出名，需要同步调整 `lib/index.js` 的 `import`
