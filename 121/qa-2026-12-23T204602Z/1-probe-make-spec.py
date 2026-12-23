import sys
src, dst, at, tag, shots = sys.argv[1:]
s = open(src).read().replace('const { url } = await serve(4115', 'const { url, log } = await serve(4115')
lines = s.split('\n')
i = next(n for n,l in enumerate(lines) if "taps on the list wait 600 ms" in l)
lines.insert(i, f"""    await page.waitForTimeout(({at} - (Date.now() % 60000) + 60000) % 60000) // PROBE
    page.on('request', (q) => {{ const at = q.method() === 'POST' && q.url().includes('/_serverFn/') && q.postData()?.match(/\\d{{13}}/)?.[0]; if (at) console.log('sent: tap time second', (Number(at) % 60000) / 1000, 'minute', Math.floor(Number(at) / 60000), '| sent at second', (Date.now() % 60000) / 1000, 'minute', Math.floor(Date.now() / 60000)) }})""")
j = next(n for n,l in enumerate(lines) if "name: 'Ferdig' }).tap()" in l)
lines.insert(j, """    console.log('tap at second', (Date.now() % 60000) / 1000, 'page clock minus real, ms', (await page.evaluate(() => Date.now())) - Date.now())""")
lines.insert(j+2, f"""    await page.waitForTimeout(1500)
    console.log('server log:', (log().match(/.*was refused.*/g) ?? ['no refusal']).join(' | '))
    await page.screenshot({{ path: '{shots}/1-ferdig-{tag}.png' }})""")
open(dst,'w').write('\n'.join(lines))
