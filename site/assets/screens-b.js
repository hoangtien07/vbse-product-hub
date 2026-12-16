/* ===== SCR07–SCR08: Thêm/sửa sản phẩm, Hàng đợi phê duyệt (+ tác vụ hiệu lực) ===== */
(function(){
const A=window.App, S=A.S, esc=A.esc;
const dd=(y,m,d,h=0,mi=0)=>new Date(y,m-1,d,h,mi);

/* ---------- Kho nháp ---------- */
window.DRAFTS=[];
window.GROUP_ACTIVE={};   // mã nhóm hiển thị -> false nếu IT đã ngừng sử dụng (SCR13); rỗng = coi mọi nhóm đang dùng
window.TYPE_ACTIVE={}; window.UNIT_ACTIVE={}; window.DEPT_ACTIVE={}; window.CHANNEL_ACTIVE={};   // tương tự cho danh mục loại sản phẩm, đơn vị tính, phòng, kênh
A.seq = 12;                                                    // mã sản phẩm không tái sử dụng (BR02)
const baseP = () => ({id:'',name:'',dept:'',type:'capital',channel:'Môi giới',groups:[],short:'',long:'',issuer:'',benefit:'',term:'',termRange:null,noTerm:false,open:null,close:null,minAmt:null,ccy:'VND',audience:[],audienceText:'',conditions:'',riskText:'',risks:[],owner:'',ext:'',approvedBy:'',version:0,effective:null,updated:new Date(CFG.now),state:'draft',distOverride:null,noLimit:false,commission:'',frame:'',policy:'',incentive:'',incentiveUntil:null,priority:false,lots:[],featured:false,docs:[],history:[],editOf:null,ver:'v0.1',creator:'',savedAt:null,rev:1,savedOnce:false,dossier:null});
A.mkDraft = (o) => Object.assign(baseP(),o);
DRAFTS.push(A.mkDraft({id:'CCTG-2026-012',name:'Chứng chỉ tiền gửi kỳ hạn 6 tháng (mới)',dept:'KDV',type:'capital',groups:['KDV'],short:'Kỳ hạn 6 tháng, lãi suất cố định',long:'Chứng chỉ tiền gửi kỳ hạn 6 tháng cho khách hàng cá nhân và tổ chức.',owner:'Nguyễn Văn A',ext:'1180',term:'6 tháng',termRange:[6,6],open:dd(2026,11,15),close:dd(2026,11,10),minAmt:50000000,audience:['Cá nhân','Tổ chức'],conditions:'Có tài khoản chứng khoán tại VBSE; ký hợp đồng mua CCTG theo mẫu được duyệt.',riskText:'',docs:[{name:'Mô tả sản phẩm.pdf',sec:'public',scan:'ok',size:1200000,ver:'v1'}],ver:'v0.3',creator:'u1',savedAt:dd(2026,11,10,15,42),savedOnce:true,rev:1,lots:[],noLimit:true}));
DRAFTS.push(A.mkDraft({id:'QTT-2026-021',name:'Quỹ thị trường tiền tệ KDV',dept:'KDV',type:'capital',groups:['KDV'],short:'Quỹ thị trường tiền tệ thanh khoản cao',long:'Quỹ đầu tư vào công cụ thị trường tiền tệ.',issuer:'Quỹ MM (minh họa)',owner:'Nguyễn Văn A',ext:'1181',term:'Từ 1 tháng',termRange:[1,60],open:dd(2026,11,20),close:null,minAmt:10000000,audience:['Cá nhân','Tổ chức'],conditions:'Có tài khoản chứng khoán.',riskText:'Rủi ro lãi suất; rủi ro thanh khoản của quỹ',risks:['Rủi ro lãi suất; rủi ro thanh khoản của quỹ'],docs:[{name:'Bản cáo bạch.pdf',sec:'public',scan:'ok',size:900000,ver:'v1'}],ver:'v1',state:'checking',creator:'u1',savedAt:dd(2026,11,10,9,5),savedOnce:true,noLimit:true,dossier:'AP-0414',version:1,effective:dd(2026,11,20),commission:'0,20% giá trị phân phối'}));
const _prod=A.prod; A.prod = id => _prod(id) || DRAFTS.find(p=>p.id===id);
A.draftsOf = () => DRAFTS.filter(d=>d.state!=='cancelled'&&A.inScope(d.dept));
const origVisible=A.productVisible;
A.productVisible = p => origVisible(p) || false;

/* ---------- Kiểm tra dữ liệu (SCR07-V01..V12) ---------- */
const TYPE_NEEDS_LOTS=['capital','book'];
function validate(d){
  const L=[]; const add=(field,step,lvl,msg,code)=>L.push({field,step,lvl,msg,code});   // lvl: save | submit | warn
  if(!d.type) add('type',1,'submit','Vui lòng chọn loại sản phẩm.');
  if(!d.name||d.name.trim().length<5||d.name.trim().length>150) add('name',1,'submit','Tên sản phẩm phải từ 5 đến 150 ký tự.','V01');
  else { const dup=PRODUCTS.find(p=>p.state==='published'&&p.dept===d.dept&&A.norm(p.name)===A.norm(d.name.trim())&&p.id!==d.editOf); if(dup) add('name',1,'warn',`Đã có sản phẩm cùng tên đang công bố: ${dup.id}. Kiểm tra trước khi gửi.`,'V02'); }
  if(!d.groups.length) add('groups',1,'submit','Vui lòng chọn ít nhất một nhóm hiển thị.');
  if(!d.short.trim()) add('short',1,'submit','Vui lòng nhập mô tả ngắn (tối đa 200 ký tự).');
  if(!d.long.trim()) add('long',1,'submit','Vui lòng nhập mô tả chi tiết.');
  if(!d.owner) add('owner',1,'submit','Vui lòng chọn người phụ trách.');
  if(d.type==='capital'&&!d.noTerm&&!d.term.trim()) add('term',2,'submit','Vui lòng nhập kỳ hạn đầu tư hoặc chọn “Không kỳ hạn”.');
  if(!d.open) add('open',2,'submit','Vui lòng nhập ngày mở bán.');
  if(d.open&&d.close&&d.close<d.open) add('close',2,'save','Ngày đóng bán không được trước ngày mở bán.','V03');
  if(d.open&&d.open<A.today()&&!d.close||d.open&&d.open<A.today()) add('open',2,'warn','Ngày mở bán đã qua; sản phẩm sẽ hiển thị Đang bán ngay khi được duyệt.','V04');
  if(d.minAmt!=null&&d.minAmt<0) add('minAmt',2,'save','Giá trị không được âm.','V06');
  if(d.type==='capital'&&(d.minAmt==null||d.minAmt==='')) add('minAmt',2,'submit','Vui lòng nhập mức tối thiểu (bắt buộc với sản phẩm vốn).');
  if(!d.audience.length) add('audience',2,'submit','Vui lòng chọn đối tượng khách hàng.');
  if(!d.conditions.trim()) add('conditions',2,'submit','Vui lòng nhập điều kiện tham gia.');
  if(!d.riskText||d.riskText.trim().length<20) add('riskText',2,'submit','Vui lòng nhập rủi ro chính (tối thiểu 20 ký tự).','V05');
  if(TYPE_NEEDS_LOTS.includes(d.type)&&!d.noLimit&&!d.lots.length) add('lots',3,'submit','Khai báo ít nhất một lô hoặc chọn “Không áp dụng hạn mức”.');
  if(d.lots.some(l=>l.limit<0)) add('lots',3,'save','Giá trị không được âm.','V06');
  if(new Set(d.lots.map(l=>l.unit)).size>1) add('lots',3,'save','Một lô chỉ dùng một đơn vị tính. Vui lòng tách lô.','V07');
  if(d.incentive&&!d.incentiveUntil) add('incentiveUntil',4,'submit','Vui lòng nhập ngày hết hạn ưu đãi.','V08');
  if(!d.editOf&&!d.docs.some(x=>x.scan==='ok')) add('docs',5,'submit','Cần ít nhất một tài liệu đã kiểm tra an toàn.','V09');   // sửa bản công bố: dùng lại tài liệu hiện có, không bắt buộc người sửa phải xem được tài liệu hạn chế
  return L;
}
// So với bản đang công bố: chỉ true khi có ít nhất một trường thực sự khác (chuẩn hoá rỗng/null/chưa nhập về cùng một giá trị)
function hasRealChange(d){
  if(!d.editOf) return true;
  const base=A.prod(d.editOf); if(!base) return true;
  const blank=v=>v==null||v===''||(Array.isArray(v)&&!v.length);
  const same=(a,b)=>(blank(a)&&blank(b))||JSON.stringify(a)===JSON.stringify(b);
  const cmp=[[d.minAmt,base.minAmt],[d.incentive,base.incentive],[d.incentiveUntil?A.toInput(d.incentiveUntil):null,base.incentiveUntil?A.toInput(new Date(base.incentiveUntil)):null],
    [d.close?A.toInput(d.close):null,base.close?A.toInput(new Date(base.close)):null],[d.noTerm?'':d.term,base.term],[d.riskText,(base.risks||[]).join('\n')],[d.conditions,base.conditions],[d.short,base.short],[d.long,base.long]];
  return cmp.some(([a,b])=>!same(a,b));
}
const stepOf = f => ({type:1,name:1,groups:1,short:1,long:1,owner:1,term:2,open:2,close:2,minAmt:2,audience:2,conditions:2,riskText:2,lots:3,incentiveUntil:4,docs:5}[f]);
A.validateProduct = validate;

/* ---------- Danh sách SCR07 ---------- */
S.s7={mode:'list',step:1,touched:{},showAll:false,preview:false};
A.screens.scr07 = {
 specId:'SCR07',
 meta(){ if(S.s7.mode==='wizard'){ const d=S.draft; return {title:d&&d.editOf?'Sửa sản phẩm':'Thêm sản phẩm mới',sub:'Biểu mẫu theo loại sản phẩm • Lưu nháp tự do • Chỉ gửi duyệt khi đủ trường bắt buộc',nav:'scr07'}; } return {title:'Sản phẩm của phòng',sub:'Hồ sơ sản phẩm do phòng quản lý • Tạo, sửa, nhân bản và gửi duyệt'}; },
 render(){ return S.s7.mode==='wizard'&&S.draft?wizard():list(); },
 mount(){ if(S.s7.mode==='wizard') refreshForm(); }
};
function list(){
  const canEdit=A.hasRole('entry');
  const mine=[...PRODUCTS.filter(p=>A.inScope(p.dept)&&!p.nodist),...A.draftsOf()];
  const rowsP=mine.sort((a,b)=>(b.savedAt||b.updated)-(a.savedAt||a.updated));
  const feats={}; PRODUCTS.filter(p=>p.featured).forEach(p=>feats[p.dept]=(feats[p.dept]||0)+1);
  const pg=S.s7.page||1;
  return `<div class="btn-row" style="justify-content:space-between;margin-bottom:10px"><div class="small muted">Phòng trong phạm vi: ${esc(A.me().scope.map(s=>DEPTS[s]?DEPTS[s].name:s).join(', '))}${A.hasRole('lead')?' • (lãnh đạo: chỉ xem)':''}</div>${canEdit?`<button class="btn" data-act="s7New">${A.icon('plus',16)} Thêm sản phẩm</button>`:''}</div>
  <div class="card flush"><div class="tbl-wrap"><table class="t"><thead><tr><th>Mã</th><th>Tên sản phẩm</th><th>Phòng</th><th>Trạng thái duyệt</th><th>Phiên bản</th><th>Cập nhật</th>${canEdit?'<th>Tiêu biểu</th>':''}<th></th></tr></thead><tbody>
  ${rowsP.slice(0,pg*15).map(p=>{ const st=A.pStates(p); const isDraft=DRAFTS.includes(p); const editable=canEdit&&isDraft&&['draft','returned'].includes(p.state);
    return `<tr><td class="mono">${esc(p.id)}</td><td><a href="#" data-act="${isDraft?'s7View':'openProd'}" data-id="${p.id}"><b>${esc(p.name)}</b></a></td><td>${A.deptChip(p.dept)}</td><td>${A.chip(st.appr.t,st.appr.c)}${p.dossier?` <span class="xs muted">${p.dossier}</span>`:''}</td><td>${isDraft?esc(p.ver):'v'+p.version}</td><td>${A.fmtDT(p.savedAt||p.updated)}</td>
    ${canEdit?`<td>${!isDraft&&p.state==='published'?`<button class="btn ghost sm" data-act="s7Feat" data-id="${p.id}" title="Chọn sản phẩm tiêu biểu (tối đa 3/phòng)">${p.featured?'★':'☆'}</button>`:''}</td>`:''}
    <td class="nowrap">${editable?`<button class="btn sm sec" data-act="s7Edit" data-id="${p.id}">${p.state==='returned'?'Sửa & gửi lại':'Tiếp tục sửa'}</button>`:''}${canEdit&&!isDraft&&p.state==='published'&&A.inScope(p.dept)?`<button class="btn sm sec" data-act="editProd" data-id="${p.id}">Sửa</button> <button class="btn sm ghost" data-act="s7Clone" data-id="${p.id}">Nhân bản</button>`:''}</td></tr>`; }).join('')||`<tr><td colspan="8" class="empty">Chưa có sản phẩm.</td></tr>`}
  </tbody></table></div></div>${rowsP.length>pg*15?`<div style="text-align:center;margin-top:12px"><button class="btn sec" data-act="s7More">Tải thêm</button></div>`:''}
  <div class="small muted" style="margin-top:8px">Sửa sản phẩm đang công bố tạo phiên bản mới ở trạng thái Nháp; bản đang công bố không đổi cho đến khi bản mới được duyệt và có hiệu lực (SCR07-BR05).</div>`;
}
A.actions.s7More = () => { S.s7.page=(S.s7.page||1)+1; A.rerender(); };
A.actions.s7View = el => { const d=A.prod(el.dataset.id); if(d&&d.state!=='draft'&&d.state!=='returned'){ S.t4='info'; A.go('scr04',d.id); } else A.actions.s7Edit(el); };
A.actions.s7Feat = el => { const p=A.prod(el.dataset.id); const n=PRODUCTS.filter(x=>x.dept===p.dept&&x.featured&&x.id!==p.id).length; if(!p.featured&&n>=3){ A.toast('Mỗi phòng chỉ chọn tối đa 3 sản phẩm tiêu biểu.','err'); return; } p.featured=!p.featured; A.log('Chọn sản phẩm tiêu biểu',p.id,p.featured?'Không':'Có',p.featured?'Có':'Không'); A.rerender(); };
const openWizard = (d,step=1) => { S.draft=d; S.src=d.editOf?null:DRAFTS.find(x=>x.id===d.id); S.s7={mode:'wizard',step,touched:{},showAll:false,preview:false,conflict:null}; S.dirty=false; S.dirtyScreen='scr07'; A.go('scr07',null,{force:true}); A.rerender(false); };
const clone = o => JSON.parse(JSON.stringify(o,function(k,v){ const raw=this[k]; return raw instanceof Date?{__d:raw.getTime()}:v; }),(k,v)=>v&&v.__d!==undefined?new Date(v.__d):v);   // toJSON chạy trước replacer nên phải đọc giá trị gốc qua this[k]
const genCode = type => `${{capital:'SPV',service:'DV',book:'SKH',proprietary:'TD'}[type]||'SP'}-2026-${String(++A.seq).padStart(3,'0')}`;
A.actions.s7New = () => { const me=A.me(); const d=A.mkDraft({id:genCode('capital'),dept:me.dept in DEPTS?me.dept:me.scope[0],creator:me.id,owner:me.name,ext:'',groups:[me.dept in DEPTS?me.dept:me.scope[0]],noLimit:false}); openWizard(d); };
A.actions.s7Edit = el => { const src=DRAFTS.find(x=>x.id===el.dataset.id); const d=clone(src); S.src=src; openWizard(d, 2); S.src=src; S.draft=d; S.s7.touched={close:1,riskText:1}; A.rerender(false); };
A.actions.editProd = el => { const p=PRODUCTS.find(x=>x.id===el.dataset.id); const ex=DRAFTS.find(x=>x.editOf===p.id&&['draft','returned'].includes(x.state)); if(ex){ A.actions.s7Edit({dataset:{id:ex.id}}); return; }
  const d=A.mkDraft({...clone(p),id:p.id+'#v'+(p.version+1),editOf:p.id,state:'draft',ver:`v${p.version}.1`,version:p.version,creator:S.userId,savedOnce:false,riskText:p.risks.join('\n'),noTerm:!p.termRange&&!p.term,rev:1,dossier:null,savedAt:null,lots:p.lots.map(l=>({...l})),docs:p.docs.map(x=>({...x}))});
  openWizard(d); };
A.actions.s7Clone = el => { const p=PRODUCTS.find(x=>x.id===el.dataset.id); const d=A.mkDraft({...clone(p),id:genCode(p.type),name:p.name+' (bản sao)',state:'draft',ver:'v0.1',version:0,creator:S.userId,riskText:p.risks.join('\n'),lots:[],noLimit:p.noLimit,editOf:null,docs:[],history:[],approvedBy:'',dossier:null,savedOnce:false,savedAt:null,rev:1,effective:null}); A.toast('Đã nhân bản — không sao chép trạng thái duyệt, nguồn hàng, lịch sử.'); openWizard(d); };

/* ---------- Wizard ---------- */
const STEPS=['Thông tin chung','Điều kiện & rủi ro','Nguồn hàng','Chính sách & ưu đãi','Tài liệu','Xem trước & gửi duyệt'];
function fw(field,label,req,inner,hint){ return `<div class="fld" data-fw="${field}"><label class="f">${label}${req?' <span class="req">*</span>':''}</label>${inner}${hint?`<div class="hint">${hint}</div>`:''}<div class="err hidden" data-errfor="${field}"></div></div>`; }
const inp=(f,v,extra='')=>`<input type="text" data-fld="${f}" value="${esc(v==null?'':v)}" ${extra}>`;
function wizard(){
  const d=S.draft; const st=S.s7.step;
  const locked=!['draft','returned'].includes(d.state);
  return `<div id="s7-banner"></div><div class="steps" id="s7-steps"></div>
  <div class="grid g-main"><div id="s7-body">${stepBody(d,st)}</div>
  <div class="stack"><div class="card"><div class="card-h"><h3>Trạng thái hồ sơ</h3></div>
    <dl class="dl" style="grid-template-columns:100px 1fr"><dt>Trạng thái</dt><dd>${A.chip(A.pStates(d).appr.t,A.pStates(d).appr.c)}</dd><dt>Phiên bản</dt><dd>${esc(d.ver)}${locked?'':' (chưa khóa)'}</dd><dt>Người lập</dt><dd>${esc(A.uname(d.creator||S.userId))}</dd><dt>Lưu gần nhất</dt><dd id="s7-saved">${d.savedAt?A.fmtDT(d.savedAt):'Chưa lưu'}</dd></dl>
    <div class="xs muted" style="margin-top:8px">Trạng thái không chọn được thủ công; chỉ đổi qua thao tác Gửi / Kiểm tra / Duyệt (SCR07-BR04).</div></div>
   <div class="card"><div class="card-h"><h3>Kiểm tra trước khi gửi</h3></div><div class="checklist" id="s7-check"></div></div>
   <div class="btn-row"><button class="btn sec" data-act="s7Save" ${locked?'disabled':''}>Lưu nháp</button><button class="btn sec" data-act="s7Preview">Xem trước</button><button class="btn" id="s7-submit" data-act="s7Submit" disabled>Gửi kiểm tra</button></div>
   <div class="btn-row">${!d.editOf&&!locked?`<button class="btn ghost sm" data-act="s7Cancel">Hủy nháp</button>`:''}<button class="btn ghost sm" data-act="s7Back">← Danh sách</button></div>
   ${S.src?`<div class="xs muted">Demo đồng thời (V12): <a href="#" data-act="s7Conflict">giả lập người khác vừa lưu hồ sơ này</a></div>`:''}</div></div>`;
}
function stepBody(d,st){
  const locked=!['draft','returned'].includes(d.state);
  const dis=locked?'disabled':'';
  const ps=d.type;
  const typeNote={capital:'Biểu mẫu KDV: tổ chức phát hành, lãi suất hoặc cơ chế lợi nhuận, mức tối thiểu, đối tượng NĐT',service:'Dịch vụ: phí dịch vụ, điều kiện tài khoản, kênh đăng ký',book:'Sách/khóa học: giá bán, lịch khai giảng, giảng viên, ưu đãi đăng ký sớm',proprietary:'Danh mục tự doanh: phân loại bảo mật, đối tượng được xem'}[ps];
  const title=`Bước ${st} • ${STEPS[st-1]}`; const sub=`Loại sản phẩm: ${TYPES[ps]} (${typeNote.split(':')[0]})`;
  let h='';
  if(st===1) h=`<div class="row2">${fw('type','Loại sản phẩm',1,`<select data-fld="type" ${d.savedOnce||dis?'disabled':''}>${Object.keys(TYPES).filter(k=>TYPE_ACTIVE[k]!==false||d.type===k).map(k=>`<option value="${k}" ${d.type===k?'selected':''}>${TYPES[k]}${TYPE_ACTIVE[k]===false?' (đã ngừng sử dụng)':''}</option>`).join('')}</select>`,'Quyết định biểu mẫu; không đổi sau khi lưu lần đầu')}${fw('id','Mã sản phẩm',1,`<input type="text" readonly value="${esc(d.id)}">`,'Tự sinh theo mẫu &lt;NHÓM&gt;-&lt;NĂM&gt;-&lt;STT&gt;; không tái sử dụng')}</div>
   ${fw('name','Tên sản phẩm',1,inp('name',d.name,(d.editOf?'disabled':dis)+' maxlength="150"'),d.editOf?'Không đổi được tên sản phẩm đã công bố; cần đổi tên hoàn toàn thì tạo sản phẩm mới':'5–150 ký tự; không trùng tên với sản phẩm đang công bố cùng phòng')}
   <div class="row2">${fw('dept','Phòng sở hữu',1,`<input type="text" readonly value="${esc(DEPTS[d.dept]?DEPTS[d.dept].name:d.dept)} (theo quyền)">`)}${fw('groups','Nhóm hiển thị',1,`<div class="inl" style="flex-wrap:wrap">${Object.values(DEPTS).filter(x=>(x.id!=='TD'||A.perm('proprietary'))&&(GROUP_ACTIVE[x.id]!==false||d.groups.includes(x.id))).map(x=>{const off=GROUP_ACTIVE[x.id]===false; return `<label class="inl small"><input type="checkbox" data-fldm="groups" value="${x.id}" ${d.groups.includes(x.id)?'checked':''} ${off?'disabled':dis}> ${esc(x.name)}${off?' <span class="xs muted">(đã ngừng sử dụng — chỉ giữ lại vì đã chọn)</span>':''}</label>`;}).join('')}</div>`,'Một sản phẩm gắn nhiều nhóm hiển thị không phát sinh nhiều hạn mức')}</div>
   ${fw('short','Mô tả ngắn',1,inp('short',d.short,dis+' maxlength="200"'),'≤ 200 ký tự (dùng trên thẻ ở SCR03)')}
   ${fw('long','Mô tả chi tiết',1,`<textarea data-fld="long" maxlength="5000" ${dis}>${esc(d.long)}</textarea>`,'≤ 5.000 ký tự')}
   <div class="row2">${fw('owner','Người phụ trách',1,`<select data-fld="owner" ${dis}><option value="">— Chọn —</option>${USERS.filter(u=>u.status==='active'&&(u.scope.includes(d.dept)||u.dept===d.dept)).map(u=>`<option ${d.owner===u.name?'selected':''}>${esc(u.name)}</option>`).join('')}</select>`,'Người dùng hoạt động thuộc phòng')}${fw('ext','Máy lẻ / email nội bộ',0,inp('ext',d.ext,dis))}</div>
   ${fw('issuer','Tổ chức phát hành / đơn vị cung cấp',0,inp('issuer',d.issuer,dis))}`;
  if(st===2) h=`<div class="row2">${fw('id','Mã sản phẩm',1,`<input type="text" readonly value="${esc(d.id)} (tự sinh, không sửa được)">`)}${fw('dept','Phòng sở hữu',1,`<input type="text" readonly value="${esc(DEPTS[d.dept]?DEPTS[d.dept].name:d.dept)} (theo quyền)">`)}</div>
   <div class="row3">${fw('term','Kỳ hạn đầu tư',d.type==='capital'&&!d.noTerm,inp('term',d.term,dis+' placeholder="Ví dụ: 6 tháng"')+`<label class="inl small" style="margin-top:4px"><input type="checkbox" data-fldb="noTerm" ${d.noTerm?'checked':''} ${dis}> Không kỳ hạn</label>`,'Kỳ hạn đầu tư tách biệt thời gian mở/đóng bán')}
    ${fw('open','Mở bán',1,`<input type="date" data-fldd="open" value="${A.toInput(d.open)}" ${dis}>`)}${fw('close','Đóng bán',0,`<input type="date" data-fldd="close" value="${A.toInput(d.close)}" ${dis}>`,'Để trống = mở vô thời hạn')}</div>
   <div class="row3">${fw('minAmt','Mức tối thiểu',d.type==='capital',`<input type="text" inputmode="numeric" data-fldn="minAmt" value="${d.minAmt==null?'':A.num(d.minAmt)}" ${dis}>`,'Định dạng 100.000.000 đồng')}${fw('ccy','Tiền tệ',1,`<select data-fld="ccy" ${dis}><option ${d.ccy==='VND'?'selected':''}>VND</option></select>`)}
   ${fw('audience','Đối tượng khách hàng',1,`<div class="inl" style="flex-wrap:wrap">${AUDIENCES.map(a=>`<label class="inl small"><input type="checkbox" data-fldm="audience" value="${a}" ${d.audience.includes(a)?'checked':''} ${dis}> ${a}</label>`).join('')}</div>`)}</div>
   ${fw('riskText','Rủi ro chính',1,`<textarea data-fld="riskText" placeholder="Chưa nhập nội dung rủi ro…" ${dis}>${esc(d.riskText)}</textarea>`,'Bắt buộc trước khi gửi duyệt; không thay bằng nội dung quảng bá')}
   ${fw('conditions','Điều kiện tham gia',1,`<textarea data-fld="conditions" ${dis}>${esc(d.conditions)}</textarea>`)}`;
  if(st===3) h=`<label class="inl" style="margin-bottom:10px"><input type="checkbox" data-fldb="noLimit" ${d.noLimit?'checked':''} ${dis}> Không áp dụng hạn mức (hiển thị “Không áp dụng”, không ghi bằng 0)</label>
   ${d.noLimit?'<div class="msg info">Sản phẩm không quản lý hạn mức; nguồn hàng hiển thị chữ “Không áp dụng”.</div>':`<div class="tbl-wrap"><table class="t"><thead><tr><th>Mã lô</th><th>Đơn vị</th><th>Hạn mức ban đầu</th><th></th></tr></thead><tbody>${d.lots.map((l,i)=>`<tr><td><input type="text" data-lot="${i}" data-k="id" value="${esc(l.id)}" ${dis}></td><td><select data-lot="${i}" data-k="unit" ${dis}>${['tỷ đồng','cuốn','suất','triệu đồng'].filter(u=>UNIT_ACTIVE[u]!==false||l.unit===u).map(u=>`<option ${l.unit===u?'selected':''}>${u}${UNIT_ACTIVE[u]===false?' (đã ngừng)':''}</option>`).join('')}</select></td><td><input type="text" inputmode="decimal" data-lot="${i}" data-k="limit" value="${l.limit==null?'':String(l.limit).replace('.',',')}" ${dis}></td><td><button class="btn ghost sm" data-act="s7LotDel" data-i="${i}">Xóa</button></td></tr>`).join('')||`<tr><td colspan="4" class="muted">Chưa có lô nào.</td></tr>`}</tbody></table></div><div class="btn-row" style="margin-top:10px"><button class="btn sec sm" data-act="s7LotAdd" ${dis}>+ Thêm lô</button></div>`}
   <div class="err hidden" data-errfor="lots" style="margin-top:8px"></div><div class="xs muted" style="margin-top:8px">Bước này chỉ khai báo lô và hạn mức ban đầu; phát sinh nguồn hàng ghi ở SCR09. Hạn mức ban đầu sẽ được duyệt cùng hồ sơ.</div>`;
  if(st===4){ const pols=POLICIES.filter(c=>c.state==='published'&&d.dept&&c.products.some(id=>{const q=PRODUCTS.find(x=>x.id===id);return q&&q.dept===d.dept;})); h=`${fw('policy','Chính sách hoa hồng liên kết',0,`<select data-fld="policy" ${dis}><option value="">— Không liên kết —</option>${[...new Set(pols.map(c=>c.id))].map(id=>`<option ${d.policy===id?'selected':''}>${id}</option>`).join('')}</select>`,'Chọn chính sách đã có ở SCR10; tạo mới tại SCR10')}
   <div class="row2">${fw('incentive','Ưu đãi NĐT',0,inp('incentive',d.incentive,dis+' placeholder="Ví dụ: Lãi suất cộng thêm +0,10%/năm"'))}${fw('incentiveUntil','Hạn ưu đãi',!!d.incentive,`<input type="date" data-fldd="incentiveUntil" value="${A.toInput(d.incentiveUntil)}" ${dis}>`,'Bắt buộc khi có ưu đãi; ưu đãi quá hạn không hiển thị')}</div>
   <div class="msg info" style="margin-top:6px">${A.icon('info',16)}<div class="small">Ưu đãi NĐT là khối riêng, không cộng vào hoa hồng cán bộ.</div></div>`; }
  if(st===5) h=`<div class="row3"><div class="fld"><label class="f">Mức bảo mật</label><select id="s7-sec"><option value="public">Công khai</option><option value="internal" selected>Nội bộ</option><option value="restricted">Nội bộ – hạn chế</option></select></div><div class="fld" style="grid-column:span 2"><label class="f">Tải tài liệu (PDF, DOCX, XLSX, PPTX ≤ 20 MB)</label><input type="file" data-change="s7File" accept=".pdf,.docx,.xlsx,.pptx" multiple ${dis}></div></div>
   <div class="btn-row" style="margin-bottom:10px"><button class="btn sec sm" data-act="s7DocSample" ${dis}>+ Thêm tài liệu mẫu</button><span class="xs muted">Tệp tên chứa “virus” sẽ bị cách ly để thử kịch bản quét mã độc.</span></div>
   <div class="err hidden" data-errfor="docs" style="margin-bottom:8px"></div>
   <table class="t"><thead><tr><th>Tên tệp</th><th>Mức bảo mật</th><th>Kích thước</th><th>Trạng thái quét</th><th></th></tr></thead><tbody>${d.docs.map((x,i)=>`<tr><td>${esc(x.name)}</td><td>${{public:'Công khai',internal:'Nội bộ',restricted:'Nội bộ – hạn chế'}[x.sec]}</td><td>${x.size?A.num(x.size/1048576,1)+' MB':'—'}</td><td>${x.scan==='ok'?A.chip('Đã quét an toàn','green'):x.scan==='pending'?A.chip('Đang quét…','amber'):A.chip('Phát hiện mã độc – cách ly','red')}</td><td><button class="btn ghost sm" data-act="s7DocDel" data-i="${i}">Xóa</button></td></tr>`).join('')||`<tr><td colspan="5" class="muted">Chưa có tài liệu.</td></tr>`}</tbody></table>`;
  if(st===6){ const sk=d; h=`<div class="msg info">${A.icon('eye',16)}<div><b>XEM TRƯỚC</b> — hiển thị như SCR04 với dữ liệu nháp. Khi gửi kiểm tra, phiên bản bị khóa và hệ thống lưu ảnh chụp dữ liệu và tài liệu (SCR07-BR06).</div></div>
   <div class="card"><div class="card-h"><h3>${esc(d.name||'(chưa đặt tên)')}</h3><span class="grow"></span>${A.chip(TYPES[d.type],'blue')}</div><p class="muted" style="margin:0 0 8px">${esc(d.long||d.short||'')}</p>
   <dl class="dl"><dt>Mã sản phẩm</dt><dd>${esc(d.id)}</dd><dt>Phòng sở hữu</dt><dd>${esc(DEPTS[d.dept]?DEPTS[d.dept].name:'')}</dd><dt>Kỳ hạn</dt><dd>${esc(d.noTerm?'Không kỳ hạn':d.term||'—')}</dd><dt>Mở bán – đóng bán</dt><dd>${A.fmtDate(d.open)} – ${d.close?A.fmtDate(d.close):'(mở vô thời hạn)'}</dd><dt>Mức tối thiểu</dt><dd>${d.minAmt?A.money(d.minAmt):'—'}</dd><dt>Đối tượng</dt><dd>${esc(d.audience.join('; ')||'—')}</dd><dt>Rủi ro chính</dt><dd>${esc(d.riskText||'—')}</dd><dt>Điều kiện</dt><dd>${esc(d.conditions||'—')}</dd><dt>Nguồn hàng</dt><dd>${d.noLimit?'Không áp dụng':d.lots.map(l=>`${esc(l.id)}: ${A.num(l.limit||0,UNITS[l.unit].dec)} ${l.unit}`).join('; ')||'—'}</dd><dt>Ưu đãi NĐT</dt><dd>${esc(d.incentive?d.incentive+(d.incentiveUntil?' (đến '+A.fmtDate(d.incentiveUntil)+')':''):'—')}</dd><dt>Tài liệu</dt><dd>${d.docs.map(x=>esc(x.name)).join('; ')||'—'}</dd></dl></div>`; }
  const nav=`<div class="btn-row" style="justify-content:space-between;margin-top:14px"><button class="btn sec" data-act="s7Step" data-d="-1" ${st===1?'disabled':''}>← Quay lại</button><button class="btn" data-act="s7Step" data-d="1" ${st===6?'disabled':''}>Tiếp tục →</button></div>`;
  return `<div class="card navy-h"><div class="hd"><h3>${title}</h3><div class="sub">${sub}</div></div><div class="bd">${h}${nav}</div></div>`;
}
// Cập nhật lỗi và trạng thái nút theo dữ liệu hiện tại mà không vẽ lại toàn bộ wizard khi đang nhập.
function refreshForm(){
  const d=S.draft; if(!d) return; const L=validate(d); const t=S.s7.touched, all=S.s7.showAll;
  document.querySelectorAll('[data-errfor]').forEach(e=>{ const f=e.dataset.errfor; const it=L.find(x=>x.field===f&&(x.lvl!=='warn'||true)); const show=it&&(t[f]||all||it.lvl==='save'&&t[f]); e.classList.toggle('hidden',!show); e.textContent=show?it.msg:''; e.style.color=it&&it.lvl==='warn'?'#9a6700':''; const w=e.closest('.fld'); if(w) w.classList.toggle('invalid',!!(show&&it.lvl!=='warn')); });
  const missing=L.filter(x=>x.lvl!=='warn'); const anyT=Object.keys(t).length||all;
  const noChange=d.editOf&&!missing.length&&!hasRealChange(d);
  const ban=document.getElementById('s7-banner'); if(ban){ ban.innerHTML=(anyT&&missing.length)?`<div class="msg block">${A.icon('info',16)}<div>Còn <b>${missing.length}</b> trường bắt buộc chưa hoàn thiện. Bạn vẫn có thể <b>Lưu nháp</b>, nhưng nút <b>Gửi kiểm tra</b> sẽ mở khi đủ thông tin.${missing.slice(0,4).map(x=>` <a href="#" data-act="s7Jump" data-s="${x.step}">${esc(({name:'Tên',riskText:'Rủi ro chính',open:'Ngày mở bán',close:'Ngày đóng bán',docs:'Tài liệu',minAmt:'Mức tối thiểu',audience:'Đối tượng',conditions:'Điều kiện',groups:'Nhóm',short:'Mô tả ngắn',long:'Mô tả chi tiết',owner:'Người phụ trách',term:'Kỳ hạn',lots:'Nguồn hàng',incentiveUntil:'Hạn ưu đãi'})[x.field]||x.field)}</a>`).join(' •')}</div></div>`
    :noChange?`<div class="msg info">${A.icon('info',16)}<div>Chưa có thay đổi nào so với bản đang công bố — không cần gửi kiểm tra.</div></div>`:''; }
  const sEl=document.getElementById('s7-steps'); if(sEl) sEl.innerHTML=STEPS.map((s,i)=>{ const n=i+1; const bad=(anyT)&&missing.some(x=>x.step===n)&&(n<S.s7.step||all||Object.keys(t).some(f=>stepOf(f)===n)); const done=!missing.some(x=>x.step===n)&&n<S.s7.step; return `<div class="step ${S.s7.step===n?'cur':''} ${done?'done':''} ${bad&&!done&&S.s7.step!==n?'bad':''}" data-act="s7Jump" data-s="${n}"><div class="c">${done?'✓':n}</div>${s}</div>`; }).join('');
  const has=(f)=>!L.some(x=>x.field===f&&x.lvl!=='warn');
  const ck=document.getElementById('s7-check'); if(ck) ck.innerHTML=[['Thông tin chung đầy đủ',['name','groups','short','long','owner','type']],['Rủi ro chính',['riskText']],['Ngày mở/đóng bán hợp lệ',['open','close']],['Ít nhất 1 tài liệu đã quét',['docs']],['Nguồn hàng & ưu đãi hợp lệ',['lots','incentiveUntil','minAmt','audience','conditions','term']],['Mã không trùng',[]]].map(([l,fs])=>`<label><input type="checkbox" ${fs.every(has)?'checked':''} disabled> ${l}</label>`).join('');
  const sb=document.getElementById('s7-submit'); if(sb) sb.disabled=missing.length>0||!['draft','returned'].includes(d.state)||noChange;
}
function setField(el){
  const d=S.draft; const f=el.dataset.fld||el.dataset.fldm||el.dataset.fldb||el.dataset.fldd||el.dataset.fldn;
  if(el.dataset.fldm){ const a=d[f]; if(el.checked){ if(!a.includes(el.value)) a.push(el.value); } else { const i=a.indexOf(el.value); if(i>=0) a.splice(i,1); } if(f==='groups'&&!d.groups.length){} }
  else if(el.dataset.fldb){ d[f]=el.checked; if(f==='noTerm'&&el.checked) d.term=''; if(f==='noLimit'&&el.checked) d.lots=[]; }
  else if(el.dataset.fldd){ d[f]=A.fromInput(el.value); }
  else if(el.dataset.fldn){ const v=el.value.replace(/\./g,'').replace(/,/g,'.').trim(); d[f]=v===''?null:parseFloat(v); if(isNaN(d[f])) d[f]=null; }
  else if(f==='type'){ d.type=el.value; d.id=genCode(d.type); if(d.type!=='capital'&&d.type!=='book') d.noLimit=true; else d.noLimit=false; S.s7.touched[f]=1; S.dirty=true; document.getElementById('s7-body').innerHTML=stepBody(d,S.s7.step); refreshForm(); return; }
  else d[f]=el.value;
  if(f==='riskText') d.risks=d.riskText?[d.riskText]:[];
  if(f==='term') d.termRange=null;
  if(f==='audience') d.audienceText=d.audience.join('; ');
  S.s7.touched[f]=1; S.dirty=true; S.dirtyScreen='scr07';
  if(f==='noTerm'||f==='noLimit'){ document.getElementById('s7-body').innerHTML=stepBody(d,S.s7.step); }
  refreshForm();
}
document.addEventListener('change',e=>{ if(S.cur!=='scr07'||S.s7.mode!=='wizard') return; const el=e.target; if(el.dataset&&(el.dataset.fld||el.dataset.fldm||el.dataset.fldb||el.dataset.fldd||el.dataset.fldn)) setField(el);
  else if(el.dataset&&el.dataset.lot!==undefined){ const d=S.draft; const l=d.lots[+el.dataset.lot]; const k=el.dataset.k; if(k==='limit'){ const v=parseFloat(el.value.replace(',','.')); l.limit=isNaN(v)?null:v; } else l[k]=el.value; l.updated=new Date(CFG.now); l.dist=0; l.hold=0; S.s7.touched.lots=1; S.dirty=true; refreshForm(); } });
A.actions.s7LotAdd = () => { const d=S.draft; d.lots.push({id:'L'+String(d.lots.length+1).padStart(2,'0'),unit:d.type==='book'?'cuốn':'tỷ đồng',limit:null,dist:0,hold:0,updated:new Date(CFG.now)}); S.dirty=true; document.getElementById('s7-body').innerHTML=stepBody(d,3); refreshForm(); };
A.actions.s7LotDel = el => { S.draft.lots.splice(+el.dataset.i,1); S.dirty=true; document.getElementById('s7-body').innerHTML=stepBody(S.draft,3); refreshForm(); };
A.actions.s7Step = el => { S.s7.step=Math.min(6,Math.max(1,S.s7.step+ +el.dataset.d)); document.getElementById('s7-body').innerHTML=stepBody(S.draft,S.s7.step); refreshForm(); document.getElementById('main').scrollTop=0; };
A.actions.s7Jump = el => { S.s7.step=+el.dataset.s; document.getElementById('s7-body').innerHTML=stepBody(S.draft,S.s7.step); refreshForm(); };
A.actions.s7Preview = () => { S.s7.step=6; document.getElementById('s7-body').innerHTML=stepBody(S.draft,6); refreshForm(); };
A.actions.s7File = el => {
  const d=S.draft; const sec=document.getElementById('s7-sec').value;
  [...el.files].forEach(f=>{
    const ext=(f.name.split('.').pop()||'').toLowerCase();
    if(!['pdf','docx','xlsx','pptx'].includes(ext)||f.size>20*1048576){ A.toast('Tệp không hợp lệ: chỉ nhận PDF, DOCX, XLSX, PPTX tối đa 20 MB.','err'); return; }   // V10
    addDoc(f.name,f.size,sec);
  });
  el.value='';
};
function addDoc(name,size,sec){ const d=S.draft; const doc={name,sec,scan:'pending',size,ver:'v1'}; d.docs.push(doc); S.dirty=true; S.s7.touched.docs=1; document.getElementById('s7-body').innerHTML=stepBody(d,5); refreshForm();
  setTimeout(()=>{ doc.scan=/virus|malware/i.test(name)?'bad':'ok'; if(S.cur==='scr07'&&S.s7.mode==='wizard'&&S.s7.step===5){ document.getElementById('s7-body').innerHTML=stepBody(S.draft,5); } refreshForm(); if(doc.scan==='bad') A.toast('Phát hiện mã độc — tệp bị cách ly, không tính là tài liệu hợp lệ.','err'); },1400); }
A.actions.s7DocSample = () => { const n=S.draft.docs.length+1; addDoc(`Tai_lieu_mau_${n}.pdf`,1.4*1048576,document.getElementById('s7-sec').value); };
A.actions.s7DocDel = el => { S.draft.docs.splice(+el.dataset.i,1); S.dirty=true; document.getElementById('s7-body').innerHTML=stepBody(S.draft,5); refreshForm(); };
A.actions.s7Conflict = () => { if(!S.src) return; S.src.rev++; S.src.savedAt=new Date(CFG.now); S.src.lastBy='Trần Thị B'; A.toast('Đã giả lập: Trần Thị B vừa lưu hồ sơ này. Thử Lưu nháp để thấy cảnh báo xung đột.'); };
A.actions.s7Save = () => {
  const d=S.draft; const L=validate(d); S.s7.showAll=true;
  const blockers=L.filter(x=>x.lvl==='save');
  if(blockers.length){ refreshForm(); A.toast(blockers[0].msg,'err'); return; }
  if(S.src && S.src.rev!==d.rev){ A.modal({title:'Xung đột phiên bản',body:`<div class="msg block" style="margin:0">Hồ sơ đã được ${esc(S.src.lastBy||'người khác')} cập nhật lúc ${A.fmtTime(S.src.savedAt)}. Tải lại để xem thay đổi trước khi lưu.</div>`,foot:`<button class="btn sec" data-act="closeModal">Đóng</button><button class="btn" id="cf-ok">Tải lại bản mới</button>`}); document.getElementById('cf-ok').onclick=()=>{ A.closeModal(); S.draft=clone(S.src); S.s7.touched={}; S.dirty=false; A.rerender(false); }; return; }    // V12
  persist(d); A.toast(`Đã lưu nháp ${d.ver} lúc ${A.fmtTime(CFG.now)}.`,'ok'); refreshForm();
};
function persist(d){
  d.savedOnce=true; d.savedAt=new Date(CFG.now); d.updated=new Date(CFG.now);
  const m=/^v(\d+)\.(\d+)$/.exec(d.ver); if(m) d.ver=`v${m[1]}.${+m[2]+1}`;
  d.termRange=d.termRange||termRange(d.term);
  let ex=DRAFTS.find(x=>x.id===d.id);
  if(!ex){ ex=clone(d); DRAFTS.unshift(ex); } else { d.rev=(ex.rev||1); const keep=ex; Object.assign(ex,clone(d)); }
  S.src=ex; d.rev=ex.rev; S.dirty=false;
  const sv=document.getElementById('s7-saved'); if(sv) sv.textContent=A.fmtDT(d.savedAt);
}
function termRange(t){ const m=/(\d+)\s*(?:–|-)?\s*(\d+)?\s*tháng/.exec(t||''); if(!m) return null; return [+m[1],+(m[2]||m[1])]; }
A.actions.s7Cancel = () => A.confirm('Hủy nháp','Nháp sẽ được đánh dấu hủy (không xóa cứng) và mã sản phẩm không được tái sử dụng.','Hủy nháp',()=>{ const d=S.draft; const ex=DRAFTS.find(x=>x.id===d.id); if(ex) ex.state='cancelled'; A.log('Hủy nháp',d.id,'Nháp','Đã hủy'); S.dirty=false; S.s7.mode='list'; A.toast('Đã hủy nháp.'); A.rerender(false); },'red');
A.actions.s7Back = () => { const go=()=>{ S.dirty=false; S.s7.mode='list'; S.draft=null; A.rerender(false); }; if(S.dirty){ A.modal({title:'Thay đổi chưa lưu',body:`<div class="msg warn" style="margin:0">Bạn có thay đổi chưa lưu. Rời trang?</div>`,foot:`<button class="btn sec" data-act="closeModal">Ở lại</button><button class="btn red" id="lv-ok">Rời trang</button>`}); document.getElementById('lv-ok').onclick=()=>{A.closeModal();go();}; } else go(); };
A.actions.s7Submit = () => {
  const d=S.draft; const L=validate(d).filter(x=>x.lvl!=='warn'); if(L.length){ S.s7.showAll=true; refreshForm(); return; }
  const warns=validate(d).filter(x=>x.lvl==='warn'&&x.code==='V02');
  const doIt=()=>{
    persist(d); const ex=DRAFTS.find(x=>x.id===d.id);
    const isEdit=!!d.editOf; const base=isEdit?PRODUCTS.find(p=>p.id===d.editOf):null;
    let diff=[];
    if(isEdit){ const cmp=[['Mức tối thiểu',base.minAmt?A.money(base.minAmt):'—',d.minAmt?A.money(d.minAmt):'—'],['Ưu đãi NĐT',base.incentive||'—',d.incentive||'—'],['Ngày đóng bán',base.close?A.fmtDate(base.close):'(mở vô thời hạn)',d.close?A.fmtDate(d.close):'(mở vô thời hạn)'],['Kỳ hạn',base.term||'—',d.term||'—'],['Rủi ro chính',base.risks.join('; '),d.riskText]]; diff=cmp.filter(c=>c[1]!==c[2]).map(c=>({f:c[0],o:c[1],n:c[2]})); diff.push({f:'Phiên bản',o:'v'+base.version,n:'v'+(base.version+1)}); }
    else diff=[{f:'Mã sản phẩm',o:'—',n:d.id},{f:'Tên sản phẩm',o:'—',n:d.name},{f:'Kỳ hạn',o:'—',n:d.noTerm?'Không kỳ hạn':d.term},{f:'Mức tối thiểu',o:'—',n:d.minAmt?A.money(d.minAmt):'—'},{f:'Rủi ro chính',o:'—',n:d.riskText}];
    ex.state='checking'; ex.rev++; d.state='checking';
    if(ex.dossier&&(DOSSIERS.find(x=>x.id===ex.dossier)||{}).step==='returned'){ const ds=DOSSIERS.find(x=>x.id===ex.dossier); ds.step='checking'; ds.rev++; ds.diff=diff; ds.history.push({step:'Gửi lại',by:A.me().name,at:new Date(CFG.now),dec:'Gửi',note:'Đã sửa theo yêu cầu.'}); A.notify({type:'approval',title:`Hồ sơ ${ds.id} chờ kiểm tra (gửi lại)`,body:ds.title,route:['scr08',ds.id],to:A.usersBy('checker',d.dept).map(u=>u.id)}); A.log('Gửi lại kiểm tra',d.id,'Yêu cầu sửa','Chờ kiểm tra',ds.id); }
    else { const ds=A.makeDossier({type:isEdit?'Sửa sản phẩm':'Sản phẩm mới',objType:'product',objId:isEdit?d.editOf:d.id,title:isEdit?`${base.name} — sửa phiên bản v${base.version+1}`:`${d.name} (mới)`,dept:d.dept,diff,effective:d.open&&d.open>A.today()?d.open:new Date(CFG.now),payload:isEdit?{draftId:d.id}:{},note:''}); ex.dossier=ds.id; }
    S.dirty=false; S.s7.mode='list'; S.draft=null; A.toast('Đã gửi kiểm tra: phiên bản bị khóa, trưởng phòng đã nhận thông báo.','ok'); A.rerender(false);
  };
  if(warns.length) A.confirm('Cảnh báo',warns[0].msg,'Vẫn gửi',doIt); else doIt();
};

/* ================= SCR08 ================= */
S.s8={sel:null,type:'all',status:null,openRev:null};
const roleName={checking:'Chờ kiểm tra',approving:'Chờ duyệt',returned:'Yêu cầu sửa',rejected:'Từ chối',done:'Đã duyệt'};
const dueOf = d => { const x=new Date(d.at); let n=0; while(n<CFG.slaDays){ x.setDate(x.getDate()+1); if(x.getDay()!==0&&x.getDay()!==6) n++; } return x; };
A.screens.scr08 = {
 specId:'SCR08',
 meta:()=>({title:'Hàng đợi phê duyệt',sub:'Kiểm tra, trả lại, duyệt hồ sơ • Tách bạch người lập – kiểm tra – duyệt'}),
 render(arg){
  const f=S.s8; const me=A.me();
  if(!f.status) f.status=A.hasRole('entry')&&!A.hasRole('checker','approver')?'own':'mine';
  if(arg){ f.sel=arg; f.openRev=(DOSSIERS.find(x=>x.id===arg)||{}).rev; }
  const own=DOSSIERS.filter(x=>x.by===me.id);
  const scoped=DOSSIERS.filter(x=>me.scope.includes(x.dept)||x.by===me.id);
  const mineQ=scoped.filter(x=>A.canProcess(x));
  const returned=scoped.filter(x=>x.history.some(h=>h.by===me.name&&h.dec==='Trả lại'));
  const monthDone=scoped.filter(x=>x.step==='done'&&x.decidedAt&&x.decidedAt.getMonth()===CFG.now.getMonth());
  let rows=f.status==='mine'?mineQ:f.status==='returned'?returned:f.status==='own'?own:scoped.filter(x=>['done','rejected'].includes(x.step)||x.history.some(h=>h.by===me.name));
  if(f.type!=='all') rows=rows.filter(x=>x.type===f.type);
  const d=DOSSIERS.find(x=>x.id===f.sel);
  const types=['Sản phẩm mới','Sửa sản phẩm','Chính sách','Gia hạn','Hạn mức','Khôi phục'];
  return `<div class="grid g4" style="margin-bottom:14px">${[['Chờ tôi xử lý',mineQ.length,'mine'],['Tôi đã trả lại',returned.length,'returned'],['Đã duyệt trong tháng',monthDone.length,null],['Không được xử lý (do mình lập)',own.length,'own']].map(k=>`<div class="card kpi" ${k[2]?`data-act="s8Status" data-v="${k[2]}"`:'style="cursor:default"'}><div><div class="num">${k[1]}</div><div class="lbl">${k[0]}</div></div></div>`).join('')}</div>
  <div class="grid g-main2"><div class="stack"><div class="inl" style="flex-wrap:wrap"><select data-change="s8Type" style="width:200px"><option value="all">Tất cả loại hồ sơ</option>${types.map(t=>`<option ${f.type===t?'selected':''}>${t}</option>`).join('')}</select><select data-change="s8StatusSel" style="width:220px">${[['mine','Chờ tôi xử lý'],['returned','Tôi đã trả lại'],['done','Đã xử lý'],['own','Hồ sơ tôi lập']].map(o=>`<option value="${o[0]}" ${f.status===o[0]?'selected':''}>${o[1]}</option>`).join('')}</select></div>
   <div class="card flush"><div class="tbl-wrap"><table class="t"><thead><tr><th>Mã hồ sơ</th><th>Đối tượng</th><th>Loại</th><th>Bước</th><th>Gửi lúc</th><th>Hạn xử lý</th></tr></thead><tbody>
   ${rows.map(x=>{ const due=dueOf(x); const over=['checking','approving'].includes(x.step)&&due<CFG.now; return `<tr class="click ${x.by===me.id?'dim':''}" data-act="s8Open" data-id="${x.id}" style="${f.sel===x.id?'background:#eef4ff':''}"><td class="mono"><b>${x.id}</b></td><td>${esc(x.title)}</td><td>${esc(x.type)}</td><td>${A.chip(roleName[x.step],x.step==='done'?'green':x.step==='rejected'?'red':x.step==='returned'?'amber':'blue')}</td><td>${A.fmtShort(x.at)}</td><td>${['checking','approving'].includes(x.step)?(over?`<span class="chip red">Quá hạn ${A.fmtDate(due)}</span>`:A.fmtDate(due)):'—'}</td></tr>`; }).join('')||`<tr><td colspan="6" class="empty">Không có hồ sơ phù hợp.</td></tr>`}
   </tbody></table></div></div></div>
   <div>${d?detail(d):`<div class="card empty">Chọn một hồ sơ để xem so sánh phiên bản và xử lý.</div>`}</div></div>`;
 }
};
// Dựng chi tiết hồ sơ dựa trên bước xử lý, lịch sử và quyền quyết định. Backend kiểm tra lại phiên bản khi
// nhận yêu cầu.
function detail(d){
  const me=A.me(); const f=S.s8; const ownDoc=d.by===me.id; const can=A.canProcess(d);
  const stale=f.openRev!=null&&f.openRev!==d.rev;
  return `<div class="card"><div class="card-h"><h3>${d.id} • ${esc(d.type)}</h3><span class="grow"></span>${A.chip(roleName[d.step],d.step==='done'?'green':d.step==='rejected'?'red':'blue')}</div>
   <div style="font-weight:600;margin-bottom:6px">${esc(d.title)}</div>
   <dl class="dl" style="grid-template-columns:130px 1fr"><dt>Người lập</dt><dd>${esc(A.uname(d.by))} • ${A.fmtDT(d.at)}</dd><dt>Phòng</dt><dd>${esc(DEPTS[d.dept]?DEPTS[d.dept].name:d.dept)}</dd><dt>Ngày hiệu lực đề xuất</dt><dd>${A.fmtDate(d.effective)} <span class="xs muted">(chỉ đọc)</span></dd></dl>
   ${d.diff.length?`<h4 style="margin:12px 0 6px;font-size:13px">So sánh phiên bản</h4><table class="t"><thead><tr><th>Trường</th><th>Bản hiệu lực</th><th>Bản đề xuất</th></tr></thead><tbody>${d.diff.map(x=>`<tr><td>${esc(x.f)}</td><td><span class="${x.o!=='—'?'diff-del':''}">${esc(x.o)}</span></td><td><span class="diff-add">${esc(x.n)}</span></td></tr>`).join('')}</tbody></table>`:''}
   ${(d.payload&&d.payload.affectedResults&&d.payload.affectedResults.length)?`<h4 style="margin:12px 0 6px;font-size:13px">Kết quả hoa hồng đã lưu bị ảnh hưởng (hiệu lực hồi tố)</h4><div class="tbl-wrap"><table class="t"><thead><tr><th>Mã kết quả</th><th>Thời điểm tính</th><th>Người tính</th><th>Sản phẩm</th><th>Ngày áp dụng</th><th class="num">Số tiền</th><th>Chính sách lúc tính</th></tr></thead><tbody>${d.payload.affectedResults.map(r=>`<tr><td class="mono">${esc(r.id)}</td><td>${A.fmtDT(new Date(r.at))}</td><td>${esc(r.userName)}</td><td class="mono">${esc(r.productId)}</td><td>${A.fmtDate(new Date(r.date))}</td><td class="num">${A.money(r.amount)}</td><td>${esc(r.policy)}</td></tr>`).join('')}</tbody></table></div><div class="xs muted" style="margin-top:4px">Kết quả đã lưu là bất biến — duyệt chính sách hồi tố không tự sửa các kết quả này; danh sách chỉ để người duyệt biết phạm vi ảnh hưởng trước khi quyết định.</div>`:''}
   <div class="btn-row" style="margin-top:8px"><button class="btn sec sm" data-act="s8Preview" data-id="${d.id}">Xem trước / Xem tài liệu</button></div>
   <h4 style="margin:12px 0 6px;font-size:13px">Lịch sử xử lý</h4><table class="t"><thead><tr><th>Bước</th><th>Người</th><th>Thời điểm</th><th>Quyết định</th><th>Ý kiến</th></tr></thead><tbody>${d.history.map(h=>`<tr><td>${esc(h.step)}</td><td>${esc(h.by)}</td><td>${A.fmtShort(h.at)}</td><td>${esc(h.dec)}</td><td>${esc(h.note||'')}</td></tr>`).join('')}</tbody></table>
   ${ownDoc?`<div class="msg block" style="margin-top:12px">Bạn không thể kiểm tra hoặc duyệt hồ sơ do chính mình lập.</div>`:''}
   ${stale?`<div class="msg block" style="margin-top:12px">Hồ sơ đã được cập nhật sau khi bạn mở. Vui lòng tải lại trước khi quyết định. <span class="acts"><button class="btn sm" data-act="s8Reload" data-id="${d.id}">Tải lại</button></span></div>`:''}
   ${can?`<div class="fld" style="margin-top:12px" id="s8-cf"><label class="f">Ý kiến ${d.step==='checking'?'':''}<span class="xs muted">(bắt buộc khi Trả lại / Từ chối)</span></label><textarea id="s8-note" maxlength="1000">${esc(f.note||'')}</textarea><div class="err hidden" id="s8-err"></div></div>
   <div class="btn-row">${d.step==='checking'?`<button class="btn green" data-act="s8Do" data-do="check" data-id="${d.id}">Kiểm tra đạt</button>`:''}${d.step==='approving'?`<button class="btn green" data-act="s8Do" data-do="approve" data-id="${d.id}">Duyệt</button>`:''}<button class="btn sec" data-act="s8Do" data-do="return" data-id="${d.id}">Trả lại</button>${d.step==='approving'?`<button class="btn red" data-act="s8Do" data-do="reject" data-id="${d.id}">Từ chối</button>`:''}</div>`:''}
   ${['checking','approving'].includes(d.step)?`<div class="xs muted" style="margin-top:10px">Demo (V02): <a href="#" data-act="s8Touch" data-id="${d.id}">giả lập người lập sửa hồ sơ sau khi tôi mở</a></div>`:''}</div>`;
}
A.actions.s8Open = el => { S.s8.sel=el.dataset.id; S.s8.openRev=DOSSIERS.find(x=>x.id===el.dataset.id).rev; S.s8.note=''; location.hash='#/scr08'; A.rerender(); };
A.actions.s8Status = el => { S.s8.status=el.dataset.v; A.rerender(); };
A.actions.s8StatusSel = el => { S.s8.status=el.value; A.rerender(); };
A.actions.s8Type = el => { S.s8.type=el.value; A.rerender(); };
A.actions.s8Reload = el => { S.s8.openRev=DOSSIERS.find(x=>x.id===el.dataset.id).rev; A.rerender(); };
A.actions.s8Touch = el => { const d=DOSSIERS.find(x=>x.id===el.dataset.id); d.rev++; A.toast('Đã giả lập: người lập vừa cập nhật hồ sơ.'); A.rerender(); };
A.actions.s8Preview = el => { const d=DOSSIERS.find(x=>x.id===el.dataset.id); if(d.objType==='product'&&A.prod(d.objId)&&PRODUCTS.find(p=>p.id===d.objId)){ S.t4='info'; A.go('scr04',d.objId); } else A.modal({title:'Xem trước hồ sơ '+d.id,body:`<p>${esc(d.title)}</p><table class="t"><thead><tr><th>Trường</th><th>Giá trị đề xuất</th></tr></thead><tbody>${d.diff.map(x=>`<tr><td>${esc(x.f)}</td><td>${esc(x.n)}</td></tr>`).join('')}</tbody></table>`,foot:`<button class="btn sec" data-act="closeModal">Đóng</button>`}); };
function overlapPolicy(d){
  const p=POLICIES.find(c=>c.id===d.objId&&c.ver===d.objVer); if(!p) return null;
  return POLICIES.find(c=>c!==p&&c.products.some(x=>p.products.includes(x))&&c.audience===p.audience&&c.basis===p.basis&&['published','approved','approving','checking'].includes(c.state)&&c.id!==p.id&&(c.from<=(p.to||new Date(2100,0,1)))&&((c.to||new Date(2100,0,1))>=p.from));
}
A.actions.s8Do = el => {
  const d=DOSSIERS.find(x=>x.id===el.dataset.id); const act=el.dataset.do; const me=A.me();
  const note=(document.getElementById('s8-note')||{value:''}).value.trim(); S.s8.note=note;
  const err=m=>{ const e=document.getElementById('s8-err'); if(e){ e.textContent=m; e.classList.remove('hidden'); document.getElementById('s8-cf').classList.add('invalid'); } A.toast(m,'err'); };
  if(d.by===me.id) return A.toast('Bạn không thể kiểm tra hoặc duyệt hồ sơ do chính mình lập.','err');                // V03
  if(!A.canProcess(d)){ if(['done','rejected','returned'].includes(d.step)||(S.s8.processed||{})[d.id+d.step]) return A.toast('Yêu cầu đã được ghi nhận trước đó — không tạo quyết định thứ hai.'); return A.toast('Phạm vi ủy quyền của bạn đã hết hiệu lực đối với hồ sơ này.','err'); }   // BR04 / V04
  if(S.s8.openRev!==d.rev) return A.toast('Hồ sơ đã được cập nhật sau khi bạn mở. Vui lòng tải lại trước khi quyết định.','err');     // V02
  if((act==='return'||act==='reject')&&!note) return err('Vui lòng nhập lý do trả lại hoặc từ chối.');          // V01
  if(act==='approve'&&d.objType==='policy'){ const ov=overlapPolicy(d); const p=POLICIES.find(c=>c.id===d.objId&&c.ver===d.objVer); const prevEnded=d.prevEnd||(p&&p.prevEnd); if(ov&&!(ov.id===d.objId&&prevEnded)) return A.toast(`Trùng phạm vi hiệu lực với ${ov.id}. Trả lại để người lập điều chỉnh.`,'err'); }   // V06
  const go=()=>{
    (S.s8.processed||(S.s8.processed={}))[d.id+d.step]=1;
    const who=me.name, now=new Date(CFG.now);
    const hist=(dec)=>d.history.push({step:act==='check'?'Kiểm tra':act==='approve'?'Duyệt':act==='return'?'Trả lại':'Từ chối',by:who,at:now,dec,note});
    if(act==='check'){ hist('Kiểm tra đạt'); d.step='approving'; setObj(d,'approving'); A.log('Kiểm tra đạt',d.objId,'Chờ kiểm tra','Chờ duyệt',d.id); A.notify({type:'approval',title:`Hồ sơ ${d.id} chờ duyệt`,body:d.title,route:['scr08',d.id],to:A.usersBy('approver',d.dept).map(u=>u.id)}); A.toast('Đã chuyển Chờ duyệt.','ok'); }
    else if(act==='approve'){ hist('Duyệt'); applyApproval(d); A.toast(d.effective>A.today()?`Đã duyệt — chờ hiệu lực ngày ${A.fmtDate(d.effective)}.`:'Đã duyệt và công bố.','ok'); }
    else if(act==='return'){ hist('Trả lại'); d.step='returned'; setObj(d,'returned'); A.log('Trả lại',d.objId,'Đang xử lý','Yêu cầu sửa',d.id+' • '+note); A.notify({type:'approval',urgent:false,title:`Hồ sơ ${d.id} bị trả lại`,body:'Lý do: '+note,route:['scr08',d.id],to:[d.by]}); A.toast('Đã trả lại người lập; thông báo đã được gửi.','ok'); }
    else { hist('Từ chối'); d.step='rejected'; setObj(d,'rejected'); A.log('Từ chối',d.objId,'Chờ duyệt','Từ chối',d.id+' • '+note); A.notify({type:'approval',title:`Hồ sơ ${d.id} bị từ chối`,body:'Lý do: '+note+' (bản đang công bố, nếu có, giữ nguyên)',route:['scr08',d.id],to:[d.by]}); A.toast('Đã từ chối hồ sơ; bản đang công bố (nếu có) giữ nguyên.','ok'); }
    S.s8.note=''; S.s8.openRev=d.rev; A.rerender();
  };
  if(act==='approve'&&d.effective<A.today()) A.confirm('Cảnh báo','Ngày hiệu lực đề xuất đã qua; nếu duyệt, nội dung công bố ngay.','Vẫn duyệt',go);   // V05
  else go();
};
function setObj(d,state){
  if(d.objType==='policy'){ const p=POLICIES.find(c=>c.id===d.objId&&c.ver===d.objVer); if(p) p.state=state; }
  if(d.objType==='product'&&(d.type==='Sản phẩm mới'||d.type==='Sửa sản phẩm')){ const dr=DRAFTS.find(x=>x.dossier===d.id||x.id===d.objId||x.id===(d.payload||{}).draftId); if(dr&&['checking','returned','approving'].includes(dr.state)) dr.state=state==='approving'?'checking':state; }
}
function applyApproval(d){
  const now=new Date(CFG.now); d.step='done'; d.decidedAt=now; const eff=d.effective||now; const immediate=eff<=A.dayEnd(A.today());
  if(d.objType==='product'){
    const p=PRODUCTS.find(x=>x.id===d.objId);
    if(d.type==='Sản phẩm mới'){ const dr=DRAFTS.find(x=>x.id===d.objId); if(dr){ DRAFTS.splice(DRAFTS.indexOf(dr),1); const np=A.mkDraft(clone(dr)); np.state=immediate?'published':'approved'; np.version=1; np.effective=eff; np.approvedBy=A.me().name; np.history=[{v:1,eff,by:A.uname(d.by),appr:A.me().name,note:'Tạo mới',snap:{minAmt:np.minAmt||0,incentive:np.incentive,close:np.close,term:np.term}}]; np.updated=now; np.lots=(np.lots||[]).map(l=>({...l,updated:now})); np.risks=np.riskText?[np.riskText]:[]; np.frame=np.frame||''; PRODUCTS.push(np); } }
    else if(d.type==='Sửa sản phẩm'&&p){ const dr=DRAFTS.find(x=>x.id===(d.payload||{}).draftId); const pay=dr?{minAmt:dr.minAmt,incentive:dr.incentive,incentiveUntil:dr.incentiveUntil,close:dr.close,term:dr.term,risks:dr.riskText?[dr.riskText]:p.risks}:d.payload; if(dr) dr.state='approved'; p.pending={eff,payload:pay,v:p.version+1,by:A.uname(d.by),appr:A.me().name,note:d.title}; if(immediate) applyPending(p); }
    else if(d.type==='Khôi phục'&&p){ p.distOverride=null; p.pausedAt=null; p.pauseReason=''; A.notify({type:'urgent',title:`Đã khôi phục phân phối: ${p.name}`,body:`Sản phẩm ${p.id} được duyệt khôi phục.`,route:['scr04',p.id],to:USERS.filter(u=>u.scope.includes(p.dept)).map(u=>u.id)}); }
    else if(d.type==='Gia hạn'&&p){ p.close=d.payload.close; p.history.push({v:p.version,eff:now,by:A.uname(d.by),appr:A.me().name,note:'Gia hạn đóng bán',snap:{minAmt:p.minAmt,incentive:p.incentive,close:p.close,term:p.term}}); }
  } else if(d.objType==='policy'){
    const p=POLICIES.find(c=>c.id===d.objId&&c.ver===d.objVer); if(p){ p.state=p.from<=A.dayEnd(A.today())?'published':'approved'; p.approver=A.me().name;
      const prev=POLICIES.filter(c=>c.id===p.id&&c.ver<p.ver&&['published','approved'].includes(c.state)&&(!c.to||c.to>=p.from)).sort((a,b)=>b.ver-a.ver)[0]; if(prev){ prev.to=new Date(p.from.getFullYear(),p.from.getMonth(),p.from.getDate()-1); if(p.from<=A.dayEnd(A.today())) prev.state='expired'; } } }
  else if(d.objType==='lot'){ const p=PRODUCTS.find(x=>x.id===d.objId); const l=p&&p.lots.find(x=>x.id===d.lotId); if(l&&d.payload.newLimit!=null){ l.limit=d.payload.newLimit; l.updated=now; MOVEMENTS.unshift({t:now,pid:p.id,lot:l.id,type:d.payload.newLimit>l.limit?'Giảm hạn mức':'Điều chỉnh hạn mức',qty:0,basis:d.payload.basis||d.id,by:d.by}); } }
  A.log('Duyệt',d.objId,'Chờ duyệt',immediate?'Đang công bố':'Đã duyệt chờ hiệu lực',d.id);
  A.notify({type:'approval',title:`Hồ sơ ${d.id} đã được duyệt`,body:d.title+(immediate?'':` — hiệu lực ${A.fmtDate(eff)}`),route:['scr08',d.id],to:[d.by]});
}
function applyPending(p){
  const pd=p.pending; if(!pd) return; const pay=pd.payload||{};
  Object.keys(pay).forEach(k=>{ if(pay[k]!==undefined&&pay[k]!==null||k==='close'||k==='incentiveUntil') p[k]=pay[k]; });
  p.version=pd.v; p.effective=pd.eff; p.updated=new Date(CFG.now); p.approvedBy=pd.appr;
  p.history.push({v:pd.v,eff:pd.eff,by:pd.by,appr:pd.appr,note:pd.note||'Sửa sản phẩm',snap:{minAmt:p.minAmt,incentive:p.incentive,close:p.close,term:p.term}});
  p.pending=null;
}

/* ---------- Tác vụ định kỳ khi tua đồng hồ: hiệu lực, hết hạn quyền ---------- */
A.tick = () => {
  const now=CFG.now;
  PRODUCTS.forEach(p=>{
    if(p.state==='approved'&&p.effective<=now){ p.state='published'; A.log('Tự công bố',p.id,'Đã duyệt chờ hiệu lực','Đang công bố','Đến mốc hiệu lực'); }
    if(p.pending&&p.pending.eff<=now){ applyPending(p); A.log('Phiên bản mới có hiệu lực',p.id,'Chờ hiệu lực','v'+p.version,'Đến mốc hiệu lực'); A.notify({type:'effective',title:`${p.name}: phiên bản mới đã có hiệu lực`,body:`v${p.version} từ ${A.fmtDate(p.effective)}`,route:['scr04',p.id],to:USERS.filter(u=>u.scope.includes(p.dept)).map(u=>u.id)}); }
  });
  POLICIES.forEach(c=>{ if(c.state==='approved'&&c.from<=now){ c.state='published'; POLICIES.filter(x=>x.id===c.id&&x.ver<c.ver&&x.state==='published'&&x.to&&x.to<now).forEach(x=>x.state='expired'); A.log('Chính sách có hiệu lực',c.id+' v'+c.ver,'Đã duyệt chờ hiệu lực','Đang hiệu lực','Đến mốc hiệu lực'); } });
  USERS.forEach(u=>{ (USER_ROLES[u.id]||[]).forEach(r=>{ if(r.to){ const [dd2,mm,yy]=r.to.split('/').map(Number); const end=new Date(yy,mm-1,dd2+1); if(end<=now&&!r.revoked){ r.revoked=true; const i=u.roles.indexOf(r.role); if(i>=0){ u.roles.splice(i,1); A.log('Tự thu hồi quyền',u.name,ROLES[r.role].name,'Đã thu hồi','Hết hạn lúc 00:00 (SCR13-BR04)'); A.notify({type:'system',title:'Vai trò đã hết hạn và được thu hồi',body:`${ROLES[r.role].name} của ${u.name}.`,route:['scr13',null],to:[u.id,...USERS.filter(x=>x.roles.includes('it')).map(x=>x.id)]}); } } } }); });
};
A.s7x={validate,refreshForm,openWizard,clone,termRange,stepBody,hasRealChange};   // dùng cho chế độ kết nối máy chủ (api-mode.js)
})();
