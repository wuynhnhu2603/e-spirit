import {main, qs, api, esc, pageTitle, crumbs, submit, errorBox, empty, failure} from './common.js'

export async function calendar() {
  pageTitle('Lịch âm dương')
  const today = await api('/calendar/today')
  const rawYear = Number(qs.get('year'))
  const rawMonth = Number(qs.get('month'))
  const year = Number.isInteger(rawYear) && rawYear >= 1800 && rawYear <= 2199 ? rawYear : today.year
  const month = Number.isInteger(rawMonth) && rawMonth >= 1 && rawMonth <= 12 ? rawMonth : today.month
  const {days} = await api('/calendar/month?year=' + year + '&month=' + month)
  const selected = days.find(d => d.solar_date === qs.get('date')) || days.find(d => d.solar_date === today.solar_date) || days[0]
  const offset = (new Date(days[0].solar_date + 'T00:00:00Z').getUTCDay() + 6) % 7

  function shift(delta, label) {
    const d = new Date(Date.UTC(year, month - 1 + delta, 1))
    const y = d.getUTCFullYear()
    return y >= 1800 && y <= 2199
      ? '<a class="btn secondary" href="?year=' + y + '&amp;month=' + (d.getUTCMonth() + 1) + '">' + label + '</a>'
      : ''
  }

  main.innerHTML =
    crumbs('Lịch âm dương') +
    '<h1>Lịch âm dương</h1>' +
    '<div class="cols">' +
    '<section class="panel stack">' +
    '<div class="split">' +
    '<h2>Tháng ' + month + ' / ' + year + '</h2>' +
    '<div class="actions">' + shift(-1, '← Tháng trước') + '<a class="btn secondary" href="/calendar">Hôm nay</a>' + shift(1, 'Tháng sau →') + '</div>' +
    '</div>' +
    '<div class="calendar">' +
    ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map(s => '<b class="calendar-weekday">' + s + '</b>').join('') +
    '<span></span>'.repeat(offset) +
    days.map(d => {
      const isToday = d.solar_date === today.solar_date
      const isSpecial = d.is_first_day || d.is_full_moon || Boolean(d.special_event)
      return '<button type="button" class="day" data-day="' + d.day + '"' +
        (isToday ? ' data-today="true"' : '') +
        (isSpecial ? ' data-special="true"' : '') +
        ' aria-label="Ngày ' + d.day + ', âm lịch ' + d.lunar_day + '/' + d.lunar_month + '">' +
        d.day + '<small>' + d.lunar_day + '/' + d.lunar_month + '</small></button>'
    }).join('') +
    '</div>' +
    '</section>' +
    '<aside class="panel stack" id="dayinfo"></aside>' +
    '</div>' +
    '<section class="panel block stack">' +
    '<h2>Đổi ngày âm dương</h2>' +
    '<form id="solar" class="row converter-form">' +
    '<label>Ngày dương lịch<input required type="date" min="1800-01-01" max="2199-12-31" name="date"></label>' +
    '<button type="submit">Đổi sang âm lịch</button>' +
    '<div class="converter-output">' + errorBox + '<output></output></div>' +
    '</form>' +
    '<form id="lunar" class="row converter-form">' +
    '<label>Ngày âm<input type="number" name="day" min="1" max="30" required></label>' +
    '<label>Tháng âm<input type="number" name="month" min="1" max="12" required></label>' +
    '<label>Năm âm<input type="number" name="year" min="1800" max="2199" value="' + year + '" required></label>' +
    '<label class="checklabel"><input type="checkbox" name="leap">Tháng nhuận</label>' +
    '<button type="submit">Đổi sang dương lịch</button>' +
    '<div class="converter-output">' + errorBox + '<output></output></div>' +
    '</form>' +
    '</section>'

  function show(d) {
    main.querySelectorAll('.day').forEach(b => b.setAttribute('aria-pressed', Number(b.dataset.day) === d.day))
    const hours = d.auspicious_hours.filter(h => h.is_auspicious)
    main.querySelector('#dayinfo').innerHTML =
      '<div class="stack">' +
      '<div>' +
      '<p class="eyebrow">' + esc(d.day_of_week) + ' · ' + esc(d.solar_date.split('-').reverse().join('/')) + '</p>' +
      '<h2>' + d.lunar_day + ' tháng ' + d.lunar_month + (d.is_leap_month ? ' nhuận' : '') + '</h2>' +
      '<p class="meta">Ngày ' + esc(d.can_chi_day) + ' · Tháng ' + esc(d.can_chi_month) + ' · Năm ' + esc(d.can_chi_year) + '</p>' +
      '</div>' +
      (d.special_event ? '<div><span class="event-badge">' + esc(d.special_event) + '</span></div>' : '') +
      (d.spiritual_reminder ? '<p class="hint">' + esc(d.spiritual_reminder) + '</p>' : '') +
      '<div><h3>Giờ hoàng đạo</h3>' +
      '<ul class="hours-grid">' +
      hours.map(h => '<li><strong>' + esc(h.name) + '</strong><span>' + esc(h.time_range) + '</span></li>').join('') +
      '</ul></div>' +
      '</div>'
  }

  main.querySelector('.calendar').onclick = e => {
    const b = e.target.closest('.day')
    if (b) show(days.find(d => d.day === Number(b.dataset.day)))
  }
  show(selected)

  for (const id of ['solar', 'lunar']) {
    const form = main.querySelector('#' + id)
    submit(form, async data => {
      const output = form.querySelector('output')
      output.textContent = ''
      if (id === 'solar') {
        const d = await api('/calendar/convert-solar?date=' + data.get('date'))
        output.textContent = 'Âm lịch · ' + d.lunar_day + '/' + d.lunar_month + '/' + d.lunar_year + (d.is_leap_month ? ' (tháng nhuận)' : '')
      } else {
        const p = new URLSearchParams(data)
        p.set('is_leap_month', data.has('leap'))
        p.delete('leap')
        const d = await api('/calendar/convert-lunar?' + p)
        output.textContent = 'Dương lịch · ' + d.solar_date.split('-').reverse().join('/')
      }
    })
  }
}

function formatMessage(text) {
  return esc(text)
    .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(\/articles\/[a-zA-Z0-9_-]+)/g, '<a href="$1">$1</a>')
}

function renderMessageRows(container, rows) {
  container.innerHTML = rows.length
    ? rows.map(m =>
        '<div class="message ' + (m.sender === 'user' ? 'mine' : '') + '">' +
        '<span class="message-sender">' + (m.sender === 'user' ? 'Bạn' : 'E-Spirit') + '</span>' +
        formatMessage(m.content) +
        '</div>'
      ).join('')
    : empty('Chưa có tin nhắn. Hãy đặt câu hỏi về nghi lễ, lễ vật hoặc văn khấn.')
  container.scrollTop = container.scrollHeight
}

const SUGGESTIONS = [
  'Chuẩn bị lễ vật cúng Giỗ Đầu gồm những gì?',
  'Hôm nay âm lịch là ngày nào, có cần lưu ý gì không?',
  'Cách bày mâm cúng gia tiên ngày giỗ sao cho đúng?',
  'Những điều kiêng kỵ cần tránh khi làm lễ cúng giỗ?',
]

function guestChat() {
  const KEY = 'espirit:guest-chat:v1'
  let store = {activeId: null, sessions: []}
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null')
    if (saved && Array.isArray(saved.sessions)) store = saved
  } catch {}

  function createLocalSession() {
    const s = {id: Date.now(), title: 'Cuộc trò chuyện mới', interactionId: null, messages: []}
    store.sessions.unshift(s)
    store.activeId = s.id
    saveStore()
    return s
  }

  function saveStore() {
    try {
      localStorage.setItem(KEY, JSON.stringify(store))
    } catch {}
  }

  if (!store.sessions.length) createLocalSession()
  if (!store.sessions.some(s => s.id === store.activeId)) {
    store.activeId = store.sessions[0].id
  }

  function render() {
    const current = store.sessions.find(s => s.id === store.activeId) || store.sessions[0]
    main.innerHTML =
      crumbs('Trợ lý') +
      '<div class="section-head"><h1>Trợ lý E-Spirit</h1></div>' +
      '<p class="hint">Hỏi đáp về nghi lễ thờ cúng, lễ vật, cách bày trí, văn khấn và lịch âm Việt Nam.</p>' +
      '<div class="chatlayout">' +
      '<aside class="panel stack chat-sidebar">' +
      '<button type="button" id="new-local">+ Cuộc trò chuyện mới</button>' +
      '<div class="session-list">' +
      store.sessions.map(s =>
        '<button type="button" class="plain session-link' + (s.id === current.id ? ' is-active' : '') + '" data-sid="' + s.id + '">' + esc(s.title) + '</button>'
      ).join('') +
      '</div>' +
      '</aside>' +
      '<section class="panel stack">' +
      '<div class="split">' +
      '<h2>' + esc(current.title) + '</h2>' +
      (current.messages.length ? '<button type="button" class="secondary" id="delete-local">Xóa cuộc trò chuyện</button>' : '') +
      '</div>' +
      '<div class="messages" aria-live="polite"></div>' +
      (!current.messages.length
        ? '<div class="chips chat-suggestions">' +
          SUGGESTIONS.map(q => '<button type="button" class="chip" data-suggest="' + esc(q) + '">' + esc(q) + '</button>').join('') +
          '</div>'
        : '') +
      '<form id="send" class="stack">' +
      '<label>Câu hỏi của bạn<textarea name="content" required maxlength="4000" placeholder="Mâm cúng cần chuẩn bị lễ vật gì?"></textarea></label>' +
      errorBox +
      '<div class="actions"><button type="submit">Gửi câu hỏi</button></div>' +
      '</form>' +
      '</section>' +
      '</div>'

    const messagesEl = main.querySelector('.messages')
    renderMessageRows(messagesEl, current.messages)

    main.querySelector('#new-local').onclick = () => {
      createLocalSession()
      render()
    }

    main.querySelectorAll('[data-sid]').forEach(btn => {
      btn.onclick = () => {
        store.activeId = Number(btn.dataset.sid)
        saveStore()
        render()
      }
    })

    const delBtn = main.querySelector('#delete-local')
    if (delBtn) {
      delBtn.onclick = () => {
        if (!confirm('Xóa cuộc trò chuyện này?')) return
        store.sessions = store.sessions.filter(s => s.id !== current.id)
        if (!store.sessions.length) createLocalSession()
        else store.activeId = store.sessions[0].id
        saveStore()
        render()
      }
    }

    const form = main.querySelector('#send')
    const textarea = form.querySelector('textarea')
    main.querySelectorAll('[data-suggest]').forEach(btn => {
      btn.onclick = () => {
        textarea.value = btn.dataset.suggest
        form.requestSubmit()
      }
    })

    textarea.addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault()
        form.requestSubmit()
      }
    })

    submit(form, async data => {
      const content = String(data.get('content') || '').trim()
      if (!content) throw new Error('Hãy nhập câu hỏi.')

      const priorHistory = current.messages.map(m => ({sender: m.sender, content: m.content}))
      if (!current.messages.length) {
        current.title = content.slice(0, 40) + (content.length > 40 ? '…' : '')
      }
      current.messages.push({sender: 'user', content})
      saveStore()
      renderMessageRows(messagesEl, [
        ...current.messages,
        {sender: 'assistant', content: 'Đang suy nghĩ câu trả lời…'},
      ])
      form.reset()

      try {
        const res = await api('/chat/ask', 'POST', {
          message: content,
          history: priorHistory,
          previous_interaction_id: current.interactionId || null,
        })
        current.interactionId = res.interaction_id || current.interactionId
        current.messages.push({sender: 'assistant', content: res.reply})
        saveStore()
        render()
        main.querySelector('#send textarea')?.focus()
      } catch (err) {
        renderMessageRows(messagesEl, current.messages)
        throw err
      }
    })
  }

  render()
}

export async function chat() {
  pageTitle('Trợ lý E-Spirit')
  if (!sessionStorage.getItem('token')) {
    guestChat()
    return
  }

  const path = '/chat/sessions'
  const offset = Math.max(0, Number(qs.get('skip')) || 0)
  const {items, total} = await api(path + '?limit=20&skip=' + offset, 'GET', undefined, true)
  const id = Number(qs.get('session') || items[0]?.id) || null
  const history = id ? await api(path + '/' + id + '/messages', 'GET', undefined, true) : null
  main.innerHTML =
    crumbs('Trợ lý') +
    '<div class="section-head"><h1>Trợ lý E-Spirit</h1></div>' +
    '<p class="hint">Hỏi đáp về nghi lễ thờ cúng, lễ vật, cách bày trí, văn khấn và lịch âm Việt Nam.</p>' +
    '<div class="chatlayout">' +
    '<aside class="panel stack chat-sidebar">' +
    '<form id="new"><button type="submit">+ Cuộc trò chuyện mới</button>' + errorBox + '</form>' +
    '<div class="session-list">' +
    items.map(s =>
      '<a class="session-link' + (s.id === id ? ' is-active' : '') + '" href="?session=' + s.id + '&amp;skip=' + offset + '">' + esc(s.title) + '</a>'
    ).join('') +
    '</div>' +
    (offset > 0 || offset + 20 < total
      ? '<div class="split">' +
        (offset > 0 ? '<a class="btn secondary" href="?skip=' + Math.max(0, offset - 20) + '">Trang trước</a>' : '<span></span>') +
        (offset + 20 < total ? '<a class="btn secondary" href="?skip=' + (offset + 20) + '">Trang sau</a>' : '') +
        '</div>'
      : '') +
    '</aside>' +
    '<section class="panel stack">' +
    '<div class="split">' +
    '<h2>' + esc(history?.session_title || 'Cuộc trò chuyện mới') + '</h2>' +
    (id ? '<button type="button" class="secondary" id="delete">Xóa cuộc trò chuyện</button>' : '') +
    '</div>' +
    '<div class="messages" aria-live="polite"></div>' +
    '<form id="send" class="stack">' +
    '<label>Câu hỏi của bạn<textarea name="content" required placeholder="Mâm cúng cần chuẩn bị lễ vật gì?"></textarea></label>' +
    errorBox +
    '<div class="actions"><button type="submit">Gửi câu hỏi</button></div>' +
    '</form>' +
    '</section>' +
    '</div>'

  let active = id
  const messages = main.querySelector('.messages')
  renderMessageRows(messages, history?.messages || [])

  submit(main.querySelector('#new'), async () => {
    const s = await api(path, 'POST', {}, true)
    location.assign('?session=' + s.id)
  })

  const form = main.querySelector('#send')
  submit(form, async data => {
    const content = data.get('content').trim()
    if (!content) throw new Error('Hãy nhập câu hỏi.')
    if (!active) {
      const s = await api(path, 'POST', {title: content.slice(0, 80)}, true)
      active = s.id
      window.history.replaceState(null, '', '?session=' + active)
    }
    await api(path + '/' + active + '/messages', 'POST', {content}, true)
    form.reset()
    location.replace('?session=' + active)
  })

  const del = main.querySelector('#delete')
  if (del) {
    del.onclick = async () => {
      if (!confirm('Xóa cuộc trò chuyện này cùng các tin nhắn?')) return
      del.disabled = true
      try {
        await api(path + '/' + active, 'DELETE', undefined, true)
        location.assign('/chat')
      } catch (e) {
        form.querySelector('.error').textContent = failure(e)
        del.disabled = false
      }
    }
  }
}

export function floatingChat() {
  const widget = document.createElement('section')
  widget.className = 'floating-chat'
  widget.innerHTML =
    '<button type="button" class="floating-chat-toggle" aria-expanded="false" aria-controls="floating-chat-panel">' +
    'Hỏi E-Spirit</button>' +
    '<div class="floating-chat-panel" id="floating-chat-panel" hidden>' +
    '<div class="floating-chat-heading"><div><strong>Trợ lý E-Spirit</strong><small>Hỏi nhanh về nghi lễ và lịch âm</small></div>' +
    '<button type="button" class="plain floating-chat-close" aria-label="Đóng khung trò chuyện">×</button></div>' +
    '<div class="floating-chat-messages" aria-live="polite"><p class="hint">Xin chào! Bạn muốn tìm hiểu điều gì?</p></div>' +
    '<form class="floating-chat-form">' +
    '<label class="sr-only" for="floating-chat-input">Câu hỏi của bạn</label>' +
    '<textarea id="floating-chat-input" name="content" rows="2" required maxlength="4000" placeholder="Nhập câu hỏi…"></textarea>' +
    '<p class="error" role="alert"></p>' +
    '<div class="floating-chat-actions"><a href="/chat">Mở trợ lý đầy đủ</a><button type="submit">Gửi</button></div>' +
    '</form>' +
    '</div>'
  document.body.append(widget)

  const toggle = widget.querySelector('.floating-chat-toggle')
  const panel = widget.querySelector('.floating-chat-panel')
  const messages = widget.querySelector('.floating-chat-messages')
  const form = widget.querySelector('form')
  const textarea = form.querySelector('textarea')
  const conversation = []

  function render() {
    messages.innerHTML = conversation.map(m =>
      '<div class="floating-chat-message' + (m.sender === 'user' ? ' mine' : '') + '">' +
      '<span>' + (m.sender === 'user' ? 'Bạn' : 'E-Spirit') + '</span>' +
      formatMessage(m.content) +
      '</div>'
    ).join('')
    messages.scrollTop = messages.scrollHeight
  }

  function setOpen(open) {
    panel.hidden = !open
    toggle.setAttribute('aria-expanded', String(open))
    if (open) textarea.focus()
    else toggle.focus()
  }

  toggle.onclick = () => setOpen(panel.hidden)
  widget.querySelector('.floating-chat-close').onclick = () => setOpen(false)
  submit(form, async data => {
    const content = String(data.get('content') || '').trim()
    if (!content) throw new Error('Hãy nhập câu hỏi.')
    const history = conversation.map(m => ({sender: m.sender, content: m.content}))
    conversation.push({sender: 'user', content})
    render()
    try {
      const response = await api('/chat/ask', 'POST', {
        message: content,
        history,
      })
      conversation.push({sender: 'assistant', content: response.reply})
      form.reset()
      render()
      textarea.focus()
    } catch (error) {
      conversation.pop()
      render()
      throw error
    }
  })
}
