// The key, upstream URL and HTTP response never cross the callable boundary.
export function openAITransport(resolveKey) {
  return async (path, body, signal) => {
    if (path !== 'responses' && path !== 'moderations') throw Error('SERVICE');
    try {
      signal.throwIfAborted();
      const key = resolveKey();
      if (typeof key !== 'string' || !key.trim()) throw Error('SERVICE');
      const response = await fetch('https://api.openai.com/v1/' + path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key.trim() },
        redirect: 'error',
        signal,
        body: JSON.stringify(body),
      });
      if (!response.ok) throw Error('SERVICE');
      return await response.json();
    } catch {
      throw Error(signal.aborted ? 'OPENAI_TIMEOUT' : 'SERVICE');
    }
  };
}
