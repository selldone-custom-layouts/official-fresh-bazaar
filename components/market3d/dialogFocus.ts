import type { Directive } from "vue";

const focusable = 'button:enabled, a[href], input:enabled, [tabindex="0"]';
const previous = new WeakMap<HTMLElement, HTMLElement>();

function cycle(event: KeyboardEvent) {
  if (event.key !== "Tab") return;
  const controls = (event.currentTarget as HTMLElement).querySelectorAll<HTMLElement>(focusable);
  const first = controls[0], last = controls[controls.length - 1];
  if (document.activeElement === (event.shiftKey ? first : last)) {
    event.preventDefault();
    (event.shiftKey ? last : first)?.focus();
  }
}

export const dialogFocus: Directive<HTMLElement> = {
  mounted(el) {
    if (document.activeElement instanceof HTMLElement) previous.set(el, document.activeElement);
    el.addEventListener("keydown", cycle);
    el.querySelector<HTMLElement>(focusable)?.focus({ preventScroll: true });
  },
  unmounted(el) {
    el.removeEventListener("keydown", cycle);
    const target = previous.get(el);
    if (target?.isConnected) target.focus({ preventScroll: true });
    previous.delete(el);
  },
};
