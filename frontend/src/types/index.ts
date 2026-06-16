export interface ModbusRegister {
  address: number
  name: string
  type: 'coil' | 'discrete' | 'holding' | 'input'
  value: number | boolean
  unit: string
  updatedAt: number
}

export interface Device {
  id: string
  name: string
  ip: string
  port: number
  slaveId: number
  online: boolean
  registers: ModbusRegister[]
}

export interface Alarm {
  id: string
  deviceId: string
  register: string
  message: string
  level: 'info' | 'warning' | 'critical'
  timestamp: number
  acknowledged: boolean
}

export interface DeviceSnapshot {
  device_id: string
  device_name: string
  timestamp: number
  registers: { address: number; name: string; type: string; value: number; unit: string }[]
}

export interface HistorySnapshot {
  timestamp: number
  devices: DeviceSnapshot[]
}

export interface AlarmRecord {
  id: string
  device_id: string
  register_name: string
  message: string
  level: string
  timestamp: number
  acknowledged: boolean
}

export interface ReplayData {
  snapshots: HistorySnapshot[]
  alarms: AlarmRecord[]
  start_time: number
  end_time: number
}

export interface HistoryRange {
  has_data: boolean
  earliest?: number
  latest?: number
  snapshot_count?: number
  alarm_count?: number
}
