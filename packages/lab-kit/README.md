# `lab-kit` — 互动科学实验教学与双端适配组件库

零外部构建依赖的原生浏览器组件集，服务于 [品味小宇宙 (hp666.cc)](https://hp666.cc/) 旗下 14 座互动科学实验室与生成艺术展品：

| 模块 | 文件 | 职责 |
|---|---|---|
| **闯关课教学引擎** | `lab-quest.js` / `lab-quest.css` | 「一课一问一手势」交互外壳：顶部关卡条、底部实时教练卡、幽灵手指引导、结算知识卡 + 小测、星级 `localStorage` 存档与自由探索模式切换 |
| **程序化物理声景库** | `lab-audio.js` | 零音频文件依赖的 Web Audio 物理合成器（手势解锁、光学吸附、心音双音与除颤、碰撞冲击、黑洞嗡鸣、分子音阶与全局静音胶囊同步） |
| **双端自适应外壳** | `lab-shell.js` / `lab-shell.css` | 桌面端返回展签胶囊、移动端（≤768px）自动将参数面板收纳至底部半屏抽屉（`max-height: 50dvh`）与 `?shot=1` 纯净采图模式 |
| **趣味探究挑战卡** | `lab-fun.js` / `lab-fun.css` | 面向青少年的任务挑战浮窗与原理解析气泡 |

## 最小接入示例（`lab-quest`）

```html
<link rel="stylesheet" href="./lab-quest.css" />
<script src="./lab-quest.js" defer></script>
<script>
  window.addEventListener('DOMContentLoaded', () => {
    const quest = window.PW_QUEST.create({
      slug: 'my-lab',
      courseTitle: '六堂互动物理课',
      accent: '#d8ba8c',
      accentInk: '#141311',
      levels: [{ id: 'l1', icon: '✦', name: '第一课 · 初识', card: '核心原理一句话总结' }],
      onEnter: (index) => { /* 重置场景到指定关卡 */ },
      onFree: () => { /* 切换到自由探索模式 */ },
    });
    quest.go(quest.firstOpen());
  });
</script>
```
