import { describe, expect, it } from "vitest";
import {
  buildFusedPrompt,
  MAX_SEND_PARTS,
  planSendParts,
} from "../scripts/ai-chat-turbo-engine/src/core/send-plan";

describe("send plan", () => {
  it("keeps a payload under the limit as one part", () => {
    const plan = planSendParts("short text", 50000);

    expect(plan.parts).toEqual(["short text"]);
    expect(plan.split).toBe(false);
    expect(plan.refused).toBe(false);
  });

  it("treats an absent limit as a single part", () => {
    expect(planSendParts("x".repeat(200000), null).parts).toHaveLength(1);
  });

  it("splits an oversized payload on line boundaries", () => {
    const line = `${"a".repeat(99)}\n`;
    const payload = line.repeat(1200);
    const plan = planSendParts(payload, 50000);

    expect(plan.split).toBe(true);
    expect(plan.refused).toBe(false);
    expect(plan.parts.length).toBeGreaterThan(1);
    for (const part of plan.parts) {
      expect(part.length).toBeLessThanOrEqual(50000);
    }
    expect(plan.parts.slice(1).every((part) => part.startsWith("【第 "))).toBe(
      true,
    );
    expect(
      plan.parts.join("").replace(/【第 \d+\/\d+ 段 · 接上文】\n\n/g, ""),
    ).toBe(payload);
  });

  it("never separates a surrogate pair", () => {
    const emoji = "😀";
    const payload = `${"a".repeat(49997)}${emoji}${"b".repeat(20)}`;
    const plan = planSendParts(payload, 50000);

    for (const part of plan.parts) {
      for (let index = 0; index < part.length; index += 1) {
        const code = part.charCodeAt(index);
        if (code >= 0xd800 && code <= 0xdbff) {
          const next = part.charCodeAt(index + 1);
          expect(next >= 0xdc00 && next <= 0xdfff).toBe(true);
          index += 1;
        } else {
          expect(code < 0xdc00 || code > 0xdfff).toBe(true);
        }
      }
    }
  });

  it("keeps every part including its header under the limit", () => {
    // Tuned so the tail would land inside the header reserve: the old logic
    // accepted the final raw chunk up to the full limit, then prepended a
    // header and overshot.
    const limit = 100;
    const payload = "q".repeat(52 + 90);
    const plan = planSendParts(payload, limit);

    expect(plan.split).toBe(true);
    for (const part of plan.parts) {
      expect(part.length).toBeLessThanOrEqual(limit);
    }
    expect(
      plan.parts.join("").replace(/【第 \d+\/\d+ 段 · 接上文】\n\n/g, ""),
    ).toBe(payload);
  });

  it("keeps a safety margin so a full part never trips the host cap", () => {
    const limit = 1000;
    // One long line: the editor adds a trailing newline to the counted text,
    // so a part sized to the exact cap arrives one character over the limit.
    const payload = "a".repeat(limit * 2);
    const plan = planSendParts(payload, limit);

    expect(plan.split).toBe(true);
    expect(plan.parts[0].length).toBeLessThan(limit);
    expect(plan.parts[0].length + 1).toBeLessThanOrEqual(limit);
  });

  it("refuses payloads that would need too many parts", () => {
    const plan = planSendParts(
      "z".repeat(50000 * (MAX_SEND_PARTS + 2)),
      50000,
    );

    expect(plan.refused).toBe(true);
    expect(plan.parts).toHaveLength(0);
  });

  it("fuses user text and files in the established format", () => {
    const prompt = buildFusedPrompt("请分析", [
      { name: "a.txt", lineCount: 2, size: 10, content: "one\ntwo" },
    ]);

    expect(prompt).toContain(
      "请分析\n\n```text\n[[TURBO_VFILE_START:a.txt|2|10:TURBO_VFILE_END]]\none\ntwo\n```",
    );
  });
});
