<template>
  <div class="bg-gray-900 rounded-xl p-3 space-y-2">
    <h3 class="text-sm text-gray-400">告警时间线 ({{ store.currentReplayAlarms.length }})</h3>

    <div v-if="!store.currentReplayAlarms.length" class="text-xs text-gray-600 text-center py-4">
      当前时段暂无告警
    </div>

    <div v-else class="relative">
      <div class="absolute left-3 top-0 bottom-0 w-0.5 bg-gray-700"></div>
      <div v-for="(alarm, idx) in store.currentReplayAlarms.slice(0, 30)" :key="alarm.id"
        class="relative pl-8 pb-2">
        <div class="absolute left-2 top-1 w-3 h-3 rounded-full border-2"
          :class="{
            'bg-red-500 border-red-400': alarm.level === 'critical',
            'bg-yellow-500 border-yellow-400': alarm.level === 'warning',
            'bg-blue-500 border-blue-400': alarm.level === 'info'
          }"></div>
        <div class="text-xs"
          :class="{
            'text-red-300': alarm.level === 'critical',
            'text-yellow-300': alarm.level === 'warning',
            'text-blue-300': alarm.level === 'info'
          }">
          <span class="font-mono text-gray-500 mr-1">{{ formatAlarmTime(alarm.timestamp) }}</span>
          {{ alarm.message }}
        </div>
      </div>
    </div>

    <div v-if="store.currentReplaySnapshot" class="border-t border-gray-800 pt-2 mt-2">
      <h4 class="text-xs text-gray-400 mb-1">当前快照设备数值</h4>
      <div class="grid grid-cols-2 gap-1">
        <div v-for="dev in store.currentReplaySnapshot.devices" :key="dev.device_id"
          class="bg-gray-800 rounded p-2">
          <div class="text-xs text-cyan-400 font-bold mb-1">{{ dev.device_name }}</div>
          <div v-for="reg in dev.registers" :key="reg.address" class="flex justify-between text-xs">
            <span class="text-gray-400">{{ reg.name }}</span>
            <span :class="getValueColor(dev.device_id, reg.name, reg.value)">
              {{ typeof reg.value === 'number' ? (reg.value > 100 ? reg.value.toFixed(0) : reg.value.toFixed(1)) : reg.value ? 'ON' : 'OFF' }}
              {{ reg.unit }}
            </span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useModbusStore } from '../store/modbus'

const store = useModbusStore()

function formatAlarmTime(ms: number): string {
  return new Date(ms).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

function getValueColor(_deviceId: string, regName: string, value: number): string {
  if (regName === '温度' && value > 30) return 'text-red-400 font-bold'
  if (regName === '温度' && value > 28) return 'text-yellow-400'
  if (regName === '管道压力' && value > 4) return 'text-yellow-400'
  return 'text-gray-200'
}
</script>
