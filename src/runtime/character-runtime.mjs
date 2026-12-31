// @chobits/character-runtime — source: Chobits-Chii-Runtime/src/character-runtime.mjs
// Keep this factory self-contained. DSH embeds it into a classic browser script.
export function createCharacterRuntime() {
  const activities = new Map();
  let resting = 'idle';
  let state = resting;

  function dispatch(event) {
    const { type, id } = event;
    const previous = state;
    let accepted = true;
    let fallback = resting;
    const scoped = id !== undefined;
    if (scoped && (typeof id !== 'string' || !id.trim())) throw new TypeError('Invalid activity id');

    switch (type) {
      case 'think':
      case 'speak': {
        if (!scoped) throw new TypeError('Missing activity id');
        const activity = type === 'speak' ? 'speaking' : 'thinking';
        accepted = activities.get(id) !== activity;
        activities.set(id, activity);
        break;
      }
      case 'finish':
        if (!scoped) throw new TypeError('Missing activity id');
        accepted = activities.delete(id);
        break;
      case 'fail':
      case 'interrupt':
        if (scoped) accepted = activities.delete(id);
        else activities.clear();
        fallback = type === 'fail' ? 'error' : 'interrupted';
        break;
      case 'listen':
      case 'reset':
        if (scoped) throw new TypeError('Unexpected activity id');
        if (type === 'reset') activities.clear();
        resting = type === 'listen' ? 'listening' : 'idle';
        fallback = resting;
        break;
      default:
        throw new TypeError('Unknown character event: ' + type);
    }

    // Stale completions cannot dismiss an error or an interruption. Speaking
    // takes precedence until the last audio producer (including playback) ends.
    if (accepted) {
      state = fallback;
      for (const activity of activities.values()) {
        state = activity;
        if (state === 'speaking') break;
      }
    }
    return { previous, state, changed: previous !== state, accepted };
  }

  return { getState: () => state, dispatch };
}
