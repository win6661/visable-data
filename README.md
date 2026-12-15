# visable-data

St. Himark 震后供电受损分析（VAST Challenge 2019 MC1）。时间轴可选取区间并联动街区地图、排行和流图。区块对比支持任选两个街区，也可交换比较顺序。

## 本地运行

本仓库仅提供源码，不分发数据。请从 VAST Challenge 2019 MC1 官方材料取得 `mc1-reports-data.csv`，并准备包含街区边界的 `StHimark.json`（TopoJSON，对象名为 `StHimark`，街区 `properties.id` 为 1 至 19）。将两个文件放入根目录的 `data/`：

```text
data/
  mc1-reports-data.csv
  StHimark.json
```

在仓库根目录用 Python 3.7 或更新版本生成浏览器数据：

```bash
python scripts/build_data.py
```

然后用浏览器打开 `index.html`，无需启动后端。原始和生成的数据均不应提交到 Git。

## 操作

- 总览：时间轴始终展示完整历史记录。拖动「起 / 止」手柄或使用「精确选取」改变分析区间；点击时间轴标记只看详情。点击地图或排行选择街区，点击空白取消。
- 区块对比：清单支持添加多个街区、拖动排序和移除。B 图和 C 表比较清单前两项；B 图可切换时间粒度，C 表的共同观测口径随之更新。
- 方法与说明：查看缺失值、异常断报、疑似补报及数据可靠性的定义。报告中断不等于已确认断电。
