// auth.js — Supabase Auth（邮箱 + 密码）
// 原来是「管理员软密码解锁才能编辑，否则只读」：哈希存在云端数据里，
// 而 snapshots 表 anon key 可随意读 —— 软密码只拦写不拦读，
// 任何人打开网址都能看到全部分账明细（谁欠谁多少、参与者姓名）。
// 现在整个 app 都要登录，数据在 user_data，RLS 保证没登录读不到任何东西。

const ERR_CN = {
  'Invalid login credentials': '邮箱或密码不对',
  'Email not confirmed': '这个邮箱还没确认，去 Supabase 后台把它设成 confirmed',
}

// 登录检查卡住（网络不好、过期登录刷新卡死）或出错时，在页面上说清楚，别留空白
function bootFail(msg) {
  const b = document.getElementById('boot')
  if (!b) return
  for (const id of ['gate', 'app']) { const el = document.getElementById(id); if (el) el.hidden = true }
  b.hidden = false
  document.getElementById('boot-msg').textContent = msg
  document.getElementById('boot-retry').hidden = false
}
function bootDone() { const b = document.getElementById('boot'); if (b) b.hidden = true }
function bootCrash(e) {
  console.error(e)
  bootFail('页面出错了：' + (e && e.message || e) + '。数据在云端，点下面重新加载试试。')
}
// 登录检查还没结束时，本站脚本报错也显示出来（不然会一直停在「加载中」）
window.addEventListener('error', e => {
  const b = document.getElementById('boot')
  if (!b || b.hidden || !e.filename || !e.filename.startsWith(location.origin)) return
  bootCrash(e.error || e.message)
})

function waitForAuth() {
  return new Promise(resolve => {
    let settled = false
    const timer = setTimeout(() => {
      if (!settled) bootFail('登录检查一直没有回应，可能是网络问题。点下面重新加载试试。')
    }, 10000)
    window.sbClient.auth.getSession().then(({ data }) => {
      settled = true
      clearTimeout(timer)
      bootDone()
      if (data && data.session) { hideGate(); return resolve() }
      showGate(resolve)
    }).catch(e => {
      settled = true
      clearTimeout(timer)
      bootFail('登录检查出错：' + (e && e.message || e) + '。点下面重新加载试试。')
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
