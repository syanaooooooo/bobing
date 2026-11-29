// sync.js — 博饼分账云端读写
// 表：user_data，app='bobing'、name='main'，RLS 保证只读得到自己的（auth.uid() = user_id）
//   快照同表：slot_1/2/3（手动存档位）| auto_YYYY-MM-DD（每日自动）| manual_<ISO>
// 旧版存在共用的 snapshots 表（bobing_ 前缀），anon key 可随意读写 ——
// 分账明细（谁欠谁多少、参与者姓名）等于公开挂着。

const APP = 'bobing';

async function _uid() {
  const { data } = await window.sbClient.auth.getUser();
  return (data && data.user) ? data.user.id : null;
}

// ─── 从云端加载 ───────────────────────────────────────────────
async function loadFromCloud() {
  const uid = await _uid();
  if (!uid) return null;
  const { data, error } = await window.sbClient
    .from('user_data').select('data')
    .eq('user_id', uid).eq('app', APP).eq('name', 'main')
    .maybeSingle();
  if (error) { console.warn('云端加载错误:', error.message); return null; }
  if (data?.data) return data.data;
  // 一次性搬家：新表里还没有，就把旧 snapshots 表的 bobing_main 搬过来（之后旧表会被锁掉）
  const legacy = await window.sbClient.from('snapshots').select('data').eq('name', 'bobing_main').maybeSingle();
  if (legacy.data?.data) {
    await saveToCloud(legacy.data.data);
    console.info('已把旧数据从 snapshots 搬到 user_data');
    return legacy.data.data;
  }
  return null;
}

// ─── 保存到云端 ───────────────────────────────────────────────
async function saveToCloud(payload) {
  const uid = await _uid();
  if (!uid) return false;
  const { error } = await window.sbClient.from('user_data').upsert(
    { user_id: uid, app: APP, name: 'main', data: payload, updated_at: new Date().toISOString() },
    { onConflict: 'user_id,app,name' }
  );
  if (error) { console.warn('云端保存失败:', error.message); return false; }
  return true;
}

// ─── 备份快照 ─────────────────────────────────────────────────
// name 用短名：slot_1/2/3 | auto_YYYY-MM-DD | manual_<ISO>（app 是独立的列）
async function saveSnapshot(name, data) {
  const uid = await _uid();
  if (!uid) throw new Error('没登录');
  // 唯一键是 (user_id, app, name)，同名直接覆盖，不会像旧版那样堆积
  const { error } = await window.sbClient.from('user_data').upsert(
    { user_id: uid, app: APP, name, data, created_at: new Date().toISOString() },
    { onConflict: 'user_id,app,name' }
  );
  if (error) throw new Error('备份失败: ' + error.message);
}

// 加载本 app 的所有快照（排除 main）
async function loadSnapshots() {
  const uid = await _uid();
  if (!uid) return [];
  const { data, error } = await window.sbClient
    .from('user_data').select('id, name, data, created_at')
    .eq('user_id', uid).eq('app', APP).neq('name', 'main')
    .order('created_at', { ascending: false });
  if (error) { console.warn('快照加载失败:', error.message); return []; }
  return data || [];
}

// 读取单个快照数据
async function getSnapshot(name) {
  const uid = await _uid();
  if (!uid) return null;
  const { data, error } = await window.sbClient
    .from('user_data').select('data')
    .eq('user_id', uid).eq('app', APP).eq('name', name).maybeSingle();
  if (error) { console.warn('读取快照失败:', error.message); return null; }
  return data?.data || null;
}

// 删除快照
async function deleteSnapshot(name) {
  const uid = await _uid();
  if (!uid) return;
  const { error } = await window.sbClient.from('user_data').delete()
    .eq('user_id', uid).eq('app', APP).eq('name', name);
  if (error) throw new Error('删除失败: ' + error.message);
}

window.loadFromCloud = loadFromCloud;
window.saveToCloud = saveToCloud;
window.saveSnapshot = saveSnapshot;
window.loadSnapshots = loadSnapshots;
window.getSnapshot = getSnapshot;
window.deleteSnapshot = deleteSnapshot;
