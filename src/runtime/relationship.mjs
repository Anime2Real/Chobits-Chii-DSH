// @chobits/character-runtime — source: Chobits-Chii-Runtime/src/relationship.mjs
// A single atomic server claim wins across devices. The shared inbox survives a lost push.
export function deliveryMotion(cue) {
  switch (cue) {
    case 'welcome':
      return 'Wave';
    case 'stretch':
      return 'Body_sway';
    case 'rest':
      return 'Head_roll';
    case 'nod':
      return 'Head_pitch';
    case 'bright':
      return 'Smile';
    case 'gentle':
      return 'Blink';
    case 'warm':
      return 'Cheek';
    default:
      return undefined;
  }
}

export function watchRelationship(resolve, display, delay = 60000, onDelivery = () => {}) {
  let stopped = false;
  let timer;
  let taskTimer;
  async function tasks() {
    let wait = 10000;
    try {
      const current = resolve();
      if (!current || current.busy || !current.device.id) return;
      const { device, character } = current;
      const { task, brief } = await device.manage(
        character,
        'task',
        JSON.stringify({
          op: 'claim',
          voice: current.taskVoice === true,
          detail: current.detail === true,
          ...(current.brief ? { brief: true } : {})
        })
      );
      if ((!task && !brief) || stopped) return;
      const latest = resolve();
      if (
        !latest ||
        latest.busy ||
        latest.character !== character ||
        latest.device.id !== device.id ||
        latest.device.subject !== device.subject
      )
        return;
      if (!task) {
        if (latest.brief) await display({ id: brief.id, kind: 'task', body: brief.title }, character, 'nod');
        return;
      }
      const delivered = await display(
        {
          id: task.id,
          kind: 'task',
          body: task.title,
          pcm: latest.taskVoice && (!current.detail || latest.detail) ? task.pcm : undefined
        },
        character,
        'nod'
      );
      if (delivered === false) return;
      wait = 16000;
      await device.manage(
        character,
        'task',
        JSON.stringify({ op: 'ack', id: task.id, revision: task.revision })
      );
    } catch {
      // An unacknowledged lease can be reclaimed by another device.
    } finally {
      if (!stopped) {
        taskTimer = setTimeout(tasks, wait);
        taskTimer.unref?.();
      }
    }
  }
  taskTimer = setTimeout(tasks, 4500);
  taskTimer.unref?.();
  // Keep only a local duration estimate. A suspended machine or five-minute break starts over.
  let tracking = false,
    identity,
    started,
    last,
    nextMotion,
    sequence = 0;
  async function poll() {
    try {
      const current = resolve();
      const now = Date.now();
      const key = current && [current.device.subject, current.device.id, current.character].join('/');
      if (key !== identity) {
        tracking = false;
        started = last = nextMotion = undefined;
        identity = key;
      }
      if (tracking && current) {
        const idle = current.idleSeconds?.() ?? Infinity;
        if (idle >= 300 || now < last || now - last > 150000) started = undefined;
        if (idle < 60 && started === undefined) started = now;
        last = now;
      }
      if (current && !current.busy) {
        const { device, character } = current;
        const work = tracking && started !== undefined && now - started >= 90 * 60000;
        const mode = 'v46' + (work ? '-work' : '') + (current.voice ? '-voice' : '');
        const { notice, delivery, track } = await device.manage(character, 'poll', mode);
        const latest = stopped ? null : resolve();
        if (
          latest &&
          latest.device.subject === device.subject &&
          latest.device.id === device.id &&
          latest.character === character
        ) {
          tracking = track === true;
          if (!tracking) started = nextMotion = undefined;
          if (latest.busy) return;
          let cue = delivery || 'neutral';
          if (tracking && notice?.kind === 'care') {
            cue = work ? 'rest' : cue === 'gentle' ? 'nod' : 'welcome';
            nextMotion = now + 6 * 60000;
          } else if (tracking && !notice && started !== undefined && now >= (nextMotion ?? 0)) {
            cue = ['nod', 'stretch', 'gentle', 'warm'][sequence++ % 4];
            nextMotion = now + 6 * 60000;
          }
          onDelivery(cue, character);
          if (notice) await display(notice, character, cue);
        }
      }
    } catch {
      /* Offline, expired, or notifications disabled. Retry without affecting chat. */
    } finally {
      if (!stopped) {
        timer = setTimeout(poll, delay);
        timer.unref?.();
      }
    }
  }
  timer = setTimeout(poll, 3000);
  timer.unref?.();
  return () => {
    stopped = true;
    clearTimeout(timer);
    clearTimeout(taskTimer);
  };
}
