import {
  main, api, qs, esc, mediaUrl, uploadImage, pageTitle, fields, filterForm, catalogs, opt, empty,
  pager, listParams, dateText, errorBox, submit, failure,
} from './common.js?v=20261219'

const FLASH_KEY = 'espirit:flash'

function takeFlash() {
  try {
    const msg = sessionStorage.getItem(FLASH_KEY)
    if (msg) sessionStorage.removeItem(FLASH_KEY)
    return msg || ''
  } catch {
    return ''
  }
}

function setFlash(msg) {
  try {
    sessionStorage.setItem(FLASH_KEY, msg)
  } catch {}
}

function editLink(id) {
  return '/admin/articles/' + id + '/edit'
}

async function statusButtons(path) {
  main.querySelectorAll('[data-status]').forEach(btn => {
    btn.onclick = async () => {
      btn.disabled = true
      try {
        const nextStatus = btn.dataset.status
        await api(path + '/' + btn.dataset.id + '/status', 'PATCH', {status: nextStatus}, true)
        if (path === '/admin/articles') {
          setFlash(nextStatus === 'published' ? 'Đã công khai bài viết.' : 'Đã ẩn bài viết.')
        }
        location.reload()
      } catch (e) {
        btn.disabled = false
        const err = btn.closest('.panel')?.querySelector('.error')
        if (err) err.textContent = failure(e)
      }
    }
  })
}

export async function articles() {
  pageTitle('Quản lý bài viết')
  const flash = takeFlash()
  const [[o, r], result] = await Promise.all([
    catalogs(),
    api('/admin/articles?' + listParams(['q', 'region_id', 'occasion_id', 'status', 'page']), 'GET', undefined, true),
  ])
  main.innerHTML =
    '<div class="split section-head"><h1>Quản lý bài viết</h1><a class="btn" href="/admin/articles/new">+ Thêm bài viết</a></div>' +
    (flash ? '<p class="notice notice-banner" role="status">' + esc(flash) + '</p>' : '') +
    filterForm(o, r, true) +
    '<div class="split results-bar"><p class="meta num">' + result.total + ' bài viết</p><a class="plain" href="/admin/articles">Xóa bộ lọc</a></div>' +
    '<div class="stack">' +
    result.items.map(a => {
      const regionText = a.regions.map(v => v.name).join(', ')
      return '<div class="panel admin-row">' +
        '<div class="split">' +
        '<div>' +
        '<h3><a href="' + editLink(a.id) + '">' + esc(a.title) + '</a></h3>' +
        '<div class="actions">' +
        '<span class="status-pill ' + (a.status === 'hidden' ? 'is-hidden' : 'is-published') + '">' + (a.status === 'hidden' ? 'Đang ẩn' : 'Đã đăng') + '</span>' +
        '<small>' + esc(a.occasion.name) + (regionText ? ' · ' + esc(regionText) : '') + ' · Cập nhật ' + dateText(a.updated_at) + '</small>' +
        '</div>' +
        '</div>' +
        '<div class="actions">' +
        '<a class="btn secondary" href="' + editLink(a.id) + '">Chỉnh sửa</a>' +
        '<button type="button" data-id="' + a.id + '" data-status="' + (a.status === 'hidden' ? 'published' : 'hidden') + '">' +
        (a.status === 'hidden' ? 'Đăng bài' : 'Ẩn bài') +
        '</button>' +
        '</div>' +
        '</div>' +
        errorBox +
        '</div>'
    }).join('') +
    '</div>' +
    (!result.items.length ? empty('Chưa có bài viết phù hợp.') : '') +
    pager(result)
  statusButtons('/admin/articles')
}

export async function feedback() {
  pageTitle('Phản hồi, góp ý')
  const flash = takeFlash()
  const result = await api('/admin/feedback?' + listParams(['status', 'page', 'article_id']), 'GET', undefined, true)
  const timestamp = value => new Date(value).toLocaleString('vi-VN')
  const state = f => (f.status === 'pending' ? 'Chưa xử lý' : 'Đã xử lý')
  const statusFilter = qs.get('status') || ''
  const filters = [['pending', 'Chưa xử lý'], ['handled', 'Đã xử lý'], ['', 'Tất cả']].map(([value, label]) => {
    const p = new URLSearchParams()
    if (value) p.set('status', value)
    if (qs.get('article_id')) p.set('article_id', qs.get('article_id'))
    return '<a class="btn ' + (statusFilter === value ? '' : 'secondary') + '" href="?' + esc(p.toString()) + '">' + label + '</a>'
  }).join('')

  const rows = result.items.map(f =>
    '<article class="panel stack feedback-card" data-card="' + f.id + '">' +
    '<div class="split">' +
    '<h3>' + esc(f.article_title) + '</h3>' +
    '<span class="status-pill ' + (f.status === 'pending' ? 'is-pending' : 'is-handled') + '">' + state(f) + '</span>' +
    '</div>' +
    '<small>' + esc(timestamp(f.created_at)) + '</small>' +
    '<p>' + esc(f.content.slice(0, 120)) + (f.content.length > 120 ? '…' : '') + '</p>' +
    '<div><button type="button" class="plain" data-view="' + f.id + '">Xem chi tiết</button></div>' +
    '</article>'
  ).join('')

  main.innerHTML =
    '<div class="split section-head"><h1>Phản hồi người dùng</h1><div class="actions">' + filters + '</div></div>' +
    (flash ? '<p class="notice notice-banner" role="status">' + esc(flash) + '</p>' : '') +
    '<p class="meta num results-bar">' + result.total + ' góp ý</p>' +
    (rows
      ? '<div class="review"><div class="stack">' + rows + '</div><section id="feedback-detail" class="panel stack"></section></div>'
      : empty('Chưa có góp ý trong danh sách này.')) +
    pager(result)

  function show(f) {
    const panel = main.querySelector('#feedback-detail')
    panel.innerHTML =
      '<div class="split">' +
      '<h2>Chi tiết góp ý</h2>' +
      '<span class="status-pill ' + (f.status === 'pending' ? 'is-pending' : 'is-handled') + '">' + state(f) + '</span>' +
      '</div>' +
      '<div class="detail-field"><span class="eyebrow">Bài viết</span><h3>' + esc(f.article_title) + '</h3><small>' + esc(timestamp(f.created_at)) + '</small></div>' +
      '<div class="detail-field"><span class="eyebrow">Email liên hệ</span><p>' + esc(f.contact_email || 'Không cung cấp') + '</p></div>' +
      '<div class="detail-field"><span class="eyebrow">Nội dung</span><p class="prose">' + esc(f.content) + '</p></div>' +
      '<div class="actions">' +
      '<a class="btn secondary" href="' + editLink(f.article_id) + '">Mở bài để chỉnh sửa</a>' +
      '<button type="button" data-id="' + f.id + '" data-status="' + (f.status === 'pending' ? 'handled' : 'pending') + '">' +
      (f.status === 'pending' ? 'Đánh dấu đã xử lý' : 'Mở lại') +
      '</button>' +
      (f.status === 'handled'
        ? '<button type="button" class="secondary danger-btn" data-delete-feedback="' + f.id + '">Xóa góp ý</button>'
        : '') +
      '</div>' +
      errorBox

    const delBtn = panel.querySelector('[data-delete-feedback]')
    if (delBtn) {
      delBtn.onclick = async () => {
        if (!confirm('Xóa phản hồi đã xử lý này?')) return
        delBtn.disabled = true
        try {
          await api('/admin/feedback/' + delBtn.dataset.deleteFeedback, 'DELETE', undefined, true)
          setFlash('Đã xóa phản hồi.')
          location.reload()
        } catch (e) {
          delBtn.disabled = false
          const err = panel.querySelector('.error')
          if (err) err.textContent = failure(e)
        }
      }
    }

    main.querySelectorAll('[data-card]').forEach(card => {
      card.classList.toggle('is-selected', Number(card.dataset.card) === f.id)
    })
    main.querySelectorAll('[data-view]').forEach(b => {
      const selected = Number(b.dataset.view) === f.id
      b.setAttribute('aria-pressed', selected)
      b.textContent = selected ? 'Đang xem chi tiết' : 'Xem chi tiết'
    })
    statusButtons('/admin/feedback')
  }

  if (result.items.length) {
    show(result.items[0])
    main.querySelectorAll('[data-view]').forEach(btn => {
      btn.onclick = () => {
        show(result.items.find(f => f.id === Number(btn.dataset.view)))
        if (matchMedia('(max-width:720px)').matches) main.querySelector('#feedback-detail').scrollIntoView()
      }
    })
  }
}

function input(name, label, value = '', type = 'text', attrs = '') {
  return '<label>' + label + '<input name="' + name + '" type="' + type + '" value="' + esc(value) + '" ' + attrs + '></label>'
}

function textArea(name, value = '', required = false) {
  const max = name === 'summary' ? 1000 : name === 'ritual_time' ? 20000 : 100000
  return '<label>' + fields[name] + '<textarea name="' + name + '" ' + (required ? 'required' : '') + ' maxlength="' + max + '">' + esc(value) + '</textarea></label>'
}

function repeatRow(kind, item = {}) {
  const content = kind === 'offerings'
    ? input('item_name', 'Tên lễ vật', item.name, 'text', 'required maxlength="200"') +
      input('item_note', 'Ghi chú', item.note, 'text', 'maxlength="1000"')
    : input('source_title', 'Tên nguồn', item.title, 'text', 'required maxlength="300"') +
      input('source_url', 'Đường dẫn', item.url, 'url', 'required')
  return '<div class="repeat">' + content + '<button type="button" class="plain" data-drop>Xóa dòng</button></div>'
}

function group(kind, a) {
  return '<fieldset class="stack" data-group="' + kind + '">' +
    '<legend>' + fields[kind] + '</legend>' +
    '<div class="stack entries">' + (a[kind] || []).map(x => repeatRow(kind, x)).join('') + '</div>' +
    '<div><button type="button" class="secondary" data-add>+ ' + (kind === 'offerings' ? 'Thêm lễ vật' : 'Thêm nguồn') + '</button></div>' +
    '</fieldset>'
}

export async function editor(id) {
  const title = id ? 'Chỉnh sửa bài viết' : 'Thêm bài viết'
  pageTitle(title)
  const [[o, r], a] = await Promise.all([
    catalogs(),
    id ? api('/admin/articles/' + id, 'GET', undefined, true) : {},
  ])
  const currentStatus = a.status || 'hidden'
  const currentImage = mediaUrl(a.image_url)
  const currentImgPos = a.image_position || 'center'
  const currentImgFit = a.image_fit || 'cover'
  main.innerHTML =
    '<div class="split section-head"><h1>' + title + '</h1><a class="btn secondary" href="/admin/articles">Quay lại danh sách</a></div>' +
    '<form class="panel stack" novalidate>' +
    input('title', 'Tên nghi lễ', a.title, 'text', 'required maxlength="200"') +
    textArea('summary', a.summary, true) +
    '<fieldset class="stack image-upload">' +
    '<legend>Ảnh minh họa (tùy chọn)</legend>' +
    '<input type="hidden" name="image_url" value="' + esc(currentImage) + '">' +
    '<div class="row">' +
    '<label>Chọn ảnh từ máy tính (JPG, PNG, WEBP, GIF — tối đa 5MB)<input type="file" id="image-file" accept="image/jpeg,image/png,image/webp,image/gif"></label>' +
    '<button type="button" class="secondary" id="remove-image"' + (currentImage ? '' : ' hidden') + '>Xóa ảnh</button>' +
    '</div>' +
    '<p class="hint" id="image-status">' + (currentImage ? 'Đã có ảnh minh họa.' : 'Chưa chọn ảnh minh họa.') + '</p>' +
    '<div id="article-align-controls" class="stack"' + (currentImage ? '' : ' hidden') + '>' +
    '<div class="form-grid-2">' +
    '<label>Vị trí căn ảnh<select name="image_position">' + IMAGE_POSITIONS.map(([v, label]) => opt(v, label, currentImgPos)).join('') + '</select></label>' +
    '<label>Kiểu hiển thị ảnh<select name="image_fit">' + opt('cover', 'Lấp đầy khung (Cover)', currentImgFit) + opt('contain', 'Hiện trọn ảnh (Contain)', currentImgFit) + '</select></label>' +
    '</div>' +
    '<img id="image-preview" class="image-preview" src="' + esc(currentImage) + '" alt="Xem trước ảnh minh họa" style="object-position:' + esc(currentImgPos) + ';object-fit:' + esc(currentImgFit) + '">' +
    '</div>' +
    '</fieldset>' +
    '<div class="form-grid-2">' +
    '<label>Dịp lễ<select required name="occasion_id">' + opt('', 'Chọn dịp lễ', a.occasion?.id) + o.map(x => opt(x.id, x.name, a.occasion?.id)).join('') + '</select></label>' +
    '<label>Trạng thái<select name="status">' + opt('hidden', 'Đang ẩn', currentStatus) + opt('published', 'Đã đăng', currentStatus) + '</select></label>' +
    '</div>' +
    '<fieldset><legend>Vùng miền</legend><div class="row">' +
    r.map(x => '<label class="checklabel"><input type="checkbox" name="region_ids" value="' + x.id + '" ' + (a.regions?.some(v => v.id === x.id) ? 'checked' : '') + '>' + esc(x.name) + '</label>').join('') +
    '</div></fieldset>' +
    textArea('overview', a.overview) +
    textArea('ritual_time', a.ritual_time) +
    group('offerings', a) +
    ['arrangement', 'procedure', 'prayer', 'notes'].map(k => textArea(k, a[k])).join('') +
    group('reference_sources', a) +
    errorBox +
    '<div class="actions"><button type="submit">Lưu bài viết</button><a class="btn secondary" href="/admin/articles">Quay lại danh sách</a></div>' +
    '</form>'

  const form = main.querySelector('form')
  const fileInput = form.querySelector('#image-file')
  const hiddenImage = form.querySelector('input[name="image_url"]')
  const alignBox = form.querySelector('#article-align-controls')
  const preview = form.querySelector('#image-preview')
  const removeBtn = form.querySelector('#remove-image')
  const imageStatus = form.querySelector('#image-status')
  const submitBtn = form.querySelector('button[type="submit"]')

  function updateArticlePreviewStyle() {
    preview.style.objectPosition = form.elements.image_position.value || 'center'
    preview.style.objectFit = form.elements.image_fit.value || 'cover'
  }

  function setPreview(url, msg) {
    hiddenImage.value = url
    if (url) {
      preview.src = url
      alignBox.hidden = false
      removeBtn.hidden = false
      updateArticlePreviewStyle()
    } else {
      preview.removeAttribute('src')
      alignBox.hidden = true
      removeBtn.hidden = true
    }
    imageStatus.textContent = msg
  }

  for (const name of ['image_position', 'image_fit']) {
    form.elements[name].addEventListener('change', updateArticlePreviewStyle)
  }

  fileInput.onchange = async () => {
    const file = fileInput.files?.[0]
    if (!file) return
    imageStatus.textContent = 'Đang tải ảnh lên…'
    fileInput.disabled = true
    submitBtn.disabled = true
    try {
      const res = await uploadImage(file)
      setPreview(res.image_url, 'Đã tải ảnh lên: ' + file.name)
    } catch (e) {
      imageStatus.textContent = failure(e)
      fileInput.value = ''
    } finally {
      fileInput.disabled = false
      submitBtn.disabled = false
    }
  }

  removeBtn.onclick = () => {
    fileInput.value = ''
    setPreview('', 'Đã gỡ ảnh minh họa.')
  }
  form.onclick = e => {
    if (e.target.closest('[data-drop]')) e.target.closest('.repeat').remove()
    if (e.target.closest('[data-add]')) {
      const grp = e.target.closest('[data-group]')
      const entries = grp.querySelector('.entries')
      entries.insertAdjacentHTML('beforeend', repeatRow(grp.dataset.group))
      entries.lastElementChild.querySelector('input').focus()
    }
  }
  submit(form, async data => {
    const payload = {}
    for (const k of ['title', 'summary', 'overview', 'ritual_time', 'arrangement', 'procedure', 'prayer', 'notes', 'status']) {
      payload[k] = String(data.get(k) || '').trim()
    }
    payload.image_url = String(data.get('image_url') || '').trim() || null
    payload.image_position = String(data.get('image_position') || 'center')
    payload.image_fit = String(data.get('image_fit') || 'cover')
    payload.occasion_id = Number(data.get('occasion_id'))
    payload.region_ids = data.getAll('region_ids').map(Number)
    payload.offerings = data.getAll('item_name').map((name, i) => ({
      name: String(name || '').trim(),
      note: String(data.getAll('item_note')[i] || '').trim(),
    }))
    payload.reference_sources = data.getAll('source_title').map((srcTitle, i) => ({
      title: String(srcTitle || '').trim(),
      url: String(data.getAll('source_url')[i] || '').trim(),
    }))

    const missing = []
    if (!payload.title) missing.push(fields.title)
    if (!payload.summary) missing.push(fields.summary)
    if (!payload.occasion_id) missing.push(fields.occasion_id)
    if (!payload.region_ids.length) missing.push(fields.region_ids)
    if (payload.offerings.some(o => !o.name)) missing.push(fields.offerings)
    if (payload.reference_sources.some(s => !s.title || !s.url)) missing.push(fields.reference_sources)
    if (payload.status === 'published') {
      for (const k of ['overview', 'ritual_time', 'arrangement', 'procedure', 'prayer', 'notes']) {
        if (!payload[k]) missing.push(fields[k])
      }
      if (!payload.offerings.length && !missing.includes(fields.offerings)) missing.push(fields.offerings)
      if (!payload.reference_sources.length && !missing.includes(fields.reference_sources)) missing.push(fields.reference_sources)
    }
    if (missing.length) {
      throw new Error('Vui lòng bổ sung đầy đủ thông tin trước khi lưu: ' + missing.join(', ') + '.')
    }

    await api('/admin/articles' + (id ? '/' + id : ''), id ? 'PUT' : 'POST', payload, true)
    setFlash(id ? 'Đã cập nhật bài viết thành công.' : 'Đã thêm bài viết mới thành công.')
    location.assign('/admin/articles')
  })
}

const DEFAULT_HOME_CONFIG = {
  hero_eyebrow: 'Cẩm nang truyền thống',
  hero_title: 'Tìm hiểu nghi lễ,\nchuẩn bị chu đáo',
  hero_description: 'Tra cứu bài viết theo dịp lễ, phong tục từng vùng miền và chuẩn bị lễ vật đầy đủ.',
  hero_image_url: '',
  hero_image_position: 'center',
  hero_image_fit: 'cover',
  search_placeholder: 'Nhập tên nghi lễ…',
  occasions_title: 'Tra cứu theo dịp',
  articles_title: 'Bài viết nghi lễ',
  featured_count: 6,
  show_calendar: true,
  footer_tagline: 'Tra cứu nghi lễ truyền thống và lịch âm Việt Nam.',
}

const IMAGE_POSITIONS = [
  ['center', 'Giữa ảnh'],
  ['top', 'Căn trên'],
  ['bottom', 'Căn dưới'],
  ['left', 'Căn trái'],
  ['right', 'Căn phải'],
  ['top left', 'Trên – Trái'],
  ['top right', 'Trên – Phải'],
  ['bottom left', 'Dưới – Trái'],
  ['bottom right', 'Dưới – Phải'],
]

export async function homeConfig() {
  pageTitle('Giao diện trang chủ')
  const flash = takeFlash()
  const cfg = {...DEFAULT_HOME_CONFIG, ...(await api('/home-config'))}
  const currentBg = mediaUrl(cfg.hero_image_url)
  main.innerHTML =
    '<div class="split section-head"><h1>Giao diện trang chủ</h1></div>' +
    '<p class="hint results-bar">Điều chỉnh ảnh nền, căn chỉnh vị trí ảnh, tiêu đề và cách hiển thị các mục trên trang chủ.</p>' +
    (flash ? '<p class="notice notice-banner" role="status">' + esc(flash) + '</p>' : '') +
    '<form class="panel stack">' +
    '<fieldset class="stack image-upload">' +
    '<legend>Ảnh nền khung đầu trang (tùy chọn)</legend>' +
    '<input type="hidden" name="hero_image_url" value="' + esc(currentBg) + '">' +
    '<div class="row">' +
    '<label>Chọn ảnh từ máy tính (JPG, PNG, WEBP, GIF — tối đa 5MB)<input type="file" id="hero-image-file" accept="image/jpeg,image/png,image/webp,image/gif"></label>' +
    '<button type="button" class="secondary" id="remove-hero-image"' + (currentBg ? '' : ' hidden') + '>Xóa ảnh nền</button>' +
    '</div>' +
    '<p class="hint" id="hero-image-status">' + (currentBg ? 'Đang dùng ảnh nền cho khung đầu trang.' : 'Chưa chọn ảnh nền (dùng nền màu ấm mặc định).') + '</p>' +
    '<div id="hero-align-controls" class="stack"' + (currentBg ? '' : ' hidden') + '>' +
    '<div class="form-grid-2">' +
    '<label>Vị trí căn ảnh<select name="hero_image_position">' + IMAGE_POSITIONS.map(([v, label]) => opt(v, label, cfg.hero_image_position)).join('') + '</select></label>' +
    '<label>Kiểu hiển thị ảnh<select name="hero_image_fit">' + opt('cover', 'Lấp đầy khung (Cover)', cfg.hero_image_fit) + opt('contain', 'Hiện trọn ảnh (Contain)', cfg.hero_image_fit) + '</select></label>' +
    '</div>' +
    '<div class="hero hero--single hero--has-bg hero-preview-box" id="hero-live-preview">' +
    '<div class="hero-bg" aria-hidden="true"></div>' +
    '<div><span class="eyebrow" id="prev-eyebrow"></span><h2 id="prev-title"></h2><p id="prev-desc"></p></div>' +
    '</div>' +
    '</div>' +
    '</fieldset>' +
    input('hero_eyebrow', 'Nhãn đầu trang (Eyebrow)', cfg.hero_eyebrow, 'text', 'required maxlength="120"') +
    '<label>Tiêu đề chính trang chủ<textarea name="hero_title" required maxlength="200">' + esc(cfg.hero_title) + '</textarea></label>' +
    '<label>Mô tả ngắn trang chủ<textarea name="hero_description" required maxlength="500">' + esc(cfg.hero_description) + '</textarea></label>' +
    '<div class="form-grid-2">' +
    input('search_placeholder', 'Gợi ý ô tìm kiếm', cfg.search_placeholder, 'text', 'required maxlength="120"') +
    input('featured_count', 'Số bài viết hiển thị (1 – 12)', cfg.featured_count, 'number', 'required min="1" max="12"') +
    '</div>' +
    '<div class="form-grid-2">' +
    input('occasions_title', 'Tiêu đề mục dịp lễ', cfg.occasions_title, 'text', 'required maxlength="120"') +
    input('articles_title', 'Tiêu đề mục bài viết', cfg.articles_title, 'text', 'required maxlength="120"') +
    '</div>' +
    '<label class="checklabel"><input type="checkbox" name="show_calendar" ' + (cfg.show_calendar ? 'checked' : '') + '>Hiển thị khung Lịch âm hôm nay ở đầu trang chủ</label>' +
    input('footer_tagline', 'Mô tả chân trang', cfg.footer_tagline, 'text', 'required maxlength="250"') +
    errorBox +
    '<div class="actions">' +
    '<button type="submit">Lưu cấu hình trang chủ</button>' +
    '<button type="button" class="secondary" id="reset-home">Khôi phục mặc định</button>' +
    '</div>' +
    '</form>'

  const form = main.querySelector('form')
  const fileInput = form.querySelector('#hero-image-file')
  const hiddenBg = form.querySelector('input[name="hero_image_url"]')
  const alignBox = form.querySelector('#hero-align-controls')
  const removeBtn = form.querySelector('#remove-hero-image')
  const bgStatus = form.querySelector('#hero-image-status')
  const submitBtn = form.querySelector('button[type="submit"]')
  const liveBox = form.querySelector('#hero-live-preview')
  const liveBg = liveBox.querySelector('.hero-bg')

  function updateLivePreview() {
    const url = hiddenBg.value
    const pos = form.elements.hero_image_position.value || 'center'
    const fit = form.elements.hero_image_fit.value || 'cover'
    alignBox.hidden = !url
    removeBtn.hidden = !url
    if (url) {
      liveBg.style.backgroundImage = 'url("' + url.replace(/"/g, '%22') + '")'
      liveBg.style.backgroundPosition = pos
      liveBg.classList.toggle('hero-bg--contain', fit === 'contain')
    }
    form.querySelector('#prev-eyebrow').textContent = form.elements.hero_eyebrow.value
    form.querySelector('#prev-title').innerHTML = esc(form.elements.hero_title.value).replace(/\n/g, '<br>')
    form.querySelector('#prev-desc').textContent = form.elements.hero_description.value
  }

  function setHeroPreview(url, msg) {
    hiddenBg.value = url
    bgStatus.textContent = msg
    updateLivePreview()
  }

  for (const name of ['hero_image_position', 'hero_image_fit', 'hero_eyebrow', 'hero_title', 'hero_description']) {
    form.elements[name].addEventListener('input', updateLivePreview)
    form.elements[name].addEventListener('change', updateLivePreview)
  }
  updateLivePreview()

  fileInput.onchange = async () => {
    const file = fileInput.files?.[0]
    if (!file) return
    bgStatus.textContent = 'Đang tải ảnh nền lên…'
    fileInput.disabled = true
    submitBtn.disabled = true
    try {
      const res = await uploadImage(file, '/admin/home-config/upload-image')
      setHeroPreview(res.image_url, 'Đã tải ảnh nền lên: ' + file.name)
    } catch (e) {
      bgStatus.textContent = failure(e)
      fileInput.value = ''
    } finally {
      fileInput.disabled = false
      submitBtn.disabled = false
    }
  }

  removeBtn.onclick = () => {
    fileInput.value = ''
    setHeroPreview('', 'Đã gỡ ảnh nền (sẽ dùng nền màu mặc định).')
  }

  form.querySelector('#reset-home').onclick = () => {
    for (const [k, v] of Object.entries(DEFAULT_HOME_CONFIG)) {
      const el = form.elements[k]
      if (!el) continue
      if (el.type === 'checkbox') el.checked = Boolean(v)
      else el.value = String(v)
    }
    fileInput.value = ''
    setHeroPreview('', 'Đã khôi phục mặc định (bấm Lưu để áp dụng).')
  }

  submit(form, async data => {
    const payload = {
      hero_eyebrow: String(data.get('hero_eyebrow') || '').trim(),
      hero_title: String(data.get('hero_title') || '').trim(),
      hero_description: String(data.get('hero_description') || '').trim(),
      hero_image_url: String(data.get('hero_image_url') || '').trim() || null,
      hero_image_position: String(data.get('hero_image_position') || 'center'),
      hero_image_fit: String(data.get('hero_image_fit') || 'cover'),
      search_placeholder: String(data.get('search_placeholder') || '').trim(),
      occasions_title: String(data.get('occasions_title') || '').trim(),
      articles_title: String(data.get('articles_title') || '').trim(),
      featured_count: Number(data.get('featured_count')),
      show_calendar: data.has('show_calendar'),
      footer_tagline: String(data.get('footer_tagline') || '').trim(),
    }
    await api('/admin/home-config', 'PUT', payload, true)
    setFlash('Đã cập nhật giao diện trang chủ.')
    location.reload()
  })
}

export async function accountManager() {
  pageTitle('Cài đặt tài khoản')
  const flash = takeFlash()
  const [me, allUsers] = await Promise.all([
    api('/auth/me', 'GET', undefined, true),
    api('/users/', 'GET', undefined, true),
  ])
  const otherUsers = allUsers.filter(u => u.id !== me.id)

  main.innerHTML =
    '<div class="split section-head"><h1>Cài đặt tài khoản</h1></div>' +
    (flash ? '<p class="notice notice-banner" role="status">' + esc(flash) + '</p>' : '') +
    '<div class="stack">' +
    '<form class="panel stack" id="admin-account-form">' +
    '<h2>Thông tin tài khoản quản trị</h2>' +
    '<div class="form-grid-2">' +
    input('username', 'Tên đăng nhập', me.username, 'text', 'required maxlength="100" autocomplete="username"') +
    input('email', 'Email', me.email, 'email', 'required maxlength="254" autocomplete="email"') +
    '</div>' +
    '<div class="form-grid-2">' +
    '<label>Mật khẩu mới (để trống nếu không đổi)<input type="password" name="password" minlength="8" autocomplete="new-password"></label>' +
    '<label>Xác nhận mật khẩu mới<input type="password" name="confirm_password" minlength="8" autocomplete="new-password"></label>' +
    '</div>' +
    errorBox +
    '<div class="actions"><button type="submit">Lưu thay đổi</button></div>' +
    '</form>' +
    '<section class="panel stack">' +
    '<h2>Tài khoản người dùng đã đăng ký</h2>' +
    (otherUsers.length
      ? '<div class="stack">' + otherUsers.map(u =>
          '<div class="checkrow">' +
          '<div><strong>' + esc(u.username) + '</strong> <small>· ' + esc(u.email) + '</small></div>' +
          '<button type="button" class="secondary danger-btn" data-delete-user="' + u.id + '">Xóa</button>' +
          '</div>'
        ).join('') + '</div>'
      : '<p class="hint">Hệ thống hiện chỉ có duy nhất một tài khoản quản trị.</p>') +
    errorBox +
    '</section>' +
    '</div>'

  const form = main.querySelector('#admin-account-form')
  submit(form, async data => {
    const username = String(data.get('username') || '').trim()
    const email = String(data.get('email') || '').trim()
    const password = String(data.get('password') || '')
    const confirmPassword = String(data.get('confirm_password') || '')
    if (!username || !email) throw new Error('Vui lòng nhập đầy đủ tên đăng nhập và email.')
    const payload = {username, email}
    if (password || confirmPassword) {
      if (password.length < 8) throw new Error('Mật khẩu mới phải có ít nhất 8 ký tự.')
      if (password !== confirmPassword) throw new Error('Xác nhận mật khẩu mới không khớp.')
      payload.password = password
    }
    await api('/users/me', 'PUT', payload, true)
    setFlash('Đã cập nhật thông tin tài khoản.')
    location.reload()
  })

  main.querySelectorAll('[data-delete-user]').forEach(btn => {
    btn.onclick = async () => {
      if (!confirm('Xóa tài khoản người dùng này?')) return
      btn.disabled = true
      try {
        await api('/users/' + btn.dataset.deleteUser, 'DELETE', undefined, true)
        setFlash('Đã xóa tài khoản người dùng.')
        location.reload()
      } catch (e) {
        btn.disabled = false
        const err = btn.closest('section')?.querySelector('.error')
        if (err) err.textContent = failure(e)
      }
    }
  })
}
