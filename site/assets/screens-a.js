/* ===== SCR01–SCR06: Đăng nhập, Tổng quan, Danh mục, Chi tiết, Hoa hồng & nguồn hàng, Công cụ tính ===== */
(function(){
const A=window.App, S=A.S, esc=A.esc;
USERS.push({id:'u13',hr:'NS0501',name:'Trần Văn X',email:'x.tran@vbse.demo',dept:'MG',roles:[],scope:[],title:'Chưa được phân quyền',status:'active',perms:{}});
USER_ROLES.u13=[];
CFG.blockStale=true; // SCR09-V06: chặn giữ chỗ mới khi lô quá hạn cập nhật

/* ================= SCR01 ================= */
A.fails = {};
A.screens.scr01 = {
 render(){
  const e=S.loginErr; const li=S.loginInfo;
  const depts=['KDV','TVTCDN','MG','DT','TD'];
  return `<div class="login">
   <div class="l"><span class="demo">BẢN THIẾT KẾ MINH HỌA</span>
     <h2>Không gian quản trị sản phẩm</h2><div class="tag">Một nguồn dữ liệu. Năm phòng nghiệp vụ.</div>
     <div class="dl-list">${depts.map(id=>`<div><span class="ic" style="color:var(--navy)">${A.icon(DEPTS[id].icon,20)}</span>${esc(DEPTS[id].name)}</div>`).join('')}</div>
     <div class="foot">Mỗi phòng quản lý sản phẩm của mình <span style="color:var(--red)">●</span> Nội dung được duyệt trước khi công bố</div>
   </div>
   <div class="r">${A.logo()}
    <div class="box" role="form" aria-label="Đăng nhập quản trị">
      <h3>Đăng nhập quản trị</h3><div class="sub">Dành cho cán bộ được phân quyền.</div>
      ${e?`<div class="msg ${e.lvl||'block'}" role="alert">${esc(e.msg)}</div>`:''}
      ${li?`<div class="msg info">${A.icon('info',16)}<div>${esc(li)}</div></div>`:''}
      <div class="fld ${S.loginField==='email'?'invalid':''}"><label class="f" for="lg-email">Email công việc <span class="req">*</span></label><input id="lg-email" type="text" maxlength="100" placeholder="ten@congty.vn" value="${esc(S.loginEmail||'')}" autocomplete="username"></div>
      <div class="fld ${S.loginField==='pw'?'invalid':''}"><label class="f" for="lg-pw">Mật khẩu <span class="req">*</span></label><div class="pw"><input id="lg-pw" type="password" placeholder="••••••••" autocomplete="current-password" value="${esc(S.loginPw||'')}"><button type="button" data-act="togglePw" aria-label="Hiện hoặc ẩn mật khẩu">${A.icon('eye',18)}</button></div></div>
      <div class="inl" style="justify-content:space-between;margin-bottom:14px"><label class="inl small"><input type="checkbox" id="lg-rem"> Ghi nhớ đăng nhập</label><a href="#" data-act="${A.mode==='managed'?'forgotManaged':'forgot'}" class="small">Quên mật khẩu?</a></div>
      <button class="btn" style="width:100%" data-act="login" id="lg-btn">Đăng nhập</button>
      ${A.mode==='managed'?'':`<button class="btn sec" style="width:100%;margin-top:10px" data-act="sso">${A.icon('shield',17)} Đăng nhập SSO</button>`}
      <div class="small muted" style="margin-top:14px;padding-top:12px;border-top:1px solid var(--line);display:flex;gap:8px">${A.icon('info',16)}<span>Phòng nghiệp vụ và quyền truy cập được gán theo tài khoản.</span></div>
      <div class="quick"><div class="small"><b>Đăng nhập nhanh (demo)</b> — mật khẩu: <span class="mono">Demo@123</span></div>
        <div class="q">${DEMO_LOGINS.concat(['u13','u12']).filter(id=>A.user(id)).map(id=>`<button type="button" data-act="quick" data-id="${id}" title="${esc(A.user(id).title)}">${esc(A.user(id).name)} • ${esc(A.user(id).roles[0]?ROLES[A.user(id).roles[0]].name:'chưa phân quyền')}</button>`).join('')}</div>
        <label class="inl small" style="margin-top:8px"><input type="checkbox" id="lg-ssofail"> Giả lập lỗi dịch vụ SSO (SCR01-V07)</label>
      </div>
    </div></div></div>`;
 },
 mount(){ const f=()=>{ if(document.getElementById('lg-pw')) document.getElementById('lg-pw').addEventListener('keydown',e=>{ if(e.key==='Enter') A.actions.login(); }); if(document.getElementById('lg-email')) document.getElementById('lg-email').addEventListener('keydown',e=>{ if(e.key==='Enter') A.actions.login(); }); }; f(); }
};
const loginAs = u => { S.userId=u.id; S.loginErr=null; S.loginInfo=null; S.loginField=null; S.loginPw=''; S.draft=null; A.log('Đăng nhập thành công','Phiên làm việc'); const cur=A.route().screen; if(!cur||!A.canSee[cur]||!A.canSee[cur]()) location.hash='#/'+A.landing(); A.render(); };
const setLoginErr = (msg,field,lvl) => { S.loginErr={msg,lvl}; S.loginField=field||null; S.loginEmail=document.getElementById('lg-email').value; S.loginPw=''; A.render(); };
A.actions.togglePw = () => { const i=document.getElementById('lg-pw'); i.type=i.type==='password'?'text':'password'; };
A.actions.forgot = () => A.modal({title:'Quên mật khẩu',body:`<div class="fld"><label class="f">Email công việc</label><input type="text" id="fg-email" placeholder="ten@congty.vn"></div><div class="hint small muted">Chỉ áp dụng cho tài khoản nội bộ. Đường dẫn đặt lại dùng một lần, có hạn.</div>`,foot:`<button class="btn sec" data-act="closeModal">Đóng</button><button class="btn" data-act="sendReset">Gửi đường dẫn</button>`});
A.actions.sendReset = () => { const v=document.getElementById('fg-email').value.trim(); if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)){ A.toast('Email không đúng định dạng.','err'); return; } A.closeModal(); A.toast('Nếu email tồn tại, đường dẫn đặt lại mật khẩu (dùng một lần, hạn 30 phút) đã được gửi.','ok'); };
A.actions.quick = el => { const u=A.user(el.dataset.id); document.getElementById('lg-email').value=u.email; document.getElementById('lg-pw').value='Demo@123'; S.ssoUser=u.id; S.loginEmail=u.email; S.loginErr=null; };
A.actions.login = () => {
  const email=document.getElementById('lg-email').value.trim(), pw=document.getElementById('lg-pw').value;
  S.loginEmail=email; S.loginInfo=null;
  if(!email) return setLoginErr('Vui lòng nhập email công việc.','email');                         // V01
  if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return setLoginErr('Email không đúng định dạng.','email');   // V02
  if(!pw) return setLoginErr('Vui lòng nhập mật khẩu.','pw');                                       // V03
  const key=email.toLowerCase(); const now=Date.now(); const f=(A.fails[key]||[]).filter(t=>now-t<15*60*1000); A.fails[key]=f;
  if(f.length>=5) return setLoginErr('Tài khoản tạm khóa do nhập sai nhiều lần. Vui lòng thử lại sau 15 phút hoặc liên hệ IT.');   // V05
  const u=USERS.find(x=>x.email.toLowerCase()===key);
  if(!u||pw!=='Demo@123'||u.status!=='active'){ f.push(now); A.log('Đăng nhập thất bại',email,'—','Thất bại','Không ghi mật khẩu'); return setLoginErr('Email hoặc mật khẩu không đúng.');}   // V04 (cùng thông điệp, không lộ email tồn tại)
  if(!u.roles.length){ S.loginErr=null; S.loginInfo='Tài khoản chưa được phân quyền. Vui lòng liên hệ quản trị hệ thống.'; S.loginPw=''; return A.render(); }   // V06
  loginAs(u);
};
A.actions.sso = () => {
  if(document.getElementById('lg-ssofail').checked) return setLoginErr('Không kết nối được dịch vụ đăng nhập SSO. Vui lòng thử lại sau.');   // V07
  const u=USERS.find(x=>x.id===(S.ssoUser||'u1'));
  if(u.status!=='active'||!u.roles.length){ S.loginErr=null; S.loginInfo='Tài khoản chưa được phân quyền. Vui lòng liên hệ quản trị hệ thống.'; return A.render(); }
  A.toast('Đang chuyển hướng sang dịch vụ SSO VBSE…'); setTimeout(()=>loginAs(u),500);
};

/* ================= SCR02 ================= */
A.visibleProducts = (opts={}) => PRODUCTS.filter(p=>A.productVisible(p) && (opts.drafts || ['published','approved'].includes(p.state)));
A.screens.scr02 = {
 meta:()=>({title:'Tổng quan theo phòng nghiệp vụ',sub:'Hệ sinh thái sản phẩm & cơ hội bán chéo'}),
 render(){
  const list=A.visibleProducts();
  const ids=new Set(list.map(p=>p.id));                                    // BR02: đếm theo mã duy nhất
  const selling=list.filter(p=>A.isSelling(p)).length;
  const deptIds=Object.keys(DEPTS).filter(id=>list.some(p=>p.dept===id));
  const kpi=[['users',deptIds.length,'','Phòng nghiệp vụ',null],['box',ids.size,'','Sản phẩm có quyền xem',null],['shield',selling,'','Đang phân phối','selling'],['tag',ids.size-selling,'','Nội bộ / Đề xuất','other']];
  if(!list.length) return `<div class="msg info">${A.icon('info',16)}<div>Bạn chưa có sản phẩm nào trong phạm vi được xem.</div></div>`;   // V01
  const stale = list.filter(p=>A.stockInfo(p).stale).length;
  const feat = id => { const l=list.filter(p=>p.dept===id&&p.state==='published'); const f=l.filter(p=>p.featured).slice(0,3); return f.length?f:l.slice(0,3); };   // BR04: ≤3 tiêu biểu
  const rows=[...list].filter(p=>p.state==='published').sort((a,b)=>((b.priority?1:0)-(a.priority?1:0))||(b.updated-a.updated)).slice(0,10);   // BR06
  return `
  ${A.cfgStaleWarn?'':''}
  <div class="grid g4">${kpi.map(k=>`<div class="card kpi" data-act="kpi" data-k="${k[4]||''}" ${k[4]?'':'style="cursor:default"'} title="${k[4]?'Mở danh mục với bộ lọc tương ứng':''}"><div class="ico">${A.icon(k[0],20)}</div><div><div class="num">${k[1]}</div><div class="lbl">${k[3]}</div></div></div>`).join('')}</div>
  <div class="small muted right" style="margin:6px 2px 10px">Thời điểm số liệu: ${A.fmtDT(CFG.now)}</div>
  <div class="grid g3">${deptIds.map(id=>{ const dp=DEPTS[id]; const f=feat(id); return `<div class="dept ${dp.cls}"><span class="bgic">${A.icon(dp.icon,84)}</span><h3>${esc(dp.name)}</h3><span class="tag">Phòng nghiệp vụ</span><div class="small">${esc(dp.desc)}</div>${f.length?`<div class="small" style="margin-top:8px"><b>Sản phẩm tiêu biểu</b></div><ul>${f.map(p=>`<li>${esc(p.name)}</li>`).join('')}</ul><button class="btn" data-act="deptGo" data-id="${id}">Xem sản phẩm →</button>`:`<div class="small muted" style="margin:12px 0">Phòng chưa có sản phẩm đang công bố.</div>`}</div>`; }).join('')}</div>
  <div class="sect-title">Sản phẩm nổi bật theo phòng</div>
  <div class="card flush"><div class="tbl-wrap"><table class="t"><thead><tr><th>Sản phẩm</th><th>Phòng nghiệp vụ</th><th>Trạng thái</th><th>Kỳ hạn</th><th>Nguồn hàng còn</th><th>Cập nhật</th></tr></thead><tbody>
   ${rows.map(p=>{ const st=A.pStates(p); const sk=st.stock; return `<tr class="click" data-act="openProd" data-id="${p.id}"><td><b>${esc(p.name)}</b></td><td>${A.deptChip(p.dept)}</td><td>${A.chip(st.dist.t,st.dist.c)}</td><td>${esc(p.termRange?p.term:'Không kỳ hạn')}</td><td>${sk.k==='na'||sk.k==='unknown'?esc(sk.t):esc(sk.t)}</td><td>${sk.updated?(sk.stale?`<span class="chip red">Quá hạn cập nhật</span> <span class="xs muted">${A.fmtShort(sk.updated)}</span>`:`<span class="chip green">${A.fmtShort(sk.updated)}</span>`):'<span class="muted">—</span>'}</td></tr>`; }).join('')}
  </tbody></table></div></div>
  <div class="small muted" style="margin-top:8px">Nguồn hàng luôn kèm đơn vị; giá trị chữ như “Thanh khoản thị trường”, “Không áp dụng” hiển thị nguyên văn, không thay bằng 0.</div>`;
 }
};
A.actions.kpi = el => { const k=el.dataset.k; if(!k) return; S.f3=A.f3Default(); if(k==='selling') S.f3.dist='Đang bán'; else if(k==='other') S.f3.dist='notselling'; A.go('scr03'); };
A.actions.deptGo = el => { S.f3=A.f3Default(); S.f3.depts=[el.dataset.id]; A.go('scr03'); };
A.actions.openProd = el => A.go('scr04',el.dataset.id);

/* ================= SCR03 ================= */
A.f3Default = () => ({q:'',depts:[],term:'all',dist:'active',aud:[],sort:'updated',page:1,withDraft:false});
S.f3 = A.f3Default();
const DIST_OPTS=['Đang bán','Chưa mở bán','Tạm dừng','Đóng bán'];
// Dựng các bộ lọc danh mục từ cấu hình và quyền hiện tại. Giá trị bộ lọc được lưu trong trạng thái màn
// hình để giữ khi vẽ lại.
function f3Filter(){
  const f=S.f3; const q=A.norm(f.q.replace(/[^\p{L}\p{N}\s-]/gu,' ')).trim();     // V03: bỏ ký tự đặc biệt
  let l=A.visibleProducts({drafts:f.withDraft&&A.hasRole('entry')}).filter(p=>p.state==='published'||(f.withDraft&&A.inScope(p.dept)));
  if(q) l=l.filter(p=>A.norm(p.id+' '+p.name).includes(q));
  if(f.depts.length) l=l.filter(p=>p.groups.some(g=>f.depts.includes(g))||f.depts.includes(p.dept));
  if(f.term!=='all'){
    if(f.term==='none') l=l.filter(p=>!p.termRange);
    else { const b=TERM_BUCKETS.find(x=>x.id===f.term); l=l.filter(p=>p.termRange && p.termRange[0]<=b.hi && p.termRange[1]>=b.lo); }   // BR05
  }
  if(f.dist==='notselling') l=l.filter(p=>!A.isSelling(p));
  else if(f.dist==='active') l=l.filter(p=>A.pStates(p).dist.k!=='Đóng bán');   // mặc định: ẩn sản phẩm đã hết hạn bán, đỡ gây nhiễu; chọn "Tất cả" mới hiện lại
  else if(f.dist!=='all') l=l.filter(p=>p.state==='published'&&A.pStates(p).dist.k===f.dist);
  if(f.aud.length) l=l.filter(p=>f.aud.some(a=>p.audience.includes(a)));
  const far=new Date(2100,0,1);
  if(f.sort==='updated') l.sort((a,b)=>b.updated-a.updated);
  else if(f.sort==='closing') l.sort((a,b)=>(a.close||far)-(b.close||far));
  else l.sort((a,b)=>(A.stockInfo(b).avail||-1)-(A.stockInfo(a).avail||-1));
  return l;
}
function pCard(p){
  const st=A.pStates(p), sk=st.stock; const dp=DEPTS[p.dept];
  const showC=A.canSeeCommission()&&p.frame;
  const labels=[]; if(p.state!=='published') labels.push(A.chip(st.appr.t,'gray'));
  labels.push(A.chip(st.dist.t,st.dist.c)); if(sk.k!=='unknown'||true) labels.push(A.chip(sk.label,sk.c==='gray'?'gray':sk.c));
  if(p.priority && p.priorityUntil && A.dayEnd(p.priorityUntil)>=CFG.now) labels.push(A.chip('Ưu tiên phân phối','violet'));    // BR04
  return `<div class="pcard"><div class="top"><div class="pi chip ${dp.chip}" style="border-radius:10px;padding:0;width:38px;height:38px;justify-content:center">${A.icon(dp.icon,20)}</div><div style="flex:1;min-width:0"><h4>${esc(p.name)}</h4><div class="d1">${esc(p.short)}</div></div></div>
   <div class="labels" style="margin:0;justify-content:flex-start">${labels.join('')}</div>
   <div class="kv"><span>🕒</span><span class="k">Kỳ hạn</span><span class="v">${esc(p.termRange?p.term:'Không kỳ hạn')}</span>
    <span>▦</span><span class="k">Khối lượng còn</span><span class="v">${esc(sk.k==='na'?sk.t:sk.k==='unknown'?'Chưa cập nhật':sk.k==='out'?'Hết hàng':sk.t)}${sk.updated?`<div class="xs muted" style="font-weight:400">cập nhật ${A.fmtShort(sk.updated)}</div>`:''}</span>
    ${showC?`<span>％</span><span class="k">Hoa hồng cán bộ</span><span class="v">${esc(p.frame)}</span>`:''}
    ${A.incentiveShown(p)?`<span>🎁</span><span class="k">Ưu đãi NĐT</span><span class="v">${esc(p.incentive)}${p.incentiveUntil?`<div class="xs muted" style="font-weight:400">đến ${A.fmtDate(p.incentiveUntil)}</div>`:''}</span>`:''}
   </div><button class="btn sm" data-act="openProd" data-id="${p.id}">Xem chi tiết →</button></div>`;
}
function f3Results(){
  const l=f3Filter(); const f=S.f3; const shown=l.slice(0,f.page*12);
  const chips=[]; const df=A.f3Default();
  if(f.q) chips.push(['q',`Từ khóa: ${f.q}`]); if(f.depts.length) chips.push(['depts',`Khối: ${f.depts.map(d=>DEPTS[d].name).join(', ')}`]);
  if(f.term!=='all') chips.push(['term',`Kỳ hạn: ${TERM_BUCKETS.find(x=>x.id===f.term).label}`]);
  if(f.dist!==df.dist){ const distLabel={all:'Tất cả (gồm đã hết hạn)',notselling:'Nội bộ / Đề xuất'}[f.dist]||f.dist; chips.push(['dist',`Trạng thái: ${distLabel}`]); }
  if(f.aud.length) chips.push(['aud',`Đối tượng: ${f.aud.join(', ')}`]);
  return `<div class="inl" style="margin:4px 0 12px;flex-wrap:wrap"><b>${l.length} sản phẩm tìm thấy</b>${chips.map(c=>`<span class="chip blue">${esc(c[1])}<span class="x" data-act="f3Clear" data-k="${c[0]}" title="Xóa">×</span></span>`).join('')}</div>
  ${l.length?`<div class="grid g3">${shown.map(pCard).join('')}</div>${shown.length<l.length?`<div style="text-align:center;margin-top:16px"><button class="btn sec" data-act="f3More">Tải thêm (${Math.min(12,l.length-shown.length)} sản phẩm tiếp theo)</button></div>`:''}`
   :`<div class="card empty">Không có sản phẩm phù hợp với điều kiện lọc.<div style="margin-top:12px"><button class="btn sec" data-act="f3Reset">Xóa bộ lọc</button></div></div>`}`;
}
A.screens.scr03 = {
 meta:()=>({title:'Danh mục sản phẩm',sub:'Danh sách đầy đủ các sản phẩm cross-selling, cập nhật nguồn hàng và chính sách ưu đãi'}),
 render(){
  const f=S.f3; const dirty=JSON.stringify(f)!==JSON.stringify(A.f3Default());
  const multi=(key,label,opts,sel)=>`<details class="multi"><summary class="inl" style="list-style:none;cursor:pointer"><div style="width:100%"><label class="f">${label}</label><div style="border:1px solid #c6d2e4;border-radius:9px;padding:9px 11px;background:#fff;display:flex;justify-content:space-between;gap:6px"><span>${sel.length?sel.length+' đã chọn':'Tất cả'}</span><span>▾</span></div></div></summary><div class="pop">${opts.map(o=>`<label><input type="checkbox" data-change="f3Multi" data-key="${key}" value="${esc(o[0])}" ${sel.includes(o[0])?'checked':''}> ${esc(o[1])}</label>`).join('')}</div></details>`;
  return `<div class="filters">
    <div class="search" style="position:relative"><label class="f">Tìm sản phẩm</label><div style="position:relative">${A.icon('search',17)}<input type="text" id="f3-q" maxlength="100" placeholder="Tìm sản phẩm (ví dụ: trái phiếu, chứng chỉ quỹ…)" value="${esc(f.q)}" autocomplete="off" style="padding-left:36px"><div id="f3-sg" class="sugg hidden"></div></div></div>
    ${multi('depts','Khối kinh doanh',Object.values(DEPTS).filter(d=>d.id!=='TD'||A.perm('proprietary')).map(d=>[d.id,d.name]),f.depts)}
    <div><label class="f">Kỳ hạn</label><select data-change="f3Sel" data-key="term">${TERM_BUCKETS.map(b=>`<option value="${b.id}" ${f.term===b.id?'selected':''}>${b.label}</option>`).join('')}</select></div>
    <div><label class="f">Trạng thái phân phối</label><select data-change="f3Sel" data-key="dist"><option value="active" ${f.dist==='active'?'selected':''}>Còn hiệu lực</option><option value="all" ${f.dist==='all'?'selected':''}>Tất cả (gồm đã hết hạn)</option>${DIST_OPTS.map(o=>`<option ${f.dist===o?'selected':''}>${o}</option>`).join('')}<option value="notselling" ${f.dist==='notselling'?'selected':''}>Nội bộ / Đề xuất</option></select></div>
    ${multi('aud','Đối tượng khách hàng',AUDIENCES.map(a=>[a,a]),f.aud)}
    <div><label class="f">Sắp xếp</label><select data-change="f3Sel" data-key="sort"><option value="updated" ${f.sort==='updated'?'selected':''}>Mới cập nhật</option><option value="closing" ${f.sort==='closing'?'selected':''}>Sắp hết hạn bán</option><option value="stock" ${f.sort==='stock'?'selected':''}>Nguồn hàng còn nhiều nhất</option></select></div>
    <div>${dirty?`<button class="btn sec" data-act="f3Reset" style="margin-top:20px">Xóa bộ lọc</button>`:''}</div>
  </div>
  ${A.hasRole('entry')?`<label class="inl small" style="margin-bottom:8px"><input type="checkbox" data-change="f3Draft" ${f.withDraft?'checked':''}> Bao gồm nháp của phòng</label>`:''}
  <div id="f3-res">${f3Results()}</div>`;
 },
 mount(){
  const q=document.getElementById('f3-q'); let tm;
  q.addEventListener('input',()=>{
    clearTimeout(tm); const v=q.value; const sg=document.getElementById('f3-sg');
    if(v.trim().length>=2){ const n=A.norm(v); const m=A.visibleProducts().filter(p=>A.norm(p.id+' '+p.name).includes(n)).slice(0,5); sg.innerHTML=m.map(p=>`<div data-act="f3Sugg" data-v="${esc(p.name)}">${esc(p.name)} <span class="xs muted">${p.id}</span></div>`).join(''); sg.classList.toggle('hidden',!m.length); } else sg.classList.add('hidden');   // V01: <2 ký tự không gợi ý
    tm=setTimeout(()=>{ S.f3.q=v; S.f3.page=1; document.getElementById('f3-res').innerHTML=f3Results(); },300);        // 300 ms ngừng gõ
  });
  q.addEventListener('keydown',e=>{ if(e.key==='Enter'){ clearTimeout(tm); S.f3.q=q.value; S.f3.page=1; document.getElementById('f3-sg').classList.add('hidden'); document.getElementById('f3-res').innerHTML=f3Results(); } });
  q.addEventListener('blur',()=>setTimeout(()=>{ const s=document.getElementById('f3-sg'); if(s) s.classList.add('hidden'); },200));
 }
};
A.actions.f3Sugg = el => { S.f3.q=el.dataset.v; S.f3.page=1; A.rerender(); };
A.actions.f3Sel = el => { S.f3[el.dataset.key]=el.value; S.f3.page=1; A.rerender(); };
A.actions.f3Multi = el => { const k=el.dataset.key; const a=S.f3[k]; if(el.checked) a.push(el.value); else a.splice(a.indexOf(el.value),1); S.f3.page=1; document.getElementById('f3-res').innerHTML=f3Results(); const sm=el.closest('details').querySelector('summary span'); sm.textContent=a.length?a.length+' đã chọn':'Tất cả'; };
A.actions.f3Draft = el => { S.f3.withDraft=el.checked; A.rerender(); };
A.actions.f3Reset = () => { S.f3=A.f3Default(); A.rerender(); };
A.actions.f3More = () => { S.f3.page++; document.getElementById('f3-res').innerHTML=f3Results(); };
A.actions.f3Clear = el => { const k=el.dataset.k; const df=A.f3Default(); S.f3[k]=df[k]; S.f3.page=1; A.rerender(); };

/* ================= SCR04 ================= */
S.t4='info';
A.canDownload = d => d.scan==='ok' && (d.sec!=='restricted' || A.hasRole('entry','checker','approver','lead') || A.perm('restricted'));
function approvalPending(p){ return DOSSIERS.find(x=>x.objType==='product'&&x.objId===p.id&&['checking','approving'].includes(x.step)); }
A.screens.scr04 = {
 meta(id){ const p=A.prod(id); if(!p||!A.productVisible(p)) return {title:'Chi tiết sản phẩm',sub:'',nav:'scr03'}; return {title:'Chi tiết sản phẩm',sub:`${esc(p.name)} • Mã ${p.id} • Phiên bản ${p.version} có hiệu lực từ ${A.fmtDate(p.effective)}`,nav:'scr03'}; },
 render(id){
  const p=A.prod(id);
  if(!p||!A.productVisible(p)) return `<div class="msg block">${A.icon('lock',16)}<div>Bạn không có quyền xem sản phẩm này.</div></div><button class="btn sec" data-act="nav" data-to="scr03">← Về danh mục</button>`;   // V03 — không lộ tên sản phẩm
  const st=A.pStates(p), sk=st.stock; const dp=DEPTS[p.dept];
  const histOK=A.hasRole('entry','checker','approver','lead');
  const showPol=A.canSeeCommission()&&(p.commission||p.policy);
  const tabs=[['info','Thông tin chung'],['risk','Điều kiện & rủi ro'],['stock','Nguồn hàng'],...(showPol?[['pol','Chính sách nội bộ']]:[]),['docs',`Tài liệu (${p.docs.filter(d=>d.sec!=='restricted'||A.canDownload({...d,scan:'ok'})||true).length})`],...(histOK?[['hist','Lịch sử']]:[])];
  if(!tabs.find(t=>t[0]===S.t4)) S.t4='info';
  const pend=approvalPending(p);
  const polObj=A.policyFor(p.id,CFG.now);
  const canReserve=CFG.reserveEnabled&&(A.perm('reserve')||A.hasRole('stock'));
  const resOK=canReserve&&A.isSelling(p)&&p.lots.length&&!(CFG.blockStale&&sk.stale);
  const canPause=A.perm('pause')&&p.state==='published'&&p.distOverride!=='paused'&&!p.nodist;
  const banners=[];
  if(p.distOverride==='paused') banners.push(`<div class="msg warn">${A.icon('info',16)}<div>Sản phẩm đang tạm dừng phân phối từ ${A.fmtDate(p.pausedAt)}. Lý do: ${esc(p.pauseReason||'')}</div></div>`);   // V01
  if(p.state==='expired') banners.push(`<div class="msg info">${A.icon('info',16)}<div>Sản phẩm đã hết hiệu lực, chỉ xem để tham khảo.</div></div>`);   // V02
  if(sk.stale) banners.push(`<div class="msg warn">${A.icon('info',16)}<div>Số liệu nguồn hàng cập nhật lúc ${A.fmtShort(sk.updated)}, đã quá ngưỡng. Liên hệ đầu mối trước khi tư vấn.</div></div>`);   // V04
  if(pend && (A.inScope(p.dept)&&A.hasRole('entry','checker','approver'))) banners.push(`<div class="msg info">${A.icon('info',16)}<div>Có phiên bản mới đang chờ xử lý: hồ sơ <b>${pend.id}</b> (${esc(pend.type)}) — nhãn “Chờ ${pend.step==='checking'?'kiểm tra':'duyệt'}”. Bản đang công bố vẫn có hiệu lực đến khi bản mới được duyệt.</div></div>`);   // BR01
  const body = {
   info:()=>`<div class="grid g-main"><div class="stack"><div class="card"><div class="card-h"><h3>Mô tả sản phẩm</h3><span class="grow"></span><span class="small muted">Cập nhật ${A.fmtDate(p.updated)} • Người duyệt: ${esc(p.approvedBy)}</span></div><p style="margin:0 0 10px" class="muted">${esc(p.long)}</p>
     <dl class="dl"><dt>Tổ chức phát hành</dt><dd>${esc(p.issuer)}</dd><dt>Lợi ích / ưu đãi NĐT</dt><dd>${esc(p.benefit)}${A.incentiveShown(p)?`; ưu đãi NĐT: ${esc(A.incentiveText(p))}`:''}</dd>
     <dt>Kỳ hạn đầu tư</dt><dd>${esc(p.termRange?p.term:'Không kỳ hạn')}</dd><dt>Mở bán – đóng bán</dt><dd>Mở bán ${A.fmtDate(p.open)} – Đóng bán ${p.close?A.fmtDate(p.close):'(mở vô thời hạn)'}</dd>
     <dt>Mức tối thiểu</dt><dd>${p.minAmt?A.money(p.minAmt)+' ('+p.ccy+')':'Không áp dụng'}</dd><dt>Đối tượng</dt><dd>${esc(p.audienceText)}</dd>
     <dt>Người phụ trách</dt><dd>${esc(p.owner)} • máy lẻ ${esc(p.ext)}</dd></dl></div>
     <div class="card"><div class="card-h"><h3>Rủi ro chính cần trao đổi với khách hàng</h3></div><ul style="margin:0;padding-left:18px">${p.risks.map(r=>`<li>${esc(r)}</li>`).join('')}</ul><div class="small muted" style="margin-top:8px">Nội dung rủi ro bắt buộc trước khi gửi duyệt (BR nội dung). Không được rút gọn khi xuất tài liệu.</div></div></div>
     <div class="stack">${stockCard(p)}${showPol?polCard(p,polObj):''}${docsCard(p)}</div></div>`,
   risk:()=>`<div class="card"><div class="card-h"><h3>Điều kiện tham gia</h3></div><p>${esc(p.conditions)}</p><dl class="dl"><dt>Đối tượng</dt><dd>${esc(p.audienceText)}</dd><dt>Mức tối thiểu</dt><dd>${p.minAmt?A.money(p.minAmt):'Không áp dụng'}</dd></dl></div><div class="card" style="margin-top:14px"><div class="card-h"><h3>Rủi ro chính</h3></div><ul style="margin:0;padding-left:18px">${p.risks.map(r=>`<li>${esc(r)}</li>`).join('')}</ul></div>`,
   stock:()=>`<div style="max-width:760px">${stockCard(p)}</div>`,
   pol:()=>`<div style="max-width:760px">${polCard(p,polObj)}</div>`,
   docs:()=>`<div style="max-width:760px">${docsCard(p)}</div>`,
   hist:()=>histCard(p)
  }[S.t4]();
  return `
  <div class="inl" style="flex-wrap:wrap;margin:2px 0 10px">
   ${A.deptChip(p.dept)}<span class="chip gray">Kênh bán: ${esc(p.channel)}</span>${A.chip('Duyệt: '+st.appr.t,st.appr.c)}${A.chip('Phân phối: '+st.dist.t,st.dist.c)}${A.chip('Nguồn hàng: '+(sk.k==='na'?sk.t:sk.label)+(sk.updated?' • cập nhật '+A.fmtShort(sk.updated):''),sk.c==='gray'?'gray':sk.c)}
   <span style="flex:1"></span>
   ${histOK?`<button class="btn sec sm" data-act="showHist">Lịch sử phiên bản</button>`:''}
   ${A.canSeeCommission()&&polObj?`<button class="btn sm" data-act="toCalc" data-id="${p.id}">Tính hoa hồng dự kiến</button>`:''}
   ${CFG.reserveEnabled&&canReserve?`<button class="btn sm sec" data-act="toReserve" data-id="${p.id}" ${resOK?'':'disabled'} title="${resOK?'':'Cần: sản phẩm đang bán, có lô nguồn hàng, số liệu không quá hạn cập nhật'}">Tạo giữ chỗ</button>`:''}
   ${A.hasRole('entry')&&A.inScope(p.dept)&&p.state==='published'?`<button class="btn sm sec" data-act="editProd" data-id="${p.id}">Sửa</button>`:''}
   ${canPause?`<button class="btn sm red" data-act="pauseProd" data-id="${p.id}">Tạm dừng phân phối</button>`:''}
   ${p.distOverride==='paused'&&A.hasRole('entry','checker','approver')&&A.inScope(p.dept)?`<button class="btn sm sec" data-act="restoreReq" data-id="${p.id}">Đề nghị khôi phục</button>`:''}
   ${CFG.fr21?`<button class="btn sm sec" data-act="introReq" data-id="${p.id}">Gửi yêu cầu giới thiệu (P1)</button>`:''}
  </div>
  ${banners.join('')}
  <div class="tabs">${tabs.map(t=>`<button class="tab ${S.t4===t[0]?'active':''}" data-act="tab4" data-t="${t[0]}">${t[1]}</button>`).join('')}</div>
  ${body}`;
 }
};
function stockCard(p){
  const sk=A.stockInfo(p);
  if(sk.k==='na') return `<div class="card"><div class="card-h"><h3>Nguồn hàng theo lô</h3></div><div class="empty" style="padding:14px"><b>Không áp dụng</b><div class="small muted">${p.liquidityText?esc(p.liquidityText):'Sản phẩm không quản lý hạn mức; không hiển thị là 0.'}</div></div></div>`;   // BR04
  if(!p.lots.length) return `<div class="card"><div class="card-h"><h3>Nguồn hàng theo lô</h3></div><div class="empty" style="padding:14px"><b>Chưa cập nhật</b><div class="small muted">Chưa có lô nguồn hàng được duyệt (khác với 0).</div></div></div>`;
  const unit=p.lots[0].unit; const dec=UNITS[unit].dec;
  return `<div class="card"><div class="card-h"><h3>Nguồn hàng theo lô</h3><span class="grow"></span><span class="small muted">Đơn vị: ${esc(unit)}</span></div><div class="tbl-wrap"><table class="t"><thead><tr><th>Lô</th><th class="num">Hạn mức</th><th class="num">Đã PP</th><th class="num">Giữ chỗ</th><th class="num">Khả dụng</th></tr></thead><tbody>${p.lots.map(l=>`<tr title="BR01: Khả dụng = ${A.num(l.limit,dec)} − ${A.num(l.dist,dec)} − ${A.num(l.hold,dec)} = ${A.num(A.lotAvail(l),dec)}"><td>${esc(l.id)}</td><td class="num">${A.num(l.limit,dec)}</td><td class="num">${A.num(l.dist,dec)}</td><td class="num">${A.num(l.hold,dec)}</td><td class="num"><b>${A.num(A.lotAvail(l),dec)}</b></td></tr>`).join('')}</tbody></table></div>
  ${p.lots.map(l=>`<div style="margin-top:10px"><div class="bar"><i style="width:${l.limit?l.dist/l.limit*100:0}%"></i><i class="hold" style="width:${l.limit?l.hold/l.limit*100:0}%"></i></div><div class="xs muted" style="margin-top:4px">Đã phân phối ${A.num(l.limit?l.dist/l.limit*100:0,0)}% • Giữ chỗ ${A.num(l.limit?l.hold/l.limit*100:0,0)}% • Khả dụng = ${A.num(l.limit,dec)} − ${A.num(l.dist,dec)} − ${A.num(l.hold,dec)} = ${A.num(A.lotAvail(l),dec)} • cập nhật ${A.fmtShort(l.updated)}</div></div>`).join('')}</div>`;
}
function polCard(p,pol){
  return `<div class="card"><div class="card-h"><h3>Chính sách nội bộ</h3><span class="grow"></span><span class="chip gray">Quyền riêng</span></div>
  <dl class="dl"><dt>Hoa hồng cán bộ</dt><dd>${esc(p.commission||'—')}${pol?` • ${esc(pol.id)} v${pol.ver}`:''}</dd><dt>Hiệu lực</dt><dd>${pol?`${A.fmtDate(pol.from)} – ${pol.to?A.fmtDate(pol.to):'không thời hạn'}`:'Chưa có chính sách đang hiệu lực.'}</dd></dl>
  <div class="msg info" style="margin:10px 0 0">${A.icon('info',16)}<div class="small">Người không có quyền xem hoa hồng sẽ không nhận trường này trong giao diện, API, tài liệu và file xuất (FR07).</div></div></div>`;
}
function docsCard(p){
  const secL={public:['Công khai','green'],internal:['Nội bộ','violet'],restricted:['Nội bộ – hạn chế','amber']};
  return `<div class="card"><div class="card-h"><h3>Tài liệu</h3></div>${p.docs.length?p.docs.map((d,i)=>{ const ok=A.canDownload(d); const dim=d.scan!=='ok';
   return `<div class="inl" style="padding:7px 0;border-bottom:1px dashed var(--line);${dim?'opacity:.55':''}">${A.icon('doc',16)}<div style="flex:1"><div>${esc(d.name)} <span class="xs muted">${esc(d.ver)}</span></div>${dim?'<div class="xs" style="color:#9a6700">Tài liệu đang được kiểm tra an toàn, chưa thể tải.</div>':''}</div>${A.chip(secL[d.sec][0],secL[d.sec][1])}${d.scan==='ok'?A.chip('Đã quét','green'):A.chip('Chưa quét','gray')}${ok?`<button class="btn sm sec" data-act="dlDoc" data-id="${p.id}" data-i="${i}">Tải</button>`:(d.scan==='ok'?'<span class="xs muted">Không có quyền tải</span>':'')}</div>`; }).join(''):'<div class="small muted">Chưa có tài liệu.</div>'}</div>`;
}
function histCard(p){
  const H=p.history; const a=S.cmpA||H[H.length-2]&&H[H.length-2].v||H[0].v; const b=S.cmpB||H[H.length-1].v;
  const va=H.find(h=>h.v==a), vb=H.find(h=>h.v==b);
  const fmt=(k,v)=>k==='minAmt'?(v?A.money(v):'Không áp dụng'):k==='close'?(v?A.fmtDate(v):'(mở vô thời hạn)'):(v||'—');
  const labels={minAmt:'Mức tối thiểu',incentive:'Ưu đãi NĐT',close:'Ngày đóng bán',term:'Kỳ hạn'};
  const diff=Object.keys(labels).map(k=>{ const x=fmt(k,va.snap[k]), y=fmt(k,vb.snap[k]); return {k,l:labels[k],x,y,ch:x!==y}; });
  return `<div class="card"><div class="card-h"><h3>Lịch sử phiên bản</h3></div><div class="tbl-wrap"><table class="t"><thead><tr><th>Phiên bản</th><th>Hiệu lực từ</th><th>Người lập</th><th>Người duyệt</th><th>Nội dung thay đổi</th></tr></thead><tbody>${[...H].reverse().map(h=>`<tr><td><b>v${h.v}</b>${h.v===p.version?' '+A.chip('Đang công bố','green'):''}</td><td>${A.fmtDate(h.eff)}</td><td>${esc(h.by)}</td><td>${esc(h.appr)}</td><td>${esc(h.note)}</td></tr>`).join('')}</tbody></table></div></div>
  <div class="card" style="margin-top:14px"><div class="card-h"><h3>So sánh hai phiên bản</h3></div><div class="inl" style="margin-bottom:10px">Từ <select data-change="cmp" data-w="A" style="width:90px">${H.map(h=>`<option value="${h.v}" ${h.v==a?'selected':''}>v${h.v}</option>`).join('')}</select> đến <select data-change="cmp" data-w="B" style="width:90px">${H.map(h=>`<option value="${h.v}" ${h.v==b?'selected':''}>v${h.v}</option>`).join('')}</select></div>
  <table class="t"><thead><tr><th>Trường</th><th>v${a}</th><th>v${b}</th></tr></thead><tbody>${diff.map(r=>`<tr><td>${r.l}</td><td>${r.ch?`<span class="diff-del">${esc(r.x)}</span>`:esc(r.x)}</td><td>${r.ch?`<span class="diff-add">${esc(r.y)}</span>`:esc(r.y)}</td></tr>`).join('')}</tbody></table></div>`;
}
A.actions.tab4 = el => { S.t4=el.dataset.t; A.rerender(); };
A.actions.cmp = el => { S['cmp'+el.dataset.w]=+el.value; A.rerender(); };
A.actions.showHist = () => { S.t4='hist'; A.rerender(); };
A.actions.toCalc = el => { S.c6=S.c6||{}; S.c6.pid=el.dataset.id; S.c6.result=null; A.go('scr06'); };
A.actions.toReserve = el => { S.r9=S.r9||{}; S.r9.pid=el.dataset.id; A.go('scr09'); };
A.actions.dlDoc = el => { const p=A.prod(el.dataset.id); const d=p.docs[+el.dataset.i]; if(!A.canDownload(d)){ A.toast('Bạn không có quyền tải tài liệu này.','err'); return; } if(d.sec!=='public') A.log('Tải tài liệu nội bộ',`${p.id} • ${d.name}`,'—','Đã tải',`Mức bảo mật: ${d.sec}`); A.toast(`Đã tải “${d.name}”`+(d.sec!=='public'?' — đã ghi nhật ký tải tài liệu nội bộ.':''),'ok'); };
A.actions.pauseProd = el => {
  const p=A.prod(el.dataset.id);
  A.modal({title:'Tạm dừng phân phối',body:`<div class="msg warn">${A.icon('info',16)}<div>Tạm dừng có hiệu lực <b>ngay</b>. Phòng sở hữu và người duyệt sẽ nhận thông báo loại Khẩn. Khôi phục phải qua phê duyệt.</div></div><div class="fld" id="pz-f"><label class="f">Lý do tạm dừng <span class="req">*</span></label><textarea id="pz-r" placeholder="Tối thiểu 10 ký tự"></textarea><div class="err hidden" id="pz-e">Vui lòng nhập lý do tạm dừng (tối thiểu 10 ký tự).</div></div>`,foot:`<button class="btn sec" data-act="closeModal">Hủy</button><button class="btn red" id="pz-ok">Xác nhận tạm dừng</button>`});
  document.getElementById('pz-ok').onclick=()=>{
    const r=document.getElementById('pz-r').value.trim();
    if(r.length<10){ document.getElementById('pz-e').classList.remove('hidden'); document.getElementById('pz-f').classList.add('invalid'); return; }   // V05
    p.distOverride='paused'; p.pausedAt=new Date(CFG.now); p.pauseReason=r;
    A.log('Tạm dừng phân phối',p.id,'Đang bán','Tạm dừng','Lý do: '+r);
    A.notify({type:'urgent',urgent:true,title:`Tạm dừng khẩn cấp: ${p.name}`,body:`Sản phẩm ${p.id} đã tạm dừng phân phối từ ${A.fmtDate(CFG.now)}.`,route:['scr04',p.id],to:[...A.usersBy('entry',p.dept).map(u=>u.id),...A.usersBy('approver').map(u=>u.id),...USERS.filter(u=>u.scope.includes(p.dept)).map(u=>u.id)]});
    A.closeModal(); A.toast('Đã tạm dừng phân phối. Nút Tạo giữ chỗ và Tính hoa hồng được tắt cho ngày sau thời điểm dừng.','ok'); A.rerender();
  };
};
A.actions.restoreReq = el => {
  const p=A.prod(el.dataset.id);
  if(DOSSIERS.find(x=>x.objId===p.id&&x.type==='Khôi phục'&&['checking','approving'].includes(x.step))){ A.toast('Đã có hồ sơ khôi phục đang chờ xử lý cho sản phẩm này.'); return; }
  A.modal({title:'Đề nghị khôi phục phân phối',body:`<div class="fld"><label class="f">Lý do khôi phục <span class="req">*</span></label><textarea id="rs-r"></textarea></div>`,foot:`<button class="btn sec" data-act="closeModal">Hủy</button><button class="btn" id="rs-ok">Gửi kiểm tra</button>`});
  document.getElementById('rs-ok').onclick=()=>{ const r=document.getElementById('rs-r').value.trim(); if(r.length<10){ A.toast('Vui lòng nhập lý do (tối thiểu 10 ký tự).','err'); return; } A.makeDossier({type:'Khôi phục',objType:'product',objId:p.id,title:`Khôi phục phân phối sau tạm dừng — ${p.name}`,dept:p.dept,diff:[{f:'Trạng thái phân phối',o:'Tạm dừng',n:'Đang bán'},{f:'Lý do khôi phục',o:'—',n:r}],note:r}); A.closeModal(); A.toast('Đã gửi hồ sơ khôi phục sang Phê duyệt (SCR08).','ok'); A.rerender(); };
};
A.actions.introReq = el => A.toast('Đã gửi yêu cầu giới thiệu tới đầu mối phòng sở hữu (mã tham chiếu nội bộ, không định danh khách hàng).','ok');

/* Tạo hồ sơ duyệt dùng chung */
A.makeDossier = ({type,objType,objId,title,dept,diff,note,payload,effective,extra}) => {
  const n=DOSSIERS.length+400+Math.floor(Math.random()*5);
  const id='AP-0'+(n+20);
  const d=Object.assign({id,type,objType,objId,title,dept,by:S.userId,at:new Date(CFG.now),step:'checking',effective:effective||new Date(CFG.now),rev:1,diff:diff||[],history:[{step:'Gửi kiểm tra',by:A.uname(S.userId),at:new Date(CFG.now),dec:'Gửi',note:note||''}],payload:payload||{}},extra||{});
  DOSSIERS.unshift(d);
  A.log('Gửi kiểm tra',objId,'Nháp','Chờ kiểm tra',id+(note?' • '+note:''));
  A.notify({type:'approval',title:`Hồ sơ ${id} chờ kiểm tra`,body:title,route:['scr08',id],to:A.usersBy('checker',dept).map(u=>u.id)});
  return d;
};

/* Chọn chính sách theo ngày (BR05 SCR06: không lấy chính sách gần nhất) */
A.policyFor = (pid,date) => {
  const l=POLICIES.filter(c=>c.products.includes(pid)&&['published','approved','expired'].includes(c.state)&&c.from<=date&&(!c.to||A.dayEnd(c.to)>=date));
  return l.sort((a,b)=>b.ver-a.ver)[0]||null;
};

/* ================= SCR05 ================= */
S.f5={dept:'all',onlyStock:false};
A.screens.scr05 = {
 meta:()=>({title:'Hoa hồng & nguồn hàng',sub:'Tra cứu chính sách hoa hồng và theo dõi nguồn hàng sản phẩm'}),
 render(){
  const showC=A.canSeeCommission();
  const f=S.f5;
  let rows=A.visibleProducts().filter(p=>p.state==='published'&&!p.nodist);
  if(f.dept!=='all') rows=rows.filter(p=>p.dept===f.dept);
  if(f.onlyStock) rows=rows.filter(p=>{ const k=A.stockInfo(p); return k.avail>0; });
  const tot={}; rows.forEach(p=>p.lots.forEach(l=>{ tot[l.unit]=(tot[l.unit]||0)+A.lotAvail(l); }));   // BR01: không cộng khác đơn vị
  const totTxt=Object.keys(tot).map(u=>`${A.num(tot[u],UNITS[u].dec)} ${u}`).join(' • ')||'—';
  const pols=POLICIES.filter(c=>c.state==='published'||c.state==='approved'&&c.from<=CFG.now);
  const frame=[]; pols.forEach(c=>{ const names=c.products.map(id=>A.prod(id)).filter(Boolean).map(p=>p.name); frame.push({c,names:[...new Set(names)]}); });
  const frameTxt=c=>c.kind==='fixed'?A.num(c.rate,2)+'%':c.kind==='tiered'?c.tiers.map(t=>A.num(t.rate,2)+'%').join(' – '):Object.values(c.termRates).map(v=>A.num(v,2)+'%').join(' – ');
  return `
  <div class="btn-row" style="justify-content:flex-end;margin-bottom:10px">${A.canSeeCommission()?`<button class="btn" data-act="nav" data-to="scr06">${A.icon('calc',16)} Tính hoa hồng dự kiến</button>`:''}</div>
  ${showC?`<div class="card" style="margin-bottom:14px"><div class="card-h"><h3>Chính sách hoa hồng</h3><span class="sub">Khung hoa hồng áp dụng cho các sản phẩm cross-selling tại VBSE • ghi “tham khảo”</span></div>
   <div class="tbl-wrap"><table class="t"><thead><tr><th>Nhóm sản phẩm</th><th>Khung hoa hồng cán bộ (tham khảo)</th><th>Cơ sở tính</th><th>Mã chính sách</th><th>Hiệu lực</th></tr></thead><tbody>
   ${frame.length?frame.map(({c,names})=>`<tr><td><b>${esc(names.join(', ')||'—')}</b></td><td>${frameTxt(c)}</td><td>${esc(c.basis)}</td><td>${esc(c.id)} v${c.ver}</td><td>${A.fmtDate(c.from)}${c.to?' – '+A.fmtDate(c.to):' →'}</td></tr>`).join(''):`<tr><td colspan="5">Chưa có chính sách đang hiệu lực.</td></tr>`}
   </tbody></table></div></div>`:''}
  <div class="card"><div class="card-h"><h3>Nguồn hàng chi tiết theo sản phẩm</h3><span class="sub">Cập nhật khối lượng còn, kỳ hạn${showC?', hoa hồng':''} và tiến độ phân phối</span><span class="grow"></span><span><span class="small muted">Tổng nguồn hàng còn: </span><b style="color:var(--red);font-size:16px">${esc(totTxt)}</b></span></div>
   <div class="inl" style="margin-bottom:10px;flex-wrap:wrap"><select data-change="f5Dept" style="width:230px"><option value="all">Tất cả khối kinh doanh</option>${Object.values(DEPTS).filter(d=>d.id!=='TD').map(d=>`<option value="${d.id}" ${f.dept===d.id?'selected':''}>${esc(d.name)}</option>`).join('')}</select><label class="inl small"><input type="checkbox" data-change="f5Only" ${f.onlyStock?'checked':''}> Chỉ hiện còn hàng</label></div>
   <div class="tbl-wrap"><table class="t"><thead><tr><th>#</th><th>Sản phẩm</th><th>Khối kinh doanh</th><th class="num">Nguồn hàng còn (đơn vị)</th><th>Kỳ hạn</th>${showC?'<th>Hoa hồng cán bộ</th>':''}<th>Ưu đãi NĐT (hạn)</th><th style="min-width:150px">Tiến độ phân phối</th><th>Cập nhật</th></tr></thead><tbody>
   ${rows.map((p,i)=>{ const sk=A.stockInfo(p); const l=p.lots[0]; const pct=l&&l.limit>0?l.dist/l.limit*100:null; const hot=pct!==null&&pct>=CFG.progressWarn;
     return `<tr><td>${i+1}</td><td><a href="#" data-act="openProd" data-id="${p.id}"><b>${esc(p.name)}</b></a></td><td>${esc(DEPTS[p.dept].name)}</td><td class="num">${sk.k==='na'?esc(sk.t):sk.k==='unknown'?'Chưa cập nhật':sk.k==='out'?'Hết hàng':esc(sk.t)}</td><td>${esc(p.termRange?p.term:'Không kỳ hạn')}</td>${showC?`<td>${esc(p.frame||'—')}</td>`:''}<td>${A.incentiveShown(p)?esc(A.incentiveText(p)):'<span class="muted">—</span>'}</td><td>${pct===null?'<span class="muted">—</span>':`<div class="inl"><div class="bar" style="flex:1"><i class="${hot?'hot':''}" style="width:${Math.min(100,pct)}%"></i></div><span class="small">${A.num(pct,0)}%</span></div>`}</td><td>${sk.updated?(sk.stale?`<span class="chip red">Quá hạn cập nhật</span>`:`<span class="chip green">${A.fmtShort(sk.updated)}</span>`):'<span class="muted">—</span>'}</td></tr>`; }).join('')||`<tr><td colspan="9" class="empty">Không có dữ liệu phù hợp.</td></tr>`}
   </tbody></table></div>
   <div class="xs muted" style="margin-top:8px">Tổng tách theo đơn vị, không cộng tỷ đồng với cuốn; dòng “Không áp dụng” không tính vào tổng. Tiến độ = phân phối thuần / hạn mức × 100%; tô đỏ từ ${CFG.progressWarn}% (cấu hình được).</div></div>`;
 }
};
A.actions.f5Dept = el => { S.f5.dept=el.value; A.rerender(); };
A.actions.f5Only = el => { S.f5.onlyStock=el.checked; A.rerender(); };

/* ================= SCR06 ================= */
S.c6={pid:null,date:null,term:'',value:'',unit:'tỷ đồng',result:null,errors:null};
S.saved6=[];
const UMULT={'đồng':1,'triệu đồng':1e6,'tỷ đồng':1e9};
A.calcCommission = (pol,term,baseDong) => {
  const B=BigInt(Math.round(baseDong)); const q=(n,d=1000000n)=>(n+d/2n)/d;
  if(pol.kind==='fixed'){ const r4=BigInt(Math.round(pol.rate*10000)); return {amount:Number(q(B*r4)),formula:`${A.num(baseDong)} × ${A.num(pol.rate/100,4)}`,rows:null,ratePct:pol.rate}; }
  if(pol.kind==='term'){ const rt=pol.termRates[term]; const r4=BigInt(Math.round(rt*10000)); return {amount:Number(q(B*r4)),formula:`${A.num(baseDong)} × ${A.num(rt/100,4)}`,rows:null,ratePct:rt}; }
  if(pol.kind==='tiered'){
    const rows=[]; let num=0n;
    if(pol.tierMode==='progressive'){
      pol.tiers.forEach((t,i)=>{ const lo=t.from*1e9, hi=t.to==null?Infinity:t.to*1e9; const part=Math.max(0,Math.min(baseDong,hi)-lo); const r4=BigInt(Math.round(t.rate*10000)); const n=BigInt(Math.round(part))*r4; num+=n; rows.push({i:i+1,range:`${A.num(t.from)} – ${t.to==null?'trở lên':A.num(t.to)} tỷ đồng`,rate:t.rate,part,money:Number(q(n))}); });
      return {amount:Number(q(num)),formula:'Lũy tiến từng phần: '+rows.filter(r=>r.part>0).map(r=>`${A.num(r.part)} × ${A.num(r.rate/100,4)}`).join(' + '),rows,mode:'Lũy tiến từng phần'};
    }
    const t=pol.tiers.find(t=>baseDong>=t.from*1e9&&(t.to==null||baseDong<t.to*1e9))||pol.tiers[pol.tiers.length-1]; const r4=BigInt(Math.round(t.rate*10000));
    pol.tiers.forEach((x,i)=>rows.push({i:i+1,range:`${A.num(x.from)} – ${x.to==null?'trở lên':A.num(x.to)} tỷ đồng`,rate:x.rate,part:x===t?baseDong:0,money:x===t?Number(q(B*r4)):0}));
    return {amount:Number(q(B*r4)),formula:`${A.num(baseDong)} × ${A.num(t.rate/100,4)} (toàn bộ theo bậc đạt được)`,rows,mode:'Toàn bộ theo bậc đạt được'};
  }
};
A.calcOptions = () => PRODUCTS.filter(p=>A.productVisible(p)&&p.state==='published'&&POLICIES.some(c=>c.products.includes(p.id)&&['published','approved','expired'].includes(c.state)));
A.screens.scr06 = {
 meta:()=>({title:'Công cụ tính hoa hồng dự kiến',sub:'Ước tính nhanh hoa hồng và ưu đãi NĐT theo đúng chính sách có hiệu lực'}),
 render(){
  const c=S.c6; if(!c.date) c.date=A.toInput(A.today());
  const opts=A.calcOptions(); if(!c.pid||!opts.find(p=>p.id===c.pid)) c.pid=opts[0]&&opts[0].id;
  const p=A.prod(c.pid); const date=A.fromInput(c.date)||A.today();
  const pol=p?A.policyFor(p.id,date):null;
  const needTerm=pol&&pol.kind==='term';
  const basisLbl=pol?pol.basis:'cơ sở tính';
  const e=c.errors||{};
  const r=c.result;
  return `<div class="grid g-main2">
   <div class="card navy-h"><div class="hd"><h3>Công cụ tính hoa hồng dự kiến</h3><div class="sub">Tỷ lệ lấy tự động từ chính sách đã duyệt — không nhập hoặc chọn tỷ lệ (D12)</div></div><div class="bd">
    ${e._top?`<div class="msg ${e._lvl||'block'}">${esc(e._top)}</div>`:''}
    <div class="fld ${e.pid?'invalid':''}"><label class="f">Sản phẩm <span class="req">*</span></label><select id="c6-pid" data-change="c6Prod"><option value="">— Chọn sản phẩm —</option>${opts.map(x=>`<option value="${x.id}" ${x.id===c.pid?'selected':''}>${esc(x.name)} (${x.id})</option>`).join('')}</select>${e.pid?`<div class="err">${esc(e.pid)}</div>`:''}</div>
    <div class="row2"><div class="fld"><label class="f">Ngày áp dụng <span class="req">*</span></label><input type="date" id="c6-date" value="${c.date}" data-change="c6Prod"></div>
    <div class="fld ${e.term?'invalid':''}"><label class="f">Kỳ hạn ${needTerm?'<span class="req">*</span>':''}</label><select id="c6-term" ${needTerm?'':'disabled'}><option value="">${needTerm?'— Chọn kỳ hạn —':'Không phân biệt kỳ hạn'}</option>${needTerm?Object.keys(pol.termRates).map(t=>`<option ${c.term===t?'selected':''}>${t}</option>`).join(''):''}</select>${e.term?`<div class="err">${esc(e.term)}</div>`:''}</div></div>
    <div class="row2"><div class="fld ${e.val?'invalid':''}"><label class="f">Giá trị cơ sở (${esc(basisLbl)}) <span class="req">*</span></label><input type="text" id="c6-val" inputmode="decimal" data-fmt="thousand" value="${esc(c.value)}" placeholder="Ví dụ 10.000.000"><div class="hint" id="c6-conv">${convTxt(c.value,c.unit)}</div>${e.val?`<div class="err">${esc(e.val)}</div>`:''}</div>
    <div class="fld"><label class="f">Đơn vị nhập <span class="req">*</span></label><select id="c6-unit" data-change="c6Unit">${Object.keys(UMULT).map(u=>`<option ${c.unit===u?'selected':''}>${u}</option>`).join('')}</select></div></div>
    <div class="fld"><label class="f">Chính sách áp dụng</label>${pol?`<div class="card" style="background:#f7faff;padding:10px 12px"><b>${esc(pol.id)} v${pol.ver}</b> • ${pol.kind==='fixed'?A.num(pol.rate,2)+'%':pol.kind==='tiered'?'Bậc thang ('+(pol.tierMode==='progressive'?'lũy tiến từng phần':'toàn bộ theo bậc')+')':'Theo kỳ hạn'} • cơ sở: ${esc(pol.basis)}<div class="xs muted">Hiệu lực ${A.fmtDate(pol.from)} – ${pol.to?A.fmtDate(pol.to):'không thời hạn'} • ${esc(pol.decision)}${pol.state==='approved'?' • Đã duyệt, chờ hiệu lực':''}</div></div>`:`<input type="text" readonly value="Không có chính sách hiệu lực tại ngày ${A.fmtDate(date)}">`}</div>
    <div class="btn-row"><button class="btn" data-act="c6Calc">Tính</button><button class="btn sec" data-act="c6Reset">Đặt lại</button></div>
   </div></div>
   <div class="stack">
    ${r?resultCard(r):`<div class="card empty">Nhập giá trị và bấm <b>Tính</b> để xem kết quả kèm công thức.</div>`}
   </div></div>
   <div class="sect-title">Kết quả đã lưu</div>
   <div class="card flush"><div class="tbl-wrap"><table class="t"><thead><tr><th>Mã</th><th>Thời điểm</th><th>Sản phẩm</th><th>Đầu vào</th><th>Chính sách</th><th class="num">Kết quả (đồng)</th></tr></thead><tbody>${S.saved6.length?S.saved6.map(s=>`<tr><td>${s.id}</td><td>${A.fmtDT(s.at)}</td><td>${esc(s.pname)}</td><td>${esc(s.input)}</td><td>${esc(s.pol)}</td><td class="num"><b>${A.num(s.amount)}</b></td></tr>`).join(''):`<tr><td colspan="6" class="empty">Chưa có kết quả nào được lưu. Kết quả đã lưu là bất biến — đổi chính sách sau đó không làm đổi kết quả cũ.</td></tr>`}</tbody></table></div></div>`;
 }
};
function convTxt(v,u){ const x=parseFloat(String(v).replace(/\./g,'').replace(',','.')); if(!isFinite(x)||x<=0) return 'Quy đổi: —'; return `= ${A.num(Math.round(x*UMULT[u]))} đồng`; }
// Trình bày kết quả, chính sách đã áp dụng và chi tiết theo bậc nếu công thức trả về các dòng phân tích.
function resultCard(r){
  const inc=r.incentive;
  return `<div class="card" style="border:2px solid var(--navy)"><div class="card-h"><h3>Kết quả</h3><span class="grow"></span><span class="chip amber">DỰ KIẾN – không phải khoản phải trả</span></div>
   <div style="font-size:30px;font-weight:800;color:var(--navy-d)">${A.num(r.amount)} đồng</div>
   <div class="mono small" style="margin:4px 0 10px">${esc(r.formula)}</div>
   <dl class="dl"><dt>Chính sách & phiên bản</dt><dd>${esc(r.pol.id)} v${r.pol.ver}</dd><dt>Cơ sở tính</dt><dd>${esc(r.pol.basis)}</dd><dt>Làm tròn</dt><dd>${esc(r.pol.round)}</dd><dt>Thuế</dt><dd>${esc(r.pol.tax)}</dd><dt>Điều kiện ghi nhận</dt><dd>${esc(r.pol.cond)}</dd><dt>Thời điểm tính</dt><dd>${A.fmtDT(r.at)}</dd></dl>
   ${r.rows?`<h4 style="margin:12px 0 6px;font-size:13px">Bảng bậc thang — ${esc(r.mode)}</h4><table class="t"><thead><tr><th>Bậc</th><th>Khoảng</th><th class="num">Tỷ lệ</th><th class="num">Phần giá trị rơi vào bậc</th><th class="num">Tiền từng bậc</th></tr></thead><tbody>${r.rows.map(x=>`<tr><td>${x.i}</td><td>${x.range}</td><td class="num">${A.num(x.rate,2)}%</td><td class="num">${A.num(x.part)}</td><td class="num">${A.num(x.money)}</td></tr>`).join('')}</tbody></table>`:''}
   ${r.warn?`<div class="msg warn" style="margin-top:10px">${esc(r.warn)}</div>`:''}
   <div class="btn-row" style="margin-top:12px"><button class="btn" data-act="c6Save" ${r.saved?'disabled':''}>${r.saved?'Đã lưu '+r.saved:'Lưu kết quả kèm đầu vào'}</button><button class="btn sec" data-act="c6Pdf">Xuất PDF</button></div></div>
   ${inc?`<div class="card" style="background:var(--pink-l);border-color:#f6c6d8"><div class="card-h"><h3 style="color:var(--pink)">Ưu đãi NĐT</h3></div><b>${esc(inc)}</b><div class="xs muted" style="margin-top:4px">Khối riêng — không cộng vào hoa hồng.</div></div>`:''}`;
}
A.actions.c6Prod = () => { const c=S.c6; c.pid=document.getElementById('c6-pid').value; c.date=document.getElementById('c6-date').value; c.term=''; c.result=null; c.errors=null; c.value=document.getElementById('c6-val').value; A.rerender(); };
A.actions.c6Unit = () => { S.c6.unit=document.getElementById('c6-unit').value; S.c6.value=document.getElementById('c6-val').value; document.getElementById('c6-conv').textContent=convTxt(S.c6.value,S.c6.unit); };
A.actions.c6Reset = () => { S.c6={pid:S.c6.pid,date:A.toInput(A.today()),term:'',value:'',unit:'tỷ đồng',result:null,errors:null}; A.rerender(); };
A.actions.c6Calc = () => {
  const c=S.c6; c.pid=document.getElementById('c6-pid').value; c.date=document.getElementById('c6-date').value; c.value=document.getElementById('c6-val').value.trim(); c.unit=document.getElementById('c6-unit').value; c.term=document.getElementById('c6-term').value; c.result=null;
  const e={}; const p=A.prod(c.pid);
  const date=A.fromInput(c.date)||A.today();
  if(!p) e.pid='Vui lòng chọn sản phẩm.';                                                         // V01
  const noThousands=c.value.replace(/\./g,'');   // "." chỉ là dấu phân cách hàng nghìn hiển thị (data-fmt="thousand"), bỏ trước khi tính
  const raw=noThousands.replace(',','.'); const x=parseFloat(raw);
  if(!c.value||!isFinite(x)||x<=0||!/^\d+(,\d+)?$/.test(noThousands)) e.val='Giá trị phân phối phải là số lớn hơn 0.';        // V02
  else { const dec=(noThousands.split(',')[1]||'').length; if(dec>2) e.val='Giá trị tối đa 2 chữ số thập phân theo đơn vị đã chọn.'; }   // V03
  const pol=p?A.policyFor(p.id,date):null;
  if(p&&!pol) e._top=`Không có chính sách hoa hồng hiệu lực cho sản phẩm tại ngày ${A.fmtDate(date)}.`;   // V04 — không lấy bản gần nhất
  if(pol&&pol.kind==='term'&&!c.term) e.term='Vui lòng chọn kỳ hạn.';                                   // V05
  if(Math.abs((date-A.today())/864e5)>366) e._top='Ngày áp dụng không được quá 1 năm về trước/sau (cấu hình).';
  if(Object.keys(e).length){ c.errors=e; return A.rerender(); }
  c.errors=null;
  const base=x*UMULT[c.unit]; const out=A.calcCommission(pol,c.term,base);
  const warn=p.distOverride==='paused'?'Sản phẩm đang tạm dừng phân phối; kết quả chỉ để tham khảo.':null;   // V06
  c.result={...out,pol:{...pol,tiers:pol.tiers?pol.tiers.map(t=>({...t})):undefined},pid:p.id,pname:p.name,at:new Date(CFG.now),input:`${c.value} ${c.unit}${c.term?' • '+c.term:''} • ngày ${A.fmtDate(date)}`,incentive:A.incentiveShown(p)?A.incentiveText(p):null,warn,saved:null};
  A.rerender();
};
A.actions.c6Save = () => { const r=S.c6.result; if(!r||r.saved) return; const id='KQ-2026-'+String(S.saved6.length+1).padStart(3,'0'); S.saved6.unshift({id,at:r.at,pname:r.pname,pid:r.pid,input:r.input,pol:`${r.pol.id} v${r.pol.ver}`,amount:r.amount,polSnap:r.pol}); r.saved=id; A.log('Lưu kết quả ước tính',id,'—',A.money(r.amount),`${r.pid} • ${r.pol.id} v${r.pol.ver}`); A.toast(`Đã lưu ${id} (bất biến).`,'ok'); A.rerender(); };
A.actions.c6Pdf = () => { const r=S.c6.result; if(!r) return; let pa=document.getElementById('print-area'); if(!pa){ pa=document.createElement('div'); pa.id='print-area'; document.body.appendChild(pa); } pa.innerHTML=`<h2>Hoa hồng dự kiến — ${esc(r.pname)}</h2><p><b>DỰ KIẾN – không phải khoản phải trả</b> • Thời điểm tính ${A.fmtDT(r.at)}</p><p style="font-size:24px"><b>${A.num(r.amount)} đồng</b></p><p>${esc(r.formula)}</p><p>Chính sách ${esc(r.pol.id)} v${r.pol.ver} • ${esc(r.pol.basis)} • ${esc(r.pol.tax)}</p><p>Đầu vào: ${esc(r.input)}</p><p class="small">VBSE Product Hub — dữ liệu minh họa, nội bộ.</p>`; A.log('Xuất PDF kết quả ước tính',r.pid,'—','PDF'); window.print(); };
})();
