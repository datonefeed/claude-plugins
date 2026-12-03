#!/usr/bin/env node
/**
 * So `ref` đã ghim trong marketplace.json với thứ từng kho plugin ĐANG PHÁT HÀNH.
 *
 * VÌ SAO TỒN TẠI: README của chính kho này viết *"nothing checks this automatically, and a stale
 * pin means users silently keep getting the old one"*. Một người duyệt độc lập đọc câu đó, rồi
 * tìm thấy đúng chuyện nó cảnh báo đang xảy ra. Một lời cảnh báo không có gì canh thì sớm muộn
 * thành một lời khai sai.
 *
 * SO HAI THỨ, KHÔNG MỘT:
 *   1. ghim  ==  thẻ phát hành mới nhất
 *   2. ghim  ==  `version` trong plugin.json của kho
 * Thiếu phép 2 thì một kho đã nâng plugin.json lên 0.3.0 mà chưa gắn thẻ vẫn được gọi là ĐẠT,
 * đúng lúc người cài qua marketplace đang nhận bản cũ hơn thứ kho đang ship.
 *
 * HAI CHẾ ĐỘ ĐỌC HAI THỨ KHÁC NHAU - đọc kỹ, vì chúng có thể trả lời ngược nhau mà cả hai đều đúng:
 *   (mặc định)  hỏi GitHub: thẻ của kho công khai + plugin.json trên NHÁNH MẶC ĐỊNH
 *               -> trả lời "người lạ cài từ marketplace hôm nay nhận đúng thứ kho đang ship chưa"
 *   --local     đọc kho đã clone tại máy: `git tag -l` + plugin.json trong CÂY LÀM VIỆC
 *               -> trả lời "nhánh tôi đang mở đã được gắn thẻ và ghim chưa"
 * Đang mở một nhánh chưa đẩy thì `--local` báo LỖI còn chế độ mạng báo ĐẠT. Không cái nào sai.
 *
 * Script chỉ ĐỌC. Nó không sửa file khai, không gọi `git tag`, không đẩy gì.
 *
 *   node scripts/check-pins.mjs                 # so với GitHub (cần `gh`)
 *   node scripts/check-pins.mjs --local <đường-dẫn-thư-mục-cha>
 *   node scripts/check-pins.mjs --exit-zero     # luôn thoát 0 (dùng khi chèn vào một skill)
 */
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { spawnSync } from 'node:child_process'

const HERE = dirname(fileURLToPath(import.meta.url))
const MANIFEST = join(HERE, '..', '.claude-plugin', 'marketplace.json')

export function parse(argv) {
  const args = { local: null, exitZero: false, unknown: [] }
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--local') {
      /* Thiếu giá trị thì `argv[++i]` là undefined, và `args.local ? ... : ...` rơi im lặng sang
         nhánh hỏi mạng - người dùng tưởng vừa so với kho tại máy. Đây đúng là lỗi `--trace` của
         gói anh em, lặp lại trong một script viết sau nó vài giờ. */
      args.local = argv[++i]
      if (args.local === undefined || args.local.startsWith('--')) {
        console.log('--local cần một thư mục đi kèm, ví dụ: --local ..')
        process.exit(2)
      }
    }
    else if (argv[i] === '--exit-zero') args.exitZero = true
    else if (argv[i] === '--help' || argv[i] === '-h') args.help = true
    else args.unknown.push(argv[i])
  }
  return args
}

/** Thẻ mới nhất theo SemVer, không theo thứ tự chữ cái - `v0.10.0` lớn hơn `v0.9.0`. */
export function newest(tags) {
  const parsed = tags
    .map((t) => ({ tag: t, m: t.match(/^v(\d+)\.(\d+)\.(\d+)$/) }))
    .filter((x) => x.m)
    .map((x) => ({ tag: x.tag, n: [+x.m[1], +x.m[2], +x.m[3]] }))
  if (parsed.length === 0) return null
  parsed.sort((a, b) => b.n[0] - a.n[0] || b.n[1] - a.n[1] || b.n[2] - a.n[2])
  return parsed[0].tag
}

/** `version` trong một chuỗi JSON plugin.json, hoặc null nếu không đọc được. */
export function versionFromManifestText(text) {
  try {
    const v = JSON.parse(text).version
    return typeof v === 'string' && v.length > 0 ? v : null
  } catch {
    return null
  }
}

function tagsFromLocal(dir) {
  const r = spawnSync('git', ['-C', dir, 'tag', '-l'], { encoding: 'utf8' })
  if (r.status !== 0) return null
  return r.stdout.split('\n').map((s) => s.trim()).filter(Boolean)
}

function tagsFromGitHub(repo) {
  const r = spawnSync('gh', ['api', `repos/${repo}/tags`, '--jq', '.[].name'], { encoding: 'utf8' })
  if (r.status !== 0) return null
  return r.stdout.split('\n').map((s) => s.trim()).filter(Boolean)
}

function shippedFromLocal(dir) {
  try {
    return versionFromManifestText(readFileSync(join(dir, '.claude-plugin', 'plugin.json'), 'utf8'))
  } catch {
    return null
  }
}

function shippedFromGitHub(repo) {
  /* Nhánh mặc định, không phải thẻ đã ghim: ta đang hỏi "kho ĐANG ship gì", và câu trả lời đó
     nằm ở nhánh mặc định. Hỏi ở thẻ đã ghim thì phép so luôn luôn đúng một cách vô nghĩa. */
  const r = spawnSync(
    'gh',
    [
      'api',
      `repos/${repo}/contents/.claude-plugin/plugin.json`,
      '-H',
      'Accept: application/vnd.github.raw',
    ],
    { encoding: 'utf8' }
  )
  if (r.status !== 0) return null
  return versionFromManifestText(r.stdout)
}

const HELP = `check-pins.mjs - so ref đã ghim với thứ từng kho plugin đang phát hành

  node scripts/check-pins.mjs [--local <thư-mục-cha-của-các-kho>] [--exit-zero]

  So HAI thứ với ghim: thẻ mới nhất, và \`version\` trong plugin.json của kho.

  Mặc định hỏi GitHub qua \`gh\` (thẻ + plugin.json trên nhánh mặc định) - trả lời
  "người cài từ marketplace hôm nay nhận đúng thứ kho đang ship chưa".
  --local đọc kho đã clone tại máy (\`git tag -l\` + plugin.json trong cây làm việc) -
  trả lời "nhánh tôi đang mở đã được gắn thẻ và ghim chưa". Đang mở một nhánh chưa đẩy
  thì hai chế độ trả lời ngược nhau, và không cái nào sai.

  Không đọc được thì script NÓI RÕ là chưa kiểm được gì và thoát 2 - nó không im lặng
  báo đạt.`

function main() {
  const args = parse(process.argv.slice(2))
  const bye = (code) => process.exit(args.exitZero ? 0 : code)
  if (args.help) {
    console.log(HELP)
    return process.exit(0)
  }
  if (args.unknown.length > 0) {
    console.log(`Không biết đối số: ${args.unknown.join(' ')}. Xem --help`)
    return bye(2)
  }

  console.log(
    args.local
      ? `Chế độ --local: thẻ + plugin.json của các kho đã clone trong ${args.local}`
      : 'Chế độ mạng: thẻ + plugin.json trên nhánh mặc định của kho công khai'
  )

  const m = JSON.parse(readFileSync(MANIFEST, 'utf8'))
  let bad = 0
  let unchecked = 0
  let halfChecked = 0

  for (const p of m.plugins) {
    const repo = p.source?.repo
    const pinned = p.source?.ref
    if (!repo) {
      console.log(`  BỎ QUA ${p.name}: nguồn không phải github`)
      continue
    }
    if (!pinned) {
      console.log(`  NHẮC  ${p.name}: không ghim ref - người cài sẽ nhận nhánh mặc định, đổi lúc nào không biết`)
      continue
    }

    const where = args.local ? join(args.local, repo.split('/')[1]) : repo
    const tags = args.local ? tagsFromLocal(where) : tagsFromGitHub(repo)

    if (tags === null) {
      console.log(`  CHƯA KIỂM ${p.name}: không đọc được danh sách thẻ của ${repo}`)
      unchecked += 1
      continue
    }
    const latest = newest(tags)
    if (latest === null) {
      console.log(`  NHẮC  ${p.name}: kho chưa có thẻ nào dạng vX.Y.Z`)
      continue
    }

    const shipped = args.local ? shippedFromLocal(where) : shippedFromGitHub(repo)

    if (latest !== pinned) {
      console.log(`  LỖI   ${p.name}: ghim ${pinned}, thẻ mới nhất là ${latest} - người cài vẫn nhận bản cũ`)
      bad += 1
    } else if (shipped !== null && `v${shipped}` !== pinned) {
      console.log(
        `  LỖI   ${p.name}: ghim ${pinned} (= thẻ mới nhất), nhưng plugin.json của kho ghi ${shipped}.` +
          ` Người cài qua marketplace nhận ${pinned}, trong khi kho đang ship ${shipped}.` +
          ` Gắn thẻ v${shipped} rồi nâng ghim.`
      )
      bad += 1
    } else if (shipped === null) {
      /*
       * Một nửa phép kiểm đã chạy, một nửa thì không - và đây đúng là nửa mà cả bản sửa này
       * sinh ra để làm. In "ĐẠT" ở đây là khai rằng đã so plugin.json trong khi chưa hề so.
       */
      console.log(
        `  CHƯA SO ĐƯỢC plugin.json ${p.name}: ghim ${pinned} khớp thẻ mới nhất, nhưng KHÔNG đọc được` +
          ` .claude-plugin/plugin.json của ${repo}. Đây mới là nửa phép kiểm bắt được "kho đã nâng` +
          ` version mà chưa gắn thẻ". Kiểm lại tên kho / đường dẫn file, hoặc quyền đọc.`
      )
      halfChecked += 1
    } else {
      console.log(`  ĐẠT   ${p.name}: ${pinned} (plugin.json: ${shipped})`)
    }
  }

  if (unchecked > 0) {
    console.log(
      `\nKHÔNG kiểm được ${unchecked} plugin. Đây KHÔNG phải là "đạt" - cài \`gh\` rồi chạy lại,` +
        ' hoặc dùng --local trỏ vào thư mục chứa các kho đã clone.'
    )
    return bye(2)
  }
  if (halfChecked > 0) {
    console.log(
      `\nChỉ kiểm được MỘT NỬA cho ${halfChecked} plugin (thẻ khớp, plugin.json không đọc được).` +
        ' Đây KHÔNG phải là "mọi ghim đều khớp".'
    )
    return bye(2)
  }
  console.log(
    bad === 0
      ? '\nMọi ghim đều khớp cả thẻ mới nhất lẫn plugin.json.'
      : `\n${bad} ghim đã cũ.`
  )
  return bye(bad === 0 ? 0 : 1)
}

/* Chỉ chạy khi được gọi thẳng, không chạy khi bài kiểm import. */
if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main()
}
