export const main = document.querySelector('#main')
export const qs = new URLSearchParams(location.search)
export const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]))

export function httpUrl(value) {
  try {
    const u = new URL(value)
    return ['https:', 'http:'].includes(u.protocol) ? u.href : ''
  } catch {
    return ''
  }
}

export function mediaUrl(value) {
  if (typeof value === 'string' && value.startsWith('/uploads/') && !value.includes('..')) {
    return value
  }
  return httpUrl(value)
}

export async function uploadImage(file, endpoint = '/admin/articles/upload-image') {
  const form = new FormData()
  form.append('file', file)
  const r = await fetch('/api/v1' + endpoint, {
    method: 'POST',
    headers: {Authorization: 'Bearer ' + (sessionStorage.getItem('token') || '')},
    body: form,
    signal: AbortSignal.timeout(25000),
  })
  if (r.ok) return r.json()
  const e = await r.json().catch(() => ({}))
  throw new Error(e.message || 'Tải ảnh thất bại (' + r.status + ').')
}

export const articlePath = a => '/articles/' + encodeURIComponent(a.slug)
export const dateText = value => new Date(value).toLocaleDateString('vi-VN')

export const fields = {
  title: 'Tên nghi lễ',
  summary: 'Tóm tắt',
  image_url: 'Liên kết ảnh minh họa',
  occasion_id: 'Dịp lễ',
  region_ids: 'Vùng miền',
  overview: 'Tổng quan và ý nghĩa',
  ritual_time: 'Thời điểm thực hiện',
  offerings: 'Lễ vật cần chuẩn bị',
  arrangement: 'Cách bày lễ',
  procedure: 'Trình tự thực hiện',
  prayer: 'Văn khấn',
  notes: 'Lưu ý',
  reference_sources: 'Nguồn tham khảo',
  status: 'Trạng thái',
  content: 'Nội dung',
  contact_email: 'Email liên hệ',
  name: 'Tên lễ vật',
  url: 'Đường dẫn nguồn',
  hero_eyebrow: 'Nhãn đầu trang',
  hero_title: 'Tiêu đề chính trang chủ',
  hero_description: 'Mô tả ngắn trang chủ',
  hero_image_url: 'Ảnh nền đầu trang',
  hero_image_position: 'Vị trí căn ảnh nền',
  hero_image_fit: 'Kiểu hiển thị ảnh nền',
  image_position: 'Vị trí căn ảnh',
  image_fit: 'Kiểu hiển thị ảnh',
  search_placeholder: 'Gợi ý ô tìm kiếm',
  occasions_title: 'Tiêu đề mục dịp lễ',
  articles_title: 'Tiêu đề mục bài viết',
  featured_count: 'Số bài viết hiển thị',
  footer_tagline: 'Mô tả chân trang',
}

export function pageTitle(value) {
  document.title = value + ' · E-Spirit'
}

export async function api(path, method = 'GET', data, auth = false) {
  const headers = {}
  if (auth) headers.Authorization = 'Bearer ' + (sessionStorage.getItem('token') || '')
  if (data !== undefined) headers['Content-Type'] = 'application/json'
  const r = await fetch('/api/v1' + path, {
    method,
    headers,
    body: data !== undefined ? JSON.stringify(data) : undefined,
    signal: AbortSignal.timeout(25000),
  })
  if (r.ok) return r.status === 204 ? null : r.json()
  const e = await r.json().catch(() => ({}))
  if (auth && r.status === 401) sessionStorage.removeItem('token')
  let message = e.message || 'Yêu cầu thất bại (' + r.status + ').'
  if (e.details?.fields) {
    message += ' ' + e.details.fields.map(k => fields[k] || k).join(', ')
  } else if (Array.isArray(e.details)) {
    message += ' ' + e.details.map(d => {
      const key = String(d.field || '').split(' -> ').pop()
      const label = fields[key] || d.field
      return [label, d.issue].filter(Boolean).join(' – ')
    }).join(', ')
  }
  throw Object.assign(new Error(message), {status: r.status})
}

export function failure(error) {
  if (error.name === 'TimeoutError' || error instanceof TypeError) {
    return 'Chưa kết nối được máy chủ. Hãy kiểm tra kết nối rồi thử lại.'
  }
  return error.message
}

export function submit(form, handler) {
  form.addEventListener('submit', async e => {
    e.preventDefault()
    const btn = e.submitter || form.querySelector('[type=submit]')
    if (form.dataset.busy) return
    const err = form.querySelector('.error')
    if (err) err.textContent = ''
    form.dataset.busy = '1'
    const label = btn?.textContent
    if (btn) {
      btn.disabled = true
      btn.textContent = 'Đang gửi…'
    }
    try {
      await handler(new FormData(form))
    } catch (error) {
      if (err) err.textContent = failure(error)
      else window.alert(failure(error))
    } finally {
      delete form.dataset.busy
      if (btn) {
        btn.disabled = false
        btn.textContent = label
      }
    }
  })
}

export const errorBox = '<p class="error" role="alert"></p>'
export const empty = msg => '<p class="empty">' + esc(msg) + '</p>'
export const opt = (value, name, selected) =>
  '<option value="' + esc(value) + '" ' + (String(value) === String(selected) ? 'selected' : '') + '>' + esc(name) + '</option>'

export function pager(result) {
  const {page, page_size, total} = result
  if (total <= page_size && page === 1) return ''
  function link(n, text) {
    const p = new URLSearchParams(qs)
    p.set('page', n)
    return '<a class="btn secondary" href="?' + esc(p.toString()) + '">' + text + '</a>'
  }
  const totalPages = Math.max(page, Math.ceil(total / page_size))
  return '<nav class="row pagination" aria-label="Phân trang">' +
    (page > 1 ? link(page - 1, '← Trang trước') : '') +
    '<span class="meta">Trang ' + page + ' / ' + totalPages + '</span>' +
    (page * page_size < total ? link(page + 1, 'Trang sau →') : '') +
    '</nav>'
}

export function listParams(keys) {
  const p = new URLSearchParams()
  for (const k of keys) if (qs.get(k)) p.set(k, qs.get(k))
  return p.toString()
}

export const crumbs = name =>
  '<p class="crumb"><a href="/">Trang chủ</a><span aria-hidden="true">/</span><span>' + esc(name) + '</span></p>'

export async function catalogs() {
  return Promise.all([api('/occasions'), api('/regions')])
}

export function filterForm(occasions, regions, admin = false) {
  return '<form class="filters panel' + (admin ? ' filters--admin' : '') + '">' +
    '<label>Tên nghi lễ<input name="q" maxlength="200" placeholder="Nhập tên nghi lễ…" value="' + esc(qs.get('q')) + '"></label>' +
    '<label>Dịp lễ<select name="occasion_id">' + opt('', 'Tất cả dịp lễ', '') + occasions.map(o => opt(o.id, o.name, qs.get('occasion_id'))).join('') + '</select></label>' +
    '<label>Vùng miền<select name="region_id">' + opt('', 'Tất cả vùng miền', '') + regions.map(o => opt(o.id, o.name, qs.get('region_id'))).join('') + '</select></label>' +
    (admin ? '<label>Trạng thái<select name="status">' + opt('', 'Tất cả', '') + opt('published', 'Đã đăng', qs.get('status')) + opt('hidden', 'Đang ẩn', qs.get('status')) + '</select></label>' : '') +
    '<button type="submit">Tìm kiếm</button></form>'
}

export function safeNext() {
  const p = qs.get('next')
  return ['/chat', '/admin/articles', '/admin/articles/new', '/admin/feedback', '/admin/home', '/admin/account'].includes(p) ||
    /^\/admin\/articles\/\d+\/edit$/.test(p || '')
    ? p
    : ''
}
