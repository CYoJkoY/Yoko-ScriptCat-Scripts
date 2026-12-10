import type { UserscriptMeta } from "../../shared/userscript/meta";
import { PLATFORM_MATCH_PATTERNS } from "./src/config";

const meta = {
  name: "AI Chat Turbo Engine",
  namespace: "https://cyojkoy.github.io/Payment/",
  version: "0.23.39",
  description: "跨平台 AI 对话加速：常驻统计 + 完整消息提取 + YAML 交接 + 多平台适配 + 长代码折叠 + 自适应脱水 + 推理强度记忆 + 元宝原子工具记忆 + 新对话快捷键覆盖",
  author: "Yoko",
  updateURL: "https://cdn.jsdelivr.net/gh/CYoJkoY/Yoko-ScriptCat-Scripts@release/ai-chat-turbo-engine.user.js",
  downloadURL: "https://ghfast.top/https://raw.githubusercontent.com/CYoJkoY/Yoko-ScriptCat-Scripts/release/ai-chat-turbo-engine.user.js",
  // Derived from the platform registry so the header lands on exactly the
  // hosts that runtime detection accepts.
  match: [...PLATFORM_MATCH_PATTERNS],
  runAt: "document-start",
  // ScriptCat-only: inject before the page's own scripts so the keydown
  // listener outranks the site's early capture handler.
  earlyStart: true,
  grant: ["none"],
  noframes: true,
  icon: "data:image/svg+xml;utf8,<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\" width=\"64\" height=\"64\"><rect width=\"24\" height=\"24\" rx=\"6\" fill=\"%231c1b19\"/><g fill=\"none\" stroke=\"%237fb7ab\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M8 5.5h8a3 3 0 0 1 3 3v5a3 3 0 0 1-3 3h-5l-4 3v-3.2a3 3 0 0 1-2-2.8v-5a3 3 0 0 1 3-3z\"/><path d=\"M8.5 9.5h7M8.5 12.5h4\"/></g><circle cx=\"16\" cy=\"16.5\" r=\"2.5\" fill=\"%23c98a6b\" stroke=\"%231c1b19\" stroke-width=\"1.5\"/></svg>",
  license: "MIT",
} satisfies UserscriptMeta;

export default meta;
