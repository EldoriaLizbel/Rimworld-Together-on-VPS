"use client";

import { useLayoutEffect, useRef } from "react";
import { createScope, createTimeline, cubicBezier, stagger, utils } from "animejs";

const BOX = '.rt-panel, [data-motion="box"]';
const COMPONENT = '.rt-metrics > div, fieldset, table, [role="tablist"], [data-motion="component"], input, select, textarea, button, .rt-history-chart';
const TEXT = 'h1, h2, h3, p, dt, dd, legend, label';
const excluded = element => element.closest('dialog, [data-motion="skip"], .sr-only, [role="alert"], [role="status"]');
const visible = element => !excluded(element) && element.getClientRects().length > 0;
const outermost = (elements, selector, boundary) => elements.filter(element => {
  const ancestor = element.parentElement?.closest(selector);
  return !ancestor || !boundary.contains(ancestor);
});

// Each mounted panel gets one entrance. Polling and edits keep their DOM and never replay it.
export default function MotionSurface({ as: Tag = "div", children, ...props }) {
  const root = useRef(null);
  useLayoutEffect(() => {
    const element = root.current;
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const seen = new WeakSet();
    const active = new Set();
    let disposed = false;

    function reveal() {
      const boxes = outermost([...element.querySelectorAll(BOX)], BOX, element)
        .filter(box => !seen.has(box) && visible(box));
      boxes.forEach(box => seen.add(box));
      if (!boxes.length || preference.matches || disposed) return;
      // A dashboard entrance stays bounded even for a very large player/mod list.
      const panels = boxes.slice(0, 12);
      const components = panels.flatMap(box => outermost(
        [...box.querySelectorAll(COMPONENT)].filter(visible), COMPONENT, box,
      )).slice(0, 36);
      const texts = panels.flatMap(box => [...box.querySelectorAll(TEXT)].filter(node =>
        visible(node) && !node.querySelector('input, select, textarea, button') &&
        !node.closest('table') && !node.parentElement?.closest(TEXT),
      )).slice(0, 48);
      const targets = [...new Set([...panels, ...components, ...texts])];
      const previous = targets.map(target => [target, target.style.willChange]);
      targets.forEach(target => { target.style.willChange = "transform, opacity"; });
      let scope;
      let finished = false;
      function finish() {
        if (finished) return;
        finished = true;
        scope?.revert();
        previous.forEach(([target, value]) => {
          if (value) target.style.willChange = value;
          else target.style.removeProperty("will-change");
        });
        active.delete(finish);
      }
      active.add(finish);
      scope = createScope({ root: element }).add(() => {
        // Delayed timeline children render lazily: prime them now to prevent a flash.
        utils.set(targets, { opacity: 0 });
        const boxEnd = 300 + Math.min((panels.length - 1) * 45, 180);
        const componentStart = boxEnd - 45;
        const textStart = componentStart + (components.length ? 230 + Math.min((components.length - 1) * 16, 160) : 0);
        const timeline = createTimeline({
          defaults: { ease: cubicBezier(0.18, 0.8, 0.24, 1) },
          onComplete: () => queueMicrotask(finish),
        });
        timeline.add(panels, {
          opacity: [0, 1], y: [18, 0], duration: 300,
          delay: stagger(45, { modifier: value => Math.min(value, 180) }),
        }, 0);
        if (components.length) timeline.add(components, {
          opacity: [0, 1], y: [9, 0], duration: 230,
          delay: stagger(16, { modifier: value => Math.min(value, 160) }),
        }, componentStart);
        if (texts.length) timeline.add(texts, {
          opacity: [0, 1], y: [5, 0], duration: 220,
          delay: stagger(12, { modifier: value => Math.min(value, 180) }),
        }, textStart);
      });
    }

    const finishAll = () => [...active].forEach(finish => finish());
    // A user may interact immediately; focus/pointer input reveals everything first.
    element.addEventListener("focusin", finishAll);
    element.addEventListener("pointerdown", finishAll, true);
    preference.addEventListener("change", finishAll);
    reveal();
    const observer = new MutationObserver(records => {
      if (records.some(record => record.type === "attributes" || [...record.addedNodes].some(node =>
        node.nodeType === 1 && (node.matches(BOX) || node.querySelector(BOX)),
      ))) reveal();
    });
    observer.observe(element, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });
    return () => {
      disposed = true;
      observer.disconnect();
      element.removeEventListener("focusin", finishAll);
      element.removeEventListener("pointerdown", finishAll, true);
      preference.removeEventListener("change", finishAll);
      finishAll();
    };
  }, []);
  return <Tag ref={root} data-motion-root="" {...props}>{children}</Tag>;
}
