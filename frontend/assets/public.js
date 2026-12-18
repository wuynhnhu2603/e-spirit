import {
  main, api, esc, httpUrl, mediaUrl, articlePath, dateText, pageTitle, empty,
  filterForm, catalogs, qs, pager, listParams, crumbs, errorBox, submit,
} from './common.js?v=20261219'

const DETAIL_SECTIONS = [
  ['overview', 'Tổng quan và ý nghĩa'],
  ['ritual_time', 'Thời điểm thực hiện'],
  ['offerings', 'Lễ vật cần chuẩn bị'],
  ['arrangement', 'Cách bày lễ'],
  ['procedure', 'Trình tự thực hiện'],
  ['prayer', 'Văn khấn'],
  ['notes', 'Lưu ý'],
  ['reference_sources', 'Nguồn tham khảo'],
]

const ALLOWED_POSITIONS = new Set([
  'center', 'top', 'bottom', 'left', 'right',
  'top left', 'top right', 'bottom left', 'bottom right',
])

function imgStyle(pos, fit) {
  const safePos = ALLOWED_POSITIONS.has(pos) ? pos : 'center'
  const safeFit = fit === 'contain' ? 'contain' : 'cover'
  return 'object-position:' + safePos + ';object-fit:' + safeFit
}

function cards(items) {
  if (!items.length) return empty('Chưa có bài viết nghi lễ phù hợp.')
  return '<div class="cards">' + items.map(a =>
    '<a class="card" href="' + articlePath(a) + '">' +
    (mediaUrl(a.image_url)
      ? '<img loading="lazy" src="' + esc(mediaUrl(a.image_url)) + '" alt="" style="' + imgStyle(a.image_position, a.image_fit) + '">'
      : '<div class="card-thumb-fallback" aria-hidden="true"><span>✺</span><small>' + esc(a.occasion.name) + '</small></div>') +
    '<span class="meta">' + esc(a.occasion.name) + '</span>' +
    '<h3>' + esc(a.title) + '</h3>' +
    '<p>' + esc(a.summary) + '</p>' +
    '<small>' + esc(a.regions.map(r => r.name).join(' · ')) + '</small>' +
    '</a>'
  ).join('') + '</div>'
}

const DEFAULT_HOME = {
  hero_eyebrow: 'Cẩm nang truyền thống',
  hero_title: 'Tìm hiểu nghi lễ,\nchuẩn bị chu đáo',
  hero_description: 'Tra cứu bài viết theo dịp lễ, phong tục từng vùng miền và chuẩn bị lễ vật đầy đủ.',
  hero_image_url: null,
  hero_image_position: 'center',
  hero_image_fit: 'cover',
  search_placeholder: 'Nhập tên nghi lễ…',
  occasions_title: 'Tra cứu theo dịp',
  articles_title: 'Bài viết nghi lễ',
  featured_count: 6,
  show_calendar: true,
  footer_tagline: 'Tra cứu nghi lễ truyền thống và lịch âm Việt Nam.',
}

export async function home() {
  pageTitle('Trang chủ')
  const [articles, occasions, today, cfgRaw] = await Promise.all([
    api('/articles?page_size=12'),
    api('/occasions'),
    api('/calendar/today').catch(() => null),
    api('/home-config').catch(() => null),
  ])
  const cfg = {...DEFAULT_HOME, ...(cfgRaw || {})}
  const featured = articles.items.slice(0, Math.max(1, Math.min(12, Number(cfg.featured_count) || 6)))
  const footerBrand = document.querySelector('.footer-brand')
  if (footerBrand && cfg.footer_tagline) {
    footerBrand.innerHTML = '<strong>E-Spirit</strong> — ' + esc(cfg.footer_tagline)
  }

  const hasCalendar = Boolean(cfg.show_calendar && today)
  const heroBg = mediaUrl(cfg.hero_image_url)
  const bgPos = ALLOWED_POSITIONS.has(cfg.hero_image_position) ? cfg.hero_image_position : 'center'
  const bgContain = cfg.hero_image_fit === 'contain'
  const bgStyle = heroBg
    ? 'background-image:url(\'' + esc(heroBg) + '\');background-position:' + bgPos
    : ''
  main.innerHTML =
    '<section class="hero' + (hasCalendar ? '' : ' hero--single') + (heroBg ? ' hero--has-bg' : '') + '">' +
    (heroBg ? '<div class="hero-bg' + (bgContain ? ' hero-bg--contain' : '') + '" style="' + bgStyle + '" aria-hidden="true"></div>' : '') +
    '<div>' +
    '<span class="eyebrow">' + esc(cfg.hero_eyebrow) + '</span>' +
    '<h1>' + esc(cfg.hero_title).replace(/\n/g, '<br>') + '</h1>' +
    '<p>' + esc(cfg.hero_description) + '</p>' +
    '<form class="row" action="/articles">' +
    '<input name="q" aria-label="Tên nghi lễ" maxlength="200" placeholder="' + esc(cfg.search_placeholder) + '">' +
    '<button type="submit">Tìm kiếm</button>' +
    '</form>' +
    '</div>' +
    (cfg.show_calendar && today
      ? '<div class="datebox">' +
        '<span class="eyebrow">' + esc(today.day_of_week) + ' · ' + esc(today.solar_date.split('-').reverse().join('/')) + '</span>' +
        '<strong>' + today.lunar_day + ' tháng ' + today.lunar_month + (today.is_leap_month ? ' nhuận' : '') + '</strong>' +
        '<span class="meta">Âm lịch · Năm ' + esc(today.can_chi_year) + '</span>' +
        (today.special_event ? '<span class="event-badge">' + esc(today.special_event) + '</span>' : '') +
        '<a href="/calendar">Xem lịch tháng →</a>' +
        '</div>'
      : '') +
    '</section>' +
    '<section class="block">' +
    '<div class="section-head"><h2>' + esc(cfg.occasions_title) + '</h2></div>' +
    '<div class="chips">' + occasions.map(o => '<a class="chip" href="/articles?occasion_id=' + o.id + '">' + esc(o.name) + '</a>').join('') + '</div>' +
    '</section>' +
    '<section class="block">' +
    '<div class="split section-head"><h2>' + esc(cfg.articles_title) + '</h2><a href="/articles">Xem tất cả →</a></div>' +
    cards(featured) +
    '</section>'
}

export async function list() {
  pageTitle('Tra cứu nghi lễ')
  const [[o, r], result] = await Promise.all([
    catalogs(),
    api('/articles?' + listParams(['q', 'occasion_id', 'region_id', 'page'])),
  ])
  main.innerHTML =
    crumbs('Tra cứu nghi lễ') +
    '<h1>Tra cứu nghi lễ</h1>' +
    filterForm(o, r) +
    '<div class="split results-bar"><p class="meta num">' + result.total + ' bài viết</p><a class="plain" href="/articles">Xóa bộ lọc</a></div>' +
    cards(result.items) +
    pager(result)
}

function checklist(a) {
  const box = document.querySelector('.checklist')
  const key = 'espirit:checklist:v1:' + a.slug
  let items = a.offerings.map(o => ({name: o.name, done: false}))
  let storageMessage = 'Tự lưu trên trình duyệt này.'
  try {
    const saved = JSON.parse(localStorage.getItem(key))
    if (Array.isArray(saved) && saved.every(o => o && typeof o.name === 'string' && typeof o.done === 'boolean')) {
      items = saved
    }
  } catch {
    storageMessage = 'Danh sách hiện chỉ dùng trong lần mở trang này.'
  }

  function change() {
    try {
      localStorage.setItem(key, JSON.stringify(items))
    } catch {
      storageMessage = 'Trình duyệt chưa lưu được thay đổi.'
    }
    render()
  }

  function render() {
    const count = items.filter(o => o.done).length
    const percent = items.length ? Math.round((count * 100) / items.length) : 0
    box.innerHTML =
      '<span class="eyebrow">Chuẩn bị cho nghi lễ</span>' +
      '<h2>Checklist lễ vật</h2>' +
      '<p class="hint">Đánh dấu sau khi chuẩn bị xong.</p>' +
      '<div class="stack">' +
      '<div>' +
      '<div class="split"><b>Đã chuẩn bị ' + count + ' / ' + items.length + ' lễ vật</b><small class="num">' + percent + '%</small></div>' +
      '<progress aria-label="Tiến độ chuẩn bị" value="' + percent + '" max="100"></progress>' +
      '</div>' +
      '<div class="checkitems">' +
      (items.length
        ? items.map((o, i) =>
            '<div class="checkrow">' +
            '<label class="checklabel"><input type="checkbox" data-i="' + i + '" ' + (o.done ? 'checked' : '') + '>' + esc(o.name) + '</label>' +
            '<button type="button" class="plain" data-remove="' + i + '" aria-label="Xóa ' + esc(o.name) + '">Xóa</button>' +
            '</div>'
          ).join('')
        : empty('Chưa có lễ vật trong checklist. Thêm ít nhất một lễ vật để xuất PDF.')) +
      '</div>' +
      '<form class="row"><input name="name" required maxlength="200" aria-label="Tên lễ vật bổ sung" placeholder="Nhập tên lễ vật…"><button type="submit">Thêm</button></form>' +
      '<div class="checklist-meta">' +
      '<button type="button" id="pdf" ' + (!items.length ? 'disabled' : '') + '>Xuất PDF checklist</button>' +
      '<small>Chọn “Lưu dưới dạng PDF” trong hộp thoại in.</small>' +
      '<button type="button" class="plain" id="clear" ' + (!count ? 'disabled' : '') + '>Bỏ đánh dấu tất cả</button>' +
      '<small>' + storageMessage + '</small>' +
      '</div>' +
      '</div>'

    box.querySelector('form').onsubmit = e => {
      e.preventDefault()
      const name = e.target.elements.name.value.trim()
      if (name) {
        items.push({name, done: false})
        change()
        box.querySelector('[name=name]').focus()
      }
    }
    box.querySelector('#clear').onclick = () => {
      items.forEach(o => { o.done = false })
      change()
    }
    box.querySelector('#pdf').onclick = () => {
      const sheet = document.querySelector('#print')
      sheet.innerHTML =
        '<h1>Checklist lễ vật</h1>' +
        '<h2>' + esc(a.title) + '</h2>' +
        '<p>' + dateText(new Date()) + ' · Đã chuẩn bị ' + count + ' / ' + items.length + '</p>' +
        '<ul>' + items.map(o => '<li>' + (o.done ? '☑' : '☐') + ' ' + esc(o.name) + '</li>').join('') + '</ul>' +
        '<p>' + esc(location.origin + articlePath(a)) + '</p>'
      sheet.classList.add('ready')
      window.addEventListener('afterprint', () => sheet.classList.remove('ready'), {once: true})
      window.print()
    }
  }

  box.onchange = e => {
    if (e.target.matches('[data-i]')) {
      const i = e.target.dataset.i
      items[i].done = e.target.checked
      change()
      box.querySelector('[data-i="' + i + '"]')?.focus()
    }
  }
  box.onclick = e => {
    const b = e.target.closest('[data-remove]')
    if (b) {
      items.splice(Number(b.dataset.remove), 1)
      change()
    }
  }
  render()
}

export async function detail(slug) {
  const a = await api('/articles/by-slug/' + encodeURIComponent(slug))
  pageTitle(a.title)
  const sections = DETAIL_SECTIONS
    .filter(([k]) => {
      if (k === 'offerings') return Array.isArray(a.offerings) && a.offerings.length > 0
      if (k === 'reference_sources') return Array.isArray(a.reference_sources) && a.reference_sources.length > 0
      return Boolean(String(a[k] || '').trim())
    })
    .map(([k, label], i) => {
      let body = '<p class="prose' + (k === 'prayer' ? ' prayer-box' : '') + '">' + esc(a[k]) + '</p>'
      if (k === 'offerings') {
        body = '<ul>' + a.offerings.map(o => '<li><strong>' + esc(o.name) + '</strong>' + (o.note ? ' — ' + esc(o.note) : '') + '</li>').join('') + '</ul>'
      }
      if (k === 'reference_sources') {
        body = '<ul>' + a.reference_sources.map(s => '<li><a href="' + esc(httpUrl(s.url)) + '" target="_blank" rel="noreferrer">' + esc(s.title) + '</a></li>').join('') + '</ul>'
      }
      return '<section class="part"><h2>' + (i + 1) + '. ' + label + '</h2>' + body + '</section>'
    })
    .join('')

  const coverUrl = mediaUrl(a.image_url)
  main.innerHTML =
    '<p class="crumb"><a href="/">Trang chủ</a><span aria-hidden="true">/</span><a href="/articles">Nghi lễ</a><span aria-hidden="true">/</span><span>' + esc(a.occasion.name) + '</span></p>' +
    '<div class="cols">' +
    '<article class="panel article">' +
    '<h1>' + esc(a.title) + '</h1>' +
    '<p class="meta">' + esc([a.occasion.name, ...a.regions.map(r => r.name), dateText(a.updated_at)].join(' · ')) + '</p>' +
    '<div class="actions">' +
    '<button type="button" id="share">↗ Chia sẻ bài viết</button>' +
    '<button type="button" class="secondary" id="feedback">Góp ý nội dung bài viết</button>' +
    '<a href="#check" class="chip">Checklist lễ vật ↓</a>' +
    '</div>' +
    '<p id="shared" role="status"></p>' +
    '<p class="article-lead">' + esc(a.summary) + '</p>' +
    (coverUrl ? '<img class="cover" src="' + esc(coverUrl) + '" alt="" style="' + imgStyle(a.image_position, a.image_fit) + '">' : '') +
    sections +
    '</article>' +
    '<aside id="check" class="panel checklist"></aside>' +
    '</div>' +
    '<dialog aria-labelledby="feedback-title">' +
    '<form class="stack">' +
    '<h2 id="feedback-title">Góp ý nội dung bài viết</h2>' +
    '<p class="meta">' + esc(a.title) + '</p>' +
    '<label>Nội dung góp ý<textarea name="content" required maxlength="5000"></textarea></label>' +
    '<label>Email liên hệ (tùy chọn)<input type="email" name="email"></label>' +
    errorBox +
    '<div class="actions"><button type="submit">Gửi góp ý</button><button type="button" class="secondary">Đóng</button></div>' +
    '</form>' +
    '</dialog>'

  checklist(a)
  const dialog = main.querySelector('dialog')
  const status = main.querySelector('#shared')
  main.querySelector('#feedback').onclick = () => dialog.showModal()
  dialog.querySelector('[type=button]').onclick = () => dialog.close()
  submit(dialog.querySelector('form'), async data => {
    await api('/articles/' + a.id + '/feedback', 'POST', {
      content: data.get('content'),
      contact_email: data.get('email') || null,
    })
    dialog.close()
    dialog.querySelector('form').reset()
    status.textContent = 'Đã gửi góp ý. Cảm ơn bạn!'
  })
  main.querySelector('#share').onclick = async () => {
    const url = httpUrl(a.share_url) || location.origin + articlePath(a)
    try {
      if (navigator.share) {
        await navigator.share({title: a.title, url})
        return
      }
      await navigator.clipboard.writeText(url)
      status.textContent = 'Đã sao chép liên kết bài viết.'
    } catch (e) {
      if (e.name !== 'AbortError') {
        status.innerHTML = '<label>Liên kết để chia sẻ<input readonly value="' + esc(url) + '"></label>'
        status.querySelector('input').select()
      }
    }
  }
}
