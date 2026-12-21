#!/usr/bin/env python3
"""Install pinned browser-only OCR assets. Run on a PC with internet access.
No planner data are accessed. Downloads only public packages from npm registry.
"""
import argparse, base64, hashlib, io, json, shutil, tarfile, tempfile, urllib.request, urllib.parse
from pathlib import Path

def fetch(url, limit):
    with urllib.request.urlopen(url,timeout=60) as response:
        data=response.read(limit+1)
    if len(data)>limit: raise ValueError('Download überschreitet Größenlimit')
    return data

def package(name, version):
    encoded=urllib.parse.quote(name,safe='@')
    meta=json.loads(fetch(f'https://registry.npmjs.org/{encoded}/{version}',2_000_000))
    if meta.get('name')!=name or meta.get('version')!=version:raise ValueError('Falsche Paketversion')
    dist=meta['dist'];url=dist['tarball'];u=urllib.parse.urlparse(url)
    if u.scheme!='https' or u.hostname!='registry.npmjs.org':raise ValueError('Unerwartete Paketquelle')
    data=fetch(url,100_000_000); expected=next((x for x in dist['integrity'].split() if x.startswith('sha512-')),None)
    if expected!='sha512-'+base64.b64encode(hashlib.sha512(data).digest()).decode():raise ValueError('Integritätsprüfung fehlgeschlagen: '+name)
    return tarfile.open(fileobj=io.BytesIO(data),mode='r:gz')

def copy_member(archive, member, output):
    info=archive.getmember(member)
    if not info.isfile() or not (0<info.size<40_000_000):raise ValueError('Ungültiger Paketbestandteil '+member)
    output.parent.mkdir(parents=True,exist_ok=True)
    with archive.extractfile(info) as source,output.open('wb') as target:shutil.copyfileobj(source,target)

def licenses(archive,folder,prefix):
    for i,m in enumerate(archive.getmembers()):
        n=Path(m.name).name
        if m.isfile() and n.upper().startswith(('LICENSE','NOTICE','COPYING')) and m.size<1_000_000:
            copy_member(archive,m.name,folder/f'{prefix}-{i}-{n}')

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--output',default=str(Path(__file__).resolve().parent/'ocr'));args=ap.parse_args();out=Path(args.output).resolve()
    if out.exists() and any(out.iterdir()):raise SystemExit('OCR-Ordner ist nicht leer. Bitte separaten Zielordner verwenden oder vorhandenen OCR-Ordner vorher umbenennen.')
    out.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(dir=out.parent) as tmp:
        folder=Path(tmp)/'ocr';folder.mkdir();lic=folder/'licenses'
        print('Tesseract.js 6.0.1 …',flush=True)
        with package('tesseract.js','6.0.1') as a:
            for n in ('tesseract.min.js','worker.min.js'):copy_member(a,'package/dist/'+n,folder/n)
            licenses(a,lic,'tesseract')
        print('WebAssembly Core 6.0.0 …',flush=True)
        with package('tesseract.js-core','6.0.0') as a:
            for variant in ('','-simd','-lstm','-simd-lstm'):
                for ext in ('.wasm.js','.wasm'):
                    n='tesseract-core'+variant+ext;copy_member(a,'package/'+n,folder/'core'/n)
            licenses(a,lic,'core')
        for lang in ('deu','eng'):
            print('Sprachmodell '+lang+' …',flush=True)
            with package('@tesseract.js-data/'+lang,'1.0.0') as a:
                n=lang+'.traineddata.gz';copy_member(a,'package/4.0.0_best_int/'+n,folder/'lang'/n);licenses(a,lic,lang)
        (folder/'ASSET_VERSIONS.txt').write_text('tesseract.js 6.0.1\ntesseract.js-core 6.0.0\n@tesseract.js-data/deu and eng 1.0.0\n',encoding='utf-8')
        if out.exists():out.rmdir()
        shutil.move(str(folder),str(out))
    print('Fertig. Ordner ocr einschließlich Unterordner in das bestehende Web-App-Verzeichnis hochladen:',out)
if __name__=='__main__':main()
