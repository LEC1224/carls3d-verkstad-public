export default {
  worker: {
    name: "carls3d-mail-relay",
    compatibilityDate: "2026-06-01",
    entrypoint: "./relay.mjs",
    workersDev: false,
    previewUrls: false,
    env: { REPLIES: { type: "kv", id: "bace057e193f4627a4f494e52601319f" } },
  },
};
