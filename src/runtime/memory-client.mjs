// @chobits/character-runtime — source: Chobits-Chii-Runtime/src/memory-client.mjs
// Embedded in DSH. Callers keep the credential inside the main process or plugin closure.
export function createMemoryClient({ endpoint, client, fetcher = globalThis.fetch }) {
  const url = new URL(endpoint);
  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !(
      url.protocol === 'https:' ||
      (url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname))
    )
  ) {
    throw new Error('Memory endpoint must be HTTPS or loopback');
  }
  if (!['mascot', 'livetalk', 'dsh'].includes(client)) throw new Error('Invalid client');
  const base = url.href.replace(/\/$/, '') + '/v1/';
  async function call(path, token, data, timeout = 1500, method = 'POST') {
    const response = await fetcher(base + path, {
      method,
      redirect: 'error',
      credentials: 'omit',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      ...(method === 'POST' ? { body: JSON.stringify(data) } : {}),
      signal: AbortSignal.timeout(timeout)
    });
    if (!response.ok) throw new Error('Memory HTTP ' + response.status);
    return response.json();
  }
  function device(binding) {
    const { token, subject, device: id } = binding;
    if (
      binding.client !== client ||
      !/^[a-f0-9]{32}$/.test(subject) ||
      !/^[a-f0-9]{32}$/.test(id) ||
      !/^[\w-]{43}$/.test(token)
    )
      throw new Error('Invalid binding');
    return Object.freeze({
      id,
      subject,
      client,
      async verify() {
        const me = await call('me', token, {});
        if (me.subject !== subject || me.device !== id || me.client !== client)
          throw new Error('Binding mismatch');
      },
      manage(character, action = 'status', value = '') {
        return call(
          'manage',
          token,
          { character, action, value },
          action === 'task' && value.includes('"op":"plan"')
            ? 32000
            : action === 'poll' || (action === 'task' && value.includes('"voice":true'))
              ? 18000
              : 4000
        );
      },
      observe(character, text, event) {
        return call('observe', token, { character, text, event }, 16000);
      },
      async context(character, query) {
        const { items, style, mood, stage, today } = await call(
          'recall',
          token,
          { character, query: query.slice(0, 512) },
          650
        );
        const facts = items.map((row) => row.fact);
        if (style && style !== '自然') facts.push('小叽的交流风格：' + style);
        if (mood && mood !== '平静') facts.push('小叽近期的回应语气：' + mood);
        if (stage && stage !== '初识') facts.push('相处阶段为' + stage + '，自然接续相关话题，不提及评分');
        if (today?.length) facts.push('用户标注的今日安排：' + today.join('、'));
        return facts;
      },
      async recall(character, query) {
        const { items } = await call('recall', token, { character, query: query.slice(0, 512) }, 450);
        return items;
      },
      remember(character, text, event) {
        return call('remember', token, { character, text, event }, 16000);
      },
      async ticket() {
        return (await call('ticket', token, {}, 700)).ticket;
      },
      forget(character, record) {
        if (!/^[a-f0-9]{32}$/.test(record)) throw new Error('Invalid record');
        return call('records/' + encodeURIComponent(character) + '/' + record, token, null, 1500, 'DELETE');
      },
      unbind() {
        return call('unbind', token, {});
      }
    });
  }
  return Object.freeze({
    device,
    async bind(code) {
      const binding = await call('bind', null, { client, code: code.trim() });
      device(binding);
      return binding;
    }
  });
}
