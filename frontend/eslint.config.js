import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import prettier from 'eslint-config-prettier'

/** 層ごとに、import してはいけない置き場所（docs/architecture.md の表） */
const forbidLayers = (layer, folders, packages = []) => [
  'error',
  {
    paths: packages.map((name) => ({ name, message: `${layer}は ${name} に依存しない` })),
    patterns: [
      {
        // 相対パスの import だけを見る（例: ../components/Board、./App）
        regex: `^\\.{1,2}/(.*/)?(${folders.join('|')})(/|$)`,
        message: `${layer}から import してよい層は docs/architecture.md の表を参照`
      }
    ]
  }
]
const REACT = ['react', 'react-dom', 'react-dom/client']
const TESTS = ['src/**/*.test.{ts,tsx}', 'src/test/**']
/** ドメインより上の層 */
const OUTSIDE_DOMAIN = [
  'application',
  'infrastructure',
  'components',
  'hooks',
  'presentation',
  'guide',
  'composition',
  'App',
  'main'
]
/** ドメインの区分ごとに、import してはいけない区分（docs/architecture.md の「ドメインの区分」） */
const DOMAIN_SECTIONS = {
  shogi: ['game', 'clock', 'record', 'settings', 'tsume', 'cpu'],
  game: ['clock', 'record', 'settings', 'tsume', 'cpu'],
  clock: ['record', 'settings', 'tsume', 'cpu'],
  settings: ['game', 'record', 'tsume', 'cpu'],
  record: ['tsume', 'cpu'],
  tsume: ['clock', 'record', 'settings', 'cpu'],
  cpu: ['game', 'clock', 'record', 'settings', 'tsume']
}

export default tseslint.config(
  { ignores: ['dist', 'coverage', 'node_modules', 'frontend'] },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    languageOptions: {
      ecmaVersion: 2023,
      globals: { ...globals.browser }
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }]
    }
  },
  {
    files: ['src/**/*.test.{ts,tsx}', 'src/test/**'],
    rules: { 'react-refresh/only-export-components': 'off' }
  },
  // 依存の向きの検査。同じファイルに当たる設定では、後ろの no-restricted-imports が前を上書きするので、
  // 1 つのファイルに当たる設定は 1 つだけにする
  ...Object.entries(DOMAIN_SECTIONS).map(([section, forbidden]) => ({
    files: [`src/domain/${section}/**/*.ts`],
    ignores: TESTS,
    rules: {
      'no-restricted-imports': forbidLayers(
        `ドメインの ${section} `,
        [...forbidden, ...OUTSIDE_DOMAIN],
        REACT
      )
    }
  })),
  {
    files: ['src/domain/**/*.ts'],
    ignores: TESTS,
    rules: {
      'no-restricted-properties': [
        'error',
        { object: 'Date', property: 'now', message: '現在時刻は引数で受け取る' },
        { object: 'Math', property: 'random', message: '乱数は引数で受け取る' }
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: 'NewExpression[callee.name="Date"][arguments.length=0]',
          message: '現在時刻は引数で受け取る'
        }
      ]
    }
  },
  {
    files: ['src/application/**/*.ts'],
    ignores: TESTS,
    rules: {
      'no-restricted-imports': forbidLayers(
        'アプリケーション',
        [
          'infrastructure',
          'components',
          'hooks',
          'presentation',
          'guide',
          'composition',
          'App',
          'main'
        ],
        REACT
      )
    }
  },
  {
    files: ['src/infrastructure/**/*.ts'],
    ignores: TESTS,
    rules: {
      'no-restricted-imports': forbidLayers(
        'インフラ',
        ['components', 'hooks', 'presentation', 'guide', 'composition', 'App', 'main'],
        REACT
      )
    }
  },
  {
    files: ['src/{components,hooks,presentation}/**/*.{ts,tsx}'],
    ignores: TESTS,
    rules: {
      'no-restricted-imports': forbidLayers('表示', ['infrastructure', 'composition', 'guide'])
    }
  },
  {
    // App はガイドのダイアログも描画するので、ガイドだけは import してよい
    files: ['src/App.tsx'],
    rules: {
      'no-restricted-imports': forbidLayers('App', ['infrastructure', 'composition'])
    }
  },
  {
    // 画面に Markdown の生成の処理を入れない
    files: ['src/guide/GuideDialog.tsx'],
    rules: {
      'no-restricted-imports': forbidLayers('ガイドの画面', [
        'infrastructure',
        'composition',
        'markdown'
      ])
    }
  },
  {
    files: ['src/guide/**/*.{ts,tsx}'],
    ignores: [...TESTS, 'src/guide/GuideDialog.tsx'],
    rules: {
      'no-restricted-imports': forbidLayers('ガイド', ['infrastructure', 'composition'])
    }
  },
  prettier
)
