import { Rpc } from "@opencode/plugin/rpc";

export const SlowDesignRpc = Rpc.define({
  id: "slow-design",
  methods: {
    getMode: {
      input: {
        type: "object",
        properties: {
          sessionID: { type: "string" },
        },
        required: ["sessionID"],
        additionalProperties: false,
      },
      output: {
        type: "object",
        properties: {
          mode: { enum: ["wait", "auto"] },
        },
        required: ["mode"],
        additionalProperties: false,
      },
    },
  },
  events: {
    modeChanged: {
      schema: {
        type: "object",
        properties: {
          sessionID: { type: "string" },
          mode: { enum: ["wait", "auto"] },
        },
        required: ["sessionID", "mode"],
        additionalProperties: false,
      },
    },
  },
});
