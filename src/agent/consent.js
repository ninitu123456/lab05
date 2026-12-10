/** Human-in-the-loop gate (Slide 29 #05). Returns true only on explicit approval (fail closed). */
export async function requestConsent(client, reason) {
  if (client?.requestUserInteraction) {
    const answer = await client.requestUserInteraction({ reason, type: 'confirm', prompt: reason });
    return answer === true; // undefined / null / any other value = no consent
  }
  return window.confirm(`[AI agent request]\n${reason}`);
}