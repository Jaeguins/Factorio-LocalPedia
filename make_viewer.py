from pathlib import Path
import base64
import argparse

root = Path(__file__).resolve().parent
cli = argparse.ArgumentParser()
cli.add_argument('pack', type=Path, nargs='?', default=root/'data/installed.fpack')
cli.add_argument('--out',type=Path,default=root/'FactorioPlanets.html')
args = cli.parse_args()
from bundle import bundle
before,after = bundle().split(b'<!--PACK-->')
with args.pack.open('rb') as src, args.out.open('wb') as out:
    out.write(before)
    while chunk := src.read(3*1024*1024):
        out.write(base64.b64encode(chunk))
    out.write(after)
print(args.out)

