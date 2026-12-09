/** Human-in-the-loop gate (Slide 29 #05). Returns true only on explicit approval. */
export async function requestConsent(client, reason) {
  if (client?.requestUserInteraction) {
    const answer = await client.requestUserInteraction({ reason, type: 'confirm', prompt: reason });
    return answer !== false;
  }
  return window.confirm(`[AI agent request]\n${reason}`);
}