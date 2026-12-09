import { useEffect } from 'react';
import { registerTool } from '../lib/webmcp.js';
import { queryEvidenceTelemetryInput, compareBanTimelineInput, toInputSchema, parseInput } from './schemas.js';
import { fetchTelemetry } from './telemetryTools.js';
import { queryBanLog } from './banTimelineTool.js';

/**
 * Homework 2 — typed WebMCP toolkit (Slide 31).
 * registerTool() guards with 'modelContext' in navigator (lib/webmcp.js);
 * every tool is unregistered on unmount → zero ghost tools.
 */
export function useAgentToolkit() {
  useEffect(() => {
    const cleanups = [
      registerTool({
        name: 'queryEvidenceTelemetry',
        description:
          'Inspects fps stability, vertical recoil angle and audio-video desync for one reel (synthetic demo telemetry).',
        inputSchema: toInputSchema(queryEvidenceTelemetryInput),
        readOnlyHint: true,
        annotations: { readOnlyHint: true },
        execute: async (input) => fetchTelemetry(parseInput(queryEvidenceTelemetryInput, input).reelId),
      }),
      registerTool({
        name: 'compareBanTimeline',
        description:
          'Compares the sourced official ban timeline against the 60fps handcam POV clip timestamps of the reel’s player.',
        inputSchema: toInputSchema(compareBanTimelineInput),
        readOnlyHint: true,
        annotations: { readOnlyHint: true },
        execute: async (input) => queryBanLog(parseInput(compareBanTimelineInput, input).reelId),
      }),
    ];
    return () => cleanups.forEach((unregister) => unregister());
  }, []);
}