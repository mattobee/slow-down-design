import { createEffect, createSignal, Show } from "solid-js";
import { Plugin } from "@opencode/plugin/tui";
import { SlowDesignRpc } from "./rpc.js";

export default Plugin.define({
  id: "slow-design.tui",
  setup(context) {
    const rpc = context.client.rpc(SlowDesignRpc);
    const [modes, setModes] = createSignal({});
    const latest = new Map();

    const nextToken = (sessionID) => {
      const token = (latest.get(sessionID) ?? 0) + 1;
      latest.set(sessionID, token);
      return token;
    };

    const setMode = (sessionID, mode) => {
      if (!sessionID) return;
      setModes((prev) => ({ ...prev, [sessionID]: mode }));
    };

    const activeSessionID = () => {
      const route = context.ui.router.current();
      return route?.type === "session" ? route.sessionID : undefined;
    };

    const refresh = (sessionID) => {
      if (!sessionID) return;
      const token = nextToken(sessionID);
      rpc
        .getMode({ sessionID })
        .then((result) => {
          if (latest.get(sessionID) === token) setMode(sessionID, result.mode);
        })
        .catch(() => {});
    };

    const stopEvents = rpc.events.on("modeChanged", (event) => {
      const { sessionID, mode } = event.data;
      if (sessionID) nextToken(sessionID);
      setMode(sessionID, mode);
      if (sessionID === activeSessionID()) {
        context.ui.toast.show({
          message: `Slow design set to ${mode}.`,
          variant: "info",
        });
      }
    });

    const stopConnected = context.data.on("server.connected", () => {
      refresh(activeSessionID());
    });

    const stopSlot = context.ui.slot({
      append: "prompt.footer.status",
      render: () => {
        createEffect(() => {
          refresh(activeSessionID());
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
      stopConnected();
      stopSlot();
    };
  },
});
