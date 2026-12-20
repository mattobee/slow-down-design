import { createEffect, createSignal, Show } from "solid-js";
import { Plugin } from "@opencode/plugin/tui";
import { SlowDesignRpc } from "./rpc.js";

export default Plugin.define({
  id: "slow-design.tui",
  setup(context) {
    const rpc = context.client.rpc(SlowDesignRpc);
    const [modes, setModes] = createSignal({});
    const revisions = new Map();

    const setMode = (sessionID, mode) => {
      if (!sessionID) return;
      revisions.set(sessionID, (revisions.get(sessionID) ?? 0) + 1);
      setModes((prev) => ({ ...prev, [sessionID]: mode }));
    };

    const activeSessionID = () => {
      const route = context.ui.router.current();
      return route?.type === "session" ? route.sessionID : undefined;
    };

    const stopEvents = rpc.events.on("modeChanged", (event) => {
      const { sessionID, mode } = event.data;
      setMode(sessionID, mode);
      if (sessionID === activeSessionID()) {
        context.ui.toast.show({
          message: `Slow design set to ${mode}.`,
          variant: "info",
        });
      }
    });

    const stopSlot = context.ui.slot({
      append: "prompt.footer.status",
      render: () => {
        createEffect(() => {
          const sessionID = activeSessionID();
          if (!sessionID) return;
          const rev = revisions.get(sessionID) ?? 0;
          rpc
            .getMode({ sessionID })
            .then((result) => {
              if ((revisions.get(sessionID) ?? 0) === rev) setMode(sessionID, result.mode);
            })
            .catch(() => {});
        });

        const isWait = () => {
          const sessionID = activeSessionID();
          return sessionID ? modes()[sessionID] === "wait" : false;
        };

        return (
          <Show when={isWait()}>
            <text fg={context.theme.text.base}>slow design: wait</text>
          </Show>
        );
      },
    });

    return () => {
      stopEvents();
      stopSlot();
    };
  },
});
