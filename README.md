# 날씨돌 월드컵 미니게임

정적 HTML5 Canvas 미니게임입니다. 화면을 꾹 눌러 게이지를 채우고, 성공 구간에서 손을 떼면 골이 들어갑니다. 점수가 오를수록 게이지가 빨라지고 성공 범위가 좁아집니다.

## 실행

```powershell
python -m http.server 4173
```

브라우저에서 `http://localhost:4173`을 엽니다.

## 배포

정적 사이트라서 `index.html`, `style.css`, `game.js`, `assets/football.svg`, `assets/grass-optimized.jpg`, `assets/goalkeeper.png`를 그대로 GitHub Pages, Netlify, Vercel, Cloudflare Pages 등에 올리면 됩니다.

## 에셋 라이선스

- Soccer ball: Wikimedia Commons `Football (soccer ball).svg`, CC0.
- Grass texture: OpenGameArt `Grass Texture,seamless 2d`, CC0. 게임에서는 로딩 최적화를 위해 JPG로 재인코딩한 `grass-optimized.jpg`를 사용합니다.
