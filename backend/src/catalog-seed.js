'use strict';

function seedCatalog(run) {
  const groups = [['KDV', 'Kinh doanh vốn'], ['TVTCDN', 'Tư vấn tài chính doanh nghiệp'], ['MG', 'Môi giới'], ['DT', 'Đào tạo & tư vấn đầu tư'], ['TD', 'Tự doanh']];
  for (const [code, name] of groups) run('INSERT OR IGNORE INTO catalog_groups(code,name,active) VALUES(?,?,1)', code, name);
  const items = [
    ['type', 'capital', 'Sản phẩm vốn'], ['type', 'service', 'Dịch vụ'], ['type', 'book', 'Sách, khóa học'], ['type', 'proprietary', 'Danh mục nội bộ'],
    ['unit', 'tỷ đồng', 'Tỷ đồng'], ['unit', 'triệu đồng', 'Triệu đồng'], ['unit', 'đồng', 'Đồng'], ['unit', 'cuốn', 'Cuốn'], ['unit', 'suất', 'Suất'],
    ...groups.map(([code, name]) => ['dept', code, name]),
    ['channel', 'Môi giới', 'Môi giới'], ['channel', 'Doanh nghiệp', 'Doanh nghiệp'], ['channel', 'Nội bộ', 'Nội bộ'],
  ];
  for (const [kind, code, name] of items) run('INSERT OR IGNORE INTO catalog_items(kind,code,name,active) VALUES(?,?,?,1)', kind, code, name);
}

module.exports = { seedCatalog };
