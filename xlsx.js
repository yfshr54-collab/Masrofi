/* v2.11: تصدير Excel (.xlsx) منسّق وجاهز للطباعة — من غير نت ومن غير مكتبات خارجية.
 * الملف بيتعمل على الموبايل: XML بتاع Excel جوه ملف ZIP (من غير ضغط). كل شيت من اليمين للشمال،
 * صف العناوين ثابت وبيتكرر في كل صفحة مطبوعة، والطباعة على عرض الصفحة.
 */
(() => {
  /* ---------- ZIP (store) ---------- */
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function zip(files) { // files: [{name, data:Uint8Array}]
    const enc = new TextEncoder(), parts = [], cen = []; let off = 0;
    const d = new Date(), dt = ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xFFFF, dd = (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xFFFF;
    files.forEach(f => {
      const nm = enc.encode(f.name), crc = crc32(f.data), sz = f.data.length;
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
      h.setUint16(10, dt, true); h.setUint16(12, dd, true); h.setUint32(14, crc, true); h.setUint32(18, sz, true); h.setUint32(22, sz, true);
      h.setUint16(26, nm.length, true); h.setUint16(28, 0, true);
      parts.push(new Uint8Array(h.buffer), nm, f.data);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
      c.setUint16(12, dt, true); c.setUint16(14, dd, true); c.setUint32(16, crc, true); c.setUint32(20, sz, true); c.setUint32(24, sz, true);
      c.setUint16(28, nm.length, true); c.setUint32(42, off, true);
      cen.push(new Uint8Array(c.buffer), nm);
      off += 30 + nm.length + sz;
    });
    const csz = cen.reduce((a, b) => a + b.length, 0), e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, csz, true); e.setUint32(16, off, true);
    return new Blob(parts.concat(cen, [new Uint8Array(e.buffer)]), { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  /* ---------- XLSX ---------- */
  const X = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  const col = i => { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  const serial = ds => { const p = String(ds).split('-').map(Number); return (Date.UTC(p[0], p[1] - 1, p[2] || 1) - Date.UTC(1899, 11, 30)) / 864e5; };
  // الأنماط: 0 عادي، 1 عنوان عمود، 2 رقم، 3 تاريخ، 4 عنوان كبير، 5 إجمالي رقم، 6 نص عريض، 7 نسبة، 8 سطر رمادي، 9 رقم أحمر (سالب)
  const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="2"><numFmt numFmtId="164" formatCode="yyyy-mm-dd"/><numFmt numFmtId="165" formatCode="#,##0;[Red]-#,##0"/></numFmts>
<fonts count="4"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Arial"/></font><font><b/><sz val="14"/><color rgb="FF0F766E"/><name val="Arial"/></font><font><b/><sz val="11"/><name val="Arial"/></font></fonts>
<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0F766E"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF1F5F9"/></patternFill></fill></fills>
<borders count="2"><border/><border><left style="thin"><color rgb="FFCBD5E1"/></left><right style="thin"><color rgb="FFCBD5E1"/></right><top style="thin"><color rgb="FFCBD5E1"/></top><bottom style="thin"><color rgb="FFCBD5E1"/></bottom></border></borders>
<cellStyleXfs count="1"><xf/></cellStyleXfs>
<cellXfs count="10"><xf/>
<xf fontId="1" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
<xf numFmtId="165" borderId="1" applyNumberFormat="1" applyBorder="1"/>
<xf numFmtId="164" borderId="1" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>
<xf fontId="2" applyFont="1"/>
<xf numFmtId="165" fontId="3" fillId="3" borderId="1" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>
<xf fontId="3" fillId="3" borderId="1" applyFont="1" applyFill="1" applyBorder="1"/>
<xf numFmtId="9" borderId="1" applyNumberFormat="1" applyBorder="1"/>
<xf borderId="1" applyBorder="1" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf>
<xf numFmtId="165" borderId="1" applyNumberFormat="1" applyBorder="1"/>
</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

  // شيت: blocks = [{title, header, types ('s'|'n'|'d'|'p'), rows, total:[فهارس الأعمدة اللي تتجمع]}]
  function sheetXml(sh, idx) {
    let r = 0; const rows = [], widths = sh.widths || [], merges = []; let filter = null, freeze = 0, printRow = 0;
    const cell = (c, v, t, s) => {
      const ref = col(c) + (r + 1); // الخلية بتتبني قبل ما row() تزوّد r
      if (v == null || v === '') return s ? `<c r="${ref}" s="${s}"/>` : '';
      if (t === 'n' || t === 'p') { const n = +v; return isFinite(n) ? `<c r="${ref}" s="${s == null ? (t === 'p' ? 7 : 2) : s}"><v>${Math.round(n * 1e6) / 1e6}</v></c>` : ''; }
      if (t === 'd' && /^\d{4}-\d{2}(-\d{2})?$/.test(v)) return `<c r="${ref}" s="${s == null ? 3 : s}"><v>${serial(v)}</v></c>`;
      if (t === 'f') return `<c r="${ref}" s="${s}"><f>${X(v.f)}</f><v>${Math.round(v.v * 1e6) / 1e6}</v></c>`;
      return `<c r="${ref}" s="${s == null ? 8 : s}" t="inlineStr"><is><t xml:space="preserve">${X(v)}</t></is></c>`;
    };
    const row = (cells, ht) => { r++; rows.push(`<row r="${r}"${ht ? ` ht="${ht}" customHeight="1"` : ''}>${cells.join('')}</row>`); };
    const ncol = Math.max(...sh.blocks.map(b => b.header.length));
    row([cell(0, sh.title, 's', 4)], 24); merges.push(`A${r}:${col(ncol - 1)}${r}`);
    if (sh.sub) { row([cell(0, sh.sub, 's', 0)]); merges.push(`A${r}:${col(ncol - 1)}${r}`); }
    sh.blocks.forEach((b, bi) => {
      if (bi || sh.sub) row([]);
      if (b.title) row([cell(0, b.title, 's', 6)].concat(b.header.slice(1).map((_, i) => cell(i + 1, '', 's', 6))));
      row(b.header.map((h, i) => cell(i, h, 's', 1)), 22);
      const hr = r;
      if (sh.blocks.length === 1) { freeze = hr; printRow = hr; }
      b.rows.forEach(rw => row(rw.map((v, i) => cell(i, v, b.types[i]))));
      if (sh.blocks.length === 1 && b.rows.length) filter = `A${hr}:${col(b.header.length - 1)}${r}`;
      if (b.total && b.rows.length) {
        const first = hr + 1, last = r;
        row(b.header.map((_, i) => {
          if (i === 0) return cell(0, 'الإجمالي', 's', 6);
          if (b.total.includes(i)) { const sum = b.rows.reduce((a, x) => a + (+x[i] || 0), 0); return cell(i, { f: `SUBTOTAL(9,${col(i)}${first}:${col(i)}${last})`, v: sum }, 'f', 5); }
          return cell(i, '', 's', 6);
        }));
      }
    });
    const cols = Array.from({ length: ncol }, (_, i) => `<col min="${i + 1}" max="${i + 1}" width="${widths[i] || 14}" customWidth="1"/>`).join('');
    const pane = freeze ? `<pane ySplit="${freeze}" topLeftCell="A${freeze + 1}" activePane="bottomLeft" state="frozen"/>` : '';
    const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:${col(ncol - 1)}${Math.max(r, 1)}"/><sheetViews><sheetView rightToLeft="1" workbookViewId="0"${idx === 0 ? ' tabSelected="1"' : ''}>${pane}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="18"/><cols>${cols}</cols><sheetData>${rows.join('')}</sheetData>${filter ? `<autoFilter ref="${filter}"/>` : ''}${merges.length ? `<mergeCells count="${merges.length}">${merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : ''}<printOptions horizontalCentered="1"/><pageMargins left="0.4" right="0.4" top="0.5" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="0"/><headerFooter><oddFooter>&amp;Rمصروفي&amp;L&amp;P / &amp;N</oddFooter></headerFooter></worksheet>`;
    return { xml, filter, printRow };
  }

  function workbook(sheets) {
    const enc = new TextEncoder(), files = [], built = sheets.map(sheetXml);
    const sname = s => String(s).replace(/[\[\]:*?\/\\]/g, ' ').slice(0, 31);
    const q = s => "'" + sname(s).replace(/'/g, "''") + "'";
    const names = sheets.map((s, i) => [
      built[i].filter ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${X(q(s.name))}!${built[i].filter.replace(/([A-Z]+)(\d+)/g, '$$$1$$$2')}</definedName>` : '',
      built[i].printRow ? `<definedName name="_xlnm.Print_Titles" localSheetId="${i}">${X(q(s.name))}!$${built[i].printRow}:$${built[i].printRow}</definedName>` : ''
    ].join('')).join('');
    const add = (name, s) => files.push({ name, data: enc.encode(s) });
    add('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`);
    add('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>`);
    const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    add('docProps/core.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>مصروفي</dc:title><dc:creator>مصروفي</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created></cp:coreProperties>`);
    add('docProps/app.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Masrofi</Application></Properties>`);
    add('xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets>${sheets.map((s, i) => `<sheet name="${X(sname(s.name))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>${names ? `<definedNames>${names}</definedNames>` : ''}</workbook>`);
    add('xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
    add('xl/styles.xml', STYLES);
    built.forEach((b, i) => add(`xl/worksheets/sheet${i + 1}.xml`, b.xml));
    return zip(files);
  }
  window.xlsxBook = workbook;

  /* ---------- بيانات مصروفي ---------- */
  const TYPEN = { cash: 'كاش', bank: 'حساب بنكي', debit: 'كارت خصم', credit: 'كارت ائتمان', prepaid: 'مسبق الدفع', ewallet: 'محفظة إلكترونية', other: 'أخرى' };
  const r2 = n => Math.round(n * 100) / 100;
  function range(kind) {
    if (kind === 'y') { const y = M.slice(0, 4); return { from: y + '-01-01', to: y + '-12-31', label: 'سنة ' + y, file: y }; }
    if (kind === 'all') { const ds = S.expenses.map(e => e.date).concat(S.income.map(x => x.date || x.month + '-01')).filter(Boolean).sort(); return { from: ds[0] || todayStr(), to: '9999-12-31', label: 'كل الفترة', file: 'all' }; }
    const dim = new Date(+M.slice(0, 4), +M.slice(5), 0).getDate(); return { from: M + '-01', to: M + '-' + pad(dim), label: mName(M), file: M };
  }
  window.masrofiSheets = function (kind) {
    const R = range(kind), inR = d => d && d >= R.from && d <= R.to, mIn = m => m && m >= R.from.slice(0, 7) && m <= R.to.slice(0, 7);
    const ex = S.expenses.filter(e => inR(e.date)).sort((a, b) => a.date.localeCompare(b.date));
    const inc = S.income.filter(x => mIn(x.month)).sort((a, b) => (a.date || a.month).localeCompare(b.date || b.month));
    const debtP = []; S.debts.forEach(d => (d.pays || []).forEach(p => { if (inR(p.date)) debtP.push({ d, p }); }));
    const goalP = []; S.goals.forEach(g => (g.contribs || []).forEach(p => { if (inR(p.date)) goalP.push({ g, p }); }));
    const gamP = []; (S.gam || []).forEach(g => (g.inst || []).forEach(p => { if (inR(p.date)) gamP.push({ g, p }); }));
    const sumA = a => r2(a.reduce((s, x) => s + (+x.amount || 0), 0));
    const spent = sumA(ex), income = sumA(inc), fixed = sumA(ex.filter(e => e.fid)), dp = r2(debtP.reduce((a, x) => a + x.p.amount, 0)), gp = r2(goalP.reduce((a, x) => a + x.p.amount, 0)), mp = r2(gamP.reduce((a, x) => a + x.p.amount, 0));
    const sheets = [];
    // 1) الملخص
    const by = {}; ex.forEach(e => { by[e.cat] = (by[e.cat] || 0) + e.amount; });
    const cats = Object.keys(by).map(id => ({ k: catOf(id), v: by[id] })).sort((a, b) => b.v - a.v);
    const summary = [['الدخل', income], ['المصروفات', spent], ['منها مصاريف ثابتة', fixed], ['سداد ديون', dp], ['تحويش المدخرات', gp], ['أقساط الجمعيات', mp], ['الفاضل (الدخل − الكل)', r2(income - spent - dp - gp - mp)]];
    const blocks = [{ title: 'الإجمالي', header: ['البند', 'المبلغ'], types: ['s', 'n'], rows: summary },
      { title: 'المصروفات حسب النوع', header: kind === 'm' ? ['النوع', 'المبلغ', 'النسبة', 'الميزانية', 'من الميزانية'] : ['النوع', 'المبلغ', 'النسبة'], types: ['s', 'n', 'p', 'n', 'p'], total: [1],
        rows: cats.map(c => kind === 'm' ? [c.k.icon + ' ' + c.k.name, r2(c.v), spent ? c.v / spent : 0, c.k.limit || '', c.k.limit ? c.v / c.k.limit : ''] : [c.k.icon + ' ' + c.k.name, r2(c.v), spent ? c.v / spent : 0]) }];
    if (kind !== 'm') {
      const ms = [...new Set(ex.map(e => e.date.slice(0, 7)).concat(inc.map(x => x.month)))].sort();
      blocks.push({ title: 'شهر بشهر', header: ['الشهر', 'الدخل', 'المصروفات', 'الفرق'], types: ['s', 'n', 'n', 'n'], total: [1, 2, 3], rows: ms.map(m => { const i = sumA(inc.filter(x => x.month === m)), e = sumA(ex.filter(x => x.date.slice(0, 7) === m)); return [mName(m), i, e, r2(i - e)]; }) });
    }
    sheets.push({ name: 'الملخص', title: 'مصروفي — ' + R.label, sub: (S.profile && S.profile.name ? S.profile.name + ' • ' : '') + 'اتعمل يوم ' + todayStr() + ' • المبالغ بالجنيه', widths: [30, 16, 12, 14, 14], blocks });
    // 2) المصروفات
    sheets.push({ name: 'المصروفات', title: 'المصروفات — ' + R.label, widths: [13, 10, 18, 13, 16, 34, 8], blocks: [{ header: ['التاريخ', 'اليوم', 'النوع', 'المبلغ', 'الحساب', 'الملاحظة', 'ثابت'], types: ['d', 's', 's', 'n', 's', 's', 's'], total: [3],
      rows: ex.map(e => { const k = catOf(e.cat); return [e.date, dayName(e.date), k.icon + ' ' + k.name, e.amount, e.pay || '', e.note || '', e.fid ? (e.auto ? '🔁' : '✓') : '']; }) }] });
    // 3) الدخل
    sheets.push({ name: 'الدخل', title: 'الدخل — ' + R.label, widths: [13, 16, 24, 13, 16], blocks: [{ header: ['التاريخ', 'الشهر', 'البيان', 'المبلغ', 'الحساب'], types: ['d', 's', 's', 'n', 's'], total: [3],
      rows: inc.map(x => [x.date || x.month + '-01', mName(x.month), x.label || 'دخل', x.amount, x.wallet || '']) }] });
    // 4) الحسابات + التحويلات
    const accs = accAll().map(n => { const t = window.accType ? accType(n) : 'other', c = t === 'credit' && window.ccInfo ? ccInfo(n) : null; return [n, TYPEN[t] || '', walletBalance(n), c && c.lim ? c.lim : '', c && c.lim ? c.avail : '', ((S.accMeta || {})[n] || {}).arch ? 'مؤرشف' : '']; });
    const tr = (S.transfers || []).filter(t => inR(t.date)).sort((a, b) => a.date.localeCompare(b.date));
    sheets.push({ name: 'الحسابات', title: 'الحسابات — الرصيد يوم ' + todayStr(), widths: [20, 16, 14, 14, 14, 10], blocks: [
      { header: ['الحساب', 'النوع', 'الرصيد', 'الحد الائتماني', 'المتاح', 'ملاحظة'], types: ['s', 's', 'n', 'n', 'n', 's'], total: [2], rows: accs },
      { title: 'التحويلات بين الحسابات — ' + R.label, header: ['التاريخ', 'من', 'إلى', 'المبلغ'], types: ['d', 's', 's', 'n'], rows: tr.map(t => [t.date, t.from, t.to, t.amount]) }] });
    // 5) الثابت
    sheets.push({ name: 'الثابت', title: 'المصاريف والدخل الثابت', widths: [22, 16, 13, 8, 14, 14, 10, 16], blocks: [
      { title: 'المصاريف الثابتة', header: ['الاسم', 'النوع', 'المبلغ', 'اليوم', 'من', 'لحد', 'التسجيل', 'الحساب'], types: ['s', 's', 'n', 'n', 's', 's', 's', 's'], total: [2],
        rows: S.fixed.filter(f => !f.end || f.end >= CURM).map(f => { const k = catOf(f.cat); return [f.name, k.icon + ' ' + k.name, f.amount, f.day, mName(f.start), f.end ? mName(f.end) : 'مستمر', f.auto ? 'تلقائي' : 'يدوي', f.auto ? f.pay || '' : '']; }) },
      { title: 'الدخل الثابت', header: ['الاسم', '', 'المبلغ', 'اليوم', 'من', 'لحد', 'التسجيل', 'الحساب'], types: ['s', 's', 'n', 'n', 's', 's', 's', 's'], total: [2],
        rows: (S.recInc || []).filter(r => !r.end || r.end >= CURM).map(r => [r.label, '', r.amount, r.day, mName(r.start), r.end ? mName(r.end) : 'مستمر', 'تلقائي', r.wallet]) }] });
    // 6) الديون والجمعيات والمدخرات
    const dRows = S.debts.map(d => { const tot = sum(d.items || [], 'amount'), paid = sum(d.pays || [], 'amount'); return [d.title || 'دين', tot, paid, r2(Math.max(0, tot - paid)), d.end ? mName(d.end) : '']; });
    const gRows = (S.gam || []).map(g => { const i = gamInfo(g); return [g.name, g.amount, g.n, i.paid, i.paidSum, g.turn + ' (' + mName(i.turn) + ')', g.got ? 'قبضت ' + g.got.amount : 'هتقبض ' + i.total]; });
    const sRows = S.goals.map(g => { const s = (+g.initial || 0) + sum(g.contribs || [], 'amount'); return [(g.icon || '') + ' ' + g.name, g.target, r2(s), r2(Math.max(0, g.target - s)), g.end ? mName(g.end) : '']; });
    sheets.push({ name: 'الديون والجمعيات', title: 'الديون والجمعيات والمدخرات — يوم ' + todayStr(), widths: [22, 13, 13, 13, 14, 18, 16], blocks: [
      { title: 'الديون', header: ['الدين', 'الإجمالي', 'اتدفع', 'المتبقي', 'آخر شهر'], types: ['s', 'n', 'n', 'n', 's'], total: [1, 2, 3], rows: dRows },
      { title: 'الجمعيات', header: ['الجمعية', 'القسط', 'الشهور', 'دفعت', 'إجمالي المدفوع', 'دورك', 'القبض'], types: ['s', 'n', 'n', 'n', 'n', 's', 's'], rows: gRows },
      { title: 'المدخرات', header: ['الهدف', 'المستهدف', 'اتحوّش', 'المتبقي', 'الموعد'], types: ['s', 'n', 'n', 'n', 's'], total: [1, 2, 3], rows: sRows }] });
    return { sheets, file: 'masrofi-' + R.file + '.xlsx', label: R.label, count: ex.length };
  };

  /* ---------- الواجهة ---------- */
  let LAST = null;
  async function saveBlob(blob, name) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  A.xlsxOpen = () => {
    const f = $('#dform'), y = M.slice(0, 4);
    f.innerHTML = `<h2 style="margin-top:0">📊 تصدير Excel</h2>
      <div class="mut" style="margin-bottom:8px">ملف Excel بالعربي، فيه شيتات: الملخص، المصروفات، الدخل، الحسابات، الثابت، الديون والجمعيات. جاهز للطباعة على عرض الصفحة، وبيتفتح في Excel أو Google Sheets.</div>
      ${[['m', '📅 ' + mName(M)], ['y', '🗓️ سنة ' + y], ['all', '♾️ كل الفترة']].map(([k, l], i) => `<label class="row" style="gap:10px;margin:8px 0;cursor:pointer"><input type="radio" name="per" value="${k}" ${i ? '' : 'checked'} style="width:auto"><span>${l}</span></label>`).join('')}
      <div class="row wrapx" style="margin-top:14px"><button class="btn" style="flex:1">📊 اعمل الملف</button><button type="button" class="btn sec" id="dcancel">إلغاء</button></div>
      <div id="xres"></div>`;
    $('#dcancel').onclick = () => $('#dlg').close();
    f.onsubmit = e => {
      e.preventDefault();
      const kind = f.elements.per.value, d = masrofiSheets(kind), blob = workbook(d.sheets);
      LAST = { blob, name: d.file };
      const canShare = navigator.canShare && navigator.canShare({ files: [new File([blob], d.file, { type: blob.type })] });
      $('#xres').innerHTML = `<div class="call good" style="margin-top:12px">✅ الملف جاهز: <b dir="ltr">${esc(d.file)}</b> (${d.count} مصروف، ${Math.max(1, Math.round(blob.size / 1024))} ك.ب)
        <div class="row wrapx" style="margin-top:8px">${canShare ? '<button type="button" class="btn sm" data-act="xlsxShare">📤 مشاركة / فتح في Excel</button>' : ''}<button type="button" class="btn ${canShare ? 'sec ' : ''}sm" data-act="xlsxSave">💾 حفظ على الموبايل</button></div>
        <div class="mut" style="font-size:12.5px;margin-top:6px">للطباعة: افتح الملف في Excel أو Google Sheets ← طباعة. كل شيت بيتطبع على عرض الصفحة وصف العناوين بيتكرر في كل صفحة.</div></div>`;
    };
    if (!$('#dlg').open) $('#dlg').showModal();
  };
  A.xlsxSave = () => { if (LAST) saveBlob(LAST.blob, LAST.name).then(() => toast('💾 اتحفظ ' + LAST.name + ' في التنزيلات')); };
  A.xlsxShare = async () => {
    if (!LAST) return;
    try { await navigator.share({ files: [new File([LAST.blob], LAST.name, { type: LAST.blob.type })], title: LAST.name }); }
    catch (e) { if (e && e.name !== 'AbortError') { toast('المشاركة ما نفعتش، هحفظه بدلها'); A.xlsxSave(); } }
  };
  // تصدير بيانات: بيطلب البصمة لو «بصمة للعمليات الحساسة» مفعّلة
  const og = A.xlsxOpen; A.xlsxOpen = function () { (window.bioGuard || (f => f()))(() => og()); };

  // الأزرار: المزيد ← النسخ الاحتياطي، وآخر شاشة الشهري
  const oldCards = window.viewMoreCards;
  window.viewMoreCards = function () { return oldCards.apply(this, arguments).replace('<button class="btn sec" data-act="csv">', '<button class="btn sec" data-act="xlsxOpen">📊 تصدير Excel</button><button class="btn sec" data-act="csv">'); };
  const oldMonth = window.viewMonth;
  window.viewMonth = function () { return oldMonth.apply(this, arguments) + '<button class="btn sec noprint" style="width:100%;margin-bottom:12px" data-act="xlsxOpen">📊 تصدير Excel (للطباعة)</button>'; };
})();
