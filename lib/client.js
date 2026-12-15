window.__ModuleLoader__.load({
  id: "dsh-workbuddy-credits-statusbar",
  factory: (require) => {
    const React = require("react")
    const el = React.createElement
    const API = "/api/dsh-workbuddy-credits-statusbar"
    const inject = []

    function useCredits() {
      const [state, setState] = React.useState({ ok: false, loading: true })
      const load = React.useCallback(async (force = false) => {
        try {
          const res = await fetch(API + (force ? "?force=1" : ""), { headers: { accept: "application/json" } })
          const data = await res.json()
          setState({ ...data, loading: false })
        } catch (e) {
          setState({ ok: false, error: "额度读取失败", loading: false })
        }
      }, [])
      React.useEffect(() => {
        void load()
        const timer = setInterval(() => void load(), 60000)
        return () => clearInterval(timer)
      }, [load])
      return [state, load]
    }

    function CreditsChip() {
      const [state, load] = useCredits()
      if (state.loading) return null
      if (!state.ok || typeof state.total !== "number") return null
      const num = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 2 }).format(state.total)
      const tip = (state.provider === "workbuddy-global" ? "WorkBuddy AI" : "WorkBuddy")
        + (state.plan ? " · " + state.plan : "") + " · 点击刷新额度"
      return el("button", {
        type: "button",
        title: tip,
        onClick: () => void load(true),
        style: {
          display: "inline-flex", alignItems: "center", gap: 5,
          border: "1px solid var(--border-color, #d8d8d8)", borderRadius: 999,
          background: "transparent", color: "var(--text-secondary, #888)",
          padding: "2px 9px", fontSize: 11, lineHeight: "16px", cursor: "pointer",
          whiteSpace: "nowrap", fontFamily: "inherit",
        },
      }, "🐋", "\u00a0剩余 ", num, " 积分")
    }

    function apply(ctx) {
      ctx.inject(["slots"], (scope) => {
        scope.slots.inject("conversation.composer.dock", () =>
          scope.slots.register(
            {
              name: "conversation.composer.dock",
              id: "workbuddy-credits-statusbar-chip",
              order: 50,
              label: "WorkBuddy 额度",
              inject: () => ({}),
            },
            () => el(CreditsChip),
          ),
        )
      })
    }

    return { inject, apply }
  },
})
