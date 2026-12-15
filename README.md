# WorkBuddy Credits Chip for DSH

在 DSH 输入框下方的状态栏里，直接显示当前 WorkBuddy 账号的**剩余积分**。

不用再点进 WorkBuddy 连接器设置看额度：这个小胶囊常驻在对话界面，点一下就刷新。

## 它做什么

- 在输入框下方状态栏显示 `🐋 剩余 XXXX 积分`
- 数据来自你本机已登录的 `dsh-workbuddy-connect` 国内版账号（`workbuddy` provider）
- 点击胶囊 = 强制刷新；平时每分钟自动刷新，宿主侧还有 45 秒缓存
- 读不到额度（未登录 / 令牌过期 / 网络失败）时**自动隐藏**，不打扰对话
- 不自己保存令牌、不联网上传、不改你的默认模型、不改 DSH 本体

## 前置条件

1. DSH（Desktop 或 Web，`0.3.0-rc.2` 实测通过）
2. 已安装并登录 `@sixzjd/dsh-workbuddy-connect`，且当前使用的是 WorkBuddy 国内版账号

## 安装

从本地源码安装：

```bash
dsh plugin --profile desktop add "link:./dsh-workbuddy-credits-statusbar"
# 或 Web profile
dsh plugin --profile web add "link:./dsh-workbuddy-credits-statusbar"
```

装完**完全退出并重新打开 DSH**（客户端 JS 需要重新加载）。回到对话界面，输入框下方就会出现积分胶囊。

## 配置

`cordis.patch.yml`：

```yaml
- insert:
    - id: workbuddy-credits-statusbar
      name: dsh-workbuddy-credits-statusbar
      config:
        provider: workbuddy        # workbuddy | workbuddy-global
```

- `provider: workbuddy`：国内版（codebuddy.cn），默认
- `provider: workbuddy-global`：国际版（workbuddy.ai）

## 为什么中文名叫「大肥鱼额度胶囊」

社区习惯把 DeepSeek 的鲸鱼 Logo 叫「大肥鱼」。这个插件延续这个梗——它让大肥鱼顺手帮你盯着 WorkBuddy 的积分。

## 名字冲突说明

npm 上已有一个同名包 `dsh-workbuddy-credits-statusbar`（fancylear 的**侧边栏面板**版本）。本插件是**输入框状态栏胶囊**版本，功能与位置不同。如果你要发布到 npm，请先换个名字，例如 `dsh-workbuddy-credits-statusbar`。

## 实现原理

见 [ARCHITECTURE.md](ARCHITECTURE.md)：从 WorkBuddy 凭据到输入框下方那行小字的完整逻辑链条。

## License

MIT
