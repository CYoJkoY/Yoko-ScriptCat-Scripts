export function startWhenVideoAppears(
  doc: Document,
  onVideo: () => void,
): () => void {
  const view = doc.defaultView;
  if (view === null) return () => undefined;

  let started = false;
  let disposed = false;
  const watchedRoots = new Set<Node>();

  function findVideo(root: ParentNode): HTMLVideoElement | null {
    if (root instanceof Element && root.localName === "video") {
      return root as HTMLVideoElement;
    }
    const video = root.querySelector("video");
    if (video !== null) return video;

    for (const element of root.querySelectorAll("*")) {
      if (element.shadowRoot === null) continue;
      const shadowVideo = findVideo(element.shadowRoot);
      if (shadowVideo !== null) return shadowVideo;
    }
    return null;
  }

  const observer = new view.MutationObserver((records) => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (node.nodeType !== 1 && node.nodeType !== 11) continue;
        watchShadowRoots(node as ParentNode);
        if (findVideo(node as ParentNode) !== null) {
          start();
          return;
        }
      }
    }
  });

  function watchRoot(root: Document | ShadowRoot): void {
    if (watchedRoots.has(root)) return;
    watchedRoots.add(root);
    observer.observe(root, { childList: true, subtree: true });
    watchShadowRoots(root);
  }

  function watchShadowRoots(root: ParentNode): void {
    const elements =
      root instanceof Element
        ? [root, ...root.querySelectorAll("*")]
        : root.querySelectorAll("*");
    for (const element of elements) {
      if (element.shadowRoot !== null) watchRoot(element.shadowRoot);
    }
  }

  function stop(): void {
    if (disposed) return;
    disposed = true;
    observer.disconnect();
    watchedRoots.clear();
  }

  function start(): void {
    if (started || disposed) return;
    started = true;
    stop();
    onVideo();
  }

  watchRoot(doc);
  if (findVideo(doc) !== null) start();
  return stop;
}
