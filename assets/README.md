# 素材目录

把图片按下面的路径和文件名放进来，刷新网页即可替换占位图；缺哪张，哪张就继续用占位图。

```
assets/
├─ plants/
│  ├─ bamboo/     stage-1.png ~ stage-4.png   清心墨竹
│  ├─ wisteria/   stage-1.png ~ stage-4.png   长歌藤萝
│  └─ camellia/   stage-1.png ~ stage-4.png   暮色山茶
│                 stage-1 萌芽期 / 2 生长期 / 3 花苞期 / 4 盛开期
├─ scene/         stump.png                   树桩展台
├─ tree/          level-1.png ~ level-5.png   经验树
├─ cards/         default.png                 名场面卡默认 CG（单张卡可点「配图」另指定路径）
├─ badges/        first-page.png  ten-k.png  collector.png  gardener.png  bloom.png  full.png
└─ avatar/        avatar.png  frame.png       头像与头像框（frame 中间需透明）
```

## 尺寸与构图

| 素材 | 建议尺寸 | 要求 |
|---|---|---|
| 盆栽立绘 | 1000×1200（宽:高 = 5:6） | 透明底；**花盆要画在图里**；盆底贴住画布下边缘、左右居中，这样才能“放”在木架上。四个阶段的花盆大小和位置保持一致 |
| 树桩 | 1000×470 | 透明底；台面大约在上方 1/4 处 |
| 经验树、徽章、头像 | 512×512 | 透明底 |
| 名场面 CG | 约 1024×512 | 横图，会裁切铺满 |

NovelAI 出图若带背景，需要先抠成透明底再放入。

路径定义在 `art.js` 顶部（`imagePath` / `framePath` 字段），想换文件名或格式改那里即可。

## 书斋名片

- `avatar/avatar.png`：默认头像（方图）。页面里上传的头像优先于它。
- `avatar/frame.png`、`avatar/frame-bloom.png`、`avatar/frame-gilt.png`：三款头像框，透明底方图，头像圆居中、直径占画布的 100/136。
- `decor/corner.png`：名片右上角贴纸，透明底方图（路径存于存档 `profile.cornerDecor.imagePath`）。

## 进阶徽章

`badges/three-days.png`、`badges/pearl-string.png`、`badges/finished.png`
