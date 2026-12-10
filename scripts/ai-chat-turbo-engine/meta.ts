import type { UserscriptMeta } from "../../shared/userscript/meta";
import { PLATFORM_MATCH_PATTERNS } from "./src/config";

const meta = {
  name: "AI Chat Turbo Engine",
  namespace: "https://cyojkoy.github.io/Payment/",
  version: "0.23.38",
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
  icon: "data:image/svg+xml;utf8,<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\" width=\"64\" height=\"64\"><rect width=\"24\" height=\"24\" rx=\"5\" fill=\"%231c1b19\"/><rect x=\"2.5\" y=\"2.5\" width=\"19\" height=\"19\" rx=\"3.5\" fill=\"none\" stroke=\"%237fb7ab\" stroke-opacity=\"0.5\" stroke-width=\"1\"/><circle cx=\"8\" cy=\"8\" r=\"2.2\" fill=\"%23c98a6b\"/><path d=\"M13 5.5L6.5 15h5.5l-1 3.5 6.5-8.5h-5.5l1-5z\" fill=\"%237fb7ab\"/></svg>",
  license: "MIT",
} satisfies UserscriptMeta;

export default meta;
