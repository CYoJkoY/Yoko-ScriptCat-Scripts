import type { UserscriptMeta } from "../../shared/userscript/meta";
import { PLATFORM_MATCH_PATTERNS } from "./src/config";

const meta = {
  name: "AI Chat Turbo Engine",
  namespace: "https://cyojkoy.github.io/Payment/",
  version: "0.23.36",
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
  icon: "data:image/svg+xml;utf8,<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\" width=\"64\" height=\"64\"><rect width=\"24\" height=\"24\" fill=\"%230d0d0f\"/><rect x=\"2\" y=\"2\" width=\"7\" height=\"7\" fill=\"%23d7261e\"/><path d=\"M13 3L4 14h7l-1 7 10-11h-7l0-7z\" fill=\"%23f5f1e6\"/></svg>",
  license: "MIT",
} satisfies UserscriptMeta;

export default meta;
