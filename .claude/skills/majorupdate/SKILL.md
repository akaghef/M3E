---
name: majorupdate
description: |
  「/majorupdate」「メジャーアップデート」「dev-beta を main に入れてタグを打つ」と言われたときの入口。
  M3E の Final 昇格は launch-final スキルの手順（運用方針 Channel_Release_Policy.md の手順1–5）で行うので、
  このスキルは launch-final を読んでその手順に従うよう案内するだけ。
---

# majorupdate

Final への昇格は [launch-final](../launch-final/SKILL.md) の手順で行う。今すぐ launch-final を読み、その手順1から進める。

dev-beta の先頭をそのまま main に merge してタグを打つ旧手順は使わない。そうすると、検証していない commit が公開され、Version Registry の行も `final/` の作り直しも無いまま残るからである。この状態のタグは更新経路で拒否されるか、古い `final/` を入れてしまう。
