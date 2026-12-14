"""Check a fresh PUBLISH_PDF export from tests/publishing.cjs with pypdfium2."""
import sys
import pypdfium2 as pdf

doc = pdf.PdfDocument(sys.argv[1])
assert len(doc) == 15
for i, page in enumerate(doc):
    assert page.get_size() == (34 * 72, 22 * 72)
    number = f"A{i + 1}" if i < 13 else f"E{i - 12}"
    text = page.get_textpage().get_text_range().replace("\r", "")
    if not i:
        assert "\nProject studio\n" in text and "\nOffice paragraph\n" in text
        index = text.split("TABLE OF CONTENTS")[1].split("\nProject studio\n")[0].strip().splitlines()
        assert len(index) == len(doc)
    assert index[i] == f"{number} DRAWING {i}"
    assert f"\n{number}\n" in text and f"DRAWING {i}\n" in text

# Measure the isolated 20 ft detail line inside the drawing area at 144 dpi.
image = doc[1].render(scale=2).to_pil().convert("L")
area = image.crop((1450, 1450, 2900, 1680))
left, top, right, bottom = area.point(lambda p: 255 if p < 100 else 0).getbbox()
assert bottom - top < 8
span = (right - left) / 144
assert abs(span - 5) < 0.02, span
print(f"15 indexed pages, 34 x 22 inches. Measured span {span:.3f} inches.")
