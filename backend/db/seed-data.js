/* Dữ liệu minh họa cho prototype Product Hub (không phải dữ liệu thật VBSE) */
window.CFG = {
  now: new Date(2026, 10, 10, 17, 30),        // đồng hồ demo: 10/11/2026 17:30 (khớp dữ liệu mockup URD)
  staleHours: 48,                              // D13: ngưỡng quá hạn cập nhật nguồn hàng (đề xuất)
  progressWarn: 70,                            // SCR05-BR05
  reserveEnabled: true,                        // D05
  fr21: false,                                 // D09 (P1)
  maxReserveDays: 5,                           // D05 (đề xuất)
  expiringDays: 15,                            // D13
  slaDays: 2                                   // D13: hạn xử lý hồ sơ (ngày làm việc)
};

window.DEPTS = {
  KDV:   {id:'KDV',   name:'Kinh doanh vốn',                 cls:'d-kdv', chip:'blue',   icon:'chart',  desc:'Huy động & phân phối các sản phẩm vốn trên thị trường.'},
  TVTCDN:{id:'TVTCDN',name:'Tư vấn tài chính doanh nghiệp',  cls:'d-tv',  chip:'teal',   icon:'building',desc:'Tư vấn huy động vốn, cấu trúc vốn và giải pháp đầu tư cho doanh nghiệp.'},
  MG:    {id:'MG',    name:'Môi giới',                       cls:'d-mg',  chip:'violet', icon:'users',  desc:'Cung cấp dịch vụ giao dịch và sản phẩm đầu tư trên thị trường chứng khoán.'},
  DT:    {id:'DT',    name:'Đào tạo & tư vấn đầu tư',        cls:'d-dt',  chip:'orange', icon:'cap',    desc:'Nâng cao kiến thức và hỗ trợ chiến lược đầu tư cho khách hàng.'},
  TD:    {id:'TD',    name:'Tự doanh',                       cls:'d-td',  chip:'pink',   icon:'layers', desc:'Đầu tư vốn của công ty và giao dịch cho danh mục tự doanh.'}
};
window.TYPES = {capital:'Sản phẩm vốn', service:'Dịch vụ', book:'Sách, khóa học', proprietary:'Danh mục nội bộ'};
window.UNITS = {'tỷ đồng':{mult:1e9,dec:1},'triệu đồng':{mult:1e6,dec:1},'đồng':{mult:1,dec:0},'cuốn':{mult:1,dec:0},'suất':{mult:1,dec:0}};
window.AUDIENCES = ['Cá nhân','Tổ chức','NĐT chuyên nghiệp'];
window.TERM_BUCKETS = [
  {id:'all',label:'Tất cả'},{id:'le3',label:'≤ 3 tháng',lo:0,hi:3},{id:'3-12',label:'3–12 tháng',lo:3.0001,hi:12},
  {id:'12-36',label:'12–36 tháng',lo:12.0001,hi:36},{id:'gt36',label:'> 36 tháng',lo:36.0001,hi:9999},{id:'none',label:'Không kỳ hạn'}
];

window.ROLES = {
  lookup:  {name:'Người tra cứu'},
  entry:   {name:'Cán bộ nhập liệu'},
  checker: {name:'Trưởng phòng kiểm tra'},
  approver:{name:'Người duyệt cuối'},
  stock:   {name:'Cán bộ nguồn hàng'},
  lead:    {name:'Lãnh đạo / Kiểm soát'},
  it:      {name:'Quản trị hệ thống IT'}
};

/* Người dùng demo. perms = quyền nhạy cảm tách biệt (URD mục 4) */
window.USERS = [
  {id:'u1', hr:'NS0101', name:'Nguyễn Văn A', email:'a.nguyen@vbse.demo', dept:'KDV',   roles:['entry'],    scope:['KDV'],           title:'Cán bộ nhập liệu',      status:'active', perms:{commission:true, import:true}},
  {id:'u2', hr:'NS0102', name:'Trần Thị B',   email:'b.tran@vbse.demo',   dept:'KDV',   roles:['checker'],  scope:['KDV','TVTCDN'],  title:'Trưởng phòng kiểm tra', status:'active', perms:{commission:true}},
  {id:'u3', hr:'NS0103', name:'Vũ Minh K',    email:'k.vu@vbse.demo',     dept:'KDV',   roles:['approver'], scope:['KDV','TVTCDN','MG','DT','TD'], title:'Người duyệt cuối', status:'active', perms:{commission:true, pause:true, stockDetail:true}},
  {id:'u4', hr:'NS0104', name:'Phạm Thị D',   email:'d.pham@vbse.demo',   dept:'TVTCDN',roles:['stock'],    scope:['TVTCDN','KDV','MG','DT'], title:'Cán bộ nguồn hàng', status:'active', perms:{stockDetail:true, reserve:true, transfer:true, import:true, report:true}},
  {id:'u5', hr:'NS0201', name:'Hoàng E',      email:'e.hoang@vbse.demo',  dept:'MG',    roles:['lookup'],   scope:['MG'],            title:'Môi giới CN Hà Nội',    status:'active', perms:{commission:true, reserve:true}},
  {id:'u6', hr:'NS0202', name:'Ngô Văn M',    email:'m.ngo@vbse.demo',    dept:'MG',    roles:['lookup'],   scope:['MG'],            title:'Môi giới (chưa có quyền hoa hồng)', status:'active', perms:{}},
  {id:'u7', hr:'NS0301', name:'Đỗ Thu H',     email:'h.do@vbse.demo',     dept:'KS',    roles:['lead'],     scope:['KDV','TVTCDN','MG','DT','TD'], title:'Kiểm soát nội bộ', status:'active', perms:{commission:true, stockDetail:true, restricted:true, export:true, proprietary:true, report:true, auditlog:true}},
  {id:'u8', hr:'NS0401', name:'Bùi Văn T',    email:'t.bui@vbse.demo',    dept:'IT',    roles:['it'],       scope:[],                title:'Quản trị hệ thống IT',  status:'active', perms:{auditlog:true}},
  {id:'u9', hr:'NS0105', name:'Lê Thu P',     email:'p.le@vbse.demo',     dept:'KDV',   roles:['entry'],    scope:['KDV','TVTCDN'],  title:'Cán bộ chính sách',     status:'active', perms:{commission:true, policyAuthor:true}},
  {id:'u10',hr:'NS0106', name:'Lê Văn C',     email:'c.le@vbse.demo',     dept:'TVTCDN',roles:['entry'],    scope:['TVTCDN'],        title:'Cán bộ nhập liệu',      status:'active', perms:{commission:true}},
  {id:'u11',hr:'NS0203', name:'Hoàng Thị N',  email:'n.hoang@vbse.demo',  dept:'DT',    roles:['entry'],    scope:['DT'],            title:'Cán bộ nhập liệu',      status:'active', perms:{}},
  {id:'u12',hr:'NS0107', name:'Phạm Văn Q',   email:'q.pham@vbse.demo',   dept:'TD',    roles:['lookup'],   scope:['TD'],            title:'Tự doanh (đã nghỉ việc)',status:'locked', perms:{}}
];
window.DEMO_LOGINS = ['u1','u9','u2','u3','u4','u5','u6','u7','u8'];

/* Sản phẩm. lots: limit đã gồm điều chỉnh tăng/giảm hợp lệ (BR01) */
const d = (y,m,dd,h=0,mi=0)=>new Date(y,m-1,dd,h,mi);
window.PRODUCTS = [
 {id:'TPDN-2026-007', name:'Trái phiếu doanh nghiệp', dept:'TVTCDN', type:'capital', channel:'Môi giới', groups:['TVTCDN','KDV'],
  short:'Đầu tư ổn định, lãi suất hấp dẫn', long:'Trái phiếu do doanh nghiệp phát hành riêng lẻ, phân phối cho nhà đầu tư chuyên nghiệp qua kênh môi giới.',
  issuer:'Công ty CP ABC (minh họa)', benefit:'Theo bảng lãi suất phiên bản 3', term:'24 tháng', termRange:[24,24], open:d(2026,11,1), close:d(2026,11,30),
  minAmt:100000000, ccy:'VND', audience:['NĐT chuyên nghiệp'], audienceText:'NĐT chứng khoán chuyên nghiệp theo quy định',
  conditions:'Có tài khoản chứng khoán tại VBSE; đáp ứng tiêu chí NĐT chuyên nghiệp.',
  risks:['Rủi ro tín dụng của tổ chức phát hành','Rủi ro thanh khoản trước hạn','Rủi ro lãi suất thị trường'],
  owner:'Lê Văn C', ext:'1234', approvedBy:'Trần Thị B', version:3, effective:d(2026,11,1), updated:d(2026,11,1,9,0), state:'published', distOverride:null,
  commission:'0,50% giá trị phân phối', frame:'0,30% – 1,00%', policy:'CS-TPDN-03',
  incentive:'Lãi suất cộng thêm +0,30%/năm', incentiveUntil:d(2026,12,31), priority:false,
  lots:[{id:'L01',unit:'tỷ đồng',limit:120,dist:78,hold:6,updated:d(2026,11,9,17,5)}],
  featured:true,
  docs:[{name:'Bản công bố thông tin.pdf',sec:'public',scan:'ok',ver:'v3'},{name:'Q&A nội bộ.docx',sec:'restricted',scan:'ok',ver:'v2'},{name:'Bảng lãi suất phiên bản 3.xlsx',sec:'internal',scan:'ok',ver:'v3'},{name:'Báo cáo định giá.xlsx',sec:'internal',scan:'pending',ver:'v1'}],
  history:[{v:1,eff:d(2026,8,1),by:'Lê Văn C',appr:'Trần Thị B',note:'Tạo mới',snap:{minAmt:50000000,incentive:'Lãi suất cộng thêm +0,20%/năm',close:d(2026,10,31),term:'12 tháng'}},
           {v:2,eff:d(2026,9,15),by:'Lê Văn C',appr:'Trần Thị B',note:'Điều chỉnh ưu đãi',snap:{minAmt:100000000,incentive:'Lãi suất cộng thêm +0,25%/năm',close:d(2026,10,31),term:'24 tháng'}},
           {v:3,eff:d(2026,11,1),by:'Lê Văn C',appr:'Trần Thị B',note:'Gia hạn đóng bán, tăng ưu đãi',snap:{minAmt:100000000,incentive:'Lãi suất cộng thêm +0,30%/năm',close:d(2026,11,30),term:'24 tháng'}}]},
 {id:'CCQ-2026-004', name:'Chứng chỉ quỹ', dept:'MG', type:'capital', channel:'Môi giới', groups:['MG'],
  short:'Đầu tư vào danh mục quỹ chuyên nghiệp', long:'Chứng chỉ quỹ mở do công ty quản lý quỹ đối tác phát hành, phân phối qua môi giới.',
  issuer:'Quỹ ABC (minh họa)', benefit:'Theo kết quả đầu tư quỹ', term:'Từ 3 tháng', termRange:[3,60], open:d(2026,9,1), close:null,
  minAmt:10000000, ccy:'VND', audience:['Cá nhân','Tổ chức'], audienceText:'Cá nhân; Tổ chức',
  conditions:'Có tài khoản giao dịch; ký hợp đồng mua CCQ theo mẫu được duyệt.',
  risks:['Rủi ro thị trường','Rủi ro thanh khoản của quỹ'], owner:'Hoàng E', ext:'2201', approvedBy:'Vũ Minh K', version:1, effective:d(2026,9,1), updated:d(2026,9,1,9,0), state:'published', distOverride:null,
  commission:'0,40% giá trị phân phối', frame:'0,20% – 0,60%', policy:'CS-CCQ-01',
  incentive:'Phí mua 0%', incentiveUntil:d(2026,3,31), priority:false,
  lots:[{id:'L02',unit:'tỷ đồng',limit:80,dist:44,hold:0,updated:d(2026,11,7,10,0)}], featured:true,
  docs:[{name:'Bản cáo bạch quỹ.pdf',sec:'public',scan:'ok',ver:'v1'},{name:'Phí & chi phí quỹ.pdf',sec:'internal',scan:'ok',ver:'v1'}],
  history:[{v:1,eff:d(2026,9,1),by:'Hoàng E',appr:'Vũ Minh K',note:'Tạo mới',snap:{minAmt:10000000,incentive:'Phí mua 0%',close:null,term:'Từ 3 tháng'}}]},
 {id:'CCTG-2026-009', name:'Chứng chỉ tiền gửi', dept:'KDV', type:'capital', channel:'Môi giới', groups:['KDV'],
  short:'Giải pháp tích lũy an toàn, linh hoạt', long:'Chứng chỉ tiền gửi kỳ hạn 1–12 tháng do VBSE phân phối, lãi suất cố định theo kỳ hạn.',
  issuer:'VBSE (Kinh doanh vốn)', benefit:'Lãi suất cố định theo kỳ hạn', term:'6 tháng', termRange:[1,12], open:d(2026,10,1), close:d(2026,12,31),
  minAmt:50000000, ccy:'VND', audience:['Cá nhân','Tổ chức'], audienceText:'Cá nhân; Tổ chức',
  conditions:'Có tài khoản chứng khoán tại VBSE; ký hợp đồng mua CCTG theo mẫu được duyệt.',
  risks:['Rủi ro thanh khoản trước hạn','Rủi ro lãi suất'], owner:'Nguyễn Văn A', ext:'1180', approvedBy:'Trần Thị B', version:2, effective:d(2026,10,1), updated:d(2026,10,1,9,0), state:'published', distOverride:null,
  commission:'Bậc thang: 0,20% đến 5 tỷ; 0,25% phần vượt', frame:'0,10% – 0,25%', policy:'CS-CCTG-01',
  incentive:'Lãi suất cộng thêm +0,10%/năm', incentiveUntil:d(2026,12,31), priority:false,
  lots:[{id:'L01',unit:'tỷ đồng',limit:40,dist:16,hold:4,updated:d(2026,11,10,8,30)}], featured:true,
  docs:[{name:'Bản mô tả sản phẩm.pdf',sec:'public',scan:'ok',ver:'v2'},{name:'Biểu lãi suất CCTG.xlsx',sec:'internal',scan:'ok',ver:'v2'}],
  history:[{v:1,eff:d(2026,8,15),by:'Nguyễn Văn A',appr:'Trần Thị B',note:'Tạo mới',snap:{minAmt:50000000,incentive:'Lãi suất cộng thêm +0,05%/năm',close:d(2026,9,30),term:'6 tháng'}},
           {v:2,eff:d(2026,10,1),by:'Nguyễn Văn A',appr:'Trần Thị B',note:'Gia hạn đóng bán',snap:{minAmt:50000000,incentive:'Lãi suất cộng thêm +0,10%/năm',close:d(2026,12,31),term:'6 tháng'}}]},
 {id:'PE-2026-003', name:'Private Equity', dept:'TVTCDN', type:'capital', channel:'Môi giới', groups:['TVTCDN'],
  short:'Đầu tư vào doanh nghiệp tăng trưởng cao', long:'Quỹ đầu tư vốn cổ phần tư nhân dành cho NĐT chuyên nghiệp, kỳ hạn dài.',
  issuer:'Quỹ PE (minh họa)', benefit:'Phân chia lợi nhuận theo điều lệ quỹ', term:'36 – 84 tháng', termRange:[36,84], open:d(2026,10,15), close:d(2027,3,31),
  minAmt:500000000, ccy:'VND', audience:['NĐT chuyên nghiệp'], audienceText:'NĐT chuyên nghiệp',
  conditions:'Đáp ứng tiêu chí NĐT chuyên nghiệp; ký thỏa thuận góp vốn.',
  risks:['Rủi ro thanh khoản dài hạn','Rủi ro mất vốn','Rủi ro định giá'], owner:'Phạm Thị D', ext:'3305', approvedBy:'Vũ Minh K', version:1, effective:d(2026,10,15), updated:d(2026,10,15,9,0), state:'published', distOverride:null,
  commission:'1,00% giá trị cam kết', frame:'0,50% – 1,50%', policy:'CS-PE-01',
  incentive:'Ưu tiên phân bổ, tài liệu chuyên sâu', incentiveUntil:null, priority:true, priorityUntil:d(2026,12,31),
  lots:[{id:'L01',unit:'tỷ đồng',limit:50,dist:25,hold:0,updated:d(2026,11,10,9,10)}], featured:false,
  docs:[{name:'Teaser PE.pdf',sec:'internal',scan:'ok',ver:'v1'},{name:'Điều lệ quỹ (tóm tắt).pdf',sec:'restricted',scan:'ok',ver:'v1'}],
  history:[{v:1,eff:d(2026,10,15),by:'Phạm Thị D',appr:'Vũ Minh K',note:'Tạo mới',snap:{minAmt:500000000,incentive:'Ưu tiên phân bổ',close:d(2027,3,31),term:'36 – 84 tháng'}}]},
 {id:'SACH-2026-002', name:'Sách & khóa học', dept:'DT', type:'book', channel:'Môi giới', groups:['DT'],
  short:'Nâng cao kiến thức đầu tư cho khách hàng', long:'Bộ sách đầu tư của VBSE phát hành cho khách hàng và cán bộ môi giới.',
  issuer:'VBSE (Đào tạo)', benefit:'Chiết khấu theo số lượng', term:'', termRange:null, open:d(2026,6,1), close:null,
  minAmt:0, ccy:'VND', audience:['Cá nhân'], audienceText:'Cá nhân',
  conditions:'Không yêu cầu điều kiện đặc biệt.', risks:['Không áp dụng rủi ro đầu tư; nội dung mang tính tham khảo, không phải khuyến nghị đầu tư.'],
  owner:'Hoàng Thị N', ext:'4410', approvedBy:'Vũ Minh K', version:1, effective:d(2026,6,1), updated:d(2026,6,1,9,0), state:'published', distOverride:null,
  commission:'15% doanh thu thực thu', frame:'10% – 20%', policy:'CS-SACH-01',
  incentive:'Giảm 20% khi đăng ký sớm', incentiveUntil:d(2026,12,15), priority:false,
  lots:[{id:'L01',unit:'cuốn',limit:10000,dist:700,hold:100,updated:d(2026,11,10,11,0)}], featured:true,
  docs:[{name:'Mục lục & trích đoạn.pdf',sec:'public',scan:'ok',ver:'v1'}],
  history:[{v:1,eff:d(2026,6,1),by:'Hoàng Thị N',appr:'Vũ Minh K',note:'Tạo mới',snap:{minAmt:0,incentive:'Giảm 20% khi đăng ký sớm',close:null,term:''}}]},
 {id:'TVCP-2026-001', name:'Tư vấn cổ phiếu', dept:'MG', type:'service', channel:'Môi giới', groups:['MG','DT'],
  short:'Khuyến nghị & danh mục đầu tư theo khẩu vị rủi ro', long:'Dịch vụ tư vấn cổ phiếu cá nhân hóa theo khẩu vị rủi ro của khách hàng.',
  issuer:'VBSE (Môi giới)', benefit:'Khuyến nghị theo định kỳ', term:'Linh hoạt', termRange:null, open:d(2026,1,1), close:null,
  minAmt:0, ccy:'VND', audience:['Cá nhân','Tổ chức'], audienceText:'Cá nhân; Tổ chức',
  conditions:'Có tài khoản giao dịch tại VBSE; ký phụ lục dịch vụ tư vấn.', risks:['Rủi ro thị trường cổ phiếu','Khuyến nghị không đảm bảo lợi nhuận'],
  owner:'Hoàng E', ext:'2210', approvedBy:'Vũ Minh K', version:2, effective:d(2026,5,1), updated:d(2026,5,1,9,0), state:'published', distOverride:null, noLimit:true,
  commission:'0,20% giá trị giao dịch', frame:'0,10% – 0,30%', policy:'CS-TVCP-01',
  incentive:'Miễn phí tư vấn 3 tháng', incentiveUntil:d(2027,1,31), priority:false, lots:[], featured:true,
  docs:[{name:'Mô tả gói tư vấn.pdf',sec:'public',scan:'ok',ver:'v2'}],
  history:[{v:2,eff:d(2026,5,1),by:'Hoàng E',appr:'Vũ Minh K',note:'Cập nhật ưu đãi',snap:{minAmt:0,incentive:'Miễn phí tư vấn 3 tháng',close:null,term:'Linh hoạt'}}]},
 {id:'GDCP-2026-001', name:'Giao dịch cổ phiếu', dept:'MG', type:'service', channel:'Môi giới', groups:['MG'],
  short:'Giao dịch cổ phiếu trên thị trường niêm yết', long:'Dịch vụ giao dịch chứng khoán cơ sở qua kênh môi giới.',
  issuer:'VBSE (Môi giới)', benefit:'Biểu phí theo cấp độ khách hàng', term:'', termRange:null, open:d(2026,1,1), close:null,
  minAmt:0, ccy:'VND', audience:['Cá nhân','Tổ chức','NĐT chuyên nghiệp'], audienceText:'Cá nhân; Tổ chức; NĐT chuyên nghiệp',
  conditions:'Có tài khoản giao dịch chứng khoán.', risks:['Rủi ro thị trường','Rủi ro thanh toán'],
  owner:'Hoàng E', ext:'2211', approvedBy:'Vũ Minh K', version:1, effective:d(2026,1,1), updated:d(2026,1,1,9,0), state:'published', distOverride:null, noLimit:true, liquidityText:'Thanh khoản thị trường',
  commission:'0,15% giá trị giao dịch', frame:'0,10% – 0,30%', policy:'CS-TVCP-01',
  incentive:'', incentiveUntil:null, priority:false, lots:[], featured:true,
  docs:[{name:'Biểu phí giao dịch.pdf',sec:'public',scan:'ok',ver:'v1'}],
  history:[{v:1,eff:d(2026,1,1),by:'Hoàng E',appr:'Vũ Minh K',note:'Tạo mới',snap:{minAmt:0,incentive:'',close:null,term:''}}]},
 {id:'MARGIN-2026-001', name:'Margin', dept:'MG', type:'service', channel:'Môi giới', groups:['MG'],
  short:'Cho vay giao dịch ký quỹ', long:'Dịch vụ cho vay giao dịch ký quỹ theo danh mục chứng khoán được phép.',
  issuer:'VBSE (Môi giới)', benefit:'Lãi suất theo gói', term:'', termRange:null, open:d(2026,1,1), close:null,
  minAmt:0, ccy:'VND', audience:['Cá nhân','Tổ chức'], audienceText:'Cá nhân; Tổ chức',
  conditions:'Ký hợp đồng margin; đáp ứng điều kiện tài sản bảo đảm.', risks:['Rủi ro bị gọi ký quỹ','Rủi ro bán giải chấp'],
  owner:'Hoàng E', ext:'2212', approvedBy:'Vũ Minh K', version:1, effective:d(2026,1,1), updated:d(2026,1,1,9,0), state:'published', distOverride:null, noLimit:true,
  commission:'0,10% giá trị giao dịch', frame:'0,10% – 0,30%', policy:'CS-TVCP-01', incentive:'', incentiveUntil:null, priority:false, lots:[], featured:false,
  docs:[{name:'Điều kiện margin.pdf',sec:'public',scan:'ok',ver:'v1'}], history:[{v:1,eff:d(2026,1,1),by:'Hoàng E',appr:'Vũ Minh K',note:'Tạo mới',snap:{minAmt:0,incentive:'',close:null,term:''}}]},
 {id:'TPKDV-2026-011', name:'Trái phiếu VietinBank', dept:'KDV', type:'capital', channel:'Môi giới', groups:['KDV'],
  short:'Trái phiếu ngân hàng kỳ hạn trung và dài', long:'Trái phiếu do ngân hàng thương mại phát hành, phân phối bởi Kinh doanh vốn.',
  issuer:'Ngân hàng TM (minh họa)', benefit:'Lãi suất thả nổi theo kỳ', term:'12 – 36 tháng', termRange:[12,36], open:d(2026,9,1), close:d(2027,6,30),
  minAmt:100000000, ccy:'VND', audience:['Cá nhân','Tổ chức'], audienceText:'Cá nhân; Tổ chức',
  conditions:'Có tài khoản chứng khoán; ký hợp đồng mua trái phiếu.', risks:['Rủi ro lãi suất','Rủi ro thanh khoản'],
  owner:'Nguyễn Văn A', ext:'1182', approvedBy:'Trần Thị B', version:1, effective:d(2026,9,1), updated:d(2026,9,1,9,0), state:'published', distOverride:'paused',
  pausedAt:d(2026,11,9,14,0), pauseReason:'Tổ chức phát hành công bố thông tin cần làm rõ; tạm dừng phân phối chờ xác nhận.',
  commission:'Theo kỳ hạn: 0,30% / 0,50% / 0,70%', frame:'0,30% – 0,70%', policy:'CS-TPVTB-01', incentive:'', incentiveUntil:null, priority:false,
  lots:[{id:'L01',unit:'tỷ đồng',limit:50,dist:30,hold:0,updated:d(2026,11,9,14,0)}], featured:false,
  docs:[{name:'Bản công bố thông tin.pdf',sec:'public',scan:'ok',ver:'v1'}], history:[{v:1,eff:d(2026,9,1),by:'Nguyễn Văn A',appr:'Trần Thị B',note:'Tạo mới',snap:{minAmt:100000000,incentive:'',close:d(2027,6,30),term:'12 – 36 tháng'}}]},
 {id:'TPCP-2026-005', name:'Trái phiếu Chính phủ', dept:'KDV', type:'capital', channel:'Môi giới', groups:['KDV'],
  short:'Trái phiếu Chính phủ phân phối qua VBSE', long:'Phân phối trái phiếu Chính phủ thứ cấp cho nhà đầu tư.',
  issuer:'Kho bạc Nhà nước', benefit:'Lãi suất cố định', term:'60 tháng', termRange:[60,60], open:d(2026,12,1), close:d(2027,12,31),
  minAmt:10000000, ccy:'VND', audience:['Cá nhân','Tổ chức','NĐT chuyên nghiệp'], audienceText:'Cá nhân; Tổ chức; NĐT chuyên nghiệp',
  conditions:'Có tài khoản chứng khoán.', risks:['Rủi ro lãi suất thị trường'],
  owner:'Nguyễn Văn A', ext:'1183', approvedBy:'Trần Thị B', version:1, effective:d(2026,11,5), updated:d(2026,11,5,9,0), state:'published', distOverride:null,
  commission:'0,20% giá trị phân phối', frame:'0,10% – 0,20%', policy:'', incentive:'', incentiveUntil:null, priority:false, lots:[], featured:false,
  docs:[{name:'Thông tin trái phiếu.pdf',sec:'public',scan:'ok',ver:'v1'}], history:[{v:1,eff:d(2026,11,5),by:'Nguyễn Văn A',appr:'Trần Thị B',note:'Tạo mới',snap:{minAmt:10000000,incentive:'',close:d(2027,12,31),term:'60 tháng'}}]},
 {id:'GOITV-2026-001', name:'Gói tư vấn đầu tư', dept:'DT', type:'service', channel:'Môi giới', groups:['DT'],
  short:'Gói tư vấn chiến lược đầu tư dài hạn', long:'Gói tư vấn danh mục theo mục tiêu tài chính cá nhân.',
  issuer:'VBSE (Đào tạo & tư vấn)', benefit:'Báo cáo tư vấn theo quý', term:'12 tháng', termRange:[12,12], open:d(2026,3,1), close:null,
  minAmt:20000000, ccy:'VND', audience:['Cá nhân'], audienceText:'Cá nhân', conditions:'Ký hợp đồng dịch vụ tư vấn.', risks:['Tư vấn không đảm bảo lợi nhuận'],
  owner:'Hoàng Thị N', ext:'4411', approvedBy:'Vũ Minh K', version:1, effective:d(2026,3,1), updated:d(2026,3,1,9,0), state:'published', distOverride:null, noLimit:true,
  commission:'10% doanh thu thực thu', frame:'10% – 20%', policy:'CS-SACH-01', incentive:'', incentiveUntil:null, priority:false, lots:[], featured:false,
  docs:[{name:'Mô tả gói tư vấn.pdf',sec:'public',scan:'ok',ver:'v1'}], history:[{v:1,eff:d(2026,3,1),by:'Hoàng Thị N',appr:'Vũ Minh K',note:'Tạo mới',snap:{minAmt:20000000,incentive:'',close:null,term:'12 tháng'}}]},
 {id:'KHOAHOC-2026-003', name:'Khóa học đầu tư cơ bản', dept:'DT', type:'book', channel:'Môi giới', groups:['DT'],
  short:'Khóa học 8 buổi dành cho nhà đầu tư mới', long:'Chương trình đào tạo kiến thức đầu tư chứng khoán cơ bản, học trực tuyến.',
  issuer:'VBSE (Đào tạo)', benefit:'Chứng nhận hoàn thành', term:'', termRange:null, open:d(2026,10,1), close:d(2026,12,31),
  minAmt:0, ccy:'VND', audience:['Cá nhân'], audienceText:'Cá nhân', conditions:'Đăng ký trước ngày khai giảng.', risks:['Không áp dụng rủi ro đầu tư'],
  owner:'Hoàng Thị N', ext:'4412', approvedBy:'Vũ Minh K', version:1, effective:d(2026,10,1), updated:d(2026,10,1,9,0), state:'published', distOverride:null, noLimit:true,
  commission:'12% doanh thu thực thu', frame:'10% – 20%', policy:'CS-SACH-01', incentive:'Giảm 10% cho khách hàng hiện hữu', incentiveUntil:d(2026,12,31), priority:false, lots:[], featured:false,
  docs:[{name:'Lịch khai giảng.pdf',sec:'public',scan:'ok',ver:'v1'}], history:[{v:1,eff:d(2026,10,1),by:'Hoàng Thị N',appr:'Vũ Minh K',note:'Tạo mới',snap:{minAmt:0,incentive:'',close:d(2026,12,31),term:''}}]},
 {id:'BLPH-2025-004', name:'Bảo lãnh phát hành cổ phiếu', dept:'TVTCDN', type:'service', channel:'Doanh nghiệp', groups:['TVTCDN'],
  short:'Dịch vụ bảo lãnh phát hành cho doanh nghiệp', long:'Bảo lãnh phát hành cổ phiếu cho doanh nghiệp niêm yết và đại chúng.',
  issuer:'VBSE (Tư vấn TCDN)', benefit:'Phí bảo lãnh theo thỏa thuận', term:'', termRange:null, open:d(2025,6,1), close:d(2026,9,30),
  minAmt:0, ccy:'VND', audience:['Tổ chức'], audienceText:'Tổ chức', conditions:'Doanh nghiệp đáp ứng điều kiện chào bán.', risks:['Rủi ro không phân phối hết'],
  owner:'Lê Văn C', ext:'1240', approvedBy:'Trần Thị B', version:1, effective:d(2025,6,1), updated:d(2025,6,1,9,0), state:'published', distOverride:null, noLimit:true,
  commission:'Theo hợp đồng', frame:'', policy:'', incentive:'', incentiveUntil:null, priority:false, lots:[], featured:false,
  docs:[{name:'Mô tả dịch vụ BLPH.pdf',sec:'public',scan:'ok',ver:'v1'}], history:[{v:1,eff:d(2025,6,1),by:'Lê Văn C',appr:'Trần Thị B',note:'Tạo mới',snap:{minAmt:0,incentive:'',close:d(2026,9,30),term:''}}]},
 {id:'TD-2026-001', name:'Báo giá trái phiếu thứ cấp', dept:'TD', type:'proprietary', channel:'Nội bộ', groups:['TD'],
  short:'Báo giá nội bộ danh mục tự doanh (không phân phối)', long:'Danh mục báo giá tự doanh giới hạn đối tượng xem.',
  issuer:'VBSE (Tự doanh)', benefit:'—', term:'', termRange:null, open:d(2026,1,1), close:null,
  minAmt:0, ccy:'VND', audience:['Tổ chức'], audienceText:'Nội bộ', conditions:'Chỉ người được cấp quyền xem tự doanh.', risks:['Thông tin nội bộ, không dùng chào bán khách hàng'],
  owner:'Phạm Văn Q', ext:'5501', approvedBy:'Vũ Minh K', version:1, effective:d(2026,1,1), updated:d(2026,10,20,9,0), state:'published', distOverride:'notdist', noLimit:true, nodist:true,
  commission:'', frame:'', policy:'', incentive:'', incentiveUntil:null, priority:false, lots:[], featured:true,
  docs:[{name:'Bảng báo giá nội bộ.xlsx',sec:'restricted',scan:'ok',ver:'v1'}], history:[{v:1,eff:d(2026,1,1),by:'Phạm Văn Q',appr:'Vũ Minh K',note:'Tạo mới',snap:{minAmt:0,incentive:'',close:null,term:''}}]},
 {id:'TD-2026-002', name:'Danh mục nội bộ', dept:'TD', type:'proprietary', channel:'Nội bộ', groups:['TD'],
  short:'Danh mục đầu tư tự doanh — chỉ xem', long:'Danh mục tự doanh nội bộ; không mặc định được phân phối.',
  issuer:'VBSE (Tự doanh)', benefit:'—', term:'', termRange:null, open:d(2026,1,1), close:null,
  minAmt:0, ccy:'VND', audience:['Tổ chức'], audienceText:'Nội bộ', conditions:'Chỉ người được cấp quyền xem tự doanh.', risks:['Thông tin nội bộ'],
  owner:'Phạm Văn Q', ext:'5502', approvedBy:'Vũ Minh K', version:1, effective:d(2026,1,1), updated:d(2026,10,20,9,0), state:'published', distOverride:'notdist', noLimit:true, nodist:true,
  commission:'', frame:'', policy:'', incentive:'', incentiveUntil:null, priority:false, lots:[], featured:false,
  docs:[], history:[{v:1,eff:d(2026,1,1),by:'Phạm Văn Q',appr:'Vũ Minh K',note:'Tạo mới',snap:{minAmt:0,incentive:'',close:null,term:''}}]}
];

/* Chính sách hoa hồng (SCR10). basis: cơ sở tính; kind: fixed|tiered|term */
window.POLICIES = [
 {id:'CS-TPDN-03',ver:1,products:['TPDN-2026-007'],audience:'Cán bộ môi giới',basis:'Giá trị phân phối',kind:'fixed',rate:0.40,from:d(2026,1,1),to:d(2026,10,31),state:'expired',decision:'QĐ 018/2026',approver:'Vũ Minh K',cond:'Ghi nhận khi khách hàng thanh toán đủ.',round:'Đến đồng',tax:'Trước thuế',pointBy:'Ngày giao dịch'},
 {id:'CS-TPDN-03',ver:2,products:['TPDN-2026-007'],audience:'Cán bộ môi giới',basis:'Giá trị phân phối',kind:'fixed',rate:0.50,from:d(2026,11,1),to:null,state:'published',decision:'QĐ 112/2026',approver:'Vũ Minh K',cond:'Ghi nhận khi khách hàng thanh toán đủ.',round:'Đến đồng',tax:'Trước thuế',pointBy:'Ngày giao dịch'},
 {id:'CS-CCTG-01',ver:1,products:['CCTG-2026-009'],audience:'Cán bộ môi giới',basis:'Giá trị phân phối',kind:'tiered',tierMode:'progressive',tiers:[{from:0,to:5,rate:0.20},{from:5,to:null,rate:0.25}],from:d(2026,10,1),to:null,state:'published',decision:'QĐ 095/2026',approver:'Vũ Minh K',cond:'Ghi nhận khi hợp đồng có hiệu lực.',round:'Đến đồng',tax:'Trước thuế',pointBy:'Ngày giao dịch'},
 {id:'CS-CCQ-01',ver:1,products:['CCQ-2026-004'],audience:'Cán bộ môi giới',basis:'Giá trị phân phối',kind:'fixed',rate:0.40,from:d(2026,9,1),to:null,state:'published',decision:'QĐ 088/2026',approver:'Vũ Minh K',cond:'Ghi nhận khi lệnh mua được khớp.',round:'Đến đồng',tax:'Trước thuế',pointBy:'Ngày giao dịch'},
 {id:'CS-PE-01',ver:1,products:['PE-2026-003'],audience:'Cán bộ tư vấn',basis:'Giá trị cam kết',kind:'fixed',rate:1.00,from:d(2026,10,15),to:null,state:'published',decision:'QĐ 101/2026',approver:'Vũ Minh K',cond:'Ghi nhận khi thỏa thuận góp vốn có hiệu lực.',round:'Đến đồng',tax:'Trước thuế',pointBy:'Ngày ghi nhận'},
 {id:'CS-SACH-01',ver:1,products:['SACH-2026-002','GOITV-2026-001','KHOAHOC-2026-003'],audience:'Cán bộ môi giới',basis:'Doanh thu thực thu',kind:'fixed',rate:15.00,from:d(2026,6,1),to:null,state:'published',decision:'QĐ 060/2026',approver:'Vũ Minh K',cond:'Ghi nhận khi doanh thu được thu.',round:'Đến đồng',tax:'Trước thuế',pointBy:'Ngày thu tiền'},
 {id:'CS-TVCP-01',ver:1,products:['TVCP-2026-001','GDCP-2026-001','MARGIN-2026-001'],audience:'Cán bộ môi giới',basis:'Giá trị giao dịch hợp lệ',kind:'fixed',rate:0.20,from:d(2026,1,1),to:null,state:'published',decision:'QĐ 004/2026',approver:'Vũ Minh K',cond:'Ghi nhận theo kỳ đối soát.',round:'Đến đồng',tax:'Trước thuế',pointBy:'Ngày giao dịch'},
 {id:'CS-TPVTB-01',ver:1,products:['TPKDV-2026-011'],audience:'Cán bộ môi giới',basis:'Giá trị phân phối',kind:'term',termRates:{'12 tháng':0.30,'24 tháng':0.50,'36 tháng':0.70},from:d(2026,9,1),to:null,state:'published',decision:'QĐ 079/2026',approver:'Vũ Minh K',cond:'Ghi nhận khi khách hàng thanh toán đủ.',round:'Đến đồng',tax:'Trước thuế',pointBy:'Ngày giao dịch'},
 {id:'CS-TPDN-03',ver:3,products:['TPDN-2026-007'],audience:'Cán bộ môi giới',basis:'Giá trị phân phối',kind:'fixed',rate:0.45,from:d(2026,12,1),to:null,state:'approving',decision:'QĐ 140/2026',approver:'',cond:'Ghi nhận khi khách hàng thanh toán đủ.',round:'Đến đồng',tax:'Trước thuế',pointBy:'Ngày giao dịch',dossier:'AP-0413'}
];

window.CATALOG = {
  groups:[{code:'SPV',name:'Sản phẩm vốn',on:true},{code:'DV',name:'Dịch vụ',on:true},{code:'SKH',name:'Sách, khóa học',on:true},{code:'NB',name:'Danh mục nội bộ',on:true}],
  depts:[{code:'KDV',name:'Kinh doanh vốn',on:true},{code:'TVTCDN',name:'Tư vấn TCDN',on:true},{code:'MG',name:'Môi giới',on:true},{code:'DT',name:'Đào tạo & tư vấn đầu tư',on:true},{code:'TD',name:'Tự doanh',on:true}],
  units:[{code:'TY',name:'tỷ đồng',on:true},{code:'CUON',name:'cuốn',on:true},{code:'SUAT',name:'suất',on:true},{code:'TRIEU',name:'triệu đồng',on:true}],
  terms:[{code:'T3',name:'≤ 3 tháng',on:true},{code:'T12',name:'3–12 tháng',on:true},{code:'T36',name:'12–36 tháng',on:true},{code:'T36P',name:'> 36 tháng',on:true}],
  channels:[{code:'MG',name:'Môi giới',on:true},{code:'DN',name:'Doanh nghiệp',on:true},{code:'NB',name:'Nội bộ',on:true}]
};

/* Hồ sơ phê duyệt (SCR08) — step: checking | approving | returned | rejected | done */
window.DOSSIERS = [
 {id:'AP-0412',type:'Sửa sản phẩm',objType:'product',objId:'CCTG-2026-009',title:'Chứng chỉ tiền gửi – tăng ưu đãi, đổi mức tối thiểu',dept:'KDV',by:'u1',at:d(2026,11,9,10,15),step:'checking',effective:d(2026,11,12),rev:1,
  diff:[{f:'Mức tối thiểu',o:'50.000.000 đồng',n:'100.000.000 đồng'},{f:'Ưu đãi NĐT',o:'Lãi suất cộng thêm +0,10%/năm',n:'Lãi suất cộng thêm +0,15%/năm'},{f:'Phiên bản',o:'v2',n:'v3'}],
  history:[{step:'Gửi kiểm tra',by:'Nguyễn Văn A',at:d(2026,11,9,10,15),dec:'Gửi',note:'Điều chỉnh theo chỉ đạo tuần 45.'}],
  payload:{minAmt:100000000,incentive:'Lãi suất cộng thêm +0,15%/năm'}},
 {id:'AP-0413',type:'Chính sách',objType:'policy',objId:'CS-TPDN-03',objVer:3,title:'CS-TPDN-03 v3: hạ tỷ lệ 0,50% → 0,45% từ 01/12/2026',dept:'TVTCDN',by:'u9',at:d(2026,11,6,15,40),step:'approving',effective:d(2026,12,1),rev:1,
  diff:[{f:'Tỷ lệ hoa hồng',o:'0,50% giá trị phân phối',n:'0,45% giá trị phân phối'},{f:'Hiệu lực từ',o:'01/11/2026',n:'01/12/2026'},{f:'Căn cứ',o:'QĐ 112/2026',n:'QĐ 140/2026'},{f:'Bản trước kết thúc',o:'(không thời hạn)',n:'30/11/2026'}],
  history:[{step:'Gửi kiểm tra',by:'Lê Thu P',at:d(2026,11,6,15,40),dec:'Gửi',note:'Theo QĐ 140/2026.'},{step:'Kiểm tra',by:'Trần Thị B',at:d(2026,11,7,9,20),dec:'Kiểm tra đạt',note:'Đã rà chồng hiệu lực.'}]},
 {id:'AP-0414',type:'Sản phẩm mới',objType:'product',objId:'QTT-2026-021',title:'Quỹ thị trường tiền tệ KDV (mới)',dept:'KDV',by:'u1',at:d(2026,11,10,9,5),step:'checking',effective:d(2026,11,20),rev:1,
  diff:[{f:'Mã sản phẩm',o:'—',n:'QTT-2026-021'},{f:'Tên sản phẩm',o:'—',n:'Quỹ thị trường tiền tệ KDV'},{f:'Kỳ hạn',o:'—',n:'Từ 1 tháng'},{f:'Mức tối thiểu',o:'—',n:'10.000.000 đồng'},{f:'Rủi ro chính',o:'—',n:'Rủi ro lãi suất; rủi ro thanh khoản của quỹ'}],
  history:[{step:'Gửi kiểm tra',by:'Nguyễn Văn A',at:d(2026,11,10,9,5),dec:'Gửi',note:''}],
  newProduct:{id:'QTT-2026-021',name:'Quỹ thị trường tiền tệ KDV',dept:'KDV',type:'capital',term:'Từ 1 tháng',minAmt:10000000}},
 {id:'AP-0415',type:'Hạn mức',objType:'lot',objId:'PE-2026-003',lotId:'L01',title:'PE-2026-003 / L01: tăng hạn mức 50 → 60 tỷ đồng',dept:'TVTCDN',by:'u4',at:d(2026,11,8,11,30),step:'approving',effective:d(2026,11,10),rev:1,
  diff:[{f:'Hạn mức lô L01',o:'50,0 tỷ đồng',n:'60,0 tỷ đồng'},{f:'Căn cứ',o:'—',n:'XN-5530'}],
  history:[{step:'Gửi kiểm tra',by:'Phạm Thị D',at:d(2026,11,8,11,30),dec:'Gửi',note:''},{step:'Kiểm tra',by:'Trần Thị B',at:d(2026,11,8,16,0),dec:'Kiểm tra đạt',note:''}],
  payload:{newLimit:60,basis:'XN-5530'}},
 {id:'AP-0416',type:'Khôi phục',objType:'product',objId:'TPKDV-2026-011',title:'Khôi phục phân phối sau tạm dừng — Trái phiếu VietinBank',dept:'KDV',by:'u1',at:d(2026,11,10,8,40),step:'checking',effective:d(2026,11,10),rev:1,
  diff:[{f:'Trạng thái phân phối',o:'Tạm dừng (từ 09/11/2026)',n:'Đang bán'},{f:'Lý do khôi phục',o:'—',n:'Tổ chức phát hành đã công bố bổ sung thông tin.'}],
  history:[{step:'Gửi kiểm tra',by:'Nguyễn Văn A',at:d(2026,11,10,8,40),dec:'Gửi',note:'Đã có công bố thông tin bổ sung.'}]},
 {id:'AP-0409',type:'Gia hạn',objType:'product',objId:'KHOAHOC-2026-003',title:'Khóa học đầu tư cơ bản — gia hạn đóng bán đến 31/01/2027',dept:'DT',by:'u11',at:d(2026,11,3,9,0),step:'checking',effective:d(2026,11,10),rev:1,
  diff:[{f:'Ngày đóng bán',o:'31/12/2026',n:'31/01/2027'}],
  history:[{step:'Gửi kiểm tra',by:'Hoàng Thị N',at:d(2026,11,3,9,0),dec:'Gửi',note:''}],payload:{close:d(2027,1,31)}},
 {id:'AP-0398',type:'Sản phẩm mới',objType:'product',objId:'TPKDV-2026-011',title:'Trái phiếu VietinBank (mới)',dept:'KDV',by:'u1',at:d(2026,8,25,9,0),step:'done',effective:d(2026,9,1),rev:1,decidedAt:d(2026,8,30,10,0),
  diff:[],history:[{step:'Gửi kiểm tra',by:'Nguyễn Văn A',at:d(2026,8,25,9,0),dec:'Gửi',note:''},{step:'Kiểm tra',by:'Trần Thị B',at:d(2026,8,27,9,0),dec:'Kiểm tra đạt',note:''},{step:'Duyệt',by:'Vũ Minh K',at:d(2026,8,30,10,0),dec:'Duyệt',note:''}]},
 {id:'AP-0401',type:'Chính sách',objType:'policy',objId:'CS-TPVTB-01',title:'CS-TPVTB-01 v1 (mới)',dept:'KDV',by:'u9',at:d(2026,8,26,9,0),step:'done',effective:d(2026,9,1),rev:1,decidedAt:d(2026,11,3,10,0),
  diff:[],history:[{step:'Gửi kiểm tra',by:'Lê Thu P',at:d(2026,8,26,9,0),dec:'Gửi',note:''},{step:'Duyệt',by:'Vũ Minh K',at:d(2026,11,3,10,0),dec:'Duyệt',note:''}]},
 {id:'AP-0405',type:'Sửa sản phẩm',objType:'product',objId:'TVCP-2026-001',title:'Tư vấn cổ phiếu — cập nhật ưu đãi',dept:'MG',by:'u5',at:d(2026,11,2,9,0),step:'returned',effective:d(2026,11,10),rev:1,
  diff:[{f:'Ưu đãi NĐT',o:'Miễn phí tư vấn 1 tháng',n:'Miễn phí tư vấn 3 tháng'}],
  history:[{step:'Gửi kiểm tra',by:'Hoàng E',at:d(2026,11,2,9,0),dec:'Gửi',note:''},{step:'Kiểm tra',by:'Trần Thị B',at:d(2026,11,3,9,0),dec:'Trả lại',note:'Thiếu hạn ưu đãi.'}]}
];

/* Phiếu giữ chỗ nội bộ (SCR09). Tổng giữ khớp với lô trong PRODUCTS */
window.RESERVATIONS = [
 {id:'RS-0101',pid:'TPDN-2026-007',lot:'L01',qty:3.0,unit:'tỷ đồng',lead:'u5',expires:d(2026,11,13,17,0),status:'holding',ref:'REF-MG-8801',by:'u5',key:'seed1'},
 {id:'RS-0102',pid:'TPDN-2026-007',lot:'L01',qty:2.0,unit:'tỷ đồng',lead:'u5',expires:d(2026,11,12,17,0),status:'holding',ref:'REF-MG-8802',by:'u5',key:'seed2'},
 {id:'RS-0108',pid:'TPDN-2026-007',lot:'L01',qty:1.0,unit:'tỷ đồng',lead:'u6',expires:d(2026,11,12,9,0),status:'holding',ref:'REF-MG-8806',by:'u4',key:'seed3'},
 {id:'RS-0103',pid:'CCTG-2026-009',lot:'L01',qty:2.5,unit:'tỷ đồng',lead:'u5',expires:d(2026,11,11,9,0),status:'holding',ref:'REF-MG-8803',by:'u5',key:'seed4'},
 {id:'RS-0107',pid:'CCTG-2026-009',lot:'L01',qty:1.5,unit:'tỷ đồng',lead:'u6',expires:d(2026,11,12,15,0),status:'holding',ref:'REF-MG-8805',by:'u4',key:'seed5'},
 {id:'RS-0104',pid:'SACH-2026-002',lot:'L01',qty:60,unit:'cuốn',lead:'u11',expires:d(2026,11,14,17,0),status:'holding',ref:'REF-DT-0021',by:'u4',key:'seed6'},
 {id:'RS-0105',pid:'SACH-2026-002',lot:'L01',qty:40,unit:'cuốn',lead:'u11',expires:d(2026,11,11,12,0),status:'holding',ref:'REF-DT-0022',by:'u4',key:'seed7'}
];
window.MOVEMENTS = [
 {t:d(2026,11,10,10,2),pid:'TPDN-2026-007',lot:'L01',type:'Giữ chỗ → PP',qty:4.0,basis:'XN-5521',by:'u4'},
 {t:d(2026,11,9,16,30),pid:'TPDN-2026-007',lot:'L01',type:'Hoàn hủy (đảo)',qty:-2.0,basis:'HH-0091',by:'u4'},
 {t:d(2026,11,9,17,5),pid:'TPDN-2026-007',lot:'L01',type:'Phân phối',qty:6.0,basis:'XN-5498',by:'u4'},
 {t:d(2026,11,10,8,30),pid:'CCTG-2026-009',lot:'L01',type:'Phân phối',qty:3.0,basis:'XN-5520',by:'u4'},
 {t:d(2026,11,7,10,0),pid:'CCQ-2026-004',lot:'L02',type:'Phân phối',qty:4.0,basis:'XN-5455',by:'u4'},
 {t:d(2026,11,10,9,10),pid:'PE-2026-003',lot:'L01',type:'Phân phối',qty:5.0,basis:'XN-5524',by:'u4'},
 {t:d(2026,11,10,11,0),pid:'SACH-2026-002',lot:'L01',type:'Phân phối',qty:100,basis:'XN-5525',by:'u4'}
];

/* Nhật ký hệ thống (SCR12) */
window.AUDIT = [
 {t:d(2026,11,10,9,5),u:'u1',a:'Gửi kiểm tra',obj:'QTT-2026-021',before:'Nháp v0.4',after:'Chờ kiểm tra v1',basis:'AP-0414'},
 {t:d(2026,11,9,14,0),u:'u3',a:'Tạm dừng phân phối',obj:'TPKDV-2026-011',before:'Đang bán',after:'Tạm dừng',basis:'Lý do: Tổ chức phát hành công bố thông tin cần làm rõ'},
 {t:d(2026,11,7,9,20),u:'u2',a:'Kiểm tra đạt',obj:'CS-TPDN-03 v3',before:'Chờ kiểm tra',after:'Chờ duyệt',basis:'AP-0413'},
 {t:d(2026,11,6,15,40),u:'u9',a:'Gửi kiểm tra',obj:'CS-TPDN-03 v3',before:'Nháp',after:'Chờ kiểm tra',basis:'AP-0413 • Tỷ lệ 0,50% → 0,45%'},
 {t:d(2026,11,3,10,0),u:'u3',a:'Duyệt',obj:'CS-TPVTB-01 v1',before:'Chờ duyệt',after:'Đang công bố',basis:'AP-0401'},
 {t:d(2026,11,1,9,0),u:'u3',a:'Duyệt',obj:'TPDN-2026-007 v3',before:'Chờ duyệt',after:'Đang công bố',basis:'AP-0388'},
 {t:d(2026,10,28,10,0),u:'u8',a:'Thay quyền',obj:'Hoàng E',before:'—',after:'Quyền: Tạo phiếu giữ chỗ',basis:'Phiếu YC-2026-0417'},
 {t:d(2026,10,20,9,0),u:'u7',a:'Xuất báo cáo',obj:'Nguồn hàng',before:'—',after:'42 dòng',basis:'Bộ lọc: 30 ngày gần nhất'}
];

/* Thông báo (SCR14) */
window.NOTIFS = [
 {id:'n1',type:'approval',urgent:false,title:'Hồ sơ AP-0414 chờ kiểm tra',body:'Quỹ thị trường tiền tệ KDV (mới) do Nguyễn Văn A gửi.',route:['scr08','AP-0414'],at:d(2026,11,10,9,5),to:['u2']},
 {type:'approval',id:'n2',urgent:false,title:'Hồ sơ AP-0416 chờ kiểm tra',body:'Khôi phục phân phối — Trái phiếu VietinBank.',route:['scr08','AP-0416'],at:d(2026,11,10,8,40),to:['u2']},
 {type:'approval',id:'n3',urgent:false,title:'Hồ sơ AP-0413 chờ duyệt',body:'CS-TPDN-03 v3 đã qua bước kiểm tra.',route:['scr08','AP-0413'],at:d(2026,11,7,9,20),to:['u3']},
 {type:'approval',id:'n4',urgent:false,title:'Hồ sơ AP-0415 chờ duyệt',body:'Tăng hạn mức PE-2026-003 / L01.',route:['scr08','AP-0415'],at:d(2026,11,8,16,0),to:['u3']},
 {type:'approval',id:'n5',urgent:false,title:'Hồ sơ AP-0405 bị trả lại',body:'Lý do: Thiếu hạn ưu đãi.',route:['scr08','AP-0405'],at:d(2026,11,3,9,0),to:['u5']},
 {type:'urgent',id:'n6',urgent:true,title:'Tạm dừng khẩn cấp: Trái phiếu VietinBank',body:'Sản phẩm TPKDV-2026-011 đã tạm dừng phân phối từ 09/11/2026.',route:['scr04','TPKDV-2026-011'],at:d(2026,11,9,14,0),to:['u1','u2','u3','u5','u6','u4','u7']},
 {type:'stock',id:'n7',urgent:false,title:'Nguồn hàng quá hạn cập nhật',body:'Lô CCQ-2026-004 / L02 cập nhật lần cuối 07/11/2026 10:00.',route:['scr09',null],at:d(2026,11,10,8,0),to:['u4','u2','u5','u6','u7']},
 {type:'stock',id:'n8',urgent:false,title:'Phiếu giữ chỗ sắp hết hạn (≤ 24 giờ)',body:'RS-0103 (CCTG-2026-009 / L01) hết hạn 11/11/2026 09:00.',route:['scr09',null],at:d(2026,11,10,8,0),to:['u5','u4']},
 {type:'effective',id:'n9',urgent:false,title:'Sản phẩm sắp hết hiệu lực',body:'Trái phiếu doanh nghiệp đóng bán 30/11/2026 (còn 20 ngày).',route:['scr04','TPDN-2026-007'],at:d(2026,11,10,8,0),to:['u10','u2','u3','u7']},
 {type:'system',id:'n10',urgent:false,title:'Quyền sắp hết hạn',body:'Vai trò ủy quyền duyệt của Vũ Minh K hết hiệu lực 30/11/2026.',route:['scr13',null],at:d(2026,11,9,8,0),to:['u3','u8']}
];
window.NOTIF_TYPES = [
  {id:'approval',label:'Phê duyệt',lock:true},{id:'urgent',label:'Tạm dừng khẩn cấp',lock:true},{id:'returned',label:'Trả lại hồ sơ',lock:true},
  {id:'stock',label:'Nguồn hàng & giữ chỗ',lock:false},{id:'effective',label:'Hiệu lực sắp hết',lock:false},{id:'system',label:'Hệ thống & phân quyền',lock:false}
];

/* Vai trò đã gán (SCR13) */
window.USER_ROLES = {
 u1:[{role:'entry',scope:'KDV',from:'01/01/2026',to:'',basis:'QĐ nhân sự 001/2026'}],
 u2:[{role:'checker',scope:'KDV, TVTCDN',from:'01/01/2026',to:'',basis:'QĐ 003/2026'}],
 u3:[{role:'approver',scope:'Tất cả phòng',from:'01/07/2026',to:'30/11/2026',basis:'Ủy quyền số 12/UQ-2026'}],
 u4:[{role:'stock',scope:'TVTCDN, KDV, MG, DT',from:'01/03/2026',to:'',basis:'YC-2026-0098'}],
 u5:[{role:'lookup',scope:'MG',from:'01/01/2026',to:'',basis:'Mặc định theo phòng'}],
 u6:[{role:'lookup',scope:'MG',from:'01/01/2026',to:'',basis:'Mặc định theo phòng'}],
 u7:[{role:'lead',scope:'Tất cả phòng',from:'01/01/2026',to:'',basis:'QĐ kiểm soát 007/2026'}],
 u8:[{role:'it',scope:'Hệ thống',from:'01/01/2026',to:'',basis:'QĐ IT 002/2026'}],
 u9:[{role:'entry',scope:'KDV, TVTCDN',from:'01/01/2026',to:'',basis:'YC-2026-0021'}],
 u10:[{role:'entry',scope:'TVTCDN',from:'01/01/2026',to:'',basis:'QĐ nhân sự 004/2026'}],
 u11:[{role:'entry',scope:'DT',from:'01/04/2026',to:'',basis:'YC-2026-0066'}],
 u12:[{role:'lookup',scope:'TD',from:'01/01/2026',to:'31/10/2026',basis:'Nghỉ việc'}]
};
