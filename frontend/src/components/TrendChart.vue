<template>
  <div v-if="store.isReplayMode">
    <v-chart v-if="replayChartOption" :option="replayChartOption" class="h-56" autoresize />
    <div v-else class="h-56 flex items-center justify-center text-gray-600 text-sm">选择时间段并加载后显示回放趋势</div>
  </div>
  <div v-else>
    <v-chart v-if="chartOption" :option="chartOption" class="h-56" autoresize />
    <div v-else class="h-56 flex items-center justify-center text-gray-600 text-sm">开始采集后显示趋势</div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { use } from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { LineChart, ScatterChart } from 'echarts/charts'
import { GridComponent, TooltipComponent, LegendComponent, MarkLineComponent } from 'echarts/components'
import VChart from 'vue-echarts'
import { useModbusStore } from '../store/modbus'
import type { EChartsOption } from 'echarts'

use([CanvasRenderer, LineChart, ScatterChart, GridComponent, TooltipComponent, LegendComponent, MarkLineComponent])

const store = useModbusStore()
const colors = ['#f97316', '#22d3ee', '#a78bfa', '#34d399']

const chartOption = computed<EChartsOption | null>(() => {
  const dev = store.selectedDevice
  if (!dev) return null
  const series: any[] = []
  dev.registers.forEach((reg, i) => {
    const key = `${dev.id}_${reg.address}`
    const hd = store.historyData[key]
    if (!hd || !hd.values.length) return
    series.push({
      name: reg.name,
      type: 'line',
      showSymbol: false,
      smooth: true,
      lineStyle: { color: colors[i % colors.length], width: 2 },
      data: hd.time.map((t, j) => [t, hd.values[j]])
    })
  })
  if (!series.length) return null
  return {
    tooltip: { trigger: 'axis' },
    legend: { textStyle: { color: '#999' }, top: 0 },
    grid: { left: 50, right: 20, top: 30, bottom: 25 },
    xAxis: { type: 'value', axisLabel: { color: '#666', formatter: (v: number) => new Date(v).toLocaleTimeString() }, splitLine: { lineStyle: { color: '#1f2937' } } },
    yAxis: { type: 'value', axisLabel: { color: '#666' }, splitLine: { lineStyle: { color: '#1f2937' } } },
    series
  }
})

const replayChartOption = computed<EChartsOption | null>(() => {
  if (!store.replaySnapshots.length) return null
  const series: any[] = []
  const deviceIds = new Set(store.selectedDevice ? [store.selectedDevice.id] : store.devices.map(d => d.id))
  const seriesMap: Record<string, { name: string; data: [number, number][]; colorIdx: number }> = {}
  let colorIdx = 0

  for (const snap of store.replaySnapshots) {
    for (const dev of snap.devices) {
      if (!deviceIds.has(dev.device_id)) continue
      for (const reg of dev.registers) {
        const key = `${dev.device_id}_${reg.address}_${reg.name}`
        if (!seriesMap[key]) {
          seriesMap[key] = { name: `${dev.device_name} ${reg.name}`, data: [], colorIdx: colorIdx++ }
        }
        if (typeof reg.value === 'number') {
          seriesMap[key].data.push([snap.timestamp, reg.value])
        }
      }
    }
  }

  for (const key of Object.keys(seriesMap)) {
    const s = seriesMap[key]
    series.push({
      name: s.name,
      type: 'line',
      showSymbol: false,
      smooth: true,
      lineStyle: { color: colors[s.colorIdx % colors.length], width: 2 },
      data: s.data
    })
  }

  const markLineData: any[] = []
  for (const alarm of store.currentReplayAlarms) {
    markLineData.push({
      xAxis: alarm.timestamp,
      label: {
        formatter: alarm.message.length > 20 ? alarm.message.substring(0, 20) + '...' : alarm.message,
        fontSize: 10,
        color: alarm.level === 'critical' ? '#ef4444' : '#eab308'
      },
      lineStyle: {
        color: alarm.level === 'critical' ? '#ef4444' : '#eab308',
        width: 1,
        type: 'dashed' as const
      }
    })
  }

  if (markLineData.length && series.length) {
    series[0].markLine = {
      silent: true,
      symbol: 'none',
      data: markLineData
    }
  }

  const cursorMarkLine = store.replayCurrentTime ? [{
    xAxis: store.replayCurrentTime,
    label: { formatter: '当前位置', fontSize: 10, color: '#06b6d4' },
    lineStyle: { color: '#06b6d4', width: 2, type: 'solid' as const }
  }] : []

  if (cursorMarkLine.length && series.length) {
    if (!series[0].markLine) {
      series[0].markLine = { silent: true, symbol: 'none', data: cursorMarkLine }
    } else {
      series[0].markLine.data = [...(series[0].markLine.data as any[]), ...cursorMarkLine]
    }
  }

  if (!series.length) return null
  return {
    tooltip: { trigger: 'axis' },
    legend: { textStyle: { color: '#999' }, top: 0 },
    grid: { left: 50, right: 20, top: 30, bottom: 25 },
    xAxis: {
      type: 'value',
      min: store.replayStartTime,
      max: store.replayEndTime,
      axisLabel: { color: '#666', formatter: (v: number) => new Date(v).toLocaleTimeString() },
      splitLine: { lineStyle: { color: '#1f2937' } }
    },
    yAxis: { type: 'value', axisLabel: { color: '#666' }, splitLine: { lineStyle: { color: '#1f2937' } } },
    series
  }
})
</script>
