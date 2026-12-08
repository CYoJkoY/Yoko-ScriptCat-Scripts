export function retainButtonVisibility(
  root: HTMLElement,
  button: HTMLElement,
  view: Window,
): () => void {
  const targets = root.contains(button) ? [root] : [root, button];
  const properties = ["opacity", "pointer-events"] as const;
  const original = properties.map((property) => ({
    property,
    value: button.style.getPropertyValue(property),
    priority: button.style.getPropertyPriority(property),
  }));
  let hovered = targets.some((target) => target.matches(":hover"));
  let focused = targets.some((target) =>
    target.matches(":focus-visible") ||
    target.querySelector(":focus-visible") !== null
  );

  const contains = (target: EventTarget | null): boolean =>
    target instanceof Node && targets.some((element) => element.contains(target));

  const update = (): void => {
    for (const snapshot of original) {
      const value = hovered || focused
        ? snapshot.value
        : snapshot.property === "opacity" ? "0" : "none";
      const priority = hovered || focused ? snapshot.priority : "important";
      if (
        button.style.getPropertyValue(snapshot.property) === value &&
        button.style.getPropertyPriority(snapshot.property) === priority
      ) continue;
      if (value === "") button.style.removeProperty(snapshot.property);
      else button.style.setProperty(snapshot.property, value, priority);
    }
  };

  const onPointerOver = (): void => {
    hovered = true;
    update();
  };
  const onPointerOut = (event: Event): void => {
    hovered = contains((event as PointerEvent).relatedTarget);
    update();
  };
  const onFocusIn = (event: Event): void => {
    focused = event.target instanceof Element && event.target.matches(":focus-visible");
    update();
  };
  const onFocusOut = (event: Event): void => {
    const next = (event as FocusEvent).relatedTarget;
    focused = contains(next) && next instanceof Element && next.matches(":focus-visible");
    update();
  };
  const onBlur = (): void => {
    hovered = false;
    focused = false;
    update();
  };

  for (const target of targets) {
    target.addEventListener("pointerover", onPointerOver);
    target.addEventListener("pointerout", onPointerOut);
    target.addEventListener("focusin", onFocusIn);
    target.addEventListener("focusout", onFocusOut);
  }
  view.addEventListener("blur", onBlur);
  update();

  return () => {
    for (const target of targets) {
      target.removeEventListener("pointerover", onPointerOver);
      target.removeEventListener("pointerout", onPointerOut);
      target.removeEventListener("focusin", onFocusIn);
      target.removeEventListener("focusout", onFocusOut);
    }
    view.removeEventListener("blur", onBlur);
    for (const snapshot of original) {
      if (snapshot.value === "") button.style.removeProperty(snapshot.property);
      else button.style.setProperty(snapshot.property, snapshot.value, snapshot.priority);
    }
  };
}
