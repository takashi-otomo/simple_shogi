// SSR（Node.js）で msw/browser の setupWorker をトップレベル実行した場合の挙動を確認する
const pkg = process.argv[2];
try {
  const { setupWorker } = await import(`${pkg}/browser`);
  const w = setupWorker();
  console.log(`${pkg}: setupWorker() は Node で例外なし`, typeof w.start);
} catch (e) {
  console.log(`${pkg}: 例外 ->`, String(e.message).split('\n')[0]);
}
