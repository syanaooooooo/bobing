// auth.js — Supabase Auth（邮箱 + 密码）
// 原来是「管理员软密码解锁才能编辑，否则只读」：哈希存在云端数据里，
// 而 snapshots 表 anon key 可随意读 —— 软密码只拦写不拦读，
// 任何人打开网址都能看到全部分账明细（谁欠谁多少、参与者姓名）。
// 现在整个 app 都要登录，数据在 user_data，RLS 保证没登录读不到任何东西。

const ERR_CN = {
  'Invalid login credentials': '邮箱或密码不对',
  'Email not confirmed': '这个邮箱还没确认，去 Supabase 后台把它设成 confirmed',
}

function waitForAuth() {
  return new Promise(resolve => {
    window.sbClient.auth.getSession().then(({ data }) => {
      if (data && data.session) { hideGate(); return resolve() }
      showGate(resolve)
    })
  })
}

async function logout() {
  await window.sbClient.auth.signOut()
  localStorage.removeItem('bobing_v1')
  sessionStorage.removeItem('bobing_admin')
  location.reload()
}

function hideGate() {
  const g = document.getElementById('gate')
  if (g) g.hidden = true
  document.body.style.overflow = ''
}

function showGate(onDone) {
  const g = document.getElementById('gate')
  if (!g) return
  g.hidden = false
  document.body.style.overflow = 'hidden'

  const emailEl = document.getElementById('gate-email')
  const pwEl = document.getElementById('gate-pw')
  const errEl = document.getElementById('gate-err')
  const btn = document.getElementById('gate-go')

  const saved = localStorage.getItem('bobing_email')
  if (saved) emailEl.value = saved
  ;(saved ? pwEl : emailEl).focus()

  document.getElementById('gate-form').addEventListener('submit', async e => {
    e.preventDefault()
    const email = emailEl.value.trim()
    const password = pwEl.value
    if (!email || !password) { errEl.textContent = '邮箱和密码都要填'; return }

    btn.disabled = true
    btn.textContent = '验证中…'
    errEl.textContent = ''
    const { error } = await window.sbClient.auth.signInWithPassword({ email, password })
    btn.disabled = false
    btn.textContent = '进去'

    if (error) {
      errEl.textContent = ERR_CN[error.message] || error.message
      pwEl.value = ''
      return
    }
    localStorage.setItem('bobing_email', email)
    hideGate()
    onDone()
  })
}
