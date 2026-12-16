# يفتح ملفات Excel اللي t17.js عملها بـ openpyxl ويتأكد من محتواها: python3 check_xlsx.py /tmp/masrofi-test/xlsx
import sys, zipfile, datetime
import openpyxl
d = sys.argv[1] if len(sys.argv) > 1 else '/tmp/masrofi-test/xlsx'
bad = 0
def eq(n, g, w):
    global bad
    ok = g == w
    bad += not ok
    print(('ok  ' if ok else 'BAD ') + n + ' ' + repr(g) + ('' if ok else ' != ' + repr(w)))
for name in ['month', 'y', 'all']:
    p = f'{d}/{name}.xlsx'
    eq(name + ': zip سليم', zipfile.ZipFile(p).testzip(), None)
    wb = openpyxl.load_workbook(p)
    eq(name + ': الشيتات', wb.sheetnames, ['الملخص', 'المصروفات', 'الدخل', 'الحسابات', 'الثابت', 'الديون والجمعيات'])
    for ws in wb.worksheets:
        assert ws.sheet_view.rightToLeft, ws.title
    ex = wb['المصروفات']
    allr = list(ex.iter_rows(values_only=True))
    h = next(i for i, r in enumerate(allr) if r[0] == 'التاريخ') + 1   # رقم صف العناوين في Excel
    rows = [r for r in allr[h - 1:] if r[0] is not None]
    hdr, body, tot = rows[0], rows[1:-1], rows[-1]
    eq(name + ': عناوين المصروفات', list(hdr), ['التاريخ', 'اليوم', 'النوع', 'المبلغ', 'الحساب', 'الملاحظة', 'ثابت'])
    eq(name + ': التاريخ تاريخ حقيقي', isinstance(body[0][0], datetime.datetime), True)
    eq(name + ': صف الإجمالي', tot[0], 'الإجمالي')
    eq(name + ': المعادلة', ex.cell(row=h + 1 + len(body), column=4).value, '=SUBTOTAL(9,D%d:D%d)' % (h + 1, h + len(body)))
    eq(name + ': رموز خاصة في الملاحظة', any(r[5] == 'كارفور <&> "سوبر"' for r in body), True)
    eq(name + ': الفلتر وتثبيت العناوين', (ex.auto_filter.ref, ex.freeze_panes), ('A%d:G%d' % (h, h + len(body)), 'A%d' % (h + 1)))
    eq(name + ': الطباعة على عرض الصفحة', (ex.page_setup.fitToWidth, ex.sheet_properties.pageSetUpPr.fitToPage, ex.print_title_rows), (1, True, '$%d:$%d' % (h, h)))
    if name == 'month':
        eq('الشهر: عدد المصروفات والمجموع', (len(body), sum(r[3] for r in body)), (3, 4570.5))
        s = {r[0]: r[1] for r in wb['الملخص'].iter_rows(values_only=True) if r[0] and isinstance(r[1], (int, float))}
        eq('الملخص', (s['الدخل'], s['المصروفات'], s['منها مصاريف ثابتة'], s['سداد ديون']), (15000, 4570.5, 4000, 1000))
        acc = {r[0]: r[2] for r in wb['الحسابات'].iter_rows(values_only=True) if r[0] and isinstance(r[2], (int, float))}
        eq('الأرصدة', (acc['كاش'], acc['فيزا']), (5000 - 450.5 - 900 - 1000 - 1000 + 2000, -120))
    if name == 'y':
        eq('السنة: شهر بشهر موجود', any(r[0] == 'شهر بشهر' for r in wb['الملخص'].iter_rows(values_only=True)), True)
print('❌ %d فشل' % bad if bad else '✅ الملفات سليمة')
sys.exit(1 if bad else 0)
