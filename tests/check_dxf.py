"""Independent check: every DXF the converter made must open in ezdxf (a separate DXF library,
MIT licence) without errors, with the same number of model-space objects in every version."""
import sys, pathlib
from ezdxf import recover

counts = {}
for f in sorted(pathlib.Path(sys.argv[1]).glob('*.dxf')):
    doc, auditor = recover.readfile(str(f))
    if auditor.has_errors:
        print(f'{f.name}: {len(auditor.errors)} errors'); [print('  ', e.message) for e in auditor.errors[:10]]
        sys.exit(1)
    counts[f.name] = len(doc.modelspace())
    print(f'{f.name}: opens cleanly, {counts[f.name]} model-space objects, {doc.dxfversion}')
if not counts:
    sys.exit('no DXF files to check')
if len(set(counts.values())) != 1:
    sys.exit(f'model-space counts differ between versions: {counts}')
