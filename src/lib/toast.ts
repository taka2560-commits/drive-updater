// Short "done" notes at the bottom of the window. Only the Midnight theme shows them (see Toaster);
// failures go to the status bar in every theme and never depend on this.
export interface Toast {
  id: number;
  text: string;
  undo?: () => void;
}

const MAX = 3;
let items: readonly Toast[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function toast(text: string, undo?: () => void) {
  if (document.documentElement.dataset.theme !== 'midnight') return;
  items = [...items, { id: nextId++, text, undo }].slice(-MAX);
  emit();
}

export function dismissToast(id: number) {
  items = items.filter((t) => t.id !== id);
  emit();
}

export const toastStore = {
  subscribe(cb: () => void) {
    listeners.add(cb);
    return () => {
      listeners.delete(cb);
    };
  },
  get: () => items,
};
