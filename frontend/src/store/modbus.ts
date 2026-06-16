import { ref, computed } from 'vue'
import { defineStore } from 'pinia'
import type { Device, Alarm, ModbusRegister, ReplayData, HistorySnapshot, AlarmRecord, HistoryRange } from '../types'

const API_BASE = 'http://localhost:8000/api'

export const useModbusStore = defineStore('modbus', () => {
  const devices = ref<Device[]>([])
  const alarms = ref<Alarm[]>([])
  const historyData = ref<Record<string, { time: number[]; values: number[] }>>({})
  const isPolling = ref(false)
  const pollInterval = ref(1000)
  const selectedDevice = ref<Device | null>(null)

  const criticalAlarms = computed(() => alarms.value.filter(a => a.level === 'critical' && !a.acknowledged))
  const onlineDevices = computed(() => devices.value.filter(d => d.online))

  const isReplayMode = ref(false)
  const replaySnapshots = ref<HistorySnapshot[]>([])
  const replayAlarms = ref<AlarmRecord[]>([])
  const replayStartTime = ref(0)
  const replayEndTime = ref(0)
  const replayCurrentTime = ref(0)
  const replaySpeed = ref(1)
  const isReplayPlaying = ref(false)
  const replayHistoryRange = ref<HistoryRange | null>(null)
  const replayDataLoading = ref(false)

  const replayProgress = computed(() => {
    if (replayEndTime.value <= replayStartTime.value) return 0
    return ((replayCurrentTime.value - replayStartTime.value) / (replayEndTime.value - replayStartTime.value)) * 100
  })

  const currentReplaySnapshot = computed<HistorySnapshot | null>(() => {
    if (!replaySnapshots.value.length) return null
    let closest = replaySnapshots.value[0]
    let minDiff = Math.abs(closest.timestamp - replayCurrentTime.value)
    for (const snap of replaySnapshots.value) {
      const diff = Math.abs(snap.timestamp - replayCurrentTime.value)
      if (diff < minDiff) {
        minDiff = diff
        closest = snap
      }
    }
    return closest
  })

  const currentReplayAlarms = computed(() => {
    return replayAlarms.value.filter(a => a.timestamp <= replayCurrentTime.value)
  })

  function initMockDevices() {
    devices.value = [
      {
        id: 'dev1', name: '温湿度传感器-A区', ip: '192.168.1.101', port: 502, slaveId: 1, online: true,
        registers: [
          { address: 0, name: '温度', type: 'holding', value: 25.6, unit: '°C', updatedAt: Date.now() },
          { address: 1, name: '湿度', type: 'holding', value: 62.3, unit: '%RH', updatedAt: Date.now() },
          { address: 2, name: '露点', type: 'holding', value: 17.8, unit: '°C', updatedAt: Date.now() },
        ]
      },
      {
        id: 'dev2', name: '压力变送器-B区', ip: '192.168.1.102', port: 502, slaveId: 2, online: true,
        registers: [
          { address: 0, name: '管道压力', type: 'holding', value: 3.45, unit: 'MPa', updatedAt: Date.now() },
          { address: 1, name: '差压', type: 'holding', value: 0.12, unit: 'kPa', updatedAt: Date.now() },
        ]
      },
      {
        id: 'dev3', name: '电机控制器-C区', ip: '192.168.1.103', port: 502, slaveId: 3, online: false,
        registers: [
          { address: 0, name: '转速', type: 'holding', value: 1480, unit: 'RPM', updatedAt: Date.now() },
          { address: 1, name: '电流', type: 'holding', value: 12.5, unit: 'A', updatedAt: Date.now() },
          { address: 2, name: '运行状态', type: 'coil', value: true, unit: '', updatedAt: Date.now() },
        ]
      },
      {
        id: 'dev4', name: '流量计-D区', ip: '192.168.1.104', port: 502, slaveId: 4, online: true,
        registers: [
          { address: 0, name: '瞬时流量', type: 'holding', value: 156.7, unit: 'L/min', updatedAt: Date.now() },
          { address: 1, name: '累计流量', type: 'holding', value: 98234, unit: 'L', updatedAt: Date.now() },
        ]
      },
    ]
    selectedDevice.value = devices.value[0]
  }

  function simulatePoll() {
    for (const dev of devices.value) {
      if (!dev.online) continue
      for (const reg of dev.registers) {
        if (typeof reg.value === 'number') {
          const noise = (Math.random() - 0.5) * reg.value * 0.02
          reg.value = Math.round((reg.value + noise) * 100) / 100
          reg.updatedAt = Date.now()
          const key = `${dev.id}_${reg.address}`
          if (!historyData.value[key]) historyData.value[key] = { time: [], values: [] }
          historyData.value[key].time.push(Date.now())
          historyData.value[key].values.push(reg.value)
          if (historyData.value[key].time.length > 100) {
            historyData.value[key].time.shift()
            historyData.value[key].values.shift()
          }
          if (reg.name === '温度' && reg.value > 28) {
            alarms.value.unshift({
              id: `a_${Date.now()}`, deviceId: dev.id, register: reg.name,
              message: `${dev.name} ${reg.name}超限: ${reg.value}${reg.unit}`,
              level: reg.value > 30 ? 'critical' : 'warning',
              timestamp: Date.now(), acknowledged: false
            })
          }
        }
      }
    }
    if (alarms.value.length > 50) alarms.value = alarms.value.slice(0, 50)
  }

  function acknowledgeAlarm(id: string) {
    const a = alarms.value.find(a => a.id === id)
    if (a) a.acknowledged = true
  }

  function toggleDevice(id: string) {
    const d = devices.value.find(d => d.id === id)
    if (d) d.online = !d.online
  }

  async function fetchHistoryRange() {
    try {
      const res = await fetch(`${API_BASE}/replay/range`)
      replayHistoryRange.value = await res.json()
    } catch {
      replayHistoryRange.value = null
    }
  }

  async function fetchReplayData(startTime: number, endTime: number, deviceIds?: string[]) {
    replayDataLoading.value = true
    try {
      const res = await fetch(`${API_BASE}/replay/query`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ start_time: startTime, end_time: endTime, device_ids: deviceIds || null })
      })
      const data: ReplayData = await res.json()
      replaySnapshots.value = data.snapshots
      replayAlarms.value = data.alarms
      replayStartTime.value = data.start_time
      replayEndTime.value = data.end_time
      replayCurrentTime.value = data.start_time
    } catch {
      replaySnapshots.value = []
      replayAlarms.value = []
    } finally {
      replayDataLoading.value = false
    }
  }

  function enterReplayMode() {
    isReplayMode.value = true
    fetchHistoryRange()
  }

  function exitReplayMode() {
    isReplayMode.value = false
    isReplayPlaying.value = false
    replaySnapshots.value = []
    replayAlarms.value = []
  }

  function setReplayCurrentTime(t: number) {
    replayCurrentTime.value = Math.max(replayStartTime.value, Math.min(replayEndTime.value, t))
  }

  function setReplaySpeed(speed: number) {
    replaySpeed.value = speed
  }

  return {
    devices, alarms, historyData, isPolling, pollInterval, selectedDevice,
    criticalAlarms, onlineDevices,
    initMockDevices, simulatePoll, acknowledgeAlarm, toggleDevice,
    isReplayMode, replaySnapshots, replayAlarms, replayStartTime, replayEndTime,
    replayCurrentTime, replaySpeed, isReplayPlaying, replayHistoryRange,
    replayDataLoading, replayProgress, currentReplaySnapshot, currentReplayAlarms,
    fetchHistoryRange, fetchReplayData, enterReplayMode, exitReplayMode,
    setReplayCurrentTime, setReplaySpeed
  }
})
