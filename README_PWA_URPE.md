# URPE PWA 反映手順

## 追加したもの
- `package.json`
  - `vite-plugin-pwa` を devDependencies に追加
- `vite.config.ts`
  - `VitePWA(...)` を追加
- `public/icons/`
  - `icon-192.svg`
  - `icon-512.svg`
  - `icon-maskable.svg`

## 手順
1. この package.json と vite.config.ts をプロジェクトへ上書き
2. `public/icons/` を追加
3. 依存を入れ直す
   - npm install
4. 動作確認
   - npm run dev
   - npm run build
   - npm run preview

## 確認ポイント
- Chrome の Application タブで Manifest が見える
- Service Worker が登録される
- アドレスバーやメニューから「インストール」できる

## メモ
- 今回は最小PWA化なので、App.tsx 側の修正は不要
- アイコンは仮SVG版。あとで正式PNGに差し替え推奨
