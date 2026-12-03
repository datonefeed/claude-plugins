/**
 * Bài kiểm cho `scripts/check-pins.mjs`.
 *
 * Vì sao tồn tại: bản đầu của script này không có bài kiểm nào, trong khi luật số 2 của cả bộ là
 * *"thêm hành vi là thêm bài kiểm - và bài kiểm phải thất bại được"*. Một người duyệt độc lập chỉ
 * ra rằng README khai *"nay đã có thứ canh"* - chính xác hơn là nay có một script, nhưng không có
 * gì canh chính script đó.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { newest, parse, versionFromManifestText } from '../scripts/check-pins.mjs'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const CLI = join(ROOT, 'scripts', 'check-pins.mjs')

function run(...args) {
  const r = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' })
  return { code: r.status ?? -1, out: String(r.stdout ?? '') + String(r.stderr ?? '') }
}

/* ------------------------------------------------------------------ so thẻ theo SemVer */

test('thẻ mới nhất tính theo SemVer, không theo thứ tự chữ cái', () => {
  /* So chữ cái thì "v0.9.0" > "v0.10.0" - sai, và sai đúng lúc dự án đi qua mốc hai chữ số. */
  assert.equal(newest(['v0.9.0', 'v0.10.0', 'v0.2.0']), 'v0.10.0')
  assert.equal(newest(['v1.0.0', 'v0.99.99']), 'v1.0.0')
  assert.equal(newest(['v0.3.1', 'v0.3.0']), 'v0.3.1')
})

test('bỏ qua thẻ không đúng khuôn vX.Y.Z', () => {
  assert.equal(newest(['v0.3.0-rc1', 'nightly', 'v0.2.0']), 'v0.2.0')
  assert.equal(newest(['chưa-có-thẻ-nào']), null)
  assert.equal(newest([]), null)
})

/* ------------------------------------------------------------------ đối số */

test('--local thiếu giá trị thì DỪNG, không rơi im sang nhánh mạng', () => {
  /* Bản đầu để `args.local = undefined` rồi `args.local ? đọcLocal() : hỏiMạng()` - người dùng
     tưởng vừa so với kho tại máy trong khi script đi hỏi GitHub. Đây đúng là lỗi `--trace` của
     gói anh em, lặp lại trong một script viết sau nó vài giờ. */
  assert.equal(run('--local').code, 2)
})

test('đối số lạ thì DỪNG', () => {
  assert.equal(run('--khong-co-co-nay').code, 2)
})

test('parse đọc đúng --local và --exit-zero', () => {
  assert.deepEqual(parse(['--local', '..', '--exit-zero']), {
    local: '..',
    exitZero: true,
    unknown: [],
  })
})

/* ------------------------------------------------------------------ "chưa kiểm được" ≠ "đạt" */

test('không đọc được thẻ của kho nào thì nói CHƯA KIỂM và thoát khác 0', () => {
  /* Đây là luật nền của cả bộ: một công cụ im lặng khi không quét được gì là một công cụ đã chết
     mà không ai biết. */
  const dir = mkdtempSync(join(tmpdir(), 'pins-'))
  const r = run('--local', dir)
  assert.equal(r.code, 2)
  assert.match(r.out, /CHƯA KIỂM/)
  assert.match(r.out, /KHÔNG phải là "đạt"/)
})

/* ------------------------------------------------------------------ dựng sân thử cho chế độ --local

   Hai hàm dưới dựng một kho plugin giả (có thẻ, có hoặc không có plugin.json) và một bản sao của
   marketplace này trỏ tới nó, rồi chạy CLI thật trên đó. Không chạm mạng, không chạm kho thật. */

function makeRepo(base, name, { version, tag }) {
  const repo = join(base, name)
  mkdirSync(join(repo, '.claude-plugin'), { recursive: true })
  /* version === null nghĩa là kho KHÔNG có plugin.json - đó là một ca thử, không phải lỗi dựng sân. */
  if (version !== null) {
    writeFileSync(
      join(repo, '.claude-plugin', 'plugin.json'),
      JSON.stringify({ name, version }),
      'utf8'
    )
  } else {
    writeFileSync(join(repo, '.claude-plugin', 'cho-git-thay-thu-muc'), 'x', 'utf8')
  }
  spawnSync('git', ['-C', repo, 'init', '-q'], { encoding: 'utf8' })
  spawnSync('git', ['-C', repo, 'config', 'user.email', 'a@b.c'])
  spawnSync('git', ['-C', repo, 'config', 'user.name', 'a'])
  spawnSync('git', ['-C', repo, 'add', '-A'])
  spawnSync('git', ['-C', repo, 'commit', '-qm', 'x'])
  if (tag) spawnSync('git', ['-C', repo, 'tag', tag])
  return repo
}

function runOnFakeMarketplace(base, plugins) {
  const manifest = { name: 'thu', owner: { name: 'ai đó' }, plugins }
  const mdir = mkdtempSync(join(tmpdir(), 'pins-m-'))
  mkdirSync(join(mdir, '.claude-plugin'), { recursive: true })
  mkdirSync(join(mdir, 'scripts'), { recursive: true })
  writeFileSync(join(mdir, '.claude-plugin', 'marketplace.json'), JSON.stringify(manifest), 'utf8')
  writeFileSync(join(mdir, 'scripts', 'check-pins.mjs'), readFileSync(CLI, 'utf8'), 'utf8')
  const r = spawnSync(process.execPath, [join(mdir, 'scripts', 'check-pins.mjs'), '--local', base], {
    encoding: 'utf8',
  })
  return { code: r.status ?? -1, out: String(r.stdout ?? '') + String(r.stderr ?? '') }
}

/* ------------------------------------------------------------------ ghim cũ hơn thứ đang ship */

test('ghim khớp thẻ mới nhất nhưng plugin.json đã đi xa hơn -> LỖI', () => {
  /* Chỗ hở thật mà bản đầu của script đo nhầm: nó chỉ so ghim với THẺ. Kho đã nâng plugin.json
     lên 0.3.0 mà chưa gắn thẻ thì ghim v0.2.0 vẫn "khớp thẻ mới nhất", và công cụ gọi ĐẠT đúng
     lúc người cài qua marketplace đang nhận bản cũ hơn thứ kho đang ship. */
  const base = mkdtempSync(join(tmpdir(), 'pins-'))
  makeRepo(base, 'mot-plugin', { version: '0.3.0', tag: 'v0.2.0' })
  const r = runOnFakeMarketplace(base, [
    { name: 'mot-plugin', source: { source: 'github', repo: 'ai-do/mot-plugin', ref: 'v0.2.0' } },
  ])
  assert.equal(r.code, 1, 'phải ĐỎ: ghim v0.2.0 trong khi kho ship 0.3.0')
  assert.match(r.out, /plugin\.json của kho ghi 0\.3\.0/)
})

test('ghim khớp cả thẻ lẫn plugin.json -> ĐẠT, và nói ra con số đã so', () => {
  /* Chiều ngược lại của ca trên. Thiếu ca này thì một script in LỖI cho MỌI đầu vào vẫn xanh. */
  const base = mkdtempSync(join(tmpdir(), 'pins-'))
  makeRepo(base, 'mot-plugin', { version: '0.2.0', tag: 'v0.2.0' })
  const r = runOnFakeMarketplace(base, [
    { name: 'mot-plugin', source: { source: 'github', repo: 'ai-do/mot-plugin', ref: 'v0.2.0' } },
  ])
  assert.equal(r.code, 0)
  assert.match(r.out, /ĐẠT.*plugin\.json: 0\.2\.0/)
})

/* ---------------------------------------------- so được một nửa KHÔNG phải là "mọi ghim đều khớp" */

test('thẻ khớp nhưng không đọc được plugin.json -> CHƯA SO ĐƯỢC, thoát khác 0', () => {
  /*
   * Người duyệt vòng 3 chỉ ra: chế độ mạng của script này KHÔNG hề đọc plugin.json, nên đúng nửa
   * phép kiểm làm nên giá trị bản sửa hôm trước lại không chạy ở nơi duy nhất chạy tự động - và
   * không dòng nào nói ra điều đó. Nay nửa không chạy được phải tự khai, theo đúng luật nền của
   * cả bộ: một công cụ không quét được gì mà vẫn báo đạt là một công cụ đã chết mà không ai biết.
   */
  const base = mkdtempSync(join(tmpdir(), 'pins-'))
  makeRepo(base, 'mot-plugin', { version: null, tag: 'v0.2.0' })
  const r = runOnFakeMarketplace(base, [
    { name: 'mot-plugin', source: { source: 'github', repo: 'ai-do/mot-plugin', ref: 'v0.2.0' } },
  ])
  assert.equal(r.code, 2, 'so được một nửa thì không được thoát 0')
  assert.match(r.out, /CHƯA SO ĐƯỢC plugin\.json/)
  assert.doesNotMatch(r.out, /Mọi ghim đều khớp/)
})

test('hai chế độ tự khai mình đang đọc gì', () => {
  /* Hai chế độ đọc hai thứ khác nhau (GitHub nhánh mặc định / cây làm việc tại máy) và có thể trả
     lời ngược nhau mà cả hai đều đúng - đang mở một nhánh chưa đẩy là ra ngay. Log không nói mình
     là chế độ nào thì người đọc sẽ đem hai kết quả không so được với nhau ra so. */
  const base = mkdtempSync(join(tmpdir(), 'pins-'))
  makeRepo(base, 'mot-plugin', { version: '0.2.0', tag: 'v0.2.0' })
  const r = runOnFakeMarketplace(base, [
    { name: 'mot-plugin', source: { source: 'github', repo: 'ai-do/mot-plugin', ref: 'v0.2.0' } },
  ])
  assert.match(r.out, /Chế độ --local/)
  assert.match(run('--help').out, /ngược nhau/)
})

/* ------------------------------------------------------------------ đọc version khỏi plugin.json */

test('versionFromManifestText: JSON hỏng hoặc thiếu version -> null, không ném', () => {
  assert.equal(versionFromManifestText('{"version":"1.2.3"}'), '1.2.3')
  assert.equal(versionFromManifestText('{"name":"x"}'), null)
  assert.equal(versionFromManifestText('{"version":""}'), null)
  assert.equal(versionFromManifestText('không phải JSON'), null)
})
