import { describe, expect, it } from "vitest";
import { renderUserscriptHeader } from "../shared/userscript/meta";
import meta from "../scripts/douyin-four-actions/meta";

const publishedDownloadUrl =
  "https://ghfast.top/https://raw.githubusercontent.com/CYoJkoY/Yoko-ScriptCat-Scripts/release/douyin-four-actions.user.js";

describe("Douyin Four Actions publishing metadata", () => {
  it("points generated metadata to the release artifact", () => {
    const header = renderUserscriptHeader(meta);

    expect(meta.version).toBe("1.7.10");
    expect(meta.updateURL).toBe(
      "https://cdn.jsdelivr.net/gh/CYoJkoY/Yoko-ScriptCat-Scripts@release/douyin-four-actions.user.js",
    );
    expect(meta.downloadURL).toBe(publishedDownloadUrl);
    expect(header).toContain(`// @updateURL    ${meta.updateURL}`);
    expect(header).toContain(`// @downloadURL  ${publishedDownloadUrl}`);
  });

  it("never points at the uncommitted dist directory", () => {
    expect(meta.updateURL).not.toContain("/main/dist/");
    expect(meta.downloadURL).not.toContain("/main/dist/");
  });
});
