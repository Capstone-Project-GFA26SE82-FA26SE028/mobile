import { useEffect, useState, type PropsWithChildren } from 'react';
import { ActivityIndicator, Image, Linking, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { useKitchenData } from '../hooks/useKitchenData';
import { kdsApi, kdsError, kdsReadPolicy, kdsPollInterval } from '../api/kdsApi';
import type { KitchenTask } from '../types';
const statuses = ['Pending', 'Cooking', 'Ready', 'Hold'] as const;
const labels: Record<string, string> = { Pending: 'Chờ nấu', Cooking: 'Đang nấu', Ready: 'Sẵn sàng', Hold: 'Tạm hoãn', Served: 'Đã phục vụ', Cancelled: 'Đã hủy' };
const tones: Record<string, string> = { Pending: '#B66A09', Cooking: '#2463BC', Ready: '#23704D', Hold: '#7957B4' };
const normalize = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').toLowerCase();
const minutes = (date: string, now: number) => Math.max(0, Math.floor((now - Date.parse(date)) / 60000));
export function isLate(task: KitchenTask, now: number) {
  return task.isLate || (task.status !== 'Ready' && (task.dueAt ? now >= Date.parse(task.dueAt) : task.status === 'Pending' && minutes(task.queuedAt, now) >= 10));
}
function Button({ title, onPress, disabled, selected, danger }: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  selected?: boolean;
  danger?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled, selected }} disabled={disabled} onPress={onPress} style={({ pressed }) => [s.button, selected && s.selected, danger && s.dangerButton, (disabled || pressed) && { opacity: .5 }]}>
    <Text style={[s.buttonText, selected && { color: 'white' }, danger && { color: '#AC263C' }]}>{title}</Text>
  </Pressable>;
}
function Sheet({ title, close, children }: PropsWithChildren<{
  title: string;
  close: () => void;
}>) {
  return <Modal visible animationType="slide" onRequestClose={close}>
    <SafeAreaView style={s.safe}>
      <View style={s.sheetHeader}>
        <Text style={s.heading}>{title}</Text>
        <Button title="Đóng" onPress={close} />
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.sheetContent}>
        {children}
      </ScrollView>
    </SafeAreaView>
  </Modal>;
}
function Field({ value, set, placeholder, numeric }: {
  value: string;
  set: (s: string) => void;
  placeholder: string;
  numeric?: boolean;
}) {
  return <TextInput accessibilityLabel={placeholder} placeholder={placeholder} value={value} onChangeText={set} keyboardType={numeric ? 'number-pad' : 'default'} style={s.input} placeholderTextColor="#78867F" />;
}
export default function KdsScreen() {
  const m = useKitchenData();
  const auth = useAuth();
  const { width } = useWindowDimensions();
  const [now, setNow] = useState(Date.now());
  const [tab, setTab] = useState('board');
  const [column, setColumn] = useState('all');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [vipFirst, setVipFirst] = useState(false);
  const [focus, setFocus] = useState(false);
  const [selectedId, setSelectedId] = useState('');
  const [recipe, setRecipe] = useState<{
    id: string;
    name: string;
    option?: boolean;
  } | null>(null);
  const [priority, setPriority] = useState('0');
  const [reason, setReason] = useState('');
  const [course, setCourse] = useState('Món chính');
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [logout, setLogout] = useState(false);
  const [menuFilter, setMenuFilter] = useState('all');
  const detail = useQuery({ ...kdsReadPolicy, queryKey: ['kitchen-mobile', m.user?.id, 'detail', selectedId], queryFn: ({ signal }) => kdsApi.task(selectedId, signal), enabled: !!selectedId, refetchInterval: kdsPollInterval(30000) });
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer); }, []);
  const selected = detail.data ?? m.tasks.find(t => t.kitchenTaskId === selectedId);
  const active = m.tasks.filter(t => statuses.includes(t.status as typeof statuses[number]));
  const shown = active.filter(t => (filter !== 'vip' || t.priority > 0) && (filter !== 'late' || isLate(t, now)) && normalize(`${t.orderNumber} ${t.kitchenTaskId} ${t.nameSnapshot}`).includes(normalize(query))).sort((a, b) => (vipFirst ? b.priority - a.priority : 0) || Date.parse(a.queuedAt) - Date.parse(b.queuedAt));
  const allBatches = Object.values(active.reduce<Record<string, KitchenTask[]>>((acc, task) => { (acc[`${task.kitchenStationId}:${task.itemId}`] ??= []).push(task); return acc; }, {}));
  function open(task: KitchenTask) { setSelectedId(task.kitchenTaskId); setPriority(String(task.priority)); setReason(''); setCourse('Món chính'); setConfirmCancel(false); }
  const next = (task: KitchenTask) => m.run({ type: 'transition', id: task.kitchenTaskId, status: task.status === 'Pending' ? 'Cooking' : 'Ready' });
  function renderTask(task: KitchenTask) {
    const late = isLate(task, now);
    return <View key={task.kitchenTaskId} style={[s.task, late && s.late]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Chi tiết ${task.nameSnapshot}, đơn ${task.orderNumber}`} onPress={() => open(task)} style={s.taskBody}>
        <View style={s.row}>
          <Text style={s.order}>#{task.orderNumber}</Text>
          <Text style={[s.tag, { color: late ? '#AD263C' : tones[task.status] }]}>{late ? 'QUÁ HẠN · ' : ''}{minutes(task.queuedAt, now)} phút</Text>
        </View>
        <Text style={s.dish}>{task.quantity} × {task.nameSnapshot}</Text>
        <Text style={s.muted}>{task.kitchenStationName} · {task.channel || 'Tại bàn'}</Text>
        {task.priority > 0 && <Text style={s.warning}>★ Ưu tiên {task.priority}</Text>}
        {!!task.note && <Text style={s.note}>{task.note}</Text>}
        {(task.options ?? []).map(o => <Text key={o.optionId} style={s.option}>+ {o.quantity} × {o.name}</Text>)}
        {!!task.cookingAt && <Text style={s.muted}>Đã nấu {minutes(task.cookingAt, now)} phút</Text>}
      </Pressable>
      <View style={s.taskActions}>
        <Button title="Chi tiết" onPress={() => open(task)} />
        {['Pending', 'Cooking'].includes(task.status) && <Button title={task.status === 'Pending' ? 'Bắt đầu nấu →' : 'Xong món ✓'} selected disabled={m.pending || m.errors.length > 0} onPress={() => void next(task)} />}
      </View>
    </View>;
  }
  return <SafeAreaView style={s.safe}>
    <View style={[s.header, { flexWrap: 'wrap' }]}>
      <View style={{ flex: 1, minWidth: 160 }}>
        <Text style={s.eyebrow}>DINELINK / KITCHEN</Text>
        <Text style={s.title}>Điều phối bếp</Text>
        <Text style={s.muted}>{new Date(now).toLocaleTimeString('vi-VN')} · {m.connected ? 'Đang kết nối trực tiếp' : 'Đồng bộ định kỳ 30 giây'}</Text>
      </View>
      <Button title={focus ? 'Thu gọn' : 'Tập trung'} onPress={() => setFocus(!focus)} />
      {!focus && <Button title="Tài khoản" onPress={() => setLogout(true)} />}
    </View>
    <ScrollView horizontal style={s.stationBar} contentContainerStyle={s.chips} showsHorizontalScrollIndicator={false}>
      <Button title="Tất cả trạm" selected={!m.stationId} onPress={() => m.setStationId('')} />
      {m.stations.map(st => <Button key={st.kitchenStationId} title={st.kitchenStationName} selected={m.stationId === st.kitchenStationId} onPress={() => m.setStationId(st.kitchenStationId)} />)}
    </ScrollView>
    {!focus && <View style={s.stats}>
      {statuses.slice(0, 3).map(status => <View key={status} style={s.stat}>
        <Text style={[s.statNumber, { color: tones[status] }]}>{active.filter(t => t.status === status).length}</Text>
        <Text style={s.muted}>{labels[status]}</Text>
      </View>)}
      <View style={s.stat}>
        <Text style={[s.statNumber, { color: '#AC263C' }]}>{active.filter(t => isLate(t, now)).length}</Text>
        <Text style={s.muted}>Quá hạn</Text>
      </View>
    </View>}
    {!!m.summary && !focus && <Text style={s.summary}>Thời gian nấu trung bình: {m.summary.avgCookingTimeMinutes.toFixed(1)} phút</Text>}
    <View style={s.navigation}>
      {[['board', 'Bảng món'], ['batches', 'Nấu theo mẻ'], ['menu', 'Thực đơn'], ['inventory', 'Kho NL'], ['history', 'Lịch sử']].map(([id, title]) => <Button key={id} title={title} selected={tab === id} onPress={() => setTab(id)} />)}
    </View>
    {!!m.notice && <View accessibilityLiveRegion="polite" style={s.notice}>
      <Text style={{ flex: 1 }}>{m.notice}</Text>
      <Button title="Ẩn" onPress={() => m.setNotice('')} />
    </View>}
    {m.errors.length > 0 && <View style={s.notice}>
      <Text style={{ flex: 1, color: '#AC263C' }}>{[...new Set(m.errors)].join('\n')}</Text>
      <Button title="Thử lại" onPress={() => void m.refresh()} />
    </View>}
    {m.loading && <ActivityIndicator accessibilityLabel="Đang tải dữ liệu bếp" color="#23704D" />}
    {tab === 'board' && <><View style={s.search}>
      <Field value={query} set={setQuery} placeholder="Tìm mã đơn hoặc tên món…" />
    </View><ScrollView horizontal style={s.stationBar} contentContainerStyle={s.chips}>
        {[['all', 'Tất cả'], ['vip', 'Ưu tiên VIP'], ['late', 'Chờ lâu']].map(([id, title]) => <Button key={id} title={title} selected={filter === id} onPress={() => setFilter(id)} />)}
        <Button title={vipFirst ? 'Ưu tiên trước' : 'Theo giờ nhận'} onPress={() => setVipFirst(!vipFirst)} />
      </ScrollView><ScrollView horizontal style={s.stationBar} contentContainerStyle={s.chips}>
        {['all', ...statuses].map(status => <Button key={status} title={`${labels[status] ?? 'Tất cả'} (${status === 'all' ? active.length : active.filter(t => t.status === status).length})`} selected={column === status} onPress={() => setColumn(status)} />)}
      </ScrollView>
      <ScrollView refreshControl={<RefreshControl refreshing={m.refreshing} onRefresh={() => void m.refresh()} />} contentContainerStyle={s.board}>
        <View style={[s.columns, width < 900 && { flexDirection: 'column' }]}>
          {statuses.filter(status => column === 'all' || column === status).map(status => {
            const lines = shown.filter(t => t.status === status);
            const orders = Object.values(lines.reduce<Record<string, KitchenTask[]>>((acc, t) => { (acc[t.orderId] ??= []).push(t); return acc; }, {}));
            return <View key={status} style={[s.column, { borderTopColor: tones[status] }]}>
              <Text style={[s.heading, { color: tones[status] }]}>{labels[status]} · {lines.length}</Text>
              {orders.map(order => <View key={order[0].orderId} style={s.orderGroup}>
                {order.map(renderTask)}
              </View>)}
              {!lines.length && <Text style={s.empty}>{m.loading ? 'Đang tải…' : 'Không có món phù hợp'}</Text>}
            </View>;
          })}
        </View>
      </ScrollView></>}
    {tab === 'batches' && <ScrollView refreshControl={<RefreshControl refreshing={m.refreshing} onRefresh={() => void m.refresh()} />} contentContainerStyle={s.sheetContent}>
      <Text style={s.muted}>Gộp theo món và trạm bếp. Mỗi nút chỉ xử lý món ở đúng trạng thái.</Text>
      {allBatches.map(tasks => <View key={`${tasks[0].kitchenStationId}:${tasks[0].itemId}`} style={s.taskBody}>
        <Text style={s.heading}>{tasks[0].nameSnapshot}</Text>
        <Text style={s.muted}>{tasks[0].kitchenStationName} · {tasks.reduce((n, t) => n + t.quantity, 0)} phần</Text>
        {tasks.map(t => <Pressable key={t.kitchenTaskId} onPress={() => open(t)} style={s.batchLine}>
          <Text>#{t.orderNumber} · {t.quantity} phần · {labels[t.status]}</Text>
          {!!t.note && <Text style={s.note}>{t.note}</Text>}
        </Pressable>)}
        <View style={s.wrap}>
          {(['Pending', 'Cooking'] as const).map(status => <Button key={status} title={status === 'Pending' ? 'Nấu cả mẻ' : 'Hoàn thành mẻ'} selected disabled={m.pending || !!m.errors.length || !tasks.some(t => t.status === status)} onPress={() => void m.run({ type: 'batch', action: status === 'Pending' ? 'start' : 'complete', taskIds: tasks.filter(t => t.status === status).map(t => t.kitchenTaskId) })} />)}
        </View>
      </View>)}
      {!allBatches.length && <Text style={s.empty}>Chưa có mẻ nấu.</Text>}
    </ScrollView>}
    {tab === 'inventory' && <InventoryPanel userId={m.user?.id ?? ''} />}
    {tab === 'history' && <ScrollView contentContainerStyle={s.sheetContent}>
      {m.tasks.filter(t => ['Served', 'Cancelled'].includes(t.status)).map(t => <View key={t.kitchenTaskId}>
        <Text style={s.heading}>{labels[t.status]}</Text>
        {renderTask(t)}
      </View>)}
    </ScrollView>}
    {tab === 'menu' && <ScrollView refreshControl={<RefreshControl refreshing={m.refreshing} onRefresh={() => void m.refresh()} />} contentContainerStyle={s.sheetContent}>
      <Field value={query} set={setQuery} placeholder="Tìm món trong thực đơn…" />
      <View style={s.wrap}>
        {['all', 'Available', 'OutOfStock'].map(f => <Button key={f} title={f === 'all' ? 'Tất cả' : f === 'Available' ? 'Đang bán' : 'Hết món'} selected={menuFilter === f} onPress={() => setMenuFilter(f)} />)}
      </View>
      {m.items.filter(i => (menuFilter === 'all' || i.availability === menuFilter) && normalize(i.itemName).includes(normalize(query))).map(item => <View key={item.itemId} style={s.taskBody}>
        {!!item.imageUrl && <Image source={{ uri: item.imageUrl }} style={s.foodImage} />}
        <Text style={s.heading}>{item.itemName}</Text>
        <Text style={s.muted}>{item.availability === 'OutOfStock' ? 'Tạm hết món' : item.availability === 'Available' ? 'Đang bán' : item.availability}</Text>
        <View style={s.wrap}>
          <Button title="Công thức & tồn kho" onPress={() => setRecipe({ id: item.itemId, name: item.itemName })} />
          <Button title={item.availability === 'OutOfStock' ? 'Mở bán lại' : 'Báo hết món'} disabled={m.pending || !!m.errors.length} danger={item.availability !== 'OutOfStock'} onPress={() => void m.run({ type: 'availability', id: item.itemId, availability: item.availability === 'OutOfStock' ? 'Available' : 'OutOfStock' })} />
        </View>
      </View>)}
      {!m.items.length && <Text style={s.empty}>Chưa có món tại trạm này.</Text>}
    </ScrollView>}
    {selectedId && !recipe && <Sheet title="Chi tiết & thao tác món" close={() => setSelectedId('')}>
      {selected ? <><Text style={s.title}>{selected.quantity} × {selected.nameSnapshot}</Text><Text style={s.heading}>#{selected.orderNumber} · {labels[selected.status] ?? selected.status}</Text><Text style={s.muted}>{selected.kitchenStationName} · {selected.channel || 'Tại bàn'}</Text><Text style={s.note}>{selected.note || 'Không có ghi chú'}</Text><Text>Nhận: {new Date(selected.queuedAt).toLocaleString('vi-VN')}</Text>{!!selected.cookingAt && <Text>Bắt đầu: {new Date(selected.cookingAt).toLocaleString('vi-VN')}</Text>}{!!selected.readyAt && <Text>Hoàn thành: {new Date(selected.readyAt).toLocaleString('vi-VN')}</Text>}<Button title="Xem công thức món" onPress={() => setRecipe({ id: selected.itemId, name: selected.nameSnapshot })} />{(selected.options ?? []).map(o => <Button key={o.optionId} title={`Công thức ${o.quantity} × ${o.name}`} onPress={() => setRecipe({ id: o.optionId, name: o.name, option: true })} />)}
        <Text style={s.heading}>Mức ưu tiên</Text><Field value={priority} set={setPriority} placeholder="Nhập mức ưu tiên (số nguyên)" numeric /><View style={s.wrap}>
          {[0, 1, 5, 10].map(p => <Button key={p} title={String(p)} selected={priority === String(p)} onPress={() => setPriority(String(p))} />)}
          <Button title="Lưu ưu tiên" disabled={m.pending || !priority.trim() || !Number.isInteger(Number(priority)) || Number(priority) < 0} onPress={() => void m.run({ type: 'priority', id: selected.kitchenTaskId, priority: Number(priority) })} />
        </View>
        {selected.status === 'Hold' && <><Text style={s.heading}>Gọi đợt phục vụ cho đơn này</Text><Field value={course} set={setCourse} placeholder="Tên đợt phục vụ" /><View style={s.wrap}>
          {['Món chính', 'Tráng miệng', 'Đồ uống'].map(c => <Button key={c} title={c} selected={course === c} onPress={() => setCourse(c)} />)}
        </View><Button title="Kích hoạt đợt món" selected disabled={m.pending || !course.trim() || !selected.tableSessionId} onPress={() => void m.run({ type: 'fire', tableSessionId: selected.tableSessionId!, orderId: selected.orderId, course: course.trim() })} /></>}
        {selected.channel !== 'Takeaway' && <><Text style={s.heading}>Yêu cầu làm lại</Text><Field value={reason} set={setReason} placeholder="Nhập lý do làm lại món" /><Button title="Gửi yêu cầu làm lại" disabled={m.pending || !reason.trim()} onPress={async () => {
          if (await m.run({ type: 'remake', id: selected.kitchenTaskId, reason: reason.trim() }))
            setReason('');
        }} /></>}
        {['Pending', 'Cooking'].includes(selected.status) && <><Button title={selected.status === 'Pending' ? 'Bắt đầu nấu' : 'Hoàn thành món'} selected disabled={m.pending} onPress={() => void next(selected)} /><Button title="Hủy món" danger disabled={m.pending} onPress={() => setConfirmCancel(true)} />{confirmCancel && <View style={s.notice}>
          <Text>Xác nhận hủy món này?</Text>
          <Button title="Xác nhận hủy" danger disabled={m.pending} onPress={async () => {
            if (await m.run({ type: 'transition', id: selected.kitchenTaskId, status: 'Cancelled' }))
              setConfirmCancel(false);
          }} />
          <Button title="Giữ món" onPress={() => setConfirmCancel(false)} />
        </View>}</>}
      </> : <Text>Món không còn tại trạm đang chọn. Hãy đóng và tải lại bảng.</Text>}
      {m.pending && <ActivityIndicator />}
      {!!m.notice && <Text accessibilityLiveRegion="polite" style={s.note}>{m.notice}</Text>}
    </Sheet>}
    {recipe && <RecipeSheet userId={m.user?.id ?? ''} target={recipe} close={() => setRecipe(null)} />}
    {logout && <Sheet title="Tài khoản bếp" close={() => setLogout(false)}>
      <Text style={s.heading}>{auth.user?.name}</Text>
      <Text>{auth.user?.email}</Text>
      <Text>{auth.error}</Text>
      <Button title="Đăng xuất" danger disabled={auth.loading} onPress={() => void auth.logout()} />
    </Sheet>}
  </SafeAreaView>;
}
function InventoryPanel({ userId }: {
  userId: string;
}) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const inventory = useQuery({ ...kdsReadPolicy, queryKey: ['kitchen-mobile', userId, 'ingredients'], queryFn: ({ signal }) => kdsApi.ingredients(signal), refetchInterval: kdsPollInterval(30000) });
  const stockLevel = (stock: number, threshold: number, low: boolean) => stock <= 0 ? 'zero' : low || stock <= threshold ? 'low' : 'ok';
  return <ScrollView refreshControl={<RefreshControl refreshing={inventory.isRefetching} onRefresh={() => void inventory.refetch()} />} contentContainerStyle={s.sheetContent}>
    <Text style={s.heading}>Tồn kho nguyên liệu</Text>
    <Field value={query} set={setQuery} placeholder="Tìm tên hoặc mã nguyên liệu…" />
    <View style={s.wrap}>
      {[['all', 'Tất cả'], ['zero', 'Đã hết'], ['low', 'Sắp hết'], ['ok', 'Đủ tồn']].map(([id, title]) => <Button key={id} title={title} selected={filter === id} onPress={() => setFilter(id)} />)}
    </View>
    {inventory.isLoading && <ActivityIndicator />}
    {inventory.isError && <><Text style={s.warning}>{kdsError(inventory.error)}</Text><Button title="Thử lại" onPress={() => void inventory.refetch()} /></>}
    {(inventory.data ?? []).filter(i => normalize(`${i.ingredientCode} ${i.ingredientName}`).includes(normalize(query)) && (filter === 'all' || stockLevel(i.stockQuantity, i.lowStockThreshold, i.isLowStock) === filter)).map(i => <View key={i.ingredientId} style={s.taskBody}>
      <Text style={s.heading}>{i.ingredientName}</Text>
      <Text style={s.muted}>{i.ingredientCode} · {i.isActive ? 'Đang hoạt động' : 'Ngừng hoạt động'}</Text>
      <Text style={stockLevel(i.stockQuantity, i.lowStockThreshold, i.isLowStock) !== 'ok' ? s.warning : s.heading}>{i.stockQuantity} {i.baseUnit} · {i.stockQuantity <= 0 ? 'Hết hàng' : stockLevel(i.stockQuantity, i.lowStockThreshold, i.isLowStock) === 'low' ? 'Sắp hết' : 'Đủ tồn'}</Text>
      <Text style={s.muted}>Ngưỡng cảnh báo: {i.lowStockThreshold} {i.baseUnit}</Text>
    </View>)}
    {inventory.data?.length === 0 && <Text style={s.empty}>Chưa có nguyên liệu.</Text>}
  </ScrollView>;
}
function RecipeSheet({ target, userId, close }: {
  target: {
    id: string;
    name: string;
    option?: boolean;
  };
  userId: string;
  close: () => void;
}) {
  const recipe = useQuery({ ...kdsReadPolicy, queryKey: ['kitchen-mobile', userId, 'recipe', target.option, target.id], queryFn: ({ signal }) => target.option ? kdsApi.activeOptionRecipe(target.id, signal) : kdsApi.activeRecipe(target.id, signal) });
  const inventory = useQuery({ ...kdsReadPolicy, queryKey: ['kitchen-mobile', userId, 'ingredients'], queryFn: ({ signal }) => kdsApi.ingredients(signal) });
  return <Sheet title={`Công thức · ${target.name}`} close={close}>
    {recipe.isLoading && <ActivityIndicator />}
    {recipe.isError && <><Text style={s.warning}>{kdsError(recipe.error)}</Text><Button title="Thử lại công thức" onPress={() => void recipe.refetch()} /></>}
    {inventory.isError && <><Text style={s.warning}>Không tải được tồn kho: {kdsError(inventory.error)}</Text><Button title="Thử lại tồn kho" onPress={() => void inventory.refetch()} /></>}
    {recipe.data && <><Text style={s.heading}>Phiên bản {recipe.data.version}</Text><Text style={s.muted}>Áp dụng từ {new Date(recipe.data.effectiveFrom).toLocaleDateString('vi-VN')}</Text>{recipe.data.ingredients.map((ing, index) => {
      const stock = inventory.data?.find(i => i.ingredientId === ing.ingredientRef);
      const portions = stock && ing.baseQuantitySnapshot > 0 ? Math.floor(stock.stockQuantity / ing.baseQuantitySnapshot) : null;
      return <View key={`${ing.ingredientRef}:${index}`} style={s.taskBody}>
        <Text style={s.heading}>{stock?.ingredientName ?? ing.ingredientRef}</Text>
        <Text>Định lượng: {ing.baseQuantitySnapshot} {stock?.baseUnit}</Text>
        <Text style={stock && (stock.stockQuantity <= 0 || stock.isLowStock || stock.stockQuantity <= stock.lowStockThreshold) ? s.warning : s.muted}>Tồn: {stock ? `${stock.stockQuantity} ${stock.baseUnit} · ${stock.stockQuantity <= 0 ? 'Hết hàng' : stock.isLowStock || stock.stockQuantity <= stock.lowStockThreshold ? 'Sắp hết' : 'Đủ tồn'}` : 'Chưa xác định'}{portions !== null ? ` · ~${portions} phần` : ''}</Text>
      </View>;
    })}{!recipe.data.ingredients.length && <Text>Chưa có định lượng nguyên liệu.</Text>}<Text style={s.heading}>Hướng dẫn chế biến</Text><Text style={s.instructions}>{recipe.data.instructions || 'Chưa có hướng dẫn chế biến.'}</Text>{recipe.data.media?.map((media, index) => <Button key={index} title={`Mở tài liệu ${index + 1} (${media.mediaType})`} onPress={() => {
      if (/^https?:\/\//i.test(media.url))
        void Linking.openURL(media.url).catch (() => { });
    }} />)}</>}
  </Sheet>;
}
const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F1F5F2' }, header: { padding: 16, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#fff' }, eyebrow: { fontSize: 11, fontWeight: '800', letterSpacing: 2, color: '#23704D' }, title: { fontSize: 26, fontWeight: '800', color: '#173E2C' }, heading: { fontSize: 18, fontWeight: '700', color: '#243E31' }, muted: { fontSize: 13, color: '#66786C', lineHeight: 20 }, button: { minHeight: 48, paddingHorizontal: 15, paddingVertical: 12, borderRadius: 12, backgroundColor: '#E8EFEA', alignItems: 'center', justifyContent: 'center' }, buttonText: { fontWeight: '700', color: '#28543E', fontSize: 14 }, selected: { backgroundColor: '#23704D' }, dangerButton: { backgroundColor: '#FDECEF' }, stationBar: { flexGrow: 0, flexShrink: 0, maxHeight: 66 }, chips: { padding: 8, gap: 8 }, stats: { flexDirection: 'row', paddingHorizontal: 12, paddingVertical: 8, gap: 8 }, stat: { flex: 1, padding: 10, borderRadius: 12, backgroundColor: 'white', alignItems: 'center' }, statNumber: { fontSize: 26, fontWeight: '800' }, summary: { paddingHorizontal: 18, color: '#66786C', fontSize: 12 }, navigation: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, padding: 10 }, notice: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, padding: 12, backgroundColor: '#FFF2CC', margin: 8, borderRadius: 12 }, search: { paddingHorizontal: 10 }, input: { borderWidth: 1, borderColor: '#CEDAD1', borderRadius: 12, backgroundColor: 'white', paddingHorizontal: 14, paddingVertical: 12, minHeight: 50, fontSize: 16, color: '#243E31' }, board: { padding: 10, paddingBottom: 32 }, columns: { flexDirection: 'row', gap: 12, alignItems: 'stretch' }, column: { flex: 1, minWidth: 0, borderTopWidth: 4, borderRadius: 12, backgroundColor: '#E7ECE8', padding: 10, gap: 12 }, orderGroup: { gap: 8, padding: 5, borderWidth: 1, borderColor: '#CCD7CF', borderRadius: 12 }, task: { borderRadius: 12, backgroundColor: 'white', borderWidth: 1, borderColor: '#DCE5DF', overflow: 'hidden' }, late: { borderColor: '#DF7282', borderWidth: 2 }, taskBody: { backgroundColor: 'white', padding: 14, borderRadius: 12, gap: 8 }, row: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 }, order: { fontWeight: '800', fontSize: 16, color: '#314D3D' }, tag: { fontWeight: '700', fontSize: 12 }, dish: { fontSize: 20, fontWeight: '800', color: '#233E2F' }, warning: { color: '#AD263C', fontWeight: '700' }, note: { padding: 10, borderRadius: 8, backgroundColor: '#FFF6DC', color: '#75521B', lineHeight: 22 }, option: { fontSize: 15, color: '#536B5C' }, taskActions: { padding: 10, paddingTop: 0, flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, empty: { textAlign: 'center', padding: 24, color: '#66786C' }, sheetHeader: { padding: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }, sheetContent: { padding: 16, gap: 14, paddingBottom: 40 }, batchLine: { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#E3EAE5', gap: 5 }, foodImage: { height: 140, width: '100%', borderRadius: 10 }, instructions: { fontSize: 16, lineHeight: 26, color: '#344E3E' },
});
