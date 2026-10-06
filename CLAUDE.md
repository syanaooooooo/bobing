# 博饼分账 开发规则

## 项目信息
- **本地路径**：`/Users/o/Desktop/code/bobing/`
- **本地服务器**：`python3 -m http.server 8891 --directory /Users/o/Desktop/code/bobing`
- **工作分支**：`main`（直接推 main，GitHub Pages 自动部署）
- **CSS/JS 缓存**：改文件时 index.html 里对应的 `?v=N` 要加一

## 沟通方式
- 所有讨论用中文；代码注释、commit message 可中英混用
- 先 scope 后动手；改动前确认；不过度开发

## 云端架构
- 复用 fitness-tracker / baby-food-tracker 的 Supabase 项目
- 主数据：`snapshots` 表，`name='bobing_main'`
- localStorage key：`bobing_v1`
- 单写者（管理员），last-write-wins；访客只读
- 管理员：软密码门禁，密码哈希存 `S.admin_hash`（SHA-256），解锁态存 sessionStorage `bobing_admin`

## 数据模型（核心）
每笔账 = 谁垫钱(payers) + 为谁花+怎么分(split)：
```
expense = { id, date, title, category, amount,
  payers: [{person, paid}],           // 可多人，∑paid = amount
  split: { mode:'equal'|'shares'|'exact',
           among:[pid], shares:{pid:n}, exact:{pid:amt} } }
```
- 博饼奖金池当成一笔虚拟支出 `bobingItem()` 统一进结算
- `computeBalances()` 汇总每人净额 → `settle()` 最少转账算法
- 全部单一货币 SGD，手动统一录入（不折算）

## 文件
- index.html / style.css / app.js / sync.js / supabase-config.js
- 无构建，纯静态


## 登录与数据（2026-10-06 改）

- **整个 app 都要登录**（Supabase Auth，邮箱+密码），账号和其它 app 共用一个
- 数据表：`user_data`，`app='bobing'`、`name='main'`；
  快照同表 `slot_1/2/3`、`auto_YYYY-MM-DD`、`manual_<ISO>`、`pre_restore_<ISO>`
  （名字去掉了 `bobing_` 前缀，app 变成独立的列）
- RLS 策略 `auth.uid() = user_id` —— 没登录读不到任何东西

### 为什么拆掉原来的管理员软密码
旧版是「输密码解锁才能编辑，否则只读」，哈希（`admin_hash`）存在云端数据里。
但 `snapshots` 表 anon key 可随意读 —— **软密码只拦写不拦读**：
任何人打开网址都能看到全部分账明细（谁欠谁多少、参与者姓名）。

现在：
- `isAdmin` 恒为 `true`（能进来就是本人），不再有「只读访客」这个角色
- 右上角 🔒 改成 🚪 **退出登录**
- `sha256()` / `onLockClick` 的密码分支 / `sessionStorage['bobing_admin']` 都删了
- `migrate()` 里 `delete data.admin_hash`，遗留哈希下次保存就清掉

⚠️ **代价**：想给一起博饼的人看账目，得把账号密码给他们。
要恢复「不登录也能只读」得另开一张公开表放只读副本，当时权衡后没做。
