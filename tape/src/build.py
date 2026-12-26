"""Збирає рендери з render.py у webp-спрайти й layout.css. python build.py <тека з рендерами> <тека tape>"""
import json, sys, os
from PIL import Image
SRC, DST = sys.argv[1], sys.argv[2]; os.makedirs(DST + '/r', exist_ok=True)
css = ['/* Згенеровано src/build.py з рендера — руками не правити */']
def rel(a, b): return [(a[0] - b[0]) / b[2] * 100, (a[1] - b[1]) / b[3] * 100, a[2] / b[2] * 100, a[3] / b[3] * 100]
def box(r): return 'left:%.3f%%;top:%.3f%%;width:%.3f%%;height:%.3f%%' % tuple(r)
for L, mq in (('m', '(max-width: 999.98px)'), ('d', '(min-width: 1000px)')):
    if not os.path.exists(f'{SRC}/{L}-base.png'): continue
    lay = json.load(open(f'{SRC}/layout-{L}.json')); B = lay['box']; o = []
    def strip(name, n, q=86, start=0):
        ims = [Image.open(f'{SRC}/{L}-{name}{i}.png').convert('RGB') for i in range(start, start + n)]; w, h = ims[0].size
        s = Image.new('RGB', (w, h * n)); [s.paste(im.resize((w, h)), (0, h * i)) for i, im in enumerate(ims)]; s.save(f'{DST}/r/{L}-{name}.webp', quality=q, method=6)
    def one(name, q=86): Image.open(f'{SRC}/{L}-{name}.png').convert('RGB').save(f'{DST}/r/{L}-{name}.webp', quality=q, method=6)
    one('base', 84); one('win'); one('seekT', 92); strip('keys', 4); strip('btn', 2, 84); strip('sw', 3, 88, 1); strip('reel', 8); strip('tw', 8, 80)
    if os.path.exists(f'{SRC}/{L}-ext.png'): one('ext', 74)
    A = lay['ratio'][1] / lay['ratio'][0]
    o.append(':root{--a:%.5f;--panel:%.4f;--px:%.3f%%;--pw:%.3f%%}' % (A, lay['panel'][1] / 100, lay['panel'][0], lay['panel'][2]))
    def spr(sel, E, name, n, bx):
        o.append(f'{sel}{{{box(E)}}}'); r = rel(bx, E); r[3] *= n; o.append(f'{sel}>.spr{{{box(r)};background-image:url(r/{L}-{name}.webp)}}')
    for k in ('led', 'd0', 'd1', 'd2', 'lamp', 'sA', 'sB'): o.append(f'#{k}{{{box(lay[k])}}}')
    K = B['keys']; step = lay['k1'][0] - lay['k0'][0]
    for i in range(5): spr('#k%d' % i, [lay['k%d' % i][0] - .3, K[1], step if i < 4 else K[0] + K[2] - lay['k4'][0] + .3, K[3]], 'keys', 4, K)
    for i in range(10): r = lay['b%d' % i]; spr('#b%d' % i, [r[0] - .25, r[1] - .12, r[2] + .95 if L == 'm' else r[2] + .6, r[3] + .3 if L == 'm' else r[3] + .5], 'btn', 2, B['btn'])
    spr('#sw', B['sw'], 'sw', 3, B['sw'])
    W = lay['win']; T = lay['cass']; T = [T[0], max(T[1], W[1]), T[2], 0]; T[3] = W[1] + W[3] - T[1]
    o.append(f'#bay{{{box(W)};background-image:url(r/{L}-win.webp)}}'); o.append(f'#tape{{{box(rel(T, W))}}}'); o.append(f'#tape>.pic{{{box(rel([0, 0, 100, 100], T))};background-image:url(r/{L}-base.webp)}}')
    o.append(f'#ctext{{{box(rel(lay["ctext"], T))}}}')
    for k, n in (('reel', 8), ('tw', 8)): o.append(f'#{k}{{{box(rel(B[k], T))}}}#{k}>.spr{{left:0;top:0;width:100%;height:{n}00%;background-image:url(r/{L}-{k}.webp)}}')
    for k in ('seek', 'vol'):
        if k not in lay: o.append(f'#{k},#{k}T{{display:none}}'); continue
        if k == 'vol': one('volT', 92)
        s = lay[k]; d = 3.2 if L == 'm' else 1.2; t = B[k + 'T']
        o.append(f'#{k}{{{box([s[0] - d, s[1], s[2] + 2 * d, s[3]])};--th:{2 * d}cqw}}'); o.append(f'#{k}T{{{box(t)};background-image:url(r/{L}-{k}T.webp);--run:{s[2]}cqw}}')
    o.append(f'#base{{background-image:url(r/{L}-base.webp)}}#ext{{background-image:url(r/{L}-ext.webp)}}')
    css.append(f'@media {mq} {{\n' + '\n'.join(o) + '\n}')
open(DST + '/layout.css', 'w').write('\n'.join(css))
print({f: os.path.getsize(DST + '/r/' + f) // 1024 for f in sorted(os.listdir(DST + '/r'))})
