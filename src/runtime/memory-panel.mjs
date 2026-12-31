// @chobits/character-runtime — source: Chobits-Chii-Runtime/src/memory-panel.mjs
// Standalone React factory, also embedded by the DSH classic-script build.
export function createMemoryPanel(React, run, client) {
  const h = React.createElement;
  const row = { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 };
  const line = { ...row, justifyContent: 'space-between' };
  const box = {
    border: '1px solid color-mix(in srgb,currentColor 18%, transparent)',
    borderRadius: 8,
    padding: '7px 10px',
    background: 'transparent',
    color: 'inherit',
    fontSize: 13
  };
  const names = { mascot: 'Mascot', livetalk: 'LiveTalk', dsh: 'DSH' };
  return function MemoryPanel({ target = '' }) {
    const [state, set] = React.useState(null);
    const [busy, wait] = React.useState(true);
    const [msg, show] = React.useState('');
    const [matches, found] = React.useState(null);
    const [character, choose] = React.useState('chii-default');
    const [edit, setEdit] = React.useState(null);
    const draftKey = React.useRef(null);
    const form = React.useRef(null);
    async function perform(action, value = '', id = character) {
      const fields = form.current.elements;
      wait(true);
      show('');
      try {
        const result = await run(action, {
          character: id,
          value,
          ...(action === 'login'
            ? {
                code: fields.code.value.trim(),
                endpoint: fields.endpoint.value.trim(),
                target: fields.targetUrl?.value.trim(),
                smart: !!fields.smart?.checked
              }
            : {})
        });
        setEdit(null);
        if (action === 'search' && result) found(result.matches);
        else {
          found(null);
          set(result);
          choose(id);
        }
        if ((action === 'save' || action === 'analyze') && result) {
          fields.note.value = '';
          show(result.notice || '已处理，见下方记忆');
        }
        if (action === 'task') {
          const cmd = JSON.parse(value);
          if (cmd.op === 'plan' || cmd.op === 'create' || cmd.op === 'command') {
            fields.reminder.value = '';
            draftKey.current = null;
          }
          show(
            {
              command: result.message || result.notice || '已处理',
              create: '已创建草稿，请核对时间后确认',
              confirm: '提醒已安排',
              snooze: '已延期',
              cancel: '提醒已取消',
              complete: '已完成'
            }[cmd.op]
          );
        }
        if (result?.notice) show(result.notice);
        if (action === 'addDate' && result) {
          fields.dateName.value = '';
          fields.dateDay.value = '';
          fields.annual.checked = false;
          show('日期已保存');
        }
        if (action === 'login' && result) show('登录成功');
        if (!result && action !== 'status' && action !== 'logout') show('授权已失效，请重新登录');
      } catch (error) {
        if (action === 'task' && String(error).includes('429')) {
          show('规划请求达到限额或服务繁忙，请稍后再试。');
          return;
        }
        if (action === 'task' && JSON.parse(value).op === 'plan') {
          show('未生成计划，请检查时间范围、目标或模型连接，确认没有敏感信息后重试');
          return;
        }
        if (action === 'task') {
          show(
            String(error).includes('422')
              ? '请填写将来的明确时间和事项，例如“明天上午九点提醒我开会”。请勿填写敏感信息。'
              : '未找到唯一匹配的任务，或任务已更新。请刷新后选择具体任务'
          );
          return;
        }
        if (['calculator', 'calendarApp', 'saveNotes', 'undoTool'].includes(action)) {
          show('本地操作失败，请检查权限、文件名或应用状态');
          return;
        }
        if (action === 'exportToday') {
          show('导出失败。请在可写目录选择新的 .ics 文件名，已有文件不会被覆盖。');
          return;
        }
        if (action === 'copyToday') {
          show('复制失败，请检查设备授权和剪贴板权限。');
          return;
        }
        show('操作失败，请检查服务、配对码和输入内容，再重试');
      } finally {
        wait(false);
      }
    }
    React.useEffect(() => {
      void perform('status');
    }, []);
    React.useEffect(() => {
      if (client === 'dsh' || !state?.current || busy) return;
      let disposed = false;
      const tick = setInterval(async () => {
        if (document.hidden) return;
        try {
          const result = await run('taskList', { character });
          if (!disposed && result?.current === state.current)
            set((old) => (old?.current === result.current ? { ...old, ...result } : old));
        } catch {
          /* Preserve the previous list when offline. */
        }
      }, 5000);
      return () => {
        disposed = true;
        clearInterval(tick);
      };
    }, [state?.current, character, busy]);
    const button = (label, action, value, confirmText) =>
      h(
        'button',
        {
          type: 'button',
          style: { ...box, cursor: 'pointer' },
          disabled: busy,
          onClick: () => {
            if (!confirmText || window.confirm(confirmText)) void perform(action, value);
          }
        },
        label
      );
    const input = (name, placeholder, extra = {}) =>
      h('input', {
        readOnly: busy,
        name,
        placeholder,
        'aria-label': placeholder,
        style: { ...box, boxSizing: 'border-box', minWidth: 100, width: '100%', flex: '1 1 160px' },
        ...extra
      });
    const submit = (value, label) =>
      h(
        'button',
        { type: 'submit', value, style: { ...box, cursor: 'pointer', fontWeight: 600 }, disabled: busy },
        label
      );
    const title = (label) => h('strong', { style: { fontSize: 14 } }, label);
    const detail = (label, child) => h('label', { style: { display: 'grid', gap: 5 } }, label, child);
    function taskPanel(tasks) {
      const create = (planning = false) => {
        const text = form.current.elements.reminder.value.trim();
        if (!text) {
          show('请填写时间和事项');
          return;
        }
        const op =
          planning === true || /^(?:请)?(?:帮我|给我)?(?:规划|拆解|安排一下|制定计划)/.test(text)
            ? 'plan'
            : 'command';
        if (draftKey.current?.text !== text || draftKey.current?.op !== op)
          draftKey.current = { op, text, request: crypto.randomUUID() };
        void perform('task', JSON.stringify(draftKey.current));
      };
      const format = new Intl.DateTimeFormat('zh-CN', {
        timeZone: 'Asia/Shanghai',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
      });
      return h(
        'section',
        { 'data-chii-tasks': '', style: { display: 'grid', gap: 10, borderTop: box.border, paddingTop: 12 } },
        h('div', { style: line }, title('定时提醒 · ' + tasks.length), h('small', null, '北京时间')),
        h(
          'small',
          null,
          '支持每天、工作日、每周一等周期。可输入“确认提醒”“把开会改到明天九点”“开会延期十分钟”“取消提醒开会”。需至少一端在线。'
        ),
        h(
          'div',
          { style: row },
          input('reminder', '例如，今晚八点提醒我继续开发 Mascot', {
            maxLength: 220,
            key: character,
            onKeyDown: (e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                e.preventDefault();
                create();
              }
            }
          }),
          h('button', { type: 'button', style: box, disabled: busy, onClick: create }, '发送指令'),
          h(
            'button',
            { type: 'button', disabled: busy, style: box, onClick: () => create(true) },
            'DeepSeek 拆解计划'
          )
        ),
        h(
          'small',
          null,
          '复杂目标可交给局域网 DeepSeek 拆解。按北京时间 09–12、13–18 点排期。前置步骤完成后才会提醒下一步。'
        ),
        state.question ? h('strong', null, state.question) : null,
        h('div', { style: line }, title('今日任务与总结'), h('small', null, state.summary)),
        ...(state.today || [])
          .map((id) => tasks.find((t) => t.id === id))
          .filter(Boolean)
          .map((t) =>
            h('div', { key: 'today' + t.id }, format.format(t.due * 1000).slice(-8) + ' · ' + t.title)
          ),
        h(
          'div',
          { style: row },
          character === 'chii-default'
            ? button(
                state.taskVoice ? '关闭提醒语音' : '开启小叽提醒语音（本次运行）',
                state.taskVoice ? 'taskVoiceOff' : 'taskVoiceOn'
              )
            : null,
          button(
            state.brief ? '关闭建议和晚间总结' : '开启建议和晚间总结（本次运行）',
            state.brief ? 'briefOff' : 'briefOn'
          ),
          state.taskVoice && character === 'chii-default'
            ? button(
                state.detail ? '关闭事项朗读' : '朗读具体事项',
                state.detail ? 'detailOff' : 'detailOn',
                '',
                state.detail
                  ? undefined
                  : '允许将任务标题发给局域网 DeepSeek 翻译，并通过小叽日语声线朗读？附近的人可能听见。'
              )
            : null,
          state.today?.length ? button('复制今日清单', 'copyToday') : null,
          state.today?.length ? button('导出今日日历', 'exportToday') : null
        ),
        h(
          'details',
          { style: box },
          h('summary', null, '本地工具与审计'),
          h('small', null, '仅本机单次授权。本次运行可撤销未变动的导出、复制和仍在运行的独立应用进程。'),
          h(
            'div',
            { style: row },
            state.today?.length ? button('保存任务清单', 'saveNotes') : null,
            state.mac ? button('启动计算器', 'calculator') : null,
            state.mac ? button('启动日历', 'calendarApp') : null
          ),
          ...(state.audit || []).map((x) =>
            h(
              'div',
              { style: line, key: x.id },
              h('small', null, format.format(x.time) + ' · ' + x.label + ' · ' + x.status),
              x.undo ? button('撤销', 'undoTool', x.id) : null
            )
          )
        ),
        state.suggestions?.length ? title('根据长期记忆建议 · 点击生成草稿') : null,
        ...(state.suggestions || []).map((text) =>
          h(
            'button',
            {
              key: text,
              type: 'button',
              style: box,
              disabled: busy,
              onClick: () =>
                perform('task', JSON.stringify({ op: 'create', text, request: crypto.randomUUID() }))
            },
            text
          )
        ),
        ...tasks.map((t) => {
          const first = t.batch && tasks.find((x) => x.batch === t.batch) === t;
          const group = (op, label) =>
            button(
              label,
              'task',
              JSON.stringify({ op, batch: t.batch, version: t.version }),
              op === 'cancelPlan' ? '取消本计划全部未完成步骤？' : undefined
            );
          const act = (op, label, seconds) =>
            button(label, 'task', JSON.stringify({ op, id: t.id, revision: t.revision, seconds }));
          return h(
            'article',
            { key: t.id, style: { ...box, display: 'grid', gap: 7 } },
            h(
              'div',
              { style: line },
              h('strong', { style: { overflowWrap: 'anywhere' } }, t.title),
              h(
                'small',
                null,
                { draft: '待确认', scheduled: '已安排', claimed: '投递中', notified: '已提醒' }[t.state]
              )
            ),
            t.batch
              ? h(
                  'small',
                  null,
                  t.goal +
                    ' · 第 ' +
                    t.step +
                    ' 步 · ' +
                    t.minutes +
                    ' 分钟' +
                    (t.waiting ? ' · 等待完成「' + t.waiting + '」' : '') +
                    (t.deadline ? ' · 截止 ' + format.format(t.deadline * 1000) : '')
                )
              : null,
            t.conflict
              ? h(
                  'div',
                  { style: row },
                  h('small', null, '冲突 · ' + t.conflict),
                  t.alternative
                    ? button(
                        '改到 ' + format.format(t.alternative * 1000),
                        'task',
                        JSON.stringify({
                          op: 'reschedule',
                          id: t.id,
                          revision: t.revision,
                          due: t.alternative
                        })
                      )
                    : h('small', null, '期限内无空档，请调整目标')
                )
              : null,
            h('time', null, (t.repeat ? t.repeat + ' · ' : '') + format.format(t.due * 1000)),
            h(
              'div',
              { style: row },
              first && t.state === 'draft' ? group('acceptPlan', '确认整个计划') : null,
              first ? group('cancelPlan', '取消剩余计划') : null,
              !t.batch && t.state === 'draft' ? act('confirm', '确认提醒') : null,
              t.state === 'notified' ? act('complete', '标记完成') : null,
              !t.batch && ['notified', 'scheduled'].includes(t.state)
                ? [60, 600, 3600].map((seconds) =>
                    h(
                      React.Fragment,
                      { key: seconds },
                      act('snooze', '延期 ' + (seconds === 3600 ? '1 小时' : seconds / 60 + ' 分钟'), seconds)
                    )
                  )
                : null,
              !t.batch ? act('cancel', '取消提醒') : null
            )
          );
        })
      );
    }
    function relationship(r) {
      const caption = h(
        'small',
        null,
        '关系记录按账号和角色共享。每日首次完成聊天 +2、分享新记忆 +1、添加约定 +1。离线不扣分。'
      );
      if (!r)
        return h(
          'section',
          { style: { display: 'grid', gap: 8 } },
          title('我们的关系'),
          caption,
          button('开启关系记录', 'enable')
        );
      const addDate = () => {
        const f = form.current.elements;
        const label = f.dateName.value.trim(),
          day = f.dateDay.value;
        if (!label || !day) {
          show('请填写日期名称和日期');
          return;
        }
        void perform('addDate', JSON.stringify({ label, day, annual: f.annual.checked }));
      };
      return h(
        'section',
        { style: { display: 'grid', gap: 10, borderTop: box.border, paddingTop: 14 } },
        h(
          'div',
          { style: line },
          title('我们的关系 · ' + r.stage),
          h('span', null, '亲密度 ' + r.score + ' / 100')
        ),
        h('progress', { max: 100, value: r.score, 'aria-label': '亲密度', style: { width: '100%' } }),
        caption,
        h(
          'details',
          null,
          h('summary', { style: { cursor: 'pointer' } }, '近期关系事件 · ' + r.events.length),
          ...r.events.map((e) =>
            h(
              'div',
              { key: e.day + e.kind, style: line },
              e.day + ' · ' + names[e.client],
              e.kind + ' +' + e.points
            )
          )
        ),
        h(
          'div',
          { style: line },
          title('主动关怀'),
          button(r.care ? '关闭主动关怀' : '开启主动关怀', r.care ? 'careOff' : 'careOn')
        ),
        h(
          'div',
          { style: line },
          title('陪伴习惯'),
          r.habit
            ? button('关闭并清除习惯', 'learnOff', '', '删除各端的时段统计和反馈？已保存的记忆与提醒会保留。')
            : button('开启习惯学习', 'learnOn')
        ),
        h(
          'small',
          null,
          '仅统计近 28 天完成聊天或保存记忆的日期、三小时时段、客户端和关怀反馈。工作日与周末分开学习。开启主动关怀后，本机按活动间隔估算连续使用，离开 5 分钟重计。只发送是否已满 90 分钟，不采集屏幕或输入内容。局域网模型结合时段和语气生成问候。'
        ),
        r.habit
          ? h(
              'div',
              { style: { ...box, display: 'grid', gap: 5 } },
              h(
                'strong',
                null,
                '互动 ' +
                  r.habit.days +
                  ' 天 · ' +
                  (r.habit.hour === null
                    ? '时段学习中'
                    : r.habit.hour + ':00 – ' + Math.min(22, r.habit.hour + 3) + ':00') +
                  ' · ' +
                  (names[r.habit.preferred] ? names[r.habit.preferred] + ' 优先' : '各端均可')
              ),
              h(
                'span',
                null,
                '关怀间隔 ' +
                  r.habit.interval +
                  ' 天' +
                  (r.care && r.habit.nextDay ? ' · 最早 ' + r.habit.nextDay : '')
              ),
              h(
                'small',
                null,
                '同类日期至少 3 天才会形成偏好。未读会降低频率，已读不表态。可在下方调整每条关怀的反馈。'
              )
            )
          : null,
        client === 'livetalk'
          ? button(
              state.readCare ? '关闭关怀朗读' : '开启关怀朗读（本次运行，小叽日语声线，失败时本机中文）',
              state.readCare ? 'silentCare' : 'readCare'
            )
          : null,
        h(
          'small',
          null,
          '北京时间 09:00 起每天最多一次。重要日期优先，08:00 起提醒。22:00 后静音。需要至少一端在线。'
        ),
        button(r.paused ? '恢复提醒' : '暂停提醒 24 小时', r.paused ? 'resume' : 'pause'),
        h('small', null, '正常聊天后 30 分钟不主动打扰。错过的日期次日可补发。'),
        ...(r.pending || []).map((p) =>
          h(
            'div',
            { key: p.id, style: { ...box, display: 'grid', gap: 8 } },
            title('请确认偏好'),
            h('span', null, '已确认 · ' + p.old),
            h('span', null, '新提取 · ' + p.fact),
            h(
              'div',
              { style: row },
              button('采用新偏好', 'approve', p.id, '确定替换原有偏好并长期保存？'),
              button('保留原记录', 'dismiss', p.id)
            )
          )
        ),
        r.episodes?.length
          ? h(
              'details',
              null,
              h('summary', { style: { cursor: 'pointer' } }, '最近的对话摘要 · ' + r.episodes.length),
              ...r.episodes.map((e) =>
                h(
                  'div',
                  { key: e.time, style: { paddingBlock: 6 } },
                  h('small', null, e.time + ' · ' + e.clients.map((c) => names[c]).join(' / ')),
                  h('div', null, e.summary)
                )
              )
            )
          : null,
        title('重要日期'),
        ...r.dates.map((d) =>
          h(
            'div',
            { key: d.id, style: line },
            d.label + ' · ' + d.day + (d.annual ? ' · 每年' : ''),
            button('移除日期', 'removeDate', d.id, '删除日期和对应提醒？')
          )
        ),
        h(
          'div',
          {
            style: row,
            onKeyDown: (e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                if (!busy) addDate();
              }
            }
          },
          input('dateName', '日期名称', { maxLength: 32 }),
          input('dateDay', '重要日期', { type: 'date' }),
          h('label', null, h('input', { type: 'checkbox', name: 'annual', disabled: busy }), '每年'),
          h(
            'button',
            { type: 'button', disabled: busy, style: { ...box, cursor: 'pointer' }, onClick: addDate },
            '添加日期'
          )
        ),
        h(
          'div',
          { style: line },
          title('关怀与提醒'),
          r.notes.some((n) => !n.seen) ? button('全部已读', 'read') : null
        ),
        r.notes.length ? null : h('small', null, '暂无提醒。点击上方刷新查看其他设备收到的消息。'),
        ...r.notes.map((n) =>
          h(
            'div',
            { style: { fontWeight: n.seen ? 400 : 600 }, key: n.id },
            n.day + ' · ' + n.body,
            n.feedback
              ? h(
                  'div',
                  { style: row },
                  n.answer === 'like' ? '已喜欢' : button('喜欢', 'like', n.id),
                  n.answer === 'less' ? '已减少' : button('少提醒', 'less', n.id)
                )
              : null
          )
        ),
        button(
          '关闭并清空关系记录',
          'clearBond',
          '',
          '将清空亲密度、关系事件、重要日期和提醒。长期记忆会保留。'
        )
      );
    }
    return h(
      'form',
      {
        ref: form,
        'data-chii-memory': client,
        autoComplete: 'off',
        style: {
          ...box,
          padding: 16,
          display: 'grid',
          gap: 12,
          borderRadius: 12,
          minWidth: 0,
          textAlign: 'left'
        },
        onSubmit: (e) => {
          e.preventDefault();
          if (!busy)
            void perform(
              e.nativeEvent.submitter?.value || (state ? 'search' : 'login'),
              e.currentTarget.elements.note?.value.trim()
            );
        }
      },
      h('div', { style: line }, title('小叽的记忆'), state ? button('刷新', 'status') : null),
      state
        ? h(
            React.Fragment,
            null,
            h(
              'div',
              { style: line },
              '记忆账号 · ' + state.subject.slice(0, 10),
              button('退出登录', 'logout', '', '解除这台设备的绑定？')
            ),
            client === 'mascot'
              ? h(
                  'select',
                  {
                    'aria-label': '记忆角色',
                    style: box,
                    disabled: busy,
                    value: character,
                    onChange: (e) => perform('status', '', e.target.value)
                  },
                  h('option', { value: 'chii-default' }, '小叽'),
                  h('option', { value: 'mao' }, 'Mao')
                )
              : null,
            client !== 'dsh'
              ? h(
                  'small',
                  { style: { overflowWrap: 'anywhere' } },
                  state.target +
                    ' · ' +
                    (state.smart ? '智能提取已开启' : '仅明确保存') +
                    ' · 重新登录可更改设置' +
                    (client === 'livetalk' ? '，重连语音后生效' : '')
                )
              : null,
            client !== 'dsh' && state.tasks ? taskPanel(state.tasks) : null,
            h('div', { style: line }, title('已登录设备 · ' + state.devices.length)),
            ...state.devices.map((d) =>
              h(
                'div',
                { key: d.id, style: line },
                names[d.client] + ' · ' + d.id.slice(0, 6),
                d.id === state.current
                  ? '本机'
                  : button('移除', 'revoke', d.id, '确定撤销这台设备的访问权限？')
              )
            ),
            h('div', { style: line }, title('交流风格'), h('span', null, '近期语气 · ' + state.mood)),
            h(
              'div',
              { style: row },
              h(
                'select',
                {
                  style: box,
                  'aria-label': '交流风格',
                  disabled: busy,
                  value: state.style,
                  onChange: (e) => perform('style', e.target.value)
                },
                ...['自然', '温柔', '活泼', '简洁'].map((v) => h('option', { key: v, value: v }, v))
              ),
              button('重置风格与语气', 'reset', '', '恢复默认风格和语气？')
            ),
            h(
              'small',
              null,
              '当前表达 · ' +
                ({ bright: '轻快', gentle: '轻柔', warm: '亲切', neutral: '自然' }[state.delivery] || '自然')
            ),
            relationship(state.relationship),
            title(matches ? '检索结果' : '近期记忆'),
            client === 'dsh'
              ? h('small', null, '智能提取只分析输入框里的内容。偏好保留 30 天，语气保留 24 小时。')
              : null,
            h(
              'div',
              { style: row },
              input('note', '检索关键词或保存的偏好', { maxLength: 512, required: true }),
              submit('search', '查找'),
              submit('save', '保存为记忆'),
              client === 'dsh' ? submit('analyze', '智能提取') : null
            ),
            matches ? button('返回近期记忆', 'status') : null,
            !(matches || state.records).length ? h('small', null, '暂无匹配的记忆') : null,
            ...(matches || state.records).map((r) =>
              h(
                'div',
                { key: r.id, style: line },
                edit?.id === r.id
                  ? h(
                      'div',
                      { style: row },
                      input('revision', '修改记忆', {
                        value: edit.fact,
                        maxLength: 180,
                        onChange: (e) => setEdit({ ...edit, fact: e.target.value }),
                        onKeyDown: (e) => {
                          if (e.key === 'Enter') e.preventDefault();
                        }
                      }),
                      button('修改并长期保留', 'edit', r.id + '|' + edit.fact.trim()),
                      h(
                        'button',
                        { type: 'button', style: box, disabled: busy, onClick: () => setEdit(null) },
                        '取消'
                      )
                    )
                  : h('span', { style: { overflowWrap: 'anywhere' } }, r.fact),
                h(
                  'div',
                  { style: row },
                  r.expires
                    ? r.days > 1
                      ? '提及 ' + r.days + ' 天'
                      : '自动提取'
                    : r.expires === null
                      ? '已确认'
                      : null,
                  r.expires ? new Date(r.expires * 1000).toLocaleDateString() + ' 到期' : null,
                  r.expires ? button('长期保留', 'pin', r.id) : null,
                  edit?.id === r.id
                    ? null
                    : h(
                        'button',
                        { type: 'button', style: box, disabled: busy, onClick: () => setEdit(r) },
                        '修改'
                      ),
                  button('删除', 'forget', r.id, '从所有设备删除这条记忆？')
                )
              )
            )
          )
        : h(
            React.Fragment,
            null,
            h(
              'span',
              null,
              '输入管理员为当前设备签发的配对码。' +
                (client === 'dsh'
                  ? '仅提交面板输入，刷新后需重新登录。'
                  : '登录后会发送问题用于召回，相关记忆仅传给下方指定的对话服务。')
            ),
            detail(
              '记忆服务',
              input('endpoint', '记忆服务地址', {
                type: 'url',
                defaultValue: 'https://anime2real.cn/chobits/memory',
                required: true
              })
            ),
            client !== 'dsh'
              ? detail(
                  client === 'mascot' ? '模型 API 地址' : '语音连接地址',
                  input('targetUrl', '受信任的目标地址', {
                    type: 'url',
                    key: target,
                    defaultValue: target,
                    required: true
                  })
                )
              : null,
            detail(
              '一次性配对码',
              input('code', '一次性配对码', {
                type: 'password',
                required: true,
                autoComplete: 'new-password'
              })
            ),
            client !== 'dsh'
              ? h(
                  'label',
                  { style: row },
                  h('input', { name: 'smart', type: 'checkbox', disabled: busy }),
                  '智能提取 · 每轮对话结束后，你的发言会发送到记忆服务器进行分析。服务器保存提取出的偏好 30 天、语气信息 24 小时。'
                )
              : null,
            submit('login', '登录并绑定设备'),
            msg ? button('重试连接', 'status') : null
          ),
      h('output', { 'aria-live': 'polite' }, busy ? '处理中…' : msg)
    );
  };
}
