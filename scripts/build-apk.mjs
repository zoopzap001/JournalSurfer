import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync } from 'node:fs'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const jbr = 'C:\\Program Files\\Android\\Android Studio\\jbr'

function run(command, args, cwd = root, env = process.env) {
  console.log(`\n> ${command} ${args.join(' ')}`)
  execFileSync(command, args, { cwd, stdio: 'inherit', shell: true, env })
}

run('npm', ['run', 'build'])
run('npx', ['cap', 'sync', 'android'])

const env = { ...process.env }
if (process.platform === 'win32' && existsSync(jbr)) {
  env.JAVA_HOME = jbr
}

run('gradlew.bat', ['assembleDebug'], join(root, 'android'), env)

const apk = join(
  root,
  'android',
  'app',
  'build',
  'outputs',
  'apk',
  'debug',
  'app-debug.apk',
)
copyFileSync(apk, join(root, 'Journal-Surfer.apk'))
console.log('\nAPK ready: Journal-Surfer.apk')
