const SETTINGS_KEY = "yoko-douyin-four-actions-share-ids";
const HOST_ID = "yoko-douyin-four-actions-settings";

function parseIds(value: string): string[] {
  return [...new Set(value.split(/[\s,，;；]+/)
    .map((id) => id.replace(/^@/, "").trim().toLowerCase()).filter(Boolean))];
}

export function readShareIds(): string[] {
  try {
    return parseIds(window.localStorage.getItem(SETTINGS_KEY) ?? "")
      .filter((id) => /^[\w.-]{2,30}$/.test(id));
  } catch {
    return [];
  }
}

export function ensureShareSettings(): ShadowRoot {
  const existing = document.getElementById(HOST_ID)?.shadowRoot;
  if (existing) return existing;
  const host = document.createElement("div");
  host.id = HOST_ID;
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `
    <style>
      :host{all:initial;color-scheme:dark;font:14px/1.5 system-ui,sans-serif;color:#f5f5f7}
      *,*::before,*::after{box-sizing:border-box}
      [hidden]{display:none!important}
      button,input{font:inherit}
      button{cursor:pointer;border:1px solid #50515c;border-radius:8px;padding:8px 12px;background:#30313b;color:#fff}
      button:focus-visible,input:focus-visible{outline:2px solid #25f4ee;outline-offset:3px}
      .launcher{position:fixed;left:16px;bottom:20px;z-index:2147483646;display:flex;align-items:center;gap:6px;background:#24252f;box-shadow:0 3px 16px #0006}
      svg{width:18px;height:18px;fill:currentColor}
      .overlay{position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;padding:20px;background:#0009}
      form{width:420px;max-width:100%;max-height:calc(100vh - 40px);overflow:auto;margin:0;padding:24px;border:1px solid #50515c;border-radius:14px;background:#20212a;color:#f5f5f7;box-shadow:0 16px 64px #0008}
      h2{margin:0 0 18px;font-size:20px}
      label{display:block;font-weight:600;margin-bottom:8px}
      input{display:block;width:100%;padding:10px;border:1px solid #737481;border-radius:8px;background:#111219;color:#fff}
      p{margin:10px 0;color:#c9cad2}
      .actions{display:flex;justify-content:flex-end;gap:8px;margin-top:20px}
      .primary{background:#fe2c55;border-color:#fe2c55;font-weight:600}
      .feedback{color:#ffd76e;min-height:21px}
      .notice{position:fixed;left:16px;bottom:72px;z-index:2147483646;width:340px;max-width:calc(100vw - 32px);padding:12px 14px;border:1px solid #50515c;border-radius:10px;background:#24252f;color:#fff;box-shadow:0 3px 16px #0006}
      .notice p{margin:0 0 8px;color:inherit}
      .notice button{padding:4px 9px;margin-right:6px}
    </style>
    <button class="launcher" type="button" aria-haspopup="dialog">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 2h4l1 3 3 1 3 3-2 3 2 3-3 3-3 1-1 3h-4l-1-3-3-1-3-3 2-3-2-3 3-3 3-1zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8" fill-rule="evenodd"/></svg>
      四连设置
    </button>
    <div class="notice" hidden>
      <p role="status" aria-live="polite"></p>
      <button class="cancel-share" type="button" hidden>取消分享</button>
      <button class="open-settings" type="button">设置</button>
      <button class="dismiss" type="button" aria-label="关闭提示">关闭</button>
    </div>
    <div class="overlay" hidden>
      <form role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <h2 id="settings-title">四连设置</h2>
        <label for="share-ids">自动分享给这些抖音号</label>
        <input id="share-ids" type="text" autocomplete="off" spellcheck="false" placeholder="例如：douyin_id_123" aria-describedby="share-help">
        <p id="share-help">多个抖音号用逗号分隔。留空关闭自动分享；四连时不会弹出分享面板。</p>
        <p>仅向原生分享面板中能确认抖音号的好友发送。</p>
        <p class="feedback" role="status" aria-live="polite"></p>
        <div class="actions"><button class="cancel-settings" type="button">取消</button><button class="primary" type="submit">保存</button></div>
      </form>
    </div>
  `;
  const launcher = root.querySelector<HTMLButtonElement>(".launcher")!;
  const overlay = root.querySelector<HTMLElement>(".overlay")!;
  const form = root.querySelector<HTMLFormElement>("form")!;
  const input = root.querySelector<HTMLInputElement>("input")!;
  const feedback = root.querySelector<HTMLElement>(".feedback")!;
  let previousFocus: HTMLElement | null = null;
  const close = (): void => {
    overlay.hidden = true;
    if (previousFocus?.isConnected) previousFocus.focus();
    else launcher.focus();
  };
  const open = (): void => {
    if (!overlay.hidden) return;
    previousFocus = (root.activeElement ?? document.activeElement) as HTMLElement | null;
    input.value = readShareIds().join(", ");
    feedback.textContent = "";
    overlay.hidden = false;
    input.focus();
  };
  launcher.addEventListener("click", open);
  root.querySelector(".open-settings")!.addEventListener("click", open);
  root.querySelector(".cancel-settings")!.addEventListener("click", close);
  root.querySelector(".dismiss")!.addEventListener("click", () => {
    root.querySelector<HTMLElement>(".notice")!.hidden = true;
  });
  overlay.addEventListener("click", (event) => { if (event.target === overlay) close(); });
  overlay.addEventListener("keydown", (event) => {
    event.stopPropagation();
    if (event.key === "Escape") {
      event.preventDefault();
      close();
    } else if (event.key === "Tab") {
      const controls = [...form.querySelectorAll<HTMLElement>("input,button")];
      const destination = event.shiftKey ? controls.at(-1)! : controls[0];
      const boundary = event.shiftKey ? controls[0] : controls.at(-1);
      if (root.activeElement === boundary) {
        event.preventDefault();
        destination.focus();
      }
    }
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const ids = parseIds(input.value);
    if (ids.some((id) => !/^[\w.-]{2,30}$/.test(id))) {
      feedback.textContent = "抖音号需为 2–30 位字母、数字、下划线、点或短横线，请检查后保存。";
      return;
    }
    try {
      window.localStorage.setItem(SETTINGS_KEY, ids.join(","));
      close();
      showShareNotice(ids.length ? "自动分享设置已保存，下次四连时生效。" : "自动分享已关闭，四连时不会弹出分享面板。");
    } catch {
      feedback.textContent = "保存失败，请检查浏览器的站点存储设置。";
    }
  });
  document.body.append(host);
  return root;
}

export function showShareNotice(message: string, cancel?: () => void): void {
  const root = ensureShareSettings();
  root.querySelector<HTMLElement>(".notice")!.hidden = false;
  const status = root.querySelector<HTMLElement>(".notice [role='status']")!;
  if (status.textContent !== message) status.textContent = message;
  const cancelButton = root.querySelector<HTMLButtonElement>(".cancel-share")!;
  cancelButton.hidden = cancel === undefined;
  cancelButton.onclick = cancel ?? null;
}
