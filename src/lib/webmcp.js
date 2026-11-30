// W3C WebMCP wrapper. Real browser: navigator.modelContext.
// Dev fallback (no browser support yet): window.__webmcp.call(name, input) to test tools from DevTools.
const devRegistry = new Map();

function getModelContext() {
  if (typeof navigator !== 'undefined' && 'modelContext' in navigator) return navigator.modelContext;
  return null;
}

export const isWebMcpSupported = () => getModelContext() !== null;

/** Registers a tool and returns its teardown (unregisterTool) for useEffect cleanup */
export function registerTool(tool) {
  const mc = getModelContext();
  if (mc) {
    mc.registerTool(tool);
    return () => mc.unregisterTool(tool.name);
  }
  if (import.meta.env.DEV) {
    devRegistry.set(tool.name, tool);
    window.__webmcp = {
      list: () => [...devRegistry.keys()],
      call: (name, input = {}) => {
        const t = devRegistry.get(name);
        if (!t) throw new Error(`Tool not registered: ${name}`);
        return t.execute(input, devClient);
      },
    };
    return () => devRegistry.delete(tool.name);
  }
  return () => {};
}

// Dev stand-in for the agent client's consent prompt
const devClient = {
  async requestUserInteraction({ reason } = {}) {
    return window.confirm(`[AI agent request]\n${reason}`);
  },
};