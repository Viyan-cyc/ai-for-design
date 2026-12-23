"""Read original handles only; the existing DXF pipeline owns coordinate transforms."""
import hashlib, json, sys
from pathlib import Path
import ezdxf

path = Path(sys.argv[1])
if path.stat().st_size > 32*1024*1024 or hashlib.sha256(path.read_bytes()).hexdigest()!=sys.argv[2]:
    raise ValueError("drawing changed")
doc = ezdxf.readfile(path)
result = {}
for handle in json.load(sys.stdin):
    obj = doc.entitydb.get(handle)
    if obj is None:
        continue
    d = obj.dxf
    record = {}
    if obj.dxftype()=="INSERT":
        record["block"] = d.name[:160]
    if d.hasattr("true_color"):
        record["pen"] = "rgb-%06x" % (d.true_color & 0xffffff)
    elif d.hasattr("color") and 0 < d.color < 256:
        record["pen"] = "aci-%d" % d.color
    if record:
        result[handle] = record
print(json.dumps(result,ensure_ascii=True))
