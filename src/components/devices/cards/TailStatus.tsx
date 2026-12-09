import React from 'react';

/*
 * A status line whose last part (after the last " · ") steps aside when the
 * line would not fit: "Chiusa · tieni premuto" reads "Chiusa" in a narrow card
 * and whole where there is room. It measures the line, so nothing is hidden
 * that would have fitted.
 */
export function TailStatus({ text }: { text: string }) {
  const cut = text.lastIndexOf(' · ');
  const line = React.useRef<HTMLSpanElement>(null);
  const [short, setShort] = React.useState(false);
  React.useLayoutEffect(() => {
    const text = line.current;
    const status = text?.parentElement;
    if (!text || !status || cut < 0) return undefined;
    // The words against the room of the line, to the fraction of a pixel.
    const check = () => {
      if (!short && text.getBoundingClientRect().width > status.getBoundingClientRect().width + 0.5) setShort(true);
    };
    check();
    // The font can arrive after the first look and make the line longer.
    void document.fonts?.ready.then(check);
    if (typeof ResizeObserver === 'undefined') return undefined;
    let width = status.clientWidth;
    const observer = new ResizeObserver(() => {
      if (status.clientWidth === width) return;
      width = status.clientWidth;
      // A new width: the whole sentence again, and look once more.
      if (short) setShort(false);
      else check();
    });
    observer.observe(status);
    return () => observer.disconnect();
  }, [cut, short, text]);
  if (cut < 0) return <>{text}</>;
  // One text node, the whole sentence or its words before the tail.
  return <span ref={line}>{short ? text.slice(0, cut) : text}</span>;
}

/** A status as it is, or with its tail that steps aside when it is a plain sentence. */
export function statusLine(status: React.ReactNode) {
  return typeof status === 'string' ? <TailStatus text={status} /> : status;
}

export default TailStatus;
