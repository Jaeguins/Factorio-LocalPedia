"""Build a portable, read-only Factorio catalog. Never execute mod code."""
import argparse, hashlib, io, json, os, re, tempfile, zipfile
from contextlib import ExitStack
from pathlib import Path, PurePosixPath
from functools import lru_cache
from PIL import Image

def encode(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(',', ':'), sort_keys=True).encode()

class Sources:
    def __init__(self, roots, stack):
        self.paths, self.versions = {}, {}
        self.locale = {'en': {}, 'ko': {}}
        for root in roots:
            for p in sorted(root.glob('*')):
                if p.suffix == '.zip' and p.is_file():
                    z = stack.enter_context(zipfile.ZipFile(p))
                    infos = [x for x in zipfile.Path(z).iterdir() if x.is_dir() and (x/'info.json').is_file()]
                    if not infos:
                        z.close()
                        continue
                    p = infos[0]
                if not (p/'info.json').is_file():
                    continue
                info = json.loads((p/'info.json').read_bytes())
                name = info['name']
                self.paths[name] = p
                self.versions[name] = info.get('version')
        for p in self.paths.values():
            for lang, labels in self.locale.items():
                folder = p/'locale'/lang
                if not folder.is_dir():
                    continue
                for f in sorted(folder.iterdir(), key=lambda x:x.name):
                    if not f.name.endswith('.cfg'):
                        continue
                    section = ''
                    for line in f.read_bytes().decode('utf-8-sig',errors='replace').splitlines():
                        line = line.strip()
                        if line.startswith('['):
                            section = line.strip('[]')
                        elif '=' in line and not line.startswith(('#',';')):
                            key,value = line.split('=',1)
                            if value:
                                labels[section+'.'+key.strip()] = value

    @lru_cache(1024)
    def image(self, path, size):
        match = re.fullmatch(r'__([^/]+)__/(.+)',path)
        if not match or match[1] not in self.paths:
            raise FileNotFoundError(path)
        root = self.paths[match[1]]
        rel = PurePosixPath(match[2])
        if rel.is_absolute() or '..' in rel.parts or any(c in path for c in '\\:'):
            raise ValueError(path)
        f = root.joinpath(*rel.parts)
        if isinstance(f,Path) and not f.resolve().is_relative_to(root.resolve()):
            raise ValueError(path)
        with Image.open(io.BytesIO(f.read_bytes())) as im:
            n = min(size,*im.size)
            return im.crop((0,0,n,n)).convert('RGBA')

def render(src, layers):
    out = Image.new('RGBA',(64,64))
    for layer in layers:
        size = layer.get('icon_size',64)
        im = src.image(layer['icon'],size)
        width = max(1,min(1024,round(size*2*layer.get('scale',32/size))))
        im = im.resize((width,width),Image.Resampling.LANCZOS)
        tint = layer.get('tint')
        if tint:
            if isinstance(tint,dict):
                tint = [tint.get(k,0) for k in 'rgb'] + ([tint['a']] if 'a' in tint else [])
            if max(tint)>1:
                tint = [v/255 for v in tint]
            im = Image.merge('RGBA',[ch.point(lambda x:x*v) for ch,v in zip(im.split(),[*tint,1])])
        shift = layer.get('shift',[0,0])
        if isinstance(shift,dict):
            shift = [shift.get(k,0) for k in 'xy']
        out.alpha_composite(im,tuple(round(32-width/2+2*v) for v in shift))
    buf = io.BytesIO()
    out.save(buf,'PNG',compress_level=2)
    return buf.getvalue()

FIELDS = set("""type name localised_name subgroup order stack_size spoil_ticks spoil_result
ingredients results main_product categories category energy_required enabled hidden
hidden_in_factoriopedia hide_from_player_crafting surface_conditions allow_productivity
maximum_productivity allowed_module_categories allowed_effects crafting_categories
crafting_speed module_slots distribution_effectivity effect quality_indicator_scale
default_temperature max_temperature fuel_value fuel_category place_result
prerequisites unit research_trigger surface_properties solar_power_in_space""".split())

def build(a):
    with ExitStack() as stack:
        stack.callback(Sources.image.cache_clear)
        _build(a, stack)

def _build(a, stack):
    raw = a.dump.read_bytes()
    meta = dict(schema=1,dump_sha256=hashlib.sha256(raw).hexdigest(),icon_size=64)
    data = json.loads(raw)
    del raw
    src = Sources([a.mods,a.extracted,a.base], stack)
    if hasattr(a,'profile'):
        meta['profile'] = a.profile
    meta['asset_sources'] = src.versions
    catalog, missing, written = {},{},set()
    with zipfile.ZipFile(a.tmp,'w',zipfile.ZIP_DEFLATED,compresslevel=6) as z:
        @lru_cache(None)
        def icon(spec):
            try:
                b = render(src,json.loads(spec))
            except (OSError,ValueError,KeyError) as e:
                missing[str(e)] = missing.get(str(e),0)+1
                return None
            key = hashlib.sha256(b).hexdigest()
            if key not in written:
                z.writestr('icons/'+key+'.png',b,zipfile.ZIP_STORED)
                written.add(key)
            return key

        for kind, rows in data.items():
            for name,p in rows.items():
                group = kind
                if kind not in ('recipe','fluid','technology','planet','quality','resource','beacon','mining-drill','surface-property','space-location','asteroid-collector'):
                    if 'stack_size' in p and kind!='entity-ghost':
                        group = 'item'
                    elif kind in ('assembling-machine','furnace','rocket-silo'):
                        group = 'machine'
                    else:
                        continue
                r = {k:v for k,v in p.items() if k in FIELDS}
                if kind=='technology':
                    r['effects'] = [v for v in p.get('effects',[]) if v['type']=='unlock-recipe']
                keys = [group+'-name.'+name,'entity-name.'+p.get('place_result',name)]
                loc = p.get('localised_name')
                if isinstance(loc,list) and len(loc)==1 and isinstance(loc[0],str):
                    keys.insert(0,loc[0])
                for lang,labels in src.locale.items():
                    for k in keys:
                        if k in labels:
                            r[lang] = labels[k]
                            break
                layers = p.get('icons') or ([{'icon':p['icon'],'icon_size':p.get('icon_size',64)}] if p.get('icon') else [])
                if layers:
                    r['icon'] = icon(encode(layers))
                catalog.setdefault(group,{})[name] = r
        for r in catalog['recipe'].values():
            results = r.get('results') or []
            main = r.get('main_product',results[0]['name'] if len(results)==1 else None)
            product = next((catalog[t.get('type','item')].get(main,{}) for t in results if t['name']==main),{})
            for k in ('icon','ko','en'):
                if not r.get(k) and product.get(k):
                    r[k] = product[k]
        meta.update(counts={k:len(v) for k,v in catalog.items()},icons=len(written),
                    without_icon={k:sum(not p.get('icon') for p in v.values()) for k,v in catalog.items()})
        z.writestr('catalog.json',encode(catalog))
        z.writestr('manifest.json',encode(meta))
    print(meta['counts'],meta['icons'],meta['without_icon'],len(missing),flush=True)
    a.out.with_suffix('.issues.json').write_bytes(encode(missing))

if __name__=='__main__':
    cli = argparse.ArgumentParser()
    root = Path('../FactorioWIthMods')
    cli.add_argument('--dump',type=Path,default=root/'dump/data-raw-dump.json')
    cli.add_argument('--base',type=Path,default=Path('C:/Program Files (x86)/Steam/steamapps/common/Factorio/data'))
    cli.add_argument('--mods',type=Path,default=Path(os.getenv('APPDATA','.'))/'Factorio/mods')
    cli.add_argument('--extracted',type=Path,default=root/'extracted')
    cli.add_argument('--out',type=Path,default=Path('data/multiplanet.fpack'))
    a = cli.parse_args()
    a.out.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=a.out.parent,delete=False) as f:
        a.tmp = Path(f.name)
    try:
        build(a)
        a.tmp.replace(a.out)
    finally:
        a.tmp.unlink(missing_ok=True)



