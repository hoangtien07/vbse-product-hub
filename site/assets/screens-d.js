/* ===== SCR12–SCR14 + Thư viện URD ===== */
(function(){
const A=window.App, S=A.S, esc=A.esc;
const csv=(name,rows)=>{ const t='﻿'+rows.map(r=>r.map(c=>'"'+String(c==null?'':c).replace(/"/g,'""')+'"').join(',')).join('\n'); const u=URL.createObjectURL(new Blob([t],{type:'text/csv;charset=utf-8'})); const a=document.createElement('a'); a.href=u; a.download=name; a.click(); setTimeout(()=>URL.revokeObjectURL(u),1000); };

/* ================= SCR12 ================= */
S.s12={tab:'report',from:'',to:'',dept:'all',act:'all',user:'all',page:1,expanded:null};
const REPORT_KINDS=[['dept','Danh mục theo phòng'],['approval','Tình trạng duyệt'],['expiring','Sắp hết hiệu lực'],['stock','Nguồn hàng'],['policy','Lịch sử chính sách']];
window.EXPORT_JOBS=[];   // chỉ có ở chế độ kết nối máy chủ (api-mode.js) — các lượt xuất báo cáo lớn chạy nền
A.screens.scr12={
 specId:'SCR12',
 meta:()=>({title:'Báo cáo & nhật ký',sub:'6 báo cáo chuẩn và nhật ký thay đổi • Dữ liệu nhật ký bất biến, chỉ đọc'}),
 render(){
  const f=S.s12; const aud=A.perm('auditlog')||A.hasRole('lead');
  const tabs=[['report','Tổng quan'],...REPORT_KINDS,...(aud?[['audit','Nhật ký hệ thống']]:[])]; if(f.tab==='audit'&&!aud) f.tab='report';
  const kind=REPORT_KINDS.find(k=>k[0]===f.tab);
  return `<div class="tabs">${tabs.map(t=>`<button class="tab ${f.tab===t[0]?'active':''}" data-act="s12Tab" data-v="${t[0]}">${t[1]}</button>`).join('')}</div>${f.tab==='report'?rep():f.tab==='audit'?audit():kind?kindReport(kind[0],kind[1]):''}`;
 }
};
A.actions.s12Tab=el=>{ S.s12.tab=el.dataset.v; A.rerender(); };
/* ---- 5 báo cáo chuẩn còn lại ngoài "Tổng quan"/"Nhật ký hệ thống" (SCR12 mục 8.12.1: 6 báo cáo chuẩn) ---- */
function kindRows(kind){
  const ps=PRODUCTS.filter(p=>!p.nodist||A.perm('proprietary'));
  if(kind==='dept'){ const by={}; ps.forEach(p=>{ const g=by[p.dept]||(by[p.dept]={dept:p.dept,published:0,draft:0,paused:0}); if(p.state==='published'){ g.published++; if(p.distOverride==='paused') g.paused++; } }); A.draftsOf().forEach(d=>{ const g=by[d.dept]||(by[d.dept]={dept:d.dept,published:0,draft:0,paused:0}); g.draft++; });
    return {cols:['Phòng','Đang công bố','Nháp / đang xử lý','Tạm dừng'],rows:Object.values(by).map(g=>[DEPTS[g.dept]?DEPTS[g.dept].name:g.dept,g.published,g.draft,g.paused])}; }
  if(kind==='approval'){ const rows=DOSSIERS.filter(x=>A.inScope(x.dept)); return {cols:['Mã hồ sơ','Loại','Phòng','Bước','Gửi lúc','Quá hạn'],
    rows:rows.map(x=>[x.id,x.type,DEPTS[x.dept]?DEPTS[x.dept].name:x.dept,{checking:'Chờ kiểm tra',approving:'Chờ duyệt',returned:'Yêu cầu sửa',rejected:'Từ chối',done:'Đã duyệt'}[x.step]||x.step,A.fmtDate(x.at),['checking','approving'].includes(x.step)&&A.workDaysBetween(x.at,CFG.now)>=CFG.slaDays?'Có':'Không'])}; }
  if(kind==='expiring'){ const exp=ps.filter(p=>p.state==='published'&&p.close&&p.close>CFG.now&&(p.close-CFG.now)/864e5<=CFG.expiringDays); return {cols:['Mã','Tên','Phòng','Đóng bán'],rows:exp.map(p=>[p.id,p.name,DEPTS[p.dept]?DEPTS[p.dept].name:p.dept,A.fmtDate(p.close)])}; }
  if(kind==='stock'){ const detail=A.hasRole('stock','checker','approver','lead')||A.perm('stockDetail'); const rows=[]; ps.forEach(p=>p.lots.forEach(l=>rows.push([p.id,l.id,l.unit,l])));
    return detail?{cols:['Sản phẩm','Lô','Đơn vị','Hạn mức','Đã PP','Giữ chỗ','Khả dụng'],rows:rows.map(([pid,lid,u,l])=>[pid,lid,u,A.num(l.limit,UNITS[u].dec),A.num(l.dist,UNITS[u].dec),A.num(l.hold,UNITS[u].dec),A.num(l.limit-l.dist-l.hold,UNITS[u].dec)])}
      :{cols:['Sản phẩm','Lô','Đơn vị','Khả dụng'],rows:rows.map(([pid,lid,u,l])=>[pid,lid,u,A.num(l.limit-l.dist-l.hold,UNITS[u].dec)])}; }
  if(kind==='policy'){ return {cols:['Mã','Phiên bản','Trạng thái','Hiệu lực từ','Đến','Người duyệt'],rows:POLICIES.map(c=>[c.id,'v'+c.ver,c.state,A.fmtDate(c.from),c.to?A.fmtDate(c.to):'',c.approver||''])}; }
  return {cols:[],rows:[]};
}
function exportJobsPanel(){
  if(!A.live||!EXPORT_JOBS.length) return '';
  const stt={running:['Đang xử lý…','amber'],done:['Đã xong','green'],error:['Lỗi','red']};
  return `<div class="card" style="margin-top:14px"><div class="card-h"><h3>Các lượt xuất báo cáo lớn (chạy nền)</h3></div>
  <table class="t"><thead><tr><th>Báo cáo</th><th class="num">Số dòng</th><th>Yêu cầu lúc</th><th>Trạng thái</th><th></th></tr></thead><tbody>${EXPORT_JOBS.map(j=>`<tr><td>${esc(j.label)}</td><td class="num">${A.num(j.rows)}</td><td>${A.fmtDT(new Date(j.createdAt))}</td><td>${A.chip(stt[j.status][0],stt[j.status][1])}</td><td>${j.status==='done'?`<a href="/api/exports/${j.id}/download" class="btn sm sec">Tải xuống</a>`:''}</td></tr>`).join('')}</tbody></table></div>`;
}
function kindReport(kind,label){
  const {cols,rows}=kindRows(kind); const canExp=A.perm('export');
  return `<div class="btn-row" style="justify-content:flex-end;margin-bottom:10px"><button class="btn sec" data-act="s12KindExport" data-k="${kind}" ${canExp?'':'disabled title="Bạn chưa có quyền xuất dữ liệu"'}>${A.icon('upload',16)} Xuất Excel</button></div>
  <div class="card flush"><div class="tbl-wrap"><table class="t"><thead><tr>${cols.map(c=>`<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(c=>`<td>${esc(c)}</td>`).join('')}</tr>`).join('')||`<tr><td colspan="${cols.length}" class="empty">Không có dữ liệu phù hợp.</td></tr>`}</tbody></table></div></div>
  <div class="xs muted" style="margin-top:8px">${esc(label)} • Trong phạm vi quyền của bạn; hơn 10.000 dòng sẽ chạy nền (worker riêng) và báo qua Trung tâm thông báo khi xong.</div>
  ${exportJobsPanel()}`;
}
A.actions.s12KindExport=el=>{ if(!A.perm('export')) return A.toast('Bạn chưa có quyền xuất dữ liệu.','err'); const kind=el.dataset.k; const {cols,rows}=kindRows(kind);
  csv(`bao_cao_${kind}.csv`,[cols,...rows]); A.log('Xuất báo cáo',REPORT_KINDS.find(k=>k[0]===kind)[1],'—',rows.length+' dòng'); A.toast('Đã xuất '+rows.length+' dòng và ghi nhật ký.','ok'); };
function rep(){
  const me=A.me(); const ps=PRODUCTS.filter(p=>!p.nodist||A.perm('proprietary'));
  const byDept=Object.keys(DEPTS).map(d=>({d,n:ps.filter(p=>p.dept===d&&p.state==='published').length})).filter(x=>x.n);
  const stock={}; ps.forEach(p=>p.lots.forEach(l=>{ const k=l.unit; stock[k]=stock[k]||{lim:0,dist:0,hold:0}; stock[k].lim+=l.limit; stock[k].dist+=l.dist; stock[k].hold+=l.hold; }));
  const exp=ps.filter(p=>p.state==='published'&&p.close&&p.close>CFG.now&&(p.close-CFG.now)/864e5<=CFG.expiringDays);
  const staleLots=[]; ps.forEach(p=>p.lots.forEach(l=>{ if(A.hoursSince(l.updated)>CFG.staleHours) staleLots.push({p,l}); }));
  const overdue=DOSSIERS.filter(x=>['checking','approving'].includes(x.step)); const paused=ps.filter(p=>p.distOverride==='paused');
  const canExp=A.perm('export');
  const max=Math.max(1,...byDept.map(x=>x.n));
  return `<div class="btn-row" style="justify-content:flex-end;margin-bottom:10px"><button class="btn sec" data-act="s12Export" ${canExp?'':'disabled title="Bạn chưa có quyền xuất dữ liệu"'}>${A.icon('upload',16)} Xuất CSV</button></div>
  <div class="grid g4" style="margin-bottom:14px">${[['Sản phẩm đang công bố',ps.filter(p=>p.state==='published').length],['Hồ sơ đang xử lý',overdue.length],['Sản phẩm tạm dừng',paused.length],['Lô quá hạn cập nhật',staleLots.length]].map(k=>`<div class="card"><div style="font-size:26px;font-weight:800;color:var(--navy-d)">${k[1]}</div><div class="muted">${k[0]}</div></div>`).join('')}</div>
  <div class="grid g2"><div class="card"><div class="card-h"><h3>Sản phẩm đang công bố theo phòng</h3></div>${byDept.map(x=>`<div class="inl" style="margin:6px 0"><span style="width:210px" class="small">${esc(DEPTS[x.d].name)}</span><div style="flex:1;background:#eef2f7;border-radius:4px;height:14px"><div style="width:${x.n/max*100}%;background:var(--navy);height:14px;border-radius:4px"></div></div><b style="width:24px;text-align:right">${x.n}</b></div>`).join('')}</div>
  <div class="card"><div class="card-h"><h3>Nguồn hàng theo đơn vị tính</h3></div><table class="t"><thead><tr><th>Đơn vị</th><th class="num">Hạn mức</th><th class="num">Đã PP</th><th class="num">Giữ chỗ</th><th class="num">Khả dụng</th></tr></thead><tbody>${Object.entries(stock).map(([u,s])=>`<tr><td>${u}</td><td class="num">${A.num(s.lim,UNITS[u].dec)}</td><td class="num">${A.num(s.dist,UNITS[u].dec)}</td><td class="num">${A.num(s.hold,UNITS[u].dec)}</td><td class="num"><b>${A.num(s.lim-s.dist-s.hold,UNITS[u].dec)}</b></td></tr>`).join('')}</tbody></table><div class="xs muted" style="margin-top:6px">Không cộng chung các đơn vị khác nhau.</div></div></div>
  <div class="grid g2" style="margin-top:14px"><div class="card"><div class="card-h"><h3>Sắp hết hiệu lực (≤ ${CFG.expiringDays} ngày)</h3></div>${exp.map(p=>`<div class="small" style="margin:6px 0"><a href="#" data-act="openProd" data-id="${p.id}">${esc(p.name)}</a> — đóng bán ${A.fmtDate(p.close)}</div>`).join('')||'<div class="muted small">Không có.</div>'}</div>
  <div class="card"><div class="card-h"><h3>Cần chú ý</h3></div>${staleLots.map(x=>`<div class="small" style="margin:6px 0">${A.chip('Quá hạn cập nhật','red')} ${esc(x.p.name)} / ${x.l.id} — ${A.fmtShort(x.l.updated)}</div>`).join('')}${paused.map(p=>`<div class="small" style="margin:6px 0">${A.chip('Tạm dừng','red')} ${esc(p.name)}</div>`).join('')}${overdue.filter(x=>A.dueOverdue&&0).length?'':''}${(!staleLots.length&&!paused.length)?'<div class="muted small">Không có.</div>':''}</div></div>
  <div class="xs muted" style="margin-top:10px">Báo cáo chỉ tổng hợp trong phạm vi ${esc(me.scope.map(s=>DEPTS[s]?DEPTS[s].name:s).join(', ')||'hệ thống')}; không hiển thị hoa hồng nếu bạn không có quyền. Mỗi lần xuất dữ liệu được ghi vào nhật ký.</div>`;
}
A.actions.s12Export=()=>{ if(!A.perm('export')) return A.toast('Bạn chưa có quyền xuất dữ liệu.','err'); const rows=[['Mã','Tên','Phòng','Trạng thái','Mở bán','Đóng bán']]; PRODUCTS.filter(p=>!p.nodist||A.perm('proprietary')).forEach(p=>rows.push([p.id,p.name,p.dept,A.pStates(p).appr.t,A.fmtDate(p.open),p.close?A.fmtDate(p.close):''])); csv('bao_cao_san_pham.csv',rows); A.log('Xuất báo cáo','Sản phẩm','—',(rows.length-1)+' dòng','Bộ lọc: mặc định'); A.toast('Đã xuất '+(rows.length-1)+' dòng và ghi nhật ký.','ok'); };
function audit(){
  const f=S.s12; let rows=AUDIT.slice();
  const acts=[...new Set(AUDIT.map(x=>x.a))];
  if(f.act!=='all') rows=rows.filter(x=>x.a===f.act); if(f.user!=='all') rows=rows.filter(x=>x.u===f.user);
  if(f.from){ const d=A.fromInput(f.from); rows=rows.filter(x=>x.t>=d); } if(f.to){ const d=A.dayEnd(A.fromInput(f.to)); rows=rows.filter(x=>x.t<=d); }
  if(f.from&&f.to&&A.fromInput(f.to)<A.fromInput(f.from)) return `<div class="msg block">Khoảng thời gian không hợp lệ: ngày kết thúc trước ngày bắt đầu.</div>`;
  const pg=f.page; const shown=rows.slice(0,pg*20);
  return `<div class="card"><div class="inl" style="flex-wrap:wrap;gap:10px"><div class="fld" style="margin:0"><label class="f">Từ ngày</label><input type="date" data-change="s12F" data-k="from" value="${f.from}"></div><div class="fld" style="margin:0"><label class="f">Đến ngày</label><input type="date" data-change="s12F" data-k="to" value="${f.to}"></div><div class="fld" style="margin:0"><label class="f">Hành động</label><select data-change="s12F" data-k="act"><option value="all">Tất cả</option>${acts.map(a=>`<option ${f.act===a?'selected':''}>${esc(a)}</option>`).join('')}</select></div><div class="fld" style="margin:0"><label class="f">Người thực hiện</label><select data-change="s12F" data-k="user"><option value="all">Tất cả</option>${USERS.map(u=>`<option value="${u.id}" ${f.user===u.id?'selected':''}>${esc(u.name)}</option>`).join('')}</select></div><span class="grow"></span><button class="btn sec" data-act="s12AuditExport" ${A.perm('export')?'':'disabled title="Bạn chưa có quyền xuất dữ liệu"'}>Xuất CSV</button></div></div>
  <div class="card flush" style="margin-top:12px"><div class="tbl-wrap"><table class="t"><thead><tr><th>Thời điểm</th><th>Người thực hiện</th><th>Hành động</th><th>Đối tượng</th><th>Trước</th><th>Sau</th><th>Căn cứ</th></tr></thead><tbody>${shown.map(x=>`<tr><td class="nowrap">${A.fmtDT(x.t)}</td><td>${esc(A.uname(x.u))}</td><td>${esc(x.a)}</td><td class="mono">${esc(x.obj)}</td><td>${esc(x.before)}</td><td>${esc(x.after)}</td><td class="small">${esc(x.basis)}</td></tr>`).join('')||`<tr><td colspan="7" class="empty">Không có bản ghi phù hợp.</td></tr>`}</tbody></table></div></div>${rows.length>shown.length?`<div style="text-align:center;margin-top:10px"><button class="btn sec" data-act="s12More">Tải thêm</button></div>`:''}<div class="xs muted" style="margin-top:8px">Nhật ký bất biến: không có thao tác sửa hoặc xóa. Sai sót được sửa bằng bản ghi mới.</div>`;
}
A.actions.s12F=el=>{ S.s12[el.dataset.k]=el.value; S.s12.page=1; A.rerender(); };
A.actions.s12More=()=>{ S.s12.page++; A.rerender(); };
A.actions.s12AuditExport=()=>{ if(!A.perm('export')) return; csv('nhat_ky.csv',[['Thời điểm','Người','Hành động','Đối tượng','Trước','Sau','Căn cứ'],...AUDIT.map(x=>[A.fmtDT(x.t),A.uname(x.u),x.a,x.obj,x.before,x.after,x.basis])]); A.log('Xuất nhật ký','Nhật ký hệ thống','—',AUDIT.length+' dòng','Bộ lọc hiện tại'); A.toast('Đã xuất nhật ký và ghi nhận lần xuất.','ok'); };

/* ================= SCR13 ================= */
S.s13={q:'',sel:null,tab:'roles',err:null};
const PERM_LIST=[['commission','Xem hoa hồng'],['stockDetail','Xem nguồn hàng chi tiết'],['restricted','Xem tài liệu hạn chế'],['export','Xuất dữ liệu'],['proprietary','Danh mục tự doanh'],['reserve','Tạo phiếu giữ chỗ'],['transfer','Chuyển giữ chỗ → phân phối'],['import','Nhập Excel'],['policyAuthor','Soạn chính sách'],['pause','Tạm dừng khẩn cấp'],['report','Xem báo cáo'],['auditlog','Xem nhật ký']];
A.screens.scr13={
 specId:'SCR13',
 meta:()=>({title:'Người dùng & phân quyền',sub:'Vai trò theo phạm vi, quyền nhạy cảm tách riêng, có hiệu lực và căn cứ • Không xem được hoặc tự đổi quyền của chính mình'}),
 render(){
  const f=S.s13; const it=A.hasRole('it');
  const tabs=[['roles','Người dùng & vai trò'],['catalog','Danh mục cấu hình']]; if(f.tab==='catalog'&&!it) f.tab='roles';
  return `<div class="tabs">${tabs.map(t=>`<button class="tab ${f.tab===t[0]?'active':''}" data-act="s13Tab" data-v="${t[0]}">${t[1]}</button>`).join('')}</div>${f.tab==='catalog'?catalogTab():rolesTab()}`;
 }
};
A.actions.s13Tab=el=>{ S.s13.tab=el.dataset.v; A.rerender(); };
// Hiển thị danh sách người dùng có thể tra cứu và phần chi tiết của tài khoản đang chọn.
function rolesTab(){
  const f=S.s13; const q=A.norm(f.q);
  const rows=USERS.filter(u=>!q||A.norm(u.name+' '+u.hr+' '+u.email).includes(q));
  const u=USERS.find(x=>x.id===f.sel);
  const readonly=!A.hasRole('it');
  const create=A.mode==='managed'&&!readonly?'<div class="btn-row" style="margin-bottom:12px"><button class="btn" data-act="createAccount">Tạo người dùng</button></div>':'';
  return `${create}${readonly?`<div class="msg info">${A.icon('info',16)}<div>Bạn chỉ có quyền xem; chỉ Quản trị hệ thống IT được thay đổi quyền (theo phiếu yêu cầu).</div></div>`:''}
  <div class="grid g-main2"><div class="stack"><input type="search" placeholder="Tìm theo tên, mã nhân sự, email…" value="${esc(f.q)}" data-change="s13Q" style="max-width:360px"><div class="card flush"><div class="tbl-wrap"><table class="t"><thead><tr><th>Mã NS</th><th>Họ tên</th><th>Phòng</th><th>Vai trò</th><th>Trạng thái</th></tr></thead><tbody>${rows.map(x=>`<tr class="click" data-act="s13Sel" data-id="${x.id}" style="${f.sel===x.id?'background:#eef4ff':''}"><td class="mono">${x.hr}</td><td><b>${esc(x.name)}</b></td><td>${esc(DEPTS[x.dept]?DEPTS[x.dept].name:x.dept==='KS'?'Kiểm soát':'IT')}</td><td>${x.roles.map(r=>esc(ROLES[r].name)).join(', ')||'—'}</td><td>${x.status==='active'?A.chip('Hoạt động','green'):A.chip('Đã khóa','gray')}</td></tr>`).join('')}</tbody></table></div></div></div>
  <div>${u?detail(u,readonly):'<div class="card empty">Chọn người dùng để xem vai trò và quyền.</div>'}</div></div>`;
}
// Danh mục cấu hình (FR09): nhóm hiển thị, loại sản phẩm, đơn vị tính — ngừng sử dụng chỉ ẩn khỏi lựa chọn mới, dữ liệu lịch sử giữ nguyên (SCR13-BR05/AC04)
function catalogSection(title, kind, items){
  const it=A.hasRole('it');
  return `<div class="card" style="margin-bottom:14px"><div class="card-h"><h3>${esc(title)}</h3></div>
  <table class="t"><thead><tr><th>Mã</th><th>Tên</th><th>Trạng thái</th><th></th></tr></thead><tbody>${items.map(g=>`<tr><td class="mono">${esc(g.code)}</td><td>${esc(g.name)}</td><td>${g.active?A.chip('Đang dùng','green'):A.chip('Ngừng dùng','gray')}</td><td>${it?`<button class="btn ghost sm" data-act="s13GroupToggle" data-kind="${kind}" data-code="${g.code}" data-on="${g.active?0:1}">${g.active?'Ngừng sử dụng':'Kích hoạt lại'}</button>`:''}</td></tr>`).join('')}</tbody></table></div>`;
}
function catalogTab(){
  const groups=Object.values(DEPTS).map(x=>({code:x.id,name:x.name,active:GROUP_ACTIVE[x.id]!==false}));
  const types=Object.keys(TYPES).map(k=>({code:k,name:TYPES[k],active:TYPE_ACTIVE[k]!==false}));
  const units=Object.keys(UNITS).map(k=>({code:k,name:k,active:UNIT_ACTIVE[k]!==false}));
  const depts=Object.values(DEPTS).map(x=>({code:x.id,name:x.name,active:DEPT_ACTIVE[x.id]!==false}));
  const channels=['Môi giới','Doanh nghiệp','Nội bộ'].map(k=>({code:k,name:k,active:CHANNEL_ACTIVE[k]!==false}));
  return `<div class="xs muted" style="margin-bottom:10px">Mục danh mục có dữ liệu lịch sử chỉ được ngừng sử dụng, không xóa cứng. Ngừng một mục: dữ liệu đã dùng mục đó vẫn xem được bình thường; mục không còn hiện ra để chọn mới ở Thêm/sửa sản phẩm (áp dụng cho Nhóm hiển thị, Loại sản phẩm, Đơn vị tính — các mục này đã có ô chọn trên SCR07).</div>
  ${catalogSection('Nhóm hiển thị','group',groups)}
  ${catalogSection('Loại sản phẩm','type',types)}
  ${catalogSection('Đơn vị tính','unit',units)}
  ${catalogSection('Phòng','dept',depts)}
  ${catalogSection('Kênh','channel',channels)}
  <div class="xs muted">Phòng, Kênh: lưu trạng thái ngừng/đang dùng để theo dõi (BR05), nhưng hiện SCR07 chưa có ô chọn Kênh và "Phòng sở hữu" luôn tự gán theo người lập nên chưa có nơi để ẩn lựa chọn — sẽ phát huy tác dụng khi các màn hình đó có ô chọn. "Kỳ hạn" chưa đưa vào đây (văn bản tự do theo từng sản phẩm); "Đầu mối" là người dùng thật, quản lý ở tab Người dùng & vai trò.</div>`;
}
A.actions.s13Q=el=>{ S.s13.q=el.value; A.rerender(); };
A.actions.s13Sel=el=>{ S.s13.sel=el.dataset.id; S.s13.err=null; A.rerender(); };
A.actions.s13GroupToggle=el=>{ if(!A.hasRole('it')) return; const kind=el.dataset.kind||'group', code=el.dataset.code, on=el.dataset.on==='1';
  const maps={group:GROUP_ACTIVE,type:TYPE_ACTIVE,unit:UNIT_ACTIVE,dept:DEPT_ACTIVE,channel:CHANNEL_ACTIVE}; const map=maps[kind]||GROUP_ACTIVE;
  const label=kind==='type'?(TYPES[code]||code):(kind==='unit'||kind==='channel')?code:(DEPTS[code]?DEPTS[code].name:code);
  map[code]=on; A.log(on?'Kích hoạt mục danh mục':'Ngừng sử dụng mục danh mục',`${kind}:${label}`,on?'Ngừng dùng':'Đang dùng',on?'Đang dùng':'Ngừng dùng'); A.toast(on?'Đã kích hoạt lại.':'Đã ngừng sử dụng; dữ liệu đã dùng mục này không bị ảnh hưởng.','ok'); A.rerender(); };
// Dựng vai trò, quyền riêng và thao tác quản trị theo tài khoản được chọn. Tài khoản của người đang đăng
// nhập có chế độ chỉ xem cho phần quyền.
function detail(u,ro){
  const me=A.me(); const self=u.id===me.id; const rs=USER_ROLES[u.id]||[]; const e=S.s13.err;
  const actions=A.mode==='managed'&&!self&&!ro?`<div class="btn-row" style="margin-top:12px"><button class="btn sec sm" data-act="resetPassword" data-id="${esc(u.id)}">Đặt lại mật khẩu</button><button class="btn sec sm" data-act="accountStatus" data-id="${esc(u.id)}" data-status="${u.status==='active'?'locked':'active'}">${u.status==='active'?'Khóa tài khoản':'Mở khóa tài khoản'}</button></div>`:'';
  return `<div class="card"><div class="card-h"><h3>${esc(u.name)}</h3><span class="grow"></span>${u.status==='active'?A.chip('Hoạt động','green'):A.chip('Đã khóa','gray')}</div>
  <div class="small muted">${esc(u.email)} • ${esc(u.hr)}</div>${actions}${self&&!ro?`<div class="msg block" style="margin-top:10px">Bạn không thể thay đổi quyền của chính mình (SCR13-BR02).</div>`:''}
  <h4 style="margin:14px 0 6px;font-size:13px">Vai trò</h4><table class="t"><thead><tr><th>Vai trò</th><th>Phạm vi</th><th>Từ</th><th>Đến</th><th>Căn cứ</th><th></th></tr></thead><tbody>${rs.map((r,i)=>`<tr><td>${esc(ROLES[r.role].name)}${r.revoked?' '+A.chip('Đã thu hồi','gray'):''}</td><td>${esc(r.scope)}</td><td>${r.from}</td><td>${r.to||'—'}</td><td class="small">${esc(r.basis)}</td><td>${!ro&&!self&&!r.revoked?`<button class="btn ghost sm" data-act="s13Revoke" data-u="${u.id}" data-i="${i}">Thu hồi</button>`:''}</td></tr>`).join('')||'<tr><td colspan="6" class="muted">Chưa có vai trò.</td></tr>'}</tbody></table>
  <h4 style="margin:14px 0 6px;font-size:13px">Quyền nhạy cảm</h4><div class="grid g2">${PERM_LIST.map(([k,l])=>`<label class="inl small"><input type="checkbox" ${u.perms[k]?'checked':''} ${ro||self?'disabled':''} data-change="s13Perm" data-u="${u.id}" data-k="${k}"> ${l}</label>`).join('')}</div>
  ${!ro&&!self?`<h4 style="margin:14px 0 6px;font-size:13px">Cấp vai trò mới</h4>${e?`<div class="msg block">${esc(e)}</div>`:''}<div class="row2"><div class="fld"><label class="f">Vai trò</label><select id="g-role">${Object.keys(ROLES).map(k=>`<option value="${k}">${ROLES[k].name}</option>`).join('')}</select></div><div class="fld"><label class="f">Hết hạn (nếu ủy quyền)</label><input type="date" id="g-to"></div></div><div class="fld"><label class="f">Căn cứ / số phiếu yêu cầu <span class="req">*</span></label><input type="text" id="g-basis" placeholder="YC-2026-0xxx"></div><div class="btn-row"><button class="btn" data-act="s13Grant" data-u="${u.id}">Cấp vai trò</button></div>`:''}</div>`;
}
const sodConflict=(u,role)=>{ const bad={entry:['approver','checker'],checker:['entry'],approver:['entry']}; return (bad[role]||[]).some(x=>u.roles.includes(x)); };
A.actions.s13Grant=el=>{ const u=USERS.find(x=>x.id===el.dataset.u); const role=document.getElementById('g-role').value, to=document.getElementById('g-to').value, basis=document.getElementById('g-basis').value.trim();
  if(u.id===S.userId) return A.toast('Bạn không thể thay đổi quyền của chính mình.','err');
  if(!basis){ S.s13.err='Vui lòng nhập căn cứ hoặc số phiếu yêu cầu.'; return A.rerender(); }
  if(u.roles.includes(role)){ S.s13.err='Người dùng đã có vai trò này.'; return A.rerender(); }
  if(sodConflict(u,role)){ S.s13.err='Không cấp được: vi phạm nguyên tắc tách bạch người lập – kiểm tra – duyệt.'; return A.rerender(); }
  S.s13.err=null; u.roles.push(role); const dt=new Date(CFG.now); (USER_ROLES[u.id]=USER_ROLES[u.id]||[]).push({role,scope:u.scope.join(', ')||'Hệ thống',from:A.fmtDate(dt),to:to?A.fmtDate(A.fromInput(to)):'',basis}); A.log('Cấp vai trò',u.name,'—',ROLES[role].name,basis); A.notify({type:'system',title:'Bạn được cấp vai trò mới',body:ROLES[role].name,route:['scr13',null],to:[u.id]}); A.toast('Đã cấp vai trò và ghi nhật ký.','ok'); A.rerender(); };
A.actions.s13Revoke=el=>{ const u=USERS.find(x=>x.id===el.dataset.u); const r=USER_ROLES[u.id][+el.dataset.i]; A.confirm('Thu hồi vai trò',`Thu hồi ${ROLES[r.role].name} của ${esc(u.name)}?`,'Thu hồi',()=>{ r.revoked=true; const i=u.roles.indexOf(r.role); if(i>=0) u.roles.splice(i,1); A.log('Thu hồi vai trò',u.name,ROLES[r.role].name,'Đã thu hồi','Thao tác thủ công'); A.toast('Đã thu hồi vai trò.','ok'); A.rerender(); },'red'); };
A.actions.s13Perm=el=>{ const u=USERS.find(x=>x.id===el.dataset.u); if(u.id===S.userId){ el.checked=!el.checked; return; } const k=el.dataset.k; u.perms[k]=el.checked; A.log('Đổi quyền nhạy cảm',u.name,el.checked?'Không':'Có',el.checked?'Có':'Không',PERM_LIST.find(x=>x[0]===k)[1]); A.toast('Đã cập nhật quyền; nhật ký đã ghi.','ok'); };

/* ================= SCR14 ================= */
S.s14={type:'all',unreadOnly:false,prefs:{}};
A.screens.scr14={
 specId:'SCR14',
 meta:()=>({title:'Trung tâm thông báo',sub:'Thông báo theo vai trò • Loại bắt buộc không thể tắt'}),
 render(){
  const f=S.s14; let list=A.myNotifs();
  if(f.type!=='all') list=list.filter(n=>n.type===f.type); if(f.unreadOnly) list=list.filter(n=>!n.read);
  list=list.filter(n=>!(S.s14.prefs[n.type]===false&&!NOTIF_TYPES.find(t=>t.id===n.type).lock));
  const tn=id=>(NOTIF_TYPES.find(t=>t.id===id)||{label:id}).label;
  return `<div class="grid g-main2"><div class="stack"><div class="inl"><select data-change="s14Type" style="width:220px"><option value="all">Tất cả loại</option>${NOTIF_TYPES.map(t=>`<option value="${t.id}" ${f.type===t.id?'selected':''}>${t.label}</option>`).join('')}</select><label class="inl small"><input type="checkbox" data-change="s14Unread" ${f.unreadOnly?'checked':''}> Chỉ chưa đọc</label><span class="grow"></span><button class="btn sec sm" data-act="readAll">Đánh dấu tất cả đã đọc</button></div>
  <div class="card flush">${list.map(n=>`<div class="inl click" data-act="openNotif" data-id="${n.id}" style="padding:12px 16px;border-bottom:1px solid var(--line);align-items:flex-start;cursor:pointer;${n.read?'':'background:#f4f8ff'}"><div style="flex:1"><div>${n.urgent?A.chip('KHẨN','red')+' ':''}${!n.read?'<b>':''}${esc(n.title)}${!n.read?'</b>':''}</div><div class="small muted">${esc(n.body)}</div><div class="xs muted">${A.chip(tn(n.type),'gray')} ${A.fmtDT(n.at)}</div></div></div>`).join('')||'<div class="empty">Không có thông báo.</div>'}</div></div>
  <div class="card"><div class="card-h"><h3>Tùy chọn nhận thông báo</h3></div>${NOTIF_TYPES.map(t=>`<label class="inl small" style="margin:8px 0"><input type="checkbox" data-change="s14Pref" data-k="${t.id}" ${t.lock||S.s14.prefs[t.id]!==false?'checked':''} ${t.lock?'disabled':''}> ${t.label}${t.lock?' <span class="xs muted">(bắt buộc)</span>':''}</label>`).join('')}<div class="xs muted">Mỗi sự kiện chỉ gửi một thông báo cho mỗi người nhận (SCR14-BR02).</div></div></div>`;
 }
};
A.actions.s14Type=el=>{ S.s14.type=el.value; A.rerender(); };
A.actions.s14Unread=el=>{ S.s14.unreadOnly=el.checked; A.rerender(); };
A.actions.s14Pref=el=>{ S.s14.prefs[el.dataset.k]=el.checked; A.rerender(); };

/* ================= Thư viện URD ================= */
S.lib={tab:'screens'};
A.screens.lib={
 specId:'',
 meta:()=>({title:'Thư viện URD',sub:'Tài liệu tham chiếu • Product Hub V3.0'}),
 render(){
  const T=SPEC.tables, P=SPEC.paras; const tb=k=>{ const r=T[k]; if(!r) return ''; return `<div class="tbl-wrap"><table class="t"><thead><tr>${r[0].map(c=>`<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${r.slice(1).map(x=>`<tr>${x.map(c=>`<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`; };
  const pr=k=>(P[k]||[]).map(t=>`<p>${esc(t)}</p>`).join('');
  const f=S.lib; const tabs=[['screens','Danh sách màn hình'],['roles','Vai trò & quyền'],['rules','Quy tắc & luồng'],['req','Yêu cầu'],['uat','Kiểm thử UAT'],['dec','Quyết định cần chốt'],['dict','Từ điển & thuật ngữ']];
  const keys=k=>Object.keys(T).filter(x=>x.startsWith(k));
  const sec=(ks)=>ks.map(k=>`<h4 style="margin:14px 0 6px">${esc(k)}</h4>${P[k]?pr(k):''}${T[k]?tb(k):''}`).join('');
  let body='';
  if(f.tab==='screens') body=`<div class="grid g3">${SPEC.screens.map(s=>`<div class="card click" data-act="openSpec" data-id="${s.id}" style="cursor:pointer"><div class="mono xs muted">${s.id} • mục ${s.no}</div><b>${esc(s.title)}</b><div class="xs muted" style="margin-top:6px">Mở đặc tả 7 mục ▸</div></div>`).join('')}</div>`;
  if(f.tab==='roles') body=sec(keys('4'));
  if(f.tab==='rules') body=sec(['5.1 Luồng phê duyệt chuẩn','5.2 Vòng đời trạng thái nội dung','5.3 Ba chiều trạng thái','7.2 Quy tắc nghiệp vụ dùng chung','7.3 Khác biệt theo loại sản phẩm'].filter(k=>T[k]||P[k]));
  if(f.tab==='req') body=sec(['7.1 Danh mục yêu cầu chức năng','10.2 Yêu cầu phi chức năng','10.1 Ranh giới tích hợp'].filter(k=>T[k]));
  if(f.tab==='uat') body=sec(keys('11'));
  if(f.tab==='dec') body=sec(keys('13').concat(keys('12.1')));
  if(f.tab==='dict') body=sec(keys('9').concat(keys('14.5')));
  return `<div class="tabs">${tabs.map(t=>`<button class="tab ${f.tab===t[0]?'active':''}" data-act="libTab" data-v="${t[0]}">${t[1]}</button>`).join('')}</div><div class="card">${body||'<div class="muted">Không có nội dung.</div>'}</div>`;
 }
};
A.actions.libTab=el=>{ S.lib.tab=el.dataset.v; A.rerender(); };
})();
