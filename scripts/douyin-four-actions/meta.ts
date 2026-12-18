import type { UserscriptMeta } from "../../shared/userscript/meta";

const meta = {
  name: "Douyin Four Actions",
  namespace: "https://cyojkoy.github.io/Payment/",
  version: "1.1.0",
  description: "在抖音视频操作栏添加一键四连按钮，依次执行点赞、推荐、收藏和分享，并显示四项计数中的最小值；分享面板顶部提供最近好友，点选即可直接分享。",
  author: "Yoko",
  updateURL: "https://cdn.jsdelivr.net/gh/CYoJkoY/Yoko-ScriptCat-Scripts@main/dist/douyin-four-actions.user.js",
  downloadURL: "https://ghfast.top/https://raw.githubusercontent.com/CYoJkoY/Yoko-ScriptCat-Scripts/main/dist/douyin-four-actions.user.js",
  match: ["https://www.douyin.com/*"],
  runAt: "document-idle",
  grant: ["none"],
  license: "MIT",
} satisfies UserscriptMeta;

export default meta;
