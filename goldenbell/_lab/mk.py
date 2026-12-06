import sys, re, shutil
n = sys.argv[1]
s = open('index.html', encoding='utf-8').read()
s = s.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<base href="../">', 1)
s = s.replace('css/goldenbell.css?v=20261206g', f'_lab/gb{n}.css')
s = s.replace('css/app.css?v=20261206g', f'_lab/app{n}.css')
s = s.replace('css/tablet.css?v=20261206g', f'_lab/tb{n}.css')
s = re.sub(r'\?v=[0-9a-z]+', f'?v={n}', s)
open(f'_lab/idx{n}.html','w',encoding='utf-8').write(s)
shutil.copy('css/goldenbell.css', f'_lab/gb{n}.css')
shutil.copy('css/app.css', f'_lab/app{n}.css')
shutil.copy('css/tablet.css', f'_lab/tb{n}.css')
print('made', n)
