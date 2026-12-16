/* ===== SCR09–SCR11: Sổ nguồn hàng & giữ chỗ, Chính sách hoa hồng, Nhập Excel ===== */
(function(){
const A=window.App, S=A.S, esc=A.esc;
const dd=(y,m,d,h=0,mi=0)=>new Date(y,m-1,d,h,mi);
const fd=(o)=>o;

/* ================= SCR09 ================= */
S.r9={pid:null,lot:null,qty:'',expires:null,lead:null,ref:'',key:null,err:null,warnAck:false};
S.m9={type:'Phân phối',qty:'',basis:'',err:null};
const lotsOf = () => PRODUCTS.filter(p=>p.lots.length&&(A.me().scope.includes(p.dept)||A.hasRole('lead'))&&!p.nodist);
const newKey = () => 'GC-'+Math.random().toString(16).slice(2,8);
const canViewLots = () => A.hasRole('stock','checker','approver','lead')||A.perm('stockDetail');
const resId = () => 'RS-'+String(100+RESERVATIONS.length+1).padStart(4,'0');
const fmtQty = (q,u) => A.num(q,UNITS[u].dec);
A.screens.scr09 = {
 specId:'SCR09',
 meta:()=>({title:'Sổ nguồn hàng & giữ chỗ',sub:'Theo dõi từng lô, phát sinh tăng giảm và phiếu giữ chỗ nội bộ • Không phải xác nhận giao dịch'}),
 render(){
  const r=S.r9; if(!r.key) r.key=newKey();
  const all=lotsOf(); const rows=[]; all.forEach(p=>p.lots.forEach(l=>rows.push({p,l})));
  const sel=rows.find(x=>x.p.id===r.pid&&x.l.id===(r.lot||x.l.id))||rows[0];
  if(sel){ r.pid=sel.p.id; r.lot=sel.l.id; }
  const stale=rows.filter(x=>A.hoursSince(x.l.updated)>CFG.staleHours);
  const tot={}; rows.forEach(x=>{ tot[x.l.unit]=(tot[x.l.unit]||0)+A.lotAvail(x.l); });
  const holding=RESERVATIONS.filter(x=>x.status==='holding'&&(canViewLots()||x.by===S.userId||x.lead===S.userId));
  const soon=holding.filter(x=>x.expires-CFG.now<=864e5&&x.expires>CFG.now);
  const na=PRODUCTS.filter(p=>(p.noLimit)&&!p.nodist&&A.me().scope.includes(p.dept)).length;
  const canReserve=CFG.reserveEnabled&&(A.hasRole('stock')||A.perm('reserve'));
  const isStock=A.hasRole('stock');
  const view=canViewLots();
  const mv=MOVEMENTS.filter(m=>!sel||(m.pid===sel.p.id&&m.lot===sel.l.id)).slice(0,6);
  const tl=Object.keys(tot);
  return `
  ${stale.length?`<div class="msg warn">${A.icon('info',16)}<div>${stale.map(x=>`<b>Lô ${esc(x.l.id)} – ${esc(x.p.name)}</b>: dữ liệu cập nhật cách đây ${Math.floor(A.hoursSince(x.l.updated)/24)} ngày, vượt ngưỡng ${CFG.staleHours/24} ngày do phòng xác nhận. ${CFG.blockStale?'Giữ chỗ mới đang bị chặn theo cấu hình (FR12).':''}`).join('<br>')}</div></div>`:''}
  <div class="grid g4" style="margin-bottom:14px">
   ${tl.slice(0,2).map(u=>`<div class="card"><div class="kpi" style="cursor:default"><div><div class="num">${fmtQty(tot[u],u)} <small>${u}</small></div><div class="lbl">Khả dụng – ${u==='cuốn'?'sách':'sản phẩm vốn'}</div><div class="xs muted">Không cộng chung với đơn vị khác</div></div></div></div>`).join('')}
   <div class="card"><div class="num" style="font-size:26px;font-weight:800;color:var(--navy-d)">${holding.length}</div><div class="lbl muted">Phiếu giữ chỗ đang hiệu lực</div><div class="xs muted">${soon.length} phiếu hết hạn trong 24 giờ</div></div>
   <div class="card"><div class="num" style="font-size:22px;font-weight:800;color:var(--navy-d)">Không áp dụng</div><div class="lbl muted">Dịch vụ môi giới / tư vấn (${na})</div><div class="xs muted">Không hiển thị là 0</div></div>
  </div>
  <div class="grid g-main2"><div class="stack">
   ${view?`<div class="card flush"><div class="card-h" style="padding:14px 18px 0"><h3>Lô nguồn hàng</h3><span class="grow"></span><span class="small muted">Chọn một dòng để thao tác</span></div><div class="tbl-wrap"><table class="t"><thead><tr><th>Sản phẩm / Lô</th><th>Đơn vị</th><th class="num">Hạn mức</th><th class="num">Đã PP thuần</th><th class="num">Giữ chỗ</th><th class="num">Khả dụng</th><th>Cập nhật</th></tr></thead><tbody>
   ${rows.map(x=>{ const st=A.hoursSince(x.l.updated)>CFG.staleHours; const on=sel&&x.p.id===sel.p.id&&x.l.id===sel.l.id; const dec=UNITS[x.l.unit].dec; return `<tr class="click" data-act="r9Sel" data-p="${x.p.id}" data-l="${x.l.id}" style="${on?'background:#eef4ff':''}"><td><b>${esc(x.p.id)}</b> / ${esc(x.l.id)}<div class="xs muted">${esc(x.p.name)}</div></td><td>${esc(x.l.unit)}</td><td class="num">${fmtQty(x.l.limit,x.l.unit)}</td><td class="num">${fmtQty(x.l.dist,x.l.unit)}</td><td class="num">${fmtQty(x.l.hold,x.l.unit)}</td><td class="num"><b>${fmtQty(A.lotAvail(x.l),x.l.unit)}</b></td><td><span class="chip ${st?'red':'green'}">${A.fmtShort(x.l.updated)}</span></td></tr>`; }).join('')}
   ${na?`<tr><td>Dịch vụ / tư vấn</td><td>—</td><td colspan="4" class="muted"><i>Không áp dụng hạn mức</i></td><td>—</td></tr>`:''}</tbody></table></div><div class="xs muted" style="padding:8px 18px">BR01: Khả dụng = Hạn mức đã duyệt + Điều chỉnh tăng − Điều chỉnh giảm − Đã phân phối thuần − Giữ chỗ đang hiệu lực. Chuyển giữ chỗ sang phân phối không trừ lần hai.</div></div>`:''}
   <div class="card flush"><div class="card-h" style="padding:14px 18px 0"><h3>Danh sách phiếu giữ chỗ</h3></div><div class="tbl-wrap"><table class="t"><thead><tr><th>Mã</th><th>Lô</th><th class="num">Lượng</th><th>Đầu mối</th><th>Hết hạn</th><th>Trạng thái</th><th></th></tr></thead><tbody>
   ${RESERVATIONS.filter(x=>canViewLots()||x.by===S.userId||x.lead===S.userId).map(x=>{ const soon=x.status==='holding'&&x.expires-CFG.now<=864e5; const stt={holding:['Đang giữ','blue'],transferred:['Đã chuyển phân phối','green'],cancelled:['Đã hủy','gray'],expired:['Hết hạn','gray']}[x.status]; const mine=x.by===S.userId||isStock;
     return `<tr><td class="mono">${x.id}</td><td>${esc(x.pid)} / ${esc(x.lot)}</td><td class="num">${fmtQty(x.qty,x.unit)} ${x.unit}</td><td>${esc(A.uname(x.lead))}</td><td>${A.fmtDT(x.expires)} ${soon?'<span class="chip amber">&lt; 24 giờ</span>':''}</td><td>${A.chip(stt[0],stt[1])}</td><td class="nowrap">${x.status==='holding'&&A.hasRole('stock')&&A.perm('transfer')?`<button class="btn sm sec" data-act="r9Transfer" data-id="${x.id}">Chuyển phân phối</button> `:''}${x.status==='holding'&&mine?`<button class="btn sm ghost" data-act="r9Cancel" data-id="${x.id}">Hủy phiếu</button>`:''}</td></tr>`; }).join('')||`<tr><td colspan="7" class="empty">Chưa có phiếu giữ chỗ.</td></tr>`}</tbody></table></div></div>
  </div>
  <div class="stack">
   ${canReserve&&CFG.reserveEnabled?reserveForm(rows,sel):`<div class="card empty">Giữ chỗ chưa được bật ở giai đoạn 1 (D05) hoặc bạn chưa được cấp quyền tạo phiếu.</div>`}
   ${isStock&&sel?movementForm(sel):''}
   ${view?`<div class="card flush"><div class="card-h" style="padding:14px 18px 0"><h3>Phát sinh gần nhất</h3><span class="sub">${sel?esc(sel.p.id+' / '+sel.l.id):''}</span></div><div class="tbl-wrap"><table class="t"><thead><tr><th>Thời điểm</th><th>Loại</th><th class="num">Lượng</th><th>Căn cứ</th></tr></thead><tbody>${mv.map(m=>`<tr><td>${A.fmtShort(m.t)}</td><td>${esc(m.type)}</td><td class="num">${m.qty<0?'−'+A.num(Math.abs(m.qty),1):A.num(m.qty,m.qty%1?1:0)}</td><td>${esc(m.basis)}</td></tr>`).join('')||`<tr><td colspan="4" class="empty">Chưa có phát sinh.</td></tr>`}</tbody></table></div><div class="xs muted" style="padding:8px 18px">Phát sinh đã ghi là bất biến; sửa sai bằng phát sinh đảo có căn cứ.</div></div>`:''}
  </div></div>`;
 }
};
// Dựng form giữ chỗ theo lô đang chọn, đơn vị của lô và quyền thao tác.
function reserveForm(rows,sel){
  const r=S.r9; const e=r.err||{}; const opts=rows.filter(x=>A.isSelling(x.p)||A.hasRole('stock'));
  const exp=r.expires||A.toInputDT(new Date(CFG.now.getTime()+2*864e5));
  // Giới hạn bộ chọn ngày giờ theo đồng hồ demo (CFG.now), không theo đồng hồ thật của máy — tránh người dùng
  // chọn một ngày hợp lệ ngoài đời nhưng lại báo lỗi "quá hạn"/"ở quá khứ" so với mốc thời gian minh họa.
  const expMin=A.toInputDT(new Date(CFG.now.getTime()+60e3)), expMax=A.toInputDT(new Date(CFG.now.getTime()+7*864e5));
  const leads=USERS.filter(u=>u.status==='active'&&u.dept==='MG'&&u.roles.length);
  return `<div class="card navy-h"><div class="hd"><h3>Tạo phiếu giữ chỗ nội bộ</h3><div class="sub">${sel?esc(sel.p.id+' / '+sel.l.id+' • Khả dụng '+fmtQty(A.lotAvail(sel.l),sel.l.unit)+' '+sel.l.unit):''}</div></div><div class="bd">
   ${e.top?`<div class="msg ${e.lvl||'block'}">${esc(e.top)}</div>`:''}
   <div class="fld"><label class="f">Sản phẩm / lô <span class="req">*</span></label><select id="r9-lot" data-change="r9LotSel">${opts.map(x=>`<option value="${x.p.id}|${x.l.id}" ${sel&&x.p.id===sel.p.id&&x.l.id===sel.l.id?'selected':''}>${esc(x.p.name)} — ${x.l.id} (khả dụng ${fmtQty(A.lotAvail(x.l),x.l.unit)} ${x.l.unit})</option>`).join('')}</select></div>
   <div class="row2"><div class="fld ${e.qty?'invalid':''}"><label class="f">Lượng giữ <span class="req">*</span></label><input type="text" id="r9-qty" inputmode="decimal" value="${esc(r.qty)}" placeholder="${sel&&sel.l.unit==='tỷ đồng'?'5,0':'100'}">${e.qty?`<div class="err">${esc(e.qty)}</div>`:`<div class="hint">Đơn vị: ${sel?esc(sel.l.unit):''}</div>`}</div>
   <div class="fld ${e.exp?'invalid':''}"><label class="f">Hết hạn giữ <span class="req">*</span></label><input type="datetime-local" id="r9-exp" value="${exp}" min="${expMin}" max="${expMax}">${e.exp?`<div class="err">${esc(e.exp)}</div>`:`<div class="hint">Tối đa ${CFG.maxReserveDays} ngày làm việc (đề xuất, D05) — tính theo đồng hồ demo ${A.fmtDT(CFG.now)}, không phải đồng hồ thật của máy</div>`}</div></div>
   <div class="fld"><label class="f">Đầu mối bán <span class="req">*</span></label><select id="r9-lead">${leads.map(u=>`<option value="${u.id}" ${(r.lead||S.userId)===u.id?'selected':''}>${esc(u.name)} • ${esc(u.title)}</option>`).join('')}</select></div>
   <div class="fld ${e.ref?'invalid':''}"><label class="f">Mã tham chiếu nội bộ</label><input type="text" id="r9-ref" maxlength="30" value="${esc(r.ref)}" placeholder="REF-MG-8891 (không nhập thông tin khách hàng nhạy cảm)">${e.ref?`<div class="err" style="color:#9a6700">${esc(e.ref)}</div>`:''}</div>
   <div class="msg info" style="margin:0 0 10px"><div class="small">Mã yêu cầu chống lặp: <span class="mono">${r.key}</span>. Gửi lại cùng mã không tạo phiếu thứ hai (FR11).</div></div>
   <div class="btn-row"><button class="btn" data-act="r9Create">Tạo phiếu giữ chỗ</button></div>
   <div class="xs muted" style="margin-top:8px">Demo (AC02): <a href="#" data-act="r9Race">mô phỏng hai yêu cầu đồng thời khi lô còn ít</a></div></div></div>`;
}
function movementForm(sel){
  const m=S.m9; const e=m.err||{};
  return `<div class="card"><div class="card-h"><h3>Ghi phát sinh nguồn hàng</h3><span class="sub">${esc(sel.p.id)} / ${esc(sel.l.id)}</span></div>
  ${e.top?`<div class="msg block">${esc(e.top)}</div>`:''}
  <div class="row2"><div class="fld"><label class="f">Loại phát sinh <span class="req">*</span></label><select id="m9-type">${['Phân phối','Hoàn hủy (đảo)','Tăng hạn mức','Giảm hạn mức'].map(t=>`<option ${m.type===t?'selected':''}>${t}</option>`).join('')}</select></div>
   <div class="fld ${e.qty?'invalid':''}"><label class="f">Lượng <span class="req">*</span></label><input type="text" id="m9-qty" inputmode="decimal" value="${esc(m.qty)}">${e.qty?`<div class="err">${esc(e.qty)}</div>`:`<div class="hint">Đơn vị: ${esc(sel.l.unit)}</div>`}</div></div>
  <div class="fld ${e.basis?'invalid':''}"><label class="f">Căn cứ <span class="req">*</span></label><input type="text" id="m9-basis" maxlength="50" value="${esc(m.basis)}" placeholder="Số chứng từ / xác nhận nội bộ">${e.basis?`<div class="err">${esc(e.basis)}</div>`:''}</div>
  <div class="btn-row"><button class="btn" data-act="m9Add">Ghi phát sinh</button><button class="btn sec" data-act="m9Confirm" title="Cập nhật thời điểm xác nhận khi không có phát sinh mới">Xác nhận số liệu</button></div>
  <div class="xs muted" style="margin-top:8px">Phân phối/Hoàn hủy ghi ngay; Tăng/Giảm hạn mức tạo hồ sơ duyệt ở SCR08 trước khi ảnh hưởng số dư (BR04).</div></div>`;
}
const parseQ = (s,unit) => { const t=String(s).trim(); if(!/^\d+([.,]\d+)?$/.test(t)) return NaN; const v=parseFloat(t.replace(',','.')); const dec=(t.split(/[.,]/)[1]||'').length; if(dec>UNITS[unit].dec) return NaN; return v; };
A.actions.r9Sel = el => { S.r9.pid=el.dataset.p; S.r9.lot=el.dataset.l; S.r9.err=null; A.rerender(); };
A.actions.r9LotSel = el => { const [p,l]=el.value.split('|'); S.r9.pid=p; S.r9.lot=l; S.r9.qty=document.getElementById('r9-qty').value; S.r9.err=null; A.rerender(); };
function lotRef(){ const p=A.prod(S.r9.pid); const l=p&&p.lots.find(x=>x.id===S.r9.lot); return {p,l}; }
function doReserve(p,l,qty,exp,lead,ref,key,by){
  const avail=A.lotAvail(l);
  const dup=RESERVATIONS.find(x=>x.key===key); if(dup) return {ok:false,lvl:'info',top:`Yêu cầu đã được ghi nhận trước đó: ${dup.id}.`};   // V07
  if(CFG.blockStale&&A.hoursSince(l.updated)>CFG.staleHours) return {ok:false,top:'Số liệu lô đã quá ngưỡng cập nhật. Giữ chỗ mới tạm khóa.'};   // V06
  if(qty>avail+1e-9) return {ok:false,qty:`Vượt nguồn hàng khả dụng (còn ${fmtQty(avail,l.unit)} ${l.unit}).`};   // V02
  l.hold=+(l.hold+qty).toFixed(3);   // kiểm tra & trừ khả dụng nguyên tử
  const rs={id:resId(),pid:p.id,lot:l.id,qty,unit:l.unit,lead,expires:exp,status:'holding',ref,by,key};
  RESERVATIONS.unshift(rs); A.log('Tạo phiếu giữ chỗ',rs.id,`Khả dụng ${fmtQty(avail,l.unit)}`,`Khả dụng ${fmtQty(avail-qty,l.unit)}`,`${p.id}/${l.id} • ${ref||'—'}`);
  return {ok:true,rs};
}
A.actions.r9Create = () => {
  const r=S.r9; const {p,l}=lotRef(); if(!l) return;
  r.qty=document.getElementById('r9-qty').value; r.expires=document.getElementById('r9-exp').value; r.lead=document.getElementById('r9-lead').value; r.ref=document.getElementById('r9-ref').value.trim();
  const e={}; const qty=parseQ(r.qty,l.unit);
  if(!(qty>0)) e.qty='Lượng phải lớn hơn 0 và đúng đơn vị của lô.';   // V01
  const exp=A.fromInputDT(r.expires); if(!exp||exp<=CFG.now||A.workDaysBetween(CFG.now,exp)>CFG.maxReserveDays) e.exp=`Thời hạn giữ chỗ phải sau hiện tại và không quá ${CFG.maxReserveDays} ngày làm việc.`;   // V05
  if(Object.keys(e).length){ r.err=e; return A.rerender(); }
  if(/\d{9,}/.test(r.ref.replace(/[\s-]/g,''))&&!r.warnAck){ r.err={ref:'Không nhập thông tin định danh khách hàng vào mã tham chiếu.'}; r.warnAck=true; A.toast('Cảnh báo: mã tham chiếu giống số giấy tờ. Bấm Tạo phiếu lần nữa để xác nhận tiếp tục.'); return A.rerender(); }   // V08
  const res=doReserve(p,l,qty,exp,r.lead,r.ref,r.key,S.userId);
  if(!res.ok){ r.err={top:res.top,lvl:res.lvl,qty:res.qty}; return A.rerender(); }
  r.err=null; r.warnAck=false; r.qty=''; r.ref=''; r.key=newKey();
  A.notify({type:'stock',title:'Đã tạo phiếu giữ chỗ',body:`${res.rs.id}: ${fmtQty(qty,l.unit)} ${l.unit} (${p.id}/${l.id}), hết hạn ${A.fmtDT(exp)}.`,route:['scr09',null],to:[r.lead,...USERS.filter(u=>u.roles.includes('stock')&&u.scope.includes(p.dept)).map(u=>u.id)]});
  A.toast(`Đã tạo ${res.rs.id}. Khả dụng còn ${fmtQty(A.lotAvail(l),l.unit)} ${l.unit}.`,'ok'); A.rerender();
};
A.actions.r9Race = () => {
  const {p,l}=lotRef(); if(!l) return; const av=A.lotAvail(l); const a=+(av*0.75).toFixed(UNITS[l.unit].dec), b=+(av*0.5).toFixed(UNITS[l.unit].dec);
  const exp=new Date(CFG.now.getTime()+864e5); const r1=doReserve(p,l,a,exp,S.userId,'REF-RACE-1','race1-'+Date.now(),S.userId); const r2=doReserve(p,l,b,exp,S.userId,'REF-RACE-2','race2-'+Date.now(),S.userId);
  A.toast(`Hai yêu cầu đồng thời (${fmtQty(a,l.unit)} + ${fmtQty(b,l.unit)}): ${r1.ok?'yêu cầu 1 được chấp nhận':'yêu cầu 1 bị chặn'}; ${r2.ok?'yêu cầu 2 được chấp nhận':'yêu cầu 2 bị chặn (vượt khả dụng)'}. Khả dụng không âm: ${fmtQty(A.lotAvail(l),l.unit)}.`,'ok'); A.rerender();
};
A.actions.r9Cancel = el => { const rs=RESERVATIONS.find(x=>x.id===el.dataset.id); const p=A.prod(rs.pid); const l=p.lots.find(x=>x.id===rs.lot); A.confirm('Hủy phiếu giữ chỗ',`Hủy ${rs.id}? Khả dụng được hoàn lại ${fmtQty(rs.qty,rs.unit)} ${rs.unit}.`,'Hủy phiếu',()=>{ rs.status='cancelled'; l.hold=Math.max(0,+(l.hold-rs.qty).toFixed(3)); A.log('Hủy phiếu giữ chỗ',rs.id,'Đang giữ','Đã hủy'); A.toast('Đã hủy phiếu; khả dụng được hoàn lại.','ok'); A.rerender(); },'red'); };
A.actions.r9Transfer = el => {
  const rs=RESERVATIONS.find(x=>x.id===el.dataset.id);
  A.modal({title:`Chuyển phân phối ${rs.id}`,body:`<div class="fld"><label class="f">Lượng chuyển (tối đa ${fmtQty(rs.qty,rs.unit)} ${rs.unit}) <span class="req">*</span></label><input type="text" id="tr-q" value="${String(rs.qty).replace('.',',')}"><div class="err hidden" id="tr-e1"></div></div><div class="fld"><label class="f">Căn cứ <span class="req">*</span></label><input type="text" id="tr-b" maxlength="50" placeholder="Số xác nhận giao dịch"><div class="err hidden" id="tr-e2"></div></div><div class="xs muted">Chuyển một phần sẽ tách phần còn giữ. Khả dụng không đổi (không trừ giữ chỗ lần hai).</div>`,foot:`<button class="btn sec" data-act="closeModal">Hủy</button><button class="btn" id="tr-ok">Chuyển phân phối</button>`});
  document.getElementById('tr-ok').onclick=()=>{
    const q=parseQ(document.getElementById('tr-q').value,rs.unit), b=document.getElementById('tr-b').value.trim(); let bad=false;
    if(!(q>0)||q>rs.qty+1e-9){ const e=document.getElementById('tr-e1'); e.textContent='Lượng phải lớn hơn 0 và không vượt lượng đang giữ.'; e.classList.remove('hidden'); bad=true; }
    if(!b){ const e=document.getElementById('tr-e2'); e.textContent='Vui lòng nhập căn cứ phát sinh.'; e.classList.remove('hidden'); bad=true; }   // V04
    if(bad) return;
    const p=A.prod(rs.pid), l=p.lots.find(x=>x.id===rs.lot); const before=A.lotAvail(l);
    l.hold=+(l.hold-q).toFixed(3); l.dist=+(l.dist+q).toFixed(3); l.updated=new Date(CFG.now);
    if(q>=rs.qty-1e-9) rs.status='transferred'; else { rs.qty=+(rs.qty-q).toFixed(3); RESERVATIONS.unshift({...rs,id:resId(),qty:q,status:'transferred',key:'tr-'+Date.now()}); }
    MOVEMENTS.unshift({t:new Date(CFG.now),pid:p.id,lot:l.id,type:'Giữ chỗ → PP',qty:q,basis:b,by:S.userId});
    A.log('Chuyển giữ chỗ sang phân phối',rs.id,`Khả dụng ${fmtQty(before,l.unit)}`,`Khả dụng ${fmtQty(A.lotAvail(l),l.unit)}`,b);
    A.closeModal(); A.toast(`Đã chuyển ${fmtQty(q,rs.unit)} ${rs.unit} thành phân phối. Khả dụng giữ nguyên ${fmtQty(A.lotAvail(l),l.unit)}.`,'ok'); A.rerender();
  };
};
A.actions.m9Add = () => {
  const m=S.m9; const {p,l}=lotRef(); if(!l) return;
  m.type=document.getElementById('m9-type').value; m.qty=document.getElementById('m9-qty').value; m.basis=document.getElementById('m9-basis').value.trim();
  const e={}; const q=parseQ(m.qty,l.unit);
  if(!(q>0)) e.qty='Lượng phải lớn hơn 0 và đúng đơn vị của lô.';   // V01
  if(!m.basis) e.basis='Vui lòng nhập căn cứ phát sinh.';        // V04
  if(!e.qty){
    if(m.type==='Phân phối'&&q>A.lotAvail(l)+1e-9) e.qty=`Vượt nguồn hàng khả dụng (còn ${fmtQty(A.lotAvail(l),l.unit)} ${l.unit}).`;
    if(m.type==='Hoàn hủy (đảo)'&&q>l.dist+1e-9) e.qty='Hoàn hủy không được lớn hơn lượng đã phân phối thuần.';
    if(m.type==='Giảm hạn mức'&&l.limit-q<l.dist+l.hold-1e-9) e.top='Hạn mức sau giảm không được nhỏ hơn đã phân phối và đang giữ chỗ.';   // V03
  }
  if(Object.keys(e).length){ m.err=e; return A.rerender(); }
  m.err=null; const before=A.lotAvail(l);
  if(m.type==='Phân phối'){ l.dist=+(l.dist+q).toFixed(3); MOVEMENTS.unshift({t:new Date(CFG.now),pid:p.id,lot:l.id,type:'Phân phối',qty:q,basis:m.basis,by:S.userId}); }
  else if(m.type==='Hoàn hủy (đảo)'){ l.dist=+(l.dist-q).toFixed(3); MOVEMENTS.unshift({t:new Date(CFG.now),pid:p.id,lot:l.id,type:'Hoàn hủy (đảo)',qty:-q,basis:m.basis,by:S.userId}); }
  else { const nl=m.type==='Tăng hạn mức'?l.limit+q:l.limit-q; A.makeDossier({type:'Hạn mức',objType:'lot',objId:p.id,title:`${p.id} / ${l.id}: ${m.type.toLowerCase()} ${fmtQty(l.limit,l.unit)} → ${fmtQty(nl,l.unit)} ${l.unit}`,dept:p.dept,diff:[{f:'Hạn mức lô '+l.id,o:fmtQty(l.limit,l.unit)+' '+l.unit,n:fmtQty(nl,l.unit)+' '+l.unit},{f:'Căn cứ',o:'—',n:m.basis}],extra:{lotId:l.id,payload:{newLimit:nl,basis:m.basis}},note:m.basis}); m.qty=''; m.basis=''; A.toast('Đã tạo hồ sơ duyệt hạn mức (SCR08); số dư chưa thay đổi cho đến khi được duyệt.','ok'); return A.rerender(); }
  l.updated=new Date(CFG.now); A.log('Ghi phát sinh nguồn hàng',`${p.id}/${l.id}`,`Khả dụng ${fmtQty(before,l.unit)}`,`Khả dụng ${fmtQty(A.lotAvail(l),l.unit)}`,`${m.type} ${m.qty} • ${m.basis}`);
  A.toast(`Đã ghi phát sinh. Khả dụng: ${fmtQty(A.lotAvail(l),l.unit)} ${l.unit}.`,'ok'); m.qty=''; m.basis=''; A.rerender();
};
A.actions.m9Confirm = () => { const {p,l}=lotRef(); if(!l) return; l.updated=new Date(CFG.now); A.log('Xác nhận số liệu',`${p.id}/${l.id}`,'—','Đã xác nhận','Không có phát sinh mới'); A.toast('Đã cập nhật thời điểm xác nhận số liệu.','ok'); A.rerender(); };

/* ================= SCR10 ================= */
S.s10={mode:'list',filter:'active',f:null,touched:false,err:null};
const polState={draft:['Nháp','gray'],checking:['Chờ kiểm tra','amber'],approving:['Chờ duyệt','amber'],returned:['Yêu cầu sửa','amber'],rejected:['Từ chối','red'],approved:['Đã duyệt chờ hiệu lực','blue'],published:['Đang hiệu lực','green'],expired:['Hết hiệu lực','gray']};
const kindTxt = c => c.kind==='fixed'?A.num(c.rate,2)+'%':c.kind==='tiered'?c.tiers.map(t=>A.num(t.rate,2)+'%').join(' / ')+' (bậc thang)':Object.entries(c.termRates).map(([k,v])=>A.num(v,2)+'%').join(' / ')+' (theo kỳ hạn)';
A.screens.scr10 = {
 specId:'SCR10',
 meta:()=>({title:S.s10.mode==='form'?(S.s10.f.newVer?`Tạo phiên bản mới ${S.s10.f.id} v${S.s10.f.ver}`:'Tạo chính sách hoa hồng'):'Chính sách hoa hồng',sub:'Mã, phiên bản, hiệu lực và hồ sơ phê duyệt • Nguồn duy nhất cho công cụ tính và màn hình tra cứu',nav:'scr10'}),
 render(){ return S.s10.mode==='form'?polForm():polList(); }
};
function polList(){
  const f=S.s10.filter; const author=A.perm('policyAuthor')&&A.hasRole('entry');
  let rows=POLICIES.filter(c=>f==='all'||(f==='active'?['published','approved','approving','checking','returned','draft'].includes(c.state):c.state===f));
  rows.sort((a,b)=>a.id===b.id?b.ver-a.ver:a.id.localeCompare(b.id));
  return `<div class="btn-row" style="justify-content:space-between;margin-bottom:10px"><select data-change="s10Filter" style="width:280px"><option value="active" ${f==='active'?'selected':''}>Hiệu lực + Chờ hiệu lực + Đang xử lý</option><option value="published" ${f==='published'?'selected':''}>Chỉ đang hiệu lực</option><option value="expired" ${f==='expired'?'selected':''}>Hết hiệu lực</option><option value="all" ${f==='all'?'selected':''}>Tất cả</option></select>${author?`<button class="btn" data-act="s10New">${A.icon('plus',16)} Tạo chính sách</button>`:''}</div>
  <div class="card flush"><div class="tbl-wrap"><table class="t"><thead><tr><th>Mã / Phiên bản</th><th>Sản phẩm</th><th>Cơ sở</th><th>Mức</th><th>Hiệu lực</th><th>Trạng thái</th><th></th></tr></thead><tbody>
  ${rows.map(c=>{ const s=polState[c.state]||['—','gray']; const latest=!POLICIES.some(x=>x.id===c.id&&x.ver>c.ver); return `<tr><td><b>${esc(c.id)}</b> v${c.ver}<div class="xs muted">${esc(c.decision||'')}</div></td><td>${esc(c.products.map(id=>(A.prod(id)||{name:id}).name).join(', '))}</td><td>${esc(c.basis)}</td><td>${kindTxt(c)}</td><td>${A.fmtDate(c.from)} → ${c.to?A.fmtDate(c.to):'không thời hạn'}</td><td>${A.chip(s[0],s[1])}${c.dossier?` <a href="#" class="xs" data-act="goDossier" data-id="${c.dossier}">${c.dossier}</a>`:''}</td><td class="nowrap">${author&&c.state==='published'&&latest&&!POLICIES.some(x=>x.id===c.id&&x.ver>c.ver)?`<button class="btn sm sec" data-act="s10NewVer" data-id="${c.id}" data-v="${c.ver}">Tạo phiên bản mới</button> <button class="btn sm ghost" data-act="s10End" data-id="${c.id}" data-v="${c.ver}">Ngừng áp dụng</button>`:''}</td></tr>`; }).join('')||`<tr><td colspan="7" class="empty">Không có chính sách.</td></tr>`}
  </tbody></table></div></div>
  <div class="small muted" style="margin-top:8px">Sửa chính sách đã duyệt luôn tạo phiên bản mới; không sửa âm thầm tỷ lệ hoặc thời hạn (SCR10-BR02). Tỷ lệ chỉ do phòng ban hành chính sách khai báo, người xem phải có quyền xem hoa hồng.</div>`;
}
A.actions.goDossier = el => A.go('scr08',el.dataset.id);
A.actions.s10Filter = el => { S.s10.filter=el.value; A.rerender(); };
const mkPolF = o => Object.assign({id:'',ver:1,products:[],audience:'Cán bộ môi giới',basis:'Giá trị phân phối',kind:'fixed',rate:'',tierMode:'',tiers:[{from:0,to:5,rate:''},{from:5,to:null,rate:''}],termRates:{},from:null,to:null,pointBy:'Ngày giao dịch',round:'Đến đồng',tax:'Trước thuế',cond:'',decision:'',basisText:'',endPrev:true,retroReason:'',newVer:false,testVal:7},o||{});
A.actions.s10New = () => { S.s10={mode:'form',filter:S.s10.filter,f:mkPolF({id:'(tự sinh)'}),touched:false,err:null}; A.rerender(false); };
A.actions.s10NewVer = el => { const c=POLICIES.find(x=>x.id===el.dataset.id&&x.ver==+el.dataset.v); S.s10={mode:'form',filter:S.s10.filter,touched:false,err:null,f:mkPolF({...JSON.parse(JSON.stringify(c)),from:null,to:null,state:undefined,ver:c.ver+1,newVer:true,base:c.ver,rate:c.rate,tierMode:c.tierMode||'',tiers:(c.tiers||[{from:0,to:5,rate:''},{from:5,to:null,rate:''}]).map(t=>({...t})),termRates:{...(c.termRates||{})},decision:'',cond:c.cond,endPrev:true,products:[...c.products]})}; A.rerender(false); };
A.actions.s10End = el => { const c=POLICIES.find(x=>x.id===el.dataset.id&&x.ver==+el.dataset.v);
  A.modal({title:`Ngừng áp dụng ${c.id} v${c.ver}`,body:`<div class="fld"><label class="f">Ngày kết thúc <span class="req">*</span></label><input type="date" id="en-d" value="${A.toInput(new Date(CFG.now.getTime()+30*864e5))}"></div><div class="fld"><label class="f">Căn cứ (số văn bản) <span class="req">*</span></label><input type="text" id="en-b"></div>`,foot:`<button class="btn sec" data-act="closeModal">Hủy</button><button class="btn" id="en-ok">Gửi kiểm tra</button>`});
  document.getElementById('en-ok').onclick=()=>{ const dt=A.fromInput(document.getElementById('en-d').value), b=document.getElementById('en-b').value.trim(); if(!dt||dt<c.from) return A.toast('Ngày kết thúc không được trước ngày bắt đầu.','err'); if(!b) return A.toast('Vui lòng nhập số văn bản và đính kèm căn cứ.','err');
    A.makeDossier({type:'Chính sách',objType:'policy-end',objId:c.id,title:`${c.id} v${c.ver}: ngừng áp dụng từ ${A.fmtDate(dt)}`,dept:(A.prod(c.products[0])||{dept:'KDV'}).dept,diff:[{f:'Ngày kết thúc',o:c.to?A.fmtDate(c.to):'(không thời hạn)',n:A.fmtDate(dt)},{f:'Căn cứ',o:'—',n:b}],note:b}); A.closeModal(); A.toast('Đã gửi hồ sơ ngừng áp dụng sang SCR08.','ok'); A.rerender(); }; };
function polVal(f){ // trả về danh sách lỗi (SCR10-V01..V07)
  const E=[]; const add=(k,lvl,m,c)=>E.push({k,lvl,m,c});
  if(!f.products.length) add('products','submit','Vui lòng chọn sản phẩm / nhóm áp dụng.');
  if(f.kind==='fixed'){ const r=parseFloat(String(f.rate).replace(',','.')); if(f.rate===''||!isFinite(r)||r<0||r>100||((String(f.rate).split(/[.,]/)[1]||'').length>4)) add('rate','save','Tỷ lệ phải từ 0% đến 100%, tối đa 4 chữ số thập phân.','V01'); }
  if(f.kind==='tiered'){
    f.tiers.forEach((t,i)=>{ const r=parseFloat(String(t.rate).replace(',','.')); if(t.rate===''||!isFinite(r)||r<0||r>100) add('tier'+i,'save','Tỷ lệ phải từ 0% đến 100%, tối đa 4 chữ số thập phân.','V01'); });
    for(let i=1;i<f.tiers.length;i++){ const p=f.tiers[i-1], t=f.tiers[i]; if(p.to==null||+t.from!==+p.to) add('tiers','save',`Bảng bậc phải liên tục: bậc ${i+1} bắt đầu từ ${A.num(t.from)} nhưng bậc trước kết thúc tại ${p.to==null?'không giới hạn':A.num(p.to)}.`,'V02'); }
    if(!f.tierMode) add('tierMode','submit','Vui lòng chọn cách tính bậc thang.','V03');
  }
  if(f.kind==='term'){ if(!Object.keys(f.termRates).length) add('termRates','submit','Vui lòng khai báo ít nhất một kỳ hạn và tỷ lệ.'); }
  if(!f.from) add('from','submit','Vui lòng nhập ngày bắt đầu hiệu lực.');
  if(f.from&&f.to&&f.to<f.from) add('to','save','Ngày kết thúc không được trước ngày bắt đầu.','V05');
  if(f.from&&f.from<A.today()) add('from','warn','Chính sách có hiệu lực hồi tố. Bắt buộc nhập lý do và xem danh sách kết quả bị ảnh hưởng.','V06');
  if(f.from&&f.from<A.today()&&!f.retroReason.trim()) add('retroReason','submit','Vui lòng nhập lý do hồi tố.');
  if(!f.decision.trim()) add('decision','submit','Vui lòng nhập số văn bản và đính kèm căn cứ.','V07');
  if(!f.cond.trim()) add('cond','submit','Vui lòng nhập điều kiện ghi nhận.');
  // chồng hiệu lực (V04)
  const ov=overlap(f); if(ov) add('overlap','submit',`Trùng hiệu lực với ${ov.id} v${ov.ver} từ ${A.fmtDate(ov.from)} đến ${ov.to?A.fmtDate(ov.to):'không thời hạn'}.`,'V04');
  return E;
}
function overlap(f){
  if(!f.from) return null; const to=f.to||new Date(2100,0,1);
  return POLICIES.find(c=>!(c.id===f.id&&c.ver===f.ver)&&c.products.some(x=>f.products.includes(x))&&c.audience===f.audience&&c.basis===f.basis&&['published','approved','approving','checking'].includes(c.state)&&!(f.newVer&&f.endPrev&&c.id===f.id&&c.ver===f.base)&&c.from<=to&&(c.to||new Date(2100,0,1))>=f.from);
}
function testCalc(f){ // ví dụ kiểm thử theo cả hai cách bậc (SCR10-AC01)
  if(f.kind!=='tiered') return null; const t=f.tiers; if(t.some(x=>x.rate===''||isNaN(parseFloat(String(x.rate).replace(',','.'))))) return null;
  const mk=(mode)=>A.calcCommission({kind:'tiered',tierMode:mode,tiers:t.map(x=>({from:+x.from,to:x.to==null||x.to===''?null:+x.to,rate:parseFloat(String(x.rate).replace(',','.'))}))},'',(+f.testVal||0)*1e9).amount;
  return {prog:mk('progressive'),whole:mk('whole')};
}
function polForm(){
  const f=S.s10.f; const E=polVal(f); const t=S.s10.touched; const g=k=>{ const x=E.find(e=>e.k===k); return (x&&(t||x.lvl==='save'&&t))?x:null; };
  const prodOpts=PRODUCTS.filter(p=>p.state==='published'&&!p.nodist&&A.inScope(p.dept)&&!(f.newVer&&false));
  const blockers=E.filter(x=>x.lvl!=='warn'); const tc=testCalc(f);
  const affected=S.saved6.filter(s=>f.products.includes(s.pid)&&f.from&&f.from<A.today());
  const err=k=>{ const x=g(k); return x?`<div class="err" ${x.lvl==='warn'?'style="color:#9a6700"':''}>${esc(x.m)}</div>`:''; };
  return `<div class="grid g-main"><div class="stack">
  <div class="card navy-h"><div class="hd"><h3>${f.newVer?`Phiên bản mới của ${esc(f.id)}`:'Khai báo chính sách'}</h3><div class="sub">Mã chính sách: ${esc(f.id)} • Phiên bản ${f.ver} (chỉ đọc)</div></div><div class="bd">
   <div class="fld ${g('products')?'invalid':''}"><label class="f">Sản phẩm / nhóm áp dụng <span class="req">*</span></label><div class="inl" style="flex-wrap:wrap">${prodOpts.map(p=>`<label class="inl small"><input type="checkbox" data-pf="products" value="${p.id}" ${f.products.includes(p.id)?'checked':''}> ${esc(p.name)}</label>`).join('')}</div>${err('products')}</div>
   <div class="row3"><div class="fld"><label class="f">Đối tượng nhận <span class="req">*</span></label><select data-pf="audience">${['Cán bộ môi giới','Cán bộ tư vấn','Đơn vị'].map(x=>`<option ${f.audience===x?'selected':''}>${x}</option>`).join('')}</select></div>
   <div class="fld"><label class="f">Cơ sở tính <span class="req">*</span></label><select data-pf="basis">${['Giá trị phân phối','Doanh thu thực thu','Phí thuần','Giá trị cam kết'].map(x=>`<option ${f.basis===x?'selected':''}>${x}</option>`).join('')}</select></div>
   <div class="fld"><label class="f">Kiểu mức <span class="req">*</span></label><select data-pf="kind"><option value="fixed" ${f.kind==='fixed'?'selected':''}>Tỷ lệ cố định</option><option value="tiered" ${f.kind==='tiered'?'selected':''}>Bậc thang</option><option value="term" ${f.kind==='term'?'selected':''}>Theo kỳ hạn</option></select></div></div>
   ${f.kind==='fixed'?`<div class="fld ${g('rate')?'invalid':''}" style="max-width:240px"><label class="f">Tỷ lệ (%) <span class="req">*</span></label><input type="text" data-pf="rate" inputmode="decimal" value="${esc(f.rate)}" placeholder="0,50">${err('rate')}</div>`:''}
   ${f.kind==='tiered'?`<div class="fld ${g('tierMode')?'invalid':''}"><label class="f">Cách tính bậc <span class="req">*</span></label><select data-pf="tierMode"><option value="">— Chọn —</option><option value="progressive" ${f.tierMode==='progressive'?'selected':''}>Lũy tiến từng phần</option><option value="whole" ${f.tierMode==='whole'?'selected':''}>Toàn bộ theo bậc đạt được</option></select>${err('tierMode')}</div>
    <div class="tbl-wrap"><table class="t"><thead><tr><th>Bậc</th><th>Từ (tỷ đồng)</th><th>Đến (tỷ đồng)</th><th>Tỷ lệ (%)</th><th></th></tr></thead><tbody>${f.tiers.map((x,i)=>`<tr><td>${i+1}</td><td><input type="text" data-tier="${i}" data-k="from" value="${x.from}" ${i===0?'readonly':''}></td><td><input type="text" data-tier="${i}" data-k="to" value="${x.to==null?'':x.to}" placeholder="không giới hạn"></td><td><input type="text" data-tier="${i}" data-k="rate" value="${esc(x.rate)}">${err('tier'+i)}</td><td>${f.tiers.length>2?`<button class="btn ghost sm" data-act="s10TierDel" data-i="${i}">Xóa</button>`:''}</td></tr>`).join('')}</tbody></table></div>${err('tiers')}<div class="btn-row" style="margin-top:8px"><button class="btn sec sm" data-act="s10TierAdd">+ Thêm bậc</button></div>`:''}
   ${f.kind==='term'?`<div class="tbl-wrap"><table class="t"><thead><tr><th>Kỳ hạn</th><th>Tỷ lệ (%)</th></tr></thead><tbody>${['12 tháng','24 tháng','36 tháng'].map(k=>`<tr><td>${k}</td><td><input type="text" data-term="${k}" value="${f.termRates[k]!=null?esc(f.termRates[k]):''}"></td></tr>`).join('')}</tbody></table></div>${err('termRates')}`:''}
   <div class="row3" style="margin-top:12px"><div class="fld"><label class="f">Mốc chọn chính sách <span class="req">*</span></label><select data-pf="pointBy">${['Ngày giao dịch','Ngày ghi nhận','Ngày thu tiền'].map(x=>`<option ${f.pointBy===x?'selected':''}>${x}</option>`).join('')}</select><div class="hint">Chốt tại D06</div></div>
   <div class="fld ${g('from')&&g('from').lvl!=='warn'?'invalid':''}"><label class="f">Hiệu lực từ <span class="req">*</span></label><input type="date" data-pfd="from" value="${A.toInput(f.from)}">${err('from')}</div>
   <div class="fld ${g('to')?'invalid':''}"><label class="f">Hiệu lực đến</label><input type="date" data-pfd="to" value="${A.toInput(f.to)}">${err('to')}</div></div>
   <div class="row2"><div class="fld"><label class="f">Làm tròn</label><select data-pf="round"><option ${f.round==='Đến đồng'?'selected':''}>Đến đồng</option></select></div><div class="fld"><label class="f">Thuế</label><select data-pf="tax"><option>Trước thuế</option></select></div></div>
   <div class="fld ${g('cond')?'invalid':''}"><label class="f">Điều kiện ghi nhận <span class="req">*</span></label><textarea data-pf="cond" maxlength="1000">${esc(f.cond)}</textarea>${err('cond')}</div>
   <div class="fld ${g('decision')?'invalid':''}"><label class="f">Căn cứ văn bản <span class="req">*</span></label><input type="text" data-pf="decision" placeholder="Số quyết định" value="${esc(f.decision)}">${err('decision')}<div class="hint">Đính kèm tệp căn cứ (minh họa: chọn tệp bên dưới)</div><input type="file" style="margin-top:6px"></div>
   ${f.newVer?`<label class="inl small" style="margin-bottom:10px"><input type="checkbox" data-pfc="endPrev" ${f.endPrev?'checked':''}> Đặt ngày kết thúc bản v${f.base} là ngày liền trước ngày hiệu lực của bản mới</label>`:''}
   ${f.from&&f.from<A.today()?`<div class="msg warn">${A.icon('info',16)}<div><b>Hiệu lực hồi tố.</b> Chính sách có hiệu lực hồi tố. Bắt buộc nhập lý do và xem danh sách kết quả bị ảnh hưởng.<div class="fld ${g('retroReason')?'invalid':''}" style="margin:8px 0 0"><textarea data-pf="retroReason" placeholder="Lý do hồi tố…">${esc(f.retroReason)}</textarea>${err('retroReason')}</div><div class="small" style="margin-top:6px">Kết quả ước tính có thể bị ảnh hưởng: ${affected.length?affected.map(a=>a.id).join(', '):'không có kết quả đã lưu trong phạm vi.'}</div></div></div>`:''}
   <div class="btn-row"><button class="btn sec" data-act="s10Save">Lưu nháp</button><button class="btn" data-act="s10Submit" ${blockers.length?'disabled':''}>Gửi kiểm tra</button><button class="btn ghost" data-act="s10Cancel">Hủy</button></div>
   ${S.s10.err?`<div class="msg block" style="margin-top:10px">${esc(S.s10.err)}</div>`:''}
  </div></div></div>
  <div class="stack">
   <div class="card"><div class="card-h"><h3>Ví dụ kiểm thử</h3></div>${f.kind==='tiered'?`<div class="fld"><label class="f">Giá trị mẫu (tỷ đồng)</label><input type="text" data-pf="testVal" value="${f.testVal}" style="max-width:120px"></div>${tc?`<table class="t"><tbody><tr><td>Lũy tiến từng phần</td><td class="num"><b>${A.num(tc.prog)} đồng</b></td></tr><tr><td>Toàn bộ theo bậc đạt được</td><td class="num"><b>${A.num(tc.whole)} đồng</b></td></tr></tbody></table><div class="xs muted" style="margin-top:6px">Ví dụ kiểm thử được lưu kèm hồ sơ duyệt (BR04). Tự tính lại khi cấu hình thay đổi. 7 tỷ với bậc 0,20%/0,25% → 15 triệu và 17,5 triệu.</div>`:'<div class="small muted">Nhập đủ tỷ lệ các bậc để xem ví dụ.</div>'}`:`<div class="small muted">Ví dụ: 10 tỷ đồng × ${esc(f.rate||'…')}% ${f.rate&&isFinite(parseFloat(String(f.rate).replace(',','.')))?'= '+A.num(Math.round(10e9*parseFloat(String(f.rate).replace(',','.'))/100))+' đồng':''}</div>`}</div>
   <div class="card"><div class="card-h"><h3>Kiểm tra chồng hiệu lực</h3></div>${(()=>{ const o=f.from?overlap(f):null; return !f.from?'<div class="small muted">Nhập ngày hiệu lực để kiểm tra.</div>':o?`<div class="msg block" style="margin:0">Trùng hiệu lực với <b>${esc(o.id)} v${o.ver}</b> (${A.fmtDate(o.from)} → ${o.to?A.fmtDate(o.to):'không thời hạn'}).</div>`:'<div class="msg ok" style="margin:0">Không có chính sách trùng phạm vi.</div>'; })()}</div>
  </div></div>`;
}
document.addEventListener('change',e=>{
  if(S.cur!=='scr10'||S.s10.mode!=='form') return; const el=e.target; const f=S.s10.f; if(!el.dataset) return; let re=false;
  if(el.dataset.pf){ const k=el.dataset.pf; if(k==='products'){ if(el.checked) f.products.push(el.value); else f.products.splice(f.products.indexOf(el.value),1); } else { f[k]=el.value; if(k==='kind'||k==='tierMode') re=true; } re=true; }
  else if(el.dataset.pfd){ f[el.dataset.pfd]=A.fromInput(el.value); re=true; }
  else if(el.dataset.pfc){ f[el.dataset.pfc]=el.checked; re=true; }
  else if(el.dataset.tier!==undefined){ const t=f.tiers[+el.dataset.tier]; const k=el.dataset.k; if(k==='rate') t.rate=el.value; else { const v=el.value.trim()===''?null:parseFloat(el.value.replace(',','.')); t[k]=v; if(k==='to'&&f.tiers[+el.dataset.tier+1]&&v!=null) f.tiers[+el.dataset.tier+1].from=v; } re=true; }
  else if(el.dataset.term){ const v=el.value.trim(); if(v==='') delete f.termRates[el.dataset.term]; else f.termRates[el.dataset.term]=parseFloat(v.replace(',','.')); re=true; }
  if(re){ S.s10.touched=true; A.rerender(); }
});
A.actions.s10TierAdd = () => { const f=S.s10.f; const last=f.tiers[f.tiers.length-1]; if(last.to==null) last.to=(last.from||0)+5; f.tiers.push({from:last.to,to:null,rate:''}); A.rerender(); };
A.actions.s10TierDel = el => { const f=S.s10.f; f.tiers.splice(+el.dataset.i,1); f.tiers[f.tiers.length-1].to=null; A.rerender(); };
A.actions.s10Cancel = () => { S.s10.mode='list'; A.rerender(false); };
function polFromForm(f,state){
  const pc=(A.prod(f.products[0])||{id:'XX'}).id.split('-')[0];
  const id=f.newVer?f.id:`CS-${pc}-${String(POLICIES.filter(c=>c.id.startsWith('CS-'+pc)).length+2).padStart(2,'0')}`;
  const c={id,ver:f.ver,products:[...f.products],audience:f.audience,basis:f.basis,kind:f.kind,from:f.from,to:f.to,state,decision:f.decision,approver:'',cond:f.cond,round:f.round,tax:f.tax,pointBy:f.pointBy,prevEnd:f.newVer&&f.endPrev};
  if(f.kind==='fixed') c.rate=parseFloat(String(f.rate).replace(',','.'));
  if(f.kind==='tiered'){ c.tierMode=f.tierMode; c.tiers=f.tiers.map(t=>({from:+t.from,to:t.to==null||t.to===''?null:+t.to,rate:parseFloat(String(t.rate).replace(',','.'))})); }
  if(f.kind==='term') c.termRates={...f.termRates};
  return c;
}
A.actions.s10Save = () => { S.s10.touched=true; const f=S.s10.f; const E=polVal(f).filter(x=>x.lvl==='save'); if(E.length){ S.s10.err=null; A.toast(E[0].m,'err'); return A.rerender(); } const ex=POLICIES.find(c=>c.id===f.id&&c.ver===f.ver&&c.state==='draft'); const c=polFromForm(f,'draft'); if(ex) Object.assign(ex,c); else POLICIES.push(c); A.log('Lưu nháp chính sách',c.id+' v'+c.ver,'—','Nháp'); A.toast('Đã lưu nháp chính sách.','ok'); S.s10.mode='list'; A.rerender(false); };
A.actions.s10Submit = () => {
  S.s10.touched=true; const f=S.s10.f; const E=polVal(f).filter(x=>x.lvl!=='warn'); if(E.length){ A.rerender(); return; }
  const c=polFromForm(f,'checking'); const ex=POLICIES.find(x=>x.id===c.id&&x.ver===c.ver); if(ex) Object.assign(ex,c); else POLICIES.push(c);
  const base=f.newVer?POLICIES.find(x=>x.id===f.id&&x.ver===f.base):null;
  const diff=[]; if(base){ if(base.kind==='fixed'&&c.kind==='fixed') diff.push({f:'Tỷ lệ hoa hồng',o:A.num(base.rate,2)+'% '+base.basis.toLowerCase(),n:A.num(c.rate,2)+'% '+c.basis.toLowerCase()}); else diff.push({f:'Kiểu mức',o:kindTxt(base),n:kindTxt(c)}); diff.push({f:'Hiệu lực từ',o:A.fmtDate(base.from),n:A.fmtDate(c.from)}); diff.push({f:'Căn cứ',o:base.decision,n:c.decision}); if(f.endPrev) diff.push({f:'Bản trước kết thúc',o:'(không thời hạn)',n:A.fmtDate(new Date(c.from.getFullYear(),c.from.getMonth(),c.from.getDate()-1))}); }
  else diff.push({f:'Chính sách mới',o:'—',n:`${c.id} v${c.ver}: ${kindTxt(c)}`},{f:'Hiệu lực từ',o:'—',n:A.fmtDate(c.from)},{f:'Căn cứ',o:'—',n:c.decision});
  if(f.from<A.today()) diff.push({f:'Hồi tố — lý do',o:'—',n:f.retroReason});
  const d=A.makeDossier({type:'Chính sách',objType:'policy',objId:c.id,title:`${c.id} v${c.ver}: ${f.newVer?'phiên bản mới':'chính sách mới'} từ ${A.fmtDate(c.from)}`,dept:(A.prod(c.products[0])||{dept:'KDV'}).dept,diff,effective:c.from,note:f.decision,extra:{objVer:c.ver,prevEnd:f.newVer&&f.endPrev}});
  c.dossier=d.id; const pp=POLICIES.find(x=>x.id===c.id&&x.ver===c.ver); pp.dossier=d.id;
  S.s10.mode='list'; A.toast('Đã gửi kiểm tra (SCR08). Ví dụ kiểm thử được lưu kèm hồ sơ.','ok'); A.rerender(false);
};

/* ================= SCR11 ================= */
S.s11={step:1,tpl:'san_pham',dept:null,file:null,result:null,rule:'skip',note:'',report:null,err:null,info:null};
S.batches={}; let batchSeq=0;
const IMP_NAMES=['Chứng chỉ tiền gửi','Trái phiếu kỳ hạn','Quỹ trái phiếu','Gói tư vấn','Khóa học chuyên đề','Dịch vụ lưu ký','Gói margin','Tư vấn M&A','Chứng chỉ quỹ cân bằng','Bảo lãnh phát hành'];
A.screens.scr11 = {
 specId:'SCR11',
 meta:()=>({title:'Nhập dữ liệu Excel',sub:'Mẫu theo nhóm • Kiểm tra tự động • Xem trước, xác nhận và hoàn tác bằng đợt điều chỉnh'}),
 render(){
  const s=S.s11; const steps=['Chọn mẫu & tải','Kiểm tra','Xem trước','Xác nhận','Báo cáo'];
  const me=A.me(); const scopeDepts=Object.keys(DEPTS).filter(x=>x!=='TD'||A.perm('proprietary'));   // Nhóm chỉ để chọn mẫu tải về; quyền nhập thật vẫn chặn theo phạm vi ở từng dòng khi kiểm tra (BR05)
  const tplName=s.tpl==='san_pham'?`Sản phẩm — ${DEPTS[s.dept||scopeDepts[0]]?DEPTS[s.dept||scopeDepts[0]].name:''}`:'Lô nguồn hàng';
  const body = s.step===1?`
   ${s.err?`<div class="msg block">${esc(s.err)}</div>`:''}${s.info?`<div class="msg info">${A.icon('info',16)}<div>${esc(s.info)}</div></div>`:''}
   <div class="row2"><div class="fld"><label class="f">Mẫu nhập <span class="req">*</span></label><select data-change="s11Tpl"><option value="san_pham" ${s.tpl==='san_pham'?'selected':''}>Sản phẩm (theo nhóm)</option><option value="lo" ${s.tpl==='lo'?'selected':''}>Lô nguồn hàng</option></select><div class="xs muted" style="margin-top:4px">Mẫu Chính sách chưa được hỗ trợ; tạo chính sách hoa hồng qua màn hình Chính sách hoa hồng (SCR10).</div></div>
   ${s.tpl==='san_pham'?`<div class="fld"><label class="f">Nhóm</label><select data-change="s11Dept">${scopeDepts.map(d=>`<option value="${d}" ${(s.dept||scopeDepts[0])===d?'selected':''}>${esc(DEPTS[d].name)}</option>`).join('')}</select></div>`:'<div></div>'}</div>
   <div class="btn-row" style="margin-bottom:14px"><button class="btn sec" data-act="s11Tpl">${A.icon('upload',16)} Tải mẫu (.xlsx)</button><span class="xs muted">Mẫu kèm hướng dẫn và danh mục mã hợp lệ</span></div>
   <div class="row2"><div class="fld"><label class="f">Tệp .xlsx theo mẫu <span class="req">*</span></label><input type="file" id="s11-file" accept=".xlsx" data-change="s11File"><div class="hint">≤ 5 MB; ≤ 2.000 dòng; chặn công thức, macro, liên kết ngoài</div></div>
   <div class="fld"><label class="f">Quy tắc trùng mã <span class="req">*</span></label><select data-change="s11Rule"><option value="skip" ${s.rule==='skip'?'selected':''}>Bỏ qua dòng trùng</option><option value="newdraft" ${s.rule==='newdraft'?'selected':''}>Tạo phiên bản nháp mới</option></select></div></div>
   <div class="fld"><label class="f">Ghi chú đợt</label><textarea data-change="s11Note" maxlength="500" style="min-height:56px">${esc(s.note)}</textarea></div>
   <div class="btn-row"><button class="btn" data-act="s11Sample">Dùng tệp minh họa 48 dòng</button><span class="xs muted">Prototype chưa đọc nội dung tệp thật: chọn tệp để kiểm tra định dạng/dung lượng, kết quả kiểm tra dòng là mô phỏng theo URD.</span></div>`
  :s.step===2?`<div class="grid g4">${[['Tổng dòng',s.result.total,'blue'],['Hợp lệ',s.result.valid,'green'],['Lỗi',s.result.errors.length,'red'],['Trùng mã',s.result.dups.length,'amber']].map(k=>`<div class="card" style="border-left:4px solid var(--${k[2]==='blue'?'navy':k[2]==='green'?'green':k[2]==='red'?'red':'amber'})"><div style="font-size:26px;font-weight:800">${k[1]}</div><div class="muted">${k[0]}</div></div>`).join('')}</div>
   <div class="sect-title">Bảng lỗi</div><div class="tbl-wrap"><table class="t"><thead><tr><th>Dòng</th><th>Cột</th><th>Giá trị</th><th>Lỗi</th><th>Gợi ý</th></tr></thead><tbody>${s.result.errors.map(e=>`<tr><td>${e.row}</td><td>${esc(e.col)}</td><td class="mono">${esc(e.val)}</td><td style="color:var(--red)">${esc(e.msg)}</td><td>${esc(e.hint)}</td></tr>`).join('')}${s.result.dups.map(e=>`<tr><td>${e.row}</td><td>Mã sản phẩm</td><td class="mono">${esc(e.val)}</td><td style="color:#9a6700">${esc(e.msg)}</td><td>${esc(e.hint)}</td></tr>`).join('')}</tbody></table></div>
   <div class="btn-row" style="margin-top:12px"><button class="btn sec" data-act="s11ErrFile" ${s.result.errors.length?'':'disabled'}>Tải file lỗi</button><button class="btn" data-act="s11Next">Xem trước →</button><button class="btn ghost" data-act="s11Cancel">Hủy đợt</button></div>`
  :s.step===3?`<div class="msg info">${A.icon('info',16)}<div>${s.result.valid} dòng hợp lệ sẽ được tạo ở trạng thái <b>Nháp</b> — không tự công bố (BR01). ${s.result.dups.length} dòng trùng mã xử lý theo quy tắc: <b>${s.rule==='skip'?'Bỏ qua dòng trùng':'Tạo phiên bản nháp mới'}</b>.</div></div>
   <div class="tbl-wrap"><table class="t"><thead><tr><th>Dòng</th><th>Tên sản phẩm</th><th>Phòng</th><th>Trạng thái dòng</th></tr></thead><tbody>${s.result.preview.slice(0,12).map(r=>`<tr><td>${r.row}</td><td>${esc(r.name)}</td><td>${esc(DEPTS[r.dept]?DEPTS[r.dept].name:r.dept)}</td><td>${A.chip('Hợp lệ → Nháp','green')}</td></tr>`).join('')}</tbody></table></div><div class="xs muted">Hiển thị 12/${s.result.valid} dòng hợp lệ.</div>
   <div class="fld" style="margin-top:10px"><label class="f">Quy tắc trùng mã</label><select data-change="s11Rule2" style="max-width:260px"><option value="skip" ${s.rule==='skip'?'selected':''}>Bỏ qua dòng trùng</option><option value="newdraft" ${s.rule==='newdraft'?'selected':''}>Tạo phiên bản nháp mới</option></select></div>
   <div class="btn-row"><button class="btn sec" data-act="s11Back">← Quay lại</button><button class="btn" data-act="s11Next">Tiếp tục →</button><button class="btn ghost" data-act="s11Cancel">Hủy đợt</button></div>`
  :s.step===4?`<div class="card" style="background:#f7faff"><b>Xác nhận nhập đợt ${s.result.batch}</b><div class="small muted" style="margin-top:4px">Mẫu: ${esc(tplName)} • Tệp: ${esc(s.file.name)} • ${s.rule==='skip'?'Bỏ qua dòng trùng':'Tạo phiên bản nháp mới'}</div></div>
   <div class="btn-row" style="margin-top:12px"><button class="btn sec" data-act="s11Back">← Quay lại</button><button class="btn" data-act="s11Confirm" ${(s.result.valid+(s.rule==='newdraft'?s.result.dups.length:0))>0?'':'disabled'}>Xác nhận nhập ${s.result.valid+(s.rule==='newdraft'?s.result.dups.length:0)} dòng</button><button class="btn ghost" data-act="s11Cancel">Hủy đợt</button></div>`
  :`<div class="msg ok"><div>Đợt <b>${s.report.batch}</b> đã nhập xong. Dữ liệu tạo ở trạng thái <b>Nháp</b>; gửi duyệt như bình thường (SCR07 → SCR08).</div></div>
   <div class="grid g4">${[['Tổng dòng',s.report.total],['Đã tạo bản nháp',s.report.created],['Lỗi',s.report.errors],['Bỏ qua (trùng)',s.report.skipped]].map(k=>`<div class="card"><div style="font-size:26px;font-weight:800">${k[1]}</div><div class="muted">${k[0]}</div></div>`).join('')}</div>
   <div class="btn-row" style="margin-top:14px"><button class="btn" data-act="nav" data-to="scr07">Đến Sản phẩm của phòng</button><button class="btn sec" data-act="s11Undo" ${s.report.undone||s.report.submitted?'disabled':''}>${s.report.undone?'Đã hoàn tác bằng đợt điều chỉnh '+s.report.undone:'Hoàn tác đợt'}</button><button class="btn ghost" data-act="s11New">Nhập đợt mới</button></div>
   <div class="xs muted" style="margin-top:8px">Hoàn tác tạo đợt điều chỉnh hủy dữ liệu nháp của đợt (không xóa trực tiếp) — chỉ khi dữ liệu chưa gửi duyệt (BR06).</div>`;
  return `<div class="steps">${steps.map((t,i)=>`<div class="step ${s.step===i+1?'cur':''} ${s.step>i+1?'done':''}"><div class="c">${s.step>i+1?'✓':i+1}</div>${t}</div>`).join('')}</div><div class="card navy-h"><div class="hd"><h3>Bước ${s.step} • ${steps[s.step-1]}</h3><div class="sub">Nhập dữ liệu cho phòng/sản phẩm trong phạm vi của bạn; dòng ngoài phạm vi bị đánh lỗi (BR05)</div></div><div class="bd">${body}</div></div>`;
 }
};
A.actions.s11Tpl = el => { if(el.tagName==='SELECT'){ S.s11.tpl=el.value; S.s11.err=null; return A.rerender(); } const t=XLS_TEMPLATES[S.s11.tpl]; const bin=atob(t.b64); const u=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) u[i]=bin.charCodeAt(i); const url=URL.createObjectURL(new Blob([u],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})); const a=document.createElement('a'); a.href=url; a.download=t.file; a.click(); setTimeout(()=>URL.revokeObjectURL(url),1000); A.toast('Đã tải mẫu '+t.file); };
A.actions.s11Dept = el => { S.s11.dept=el.value; };
A.actions.s11Rule = el => { S.s11.rule=el.value; };
A.actions.s11Rule2 = el => { S.s11.rule=el.value; A.rerender(); };
A.actions.s11Note = el => { S.s11.note=el.value; };
A.actions.s11File = el => { const f=el.files[0]; if(!f) return; S.s11.info=null;
  if(!/\.xlsx$/i.test(f.name)) { S.s11.err='Tệp không đúng mẫu '+S.s11.tpl+' phiên bản 1. Vui lòng tải mẫu mới.'; return A.rerender(); }   // V01
  if(f.size>5*1048576){ S.s11.err='Tệp vượt giới hạn 5 MB hoặc 2.000 dòng. Vui lòng chia nhỏ.'; return A.rerender(); }   // V02
  runValidate({name:f.name,size:f.size,real:true}); };
A.actions.s11Sample = () => runValidate({name:'Nhap_san_pham_mau_48_dong.xlsx',size:48213,real:false});
// Xử lý phần xem trước của chế độ mô phỏng. Khi kết nối máy chủ, lớp API thay thế hành động đọc và kiểm
// tra tệp.
function runValidate(file){
  const s=S.s11; s.err=null; const sig=`${s.tpl}|${file.name}|${file.size}`;
  if(S.batches[sig]){ s.info=`Đợt ${S.batches[sig]} đã được xử lý trước đó với cùng tệp; chạy lại không nhân đôi dữ liệu (BR02).`; return A.rerender(); }
  const me=A.me(); const dept=s.dept||me.scope.filter(x=>DEPTS[x])[0]; const outDept=Object.keys(DEPTS).find(x=>!me.scope.includes(x))||'TD';
  const batch=`IMP-2026-11-${String(++batchSeq).padStart(3,'0')}`;
  const errors=[{row:7,col:'Kỳ hạn',val:'sáu tháng',msg:'Dòng 7, cột Kỳ hạn: sai định dạng. Ví dụ đúng: 6 tháng.',hint:'Nhập số + đơn vị, ví dụ 6 tháng'},{row:12,col:'Rủi ro chính',val:'(trống)',msg:'Dòng 12, cột Rủi ro chính: thiếu dữ liệu bắt buộc.',hint:'Nhập tối thiểu 20 ký tự'},{row:19,col:'Mô tả ngắn',val:'=HYPERLINK("http://…")',msg:'Dòng 19, cột Mô tả ngắn: không chấp nhận công thức.',hint:'Ô bắt đầu bằng = + - @ được xử lý như văn bản — bỏ công thức'},{row:40,col:'Phòng sở hữu',val:outDept,msg:`Dòng 40: phòng ${outDept} ngoài phạm vi nhập của bạn.`,hint:'Chỉ nhập cho phòng được phân quyền'}];
  const dups=[{row:23,val:'CCTG-2026-009',msg:'Dòng 23: mã CCTG-2026-009 đã tồn tại – xử lý theo quy tắc đã chọn.',hint:'Chọn quy tắc trùng mã'}];
  const preview=[]; for(let i=2;i<=49;i++){ if([7,12,19,40,23].includes(i)) continue; preview.push({row:i,name:`${IMP_NAMES[i%IMP_NAMES.length]} ${i%7+1}`,dept}); }
  s.file=file; s.result={batch,total:48,valid:43,errors,dups,preview,dept,sig}; s.step=2; A.rerender();
}
A.actions.s11Next = () => { S.s11.step=Math.min(4,S.s11.step+1); A.rerender(); };
A.actions.s11Back = () => { S.s11.step=Math.max(1,S.s11.step-1); A.rerender(); };
A.actions.s11Cancel = () => { S.s11={...S.s11,step:1,file:null,result:null,err:null,info:'Đã hủy đợt; không tạo dữ liệu.'}; A.rerender(); };
A.actions.s11New = () => { S.s11={step:1,tpl:S.s11.tpl,dept:S.s11.dept,file:null,result:null,rule:'skip',note:'',report:null,err:null,info:null}; A.rerender(); };
A.actions.s11ErrFile = () => { const r=S.s11.result.errors; const csv='﻿Dòng,Cột,Giá trị,Lỗi,Gợi ý\n'+r.map(e=>[e.row,e.col,'"'+e.val.replace(/"/g,'""')+'"','"'+e.msg+'"',e.hint].join(',')).join('\n'); const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})); const a=document.createElement('a'); a.href=url; a.download=S.s11.file.name.replace(/\.xlsx$/i,'')+'_loi.csv'; a.click(); setTimeout(()=>URL.revokeObjectURL(url),1000); };
A.actions.s11Confirm = () => {
  const s=S.s11; const r=s.result; const n=r.valid+(s.rule==='newdraft'?r.dups.length:0); const skipped=s.rule==='skip'?r.dups.length:0;
  const ids=[]; for(let i=0;i<n;i++){ const row=r.preview[i]||{row:23,name:'Chứng chỉ tiền gửi (phiên bản nháp mới)',dept:r.dept}; const id=`${r.batch}-${String(i+1).padStart(2,'0')}`; ids.push(id); DRAFTS.push(A.mkDraft({id,name:row.name,dept:r.dept,type:'capital',groups:[r.dept],short:'Nhập từ Excel — cần rà soát',owner:A.me().name,state:'draft',ver:'v0.1',creator:S.userId,savedOnce:true,savedAt:new Date(CFG.now),noLimit:true,importBatch:r.batch})); }
  S.batches[r.sig]=r.batch; A.log('Nhập Excel',r.batch,'—',`${n} bản nháp`,`${s.file.name} • ${s.note||''}`);
  s.report={batch:r.batch,total:r.total,created:n,errors:r.errors.length,skipped,ids,undone:null,submitted:false}; s.step=5; A.toast(`Đã nhập ${n} bản nháp. Không tự công bố.`,'ok'); A.rerender();
};
A.actions.s11Undo = () => A.confirm('Hoàn tác đợt','Tạo đợt điều chỉnh để hủy các bản nháp của đợt này (không xóa trực tiếp).','Hoàn tác',()=>{ const rp=S.s11.report; let c=0; DRAFTS.forEach(d=>{ if(d.importBatch===rp.batch&&d.state==='draft'){ d.state='cancelled'; c++; } }); rp.undone='ADJ-'+rp.batch.slice(4); A.log('Hoàn tác đợt nhập',rp.batch,`${rp.created} bản nháp`,`Hủy ${c} bản nháp`,rp.undone); A.toast(`Đã hoàn tác bằng đợt điều chỉnh ${rp.undone} (${c} bản nháp).`,'ok'); A.rerender(); },'red');
A.s9x={lotRef,parseQ,fmtQty,newKey,polVal,polFromForm,mkPolF};   // dùng cho chế độ kết nối máy chủ (api-mode.js)
})();
