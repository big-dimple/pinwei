<div align="center">

<img src="./docs/images/favicon.svg" width="56" height="56" alt="品味小宇宙" />

# 品味小宇宙 · Pinwei

**本馆展品，请~~勿~~务必触摸。**

一座夜间开放的跨门类数字策展空间：能上手的科学、玩得进去的游戏、值得凝视的视觉艺术与趁手的文档工具。

[进入夜场 · hp666.cc](https://hp666.cc/) · [开源组件 `lab-kit`](./packages/lab-kit/) · [零依赖留言簿 Worker](./workers/guestbook/) · [提建议 / 荐藏](https://github.com/big-dimple/pinwei/issues)

</div>

---

## 为什么做「品味小宇宙」？

WebGL2、Web Audio 与现代浏览器已经强大到可以承载实时黑洞光线追踪、三维心脏血流耦合与整座可漫游的印象派山谷，但大量优秀交互作品散落各处——有的只有晦涩的英文参数面板，有的在手机竖屏根本打不开，有的连声音反馈都没有。

**「品味小宇宙」（`hp666.cc`）是一座 24 小时开放的夜间数字博物馆**：
- 全部展品**免安装、零登录、点开即玩**，严守首屏零第三方追踪脚本与双端（桌面 + 手机竖屏）适配底线；
- 本公开仓库 `big-dimple/pinwei` 开源了支撑这座展馆的**全部自有核心基建**（互动科学闯关课引擎、纯程序化 Web Audio 物理音效库、双端抽屉外壳、夜场视觉令牌与 Cloudflare Worker + D1 审核制留言簿），并如实记录每件馆藏的策展与署名来源。

---

## 今夜主展 · Featured Preview

<table>
  <tr>
    <td width="50%">
      <a href="https://hp666.cc/item/lightwatch/">
        <img src="./docs/images/lightwatch.webp" alt="守灯人" />
      </a>
      <br />
      <strong><a href="https://hp666.cc/item/lightwatch/">守灯人 · The Light's Watch</a></strong>（深度重构 · 网页游戏）<br />
      <sub>一坠便是百年，醒来只剩手里这盏灯。48 室八群落、WebGL2 实时光影、高清柔绘/原味像素双画风。</sub>
    </td>
    <td width="50%">
      <a href="https://hp666.cc/item/kerr-black-hole/">
        <img src="./docs/images/kerr-black-hole.webp" alt="克尔旋转黑洞" />
      </a>
      <br />
      <strong><a href="https://hp666.cc/item/kerr-black-hole/">克尔旋转黑洞</a></strong>（闯关课重制 · 互动科学）<br />
      <sub>黑洞转得越快，影子就越歪。RK4 实时光线追踪 + 六堂互动闯关课 + AgX 色调与 48 kHz 声场。</sub>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <a href="https://hp666.cc/item/painted-valley/">
        <img src="./docs/images/painted-valley.webp" alt="莫奈治愈山谷" />
      </a>
      <br />
      <strong><a href="https://hp666.cc/item/painted-valley/">莫奈治愈山谷</a></strong>（深度重制 · 视觉艺术）<br />
      <sub>回到 1875 年，替莫奈走一遍他的山谷。50 秒七幕时空穿越序章 + 吉维尼睡莲湖与 Rapier3D 漫游。</sub>
    </td>
    <td width="50%">
      <a href="https://hp666.cc/item/beating-heart/">
        <img src="./docs/images/beating-heart.webp" alt="跳动的心脏" />
      </a>
      <br />
      <strong><a href="https://hp666.cc/item/beating-heart/">跳动的心脏</a></strong>（闯关课重制 · 生命科学）<br />
      <sub>心脏乱跳时，电击为什么能让它重启？电机械耦合血流仿真 + 六堂起搏器闯关课。</sub>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <a href="https://hp666.cc/item/tangsong-glory/">
        <img src="./docs/images/tangsong-glory.webp" alt="唐宋荣耀" />
      </a>
      <br />
      <strong><a href="https://hp666.cc/item/tangsong-glory/">唐宋荣耀</a></strong>（原创开源 · 5v5 网页 MOBA）<br />
      <sub>苏轼、辛弃疾下场打 5v5，谁能赢？Three.js WebGL2 + 程序化五声古琴音效 · <a href="https://github.com/big-dimple/tangsong-glory">独立源码 ↗</a></sub>
    </td>
    <td width="50%">
      <a href="https://hp666.cc/item/tangsongpai/">
        <img src="./docs/images/tangsongpai.webp" alt="唐宋牌" />
      </a>
      <br />
      <strong><a href="https://hp666.cc/item/tangsongpai/">唐宋牌</a></strong>（原创开源 · 扑克构筑游戏）<br />
      <sub>用一手扑克，打出唐诗宋词的风雅。TypeScript + Phaser + Vite · <a href="https://github.com/big-dimple/tangsongpai">独立源码 ↗</a></sub>
    </td>
  </tr>
</table>

---

## 本仓库开源了什么？（100% 自有可复用基建）

本仓库**不包含**任何第三方受限源码或生产服务器部署脚本，仅沉淀 100% 自研、可直接复用的三大核心套件：

```text
pinwei/
├── packages/
│   ├── lab-kit/              # 互动科学教学与双端适配组件库（零依赖原生 JS/CSS）
│   │   ├── lab-quest.*       # 「一课一问一手势」六堂闯关课框架（教练卡/知识卡/小测/星级存档）
│   │   ├── lab-audio.js      # 纯程序化 Web Audio 物理音效合成器（心音/碰撞/光学/引力嗡鸣）
│   │   ├── lab-shell.*       # 双端自适应外壳（手机竖屏自动折叠为底部半屏抽屉 + 采图模式）
│   │   └── lab-fun.*         # 青少年向趣味探索任务卡
│   └── night-gallery/        # 「夜场 Night Gallery」暗色博物馆设计令牌与留言簿前端弹层
│       ├── base.css          # 墨色展墙、宣纸展签、黄铜与朱砂印章色板体系
│       └── guestbook.*       # 按需懒加载、首屏零请求的观展留言簿弹窗组件
└── workers/
    └── guestbook/            # 零依赖 Cloudflare Worker + D1 审核制留言簿后端与暗金审核台
        ├── schema.sql        # D1 (SQLite) 表结构与索引
        ├── src/index.js      # 公开留言 / 私密荐藏分流、Origin 白名单、蜜罐、IP 哈希限流、飞书提醒
        ├── src/admin_html.js # 单文件馆长审核台（一键通过、馆长回复、归档、删除）
        └── test.mjs          # 零依赖全链路单元测试（node test.mjs）
```

---

## 馆藏透明署名原则（Provenance & Credits）

作为数字策展空间，我们严格区分每件馆藏的创作属性，并在每个在线展签页（`/item/<id>/`）如实致谢：

| 馆藏属性 | 说明 | 代表馆藏 |
|---|---|---|
| **原创自研开源** | 从零独立设计开发的完整游戏与策展基建，源码公开在对应仓库 | [`tangsong-glory`（唐宋荣耀）](https://github.com/big-dimple/tangsong-glory)、[`tangsongpai`（唐宋牌）](https://github.com/big-dimple/tangsongpai)、[`board-race`（是男人就飞三次）](https://github.com/big-dimple/board-race)、本仓库 `lab-kit` / `night-gallery` / `guestbook` |
| **深度重制 · 闯关化** | 在经典物理/图形算法或原始原型基础上，由本馆原创编写互动闯关课、程序化 WebAudio 声景、中文化科普体系与手机竖屏交互 | [克尔旋转黑洞](https://hp666.cc/item/kerr-black-hole/)、[跳动的心脏](https://hp666.cc/item/beating-heart/)、[光学实验台](https://hp666.cc/item/spectra/)、[守灯人](https://hp666.cc/item/lightwatch/)、[莫奈治愈山谷](https://hp666.cc/item/painted-valley/) 等 |
| **精选馆藏展陈** | 收藏自海内外开发者的优秀公开网页作品，保留原名与致谢，**源码不纳入本仓库开源范围** | [saltline · 雨港突袭](https://hp666.cc/item/cs-saltline/)、[夜路狂飙](https://hp666.cc/item/car-night-rush/) |

> 如您是任何展品涉及的原始权利人并对展陈或致谢文案有任何建议，欢迎通过 [GitHub Issues](https://github.com/big-dimple/pinwei/issues) 或站内「夜场留言簿 → 荐藏 · 捉虫」联系，我们将在第一时间响应处理。

---

## 许可协议

本仓库内全部自研代码（`packages/` 与 `workers/`）基于 [MIT License](./LICENSE) 开源。
如果「品味小宇宙」带给你片刻惊喜，欢迎点亮右上角 **★ Star**，也欢迎在 [hp666.cc](https://hp666.cc/) 的「夜场留言簿」留下足迹或推荐你私藏的惊艳网页作品！
