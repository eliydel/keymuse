"""Optional refresh of the bundled SIL OFL Noto Sans SC subset after changing copy."""
import re
import sys
from pathlib import Path
from fontTools import subset

root = Path(__file__).resolve().parent.parent
source = Path(sys.argv[1])
content = "".join(f.read_text("utf-8") for f in (root/"src").rglob("*") if f.suffix in (".ts", ".tsx"))
glyphs = "".join(sorted(set(re.findall(r"[\u3000-\u303F\u4E00-\u9FFF\uFF01-\uFF65]",content))))
options = subset.Options()
options.flavor = "woff2"
options.hinting = False
font = subset.load_font(str(source), options)
builder = subset.Subsetter(options=options)
builder.populate(text=glyphs)
builder.subset(font)
subset.save_font(font,str(root/"public"/"fonts"/"keymuse-sc.woff2"), options)
print(len(glyphs), "CJK glyphs")
