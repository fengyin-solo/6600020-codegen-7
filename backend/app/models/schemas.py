from pydantic import BaseModel, Field
from typing import List, Optional
from datetime import datetime

class ModbusRegister(BaseModel):
    address: int
    name: str
    type: str
    value: float
    unit: str

class Device(BaseModel):
    id: str
    name: str
    ip: str
    port: int
    slave_id: int
    online: bool
    registers: List[ModbusRegister] = []

class DeviceSnapshot(BaseModel):
    device_id: str
    device_name: str
    timestamp: float
    registers: List[ModbusRegister]

class AlarmRecord(BaseModel):
    id: str
    device_id: str
    register_name: str = Field(alias="register")
    message: str
    level: str
    timestamp: float
    acknowledged: bool

class HistorySnapshot(BaseModel):
    timestamp: float
    devices: List[DeviceSnapshot]

class ReplayQuery(BaseModel):
    start_time: float
    end_time: float
    device_ids: Optional[List[str]] = None

class ReplayData(BaseModel):
    snapshots: List[HistorySnapshot]
    alarms: List[AlarmRecord]
    start_time: float
    end_time: float
