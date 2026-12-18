import {main, api, esc, pageTitle, submit, errorBox, failure, safeNext} from './common.js?v=20261219'
import {home, list, detail} from './public.js?v=20261219'
import {articles, feedback, editor, homeConfig, accountManager} from './admin.js?v=20261219'
import {calendar, chat} from './tools.js?v=20261219'

const path = location.pathname.replace(/\/$/, '') || '/'

function setupAdminHeader() {
  const brand = document.querySelector('header .brand')
  const nav = document.querySelector('header nav')
  if (!brand || !nav) return
  brand.href = '/admin/articles'
  brand.innerHTML = '<img class="brand-logo" src="/assets/logo.png?v=2" alt="E-Spirit">'

  nav.setAttribute('aria-label', 'Điều hướng quản trị')
  nav.innerHTML =
    '<a href="/admin/articles">Quản lý bài viết</a>' +
    '<a href="/admin/feedback">Phản hồi, góp ý</a>' +
    '<a href="/admin/home">Giao diện trang chủ</a>' +
    '<a href="/admin/account">Cài đặt tài khoản</a>' +
    '<span id="account"><button type="button" class="plain">Đăng xuất</button></span>'

  nav.querySelector('#account button').onclick = () => {
    sessionStorage.removeItem('token')
    location.assign('/')
  }
}

async function authForm() {
  const next = safeNext()
  pageTitle('Đăng nhập')
  main.innerHTML =
    '<section class="auth panel">' +
    '<h1>Đăng nhập</h1>' +
    '<form class="stack">' +
    '<label>Tên đăng nhập<input name="username" autocomplete="username" required></label>' +
    '<label>Mật khẩu<input type="password" name="password" autocomplete="current-password" required></label>' +
    errorBox +
    '<button type="submit">Đăng nhập</button>' +
    '</form>' +
    '</section>'

  submit(main.querySelector('form'), async data => {
    const username = String(data.get('username') || '').trim()
    const password = String(data.get('password') || '')
    if (!username || !password.trim()) {
      throw new Error('Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.')
    }
    const token = await api('/auth/login', 'POST', {username, password})
    sessionStorage.setItem('token', token.access_token)
    const user = await api('/auth/me', 'GET', undefined, true)
    location.replace(
      next && (!next.startsWith('/admin') || user.role === 'admin')
        ? next
        : user.role === 'admin'
          ? '/admin/articles'
          : '/chat'
    )
  })
}

async function start() {
  let user = null
  if (sessionStorage.getItem('token')) {
    try {
      user = await api('/auth/me', 'GET', undefined, true)
    } catch (e) {
      if (e.status !== 401 && e.status !== 403) throw e
      sessionStorage.removeItem('token')
    }
  }

  if (path === '/register') {
    location.replace('/login')
    return
  }

  if (!user && path.startsWith('/admin/')) {
    location.replace('/login?next=' + encodeURIComponent(path))
    return
  }
  if (path.startsWith('/admin/') && user.role !== 'admin') {
    throw new Error('Trang này dành cho quản trị viên.')
  }

  if (user && path === '/login') {
    location.replace(user.role === 'admin' ? '/admin/articles' : '/chat')
    return
  }

  const isAdminArea = path.startsWith('/admin/') && user?.role === 'admin'
  if (isAdminArea) {
    setupAdminHeader()
  } else if (user) {
    const account = document.querySelector('#account')
    account.innerHTML =
      (user.role === 'admin'
        ? '<a href="/admin/articles">Quản trị</a>'
        : '<span class="account-name">' + esc(user.username) + '</span>') +
      '<button type="button" class="plain">Đăng xuất</button>'
    account.querySelector('button').onclick = () => {
      sessionStorage.removeItem('token')
      location.assign('/')
    }
  }

  document.querySelectorAll('header nav a').forEach(a => {
    const isAdminArticlesMatch = isAdminArea && a.pathname === '/admin/articles' && path.startsWith('/admin/articles')
    const isPublicMatch = !isAdminArea && (path === a.pathname || (a.pathname !== '/' && path.startsWith(a.pathname + '/')))
    const isExactAdminMatch = isAdminArea && path === a.pathname
    if (isAdminArticlesMatch || isExactAdminMatch || isPublicMatch) {
      a.setAttribute('aria-current', 'page')
    }
  })

  if (path === '/') return home()
  if (path === '/articles') return list()
  if (path.startsWith('/articles/')) return detail(decodeURIComponent(path.slice(10)))
  if (path === '/login') return authForm()
  if (path === '/admin/articles') return articles()
  if (path === '/admin/feedback') return feedback()
  if (path === '/admin/home') return homeConfig()
  if (path === '/admin/account') return accountManager()
  if (path === '/admin/articles/new') return editor()
  const match = path.match(/^\/admin\/articles\/(\d+)\/edit$/)
  if (match) return editor(match[1])
  if (path === '/calendar') return calendar()
  if (path === '/chat') return chat()

  pageTitle('Không tìm thấy trang')
  main.innerHTML =
    '<section class="panel stack">' +
    '<h1>Không tìm thấy trang</h1>' +
    '<p>Đường dẫn bạn truy cập không tồn tại hoặc đã thay đổi.</p>' +
    '<div class="actions"><a class="btn" href="/">Về trang chủ</a><a class="btn secondary" href="/articles">Tra cứu nghi lễ</a></div>' +
    '</section>'
}

start().catch(e => {
  const isNotFound = e.status === 404
  const heading = isNotFound ? 'Không tìm thấy nội dung' : 'Chưa tải được trang'
  pageTitle(heading)
  main.innerHTML =
    '<div class="panel stack">' +
    '<h1>' + heading + '</h1>' +
    '<p class="error" role="alert">' + esc(failure(e)) + '</p>' +
    '<div class="actions">' +
    (isNotFound
      ? '<a class="btn" href="/articles">Tra cứu nghi lễ</a><a class="btn secondary" href="/">Về trang chủ</a>'
      : '<button type="button">Thử lại</button><a class="btn secondary" href="/">Về trang chủ</a>') +
    '</div>' +
    '</div>'
  const retry = main.querySelector('button')
  if (retry) retry.onclick = () => location.reload()
})
