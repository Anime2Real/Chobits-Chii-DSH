// @chobits/character-runtime — source: Chobits-Chii-Runtime/src/session-runtime.mjs
// Self-contained for the DSH classic-script bundle. No I/O or authentication.
export function createSessionRuntime({ client, subject, scope = 'local' }) {
  const channels = { mascot: 'chat', livetalk: 'voice', dsh: 'agent' };
  if (typeof client !== 'string' || !Object.hasOwn(channels, client)) throw new TypeError('Invalid client');
  if (!['local', 'temporary', 'account'].includes(scope)) throw new TypeError('Invalid scope');
  if (typeof subject !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(subject)) {
    throw new TypeError('Expected opaque subject');
  }
  // An account subject must come from a verified binding, never a display name or IPC input.
  const userId = scope === 'account' ? 'account:' + subject : scope + ':' + client + ':' + subject;
  const channel = channels[client];

  function hasAsciiControl(value) {
    for (let i = 0; i < value.length; i++) {
      const code = value.charCodeAt(i);
      if (code < 32 || code === 127) return true;
    }
    return false;
  }

  function open(characterId, nativeId, { ephemeral = false } = {}) {
    for (const id of [characterId, nativeId]) {
      if (typeof id !== 'string' || !id.trim() || id !== id.trim() || hasAsciiControl(id)) {
        throw new TypeError('Invalid character or session identifier');
      }
    }
    if (typeof ephemeral !== 'boolean') throw new TypeError('Invalid session policy');
    const transient = ephemeral || scope === 'temporary';
    // JSON tuples avoid delimiter collisions. These keys are opaque to callers, not credentials.
    const sessionId = JSON.stringify([1, client, userId, characterId, transient, nativeId]);
    const memoryKey = transient ? null : JSON.stringify([1, userId, characterId]);
    return Object.freeze({ schemaVersion: 1, client, channel, scope, userId, characterId, sessionId, memoryKey });
  }

  return Object.freeze({ userId, open });
}
