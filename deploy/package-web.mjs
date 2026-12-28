import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, mkdtempSync, readFileSync, readdirSync, lstatSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { build } from 'vite'

process.chdir(fileURLToPath(new URL('../', import.meta.url)))
const apk = 'FamPocket-Release.apk'
const checksum = apk + '.sha256'
const gradle = readFileSync('android/app/build.gradle','utf8')
const code = Number(gradle.match(/versionCode (\d+)/)[1])
const version = gradle.match(/versionName "([\d.]+)"/)[1]
const release = '../android-' + version
const expected = readFileSync(join(release,checksum), 'utf8').trim().split(/\s+/)[0]
const digest = file => createHash('sha256').update(readFileSync(file)).digest('hex')
if (digest(join(release,apk)) !== expected.toLowerCase()) throw Error('APK checksum mismatch')
const stage = mkdtempSync('../web-release-')
const outDir = join(stage, 'dist-public')
await build({mode:'public-google', build:{outDir}})
for (const name of [apk, checksum]) copyFileSync(join(release,name), join(outDir, name))
const files = ['package.json','package-lock.json','server-pg/cloud-auth.js',
  'server-pg/database.js','server-pg/index.js','server-pg/migrate.mjs',
  'server-pg/notifications.js','server-pg/routes.js','server-pg/supabase-ca.crt',
  'supabase/migrations/202612280001_fampocket.sql']
const assets = readdirSync(outDir, {recursive:true, withFileTypes:true})
for (const entry of assets) {
  if (entry.isDirectory()) continue
  if (!entry.isFile() || !/^[\w-]+(?:\.[\w-]+)*\.(html|css|js|svg|png|webp|ico|woff2?)$/.test(entry.name)
      && ![apk, checksum].includes(entry.name)) throw Error('Review unexpected asset ' + entry.name)
}
for (const file of files) if (!lstatSync(file).isFile()) throw Error('Unexpected input ' + file)
const {writeFileSync} = await import('node:fs')
writeFileSync(join(outDir,'android-update.json'),JSON.stringify({id:'com.fampocket.app',code,version}))
const archive = join(stage, 'runtime.tar.gz')
execFileSync('tar',['-czf',archive,...files,'-C',stage,'dist-public'])
const packed = execFileSync('tar',['-xOf',archive,'dist-public/'+apk],{maxBuffer:100*1024*1024})
if (createHash('sha256').update(packed).digest('hex') !== expected.toLowerCase()) throw Error('Invalid packaged APK')
console.log('Ready for review:', archive)
