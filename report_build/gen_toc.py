import fitz, json, re
PDF = r'C:\Users\sm468\OneDrive\Desktop\m projects\universal-queue-management-platform\TokenFlow_Universal_Token_Management_System_Project_Report.pdf'
d = fitz.open(PDF)
def arabic(phys):  # phys 1-indexed; main starts phys8 = arabic1
    return phys - 7
ch, fig, tab, sec = {}, {}, {}, {}
for i, page in enumerate(d):
    phys = i + 1
    if phys <= 7:
        continue
    a = arabic(phys)
    txt = page.get_text()
    flat = ' '.join(txt.split())
    m = re.search(r'CHAPTER (\d)\b', flat)
    if m and f"CHAPTER {m.group(1)}" in flat[:400]:
        ch[m.group(1)] = a
    if 'REFERENCES' in flat[:300] and 'REF' not in ch:
        ch['REF'] = a
    if 'APPENDIX A' in flat[:300]:
        ch['APP'] = a
    for fno in ["3.1","3.2","3.3","3.4","3.5","3.6","3.7","3.8","3.9","3.10","5.1","5.2","5.3","5.4","5.5","5.6","5.7","5.8","5.9","5.10"]:
        if re.search(rf'Figure {re.escape(fno)}:', flat) and fno not in fig:
            fig[fno] = a
    for tno in ["1.1","1.2","1.3","2.1","4.1","4.2","4.3","4.4","4.5","4.6","4.7","5.1","5.2","5.3","5.4","5.5","5.6","6.1","6.2"]:
        if re.search(rf'Table {re.escape(tno)}:', flat) and tno not in tab:
            tab[tno] = a
    for m in re.finditer(r'\b([1-7]\.\d{1,2})\s+[A-Z]', flat):
        no = m.group(1)
        if no not in sec:
            sec[no] = a
print('ch', ch); print('fig', fig); print('tab', tab); print('sec', sec)
json.dump({"ch": ch, "fig": fig, "tab": tab, "sec": sec}, open(r'C:\Users\sm468\OneDrive\Desktop\m projects\universal-queue-management-platform\report_build\toc_pages.json', 'w', encoding='utf-8'), indent=1)
print('written')
