<template>
  <div class="bg-gray-900 rounded-xl p-3 border border-gray-700">
    <div class="flex items-center justify-between mb-3">
      <h3 class="text-sm text-cyan-400 font-bold">⏪ 历史回放模式</h3>
      <button @click="store.exitReplayMode()" class="text-xs bg-gray-700 px-3 py-1 rounded hover:bg-gray-600">
        返回实时
      </button>
    </div>

    <div v-if="!store.replaySnapshots.length && !store.replayDataLoading" class="space-y-3">
      <div class="grid grid-cols-2 gap-2">
        <div>
          <label class="text-gray-400 text-xs block mb-1">开始时间</label>
          <input type="datetime-local" v-model="startTimeStr" class="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1 text-xs text-white" />
        </div>
        <div>
          <label class="text-gray-400 text-xs block mb-1">结束时间</label>
          <input type="datetime-local" v-model="endTimeStr" class="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1 text-xs text-white" />
        </div>
      </div>

      <div v-if="quickRanges.length" class="flex flex-wrap gap-1">
        <button v-for="qr in quickRanges" :key="qr.label" @click="applyQuickRange(qr)"
          class="text-xs bg-gray-800 px-2 py-0.5 rounded hover:bg-gray-700 text-gray-300">
          {{ qr.label }}
        </button>
      </div>

      <div v-if="store.replayHistoryRange?.has_data" class="text-xs text-gray-500">
        可用数据: {{ formatTime(store.replayHistoryRange.earliest!) }} — {{ formatTime(store.replayHistoryRange.latest!) }}
        ({{ store.replayHistoryRange.snapshot_count }} 条快照, {{ store.replayHistoryRange.alarm_count }} 条告警)
      </div>

      <button @click="loadReplayData" :disabled="!startTimeStr || !endTimeStr"
        class="w-full bg-cyan-700 py-1.5 rounded text-xs hover:bg-cyan-600 disabled:opacity-50 disabled:cursor-not-allowed">
        加载历史数据
      </button>
    </div>

    <div v-if="store.replayDataLoading" class="flex items-center justify-center py-4">
      <div class="animate-spin w-6 h-6 border-2 border-cyan-400 border-t-transparent rounded-full"></div>
      <span class="ml-2 text-xs text-gray-400">加载中...</span>
    </div>

    <div v-if="store.replaySnapshots.length && !store.replayDataLoading" class="space-y-3">
      <div class="flex items-center gap-2">
        <button @click="togglePlay" class="bg-cyan-700 w-8 h-8 rounded-full flex items-center justify-center hover:bg-cyan-600">
          {{ store.isReplayPlaying ? '⏸' : '▶' }}
        </button>
        <button @click="stepBackward" class="bg-gray-700 px-2 py-1 rounded text-xs hover:bg-gray-600">⏪</button>
        <button @click="stepForward" class="bg-gray-700 px-2 py-1 rounded text-xs hover:bg-gray-600">⏩</button>
        <div class="flex-1"></div>
        <div class="flex items-center gap-1">
          <label class="text-gray-400 text-xs">速度:</label>
          <select v-model.number="speed" @change="store.setReplaySpeed(speed)" class="bg-gray-800 border border-gray-700 rounded text-xs px-1 py-0.5 text-white">
            <option :value="0.5">0.5x</option>
            <option :value="1">1x</option>
            <option :value="2">2x</option>
            <option :value="4">4x</option>
            <option :value="8">8x</option>
          </select>
        </div>
      </div>

      <div class="text-center text-xs text-gray-300 font-mono">
        {{ formatTime(store.replayCurrentTime) }}
      </div>

      <div>
        <input type="range" :min="store.replayStartTime" :max="store.replayEndTime"
          :value="store.replayCurrentTime" @input="onSliderChange"
          class="w-full accent-cyan-500" step="1" />
        <div class="flex justify-between text-xs text-gray-600">
          <span>{{ formatTime(store.replayStartTime) }}</span>
          <span>{{ formatTime(store.replayEndTime) }}</span>
        </div>
      </div>

      <div class="flex items-center gap-2">
        <button @click="resetReplay" class="text-xs bg-gray-700 px-2 py-1 rounded hover:bg-gray-600">重新选择时段</button>
        <div class="flex-1"></div>
        <span class="text-xs text-gray-500">{{ store.replaySnapshots.length }} 条快照 · {{ store.currentReplayAlarms.length }} 条告警</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch, onUnmounted } from 'vue'
import { useModbusStore } from '../store/modbus'

const store = useModbusStore()
const startTimeStr = ref('')
const endTimeStr = ref('')
const speed = ref(1)
let playTimer: number | null = null

const quickRanges = [
  { label: '最近5分钟', minutes: 5 },
  { label: '最近15分钟', minutes: 15 },
  { label: '最近30分钟', minutes: 30 },
  { label: '最近1小时', minutes: 60 },
]

function formatTime(ms: number): string {
  if (!ms) return '--'
  return new Date(ms).toLocaleString('zh-CN', {
    month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit'
  })
}

function toLocalDateTimeStr(ms: number): string {
  const d = new Date(ms)
  const pad = (n: number) => n.toString().padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

function fromLocalDateTimeStr(s: string): number {
  return new Date(s).getTime()
}

function applyQuickRange(qr: { label: string; minutes: number }) {
  const now = Date.now()
  endTimeStr.value = toLocalDateTimeStr(now)
  startTimeStr.value = toLocalDateTimeStr(now - qr.minutes * 60 * 1000)
}

async function loadReplayData() {
  if (!startTimeStr.value || !endTimeStr.value) return
  const start = fromLocalDateTimeStr(startTimeStr.value)
  const end = fromLocalDateTimeStr(endTimeStr.value)
  await store.fetchReplayData(start, end)
}

function togglePlay() {
  if (store.isReplayPlaying) {
    stopPlay()
  } else {
    startPlay()
  }
}

function startPlay() {
  store.isReplayPlaying = true
  playTimer = window.setInterval(() => {
    const step = 1000 * store.replaySpeed
    const next = store.replayCurrentTime + step
    if (next >= store.replayEndTime) {
      store.setReplayCurrentTime(store.replayEndTime)
      stopPlay()
      return
    }
    store.setReplayCurrentTime(next)
  }, 1000)
}

function stopPlay() {
  store.isReplayPlaying = false
  if (playTimer) { clearInterval(playTimer); playTimer = null }
}

function stepForward() {
  const step = (store.replayEndTime - store.replayStartTime) / 50
  store.setReplayCurrentTime(store.replayCurrentTime + step)
}

function stepBackward() {
  const step = (store.replayEndTime - store.replayStartTime) / 50
  store.setReplayCurrentTime(store.replayCurrentTime - step)
}

function onSliderChange(e: Event) {
  const val = Number((e.target as HTMLInputElement).value)
  store.setReplayCurrentTime(val)
}

function resetReplay() {
  stopPlay()
  store.replaySnapshots = []
  store.replayAlarms = []
}

onUnmounted(() => stopPlay())
</script>
