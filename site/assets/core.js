/* ===== Core: tiện ích, trạng thái, bố cục, điều hướng ===== */
(function(){
const A = window.App = {S:{}, screens:{}, actions:{}, titles:{}};
const S = A.S;

/* ---------- Tiện ích ---------- */
A.esc = s => String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const esc = A.esc;
A.norm = s => String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D').toLowerCase();
A.pad = n => String(n).padStart(2,'0');
A.fmtDate = d => d ? `${A.pad(d.getDate())}/${A.pad(d.getMonth()+1)}/${d.getFullYear()}` : '—';
A.fmtTime = d => d ? `${A.pad(d.getHours())}:${A.pad(d.getMinutes())}` : '';
A.fmtDT = d => d ? `${A.fmtDate(d)} ${A.fmtTime(d)}` : '—';
A.fmtShort = d => d ? `${A.pad(d.getDate())}/${A.pad(d.getMonth()+1)} ${A.fmtTime(d)}` : '—';
A.num = (x,dec=0) => Number(x).toLocaleString('vi-VN',{minimumFractionDigits:dec,maximumFractionDigits:dec});
A.money = x => A.num(Math.round(x),0)+' đồng';
A.toInput = d => d ? `${d.getFullYear()}-${A.pad(d.getMonth()+1)}-${A.pad(d.getDate())}` : '';
A.fromInput = s => { if(!s) return null; const [y,m,dd]=s.split('-').map(Number); return new Date(y,m-1,dd); };
A.toInputDT = d => d ? `${A.toInput(d)}T${A.pad(d.getHours())}:${A.pad(d.getMinutes())}` : '';
A.fromInputDT = s => s ? new Date(s) : null;
A.now = () => CFG.now;
A.today = () => { const n=CFG.now; return new Date(n.getFullYear(),n.getMonth(),n.getDate()); };
A.dayEnd = d => new Date(d.getFullYear(),d.getMonth(),d.getDate(),23,59,59);
A.uid = (p) => p+'-'+Math.random().toString(36).slice(2,7);
A.byId = (list,id) => list.find(x=>x.id===id);
A.user = id => USERS.find(u=>u.id===id);
A.uname = id => (A.user(id)||{name:id}).name;
A.hoursSince = d => (CFG.now - d)/36e5;
A.workDaysBetween = (a,b) => { let n=0; const c=new Date(a.getFullYear(),a.getMonth(),a.getDate()); const e=new Date(b.getFullYear(),b.getMonth(),b.getDate()); while(c<e){ c.setDate(c.getDate()+1); const w=c.getDay(); if(w!==0&&w!==6) n++; } return n; };

/* ---------- Biểu tượng ---------- */
const ICONS = {
 layers:'<path d="M12 3 3 8l9 5 9-5-9-5Z"/><path d="m3 13 9 5 9-5"/><path d="m3 17.5 9 5 9-5" opacity=".5"/>',
 home:'<path d="M3 11 12 3l9 8"/><path d="M5 10v10h14V10"/>',
 grid:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
 coins:'<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6"/><path d="M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6"/>',
 calc:'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 12h2M12 12h2M16 12h0M8 16h2M12 16h2M16 16h0"/>',
 box:'<path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5v-9Z"/><path d="M3 7.5 12 12l9-4.5M12 12v9"/>',
 check:'<path d="m5 12 5 5 9-10"/>',
 inbox:'<path d="M4 13 6 5h12l2 8"/><path d="M4 13v6h16v-6h-5l-1 2h-4l-1-2H4Z"/>',
 book:'<path d="M4 5c3-1 6-1 8 1 2-2 5-2 8-1v13c-3-1-6-1-8 1-2-2-5-2-8-1V5Z"/><path d="M12 6v13"/>',
 policy:'<path d="M7 3h8l4 4v14H7V3Z"/><path d="M15 3v4h4M10 12h6M10 16h6"/>',
 upload:'<path d="M12 16V4m0 0 4 4m-4-4L8 8"/><path d="M4 16v4h16v-4"/>',
 report:'<path d="M5 21V10M12 21V4M19 21v-8"/>',
 users:'<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.4"/><path d="M16 14c3 0 5 2 5 5"/>',
 bell:'<path d="M6 17V11a6 6 0 1 1 12 0v6l2 2H4l2-2Z"/><path d="M10 21h4"/>',
 search:'<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
 chart:'<path d="M4 20V4"/><path d="M4 20h16"/><path d="m7 15 4-5 3 3 5-7"/>',
 building:'<path d="M5 21V5l9-2v18"/><path d="M14 9h5v12"/><path d="M8 8h3M8 12h3M8 16h3"/>',
 cap:'<path d="m3 9 9-5 9 5-9 5-9-5Z"/><path d="M7 11.5V16c0 1.5 2.2 3 5 3s5-1.5 5-3v-4.5"/>',
 doc:'<path d="M7 3h8l4 4v14H7V3Z"/><path d="M15 3v4h4"/>',
 shield:'<path d="M12 3 5 6v6c0 4.5 3 7.5 7 9 4-1.5 7-4.5 7-9V6l-7-3Z"/><path d="m9 12 2 2 4-4"/>',
 mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
 lock:'<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
 eye:'<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
 info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',
 cog:'<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>',
 tag:'<path d="M3 12V4h8l10 10-8 8L3 12Z"/><circle cx="7.5" cy="8.5" r="1.3"/>',
 gift:'<rect x="3" y="9" width="18" height="4" rx="1"/><path d="M5 13v8h14v-8M12 9v12M12 9c-3 0-4-4-1-4 2 0 1 4 1 4Zm0 0c3 0 4-4 1-4-2 0-1 4-1 4Z"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
 book2:'<path d="M5 4h12a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2V4Z"/><path d="M5 18a2 2 0 0 1 2-2h12"/>'
};
A.icon = (n,sz=18) => `<svg class="ni" width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[n]||''}</svg>`;
A.logo = () => `<div class="logo"><b>VBSE<i></i></b><span>Chứng khoán</span></div>`;

/* ---------- Toast, modal ---------- */
A.toast = (msg,kind='') => {
  let box = document.querySelector('.toasts'); if(!box){ box=document.createElement('div'); box.className='toasts'; document.body.appendChild(box); }
  const t=document.createElement('div'); t.className='toast '+kind; t.textContent=msg; box.appendChild(t); setTimeout(()=>t.remove(), kind==='err'?6500:4200);
};
A.modal = ({title,body,foot,wide,onClose}) => {
  A.closeModal();
  const o=document.createElement('div'); o.className='overlay'; o.id='modal-ov';
  o.innerHTML=`<div class="modal ${wide?'wide':''}" role="dialog" aria-modal="true"><div class="mh"><h3>${title}</h3><button class="x-btn" data-act="closeModal" aria-label="Đóng">×</button></div><div class="mb">${body}</div>${foot?`<div class="mf">${foot}</div>`:''}</div>`;
  o.addEventListener('mousedown',e=>{ if(e.target===o) A.closeModal(); });
  document.body.appendChild(o); A._onClose=onClose;
};
A.closeModal = () => { const o=document.getElementById('modal-ov'); if(o){o.remove(); if(A._onClose){const f=A._onClose;A._onClose=null;f();}} };
A.confirm = (title,msg,okLabel,cb,kind='') => {
  A.modal({title,body:`<p style="margin:0">${msg}</p>`,foot:`<button class="btn sec" data-act="closeModal">Hủy</button><button class="btn ${kind}" id="confirm-ok">${okLabel}</button>`});
  document.getElementById('confirm-ok').onclick=()=>{A.closeModal();cb();};
};

/* ---------- Phân quyền ---------- */
A.me = () => USERS.find(u=>u.id===S.userId);
A.hasRole = (...r) => { const u=A.me(); return !!u && r.some(x=>u.roles.includes(x)); };
A.perm = k => { const u=A.me(); return !!u && !!u.perms[k]; };
A.inScope = dept => { const u=A.me(); return !!u && (u.scope.includes(dept)); };
A.canSeeCommission = () => A.perm('commission') && !A.hasRole('it');
A.canSeeStockDetail = () => true; // tổng hợp tồn khả dụng hiển thị cho người xem được sản phẩm (nguồn hàng chi tiết theo lô cần quyền, xem SCR04)
A.canSee = {
  scr02:()=>!A.hasRole('it'), scr03:()=>!A.hasRole('it'), scr04:()=>!A.hasRole('it'), scr05:()=>!A.hasRole('it'),
  scr06:()=>A.canSeeCommission(),
  scr07:()=>A.hasRole('entry','lead'),
  scr08:()=>A.hasRole('entry','checker','approver'),
  scr09:()=>A.hasRole('stock','checker','approver','lead')||A.perm('reserve'),
  scr10:()=>A.hasRole('checker','approver','lead')||A.perm('policyAuthor'),
  scr11:()=>A.perm('import'),
  scr12:()=>A.hasRole('checker','approver','lead','it','stock')||A.perm('report'),
  scr13:()=>A.hasRole('it','lead'),
  scr14:()=>true, lib:()=>true
};
A.productVisible = p => {
  const u=A.me(); if(!u) return false;
  if(p.nodist && !A.perm('proprietary')) return false;                         // SCR02-BR05
  if(p.state==='draft'||p.state==='checking'||p.state==='returned'){ return A.inScope(p.dept)&&A.hasRole('entry','checker','approver'); }
  return true;
};

/* ---------- Trạng thái sản phẩm (3 chiều tách biệt — mục 5.3) ---------- */
A.pStates = p => {
  const n=CFG.now;
  const appr = {draft:['Nháp','gray'],checking:['Chờ kiểm tra','amber'],returned:['Yêu cầu sửa','amber'],approving:['Chờ duyệt','amber'],approved:['Đã duyệt chờ hiệu lực','blue'],published:['Đang công bố','green'],expired:['Hết hiệu lực','gray']}[p.state]||['—','gray'];
  let dist;
  if(p.nodist) dist=['Không phân phối','gray'];
  else if(p.state!=='published') dist=['Chưa mở bán','gray'];
  else if(p.distOverride==='paused') dist=['Tạm dừng','red'];
  else if(p.open>n) dist=['Chưa mở bán','gray'];
  else if(p.close && A.dayEnd(p.close)<n) dist=['Đóng bán','gray'];
  else dist=['Đang bán','green'];
  const cap=A.stockInfo(p);
  return {appr:{t:appr[0],c:appr[1]}, dist:{t:dist[0],c:dist[1],k:dist[0]}, stock:cap};
};
A.isSelling = p => A.pStates(p).dist.k==='Đang bán';
A.stockInfo = p => {
  if(p.noLimit||p.nodist) return {k:'na',t:p.liquidityText||'Không áp dụng',label:'Không áp dụng',c:'gray',avail:null,unit:null,updated:null,stale:false};
  if(!p.lots.length) return {k:'unknown',t:'Chưa cập nhật',label:'Chưa cập nhật',c:'gray',avail:null,unit:null,updated:null,stale:false};
  const units=[...new Set(p.lots.map(l=>l.unit))]; const unit=units[0];
  const avail=p.lots.reduce((s,l)=>s+A.lotAvail(l),0);
  const updated=p.lots.reduce((m,l)=>l.updated<m?l.updated:m,p.lots[0].updated);
  const stale=A.hoursSince(updated)>CFG.staleHours;
  if(stale) return {k:'stale',t:A.num(avail,UNITS[unit].dec)+' '+unit,label:'Quá hạn cập nhật',c:'red',avail,unit,updated,stale:true};
  if(avail<=0) return {k:'out',t:'Hết hàng',label:'Hết hàng',c:'red',avail:0,unit,updated,stale:false};
  return {k:'ok',t:A.num(avail,UNITS[unit].dec)+' '+unit,label:'Còn nguồn hàng',c:'green',avail,unit,updated,stale:false};
};
/* BR01 — khả dụng = hạn mức duyệt − phân phối thuần − giữ chỗ đang hiệu lực (điều chỉnh đã nằm trong hạn mức) */
A.lotAvail = l => l.limit - l.dist - l.hold;
A.chip = (t,c) => `<span class="chip ${c}">${esc(t)}</span>`;
A.deptChip = id => { const d=DEPTS[id]; return d?`<span class="chip ${d.chip}">${A.icon(d.icon,13)}${esc(d.name)}</span>`:''; };
A.incentiveShown = p => p.incentive && (!p.incentiveUntil || A.dayEnd(p.incentiveUntil)>=CFG.now);   // SCR03-BR04
A.incentiveText = p => p.incentive + (p.incentiveUntil?` (đến ${A.fmtDate(p.incentiveUntil)})`:'');
A.prod = id => PRODUCTS.find(p=>p.id===id);

/* ---------- Nhật ký & thông báo ---------- */
A.log = (a,obj,before,after,basis) => { AUDIT.unshift({t:new Date(CFG.now),u:S.userId,a,obj,before:before||'—',after:after||'—',basis:basis||''}); };
A.usersBy = (role,dept) => USERS.filter(u=>u.status==='active'&&u.roles.includes(role)&&(!dept||u.scope.includes(dept)));
A.notify = ({type='system',urgent=false,title,body,route,to}) => {
  const uniq=[...new Set(to)].filter(x=>x && x!==S.userId);          // SCR14-BR02: mỗi người một thông báo
  if(!uniq.length) return;
  NOTIFS.unshift({id:A.uid('n'),type,urgent,title,body,route,at:new Date(CFG.now),to:uniq});
};
A.myNotifs = () => { const rd=(S.read||(S.read={})); return NOTIFS.filter(n=>n.to.includes(S.userId)).map(n=>({...n,read:!!(rd[S.userId+n.id])})).sort((a,b)=>(b.urgent-a.urgent)||(b.at-a.at)); };
A.unread = () => A.myNotifs().filter(n=>!n.read).length;
A.pendingApprovals = () => A.myQueue().length;
A.myQueue = () => DOSSIERS.filter(x=>A.canProcess(x));
A.canProcess = x => {
  const u=A.me(); if(!u) return false;
  if(x.by===u.id) return false;
  if(x.step==='checking') return A.hasRole('checker') && u.scope.includes(x.dept);
  if(x.step==='approving') return A.hasRole('approver') && u.scope.includes(x.dept);
  return false;
};

/* ---------- Đặc tả URD (ngăn kéo) ---------- */
A.specAC = () => { try{ return JSON.parse(localStorage.getItem('ph_ac')||'{}'); }catch(e){ return S._ac||{}; } };
A.setSpecAC = (k,v) => { const m=A.specAC(); if(v) m[k]=1; else delete m[k]; S._ac=m; try{ localStorage.setItem('ph_ac',JSON.stringify(m)); }catch(e){} };
function specTable(rows){
  if(!rows||!rows.length) return '';
  const lvl = c => ({'Chặn':'lvl-block','Chặn khi gửi':'lvl-block','Chặn khi lưu':'lvl-block','Cảnh báo':'lvl-warn','Thông tin':'lvl-info','Lỗi dòng':'lvl-block'}[c]||'');
  return `<div class="tbl-wrap"><table class="t"><thead><tr>${rows[0].map(c=>`<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows.slice(1).map(r=>`<tr>${r.map(c=>`<td class="${lvl(c)}">${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
A.specHtml = sc => {
  const info=sc.info?`<div class="tbl-wrap">${specTable(sc.info)}</div>`:'';
  const ac=A.specAC();
  const sec = s => {
    const isAC=/Tiêu chí nghiệm thu/.test(s.h);
    let h=`<h4>${esc(s.h)}</h4>`;
    for(const b of s.blocks){
      if(b.k==='p') h+=`<p>${esc(b.t)}</p>`;
      else if(isAC){
        const rows=b.rows; const done=rows.slice(1).filter(r=>ac[r[0]]).length;
        h+=`<p class="small muted">Đã kiểm thử: <b>${done}/${rows.length-1}</b> tiêu chí (đánh dấu ở cột đầu — lưu trên trình duyệt này)</p>`;
        h+=`<div class="tbl-wrap"><table class="t"><thead><tr><th>✓</th>${rows[0].map(c=>`<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows.slice(1).map(r=>`<tr><td><input type="checkbox" data-actchange="specAC" data-k="${esc(r[0])}" ${ac[r[0]]?'checked':''}></td>${r.map(c=>`<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
      } else h+=specTable(b.rows);
    }
    for(const sub of s.subs){ h+=`<h5>${esc(sub.h)}</h5>`+sub.blocks.map(b=>b.k==='p'?`<p>${esc(b.t)}</p>`:specTable(b.rows)).join(''); }
    return h;
  };
  return `${info}${sc.sections.map(sec).join('')}${sc.note?`<div class="msg info" style="margin-top:14px">${A.icon('info',16)}<div>${esc(sc.note)}</div></div>`:''}`;
};
A.openSpec = id => {
  const sc=SPEC.screens.find(s=>s.id===id); if(!sc) return;
  closeDrawer();
  const dr=document.createElement('div'); dr.id='drawer'; dr.innerHTML=`<div class="overlay" style="justify-content:flex-end;padding:0;z-index:105" data-act="closeDrawer"></div><aside class="drawer" role="dialog" aria-label="Đặc tả URD"><div class="dh"><div style="flex:1"><div class="xs" style="opacity:.8">ĐẶC TẢ URD V3.0 • Mục ${esc(sc.no)} • khung 7 mục (Hình 1.1)</div><h3>${esc(sc.id)} — ${esc(sc.title)}</h3></div><button class="x-btn" data-act="closeDrawer" aria-label="Đóng">×</button></div><div class="db">${A.specHtml(sc)}</div></aside>`;
  document.body.appendChild(dr);
};
function closeDrawer(){ const d=document.getElementById('drawer'); if(d) d.remove(); }
A.actions.closeDrawer = closeDrawer;
A.actions.closeModal = A.closeModal;
A.actions.openSpec = el => A.openSpec(el.dataset.id);
A.actionsChange = {specAC:(el)=>{ A.setSpecAC(el.dataset.k, el.checked); const dr=document.querySelector('#drawer .db'); const sc=SPEC.screens.find(s=>s.id===A._specId); }};

/* ---------- Điều hướng ---------- */
// Điều hướng bằng hash để mở lại được màn hình và đối tượng từ một liên kết. Kiểm tra dữ liệu đang sửa
// trước khi rời màn hình.
A.go = (screen, arg, opts={}) => {
  if(S.dirty && !opts.force && S.dirtyScreen && screen!==S.dirtyScreen){
    A.modal({title:'Thay đổi chưa lưu',body:`<div class="msg warn" style="margin:0">${A.icon('info',16)}<div>Bạn có thay đổi chưa lưu. Rời trang?</div></div>`,foot:`<button class="btn sec" data-act="closeModal">Ở lại</button><button class="btn red" id="leave-ok">Rời trang</button>`});
    document.getElementById('leave-ok').onclick=()=>{A.closeModal(); S.dirty=false; A.go(screen,arg,{force:true});};
    return;
  }
  S.dirty=false;
  location.hash = '#/'+screen+(arg?'/'+encodeURIComponent(arg):'');
};
A.route = () => {
  const m=(location.hash||'').match(/^#\/([a-z0-9]+)(?:\/(.+))?$/);
  return {screen:m?m[1]:null, arg:m&&m[2]?decodeURIComponent(m[2]):null};
};

const NAV = [
 {label:'TRA CỨU',items:[['scr02','home','Tổng quan'],['scr03','grid','Danh mục sản phẩm'],['scr05','coins','Hoa hồng & nguồn hàng'],['scr06','calc','Tính hoa hồng dự kiến']]},
 {label:'QUẢN TRỊ NGHIỆP VỤ',items:[['scr07','box','Sản phẩm của phòng'],['scr08','inbox','Phê duyệt'],['scr09','book','Sổ nguồn hàng'],['scr10','policy','Chính sách hoa hồng'],['scr11','upload','Nhập dữ liệu']]},
 {label:'GIÁM SÁT',items:[['scr12','report','Báo cáo & nhật ký'],['scr13','users','Người dùng & phân quyền'],['scr14','bell','Trung tâm thông báo']]},
 {label:'TÀI LIỆU',items:[['lib','doc','Thư viện URD']]}
];
A.landing = () => A.hasRole('it') ? 'scr13' : 'scr02';

// Chọn trang đăng nhập hoặc bố cục sau đăng nhập, rồi dựng menu và màn hình theo quyền của tài khoản hiện
// tại.
A.render = () => {
  const root=document.getElementById('app');
  const r=A.route();
  if(!S.userId){ root.innerHTML=A.screens.scr01.render(); A.screens.scr01.mount&&A.screens.scr01.mount(); return; }
  let sc=r.screen; if(!sc||!A.screens[sc]) sc=A.landing();
  if(!A.canSee[sc]()){ sc=A.landing(); }
  S.cur=sc; S.arg=r.arg;
  const scr=A.screens[sc];
  const meta=scr.meta?scr.meta(r.arg):{title:A.titles[sc]||sc,sub:''};
  const activeNav = meta.nav||sc;
  const me=A.me(); const unread=A.unread(); const q=A.pendingApprovals();
  const nav=NAV.map(g=>{
    const its=g.items.filter(([id])=>A.canSee[id]());
    if(!its.length) return '';
    return `<div class="nav-group"><div class="nav-label">${g.label}</div>${its.map(([id,ic,lb])=>`<button class="nav-item ${activeNav===id?'active':''}" data-act="nav" data-to="${id}">${A.icon(ic)}<span>${lb}</span>${id==='scr08'&&q?`<span class="badge">${q}</span>`:''}${id==='scr14'&&unread?`<span class="badge">${unread}</span>`:''}</button>`).join('')}</div>`;
  }).join('');
  const specId = scr.specId || sc.toUpperCase();
  A._specId=specId;
  root.innerHTML=`
  <aside class="sidebar">
    <div class="brand"><div class="ic">${A.icon('layers',20)}</div><div><b>Product Hub</b><span>Cross-selling nội bộ VBSE</span></div></div>
    ${nav}
    <div class="userbox">
      <b>${esc(me.name)}</b><span class="muted">${esc(me.title)} • ${esc(DEPTS[me.dept]?DEPTS[me.dept].name:me.dept==='KS'?'Kiểm soát':'IT')}</span>
      ${(!A.live||A.demo)?`<div class="row"><select id="role-switch" data-change="switchUser" aria-label="Đổi tài khoản demo">${DEMO_LOGINS.filter(id=>A.user(id)&&A.user(id).roles[0]).map(id=>`<option value="${id}" ${id===me.id?'selected':''}>${esc(A.user(id).name)} — ${esc(ROLES[A.user(id).roles[0]].name)}</option>`).join('')}</select></div>`:''}
      <div class="row small muted" style="justify-content:space-between;align-items:center"><span title="${(!A.live||A.demo)?'Đồng hồ demo — khớp dữ liệu mockup URD':'Giờ hệ thống'}">⏱ ${A.fmtDT(CFG.now)}</span>${(!A.live||A.demo)?`<button class="btn sec sm" data-act="advClock" title="Tua đồng hồ demo +1 ngày (kích hoạt hết hạn giữ chỗ, quá hạn cập nhật…)">+1 ngày</button>`:''}</div>
      ${A.live&&A.demo?`<div class="row"><a href="#" class="xs muted" data-act="simIdleWarn">Demo (AC05): mô phỏng cảnh báo sắp hết phiên</a></div>`:''}
      <div class="row">${A.mode==='managed'?'<button class="btn ghost sm" data-act="changePassword">Đổi mật khẩu</button>':''}<button class="btn ghost sm" data-act="logout">Đăng xuất</button></div>
    </div>
  </aside>
  <main class="main" id="main">
    <div class="topbar">
      <div class="ttl"><h1>${esc(meta.title)}</h1><div class="sub">${meta.sub||''}</div></div>
      <div class="tools">
        ${specId&&SPEC.screens.find(s=>s.id===specId)?`<button class="pill-btn spec" data-act="openSpec" data-id="${specId}" title="Xem đặc tả 7 mục của màn hình trong URD">Đặc tả ${specId} ▸</button>`:''}
        ${(!A.live||A.demo)?`<span class="pill-btn gray">DỮ LIỆU MINH HỌA</span>`:""}
        <button class="bell" data-act="toggleBell" aria-label="Thông báo">${A.icon('bell',18)}${unread?`<span class="cnt">${unread}</span>`:''}</button>
        ${A.logo()}
      </div>
    </div>
    <div class="content" id="content">${scr.render(r.arg)}</div>
    <div id="bell-host"></div>
  </main>`;
  if(scr.mount) scr.mount(r.arg);
  if(S.bellOpen) A.drawBell();
  document.getElementById('main').scrollTop = A._keepScroll||0; A._keepScroll=0;
};
A.rerender = (keepScroll=true) => { const m=document.getElementById('main'); if(keepScroll&&m) A._keepScroll=m.scrollTop; A.render(); };

/* ---------- Chuông thông báo ---------- */
A.drawBell = () => {
  const host=document.getElementById('bell-host'); if(!host) return;
  const list=A.myNotifs().slice(0,7);
  host.innerHTML=`<div class="notif-pop"><div class="nh"><b style="flex:1">Thông báo</b><button class="btn ghost sm" data-act="readAll">Đánh dấu tất cả đã đọc</button></div><div class="nl">${list.length?list.map(n=>`<div class="nrow ${n.read?'read':''}" data-act="openNotif" data-id="${n.id}"><span class="dot"></span><div style="flex:1"><div style="font-weight:600">${n.urgent?'<span class="chip red" style="margin-right:6px">Khẩn</span>':''}${esc(n.title)}</div><div class="small muted">${esc(n.body)}</div><div class="xs muted">${A.fmtShort(n.at)}</div></div></div>`).join(''):'<div class="empty">Bạn không có thông báo mới.</div>'}</div><div style="padding:10px 16px;border-top:1px solid var(--line)"><button class="btn sec sm" data-act="nav" data-to="scr14">Mở Trung tâm thông báo</button></div></div>`;
};
A.actions.toggleBell = () => { S.bellOpen=!S.bellOpen; if(S.bellOpen) A.drawBell(); else document.getElementById('bell-host').innerHTML=''; };

/* ---------- Hành động chung ---------- */
A.actions.nav = el => { S.bellOpen=false; A.go(el.dataset.to, el.dataset.arg||null); };
A.actions.logout = () => { A.log('Đăng xuất','Phiên làm việc'); S.userId=null; S.bellOpen=false; location.hash=''; A.render(); };
A.actions.advClock = () => {
  CFG.now=new Date(CFG.now.getTime()+864e5);
  let n=0;
  RESERVATIONS.forEach(r=>{ if(r.status==='holding' && r.expires<CFG.now){ r.status='expired'; const p=A.prod(r.pid); const l=p&&p.lots.find(x=>x.id===r.lot); if(l){ l.hold=Math.max(0,+(l.hold-r.qty).toFixed(3)); } n++; A.notify({type:'stock',title:'Phiếu giữ chỗ đã hết hạn',body:`${r.id} (${r.pid} / ${r.lot}) được giải phóng ${A.num(r.qty,1)} ${r.unit}.`,route:['scr09',null],to:[r.by,r.lead]}); A.log('Hết hạn giữ chỗ',r.id,'Đang giữ','Hết hạn','Tác vụ định kỳ (SCR09-BR06)'); } });
  if(A.tick) A.tick();
  A.toast(`Đồng hồ demo: ${A.fmtDT(CFG.now)}`+(n?` • ${n} phiếu giữ chỗ hết hạn, đã tự giải phóng 1 lần`:''), n?'ok':'');
  A.rerender();
};
A.actions.readAll = () => { A.myNotifs().forEach(n=>{ S.read[S.userId+n.id]=1; }); A.rerender(); };
A.actions.openNotif = el => A.openNotif(el.dataset.id);
A.openNotif = id => {
  const n=NOTIFS.find(x=>x.id===id); if(!n) return;
  S.read[S.userId+n.id]=1; S.bellOpen=false;
  const [sc,arg]=n.route||[];
  let ok=true, msg='';
  if(sc&&!A.canSee[sc]()){ ok=false; msg='Bạn không còn quyền xem nội dung này.'; }                       // SCR14-V01
  if(ok && sc==='scr04'){ const p=A.prod(arg); if(!p){ ok=false; msg='Nội dung không còn tồn tại.'; } else if(!A.productVisible(p)){ ok=false; msg='Bạn không còn quyền xem nội dung này.'; } }  // V02
  if(!ok){ A.toast(msg,'err'); A.rerender(); return; }
  A.go(sc,arg);
};
A.actions.switchUser = el => { S.userId=el.value; S.bellOpen=false; S.draft=null; S.dirty=false; A.log('Đăng nhập (đổi tài khoản demo)','Phiên làm việc'); const sc=A.route().screen; if(!sc||!A.canSee[sc]||!A.canSee[sc]()) location.hash='#/'+A.landing(); A.render(); };

/* ---------- Gắn sự kiện chung ---------- */
document.addEventListener('click',e=>{
  const el=e.target.closest('[data-act]'); if(!el) return;
  if(el.tagName==='A') e.preventDefault();
  const f=A.actions[el.dataset.act]; if(f){ f(el,e); }
});
document.addEventListener('change',e=>{
  const el=e.target.closest('[data-change]'); if(el){ const f=A.actions[el.dataset.change]; if(f) f(el,e); }
  const c=e.target.closest('[data-actchange]'); if(c){ const f=A.actionsChange[c.dataset.actchange]; if(f) f(c,e); }
});
// Tự phân tách hàng nghìn/thập phân khi gõ số (data-fmt="thousand"): "." ngăn cách nghìn, "," là thập phân (quy ước VN)
A.liveFormatNumber = el => {
  const before=el.value, selStart=el.selectionStart ?? before.length;
  const digitsBefore=before.slice(0,selStart).replace(/[^\d]/g,'').length;
  let v=before.replace(/[^\d,]/g,''); const firstComma=v.indexOf(',');
  if(firstComma!==-1) v=v.slice(0,firstComma+1)+v.slice(firstComma+1).replace(/,/g,'');
  let [intPart,decPart]=v.split(','); intPart=intPart.replace(/^0+(?=\d)/,'');
  const grouped=intPart.replace(/\B(?=(\d{3})+(?!\d))/g,'.');
  const next=decPart!==undefined?grouped+','+decPart:grouped;
  if(next===before) return; el.value=next;
  let count=0,pos=next.length;
  if(digitsBefore===0) pos=0; else for(let i=0;i<next.length;i++){ if(/\d/.test(next[i])){ count++; if(count===digitsBefore){ pos=i+1; break; } } }
  el.setSelectionRange(pos,pos);
};
document.addEventListener('input',e=>{ const el=e.target.closest('[data-fmt="thousand"]'); if(el) A.liveFormatNumber(el); });
document.addEventListener('keydown',e=>{ if(e.key==='Escape'){ A.closeModal(); closeDrawer(); } });
document.addEventListener('click',e=>{ if(S.bellOpen && !e.target.closest('.notif-pop') && !e.target.closest('.bell')){ S.bellOpen=false; const h=document.getElementById('bell-host'); if(h) h.innerHTML=''; } },true);
window.addEventListener('hashchange',()=>{ if(!S.noRoute) A.render(); });
window.addEventListener('beforeunload',e=>{ if(S.dirty){ e.preventDefault(); e.returnValue=''; } });
})();
