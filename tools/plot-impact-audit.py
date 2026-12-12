"""Plot matching before/after samples produced by impact-audit.mjs."""
import json
import sys
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib import font_manager

before_path, after_path, output_path = map(Path, sys.argv[1:])
before = json.loads(before_path.read_text(encoding="utf-8"))["records"]
after = json.loads(after_path.read_text(encoding="utf-8"))["records"]

font = Path("C:/Windows/Fonts/malgun.ttf")
if font.exists():
    font_manager.fontManager.addfont(font)
    plt.rcParams["font.family"] = font_manager.FontProperties(fname=font).get_name()
    plt.rcParams["axes.unicode_minus"] = False


def select(records, elevation, x, y=0, power=1.6, follow=True):
    return next(r for r in records if
                (r["elevation"], r["tipX"], r["tipY"], r["power"], r["follow"])
                == (elevation, x, y, power, follow))


def path(ax, row, color, label, limit, style="-"):
    track = [p for p in row["track"] if 0 <= p[1] <= limit]
    ax.plot([p[1] for p in track], [100 * p[2] for p in track],
            style, lw=2.25, color=color, label=label)


old, new, first = "#B84937", "#096C79", "#3B4552"
fig, axs = plt.subplots(2, 2, figsize=(12.2, 7.9), layout="constrained")
fig.patch.set_facecolor("#F7F8F8")
fig.suptitle("수구의 초기 방향과 이동 궤적", fontsize=23, fontweight="bold")
for ax in axs.flat:
    ax.set_facecolor("#FFFFFF")
    ax.grid(alpha=.24)
    for side in ("top", "right"):
        ax.spines[side].set_visible(False)
    ax.tick_params(labelsize=10)
    ax.axhline(0, color="#74818A", lw=.85, zorder=1)

a = axs[0, 0]
offsets = [0,.1,.2,.3,.4,.5]
a.plot([100*x for x in offsets], [select(before,3,x)["tenMsDeg"] for x in offsets],
       "o-", color=old, lw=2, label="수정 전 · 10 ms")
a.plot([100*x for x in offsets], [select(after,3,x)["tenMsDeg"] for x in offsets],
       "o-", color=new, lw=2, label="수정 후 · 10 ms")
a.plot([100*x for x in offsets], [select(after,3,x)["launchDeg"] for x in offsets],
       "--", color=first, lw=1.5, label="최초 충격 직후 · 전후 동일")
a.set(title="큐 3° · 타격 1.6 m/s", xlabel="오른쪽 당점 (공 반지름의 %)", ylabel="조준선 대비 진행 각도 (°)")
a.legend(loc="lower left", frameon=False, fontsize=9)

a = axs[0, 1]
for x, style in [(.2, "-"), (.4, "--")]:
    p = round(x * 100)
    path(a, select(before,3,x), old, f"수정 전 · {p}%", 1.5, style)
    path(a, select(after,3,x), new, f"수정 후 · {p}%", 1.5, style)
a.set(title="수구 궤적 · 같은 조준선과 팔로우스루 입력",
      xlabel="앞으로 이동한 거리 (m)", ylabel="조준선 대비 오른쪽 위치 (cm)")
a.legend(frameon=False, fontsize=9)

a = axs[1, 0]
points = [-.5,-.4,-.3,-.2,-.1,0,.1,.2,.3,.4,.5]
side_spin = [select(after,3,x)["spin"][1] for x in points]
draw_follow = [select(after,3,0,x)["spin"][2] for x in points]
a.plot([100*x for x in points], side_spin, "o-", color=new, lw=2, label="좌우 당점 · 수직축 회전")
a.plot([100*x for x in points], draw_follow, "s--", color=first, lw=1.8, label="상하 당점 · 가로축 회전")
a.set(title="최초 각속도 · 수정 전후 동일", xlabel="당점 오프셋 (공 반지름의 %)", ylabel="부호 있는 각속도 (rad/s)")
a.legend(frameon=False, fontsize=9)

a = axs[1, 1]
for e, c in zip([3,10,20,45,65], ["#69858C","#0E7480","#0B4A63","#805193","#B84937"]):
    path(a, select(after,e,.4), c, f"{e}°", 1.25)
a.set(title="수정 후 · 큐 기울기에 따른 스워브와 맛세이",
      xlabel="앞으로 이동한 거리 (m)", ylabel="조준선 대비 오른쪽 위치 (cm)")
a.legend(frameon=False, fontsize=9, ncols=2)

fig.savefig(output_path, dpi=160)
