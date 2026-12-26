import fitz, re, json
from docx import Document

PDF = r'C:\Users\sm468\OneDrive\Desktop\m projects\universal-queue-management-platform\TokenFlow_Universal_Token_Management_System_Project_Report.pdf'
DOCX = r'C:\Users\sm468\OneDrive\Desktop\m projects\universal-queue-management-platform\TokenFlow_Universal_Token_Management_System_Project_Report.docx'
d = fitz.open(PDF)
print(f"PHYSICAL PAGES: {d.page_count}")
HEADER = "TokenFlow — Universal Token Management System"
rows = []
for i, page in enumerate(d):
    phys = i + 1
    txt = page.get_text()
    words = len(txt.split())
    # body words: strip running header (6 words) and footer page number (1) where present on main pages
    body = words
    if phys >= 9:  # arabic >=2 (arabic1 has no header/footer)
        if HEADER.split()[0] in txt:
            body -= 6
        body -= 1  # footer page number
    if phys == 8:
        body = words  # arabic 1: no header/footer printed
    label = "front" if phys <= 7 else f"arabic {phys-7}"
    imgs = len(page.get_images(full=True))
    rows.append((phys, label, body, imgs))
    print(f"phys{phys:02d} {label:9s} body_words={body:4d} images={imgs}")
# chapter ranges (physical pages)
def seg(a, b): return sum(r[2] for r in rows if a <= r[0] <= b)
counts = {
 "Abstract": seg(5,5),
 "Ch1": seg(8,10), "Ch2": seg(11,13), "Ch3": seg(14,18), "Ch4": seg(19,22),
 "Ch5": seg(23,32), "Ch6": seg(33,36), "Ch7": seg(37,38), "Appendices": seg(40,41),
}
print("\nCHAPTER EXTRACTED BODY WORDS (excl header/footer):")
for k, v in counts.items(): print(f"  {k}: {v}")
total = sum(counts.values())
print(f"TOTAL BODY (abstract..appendices): {total}")
print(f"References pages words (excluded): {seg(39,39)}")
low = [r for r in rows if r[0] >= 8 and r[2] < 200]
print(f"\nMain-body pages <200 words: {[(r[0], r[1], r[2], r[3]) for r in low]}")
low250 = [r for r in rows if r[0] >= 8 and r[2] < 250]
print(f"Main-body pages <250 words: {[(r[0], r[1], r[2], r[3]) for r in low250]}")

doc = Document(DOCX)
print(f"\nDOCX inline shapes (diagrams): {len(doc.inline_shapes)}")
print(f"DOCX tables: {len(doc.tables)}")
ph = sum(1 for t in doc.tables for c in t.rows[0].cells if 'SCREENSHOT TO BE INSERTED' in c.text)
print(f"Screenshot placeholders: {ph}")
refs = [p.text for p in doc.paragraphs if re.match(r'\[\d+\]', p.text.strip())]
print(f"Reference entries: {len(refs)}")
for r in refs: print(" ", r[:80])
with open(r'C:\Users\sm468\OneDrive\Desktop\m projects\universal-queue-management-platform\report_build\VERIFICATION.txt', 'w', encoding='utf-8') as f:
    f.write(f"Physical pages: {d.page_count}\n")
    for r in rows: f.write(f"phys{r[0]:02d} {r[1]} body_words={r[2]} images={r[3]}\n")
    f.write("\nChapter extracted body words:\n")
    for k, v in counts.items(): f.write(f"  {k}: {v}\n")
    f.write(f"TOTAL BODY: {total}\n")
    f.write(f"Diagrams (inline shapes): {len(doc.inline_shapes)}\nPlaceholders: {ph}\nReferences: {len(refs)}\n")
print("\nwrote VERIFICATION.txt")
