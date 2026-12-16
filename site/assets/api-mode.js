/* ===== Chế độ kết nối máy chủ (Product Hub API) =====
   Khi trang được phục vụ cùng máy chủ (có /api/health), giao diện nạp dữ liệu thật qua /api/bootstrap và gửi mọi thao tác ghi lên API.
   Nếu không có máy chủ (mở file tĩnh), tệp này không làm gì và bản minh họa chạy bằng dữ liệu trong trình duyệt như trước. */
(function(){
const A=window.App, S=A.S, esc=A.esc;
const api=new window.ProductHubApi('/api'); A.api=api; A.live=false;
const ISO=/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z$/;
const revive=(k,v)=>typeof v==='string'&&ISO.test(v)?new Date(v):v;
const toast=(m,k)=>A.toast(m,k);
const clone=o=>JSON.parse(JSON.stringify(o),revive);
const $=id=>document.getElementById(id);

/* ---------- Nạp dữ liệu ---------- */
async function bootstrap(){
  const r=await fetch('/api/bootstrap',{credentials:'include',headers:{'x-requested-with':'XMLHttpRequest'},cache:'no-store'});
  if(r.status===401){ const e=new Error('SESSION'); e.status=401; throw e; }
  if(!r.ok) throw new Error('Không nạp được dữ liệu ('+r.status+')');
  return JSON.parse(await r.text(),revive);
}
const setArr=(arr,items)=>{ arr.splice(0,arr.length,...items); };
const inputTxt=i=>`${i.value} ${i.unit}${i.term?' • '+i.term:''}`;
const fixProd=p=>{ p.lots=p.lots||[]; p.docs=(p.docs||[]).map(d=>({...d,scan:d.scan==='infected'?'bad':d.scan})); p.risks=p.risks||[]; p.history=p.history||[]; p.audience=p.audience||[]; p.groups=p.groups||[]; return p; };
let lastActivity=Date.now(), idleWarned=false;    // SCR01-V08/AC05: cảnh báo hết phiên dựa trên lần gọi API gần nhất, khớp cách máy chủ tính "không hoạt động"
function checkIdle(){
  if(!S.userId||!A.sessionIdleMinutes) return;
  const idleMs=A.sessionIdleMinutes*60000, elapsed=Date.now()-lastActivity;
  if(elapsed>=idleMs){ idleWarned=false; return; }      // đã/sắp hết hạn: lần gọi API tiếp theo sẽ nhận 401 và xử lý qua A.fail
  if(elapsed>=idleMs-120000){ if(!idleWarned){ idleWarned=true; toast('Phiên làm việc sẽ kết thúc sau 2 phút. Vui lòng lưu dữ liệu đang nhập.','err'); } }
  else idleWarned=false;
}
// Thay nội dung các mảng tại chỗ để màn hình đang tham chiếu chúng đọc được dữ liệu mới sau mỗi lần nạp.
A.hydrate=snap=>{
  A.snap=snap; CFG.now=snap.now;
  setArr(USERS,snap.users);
  Object.keys(USER_ROLES).forEach(k=>delete USER_ROLES[k]); Object.assign(USER_ROLES,snap.userRoles);
  setArr(PRODUCTS,snap.products.map(fixProd));
  setArr(DRAFTS,snap.drafts.map(d=>A.mkDraft(fixProd(d))));
  setArr(POLICIES,snap.policies);
  setArr(DOSSIERS,snap.dossiers);
  setArr(RESERVATIONS,snap.reservations);
  setArr(MOVEMENTS,snap.movements);
  setArr(AUDIT,snap.audit);
  setArr(NOTIFS,snap.notifs);
  S.read={}; snap.notifs.forEach(n=>{ if(n.read) S.read[snap.me.id+n.id]=1; });
  S.s14.prefs=snap.prefs||{};
  Object.keys(GROUP_ACTIVE).forEach(k=>delete GROUP_ACTIVE[k]); (snap.catalogGroups||[]).forEach(g=>GROUP_ACTIVE[g.code]=g.active);
  Object.keys(TYPE_ACTIVE).forEach(k=>delete TYPE_ACTIVE[k]); ((snap.catalogItems||{}).type||[]).forEach(g=>TYPE_ACTIVE[g.code]=g.active);
  Object.keys(UNIT_ACTIVE).forEach(k=>delete UNIT_ACTIVE[k]); ((snap.catalogItems||{}).unit||[]).forEach(g=>UNIT_ACTIVE[g.code]=g.active);
  Object.keys(DEPT_ACTIVE).forEach(k=>delete DEPT_ACTIVE[k]); ((snap.catalogItems||{}).dept||[]).forEach(g=>DEPT_ACTIVE[g.code]=g.active);
  Object.keys(CHANNEL_ACTIVE).forEach(k=>delete CHANNEL_ACTIVE[k]); ((snap.catalogItems||{}).channel||[]).forEach(g=>CHANNEL_ACTIVE[g.code]=g.active);
  setArr(EXPORT_JOBS,snap.exportJobs||[]);
  S.saved6=snap.results.map(r=>{ const p=PRODUCTS.find(x=>x.id===r.productId); return {id:r.id,at:r.at,pname:p?p.name:r.productId,pid:r.productId,input:inputTxt(r.input),pol:r.policy,amount:r.amount}; });
};
A.refresh=async()=>{ A.hydrate(await bootstrap()); lastActivity=Date.now(); idleWarned=false; };
A.fail=e=>{
  if(e&&e.status===401){ S.userId=null; S.draft=null; S.dirty=false; A.render(); toast('Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại.','err'); return; }
  toast((e&&e.message)||'Có lỗi xảy ra.','err');
};
let busy=false;
async function act(fn,ok){
  if(busy) return; busy=true;
  try{ const r=await fn(); await A.refresh(); if(ok) toast(typeof ok==='function'?ok(r):ok,'ok'); A.rerender(); return r; }
  catch(e){ A.fail(e); }
  finally{ busy=false; }
}
const dstr=d=>d?A.toInput(d):null;

/* ---------- Khởi động ---------- */
// Dùng /api/health để chọn chế độ máy chủ và xác định kiểu đăng nhập. Khi có kết nối, cài hành động API
// trước khi khôi phục phiên.
A.boot=async()=>{
  let h=null; try{ const r=await fetch('/api/health',{cache:'no-store'}); if(r.ok&&(r.headers.get('content-type')||'').includes('json')) h=await r.json(); }catch(e){}
  if(!h){
    S.userId=null;
    if(location.protocol==='file:') A.render();
    else $('app').textContent='Không kết nối được với API Product Hub. Hãy thử tải lại trang.';
    return;
  }
  A.live=true; A.mode=h.authMode; A.demo=!!h.demo; A.cloud=!!h.cloud; A.sessionIdleMinutes=h.sessionIdleMinutes||30;
  document.body.classList.add('live','mode-'+h.authMode); if(!h.demo) document.body.classList.add('no-demo-clock');
  if(!h.demo) document.title='VBSE Product Hub';   // bỏ nhãn "(dữ liệu minh họa)" trên tiêu đề tab khi chạy dữ liệu thật
  const st=document.createElement('style'); st.textContent='body.mode-oidc .quick,body.no-demo-clock .quick{display:none}body.no-demo-clock [data-act="advClock"]{display:none}body.mode-oidc #role-switch{display:none}.login .demo{display:none}'; document.head.appendChild(st);
  patch();
  try{ await A.refresh(); S.userId=A.snap.me.id; }catch(e){ S.userId=null; }
  A.render();
  lastActivity=Date.now();
  setInterval(poll,30000);
  setInterval(checkIdle,10000);
};
const editing=()=>{ const sc=S.cur; return (sc==='scr07'&&S.s7&&S.s7.mode==='wizard')||(sc==='scr10'&&S.s10&&S.s10.mode==='form')||(sc==='scr11'&&S.s11&&S.s11.step>1)||sc==='scr06'||$('modal-host').children.length>0||S.dirty; };
async function poll(){ if(!S.userId||document.hidden||busy||editing()) return; try{ await A.refresh(); A.rerender(); }catch(e){ if(e.status===401) A.fail(e); } }

// Ghi đè các hành động mô phỏng đã khai báo trong màn hình bằng lời gọi API, đồng thời giữ nguyên các hàm
// dựng giao diện.
function patch(){
  A.log=()=>{}; A.notify=()=>{}; A.tick=()=>{};            // nhật ký và thông báo do máy chủ ghi

  /* ===== SCR01: đăng nhập / phiên ===== */
  const loginErr=(msg,field,lvl)=>{ S.loginErr={msg,lvl}; S.loginField=field||null; S.loginEmail=($('lg-email')||{}).value||''; S.loginPw=''; A.render(); };
  const enter=async()=>{
    await A.refresh(); const me=A.snap.me;
    if(!me.roles.length){ await api.post('/auth/logout').catch(()=>{}); S.userId=null; S.loginErr=null; S.loginInfo='Tài khoản chưa được phân quyền. Vui lòng liên hệ quản trị hệ thống.'; return A.render(); }
    S.userId=me.id; S.loginErr=null; S.loginInfo=null; S.loginField=null; S.loginPw=''; S.draft=null;
    const cur=A.route().screen; if(!cur||!A.canSee[cur]||!A.canSee[cur]()) location.hash='#/'+A.landing(); A.render();
  };
  A.actions.login=async()=>{
    const email=$('lg-email').value.trim(), pw=$('lg-pw').value; S.loginEmail=email; S.loginInfo=null;
    if(!email) return loginErr('Vui lòng nhập email công việc.','email');
    if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return loginErr('Email không đúng định dạng.','email');
    if(!pw) return loginErr('Vui lòng nhập mật khẩu.','pw');
    if(A.mode==='oidc') return loginErr('Hệ thống đăng nhập bằng SSO. Vui lòng bấm “Đăng nhập SSO”.');
    // Mật khẩu được máy chủ kiểm tra (không kiểm phía trình duyệt): cùng thông điệp dù email có tồn tại hay không, có khóa tạm sau nhiều lần sai (SCR01-V04/V05)
    try{ await api.post('/auth/login',{email,password:pw}); await enter(); }catch(e){ loginErr(e.message||'Email hoặc mật khẩu không đúng.'); }
  };
  A.actions.sso=async()=>{
    if(A.mode==='oidc'){ location.href='/api/auth/login'; return; }
    const id=S.ssoUser||'u1'; try{ toast('Đang chuyển hướng sang dịch vụ SSO…'); await api.post('/auth/dev-login',{userId:id}); await enter(); }catch(e){ loginErr('Không đăng nhập được: '+(e.message||'lỗi')); }
  };
  A.actions.logout=async()=>{ try{ await api.post('/auth/logout'); }catch(e){} S.userId=null; S.bellOpen=false; S.draft=null; location.hash=''; A.render(); };
  A.actions.switchUser=async el=>{ const id=el.value; try{ await api.post('/auth/logout').catch(()=>{}); await api.post('/auth/dev-login',{userId:id}); S.bellOpen=false; S.draft=null; S.dirty=false; await enter(); }catch(e){ A.fail(e); } };
  A.actions.advClock=async()=>{ try{ const r=await api.post('/dev/advance-day'); await A.refresh(); const j=r.jobs||{}; toast(`Đồng hồ demo: ${A.fmtDT(CFG.now)}`+(j.reservationsExpired?` • ${j.reservationsExpired} phiếu giữ chỗ hết hạn, đã tự giải phóng`:''),'ok'); A.rerender(); }catch(e){ A.fail(e); } };
  A.actions.simIdleWarn=()=>{ lastActivity=Date.now()-(A.sessionIdleMinutes*60000-119000); idleWarned=false; checkIdle(); };   // lùi "lần hoạt động cuối" còn ~1 phút 59 trước hạn, để thấy cảnh báo ngay mà không phải chờ thật

  /* ===== Thông báo ===== */
  // Dùng chung form dạng modal cho tạo tài khoản, đổi mật khẩu và đặt lại mật khẩu. Chặn gửi hai lần trong
  // khi chờ kết quả.
  const accountDialog=(title, fields, save)=>{
    A.modal({title,body:`${fields}<div id="account-error" class="small" role="alert"></div>`,
      foot:'<button class="btn sec" data-act="closeModal">Hủy</button><button class="btn" id="account-save">Lưu</button>'});
    const button=$('account-save');
    button.onclick=async()=>{
      button.disabled=true;
      try{ await save(); }
      catch(e){ const error=$('account-error'); if(error) error.textContent=e.message; }
      finally{ button.disabled=false; }
    };
  };
  const field=(id,label,type='text',autocomplete='off')=>`<div class="fld"><label class="f" for="${id}">${label}</label><input id="${id}" type="${type}" autocomplete="${autocomplete}" required></div>`;
  const pass=field('account-password','Mật khẩu mới (ít nhất 12 ký tự)','password','new-password');
  A.actions.changePassword=()=>accountDialog('Đổi mật khẩu',field('account-current','Mật khẩu hiện tại','password','current-password')+pass,async()=>{
    await api.post('/auth/change-password',{currentPassword:$('account-current').value,password:$('account-password').value});
    A.closeModal(); await A.actions.logout(); toast('Đã đổi mật khẩu. Vui lòng đăng nhập lại.','ok');
  });
  A.actions.createAccount=()=>accountDialog('Tạo người dùng',field('account-name','Họ tên')+field('account-email','Email','email')+field('account-hr','Mã nhân sự')+
    `<div class="fld"><label class="f" for="account-dept">Phòng</label><select id="account-dept">${Object.entries(DEPTS).map(([code,dept])=>`<option value="${code}">${A.esc(dept.name)}</option>`).join('')}<option value="IT">IT</option></select></div>`+pass,async()=>{
    const result=await api.post('/users',{name:$('account-name').value,email:$('account-email').value,hr:$('account-hr').value,dept:$('account-dept').value,password:$('account-password').value});
    A.closeModal(); await A.refresh(); S.s13.sel=result.id; A.rerender(); toast('Đã tạo tài khoản. Vui lòng cấp vai trò.','ok');
  });
  A.actions.resetPassword=el=>accountDialog('Đặt lại mật khẩu',pass,async()=>{
    await api.put(`/users/${el.dataset.id}/password`,{password:$('account-password').value});
    A.closeModal(); toast('Đã đặt lại mật khẩu và thu hồi các phiên hiện tại.','ok');
  });
  A.actions.accountStatus=el=>act(()=>api.put(`/users/${el.dataset.id}/status`,{status:el.dataset.status}),'Đã cập nhật trạng thái tài khoản.');
  A.actions.forgotManaged=()=>A.modal({title:'Quên mật khẩu',body:'Liên hệ IT để được đặt lại mật khẩu.',foot:'<button class="btn sec" data-act="closeModal">Đóng</button>'});

  A.actions.readAll=()=>act(()=>api.post('/notifications/read-all'));
  const _open=A.openNotif;
  A.openNotif=id=>{ api.post('/notifications/'+id+'/open').catch(()=>{}); S.read[S.userId+id]=1; _open(id); };
  A.actions.s14Pref=async el=>{ try{ await api.put('/notifications/prefs/'+el.dataset.k,{enabled:el.checked}); S.s14.prefs[el.dataset.k]=el.checked; A.rerender(); }catch(e){ el.checked=!el.checked; A.fail(e); } };

  /* ===== SCR04: tạm dừng / khôi phục / tài liệu ===== */
  A.actions.pauseProd=el=>{
    const p=A.prod(el.dataset.id);
    A.modal({title:'Tạm dừng phân phối',body:`<div class="msg warn">${A.icon('info',16)}<div>Tạm dừng có hiệu lực <b>ngay</b>. Phòng sở hữu và người duyệt sẽ nhận thông báo loại Khẩn. Khôi phục phải qua phê duyệt.</div></div><div class="fld" id="pz-f"><label class="f">Lý do tạm dừng <span class="req">*</span></label><textarea id="pz-r" placeholder="Tối thiểu 10 ký tự"></textarea><div class="err hidden" id="pz-e">Vui lòng nhập lý do tạm dừng (tối thiểu 10 ký tự).</div></div>`,foot:`<button class="btn sec" data-act="closeModal">Hủy</button><button class="btn red" id="pz-ok">Xác nhận tạm dừng</button>`});
    $('pz-ok').onclick=()=>{ const r=$('pz-r').value.trim(); if(r.length<10){ $('pz-e').classList.remove('hidden'); $('pz-f').classList.add('invalid'); return; }
      A.closeModal(); act(()=>api.post(`/products/${p.id}/pause`,{reason:r}),'Đã tạm dừng phân phối. Thông báo khẩn đã gửi tới các bên liên quan.'); };
  };
  A.actions.restoreReq=el=>{
    const p=A.prod(el.dataset.id);
    if(DOSSIERS.find(x=>x.objId===p.id&&x.type==='Khôi phục'&&['checking','approving'].includes(x.step))){ toast('Đã có hồ sơ khôi phục đang chờ xử lý cho sản phẩm này.'); return; }
    A.modal({title:'Đề nghị khôi phục phân phối',body:`<div class="fld"><label class="f">Lý do khôi phục <span class="req">*</span></label><textarea id="rs-r"></textarea></div>`,foot:`<button class="btn sec" data-act="closeModal">Hủy</button><button class="btn" id="rs-ok">Gửi kiểm tra</button>`});
    $('rs-ok').onclick=()=>{ const r=$('rs-r').value.trim(); if(r.length<10){ toast('Vui lòng nhập lý do (tối thiểu 10 ký tự).','err'); return; } A.closeModal(); act(()=>api.post(`/products/${p.id}/restore-request`,{reason:r}),'Đã gửi hồ sơ khôi phục sang Phê duyệt (SCR08).'); };
  };
  A.actions.dlDoc=el=>{ const p=A.prod(el.dataset.id); const d=p.docs[+el.dataset.i]; if(!A.canDownload(d)||!d.id){ toast('Bạn không có quyền tải tài liệu này.','err'); return; }
    const a=document.createElement('a'); a.href='/api/files/'+d.id; a.download=d.name; document.body.appendChild(a); a.click(); a.remove(); toast(`Đang tải “${d.name}”`+(d.sec!=='public'?' — lượt tải đã được ghi nhật ký.':''),'ok'); };

  /* ===== SCR06: lưu kết quả ===== */
  A.actions.c6Save=async()=>{ const r=S.c6.result; if(!r||r.saved) return; const c=S.c6;
    const res=await act(()=>api.post('/commission/calculate',{productId:r.pid,date:c.date,value:c.value,unit:c.unit,term:c.term||undefined,save:true}),x=>`Đã lưu ${x.savedId} (bất biến).`);
    if(res&&res.savedId&&S.c6.result){ S.c6.result.saved=res.savedId; A.rerender(); } };

  /* ===== SCR07: sản phẩm ===== */
  const X=A.s7x;
  const draftBody=d=>({name:d.name,type:d.type,dept:d.dept,groups:d.groups,short:d.short,long:d.long,issuer:d.issuer,benefit:d.benefit,term:d.noTerm?'':d.term,termRange:d.noTerm?null:(d.termRange||X.termRange(d.term)),noTerm:!!d.noTerm,open:dstr(d.open),close:dstr(d.close),minAmt:d.minAmt,ccy:d.ccy,audience:d.audience,conditions:d.conditions,riskText:d.riskText,owner:d.owner,ext:d.ext,incentive:d.incentive,incentiveUntil:dstr(d.incentiveUntil),channel:d.channel,policy:d.policy,noLimit:!!d.noLimit,lots:d.noLimit?[]:d.lots.map(l=>({id:l.id,unit:l.unit,limit:l.limit==null?0:l.limit}))});
  // Các trường sửa được trên bản đã công bố (khớp CHANGEABLE ở backend); dùng chung cho Lưu nháp sửa và Gửi kiểm tra
  const editBody=d=>({minAmt:d.minAmt,incentive:d.incentive,incentiveUntil:dstr(d.incentiveUntil),close:dstr(d.close),term:d.term,risks:(d.riskText||'').split('\n').map(x=>x.trim()).filter(Boolean),conditions:d.conditions,short:d.short,long:d.long});
  const syncFromServer=d=>{ const s=DRAFTS.find(x=>x.id===d.id); if(s){ d.docs=clone(s.docs); d.rev=s.rev; d.ver=s.ver; d.state=s.state; S.src=s; } };
  const conflictModal=d=>{ A.modal({title:'Xung đột phiên bản',body:`<div class="msg block" style="margin:0">Hồ sơ đã được người khác cập nhật. Tải lại để xem thay đổi trước khi lưu.</div>`,foot:`<button class="btn sec" data-act="closeModal">Đóng</button><button class="btn" id="cf-ok">Tải lại bản mới</button>`}); $('cf-ok').onclick=async()=>{ A.closeModal(); try{ await A.refresh(); const s=DRAFTS.find(x=>x.id===d.id); if(s){ S.draft=clone(s); S.src=s; } S.s7.touched={}; S.dirty=false; A.rerender(false); }catch(e){ A.fail(e); } }; };
  async function saveDraft(d,quiet){
    try{
      const body=draftBody(d); const r=d.isNew?await api.post('/products',body):await api.patch('/products/'+d.id,body,d.rev);
      d.id=r.id; d.rev=r.rev; d.isNew=false; d.savedOnce=true; d.savedAt=new Date(CFG.now); S.dirty=false;
      await A.refresh(); syncFromServer(d);
      if(!quiet){ toast(`Đã lưu nháp ${d.ver} lúc ${A.fmtTime(CFG.now)}.`,'ok'); }
      return true;
    }catch(e){ if(e.status===409&&e.details&&e.details.currentRev!=null) conflictModal(d); else A.fail(e); return false; }
  }
  A.actions.s7New=()=>{ const me=A.me(); const dept=me.dept in DEPTS?me.dept:me.scope[0]; const d=A.mkDraft({id:'(tự sinh)',isNew:true,dept,creator:me.id,owner:me.name,ext:'',groups:[dept],noLimit:false}); X.openWizard(d); };
  A.actions.s7Save=async()=>{
    const d=S.draft; const L=X.validate(d); S.s7.showAll=true; const bl=L.filter(x=>x.lvl==='save');
    if(bl.length){ X.refreshForm(); toast(bl[0].msg,'err'); return; }
    if(d.editOf){
      if(busy) return; busy=true;
      try{
        const r=await api.patch(`/products/${d.editOf}/edit-draft`,editBody(d),d.rev);
        d.rev=r.rev; d.savedAt=new Date(CFG.now); S.dirty=false; await A.refresh(); X.refreshForm();
        const sv=$('s7-saved'); if(sv) sv.textContent=A.fmtDT(d.savedAt); toast(`Đã lưu nháp sửa lúc ${A.fmtTime(CFG.now)}. Mở lại hồ sơ này sẽ thấy đúng nội dung đã lưu.`,'ok'); A.rerender(false);
      }catch(e){
        if(e.status===409&&e.details&&e.details.currentRev!=null) toast('Hồ sơ đã được cập nhật sau khi bạn mở. Vui lòng tải lại trước khi lưu.','err'); else A.fail(e);
      }finally{ busy=false; }
      return;
    }
    if(busy) return; busy=true; try{ if(await saveDraft(d)){ const sv=$('s7-saved'); if(sv) sv.textContent=A.fmtDT(d.savedAt); A.rerender(false); } } finally{ busy=false; }
  };
  A.actions.s7Submit=()=>{
    const d=S.draft; const L=X.validate(d).filter(x=>x.lvl!=='warn'); if(L.length){ S.s7.showAll=true; X.refreshForm(); return; }
    if(d.editOf&&!X.hasRealChange(d)){ S.s7.showAll=true; X.refreshForm(); toast('Chưa có thay đổi nào so với bản đang công bố.','err'); return; }
    const warns=X.validate(d).filter(x=>x.lvl==='warn'&&x.code==='V02');
    const go=async()=>{
      if(busy) return; busy=true;
      try{
        let id;
        if(d.editOf){
          id=(await api.post(`/products/${d.editOf}/changes`,editBody(d))).dossierId;
        }else{
          if(!(await saveDraft(d,true))) return;
          id=(await api.post(`/products/${d.id}/submit`)).dossierId;
        }
        await A.refresh(); S.dirty=false; S.s7.mode='list'; S.draft=null; toast(`Đã gửi kiểm tra (${id}): phiên bản bị khóa, trưởng phòng đã nhận thông báo.`,'ok'); A.rerender(false);
      }catch(e){ A.fail(e); } finally{ busy=false; }
    };
    if(warns.length) A.confirm('Cảnh báo',warns[0].msg,'Vẫn gửi',go); else go();
  };
  A.actions.s7Cancel=()=>A.confirm('Hủy nháp','Nháp sẽ được đánh dấu hủy (không xóa cứng) và mã sản phẩm không được tái sử dụng.','Hủy nháp',async()=>{
    const d=S.draft; try{ if(!d.isNew&&!d.editOf) await api.post(`/products/${d.id}/cancel`); await A.refresh(); S.dirty=false; S.s7.mode='list'; S.draft=null; toast('Đã hủy nháp.'); A.rerender(false); }catch(e){ A.fail(e); } },'red');
  A.actions.s7Clone=async el=>{ const id=el.dataset.id; try{ const r=await api.post(`/products/${id}/clone`); await A.refresh(); toast('Đã nhân bản — không sao chép trạng thái duyệt, nguồn hàng, lịch sử.'); A.actions.s7Edit({dataset:{id:r.id}}); }catch(e){ A.fail(e); } };
  A.actions.s7Feat=el=>{ const p=A.prod(el.dataset.id); act(()=>api.put(`/products/${p.id}/featured`,{on:!p.featured}),p.featured?'Đã bỏ khỏi sản phẩm tiêu biểu.':'Đã chọn là sản phẩm tiêu biểu.'); };
  // Tài liệu: tải lên thật; tên chứa "virus"/"malware" hoặc chuỗi EICAR bị máy chủ cách ly
  const b64=buf=>{ let s=''; const u=new Uint8Array(buf); for(let i=0;i<u.length;i+=0x8000) s+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000)); return btoa(s); };
  // Tách dữ liệu base64 thành các phần vừa giới hạn request của Vercel. Lần gọi cuối gửi mã đợt và số phần
  // để backend ghép lại.
  async function uploadPayload(contentBase64){
    const partSize=2*1024*1024;
    if(!A.cloud||contentBase64.length<=partSize) return {contentBase64};
    const upload=crypto.randomUUID(), chunks=Math.ceil(contentBase64.length/partSize);
    for(let index=0;index<chunks;index++){
      await api.post('/uploads/chunk',{upload,index,contentBase64:contentBase64.slice(index*partSize,(index+1)*partSize)});
    }
    return {upload,chunks};
  }
  async function uploadDoc(name,sec,content){
    const d=S.draft; if(d.editOf){ toast('Bản sửa sản phẩm đang công bố dùng lại tài liệu hiện có; chưa đính kèm tài liệu mới ở bước này.','err'); return; }
    if(busy) return; busy=true;
    try{
      if(d.isNew&&!(await saveDraft(d,true))) return;
      const r=await api.post(`/products/${d.id}/files`,{name,security:sec,...await uploadPayload(content)});
      await A.refresh(); syncFromServer(d); S.dirty=true; S.s7.touched.docs=1; $('s7-body').innerHTML=X.stepBody(S.draft,5); X.refreshForm();
      if(r.scan==='infected') toast('Phát hiện mã độc — tệp bị cách ly, không tính là tài liệu hợp lệ.','err'); else toast(`Đã tải lên “${r.name}”, kết quả quét: an toàn.`,'ok');
    }catch(e){ A.fail(e); } finally{ busy=false; }
  }
  A.actions.s7File=el=>{ const sec=($('s7-sec')||{value:'internal'}).value;
    [...el.files].forEach(f=>{ const ext=(f.name.split('.').pop()||'').toLowerCase();
      if(!['pdf','docx','xlsx','pptx'].includes(ext)||f.size>20*1048576){ toast('Tệp không hợp lệ: chỉ nhận PDF, DOCX, XLSX, PPTX tối đa 20 MB.','err'); return; }
      const rd=new FileReader(); rd.onload=()=>uploadDoc(f.name,sec,b64(rd.result)); rd.readAsArrayBuffer(f); });
    el.value=''; };
  A.actions.s7DocSample=()=>{ const n=S.draft.docs.length+1; const pdf='%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n';
    uploadDoc(`Tai_lieu_mau_${n}.pdf`,($('s7-sec')||{value:'internal'}).value,btoa(pdf)); };
  A.actions.s7DocDel=async el=>{ const d=S.draft; const doc=d.docs[+el.dataset.i]; if(!doc) return;
    if(!doc.id||d.editOf){ d.docs.splice(+el.dataset.i,1); S.dirty=true; $('s7-body').innerHTML=X.stepBody(d,5); X.refreshForm(); return; }
    try{ await api.del(`/products/${d.id}/files/${doc.id}`); await A.refresh(); syncFromServer(d); $('s7-body').innerHTML=X.stepBody(S.draft,5); X.refreshForm(); }catch(e){ A.fail(e); } };
  // Sửa bản công bố: nạp lại nháp sửa đã lưu trên máy chủ (nếu có) thay vì luôn bắt đầu từ trống
  A.actions.editProd=el=>{
    const p=A.prod(el.dataset.id); if(!p) return;
    const ex=DRAFTS.find(x=>x.editOf===p.id&&['draft','returned'].includes(x.state)); if(ex){ A.actions.s7Edit({dataset:{id:ex.id}}); return; }
    const ed=p.editDraft; const pay=(ed&&ed.payload)||{};
    const d=A.mkDraft({...X.clone(p),id:p.id+'#v'+(p.version+1),editOf:p.id,state:'draft',ver:`v${p.version}.1`,version:p.version,creator:S.userId,savedOnce:!!ed,
      noTerm:!p.termRange&&!p.term,rev:p.rev,dossier:null,savedAt:ed?new Date(ed.savedAt):null,lots:p.lots.map(l=>({...l})),docs:p.docs.map(x=>({...x})),
      minAmt:'minAmt' in pay?pay.minAmt:p.minAmt,incentive:'incentive' in pay?pay.incentive:p.incentive,incentiveUntil:'incentiveUntil' in pay?pay.incentiveUntil:p.incentiveUntil,
      close:'close' in pay?pay.close:p.close,term:'term' in pay?pay.term:p.term,conditions:'conditions' in pay?pay.conditions:p.conditions,short:'short' in pay?pay.short:p.short,long:'long' in pay?pay.long:p.long,
      riskText:'risks' in pay?(pay.risks||[]).join('\n'):(p.risks||[]).join('\n')});
    X.openWizard(d); if(ed) toast('Đã mở lại nháp sửa đã lưu trước đó.','ok');
  };

  /* ===== SCR08: phê duyệt ===== */
  A.actions.s8Do=el=>{
    const d=DOSSIERS.find(x=>x.id===el.dataset.id); const action=el.dataset.do; const me=A.me();
    const note=(($('s8-note'))||{value:''}).value.trim(); S.s8.note=note;
    const err=m=>{ const e=$('s8-err'); if(e){ e.textContent=m; e.classList.remove('hidden'); $('s8-cf').classList.add('invalid'); } toast(m,'err'); };
    if(d.by===me.id) return toast('Bạn không thể kiểm tra hoặc duyệt hồ sơ do chính mình lập.','err');
    if((action==='return'||action==='reject')&&!note) return err('Vui lòng nhập lý do trả lại hoặc từ chối.');
    const go=async(confirmPast)=>{
      if(busy) return; busy=true;
      try{
        const r=await api.post(`/dossiers/${d.id}/actions`,{action,note,rev:S.s8.openRev,confirmPast:!!confirmPast});
        await A.refresh(); const n=DOSSIERS.find(x=>x.id===d.id); S.s8.note=''; S.s8.openRev=n?n.rev:null;
        if(r.alreadyProcessed) toast('Yêu cầu đã được ghi nhận trước đó — không tạo quyết định thứ hai.');
        else toast({check:'Đã chuyển Chờ duyệt.',approve:(n&&n.effective>A.today())?`Đã duyệt — chờ hiệu lực ngày ${A.fmtDate(n.effective)}.`:'Đã duyệt và công bố.',return:'Đã trả lại người lập; thông báo đã được gửi.',reject:'Đã từ chối hồ sơ; bản đang công bố (nếu có) giữ nguyên.'}[action],'ok');
        A.rerender();
      }catch(e){
        if(e.status===409&&e.details&&e.details.needConfirm){ busy=false; A.confirm('Cảnh báo','Ngày hiệu lực đề xuất đã qua; nếu duyệt, nội dung công bố ngay.','Vẫn duyệt',()=>go(true)); return; }
        if(e.status===409&&e.details&&e.details.currentRev!=null){ toast('Hồ sơ đã được cập nhật sau khi bạn mở. Vui lòng tải lại trước khi quyết định.','err'); await A.refresh().catch(()=>{}); A.rerender(); return; }
        A.fail(e);
      }finally{ busy=false; }
    };
    go(false);
  };

  /* ===== SCR09: nguồn hàng & giữ chỗ ===== */
  const X9=A.s9x;
  A.actions.r9Create=async()=>{
    const r=S.r9; const {p,l}=X9.lotRef(); if(!l) return;
    r.qty=$('r9-qty').value; r.expires=$('r9-exp').value; r.lead=$('r9-lead').value; r.ref=$('r9-ref').value.trim();
    const e={}; const qty=X9.parseQ(r.qty,l.unit);
    if(!(qty>0)) e.qty='Lượng phải lớn hơn 0 và đúng đơn vị của lô.';
    const exp=A.fromInputDT(r.expires); if(!exp||exp<=CFG.now||A.workDaysBetween(CFG.now,exp)>CFG.maxReserveDays) e.exp=`Thời hạn giữ chỗ phải sau hiện tại và không quá ${CFG.maxReserveDays} ngày làm việc.`;
    if(Object.keys(e).length){ r.err=e; return A.rerender(); }
    if(/\d{9,}/.test(r.ref.replace(/[\s-]/g,''))&&!r.warnAck){ r.err={ref:'Không nhập thông tin định danh khách hàng vào mã tham chiếu.'}; r.warnAck=true; toast('Cảnh báo: mã tham chiếu giống số giấy tờ. Bấm Tạo phiếu lần nữa để xác nhận tiếp tục.'); return A.rerender(); }
    if(busy) return; busy=true;
    try{
      const res=await api.post('/reservations',{productId:p.id,lotId:l.id,qty,expiresAt:exp.toISOString(),leadId:r.lead,ref:r.ref,idempotencyKey:r.key});
      if(res.duplicate){ r.err={top:`Yêu cầu đã được ghi nhận trước đó: ${res.reservation.id}.`,lvl:'info'}; await A.refresh(); return A.rerender(); }
      r.err=null; r.warnAck=false; r.qty=''; r.ref=''; r.key=X9.newKey(); await A.refresh();
      const l2=A.prod(p.id).lots.find(x=>x.id===l.id); toast(`Đã tạo ${res.reservation.id}. Khả dụng còn ${X9.fmtQty(A.lotAvail(l2),l2.unit)} ${l2.unit}.`,'ok'); A.rerender();
    }catch(ex){ r.err={top:ex.message,qty:/Vượt/.test(ex.message)?ex.message:undefined}; A.rerender(); }
    finally{ busy=false; }
  };
  A.actions.r9Race=async()=>{
    const {p,l}=X9.lotRef(); if(!l) return; const av=A.lotAvail(l); const a=+(av*0.75).toFixed(UNITS[l.unit].dec), b=+(av*0.5).toFixed(UNITS[l.unit].dec);
    const exp=new Date(CFG.now.getTime()+864e5).toISOString(); const one=(q,t)=>api.post('/reservations',{productId:p.id,lotId:l.id,qty:q,expiresAt:exp,leadId:S.userId,ref:'REF-RACE-'+t,idempotencyKey:`race${t}-${Date.now()}`}).then(()=>true,()=>false);
    const [r1,r2]=await Promise.all([one(a,1),one(b,2)]); await A.refresh().catch(()=>{});
    const l2=(A.prod(p.id)||{lots:[]}).lots.find(x=>x.id===l.id)||l;
    toast(`Hai yêu cầu đồng thời gửi tới máy chủ (${X9.fmtQty(a,l.unit)} + ${X9.fmtQty(b,l.unit)}): ${r1?'yêu cầu 1 được chấp nhận':'yêu cầu 1 bị chặn'}; ${r2?'yêu cầu 2 được chấp nhận':'yêu cầu 2 bị chặn (vượt khả dụng)'}. Khả dụng không âm: ${X9.fmtQty(A.lotAvail(l2),l.unit)}.`,'ok'); A.rerender();
  };
  A.actions.r9Cancel=el=>{ const rs=RESERVATIONS.find(x=>x.id===el.dataset.id);
    A.confirm('Hủy phiếu giữ chỗ',`Hủy ${rs.id}? Khả dụng được hoàn lại ${X9.fmtQty(rs.qty,rs.unit)} ${rs.unit}.`,'Hủy phiếu',()=>act(()=>api.post(`/reservations/${rs.id}/cancel`),'Đã hủy phiếu; khả dụng được hoàn lại.'),'red'); };
  A.actions.r9Transfer=el=>{
    const rs=RESERVATIONS.find(x=>x.id===el.dataset.id);
    A.modal({title:`Chuyển phân phối ${rs.id}`,body:`<div class="fld"><label class="f">Lượng chuyển (tối đa ${X9.fmtQty(rs.qty,rs.unit)} ${rs.unit}) <span class="req">*</span></label><input type="text" id="tr-q" value="${String(rs.qty).replace('.',',')}"><div class="err hidden" id="tr-e1"></div></div><div class="fld"><label class="f">Căn cứ <span class="req">*</span></label><input type="text" id="tr-b" maxlength="50" placeholder="Số xác nhận giao dịch"><div class="err hidden" id="tr-e2"></div></div><div class="xs muted">Chuyển một phần sẽ tách phần còn giữ. Khả dụng không đổi (không trừ giữ chỗ lần hai).</div>`,foot:`<button class="btn sec" data-act="closeModal">Hủy</button><button class="btn" id="tr-ok">Chuyển phân phối</button>`});
    $('tr-ok').onclick=()=>{
      const q=X9.parseQ($('tr-q').value,rs.unit), b=$('tr-b').value.trim(); let bad=false;
      if(!(q>0)||q>rs.qty+1e-9){ const e=$('tr-e1'); e.textContent='Lượng phải lớn hơn 0 và không vượt lượng đang giữ.'; e.classList.remove('hidden'); bad=true; }
      if(!b){ const e=$('tr-e2'); e.textContent='Vui lòng nhập căn cứ phát sinh.'; e.classList.remove('hidden'); bad=true; }
      if(bad) return; A.closeModal();
      act(()=>api.post(`/reservations/${rs.id}/transfer`,{qty:q,basis:b}),`Đã chuyển ${X9.fmtQty(q,rs.unit)} ${rs.unit} thành phân phối. Khả dụng giữ nguyên.`);
    };
  };
  A.actions.m9Add=async()=>{
    const m=S.m9; const {p,l}=X9.lotRef(); if(!l) return;
    m.type=$('m9-type').value; m.qty=$('m9-qty').value; m.basis=$('m9-basis').value.trim();
    const e={}; const q=X9.parseQ(m.qty,l.unit);
    if(!(q>0)) e.qty='Lượng phải lớn hơn 0 và đúng đơn vị của lô.';
    if(!m.basis) e.basis='Vui lòng nhập căn cứ phát sinh.';
    if(Object.keys(e).length){ m.err=e; return A.rerender(); }
    if(busy) return; busy=true;
    try{
      if(m.type==='Phân phối'||m.type==='Hoàn hủy (đảo)'){
        await api.post('/stock/movements',{productId:p.id,lotId:l.id,type:m.type==='Phân phối'?'distribute':'reverse',qty:q,basis:m.basis}); await A.refresh();
        const l2=A.prod(p.id).lots.find(x=>x.id===l.id); toast(`Đã ghi phát sinh. Khả dụng: ${X9.fmtQty(A.lotAvail(l2),l2.unit)} ${l2.unit}.`,'ok');
      }else{
        const nl=m.type==='Tăng hạn mức'?+(l.limit+q).toFixed(3):+(l.limit-q).toFixed(3);
        await api.post('/stock/limit-change',{productId:p.id,lotId:l.id,newLimit:nl,basis:m.basis}); await A.refresh(); toast('Đã tạo hồ sơ duyệt hạn mức (SCR08); số dư chưa thay đổi cho đến khi được duyệt.','ok');
      }
      m.err=null; m.qty=''; m.basis=''; A.rerender();
    }catch(ex){ m.err=/hạn mức/i.test(ex.message)&&!/Vượt/.test(ex.message)?{top:ex.message}:{qty:ex.message}; A.rerender(); }
    finally{ busy=false; }
  };
  A.actions.m9Confirm=()=>{ const {p,l}=X9.lotRef(); if(!l) return; act(()=>api.post('/stock/confirm',{productId:p.id,lotId:l.id}),'Đã cập nhật thời điểm xác nhận số liệu.'); };

  /* ===== SCR10: chính sách hoa hồng ===== */
  const num=v=>parseFloat(String(v).replace(',','.'));
  const polBody=(f,submit)=>({products:f.products,audience:f.audience,basis:f.basis,kind:f.kind,rate:f.kind==='fixed'?num(f.rate):undefined,tierMode:f.kind==='tiered'?f.tierMode:undefined,
    tiers:f.kind==='tiered'?f.tiers.map(t=>({from:t.from,to:t.to,rate:num(t.rate)})):undefined,termRates:f.kind==='term'?f.termRates:undefined,
    from:dstr(f.from),to:dstr(f.to),pointBy:f.pointBy,cond:f.cond,decision:f.decision,retroReason:f.retroReason,endsPrev:!!(f.newVer&&f.endPrev),baseId:f.newVer?f.id:undefined,submit});
  A.actions.s10Save=async()=>{ S.s10.touched=true; const f=S.s10.f; const E=A.s9x.polVal(f).filter(x=>x.lvl==='save'); if(E.length){ S.s10.err=null; toast(E[0].m,'err'); return A.rerender(); }
    const r=await act(()=>api.post('/policies',polBody(f,false)),'Đã lưu nháp chính sách.'); if(r){ S.s10.mode='list'; A.rerender(false); } };
  A.actions.s10Submit=async()=>{ S.s10.touched=true; const f=S.s10.f; const E=A.s9x.polVal(f).filter(x=>x.lvl!=='warn'); if(E.length){ A.rerender(); return; }
    const r=await act(()=>api.post('/policies',polBody(f,true)),'Đã gửi kiểm tra (SCR08). Ví dụ kiểm thử được lưu kèm hồ sơ.'); if(r){ S.s10.mode='list'; A.rerender(false); } };
  A.actions.s10End=el=>{ const c=POLICIES.find(x=>x.id===el.dataset.id&&x.ver==+el.dataset.v);
    A.modal({title:`Ngừng áp dụng ${c.id} v${c.ver}`,body:`<div class="fld"><label class="f">Ngày kết thúc <span class="req">*</span></label><input type="date" id="en-d" value="${A.toInput(new Date(CFG.now.getTime()+30*864e5))}"></div><div class="fld"><label class="f">Căn cứ (số văn bản) <span class="req">*</span></label><input type="text" id="en-b"></div>`,foot:`<button class="btn sec" data-act="closeModal">Hủy</button><button class="btn" id="en-ok">Gửi kiểm tra</button>`});
    $('en-ok').onclick=()=>{ const dt=A.fromInput($('en-d').value), b=$('en-b').value.trim(); if(!dt||dt<c.from) return toast('Ngày kết thúc không được trước ngày bắt đầu.','err'); if(!b) return toast('Vui lòng nhập số văn bản và đính kèm căn cứ.','err');
      A.closeModal(); act(()=>api.post(`/policies/${c.id}/versions/${c.ver}/end`,{endDate:$('en-d').value,basis:b}),'Đã gửi hồ sơ ngừng áp dụng sang SCR08.'); }; };

  /* ===== SCR11: nhập Excel ===== */
  const fileToB64=f=>new Promise((ok,no)=>{ const rd=new FileReader(); rd.onload=()=>ok(b64(rd.result)); rd.onerror=no; rd.readAsArrayBuffer(f); });
  async function validateImport(name,content){
    const s=S.s11; s.err=null; s.info=null;
    try{
      const r=await api.post('/imports/validate',{template:s.tpl,filename:name,...await uploadPayload(content),rule:s.rule});
      if(r.duplicateOf){ s.info=r.message; return A.rerender(); }
      const me=A.me(); const dept=s.dept||me.scope.filter(x=>DEPTS[x])[0];
      s.file={name,size:Math.round(content.length*0.75),real:true};
      s.result={batch:r.batchId,total:r.total,valid:r.valid,errors:r.errors.map(e=>({row:e.row,col:e.col||'',val:String(e.value||''),msg:e.message,hint:e.hint||''})),
        dups:r.duplicates.map(d=>({row:d.row,val:String(d.value||''),msg:d.message,hint:d.hint||''})),
        preview:(r.preview||[]).map((x,i)=>({row:x.row||x.n||i+4,name:x.name||`${x.productId||''}${x.lotId?' / '+x.lotId:''}`,dept:x.dept||dept})),dept,sig:r.batchId};
      s.step=2; A.rerender();
    }catch(e){ s.err=e.message; A.rerender(); }
  }
  A.actions.s11File=async el=>{ const f=el.files[0]; if(!f) return;
    if(!/\.xlsx$/i.test(f.name)){ S.s11.err='Tệp không đúng mẫu '+S.s11.tpl+' phiên bản 1. Vui lòng tải mẫu mới.'; return A.rerender(); }
    if(f.size>5*1048576){ S.s11.err='Tệp vượt giới hạn 5 MB hoặc 2.000 dòng. Vui lòng chia nhỏ.'; return A.rerender(); }
    await validateImport(f.name,await fileToB64(f)); };
  A.actions.s11Sample=()=>{ const t=XLS_TEMPLATES[S.s11.tpl]; validateImport(t.file,t.b64); };
  A.actions.s11Cancel=async()=>{ const r=S.s11.result; if(r){ await api.post(`/imports/${r.batch}/cancel`).catch(()=>{}); } S.s11={...S.s11,step:1,file:null,result:null,err:null,info:'Đã hủy đợt; không tạo dữ liệu.'}; A.rerender(); };
  A.actions.s11Confirm=async()=>{ const s=S.s11; const r=s.result; if(busy) return; busy=true;
    try{ const c=await api.post(`/imports/${r.batch}/commit`,{rule:s.rule}); await A.refresh();
      s.report={batch:r.batch,total:r.total,created:c.created,errors:r.errors.length,skipped:c.skipped||0,ids:c.ids||[],undone:null,submitted:false}; s.step=5; toast(`Đã nhập ${c.created} bản ghi. Không tự công bố.`,'ok'); A.rerender(); }
    catch(e){ A.fail(e); } finally{ busy=false; } };
  A.actions.s11Undo=()=>A.confirm('Hoàn tác đợt','Tạo đợt điều chỉnh để hủy các bản nháp của đợt này (không xóa trực tiếp).','Hoàn tác',async()=>{ const rp=S.s11.report;
    try{ const u=await api.post(`/imports/${rp.batch}/undo`); await A.refresh(); rp.undone=u.adjustmentId; toast(`Đã hoàn tác bằng đợt điều chỉnh ${u.adjustmentId} (${u.cancelled||0} bản nháp).`,'ok'); A.rerender(); }catch(e){ A.fail(e); } },'red');

  /* ===== SCR12: xuất báo cáo (máy chủ ghi nhật ký) ===== */
  const dl=(url,name)=>{ const a=document.createElement('a'); a.href=url; a.download=name; document.body.appendChild(a); a.click(); a.remove(); };
  A.actions.s12Export=()=>{ if(!A.perm('export')) return toast('Bạn chưa có quyền xuất dữ liệu.','err'); dl('/api/reports/products.csv','bao_cao_san_pham.csv'); setTimeout(()=>A.refresh().then(()=>A.rerender()).catch(()=>{}),800); toast('Đang xuất báo cáo; lượt xuất đã được ghi nhật ký.','ok'); };
  A.actions.s12AuditExport=()=>{ if(!A.perm('export')) return; dl('/api/audit.csv','nhat_ky.csv'); setTimeout(()=>A.refresh().then(()=>A.rerender()).catch(()=>{}),800); toast('Đang xuất nhật ký; lượt xuất đã được ghi nhận.','ok'); };
  A.actions.s12KindExport=async el=>{
    if(!A.perm('export')) return toast('Bạn chưa có quyền xuất dữ liệu.','err'); const kind=el.dataset.k;
    try{
      const r=await fetch(`/api/reports/${kind}/export.xlsx`,{credentials:'include',headers:{'x-requested-with':'XMLHttpRequest'}});
      const ct=r.headers.get('content-type')||''; if(!r.ok){ const j=ct.includes('json')?await r.json():{}; throw Object.assign(new Error(j.error||'Lỗi'),{status:r.status}); }
      if(ct.includes('json')){ const j=await r.json(); if(j.queued) toast('Số dòng lớn — đang tạo tệp trên tiến trình nền, bạn sẽ nhận thông báo kèm đường tải khi xong.'); }
      else { const blob=await r.blob(); const u=URL.createObjectURL(blob); const a=document.createElement('a'); a.href=u; a.download=`bao_cao_${kind}.xlsx`; a.click(); setTimeout(()=>URL.revokeObjectURL(u),1000); toast('Đang xuất báo cáo; lượt xuất đã được ghi nhật ký.','ok'); }
    }catch(e){ A.fail(e); }
    setTimeout(()=>A.refresh().then(()=>A.rerender()).catch(()=>{}),800);
  };

  /* ===== SCR13: người dùng & phân quyền ===== */
  A.actions.s13Grant=el=>{ const u=USERS.find(x=>x.id===el.dataset.u); const role=$('g-role').value, to=$('g-to').value, basis=$('g-basis').value.trim();
    if(u.id===S.userId) return toast('Bạn không thể thay đổi quyền của chính mình.','err');
    if(!basis){ S.s13.err='Vui lòng nhập căn cứ hoặc số phiếu yêu cầu.'; return A.rerender(); }
    api.post(`/users/${u.id}/roles`,{role,to:to||undefined,basis}).then(async()=>{ S.s13.err=null; await A.refresh(); toast('Đã cấp vai trò và ghi nhật ký.','ok'); A.rerender(); },e=>{ if(e.status===401) return A.fail(e); S.s13.err=e.message; A.rerender(); }); };
  A.actions.s13Revoke=el=>{ const u=USERS.find(x=>x.id===el.dataset.u); const r=USER_ROLES[u.id][+el.dataset.i];
    A.confirm('Thu hồi vai trò',`Thu hồi ${ROLES[r.role].name} của ${esc(u.name)}?`,'Thu hồi',()=>act(()=>api.del(`/users/${u.id}/roles/${r.gid}`,{reason:'Thao tác thủ công'}),'Đã thu hồi vai trò.'),'red'); };
  A.actions.s13GroupToggle=el=>{ if(!A.hasRole('it')) return; const kind=el.dataset.kind||'group', path=kind==='group'?`/catalog/groups/${el.dataset.code}`:`/catalog/${kind}/${encodeURIComponent(el.dataset.code)}`;
    act(()=>api.put(path,{active:el.dataset.on==='1'}),el.dataset.on==='1'?'Đã kích hoạt lại.':'Đã ngừng sử dụng; dữ liệu đã dùng mục này không bị ảnh hưởng.'); };
  A.actions.s13Perm=async el=>{ const u=USERS.find(x=>x.id===el.dataset.u); if(u.id===S.userId){ el.checked=!el.checked; return; }
    try{ await api.put(`/users/${u.id}/perms/${el.dataset.k}`,{on:el.checked}); await A.refresh(); toast('Đã cập nhật quyền; nhật ký đã ghi.','ok'); }catch(e){ el.checked=!el.checked; A.fail(e); } };
}
})();
