export function createEventBus() {
  const listeners = new Map();
  return {
    on(topic, fn) {
      if (!listeners.has(topic)) listeners.set(topic, new Set());
      listeners.get(topic).add(fn);
      return () => listeners.get(topic)?.delete(fn);
    },
    emit(topic, payload) {
      listeners.get(topic)?.forEach((fn) => {
        try { fn(payload); } catch (e) { console.error(`bus[${topic}]`, e); }
      });
    },
    clear() { listeners.clear(); },
  };
}

export const bus = createEventBus();
